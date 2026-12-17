<script lang="ts">
  import { getContext } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../lib/i18n";
  import { selectOnInteraction } from "../lib/focus";
  import { formatAddedOn, referenceText } from "../lib/format";
  import { placeMenu } from "../lib/menuPlacement";
  import { formatReminderAt } from "../lib/reminders";
  import { tagOverflow } from "../lib/library";
  import type { ClippingKind, ClippingRow, Tag } from "../lib/types";
  import HighlightedText from "./HighlightedText.svelte";
  import Icon from "./Icon.svelte";

  interface Props {
    clipping: ClippingRow;
    allTags: Tag[];
    copied: boolean;
    quoted: boolean;
    /** Search query that produced the visible list, for highlight marks. */
    query: string;
    /** Pending reminder for this clipping (ISO UTC), or null. */
    reminderAt: string | null;
    /** Click or focus inside the card makes it the keyboard selection. */
    onSelect: (id: number) => void;
    onOpen: (id: number) => void;
    onToggleFavorite: (id: number) => void;
    onCopy: (id: number) => void;
    onCopyQuote: (id: number) => void;
    onEdit: (id: number, content: string) => Promise<boolean>;
    onRequestReset: (id: number) => void;
    onAddTag: (id: number, name: string) => Promise<boolean>;
    onRemoveTag: (id: number, tagId: number) => Promise<boolean>;
    onFilterByTag: (tagId: number) => void;
    onFilterByKind: (kind: ClippingKind) => void;
    onFilterEdited: () => void;
    onRemind: (id: number) => void;
  }

  const {
    clipping,
    allTags,
    copied,
    quoted,
    query,
    reminderAt,
    onSelect,
    onOpen,
    onToggleFavorite,
    onCopy,
    onCopyQuote,
    onEdit,
    onRequestReset,
    onAddTag,
    onRemoveTag,
    onFilterByTag,
    onFilterByKind,
    onFilterEdited,
    onRemind,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
  const reference = $derived(referenceText(i18n.t, clipping.page, clipping.location));
  const kindLabel = $derived(i18n.t(`kind.${clipping.kind}`));
  const addedOnLabel = $derived(
    formatAddedOn(clipping.added_on, clipping.added_on_raw, i18n.locale),
  );

  const edited = $derived(clipping.content_edited !== null);
  const editedOnLabel = $derived(
    clipping.edited_at === null ? "" : formatAddedOn(clipping.edited_at, "", i18n.locale),
  );
  const displayContent = $derived(clipping.content_edited ?? clipping.content);
  const canEdit = $derived(clipping.kind === "note");

  let editing = $state(false);
  let draft = $state("");
  let saving = $state(false);

  let tagsExpanded = $state(false);
  let tagFormOpen = $state(false);
  let tagDraft = $state("");
  let tagSaving = $state(false);
  let tagInput = $state<HTMLInputElement | null>(null);

  const chips = $derived(tagOverflow(clipping.tags));
  const visibleTags = $derived(tagsExpanded ? clipping.tags : chips.visible);
  const tagDraftTrimmed = $derived(tagDraft.trim());
  const suggestions = $derived(
    tagDraftTrimmed === ""
      ? []
      : allTags
          .filter(
            (tag) =>
              !clipping.tags.some(
                (own) => own.name.toLowerCase() === tag.name.toLowerCase(),
              ),
          )
          .filter((tag) => tag.name.toLowerCase().includes(tagDraftTrimmed.toLowerCase()))
          .slice(0, 6),
  );

  $effect(() => {
    if (tagFormOpen) {
      tagInput?.focus();
    }
  });

  function toggleTagForm(): void {
    tagFormOpen = !tagFormOpen;
    if (!tagFormOpen) {
      tagDraft = "";
    }
  }

  async function submitTag(name: string): Promise<void> {
    const clean = name.trim();
    if (clean === "" || tagSaving) {
      return;
    }
    tagSaving = true;
    try {
      if (await onAddTag(clipping.id, clean)) {
        tagDraft = "";
        tagFormOpen = false;
      }
    } finally {
      tagSaving = false;
    }
  }

  function onTagKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      tagFormOpen = false;
      tagDraft = "";
    }
  }

  function startEditing(): void {
    draft = displayContent ?? "";
    editing = true;
  }

  async function save(): Promise<void> {
    saving = true;
    try {
      if (await onEdit(clipping.id, draft)) {
        editing = false;
      }
    } finally {
      saving = false;
    }
  }

  let overflowOpen = $state(false);
  let overflowWrap = $state<HTMLDivElement | null>(null);
  let overflowTrigger = $state<HTMLButtonElement | null>(null);
  let menuStyle = $state("");

  function rootFontSize(): number {
    const px = parseFloat(getComputedStyle(document.documentElement).fontSize);
    return Number.isFinite(px) && px > 0 ? px : 16;
  }

  function positionMenu(rect: DOMRect): void {
    menuStyle = placeMenu(
      rect,
      { width: window.innerWidth, height: window.innerHeight },
      rootFontSize(),
    );
  }

  function toggleOverflow(): void {
    if (overflowOpen) {
      overflowOpen = false;
      return;
    }
    const rect = overflowTrigger?.getBoundingClientRect();
    if (!rect) return;
    positionMenu(rect);
    overflowOpen = true;
  }

  $effect(() => {
    if (!overflowOpen) return;
    const reposition = () => {
      const rect = overflowTrigger?.getBoundingClientRect();
      if (rect) positionMenu(rect);
    };
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  });

  function runOverflow(action: () => void): void {
    overflowOpen = false;
    action();
  }

  function onOverflowKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape" && overflowOpen) {
      event.preventDefault();
      event.stopPropagation();
      overflowOpen = false;
      overflowTrigger?.focus();
      return;
    }
    if (!overflowOpen || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) {
      return;
    }
    const items = Array.from(
      overflowWrap?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const active = document.activeElement;
    const current =
      active instanceof HTMLElement && items.includes(active) ? items.indexOf(active) : -1;
    const step = event.key === "ArrowDown" ? 1 : -1;
    const next =
      current === -1
        ? step === 1
          ? 0
          : items.length - 1
        : (current + step + items.length) % items.length;
    items[next]?.focus();
  }

  function onOverflowFocusout(event: FocusEvent): void {
    if (!overflowOpen) {
      return;
    }
    const next = event.relatedTarget;
    if (next instanceof Node && overflowWrap?.contains(next)) {
      return;
    }
    overflowOpen = false;
  }
