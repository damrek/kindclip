import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  cancelReminder,
  deleteBook,
  importParsedClippings,
  listPendingReminders,
  mergeBooks,
  removeImportedFile,
  setReminder,
  buildCountQuery,
  buildListQuery,
  buildSearchQuery,
  type DbPort,
} from "./db";
import { inspectBackup } from "./backup";
import { emptyFilter } from "./library";
import { loadReadingStats, TOP_BOOKS } from "./stats";
import type { ClippingDto, ClippingFilter } from "./types";

/** Applied in order, exactly like tauri-plugin-sql does at startup. */
const MIGRATIONS = [
  "001_init.sql",
  "002_settings.sql",
  "003_note_editing.sql",
  "004_tags.sql",
  "005_search_folding.sql",
  "006_reminders.sql",
];

function schema(): string {
  return MIGRATIONS.map((name) =>
    readFileSync(new URL(`../../src-tauri/migrations/${name}`, import.meta.url), "utf8"),
  ).join("\n");
}

/** A value node:sqlite accepts, normalized the way sqlx binds parameters. */
type BoundValue = string | number | null;

function boundValue(raw: unknown): BoundValue {
  return typeof raw === "number" || typeof raw === "string"
    ? raw
    : raw === null || raw === undefined
      ? null
      : String(raw);
}

/**
 * `DbPort` over a real in-memory SQLite. Placeholders are bound the same way
 * sqlx does in tauri-plugin-sql: `$N` names resolve to the N-th supplied value,
 * so a repeated `$N` reuses one value no matter how many values were pushed.
 */
class SqlitePort implements DbPort {
  readonly executedSql: string[] = [];
  private readonly db = new DatabaseSync(":memory:");

  constructor() {
    this.db.exec(schema());
  }

  /**
   * `sqlx` binds `$N` by name, so a name repeated in the SQL receives a single
   * value. node:sqlite resolves a large named-parameter object extremely
   * slowly, so when the names are exactly 1..N in ascending order — the shape
   * of every batched INSERT — the placeholders are rewritten to `?` and bound
   * positionally, which is equivalent and orders of magnitude faster. Anything
   * else keeps the named object and the `$N` reuse semantics intact.
   */
  private bind(
    sql: string,
    params?: unknown[],
  ): { sql: string; arg?: BoundValue[] | Record<string, BoundValue> } {
    if (!params || params.length === 0) return { sql };
    const names = [...sql.matchAll(/\$(\d+)/g)].map((match) => Number(match[1]));
    if (names.length === 0) return { sql };
    if (names.every((name, index) => name === index + 1)) {
      return {
        sql: sql.replace(/\$\d+/g, "?"),
        arg: names.map((name) => boundValue(params[name - 1])),
      };
    }
    const arg: Record<string, BoundValue> = {};
    // SQLite counts each distinct name once; only the declared names are bound.
    for (let index = 1; index <= Math.max(...names); index += 1) {
      arg[String(index)] = boundValue(params[index - 1]);
    }
    return { sql, arg };
  }

  async select<T>(sql: string, params?: unknown[]): Promise<T[]> {
    this.executedSql.push(sql);
    const bound = this.bind(sql, params);
    const statement = this.db.prepare(bound.sql);
    const rows =
      bound.arg === undefined
        ? statement.all()
        : Array.isArray(bound.arg)
          ? statement.all(...bound.arg)
          : statement.all(bound.arg);
    return rows as T[];
  }

  async execute(
    sql: string,
    params?: unknown[],
  ): Promise<{ lastInsertId?: number; rowsAffected?: number }> {
    this.executedSql.push(sql);
    const bound = this.bind(sql, params);
    const statement = this.db.prepare(bound.sql);
    const result =
      bound.arg === undefined
        ? statement.run()
        : Array.isArray(bound.arg)
          ? statement.run(...bound.arg)
          : statement.run(bound.arg);
    return {
      lastInsertId: Number(result.lastInsertRowid),
      rowsAffected: Number(result.changes),
    };
  }

