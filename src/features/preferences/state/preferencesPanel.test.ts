import { describe, expect, it, vi } from "vitest";
import { translate, type I18nKey } from "../../../shared/i18n";
import type { PreferencesPanel } from "../../../shared/state/overlays.svelte";
import { PANELS, PreferencesPanelState, type PreferencesPanelDeps } from "./preferencesPanel.svelte";

function deferred(): { promise: Promise<string | null>; resolve: (value: string | null) => void } {
  let resolve: (value: string | null) => void = () => {};
  const promise = new Promise<string | null>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function make(overrides: Partial<PreferencesPanelDeps> = {}) {
  let initialPanel: PreferencesPanel = "general";
  let request = 0;
  const focusTabs: Array<ReturnType<typeof vi.fn>> = PANELS.map(() => vi.fn());
  const tablist = {
    querySelectorAll: () => focusTabs.map((focus) => ({ focus })),
  } as unknown as HTMLElement;
  const onOpenDb = vi.fn(async (): Promise<string | null> => null);
  const onOpenLogs = vi.fn(async (): Promise<string | null> => null);
  const deps: PreferencesPanelDeps = {
    initialPanel: () => initialPanel,
    request: () => request,
    t: (key: I18nKey) => translate("en", key),
    onOpenDb,
    onOpenLogs,
    ...overrides,
  };
  const state = new PreferencesPanelState(deps);
  state.tablist = tablist;
  return {
    state,
    focusTabs,
    onOpenDb,
    onOpenLogs,
    setInitialPanel(next: PreferencesPanel) {
      initialPanel = next;
    },
    setRequest(next: number) {
      request = next;
    },
  };
}

function keyEvent(key: string) {
  return {
    key,
    preventDefault: vi.fn(),
  } as unknown as KeyboardEvent & { preventDefault: ReturnType<typeof vi.fn> };
}

describe("PreferencesPanelState navigation", () => {
  it("starts on the requested initial panel", () => {
    const { state } = make({ initialPanel: () => "shortcuts" });

    expect(state.panel).toBe("shortcuts");
  });

  it("selects a panel, clears the query and resets scroll", () => {
    const { state } = make();
    state.query = "backup";
    state.content = { scrollTop: 120 } as HTMLElement;

    state.selectPanel("data");

    expect(state.panel).toBe("data");
    expect(state.query).toBe("");
    expect(state.content.scrollTop).toBe(0);
  });

  it("switches when the requested panel changes through syncRequest", () => {
    const { state, setInitialPanel } = make();
    setInitialPanel("shortcuts");

    state.syncRequest();

    expect(state.panel).toBe("shortcuts");
  });

  it("does not reselect when the request names the active panel", () => {
    const { state, setInitialPanel, setRequest } = make({ initialPanel: () => "shortcuts" });
    state.query = "keep";
    state.content = { scrollTop: 40 } as HTMLElement;
    setInitialPanel("general");
    setRequest(-1);

    state.syncRequest();

    expect(state.panel).toBe("shortcuts");
    expect(state.query).toBe("keep");
    expect(state.content.scrollTop).toBe(40);
  });

  it("moves through tabs with arrows, Home and End and focuses the target tab", () => {
    const { state, focusTabs } = make();
    const down = keyEvent("ArrowDown");

    state.onTabKeydown(down, 0);
    expect(state.panel).toBe("appearance");
    expect(down.preventDefault).toHaveBeenCalled();
    expect(focusTabs[1]).toHaveBeenCalled();

    state.onTabKeydown(keyEvent("ArrowUp"), 1);
    expect(state.panel).toBe("general");

    state.onTabKeydown(keyEvent("ArrowUp"), 0);
    expect(state.panel).toBe("shortcuts");

    state.onTabKeydown(keyEvent("Home"), 3);
    expect(state.panel).toBe("general");

    state.onTabKeydown(keyEvent("End"), 0);
    expect(state.panel).toBe("shortcuts");
  });

  it("ignores unrelated keys", () => {
    const { state, focusTabs } = make();
    const event = keyEvent("Tab");

    state.onTabKeydown(event, 0);

    expect(state.panel).toBe("general");
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(focusTabs.some((focus) => focus.mock.calls.length > 0)).toBe(false);
  });
});

describe("PreferencesPanelState search", () => {
  it("folds case and accents when matching option labels", () => {
    const { state } = make();
    state.query = "APPLICATION";

    expect(state.searching).toBe(true);
    expect(state.sectionMatches("general", "prefs.section.app", ["lang.label"])).toBe(true);
    expect(state.paneMatches("general")).toBe(false);
    expect(state.paneMatches("data")).toBe(false);

    state.query = "aplicacion";
    expect(state.matches("Aplicación")).toBe(true);
  });

  it("matches when the panel title itself matches the query", () => {
    const { state } = make();
    state.query = "GENERAL";

    expect(state.paneMatches("general")).toBe(true);
    expect(state.rowMatches("general", "prefs.section.app", "lang.label")).toBe(true);
  });

  it("finds every panel that has a matching section", () => {
    const { state } = make();
    state.query = "restore";

    expect([...state.matchedPanels]).toEqual(["data"]);
    expect(state.paneMatches("data")).toBe(false);
    expect(state.sectionMatches("data", "prefs.section.backups", ["prefs.restore"])).toBe(true);
    expect(state.rowMatches("data", "prefs.section.backups", "prefs.restore")).toBe(true);
    expect(state.rowMatches("data", "prefs.section.backups", "prefs.backup")).toBe(false);
    expect(state.rowMatches("general", "prefs.section.app", "lang.label")).toBe(false);
  });

  it("treats an empty query as matching everything", () => {
    const { state } = make();

    expect(state.searching).toBe(false);
    expect(state.paneMatches("data")).toBe(true);
    expect(state.rowMatches("data", "prefs.section.backups", "prefs.restore")).toBe(true);
    expect(state.matchedPanels.size).toBe(PANELS.length);
  });

  it("filters the shortcut list only when the pane title itself does not match", () => {
    const { state } = make();
    state.query = " quote ";

    expect(state.shortcutFilter).toBe("quote");

    state.query = "keyboard";
    expect(state.paneMatches("shortcuts")).toBe(false);
    expect(state.shortcutFilter).toBe("");

    state.query = "";
    expect(state.shortcutFilter).toBe("");
  });
});

describe("PreferencesPanelState data actions", () => {
  it("reveals the database and stores the error result", async () => {
    const onOpenDb = vi.fn(async () => "denied");
    const { state } = make({ onOpenDb });

    await state.revealDatabase();

    expect(onOpenDb).toHaveBeenCalledTimes(1);
    expect(state.dbError).toBe("denied");
    expect(state.revealing).toBe(false);
  });

  it("ignores a second reveal while one is in flight", async () => {
    const pending = deferred();
    const onOpenDb = vi.fn(() => pending.promise);
    const { state } = make({ onOpenDb });

    const first = state.revealDatabase();
    expect(state.revealing).toBe(true);
    await state.revealDatabase();
    expect(onOpenDb).toHaveBeenCalledTimes(1);

    pending.resolve(null);
    await first;
    expect(state.revealing).toBe(false);
    expect(state.dbError).toBeNull();
  });

  it("stores the logs error result", async () => {
    const onOpenLogs = vi.fn(async () => "no logs folder");
    const { state } = make({ onOpenLogs });

    await state.openLogs();

    expect(onOpenLogs).toHaveBeenCalledTimes(1);
    expect(state.logsError).toBe("no logs folder");
  });
});
