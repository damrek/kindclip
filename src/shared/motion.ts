export interface MotionQuery {
  matches: boolean;
}

export function prefersReducedMotion(query?: MotionQuery): boolean {
  if (query !== undefined) return query.matches;
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function motionDuration(ms: number, query?: MotionQuery): number {
  return prefersReducedMotion(query) ? 0 : ms;
}