</script>

<article
  data-clipping-id={clipping.id}
  tabindex="-1"
  use:selectOnInteraction={() => onSelect(clipping.id)}
  style="content-visibility: {overflowOpen ? 'visible' : 'auto'}"
  class="clipping-card group rounded-2xl border border-line bg-surface-raised p-[var(--card-padding)] transition-colors hover:border-line-strong"
>
  <div class="flex items-start gap-3">
    {#if editing}
      <textarea
        bind:value={draft}
        rows="4"
        class="min-w-0 flex-1 resize-y rounded-xl border border-accent bg-accent-soft/50 p-3 text-[15px] leading-relaxed text-fg outline-none focus:border-accent"
      ></textarea>
    {:else if displayContent}
      <blockquote
        class="min-w-0 flex-1 border-l-2 border-accent pl-4 text-[17px] leading-[1.6] font-medium text-fg"
      >
        <HighlightedText text={displayContent} {query} />
      </blockquote>
    {:else}
      <p class="min-w-0 flex-1 text-sm text-fg-subtle italic">
        {i18n.t("card.noText", { kind: kindLabel })}
      </p>
    {/if}

    <div class="-mr-1 -mt-1 flex shrink-0 items-center gap-1">
      <button
        type="button"
        onclick={() => onToggleFavorite(clipping.id)}
        aria-label={clipping.favorite ? i18n.t("card.unfav") : i18n.t("card.fav")}
        aria-pressed={clipping.favorite}
        title={clipping.favorite ? i18n.t("card.unfav") : i18n.t("card.fav")}
        class="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] transition-colors hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface {clipping.favorite
          ? 'text-accent hover:text-accent-hover'
          : 'text-fg-muted hover:text-fg'}"
      >
        <Icon name="star" filled={clipping.favorite} class="h-5 w-5" />
      </button>
      <button
        type="button"
        onclick={() => onOpen(clipping.id)}
        aria-label={i18n.t("reading.open")}
        title={i18n.t("reading.open")}
        class="grid h-[34px] w-[34px] place-items-center rounded-[10px] text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
      >
        <Icon name="bookOpen" class="h-[18px] w-[18px]" />
      </button>
      <div class="relative">
        <button
          bind:this={overflowTrigger}
          type="button"
          onclick={toggleOverflow}
          onfocusout={onOverflowFocusout}
          onkeydown={onOverflowKeydown}
          aria-label={i18n.t("card.more")}
          aria-expanded={overflowOpen}
          aria-haspopup="menu"
          title={i18n.t("card.more")}
          class="grid h-[34px] w-[34px] place-items-center rounded-[10px] text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
        >
          <span class="text-lg leading-none" aria-hidden="true">···</span>
        </button>
        {#if overflowOpen}
          <div
            bind:this={overflowWrap}
            role="menu"
            aria-label={i18n.t("card.more")}
            tabindex="-1"
            onfocusout={onOverflowFocusout}
            onkeydown={onOverflowKeydown}
            style={menuStyle}
            class="fixed z-50 w-56 rounded-xl border border-line bg-surface-raised p-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onclick={() => runOverflow(toggleTagForm)}
              aria-label={i18n.t("card.addTag")}
              title={i18n.t("card.addTag")}
              class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Icon name="plus" class="h-4 w-4 text-fg-muted" />
              <span>{i18n.t("card.addTag")}</span>
            </button>
            <!-- Content and quote copies stay separate actions in the overflow;
                 the flash state rides on the icon and title, not the label. -->
            {#if displayContent}
              <button
                type="button"
                role="menuitem"
                onclick={() => runOverflow(() => onCopy(clipping.id))}
                aria-label={i18n.t("card.copy")}
                title={copied ? i18n.t("card.copied") : i18n.t("card.copy")}
                class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Icon
                  name={copied ? "check" : "copy"}
                  class="h-4 w-4 {copied ? 'text-success' : 'text-fg-muted'}"
                />
                <span>{i18n.t("card.copy")}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onclick={() => runOverflow(() => onCopyQuote(clipping.id))}
                aria-label={i18n.t("card.copyQuote")}
                title={quoted ? i18n.t("card.quoteCopied") : i18n.t("card.copyQuote")}
                class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Icon
                  name={quoted ? "check" : "quote"}
                  class="h-4 w-4 {quoted ? 'text-success' : 'text-fg-muted'}"
                />
                <span>{i18n.t("card.copyQuote")}</span>
              </button>
            {/if}
            <button
              type="button"
              role="menuitem"
              onclick={() => runOverflow(() => onRemind(clipping.id))}
              aria-label={reminderAt
                ? i18n.t("card.reminderAt", { date: formatReminderAt(reminderAt, i18n.locale) })
                : i18n.t("card.remind")}
              title={reminderAt
                ? i18n.t("card.reminderAt", { date: formatReminderAt(reminderAt, i18n.locale) })
                : i18n.t("card.remind")}
              class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Icon
                name="bell"
                filled={reminderAt !== null}
                class="h-4 w-4 {reminderAt ? 'text-accent' : 'text-fg-muted'}"
              />
              <span>{reminderAt ? i18n.t("card.reminderAt", { date: formatReminderAt(reminderAt, i18n.locale) }) : i18n.t("card.remind")}</span>
            </button>
            {#if canEdit}
              <button
                type="button"
                role="menuitem"
                onclick={() => runOverflow(startEditing)}
                aria-label={i18n.t("card.edit")}
                title={i18n.t("card.edit")}
                class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Icon name="edit" class="h-4 w-4 text-fg-muted" />
                <span>{i18n.t("card.edit")}</span>
              </button>
            {/if}
            {#if edited}
              <button
                type="button"
                role="menuitem"
                onclick={() => runOverflow(() => onRequestReset(clipping.id))}
                aria-label={i18n.t("card.reset")}
                title={i18n.t("card.reset")}
                class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <Icon name="restore" class="h-4 w-4 text-fg-muted" />
                <span>{i18n.t("card.reset")}</span>
              </button>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  </div>

  {#if editing}
    <div class="mt-2 flex items-center gap-2">
      <button
        type="button"
        onclick={save}
        disabled={saving}
        class="rounded-full bg-inverse px-3.5 py-1.5 text-xs font-medium text-inverse-fg transition hover:opacity-80 disabled:opacity-50"
      >
        {i18n.t("card.save")}
      </button>
      <button
        type="button"
        onclick={() => (editing = false)}
        disabled={saving}
        class="rounded-full border border-line px-3.5 py-1.5 text-xs font-medium text-fg-muted transition hover:bg-surface-hover disabled:opacity-50"
      >
        {i18n.t("card.cancel")}
      </button>
    </div>
  {/if}

  <div class="mt-[var(--card-section-gap)] text-sm">
    <span class="block font-semibold text-fg"><HighlightedText text={clipping.title} {query} /></span>
    {#if clipping.author}
      <span class="block text-fg-muted"><HighlightedText text={clipping.author} {query} /></span>
    {/if}
  </div>

  <div class="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
    <button
      type="button"
      onclick={(event) => {
        event.stopPropagation();
        onFilterByKind(clipping.kind);
      }}
      aria-label={i18n.t("card.filterByKind", { kind: kindLabel })}
      title={i18n.t("card.filterByKind", { kind: kindLabel })}
      class="rounded-full bg-surface-hover px-2.5 py-0.5 font-medium text-fg-muted transition hover:bg-surface-active focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
    >
      {kindLabel}
    </button>
    <span class="text-fg-subtle">{addedOnLabel}</span>
    {#each visibleTags as tag (tag.id)}
      <span
        class="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent-text"
      >
        <button
          type="button"
          onclick={(event) => {
            event.stopPropagation();
            onFilterByTag(tag.id);
          }}
          aria-label={i18n.t("card.filterByTag", { name: tag.name })}
          title={i18n.t("card.filterByTag", { name: tag.name })}
          class="focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
        >
          <span>#{tag.name}</span>
        </button>
        <button
          type="button"
          onclick={(event) => {
            event.stopPropagation();
            onRemoveTag(clipping.id, tag.id);
          }}
          aria-label={i18n.t("card.removeTag", { name: tag.name })}
          title={i18n.t("card.removeTag", { name: tag.name })}
          class="-mr-0.5 grid h-4 w-4 place-items-center rounded-full text-accent-text transition hover:text-danger focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
        >
          <Icon name="close" class="h-3 w-3" />
        </button>
      </span>
    {/each}
    {#if copied || quoted}
      <span
        role={overflowOpen ? undefined : "status"}
        class="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-medium text-success"
      >
        <Icon name="check" class="h-3 w-3" />
        {copied ? i18n.t("card.copied") : i18n.t("card.quoteCopied")}
      </span>
    {/if}
    {#if chips.hidden > 0}
      <button
        type="button"
        onclick={() => (tagsExpanded = !tagsExpanded)}
        aria-expanded={tagsExpanded}
        aria-label={tagsExpanded
          ? i18n.t("card.showFewerTags")
          : i18n.t("card.showMoreTags", { count: chips.hidden })}
        title={tagsExpanded
          ? i18n.t("card.showFewerTags")
          : i18n.t("card.showMoreTags", { count: chips.hidden })}
        class="rounded-full border border-dashed border-line-strong px-2 py-0.5 font-medium text-fg-muted transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
      >
        {tagsExpanded ? "−" : `+${chips.hidden}`}
      </button>
    {/if}
  <span
    class="reveal-on-focus pointer-events-none inline-flex flex-wrap items-center gap-1.5 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100"
  >
    {#if edited && !editing}
      <button
        type="button"
        onclick={(event) => {
          event.stopPropagation();
          onFilterEdited();
        }}
        aria-label={i18n.t("card.filterEdited")}
        title={editedOnLabel === ""
          ? i18n.t("card.filterEdited")
          : `${i18n.t("card.filterEdited")} · ${editedOnLabel}`}
        class="rounded-full bg-accent-soft-strong px-2.5 py-0.5 font-medium text-accent-text transition hover:bg-accent/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
      >
        {i18n.t("card.edited")}
      </button>
    {/if}
    <button
      type="button"
        onclick={toggleTagForm}
        aria-label={i18n.t("card.addTag")}
        aria-expanded={tagFormOpen}
        title={i18n.t("card.addTag")}
        class="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface {tagFormOpen
          ? 'border-accent bg-accent-soft text-accent-text'
          : 'border-line-strong text-fg-muted hover:bg-surface-hover hover:text-fg'}"
      >
        <Icon name="plus" class="h-3 w-3" />
        {i18n.t("card.tagChip")}
      </button>
      {#if reference !== ""}
        <span class="text-fg-faint" aria-hidden="true">·</span>
        <span>{reference}</span>
      {/if}
    </span>
  </div>

  {#if tagFormOpen}
    <form
      class="mt-2"
      onsubmit={(event) => {
        event.preventDefault();
        void submitTag(tagDraft);
      }}
    >
      <input
        bind:this={tagInput}
        bind:value={tagDraft}
        onkeydown={onTagKeydown}
        placeholder={i18n.t("card.tagPlaceholder")}
        aria-label={i18n.t("card.tagPlaceholder")}
        disabled={tagSaving}
        class="w-full rounded-xl border border-accent/40 bg-accent-soft/40 px-3 py-1.5 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-accent disabled:opacity-60"
      />
      {#if suggestions.length > 0}
        <div class="mt-1.5 flex flex-wrap gap-1.5">
          {#each suggestions as suggestion (suggestion.id)}
            <button
              type="button"
              onclick={() => submitTag(suggestion.name)}
              disabled={tagSaving}
              class="rounded-full border border-line px-2 py-0.5 text-xs text-fg-muted transition hover:bg-surface-hover disabled:opacity-50"
            >
              #{suggestion.name}
            </button>
          {/each}
        </div>
      {/if}
    </form>
  {/if}

</article>

<style>
  .reveal-on-focus:focus-visible,
  .clipping-card:has(:focus-visible) .reveal-on-focus {
    opacity: 1;
    pointer-events: auto;
  }
</style>