  count(sql: string): number {
    return Number((this.db.prepare(sql).get() as { n: number }).n);
  }
}

function clipping(overrides: Partial<ClippingDto> = {}): ClippingDto {
  return {
    title: "Some Book",
    author: "Some Author",
    kind: "highlight",
    page: 1,
    location: "1-2",
    added_on_raw: "raw",
    added_on: "2020-01-06T10:15:00",
    content: "Some content",
    content_hash: "hash-1",
    ...overrides,
  };
}

describe("SqlitePort parameter binding", () => {
  it("binds a repeated $N to one value, like sqlx", async () => {
    const port = new SqlitePort();
    const rows = await port.select<{ a: number; b: number }>("SELECT $1 AS a, $1 AS b", [7]);
    expect(rows[0]).toEqual({ a: 7, b: 7 });
  });
});

describe("importParsedClippings against real SQLite", () => {
  it("inserts every fresh clipping through one multi-row statement", async () => {
    const port = new SqlitePort();
    const clippings = [
      clipping({ content: "First highlight", content_hash: "hash-1", page: 10 }),
      clipping({ content: "Second highlight", content_hash: "hash-2", page: 20 }),
      // Same hash again: must be dropped by the Set before the statement.
      clipping({ content: "First highlight", content_hash: "hash-1", page: 10 }),
    ];

    const report = await importParsedClippings(
      port,
      { path: "/kindle/My Clippings.txt", fileHash: "file-1", clippings, skipped: 0 },
      () => {},
    );

    expect(report.inserted).toBe(2);
    expect(report.duplicates).toBe(1);
    expect(report.bookCount).toBe(1);
    expect(report.alreadyImported).toBe(false);
    expect(port.count("SELECT COUNT(*) AS n FROM clippings")).toBe(2);
    expect(port.count("SELECT COUNT(DISTINCT content_hash) AS n FROM clippings")).toBe(2);
    expect(port.count("SELECT COUNT(*) AS n FROM files")).toBe(1);
    expect(port.count("SELECT clipping_count AS n FROM files")).toBe(2);

    const statement = port.executedSql.find((sql) => sql.includes("INSERT INTO clippings"));
    expect(statement).toBeDefined();

    // A re-import of the same file must not duplicate rows nor fail on UNIQUE.
    const again = await importParsedClippings(
      port,
      { path: "/kindle/My Clippings.txt", fileHash: "file-1", clippings, skipped: 0 },
      () => {},
    );
    expect(again.inserted).toBe(0);
    expect(again.alreadyImported).toBe(true);
    expect(port.count("SELECT COUNT(*) AS n FROM clippings")).toBe(2);
  });

  it("dedupes through the unique index instead of reading every hash", async () => {
    const port = new SqlitePort();
    const clippings = [
      clipping({ content_hash: "dup-a", content: "A" }),
      clipping({ content_hash: "dup-b", content: "B" }),
    ];
    await importParsedClippings(
      port,
      { path: "/kindle/My Clippings.txt", fileHash: "file-1", clippings, skipped: 0 },
      () => {},
    );

    // The lookup is bounded to the batch, never a full-table SELECT of hashes.
    const hashReads = port.executedSql.filter(
      (sql) => sql.includes("SELECT content_hash FROM clippings") && !sql.includes(" IN "),
    );
    expect(hashReads).toHaveLength(0);

    // A repeated hash inside one batch is dropped, not inserted twice.
    const again = await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-1",
        clippings: [clippings[0], { ...clippings[0] }],
        skipped: 0,
      },
      () => {},
    );
    expect(again.inserted).toBe(0);
    expect(again.alreadyImported).toBe(true);
  });

  it("converges when a previous import stopped halfway", async () => {
    const port = new SqlitePort();
    const first = clipping({ content_hash: "half-1", content: "First" });
    const second = clipping({ content_hash: "half-2", content: "Second" });

    // Simulate an interrupted run: only one of the two clippings landed.
    await importParsedClippings(
      port,
      { path: "/kindle/My Clippings.txt", fileHash: "file-half", clippings: [first], skipped: 0 },
      () => {},
    );
    expect(port.count("SELECT clipping_count AS n FROM files")).toBe(1);

    const retry = await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-half",
        clippings: [first, second],
        skipped: 0,
      },
      () => {},
    );

    expect(retry.inserted).toBe(1);
    expect(retry.duplicates).toBe(1);
    expect(port.count("SELECT COUNT(*) AS n FROM clippings")).toBe(2);
    // The stored count is derived from the rows, so the retry cannot leave it behind.
    expect(port.count("SELECT clipping_count AS n FROM files")).toBe(2);
  });

  it("splits more than 500 fresh clippings into two valid statements", async () => {
    const port = new SqlitePort();
    const clippings = Array.from({ length: 501 }, (_, index) =>
      clipping({
        title: `Book ${index % 3}`,
        content_hash: `hash-${index}`,
        content: `Content ${index}`,
      }),
    );

    const report = await importParsedClippings(
      port,
      { path: "/kindle/My Clippings.txt", fileHash: "file-big", clippings, skipped: 0 },
      () => {},
    );

    expect(report.inserted).toBe(501);
    expect(port.count("SELECT COUNT(*) AS n FROM clippings")).toBe(501);
    expect(port.count("SELECT COUNT(*) AS n FROM books")).toBe(3);
    const statements = port.executedSql.filter((sql) => sql.includes("INSERT INTO clippings"));
    expect(statements).toHaveLength(2);
    // 500 rows * 11 columns = 5,500 parameters, below SQLite's 32,766 limit.
    const firstChunkNames = [...statements[0].matchAll(/\$(\d+)/g)];
    expect(Math.max(...firstChunkNames.map((match) => Number(match[1])))).toBe(5_500);
  });
});

