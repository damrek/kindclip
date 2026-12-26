import { describeError } from "../errors";
import type { DbPort } from "./port";

export interface BackupInfo {
  schemaVersion: number;
  clippings: number;
  books: number;
  tags: number;
}

export type BackupErrorCode = "not-kindclip" | "newer-version" | "corrupt";

export class BackupError extends Error {
  readonly code: BackupErrorCode;

  constructor(code: BackupErrorCode, message: string) {
    super(message);
    this.name = "BackupError";
    this.code = code;
  }
}

export function isBackupError(error: unknown): error is BackupError {
  return error instanceof BackupError;
}

const REQUIRED_TABLES = [
  "files",
  "books",
  "clippings",
  "favorites",
  "tags",
  "clipping_tags",
  "settings",
  "_sqlx_migrations",
];

async function countRows(port: DbPort, table: string): Promise<number> {
  const rows = await port.select<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`);
  return Number(rows[0]?.n ?? 0);
}

export async function schemaVersion(port: DbPort): Promise<number> {
  const rows = await port.select<{ version: number | null }>(
    "SELECT MAX(version) AS version FROM _sqlx_migrations WHERE success = 1",
  );
  return Number(rows[0]?.version ?? 0);
}

export async function inspectBackup(
  port: DbPort,
  currentSchemaVersion: number,
): Promise<BackupInfo> {
  let integrity: { integrity_check: string }[];
  try {
    integrity = await port.select<{ integrity_check: string }>("PRAGMA integrity_check");
  } catch (error) {
    throw new BackupError("corrupt", describeError(error));
  }
  if (integrity.length !== 1 || integrity[0]?.integrity_check !== "ok") {
    throw new BackupError(
      "corrupt",
      integrity.map((row) => row.integrity_check).join("; ") || "integrity check failed",
    );
  }

  const tables = await port.select<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table'",
  );
  const present = new Set(tables.map((row) => row.name));
  const missing = REQUIRED_TABLES.filter((name) => !present.has(name));
  if (missing.length > 0) {
    throw new BackupError("not-kindclip", `missing tables: ${missing.join(", ")}`);
  }

  const failed = await port.select<{ n: number }>(
    "SELECT COUNT(*) AS n FROM _sqlx_migrations WHERE success = 0",
  );
  if (Number(failed[0]?.n ?? 0) > 0) {
    throw new BackupError("corrupt", "the snapshot has a failed migration");
  }

  const version = await schemaVersion(port);
  if (version < 1) {
    throw new BackupError("not-kindclip", "the snapshot has no applied migrations");
  }
  if (version > currentSchemaVersion) {
    throw new BackupError(
      "newer-version",
      `snapshot schema ${version} is newer than ${currentSchemaVersion}`,
    );
  }

  return {
    schemaVersion: version,
    clippings: await countRows(port, "clippings"),
    books: await countRows(port, "books"),
    tags: await countRows(port, "tags"),
  };
}
