import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return sourceFiles(path);
    }
    return /\.(ts|svelte)$/.test(path) && !path.endsWith(".test.ts") ? [path] : [];
  });
}

function registeredCommands(): Set<string> {
  const lib = readFileSync(join(root, "src-tauri/src/lib.rs"), "utf8");
  return new Set([...lib.matchAll(/commands::([a-z_]+)/g)].map((match) => match[1]));
}

function invokedCommands(): Set<string> {
  const names = sourceFiles(join(root, "src")).flatMap((path) => {
    const source = readFileSync(path, "utf8");
    return [...source.matchAll(/invoke(?:<[^>]*>)?\(\s*"([a-z_]+)"/g)].map((match) => match[1]);
  });
  return new Set(names);
}

describe("IPC command contract", () => {
  it("invokes only commands registered by the Rust shell", () => {
    const registered = registeredCommands();
    const missing = [...invokedCommands()].filter((name) => !registered.has(name));

    expect(missing).toEqual([]);
  });

  it("keeps every registered command reachable from the frontend", () => {
    const invoked = invokedCommands();
    const unreachable = [...registeredCommands()].filter((name) => !invoked.has(name));

    expect(unreachable).toEqual([]);
  });
});
