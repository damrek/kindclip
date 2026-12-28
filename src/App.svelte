<script lang="ts">
  import AppActiveChips from "./features/clippings/AppActiveChips.svelte";
  import AppDropOverlay from "./features/transfer/AppDropOverlay.svelte";
  import AppEmptyState from "./features/clippings/AppEmptyState.svelte";
  import AppHeader from "./features/shell/AppHeader.svelte";
  import AppResetDialog from "./features/clippings/AppResetDialog.svelte";
  import AppSidebar from "./features/shell/AppSidebar.svelte";
  import ClippingCard from "./features/clippings/ClippingCard.svelte";
  import CommandPalette from "./features/shell/CommandPalette.svelte";
  import ExportDialog from "./features/transfer/ExportDialog.svelte";
  import FilterMenu from "./features/clippings/FilterMenu.svelte";
  import Icon from "./shared/components/Icon.svelte";
  import LibraryDialog from "./features/library/LibraryDialog.svelte";
  import ListSkeleton from "./features/clippings/ListSkeleton.svelte";
  import Pagination from "./features/clippings/Pagination.svelte";
  import PreferencesDialog from "./features/preferences/PreferencesDialog.svelte";
  import ReminderDialog from "./features/reminders/ReminderDialog.svelte";
  import RemindersDialog from "./features/reminders/RemindersDialog.svelte";
  import ReadingView from "./features/reading/ReadingView.svelte";
  import RestoreDialog from "./features/backup/RestoreDialog.svelte";
  import StatsDialog from "./features/stats/StatsDialog.svelte";
  import UndoToast from "./shared/components/UndoToast.svelte";
  import UpdateDialog from "./features/updates/UpdateDialog.svelte";
  import { getVersion } from "@tauri-apps/api/app";
  import { getCurrentWebview } from "@tauri-apps/api/webview";
  import { invoke } from "@tauri-apps/api/core";
  import { listen } from "@tauri-apps/api/event";
  import { openUrl } from "@tauri-apps/plugin-opener";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { onDestroy, onMount, setContext, tick } from "svelte";
  import { I18N_CONTEXT_KEY, countText, type I18nContext } from "./shared/i18n";
  import {
    readSidebarOpen,
    readSidebarView,
    saveSidebarOpen,
    saveSidebarView,
    type SidebarView,
  } from "./features/shell/sidebar";
  import {
    exportClippings,
    getDb,
    listTags,
    type DbPort,
    type ImportedFile,
    type TagCount,
  } from "./shared/db";
  import { runImportFlow } from "./features/transfer/importer";
  import { describeError, logger } from "./shared/log";
  import { revealDbLocation, tauriDbLocationDeps } from "./features/shell/db-location";
  import type { ExportFormat } from "./features/transfer/exporter";
  import { withoutTagId } from "./shared/library";
  import type { ReadingDirection } from "./features/reading/reading";
  import {
    isInteractiveTarget,
    isPaletteCombo,
    isTypingTarget,
    resolveShortcut,
    stepSelection,
    type SelectionDirection,
  } from "./shared/shortcuts";
  import type { BookSortKey } from "./shared/sorting";
  import type { Book, ClippingKind, ClippingRow } from "./shared/types";
  import type { ReminderItem } from "./shared/reminders";
  import { createBookShelf, createClippingList } from "./features/clippings/state/catalog.svelte";
  import { createPreferences } from "./features/preferences/state/preferences.svelte";
  import { createReminders } from "./features/reminders/state/reminders.svelte";
  import { createReadingState } from "./features/reading/state/reading.svelte";
  import { createLibraryPanel } from "./features/library/state/library.svelte";
  import { createSnapshotState } from "./features/backup/state/snapshot.svelte";
  import { createUpdatePanel } from "./features/updates/state/updates.svelte";
  import { createImportState, type ImportRunner } from "./features/transfer/state/import.svelte";
  import { createExportState } from "./features/transfer/state/export.svelte";
  import { createStatsState } from "./features/stats/state/stats.svelte";
  import { createClippingActions } from "./features/clippings/state/actions.svelte";
  import { LoadingCue } from "./features/shell/state/loadingCue.svelte";
  import { createViewModel } from "./features/clippings/state/viewModel";
  import { ShellBoot } from "./features/shell/state/boot.svelte";
  import { escapeLayer, Overlays } from "./shared/state/overlays.svelte";
  import { UndoController } from "./shared/state/undo.svelte";
  import {
    dispatchEscape,
    dispatchShortcut,
    type EscapeHandlers,
    type ShortcutHandlers,
  } from "./features/shell/state/keyboard";

  async function withPort<T>(run: (port: DbPort) => Promise<T>): Promise<T> {
    return run(await getDb());
  }

  const list = createClippingList();
  const shelf = createBookShelf();
  let allTags = $state<TagCount[]>([]);

  const prefs = createPreferences();
  const t = prefs.t;
  const undo = new UndoController();
  const reminders = createReminders({ undo, t });
  /** Running version, shown beside the settings button; hidden outside Tauri. */
  let appVersion = $state<string | null>(null);

  $effect(() => {
    void invoke("set_tray_labels", {
      open: t("tray.open"),
      quit: t("tray.quit"),
      tooltip: "kindclip",
    }).catch((error) => logger.error("tray-labels", error));
  });

  onMount(() => {
    const window = getCurrentWindow();
    let unlisten: Array<() => void> = [];
    let disposed = false;

    const setup = async (): Promise<void> => {
      try {
        const stopReminders = await listen("reminders-delivered", () => {
          void reminders.refresh();
        });
        if (disposed) stopReminders();
        else unlisten.push(stopReminders);

        if (!(await invoke<boolean>("tray_available"))) return;
        const stopClose = await window.onCloseRequested(async (event) => {
          if (!prefs.closeToTray) return;
          event.preventDefault();
          await window.hide();
        });
        if (disposed) stopClose();
        else unlisten.push(stopClose);
      } catch (error) {
        logger.error("shell-events", error);
      }
    };

    void setup();
    return () => {
      disposed = true;
      for (const stop of unlisten) stop();
      unlisten = [];
    };
  });

  $effect(() => {
    getVersion()
      .then((value) => {
        appVersion = value;
      })
      .catch(() => {
        // A plain browser has no app metadata: the label stays hidden.
      });
  });
  /** Dialog flags, the selection cursor and the opener focus returns to. */
  const overlays = new Overlays();
  const snapshot = createSnapshotState({
    t,
    refresh: () => refreshAfterLibraryChange(),
  });
  /** Startup effects, hydration and the stored filter live in one module. */
  const boot = new ShellBoot({
    prefs,
    list,
    shelf,
    overlays,
    snapshot,
    reminders,
    getPort: () => getDb(),
    setTags: (tags) => {
      allTags = tags;
    },
    autoBackupEnabled: () => prefs.autoBackupEnabled,
    resetPage: () => {
      list.page = 1;
    },
  });
  const filters = boot.filters;
  const loadingCue = new LoadingCue();
  $effect(() => {
    loadingCue.update(list.loading && list.result !== null);
  });
  onDestroy(() => loadingCue.clear());
  let sidebarOpen = $state(readSidebarOpen());
  let sidebarView = $state(readSidebarView());
  let searchInput = $state<HTMLInputElement | null>(null);

  let importStatus = $state<string | null>(null);
  /** Clipping whose reminder dialog is open; null when closed. */
  let reminderTarget = $state<{ id: number; title: string } | null>(null);
  /** The dialog was opened from the reminders panel and must return to it. */
  let reminderFromList = $state(false);
  const reading = createReadingState();
  let listRegion = $state<HTMLElement | null>(null);

  const library = createLibraryPanel({
    t,
    count: (noun, value) => countText(prefs.locale, noun, value),
    refresh: async () => {
      await boot.loadBooks();
      await list.reload(filters.filter, filters.values.pageSize, filters.sort);
      const port = await getDb();
      allTags = await listTags(port);
    },
    onTagRemoved: (tagId) => {
      filters.values.tagIds = withoutTagId(filters.values.tagIds, tagId);
    },
    undo,
  });
  /** Signed auto-update: the launch check and the Preferences control. */
  const updates = createUpdatePanel(t, () => appVersion);

  /** The version button is also the update control: its tooltip says what a
   * click would do right now. */
  const updateTitle = $derived(
    updates.available
      ? t("updates.available", { version: updates.version ?? "" })
      : t("updates.check"),
  );
  setContext<I18nContext>(I18N_CONTEXT_KEY, {
    get locale() {
      return prefs.locale;
    },
    t,
    setLocale: (next) => prefs.setLocale(next),
  });

  const filter = $derived(filters.filter);

  const imports = createImportState({
    t,
    count: (noun, value) => countText(prefs.locale, noun, value),
    refresh: async () => {
      list.page = 1;
      await boot.loadBooks();
      list.resetPage();
      await list.reload(filters.filter, filters.values.pageSize, filters.sort);
    },
  });
  const exports = createExportState({
    loadRows: () => withPort((port) => exportClippings(port, filter)),
    t,
    locale: () => prefs.locale,
    count: (noun, value) => countText(prefs.locale, noun, value),
    bookId: () => filters.values.bookId,
    bookTitle: (bookId) => shelf.books.find((book) => book.id === bookId)?.title ?? null,
    canExport: () => list.result !== null && list.result.total > 0,
  });

  const stats = createStatsState({ t });
  const actions = createClippingActions({
    list,
    reload: () => list.reload(filters.filter, filters.values.pageSize, filters.sort),
    favoritesOnly: () => filters.values.favoritesOnly,
    editedOnly: () => filters.values.editedOnly,
    selectedTagIds: () => filters.values.tagIds,
    readingRow: () => reading.current,
    setTags: (tags) => {
      allTags = tags;
    },
    t,
    undo,
  });


  /** Reading view or a modal: the shell is inert and shortcuts are off. */
  const modalOpen = $derived(
    reading.session !== null ||
      overlays.palette ||
      actions.resetTarget !== null ||
      exports.open ||
      library.open ||
      stats.open ||
      snapshot.open ||
      overlays.preferences ||
      updates.prompt ||
      overlays.reminder ||
      overlays.reminderList,
  );
  const pages = $derived(Math.max(1, Math.ceil((list.result?.total ?? 0) / filters.values.pageSize)));


  const selectBook = (id: number | null): void => filters.selectBook(id);
  const setBookSortBy = (key: BookSortKey): void => filters.setBookSortBy(key);
  const toggleBookSortDir = (): void => filters.toggleBookSortDir();

  function toggleSidebar(): void {
    sidebarOpen = !sidebarOpen;
    saveSidebarOpen(sidebarOpen);
  }

  function setSidebarView(next: SidebarView): void {
    if (next === sidebarView) return;
    sidebarView = next;
    saveSidebarView(next);
  }

  function openSearch(): void {
    searchInput?.focus();
  }

  /** Escape clears the search text first, then leaves the field. */
  function onSearchKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    // The window handler closes overlays; the field owns this Escape.
    event.preventDefault();
    event.stopPropagation();
    if (filters.values.query !== "") {
      filters.values.query = "";
      return;
    }
    (event.currentTarget as HTMLInputElement).blur();
  }

  function clearSearch(): void {
    filters.values.query = "";
  }

  const toggleKind = (next: ClippingKind): void => filters.toggleKind(next);
  const toggleFavoritesOnly = (): void => filters.toggleFavoritesOnly();
  const toggleEditedOnly = (): void => filters.toggleEditedOnly();
  const toggleAuthor = (key: string): void => filters.toggleAuthor(key);
  const toggleTag = (id: number): void => filters.toggleTag(id);
  const setClippingSort = (value: string): void => filters.setSort(value);

  const copyContent = (id: number): Promise<void> => actions.copyContent(id);
  const copyQuote = (id: number): Promise<void> => actions.copyQuote(id);
  const copyReadingQuote = (): void => actions.copyReadingQuote();
  const toggleStar = (id: number): Promise<void> => actions.toggleStar(id);
  const addTagToClipping = (id: number, name: string): Promise<boolean> =>
    actions.addTag(id, name);
  const removeTagFromClipping = (id: number, tagId: number): Promise<boolean> =>
    actions.removeTag(id, tagId);
  const editNote = (id: number, content: string): Promise<boolean> =>
    actions.editNote(id, content);
  const changePageSize = (size: number): void => filters.setPageSize(size);

  function requestReset(id: number): void {
    rememberOpener();
    actions.requestReset(id);
  }

  function confirmResetDialog(): Promise<void> {
    return actions.confirmReset();
  }

  /** Open the full-window reading view on one visible row. */
  function startReading(id: number): void {
    if (!list.result) return;
    const opener =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    reading.openList(
      list.result,
      id,
      { filter: list.resultFilter, sort: list.resultSort },
      opener,
    );
  }

  /** Global palette result: the matches become the reading session window. */
  function openPaletteResult(items: ClippingRow[], id: number, query: string): void {
    const opener = overlays.takeOpener();
    overlays.palette = false;
    reading.openWindow(items, id, opener, query);
  }

  function closeReading(): Promise<void> {
    return reading.close(
      (target) => {
        list.page = target;
      },
      list.page,
      listRegion,
    );
  }

  const rememberOpener = (): void => overlays.rememberOpener();
  /** Focus returns to the opener, or to the list when it unmounted. */
  const restoreOpener = (): void => overlays.restoreOpener(listRegion);

  const openShortcuts = (): void => overlays.openPreferences("shortcuts");
  const openPalette = (): void => overlays.openPalette(modalOpen);
  const closePalette = (): void => overlays.closePalette(listRegion);

  function openReminders(): void {
    overlays.openReminderList();
  }

  function closeReminders(): void {
    if (!overlays.reminderList) return;
    overlays.closeReminderList(listRegion);
  }

  function openReminder(target: { id: number; title: string }): void {
    reminderTarget = target;
    reminderFromList = false;
    overlays.openReminder();
  }

  /** Edit from the panel: the list gives way to the dialog, opener intact. */
  function editReminder(item: ReminderItem): void {
    reminderTarget = { id: item.clippingId, title: item.bookTitle };
    reminderFromList = true;
    overlays.handOffReminderListToDialog();
  }

  function closeReminder(): void {
    if (!overlays.reminder) return;
    reminderTarget = null;
    if (reminderFromList) {
      reminderFromList = false;
      overlays.returnToReminderList();
      return;
    }
    overlays.closeReminder(listRegion);
  }

  function closeReset(): void {
    if (actions.closeReset()) {
      restoreOpener();
    }
  }

  async function openStats(): Promise<void> {
    if (stats.open) return;
    rememberOpener();
    await stats.show();
  }

  function closeStats(): void {
    if (stats.close()) {
      restoreOpener();
    }
  }

  /** Stats drill-down: the list shows only that kind and the dialog closes. */
  function filterByKind(kind: ClippingKind): void {
    filters.selectKind(kind);
    closeStats();
  }

  const openPreferences = (): void => overlays.openPreferences();
  const closePreferences = (restoreFocus = true): void =>
    overlays.closePreferences(listRegion, restoreFocus);

  /** Settings actions that own the screen: the dialog steps aside first. */
  function handOffFromPreferences(action: () => void): void {
    closePreferences(false);
    action();
  }

  /** Reveal the database file, or its folder: the dialog stays open on failure
   * so the message lands next to the button, exactly like the logs action. */
  async function revealDatabase(): Promise<string | null> {
    try {
      await revealDbLocation(tauriDbLocationDeps());
      return null;
    } catch (error) {
      logger.error("db-location", error);
      return t("db.error", { message: describeError(error) });
    }
  }

  async function openLogsDirectory(): Promise<string | null> {
    try {
      await invoke("open_logs_dir");
      logger.info("logs: opened the logs folder");
      return null;
    } catch (error) {
      logger.error("logs-open", error);
      return t("logs.error", { message: describeError(error) });
    }
  }

  function openExternalLink(href: string): void {
    void openUrl(href).catch((cause) => logger.error("open-release-link", cause));
  }

  /** Focus a visible card so it becomes the j/k, Enter, * and c target. */
  async function moveSelection(direction: SelectionDirection): Promise<void> {
    const next = stepSelection(list.result?.items ?? [], overlays.selectedId, direction);
    if (next === null) return;
    overlays.selectedId = next;
    await tick();
    listRegion
      ?.querySelector<HTMLElement>(`[data-clipping-id="${next}"]`)
      ?.focus();
  }

  function stepPage(direction: "next" | "prev"): void {
    const next = direction === "next" ? list.page + 1 : list.page - 1;
    if (next < 1 || next > pages) return;
    list.page = next;
    overlays.selectedId = null;
  }

  /** One handler per resolved shortcut; the shell owns the actions. */
  const shortcutHandlers: ShortcutHandlers = {
    openSearch,
    openPalette,
    openShortcuts,
    toggleSidebar,
    openFilters: () => overlays.openFilters(),
    openPreferences,
    nextClipping: () => void moveSelection("next"),
    prevClipping: () => void moveSelection("prev"),
    openClipping: () => {
      if (overlays.selectedId !== null) startReading(overlays.selectedId);
    },
    toggleFavorite: () => {
      if (overlays.selectedId !== null) void toggleStar(overlays.selectedId);
    },
    copyClipping: () => {
      if (overlays.selectedId !== null) void copyContent(overlays.selectedId);
    },
    copyQuote: () => {
      if (overlays.selectedId !== null) void copyQuote(overlays.selectedId);
    },
    nextPage: () => stepPage("next"),
    prevPage: () => stepPage("prev"),
  };

  /** Escape handlers; the busy read stays live through the getter. */
  const escapeHandlers: EscapeHandlers = {
    busy: () => ({
      export: exports.task.busy,
      library: library.busy,
      restore: snapshot.busy,
      reminder: reminders.busyId !== null,
      reminderList: reminders.busyId !== null,
    }),
    closePalette,
    closeUpdates: () => updates.dismiss(),
    closeReset,
    closeExport,
    closeReminder,
    closeReminderList: closeReminders,
    closeLibrary,
    closeStats,
    closeRestore,
    closePreferences: () => closePreferences(),
    closeFilters: () => overlays.closeFilters(),
    clearQuery: () => {
      filters.values.query = "";
    },
    clearSelection: () => overlays.clearSelection(),
  };

  /** One window listener: Escape closes one layer, everything else resolves. */
  function onWindowKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented) return;

    if (event.key === "Escape") {
      const layer = escapeLayer({
        reading: reading.session !== null,
        palette: overlays.palette,
        updates: updates.prompt,
        reset: actions.resetTarget !== null,
        exportOpen: exports.open,
        reminder: overlays.reminder,
        reminderList: overlays.reminderList,
        library: library.open,
        stats: stats.open,
        restore: snapshot.open,
        preferences: overlays.preferences,
        filters: overlays.filters,
        query: filters.values.query,
        selection: overlays.selectedId !== null,
      });
      if (layer === "none" || layer === "reading") return;
      event.preventDefault();
      dispatchEscape(layer, escapeHandlers);
      return;
    }

    const target = event.target instanceof Element ? event.target : null;
    const action = resolveShortcut(event, {
      typing: isTypingTarget(target),
      interactive: isInteractiveTarget(target),
      overlay: modalOpen || overlays.filters,
      hasLibrary: view.hasLibrary,
      hasResults: (list.result?.items.length ?? 0) > 0,
      hasSelection: overlays.selectedId !== null,
      canPrevPage: list.page > 1,
      canNextPage: list.page < pages,
    });
    if (action === null) {
      // The palette combo belongs to the app in every focus state, so the
      // platform print action never fires on it, even when an overlay owns
      // the keyboard and the palette itself stays closed.
      if (isPaletteCombo(event)) {
        event.preventDefault();
      }
      return;
    }
    event.preventDefault();
    dispatchShortcut(action, shortcutHandlers);
  }

  function stepReading(dir: ReadingDirection): Promise<void> {
    return reading.step(dir);
  }

  function clearFilters(): void {
    filters.clear();
  }

  async function onImport(): Promise<void> {
    await performImport(runImportFlow);
  }

  /** One import run for both the picker and a native file drop. */
  function performImport(run: ImportRunner): Promise<void> {
    return imports.run(run, (message) => {
      importStatus = message;
    });
  }

  /** A native file drop imports the first `.txt` it carries. */
  function onDropPaths(paths: string[]): void {
    void imports.drop(paths, modalOpen, (message) => {
      importStatus = message;
    });
  }

  // Native drag & drop: Tauri intercepts the OS drag before the webview, so
  // the overlay is pure feedback — the paths arrive in the drop payload.
  $effect(() => {
    let unlisten: (() => void) | null = null;
    let disposed = false;
    void getCurrentWebview()
      .onDragDropEvent((event) => {
        const payload = event.payload;
        if (payload.type === "enter") {
          imports.dragActive = !modalOpen && !imports.busy;
        } else if (payload.type === "leave") {
          imports.dragActive = false;
        } else if (payload.type === "drop") {
          imports.dragActive = false;
          onDropPaths(payload.paths);
        }
      })
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => {
        // Plain browser (no Tauri bridge): the native drop is unavailable.
      });
    return () => {
      disposed = true;
      unlisten?.();
    };
  });

  function openExport(): void {
    if (exports.openDialog()) {
      rememberOpener();
    }
  }

  function onExport(
    format: ExportFormat,
    includeOriginal: boolean,
    perBook: boolean,
  ): Promise<void> {
    return exports.run(format, includeOriginal, perBook);
  }

  function closeExport(): void {
    if (!exports.open) return;
    exports.close();
    restoreOpener();
  }

  function onBackup(): Promise<void> {
    return snapshot.save();
  }

  function onRestoreRequest(): void {
    rememberOpener();
    void snapshot.openDialog();
  }

  const inspectRestorePath = (path: string): Promise<void> => snapshot.inspect(path);
  const chooseRestoreFile = (): Promise<void> => snapshot.chooseFile();
  const confirmRestore = (): Promise<void> => snapshot.confirm();

  function closeRestore(): void {
    if (snapshot.close()) {
      restoreOpener();
    }
  }

  /** Reload every view the app can affect after a database swap. */
  async function refreshAfterLibraryChange(): Promise<void> {
    await boot.loadBooks();
    await list.reload(filters.filter, filters.values.pageSize, filters.sort);
    await library.loadFiles();
    const port = await getDb();
    allTags = await listTags(port);
  }

  async function openLibrary(): Promise<void> {
    rememberOpener();
    await library.show();
  }

  function closeLibrary(): void {
    if (!library.open) return;
    library.close();
    restoreOpener();
  }

  const libraryRename = (bookId: number, title: string, author: string) =>
    library.rename(bookId, title, author);
  const libraryMerge = (sourceId: number, targetId: number) =>
    library.merge(sourceId, targetId);
  const libraryDeleteBook = (book: Book) => library.removeBook(book);
  const libraryRemoveFile = (file: ImportedFile) => library.removeFile(file);
  const libraryRenameTag = (tagId: number, name: string) => library.renameTag(tagId, name);
  const libraryMergeTags = (sourceId: number, targetId: number) =>
    library.mergeTags(sourceId, targetId);
  const libraryDeleteTag = (tag: TagCount) => library.removeTag(tag);

  boot.mount();

  // The launch check is deliberately not awaited: a cold start must never
  // wait on the network, and a failure stays silent (see UpdatePanel).
  void updates.checkOnLaunch();

  const readingClipping = $derived(reading.current);

  const view = createViewModel({
    books: () => shelf.books,
    tags: () => allTags,
    values: () => filters.values,
    total: () => list.result?.total ?? 0,
    t,
    toggleKind,
    toggleFavorites: toggleFavoritesOnly,
    toggleEdited: toggleEditedOnly,
    toggleAuthor,
    toggleTag,
  });
