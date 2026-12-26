<script lang="ts">
  import { getContext } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    importing: boolean;
    onImport: () => void;
  }

  let { importing, onImport }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

<main class="flex flex-1 items-center justify-center px-6">
  <div class="max-w-sm text-center">
    <div
      class="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-soft-strong text-2xl"
      aria-hidden="true"
    >
      &#10077;
    </div>
    <h2 class="text-base font-medium">{i18n.t("empty.title")}</h2>
    <p class="mt-1 text-sm text-fg-muted">
      {i18n.t("empty.body")}
    </p>
    <button
      type="button"
      onclick={onImport}
      disabled={importing}
      class="mt-4 rounded-full bg-inverse px-5 py-2 text-sm font-medium text-inverse-fg transition hover:bg-inverse/80 disabled:opacity-40"
    >
      {importing ? i18n.t("header.importing") : i18n.t("empty.cta")}
    </button>
  </div>
</main>
