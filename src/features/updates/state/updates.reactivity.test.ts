// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, setup } from "@testing-library/svelte";
import { tick } from "svelte";
import UpdatePanelHarness from "../../../test/update-panel-harness.svelte";
import { UpdatePanel, type PendingUpdate, type UpdateDeps } from "./updates.svelte";

beforeEach(async () => {
  await setup();
});
afterEach(cleanup);

describe("UpdatePanel reactivity", () => {
  it("shows the update badge when the launch check finishes", async () => {
    const release: PendingUpdate = {
      version: "2.1.0",
      body: "Faster imports.",
      downloadAndInstall: async () => {},
    };
    const deps: UpdateDeps = {
      check: async () => release,
      relaunch: async () => {},
      currentNotes: () => null,
      t: (key) => key,
      log: () => {},
    };
    const panel = new UpdatePanel(deps);
    render(UpdatePanelHarness, { props: { panel } });

    expect(screen.queryByTestId("update-dot")).toBeNull();
    expect(screen.getByRole("button").getAttribute("title")).toBe("Check for updates");

    await panel.checkOnLaunch();
    await tick();

    expect(screen.getByTestId("update-dot")).not.toBeNull();
    expect(screen.getByRole("button").getAttribute("title")).toBe("Version 2.1.0 is available.");
  });
});