/** Wraps a port and fails one `execute` after `failAfter` successful ones,
 * simulating a statement that dies halfway through a multi-step write. */
class FlakyPort implements DbPort {
  private calls = 0;

  constructor(
    private readonly inner: SqlitePort,
    private readonly failAfter: number,
  ) {}

  select<T>(sql: string, params?: unknown[]): Promise<T[]> {
    return this.inner.select<T>(sql, params);
  }

  async execute(
    sql: string,
    params?: unknown[],
  ): Promise<{ lastInsertId?: number; rowsAffected?: number }> {
    this.calls += 1;
    if (this.calls === this.failAfter + 1) {
      throw new Error("disk I/O error");
    }
    return this.inner.execute(sql, params);
  }

  count(sql: string): number {
    return this.inner.count(sql);
  }
}

describe("interrupted destructive writes converge on retry", () => {
  async function seeded(): Promise<SqlitePort> {
    const port = new SqlitePort();
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-1",
        skipped: 0,
        clippings: [
          clipping({ title: "Book A", content: "a1", content_hash: "a1" }),
          clipping({ title: "Book A", content: "a2", content_hash: "a2" }),
          clipping({ title: "Book B", content: "b1", content_hash: "b1" }),
        ],
      },
      () => {},
    );
    return port;
  }

  it("deleteBook completes the intent when its middle statement fails", async () => {
    const port = await seeded();
    const bookA = port.count("SELECT id AS n FROM books WHERE title = 'Book A'");

    // favorites delete succeeds, the clippings delete fails.
    const flaky = new FlakyPort(port, 1);
    await expect(deleteBook(flaky, bookA)).rejects.toThrow("disk I/O error");
    expect(port.count("SELECT COUNT(*) AS n FROM clippings WHERE book_id = " + bookA)).toBe(2);

    await expect(deleteBook(port, bookA)).resolves.toBe(2);
    expect(port.count("SELECT COUNT(*) AS n FROM clippings WHERE book_id = " + bookA)).toBe(0);
    expect(port.count("SELECT COUNT(*) AS n FROM books")).toBe(1);
  });

  it("mergeBooks converges when the source delete fails", async () => {
    const port = await seeded();
    const bookA = port.count("SELECT id AS n FROM books WHERE title = 'Book A'");
    const bookB = port.count("SELECT id AS n FROM books WHERE title = 'Book B'");

    // The reparenting UPDATE succeeds, the source DELETE fails.
    const flaky = new FlakyPort(port, 1);
    await expect(mergeBooks(flaky, bookA, bookB)).rejects.toThrow("disk I/O error");
    expect(port.count("SELECT COUNT(*) AS n FROM clippings WHERE book_id = " + bookA)).toBe(0);

    const retry = await mergeBooks(port, bookA, bookB);
    expect(retry).toEqual({ status: "merged", moved: 0 });
    expect(port.count("SELECT COUNT(*) AS n FROM books")).toBe(1);
    expect(port.count("SELECT COUNT(*) AS n FROM clippings WHERE book_id = " + bookB)).toBe(3);
  });

  it("removeImportedFile converges when the file row delete fails", async () => {
    const port = await seeded();
    const fileId = port.count("SELECT id AS n FROM files");

    // favorites, clippings and empty books are gone; the files row remains.
    const flaky = new FlakyPort(port, 2);
    await expect(removeImportedFile(flaky, fileId)).rejects.toThrow("disk I/O error");
    expect(port.count("SELECT COUNT(*) AS n FROM clippings")).toBe(0);
    expect(port.count("SELECT COUNT(*) AS n FROM files")).toBe(1);

    // The retry reports the rows it actually removed: the clippings were
    // already gone, the two books it left empty are removed now.
    await expect(removeImportedFile(port, fileId)).resolves.toEqual({ clippings: 0, books: 2 });
    expect(port.count("SELECT COUNT(*) AS n FROM files")).toBe(0);
  });
});

