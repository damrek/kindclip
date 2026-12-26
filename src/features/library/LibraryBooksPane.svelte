<script lang="ts">
  import { getContext } from "svelte";
  import type { LibraryPanelState } from "./state/libraryPanel.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    state: LibraryPanelState;
  }

  let { state }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

{#if state.hasBooks && state.filteredBooks.length === 0}
  <p class="py-6 text-center text-sm text-fg-subtle">
    {i18n.t("library.emptyFilteredBooks")}
  </p>
{/if}
<ul class="space-y-1">
  {#each state.filteredBooks as book (book.id)}
    <li class="rounded-lg border border-line p-2.5">
      {#if state.bookActions.renameTarget?.id === book.id}
        <form
          class="flex flex-wrap items-end gap-2"
          onsubmit={(event) => {
            event.preventDefault();
            void state.bookActions.saveRename();
          }}
        >
          <label class="flex min-w-40 flex-1 flex-col gap-1 text-xs text-fg-muted">
            {i18n.t("library.bookTitle")}
            <input
              bind:value={state.bookActions.draft.title}
              required
              disabled={state.working}
              class="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-fg outline-none focus:border-line-strong"
            />
          </label>
          <label class="flex min-w-32 flex-1 flex-col gap-1 text-xs text-fg-muted">
            {i18n.t("library.bookAuthor")}
            <input
              bind:value={state.bookActions.draft.author}
              disabled={state.working}
              class="rounded-lg border border-line bg-surface px-2 py-1.5 text-sm text-fg outline-none focus:border-line-strong"
            />
          </label>
          <button
            type="submit"
            disabled={state.working}
            class="rounded-full bg-inverse px-3 py-1.5 text-xs font-medium text-inverse-fg transition hover:bg-inverse/80 disabled:opacity-40"
          >
            {i18n.t("library.save")}
          </button>
          <button
            type="button"
            onclick={() => state.bookActions.cancel()}
            disabled={state.working}
            class="rounded-full border border-line px-3 py-1.5 text-xs font-medium text-fg-muted transition hover:bg-surface-hover disabled:opacity-40"
          >
            {i18n.t("library.cancel")}
          </button>
        </form>
      {:else}
        <div class="flex items-center justify-between gap-3">
          <div class="min-w-0">
            <p class="truncate text-sm text-fg" title={book.title}>
              {book.title}
            </p>
            {#if book.author}
              <p class="truncate text-xs text-fg-muted" title={book.author}>
                {book.author}
              </p>
            {/if}
          </div>
          <div class="flex shrink-0 items-center gap-1">
            <span class="rounded-full bg-surface-hover px-2 py-0.5 text-xs text-fg-muted">
              {i18n.t("library.clippingCount", { count: book.clipping_count })}
            </span>
            <button
              type="button"
              onclick={() => state.startBookRename(book)}
              disabled={state.working}
              class="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-fg-muted transition hover:bg-surface-hover disabled:opacity-40"
            >
              {i18n.t("library.rename")}
            </button>
            <button
              type="button"
              onclick={() => state.startBookMerge(book)}
              disabled={state.working || !state.canMergeBooks}
              class="rounded-full border border-line px-2.5 py-1 text-xs font-medium text-fg-muted transition hover:bg-surface-hover disabled:opacity-40"
            >
              {i18n.t("library.merge")}
            </button>
            <button
              type="button"
              onclick={() => state.startBookDelete(book)}
              disabled={state.working}
              class="rounded-full border border-danger-border px-2.5 py-1 text-xs font-medium text-danger transition hover:bg-danger-soft disabled:opacity-40"
            >
              {i18n.t("library.delete")}
            </button>
          </div>
        </div>

        {#if state.bookActions.mergeSourceId === book.id}
          <div class="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2">
            <label class="flex items-center gap-2 text-xs text-fg-muted">
              {i18n.t("library.mergeTarget")}
              <select
                bind:value={state.bookActions.mergeTargetId}
                disabled={state.working}
                class="rounded-lg border border-line bg-surface px-2 py-1 text-xs text-fg outline-none"
              >
                <option value={null} disabled>—</option>
                {#each state.mergeTargets as target (target.id)}
                  <option value={target.id}>{target.title}</option>
                {/each}
              </select>
            </label>
            <button
              type="button"
              onclick={() => void state.bookActions.confirmMerge()}
              disabled={state.working || state.bookActions.mergeTargetId === null}
              class="rounded-full bg-inverse px-3 py-1 text-xs font-medium text-inverse-fg transition hover:bg-inverse/80 disabled:opacity-40"
            >
              {i18n.t("library.merge")}
            </button>
            <button
              type="button"
              onclick={() => state.bookActions.cancel()}
              disabled={state.working}
              class="rounded-full border border-line px-3 py-1 text-xs font-medium text-fg-muted transition hover:bg-surface-hover disabled:opacity-40"
            >
              {i18n.t("library.cancel")}
            </button>
          </div>
        {/if}
      {/if}
    </li>
  {/each}
</ul>
