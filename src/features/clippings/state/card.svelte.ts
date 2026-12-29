import { tagOverflow } from "../../../shared/library";
import { placeMenu, type MenuTrigger, type MenuViewport } from "../menuPlacement";
import type { ClippingRow, Tag } from "../../../shared/types";

export interface CardDom {
  rootFontSize: () => number;
  viewport: () => MenuViewport;
  activeElement: () => HTMLElement | null;
  contains: (wrap: HTMLElement | null, target: unknown) => boolean;
  watchViewport: (reposition: () => void) => () => void;
}

function browserDom(): CardDom {
  return {
    rootFontSize: () => {
      const px = parseFloat(getComputedStyle(document.documentElement).fontSize);
      return Number.isFinite(px) && px > 0 ? px : 16;
    },
    viewport: () => ({ width: window.innerWidth, height: window.innerHeight }),
    activeElement: () =>
      document.activeElement instanceof HTMLElement ? document.activeElement : null,
    contains: (wrap, target) =>
      wrap !== null && target instanceof Node && wrap.contains(target),
    watchViewport: (reposition) => {
      window.addEventListener("scroll", reposition, true);
      window.addEventListener("resize", reposition);
      return () => {
        window.removeEventListener("scroll", reposition, true);
        window.removeEventListener("resize", reposition);
      };
    },
  };
}

export interface CardStateDeps {
  clipping: () => ClippingRow;
  allTags: () => Tag[];
  onEdit: (id: number, content: string) => Promise<boolean>;
  onAddTag: (id: number, name: string) => Promise<boolean>;
  dom?: CardDom;
}

export class CardState {
  editing = $state(false);
  draft = $state("");
  saving = $state(false);
  tagsExpanded = $state(false);
  tagFormOpen = $state(false);
  tagDraft = $state("");
  tagSaving = $state(false);
  tagInput = $state<HTMLInputElement | null>(null);
  overflowOpen = $state(false);
  overflowWrap = $state<HTMLDivElement | null>(null);
  overflowTrigger = $state<HTMLButtonElement | null>(null);
  menuStyle = $state("");
  #deps!: CardStateDeps;
  #dom: CardDom;

  constructor(deps: CardStateDeps) {
    this.#deps = deps;
    this.#dom = deps.dom ?? browserDom();
  }

  edited = $derived(this.#deps.clipping().content_edited !== null);
  displayContent = $derived(
    this.#deps.clipping().content_edited ?? this.#deps.clipping().content,
  );
  canEdit = $derived(this.#deps.clipping().kind === "note");
  chips = $derived(tagOverflow(this.#deps.clipping().tags));
  visibleTags = $derived(
    this.tagsExpanded ? this.#deps.clipping().tags : this.chips.visible,
  );
  tagDraftTrimmed = $derived(this.tagDraft.trim());
  suggestions = $derived(
    this.tagDraftTrimmed === ""
      ? []
      : this.#deps
          .allTags()
          .filter(
            (tag) =>
              !this.#deps
                .clipping()
                .tags.some((own) => own.name.toLowerCase() === tag.name.toLowerCase()),
          )
          .filter((tag) =>
            tag.name.toLowerCase().includes(this.tagDraftTrimmed.toLowerCase()),
          )
          .slice(0, 6),
  );

  mount(): void {
    $effect(() => {
      this.focusTagInput();
    });
    $effect(() => {
      return this.watchOverflow();
    });
  }

  focusTagInput(): void {
    if (this.tagFormOpen) {
      this.tagInput?.focus();
    }
  }

  watchOverflow(): (() => void) | undefined {
    if (!this.overflowOpen) return;
    return this.#dom.watchViewport(() => this.reposition());
  }

  toggleTagForm(): void {
    this.tagFormOpen = !this.tagFormOpen;
    if (!this.tagFormOpen) {
      this.tagDraft = "";
    }
  }

  async submitTag(name: string): Promise<void> {
    const clean = name.trim();
    if (clean === "" || this.tagSaving) {
      return;
    }
    this.tagSaving = true;
    try {
      if (await this.#deps.onAddTag(this.#deps.clipping().id, clean)) {
        this.tagDraft = "";
        this.tagFormOpen = false;
      }
    } finally {
      this.tagSaving = false;
    }
  }

  onTagKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.tagFormOpen = false;
      this.tagDraft = "";
    }
  }

  startEditing(): void {
    this.draft = this.displayContent ?? "";
    this.editing = true;
  }

  cancelEditing(): void {
    this.editing = false;
  }

  async save(): Promise<void> {
    this.saving = true;
    try {
      if (await this.#deps.onEdit(this.#deps.clipping().id, this.draft)) {
        this.editing = false;
      }
    } finally {
      this.saving = false;
    }
  }

  positionMenu(rect: MenuTrigger): void {
    this.menuStyle = placeMenu(rect, this.#dom.viewport(), this.#dom.rootFontSize());
  }

  toggleOverflow(): void {
    if (this.overflowOpen) {
      this.overflowOpen = false;
      return;
    }
    const rect = this.overflowTrigger?.getBoundingClientRect();
    if (!rect) return;
    this.positionMenu(rect);
    this.overflowOpen = true;
  }

  reposition(): void {
    const rect = this.overflowTrigger?.getBoundingClientRect();
    if (rect) this.positionMenu(rect);
  }

  runOverflow(action: () => void): void {
    this.overflowOpen = false;
    action();
  }

  onOverflowKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape" && this.overflowOpen) {
      event.preventDefault();
      event.stopPropagation();
      this.overflowOpen = false;
      this.overflowTrigger?.focus();
      return;
    }
    if (!this.overflowOpen || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) {
      return;
    }
    const items = Array.from(
      this.overflowWrap?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const active = this.#dom.activeElement();
    const current =
      active !== null && items.includes(active) ? items.indexOf(active) : -1;
    const step = event.key === "ArrowDown" ? 1 : -1;
    const next =
      current === -1
        ? step === 1
          ? 0
          : items.length - 1
        : (current + step + items.length) % items.length;
    items[next]?.focus();
  }

  onOverflowFocusout(event: FocusEvent): void {
    if (!this.overflowOpen) {
      return;
    }
    const next = event.relatedTarget;
    if (this.#dom.contains(this.overflowWrap, next)) {
      return;
    }
    this.overflowOpen = false;
  }
}
