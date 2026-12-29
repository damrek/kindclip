import { describe, expect, it } from "vitest";
import { placeMenu } from "./menuPlacement";

const viewport = { width: 1024, height: 768 };

describe("placeMenu", () => {
  it("opens below the trigger and anchors to its right edge", () => {
    expect(placeMenu({ right: 400, top: 166, bottom: 200 }, viewport, 16)).toBe(
      "right:624px;top:204px",
    );
  });

  it("flips above when the menu does not fit below but fits above", () => {
    expect(placeMenu({ right: 400, top: 700, bottom: 734 }, viewport, 16)).toBe(
      "right:624px;bottom:72px",
    );
  });

  it("keeps opening below when neither side fits", () => {
    expect(placeMenu({ right: 400, top: 20, bottom: 54 }, viewport, 16)).toBe(
      "right:624px;top:58px",
    );
  });

  it("flips earlier as the root font grows", () => {
    const trigger = { right: 400, top: 464, bottom: 498 };

    expect(placeMenu(trigger, viewport, 16)).toContain("top:502px");
    expect(placeMenu(trigger, viewport, 20)).toContain("bottom:308px");
  });
});
