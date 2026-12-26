<script lang="ts">
  import { getContext } from "svelte";
  import Icon from "../../shared/components/Icon.svelte";
  import ScrollFadeOverlay from "../../shared/components/ScrollFadeOverlay.svelte";
  import { I18N_CONTEXT_KEY, countText, type CountNoun, type I18nContext } from "../../shared/i18n";
  import type { ScrollFade } from "../../shared/scrollFade.svelte";

  interface FacetOption {
    key: string | number;
    label: string;
    count: number;
    checked: boolean;
  }

  interface Props {
    label: string;
    selected: number;
    divided?: boolean;
    total?: number;
    emptyText?: string;
    query?: string;
    searchPlaceholder?: string;
    onSearch?: (value: string) => void;
    showSelectedCount?: boolean;
    options: FacetOption[];
    onToggle: (key: string | number) => void;
    expanded?: boolean;
    hidden?: number;
    countNoun?: CountNoun;
    onToggleExpanded?: () => void;
    fade?: ScrollFade;
  }

  let {
    label,
    selected,
    divided = false,
    total,
    emptyText,
    query = "",
    searchPlaceholder,
    onSearch,
    showSelectedCount = false,
    options,
    onToggle,
    expanded = false,
    hidden = 0,
    countNoun = "author",
    onToggleExpanded,
    fade,
  }: Props = $props();

  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
  const noOptions = $derived(options.length === 0 && emptyText !== undefined);
</script>

{#snippet list()}
  {#if options.length === 0}
    <p class="px-2 py-2 text-sm text-fg-muted">{i18n.t("filters.noMatch")}</p>
  {:else}
    {#each options as option (option.key)}
      <label
        class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-hover"
      >
        <input
          type="checkbox"
          checked={option.checked}
          onchange={() => onToggle(option.key)}
          class="accent-[var(--accent)]"
        />
        <span class="min-w-0 flex-1 truncate">{option.label}</span>
        {#if option.checked}
          <span
            class="shrink-0 rounded-full bg-accent-soft px-1.5 text-[0.65rem] text-accent-text"
          >
            {i18n.t("filters.selected")}
          </span>
        {/if}
        <span
          class="shrink-0 text-xs text-fg-subtle"
          aria-label={i18n.t("library.clippingCount", { count: option.count })}
          title={i18n.t("library.clippingCount", { count: option.count })}
        >
          {option.count}
        </span>
      </label>
    {/each}
  {/if}
{/snippet}

<p
  class="flex items-center justify-between gap-2 px-2 pb-1.5 text-xs font-medium text-fg-muted {divided
    ? 'mt-2 border-t border-line-subtle pt-3'
    : 'pt-2'}"
>
  <span class="flex min-w-0 items-center gap-1.5">
    <span class="min-w-0 truncate">{label}</span>
    {#if total !== undefined && total > 0}
      <span
        class="text-[0.65rem] font-normal tabular-nums text-fg-subtle"
        aria-label={countText(i18n.locale, "author", total)}
        title={countText(i18n.locale, "author", total)}
      >
        {total}
      </span>
    {/if}
  </span>
  {#if selected > 0}
    <span
      class="shrink-0 rounded-full bg-surface-inset px-1.5 text-[0.65rem] leading-4 tabular-nums"
      aria-label={i18n.t("filters.selectedCount", { count: selected })}
      title={i18n.t("filters.selectedCount", { count: selected })}
    >
      {selected}
    </span>
  {/if}
</p>

{#if noOptions}
  <p class="px-2 py-2 text-sm text-fg-muted">{emptyText}</p>
{:else}
  {#if searchPlaceholder !== undefined && onSearch !== undefined}
    <div class="relative mb-1 px-1">
      <Icon
        name="search"
        class="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle"
      />
      <input
        type="search"
        value={query}
        placeholder={searchPlaceholder}
        aria-label={searchPlaceholder}
        oninput={(event) => onSearch(event.currentTarget.value)}
        class="w-full rounded-lg border border-line bg-surface-inset py-1.5 pr-7 pl-8 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong"
      />
      {#if query !== ""}
        <button
          type="button"
          onclick={() => onSearch("")}
          aria-label={i18n.t("search.clear")}
          class="absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-1 text-fg-subtle transition hover:text-fg"
        >
          ×
        </button>
      {/if}
    </div>
  {/if}
  {#if showSelectedCount && query !== "" && selected > 0}
    <p class="px-2 pb-1 text-[0.65rem] text-fg-subtle">
      {i18n.t("filters.selectedCount", { count: selected })}
    </p>
  {/if}
  <div class="relative -mx-1">
    {#if fade}
      <div use:fade.track class="max-h-40 overflow-y-auto overscroll-contain px-1">
        {@render list()}
      </div>
      <ScrollFadeOverlay visible={fade.moreBelow} class="inset-x-0 -bottom-px h-8" />
    {:else}
      <div class="overflow-y-auto overscroll-contain px-1 {expanded ? 'max-h-80' : 'max-h-40'}">
        {@render list()}
      </div>
    {/if}
  </div>
  {#if onToggleExpanded && (hidden > 0 || expanded)}
    <button
      type="button"
      onclick={() => onToggleExpanded()}
      class="mt-1.5 w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-accent-text transition hover:bg-surface-hover"
    >
      {expanded
        ? i18n.t("filters.showLess")
        : i18n.t("filters.showMore", {
            count: countText(i18n.locale, countNoun, hidden),
          })}
    </button>
  {/if}
{/if}
