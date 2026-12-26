import { describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import {
  pickDroppedFile,
  runImportFlow,
  runImportFromPath,
  tauriImportDeps,
  type ImportDeps,
} from "./importer";
import { translate, type I18nKey } from "../../shared/i18n";
import type { ClippingDto } from "../../shared/types";
import type { DbPort } from "../../shared/db";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

function dto(hash: string): ClippingDto {
  return {
    title: "B",
    author: null,
    kind: "highlight",
    page: 1,
    location: "1",
    added_on_raw: "r",
    added_on: null,
    content: "c",
    content_hash: hash,
  };
}

/** Fake port backing the import orchestration (empty library). */
function fakePort(): DbPort {
  let nextId = 1;
  return {
    select: async () => [],
    execute: async (sql, params) => {
      // A real SQLite reports the rows it inserted: 11 params per clipping row.
      if (sql.startsWith("INSERT INTO clippings")) {
        return { lastInsertId: nextId++, rowsAffected: (params?.length ?? 0) / 11 };
      }
      return { lastInsertId: nextId++, rowsAffected: 1 };
    },
  };
}

describe("runImportFlow", () => {
  it("returns cancelled when no file is picked", async () => {
    const deps: ImportDeps = {
      pickFile: async () => null,
      parseFile: async () => {
        throw new Error("must not be called");
      },
      getPort: async () => fakePort(),
    };
    await expect(runImportFlow(deps, () => {})).resolves.toEqual({ status: "cancelled" });
  });

  it("returns empty when the file has no clippings", async () => {
    const deps: ImportDeps = {
      pickFile: async () => "/tmp/empty.txt",
      parseFile: async (path) => ({ path, fileHash: "h", clippings: [], skipped: 0 }),
      getPort: async () => fakePort(),
    };
    await expect(runImportFlow(deps, () => {})).resolves.toEqual({
      status: "empty",
      path: "/tmp/empty.txt",
      skipped: 0,
    });
  });

  it("reports the skipped count on an empty import", async () => {
    const deps: ImportDeps = {
      pickFile: async () => "/tmp/unreadable.txt",
      parseFile: async (path) => ({ path, fileHash: "h", clippings: [], skipped: 12 }),
      getPort: async () => fakePort(),
    };
    await expect(runImportFlow(deps, () => {})).resolves.toEqual({
      status: "empty",
      path: "/tmp/unreadable.txt",
      skipped: 12,
    });
  });

  it("imports parsed clippings and reports progress", async () => {
    const progress: Array<[number, number]> = [];
    const deps: ImportDeps = {
      pickFile: async () => "/tmp/My Clippings.txt",
      parseFile: async (path) => ({
        path,
        fileHash: "h",
        clippings: [dto("a"), dto("b")],
        skipped: 3,
      }),
      getPort: async () => fakePort(),
    };
    const outcome = await runImportFlow(deps, (done, total) => progress.push([done, total]));
    expect(outcome.status).toBe("done");
    if (outcome.status === "done") {
      expect(outcome.report.inserted).toBe(2);
      expect(outcome.report.total).toBe(2);
      expect(outcome.report.skipped).toBe(3);
    }
    expect(progress).toEqual([
      [1, 2],
      [2, 2],
    ]);
  });

  it("propagates parse errors", async () => {
    const deps: ImportDeps = {
      pickFile: async () => "/tmp/broken.txt",
      parseFile: async () => {
        throw new Error("cannot read file");
      },
      getPort: async () => fakePort(),
    };
    await expect(runImportFlow(deps, () => {})).rejects.toThrow("cannot read file");
  });
});

describe("runImportFromPath", () => {
  it("imports the given path without opening the picker", async () => {
    const picked: string[] = [];
    const deps: ImportDeps = {
      pickFile: async () => {
        picked.push("picker");
        return null;
      },
      parseFile: async (path) => ({ path, fileHash: "h", clippings: [dto("a")], skipped: 0 }),
      getPort: async () => fakePort(),
    };
    const outcome = await runImportFromPath(deps, "/tmp/dropped.txt", () => {});
    expect(outcome.status).toBe("done");
    if (outcome.status === "done") {
      expect(outcome.report.inserted).toBe(1);
    }
    expect(picked).toEqual([]);
  });

  it("reports an empty dropped file with its path", async () => {
    const deps: ImportDeps = {
      pickFile: async () => null,
      parseFile: async (path) => ({ path, fileHash: "h", clippings: [], skipped: 4 }),
      getPort: async () => fakePort(),
    };
    await expect(runImportFromPath(deps, "/tmp/dropped.txt", () => {})).resolves.toEqual({
      status: "empty",
      path: "/tmp/dropped.txt",
      skipped: 4,
    });
  });
});

describe("pickDroppedFile", () => {
  it("returns the first .txt path, ignoring other files", () => {
    expect(
      pickDroppedFile(["/tmp/cover.jpg", "/tmp/My Clippings.txt", "/tmp/other.txt"]),
    ).toBe("/tmp/My Clippings.txt");
  });

  it("matches the .txt extension case-insensitively", () => {
    expect(pickDroppedFile(["/tmp/My Clippings.TXT"])).toBe("/tmp/My Clippings.TXT");
  });

  it("returns null when the drop carries no text file", () => {
    expect(pickDroppedFile(["/tmp/cover.jpg", "/tmp/notes.md"])).toBeNull();
  });

  it("returns null for an empty drop", () => {
    expect(pickDroppedFile([])).toBeNull();
  });
});

describe("tauriImportDeps", () => {
  it("asks Rust for the native picker with the active locale", async () => {
    const t = (key: I18nKey): string => translate("en", key);
    vi.mocked(invoke).mockResolvedValueOnce("/tmp/picked.txt");
    const deps = tauriImportDeps(t);
    await expect(deps.pickFile()).resolves.toBe("/tmp/picked.txt");
    expect(invoke).toHaveBeenCalledWith("pick_path", {
      kind: "importFile",
      title: "Import My Clippings.txt",
      filterName: "Text",
      extension: "txt",
    });
  });
});
