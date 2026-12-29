<script lang="ts">
  import { getContext, tick } from "svelte";
  import Icon from "../../shared/components/Icon.svelte";
  import ScrollFadeOverlay from "../../shared/components/ScrollFadeOverlay.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext, countText } from "../../shared/i18n";
  import { foldBooks, matchFoldedBooks } from "../../shared/library";
  import type { BookSortDir, BookSortKey } from "../../shared/sorting";
  import type { Book } from "../../shared/types";
  import { ScrollFade } from "../../shared/scrollFade.svelte";

  interface Props {
    books: Book[];
    selectedId: number | null;
    totalCount: number;
    onSelect: (bookId: number | null) => void;
    sortBy?: BookSortKey;
    sortDir?: BookSortDir;
    onSortBy?: (key: BookSortKey) => void;
    onSortDirToggle?: () => void;
    onImport?: () => void;
    importing?: boolean;
    onOpenLibrary?: () => void;
    onOpenStats?: () => void;
    onOpenReminders?: () => void;
    reminderCount?: number;
    /** Library-scoped actions need an imported library to act on. */
    libraryActionsDisabled?: boolean;
  }

  const {
    books,
    selectedId,
    totalCount,
    onSelect,
    sortBy = "title",
    sortDir = "asc",
    onSortBy,
    onSortDirToggle,
    onImport,
    importing = false,
    onOpenLibrary,
    onOpenStats,
    onOpenReminders,
    reminderCount = 0,
    libraryActionsDisabled = false,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const fade = new ScrollFade();
  let bookQuery = $state("");
  let sortOpen = $state(false);
  let sortTrigger = $state<HTMLButtonElement | null>(null);

  const foldedBooks = $derived(foldBooks(books));
  const trimmedQuery = $derived(bookQuery.trim());
  const shownBooks = $derived(
    trimmedQuery === "" ? books : matchFoldedBooks(foldedBooks, bookQuery).map((entry) => entry.book),
  );
  const noMatches = $derived(trimmedQuery !== "" && shownBooks.length === 0);

  function closeSort(): void {
    if (!sortOpen) return;
    sortOpen = false;
    void tick().then(() => sortTrigger?.focus());
  }

  function chooseSort(key: BookSortKey): void {
    onSortBy?.(key);
    closeSort();
  }

  function chooseDirection(): void {
    onSortDirToggle?.();
    closeSort();
  }

  function onKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape" && sortOpen) {
      event.preventDefault();
      closeSort();
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet bookRow(book: Book)}
  <button
    type="button"
    onclick={() => onSelect(book.id)}
    class="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition {selectedId ===
    book.id
      ? 'bg-inverse font-medium text-inverse-fg'
      : 'text-fg hover:bg-surface-hover'}"
  >
    <span class="min-w-0">
      <span class="block line-clamp-2" title={book.title}>{book.title}</span>
      {#if book.author}
        <span
          class="block truncate text-xs {selectedId === book.id
            ? 'opacity-70'
            : 'text-fg-subtle'}"
          title={book.author}
        >
          {book.author}
        </span>
      {/if}
    </span>
    <span
      class="shrink-0 rounded-full px-2 py-0.5 text-xs {selectedId === book.id
        ? 'bg-inverse-fg/20'
        : 'bg-surface-hover text-fg-muted'}"
      aria-label={i18n.t("library.clippingCount", { count: book.clipping_count })}
    >
      {book.clipping_count}
    </span>
  </button>
{/snippet}

