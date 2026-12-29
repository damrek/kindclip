export interface UndoAction {
  key?: string;
  message: string;
  commit: () => Promise<void> | void;
  undo?: () => void;
  onError?: (cause: unknown) => void;
}

export interface UndoPending {
  id: number;
  message: string;
  remainingMs: number;
  durationMs: number;
}

export interface UndoPort {
  schedule(action: UndoAction): void;
  commitKey(key: string): Promise<void>;
}

export interface UndoScheduler {
  now: () => number;
  setInterval: (callback: () => void, ms: number) => unknown;
  clearInterval: (handle: unknown) => void;
}

function browserScheduler(): UndoScheduler {
  return {
    now: () => Date.now(),
    setInterval: (callback, ms) => globalThis.setInterval(callback, ms) as unknown,
    clearInterval: (handle) =>
      globalThis.clearInterval(handle as ReturnType<typeof setInterval>),
  };
}

export class UndoController implements UndoPort {
  pending = $state<UndoPending | null>(null);
  #action: UndoAction | null = null;
  #handle: unknown = null;
  #startedAt = 0;
  #nextId = 1;
  readonly #durationMs: number;
  readonly #tickMs: number;
  readonly #scheduler: UndoScheduler;

  constructor(
    options: { durationMs?: number; tickMs?: number; scheduler?: UndoScheduler } = {},
  ) {
    this.#durationMs = options.durationMs ?? 5000;
    this.#tickMs = options.tickMs ?? 50;
    this.#scheduler = options.scheduler ?? browserScheduler();
  }

  schedule(action: UndoAction): void {
    if (this.#action !== null) {
      const previous = this.#take();
      if (previous !== null) {
        void this.#commit(previous);
      }
    }
    this.#action = action;
    this.#startedAt = this.#scheduler.now();
    this.pending = {
      id: this.#nextId++,
      message: action.message,
      remainingMs: this.#durationMs,
      durationMs: this.#durationMs,
    };
    this.#handle = this.#scheduler.setInterval(() => this.#tick(), this.#tickMs);
  }

  undo(): void {
    const action = this.#take();
    if (action === null) return;
    action.undo?.();
  }

  async commit(): Promise<void> {
    const action = this.#take();
    if (action !== null) {
      await this.#commit(action);
    }
  }

  async commitKey(key: string): Promise<void> {
    if (this.#action === null || this.#action.key !== key) {
      return;
    }
    const action = this.#take();
    if (action !== null) {
      await this.#commit(action);
    }
  }

  #take(): UndoAction | null {
    const action = this.#action;
    if (action === null) return null;
    this.#stop();
    this.#action = null;
    this.pending = null;
    return action;
  }

  #stop(): void {
    if (this.#handle !== null) {
      this.#scheduler.clearInterval(this.#handle);
      this.#handle = null;
    }
  }

  #tick(): void {
    if (this.#action === null || this.pending === null) return;
    const elapsed = this.#scheduler.now() - this.#startedAt;
    const remaining = Math.max(0, this.#durationMs - elapsed);
    if (remaining <= 0) {
      const action = this.#take();
      if (action !== null) {
        void this.#commit(action);
      }
      return;
    }
    this.pending = { ...this.pending, remainingMs: remaining };
  }

  async #commit(action: UndoAction): Promise<void> {
    try {
      await action.commit();
    } catch (cause) {
      action.onError?.(cause);
    }
  }
}
