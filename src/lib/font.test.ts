import { describe, expect, it } from "vitest";
import {
  applyFontFamily,
  applyFontScale,
  FONT_FAMILIES,
  FONT_SCALES,
  isFontScale,
  loadFontFamily,
  loadFontScale,
  nextFontScale,
  resolveFontPercent,
  type FontScale,
} from "./font";

describe("resolveFontPercent", () => {
  it("maps each scale to a root percentage", () => {
    expect(resolveFontPercent("xs")).toBe(75);
    expect(resolveFontPercent("small")).toBe(87.5);
    expect(resolveFontPercent("medium")).toBe(100);
    expect(resolveFontPercent("large")).toBe(112.5);
    expect(resolveFontPercent("xl")).toBe(125);
  });

  it("falls back to 100 on unknown stored values", () => {
    expect(resolveFontPercent("huge" as FontScale)).toBe(100);
  });
});

describe("nextFontScale", () => {
  it("cycles through the five steps and wraps around", () => {
    expect(nextFontScale("xs")).toBe("small");
    expect(nextFontScale("small")).toBe("medium");
    expect(nextFontScale("medium")).toBe("large");
    expect(nextFontScale("large")).toBe("xl");
    expect(nextFontScale("xl")).toBe("xs");
  });

  it("exposes the five supported scales in order", () => {
    expect(FONT_SCALES).toEqual(["xs", "small", "medium", "large", "xl"]);
  });
});

describe("isFontScale", () => {
  it("accepts every supported scale and rejects anything else", () => {
    for (const scale of FONT_SCALES) {
      expect(isFontScale(scale)).toBe(true);
    }
    expect(isFontScale("huge")).toBe(false);
    expect(isFontScale(null)).toBe(false);
    expect(isFontScale(112.5)).toBe(false);
  });
});

describe("loadFontScale", () => {
  it("defaults to medium", () => {
    expect(loadFontScale(null)).toBe("medium");
    expect(loadFontScale("huge")).toBe("medium");
    expect(loadFontScale("")).toBe("medium");
  });

  it("keeps every supported stored choice", () => {
    for (const scale of FONT_SCALES) {
      expect(loadFontScale(scale)).toBe(scale);
    }
  });
});

describe("applyFontScale", () => {
  it("sets the root font size as a percentage", () => {
    const style: Record<string, string> = {};
    const element = { style } as unknown as HTMLElement;
    applyFontScale(element, "large");
    expect(style.fontSize).toBe("112.5%");
    applyFontScale(element, "medium");
    expect(style.fontSize).toBe("100%");
  });
});

describe("loadFontFamily", () => {
  it("defaults to inter", () => {
    expect(loadFontFamily(null)).toBe("inter");
    expect(loadFontFamily("comic")).toBe("inter");
    expect(loadFontFamily("")).toBe("inter");
  });

  it("keeps every supported stored choice", () => {
    for (const family of FONT_FAMILIES) {
      expect(loadFontFamily(family)).toBe(family);
    }
  });
});

describe("applyFontFamily", () => {
  it("marks the chosen family on the document element", () => {
    const dataset: Record<string, string> = {};
    const element = { dataset } as unknown as HTMLElement;
    applyFontFamily(element, "system");
    expect(dataset.font).toBe("system");
    applyFontFamily(element, "inter");
    expect(dataset.font).toBe("inter");
  });
});
