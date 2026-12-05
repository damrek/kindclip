/** Locale, theme, palette, font scale, density, auto-backup, close-to-tray and autostart.
 *
 * The module owns the state, the fast localStorage cache that the pre-paint
 * script reads, and the DB hydration rules; the DOM application arrives as a
 * dependency so `hydrate` can be tested without a document. */
import { getDb, getSetting, SETTINGS_KEYS, setSetting } from "../db";
import { invoke } from "@tauri-apps/api/core";
import {
  applyFontFamily,
  applyFontScale,
  FONT_FAMILY_STORAGE_KEY,
  isFontFamily,
  loadFontFamily,
  loadFontScale,
  saveFontFamily,
  saveFontScale,
  type FontFamily,
  type FontScale,
} from "../font";
import {
  applyDensity,
  DENSITY_STORAGE_KEY,
  isDensity,
  loadDensity,
  saveDensity,
  type Density,
} from "../density";
import { logger } from "../log";
import { readStored, writeStored } from "../storage";
import { loadCloseToTray, saveCloseToTray } from "../windowMode";
import {
  isLocale,
  loadLocale,
  translate,
  type I18nKey,
  type Locale,
  type TranslateParams,
} from "../i18n";
import {
  isDarkPalette,
  isThemeMode,
  loadDarkPalette,
  loadThemeMode,
  saveDarkPalette,
  applyTheme,
  resolveTheme,
  saveThemeMode,
  systemPrefersDark,
  type DarkPalette,
  type ThemeMode,
} from "../theme";

const LOCALE_KEY = "kindclip-locale";
const FONT_KEY = "kindclip-font-scale";
const FONT_SCALES: FontScale[] = ["small", "medium", "large"];

export interface PreferencesDeps {
  getSetting: (key: string) => Promise<string | null>;
  setSetting: (key: string, value: string) => Promise<void>;
  getAutostart: () => Promise<boolean>;
  setAutostart: (enabled: boolean) => Promise<void>;
  /** Apply to the document element (or a stub in tests). */
  applyTheme: (mode: ThemeMode, palette: DarkPalette) => void;
  applyFontScale: (scale: FontScale) => void;
  applyFontFamily: (family: FontFamily) => void;
  applyDensity: (level: Density) => void;
  log: (scope: string, error: unknown) => void;
}

export function createPreferences(): Preferences {
  return new Preferences({
    getSetting: async (key) => getSetting(await getDb(), key),
    setSetting: async (key, value) => setSetting(await getDb(), key, value),
    getAutostart: () => invoke<boolean>("autostart_enabled"),
    setAutostart: (enabled) => invoke("set_autostart", { enabled }),
    applyTheme: (mode, palette) =>
      applyTheme(document.documentElement, resolveTheme(mode, systemPrefersDark(), palette)),
    applyFontScale: (scale) => applyFontScale(document.documentElement, scale),
    applyFontFamily: (family) => applyFontFamily(document.documentElement, family),
    applyDensity: (level) => applyDensity(document.documentElement, level),
    log: logger.error,
  });
}

export class Preferences {
  locale = $state<Locale>(loadLocale(readStored(LOCALE_KEY)));
  themeMode = $state<ThemeMode>(loadThemeMode());
  darkPalette = $state<DarkPalette>(loadDarkPalette());
  fontScale = $state<FontScale>(loadFontScale(readStored(FONT_KEY)));
  fontFamily = $state<FontFamily>(loadFontFamily(readStored(FONT_FAMILY_STORAGE_KEY)));
  density = $state<Density>(loadDensity(readStored(DENSITY_STORAGE_KEY)));
  /** Daily snapshot preference; on unless the user turned it off. */
  autoBackupEnabled = $state(true);
  closeToTray = $state(loadCloseToTray());
  autostart = $state(false);

  constructor(private readonly deps: PreferencesDeps) {}

  /** Bound translator, safe to pass around as a plain function. */
  t = (key: I18nKey, params?: TranslateParams): string =>
    translate(this.locale, key, params);

  /** Bound on purpose: App wires these straight into component props, and an
   * unbound method loses `this` the moment Svelte calls it as a callback. */
  setLocale = (next: Locale): void => {
    this.locale = next;
    writeStored(LOCALE_KEY, next);
    void this.persistSetting(SETTINGS_KEYS.locale, next);
    void this.persistSetting(
      SETTINGS_KEYS.reminderFallback,
      translate(next, "reminder.noContent"),
    );
  };

  setTheme = (next: ThemeMode): void => {
    this.themeMode = next;
    saveThemeMode(next); // fast cache for the pre-paint script
    this.applyCurrentTheme();
    void this.persistSetting(SETTINGS_KEYS.theme, next);
  };

  setDarkPalette = (next: DarkPalette): void => {
    this.darkPalette = next;
    saveDarkPalette(next);
    this.applyCurrentTheme();
    void this.persistSetting(SETTINGS_KEYS.darkPalette, next);
  };

