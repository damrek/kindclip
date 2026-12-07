// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY, translate } from "../lib/i18n";
import type { ClippingKind, ClippingRow, Tag } from "../lib/types";
import { installDomStubs, testI18n } from "../test/component";
import ClippingCard from "./ClippingCard.svelte";

const QUOTE = "All animals are equal, but some are more equal than others.";
const TAGS: Tag[] = [
  { id: 1, name: "clasicos" },
  { id: 2, name: "ciencia" },
  { id: 3, name: "favoritos" },
  { id: 4, name: "oculto" },
];

function makeClipping(overrides: Partial<ClippingRow> = {}): ClippingRow {
  return {
    id: 7,
    title: "Animal Farm",
    author: "George Orwell",
    kind: "note",
    page: 12,
    location: "120-124",
    added_on_raw: "Monday, January 6, 2020 10:15:00 AM",
    added_on: "2020-01-06T10:15:00",
    content: QUOTE,
    content_hash: "hash",
    favorite: false,
    content_edited: null,
    edited_at: null,
    tags: TAGS,
    ...overrides,
  };
}

interface Props {
  clipping: ClippingRow;
  allTags: Tag[];
  copied: boolean;
  quoted: boolean;
  query: string;
  reminderAt: string | null;
  onSelect: (id: number) => void;
  onOpen: (id: number) => void;
  onToggleFavorite: (id: number) => void;
  onCopy: (id: number) => void;
  onCopyQuote: (id: number) => void;
  onEdit: (id: number, content: string) => Promise<boolean>;
  onRequestReset: (id: number) => void;
  onAddTag: (id: number, name: string) => Promise<boolean>;
  onRemoveTag: (id: number, tagId: number) => Promise<boolean>;
  onFilterByTag: (tagId: number) => void;
  onFilterByKind: (kind: ClippingKind) => void;
  onFilterEdited: () => void;
  onRemind: (id: number) => void;
}

function renderCard(overrides: Partial<Props> = {}) {
  const mocks = {
    onSelect: vi.fn((_: number): void => {}),
    onOpen: vi.fn((_: number): void => {}),
    onToggleFavorite: vi.fn((_: number): void => {}),
    onCopy: vi.fn((_: number): void => {}),
    onCopyQuote: vi.fn((_: number): void => {}),
    onEdit: vi.fn(async (_: number, __: string): Promise<boolean> => true),
    onRequestReset: vi.fn((_: number): void => {}),
    onAddTag: vi.fn(async (_: number, __: string): Promise<boolean> => true),
    onRemoveTag: vi.fn(async (_: number, __: number): Promise<boolean> => true),
    onFilterByTag: vi.fn((_: number): void => {}),
    onFilterByKind: vi.fn((_: ClippingKind): void => {}),
    onFilterEdited: vi.fn((): void => {}),
    onRemind: vi.fn((_: number): void => {}),
  };
  const props: Props = {
    clipping: makeClipping(),
    allTags: TAGS,
    copied: false,
    quoted: false,
    query: "",
    reminderAt: null,
    ...mocks,
    ...overrides,
  };
  const view = render(ClippingCard, {
    props,
    context: new Map([[I18N_CONTEXT_KEY, testI18n("en")]]),
  });
  return { ...mocks, props, rerender: view.rerender, container: view.container };
}

async function openOverflow(): Promise<HTMLElement> {
  const more = screen.getByRole("button", { name: translate("en", "card.more") });
  await fireEvent.click(more);
  return more;
}

function stubRootFont(px: string) {
  return vi.spyOn(window, "getComputedStyle").mockImplementation(
    () =>
      ({
        fontSize: px,
        getPropertyValue: (name: string) => (name === "font-size" ? px : ""),
      }) as CSSStyleDeclaration,
  );
}

beforeAll(installDomStubs);
afterEach(cleanup);

