import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../..", import.meta.url));
const css = readFileSync(join(root, "src/app.css"), "utf8");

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

const RADIUS_TOKENS: Record<string, string> = {
  "--radius-chip": "0.3125rem",
  "--radius-control": "0.625rem",
};

const FORBIDDEN_UTILITIES = [
  /\btext-\[/,
  /\btracking-\[/,
  /\bleading-\[/,
  /\brounded-\[/,
  /\b(?:h|w|size)-\[\d+px\]/,
  /\b(?:m[trblxy]?|p[trblxy]?|gap(?:-[xy])?)-\[\d*\.?\d+(?:px|rem|em)\]/,
];

function svelteFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return svelteFiles(path);
    }
    return path.endsWith(".svelte") ? [path] : [];
  });
}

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

  it("defines the radius and control-size tokens", () => {
    for (const [token, value] of Object.entries(RADIUS_TOKENS)) {
      expect(themeValue(token)).toBe(value);
    }
    expect(themeValue("--control-size")).toBe("2.125rem");
  });

  it("keeps components free of arbitrary typography, radius and dimension utilities", () => {
    const offenders = svelteFiles(join(root, "src")).flatMap((path) => {
      const source = readFileSync(path, "utf8");
      return FORBIDDEN_UTILITIES.filter((pattern) => pattern.test(source)).map(
        (pattern) => `${path}: ${pattern}`,
      );
    });

    expect(offenders).toEqual([]);
  });
});
