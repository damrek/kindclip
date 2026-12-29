import { readStored, writeStored } from "../../shared/storage";

const STORAGE_KEY = "kindclip-sidebar-open";

export function loadSidebarOpen(stored: string | null): boolean {
  return stored !== "closed";
}

export function readSidebarOpen(): boolean {
  return loadSidebarOpen(readStored(STORAGE_KEY));
}

export function saveSidebarOpen(open: boolean): void {
  writeStored(STORAGE_KEY, open ? "open" : "closed");
}
