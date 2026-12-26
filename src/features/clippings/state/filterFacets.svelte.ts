import { tick } from "svelte";
import { SvelteMap, SvelteSet } from "svelte/reactivity";
import type { TagCount } from "../../../shared/db";
import { foldText, type AuthorGroup } from "../../../shared/library";
import type { ClippingKind } from "../../../shared/types";

export interface FilterFacetsDeps {
  authors: () => string[];
  authorGroups: () => AuthorGroup[];
  kinds: () => ClippingKind[];
  favoritesOnly: () => boolean;
  editedOnly: () => boolean;
  tagIds: () => number[];
  tags: () => TagCount[];
  unknownAuthor: () => string;
  isOpen: () => boolean;
  setOpen: (next: boolean) => void;
  trigger: () => HTMLButtonElement | null;
  panel: () => HTMLElement | null;
  onToggleAuthor: (key: string) => void;
  onToggleTag: (id: number) => void;
  onClear: () => void;
  afterRender?: () => Promise<void>;
}

export class FilterFacets {
  authorQuery = $state("");
  tagQuery = $state("");
  pinnedAuthors = $state<string[]>([]);
  pinnedTags = $state<number[]>([]);
  authorsExpanded = $state(false);
  #wasOpen = false;
  #afterRender: () => Promise<void>;

  foldedAuthorNames = $derived.by(() =>
    new SvelteMap(
      this.deps.authorGroups().map((group) => [
        group.key,
        foldText(group.name ?? this.deps.unknownAuthor()),
      ]),
    ),
  );
  foldedTagNames = $derived.by(() =>
    new SvelteMap(this.deps.tags().map((tag) => [tag.id, foldText(tag.name)])),
  );
  authorNeedle = $derived(foldText(this.authorQuery.trim()));
  tagNeedle = $derived(foldText(this.tagQuery.replace(/^#/, "").trim()));
  activePinnedAuthors = $derived(
    this.pinnedAuthors.filter((key) => this.deps.authors().includes(key)),
  );
  activePinnedTags = $derived(this.pinnedTags.filter((id) => this.deps.tagIds().includes(id)));
  visibleAuthors = $derived.by(() => {
    const authorGroups = this.deps.authorGroups();
    const pinned = this.activePinnedAuthors.flatMap((key) =>
      authorGroups.filter((group) => group.key === key),
    );
    const seen = new SvelteSet(this.activePinnedAuthors);
    const rest = authorGroups.filter(
      (group) =>
        !seen.has(group.key) &&
        (this.authorNeedle === "" ||
          (this.foldedAuthorNames.get(group.key) ?? "").includes(this.authorNeedle)),
    );
    return [...pinned, ...rest];
  });
  visibleTags = $derived.by(() => {
    const tags = this.deps.tags();
    const pinned = this.activePinnedTags.flatMap((id) => tags.filter((tag) => tag.id === id));
    const seen = new SvelteSet(this.activePinnedTags);
    const rest = tags.filter(
      (tag) =>
        !seen.has(tag.id) &&
        (this.tagNeedle === "" || (this.foldedTagNames.get(tag.id) ?? "").includes(this.tagNeedle)),
    );
    return [...pinned, ...rest];
  });
  authorLimit = $derived(Math.max(5, this.activePinnedAuthors.length));
  hiddenAuthors = $derived(Math.max(0, this.visibleAuthors.length - this.authorLimit));
  shownAuthors = $derived(
    this.authorsExpanded ? this.visibleAuthors : this.visibleAuthors.slice(0, this.authorLimit),
  );
  activeCount = $derived.by(
    () =>
      this.deps.authors().length +
      this.deps.kinds().length +
      (this.deps.favoritesOnly() ? 1 : 0) +
      (this.deps.editedOnly() ? 1 : 0) +
      this.deps.tagIds().length,
  );

  constructor(private readonly deps: FilterFacetsDeps) {
    this.#afterRender = deps.afterRender ?? (() => tick());
  }

  mount(): void {
    $effect(() => {
      this.syncOpen(this.deps.isOpen());
    });
  }

  syncOpen(open: boolean): void {
    if (open === this.#wasOpen) return;
    this.#wasOpen = open;
    if (open) {
      const authors = this.deps.authors();
      this.pinnedAuthors = this.deps
        .authorGroups()
        .filter((group) => authors.includes(group.key))
        .map((group) => group.key);
      const tagIds = this.deps.tagIds();
      this.pinnedTags = this.deps
        .tags()
        .filter((tag) => tagIds.includes(tag.id))
        .map((tag) => tag.id);
      this.authorsExpanded = false;
    } else {
      this.authorQuery = "";
      this.tagQuery = "";
      this.pinnedAuthors = [];
      this.pinnedTags = [];
      this.authorsExpanded = false;
    }
    void this.#afterRender().then(() => {
      if (open) {
        this.deps.panel()?.focus();
      } else {
        this.deps.trigger()?.focus();
      }
    });
  }

  toggleMenu(): void {
    this.deps.setOpen(!this.deps.isOpen());
  }

  close(): void {
    this.deps.setOpen(false);
  }

  clear(): void {
    this.deps.onClear();
    this.close();
  }

  toggleAuthor(key: string): void {
    if (!this.pinnedAuthors.includes(key)) {
      this.pinnedAuthors = [...this.pinnedAuthors, key];
    }
    this.deps.onToggleAuthor(key);
  }

  toggleTag(id: number): void {
    if (!this.pinnedTags.includes(id)) {
      this.pinnedTags = [...this.pinnedTags, id];
    }
    this.deps.onToggleTag(id);
  }
}
