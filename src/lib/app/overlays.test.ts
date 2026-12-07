import { describe, expect, it } from "vitest";
import { escapeLayer, Overlays, type EscapeState, type OverlayDom } from "./overlays.svelte";

const closed: EscapeState = {
  reading: false,
  palette: false,
  updates: false,
  reset: false,
  exportOpen: false,
  reminder: false,
  reminderList: false,
  library: false,
  stats: false,
  restore: false,
  preferences: false,
  filters: false,
  query: "",
  selection: false,
};

describe("escapeLayer", () => {
  it("returns none when nothing is open", () => {
    expect(escapeLayer(closed)).toBe("none");
  });

  it("closes the innermost layer first", () => {
    expect(escapeLayer({ ...closed, palette: true, library: true })).toBe("palette");
    expect(escapeLayer({ ...closed, library: true, stats: true })).toBe("library");
    expect(escapeLayer({ ...closed, reminder: true, library: true })).toBe("reminder");
    expect(escapeLayer({ ...closed, reminder: true, reminderList: true })).toBe("reminder");
    expect(escapeLayer({ ...closed, reminderList: true, library: true })).toBe(
      "reminderList",
    );
    expect(escapeLayer({ ...closed, filters: true, query: "aurora" })).toBe("filters");
  });

  it("leaves Escape to the reading view", () => {
    expect(escapeLayer({ ...closed, reading: true, palette: true })).toBe("reading");
  });

  it("closes the update dialog before the layers behind it", () => {
    expect(escapeLayer({ ...closed, updates: true })).toBe("updates");
    expect(escapeLayer({ ...closed, updates: true, selection: true })).toBe("updates");
    expect(escapeLayer({ ...closed, updates: true, preferences: true })).toBe("updates");
    // A dialog opened on top with the keyboard still closes first.
    expect(escapeLayer({ ...closed, updates: true, palette: true })).toBe("palette");
  });

  it("clears the query, then the selection", () => {
    expect(escapeLayer({ ...closed, query: "aurora", selection: true })).toBe("query");
    expect(escapeLayer({ ...closed, selection: true })).toBe("selection");
  });

  it("maps every single open surface to its own layer", () => {
    const table: Array<[keyof EscapeState, string]> = [
      ["reading", "reading"],
      ["palette", "palette"],
      ["updates", "updates"],
      ["reset", "reset"],
      ["exportOpen", "export"],
      ["reminder", "reminder"],
      ["reminderList", "reminderList"],
      ["library", "library"],
      ["stats", "stats"],
      ["restore", "restore"],
      ["preferences", "preferences"],
      ["filters", "filters"],
      ["query", "query"],
      ["selection", "selection"],
    ];

    for (const [key, layer] of table) {
      const value = key === "query" ? "aurora" : true;
      expect(escapeLayer({ ...closed, [key]: value } as EscapeState), key).toBe(layer);
    }
  });
});

function stateOf(overlays: Overlays): EscapeState {
  return {
    ...closed,
    palette: overlays.palette,
    reminder: overlays.reminder,
    reminderList: overlays.reminderList,
    preferences: overlays.preferences,
    filters: overlays.filters,
    query: overlays.paletteQuery,
    selection: overlays.selectedId !== null,
  };
}

describe("Overlays escape contract", () => {
  it("gives every overlay surface a layer that closes it", () => {
    const surfaces: Array<[string, (overlays: Overlays) => void]> = [
      ["palette", (overlays) => overlays.openPalette(false)],
      ["filters", (overlays) => overlays.openFilters()],
      ["preferences", (overlays) => overlays.openPreferences()],
      ["reminder", (overlays) => overlays.openReminder()],
      ["reminderList", (overlays) => overlays.openReminderList()],
      ["selection", (overlays) => overlays.select(7)],
    ];

    for (const [name, open] of surfaces) {
      const overlays = new Overlays(fakeDom().dom);
      open(overlays);
      expect(escapeLayer(stateOf(overlays)), name).toBe(name);
    }
  });
});

