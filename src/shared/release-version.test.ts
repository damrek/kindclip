import { describe, expect, it } from "vitest";
import packageJson from "../../package.json";
import packageLock from "../../package-lock.json";
import tauriConfigRaw from "../../src-tauri/tauri.conf.json?raw";
import tauriCargoRaw from "../../src-tauri/Cargo.toml?raw";
import parserCargoRaw from "../../crates/clippings-parser/Cargo.toml?raw";
import cargoLockRaw from "../../Cargo.lock?raw";
import docsHtmlRaw from "../../docs/index.html?raw";
import changelogRaw from "../../CHANGELOG.md?raw";

const version: string = packageJson.version;
const unwrap = (text: string): string => text.replace(/\r\n/g, "\n");
const tauriConfig = JSON.parse(unwrap(tauriConfigRaw)) as { version?: string };
const tauriCargo = unwrap(tauriCargoRaw);
const parserCargo = unwrap(parserCargoRaw);
const cargoLock = unwrap(cargoLockRaw);
const docsHtml = unwrap(docsHtmlRaw);
const changelog = unwrap(changelogRaw);

function crateVersion(toml: string): string {
  return toml.match(/^version = "([^"]+)"/m)?.[1] ?? "";
}

function lockVersion(lock: string, name: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `\\[\\[package\\]\\]\\nname = "${escaped}"\\nversion = "([^"]+)"`,
  );
  return lock.match(pattern)?.[1] ?? "";
}

describe("release version consistency", () => {
  it("keeps every manifest on the packaged version", () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(tauriConfig.version).toBe(version);
    expect(crateVersion(tauriCargo)).toBe(version);
    expect(crateVersion(parserCargo)).toBe(version);
  });

  it("keeps both lockfiles and the docs badge on the packaged version", () => {
    expect(packageLock.version).toBe(version);
    expect(packageLock.packages[""].version).toBe(version);
    expect(lockVersion(cargoLock, "kindclip")).toBe(version);
    expect(lockVersion(cargoLock, "clippings-parser")).toBe(version);
    expect(docsHtml).toContain(`data-release-version="v${version}"`);
    expect(docsHtml).toContain(`>v${version}</span`);
  });

  it("has a changelog section for the packaged version", () => {
    expect(changelog).toContain(`\n## [${version}]`);
  });
});