describe("multi-word search against real SQLite", () => {
  it("requires every word, each one in any field and in any order", async () => {
    const port = new SqlitePort();
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-search",
        skipped: 0,
        clippings: [
          clipping({
            title: "Meditations",
            author: "Marcus Aurelius",
            content: "A stoic aurora",
            content_hash: "both-content",
          }),
          clipping({
            title: "Aurora",
            author: "Someone",
            content: "Just stoic",
            content_hash: "title-and-content",
          }),
          clipping({
            title: "Other",
            author: "Nobody",
            content: "Aurora only",
            content_hash: "one-word",
          }),
          clipping({
            title: "Stoic",
            author: "Aurora",
            kind: "bookmark",
            content: null,
            content_hash: "title-and-author",
          }),
        ],
      },
      () => {},
    );

    const { sql, params } = buildListQuery(
      {
        query: "aurora  STOIC",
        bookId: null,
        authors: [],
        kinds: [],
        favoritesOnly: false,
        editedOnly: false,
        tagIds: [],
      },
      { page: 1, pageSize: 20 },
    );
    const rows = await port.select<{ content_hash: string }>(sql, params);

    expect(rows.map((row) => row.content_hash).sort()).toEqual([
      "both-content",
      "title-and-author",
      "title-and-content",
    ]);
  });
});

describe("author filter against real SQLite", () => {
  async function seed(port: SqlitePort): Promise<void> {
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-authors",
        skipped: 0,
        clippings: [
          clipping({
            title: "Meditations",
            author: "Marcus Aurelius",
            content: "One",
            content_hash: "author-1",
          }),
          clipping({
            title: "Letters",
            author: "Seneca",
            kind: "note",
            content: "Two",
            content_hash: "author-2",
          }),
          clipping({
            title: "Manual",
            author: "Marcus Aurelius",
            content: "Three",
            content_hash: "author-3",
          }),
          clipping({
            title: "Unknown",
            author: null,
            content: "Four",
            content_hash: "author-4",
          }),
          clipping({
            title: "Zola",
            author: "Émile Zola",
            content: "Five",
            content_hash: "author-5",
          }),
          clipping({
            title: "Zola 2",
            author: "Emile Zola",
            content: "Six",
            content_hash: "author-6",
          }),
        ],
      },
      () => {},
    );
  }

  it("matches folded variants and the unknown author, and combines with kinds", async () => {
    const port = new SqlitePort();
    await seed(port);

    const rowsFor = async (filter: ClippingFilter): Promise<string[]> => {
      const { sql, params } = buildListQuery(filter, { page: 1, pageSize: 20 });
      const rows = await port.select<{ content_hash: string }>(sql, params);
      return rows.map((row) => row.content_hash).sort();
    };

    expect(await rowsFor({ ...emptyFilter(), authors: ["marcus aurelius"] })).toEqual([
      "author-1",
      "author-3",
    ]);
    expect(await rowsFor({ ...emptyFilter(), authors: ["emile zola"] })).toEqual([
      "author-5",
      "author-6",
    ]);
    expect(await rowsFor({ ...emptyFilter(), authors: [""] })).toEqual(["author-4"]);
    expect(
      await rowsFor({
        ...emptyFilter(),
        authors: ["marcus aurelius", "seneca"],
        kinds: ["note"],
      }),
    ).toEqual(["author-2"]);
  });
});

