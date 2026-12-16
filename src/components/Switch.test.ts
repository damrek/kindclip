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

describe("switch disabled row", () => {
  it("dims the whole row and drops the clickable cursor", () => {
    const { container } = renderSwitch({ disabled: true, class: "cursor-pointer" });
    const label = container.querySelector("label")!;
    const input = screen.getByRole("switch") as HTMLInputElement;

    expect(input.disabled).toBe(true);
    expect(label.classList.contains("has-[input:disabled]:opacity-50")).toBe(true);
    expect(label.classList.contains("has-[input:disabled]:cursor-not-allowed")).toBe(true);
    expect(label.classList.contains("opacity-50")).toBe(false);
  });

  it("leaves an enabled row at full opacity and keeps the caller class", () => {
    const { container } = renderSwitch({ class: "flex cursor-pointer items-center" });
    const label = container.querySelector("label")!;

    expect(label.classList.contains("flex")).toBe(true);
    expect(label.classList.contains("cursor-pointer")).toBe(true);
    expect(label.classList.contains("opacity-50")).toBe(false);
    expect(label.classList.contains("cursor-not-allowed")).toBe(false);
  });
});
