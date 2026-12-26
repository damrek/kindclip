import { describe, expect, it, vi } from "vitest";
import type { ImportedFile, RenameBookResult, RenameTagResult, TagCount } from "../../../shared/db";
import type { Locale } from "../../../shared/i18n";
import type { Book } from "../../../shared/types";
import { LibraryPanelState, type LibraryPanelDeps } from "./libraryPanel.svelte";

const alpha: Book = { id: 1, title: "Alpha", author: "Ann", clipping_count: 3 };
const beta: Book = { id: 2, title: "Beta", author: null, clipping_count: 1 };
const gamma: Book = { id: 3, title: "Gamma", author: "Gus", clipping_count: 2 };
const focus: TagCount = { id: 5, name: "focus", clipping_count: 2 };
const later: TagCount = { id: 6, name: "later", clipping_count: 1 };
const file: ImportedFile = {
  id: 10,
  path: "/tmp/alpha.txt",
  imported_at: "2026-01-02T03:04:05Z",
  clipping_count: 3,
};

function deferred<T>(): { promise: Promise<T>; resolve: (value: T) => void } {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function make(overrides: Partial<LibraryPanelDeps> = {}) {
  let books: Book[] = [alpha, beta, gamma];
  let tags: TagCount[] = [focus, later];
  let busy = false;
  let locale: Locale = "en";
  const onRename = vi.fn(
    async (_id: number, _title: string, _author: string): Promise<RenameBookResult | null> => ({
      status: "renamed",
    }),
  );
  const onMerge = vi.fn(async (): Promise<boolean> => true);
  const onDeleteBook = vi.fn(async (): Promise<boolean> => true);
  const onRemoveFile = vi.fn(async (): Promise<boolean> => true);
  const onRenameTag = vi.fn(
    async (_id: number, _name: string): Promise<RenameTagResult | null> => ({ status: "renamed" }),
  );
  const onMergeTags = vi.fn(async (): Promise<boolean> => true);
  const onDeleteTag = vi.fn(async (): Promise<boolean> => true);
  const deps: LibraryPanelDeps = {
    books: () => books,
    tags: () => tags,
    busy: () => busy,
    locale: () => locale,
    onRename,
    onMerge,
    onDeleteBook,
    onRemoveFile,
    onRenameTag,
    onMergeTags,
    onDeleteTag,
    ...overrides,
  };
  const state = new LibraryPanelState(deps);
  return {
    state,
    onRename,
    onMerge,
    onDeleteBook,
    onRemoveFile,
    onRenameTag,
    onMergeTags,
    onDeleteTag,
    setBooks(next: Book[]) {
      books = next;
      return state;
    },
    setTags(next: TagCount[]) {
      tags = next;
      return state;
    },
    setBusy(next: boolean) {
      busy = next;
      return state;
    },
    setLocale(next: Locale) {
      locale = next;
      return state;
    },
  };
}

describe("LibraryPanelState lists and flags", () => {
  it("starts on books with an empty filter", () => {
    const { state } = make();

    expect(state.tab).toBe("books");
    expect(state.bookFilter).toBe("");
    expect(state.filteredBooks).toHaveLength(3);
    expect(state.hasBooks).toBe(true);
    expect(state.canMergeBooks).toBe(true);
    expect(state.hasTags).toBe(true);
    expect(state.canMergeTags).toBe(true);
  });

  it("filters books by the book filter input", () => {
    const { state } = make();

    state.bookFilter = "ann";

    expect(state.filteredBooks.map((book) => book.id)).toEqual([1]);
  });

  it("tracks when only one row exists", () => {
    const { state, setBooks, setTags } = make();
    setBooks([alpha]);
    setTags([focus]);

    expect(state.hasBooks).toBe(true);
    expect(state.canMergeBooks).toBe(false);
    expect(state.hasTags).toBe(true);
    expect(state.canMergeTags).toBe(false);
  });

  it("tracks empty lists", () => {
    const { state, setBooks, setTags } = make();
    setBooks([]);
    setTags([]);

    expect(state.hasBooks).toBe(false);
    expect(state.canMergeBooks).toBe(false);
    expect(state.tags).toEqual([]);
    expect(state.hasTags).toBe(false);
    expect(state.canMergeTags).toBe(false);
  });
});

describe("LibraryPanelState row actions", () => {
  it("seeds the book rename draft and saves through onRename", async () => {
    const { state, onRename } = make();

    state.startBookRename(alpha);
    expect(state.bookActions.draft).toEqual({ title: "Alpha", author: "Ann" });
    state.bookActions.draft.title = "Alpha II";
    await state.bookActions.saveRename();

    expect(onRename).toHaveBeenCalledWith(1, "Alpha II", "Ann");
    expect(state.bookActions.renameTarget).toBeNull();
  });

  it("maps a book rename collision to a merge offer", async () => {
    const onRename = vi.fn(async (): Promise<RenameBookResult | null> => ({
      status: "merge-required",
      existingBookId: 2,
    }));
    const { state, onMerge } = make({ onRename });

    state.startBookRename(alpha);
    await state.bookActions.saveRename();

    expect(state.bookMergeOffer).toEqual({ sourceId: 1, targetId: 2 });
    expect(state.bookActions.renameTarget).toBeNull();
    await state.bookActions.confirmMergeOffer();
    expect(onMerge).toHaveBeenCalledWith(1, 2);
    expect(state.bookMergeOffer).toBeNull();
  });

  it("seeds the tag rename draft and maps a tag collision to a merge offer", async () => {
    const onRenameTag = vi.fn(async (): Promise<RenameTagResult | null> => ({
      status: "merge-required",
      existingTagId: 6,
    }));
    const { state, onMergeTags } = make({ onRenameTag });

    state.startTagRename(focus);
    expect(state.tagActions.draft).toEqual({ name: "focus" });
    await state.tagActions.saveRename();

    expect(onRenameTag).toHaveBeenCalledWith(5, "focus");
    expect(state.tagMergeOffer).toEqual({ sourceId: 5, targetId: 6 });
    await state.tagActions.confirmMergeOffer();
    expect(onMergeTags).toHaveBeenCalledWith(5, 6);
  });

  it("excludes the merge source from the merge targets", () => {
    const { state } = make();

    state.startBookMerge(alpha);
    expect(state.mergeTargets.map((book) => book.id)).toEqual([2, 3]);

    state.startTagMerge(focus);
    expect(state.tagMergeTargets.map((tag) => tag.id)).toEqual([6]);
  });
});

describe("LibraryPanelState panel exclusion", () => {
  it("closes the file panel when a book action starts", () => {
    const { state } = make();
    state.startFileRemove(file);

    state.startBookRename(alpha);
    expect(state.removeFileTarget).toBeNull();
    expect(state.bookActions.renameTarget).toEqual(alpha);

    state.startFileRemove(file);
    state.startBookMerge(beta);
    expect(state.removeFileTarget).toBeNull();
    expect(state.bookActions.mergeSourceId).toBe(2);

    state.startFileRemove(file);
    state.startBookDelete(gamma);
    expect(state.removeFileTarget).toBeNull();
    expect(state.bookDeleteTarget).toEqual(gamma);
  });

  it("closes the file panel when a tag action starts", () => {
    const { state } = make();
    state.startFileRemove(file);

    state.startTagRename(focus);
    expect(state.removeFileTarget).toBeNull();
    expect(state.tagActions.renameTarget).toEqual(focus);

    state.startFileRemove(file);
    state.startTagMerge(later);
    expect(state.removeFileTarget).toBeNull();
    expect(state.tagActions.mergeSourceId).toBe(6);

    state.startFileRemove(file);
    state.startTagDelete(focus);
    expect(state.removeFileTarget).toBeNull();
    expect(state.tagDeleteTarget).toEqual(focus);
  });

  it("cancels the book and tag panels when a file removal starts", () => {
    const { state } = make();
    state.startBookRename(alpha);
    state.startTagDelete(later);

    state.startFileRemove(file);

    expect(state.bookActions.renameTarget).toBeNull();
    expect(state.tagActions.deleteTarget).toBeNull();
    expect(state.removeFileTarget).toEqual(file);
  });
});

describe("LibraryPanelState file removal", () => {
  it("ignores confirmation without a target", async () => {
    const { state, onRemoveFile } = make();

    await state.confirmRemoveFile();

    expect(onRemoveFile).not.toHaveBeenCalled();
  });

  it("clears the target when the removal succeeds", async () => {
    const { state, onRemoveFile } = make();
    state.startFileRemove(file);

    await state.confirmRemoveFile();

    expect(onRemoveFile).toHaveBeenCalledWith(file);
    expect(state.removeFileTarget).toBeNull();
    expect(state.fileBusy).toBe(false);
  });

  it("keeps the target when the removal fails and ignores a second click", async () => {
    const pending = deferred<boolean>();
    const onRemoveFile = vi.fn(() => pending.promise);
    const { state } = make({ onRemoveFile });
    state.startFileRemove(file);

    const first = state.confirmRemoveFile();
    expect(state.fileBusy).toBe(true);
    expect(state.working).toBe(true);
    await state.confirmRemoveFile();
    expect(onRemoveFile).toHaveBeenCalledTimes(1);

    pending.resolve(false);
    await first;

    expect(state.fileBusy).toBe(false);
    expect(state.removeFileTarget).toEqual(file);
  });

  it("counts the busy flag and row activity in working", async () => {
    const pending = deferred<RenameBookResult | null>();
    const onRename = vi.fn(() => pending.promise);
    const { state, setBusy } = make({ onRename });
    expect(state.working).toBe(false);

    setBusy(true);
    expect(state.working).toBe(true);
    setBusy(false);
    expect(state.working).toBe(false);

    state.startBookRename(alpha);
    const saving = state.bookActions.saveRename();
    expect(state.working).toBe(true);
    pending.resolve({ status: "renamed" });
    await saving;
    expect(state.working).toBe(false);
  });
});

describe("LibraryPanelState date formatting", () => {
  it("formats timestamps with the active locale", () => {
    const { state, setLocale } = make();
    const instant = new Date(file.imported_at);

    const en = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });
    expect(state.formatDate(file.imported_at)).toBe(en.format(instant));

    setLocale("de");
    const de = new Intl.DateTimeFormat("de", { dateStyle: "medium", timeStyle: "short" });
    expect(state.formatDate(file.imported_at)).toBe(de.format(instant));
  });

  it("returns the raw value when the timestamp is invalid", () => {
    const { state } = make();

    expect(state.formatDate("not a date")).toBe("not a date");
  });
});
