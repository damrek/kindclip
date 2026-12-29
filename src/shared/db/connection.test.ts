import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const load = vi.hoisted(() => vi.fn());
const invoke = vi.hoisted(() => vi.fn());

vi.mock("@tauri-apps/plugin-sql", () => ({ default: { load } }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

import { closeDb, getDb } from "./connection";

function database(marker = true) {
  return {
    select: vi.fn(async (sql: string) =>
      sql.includes("FROM settings") && marker ? [{ value: "1" }] : [],
    ),
    execute: vi.fn(async () => ({ rowsAffected: 0 })),
    close: vi.fn(async () => true),
  };
}

describe("shared connection", () => {
  beforeEach(() => {
    load.mockReset();
    invoke.mockReset();
    invoke.mockResolvedValue("sqlite:kindclip-dev.db");
  });

  afterEach(async () => {
    await closeDb();
  });

  it("loads once for concurrent callers and closes before reopening", async () => {
    const first = database();
    const second = database();
    load.mockResolvedValueOnce(first).mockResolvedValueOnce(second);

    const [a, b] = await Promise.all([getDb(), getDb()]);
    expect(a).toBe(b);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith("sqlite:kindclip-dev.db");

    await closeDb();
    expect(first.close).toHaveBeenCalledTimes(1);

    const reopened = await getDb();
    expect(reopened).not.toBe(a);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("retries after the backfill fails instead of caching the rejection", async () => {
    const broken = database();
    broken.select.mockRejectedValueOnce(new Error("disk I/O error"));
    const healthy = database();
    load.mockResolvedValueOnce(broken).mockResolvedValueOnce(healthy);

    await expect(getDb()).rejects.toThrow("disk I/O error");
    expect(broken.close).toHaveBeenCalledTimes(1);

    await expect(getDb()).resolves.toBeDefined();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("retries after the database itself fails to open", async () => {
    const healthy = database();
    load.mockRejectedValueOnce(new Error("database is locked")).mockResolvedValueOnce(healthy);

    await expect(getDb()).rejects.toThrow("database is locked");
    await expect(getDb()).resolves.toBeDefined();
    expect(load).toHaveBeenCalledTimes(2);
  });
});
