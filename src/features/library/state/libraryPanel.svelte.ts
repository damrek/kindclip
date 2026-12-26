import { filterBooks } from "../../../shared/library";
import type { I18nKey, Locale } from "../../../shared/i18n";
import type { ImportedFile, RenameBookResult, RenameTagResult, TagCount } from "../../../shared/db";
import type { Book } from "../../../shared/types";
import { RowActions, type RenameOutcome } from "./rowActions.svelte";

export type LibraryTab = "books" | "files" | "tags";

export const LIBRARY_TABS: { id: LibraryTab; label: I18nKey }[] = [
  { id: "books", label: "library.books" },
  { id: "files", label: "library.files" },
  { id: "tags", label: "library.tags" },
];

export interface BookDraft {
  title: string;
  author: string;
}

export interface TagDraft {
  name: string;
}

export interface LibraryPanelDeps {
  books: () => Book[];
  tags: () => TagCount[];
  busy: () => boolean;
  locale: () => Locale;
  onRename: (bookId: number, title: string, author: string) => Promise<RenameBookResult | null>;
  onMerge: (sourceId: number, targetId: number) => Promise<boolean>;
  onDeleteBook: (book: Book) => Promise<boolean>;
  onRemoveFile: (file: ImportedFile) => Promise<boolean>;
  onRenameTag: (tagId: number, name: string) => Promise<RenameTagResult | null>;
  onMergeTags: (sourceId: number, targetId: number) => Promise<boolean>;
  onDeleteTag: (tag: TagCount) => Promise<boolean>;
}

function toOutcome(result: RenameBookResult | RenameTagResult | null): RenameOutcome | null {
  if (result === null || result.status !== "merge-required") {
    return result;
  }
  return {
    status: "merge-required",
    existingId: "existingBookId" in result ? result.existingBookId : result.existingTagId,
  };
}

export class LibraryPanelState {
  tab = $state<LibraryTab>("books");
  bookFilter = $state("");
  removeFileTarget = $state<ImportedFile | null>(null);
  fileBusy = $state(false);
  bookActions: RowActions<Book, BookDraft>;
  tagActions: RowActions<TagCount, TagDraft>;
  #deps!: LibraryPanelDeps;

  working = $derived.by(
    () => this.#deps.busy() || this.bookActions.busy || this.tagActions.busy || this.fileBusy,
  );
  tags = $derived(this.#deps.tags());
  hasBooks = $derived(this.#deps.books().length > 0);
  hasTags = $derived(this.#deps.tags().length > 0);
  canMergeBooks = $derived(this.#deps.books().length >= 2);
  canMergeTags = $derived(this.#deps.tags().length >= 2);
  filteredBooks = $derived(filterBooks(this.#deps.books(), this.bookFilter));
  mergeTargets = $derived.by(() =>
    this.#deps.books().filter((book) => book.id !== this.bookActions.mergeSourceId),
  );
  tagMergeTargets = $derived.by(() =>
    this.#deps.tags().filter((tag) => tag.id !== this.tagActions.mergeSourceId),
  );
  bookMergeOffer = $derived.by(() => this.bookActions.mergeOffer);
  bookDeleteTarget = $derived.by(() => this.bookActions.deleteTarget);
  tagMergeOffer = $derived.by(() => this.tagActions.mergeOffer);
  tagDeleteTarget = $derived.by(() => this.tagActions.deleteTarget);
  dateFormatter = $derived(
    new Intl.DateTimeFormat(this.#deps.locale(), { dateStyle: "medium", timeStyle: "short" }),
  );

  constructor(deps: LibraryPanelDeps) {
    this.#deps = deps;
    this.bookActions = new RowActions<Book, BookDraft>({
      draftOf: (book) => ({ title: book.title, author: book.author ?? "" }),
      rename: async (book, draft) =>
        toOutcome(await deps.onRename(book.id, draft.title, draft.author)),
      merge: (sourceId, targetId) => deps.onMerge(sourceId, targetId),
      remove: (book) => deps.onDeleteBook(book),
    });
    this.tagActions = new RowActions<TagCount, TagDraft>({
      draftOf: (tag) => ({ name: tag.name }),
      rename: async (tag, draft) => toOutcome(await deps.onRenameTag(tag.id, draft.name)),
      merge: (sourceId, targetId) => deps.onMergeTags(sourceId, targetId),
      remove: (tag) => deps.onDeleteTag(tag),
    });
  }

  formatDate(value: string): string {
    const time = Date.parse(value);
    return Number.isNaN(time) ? value : this.dateFormatter.format(time);
  }

  startBookRename(book: Book): void {
    this.removeFileTarget = null;
    this.bookActions.startRename(book);
  }

  startBookMerge(book: Book): void {
    this.removeFileTarget = null;
    this.bookActions.startMerge(book);
  }

  startBookDelete(book: Book): void {
    this.removeFileTarget = null;
    this.bookActions.startDelete(book);
  }

  startFileRemove(file: ImportedFile): void {
    this.bookActions.cancel();
    this.tagActions.cancel();
    this.removeFileTarget = file;
  }

  startTagRename(tag: TagCount): void {
    this.removeFileTarget = null;
    this.tagActions.startRename(tag);
  }

  startTagMerge(tag: TagCount): void {
    this.removeFileTarget = null;
    this.tagActions.startMerge(tag);
  }

  startTagDelete(tag: TagCount): void {
    this.removeFileTarget = null;
    this.tagActions.startDelete(tag);
  }

  async confirmRemoveFile(): Promise<void> {
    const target = this.removeFileTarget;
    if (target === null || this.fileBusy) return;
    this.fileBusy = true;
    try {
      if (await this.#deps.onRemoveFile(target)) {
        this.removeFileTarget = null;
      }
    } finally {
      this.fileBusy = false;
    }
  }
}
