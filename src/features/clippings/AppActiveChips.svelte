<script lang="ts">
  import { getContext } from "svelte";
  import type { ActiveFilterChip } from "./state/viewModel";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    chips: ActiveFilterChip[];
  }

  let { chips }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

<div class="flex flex-wrap items-center gap-1.5 border-b border-line px-6 py-2">
  {#each chips as chip (chip.key)}
    <span
      class="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-xs font-medium text-fg-muted"
    >
      <span>{chip.label}</span>
      <button
        type="button"
        onclick={chip.remove}
        aria-label={i18n.t("filters.remove", { name: chip.label })}
        title={i18n.t("filters.remove", { name: chip.label })}
        class="-mr-0.5 rounded-full px-0.5 text-sm leading-none text-fg-subtle transition hover:text-fg"
      >
        ×
      </button>
    </span>
  {/each}
</div>
