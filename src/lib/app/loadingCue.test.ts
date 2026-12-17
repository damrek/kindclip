import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LOADING_CUE_DELAY, LoadingCue } from "./loadingCue.svelte";

describe("LoadingCue", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("stays hidden during the delay and shows once loading outlasts it", () => {
    const cue = new LoadingCue();
    cue.update(true);

    vi.advanceTimersByTime(LOADING_CUE_DELAY - 1);
    expect(cue.visible).toBe(false);

    vi.advanceTimersByTime(1);
    expect(cue.visible).toBe(true);
  });

  it("never shows for a fast load and clears immediately on completion", () => {
    const cue = new LoadingCue();
    cue.update(true);
    vi.advanceTimersByTime(LOADING_CUE_DELAY - 20);
    cue.update(false);

    expect(cue.visible).toBe(false);
    vi.advanceTimersByTime(LOADING_CUE_DELAY * 2);
    expect(cue.visible).toBe(false);
  });

  it("clears a visible cue as soon as loading ends", () => {
    const cue = new LoadingCue();
    cue.update(true);
    vi.advanceTimersByTime(LOADING_CUE_DELAY);
    expect(cue.visible).toBe(true);

    cue.update(false);
    expect(cue.visible).toBe(false);
  });
});
