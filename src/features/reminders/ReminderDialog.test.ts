// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, setup } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY, translate } from "../../shared/i18n";
import type { ScheduleResult } from "./state/reminders.svelte";
import { installDomStubs, testI18n } from "../../test/component";
import ReminderDialog from "./ReminderDialog.svelte";

function renderDialog() {
  const mocks = {
    onSchedule: vi.fn(async (_: Date): Promise<ScheduleResult> => "ok"),
    onCancelReminder: vi.fn(async (): Promise<boolean> => true),
    onClose: vi.fn((): void => {}),
  };
  render(ReminderDialog, {
    props: {
      title: "Animal Farm",
      reminderAt: null,
      busy: false,
      ...mocks,
    },
    context: new Map([[I18N_CONTEXT_KEY, testI18n("en")]]),
  });
  return mocks;
}

beforeAll(installDomStubs);
beforeEach(async () => {
  await setup();
});
afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("ReminderDialog", () => {
  it("defaults the date to today when opened before tonight", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 6, 10, 0, 0));
    renderDialog();
    const date = screen.getByLabelText(translate("en", "reminder.date")) as HTMLInputElement;
    expect(date.value).toBe("2026-12-06");
  });

  it("rolls to the next day when tonight has already passed", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 6, 21, 0, 0));
    renderDialog();
    const date = screen.getByLabelText(translate("en", "reminder.date")) as HTMLInputElement;
    expect(date.value).toBe("2026-12-07");
  });
});
