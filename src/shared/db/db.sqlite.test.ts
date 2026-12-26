
import { describe, expect, it } from "vitest";
import { FlakyPort, SqlitePort } from "../../test/sqlite";
import {
  addClippingTag,
  backfillSearchFolding,
  buildCountQuery,
  buildListQuery,
  buildSearchQuery,
  cancelReminder,
  countClippings,
  deleteBook,
  deleteTag,
  ensureTag,
  exportClippings,
  getSetting,
  importParsedClippings,
  inspectBackup,
  listClippings,
  listImportedFiles,
  listPendingReminders,
  listTags,
  loadFilterState,
  loadReadingStats,
  mergeBooks,
  mergeTags,
  removeClippingTag,
  removeImportedFile,
  renameBook,
  renameTag,
  resetNote,
  saveFilterState,
  searchClippings,
  setReminder,
  setSetting,
  SETTINGS_KEYS,
  toggleFavorite,
  TOP_BOOKS,
  updateNote,
  type StoredFilterState,
} from "./";
import { emptyFilter } from "../library";
import type { ClippingDto, ClippingFilter } from "../types";
import { idOfBook, idOfClipping, seedImport } from "../../test/sqlite";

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

describe("tag filters against real SQLite", () => {
  async function seeded() {
    const port = new SqlitePort();
    await seedImport(port, [
      clipping({ title: "Book", content: "one", content_hash: "tag-1" }),
      clipping({ title: "Book", content: "two", content_hash: "tag-2" }),
      clipping({ title: "Book", content: "three", content_hash: "tag-3" }),
    ]);
    const alpha = (await ensureTag(port, "alpha")) as number;
    const beta = (await ensureTag(port, "beta")) as number;
    const one = idOfClipping(port, "tag-1");
    const two = idOfClipping(port, "tag-2");
    const three = idOfClipping(port, "tag-3");
    await addClippingTag(port, one, alpha);
    await addClippingTag(port, two, alpha);
    await addClippingTag(port, two, beta);
    await addClippingTag(port, three, beta);
    return { port, alpha, beta, one, two, three };
  }

  it("keeps only clippings carrying every selected tag", async () => {
    const { port, alpha, beta, one, two } = await seeded();

    const both = await listClippings(
      port,
      { ...emptyFilter(), tagIds: [alpha, beta] },
      { page: 1, pageSize: 20 },
    );

    expect(both.items.map((row) => row.id)).toEqual([two]);
    expect(both.total).toBe(1);
    expect(both.items[0]?.tags.map((tag) => tag.name).sort()).toEqual(["alpha", "beta"]);

    const onlyAlpha = await listClippings(
      port,
      { ...emptyFilter(), tagIds: [alpha] },
      { page: 1, pageSize: 20 },
    );
    expect(onlyAlpha.items.map((row) => row.id).sort((a, b) => a - b)).toEqual(
      [one, two].sort((a, b) => a - b),
    );
    expect(onlyAlpha.total).toBe(2);
  });

  it("deduplicates repeated tag ids without changing the intersection", async () => {
    const { port, alpha, beta, two } = await seeded();

    const both = await listClippings(
      port,
      { ...emptyFilter(), tagIds: [alpha, beta, beta] },
      { page: 1, pageSize: 20 },
    );

    expect(both.items.map((row) => row.id)).toEqual([two]);
    expect(both.total).toBe(1);
  });
});

