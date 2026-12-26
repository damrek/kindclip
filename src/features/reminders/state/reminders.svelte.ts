/** Clipping reminders: schedule one system notification per clipping and read
 * the pending list back. Delivery belongs to the Rust scheduler, which keeps
 * running while the window is hidden.
 *
 * The store, the permission prompt and the clock arrive as dependencies so
 * every rule is testable without Tauri, a database or a real timer. */
import { isPermissionGranted, requestPermission } from "@tauri-apps/plugin-notification";
import {
  cancelReminder,
  getDb,
  listPendingReminders,
  setReminder,
} from "../../../shared/db";
import { SvelteDate } from "svelte/reactivity";
import { logger } from "../../../shared/log";
import type { ReminderItem } from "../../../shared/reminders";

export type ScheduleResult = "ok" | "denied" | "invalid" | "past" | "error";

export interface ReminderDeps {
  listPending: () => Promise<
    Array<{ clipping_id: number; remind_at: string; book_title: string; content: string | null }>
  >;
  upsert: (clippingId: number, remindAt: string, createdAt: string) => Promise<void>;
  remove: (clippingId: number) => Promise<void>;
  /** Ask for the OS notification permission (already granted on Linux). */
  permission: () => Promise<boolean>;
  now: () => Date;
  log: (scope: string, error: unknown) => void;
}

export class Reminders {
  /** Pending reminders by clipping id, as ISO UTC instants. */
  scheduled = $state<Record<number, string>>({});
  /** The same rows as a list, for the management panel. */
  pending = $state<ReminderItem[]>([]);
  /** Clipping whose reminder write is in flight, for the dialog's busy state. */
  busyId = $state<number | null>(null);

  constructor(private readonly deps: ReminderDeps) {}

  at = (clippingId: number): string | null => this.scheduled[clippingId] ?? null;

  /** Load the pending rows; delivery is the Rust scheduler's job. */
  async hydrate(): Promise<void> {
    await this.refresh();
  }

  /** Re-read the pending rows; the card map and the panel stay in step. */
  async refresh(): Promise<void> {
    try {
      const rows = await this.deps.listPending();
      const scheduled: Record<number, string> = {};
      for (const row of rows) {
        scheduled[row.clipping_id] = row.remind_at;
      }
      this.scheduled = scheduled;
      this.pending = rows.map((row) => ({
        clippingId: row.clipping_id,
        at: row.remind_at,
        bookTitle: row.book_title,
      }));
    } catch (error) {
      this.deps.log("reminders-load", error);
    }
  }

  /** Schedule (or reschedule) the clipping's reminder; a delivered one re-arms. */
  async schedule(clippingId: number, at: Date): Promise<ScheduleResult> {
    if (Number.isNaN(at.getTime())) {
      return "invalid";
    }
    const now = this.deps.now();
    if (at.getTime() <= now.getTime()) {
      return "past";
    }
    this.busyId = clippingId;
    try {
      if (!(await this.deps.permission())) {
        return "denied";
      }
      const iso = at.toISOString();
      await this.deps.upsert(clippingId, iso, now.toISOString());
      this.scheduled = { ...this.scheduled, [clippingId]: iso };
      await this.refresh();
      return "ok";
    } catch (error) {
      this.deps.log("reminders-save", error);
      return "error";
    } finally {
      this.busyId = null;
    }
  }

  /** Drop the clipping's reminder; the card goes back to no bell state. */
  async cancel(clippingId: number): Promise<boolean> {
    this.busyId = clippingId;
    try {
      await this.deps.remove(clippingId);
      this.#forget(clippingId);
      await this.refresh();
      return true;
    } catch (error) {
      this.deps.log("reminders-cancel", error);
      return false;
    } finally {
      this.busyId = null;
    }
  }

  #forget(clippingId: number): void {
    if (!(clippingId in this.scheduled)) {
      return;
    }
    const next = { ...this.scheduled };
    delete next[clippingId];
    this.scheduled = next;
  }
}

export function createReminders(): Reminders {
  return new Reminders({
    listPending: async () => listPendingReminders(await getDb()),
    upsert: async (clippingId, remindAt, createdAt) =>
      setReminder(await getDb(), clippingId, remindAt, createdAt),
    remove: async (clippingId) => cancelReminder(await getDb(), clippingId),
    permission: async () => {
      if (await isPermissionGranted()) {
        return true;
      }
      return (await requestPermission()) === "granted";
    },
    now: () => new SvelteDate(),
    log: logger.error,
  });
}
