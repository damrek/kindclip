import { untrack } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import type { I18nKey } from "../../../shared/i18n";
import { foldText } from "../../../shared/library";
import type { PreferencesPanel } from "../../../shared/state/overlays.svelte";

export type PanelId = PreferencesPanel;
export type RowIcon =
  | "settings"
  | "sliders"
  | "database"
  | "globe"
  | "sun"
  | "type"
  | "list"
  | "backup"
  | "restore"
  | "fileText"
  | "inbox"
  | "power"
  | "keyboard"
  | "chevron";

export const PANELS: { id: PanelId; icon: RowIcon; label: I18nKey }[] = [
  { id: "general", icon: "settings", label: "prefs.general" },
  { id: "appearance", icon: "sliders", label: "prefs.appearance" },
  { id: "data", icon: "database", label: "prefs.data" },
  { id: "shortcuts", icon: "keyboard", label: "prefs.shortcuts" },
];

const SHORTCUT_KEYS: I18nKey[] = [
  "shortcuts.group.search",
  "shortcuts.group.dialogs",
  "shortcuts.group.navigation",
  "shortcuts.group.actions",
  "shortcuts.commandPalette",
  "shortcuts.focusSearch",
  "shortcuts.clearSearch",
  "shortcuts.closeDialog",
  "shortcuts.help",
  "shortcuts.nextClipping",
  "shortcuts.prevClipping",
  "shortcuts.openClipping",
  "shortcuts.nextPage",
  "shortcuts.prevPage",
  "shortcuts.sidebar",
  "shortcuts.filters",
  "shortcuts.favorite",
  "shortcuts.copy",
  "shortcuts.copyQuote",
  "shortcuts.preferences",
];

const SEARCH_SECTIONS: { panel: PanelId; title: I18nKey; rows: I18nKey[] }[] = [
  { panel: "general", title: "prefs.section.app", rows: ["lang.label"] },
  {
    panel: "general",
    title: "prefs.behavior",
    rows: ["prefs.closeToTray", "prefs.autostart"],
  },
  {
    panel: "appearance",
    title: "prefs.section.color",
    rows: ["prefs.theme", "prefs.darkPalette"],
  },
  {
    panel: "appearance",
    title: "prefs.section.text",
    rows: ["prefs.fontFamily", "prefs.font", "prefs.density"],
  },
  {
    panel: "data",
    title: "prefs.section.backups",
    rows: ["prefs.autoBackup", "prefs.backup", "prefs.restore"],
  },
  { panel: "data", title: "prefs.section.storage", rows: ["db.open"] },
  { panel: "data", title: "prefs.diagnostics", rows: ["logs.open"] },
  { panel: "shortcuts", title: "shortcuts.title", rows: SHORTCUT_KEYS },
];

export interface PreferencesPanelDeps {
  initialPanel: () => PanelId;
  request: () => number;
  t: (key: I18nKey) => string;
  onOpenDb: () => Promise<string | null>;
  onOpenLogs: () => Promise<string | null>;
}

export class PreferencesPanelState {
  panel = $state<PanelId>("general");
  query = $state("");
  logsError = $state<string | null>(null);
  dbError = $state<string | null>(null);
  revealing = $state(false);
  tablist = $state<HTMLElement | null>(null);
  content = $state<HTMLElement | null>(null);
  #deps!: PreferencesPanelDeps;

  searching = $derived(this.query.trim() !== "");
  needle = $derived(foldText(this.query.trim()));

  constructor(deps: PreferencesPanelDeps) {
    this.#deps = deps;
    this.panel = untrack(() => deps.initialPanel());
  }

  mount(): void {
    $effect(() => {
      this.syncRequest();
    });
  }

  matches(value: string): boolean {
    return this.needle === "" || foldText(value).includes(this.needle);
  }

  paneMatches(id: PanelId): boolean {
    if (!this.searching) return true;
    const item = PANELS.find((entry) => entry.id === id);
    return item !== undefined && this.matches(this.#deps.t(item.label));
  }

  sectionMatches(id: PanelId, title: I18nKey, rows: I18nKey[]): boolean {
    return (
      !this.searching ||
      this.paneMatches(id) ||
      this.matches(this.#deps.t(title)) ||
      rows.some((key) => this.matches(this.#deps.t(key)))
    );
  }

  rowMatches(id: PanelId, title: I18nKey, label: I18nKey): boolean {
    return (
      !this.searching ||
      this.paneMatches(id) ||
      this.matches(this.#deps.t(title)) ||
      this.matches(this.#deps.t(label))
    );
  }

  matchedPanels = $derived.by(() => {
    const found = new SvelteSet<PanelId>();
    for (const section of SEARCH_SECTIONS) {
      if (this.sectionMatches(section.panel, section.title, section.rows)) {
        found.add(section.panel);
      }
    }
    return found;
  });

  shortcutFilter = $derived(
    this.searching &&
      !this.paneMatches("shortcuts") &&
      !this.matches(this.#deps.t("shortcuts.title"))
      ? this.query.trim()
      : "",
  );

  selectPanel(id: PanelId): void {
    this.query = "";
    this.panel = id;
    if (this.content !== null) {
      this.content.scrollTop = 0;
    }
  }

  syncRequest(): void {
    const requested = this.#deps.initialPanel();
    const revision = this.#deps.request();
    if (revision >= 0 && requested !== untrack(() => this.panel)) {
      this.selectPanel(requested);
    }
  }

  onTabKeydown(event: KeyboardEvent, index: number): void {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    const target =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? PANELS.length - 1
          : step === 0
            ? null
            : (index + step + PANELS.length) % PANELS.length;
    if (target === null) {
      return;
    }
    event.preventDefault();
    this.selectPanel(PANELS[target].id);
    this.tablist?.querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus();
  }

  async revealDatabase(): Promise<void> {
    if (this.revealing) return;
    this.dbError = null;
    this.revealing = true;
    try {
      this.dbError = await this.#deps.onOpenDb();
    } finally {
      this.revealing = false;
    }
  }

  async openLogs(): Promise<void> {
    this.logsError = await this.#deps.onOpenLogs();
  }
}
