// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY } from "../i18n";
import { a11yViolations } from "../../test/a11y";
import { testI18n } from "../../test/component";
import type { UndoPending } from "../state/undo.svelte";
import UndoToast from "./UndoToast.svelte";

function pending(overrides: Partial<UndoPending> = {}): UndoPending {
  return {
    id: 1,
    message: "Deleted book “Alpha”.",
    remainingMs: 3200,
    durationMs: 5000,
    ...overrides,
  };
}

function renderToast(
  value: UndoPending | null,
  onUndo = vi.fn((): void => {}),
) {
  const result = render(UndoToast, {
    props: { pending: value, onUndo },
    context: new Map([[I18N_CONTEXT_KEY, testI18n("en")]]),
  });
  return { ...result, onUndo };
}

afterEach(() => cleanup());

describe("UndoToast", () => {
  it("shows the action, the remaining seconds and a progress bar", async () => {
    const { container, onUndo } = renderToast(pending());

    expect(screen.getByText("Deleted book “Alpha”.")).not.toBeNull();
    expect(screen.getByText("4s")).not.toBeNull();
    const progress = screen.getByRole("progressbar", {
      name: "Time remaining to undo",
    });
    expect(progress.getAttribute("aria-valuemin")).toBe("0");
    expect(progress.getAttribute("aria-valuemax")).toBe("100");
    expect(progress.getAttribute("aria-valuenow")).toBe("64");
    expect(progress.getAttribute("aria-valuetext")).toBe("4s");

    await fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("updates the countdown and progress as time runs out", async () => {
    const { rerender, onUndo } = renderToast(pending({ remainingMs: 820 }));

    expect(screen.getByText("1s")).not.toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("16");

    await rerender({ pending: pending({ remainingMs: 100 }), onUndo });
    expect(screen.getByText("1s")).not.toBeNull();
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("2");
  });

  it("renders nothing when no action is pending", () => {
    const { container } = renderToast(null);

    expect(container.querySelector("[role='progressbar']")).toBeNull();
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(container.textContent).toBe("");
  });
});