<div class="flex h-full min-h-0 flex-col">
  <nav class="relative flex min-h-0 flex-1 flex-col" aria-label={i18n.t("sidebar.nav")}>
    <div class="relative mb-2">
      <button
        type="button"
        bind:this={sortTrigger}
        onclick={() => (sortOpen = !sortOpen)}
        aria-expanded={sortOpen}
        aria-haspopup="menu"
        class="flex w-full items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-xs text-fg-muted transition hover:bg-surface-hover"
      >
        <span class="min-w-0 truncate">
          {i18n.t("sidebar.sortLabel")}:
          <span class="font-medium text-fg">{sortBy === "title" ? i18n.t("sort.title") : i18n.t("sort.author")}</span>
          <span class="text-fg-subtle">· {sortDir === "asc" ? i18n.t("sort.ascending") : i18n.t("sort.descending")}</span>
        </span>
        <Icon name="chevron" class="h-3.5 w-3.5 shrink-0" />
      </button>
      {#if sortOpen}
        <button
          type="button"
          class="fixed inset-0 z-10 cursor-default"
          tabindex="-1"
          aria-label={i18n.t("sidebar.closeMenu")}
          onclick={closeSort}
        ></button>
        <div
          role="menu"
          aria-label={i18n.t("sidebar.sortLabel")}
          class="absolute inset-x-0 z-20 mt-1 rounded-xl border border-line bg-surface-raised p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitemradio"
            aria-checked={sortBy === "title"}
            onclick={() => chooseSort("title")}
            class="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover"
          >
            <span>{i18n.t("sort.title")}</span>
            {#if sortBy === "title"}<span aria-hidden="true">✓</span>{/if}
          </button>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={sortBy === "author"}
            onclick={() => chooseSort("author")}
            class="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover"
          >
            <span>{i18n.t("sort.author")}</span>
            {#if sortBy === "author"}<span aria-hidden="true">✓</span>{/if}
          </button>
          <div class="my-1 border-t border-line-subtle"></div>
          <button
            type="button"
            role="menuitem"
            onclick={chooseDirection}
            class="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover"
          >
            <span>{sortDir === "asc" ? i18n.t("sort.ascending") : i18n.t("sort.descending")}</span>
            <span class="text-fg-subtle" aria-hidden="true">↕</span>
          </button>
        </div>
      {/if}
    </div>

    <div class="relative mb-2 px-0.5">
      <Icon
        name="search"
        class="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-fg-subtle"
      />
      <input
        type="search"
        bind:value={bookQuery}
        placeholder={i18n.t("sidebar.searchBooks")}
        aria-label={i18n.t("sidebar.searchBooks")}
        class="w-full rounded-lg border border-line bg-surface-inset py-2 pr-8 pl-8 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong"
      />
      {#if bookQuery !== ""}
        <button
          type="button"
          onclick={() => (bookQuery = "")}
          aria-label={i18n.t("search.clear")}
          class="absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-1 text-fg-subtle transition hover:text-fg"
        >
          ×
        </button>
      {/if}
    </div>

    <button
      type="button"
      onclick={() => onSelect(null)}
      class="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition {selectedId ===
      null
        ? 'bg-inverse font-medium text-inverse-fg'
        : 'text-fg hover:bg-surface-hover'}"
    >
      <span class="min-w-0">
        <span class="block truncate">{i18n.t("sidebar.all")}</span>
        <span
          class="block truncate text-xs {selectedId === null ? 'opacity-70' : 'text-fg-subtle'}"
        >
          {i18n.t("sidebar.groupCounts", {
            books: countText(i18n.locale, "book", books.length),
            clippings: countText(i18n.locale, "clipping", totalCount),
          })}
        </span>
      </span>
      <span
        class="shrink-0 rounded-full px-2 py-0.5 text-xs {selectedId === null
          ? 'bg-inverse-fg/20'
          : 'bg-surface-hover text-fg-muted'}"
        aria-label={i18n.t("library.clippingCount", { count: totalCount })}
      >
        {totalCount}
      </span>
    </button>

    <div
      data-sidebar-list
      class="mt-1 min-h-0 flex-1 space-y-1 overflow-y-auto"
      use:fade.track
    >
      {#if noMatches}
        <p class="px-3 py-4 text-sm text-fg-subtle">{i18n.t("filters.noMatch")}</p>
      {:else}
        {#each shownBooks as book (book.id)}
          {@render bookRow(book)}
        {/each}
      {/if}
    </div>
    <ScrollFadeOverlay
      visible={fade.moreBelow && !noMatches}
      tone="surface"
      class="inset-x-0 -bottom-px h-12"
    />
  </nav>

  <div class="mt-2 flex shrink-0 items-center gap-1.5 border-t border-line-subtle pt-2">
    <button
      type="button"
      onclick={() => onImport?.()}
      disabled={importing}
      title={i18n.t("header.import")}
      aria-label={i18n.t("header.import")}
      class="flex h-9 w-9 items-center justify-center rounded-lg bg-inverse text-inverse-fg transition hover:bg-inverse/80 disabled:opacity-40"
    >
      <Icon name="plus" />
    </button>
    <button
      type="button"
      onclick={() => onOpenLibrary?.()}
      disabled={libraryActionsDisabled}
      title={i18n.t("library.open")}
      aria-label={i18n.t("library.open")}
      class="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-fg-muted transition hover:bg-surface-hover hover:text-fg disabled:opacity-40"
    >
      <Icon name="bookOpen" />
    </button>
    <button
      type="button"
      onclick={() => onOpenStats?.()}
      disabled={libraryActionsDisabled}
      title={i18n.t("stats.open")}
      aria-label={i18n.t("stats.open")}
      class="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-fg-muted transition hover:bg-surface-hover hover:text-fg disabled:opacity-40"
    >
      <Icon name="stats" />
    </button>
    <button
      type="button"
      onclick={() => onOpenReminders?.()}
      title={i18n.t("reminders.open")}
      aria-label={i18n.t("reminders.open")}
      class="relative flex h-9 w-9 items-center justify-center rounded-lg border border-line text-fg-muted transition hover:bg-surface-hover hover:text-fg"
    >
      <Icon name="bell" />
      {#if reminderCount > 0}
        <span
          class="absolute -right-1 -top-1 rounded-full bg-accent px-1.5 text-micro tabular-nums text-inverse-fg"
          aria-hidden="true"
        >
          {reminderCount}
        </span>
      {/if}
    </button>
  </div>
</div>
