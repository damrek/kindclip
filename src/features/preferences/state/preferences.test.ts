import { describe, expect, it, vi } from "vitest";
import { Preferences, type PreferencesDeps } from "./preferences.svelte";
import { SETTINGS_KEYS } from "../../../shared/db";
import { loadFontFamily } from "../font";
import { readStored } from "../../../shared/storage";

function fakeDeps(stored: Record<string, string> = {}) {
  const settings = new Map(Object.entries(stored));
  const applied: Array<{ kind: string; value: string }> = [];
  const autostart = { enabled: false, writes: [] as boolean[] };
  const deps: PreferencesDeps = {
    getSetting: async (key) => settings.get(key) ?? null,
    setSetting: async (key, value) => {
      settings.set(key, value);
    },
    getAutostart: async () => autostart.enabled,
    setAutostart: async (enabled) => {
      autostart.enabled = enabled;
      autostart.writes.push(enabled);
    },
    applyTheme: (mode, palette) => applied.push({ kind: "theme", value: `${mode}:${palette}` }),
    applyFontScale: (scale) => applied.push({ kind: "font", value: scale }),
    applyFontFamily: (family) => applied.push({ kind: "fontFamily", value: family }),
    applyDensity: (level) => applied.push({ kind: "density", value: level }),
    log: () => {},
  };
  return { deps, settings, applied, autostart };
}

