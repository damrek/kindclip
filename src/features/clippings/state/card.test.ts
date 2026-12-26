import { describe, expect, it, vi } from "vitest";
import type { ClippingRow, Tag } from "../../../shared/types";
import { CardState, type CardDom, type CardStateDeps } from "./card.svelte";

const QUOTE = "All animals are equal, but some are more equal than others.";
const TAGS: Tag[] = [
  { id: 1, name: "clasicos" },
  { id: 2, name: "ciencia" },
  { id: 3, name: "favoritos" },
  { id: 4, name: "oculto" },
];

function makeClipping(overrides: Partial<ClippingRow> = {}): ClippingRow {
  return {
    id: 7,
    title: "Animal Farm",
    author: "George Orwell",
    kind: "note",
    page: 12,
    location: "120-124",
    added_on_raw: "Monday, January 6, 2020 10:15:00 AM",
    added_on: "2020-01-06T10:15:00",
    content: QUOTE,
    content_hash: "hash",
    favorite: false,
    content_edited: null,
    edited_at: null,
    tags: TAGS,
    ...overrides,
  };
}

function makeDom() {
  let active: HTMLElement | null = null;
  let rootFont = 16;
  let viewport = { width: 1000, height: 800 };
  const inside = new Set<unknown>();
  const watchers: Array<() => void> = [];
  const stops: Array<ReturnType<typeof vi.fn>> = [];
  const dom: CardDom = {
    rootFontSize: () => rootFont,
    viewport: () => viewport,
    activeElement: () => active,
    contains: (wrap, target) => wrap !== null && inside.has(target),
    watchViewport: (reposition) => {
      watchers.push(reposition);
      const stop = vi.fn();
      stops.push(stop);
      return stop;
    },
  };
  return {
    dom,
    setActive(next: HTMLElement | null) {
      active = next;
    },
    setRootFont(next: number) {
      rootFont = next;
    },
    setViewport(next: { width: number; height: number }) {
      viewport = next;
    },
    markInside(target: unknown) {
      inside.add(target);
    },
    watchers,
    stops,
  };
}

function makeState(
  options: Partial<{
    clipping: ClippingRow;
    allTags: Tag[];
    onEdit: CardStateDeps["onEdit"];
    onAddTag: CardStateDeps["onAddTag"];
  }> = {},
) {
  const clipping = options.clipping ?? makeClipping();
  const allTags = options.allTags ?? TAGS;
  const dom = makeDom();
  const onEdit = vi.fn(
    options.onEdit ?? (async (_id: number, _content: string): Promise<boolean> => true),
  );
  const onAddTag = vi.fn(
    options.onAddTag ?? (async (_id: number, _name: string): Promise<boolean> => true),
  );
  const state = new CardState({
    clipping: () => clipping,
    allTags: () => allTags,
    onEdit,
    onAddTag,
    dom: dom.dom,
  });
  return { state, dom, onEdit, onAddTag };
}

function makeTrigger(
  initial: { right: number; top: number; bottom: number } = {
    right: 900,
    top: 200,
    bottom: 234,
  },
) {
  let rect = initial;
  const focus = vi.fn();
  const element = {
    getBoundingClientRect: () => rect as DOMRect,
    focus,
  } as unknown as HTMLButtonElement;
  return {
    element,
    focus,
    setRect(next: { right: number; top: number; bottom: number }) {
      rect = next;
    },
  };
}

function makeMenu() {
  const items = [0, 1, 2].map(() => {
    const focus = vi.fn();
    return { element: { focus } as unknown as HTMLElement, focus };
  });
  let current = items.map((item) => item.element);
  const wrap = {
    querySelectorAll: () => current,
  } as unknown as HTMLDivElement;
  return {
    wrap,
    items,
    setItems(next: HTMLElement[]) {
      current = next;
    },
  };
}

function keyEvent(key: string) {
  return {
    key,
    preventDefault: vi.fn(),
    stopPropagation: vi.fn(),
  } as unknown as KeyboardEvent & {
    preventDefault: ReturnType<typeof vi.fn>;
    stopPropagation: ReturnType<typeof vi.fn>;
  };
}

function focusEvent(relatedTarget: unknown) {
  return { relatedTarget } as unknown as FocusEvent;
}