describe("global palette search against real SQLite", () => {
  async function seed(port: SqlitePort): Promise<void> {
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-palette",
        skipped: 0,
        clippings: [
          clipping({
            title: "Meditations",
            author: "Marcus Aurelius",
            content: "A stoic aurora",
            added_on: "2021-01-01T10:00:00",
            content_hash: "palette-1",
          }),
          clipping({
            title: "Aurora",
            author: "Someone",
            content: "Just stoic",
            added_on: "2020-01-01T10:00:00",
            content_hash: "palette-2",
          }),
          clipping({
            title: "Other",
            author: "Nobody",
            content: "Aurora only",
            added_on: "2022-01-01T10:00:00",
            content_hash: "palette-3",
          }),
          clipping({
            title: "Stoic",
            author: "Aurora",
            kind: "bookmark",
            content: null,
            added_on: "2019-01-01T10:00:00",
            content_hash: "palette-4",
          }),
          clipping({
            title: "Café",
            author: "Crème",
            content: "Crème brûlée",
            added_on: "2023-01-01T10:00:00",
            content_hash: "palette-5",
          }),
        ],
      },
      () => {},
    );
  }

  it("requires every term across content, title and author, newest first", async () => {
    const port = new SqlitePort();
    await seed(port);

    const { sql, params } = buildSearchQuery("aurora  STOIC", 10);
    const rows = await port.select<{ content_hash: string; content: string | null }>(
      sql,
      params,
    );

    expect(rows.map((row) => row.content_hash)).toEqual([
      "palette-1",
      "palette-2",
      "palette-4",
    ]);
    // A bookmark with no text still matches through its title and author.
    expect(rows[2].content).toBeNull();
  });

  it("folds accents and case like the list search", async () => {
    const port = new SqlitePort();
    await seed(port);

    const { sql, params } = buildSearchQuery("creme BRULEE", 10);
    const rows = await port.select<{ content_hash: string }>(sql, params);

    expect(rows.map((row) => row.content_hash)).toEqual(["palette-5"]);
  });

  it("caps the result count and keeps the newest first for the empty query", async () => {
    const port = new SqlitePort();
    await seed(port);

    const { sql, params } = buildSearchQuery("", 2);
    const rows = await port.select<{ content_hash: string }>(sql, params);

    expect(rows.map((row) => row.content_hash)).toEqual(["palette-5", "palette-3"]);
  });

  it("counts every match behind the capped rows", async () => {
    const port = new SqlitePort();
    await seed(port);

    const count = async (query: string): Promise<number> => {
      const built = buildCountQuery({ ...emptyFilter(), query });
      const rows = await port.select<{ total: number }>(built.sql, built.params);
      return rows[0].total;
    };

    // All five rows for the empty query, three for the folded two-term one,
    // and the accent-folded one, exactly like the shown rows.
    expect(await count("")).toBe(5);
    expect(await count("aurora  STOIC")).toBe(3);
    expect(await count("creme BRULEE")).toBe(1);
  });
});

