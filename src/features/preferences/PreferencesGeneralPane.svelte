<script lang="ts">
  import { getContext } from "svelte";
  import PreferenceSection from "./PreferenceSection.svelte";
  import PreferenceSelectRow from "./PreferenceSelectRow.svelte";
  import PreferenceSwitchRow from "./PreferenceSwitchRow.svelte";
  import type { PreferencesPanelState } from "./state/preferencesPanel.svelte";
  import { I18N_CONTEXT_KEY, LOCALES, LOCALE_NAMES, type I18nContext, type Locale } from "../../shared/i18n";

  interface Props {
    state: PreferencesPanelState;
    locale: Locale;
    closeToTray: boolean;
    autostart: boolean;
    onLocale: (locale: Locale) => void;
    onCloseToTray: (enabled: boolean) => void;
    onAutostart: (enabled: boolean) => void;
  }

  let {
    state,
    locale,
    closeToTray,
    autostart,
    onLocale,
    onCloseToTray,
    onAutostart,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
  const localeOptions = $derived(
    LOCALES.map((code) => ({ value: code, label: LOCALE_NAMES[code] })),
  );
</script>

{#if state.searching ? state.matchedPanels.has("general") : state.panel === "general"}
  <div
    class={state.searching
      ? "mt-8 border-t border-line-subtle pt-5 first:mt-0 first:border-t-0 first:pt-0"
      : ""}
  >
    {#if state.searching}
      <h3 class="text-[0.8125rem] font-semibold text-fg">{i18n.t("prefs.general")}</h3>
    {/if}

    {#if state.sectionMatches("general", "prefs.section.app", ["lang.label"])}
      <PreferenceSection id="prefs-section-app" label="prefs.section.app" spacing="mt-3">
        <PreferenceSelectRow
          icon="globe"
          title={i18n.t("lang.label")}
          options={localeOptions}
          value={locale}
          onSelect={(next) => onLocale(next as Locale)}
          visible={state.rowMatches("general", "prefs.section.app", "lang.label")}
        />
      </PreferenceSection>
    {/if}

    {#if state.sectionMatches("general", "prefs.behavior", [
      "prefs.closeToTray",
      "prefs.autostart",
    ])}
      <PreferenceSection id="prefs-section-behavior" label="prefs.behavior">
        <PreferenceSwitchRow
          icon="inbox"
          title={i18n.t("prefs.closeToTray")}
          checked={closeToTray}
          onchange={onCloseToTray}
          visible={state.rowMatches("general", "prefs.behavior", "prefs.closeToTray")}
        />
        <PreferenceSwitchRow
          icon="power"
          title={i18n.t("prefs.autostart")}
          checked={autostart}
          onchange={onAutostart}
          visible={state.rowMatches("general", "prefs.behavior", "prefs.autostart")}
        />
        <p class="px-3 py-2 text-[0.6875rem] text-fg-subtle">
          {i18n.t("prefs.remindersHint")}
        </p>
      </PreferenceSection>
    {/if}
  </div>
{/if}
