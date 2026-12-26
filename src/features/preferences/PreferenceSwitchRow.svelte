<script lang="ts">
  import Icon from "../../shared/components/Icon.svelte";
  import Switch from "../../shared/components/Switch.svelte";
  import type { RowIcon } from "./state/preferencesPanel.svelte";

  interface Props {
    icon: RowIcon;
    title: string;
    checked: boolean;
    onchange: (next: boolean) => void;
    visible: boolean;
  }

  let { icon, title, checked, onchange, visible }: Props = $props();
</script>

{#if visible}
  <Switch
    {checked}
    label={title}
    {onchange}
    class="flex cursor-pointer items-center gap-3 px-3 py-2.5"
  >
    <Icon name={icon} class="size-4 shrink-0 text-fg-subtle" />
    <span class="min-w-0 flex-1 text-[0.8125rem] text-fg">{title}</span>
  </Switch>
{/if}
