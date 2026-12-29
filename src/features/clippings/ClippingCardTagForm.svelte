<script lang="ts">
  import { getContext } from "svelte";
  import type { CardState } from "./state/card.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    card: CardState;
  }

  const { card }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

{#if card.tagFormOpen}
  <form
    class="mt-2"
    onsubmit={(event) => {
      event.preventDefault();
      void card.submitTag(card.tagDraft);
    }}
  >
    <input
      bind:this={card.tagInput}
      bind:value={card.tagDraft}
      onkeydown={(event) => card.onTagKeydown(event)}
      placeholder={i18n.t("card.tagPlaceholder")}
      aria-label={i18n.t("card.tagPlaceholder")}
      disabled={card.tagSaving}
      class="w-full rounded-xl border border-accent/40 bg-accent-soft/40 px-3 py-1.5 text-sm text-fg outline-none placeholder:text-fg-subtle focus:border-accent disabled:opacity-60"
    />
    {#if card.suggestions.length > 0}
      <div class="mt-1.5 flex flex-wrap gap-1.5">
        {#each card.suggestions as suggestion (suggestion.id)}
          <button
            type="button"
            onclick={() => card.submitTag(suggestion.name)}
            disabled={card.tagSaving}
            class="rounded-full border border-line px-2 py-0.5 text-xs text-fg-muted transition hover:bg-surface-hover disabled:opacity-50"
          >
            #{suggestion.name}
          </button>
        {/each}
      </div>
    {/if}
  </form>
{/if}
