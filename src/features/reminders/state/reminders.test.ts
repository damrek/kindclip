import { describe, expect, it } from "vitest";
import { Reminders, type ReminderDeps } from "./reminders.svelte";
import type { I18nKey } from "../../../shared/i18n";
import { stubUndo } from "../../../test/undo";

const t = (key: I18nKey): string => key;

interface StoredRow {
  at: string;
  title: string;
  content: string | null;
  notified: string | null;
}

function fakeDeps(overrides: Partial<ReminderDeps> = {}) {
  const rows = new Map<number, StoredRow>();
  const removed: number[] = [];
  const undo = stubUndo();
  const calls = { pending: 0, permission: 0, writes: 0 };
  const now = new Date("2026-11-17T10:00:00.000Z");

  const pendingRows = () =>
    [...rows.entries()]
      .filter(([, row]) => row.notified === null)
      .sort((a, b) => a[1].at.localeCompare(b[1].at))
      .map(([id, row]) => ({
        clipping_id: id,
        remind_at: row.at,
        book_title: row.title,
        content: row.content,
      }));

  const deps: ReminderDeps = {
    listPending: async () => {
      calls.pending += 1;
      return pendingRows();
    },
    upsert: async (clippingId, remindAt) => {
      calls.writes += 1;
      const previous = rows.get(clippingId);
      rows.set(clippingId, {
        at: remindAt,
        title: previous?.title ?? "Book",
        content: previous?.content ?? null,
        notified: null,
      });
    },
    remove: async (clippingId) => {
      removed.push(clippingId);
      rows.delete(clippingId);
    },
    permission: async () => {
      calls.permission += 1;
      return true;
    },
    now: () => new Date(now.getTime()),
    t,
    undo: undo.port,
    log: () => {},
    ...overrides,
  };

  return {
    deps,
    rows,
    removed,
    calls,
    undo,
    now,
    add(id: number, at: string, title = "Book", content: string | null = "text") {
      rows.set(id, { at, title, content, notified: null });
    },
  };
}

describe("Reminders.hydrate", () => {
  it("loads only the pending rows: delivery belongs to the Rust scheduler", async () => {
    const db = fakeDeps();
    db.add(4, "2026-11-17T09:00:00.000Z", "Deep Work", "Focus");
    db.add(9, "2026-12-01T09:00:00.000Z", "Later", null);
    const reminders = new Reminders(db.deps);

    await reminders.hydrate();

    expect(reminders.at(4)).toBe("2026-11-17T09:00:00.000Z");
    expect(reminders.at(9)).toBe("2026-12-01T09:00:00.000Z");
    expect(reminders.pending).toEqual([
      { clippingId: 4, at: "2026-11-17T09:00:00.000Z", bookTitle: "Deep Work" },
      { clippingId: 9, at: "2026-12-01T09:00:00.000Z", bookTitle: "Later" },
    ]);
    expect(db.rows.get(4)?.notified).toBeNull();
  });

  it("keeps the app usable when the DB read fails", async () => {
    const logged: string[] = [];
    const db = fakeDeps({
      listPending: async () => {
        throw new Error("db down");
      },
      log: (scope) => {
        logged.push(scope);
      },
    });
    const reminders = new Reminders(db.deps);

    await expect(reminders.hydrate()).resolves.toBeUndefined();
    expect(logged).toContain("reminders-load");
    expect(reminders.scheduled).toEqual({});
    expect(reminders.pending).toEqual([]);
  });
});

