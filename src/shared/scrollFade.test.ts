import { describe, expect, it } from "vitest";
import { ScrollFade, type ScrollFadeDom } from "./scrollFade.svelte";

interface Metrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

function fakeDom() {
  let notify: (() => void) | null = null;
  let stops = 0;
  const dom: ScrollFadeDom = {
    watch: (_node, measure) => {
      notify = measure;
      return () => {
        stops += 1;
        notify = null;
      };
    },
    scheduleFrame: (callback) => {
      callback();
      return () => {};
    },
  };
  return {
    dom,
    stops: () => stops,
    watching: () => notify !== null,
    /** Stands in for a scroll, a resize or a content change. */
    changed: () => notify?.(),
  };
}

/** The fade only reads the scroll geometry, so a plain object is enough. */
function scroller(metrics: Metrics): HTMLElement {
  return metrics as unknown as HTMLElement;
}

describe("ScrollFade", () => {
  it("measures the scroller as soon as it is attached", () => {
    const fade = new ScrollFade(fakeDom().dom);
    fade.track(scroller({ scrollHeight: 1000, scrollTop: 0, clientHeight: 400 }));

    expect(fade.moreBelow).toBe(true);
  });

  it("stays quiet when the content fits", () => {
    const fade = new ScrollFade(fakeDom().dom);
    fade.track(scroller({ scrollHeight: 320, scrollTop: 0, clientHeight: 400 }));

    expect(fade.moreBelow).toBe(false);
  });

  it("follows the scroller as it moves, resizes or its content changes", () => {
    const fake = fakeDom();
    const fade = new ScrollFade(fake.dom);
    const node = { scrollHeight: 1000, scrollTop: 0, clientHeight: 400 };
    fade.track(scroller(node));
    expect(fade.moreBelow).toBe(true);

    node.scrollTop = 600;
    fake.changed();
    expect(fade.moreBelow).toBe(false);

    node.scrollHeight = 2000;
    fake.changed();
    expect(fade.moreBelow).toBe(true);
  });

  it("stops watching and forgets the scroller when it unmounts", () => {
    const fake = fakeDom();
    const fade = new ScrollFade(fake.dom);
    const { destroy } = fade.track(
      scroller({ scrollHeight: 1000, scrollTop: 0, clientHeight: 400 }),
    );

    destroy();

    expect(fake.stops()).toBe(1);
    expect(fake.watching()).toBe(false);
    expect(fade.moreBelow).toBe(false);
  });

  it("replaces the watch when it tracks another scroller", () => {
    const fake = fakeDom();
    const fade = new ScrollFade(fake.dom);
    fade.track(scroller({ scrollHeight: 1000, scrollTop: 0, clientHeight: 400 }));
    fade.track(scroller({ scrollHeight: 320, scrollTop: 0, clientHeight: 400 }));

    expect(fake.stops()).toBe(1);
    expect(fade.moreBelow).toBe(false);
  });

  it("coalesces notifications into one geometry read per frame", async () => {
    const state = {
      notify: null as (() => void) | null,
      pending: null as (() => void) | null,
      cancels: 0,
    };
    const dom: ScrollFadeDom = {
      watch: (_node, measure) => {
        state.notify = measure;
        return () => {
          state.notify = null;
        };
      },
      scheduleFrame: (callback) => {
        state.pending = callback;
        return () => {
          if (state.pending === callback) state.pending = null;
          state.cancels += 1;
        };
      },
    };
    let scrollHeight = 1000;
    let reads = 0;
    const node = {
      get scrollHeight() {
        reads += 1;
        return scrollHeight;
      },
      scrollTop: 0,
      clientHeight: 400,
    };
    const fire = () => state.notify?.();
    const runFrame = () => state.pending?.();
    const fade = new ScrollFade(dom);
    fade.track(scroller(node));
    await Promise.resolve();
    expect(fade.moreBelow).toBe(true);
    reads = 0;

    scrollHeight = 0;
    fire();
    fire();
    fire();
    expect(state.pending).not.toBeNull();
    expect(reads).toBe(0);
    expect(fade.moreBelow).toBe(true);

    runFrame();
    expect(reads).toBe(1);
    expect(fade.moreBelow).toBe(false);
    expect(state.cancels).toBe(0);

    fire();
    expect(state.pending).not.toBeNull();
    fade.track(scroller({ scrollHeight: 320, scrollTop: 0, clientHeight: 400 }));
    expect(state.cancels).toBe(1);
    expect(state.pending).toBeNull();
  });
});