describe("tag merge against real SQLite", () => {
  async function seeded() {
    const port = new SqlitePort();
    await seedImport(port, [
      clipping({ title: "Book", content: "one", content_hash: "merge-1" }),
      clipping({ title: "Book", content: "two", content_hash: "merge-2" }),
      clipping({ title: "Book", content: "three", content_hash: "merge-3" }),
    ]);
    const alpha = (await ensureTag(port, "alpha")) as number;
    const beta = (await ensureTag(port, "beta")) as number;
    const one = idOfClipping(port, "merge-1");
    const two = idOfClipping(port, "merge-2");
    const three = idOfClipping(port, "merge-3");
    await addClippingTag(port, one, alpha);
    await addClippingTag(port, one, beta);
    await addClippingTag(port, two, alpha);
    await addClippingTag(port, three, beta);
    return { port, alpha, beta };
  }

  it("moves every link, keeps one per clipping and reports the created links", async () => {
    const { port, alpha, beta } = await seeded();

    await expect(mergeTags(port, beta, alpha)).resolves.toEqual({
      status: "merged",
      moved: 1,
    });

    const tagged = await listClippings(
      port,
      { ...emptyFilter(), tagIds: [alpha] },
      { page: 1, pageSize: 20 },
    );
    expect(tagged.total).toBe(3);
    for (const row of tagged.items) {
      expect(row.tags.map((tag) => tag.id)).toEqual([alpha]);
    }

    const tags = await listTags(port);
    expect(tags.map((tag) => tag.name)).toEqual(["alpha"]);
    expect(tags[0]?.clipping_count).toBe(3);
    expect(port.count("SELECT COUNT(*) AS n FROM clipping_tags")).toBe(3);
  });

  it("reports a missing target without moving anything", async () => {
    const { port } = await seeded();
    const before = port.count("SELECT COUNT(*) AS n FROM clipping_tags");

    await expect(mergeTags(port, 1, 999)).resolves.toEqual({ status: "missing" });
    await expect(mergeTags(port, 1, 1)).resolves.toEqual({ status: "merged", moved: 0 });
    expect(port.count("SELECT COUNT(*) AS n FROM clipping_tags")).toBe(before);
  });
});

describe("note edits against real SQLite", () => {
  async function seededNote() {
    const port = new SqlitePort();
    await seedImport(port, [
      clipping({
        kind: "note",
        title: "Cuisine",
        content: "Café au lait",
        content_hash: "note-1",
      }),
    ]);
    return { port, id: idOfClipping(port, "note-1") };
  }

  it("searches, exports and resets the edited text", async () => {
    const { port, id } = await seededNote();

    await expect(updateNote(port, id, "Thé vert")).resolves.toBe(true);

    const edited = await listClippings(
      port,
      { ...emptyFilter(), query: "the vert" },
      { page: 1, pageSize: 20 },
    );
    expect(edited.items.map((row) => row.id)).toEqual([id]);
    expect(edited.items[0]?.content_edited).toBe("Thé vert");
    expect(edited.items[0]?.content).toBe("Café au lait");

    const original = await listClippings(
      port,
      { ...emptyFilter(), query: "cafe" },
      { page: 1, pageSize: 20 },
    );
    expect(original.items).toEqual([]);

    const palette = await searchClippings(port, "the vert");
    expect(palette.map((row) => row.id)).toEqual([id]);
    await expect(countClippings(port, "the vert")).resolves.toBe(1);

    const exported = await exportClippings(port, emptyFilter());
    expect(exported[0]?.content_edited).toBe("Thé vert");

    const editedOnly = await listClippings(
      port,
      { ...emptyFilter(), editedOnly: true },
      { page: 1, pageSize: 20 },
    );
    expect(editedOnly.items.map((row) => row.id)).toEqual([id]);

    await expect(resetNote(port, id)).resolves.toBe(true);

    const restored = await listClippings(
      port,
      { ...emptyFilter(), query: "cafe" },
      { page: 1, pageSize: 20 },
    );
    expect(restored.items.map((row) => row.id)).toEqual([id]);
    expect(restored.items[0]?.content_edited).toBeNull();

    const exportedAfter = await exportClippings(port, emptyFilter());
    expect(exportedAfter[0]?.content_edited).toBeNull();

    const editedAfter = await listClippings(
      port,
      { ...emptyFilter(), editedOnly: true },
      { page: 1, pageSize: 20 },
    );
    expect(editedAfter.items).toEqual([]);
  });

  it("refuses to edit a highlight", async () => {
    const port = new SqlitePort();
    await seedImport(port, [
      clipping({ kind: "highlight", content: "original", content_hash: "highlight-1" }),
    ]);

    await expect(updateNote(port, idOfClipping(port, "highlight-1"), "no")).resolves.toBe(false);
  });
});

