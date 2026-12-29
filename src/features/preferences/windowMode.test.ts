import { afterEach, describe, expect, it, vi } from "vitest";
import { loadCloseToTray, saveCloseToTray } from "./windowMode";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("windowMode", () => {
  it("keeps close-to-tray off until the user enables it", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    });

    expect(loadCloseToTray()).toBe(false);

    saveCloseToTray(true);
    expect(loadCloseToTray()).toBe(true);

    saveCloseToTray(false);
    expect(loadCloseToTray()).toBe(false);
  });
});
