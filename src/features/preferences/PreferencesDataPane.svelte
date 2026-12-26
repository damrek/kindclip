<script lang="ts">
  import { getContext } from "svelte";
  import PreferenceActionRow from "./PreferenceActionRow.svelte";
  import PreferenceSection from "./PreferenceSection.svelte";
  import PreferenceSwitchRow from "./PreferenceSwitchRow.svelte";
  import type { PreferencesPanelState } from "./state/preferencesPanel.svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";

  interface Props {
    state: PreferencesPanelState;
    backingUp: boolean;
    backupStatus: string | null;
    autoBackup: boolean;
    onAutoBackup: (enabled: boolean) => void;
    onBackup: () => void;
    onRestore: () => void;
  }

  let { state, backingUp, backupStatus, autoBackup, onAutoBackup, onBackup, onRestore }: Props =
    $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
</script>

{#if state.searching ? state.matchedPanels.has("data") : state.panel === "data"}
  <div
    class={state.searching
      ? "mt-8 border-t border-line-subtle pt-5 first:mt-0 first:border-t-0 first:pt-0"
      : ""}
  >
    {#if state.searching}
      <h3 class="text-[0.8125rem] font-semibold text-fg">{i18n.t("prefs.data")}</h3>
    {/if}

    {#if state.sectionMatches("data", "prefs.section.backups", [
      "prefs.autoBackup",
      "prefs.backup",
      "prefs.restore",
    ])}
      <PreferenceSection id="prefs-section-backups" label="prefs.section.backups" spacing="mt-3">
        <PreferenceSwitchRow
          icon="backup"
          title={i18n.t("prefs.autoBackup")}
          checked={autoBackup}
          onchange={onAutoBackup}
          visible={state.rowMatches("data", "prefs.section.backups", "prefs.autoBackup")}
        />
        <PreferenceActionRow
          icon="backup"
          title={i18n.t("prefs.backup")}
          action={onBackup}
          disabled={backingUp}
          visible={state.rowMatches("data", "prefs.section.backups", "prefs.backup")}
        />
        <PreferenceActionRow
          icon="restore"
          title={i18n.t("prefs.restore")}
          action={onRestore}
          disabled={backingUp}
          visible={state.rowMatches("data", "prefs.section.backups", "prefs.restore")}
        />
        {#if backupStatus}
          <p class="px-3 py-2 text-[0.6875rem] text-fg-muted" role="status">
            {backupStatus}
          </p>
        {/if}
      </PreferenceSection>
    {/if}

    {#if state.sectionMatches("data", "prefs.section.storage", ["db.open"])}
      <PreferenceSection id="prefs-section-storage" label="prefs.section.storage">
        <PreferenceActionRow
          icon="database"
          title={i18n.t("db.open")}
          action={() => void state.revealDatabase()}
          disabled={state.revealing}
          visible={state.rowMatches("data", "prefs.section.storage", "db.open")}
        />
        {#if state.dbError}
          <p class="px-3 py-2 text-[0.6875rem] text-danger" role="alert">{state.dbError}</p>
        {/if}
      </PreferenceSection>
    {/if}

    {#if state.sectionMatches("data", "prefs.diagnostics", ["logs.open"])}
      <PreferenceSection id="prefs-section-diagnostics" label="prefs.diagnostics">
        <PreferenceActionRow
          icon="fileText"
          title={i18n.t("logs.open")}
          action={() => void state.openLogs()}
          disabled={false}
          visible={state.rowMatches("data", "prefs.diagnostics", "logs.open")}
        />
        <p class="px-3 py-2 text-[0.6875rem] text-fg-subtle">{i18n.t("logs.privacy")}</p>
        {#if state.logsError}
          <p class="px-3 py-2 text-[0.6875rem] text-danger" role="alert">{state.logsError}</p>
        {/if}
      </PreferenceSection>
    {/if}
  </div>
{/if}