describe("CardState editing", () => {
  it("derives display content, editability and edited state from the row", () => {
    expect(makeState().state.displayContent).toBe(QUOTE);
    expect(makeState().state.canEdit).toBe(true);
    expect(makeState().state.edited).toBe(false);

    const edited = makeState({
      clipping: makeClipping({
        kind: "highlight",
        content_edited: "Edited quote",
        edited_at: "2020-01-07T10:15:00",
      }),
    }).state;
    expect(edited.displayContent).toBe("Edited quote");
    expect(edited.canEdit).toBe(false);
    expect(edited.edited).toBe(true);

    const empty = makeState({ clipping: makeClipping({ content: null }) }).state;
    expect(empty.displayContent).toBeNull();
  });

  it("seeds the draft from the edited or original content on startEditing", () => {
    const original = makeState().state;
    original.startEditing();
    expect(original.editing).toBe(true);
    expect(original.draft).toBe(QUOTE);

    const edited = makeState({
      clipping: makeClipping({ content_edited: "Edited quote" }),
    }).state;
    edited.startEditing();
    expect(edited.draft).toBe("Edited quote");

    const empty = makeState({ clipping: makeClipping({ content: null }) }).state;
    empty.startEditing();
    expect(empty.draft).toBe("");
  });

  it("saves through onEdit and leaves editing mode on success", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { state, onEdit } = makeState({
      onEdit: async (_id, _content) => {
        await gate;
        return true;
      },
    });
    state.startEditing();
    state.draft = "Edited by test";

    const save = state.save();
    expect(state.saving).toBe(true);
    release();
    await save;

    expect(onEdit).toHaveBeenCalledWith(7, "Edited by test");
    expect(state.editing).toBe(false);
    expect(state.saving).toBe(false);
  });

  it("keeps editing open when the save is refused", async () => {
    const { state, onEdit } = makeState({ onEdit: async () => false });
    state.startEditing();
    state.draft = "Edited by test";

    await state.save();

    expect(onEdit).toHaveBeenCalledWith(7, "Edited by test");
    expect(state.editing).toBe(true);
    expect(state.draft).toBe("Edited by test");
    expect(state.saving).toBe(false);
  });

  it("cancels editing without clearing the draft", () => {
    const { state } = makeState();
    state.startEditing();
    state.draft = "Working copy";

    state.cancelEditing();

    expect(state.editing).toBe(false);
    expect(state.draft).toBe("Working copy");
  });
});