describe("favorites against real SQLite", () => {
  async function seeded() {
    const port = new SqlitePort();
    await seedImport(port, [
      clipping({ title: "Book A", content_hash: "fav-1" }),
      clipping({ title: "Book A", content_hash: "fav-2" }),
    ]);
    return { port, one: idOfClipping(port, "fav-1"), book: idOfBook(port, "Book A") };
  }

  it("adds and removes the favorite row the filtered view reads", async () => {
    const { port, one } = await seeded();

    await expect(toggleFavorite(port, one)).resolves.toBe(true);
    const favorites = await listClippings(
      port,
      { ...emptyFilter(), favoritesOnly: true },
      { page: 1, pageSize: 20 },
    );
    expect(favorites.items.map((row) => row.id)).toEqual([one]);
    expect(favorites.total).toBe(1);
    expect(favorites.items[0]?.favorite).toBe(true);

    await expect(toggleFavorite(port, one)).resolves.toBe(false);
    const none = await listClippings(
      port,
      { ...emptyFilter(), favoritesOnly: true },
      { page: 1, pageSize: 20 },
    );
    expect(none.items).toEqual([]);
    expect(none.total).toBe(0);
  });

  it("deletes favorites with their book", async () => {
    const { port, one, book } = await seeded();
    await toggleFavorite(port, one);

    await expect(deleteBook(port, book)).resolves.toBe(2);
    expect(port.count("SELECT COUNT(*) AS n FROM favorites")).toBe(0);
  });
});

describe("tag hydration beyond the SQLite batch limit", () => {
  it("attaches tags to every exported row above 500", async () => {
    const port = new SqlitePort();
    await seedImport(
      port,
      Array.from({ length: 501 }, (_, index) =>
        clipping({
          title: "Big Book",
          content: `Content ${index}`,
          content_hash: `bulk-${index}`,
        }),
      ),
      "file-bulk",
    );
    const tag = (await ensureTag(port, "bulk")) as number;
    for (let index = 0; index < 501; index += 1) {
      await addClippingTag(port, idOfClipping(port, `bulk-${index}`), tag);
    }

    const rows = await exportClippings(port, emptyFilter());

    expect(rows).toHaveLength(501);
    expect(rows.every((row) => row.tags.length === 1 && row.tags[0]?.id === tag)).toBe(true);
    const hydrationQueries = port.executedSql.filter((sql) =>
      sql.includes("FROM clipping_tags ct"),
    );
    expect(hydrationQueries).toHaveLength(2);
  });
});

