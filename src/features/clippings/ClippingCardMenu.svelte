<script lang="ts">
  import { getContext } from "svelte";
  import type { CardState } from "./state/card.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";
  import { formatReminderAt } from "../../shared/reminders";
  import type { ClippingRow } from "../../shared/types";
  import Icon from "../../shared/components/Icon.svelte";

  interface Props {
    card: CardState;
    clipping: ClippingRow;
    copied: boolean;
    quoted: boolean;
    reminderAt: string | null;
    onCopy: (id: number) => void;
    onCopyQuote: (id: number) => void;
    onRemind: (id: number) => void;
    onRequestReset: (id: number) => void;
  }

  const {
    card,
    clipping,
    copied,
    quoted,
    reminderAt,
    onCopy,
    onCopyQuote,
    onRemind,
    onRequestReset,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
  const reminderLabel = $derived(
    reminderAt
      ? i18n.t("card.reminderAt", { date: formatReminderAt(reminderAt, i18n.locale) })
      : i18n.t("card.remind"),
  );
</script>

<div class="relative">
  <button
    bind:this={card.overflowTrigger}
    type="button"
    onclick={() => card.toggleOverflow()}
    onfocusout={(event) => card.onOverflowFocusout(event)}
    onkeydown={(event) => card.onOverflowKeydown(event)}
    aria-label={i18n.t("card.more")}
    aria-expanded={card.overflowOpen}
    aria-haspopup="menu"
    title={i18n.t("card.more")}
    class="grid size-[var(--control-size)] place-items-center rounded-control text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 ring-offset-surface"
  >
    <span class="text-lg leading-none" aria-hidden="true">···</span>
  </button>
  {#if card.overflowOpen}
    <div
      bind:this={card.overflowWrap}
      role="menu"
      aria-label={i18n.t("card.more")}
      tabindex="-1"
      onfocusout={(event) => card.onOverflowFocusout(event)}
      onkeydown={(event) => card.onOverflowKeydown(event)}
      style={card.menuStyle}
      class="fixed z-50 w-56 rounded-xl border border-line bg-surface-raised p-1 shadow-lg"
    >
      <button
        type="button"
        role="menuitem"
        onclick={() => card.runOverflow(() => card.toggleTagForm())}
        aria-label={i18n.t("card.addTag")}
        title={i18n.t("card.addTag")}
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Icon name="plus" class="h-4 w-4 text-fg-muted" />
        <span>{i18n.t("card.addTag")}</span>
      </button>
      {#if card.displayContent}
        <button
          type="button"
          role="menuitem"
          onclick={() => card.runOverflow(() => onCopy(clipping.id))}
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
          onclick={() => card.runOverflow(() => onCopyQuote(clipping.id))}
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
        onclick={() => card.runOverflow(() => onRemind(clipping.id))}
        aria-label={reminderLabel}
        title={reminderLabel}
        class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <Icon
          name="bell"
          filled={reminderAt !== null}
          class="h-4 w-4 {reminderAt ? 'text-accent' : 'text-fg-muted'}"
        />
        <span>{reminderLabel}</span>
      </button>
      {#if card.canEdit}
        <button
          type="button"
          role="menuitem"
          onclick={() => card.runOverflow(() => card.startEditing())}
          aria-label={i18n.t("card.edit")}
          title={i18n.t("card.edit")}
          class="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-fg transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <Icon name="edit" class="h-4 w-4 text-fg-muted" />
          <span>{i18n.t("card.edit")}</span>
        </button>
      {/if}
      {#if card.edited}
        <button
          type="button"
          role="menuitem"
          onclick={() => card.runOverflow(() => onRequestReset(clipping.id))}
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
