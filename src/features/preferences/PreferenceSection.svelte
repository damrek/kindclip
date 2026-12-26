<script lang="ts">
  import { getContext, type Snippet } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext, type I18nKey } from "../../shared/i18n";

  interface Props {
    id: string;
    label: I18nKey;
    spacing?: string;
    children: Snippet;
  }

  let { id, label, spacing = "mt-5", children }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
  const CARD =
    "mt-1.5 divide-y divide-line-subtle overflow-hidden rounded-xl border border-line bg-surface-raised";
</script>

<section class={spacing} aria-labelledby={id}>
  <h3 id={id} class="text-[0.6875rem] font-medium text-fg-muted">{i18n.t(label)}</h3>
  <div class={CARD}>
    {@render children()}
  </div>
</section>
