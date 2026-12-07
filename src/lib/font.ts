import { writeStored } from "./storage";

export type FontScale = "xs" | "small" | "medium" | "large" | "xl";
export type FontFamily = "inter" | "system";

export const FONT_SCALES: FontScale[] = ["xs", "small", "medium", "large", "xl"];
export const FONT_FAMILIES: FontFamily[] = ["inter", "system"];

const STORAGE_KEY = "kindclip-font-scale";
export const FONT_FAMILY_STORAGE_KEY = "kindclip-font-family";

/** Equal 12.5-point steps; the three original values keep their exact size. */
const PERCENTS: Record<FontScale, number> = {
  xs: 75,
  small: 87.5,
  medium: 100,
  large: 112.5,
  xl: 125,
};

export function resolveFontPercent(scale: FontScale): number {
  return PERCENTS[scale] ?? 100;
}

export function nextFontScale(scale: FontScale): FontScale {
  const index = FONT_SCALES.indexOf(scale);
  return FONT_SCALES[(index + 1) % FONT_SCALES.length] ?? "medium";
}

/** Set the root font size so every rem-based style scales with it. */
export function applyFontScale(element: HTMLElement, scale: FontScale): void {
  element.style.fontSize = `${resolveFontPercent(scale)}%`;
}

export function isFontScale(value: unknown): value is FontScale {
  return typeof value === "string" && (FONT_SCALES as readonly string[]).includes(value);
}

export function loadFontScale(stored: string | null): FontScale {
  return FONT_SCALES.find((scale) => scale === stored) ?? "medium";
}

export function saveFontScale(scale: FontScale): void {
  writeStored(STORAGE_KEY, scale);
}

export function isFontFamily(value: unknown): value is FontFamily {
  return (
    typeof value === "string" && (FONT_FAMILIES as readonly string[]).includes(value)
  );
}

export function loadFontFamily(stored: string | null): FontFamily {
  return isFontFamily(stored) ? stored : "inter";
}

export function saveFontFamily(family: FontFamily): void {
  writeStored(FONT_FAMILY_STORAGE_KEY, family);
}

export function applyFontFamily(element: HTMLElement, family: FontFamily): void {
  element.dataset.font = family;
}
