import { describe, expect, it, vi } from "vitest";
import { FilterFacets, type FilterFacetsDeps } from "./filterFacets.svelte";
import type { TagCount } from "../../../shared/db";
import type { AuthorGroup } from "../../../shared/library";
import type { ClippingKind } from "../../../shared/types";

function author(key: string, name: string | null = key, clippingCount = 1): AuthorGroup {
  return { key, name, books: [], clippingCount, bookCount: 0 };
}

function tag(id: number, name: string, clippingCount = 1): TagCount {
  return { id, name, clipping_count: clippingCount };
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => {};
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function make(overrides: Partial<FilterFacetsDeps> = {}) {
  let open = false;
  const setOpen = vi.fn((next: boolean): void => {
    open = next;
  });
  const panelFocus = vi.fn();
  const triggerFocus = vi.fn();
  const onToggleAuthor = vi.fn((_: string): void => {});
  const onToggleTag = vi.fn((_: number): void => {});
  const onClear = vi.fn((): void => {});
  const deps: FilterFacetsDeps = {
    authors: () => [],
    authorGroups: () => [],
    kinds: () => [],
    favoritesOnly: () => false,
    editedOnly: () => false,
    tagIds: () => [],
    tags: () => [],
    unknownAuthor: () => "Unknown author",
    isOpen: () => open,
    setOpen,
    trigger: () => ({ focus: triggerFocus }) as unknown as HTMLButtonElement,
    panel: () => ({ focus: panelFocus }) as unknown as HTMLElement,
    onToggleAuthor,
    onToggleTag,
    onClear,
    afterRender: async () => {},
    ...overrides,
  };
  return {
    facets: new FilterFacets(deps),
    setOpen,
    panelFocus,
    triggerFocus,
    onToggleAuthor,
    onToggleTag,
    onClear,
  };
}

describe("FilterFacets pinning", () => {
  it("pins an author once and notifies the parent on every toggle", () => {
    const { facets, onToggleAuthor } = make();

    facets.toggleAuthor("orwell");
    facets.toggleAuthor("orwell");

    expect(facets.pinnedAuthors).toEqual(["orwell"]);
    expect(onToggleAuthor.mock.calls).toEqual([["orwell"], ["orwell"]]);
  });

  it("pins tags by id once and notifies the parent on every toggle", () => {
    const { facets, onToggleTag } = make();

    facets.toggleTag(7);
    facets.toggleTag(7);

    expect(facets.pinnedTags).toEqual([7]);
    expect(onToggleTag.mock.calls).toEqual([[7], [7]]);
  });

  it("drops stale pins from the active pinned facets", () => {
    const { facets } = make({ authors: () => ["orwell"], tagIds: () => [2] });

    facets.pinnedAuthors = ["orwell", "gone"];
    facets.pinnedTags = [2, 9];

    expect(facets.activePinnedAuthors).toEqual(["orwell"]);
    expect(facets.activePinnedTags).toEqual([2]);
  });
});

describe("FilterFacets visibility", () => {
  const groups = [
    author("huxley", "Aldous Huxley"),
    author("dickens", "Charles Dickens"),
    author("orwell", "George Orwell"),
    author("clasicos", "Clásicos"),
    author("", null),
  ];

  it("places pinned authors first and keeps them when the query misses them", () => {
    const { facets } = make({ authorGroups: () => groups, authors: () => ["dickens"] });
    facets.pinnedAuthors = ["dickens"];

    expect(facets.visibleAuthors.map((group) => group.key)).toEqual([
      "dickens",
      "huxley",
      "orwell",
      "clasicos",
      "",
    ]);

    facets.authorQuery = "ORWELL";

    expect(facets.visibleAuthors.map((group) => group.key)).toEqual(["dickens", "orwell"]);
  });

  it("folds author accents and falls back to the unknown author label", () => {
    const { facets } = make({ authorGroups: () => groups });

    facets.authorQuery = "clasicos";
    expect(facets.visibleAuthors.map((group) => group.key)).toEqual(["clasicos"]);

    facets.authorQuery = "UNKNOWN AUTHOR";
    expect(facets.visibleAuthors.map((group) => group.key)).toEqual([""]);
  });

  it("orders pinned tags first, strips a leading hash and folds the query", () => {
    const tags = [tag(1, "clásicos"), tag(2, "Ciencia"), tag(3, "Historia")];
    const { facets } = make({ tags: () => tags, tagIds: () => [3] });
    facets.pinnedTags = [3];

    expect(facets.visibleTags.map((item) => item.id)).toEqual([3, 1, 2]);

    facets.tagQuery = "#CIENCIA";

    expect(facets.visibleTags.map((item) => item.id)).toEqual([3, 2]);
  });
});

describe("FilterFacets author pagination", () => {
  const groups = Array.from({ length: 7 }, (_, index) =>
    author(`author-${index}`, `Author ${index}`),
  );

  it("limits the collapsed list to five and reveals the rest when expanded", () => {
    const { facets } = make({ authorGroups: () => groups });

    expect(facets.authorLimit).toBe(5);
    expect(facets.hiddenAuthors).toBe(2);
    expect(facets.shownAuthors).toHaveLength(5);

    facets.authorsExpanded = true;

    expect(facets.shownAuthors).toHaveLength(7);
    expect(facets.hiddenAuthors).toBe(2);
  });

  it("raises the limit to fit every active pinned author", () => {
    const pinned = groups.slice(0, 6).map((group) => group.key);
    const { facets } = make({ authorGroups: () => groups, authors: () => pinned });
    facets.pinnedAuthors = pinned;

    expect(facets.authorLimit).toBe(6);
    expect(facets.hiddenAuthors).toBe(1);
    expect(facets.shownAuthors).toHaveLength(6);
  });

  it("shrinks the hidden count when the search narrows the list", () => {
    const { facets } = make({ authorGroups: () => groups });

    facets.authorQuery = "Author 1";

    expect(facets.visibleAuthors.map((group) => group.key)).toEqual(["author-1"]);
    expect(facets.hiddenAuthors).toBe(0);
    expect(facets.shownAuthors).toHaveLength(1);
  });
});

describe("FilterFacets open and close transitions", () => {
  it("seeds pins from active filters when opened and focuses the panel after the render", async () => {
    const render = deferred();
    const afterRender = vi.fn((): Promise<void> => render.promise);
    const { facets, panelFocus, triggerFocus } = make({
      authors: () => ["orwell"],
      authorGroups: () => [author("orwell"), author("huxley")],
      tagIds: () => [2],
      tags: () => [tag(1, "one"), tag(2, "two")],
      afterRender,
    });
    facets.authorQuery = "kept";
    facets.tagQuery = "kept-tag";
    facets.authorsExpanded = true;

    facets.syncOpen(true);

    expect(facets.pinnedAuthors).toEqual(["orwell"]);
    expect(facets.pinnedTags).toEqual([2]);
    expect(facets.authorsExpanded).toBe(false);
    expect(facets.authorQuery).toBe("kept");
    expect(facets.tagQuery).toBe("kept-tag");
    expect(panelFocus).not.toHaveBeenCalled();
    expect(triggerFocus).not.toHaveBeenCalled();

    render.resolve();
    await Promise.resolve();

    expect(panelFocus).toHaveBeenCalledOnce();
    expect(triggerFocus).not.toHaveBeenCalled();
  });

  it("resets queries, pins and expansion when closed and focuses the trigger", async () => {
    const { facets, panelFocus, triggerFocus } = make({
      authors: () => ["orwell"],
      authorGroups: () => [author("orwell")],
      tagIds: () => [1],
      tags: () => [tag(1, "one")],
    });
    facets.syncOpen(true);
    await Promise.resolve();
    facets.authorQuery = "orwell";
    facets.tagQuery = "#one";
    facets.authorsExpanded = true;

    facets.syncOpen(false);
    expect(facets.authorQuery).toBe("");
    expect(facets.tagQuery).toBe("");
    expect(facets.pinnedAuthors).toEqual([]);
    expect(facets.pinnedTags).toEqual([]);
    expect(facets.authorsExpanded).toBe(false);
    expect(triggerFocus).not.toHaveBeenCalled();

    await Promise.resolve();

    expect(triggerFocus).toHaveBeenCalledOnce();
    expect(panelFocus).toHaveBeenCalledOnce();
  });

  it("ignores a repeated open state", async () => {
    const { facets, panelFocus, triggerFocus } = make({
      authors: () => ["orwell"],
      authorGroups: () => [author("orwell")],
    });
    facets.syncOpen(true);
    await Promise.resolve();
    facets.pinnedAuthors = [];

    facets.syncOpen(true);
    await Promise.resolve();

    expect(facets.pinnedAuthors).toEqual([]);
    expect(panelFocus).toHaveBeenCalledOnce();
    expect(triggerFocus).not.toHaveBeenCalled();
  });

  it("toggles through the controlled setter and clears before closing", () => {
    const { facets, setOpen, onClear } = make();

    facets.toggleMenu();
    expect(setOpen).toHaveBeenLastCalledWith(true);
    facets.toggleMenu();
    expect(setOpen).toHaveBeenLastCalledWith(false);
    facets.close();
    expect(setOpen).toHaveBeenLastCalledWith(false);
    facets.clear();

    expect(onClear).toHaveBeenCalledOnce();
    expect(setOpen).toHaveBeenLastCalledWith(false);
  });
});

describe("FilterFacets active count", () => {
  it("counts every selected filter across the facets", () => {
    const { facets } = make({
      authors: () => ["a", "b"],
      kinds: () => ["highlight", "note"] as ClippingKind[],
      favoritesOnly: () => true,
      editedOnly: () => false,
      tagIds: () => [1, 2, 3],
    });

    expect(facets.activeCount).toBe(8);
  });

  it("starts at zero", () => {
    const { facets } = make();
    expect(facets.activeCount).toBe(0);
  });
});