describe("list filters, pagination and sorts against real SQLite", () => {
  async function seeded(): Promise<SqlitePort> {
    const port = new SqlitePort();
    await seedImport(
      port,
      [
        clipping({
          title: "Alpha",
          author: "Ann",
          kind: "highlight",
          page: 10,
          added_on: "2020-01-01T00:00:00",
          content: "a",
          content_hash: "list-1",
        }),
        clipping({
          title: "Alpha",
          author: "Ann",
          kind: "note",
          page: null,
          added_on: "2020-02-01T00:00:00",
          content: "b",
          content_hash: "list-2",
        }),
        clipping({
          title: "Beta",
          author: null,
          kind: "bookmark",
          page: 3,
          added_on: "2020-03-01T00:00:00",
          content: null,
          content_hash: "list-3",
        }),
        clipping({
          title: "Gamma",
          author: "Bob",
          kind: "highlight",
          page: 5,
          added_on: "2020-04-01T00:00:00",
          content: "c",
          content_hash: "list-4",
        }),
      ],
      "file-list",
    );
    return port;
  }

  it("filters by book, kind, unknown author and edited state", async () => {
    const port = await seeded();

    const byBook = await listClippings(
      port,
      { ...emptyFilter(), bookId: idOfBook(port, "Alpha") },
      { page: 1, pageSize: 20 },
    );
    expect(byBook.items.map((row) => row.content_hash).sort()).toEqual(["list-1", "list-2"]);
    expect(byBook.total).toBe(2);

    const kinds = await listClippings(
      port,
      { ...emptyFilter(), kinds: ["note", "bookmark"] },
      { page: 1, pageSize: 20 },
    );
    expect(kinds.items.map((row) => row.content_hash).sort()).toEqual(["list-2", "list-3"]);

    const unknownAuthor = await listClippings(
      port,
      { ...emptyFilter(), authors: [""] },
      { page: 1, pageSize: 20 },
    );
    expect(unknownAuthor.items.map((row) => row.content_hash)).toEqual(["list-3"]);

    await updateNote(port, idOfClipping(port, "list-2"), "edited");
    const edited = await listClippings(
      port,
      { ...emptyFilter(), editedOnly: true },
      { page: 1, pageSize: 20 },
    );
    expect(edited.items.map((row) => row.content_hash)).toEqual(["list-2"]);
  });

  it("paginates the filtered set and keeps the unfiltered total", async () => {
    const port = await seeded();

    const first = await listClippings(port, emptyFilter(), { page: 1, pageSize: 3 });
    expect(first.items.map((row) => row.content_hash)).toEqual(["list-4", "list-3", "list-2"]);
    expect(first.total).toBe(4);

    const second = await listClippings(port, emptyFilter(), { page: 2, pageSize: 3 });
    expect(second.items.map((row) => row.content_hash)).toEqual(["list-1"]);
    expect(second.total).toBe(4);
  });

  it("orders by date, title and page with unnumbered rows last", async () => {
    const port = await seeded();

    const oldest = await listClippings(
      port,
      emptyFilter(),
      { page: 1, pageSize: 20 },
      { key: "date", dir: "asc" },
    );
    expect(oldest.items.map((row) => row.content_hash)).toEqual([
      "list-1",
      "list-2",
      "list-3",
      "list-4",
    ]);

    const byTitle = await listClippings(
      port,
      emptyFilter(),
      { page: 1, pageSize: 20 },
      { key: "title", dir: "asc" },
    );
    expect(byTitle.items.map((row) => row.content_hash)).toEqual([
      "list-1",
      "list-2",
      "list-3",
      "list-4",
    ]);

    const byPageDesc = await listClippings(
      port,
      emptyFilter(),
      { page: 1, pageSize: 20 },
      { key: "page", dir: "desc" },
    );
    expect(byPageDesc.items.map((row) => row.content_hash)).toEqual([
      "list-1",
      "list-4",
      "list-3",
      "list-2",
    ]);

    const byPageAsc = await listClippings(
      port,
      emptyFilter(),
      { page: 1, pageSize: 20 },
      { key: "page", dir: "asc" },
    );
    expect(byPageAsc.items.map((row) => row.content_hash)).toEqual([
      "list-3",
      "list-4",
      "list-1",
      "list-2",
    ]);
  });
});

describe("export against real SQLite", () => {
  it("orders by book then chronology and respects the filter", async () => {
    const port = new SqlitePort();
    await seedImport(
      port,
      [
        clipping({
          title: "Beta",
          author: "Bob",
          added_on: "2020-03-01T00:00:00",
          content_hash: "exp-3",
        }),
        clipping({
          title: "Alpha",
          author: "Ann",
          added_on: "2020-02-01T00:00:00",
          content_hash: "exp-2",
        }),
        clipping({
          title: "Alpha",
          author: "Ann",
          added_on: "2020-01-01T00:00:00",
          content_hash: "exp-1",
        }),
      ],
      "file-export",
    );

    const all = await exportClippings(port, emptyFilter());
    expect(all.map((row) => [row.title, row.content_hash])).toEqual([
      ["Alpha", "exp-1"],
      ["Alpha", "exp-2"],
      ["Beta", "exp-3"],
    ]);

    const ann = await exportClippings(port, { ...emptyFilter(), authors: ["ann"] });
    expect(ann.map((row) => row.content_hash)).toEqual(["exp-1", "exp-2"]);
  });
});