  setFontScale = (next: FontScale): void => {
    this.fontScale = next;
    saveFontScale(next);
    this.deps.applyFontScale(next);
    void this.persistSetting(SETTINGS_KEYS.fontScale, next);
  };

  setFontFamily = (next: FontFamily): void => {
    this.fontFamily = next;
    saveFontFamily(next);
    this.deps.applyFontFamily(next);
    void this.persistSetting(SETTINGS_KEYS.fontFamily, next);
  };

  setDensity = (next: Density): void => {
    this.density = next;
    saveDensity(next);
    this.deps.applyDensity(next);
    void this.persistSetting(SETTINGS_KEYS.density, next);
  };

  setAutoBackup = (next: boolean): void => {
    this.autoBackupEnabled = next;
    void this.persistSetting(SETTINGS_KEYS.autoBackup, next ? "1" : "0");
  };

  setCloseToTray = (next: boolean): void => {
    this.closeToTray = next;
    saveCloseToTray(next);
  };

  setAutostart = (next: boolean): void => {
    const previous = this.autostart;
    this.autostart = next;
    void this.deps.setAutostart(next).catch((error) => {
      this.autostart = previous;
      this.deps.log("autostart-save", error);
    });
  };

  /** Reads the current state, so an `$effect` that calls it tracks both. */
  applyCurrentTheme(): void {
    this.deps.applyTheme(this.themeMode, this.darkPalette);
  }

  applyCurrentFont(): void {
    this.deps.applyFontScale(this.fontScale);
  }

  applyCurrentFontFamily(): void {
    this.deps.applyFontFamily(this.fontFamily);
  }

  applyCurrentDensity(): void {
    this.deps.applyDensity(this.density);
  }

  /** DB is the source of truth; the localStorage cache only seeds first paint.
   * Unknown or invalid stored values are replaced with the default in the DB. */
  async hydrate(): Promise<void> {
    try {
      const [dbLocale, dbTheme, dbPalette, dbFontScale, dbFontFamily, dbDensity, dbAutoBackup, dbAutostart] =
        await Promise.all([
          this.deps.getSetting(SETTINGS_KEYS.locale),
          this.deps.getSetting(SETTINGS_KEYS.theme),
          this.deps.getSetting(SETTINGS_KEYS.darkPalette),
          this.deps.getSetting(SETTINGS_KEYS.fontScale),
          this.deps.getSetting(SETTINGS_KEYS.fontFamily),
          this.deps.getSetting(SETTINGS_KEYS.density),
          this.deps.getSetting(SETTINGS_KEYS.autoBackup),
          this.deps.getAutostart().catch(() => false),
        ]);

      if (dbLocale !== null && isLocale(dbLocale)) {
        this.locale = dbLocale;
      } else {
        await this.deps.setSetting(SETTINGS_KEYS.locale, this.locale);
      }
      await this.deps.setSetting(
        SETTINGS_KEYS.reminderFallback,
        translate(this.locale, "reminder.noContent"),
      );

      if (isDarkPalette(dbPalette)) {
        this.darkPalette = dbPalette;
        saveDarkPalette(dbPalette);
      } else {
        await this.deps.setSetting(SETTINGS_KEYS.darkPalette, this.darkPalette);
      }

      if (isThemeMode(dbTheme)) {
        this.themeMode = dbTheme;
        saveThemeMode(dbTheme);
      } else {
        await this.deps.setSetting(SETTINGS_KEYS.theme, this.themeMode);
      }

      if (dbFontScale !== null && FONT_SCALES.includes(dbFontScale as FontScale)) {
        this.fontScale = dbFontScale as FontScale;
        saveFontScale(this.fontScale);
      } else {
        await this.deps.setSetting(SETTINGS_KEYS.fontScale, this.fontScale);
      }

      if (isFontFamily(dbFontFamily)) {
        this.fontFamily = dbFontFamily;
        saveFontFamily(dbFontFamily);
      } else {
        await this.deps.setSetting(SETTINGS_KEYS.fontFamily, this.fontFamily);
      }

      if (isDensity(dbDensity)) {
        this.density = dbDensity;
        saveDensity(dbDensity);
      } else {
        await this.deps.setSetting(SETTINGS_KEYS.density, this.density);
      }

      if (dbAutoBackup === "0") {
        this.autoBackupEnabled = false;
      } else {
        this.autoBackupEnabled = true;
        if (dbAutoBackup === null) {
          await this.deps.setSetting(SETTINGS_KEYS.autoBackup, "1");
        }
      }

      this.autostart = dbAutostart;

      this.applyCurrentTheme();
      this.applyCurrentFont();
      this.applyCurrentFontFamily();
      this.applyCurrentDensity();
    } catch (error) {
      // Non-fatal: the app works with the cached/default values.
      this.deps.log("preferences-load", error);
    }
  }

  /** Public so callers can store settings that live outside this module. */
  async persistSetting(key: string, value: string): Promise<void> {
    try {
      await this.deps.setSetting(key, value);
    } catch (error) {
      // Preferences must never break the UI.
      this.deps.log("preferences-save", error);
    }
  }
}
