import { readStored, writeStored } from "../../shared/storage";

const CLOSE_TO_TRAY_KEY = "kindclip-close-to-tray";

export function loadCloseToTray(): boolean {
  return readStored(CLOSE_TO_TRAY_KEY) === "1";
}

export function saveCloseToTray(enabled: boolean): void {
  writeStored(CLOSE_TO_TRAY_KEY, enabled ? "1" : "0");
}
