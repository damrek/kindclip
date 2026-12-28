import { describe, expect, it } from "vitest";
import { UndoController, type UndoScheduler } from "./undo.svelte";

function fakeScheduler() {
  let clock = 0;
  let nextId = 1;
  let cleared = 0;
  const intervals = new Map<number, () => void>();

  const scheduler: UndoScheduler = {
    now: () => clock,
    setInterval: (callback) => {
      const id = nextId++;
      intervals.set(id, callback);
      return id;
    },
    clearInterval: (handle) => {
      cleared += 1;
      intervals.delete(handle as number);
    },
  };

  return {
    scheduler,
    advance(ms: number) {
      clock += ms;
      for (const callback of [...intervals.values()]) {
        callback();
      }
    },
    activeIntervals: () => intervals.size,
    cleared: () => cleared,
  };
}

function controller(options: { durationMs?: number; tickMs?: number } = {}) {
  const time = fakeScheduler();
  return {
    undo: new UndoController({ ...options, scheduler: time.scheduler }),
    time,
  };
}

describe("UndoController", () => {
  it("publishes the message and remaining window when an action is scheduled", () => {
    const { undo, time } = controller();
    undo.schedule({ message: "Deleted book", commit: () => {} });

    expect(undo.pending).toMatchObject({
      message: "Deleted book",
      remainingMs: 5000,
      durationMs: 5000,
    });
    expect(time.activeIntervals()).toBe(1);
  });

  it("counts down and commits once the window expires", () => {
    const { undo, time } = controller();
    let commits = 0;
    undo.schedule({
      message: "Deleted book",
      commit: () => {
        commits += 1;
      },
    });

    time.advance(1000);
    expect(undo.pending?.remainingMs).toBe(4000);
    expect(commits).toBe(0);

    time.advance(3999);
    expect(undo.pending?.remainingMs).toBe(1);
    expect(commits).toBe(0);

    time.advance(1);
    expect(commits).toBe(1);
    expect(undo.pending).toBeNull();
    expect(time.activeIntervals()).toBe(0);

    time.advance(5000);
    expect(commits).toBe(1);
  });

  it("cancels the pending write and invokes undo", () => {
    const { undo, time } = controller();
    let commits = 0;
    let reverts = 0;
    undo.schedule({
      message: "Deleted book",
      commit: () => {
        commits += 1;
      },
      undo: () => {
        reverts += 1;
      },
    });

    undo.undo();
    time.advance(5000);

    expect(reverts).toBe(1);
    expect(commits).toBe(0);
    expect(undo.pending).toBeNull();
    expect(time.activeIntervals()).toBe(0);

    undo.undo();
    expect(reverts).toBe(1);
  });

  it("commits the previous action before showing a new one", () => {
    const { undo, time } = controller();
    const events: string[] = [];
    undo.schedule({
      message: "First",
      commit: () => {
        events.push("commit-first");
      },
      undo: () => {
        events.push("undo-first");
      },
    });
    undo.schedule({
      message: "Second",
      commit: () => {
        events.push("commit-second");
      },
    });

    expect(events).toEqual(["commit-first"]);
    expect(undo.pending?.message).toBe("Second");
    expect(undo.pending?.remainingMs).toBe(5000);

    time.advance(5000);
    expect(events).toEqual(["commit-first", "commit-second"]);
    expect(undo.pending).toBeNull();
  });

  it("commits the pending action on demand", async () => {
    const { undo, time } = controller();
    let commits = 0;
    undo.schedule({
      message: "Deleted book",
      commit: () => {
        commits += 1;
      },
    });

    await undo.commit();

    expect(commits).toBe(1);
    expect(undo.pending).toBeNull();
    expect(time.activeIntervals()).toBe(0);

    await undo.commit();
    expect(commits).toBe(1);
  });

  it("commits a pending action only for its own key", async () => {
    const { undo } = controller();
    let commits = 0;
    undo.schedule({
      key: "clipping:1",
      message: "Note reset",
      commit: () => {
        commits += 1;
      },
    });

    await undo.commitKey("clipping:2");
    expect(commits).toBe(0);
    expect(undo.pending?.message).toBe("Note reset");

    await undo.commitKey("clipping:1");
    expect(commits).toBe(1);
    expect(undo.pending).toBeNull();
  });

  it("reports a failed commit without leaving the toast behind", async () => {
    const { undo, time } = controller();
    const errors: unknown[] = [];
    undo.schedule({
      message: "Deleted book",
      commit: async () => {
        throw new Error("db down");
      },
      onError: (cause) => errors.push(cause),
    });

    time.advance(5000);
    await Promise.resolve();

    expect(undo.pending).toBeNull();
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).message).toBe("db down");
  });
});
