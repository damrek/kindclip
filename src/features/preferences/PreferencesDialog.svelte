<script lang="ts">
  import { getContext } from "svelte";
  import Icon from "../../shared/components/Icon.svelte";
  import Modal from "../../shared/components/Modal.svelte";
  import PreferencesAppearancePane from "./PreferencesAppearancePane.svelte";
  import PreferencesDataPane from "./PreferencesDataPane.svelte";
  import PreferencesGeneralPane from "./PreferencesGeneralPane.svelte";
  import PreferencesShortcutsPane from "./PreferencesShortcutsPane.svelte";
  import ScrollFadeOverlay from "../../shared/components/ScrollFadeOverlay.svelte";
  import { PANELS, PreferencesPanelState } from "./state/preferencesPanel.svelte";
  import type { PreferencesPanel } from "../../shared/state/overlays.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext, type Locale } from "../../shared/i18n";
  import type { DarkPalette, ThemeMode } from "./theme";
  import type { FontFamily, FontScale } from "./font";
  import type { Density } from "./density";
  import { ScrollFade } from "../../shared/scrollFade.svelte";

  type PanelId = PreferencesPanel;

  interface Props {
    locale: Locale;
    theme: ThemeMode;
    palette: DarkPalette;
    font: FontScale;
    fontFamily: FontFamily;
    density: Density;
    backingUp: boolean;
    backupStatus: string | null;
    autoBackup: boolean;
    closeToTray: boolean;
    autostart: boolean;
    initialPanel?: PanelId;
    request?: number;
    onLocale: (locale: Locale) => void;
    onTheme: (choice: ThemeMode) => void;
    onPalette: (palette: DarkPalette) => void;
    onFont: (scale: FontScale) => void;
    onFontFamily: (family: FontFamily) => void;
    onDensity: (level: Density) => void;
    onAutoBackup: (enabled: boolean) => void;
    onCloseToTray: (enabled: boolean) => void;
    onAutostart: (enabled: boolean) => void;
    onOpenDb: () => Promise<string | null>;
    onOpenLogs: () => Promise<string | null>;
    onBackup: () => void;
    onRestore: () => void;
    onClose: () => void;
  }

  const {
    locale,
    theme,
    palette,
    font,
    fontFamily,
    density,
    backingUp,
    backupStatus,
    autoBackup,
    closeToTray,
    autostart,
    initialPanel = "general",
    request = 0,
    onLocale,
    onTheme,
    onPalette,
    onFont,
    onFontFamily,
    onDensity,
    onAutoBackup,
    onCloseToTray,
    onAutostart,
    onOpenDb,
    onOpenLogs,
    onBackup,
    onRestore,
    onClose,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const state = new PreferencesPanelState({
    initialPanel: () => initialPanel,
    request: () => request,
    t: (key) => i18n.t(key),
    onOpenDb: () => onOpenDb(),
    onOpenLogs: () => onOpenLogs(),
  });
  state.mount();

  const fade = new ScrollFade();
</script>

<Modal
  label={i18n.t("prefs.title")}
  onClose={onClose}
  panel="flex h-[min(37.5rem,85vh)] w-full max-w-[54rem] flex-col overflow-hidden rounded-2xl border border-line bg-surface"
>
  <div
    class="flex shrink-0 items-center justify-between gap-4 border-b border-line-subtle py-2.5 pr-2.5 pl-4"
  >
    <div class="flex min-w-0 flex-1 items-center gap-3">
      <h2 class="shrink-0 text-[0.8125rem] font-semibold text-fg">{i18n.t("prefs.title")}</h2>
      <div class="relative w-full max-w-64">
        <Icon
          name="search"
          class="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-fg-subtle"
        />
        <input
          type="search"
          bind:value={state.query}
          placeholder={i18n.t("prefs.search")}
          aria-label={i18n.t("prefs.search")}
          spellcheck="false"
          onkeydown={(event) => {
            if (event.key === "Escape" && state.searching) {
              event.preventDefault();
              state.query = "";
            }
          }}
          class="h-8 w-full appearance-none rounded-lg border border-line bg-surface-inset pr-8 pl-8 text-[0.75rem] text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong focus-visible:ring-2 focus-visible:ring-accent"
        />
        {#if state.searching}
          <button
            type="button"
            onclick={() => (state.query = "")}
            aria-label={i18n.t("search.clear")}
            class="absolute top-1/2 right-1 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-fg-subtle transition hover:bg-surface-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Icon name="close" class="size-3" />
          </button>
        {/if}
      </div>
    </div>
    <button
      type="button"
      onclick={onClose}
      aria-label={i18n.t("prefs.close")}
      title={i18n.t("prefs.close")}
      class="flex h-7 w-7 items-center justify-center rounded-lg text-lg leading-none text-fg-subtle transition hover:bg-surface-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      ×
    </button>
  </div>

  <div class="flex min-h-0 flex-1">
    <div
      bind:this={state.tablist}
      role="tablist"
      aria-orientation="vertical"
      aria-label={i18n.t("prefs.title")}
      class="flex w-48 shrink-0 flex-col gap-0.5 border-r border-line-subtle bg-surface-inset p-2"
    >
      {#each PANELS as item, index (item.id)}
        <button
          type="button"
          role="tab"
          id={`prefs-tab-${item.id}`}
          aria-selected={state.panel === item.id}
          aria-controls={state.searching ? "prefs-search-results" : `prefs-panel-${item.id}`}
          tabindex={state.panel === item.id ? 0 : -1}
          onclick={() => state.selectPanel(item.id)}
          onkeydown={(event) => state.onTabKeydown(event, index)}
          class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent {state.panel ===
          item.id
            ? 'bg-surface-active font-medium text-fg'
            : 'text-fg-muted hover:bg-surface-hover hover:text-fg'}"
        >
          <Icon name={item.icon} class="size-4 shrink-0" />
          <span class="truncate">{i18n.t(item.label)}</span>
        </button>
      {/each}
    </div>

    <div class="relative min-h-0 flex-1">
      <div
        bind:this={state.content}
        use:fade.track
        class="h-full overflow-y-auto overscroll-contain px-4 pt-4 pb-6"
      >
        <div
          role="tabpanel"
          id={state.searching ? "prefs-search-results" : `prefs-panel-${state.panel}`}
          aria-labelledby={state.searching ? undefined : `prefs-tab-${state.panel}`}
          aria-label={state.searching ? i18n.t("prefs.searchResults") : undefined}
          tabindex={state.searching ? -1 : 0}
          class="outline-none"
        >
          {#if state.searching && state.matchedPanels.size === 0}
            <p class="py-10 text-center text-[0.8125rem] text-fg-subtle">
              {i18n.t("prefs.searchEmpty", { query: state.query.trim() })}
            </p>
          {/if}

          <PreferencesGeneralPane
            {state}
            {locale}
            {closeToTray}
            {autostart}
            {onLocale}
            {onCloseToTray}
            {onAutostart}
          />

          <PreferencesAppearancePane
            {state}
            {theme}
            {palette}
            {font}
            {fontFamily}
            {density}
            {onTheme}
            {onPalette}
            {onFont}
            {onFontFamily}
            {onDensity}
          />

          <PreferencesDataPane
            {state}
            {backingUp}
            {backupStatus}
            {autoBackup}
            {onAutoBackup}
            {onBackup}
            {onRestore}
          />

          <PreferencesShortcutsPane {state} />
        </div>
      </div>
      <ScrollFadeOverlay visible={fade.moreBelow} class="inset-x-0 bottom-0 h-6" />
    </div>
  </div>
</Modal>