function fakeDom() {
  const focused: Array<HTMLElement | null> = [];
  const blurred: number[] = [];
  let active: HTMLElement | null = null;
  let renders = 0;
  const element = { isConnected: true, focus: () => {} } as unknown as HTMLElement;
  const dom: OverlayDom = {
    activeElement: () => active,
    focus: (target) => {
      focused.push(target);
    },
    blurActive: () => {
      blurred.push(1);
    },
    afterRender: async () => {
      renders += 1;
    },
  };
  return {
    dom,
    element,
    focused,
    blurred,
    renders: () => renders,
    setActive: (next: HTMLElement | null) => {
      active = next;
    },
  };
}

describe("Overlays", () => {
  it("opens one dialog at a time and remembers the opener", () => {
    const fake = fakeDom();
    const overlays = new Overlays(fake.dom);
    fake.setActive(fake.element);

    overlays.openPalette(false);
    overlays.openPalette(false);
    overlays.openPreferences();

    expect(overlays.palette).toBe(true);
    expect(overlays.preferences).toBe(true);
    expect(fake.renders()).toBe(0);
  });

  it("remembers the pane a preferences dialog opens on", () => {
    const overlays = new Overlays(fakeDom().dom);

    overlays.openPreferences("shortcuts");
    expect(overlays.preferencesPanel).toBe("shortcuts");
  });

  it("switches an open preferences dialog to a requested pane", () => {
    const overlays = new Overlays(fakeDom().dom);
    overlays.openPreferences();

    overlays.openPreferences("shortcuts");

    expect(overlays.preferences).toBe(true);
    expect(overlays.preferencesPanel).toBe("shortcuts");
    expect(overlays.preferencesRequest).toBe(2);
  });

  it("keeps the current pane when preferences reopens without a request", () => {
    const overlays = new Overlays(fakeDom().dom);
    overlays.openPreferences("data");

    overlays.openPreferences();

    expect(overlays.preferencesPanel).toBe("data");
  });

  it("refuses the palette while another dialog blocks it", () => {
    const overlays = new Overlays(fakeDom().dom);
    overlays.openPalette(true);
    expect(overlays.palette).toBe(false);
  });

  it("restores focus to the opener after the render", async () => {
    const fake = fakeDom();
    const overlays = new Overlays(fake.dom);
    fake.setActive(fake.element);
    overlays.openPalette(false);

    overlays.closePalette(null);
    await Promise.resolve();

    expect(overlays.palette).toBe(false);
    expect(fake.focused).toEqual([fake.element]);
  });

  it("falls back to the list when the opener unmounted", async () => {
    const fake = fakeDom();
    const overlays = new Overlays(fake.dom);
    const stale = { isConnected: false } as HTMLElement;
    fake.setActive(stale);
    const fallback = { isConnected: true, focus: () => {} } as unknown as HTMLElement;
    overlays.openPreferences();

    overlays.closePreferences(fallback);
    await Promise.resolve();

    expect(fake.focused).toEqual([fallback]);
  });

  it("keeps the opener when another dialog takes over", async () => {
    const fake = fakeDom();
    const overlays = new Overlays(fake.dom);
    fake.setActive(fake.element);
    overlays.openPreferences();

    overlays.closePreferences(null, false);
    await Promise.resolve();

    expect(fake.focused).toEqual([]);
    // The next dialog still returns focus to the original opener.
    overlays.openFilters();
    overlays.closeFilters();
    overlays.openPalette(false);
    overlays.closePalette(null);
    await Promise.resolve();
    expect(fake.focused).toEqual([fake.element]);
  });

  it("clears a selection and drops its focus ring", () => {
    const fake = fakeDom();
    const overlays = new Overlays(fake.dom);
    overlays.select(7);

    overlays.clearSelection();

    expect(overlays.selectedId).toBeNull();
    expect(fake.blurred).toHaveLength(1);
  });

  it("opens and closes the filter popover", () => {
    const overlays = new Overlays(fakeDom().dom);
    overlays.openFilters();

    expect(overlays.filters).toBe(true);
    overlays.closeFilters();
    expect(overlays.filters).toBe(false);
  });

  it("starts with an empty palette query", () => {
    const overlays = new Overlays(fakeDom().dom);
    expect(overlays.paletteQuery).toBe("");
  });

  it("keeps the palette query across a close and reopen", () => {
    const overlays = new Overlays(fakeDom().dom);
    overlays.paletteQuery = "aurora";
    overlays.openPalette(false);
    overlays.closePalette(null);
    overlays.openPalette(false);

    expect(overlays.paletteQuery).toBe("aurora");
  });
});
