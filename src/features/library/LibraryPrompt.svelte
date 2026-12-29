<script lang="ts">
  import { getContext } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    tone: "accent" | "danger";
    message: string;
    confirmLabel: string;
    working: boolean;
    onCancel: () => void;
    onConfirm: () => void;
  }

  let { tone, message, confirmLabel, working, onCancel, onConfirm }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const box = $derived(
    tone === "accent"
      ? "mt-3 rounded-lg border border-accent/30 bg-accent-soft p-3"
      : "mt-3 rounded-lg border border-danger-border bg-danger-soft p-3",
  );
  const text = $derived(tone === "accent" ? "text-sm text-accent-text" : "text-sm text-danger");
  const cancelButton = $derived(
    tone === "accent"
      ? "rounded-full border border-accent/40 px-3 py-1 text-xs font-medium text-accent-text transition hover:bg-accent-soft-strong disabled:opacity-40"
      : "rounded-full border border-danger-border px-3 py-1 text-xs font-medium text-danger transition hover:bg-danger-soft disabled:opacity-40",
  );
  const confirmButton = $derived(
    tone === "accent"
      ? "rounded-full bg-accent px-3 py-1 text-xs font-medium text-inverse-fg transition hover:bg-accent-hover disabled:opacity-40"
      : "rounded-full bg-danger-solid px-3 py-1 text-xs font-medium text-inverse-fg transition hover:bg-danger-solid-hover disabled:opacity-40",
  );
</script>

<div class={box}>
  <p class={text}>{message}</p>
  <div class="mt-2 flex items-center justify-end gap-2">
    <button type="button" onclick={onCancel} disabled={working} class={cancelButton}>
      {i18n.t("library.cancel")}
    </button>
    <button type="button" onclick={onConfirm} disabled={working} class={confirmButton}>
      {confirmLabel}
    </button>
  </div>
</div>
