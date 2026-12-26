/** Test seams a component needs: the browser stubs jsdom lacks and the i18n
 * context the app provides. */
import { translate, type I18nContext, type Locale } from "../shared/i18n";

/** jsdom lacks ResizeObserver and Element.scrollTo, and the shell needs both.
 * Idempotent. */
export function installDomStubs(): void {
  if (!("ResizeObserver" in globalThis)) {
    class ResizeObserverStub {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  }
  const proto = Element.prototype as Element & { scrollTo?: () => void };
  if (typeof proto.scrollTo !== "function") {
    proto.scrollTo = () => {};
  }
  if (typeof Element.prototype.animate !== "function") {
    Element.prototype.animate = function (_keyframes, options) {
      const raw = typeof options === "number" ? options : (options?.duration ?? 0);
      const duration = typeof raw === "number" ? raw : 0;
      const animation = {
        onfinish: null as null | (() => void),
        playState: "running",
        currentTime: 0,
        effect: null as unknown,
        cancel() {
          animation.playState = "idle";
        },
        finish() {
          animation.currentTime = duration;
          animation.playState = "finished";
          const done = animation.onfinish;
          animation.onfinish = null;
          done?.();
        },
      };
      queueMicrotask(() => {
        if (animation.playState === "running") animation.finish();
      });
      return animation as unknown as Animation;
    };
  }
}

/** The i18n context App provides; `en` keeps queries stable in tests. */
export function testI18n(locale: Locale = "en"): I18nContext {
  return {
    locale,
    t: (key, params) => translate(locale, key, params),
    setLocale: () => {},
  };
}
