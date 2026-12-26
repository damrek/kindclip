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
    <select
      {value}
      onchange={(event) => onSelect(event.currentTarget.value)}
      aria-label={title}
      class="h-7 w-40 shrink-0 cursor-pointer rounded-md border border-line bg-surface-inset px-2 text-[0.75rem] text-fg outline-none focus:border-line-strong focus-visible:ring-2 focus-visible:ring-accent"
    >
      {#each options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
  </div>
{/if}
