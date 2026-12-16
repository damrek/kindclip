// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import Switch from "./Switch.svelte";

interface SwitchProps {
  checked: boolean;
  label: string;
  onchange: (next: boolean) => void;
  disabled?: boolean;
  class?: string;
}

function renderSwitch(overrides: Partial<SwitchProps> = {}) {
  const props: SwitchProps = {
    checked: false,
    label: "Toggle",
    onchange: vi.fn((_: boolean): void => {}),
    ...overrides,
  };
  const view = render(Switch, { props });
  return { ...props, container: view.container };
}

afterEach(() => cleanup());

describe("switch checked state", () => {
  it("keeps the DOM state in sync when a change is rejected", async () => {
    const onchange = vi.fn((_: boolean): void => {});
    renderSwitch({ checked: false, onchange });
    const input = screen.getByRole("switch") as HTMLInputElement;

    await fireEvent.click(input);
    expect(onchange).toHaveBeenLastCalledWith(true);
    expect(input.checked).toBe(false);
    expect(input.getAttribute("aria-checked")).toBe("false");

    await fireEvent.click(input);
    expect(onchange).toHaveBeenLastCalledWith(true);
    expect(input.checked).toBe(false);
    expect(input.getAttribute("aria-checked")).toBe("false");
  });

  it("keeps a checked switch checked when a change is rejected", async () => {
    const onchange = vi.fn((_: boolean): void => {});
    renderSwitch({ checked: true, onchange });
    const input = screen.getByRole("switch") as HTMLInputElement;

    await fireEvent.click(input);
    expect(onchange).toHaveBeenLastCalledWith(false);
    expect(input.checked).toBe(true);
    expect(input.getAttribute("aria-checked")).toBe("true");
  });

  it("adopts the checked prop when the caller accepts a change", async () => {
    const onchange = vi.fn((_: boolean): void => {});
    const view = render(Switch, { props: { checked: false, label: "Toggle", onchange } });
    const input = screen.getByRole("switch") as HTMLInputElement;

    await fireEvent.click(input);
    await view.rerender({ checked: true, label: "Toggle", onchange });

    expect(input.checked).toBe(true);
    expect(input.getAttribute("aria-checked")).toBe("true");
  });
});

