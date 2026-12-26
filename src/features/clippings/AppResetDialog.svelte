<script lang="ts">
  import { getContext } from "svelte";
  import Modal from "../../shared/components/Modal.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";
  import type { ClippingKind } from "../../shared/types";

  interface Props {
    content: string | null;
    kind: ClippingKind;
    onClose: () => void;
    onConfirm: () => Promise<void>;
  }

  let { content, kind, onClose, onConfirm }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

<Modal
  label={i18n.t("card.reset")}
  onClose={onClose}
  panel="w-full max-w-md rounded-2xl border border-line bg-surface-raised p-5"
>
  <p class="text-sm font-medium text-fg">
    {i18n.t("card.reset")}
  </p>
  <p class="mt-1 text-sm text-fg-muted">
    {i18n.t("card.resetConfirm")}
  </p>
  {#if content}
    <blockquote
      class="mt-3 max-h-48 overflow-y-auto border-l-2 border-accent pl-4 text-[15px] leading-relaxed text-fg"
    >
      {content}
    </blockquote>
  {:else}
    <p class="mt-3 text-sm text-fg-subtle italic">
      {i18n.t("card.noText", { kind: i18n.t(`kind.${kind}`) })}
    </p>
  {/if}
  <div class="mt-4 flex items-center justify-end gap-2">
    <button
      type="button"
      onclick={onClose}
      class="rounded-full border border-line px-3.5 py-1.5 text-xs font-medium text-fg-muted transition hover:bg-surface-hover"
    >
      {i18n.t("card.cancel")}
    </button>
    <button
      type="button"
      onclick={() => void onConfirm()}
      class="rounded-full bg-danger-solid px-3.5 py-1.5 text-xs font-medium text-inverse-fg transition hover:bg-danger-solid-hover"
    >
      {i18n.t("card.reset")}
    </button>
  </div>
</Modal>
