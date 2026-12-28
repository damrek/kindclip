// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { trapFocus } from "./focus";

function rects(): DOMRectList {
  const rect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    bottom: 1,
    right: 1,
    width: 1,
    height: 1,
    toJSON: () => ({}),
  };
  const list = [rect];
  return Object.assign(list, { item: (index: number) => list[index] }) as unknown as DOMRectList;
}

function pressTab(shiftKey = false): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key: "Tab",
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  (document.activeElement ?? document).dispatchEvent(event);
  return event;
}

let destroy: (() => void) | null = null;

beforeEach(() => {
  document.body.innerHTML = `
    <div id="dialog" tabindex="-1">
      <button id="first">First</button>
      <button id="last">Last</button>
    </div>
    <div data-focus-trap-include>
      <button id="undo">Undo</button>
    </div>
  `;
  HTMLElement.prototype.getClientRects = rects;
});

afterEach(() => {
  destroy?.();
  destroy = null;
  document.body.innerHTML = "";
});

describe("trapFocus", () => {
  it("keeps keyboard focus inside the dialog and included elements", () => {
    const dialog = document.getElementById("dialog") as HTMLElement;
    const first = document.getElementById("first") as HTMLButtonElement;
    const undo = document.getElementById("undo") as HTMLButtonElement;
    destroy = trapFocus(dialog).destroy;

    undo.focus();
    const wrapForward = pressTab();
    expect(wrapForward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    const wrapBackward = pressTab(true);
    expect(wrapBackward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(undo);
  });

  it("ignores tabs from outside its scope", () => {
    const dialog = document.getElementById("dialog") as HTMLElement;
    const undo = document.getElementById("undo") as HTMLButtonElement;
    const outside = document.createElement("button");
    document.body.append(outside);
    destroy = trapFocus(dialog).destroy;

    const event = pressTab();
    expect(event.defaultPrevented).toBe(false);

    outside.focus();
    expect(pressTab().defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(outside);
    expect(undo).not.toBeNull();
  });
});
