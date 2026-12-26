import { describe, expect, it } from "vitest";
import { motionDuration, prefersReducedMotion } from "./motion";

describe("motionDuration", () => {
  it("keeps the configured duration when motion is allowed", () => {
    expect(prefersReducedMotion({ matches: false })).toBe(false);
    expect(motionDuration(160, { matches: false })).toBe(160);
  });

  it("collapses to zero when reduced motion is requested", () => {
    expect(prefersReducedMotion({ matches: true })).toBe(true);
    expect(motionDuration(160, { matches: true })).toBe(0);
  });

  it("falls back to the configured duration without a media query", () => {
    expect(motionDuration(120)).toBe(120);
  });
});