describe("scan-first card", () => {
  it("renders the quote, book, author, kind and date in a keyboard-selectable card", () => {
    const { container } = renderCard();
    expect(screen.getByText(QUOTE)).toBeTruthy();
    expect(screen.getByText("Animal Farm")).toBeTruthy();
    expect(screen.getByText("George Orwell")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: translate("en", "card.filterByKind", { kind: translate("en", "kind.note") }),
      }),
    ).toBeTruthy();
    const card = container.querySelector("[data-clipping-id]");
    expect(card?.getAttribute("data-clipping-id")).toBe("7");
    expect(card?.getAttribute("tabindex")).toBe("-1");
  });

  it("keeps an icon read action in the top row and opens the clipping", async () => {
    const mocks = renderCard();
    const read = screen.getByRole("button", { name: translate("en", "reading.open") });
    expect(read.className).not.toContain("opacity-0");
    await fireEvent.click(read);
    expect(mocks.onOpen).toHaveBeenCalledWith(7);
  });

  it("has no footer divider and leaves space between author and metadata", () => {
    const { container } = renderCard();
    expect(container.querySelector(".border-t")).toBeNull();
    expect(container.querySelector(".mt-2\\.5")).toBeTruthy();
  });

  it("keeps the star pinned with its favorite state", async () => {
    const mocks = renderCard();
    const star = screen.getByRole("button", { name: translate("en", "card.fav") });
    expect(star.getAttribute("aria-pressed")).toBe("false");
    await fireEvent.click(star);
    expect(mocks.onToggleFavorite).toHaveBeenCalledWith(7);
    await mocks.rerender({ ...mocks.props, clipping: makeClipping({ favorite: true }) });
    const favorited = screen.getByRole("button", { name: translate("en", "card.unfav") });
    expect(favorited.getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps tag filters, removal, expansion and the page/location reference reachable", async () => {
    const mocks = renderCard();
    await fireEvent.click(
      screen.getByRole("button", {
        name: translate("en", "card.filterByTag", { name: "clasicos" }),
      }),
    );
    expect(mocks.onFilterByTag).toHaveBeenCalledWith(1);
    await fireEvent.click(
      screen.getByRole("button", {
        name: translate("en", "card.removeTag", { name: "ciencia" }),
      }),
    );
    expect(mocks.onRemoveTag).toHaveBeenCalledWith(7, 2);
    await fireEvent.click(
      screen.getByRole("button", {
        name: translate("en", "card.showMoreTags", { count: 1 }),
      }),
    );
    expect(screen.getByText("#oculto")).toBeTruthy();
    expect(
      screen.getByText(
        `${translate("en", "reference.page", { n: 12 })} · ${translate("en", "reference.location", { value: "120-124" })}`,
      ),
    ).toBeTruthy();
  });
});

