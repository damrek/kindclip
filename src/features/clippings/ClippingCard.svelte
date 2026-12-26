<script lang="ts">
  import { getContext } from "svelte";
  import { CardState } from "./state/card.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";
  import { selectOnInteraction } from "../../shared/focus";
  import { formatAddedOn, referenceText } from "../../shared/format";
  import type { ClippingKind, ClippingRow, Tag } from "../../shared/types";
  import ClippingCardMenu from "./ClippingCardMenu.svelte";
  import ClippingCardTagForm from "./ClippingCardTagForm.svelte";
  import HighlightedText from "../../shared/components/HighlightedText.svelte";
  import Icon from "../../shared/components/Icon.svelte";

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
  const editedOnLabel = $derived(
    clipping.edited_at === null ? "" : formatAddedOn(clipping.edited_at, "", i18n.locale),
  );
  const card = new CardState({
    clipping: () => clipping,
    allTags: () => allTags,
    onEdit: (id, content) => onEdit(id, content),
    onAddTag: (id, name) => onAddTag(id, name),
  });
  card.mount();
</script>

<article
  data-clipping-id={clipping.id}
  tabindex="-1"
  use:selectOnInteraction={() => onSelect(clipping.id)}
  style="content-visibility: {card.overflowOpen ? 'visible' : 'auto'}"
  class="clipping-card group rounded-2xl border border-line bg-surface-raised p-[var(--card-padding)] transition-colors hover:border-line-strong"
>
  <div class="flex items-start gap-3">
    {#if card.editing}
      <textarea
        bind:value={card.draft}
        rows="4"
        class="min-w-0 flex-1 resize-y rounded-xl border border-accent bg-accent-soft/50 p-3 text-[15px] leading-relaxed text-fg outline-none focus:border-accent"
      ></textarea>
    {:else if card.displayContent}
      <blockquote
        class="min-w-0 flex-1 border-l-2 border-accent pl-4 text-[17px] leading-[1.6] font-medium text-fg"
      >
        <HighlightedText text={card.displayContent} {query} />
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
      <ClippingCardMenu
        {card}
        {clipping}
        {copied}
        {quoted}
        {reminderAt}
        {onCopy}
        {onCopyQuote}
        {onRemind}
        {onRequestReset}
      />
    </div>
  </div>

  {#if card.editing}
    <div class="mt-2 flex items-center gap-2">
      <button
        type="button"
        onclick={() => void card.save()}
        disabled={card.saving}
        class="rounded-full bg-inverse px-3.5 py-1.5 text-xs font-medium text-inverse-fg transition hover:opacity-80 disabled:opacity-50"
      >
        {i18n.t("card.save")}
      </button>
      <button
        type="button"
        onclick={() => card.cancelEditing()}
        disabled={card.saving}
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
    {#each card.visibleTags as tag (tag.id)}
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
        role={card.overflowOpen ? undefined : "status"}
        class="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 font-medium text-success"
      >
        <Icon name="check" class="h-3 w-3" />
        {copied ? i18n.t("card.copied") : i18n.t("card.quoteCopied")}
      </span>
    {/if}
    {#if card.chips.hidden > 0}
      <button
        type="button"
        onclick={() => (card.tagsExpanded = !card.tagsExpanded)}
        aria-expanded={card.tagsExpanded}
        aria-label={card.tagsExpanded
          ? i18n.t("card.showFewerTags")
          : i18n.t("card.showMoreTags", { count: card.chips.hidden })}
        title={card.tagsExpanded
          ? i18n.t("card.showFewerTags")
          : i18n.t("card.showMoreTags", { count: card.chips.hidden })}
        class="rounded-full border border-dashed border-line-strong px-2 py-0.5 font-medium text-fg-muted transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
      >
        {card.tagsExpanded ? "−" : `+${card.chips.hidden}`}
      </button>
    {/if}
  <span
    class="reveal-on-focus pointer-events-none inline-flex flex-wrap items-center gap-1.5 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100"
  >
    {#if card.edited && !card.editing}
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
        onclick={() => card.toggleTagForm()}
        aria-label={i18n.t("card.addTag")}
        aria-expanded={card.tagFormOpen}
        title={i18n.t("card.addTag")}
        class="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface {card.tagFormOpen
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

  <ClippingCardTagForm {card} />

</article>

<style>
  .reveal-on-focus:focus-visible,
  .clipping-card:has(:focus-visible) .reveal-on-focus {
    opacity: 1;
    pointer-events: auto;
  }
</style>
