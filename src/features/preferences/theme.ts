/**
 * Theme selection: a light/dark mode axis plus a dark palette axis.
 *
 * Both are applied as attributes on the document element:
 * - `data-mode`    "light" | "dark" — drives `color-scheme` and `dark:`
 * - `data-palette` palette id       — drives the token block in app.css
 *
 * Keeping them separate keeps "system" honest: the OS decides the mode, the
 * user still decides which dark palette that mode renders.
 */
import { readStored, writeStored } from "../../shared/storage";

export type ThemeMode = "system" | "light" | "dark";
export type DarkPalette =
  | "atom-one-dark"
  | "darcula"
  | "nord"
  | "solarized-dark"
  | "rose-pine"
  | "gruvbox-dark"
  | "tokyo-night";
export type ThemePalette = DarkPalette | "light";
export type EffectiveMode = "light" | "dark";

export interface ResolvedTheme {
  mode: EffectiveMode;
  palette: ThemePalette;
}

export const THEME_MODES: ThemeMode[] = ["system", "light", "dark"];
export const DARK_PALETTES: DarkPalette[] = [
  "atom-one-dark",
  "darcula",
  "nord",
  "solarized-dark",
  "rose-pine",
  "gruvbox-dark",
  "tokyo-night",
];
export const DEFAULT_DARK_PALETTE: DarkPalette = "atom-one-dark";

/** Display names. Palette names are proper nouns, so they stay untranslated. */
export const DARK_PALETTE_NAMES: Record<DarkPalette, string> = {
  "atom-one-dark": "Atom One Dark",
  darcula: "Darcula",
  nord: "Nord",
  "solarized-dark": "Solarized Dark",
  "rose-pine": "Rosé Pine",
  "gruvbox-dark": "Gruvbox Dark",
  "tokyo-night": "Tokyo Night",
};

const MODE_STORAGE_KEY = "kindclip-theme";
const PALETTE_STORAGE_KEY = "kindclip-dark-palette";

export function isThemeMode(value: unknown): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

export function isDarkPalette(value: unknown): value is DarkPalette {
  return (
    typeof value === "string" && (DARK_PALETTES as readonly string[]).includes(value)
  );
}

/** Mode picks light/dark; the palette only matters when the result is dark. */
export function resolveTheme(
  mode: ThemeMode,
  systemDark: boolean,
  palette: DarkPalette,
): ResolvedTheme {
  const effective: EffectiveMode =
    mode === "light" ? "light" : mode === "dark" ? "dark" : systemDark ? "dark" : "light";
  return {
    mode: effective,
    palette: effective === "light" ? "light" : palette,
  };
}

/** Add/replace the attributes Tailwind's variant and app.css key on. */
export function applyTheme(element: HTMLElement, resolved: ResolvedTheme): void {
  element.dataset.mode = resolved.mode;
  element.dataset.palette = resolved.palette;
}

export function loadThemeMode(): ThemeMode {
  const stored = readStored(MODE_STORAGE_KEY);
  return isThemeMode(stored) ? stored : "system";
}

export function saveThemeMode(mode: ThemeMode): void {
  writeStored(MODE_STORAGE_KEY, mode);
}

export function loadDarkPalette(): DarkPalette {
  const stored = readStored(PALETTE_STORAGE_KEY);
  return isDarkPalette(stored) ? stored : DEFAULT_DARK_PALETTE;
}

export function saveDarkPalette(palette: DarkPalette): void {
  writeStored(PALETTE_STORAGE_KEY, palette);
}

export function systemPrefersDark(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}
