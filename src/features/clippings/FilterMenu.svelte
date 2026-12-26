<script lang="ts">
  import { getContext } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, scale } from "svelte/transition";
  import Icon from "../../shared/components/Icon.svelte";
  import { motionDuration } from "../../shared/motion";
  import FilterMenuFacet from "./FilterMenuFacet.svelte";
  import Switch from "../../shared/components/Switch.svelte";
  import { I18N_CONTEXT_KEY, countText, type I18nContext } from "../../shared/i18n";
  import type { TagCount } from "../../shared/db";
  import type { AuthorGroup } from "../../shared/library";
  import { ScrollFade } from "../../shared/scrollFade.svelte";
  import type { ClippingKind } from "../../shared/types";
  import { FilterFacets } from "./state/filterFacets.svelte";

  interface Props {
    /** Controlled by App so Escape closes one layer in order. */
    open?: boolean;
    authors: string[];
    authorGroups: AuthorGroup[];
    kinds: ClippingKind[];
    favoritesOnly: boolean;
    editedOnly: boolean;
    tagIds: number[];
    tags: TagCount[];
    /** Live result total, shown in the header while facets change. */
    resultCount?: number;
    onToggleAuthor: (key: string) => void;
    onToggleKind: (kind: ClippingKind) => void;
    onToggleFavorites: () => void;
    onToggleEdited: () => void;
    onToggleTag: (id: number) => void;
    onClear: () => void;
  }

  let {
    open = $bindable(false),
    authors,
    authorGroups,
    kinds,
    favoritesOnly,
    editedOnly,
    tagIds,
    tags,
    resultCount = 0,
    onToggleAuthor,
    onToggleKind,
    onToggleFavorites,
    onToggleEdited,
    onToggleTag,
    onClear,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const KIND_OPTIONS: ClippingKind[] = ["highlight", "note", "bookmark"];
  const KIND_ICONS: Record<ClippingKind, "quote" | "edit" | "bookOpen"> = {
    highlight: "quote",
    note: "edit",
    bookmark: "bookOpen",
  };

  let trigger = $state<HTMLButtonElement | null>(null);
  let panel = $state<HTMLElement | null>(null);
  let leaving = $state(false);

  const unknownAuthor = $derived(i18n.t("filters.unknownAuthor"));

  const facets = new FilterFacets({
    authors: () => authors,
    authorGroups: () => authorGroups,
    kinds: () => kinds,
    favoritesOnly: () => favoritesOnly,
    editedOnly: () => editedOnly,
    tagIds: () => tagIds,
    tags: () => tags,
    unknownAuthor: () => unknownAuthor,
    isOpen: () => open,
    setOpen: (next) => {
      open = next;
    },
    trigger: () => trigger,
    panel: () => panel,
    onToggleAuthor: (key) => onToggleAuthor(key),
    onToggleTag: (id) => onToggleTag(id),
    onClear: () => onClear(),
  });
  facets.mount();

  const authorOptions = $derived(
    facets.shownAuthors.map((group) => ({
      key: group.key,
      label: group.name ?? unknownAuthor,
      count: group.clippingCount,
      checked: authors.includes(group.key),
    })),
  );
  const tagOptions = $derived(
    facets.visibleTags.map((tag) => ({
      key: tag.id,
      label: `#${tag.name}`,
      count: tag.clipping_count,
      checked: tagIds.includes(tag.id),
    })),
  );

  const tagsFade = new ScrollFade();
</script>

{#snippet sectionLabel(label: string, selected: number, divided: boolean, authorTotal?: number)}
  <p
    class="flex items-center justify-between gap-2 px-2 pb-1.5 text-xs font-medium text-fg-muted {divided
      ? 'mt-2 border-t border-line-subtle pt-3'
      : 'pt-2'}"
  >
    <span class="flex min-w-0 items-center gap-1.5">
      <span class="min-w-0 truncate">{label}</span>
      {#if authorTotal !== undefined && authorTotal > 0}
        <span
          class="text-[0.65rem] font-normal tabular-nums text-fg-subtle"
          aria-label={countText(i18n.locale, "author", authorTotal)}
          title={countText(i18n.locale, "author", authorTotal)}
        >
          {authorTotal}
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
{/snippet}

<div class="relative">
  <button
    type="button"
    bind:this={trigger}
    onclick={() => facets.toggleMenu()}
    aria-expanded={open}
    aria-haspopup="dialog"
    aria-keyshortcuts="f"
    title={i18n.t("filters.button")}
    class="flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium transition {facets.activeCount >
    0
      ? 'border-inverse bg-inverse text-inverse-fg'
      : 'border-line text-fg-muted hover:bg-surface-hover'}"
  >
    <Icon name="filter" />
    <span>{i18n.t("filters.button")}</span>
    {#if facets.activeCount > 0}
      <span class="rounded-full bg-inverse-fg/20 px-1.5 text-xs leading-4">
        {facets.activeCount}
      </span>
    {/if}
  </button>

  {#if open}
    <button
      type="button"
      class="fixed inset-0 z-10 cursor-default {leaving ? 'pointer-events-none' : ''}"
      tabindex="-1"
      aria-label={i18n.t("filters.close")}
      onclick={() => facets.close()}
      transition:fade={{ duration: motionDuration(120), easing: cubicOut }}
      onintrostart={() => (leaving = false)}
      onoutrostart={() => (leaving = true)}
    ></button>
    <div
      role="dialog"
      aria-label={i18n.t("filters.title")}
      tabindex="-1"
      bind:this={panel}
      transition:scale={{ start: 0.97, opacity: 0, duration: motionDuration(120), easing: cubicOut }}
      class="absolute right-0 z-20 mt-1 max-h-[70vh] w-96 max-w-[calc(100vw-3rem)] overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface-raised px-2 pb-2 shadow-lg outline-none {leaving
        ? 'pointer-events-none'
        : ''}"
    >
      <div
        class="sticky top-0 z-10 -mx-2 mb-2 flex items-center gap-2 border-b border-line bg-surface-raised px-3 py-2"
      >
        <span class="flex items-center gap-1.5 text-sm font-semibold text-fg">
          <Icon name="filter" class="h-3.5 w-3.5 text-fg-muted" />
          {i18n.t("filters.title")}
        </span>
        <span
          class="text-xs tabular-nums text-fg-subtle"
          title={i18n.t("library.clippingCount", { count: resultCount })}
        >
          {i18n.t("library.clippingCount", { count: resultCount })}
        </span>
        <button
          type="button"
          onclick={() => facets.clear()}
          class="ml-auto rounded-md px-2 py-1 text-xs font-medium text-fg-muted transition hover:bg-surface-hover hover:text-fg"
        >
          {i18n.t("results.clear")}
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <div class="min-w-0">
          {@render sectionLabel(i18n.t("filters.kind"), kinds.length, false)}
          {#each KIND_OPTIONS as option (option)}
            <Switch
              checked={kinds.includes(option)}
              label={i18n.t(`kind.${option}`)}
              onchange={() => onToggleKind(option)}
              class="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[0.8125rem] hover:bg-surface-hover"
            >
              <Icon name={KIND_ICONS[option]} class="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
              <span class="min-w-0 flex-1 truncate">{i18n.t(`kind.${option}`)}</span>
            </Switch>
          {/each}
        </div>

        <div class="min-w-0">
          {@render sectionLabel(
            i18n.t("filters.status"),
            (favoritesOnly ? 1 : 0) + (editedOnly ? 1 : 0),
            false,
          )}
          <Switch
            checked={favoritesOnly}
            label={i18n.t("fav.toggle")}
            onchange={onToggleFavorites}
            class="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[0.8125rem] hover:bg-surface-hover"
          >
            <Icon name="star" class="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
            <span class="min-w-0 flex-1 truncate">{i18n.t("fav.toggle")}</span>
          </Switch>
          <Switch
            checked={editedOnly}
            label={i18n.t("edit.toggle")}
            onchange={onToggleEdited}
            class="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1 text-[0.8125rem] hover:bg-surface-hover"
          >
            <Icon name="edit" class="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
            <span class="min-w-0 flex-1 truncate">{i18n.t("edit.toggle")}</span>
          </Switch>
        </div>
      </div>

      <FilterMenuFacet
        label={i18n.t("filters.authors")}
        selected={authors.length}
        divided
        total={authorGroups.length}
        emptyText={authorGroups.length === 0 ? i18n.t("filters.noAuthors") : undefined}
        query={facets.authorQuery}
        searchPlaceholder={i18n.t("filters.searchAuthors")}
        onSearch={(next) => (facets.authorQuery = next)}
        showSelectedCount
        options={authorOptions}
        onToggle={(key) => facets.toggleAuthor(String(key))}
        expanded={facets.authorsExpanded}
        hidden={facets.hiddenAuthors}
        countNoun="author"
        onToggleExpanded={() => (facets.authorsExpanded = !facets.authorsExpanded)}
      />

      {#if tags.length === 0}
        <div
          class="mt-2 flex flex-col gap-0.5 border-t border-line-subtle px-2 pb-1 pt-3 text-xs"
        >
          <span class="font-medium text-fg-muted">{i18n.t("filters.tags")}</span>
          <span class="text-fg-subtle">{i18n.t("filters.tagsHint")}</span>
        </div>
      {:else}
        <FilterMenuFacet
          label={i18n.t("filters.tags")}
          selected={tagIds.length}
          divided
          query={facets.tagQuery}
          searchPlaceholder={i18n.t("filters.searchTags")}
          onSearch={(next) => (facets.tagQuery = next)}
          options={tagOptions}
          onToggle={(key) => facets.toggleTag(Number(key))}
          fade={tagsFade}
        />
      {/if}
    </div>
  {/if}
</div>