describe("CardState tags", () => {
  it("toggles the tag form and clears the draft only when closing", () => {
    const { state } = makeState();
    state.tagDraft = "nueva";

    state.toggleTagForm();
    expect(state.tagFormOpen).toBe(true);
    expect(state.tagDraft).toBe("nueva");

    state.toggleTagForm();
    expect(state.tagFormOpen).toBe(false);
    expect(state.tagDraft).toBe("");
  });

  it("focuses the tag input while the form is open", () => {
    const { state } = makeState();
    const focus = vi.fn();
    const input = { focus } as unknown as HTMLInputElement;

    state.focusTagInput();
    state.tagInput = input;
    state.focusTagInput();
    expect(focus).not.toHaveBeenCalled();

    state.tagFormOpen = true;
    state.focusTagInput();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("adds a trimmed tag and closes the form on success", async () => {
    const { state, onAddTag } = makeState();
    state.tagFormOpen = true;
    state.tagDraft = "  nueva  ";

    await state.submitTag(state.tagDraft);

    expect(onAddTag).toHaveBeenCalledWith(7, "nueva");
    expect(state.tagFormOpen).toBe(false);
    expect(state.tagDraft).toBe("");
    expect(state.tagSaving).toBe(false);
  });

  it("ignores blank submissions and keeps the form open when the add fails", async () => {
    const { state, onAddTag } = makeState({ onAddTag: async () => false });
    state.tagFormOpen = true;
    state.tagDraft = "   ";

    await state.submitTag(state.tagDraft);
    expect(onAddTag).not.toHaveBeenCalled();
    expect(state.tagFormOpen).toBe(true);

    state.tagDraft = "nueva";
    await state.submitTag(state.tagDraft);
    expect(onAddTag).toHaveBeenCalledWith(7, "nueva");
    expect(state.tagFormOpen).toBe(true);
    expect(state.tagDraft).toBe("nueva");
    expect(state.tagSaving).toBe(false);
  });

  it("ignores a second submit while the first add is in flight", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const { state, onAddTag } = makeState({
      onAddTag: async (_id, _name) => {
        await gate;
        return true;
      },
    });
    state.tagFormOpen = true;

    const first = state.submitTag("uno");
    const second = state.submitTag("dos");
    expect(state.tagSaving).toBe(true);
    expect(onAddTag).toHaveBeenCalledTimes(1);
    expect(onAddTag).toHaveBeenCalledWith(7, "uno");

    release();
    await Promise.all([first, second]);
    expect(state.tagSaving).toBe(false);
  });

  it("closes the tag form on Escape without touching other keys", () => {
    const { state } = makeState();
    state.tagFormOpen = true;
    state.tagDraft = "nueva";

    const other = keyEvent("a");
    state.onTagKeydown(other);
    expect(other.preventDefault).not.toHaveBeenCalled();
    expect(state.tagFormOpen).toBe(true);

    const escape = keyEvent("Escape");
    state.onTagKeydown(escape);
    expect(escape.preventDefault).toHaveBeenCalledTimes(1);
    expect(escape.stopPropagation).toHaveBeenCalledTimes(1);
    expect(state.tagFormOpen).toBe(false);
    expect(state.tagDraft).toBe("");
  });

  it("filters suggestions by substring, excludes attached tags and limits to six", () => {
    const allTags: Tag[] = [
      { id: 1, name: "alfa" },
      { id: 2, name: "Alfajor" },
      { id: 3, name: "alfombra" },
      { id: 4, name: "beta" },
      { id: 5, name: "alga" },
      { id: 6, name: "alma" },
      { id: 7, name: "alondra" },
      { id: 8, name: "alpaca" },
      { id: 9, name: "alquiler" },
      { id: 10, name: "altura" },
    ];
    const { state } = makeState({
      allTags,
      clipping: makeClipping({ tags: [{ id: 11, name: "Alfa" }] }),
    });

    expect(state.suggestions).toEqual([]);
    state.tagDraft = "   ";
    expect(state.suggestions).toEqual([]);

    state.tagDraft = " AL ";
    expect(state.suggestions.map((tag) => tag.id)).toEqual([2, 3, 5, 6, 7, 8]);

    state.tagDraft = "bet";
    expect(state.suggestions.map((tag) => tag.id)).toEqual([4]);
  });

  it("shows only the first three chips until tags are expanded", () => {
    const { state } = makeState();
    expect(state.chips.hidden).toBe(1);
    expect(state.visibleTags.map((tag) => tag.id)).toEqual([1, 2, 3]);

    state.tagsExpanded = true;
    expect(state.visibleTags.map((tag) => tag.id)).toEqual([1, 2, 3, 4]);

    const short = makeState({
      clipping: makeClipping({ tags: TAGS.slice(0, 2) }),
    }).state;
    expect(short.chips.hidden).toBe(0);
    expect(short.visibleTags.map((tag) => tag.id)).toEqual([1, 2]);
  });
});

describe("CardState overflow menu", () => {
  it("does not open without a trigger", () => {
    const { state } = makeState();

    state.toggleOverflow();

    expect(state.overflowOpen).toBe(false);
    expect(state.menuStyle).toBe("");
  });

  it("places the menu on open and closes on the next toggle", () => {
    const { state } = makeState();
    const trigger = makeTrigger();
    state.overflowTrigger = trigger.element;

    state.toggleOverflow();
    expect(state.overflowOpen).toBe(true);
    expect(state.menuStyle).toBe("right:100px;top:238px");

    state.toggleOverflow();
    expect(state.overflowOpen).toBe(false);
    expect(state.menuStyle).toBe("right:100px;top:238px");
  });

  it("flips the menu upward when the viewport below is short", () => {
    const { state } = makeState();
    state.overflowTrigger = makeTrigger({
      right: 900,
      top: 600,
      bottom: 634,
    }).element;

    state.toggleOverflow();

    expect(state.menuStyle).toBe("right:100px;bottom:204px");
  });

  it("uses the root font size to decide the flip", () => {
    const { state, dom } = makeState();
    const rect = { right: 900, top: 500, bottom: 534 };

    state.positionMenu(rect);
    expect(state.menuStyle).toBe("right:100px;top:538px");

    dom.setRootFont(20);
    state.positionMenu(rect);
    expect(state.menuStyle).toBe("right:100px;bottom:304px");
  });

  it("watches scroll and resize only while the menu is open", () => {
    const { state, dom } = makeState();
    expect(state.watchOverflow()).toBeUndefined();

    const trigger = makeTrigger();
    state.overflowTrigger = trigger.element;
    state.toggleOverflow();
    const stop = state.watchOverflow();

    expect(dom.watchers).toHaveLength(1);
    trigger.setRect({ right: 800, top: 200, bottom: 234 });
    dom.watchers[0]!();
    expect(state.menuStyle).toBe("right:200px;top:238px");

    stop?.();
    expect(dom.stops[0]).toHaveBeenCalledTimes(1);
  });

  it("closes the menu before running an overflow action", () => {
    const { state } = makeState();
    state.overflowOpen = true;
    const action = vi.fn(() => {
      expect(state.overflowOpen).toBe(false);
    });

    state.runOverflow(action);

    expect(action).toHaveBeenCalledTimes(1);
    expect(state.overflowOpen).toBe(false);
  });

  it("closes on Escape and returns focus to the trigger", () => {
    const { state } = makeState();
    const trigger = makeTrigger();
    state.overflowTrigger = trigger.element;
    state.overflowOpen = true;

    const event = keyEvent("Escape");
    state.onOverflowKeydown(event);

    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(event.stopPropagation).toHaveBeenCalledTimes(1);
    expect(state.overflowOpen).toBe(false);
    expect(trigger.focus).toHaveBeenCalledTimes(1);
  });

  it("ignores Escape and arrows while the menu is closed", () => {
    const { state } = makeState();
    const trigger = makeTrigger();
    state.overflowTrigger = trigger.element;

    for (const key of ["Escape", "ArrowDown", "ArrowUp"]) {
      const event = keyEvent(key);
      state.onOverflowKeydown(event);
      expect(event.preventDefault).not.toHaveBeenCalled();
      expect(event.stopPropagation).not.toHaveBeenCalled();
    }
    expect(trigger.focus).not.toHaveBeenCalled();
  });

  it("moves focus through menu items with the arrow keys", () => {
    const { state, dom } = makeState();
    const menu = makeMenu();
    state.overflowOpen = true;
    state.overflowWrap = menu.wrap;

    const first = keyEvent("ArrowDown");
    state.onOverflowKeydown(first);
    expect(first.preventDefault).toHaveBeenCalledTimes(1);
    expect(first.stopPropagation).toHaveBeenCalledTimes(1);
    expect(menu.items[0].focus).toHaveBeenCalledTimes(1);

    dom.setActive(menu.items[0].element);
    state.onOverflowKeydown(keyEvent("ArrowDown"));
    expect(menu.items[1].focus).toHaveBeenCalledTimes(1);

    dom.setActive(menu.items[2].element);
    state.onOverflowKeydown(keyEvent("ArrowDown"));
    expect(menu.items[0].focus).toHaveBeenCalledTimes(2);

    dom.setActive(menu.items[0].element);
    state.onOverflowKeydown(keyEvent("ArrowUp"));
    expect(menu.items[2].focus).toHaveBeenCalledTimes(1);

    dom.setActive({} as HTMLElement);
    state.onOverflowKeydown(keyEvent("ArrowUp"));
    expect(menu.items[2].focus).toHaveBeenCalledTimes(2);

    const other = keyEvent("Enter");
    state.onOverflowKeydown(other);
    expect(other.preventDefault).not.toHaveBeenCalled();
  });

  it("ignores arrows when there are no menu items", () => {
    const { state } = makeState();
    const menu = makeMenu();
    menu.setItems([]);
    state.overflowOpen = true;
    state.overflowWrap = menu.wrap;

    const event = keyEvent("ArrowDown");
    state.onOverflowKeydown(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(event.stopPropagation).not.toHaveBeenCalled();
  });

  it("keeps the menu open while focus stays inside it", () => {
    const { state, dom } = makeState();
    const wrap = {} as HTMLDivElement;
    const inside = {} as Node;
    state.overflowOpen = true;
    state.overflowWrap = wrap;
    dom.markInside(inside);

    state.onOverflowFocusout(focusEvent(inside));
    expect(state.overflowOpen).toBe(true);

    state.onOverflowFocusout(focusEvent({} as Node));
    expect(state.overflowOpen).toBe(false);
  });

  it("closes on focusout when the menu is open and ignores it when closed", () => {
    const { state } = makeState();
    state.onOverflowFocusout(focusEvent(null));
    expect(state.overflowOpen).toBe(false);

    state.overflowOpen = true;
    state.onOverflowFocusout(focusEvent(null));
    expect(state.overflowOpen).toBe(false);
  });
});