describe("reading stats against real SQLite", () => {
  async function seed(port: SqlitePort): Promise<void> {
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-stats",
        skipped: 0,
        clippings: [
          clipping({
            title: "Meditations",
            author: "Marcus",
            added_on: "2020-01-06T10:15:00",
            content_hash: "stats-1",
          }),
          clipping({
            title: "Meditations",
            author: "Marcus",
            added_on: "2021-03-02T10:15:00",
            content_hash: "stats-2",
          }),
          clipping({
            title: "Meditations",
            author: "Marcus",
            kind: "note",
            added_on: "2021-05-05T10:15:00",
            content_hash: "stats-3",
          }),
          clipping({
            title: "Other",
            author: null,
            kind: "bookmark",
            added_on: "2021-06-01T10:15:00",
            content_hash: "stats-4",
          }),
          clipping({
            title: "Other",
            author: null,
            added_on: null,
            content_hash: "stats-5",
          }),
        ],
      },
      () => {},
    );
  }

  it("groups clippings by year, kind and book, with undated clippings last", async () => {
    const port = new SqlitePort();
    await seed(port);

    const stats = await loadReadingStats(port);

    expect(stats.total).toBe(5);
    expect(stats.bookCount).toBe(2);
    expect(stats.years).toEqual([
      { year: "2021", count: 3 },
      { year: "2020", count: 1 },
      { year: null, count: 1 },
    ]);
    expect(stats.kinds).toEqual([
      { kind: "highlight", count: 3 },
      { kind: "bookmark", count: 1 },
      { kind: "note", count: 1 },
    ]);
    expect(stats.books).toEqual([
      { title: "Meditations", author: "Marcus", count: 3 },
      { title: "Other", author: null, count: 2 },
    ]);
  });

  it("keeps the book list bounded and breaks ties by title", async () => {
    const port = new SqlitePort();
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-many-books",
        skipped: 0,
        clippings: Array.from({ length: 10 }, (_, index) =>
          clipping({
            title: `Book ${String(index).padStart(2, "0")}`,
            author: null,
            added_on: "2022-01-01T00:00:00",
            content_hash: `many-${index}`,
          }),
        ),
      },
      () => {},
    );

    const stats = await loadReadingStats(port);

    expect(stats.books).toHaveLength(TOP_BOOKS);
    expect(stats.books.map((book) => book.title)).toEqual([
      "Book 00",
      "Book 01",
      "Book 02",
      "Book 03",
      "Book 04",
      "Book 05",
      "Book 06",
      "Book 07",
    ]);
  });
});

describe("reminders against real SQLite", () => {
  async function seed(): Promise<SqlitePort> {
    const port = new SqlitePort();
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-reminders",
        skipped: 0,
        clippings: [
          clipping({ title: "Deep Work", content: "Focus", content_hash: "rem-1" }),
          clipping({ title: "Deep Work", content: "Rest", content_hash: "rem-2" }),
        ],
      },
      () => {},
    );
    return port;
  }

  function idOf(port: SqlitePort, hash: string): number {
    return port.count(`SELECT id AS n FROM clippings WHERE content_hash = '${hash}'`);
  }

  it("upserts one reminder per clipping and lists pending rows in time order", async () => {
    const port = await seed();
    const first = idOf(port, "rem-1");
    const second = idOf(port, "rem-2");
    await port.execute("UPDATE clippings SET content_edited = $1 WHERE id = $2", [
      "Edited focus",
      first,
    ]);

    await setReminder(port, first, "2026-11-18T09:00:00.000Z", "2026-11-17T10:00:00.000Z");
    await setReminder(port, second, "2026-11-17T08:00:00.000Z", "2026-11-17T10:00:00.000Z");

    await expect(listPendingReminders(port)).resolves.toEqual([
      {
        clipping_id: second,
        remind_at: "2026-11-17T08:00:00.000Z",
        book_title: "Deep Work",
        content: "Rest",
      },
      {
        clipping_id: first,
        remind_at: "2026-11-18T09:00:00.000Z",
        book_title: "Deep Work",
        content: "Edited focus",
      },
    ]);
    expect(port.count("SELECT COUNT(*) AS n FROM reminders")).toBe(2);
  });

  it("reschedules in place and re-arms a delivered reminder", async () => {
    const port = await seed();
    const first = idOf(port, "rem-1");

    await setReminder(port, first, "2026-11-18T09:00:00.000Z", "2026-11-17T10:00:00.000Z");
    await setReminder(port, first, "2026-12-01T09:00:00.000Z", "2026-11-20T10:00:00.000Z");
    expect(port.count("SELECT COUNT(*) AS n FROM reminders")).toBe(1);

    await port.execute("UPDATE reminders SET notified_at = $1 WHERE clipping_id = $2", [
      "2026-12-01T09:00:00.000Z",
      first,
    ]);
    await expect(listPendingReminders(port)).resolves.toEqual([]);

    await setReminder(port, first, "2026-12-02T09:00:00.000Z", "2026-12-01T10:00:00.000Z");
    const pending = await listPendingReminders(port);
    expect(pending).toHaveLength(1);
    expect(pending[0]?.remind_at).toBe("2026-12-02T09:00:00.000Z");
  });

  it("cancelReminder deletes only the chosen clipping's reminder", async () => {
    const port = await seed();
    const first = idOf(port, "rem-1");
    const second = idOf(port, "rem-2");
    await setReminder(port, first, "2026-11-18T09:00:00.000Z", "2026-11-17T10:00:00.000Z");
    await setReminder(port, second, "2026-11-19T09:00:00.000Z", "2026-11-17T10:00:00.000Z");

    await cancelReminder(port, first);

    const pending = await listPendingReminders(port);
    expect(pending.map((row) => row.clipping_id)).toEqual([second]);
  });
});

