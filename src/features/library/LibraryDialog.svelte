<script lang="ts">
  import { getContext } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext, countText } from "../../shared/i18n";
  import { ScrollFade } from "../../shared/scrollFade.svelte";
  import Modal from "../../shared/components/Modal.svelte";
  import ScrollFadeOverlay from "../../shared/components/ScrollFadeOverlay.svelte";
  import LibraryBooksPane from "./LibraryBooksPane.svelte";
  import LibraryFilesPane from "./LibraryFilesPane.svelte";
  import LibraryPrompt from "./LibraryPrompt.svelte";
  import LibraryTagsPane from "./LibraryTagsPane.svelte";
  import { LIBRARY_TABS, LibraryPanelState } from "./state/libraryPanel.svelte";
  import type { ImportedFile, RenameBookResult, RenameTagResult, TagCount } from "../../shared/db";
  import type { Book } from "../../shared/types";

  interface Props {
    books: Book[];
    files: ImportedFile[];
    tags: TagCount[];
    hiddenBookIds: number[];
    hiddenFileIds: number[];
    hiddenTagIds: number[];
    busy: boolean;
    status: string | null;
    error: string | null;
    onClose: () => void;
    onRename: (bookId: number, title: string, author: string) => Promise<RenameBookResult | null>;
    onMerge: (sourceId: number, targetId: number) => Promise<boolean>;
    onDeleteBook: (book: Book) => Promise<boolean>;
    onRemoveFile: (file: ImportedFile) => Promise<boolean>;
    onRenameTag: (tagId: number, name: string) => Promise<RenameTagResult | null>;
    onMergeTags: (sourceId: number, targetId: number) => Promise<boolean>;
    onDeleteTag: (tag: TagCount) => Promise<boolean>;
  }

  const {
    books,
    files,
    tags,
    hiddenBookIds,
    hiddenFileIds,
    hiddenTagIds,
    busy,
    status,
    error,
    onClose,
    onRename,
    onMerge,
    onDeleteBook,
    onRemoveFile,
    onRenameTag,
    onMergeTags,
    onDeleteTag,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const state = new LibraryPanelState({
    books: () => books.filter((book) => !hiddenBookIds.includes(book.id)),
    tags: () => tags.filter((tag) => !hiddenTagIds.includes(tag.id)),
    busy: () => busy,
    locale: () => i18n.locale,
    onRename: (bookId, title, author) => onRename(bookId, title, author),
    onMerge: (sourceId, targetId) => onMerge(sourceId, targetId),
    onDeleteBook: (book) => onDeleteBook(book),
    onRemoveFile: (file) => onRemoveFile(file),
    onRenameTag: (tagId, name) => onRenameTag(tagId, name),
    onMergeTags: (sourceId, targetId) => onMergeTags(sourceId, targetId),
    onDeleteTag: (tag) => onDeleteTag(tag),
  });

  const fade = new ScrollFade();
  const visibleFiles = $derived(
    files.filter((file) => !hiddenFileIds.includes(file.id)),
  );
</script>

<Modal
  label={i18n.t("library.title")}
  onClose={onClose}
  busy={state.working}
  panel="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-line bg-surface-raised p-5"
>
  <div class="flex items-start justify-between gap-4">
    <h2 class="text-sm font-medium text-fg">
      {i18n.t("library.title")}
    </h2>
    <button
      type="button"
      onclick={onClose}
      disabled={state.working}
      aria-label={i18n.t("library.cancel")}
      class="rounded-full px-2 text-lg leading-none text-fg-subtle transition hover:text-fg disabled:opacity-40"
    >
      ×
    </button>
  </div>

  <div class="mt-3 flex items-center gap-1.5" role="group" aria-label={i18n.t("library.title")}>
    {#each LIBRARY_TABS as item (item.id)}
      <button
        type="button"
        onclick={() => (state.tab = item.id)}
        aria-pressed={state.tab === item.id}
        class="rounded-full border px-3 py-1.5 text-xs font-medium transition {state.tab ===
        item.id
          ? 'border-inverse bg-inverse text-inverse-fg'
          : 'border-line text-fg-muted hover:bg-surface-hover'}"
      >
        {i18n.t(item.label)}
      </button>
    {/each}
  </div>

  {#if status}
    <p class="mt-3 text-xs text-success" role="status">{status}</p>
  {/if}
  {#if error}
    <p class="mt-3 text-xs text-danger" role="alert">{error}</p>
  {/if}

  {#if state.tab === "books"}
    <input
      type="search"
      bind:value={state.bookFilter}
      placeholder={i18n.t("library.filterBooks")}
      aria-label={i18n.t("library.filterBooks")}
      class="mt-3 w-full appearance-none rounded-full border border-line bg-surface-inset px-3 py-2 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-line-strong focus:ring-2 focus:ring-accent/30 focus:ring-inset"
    />
  {/if}

  <div class="relative mt-3 flex min-h-0 flex-1 flex-col">
    <div use:fade.track class="min-h-0 flex-1 overflow-y-auto">
      {#if state.tab === "books"}
        <LibraryBooksPane {state} />
      {:else if state.tab === "files"}
        <LibraryFilesPane {state} files={visibleFiles} />
      {:else}
        <LibraryTagsPane {state} />
      {/if}
    </div>
    <ScrollFadeOverlay visible={fade.moreBelow} class="inset-x-0 -bottom-px h-8" />
  </div>

  {#if state.bookMergeOffer}
    <LibraryPrompt
      tone="accent"
      message={i18n.t("library.mergeRequired")}
      confirmLabel={i18n.t("library.mergeInto")}
      working={state.working}
      onCancel={() => (state.bookActions.mergeOffer = null)}
      onConfirm={() => void state.bookActions.confirmMergeOffer()}
    />
  {/if}

  {#if state.bookDeleteTarget}
    <LibraryPrompt
      tone="danger"
      message={i18n.t("library.confirmDelete", {
        title: state.bookDeleteTarget.title,
        clippings: countText(i18n.locale, "clipping", state.bookDeleteTarget.clipping_count),
      })}
      confirmLabel={i18n.t("library.delete")}
      working={state.working}
      onCancel={() => (state.bookActions.deleteTarget = null)}
      onConfirm={() => void state.bookActions.confirmDelete()}
    />
  {/if}

  {#if state.removeFileTarget}
    <LibraryPrompt
      tone="danger"
      message={i18n.t("library.confirmRemove", {
        path: state.removeFileTarget.path,
        clippings: countText(i18n.locale, "clipping", state.removeFileTarget.clipping_count),
      })}
      confirmLabel={i18n.t("library.remove")}
      working={state.working}
      onCancel={() => (state.removeFileTarget = null)}
      onConfirm={() => void state.confirmRemoveFile()}
    />
  {/if}

  {#if state.tagMergeOffer}
    <LibraryPrompt
      tone="accent"
      message={i18n.t("library.mergeRequiredTag")}
      confirmLabel={i18n.t("library.tagMergeInto")}
      working={state.working}
      onCancel={() => (state.tagActions.mergeOffer = null)}
      onConfirm={() => void state.tagActions.confirmMergeOffer()}
    />
  {/if}

  {#if state.tagDeleteTarget}
    <LibraryPrompt
      tone="danger"
      message={i18n.t("library.confirmDeleteTag", {
        name: state.tagDeleteTarget.name,
        count: state.tagDeleteTarget.clipping_count,
      })}
      confirmLabel={i18n.t("library.delete")}
      working={state.working}
      onCancel={() => (state.tagActions.deleteTarget = null)}
      onConfirm={() => void state.tagActions.confirmDelete()}
    />
  {/if}
</Modal>