describe("settings and stored filters against real SQLite", () => {
  function payload(overrides: Record<string, unknown>): string {
    return JSON.stringify({
      query: "x",
      bookId: null,
      kinds: [],
      favoritesOnly: false,
      editedOnly: false,
      pageSize: 20,
      ...overrides,
    });
  }

  it("roundtrips settings and reports a missing key as null", async () => {
    const port = new SqlitePort();

    await expect(getSetting(port, "missing")).resolves.toBeNull();
    await setSetting(port, "locale", "en");
    await expect(getSetting(port, "locale")).resolves.toBe("en");
    await setSetting(port, "locale", "fr");
    await expect(getSetting(port, "locale")).resolves.toBe("fr");
  });

  it("roundtrips filter state with every field", async () => {
    const port = new SqlitePort();
    const state: StoredFilterState = {
      query: "stoic",
      bookId: 3,
      authors: ["marcus aurelius", "seneca"],
      kinds: ["note"],
      favoritesOnly: true,
      editedOnly: true,
      tagIds: [3, 4],
      pageSize: 50,
      sortBy: "page",
      sortDir: "asc",
    };

    await saveFilterState(port, state);
    await expect(loadFilterState(port)).resolves.toEqual(state);
  });

  it("dedupes selected authors on load", async () => {
    const port = new SqlitePort();
    await saveFilterState(port, {
      query: "",
      bookId: null,
      authors: ["ana", "ana", "emile zola"],
      kinds: [],
      favoritesOnly: false,
      editedOnly: false,
      pageSize: 20,
    });

    await expect(loadFilterState(port)).resolves.toMatchObject({
      authors: ["ana", "emile zola"],
    });
  });

  it("defaults fields a payload stored before they existed", async () => {
    const port = new SqlitePort();
    await setSetting(
      port,
      SETTINGS_KEYS.filter,
      JSON.stringify({ query: "x", favoritesOnly: true, pageSize: 20, bookId: 3, kinds: ["note"] }),
    );

    await expect(loadFilterState(port)).resolves.toEqual({
      query: "x",
      bookId: 3,
      authors: [],
      kinds: ["note"],
      favoritesOnly: true,
      editedOnly: false,
      tagIds: [],
      pageSize: 20,
    });
  });

  it("migrates the legacy single-kind payload", async () => {
    const port = new SqlitePort();
    await setSetting(
      port,
      SETTINGS_KEYS.filter,
      JSON.stringify({ query: "", favoritesOnly: false, pageSize: 20, bookId: null, kind: "note" }),
    );
    await expect(loadFilterState(port)).resolves.toEqual({
      query: "",
      bookId: null,
      authors: [],
      kinds: ["note"],
      favoritesOnly: false,
      editedOnly: false,
      tagIds: [],
      pageSize: 20,
    });

    await setSetting(
      port,
      SETTINGS_KEYS.filter,
      JSON.stringify({ query: "", favoritesOnly: false, pageSize: 20, bookId: null, kind: null }),
    );
    await expect(loadFilterState(port)).resolves.toMatchObject({ kinds: [] });
  });

  it("rejects corrupt payloads instead of guessing", async () => {
    const port = new SqlitePort();
    const corrupt = [
      "not-json{{",
      payload({ pageSize: 999 }),
      payload({ kinds: ["bogus"] }),
      payload({ editedOnly: "yes" }),
      payload({ sortBy: "author" }),
      payload({ sortDir: "up" }),
      payload({ tagIds: "nope" }),
      payload({ tagIds: [1, "2"] }),
      payload({ authors: "nope" }),
      payload({ authors: ["ana", 2] }),
    ];

    for (const raw of corrupt) {
      await setSetting(port, SETTINGS_KEYS.filter, raw);
      await expect(loadFilterState(port)).resolves.toBeNull();
    }
  });
});

