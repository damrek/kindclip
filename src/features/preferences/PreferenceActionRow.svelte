<script lang="ts">
  import Icon from "../../shared/components/Icon.svelte";
  import type { RowIcon } from "./state/preferencesPanel.svelte";

  interface Props {
    icon: RowIcon;
    title: string;
    action: () => void;
    disabled: boolean;
    visible: boolean;
  }

  let { icon, title, action, disabled, visible }: Props = $props();
</script>

{#if visible}
  <button
    type="button"
    onclick={action}
    {disabled}
    class="flex w-full items-center gap-3 px-3 py-2.5 text-left transition hover:bg-surface-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset disabled:opacity-40"
  >
    <Icon name={icon} class="size-4 shrink-0 text-fg-subtle" />
    <span class="min-w-0 flex-1 truncate text-[0.8125rem] text-fg">{title}</span>
    <Icon name="chevron" class="size-4 shrink-0 text-fg-subtle" />
  </button>
{/if}
