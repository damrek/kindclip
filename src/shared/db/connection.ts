import { backfillSearchFolding } from "./backfill";
import type { DbPort } from "./port";
import type Database from "@tauri-apps/plugin-sql";

const DB_URL = "sqlite:kindclip.db";

let dbPromise: Promise<DbPort> | null = null;
let dbHandle: Database | null = null;

/** Shared plugin-sql connection (preloaded + migrated at startup). */
export function getDb(): Promise<DbPort> {
  if (!dbPromise) {
    dbPromise = (async () => {
      try {
        const { default: Database } = await import("@tauri-apps/plugin-sql");
        const db = await Database.load(DB_URL);
        dbHandle = db;
        const port: DbPort = {
          select: <T>(sql: string, params?: unknown[]) => db.select<T>(sql, params),
          execute: (sql: string, params?: unknown[]) => db.execute(sql, params),
        };
        await backfillSearchFolding(port);
        return port;
      } catch (error) {
        dbPromise = null;
        const handle = dbHandle;
        dbHandle = null;
        if (handle) {
          await handle.close().catch(() => {});
        }
        throw error;
      }
    })();
  }
  return dbPromise;
}

/** Close the shared pool so the database file can be replaced by a restore;
 * the next `getDb()` opens a fresh connection. */
export async function closeDb(): Promise<void> {
  const handle = dbHandle;
  dbHandle = null;
  dbPromise = null;
  if (handle) {
    await handle.close();
  }
}
