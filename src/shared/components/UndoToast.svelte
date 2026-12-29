<script lang="ts">
  import { getContext } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../i18n";
  import type { UndoPending } from "../state/undo.svelte";

  interface Props {
    pending: UndoPending | null;
    onUndo: () => void;
  }

  let { pending, onUndo }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const seconds = $derived(
    pending === null ? 0 : Math.max(1, Math.ceil(pending.remainingMs / 1000)),
  );
  const percent = $derived(
    pending === null || pending.durationMs <= 0
      ? 0
      : Math.round((pending.remainingMs / pending.durationMs) * 100),
  );
</script>

{#if pending}
  <div
    data-focus-trap-include
    class="fixed bottom-4 left-1/2 z-[60] flex w-full max-w-md -translate-x-1/2 flex-col gap-2 rounded-lg border border-line bg-surface-raised p-3 shadow-lg"
  >
    <div class="flex items-center gap-3">
      <p class="min-w-0 flex-1 text-sm text-fg" role="status" aria-live="polite">
        {pending.message}
      </p>
      <span class="shrink-0 text-xs text-fg-muted">
        {i18n.t("undo.seconds", { seconds })}
      </span>
      <button
        type="button"
        onclick={onUndo}
        class="shrink-0 rounded-full bg-inverse px-3 py-1 text-xs font-medium text-inverse-fg transition hover:opacity-80"
      >
        {i18n.t("undo.action")}
      </button>
    </div>
    <div
      role="progressbar"
      aria-label={i18n.t("undo.progress")}
      aria-valuemin="0"
      aria-valuemax="100"
      aria-valuenow={percent}
      aria-valuetext={i18n.t("undo.seconds", { seconds })}
      class="h-1 w-full overflow-hidden rounded-full bg-surface-active"
    >
      <div class="h-full rounded-full bg-accent" style={`width: ${percent}%`}></div>
    </div>
  </div>
{/if}
