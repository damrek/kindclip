<script lang="ts">
  import { getContext } from "svelte";
  import { invoke } from "@tauri-apps/api/core";
  import Icon from "./Icon.svelte";
  import Modal from "./Modal.svelte";
  import ScrollFadeOverlay from "./ScrollFadeOverlay.svelte";
  import ShortcutList from "./ShortcutList.svelte";
  import { describeError, logger } from "../lib/log";
  import {
    I18N_CONTEXT_KEY,
    LOCALES,
    LOCALE_NAMES,
    type I18nContext,
    type I18nKey,
    type Locale,
  } from "../lib/i18n";
  import {
    DARK_PALETTES,
    DARK_PALETTE_NAMES,
    THEME_MODES,
    type DarkPalette,
    type ThemeMode,
  } from "../lib/theme";
  import { FONT_SCALES, type FontScale } from "../lib/font";
  import { DENSITIES, type Density } from "../lib/density";
  import { ScrollFade } from "../lib/scrollFade.svelte";

  type PanelId = "general" | "appearance" | "data";
  type RowIcon =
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
    | "chevron";

  interface Props {
    locale: Locale;
    theme: ThemeMode;
    palette: DarkPalette;
    font: FontScale;
    density: Density;
    backingUp: boolean;
    backupStatus: string | null;
    autoBackup: boolean;
    closeToTray: boolean;
    autostart: boolean;
    onLocale: (locale: Locale) => void;
    onTheme: (choice: ThemeMode) => void;
    onPalette: (palette: DarkPalette) => void;
    onFont: (scale: FontScale) => void;
    onDensity: (level: Density) => void;
    onAutoBackup: (enabled: boolean) => void;
    onCloseToTray: (enabled: boolean) => void;
    onAutostart: (enabled: boolean) => void;
    onOpenDb: () => Promise<string | null>;
    onBackup: () => void;
    onRestore: () => void;
    onClose: () => void;
  }

  const {
    locale,
    theme,
    palette,
    font,
    density,
    backingUp,
    backupStatus,
    autoBackup,
    closeToTray,
    autostart,
    onLocale,
    onTheme,
    onPalette,
    onFont,
    onDensity,
    onAutoBackup,
    onCloseToTray,
    onAutostart,
    onOpenDb,
    onBackup,
    onRestore,
    onClose,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const PANELS: { id: PanelId; icon: RowIcon; label: I18nKey }[] = [
    { id: "general", icon: "settings", label: "prefs.general" },
    { id: "appearance", icon: "sliders", label: "prefs.appearance" },
    { id: "data", icon: "database", label: "prefs.data" },
  ];
  const CARD =
    "mt-1.5 divide-y divide-line-subtle overflow-hidden rounded-xl border border-line bg-surface-raised";

  let panel = $state<PanelId>("general");
  let logsError = $state<string | null>(null);
  let dbError = $state<string | null>(null);
  let revealing = $state(false);
  let tablist = $state<HTMLElement | null>(null);
  let content = $state<HTMLElement | null>(null);
  let shortcutsSection = $state<HTMLElement | null>(null);

  const active = $derived(PANELS.find((item) => item.id === panel) ?? PANELS[0]);
  const fade = new ScrollFade();

  const themeOptions = $derived(
    THEME_MODES.map((mode) => ({ value: mode, label: i18n.t(`theme.${mode}`) })),
  );
  const fontOptions = $derived(
    FONT_SCALES.map((scale) => ({ value: scale, label: i18n.t(`font.${scale}`) })),
  );
  const densityOptions = $derived(
    DENSITIES.map((level) => ({ value: level, label: i18n.t(`density.${level}`) })),
  );
  const localeOptions = $derived(
    LOCALES.map((code) => ({ value: code, label: LOCALE_NAMES[code] })),
  );

  function selectPanel(id: PanelId): void {
    panel = id;
    if (content !== null) {
      content.scrollTop = 0;
    }
  }

  function goShortcuts(): void {
    selectPanel("general");
    shortcutsSection?.scrollIntoView?.({ block: "start", behavior: "smooth" });
  }

  function onTabKeydown(event: KeyboardEvent, index: number): void {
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
    selectPanel(PANELS[target].id);
    tablist?.querySelectorAll<HTMLElement>('[role="tab"]')[target]?.focus();
  }

  async function revealDatabase(): Promise<void> {
    if (revealing) return;
    dbError = null;
    revealing = true;
    try {
      dbError = await onOpenDb();
    } finally {
      revealing = false;
    }
  }

  async function openLogs(): Promise<void> {
    logsError = null;
    try {
      await invoke("open_logs_dir");
      logger.info("logs: opened the logs folder");
    } catch (error) {
      logger.error("logs-open", error);
      logsError = i18n.t("logs.error", { message: describeError(error) });
    }
  }
</script>

  {#snippet sectionLabel(id: string, key: I18nKey)}
    <h4 id={id} class="text-[11px] font-medium text-fg-muted">{i18n.t(key)}</h4>
  {/snippet}

  {#snippet switchRow(
    icon: RowIcon,
    title: string,
    checked: boolean,
    toggle: (next: boolean) => void,
  )}
    <div class="flex items-center gap-3 px-3 py-2.5">
      <Icon name={icon} class="size-4 shrink-0 text-fg-subtle" />
      <p class="min-w-0 flex-1 text-[13px] text-fg">{title}</p>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        onclick={() => toggle(!checked)}
        class="relative h-5 w-9 shrink-0 cursor-pointer rounded-full border transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface {checked
          ? 'border-accent bg-accent'
          : 'border-line-strong bg-surface-active'}"
      >
        <span
          class="absolute top-0.5 left-0.5 size-3.5 rounded-full transition {checked
            ? 'translate-x-4 bg-inverse-fg'
            : 'bg-fg-subtle'}"
        ></span>
      </button>
    </div>
  {/snippet}

  {#snippet segmentedRow(
    icon: RowIcon,
    title: string,
    options: { value: string; label: string }[],
    value: string,
    select: (next: string) => void,
  )}
    <div class="flex items-center gap-3 px-3 py-2.5">
      <Icon name={icon} class="size-4 shrink-0 text-fg-subtle" />
      <p class="min-w-0 flex-1 text-[13px] text-fg">{title}</p>
      <div class="flex shrink-0 rounded-lg border border-line p-0.5" role="group" aria-label={title}>
        {#each options as option (option.value)}
          <button
            type="button"
            onclick={() => select(option.value)}
            aria-pressed={value === option.value}
            class="rounded-md px-2 py-0.5 text-[12px] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent {value ===
            option.value
              ? 'bg-inverse text-inverse-fg'
              : 'text-fg-muted hover:bg-surface-hover'}"
          >
            {option.label}
          </button>
        {/each}
      </div>
    </div>
  {/snippet}

  {#snippet selectRow(
    icon: RowIcon,
    title: string,
    options: { value: string; label: string }[],
    value: string,
    select: (next: string) => void,
  )}
    <div class="flex items-center gap-3 px-3 py-2.5">
      <Icon name={icon} class="size-4 shrink-0 text-fg-subtle" />
      <p class="min-w-0 flex-1 text-[13px] text-fg">{title}</p>
      <select
        {value}
        onchange={(event) => select(event.currentTarget.value)}
        aria-label={title}
        class="h-7 w-40 shrink-0 cursor-pointer rounded-md border border-line bg-surface-inset px-2 text-[12px] text-fg outline-none focus:border-line-strong focus-visible:ring-2 focus-visible:ring-accent"
      >
        {#each options as option (option.value)}
          <option value={option.value}>{option.label}</option>
        {/each}
      </select>
    </div>
  {/snippet}

  {#snippet actionRow(icon: RowIcon, title: string, action: () => void, disabled: boolean)}
    <button
      type="button"
      onclick={action}
      {disabled}
      class="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset disabled:opacity-40"
    >
      <Icon name={icon} class="size-4 shrink-0 text-fg-subtle" />
      <span class="min-w-0 flex-1 truncate text-[13px] text-fg">{title}</span>
      <Icon name="chevron" class="size-4 shrink-0 text-fg-subtle" />
    </button>
  {/snippet}

<Modal
  label={i18n.t("prefs.title")}
  onClose={onClose}
  panel="flex h-[min(37.5rem,85vh)] w-full max-w-[54rem] flex-col overflow-hidden rounded-2xl border border-line bg-surface"
>
  <div
    class="flex shrink-0 items-center justify-between gap-4 border-b border-line-subtle py-2.5 pr-2.5 pl-4"
  >
    <h2 class="text-[13px] font-semibold text-fg">{i18n.t("prefs.title")}</h2>
    <div class="flex items-center gap-1">
      <button
        type="button"
        onclick={goShortcuts}
        aria-label={i18n.t("shortcuts.open")}
        title={i18n.t("shortcuts.open")}
        class="flex h-7 items-center gap-1 rounded-lg px-1.5 text-fg-subtle transition hover:bg-surface-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Icon name="keyboard" />
        <kbd class="rounded border border-line px-1 text-[10px] font-medium leading-none">?</kbd>
      </button>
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
  </div>

  <div class="flex min-h-0 flex-1">
    <div
      bind:this={tablist}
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
          aria-selected={panel === item.id}
          aria-controls={`prefs-panel-${item.id}`}
          tabindex={panel === item.id ? 0 : -1}
          onclick={() => selectPanel(item.id)}
          onkeydown={(event) => onTabKeydown(event, index)}
          class="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent {panel ===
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
        bind:this={content}
        use:fade.track
        class="h-full overflow-y-auto overscroll-contain px-4 pt-4 pb-6"
      >
        <div
          role="tabpanel"
          id={`prefs-panel-${panel}`}
          aria-labelledby={`prefs-tab-${panel}`}
          tabindex="0"
          class="outline-none"
        >
          <h3 class="text-[13px] font-semibold text-fg">{i18n.t(active.label)}</h3>

          {#if panel === "general"}
            <section class="mt-3" aria-labelledby="prefs-section-app">
              {@render sectionLabel("prefs-section-app", "prefs.section.app")}
              <div class={CARD}>
                {@render selectRow(
                  "globe",
                  i18n.t("lang.label"),
                  localeOptions,
                  locale,
                  (next: string) => onLocale(next as Locale),
                )}
              </div>
            </section>

            <section class="mt-5" aria-labelledby="prefs-section-behavior">
              {@render sectionLabel("prefs-section-behavior", "prefs.behavior")}
              <div class={CARD}>
                {@render switchRow(
                  "inbox",
                  i18n.t("prefs.closeToTray"),
                  closeToTray,
                  onCloseToTray,
                )}
                {@render switchRow("power", i18n.t("prefs.autostart"), autostart, onAutostart)}
                <p class="px-3 py-2 text-[11px] text-fg-subtle">{i18n.t("prefs.remindersHint")}</p>
              </div>
            </section>

            <section bind:this={shortcutsSection} class="mt-5" aria-labelledby="prefs-shortcuts">
              {@render sectionLabel("prefs-shortcuts", "shortcuts.title")}
              <div class={CARD}>
                <ShortcutList />
                <p class="px-3 py-2 text-[11px] text-fg-subtle">{i18n.t("shortcuts.hint")}</p>
              </div>
            </section>
          {/if}

          {#if panel === "appearance"}
            <section class="mt-3" aria-labelledby="prefs-section-theme">
              {@render sectionLabel("prefs-section-theme", "prefs.section.color")}
              <div class={CARD}>
                {@render segmentedRow(
                  "sun",
                  i18n.t("prefs.theme"),
                  themeOptions,
                  theme,
                  (next: string) => onTheme(next as ThemeMode),
                )}
                <div class="px-3 py-3">
                  <div class="flex items-baseline justify-between gap-2">
                    <p class="text-[13px] text-fg">{i18n.t("prefs.darkPalette")}</p>
                    <span class="text-[11px] text-fg-muted">{i18n.t("prefs.paletteHint")}</span>
                  </div>
                  <div
                    class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
                    role="group"
                    aria-label={i18n.t("prefs.darkPalette")}
                  >
                    {#each DARK_PALETTES as option (option)}
                      <button
                        type="button"
                        onclick={() => onPalette(option)}
                        aria-pressed={palette === option}
                        class="rounded-lg border p-1 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent {palette ===
                        option
                          ? 'border-accent ring-2 ring-accent/40'
                          : 'border-line hover:border-line-strong'}"
                      >
                        <div
                          data-palette={option}
                          aria-hidden="true"
                          class="rounded-md bg-surface p-0.5"
                        >
                          <div class="flex items-center gap-1 rounded bg-surface-raised px-1.5 py-0.5">
                            <span class="h-2 w-2 shrink-0 rounded-full bg-accent"></span>
                            <span class="text-[10px] font-medium leading-none text-fg">Aa</span>
                            <span class="text-[10px] leading-none text-fg-muted">Aa</span>
                            <span class="ml-auto flex items-center gap-1">
                              <span class="h-1 w-1 rounded-full bg-danger"></span>
                              <span class="h-1 w-1 rounded-full bg-success"></span>
                            </span>
                          </div>
                        </div>
                        <span
                          class="mt-0.5 block truncate text-[11px] {palette === option
                            ? 'font-medium text-fg'
                            : 'text-fg-muted'}"
                        >
                          {DARK_PALETTE_NAMES[option]}
                        </span>
                      </button>
                    {/each}
                  </div>
                </div>
              </div>
            </section>

            <section class="mt-5" aria-labelledby="prefs-section-text">
              {@render sectionLabel("prefs-section-text", "prefs.section.text")}
              <div class={CARD}>
                {@render selectRow(
                  "type",
                  i18n.t("prefs.font"),
                  fontOptions,
                  font,
                  (next: string) => onFont(next as FontScale),
                )}
                {@render segmentedRow(
                  "list",
                  i18n.t("prefs.density"),
                  densityOptions,
                  density,
                  (next: string) => onDensity(next as Density),
                )}
              </div>
            </section>
          {/if}

          {#if panel === "data"}
            <section class="mt-3" aria-labelledby="prefs-section-backups">
              {@render sectionLabel("prefs-section-backups", "prefs.section.backups")}
              <div class={CARD}>
                {@render switchRow(
                  "backup",
                  i18n.t("prefs.autoBackup"),
                  autoBackup,
                  onAutoBackup,
                )}
                {@render actionRow("backup", i18n.t("prefs.backup"), onBackup, backingUp)}
                {@render actionRow("restore", i18n.t("prefs.restore"), onRestore, backingUp)}
                {#if backupStatus}
                  <p class="px-3 py-2 text-[11px] text-fg-muted" role="status">
                    {backupStatus}
                  </p>
                {/if}
              </div>
            </section>

            <section class="mt-5" aria-labelledby="prefs-section-storage">
              {@render sectionLabel("prefs-section-storage", "prefs.section.storage")}
              <div class={CARD}>
                {@render actionRow("database", i18n.t("db.open"), revealDatabase, revealing)}
                {#if dbError}
                  <p class="px-3 py-2 text-[11px] text-danger" role="alert">{dbError}</p>
                {/if}
              </div>
            </section>

            <section class="mt-5" aria-labelledby="prefs-section-diagnostics">
              {@render sectionLabel("prefs-section-diagnostics", "prefs.diagnostics")}
              <div class={CARD}>
                {@render actionRow("fileText", i18n.t("logs.open"), openLogs, false)}
                <p class="px-3 py-2 text-[11px] text-fg-subtle">{i18n.t("logs.privacy")}</p>
                {#if logsError}
                  <p class="px-3 py-2 text-[11px] text-danger" role="alert">{logsError}</p>
                {/if}
              </div>
            </section>
          {/if}
        </div>
      </div>
      <ScrollFadeOverlay visible={fade.moreBelow} class="inset-x-0 bottom-0 h-6" />
    </div>
  </div>
</Modal>