describe("search folding backfill against real SQLite", () => {
  async function seeded(): Promise<SqlitePort> {
    const port = new SqlitePort();
    await seedImport(
      port,
      [
        clipping({ title: "Café", content: "Café", content_hash: "bf-1" }),
        clipping({ content: "Removed", content_hash: "bf-2" }),
        clipping({ kind: "bookmark", content: null, content_hash: "bf-3" }),
      ],
      "file-backfill",
    );
    await port.execute("DELETE FROM clippings WHERE content_hash = 'bf-2'");
    await port.execute("UPDATE clippings SET content_folded = '', content_edited_folded = NULL");
    await port.execute("DELETE FROM settings WHERE key = $1", [SETTINGS_KEYS.searchFolding]);
    return port;
  }

  it("folds every clipping, never the word null, and writes the marker last", async () => {
    const port = await seeded();

    await backfillSearchFolding(port);

    expect(port.count("SELECT COUNT(*) AS n FROM clippings WHERE content_folded = 'cafe'")).toBe(1);
    expect(port.count("SELECT COUNT(*) AS n FROM clippings WHERE content_folded = ''")).toBe(1);
    await expect(getSetting(port, SETTINGS_KEYS.searchFolding)).resolves.toBe("1");

    const before = port.executedSql.length;
    await backfillSearchFolding(port);
    const repeated = port.executedSql.slice(before);
    expect(repeated).toHaveLength(1);
    expect(repeated[0]).toContain("FROM settings");
  });

  it("leaves the marker unset when a write fails and retries the whole backfill", async () => {
    const port = await seeded();

    await expect(backfillSearchFolding(new FlakyPort(port, 0))).rejects.toThrow("disk I/O error");
    await expect(getSetting(port, SETTINGS_KEYS.searchFolding)).resolves.toBeNull();

    await backfillSearchFolding(port);
    await expect(getSetting(port, SETTINGS_KEYS.searchFolding)).resolves.toBe("1");
    expect(port.count("SELECT COUNT(*) AS n FROM clippings WHERE content_folded = 'cafe'")).toBe(1);
  });
});

