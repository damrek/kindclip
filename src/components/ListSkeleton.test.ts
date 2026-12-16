// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/svelte";
import ListSkeleton from "./ListSkeleton.svelte";

afterEach(cleanup);

describe("ListSkeleton", () => {
  it("renders four static placeholder cards hidden from assistive tech", () => {
    const { container } = render(ListSkeleton);
    const root = container.querySelector("[data-list-skeleton]");
    expect(root).toBeTruthy();
    expect(root?.getAttribute("aria-hidden")).toBe("true");
    expect(root?.children).toHaveLength(4);
    expect(root?.querySelector(".animate-pulse")).toBeNull();
  });
});
