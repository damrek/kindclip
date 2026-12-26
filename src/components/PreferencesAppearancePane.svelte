<script lang="ts">
  import { getContext } from "svelte";
  import PreferenceSection from "./PreferenceSection.svelte";
  import PreferenceSegmentedRow from "./PreferenceSegmentedRow.svelte";
  import PreferenceSelectRow from "./PreferenceSelectRow.svelte";
  import type { PreferencesPanelState } from "../lib/app/preferencesPanel.svelte";
  import { DENSITIES, type Density } from "../lib/density";
  import { FONT_FAMILIES, FONT_SCALES, type FontFamily, type FontScale } from "../lib/font";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../lib/i18n";
  import {
    DARK_PALETTES,
    DARK_PALETTE_NAMES,
    THEME_MODES,
    type DarkPalette,
    type ThemeMode,
  } from "../lib/theme";

  interface Props {
    state: PreferencesPanelState;
    theme: ThemeMode;
    palette: DarkPalette;
    font: FontScale;
    fontFamily: FontFamily;
    density: Density;
    onTheme: (choice: ThemeMode) => void;
    onPalette: (palette: DarkPalette) => void;
    onFont: (scale: FontScale) => void;
    onFontFamily: (family: FontFamily) => void;
    onDensity: (level: Density) => void;
  }

  let {
    state,
    theme,
    palette,
    font,
    fontFamily,
    density,
    onTheme,
    onPalette,
    onFont,
    onFontFamily,
    onDensity,
  }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);

  const themeOptions = $derived(
    THEME_MODES.map((mode) => ({ value: mode, label: i18n.t(`theme.${mode}`) })),
  );
  const fontOptions = $derived(
    FONT_SCALES.map((scale) => ({ value: scale, label: i18n.t(`font.${scale}`) })),
  );
  const fontFamilyOptions = $derived(
    FONT_FAMILIES.map((family) => ({ value: family, label: i18n.t(`fontFamily.${family}`) })),
  );
  const densityOptions = $derived(
    DENSITIES.map((level) => ({ value: level, label: i18n.t(`density.${level}`) })),
  );
</script>

{#if state.searching ? state.matchedPanels.has("appearance") : state.panel === "appearance"}
  <div
    class={state.searching
      ? "mt-8 border-t border-line-subtle pt-5 first:mt-0 first:border-t-0 first:pt-0"
      : ""}
  >
    {#if state.searching}
      <h3 class="text-[0.8125rem] font-semibold text-fg">{i18n.t("prefs.appearance")}</h3>
    {/if}

    {#if state.sectionMatches("appearance", "prefs.section.color", [
      "prefs.theme",
      "prefs.darkPalette",
    ])}
      <PreferenceSection id="prefs-section-theme" label="prefs.section.color" spacing="mt-3">
        <PreferenceSegmentedRow
          icon="sun"
          title={i18n.t("prefs.theme")}
          options={themeOptions}
          value={theme}
          onSelect={(next) => onTheme(next as ThemeMode)}
          visible={state.rowMatches("appearance", "prefs.section.color", "prefs.theme")}
        />
        {#if state.rowMatches("appearance", "prefs.section.color", "prefs.darkPalette")}
          <div class="px-3 py-3">
            <div class="flex items-baseline justify-between gap-2">
              <p class="text-[0.8125rem] text-fg">{i18n.t("prefs.darkPalette")}</p>
              <span class="text-[0.6875rem] text-fg-muted">{i18n.t("prefs.paletteHint")}</span>
            </div>
            <div
              class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
              role="group"
              aria-label={i18n.t("prefs.darkPalette")}
            >
              {#each DARK_PALETTES as option (option)}
                <button
                  type="button"
                  onclick={() => onPalette(option)}
                  aria-pressed={palette === option}
                  class="rounded-lg border p-1 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent {palette ===
                  option
                    ? 'border-accent ring-2 ring-accent/40'
                    : 'border-line hover:border-line-strong'}"
                >
                  <div
                    data-palette={option}
                    aria-hidden="true"
                    class="rounded-md bg-surface p-0.5"
                  >
                    <div class="flex items-center gap-1 rounded bg-surface-raised px-1.5 py-0.5">
                      <span class="h-2 w-2 shrink-0 rounded-full bg-accent"></span>
                      <span class="text-[0.625rem] font-medium leading-none text-fg">Aa</span>
                      <span class="text-[0.625rem] leading-none text-fg-muted">Aa</span>
                      <span class="ml-auto flex items-center gap-1">
                        <span class="h-1 w-1 rounded-full bg-danger"></span>
                        <span class="h-1 w-1 rounded-full bg-success"></span>
                      </span>
                    </div>
                  </div>
                  <span
                    class="mt-0.5 block truncate text-[0.6875rem] {palette === option
                      ? 'font-medium text-fg'
                      : 'text-fg-muted'}"
                  >
                    {DARK_PALETTE_NAMES[option]}
                  </span>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </PreferenceSection>
    {/if}

    {#if state.sectionMatches("appearance", "prefs.section.text", [
      "prefs.fontFamily",
      "prefs.font",
      "prefs.density",
    ])}
      <PreferenceSection id="prefs-section-text" label="prefs.section.text">
        <PreferenceSelectRow
          icon="type"
          title={i18n.t("prefs.fontFamily")}
          options={fontFamilyOptions}
          value={fontFamily}
          onSelect={(next) => onFontFamily(next as FontFamily)}
          visible={state.rowMatches("appearance", "prefs.section.text", "prefs.fontFamily")}
        />
        <PreferenceSelectRow
          icon="type"
          title={i18n.t("prefs.font")}
          options={fontOptions}
          value={font}
          onSelect={(next) => onFont(next as FontScale)}
          visible={state.rowMatches("appearance", "prefs.section.text", "prefs.font")}
        />
        <PreferenceSegmentedRow
          icon="list"
          title={i18n.t("prefs.density")}
          options={densityOptions}
          value={density}
          onSelect={(next) => onDensity(next as Density)}
          visible={state.rowMatches("appearance", "prefs.section.text", "prefs.density")}
        />
      </PreferenceSection>
    {/if}
  </div>
{/if}
