// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, setup } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY, type Locale } from "../lib/i18n";
import type { DarkPalette, ThemeMode } from "../lib/theme";
import type { FontScale } from "../lib/font";
import type { Density } from "../lib/density";
import { installDomStubs, testI18n } from "../test/component";
import PreferencesDialog from "./PreferencesDialog.svelte";

interface DialogProps {
  locale: Locale;
  theme: ThemeMode;
  palette: DarkPalette;
  font: FontScale;
  density: Density;
  backingUp: boolean;
  backupStatus: string | null;
  autoBackup: boolean;
  closeToTray: boolean;
  autostart: boolean;
  onLocale: (locale: Locale) => void;
  onTheme: (choice: ThemeMode) => void;
  onPalette: (palette: DarkPalette) => void;
  onFont: (scale: FontScale) => void;
  onDensity: (level: Density) => void;
  onAutoBackup: (enabled: boolean) => void;
  onCloseToTray: (enabled: boolean) => void;
  onAutostart: (enabled: boolean) => void;
  onOpenDb: () => Promise<string | null>;
  onBackup: () => void;
  onRestore: () => void;
  onClose: () => void;
}

function renderDialog(overrides: Partial<DialogProps> = {}) {
  const mocks = {
    onLocale: vi.fn((): void => {}),
    onTheme: vi.fn((): void => {}),
    onPalette: vi.fn((): void => {}),
    onFont: vi.fn((): void => {}),
    onDensity: vi.fn((): void => {}),
    onAutoBackup: vi.fn((): void => {}),
    onCloseToTray: vi.fn((): void => {}),
    onAutostart: vi.fn((): void => {}),
    onOpenDb: vi.fn(async (): Promise<string | null> => null),
    onBackup: vi.fn((): void => {}),
    onRestore: vi.fn((): void => {}),
    onClose: vi.fn((): void => {}),
  };
  const props: DialogProps = {
    locale: "es",
    theme: "system",
    palette: "atom-one-dark",
    font: "medium",
    density: "comfortable",
    backingUp: false,
    backupStatus: null,
    autoBackup: false,
    closeToTray: true,
    autostart: false,
    ...mocks,
    ...overrides,
  };
  render(PreferencesDialog, {
    props,
    context: new Map([[I18N_CONTEXT_KEY, testI18n()]]),
  });
  return mocks;
}

beforeAll(installDomStubs);
beforeEach(async () => {
  await setup();
});
afterEach(cleanup);

describe("PreferencesDialog", () => {
  it("opens on General with the language row and the shortcut list", () => {
    renderDialog();

    expect(screen.getByRole("tab", { name: "General" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("combobox", { name: "Language" })).not.toBeNull();
    expect(screen.getByText("Keyboard shortcuts")).not.toBeNull();
    expect(screen.getByText("Search all clippings")).not.toBeNull();
  });

  it("moves between panes with the arrow keys", async () => {
    renderDialog();
    const general = screen.getByRole("tab", { name: "General" });

    await fireEvent.keyDown(general, { key: "ArrowDown" });

    expect(screen.getByRole("tab", { name: "Appearance" }).getAttribute("aria-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("tab", { name: "Appearance" }).getAttribute("tabindex")).toBe("0");
    expect(general.getAttribute("tabindex")).toBe("-1");
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(
      "prefs-tab-appearance",
    );

    await fireEvent.keyDown(screen.getByRole("tab", { name: "Appearance" }), { key: "End" });

    expect(screen.getByRole("tab", { name: "Data" }).getAttribute("aria-selected")).toBe("true");
  });

  it("applies a change from every control shape", async () => {
    const mocks = renderDialog();

    await fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
      target: { value: "en" },
    });
    expect(mocks.onLocale).toHaveBeenCalledWith("en");

    await fireEvent.click(screen.getByRole("tab", { name: "Appearance" }));
    await fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(mocks.onTheme).toHaveBeenCalledWith("dark");

    await fireEvent.change(screen.getByRole("combobox", { name: "Text size" }), {
      target: { value: "large" },
    });
    expect(mocks.onFont).toHaveBeenCalledWith("large");

    await fireEvent.click(screen.getByRole("button", { name: "Spacious" }));
    expect(mocks.onDensity).toHaveBeenCalledWith("spacious");

    await fireEvent.click(screen.getByRole("button", { name: "Nord" }));
    expect(mocks.onPalette).toHaveBeenCalledWith("nord");
  });

  it("toggles backups and runs the data actions", async () => {
    const mocks = renderDialog();
    await fireEvent.click(screen.getByRole("tab", { name: "Data" }));

    const toggle = screen.getByRole("switch", {
      name: "Daily backups on launch (keep the last 7)",
    });
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    await fireEvent.click(toggle);
    expect(mocks.onAutoBackup).toHaveBeenCalledWith(true);

    await fireEvent.click(screen.getByRole("button", { name: "Back up library…" }));
    expect(mocks.onBackup).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByRole("button", { name: "Restore from a backup…" }));
    expect(mocks.onRestore).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByRole("button", { name: "Open database location" }));
    expect(mocks.onOpenDb).toHaveBeenCalledTimes(1);
  });

  it("reports a backup status and a database failure in place", async () => {
    renderDialog({
      backupStatus: "Backup saved to kindclip.zip.",
      onOpenDb: vi.fn(async () => "Could not open the database location: denied"),
    });
    await fireEvent.click(screen.getByRole("tab", { name: "Data" }));

    expect(screen.getByRole("status").textContent).toContain("kindclip.zip");

    await fireEvent.click(screen.getByRole("button", { name: "Open database location" }));
    expect(screen.getByRole("alert").textContent).toContain("denied");
  });

  it("toggles the window behavior that keeps reminders alive", async () => {
    const mocks = renderDialog({ closeToTray: false });

    const tray = screen.getByRole("switch", { name: "Close the window to the tray" });
    expect(tray.getAttribute("aria-checked")).toBe("false");
    await fireEvent.click(tray);
    expect(mocks.onCloseToTray).toHaveBeenCalledWith(true);

    await fireEvent.click(screen.getByRole("switch", { name: "Start with the system" }));
    expect(mocks.onAutostart).toHaveBeenCalledWith(true);
    expect(
      screen.getByText("Reminders are delivered even when the window is closed. Quitting from the tray stops them."),
    ).not.toBeNull();
  });

  it("closes from the header button", async () => {
    const mocks = renderDialog();

    await fireEvent.click(screen.getByRole("button", { name: "Close preferences" }));

    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });
});
