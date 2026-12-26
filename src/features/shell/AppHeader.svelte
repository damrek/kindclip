<script lang="ts">
  import { getContext } from "svelte";
  import appIcon from "../../assets/icon.png";
  import Icon from "../../shared/components/Icon.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    hasLibrary: boolean;
    sidebarOpen: boolean;
    appVersion: string | null;
    updateTitle: string;
    updateAvailable: boolean;
    updateDisabled: boolean;
    onToggleSidebar: () => void;
    onOpenUpdate: () => void;
    onOpenPreferences: () => void;
  }

  let {
    hasLibrary,
    sidebarOpen,
    appVersion,
    updateTitle,
    updateAvailable,
    updateDisabled,
    onToggleSidebar,
    onOpenUpdate,
    onOpenPreferences,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

<header class="flex items-center justify-between gap-4 border-b border-line px-4 py-2.5">
  <div class="flex min-w-0 items-center gap-2">
    {#if hasLibrary}
      <button
        type="button"
        onclick={onToggleSidebar}
        aria-label={i18n.t("sidebar.toggle")}
        aria-expanded={sidebarOpen}
        aria-controls="book-sidebar"
        aria-keyshortcuts="s"
        title={i18n.t("sidebar.toggle")}
        class="flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition hover:bg-surface-hover hover:text-fg"
      >
        <Icon name="sidebar" />
      </button>
    {/if}
    <h1 class="flex min-w-0 items-center gap-2 text-base font-semibold tracking-tight">
      <img src={appIcon} alt="" width="24" height="24" class="h-6 w-6 rounded-[6px]" />
      kindclip
    </h1>
  </div>
  <div class="flex items-center gap-2">
    {#if appVersion}
      <button
        type="button"
        onclick={onOpenUpdate}
        title={updateTitle}
        aria-label={updateTitle}
        aria-haspopup="dialog"
        disabled={updateDisabled}
        class="relative flex h-9 items-center gap-1.5 rounded-lg px-2 text-xs tabular-nums text-fg-subtle transition hover:bg-surface-hover hover:text-fg disabled:opacity-40"
      >
        <span>{i18n.t("prefs.versionShort", { version: appVersion })}</span>
        {#if updateAvailable}
          <span
            class="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-surface"
            aria-hidden="true"
          ></span>
        {/if}
      </button>
    {/if}
    <button
      type="button"
      onclick={onOpenPreferences}
      title={i18n.t("prefs.open")}
      aria-label={i18n.t("prefs.open")}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+, Control+,"
      class="flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition hover:bg-surface-hover hover:text-fg"
    >
      <Icon name="settings" />
    </button>
  </div>
</header>
