<script lang="ts">
  import type { UpdatePanel } from "../features/updates/state/updates.svelte";

  const { panel }: { panel: UpdatePanel } = $props();
</script>

<button
  type="button"
  title={panel.available ? `Version ${panel.version} is available.` : "Check for updates"}
>
  version
  {#if panel.available}
    <span data-testid="update-dot" aria-hidden="true"></span>
  {/if}
</button>
