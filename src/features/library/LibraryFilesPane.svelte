<script lang="ts">
  import { getContext } from "svelte";
  import type { LibraryPanelState } from "./state/libraryPanel.svelte";
  import type { ImportedFile } from "../../shared/db";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    state: LibraryPanelState;
    files: ImportedFile[];
  }

  let { state, files }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

{#if files.length === 0}
  <p class="py-6 text-center text-sm text-fg-subtle">
    {i18n.t("library.emptyFiles")}
  </p>
{:else}
  <ul class="space-y-1">
    {#each files as file (file.id)}
      <li class="flex items-center justify-between gap-3 rounded-lg border border-line p-2.5">
        <div class="min-w-0">
          <p class="truncate text-sm text-fg" title={file.path}>
            {file.path}
          </p>
          <p class="text-xs text-fg-muted">
            {i18n.t("library.importedAt", { date: state.formatDate(file.imported_at) })} ·
            {i18n.t("library.clippingCount", { count: file.clipping_count })}
          </p>
        </div>
        <button
          type="button"
          onclick={() => state.startFileRemove(file)}
          disabled={state.working}
          class="shrink-0 rounded-full border border-danger-border px-2.5 py-1 text-xs font-medium text-danger transition hover:bg-danger-soft disabled:opacity-40"
        >
          {i18n.t("library.remove")}
        </button>
      </li>
    {/each}
  </ul>
{/if}
