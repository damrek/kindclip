<script lang="ts">
  import { getContext, tick } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, scale } from "svelte/transition";
  import Icon from "./Icon.svelte";
  import { motionDuration } from "../lib/motion";
  import ScrollFadeOverlay from "./ScrollFadeOverlay.svelte";
  import Switch from "./Switch.svelte";
  import { I18N_CONTEXT_KEY, countText, type I18nContext } from "../lib/i18n";
  import type { TagCount } from "../lib/db";
  import { foldText, type AuthorGroup } from "../lib/library";
  import { ScrollFade } from "../lib/scrollFade.svelte";
  import type { ClippingKind } from "../lib/types";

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
  let wasOpen = false;
  let leaving = $state(false);

  /** Authors and tags grow with the library, so each facet gets its own search
   * and a bounded list. */
  let authorQuery = $state("");
  let tagQuery = $state("");
  let pinnedAuthors = $state<string[]>([]);
  let pinnedTags = $state<number[]>([]);
  let authorsExpanded = $state(false);

  // Keyboard-first: the panel takes focus when opened (f) and the trigger
  // gets it back when Escape or a click closes the menu.
  $effect(() => {
    if (open === wasOpen) return;
    wasOpen = open;
    if (open) {
      pinnedAuthors = authorGroups.filter((group) => authors.includes(group.key)).map((group) => group.key);
      pinnedTags = tags.filter((tag) => tagIds.includes(tag.id)).map((tag) => tag.id);
      authorsExpanded = false;
    } else {
      // A closed panel starts from the full list the next time it opens.
      authorQuery = "";
      tagQuery = "";
      pinnedAuthors = [];
      pinnedTags = [];
      authorsExpanded = false;
    }
    void tick().then(() => {
      if (open) {
        panel?.focus();
      } else {
        trigger?.focus();
      }
    });
  });

  const unknownAuthor = $derived(i18n.t("filters.unknownAuthor"));
  const foldedAuthorNames = $derived(
    new Map(authorGroups.map((group) => [group.key, foldText(group.name ?? unknownAuthor)])),
  );
  const foldedTagNames = $derived(new Map(tags.map((tag) => [tag.id, foldText(tag.name)])));
  const authorNeedle = $derived(foldText(authorQuery.trim()));
  const tagNeedle = $derived(foldText(tagQuery.replace(/^#/, "").trim()));
  const activePinnedAuthors = $derived(pinnedAuthors.filter((key) => authors.includes(key)));
  const activePinnedTags = $derived(pinnedTags.filter((id) => tagIds.includes(id)));

  const visibleAuthors = $derived.by(() => {
    const pinned = activePinnedAuthors.flatMap((key) =>
      authorGroups.filter((group) => group.key === key),
    );
    const seen = new Set(activePinnedAuthors);
    const rest = authorGroups.filter(
      (group) =>
        !seen.has(group.key) &&
        (authorNeedle === "" ||
          (foldedAuthorNames.get(group.key) ?? "").includes(authorNeedle)),
    );
    return [...pinned, ...rest];
  });
  const visibleTags = $derived.by(() => {
    const pinned = activePinnedTags.flatMap((id) => tags.filter((tag) => tag.id === id));
    const seen = new Set(activePinnedTags);
    const rest = tags.filter(
      (tag) =>
        !seen.has(tag.id) &&
        (tagNeedle === "" || (foldedTagNames.get(tag.id) ?? "").includes(tagNeedle)),
    );
    return [...pinned, ...rest];
  });

  const authorLimit = $derived(Math.max(5, activePinnedAuthors.length));
  const hiddenAuthors = $derived(Math.max(0, visibleAuthors.length - authorLimit));
  const shownAuthors = $derived(
    authorsExpanded ? visibleAuthors : visibleAuthors.slice(0, authorLimit),
  );

  const tagsFade = new ScrollFade();

  const activeCount = $derived(
    authors.length +
      kinds.length +
      (favoritesOnly ? 1 : 0) +
      (editedOnly ? 1 : 0) +
      tagIds.length,
  );

  function toggleMenu(): void {
    open = !open;
  }

  function close(): void {
    open = false;
  }

  function clear(): void {
    onClear();
    close();
  }

  function toggleAuthor(key: string): void {
    if (!pinnedAuthors.includes(key)) {
      pinnedAuthors = [...pinnedAuthors, key];
    }
    onToggleAuthor(key);
  }

  function toggleTag(id: number): void {
    if (!pinnedTags.includes(id)) {
      pinnedTags = [...pinnedTags, id];
    }
    onToggleTag(id);
  }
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

{#snippet facetSearch(
  value: string,
  placeholder: string,
  onchange: (next: string) => void,
)}
  <div class="relative mb-1 px-1">
    <Icon
      name="search"
      class="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle"
    />
    <input
      type="search"
      {value}
      {placeholder}
      aria-label={placeholder}
      oninput={(event) => onchange(event.currentTarget.value)}
      class="w-full rounded-lg border border-line bg-surface-inset py-1.5 pr-7 pl-8 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong"
    />
    {#if value !== ""}
      <button
        type="button"
        onclick={() => onchange("")}
        aria-label={i18n.t("search.clear")}
        class="absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-1 text-fg-subtle transition hover:text-fg"
      >
        ×
      </button>
    {/if}
  </div>
{/snippet}

<div class="relative">
  <button
    type="button"
    bind:this={trigger}
    onclick={toggleMenu}
    aria-expanded={open}
    aria-haspopup="dialog"
    aria-keyshortcuts="f"
    title={i18n.t("filters.button")}
    class="flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium transition {activeCount >
    0
      ? 'border-inverse bg-inverse text-inverse-fg'
      : 'border-line text-fg-muted hover:bg-surface-hover'}"
  >
    <Icon name="filter" />
    <span>{i18n.t("filters.button")}</span>
    {#if activeCount > 0}
      <span class="rounded-full bg-inverse-fg/20 px-1.5 text-xs leading-4">
        {activeCount}
      </span>
    {/if}
  </button>

  {#if open}
    <button
      type="button"
      class="fixed inset-0 z-10 cursor-default {leaving ? 'pointer-events-none' : ''}"
      tabindex="-1"
      aria-label={i18n.t("filters.close")}
      onclick={close}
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
          onclick={clear}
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

      {@render sectionLabel(i18n.t("filters.authors"), authors.length, true, authorGroups.length)}
      {#if authorGroups.length === 0}
        <p class="px-2 py-2 text-sm text-fg-muted">
          {i18n.t("filters.noAuthors")}
        </p>
      {:else}
        {@render facetSearch(
          authorQuery,
          i18n.t("filters.searchAuthors"),
          (next) => (authorQuery = next),
        )}
        {#if authorQuery !== "" && authors.length > 0}
          <p class="px-2 pb-1 text-[0.65rem] text-fg-subtle">
            {i18n.t("filters.selectedCount", { count: authors.length })}
          </p>
        {/if}
        <div class="relative -mx-1">
          <div
            class="overflow-y-auto overscroll-contain px-1 {authorsExpanded ? 'max-h-80' : 'max-h-40'}"
          >
            {#if visibleAuthors.length === 0}
              <p class="px-2 py-2 text-sm text-fg-muted">{i18n.t("filters.noMatch")}</p>
            {:else}
              {#each shownAuthors as group (group.key)}
                <label
                  class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-hover"
                >
                  <input
                    type="checkbox"
                    checked={authors.includes(group.key)}
                    onchange={() => toggleAuthor(group.key)}
                    class="accent-[var(--accent)]"
                  />
                  <span class="min-w-0 flex-1 truncate">
                    {group.name ?? unknownAuthor}
                  </span>
                  {#if authors.includes(group.key)}
                    <span
                      class="shrink-0 rounded-full bg-accent-soft px-1.5 text-[0.65rem] text-accent-text"
                    >
                      {i18n.t("filters.selected")}
                    </span>
                  {/if}
                  <span
                    class="shrink-0 text-xs text-fg-subtle"
                    aria-label={i18n.t("library.clippingCount", { count: group.clippingCount })}
                    title={i18n.t("library.clippingCount", { count: group.clippingCount })}
                  >
                    {group.clippingCount}
                  </span>
                </label>
              {/each}
            {/if}
          </div>
        </div>
        {#if hiddenAuthors > 0 || authorsExpanded}
          <button
            type="button"
            onclick={() => (authorsExpanded = !authorsExpanded)}
            class="mt-1.5 w-full rounded-lg px-2 py-1.5 text-left text-xs font-medium text-accent-text transition hover:bg-surface-hover"
          >
            {authorsExpanded
              ? i18n.t("filters.showLess")
              : i18n.t("filters.showMore", {
                  count: countText(i18n.locale, "author", hiddenAuthors),
                })}
          </button>
        {/if}
      {/if}

      {#if tags.length === 0}
        <div
          class="mt-2 flex flex-col gap-0.5 border-t border-line-subtle px-2 pb-1 pt-3 text-xs"
        >
          <span class="font-medium text-fg-muted">{i18n.t("filters.tags")}</span>
          <span class="text-fg-subtle">{i18n.t("filters.tagsHint")}</span>
        </div>
      {:else}
        {@render sectionLabel(i18n.t("filters.tags"), tagIds.length, true)}
        {@render facetSearch(
          tagQuery,
          i18n.t("filters.searchTags"),
          (next) => (tagQuery = next),
        )}
        <div class="relative -mx-1">
          <div use:tagsFade.track class="max-h-40 overflow-y-auto overscroll-contain px-1">
            {#if visibleTags.length === 0}
              <p class="px-2 py-2 text-sm text-fg-muted">{i18n.t("filters.noMatch")}</p>
            {:else}
              {#each visibleTags as tag (tag.id)}
                <label
                  class="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-hover"
                >
                  <input
                    type="checkbox"
                    checked={tagIds.includes(tag.id)}
                    onchange={() => toggleTag(tag.id)}
                    class="accent-[var(--accent)]"
                  />
                  <span class="min-w-0 flex-1 truncate">#{tag.name}</span>
                  {#if tagIds.includes(tag.id)}
                    <span
                      class="shrink-0 rounded-full bg-accent-soft px-1.5 text-[0.65rem] text-accent-text"
                    >
                      {i18n.t("filters.selected")}
                    </span>
                  {/if}
                  <span
                    class="shrink-0 text-xs text-fg-subtle"
                    aria-label={i18n.t("library.clippingCount", { count: tag.clipping_count })}
                    title={i18n.t("library.clippingCount", { count: tag.clipping_count })}
                  >
                    {tag.clipping_count}
                  </span>
                </label>
              {/each}
            {/if}
          </div>
          <ScrollFadeOverlay
            visible={tagsFade.moreBelow}
            class="inset-x-0 -bottom-px h-8"
          />
        </div>
      {/if}
    </div>
  {/if}
</div>