</script>

<div class="flex h-full flex-col" inert={modalOpen}>
  <AppHeader
    hasLibrary={view.hasLibrary}
    {sidebarOpen}
    {appVersion}
    {updateTitle}
    updateAvailable={updates.available}
    updateDisabled={updates.status === "checking" || updates.busy}
    onToggleSidebar={toggleSidebar}
    onOpenUpdate={() => void updates.open()}
    onOpenPreferences={openPreferences}
  />

  {#if list.error}
    <p class="border-b border-danger-border bg-danger-soft px-6 py-2 text-sm text-danger" role="alert">
      {list.error}
    </p>
  {/if}

  {#if !view.hasLibrary && !list.loading}
    <AppEmptyState importing={imports.busy} onImport={onImport} />
  {:else}
    <div class="relative flex min-h-0 flex-1">
      <AppSidebar
        open={sidebarOpen}
        books={view.sortedBooks}
        groups={view.authorGroups}
        view={sidebarView}
        selectedId={filters.values.bookId}
        totalCount={view.libraryTotal}
        sortBy={filters.values.bookSortBy}
        sortDir={filters.values.bookSortDir}
        importing={imports.busy}
        reminderCount={reminders.pending.length}
        libraryActionsDisabled={!view.hasLibrary}
        onToggle={toggleSidebar}
        onViewChange={setSidebarView}
        onSelect={selectBook}
        onSortBy={setBookSortBy}
        onSortDirToggle={toggleBookSortDir}
        onImport={onImport}
        onOpenLibrary={openLibrary}
        onOpenStats={openStats}
        onOpenReminders={openReminders}
      />

      <main class="flex min-w-0 flex-1 flex-col">
        <div
          class="flex flex-wrap items-center gap-2 border-b border-line px-6 py-3"
        >
          <div class="flex min-w-0 flex-1 items-center">
            <div class="relative w-full max-w-xl">
              <span
                class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-subtle"
                aria-hidden="true"
              >
                <Icon name="search" class="h-4 w-4" />
              </span>
              <input
                bind:this={searchInput}
                type="search"
                bind:value={filters.values.query}
                onkeydown={onSearchKeydown}
                placeholder={t("search.placeholder")}
                aria-label={t("search.placeholder")}
                aria-keyshortcuts="Meta+K Control+K /"
                class="w-full rounded-full border border-line bg-surface-raised py-2 pr-8 pl-9 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-accent"
              />
              {#if filters.values.query !== ""}
                <button
                  type="button"
                  onclick={clearSearch}
                  aria-label={t("search.clear")}
                  class="absolute top-1/2 right-2 -translate-y-1/2 rounded-full px-2 text-fg-subtle hover:text-fg"
                >
                  ×
                </button>
              {/if}
            </div>
          </div>

          <FilterMenu
            bind:open={overlays.filters}
            authors={filters.values.authors}
            authorGroups={view.authorGroups}
            kinds={filters.values.kinds}
            favoritesOnly={filters.values.favoritesOnly}
            editedOnly={filters.values.editedOnly}
            tagIds={filters.values.tagIds}
            tags={view.filterTags}
            resultCount={list.result?.total ?? 0}
            onToggleAuthor={toggleAuthor}
            onToggleKind={toggleKind}
            onToggleFavorites={toggleFavoritesOnly}
            onToggleEdited={toggleEditedOnly}
            onToggleTag={toggleTag}
            onClear={clearFilters}
          />

          <div class="ml-auto flex items-center gap-2">
            <label>
              <span class="sr-only">{t("clippingSort.label")}</span>
              <select
                value={`${filters.values.sortBy}:${filters.values.sortDir}`}
                onchange={(event) => setClippingSort(event.currentTarget.value)}
                aria-label={t("clippingSort.label")}
                class="cursor-pointer rounded-full border border-line bg-surface-raised px-3 py-2 text-sm text-fg outline-none focus:border-line-strong"
              >
                <option value="date:desc">{t("clippingSort.dateDesc")}</option>
                <option value="date:asc">{t("clippingSort.dateAsc")}</option>
                <option value="title:asc">{t("clippingSort.titleAsc")}</option>
                <option value="title:desc">{t("clippingSort.titleDesc")}</option>
                <option value="page:asc">{t("clippingSort.pageAsc")}</option>
                <option value="page:desc">{t("clippingSort.pageDesc")}</option>
              </select>
            </label>
            <button
              type="button"
              onclick={openExport}
              disabled={!list.result || list.result.total === 0}
              title={view.exportSummary}
              aria-label={view.exportSummary}
              class="flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted transition hover:bg-surface-hover hover:text-fg disabled:opacity-40"
            >
              <Icon name="export" />
            </button>
          </div>
        </div>

        {#if importStatus || exports.message}
          <div
            class="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-6 py-2 text-sm text-fg-muted"
            role="status"
          >
            {#if importStatus}
              <p class="min-w-0 truncate">{importStatus}</p>
            {/if}
            {#if exports.message}
              <p class="min-w-0 truncate">{exports.message}</p>
            {/if}
          </div>
        {/if}

        {#if view.activeChips.length > 0}
          <AppActiveChips chips={view.activeChips} />
        {/if}

        <div
          bind:this={listRegion}
          tabindex="-1"
          class="flex flex-1 flex-col gap-[var(--list-gap)] overflow-y-auto px-6 py-4 {loadingCue.visible
            ? 'loading-fade'
            : ''}"
        >
          {#if list.result && list.result.items.length > 0}
            {#each list.result.items as clipping (clipping.id)}
              <ClippingCard
                {clipping}
                {allTags}
                copied={actions.copyFlash?.id === clipping.id && actions.copyFlash.kind === "content"}
                quoted={actions.copyFlash?.id === clipping.id && actions.copyFlash.kind === "quote"}
                query={list.resultFilter.query}
                reminderAt={reminders.at(clipping.id)}
                onRemind={() => openReminder({ id: clipping.id, title: clipping.title })}
                onSelect={(id) => (overlays.selectedId = id)}
                onOpen={startReading}
                onToggleFavorite={toggleStar}
                onCopy={copyContent}
                onCopyQuote={copyQuote}
                onEdit={editNote}
                onRequestReset={requestReset}
                onAddTag={addTagToClipping}
                onRemoveTag={removeTagFromClipping}
                onFilterByTag={toggleTag}
                onFilterByKind={toggleKind}
                onFilterEdited={toggleEditedOnly}
              />
            {/each}
          {:else if list.result === null && list.loading && !list.error}
            <ListSkeleton />
          {:else if !list.loading}
            <div class="py-16 text-center">
              <p class="text-base font-medium">{t("results.empty")}</p>
              <p class="mt-1 text-sm text-fg-muted">
                {#if view.hasActiveFilters}
                  {t("results.noMatch")}
                {:else}
                  {t("results.noItems")}
                {/if}
              </p>
              <p class="mt-2 text-xs text-fg-subtle">{t("results.hint")}</p>
              {#if view.hasActiveFilters}
                <button
                  type="button"
                  onclick={clearFilters}
                  class="mt-4 rounded-full border border-line-strong px-4 py-1.5 text-sm font-medium transition hover:bg-surface-hover"
                >
                  {t("results.clear")}
                </button>
              {/if}
            </div>
          {/if}
        </div>

        {#if list.result && list.result.total > 0}
          <div class="border-t border-line px-6 py-3">
            <Pagination
              page={list.result.page}
              total={list.result.total}
              pageSize={list.result.pageSize}
              onSelect={(next) => (list.page = next)}
              onSizeChange={changePageSize}
            />
          </div>
        {/if}
      </main>
    </div>
  {/if}
</div>

<svelte:window onkeydown={onWindowKeydown} />

{#if imports.dragActive}
  <AppDropOverlay />
{/if}

{#if overlays.palette}
  <CommandPalette
    onClose={closePalette}
    onOpen={openPaletteResult}
    query={overlays.paletteQuery}
    onQueryChange={(value) => (overlays.paletteQuery = value)}
  />
{/if}

{#if reading.session && readingClipping}
  <ReadingView
    clipping={readingClipping}
    query={reading.query}
    position={reading.position}
    total={reading.session.total}
    canPrev={reading.canStep("prev")}
    canNext={reading.canStep("next")}
    loading={reading.loading}
    error={reading.error}
    quoted={actions.copyFlash?.id === readingClipping.id && actions.copyFlash.kind === "quote"}
    onCopyQuote={copyReadingQuote}
    onPrev={() => void stepReading("prev")}
    onNext={() => void stepReading("next")}
    onClose={closeReading}
  />
{/if}

{#if stats.open}
  <StatsDialog
    stats={stats.data}
    loading={stats.loading}
    error={stats.error}
    onClose={closeStats}
    onFilterKind={filterByKind}
  />
{/if}

{#if actions.resetTarget}
  <AppResetDialog
    content={actions.resetTarget.content}
    kind={actions.resetTarget.kind}
    onClose={closeReset}
    onConfirm={confirmResetDialog}
  />
{/if}

{#if exports.open}
  <ExportDialog
    count={list.result?.total ?? 0}
    scope={view.exportScope}
    busy={exports.task.busy}
    onClose={closeExport}
    onExport={onExport}
  />
{/if}

{#if library.open}
  <LibraryDialog
    books={view.sortedBooks}
    files={library.files}
    tags={allTags}
    hiddenBookIds={library.hiddenBookIds}
    hiddenFileIds={library.hiddenFileIds}
    hiddenTagIds={library.hiddenTagIds}
    busy={library.busy}
    status={library.status}
    error={library.error}
    onClose={closeLibrary}
    onRename={libraryRename}
    onMerge={libraryMerge}
    onDeleteBook={libraryDeleteBook}
    onRemoveFile={libraryRemoveFile}
    onRenameTag={libraryRenameTag}
    onMergeTags={libraryMergeTags}
    onDeleteTag={libraryDeleteTag}
  />
{/if}

{#if snapshot.open}
  <RestoreDialog
    fileName={snapshot.file}
    info={snapshot.info}
    checking={snapshot.checking}
    busy={snapshot.busy}
    error={snapshot.error}
    snapshots={snapshot.snapshots}
    snapshotsLoading={snapshot.snapshotsLoading}
    snapshotsError={snapshot.snapshotsError}
    onClose={closeRestore}
    onConfirm={confirmRestore}
    onChooseFile={chooseRestoreFile}
    onSelectSnapshot={inspectRestorePath}
  />
{/if}

{#if overlays.reminderList}
  <RemindersDialog
    items={reminders.pending}
    busyId={reminders.busyId}
    onEdit={editReminder}
    onRemove={(clippingId) => reminders.cancel(clippingId)}
    onClose={closeReminders}
  />
{/if}

{#if reminderTarget}
  <ReminderDialog
    title={reminderTarget.title}
    reminderAt={reminders.at(reminderTarget.id)}
    busy={reminders.busyId === reminderTarget.id}
    onSchedule={(at) => reminders.schedule(reminderTarget!.id, at)}
    onCancelReminder={() => reminders.cancel(reminderTarget!.id)}
    onClose={closeReminder}
  />
{/if}

{#if updates.prompt}
  <UpdateDialog
    status={updates.status}
    version={updates.version}
    notes={updates.notesToShow}
    error={updates.error}
    {appVersion}
    busy={updates.busy}
    available={updates.available}
    onClose={() => updates.dismiss()}
    onInstall={() => void updates.install()}
    onOpenLink={openExternalLink}
  />
{/if}

{#if overlays.preferences}
  <PreferencesDialog
    locale={prefs.locale}
    theme={prefs.themeMode}
    palette={prefs.darkPalette}
    font={prefs.fontScale}
    fontFamily={prefs.fontFamily}
    density={prefs.density}
    backingUp={snapshot.backup.busy}
    backupStatus={snapshot.backup.status}
    autoBackup={prefs.autoBackupEnabled}
    closeToTray={prefs.closeToTray}
    autostart={prefs.autostart}
    initialPanel={overlays.preferencesPanel}
    request={overlays.preferencesRequest}
    onLocale={prefs.setLocale}
    onTheme={prefs.setTheme}
    onPalette={prefs.setDarkPalette}
    onFont={prefs.setFontScale}
    onFontFamily={prefs.setFontFamily}
    onDensity={prefs.setDensity}
    onAutoBackup={prefs.setAutoBackup}
    onCloseToTray={prefs.setCloseToTray}
    onAutostart={prefs.setAutostart}
    onOpenDb={revealDatabase}
    onOpenLogs={openLogsDirectory}
    onBackup={onBackup}
    onRestore={() => handOffFromPreferences(onRestoreRequest)}
    onClose={() => closePreferences()}
  />
{/if}

<UndoToast pending={undo.pending} onUndo={() => undo.undo()} />
