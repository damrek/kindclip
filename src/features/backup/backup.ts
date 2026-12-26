import { invoke } from "@tauri-apps/api/core";
import Database from "@tauri-apps/plugin-sql";
import { inspectBackup, type BackupInfo, type DbPort } from "../../shared/db";

/** File extension offered by the native backup and restore dialogs. */
export const BACKUP_EXTENSION = "db";

/** Local calendar date as `YYYY-MM-DD`.
 *
 * The file name itself belongs to Rust (`backup_file_name`), so the frontend
 * can never compose a name the backend would reject. */
export function backupDate(now: Date = new Date()): string {
  const pad2 = (value: number): string => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

/** Last segment of a path, supporting both `/` and `\` separators. */
export function baseName(path: string): string {
  const index = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return index >= 0 ? path.slice(index + 1) : path;
}

export const AUTO_BACKUP_KEEP = 7;

/** One automatic snapshot as listed by Rust, newest first. */
export interface AutoBackup {
  name: string;
  path: string;
  size: number;
}

/** Paths returned by the `prepare_auto_backup` command. */
export interface AutoBackupPaths {
  dir: string;
  finalPath: string;
  tempPath: string;
}

/** What the retention prune removed; failures never fail startup. */
export interface AutoBackupPruneReport {
  deleted: number;
  failed: number;
  tempsDeleted: number;
}

const AUTO_BACKUP_NAME = /^kindclip-backup-\d{4}-\d{2}-\d{2}\.db$/;

export function isAutoBackupName(name: string): boolean {
  return AUTO_BACKUP_NAME.test(name);
}

/**
 * Whether this launch still owes today's snapshot. A file with today's name
 * already there counts, including a manual backup the user saved into the
 * automatic folder.
 */
export function autoBackupDue(names: string[], today: string): boolean {
  return !names.includes(today);
}

/**
 * Snapshot names the retention policy may delete: dated names only, oldest
 * first, and never the newest `keep` files. The newest snapshot survives even
 * when the caller asks to keep nothing.
 */
export function selectAutoBackupsToDelete(
  names: string[],
  keep: number = AUTO_BACKUP_KEEP,
): string[] {
  const dated = [...new Set(names.filter(isAutoBackupName))].sort();
  const protectedCount = Math.min(Math.max(1, keep), dated.length);
  return dated.slice(0, dated.length - protectedCount);
}

/** `YYYY-MM-DD` label of an automatic snapshot; empty for another name. */
export function autoBackupDate(name: string): string {
  return isAutoBackupName(name) ? name.slice(16, 26) : "";
}

/** Compact size for the restore list; decimal dot, language-neutral units. */
export function formatBackupSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Open connection to a snapshot; closeable so validation never leaks a pool. */
export interface BackupDb extends DbPort {
  close(): Promise<boolean>;
}

/** Seams of the snapshot inspection, injectable for tests. */
export interface BackupFileDeps {
  check: (path: string) => Promise<number>;
  load: (url: string) => Promise<BackupDb>;
}

/** Production deps: Rust header check + a second plugin-sql connection. */
export function tauriBackupFileDeps(): BackupFileDeps {
  return {
    check: (path) => invoke<number>("validate_backup_file", { path }),
    load: (url) => Database.load(url),
  };
}

/**
 * Validate a snapshot file the user picked, without touching the live
 * database: the Rust command rejects non-SQLite files first (so plugin-sql
 * never creates an empty database), then the file is opened read-only in
 * practice and always closed.
 */
export async function inspectBackupFile(
  path: string,
  currentSchemaVersion: number,
  deps: BackupFileDeps = tauriBackupFileDeps(),
): Promise<BackupInfo> {
  await deps.check(path);
  const db = await deps.load(`sqlite:${path}`);
  try {
    return await inspectBackup(db, currentSchemaVersion);
  } finally {
    await db.close();
  }
}
