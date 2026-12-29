// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, setup } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY } from "../i18n";
import type { ReadingStats } from "../db";
import type { ClippingRow } from "../types";
import { a11yViolations } from "../../test/a11y";
import { installDomStubs, testI18n } from "../../test/component";
import CommandPalette from "../../features/shell/CommandPalette.svelte";
import ExportDialog from "../../features/transfer/ExportDialog.svelte";
import FilterMenu from "../../features/clippings/FilterMenu.svelte";
import PreferencesDialog from "../../features/preferences/PreferencesDialog.svelte";
import ReadingView from "../../features/reading/ReadingView.svelte";
import ReleaseNotes from "../../features/updates/ReleaseNotes.svelte";
import RemindersDialog from "../../features/reminders/RemindersDialog.svelte";
import RestoreDialog from "../../features/backup/RestoreDialog.svelte";
import StatsDialog from "../../features/stats/StatsDialog.svelte";

vi.mock("../db", () => ({
  getDb: vi.fn(async () => ({ select: async () => [], execute: async () => ({}) })),
  searchClippings: vi.fn(async () => []),
  countClippings: vi.fn(async () => 0),
}));

beforeAll(installDomStubs);
beforeEach(async () => {
  await setup();
});
afterEach(cleanup);

const context = new Map([[I18N_CONTEXT_KEY, testI18n()]]);
const noop = (): void => {};

const stats: ReadingStats = {
  total: 3,
  bookCount: 2,
  years: [
    { year: "2024", count: 2 },
    { year: null, count: 1 },
  ],
  kinds: [
    { kind: "highlight", count: 2 },
    { kind: "note", count: 1 },
  ],
  books: [{ title: "Alpha", author: "Ann", count: 2 }],
};

const clipping: ClippingRow = {
  id: 1,
  title: "Alpha",
  author: "Ann",
  kind: "highlight",
  page: 12,
  location: "120-124",
  added_on_raw: "Monday, January 6, 2020 10:15:00 AM",
  added_on: "2020-01-06T10:15:00",
  content: "A highlight worth reading twice.",
  content_hash: "hash",
  favorite: false,
  content_edited: null,
  edited_at: null,
  tags: [],
};

function renderPreferences() {
  return render(PreferencesDialog, {
    props: {
      locale: "en",
      theme: "system",
      palette: "atom-one-dark",
      font: "medium",
      fontFamily: "inter",
      density: "comfortable",
      backingUp: false,
      backupStatus: null,
      autoBackup: false,
      closeToTray: true,
      autostart: false,
      onLocale: noop,
      onTheme: noop,
      onPalette: noop,
      onFont: noop,
      onFontFamily: noop,
      onDensity: noop,
      onAutoBackup: noop,
      onCloseToTray: noop,
      onAutostart: noop,
      onOpenDb: async () => null,
      onOpenLogs: async () => null,
      onBackup: noop,
      onRestore: noop,
      onClose: noop,
    },
    context,
  });
}

describe("dialogs have no structural accessibility violations", () => {
  it("PreferencesDialog", async () => {
    const { container } = renderPreferences();
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("PreferencesDialog while searching", async () => {
    const { container } = renderPreferences();
    await fireEvent.input(screen.getByRole("searchbox", { name: /search options/i }), {
      target: { value: "backup" },
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("StatsDialog", async () => {
    const { container } = render(StatsDialog, {
      props: { stats, loading: false, error: null, onClose: noop, onFilterKind: noop },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("ExportDialog", async () => {
    const { container } = render(ExportDialog, {
      props: { count: 3, scope: "All clippings", busy: false, onClose: noop, onExport: noop },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("RemindersDialog", async () => {
    const { container } = render(RemindersDialog, {
      props: {
        items: [{ clippingId: 1, at: "2026-01-01T09:00:00Z", bookTitle: "Alpha" }],
        busyId: null,
        onEdit: noop,
        onRemove: async () => true,
        onClose: noop,
      },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("RestoreDialog", async () => {
    const { container } = render(RestoreDialog, {
      props: {
        fileName: "kindclip.db.before-restore",
        info: null,
        checking: false,
        busy: false,
        error: null,
        snapshots: [],
        snapshotsLoading: false,
        snapshotsError: null,
        onClose: noop,
        onConfirm: noop,
        onChooseFile: noop,
        onSelectSnapshot: noop,
      },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("ReleaseNotes", async () => {
    const { container } = render(ReleaseNotes, {
      props: {
        notes: "### Added\n\n- One highlight.\n- **Faster** imports.",
        onOpenLink: noop,
      },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("ReadingView", async () => {
    const { container } = render(ReadingView, {
      props: {
        clipping,
        query: "",
        position: 1,
        total: 1,
        canPrev: false,
        canNext: false,
        loading: false,
        error: null,
        quoted: false,
        onCopyQuote: noop,
        onPrev: noop,
        onNext: noop,
        onClose: noop,
      },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("CommandPalette", async () => {
    const { container } = render(CommandPalette, {
      props: { onClose: noop, onOpen: noop },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });

  it("FilterMenu", async () => {
    const { container } = render(FilterMenu, {
      props: {
        open: true,
        authors: [],
        authorGroups: [],
        kinds: [],
        favoritesOnly: false,
        editedOnly: false,
        tagIds: [],
        tags: [],
        onToggleAuthor: noop,
        onToggleKind: noop,
        onToggleFavorites: noop,
        onToggleEdited: noop,
        onToggleTag: noop,
        onClear: noop,
      },
      context,
    });
    expect(await a11yViolations(container)).toEqual([]);
  });
});
