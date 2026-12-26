<script lang="ts">
  import { getContext } from "svelte";
  import { I18N_CONTEXT_KEY, type I18nContext } from "../../shared/i18n";
  import { foldText } from "../../shared/library";
  import { commandKeyLabel, isMacPlatform } from "../../shared/shortcuts";

  interface Props {
    filter?: string;
  }

  const { filter = "" }: Props = $props();
  const i18n = getContext<I18nContext>(I18N_CONTEXT_KEY);
  const mod = commandKeyLabel(isMacPlatform(navigator.userAgent));

  interface Row {
    combos: string[][];
    label: string;
  }

  interface Group {
    title: string;
    rows: Row[];
  }

  const groups = $derived<Group[]>([
    {
      title: i18n.t("shortcuts.group.search"),
      rows: [
        { combos: [[mod, "P"]], label: i18n.t("shortcuts.commandPalette") },
        { combos: [["/"], [mod, "K"], [mod, "F"]], label: i18n.t("shortcuts.focusSearch") },
        { combos: [["Esc"]], label: i18n.t("shortcuts.clearSearch") },
      ],
    },
    {
      title: i18n.t("shortcuts.group.dialogs"),
      rows: [
        { combos: [["Esc"]], label: i18n.t("shortcuts.closeDialog") },
        { combos: [["?"]], label: i18n.t("shortcuts.help") },
      ],
    },
    {
      title: i18n.t("shortcuts.group.navigation"),
      rows: [
        { combos: [["j"], ["↓"]], label: i18n.t("shortcuts.nextClipping") },
        { combos: [["k"], ["↑"]], label: i18n.t("shortcuts.prevClipping") },
        { combos: [["Enter"], ["o"]], label: i18n.t("shortcuts.openClipping") },
        { combos: [["n"], ["PgDn"]], label: i18n.t("shortcuts.nextPage") },
        { combos: [["p"], ["PgUp"]], label: i18n.t("shortcuts.prevPage") },
        { combos: [["s"]], label: i18n.t("shortcuts.sidebar") },
        { combos: [["f"]], label: i18n.t("shortcuts.filters") },
      ],
    },
    {
      title: i18n.t("shortcuts.group.actions"),
      rows: [
        { combos: [["*"]], label: i18n.t("shortcuts.favorite") },
        { combos: [["c"]], label: i18n.t("shortcuts.copy") },
        { combos: [["q"]], label: i18n.t("shortcuts.copyQuote") },
        { combos: [[mod, ","]], label: i18n.t("shortcuts.preferences") },
      ],
    },
  ]);

  const needle = $derived(foldText(filter.trim()));
  const visibleGroups = $derived.by(() => {
    if (needle === "") {
      return groups;
    }
    return groups
      .map((group) => {
        const titleMatches = foldText(group.title).includes(needle);
        return {
          ...group,
          rows: group.rows.filter(
            (row) => titleMatches || foldText(row.label).includes(needle),
          ),
        };
      })
      .filter((group) => group.rows.length > 0);
  });
</script>

<div class="divide-y divide-line-subtle">
  {#each visibleGroups as group (group.title)}
    <div class="px-3 py-2.5">
      <p class="text-[0.6875rem] font-medium text-fg-muted">{group.title}</p>
      <dl class="mt-1.5 space-y-1">
        {#each group.rows as row (row.label)}
          <div class="flex items-center justify-between gap-4">
            <dt class="min-w-0 truncate text-[0.8125rem] text-fg">{row.label}</dt>
            <dd class="flex shrink-0 items-center gap-1">
              {#each row.combos as combo, index (index)}
                {#if index > 0}
                  <span class="px-0.5 text-[0.6875rem] text-fg-subtle">/</span>
                {/if}
                <span class="flex items-center gap-1">
                  {#each combo as key (key)}
                    <kbd
                      class="rounded-[5px] border border-line bg-surface-inset px-1.5 py-0.5 font-sans text-[0.6875rem] font-medium text-fg-muted"
                    >
                      {key}
                    </kbd>
                  {/each}
                </span>
              {/each}
            </dd>
          </div>
        {/each}
      </dl>
    </div>
  {/each}
</div>