describe("books and tags against real SQLite", () => {
  async function seeded(): Promise<SqlitePort> {
    const port = new SqlitePort();
    await seedImport(
      port,
      [
        clipping({ title: "Dune", author: null, content_hash: "book-1" }),
        clipping({ title: "Dune", author: null, content_hash: "book-2" }),
        clipping({ title: "Emma", author: "Austen", content_hash: "book-3" }),
      ],
      "file-books",
    );
    return port;
  }

  it("renames a book, normalizes the author and keeps folded columns in step", async () => {
    const port = await seeded();

    await expect(renameBook(port, idOfBook(port, "Dune"), "  Café  ", "   ")).resolves.toEqual({
      status: "renamed",
    });
    expect(
      port.count(
        "SELECT COUNT(*) AS n FROM books WHERE title = 'Café' AND author IS NULL " +
          "AND title_folded = 'cafe' AND author_folded = ''",
      ),
    ).toBe(1);
  });

  it("reports a merge-required rename instead of a UNIQUE failure", async () => {
    const port = await seeded();
    const dune = idOfBook(port, "Dune");
    const emma = idOfBook(port, "Emma");

    await expect(renameBook(port, emma, "Dune", null)).resolves.toEqual({
      status: "merge-required",
      existingBookId: dune,
    });
    expect(port.count(`SELECT COUNT(*) AS n FROM books WHERE id = ${emma}`)).toBe(1);
  });

  it("rejects a blank title and reports a missing book", async () => {
    const port = await seeded();
    const before = port.count("SELECT COUNT(*) AS n FROM books");

    await expect(renameBook(port, idOfBook(port, "Dune"), "   ", null)).resolves.toEqual({
      status: "invalid",
    });
    expect(port.count("SELECT COUNT(*) AS n FROM books")).toBe(before);

    await expect(renameBook(port, 999, "Other", null)).resolves.toEqual({ status: "missing" });
  });

  it("rethrows an unexpected write failure", async () => {
    const port = await seeded();
    const flaky = new FlakyPort(port, 0);

    await expect(renameBook(flaky, idOfBook(port, "Dune"), "Other", null)).rejects.toThrow(
      "disk I/O error",
    );
  });

  it("merges books, keeps their clippings and refuses a missing target", async () => {
    const port = await seeded();
    const dune = idOfBook(port, "Dune");
    const emma = idOfBook(port, "Emma");

    await expect(mergeBooks(port, dune, emma)).resolves.toEqual({ status: "merged", moved: 2 });
    expect(port.count(`SELECT COUNT(*) AS n FROM books WHERE id = ${dune}`)).toBe(0);
    expect(port.count(`SELECT COUNT(*) AS n FROM clippings WHERE book_id = ${emma}`)).toBe(3);
    await expect(mergeBooks(port, emma, emma)).resolves.toEqual({ status: "merged", moved: 0 });
    await expect(mergeBooks(port, emma, 999)).resolves.toEqual({ status: "missing" });
  });

  it("reuses tags case-insensitively and refuses a blank name", async () => {
    const port = new SqlitePort();
    const first = await ensureTag(port, " Alpha ");

    expect(first).not.toBeNull();
    await expect(ensureTag(port, "alpha")).resolves.toBe(first);
    await expect(ensureTag(port, "   ")).resolves.toBeNull();
    expect(port.count("SELECT COUNT(*) AS n FROM tags")).toBe(1);
  });

  it("renames a tag, reports a collision and a missing tag", async () => {
    const port = new SqlitePort();
    const alpha = (await ensureTag(port, "alpha")) as number;
    const beta = (await ensureTag(port, "beta")) as number;

    await expect(renameTag(port, alpha, "BETA")).resolves.toEqual({
      status: "merge-required",
      existingTagId: beta,
    });
    await expect(renameTag(port, alpha, "  Gamma  ")).resolves.toEqual({ status: "renamed" });
    expect(port.count("SELECT COUNT(*) AS n FROM tags WHERE name = 'Gamma'")).toBe(1);
    await expect(renameTag(port, 999, "Other")).resolves.toEqual({ status: "missing" });
    await expect(renameTag(port, alpha, "   ")).resolves.toEqual({ status: "invalid" });
  });

  it("deletes a tag with its links and reports whether it existed", async () => {
    const port = new SqlitePort();
    await seedImport(port, [clipping({ content_hash: "tag-link-1" })]);
    const alpha = (await ensureTag(port, "alpha")) as number;
    await addClippingTag(port, idOfClipping(port, "tag-link-1"), alpha);

    await expect(deleteTag(port, alpha)).resolves.toBe(true);
    expect(port.count("SELECT COUNT(*) AS n FROM clipping_tags")).toBe(0);
    await expect(deleteTag(port, alpha)).resolves.toBe(false);
  });

  it("assigns a tag idempotently and removes only the requested link", async () => {
    const port = new SqlitePort();
    await seedImport(port, [clipping({ content_hash: "link-1" })]);
    const id = idOfClipping(port, "link-1");
    const alpha = (await ensureTag(port, "alpha")) as number;
    const beta = (await ensureTag(port, "beta")) as number;

    await addClippingTag(port, id, alpha);
    await addClippingTag(port, id, alpha);
    await addClippingTag(port, id, beta);
    expect(port.count("SELECT COUNT(*) AS n FROM clipping_tags")).toBe(2);

    await removeClippingTag(port, id, alpha);
    const tags = await listTags(port);
    expect(tags.map((tag) => [tag.name, tag.clipping_count])).toEqual([
      ["alpha", 0],
      ["beta", 1],
    ]);
  });

  it("lists tags by name with a live count and files with a live count", async () => {
    const port = new SqlitePort();
    await seedImport(
      port,
      [
        clipping({ title: "Book", content_hash: "count-1" }),
        clipping({ title: "Book", content_hash: "count-2" }),
      ],
      "file-counts",
    );
    const alpha = (await ensureTag(port, "Alpha")) as number;
    const beta = (await ensureTag(port, "beta")) as number;
    await addClippingTag(port, idOfClipping(port, "count-1"), alpha);
    await addClippingTag(port, idOfClipping(port, "count-1"), beta);
    await addClippingTag(port, idOfClipping(port, "count-2"), beta);

    await expect(listTags(port)).resolves.toEqual([
      { id: alpha, name: "Alpha", clipping_count: 1 },
      { id: beta, name: "beta", clipping_count: 2 },
    ]);

    const files = await listImportedFiles(port);
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({
      path: "/kindle/My Clippings.txt",
      clipping_count: 2,
    });

    await expect(removeImportedFile(port, files[0]?.id as number)).resolves.toEqual({
      clippings: 2,
      books: 1,
    });
    await expect(listImportedFiles(port)).resolves.toEqual([]);
  });
});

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
