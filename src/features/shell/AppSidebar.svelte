<script lang="ts">
  import { getContext } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { fade, fly } from "svelte/transition";
  import BookSidebar from "./BookSidebar.svelte";
  import type { AuthorGroup } from "../../shared/library";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";
  import { motionDuration } from "../../shared/motion";
  import type { SidebarView } from "./sidebar";
  import type { BookSortDir, BookSortKey } from "../../shared/sorting";
  import type { Book } from "../../shared/types";

  interface Props {
    open: boolean;
    books: Book[];
    groups: AuthorGroup[];
    view: SidebarView;
    selectedId: number | null;
    totalCount: number;
    sortBy: BookSortKey;
    sortDir: BookSortDir;
    importing: boolean;
    reminderCount: number;
    libraryActionsDisabled: boolean;
    onToggle: () => void;
    onViewChange: (view: SidebarView) => void;
    onSelect: (bookId: number | null) => void;
    onSortBy: (key: BookSortKey) => void;
    onSortDirToggle: () => void;
    onImport: () => void;
    onOpenLibrary: () => void;
    onOpenStats: () => void;
    onOpenReminders: () => void;
  }

  let {
    open,
    books,
    groups,
    view,
    selectedId,
    totalCount,
    sortBy,
    sortDir,
    importing,
    reminderCount,
    libraryActionsDisabled,
    onToggle,
    onViewChange,
    onSelect,
    onSortBy,
    onSortDirToggle,
    onImport,
    onOpenLibrary,
    onOpenStats,
    onOpenReminders,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  let leaving = $state(false);
</script>

{#if open}
  <button
    type="button"
    onclick={onToggle}
    aria-label={i18n.t("sidebar.toggle")}
    tabindex="-1"
    transition:fade={{ duration: motionDuration(160), easing: cubicOut }}
    onintrostart={() => (leaving = false)}
    onoutrostart={() => (leaving = true)}
    class="fixed inset-0 z-20 cursor-default bg-black/20 md:hidden {leaving
      ? 'pointer-events-none'
      : ''}"
  ></button>
  <aside
    id="book-sidebar"
    transition:fly={{ x: -16, duration: motionDuration(160), easing: cubicOut }}
    onintrostart={() => (leaving = false)}
    onoutrostart={() => (leaving = true)}
    class="absolute inset-y-0 left-0 z-30 w-72 shrink-0 overflow-hidden border-r border-line bg-surface p-3 shadow-xl md:static md:z-auto md:bg-transparent md:shadow-none {leaving
      ? 'pointer-events-none'
      : ''}"
  >
    <BookSidebar
      {books}
      {groups}
      {view}
      {onViewChange}
      {selectedId}
      {totalCount}
      {onSelect}
      {sortBy}
      {sortDir}
      {onSortBy}
      {onSortDirToggle}
      {onImport}
      {importing}
      {onOpenLibrary}
      {onOpenStats}
      {onOpenReminders}
      {reminderCount}
      {libraryActionsDisabled}
    />
  </aside>
{/if}
