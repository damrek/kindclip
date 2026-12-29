import { describe, expect, it, vi } from "vitest";

const invoke = vi.fn();
vi.mock("@tauri-apps/api/core", () => ({
  invoke: (...args: unknown[]) => invoke(...args),
}));
vi.mock("@tauri-apps/plugin-sql", () => ({ default: { load: vi.fn() } }));

import { inspectBackupFile, tauriBackupFileDeps } from "../backup";
import { tauriSnapshotBackend } from "./snapshot.svelte";

describe("snapshot backend wiring", () => {
  it("picks the restore file through the Rust dialog as a backupOpen grant", async () => {
    invoke.mockResolvedValueOnce("/tmp/picked.db");
    await expect(tauriSnapshotBackend().openDialog("Backup")).resolves.toBe("/tmp/picked.db");
    expect(invoke).toHaveBeenLastCalledWith("pick_path", {
      kind: "backupOpen",
      filterName: "Backup",
      extension: "db",
    });
  });

  it("keeps the manual save dialog on the backupFile grant", async () => {
    invoke.mockResolvedValueOnce("/tmp/out.db");
    await tauriSnapshotBackend().saveDialog("/tmp/out.db", "Backup");
    expect(invoke).toHaveBeenLastCalledWith("pick_path", {
      kind: "backupFile",
      filterName: "Backup",
      extension: "db",
      defaultPath: "/tmp/out.db",
    });
  });

  it("writes the snapshot through the grant-checked Rust command", async () => {
    invoke.mockResolvedValue(undefined);
    await tauriSnapshotBackend().writeSnapshot("/tmp/out.db");
    expect(invoke).toHaveBeenLastCalledWith("write_backup_file", {
      path: "/tmp/out.db",
    });
  });

  it("restores and validates with backupPath/path only", async () => {
    invoke.mockResolvedValue(undefined);
    await tauriSnapshotBackend().restore("/tmp/s.db");
    expect(invoke).toHaveBeenLastCalledWith("restore_database_file", {
      backupPath: "/tmp/s.db",
    });
    await tauriBackupFileDeps().check("/tmp/s.db");
    expect(invoke).toHaveBeenLastCalledWith("validate_backup_file", { path: "/tmp/s.db" });
  });

  it("never loads the file when the Rust header check rejects it", async () => {
    const load = vi.fn();
    const check = vi.fn(async () => {
      throw new Error("not chosen");
    });
    await expect(
      inspectBackupFile("/tmp/foreign.db", 6, { check, load }),
    ).rejects.toThrow("not chosen");
    expect(load).not.toHaveBeenCalled();
  });
});
