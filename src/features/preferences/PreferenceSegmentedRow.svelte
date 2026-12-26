<script lang="ts">
  import Icon from "../../shared/components/Icon.svelte";
  import type { RowIcon } from "./state/preferencesPanel.svelte";

  interface Props {
    icon: RowIcon;
    title: string;
    options: { value: string; label: string }[];
    value: string;
    onSelect: (next: string) => void;
    visible: boolean;
  }

  let { icon, title, options, value, onSelect, visible }: Props = $props();
</script>

{#if visible}
  <div class="flex items-center gap-3 px-3 py-2.5">
    <Icon name={icon} class="size-4 shrink-0 text-fg-subtle" />
    <p class="min-w-0 flex-1 text-[0.8125rem] text-fg">{title}</p>
    <div class="flex shrink-0 rounded-lg border border-line p-0.5" role="group" aria-label={title}>
      {#each options as option (option.value)}
        <button
          type="button"
          onclick={() => onSelect(option.value)}
          aria-pressed={value === option.value}
          class="rounded-md px-2 py-0.5 text-[0.75rem] font-medium transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent {value ===
          option.value
            ? 'bg-inverse text-inverse-fg'
            : 'text-fg-muted hover:bg-surface-hover'}"
        >
          {option.label}
        </button>
      {/each}
    </div>
  </div>
{/if}
