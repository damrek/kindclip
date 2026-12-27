import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../app.css", import.meta.url), "utf8");

function themeValue(token: string): string | undefined {
  const match = new RegExp(`^\\s*${token}:\\s*([^;]+);`, "m").exec(css);
  return match?.[1].trim();
}

const TEXT_TOKENS: Record<string, string> = {
  "--text-micro": "0.625rem",
  "--text-caption": "0.6875rem",
  "--text-small": "0.75rem",
  "--text-ui": "0.8125rem",
  "--text-editor": "0.9375rem",
  "--text-quote": "1.0625rem",
  "--text-code": "0.86em",
  "--tracking-caps": "0.08em",
};

describe("design tokens", () => {
  it("defines every typography token with its agreed value", () => {
    for (const [token, value] of Object.entries(TEXT_TOKENS)) {
      expect(themeValue(token)).toBe(value);
    }
    expect(themeValue("--text-quote--line-height")).toBe("1.6");
  });

  it("keeps typography tokens relative to the root font size", () => {
    for (const token of Object.keys(TEXT_TOKENS)) {
      expect(themeValue(token)).toMatch(/^[0-9.]+(rem|em)$/);
    }
  });
});