describe("Preferences.hydrate", () => {
  it("applies valid stored values without rewriting them", async () => {
    const { deps, settings, applied } = fakeDeps({
      [SETTINGS_KEYS.locale]: "fr",
      [SETTINGS_KEYS.theme]: "dark",
      [SETTINGS_KEYS.darkPalette]: "nord",
      [SETTINGS_KEYS.fontScale]: "large",
      [SETTINGS_KEYS.fontFamily]: "system",
      [SETTINGS_KEYS.density]: "compact",
      [SETTINGS_KEYS.autoBackup]: "0",
    });
    const prefs = new Preferences(deps);
    await prefs.hydrate();

    expect(prefs.locale).toBe("fr");
    expect(prefs.themeMode).toBe("dark");
    expect(prefs.darkPalette).toBe("nord");
    expect(prefs.fontScale).toBe("large");
    expect(prefs.fontFamily).toBe("system");
    expect(prefs.density).toBe("compact");
    expect(prefs.autoBackupEnabled).toBe(false);
    expect(applied).toContainEqual({ kind: "theme", value: "dark:nord" });
    expect(applied).toContainEqual({ kind: "font", value: "large" });
    expect(applied).toContainEqual({ kind: "fontFamily", value: "system" });
    expect(applied).toContainEqual({ kind: "density", value: "compact" });
    expect(settings.get(SETTINGS_KEYS.theme)).toBe("dark");
  });

  it("keeps the outer steps of the size ladder stored in the DB", async () => {
    const { deps, settings, applied } = fakeDeps({ [SETTINGS_KEYS.fontScale]: "xl" });
    const prefs = new Preferences(deps);
    await prefs.hydrate();

    expect(prefs.fontScale).toBe("xl");
    expect(applied).toContainEqual({ kind: "font", value: "xl" });
    expect(settings.get(SETTINGS_KEYS.fontScale)).toBe("xl");
  });

  it("replaces unknown values with the defaults", async () => {
    const { deps, settings } = fakeDeps({
      [SETTINGS_KEYS.locale]: "klingon",
      [SETTINGS_KEYS.theme]: "neon",
      [SETTINGS_KEYS.darkPalette]: "neon",
      [SETTINGS_KEYS.fontScale]: "huge",
      [SETTINGS_KEYS.fontFamily]: "comic",
      [SETTINGS_KEYS.density]: "crowded",
    });
    const prefs = new Preferences(deps);
    await prefs.hydrate();

    expect(settings.get(SETTINGS_KEYS.locale)).toBe(prefs.locale);
    expect(settings.get(SETTINGS_KEYS.theme)).toBe(prefs.themeMode);
    expect(settings.get(SETTINGS_KEYS.darkPalette)).toBe(prefs.darkPalette);
    expect(settings.get(SETTINGS_KEYS.fontScale)).toBe(prefs.fontScale);
    expect(settings.get(SETTINGS_KEYS.fontFamily)).toBe("inter");
    expect(settings.get(SETTINGS_KEYS.density)).toBe(prefs.density);
    expect(prefs.fontScale).not.toBe("huge");
    expect(prefs.fontFamily).toBe("inter");
    expect(prefs.density).toBe("comfortable");
  });

  it("defaults the auto-backup preference to on and records it", async () => {
    const { deps, settings } = fakeDeps();
    const prefs = new Preferences(deps);
    await prefs.hydrate();

    expect(prefs.autoBackupEnabled).toBe(true);
    expect(settings.get(SETTINGS_KEYS.autoBackup)).toBe("1");
  });

  it("records the notification fallback in the active language", async () => {
    const { deps, settings } = fakeDeps({ [SETTINGS_KEYS.locale]: "en" });
    const prefs = new Preferences(deps);
    await prefs.hydrate();

    expect(settings.get(SETTINGS_KEYS.reminderFallback)).toBe("Reminder");
  });

  it("reads the current autostart state", async () => {
    const { deps, autostart } = fakeDeps();
    autostart.enabled = true;
    const prefs = new Preferences(deps);
    await prefs.hydrate();

    expect(prefs.autostart).toBe(true);
  });

  it("toggles autostart and rolls back when the system refuses", async () => {
    const { deps, autostart } = fakeDeps();
    const prefs = new Preferences(deps);

    prefs.setAutostart(true);
    expect(prefs.autostart).toBe(true);
    expect(autostart.writes).toEqual([true]);

    deps.setAutostart = async () => {
      throw new Error("denied");
    };
    prefs.setAutostart(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(prefs.autostart).toBe(true);
  });

  it("closes to tray only when the user enables it", () => {
    const { deps } = fakeDeps();
    const prefs = new Preferences(deps);

    expect(prefs.closeToTray).toBe(false);
    prefs.setCloseToTray(true);
    expect(prefs.closeToTray).toBe(true);
    prefs.setCloseToTray(false);
    expect(prefs.closeToTray).toBe(false);
  });

  it("translates with the hydrated locale", async () => {
    const { deps } = fakeDeps({ [SETTINGS_KEYS.locale]: "en" });
    const prefs = new Preferences(deps);
    await prefs.hydrate();

    expect(prefs.t("header.import")).toBe("Import");
  });

  it("caches the font family before the DB agrees", () => {
    const cache = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => cache.get(key) ?? null,
      setItem: (key: string, value: string) => void cache.set(key, value),
    });
    try {
      const { deps } = fakeDeps();
      const prefs = new Preferences(deps);

      prefs.setFontFamily("system");

      expect(loadFontFamily(readStored("kindclip-font-family"))).toBe("system");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("survives a failing settings port", async () => {
    const deps: PreferencesDeps = {
      getSetting: async () => {
        throw new Error("db down");
      },
      setSetting: async () => {},
      getAutostart: async () => {
        throw new Error("autostart down");
      },
      setAutostart: async () => {},
      applyTheme: () => {},
      applyFontScale: () => {},
      applyFontFamily: () => {},
      applyDensity: () => {},
      log: () => {},
    };
    const prefs = new Preferences(deps);
    await expect(prefs.hydrate()).resolves.toBeUndefined();
    expect(["es", "en", "fr", "de", "it"]).toContain(prefs.locale);
  });
});

describe("Preferences mutators as plain callbacks", () => {
  it("survives being passed unbound, the way a Svelte prop does", () => {
    const { deps, applied } = fakeDeps();
    const prefs = new Preferences(deps);
    // `onTheme={prefs.setTheme}` hands Svelte a receiver-less function;
    // destructuring reproduces exactly that call shape.
    const {
      setLocale,
      setTheme,
      setDarkPalette,
      setFontScale,
      setFontFamily,
      setDensity,
      setAutoBackup,
      setCloseToTray,
      setAutostart,
    } = prefs;

    expect(() => setLocale("en")).not.toThrow();
    expect(() => setTheme("dark")).not.toThrow();
    expect(() => setDarkPalette("nord")).not.toThrow();
    expect(() => setFontScale("large")).not.toThrow();
    expect(() => setFontFamily("system")).not.toThrow();
    expect(() => setDensity("spacious")).not.toThrow();
    expect(() => setAutoBackup(false)).not.toThrow();
    expect(() => setCloseToTray(false)).not.toThrow();
    expect(() => setAutostart(true)).not.toThrow();

    expect(prefs.themeMode).toBe("dark");
    expect(prefs.darkPalette).toBe("nord");
    expect(prefs.fontScale).toBe("large");
    expect(prefs.fontFamily).toBe("system");
    expect(prefs.density).toBe("spacious");
    expect(prefs.autoBackupEnabled).toBe(false);
    expect(applied).toContainEqual({ kind: "theme", value: "dark:nord" });
    expect(applied).toContainEqual({ kind: "font", value: "large" });
    expect(applied).toContainEqual({ kind: "fontFamily", value: "system" });
    expect(applied).toContainEqual({ kind: "density", value: "spacious" });
  });
});