describe("overflow actions", () => {
  it("keeps secondary actions behind one overflow control until opened", async () => {
    renderCard({
      clipping: makeClipping({ content_edited: "Edited quote", edited_at: "2020-01-07T10:15:00" }),
    });
    expect(screen.queryByRole("menuitem", { name: translate("en", "card.addTag") })).toBeNull();
    const more = screen.getByRole("button", { name: translate("en", "card.more") });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    await fireEvent.click(more);
    expect(more.getAttribute("aria-expanded")).toBe("true");
    for (const key of [
      "card.addTag",
      "card.copy",
      "card.copyQuote",
      "card.remind",
      "card.edit",
      "card.reset",
    ] as const) {
      expect(screen.getByRole("menuitem", { name: translate("en", key) })).toBeTruthy();
    }
  });

  it("releases card containment while its overflow menu is open", async () => {
    renderCard();
    const card = screen.getByRole("article") as HTMLElement;
    const more = screen.getByRole("button", { name: translate("en", "card.more") });
    expect(card.style.contentVisibility).toBe("auto");
    await fireEvent.click(more);
    expect(card.style.contentVisibility).toBe("visible");
    await fireEvent.click(more);
    expect(card.style.contentVisibility).toBe("auto");
  });

  it("runs copy, reminder, reset and tag actions from the overflow", async () => {
    const mocks = renderCard({
      clipping: makeClipping({ content_edited: "Edited quote", edited_at: "2020-01-07T10:15:00" }),
    });
    await openOverflow();
    await fireEvent.click(screen.getByRole("menuitem", { name: translate("en", "card.copy") }));
    expect(mocks.onCopy).toHaveBeenCalledWith(7);
    await openOverflow();
    await fireEvent.click(
      screen.getByRole("menuitem", { name: translate("en", "card.copyQuote") }),
    );
    expect(mocks.onCopyQuote).toHaveBeenCalledWith(7);
    await openOverflow();
    await fireEvent.click(screen.getByRole("menuitem", { name: translate("en", "card.remind") }));
    expect(mocks.onRemind).toHaveBeenCalledWith(7);
    await openOverflow();
    await fireEvent.click(screen.getByRole("menuitem", { name: translate("en", "card.reset") }));
    expect(mocks.onRequestReset).toHaveBeenCalledWith(7);
    await openOverflow();
    await fireEvent.click(screen.getByRole("menuitem", { name: translate("en", "card.addTag") }));
    const input = screen.getByRole("textbox", {
      name: translate("en", "card.tagPlaceholder"),
    }) as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "nueva" } });
    await fireEvent.submit(input.closest("form")!);
    expect(mocks.onAddTag).toHaveBeenCalledWith(7, "nueva");
  });

  it("keeps note editing behind the overflow", async () => {
    const mocks = renderCard();
    await openOverflow();
    await fireEvent.click(screen.getByRole("menuitem", { name: translate("en", "card.edit") }));
    const editor = screen.getByRole("textbox") as HTMLTextAreaElement;
    await fireEvent.input(editor, { target: { value: "Edited by test" } });
    await fireEvent.click(screen.getByRole("button", { name: translate("en", "card.save") }));
    expect(mocks.onEdit).toHaveBeenCalledWith(7, "Edited by test");
  });

  it("shows copy flash states on the overflow items", async () => {
    renderCard({ copied: true, quoted: true });
    await openOverflow();
    expect(screen.getByTitle(translate("en", "card.copied"))).toBeTruthy();
    expect(screen.getByTitle(translate("en", "card.quoteCopied"))).toBeTruthy();
  });

  it("closes the overflow on Escape", async () => {
    renderCard();
    const more = await openOverflow();
    await fireEvent.keyDown(more, { key: "Escape" });
    expect(more.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("keeps added tags visible at rest after the card is remounted", async () => {
    const view = renderCard({ clipping: makeClipping({ tags: TAGS.slice(0, 2) }) });
    await openOverflow();
    await fireEvent.click(screen.getByRole("menuitem", { name: translate("en", "card.addTag") }));
    const input = screen.getByRole("textbox", {
      name: translate("en", "card.tagPlaceholder"),
    }) as HTMLInputElement;
    await fireEvent.input(input, { target: { value: "nueva" } });
    await fireEvent.submit(input.closest("form")!);
    await view.rerender({
      ...view.props,
      clipping: { ...view.props.clipping, tags: [...TAGS.slice(0, 2), { id: 5, name: "nueva" }] },
    });
    const tag = screen.getByRole("button", {
      name: translate("en", "card.filterByTag", { name: "nueva" }),
    });
    expect(tag.closest(".reveal-on-focus")).toBeNull();
  });

  it("keeps the overflow open when the list scrolls", async () => {
    renderCard();
    await openOverflow();
    await fireEvent.scroll(window);
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("positions the overflow above the trigger when the list is near its bottom", async () => {
    renderCard();
    const more = screen.getByRole("button", { name: translate("en", "card.more") });
    const rect = {
      bottom: window.innerHeight - 20,
      top: window.innerHeight - 54,
      right: 400,
      left: 366,
      width: 34,
      height: 34,
      x: 366,
      y: window.innerHeight - 54,
      toJSON: () => ({}),
    } as DOMRect;
    const spy = vi.spyOn(more, "getBoundingClientRect").mockReturnValue(rect);
    await fireEvent.click(more);
    const menu = screen.getByRole("menu");
    expect(menu.className).toContain("fixed");
    expect(menu.getAttribute("style")).toContain("bottom:");
    spy.mockRestore();
  });

  it("anchors the menu to the trigger's right edge at every font scale", async () => {
    renderCard();
    const more = screen.getByRole("button", { name: translate("en", "card.more") });
    const rect = {
      bottom: 200,
      top: 166,
      right: 400,
      left: 366,
      width: 34,
      height: 34,
      x: 366,
      y: 166,
      toJSON: () => ({}),
    } as DOMRect;
    const rectSpy = vi.spyOn(more, "getBoundingClientRect").mockReturnValue(rect);
    const fontSpy = stubRootFont("20px");
    await fireEvent.click(more);
    expect(screen.getByRole("menu").getAttribute("style")).toContain(
      `right: ${window.innerWidth - 400}px`,
    );
    rectSpy.mockRestore();
    fontSpy.mockRestore();
  });

  it("flips the menu with the reach the scaled root font implies", async () => {
    renderCard();
    const more = screen.getByRole("button", { name: translate("en", "card.more") });
    const rect = {
      bottom: window.innerHeight - 298,
      top: window.innerHeight - 332,
      right: 400,
      left: 366,
      width: 34,
      height: 34,
      x: 366,
      y: window.innerHeight - 332,
      toJSON: () => ({}),
    } as DOMRect;
    const rectSpy = vi.spyOn(more, "getBoundingClientRect").mockReturnValue(rect);
    const fontSpy = stubRootFont("20px");
    await fireEvent.click(more);
    expect(screen.getByRole("menu").getAttribute("style")).toContain("bottom:");
    rectSpy.mockRestore();
    fontSpy.mockRestore();
  });

  it("moves focus through the overflow menu with the arrow keys", async () => {
    renderCard();
    const more = await openOverflow();
    const items = screen.getAllByRole("menuitem");
    await fireEvent.keyDown(more, { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[0]);
    await fireEvent.keyDown(items[0], { key: "ArrowDown" });
    expect(document.activeElement).toBe(items[1]);
    await fireEvent.keyDown(items[1], { key: "ArrowUp" });
    expect(document.activeElement).toBe(items[0]);
    await fireEvent.keyDown(items[0], { key: "ArrowUp" });
    expect(document.activeElement).toBe(items[items.length - 1]);
    await fireEvent.keyDown(items[items.length - 1], { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(more);
  });
});
