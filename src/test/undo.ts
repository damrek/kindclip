import type { UndoAction, UndoPort } from "../shared/state/undo.svelte";

export function stubUndo() {
  let action: UndoAction | null = null;
  async function commitKey(key: string): Promise<void> {
    if (action?.key !== key) {
      return;
    }
    const pending = action;
    action = null;
    await pending?.commit();
  }
  const port: UndoPort = {
    schedule(next) {
      action = next;
    },
    commitKey,
  };
  return {
    port,
    current: (): UndoAction | null => action,
    message: (): string | null => action?.message ?? null,
    async commit(): Promise<void> {
      const pending = action;
      action = null;
      await pending?.commit();
    },
    commitKey,
    undo(): void {
      const pending = action;
      action = null;
      pending?.undo?.();
    },
  };
}
