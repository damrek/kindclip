import { describe, expect, it } from "vitest";
import { DICTIONARIES } from "./index";

const DYNAMIC_PREFIXES = ["kind.", "theme.", "font.", "fontFamily.", "density."];
const PLURAL_SUFFIXES = [".one", ".other"];

const sources = import.meta.glob("../../**/*.{svelte,ts,js,mjs}", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

const corpus = Object.entries(sources)
  .filter(([path]) => !/(^|\/)i18n\/index\.ts$/.test(path))
  .map(([, text]) => text)
  .join("\n");

function isReferenced(key: string): boolean {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`["'\`]${escaped}["'\`]`).test(corpus);
}

describe("translation key usage", () => {
  it("references every dictionary key from source", () => {
    const unused = Object.keys(DICTIONARIES.es).filter(
      (key) =>
        !isReferenced(key) &&
        !DYNAMIC_PREFIXES.some((prefix) => key.startsWith(prefix)) &&
        !PLURAL_SUFFIXES.some(
          (suffix) => key.endsWith(suffix) && isReferenced(key.slice(0, -suffix.length)),
        ),
    );

    expect(unused).toEqual([]);
  });
});