describe("Reminders.schedule", () => {
  it("stores the instant, exposes it for the card and lists it in the panel", async () => {
    const db = fakeDeps();
    db.add(7, "2026-12-01T09:00:00.000Z", "Book");
    const reminders = new Reminders(db.deps);
    const at = new Date("2026-11-18T09:00:00.000Z");

    await expect(reminders.schedule(7, at)).resolves.toBe("ok");

    expect(db.calls.permission).toBe(1);
    expect(reminders.at(7)).toBe("2026-11-18T09:00:00.000Z");
    expect(reminders.pending).toEqual([
      { clippingId: 7, at: "2026-11-18T09:00:00.000Z", bookTitle: "Book" },
    ]);
    expect(reminders.busyId).toBeNull();
  });

  it("rejects a past or invalid instant without writing", async () => {
    const db = fakeDeps();
    const reminders = new Reminders(db.deps);

    await expect(reminders.schedule(7, new Date("2026-11-17T09:59:59.000Z"))).resolves.toBe(
      "past",
    );
    await expect(reminders.schedule(7, new Date("nope"))).resolves.toBe("invalid");
    expect(db.calls.writes).toBe(0);
    expect(reminders.at(7)).toBeNull();
  });

  it("reports a refused system permission instead of writing", async () => {
    const db = fakeDeps({ permission: async () => false });
    const reminders = new Reminders(db.deps);

    await expect(reminders.schedule(7, new Date("2026-11-18T09:00:00.000Z"))).resolves.toBe(
      "denied",
    );
    expect(db.calls.writes).toBe(0);
  });

  it("reports a failed write", async () => {
    const db = fakeDeps({
      upsert: async () => {
        throw new Error("db down");
      },
    });
    const reminders = new Reminders(db.deps);

    await expect(reminders.schedule(7, new Date("2026-11-18T09:00:00.000Z"))).resolves.toBe(
      "error",
    );
    expect(reminders.at(7)).toBeNull();
  });
});

describe("Reminders.cancel", () => {
  it("drops the row now and deletes it when the undo window closes", async () => {
    const db = fakeDeps();
    db.add(7, "2026-12-01T09:00:00.000Z");
    const reminders = new Reminders(db.deps);
    await reminders.hydrate();

    await expect(reminders.cancel(7)).resolves.toBe(true);

    expect(reminders.at(7)).toBeNull();
    expect(reminders.pending).toEqual([]);
    expect(db.undo.message()).toBe("undo.reminderRemoved");
    expect(db.removed).toEqual([]);

    await db.undo.commit();
    expect(db.removed).toEqual([7]);
    expect(reminders.at(7)).toBeNull();
    expect(reminders.pending).toEqual([]);
  });

  it("restores the reminder without deleting it when the removal is undone", async () => {
    const db = fakeDeps();
    db.add(7, "2026-12-01T09:00:00.000Z");
    const reminders = new Reminders(db.deps);
    await reminders.hydrate();

    await reminders.cancel(7);
    db.undo.undo();

    expect(db.removed).toEqual([]);
    expect(reminders.at(7)).toBe("2026-12-01T09:00:00.000Z");
    expect(reminders.pending).toEqual([
      { clippingId: 7, at: "2026-12-01T09:00:00.000Z", bookTitle: "Book" },
    ]);
  });

  it("commits a pending removal before scheduling again for the same clipping", async () => {
    const db = fakeDeps();
    db.add(7, "2026-12-01T09:00:00.000Z");
    const reminders = new Reminders(db.deps);
    await reminders.hydrate();

    await reminders.cancel(7);
    await expect(reminders.schedule(7, new Date("2026-11-18T09:00:00.000Z"))).resolves.toBe(
      "ok",
    );

    expect(db.removed).toEqual([7]);
    expect(reminders.at(7)).toBe("2026-11-18T09:00:00.000Z");
    expect(db.undo.current()).toBeNull();
  });

  it("restores the reminder when the deferred delete fails", async () => {
    const logged: string[] = [];
    const db = fakeDeps({
      log: (scope) => {
        logged.push(scope);
      },
    });
    db.add(7, "2026-12-01T09:00:00.000Z");
    const reminders = new Reminders(db.deps);
    await reminders.hydrate();
    db.deps.remove = async () => {
      throw new Error("db down");
    };

    await expect(reminders.cancel(7)).resolves.toBe(true);
    await db.undo.commit();

    expect(logged).toContain("reminders-cancel");
    expect(reminders.at(7)).toBe("2026-12-01T09:00:00.000Z");
    expect(reminders.pending).toEqual([
      { clippingId: 7, at: "2026-12-01T09:00:00.000Z", bookTitle: "Book" },
    ]);
  });
});
