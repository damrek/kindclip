// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, setup, waitFor } from "@testing-library/svelte";
import { countClippings, searchClippings } from "../../shared/db";
import { Overlays } from "../../shared/state/overlays.svelte";
import { I18N_CONTEXT_KEY, translate } from "../../shared/i18n";
import type { ClippingRow } from "../../shared/types";
import { installDomStubs, testI18n } from "../../test/component";
import CommandPalette from "./CommandPalette.svelte";

vi.mock("../../shared/db", () => ({
  getDb: vi.fn(async () => ({})),
  searchClippings: vi.fn(),
  countClippings: vi.fn(),
}));

const searchMock = vi.mocked(searchClippings);
const countMock = vi.mocked(countClippings);
const context = new Map([[I18N_CONTEXT_KEY, testI18n()]]);

function row(id: number): ClippingRow {
  return {
    id,
    title: `Book ${id}`,
    author: "Ann",
    kind: "highlight",
    page: 12,
    location: "120-124",
    added_on_raw: "Monday, January 6, 2020 10:15:00 AM",
    added_on: "2020-01-06T10:15:00",
    content: `A highlight number ${id}.`,
    content_hash: `hash-${id}`,
    favorite: false,
    content_edited: null,
    edited_at: null,
    tags: [],
  };
}

const RECENT_ROWS = [row(10), row(11)];
const QUERY_ROWS = [row(1), row(2)];

function renderPalette(overlays: Overlays) {
  const mocks = {
    onClose: vi.fn((): void => {}),
    onOpen: vi.fn((): void => {}),
    onQueryChange: vi.fn((value: string): void => {
      overlays.paletteQuery = value;
    }),
  };
  const view = render(CommandPalette, {
    props: {
      onClose: mocks.onClose,
      onOpen: mocks.onOpen,
      query: overlays.paletteQuery,
      onQueryChange: mocks.onQueryChange,
    },
    context,
  });
  return { ...mocks, view };
}

async function waitForRows(rows: ClippingRow[]): Promise<void> {
  await waitFor(() => {
    expect(screen.getAllByRole("option").map((option) => option.id)).toEqual(
      rows.map((item) => `palette-option-${item.id}`),
    );
  });
}

beforeAll(() => {
  installDomStubs();
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(async () => {
  await setup();
  vi.clearAllMocks();
  searchMock.mockImplementation(async (_port, query) =>
    query === "" ? RECENT_ROWS : QUERY_ROWS,
  );
  countMock.mockImplementation(async (_port, query) =>
    query === "" ? RECENT_ROWS.length : QUERY_ROWS.length,
  );
});
afterEach(cleanup);

describe("CommandPalette query retention", () => {
  it("loads recents when no query was saved", async () => {
    renderPalette(new Overlays());

    await waitForRows(RECENT_ROWS);
    expect(searchMock).toHaveBeenCalledWith(expect.anything(), "", 21);
    expect(screen.getByText(translate("en", "palette.recent"))).toBeTruthy();
  });

  it("restores the query and its results after a result click and reopen", async () => {
    const overlays = new Overlays();
    const first = renderPalette(overlays);
    const input = screen.getByRole("combobox") as HTMLInputElement;

    await fireEvent.input(input, { target: { value: "aurora" } });
    expect(first.onQueryChange).toHaveBeenCalledWith("aurora");
    expect(overlays.paletteQuery).toBe("aurora");
    await waitForRows(QUERY_ROWS);

    await fireEvent.pointerDown(screen.getAllByRole("option")[0]);
    expect(first.onOpen).toHaveBeenCalledWith(QUERY_ROWS, 1, "aurora");
    first.view.unmount();

    searchMock.mockClear();
    const second = renderPalette(overlays);
    expect((screen.getByRole("combobox") as HTMLInputElement).value).toBe("aurora");
    await waitForRows(QUERY_ROWS);
    expect(searchMock).toHaveBeenCalledWith(expect.anything(), "aurora", 51);
    expect(screen.queryByText(translate("en", "palette.recent"))).toBeNull();
    expect(second.onOpen).not.toHaveBeenCalled();
  });

  it("keeps highlights on the applied query while a newer search is pending", async () => {
    const overlays = new Overlays();
    overlays.paletteQuery = "highlight";
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const quoted = { ...row(3), content: "A quote number 3." };
    searchMock.mockImplementation(async (_port, query) => {
      if (query === "highlight") return QUERY_ROWS;
      if (query === "quote") {
        await gate;
        return [quoted];
      }
      return [];
    });
    countMock.mockImplementation(async (_port, query) => {
      if (query === "highlight") return QUERY_ROWS.length;
      if (query === "quote") {
        await gate;
        return 1;
      }
      return 0;
    });
    const rendered = renderPalette(overlays);
    await waitForRows(QUERY_ROWS);
    const marks = () =>
      Array.from(rendered.view.container.querySelectorAll("mark")).map((mark) => mark.textContent);
    expect(marks()).toEqual(["highlight", "highlight"]);

    await fireEvent.input(screen.getByRole("combobox"), { target: { value: "quote" } });
    await waitFor(() => {
      expect(searchMock).toHaveBeenCalledWith(expect.anything(), "quote", 51);
    });
    expect(marks()).toEqual(["highlight", "highlight"]);

    release();
    await waitForRows([quoted]);
    expect(marks()).toEqual(["quote"]);
  });

  it("resets the selection to the first result on reopen", async () => {
    const overlays = new Overlays();
    overlays.paletteQuery = "aurora";
    const first = renderPalette(overlays);
    await waitForRows(QUERY_ROWS);

    expect(screen.getAllByRole("option")[0].getAttribute("aria-selected")).toBe("true");
    await fireEvent.keyDown(screen.getByRole("combobox"), { key: "ArrowDown" });
    expect(screen.getAllByRole("option")[0].getAttribute("aria-selected")).toBe("false");
    expect(screen.getAllByRole("option")[1].getAttribute("aria-selected")).toBe("true");
    first.view.unmount();

    renderPalette(overlays);
    await waitForRows(QUERY_ROWS);
    const restored = screen.getAllByRole("option");
    expect(restored[0].getAttribute("aria-selected")).toBe("true");
    expect(restored[1].getAttribute("aria-selected")).toBe("false");
  });
});