describe("inspectBackup against real SQLite", () => {
  async function snapshot(
    versions: Array<{ version: number; success: number }> = [{ version: 1, success: 1 }],
  ): Promise<SqlitePort> {
    const port = new SqlitePort();
    await port.execute(
      "CREATE TABLE _sqlx_migrations (" +
        "version INTEGER PRIMARY KEY, description TEXT, installed_on TEXT, " +
        "success BOOLEAN NOT NULL, checksum BLOB, execution_time INTEGER)",
    );
    for (const row of versions) {
      await port.execute(
        "INSERT INTO _sqlx_migrations (version, success) VALUES ($1, $2)",
        [row.version, row.success],
      );
    }
    return port;
  }

  it("reads the schema version and the row counts from a valid snapshot", async () => {
    const port = await snapshot([
      { version: 1, success: 1 },
      { version: 5, success: 1 },
    ]);
    await importParsedClippings(
      port,
      {
        path: "/kindle/My Clippings.txt",
        fileHash: "file-inspect",
        skipped: 0,
        clippings: [
          clipping({ title: "Book A", content: "a1", content_hash: "inspect-1" }),
          clipping({ title: "Book A", content: "a2", content_hash: "inspect-2" }),
        ],
      },
      () => {},
    );

    await expect(inspectBackup(port, 6)).resolves.toEqual({
      schemaVersion: 5,
      clippings: 2,
      books: 1,
      tags: 0,
    });
  });

  it("rejects a snapshot that is newer than the running schema", async () => {
    const port = await snapshot([
      { version: 1, success: 1 },
      { version: 7, success: 1 },
    ]);

    await expect(inspectBackup(port, 6)).rejects.toMatchObject({ code: "newer-version" });
  });

  it("rejects a snapshot with a failed migration", async () => {
    const port = await snapshot([
      { version: 1, success: 1 },
      { version: 6, success: 0 },
    ]);

    await expect(inspectBackup(port, 6)).rejects.toMatchObject({ code: "corrupt" });
  });

  it("rejects a snapshot without applied migrations", async () => {
    const port = await snapshot([]);

    await expect(inspectBackup(port, 6)).rejects.toMatchObject({ code: "not-kindclip" });
  });

  it("rejects a snapshot missing a required table", async () => {
    const port = await snapshot();
    await port.execute("DROP TABLE tags");

    await expect(inspectBackup(port, 6)).rejects.toMatchObject({ code: "not-kindclip" });
  });
});
