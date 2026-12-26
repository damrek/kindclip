<script lang="ts">
  import { getContext } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

<div
  class="pointer-events-none fixed inset-0 z-40 flex items-center justify-center p-8"
  role="status"
>
  <div class="absolute inset-4 rounded-3xl border-2 border-dashed border-accent bg-surface/90"></div>
  <div class="relative text-center">
    <p class="text-lg font-medium">{i18n.t("drop.title")}</p>
    <p class="mt-1 text-sm text-fg-muted">{i18n.t("drop.body")}</p>
  </div>
</div>
