import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { importParsedClippings, type DbPort } from "../shared/db";
import type { ClippingDto } from "../shared/types";

const MIGRATIONS = [
  "001_init.sql",
  "002_settings.sql",
  "003_note_editing.sql",
  "004_tags.sql",
  "005_search_folding.sql",
  "006_reminders.sql",
  "007_search_indexes.sql",
];

function schema(): string {
  return MIGRATIONS.map((name) =>
    readFileSync(new URL(`../../src-tauri/migrations/${name}`, import.meta.url), "utf8"),
  ).join("\n");
}

type BoundValue = string | number | null;

function boundValue(raw: unknown): BoundValue {
  return typeof raw === "number" || typeof raw === "string"
    ? raw
    : raw === null || raw === undefined
      ? null
      : String(raw);
}

export class SqlitePort implements DbPort {
  readonly executedSql: string[] = [];
  private readonly db = new DatabaseSync(":memory:");

  constructor() {
    this.db.exec(schema());
  }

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

export class FlakyPort implements DbPort {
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

export function idOfClipping(port: SqlitePort, contentHash: string): number {
  return port.count(`SELECT id AS n FROM clippings WHERE content_hash = '${contentHash}'`);
}

export function idOfBook(port: SqlitePort, title: string): number {
  return port.count(`SELECT id AS n FROM books WHERE title = '${title}'`);
}

export async function seedImport(
  port: SqlitePort,
  clippings: ClippingDto[],
  fileHash = "file-1",
): Promise<void> {
  await importParsedClippings(
    port,
    { path: "/kindle/My Clippings.txt", fileHash, clippings, skipped: 0 },
    () => {},
  );
}
