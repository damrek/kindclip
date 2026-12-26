<script lang="ts">
  import { getContext } from "svelte";
  import PreferenceSection from "./PreferenceSection.svelte";
  import ShortcutList from "./ShortcutList.svelte";
  import type { PreferencesPanelState } from "./state/preferencesPanel.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    state: PreferencesPanelState;
  }

  let { state }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

{#if state.searching ? state.matchedPanels.has("shortcuts") : state.panel === "shortcuts"}
  <div
    class={state.searching
      ? "mt-8 border-t border-line-subtle pt-5 first:mt-0 first:border-t-0 first:pt-0"
      : ""}
  >
    {#if state.searching}
      <h3 class="text-[0.8125rem] font-semibold text-fg">{i18n.t("prefs.shortcuts")}</h3>
    {/if}

    <PreferenceSection id="prefs-shortcuts" label="shortcuts.title" spacing="mt-3">
      <ShortcutList filter={state.shortcutFilter} />
      <p class="px-3 py-2 text-[0.6875rem] text-fg-subtle">{i18n.t("shortcuts.hint")}</p>
    </PreferenceSection>
  </div>
{/if}
