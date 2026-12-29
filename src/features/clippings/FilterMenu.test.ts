// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import type { TagCount } from "../../shared/db";
import { I18N_CONTEXT_KEY, countText, translate } from "../../shared/i18n";
import { groupBooksByAuthor } from "../../shared/library";
import type { ClippingKind } from "../../shared/types";
import { installDomStubs, testI18n } from "../../test/component";
import FilterMenu from "./FilterMenu.svelte";

const BOOKS = [
  { id: 1, title: "Animal Farm", author: "George Orwell", clipping_count: 2 },
  { id: 2, title: "1984", author: "George Orwell", clipping_count: 3 },
  { id: 3, title: "Brave New World", author: "Aldous Huxley", clipping_count: 1 },
  { id: 4, title: "A Tale of Two Cities", author: "Charles Dickens", clipping_count: 1 },
  { id: 5, title: "Dracula", author: "Bram Stoker", clipping_count: 2 },
  { id: 6, title: "Frankenstein", author: "Mary Shelley", clipping_count: 1 },
  { id: 7, title: "The Hobbit", author: "J. R. R. Tolkien", clipping_count: 4 },
  { id: 8, title: "Dune", author: "Frank Herbert", clipping_count: 2 },
];
const GROUPS = groupBooksByAuthor(BOOKS);
const authorKey = (name: string): string => GROUPS.find((group) => group.name === name)!.key;

const TAGS: TagCount[] = [
  { id: 1, name: "clásicos", clipping_count: 3 },
  { id: 2, name: "ciencia", clipping_count: 1 },
];

interface MenuProps {
  open: boolean;
  authors: string[];
  authorGroups: typeof GROUPS;
  kinds: ClippingKind[];
  favoritesOnly: boolean;
  editedOnly: boolean;
  tagIds: number[];
  tags: TagCount[];
  resultCount: number;
  onToggleAuthor: (key: string) => void;
  onToggleKind: (kind: ClippingKind) => void;
  onToggleFavorites: () => void;
  onToggleEdited: () => void;
  onToggleTag: (id: number) => void;
  onClear: () => void;
}

function renderMenu(overrides: Partial<MenuProps> = {}) {
  const mocks = {
    onToggleAuthor: vi.fn((_: string): void => {}),
    onToggleKind: vi.fn((_: ClippingKind): void => {}),
    onToggleFavorites: vi.fn((): void => {}),
    onToggleEdited: vi.fn((): void => {}),
    onToggleTag: vi.fn((_: number): void => {}),
    onClear: vi.fn((): void => {}),
  };
  const props: MenuProps = {
    open: true,
    authors: [],
    authorGroups: GROUPS,
    kinds: [],
    favoritesOnly: false,
    editedOnly: false,
    tagIds: [],
    tags: TAGS,
    resultCount: 48,
    ...mocks,
    ...overrides,
  };
  const view = render(FilterMenu, {
    props,
    context: new Map([[I18N_CONTEXT_KEY, testI18n("es")]]),
  });
  return { ...mocks, container: view.container };
}

beforeAll(() => installDomStubs());
afterEach(() => cleanup());

describe("filter panel header", () => {
  it("shows the live result count and clears from the header", async () => {
    const mocks = renderMenu({ resultCount: 48 });
    expect(screen.getByText(translate("es", "library.clippingCount", { count: 48 }))).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(mocks.onClear).toHaveBeenCalledOnce();
  });

  it("has a single clear action in the panel", () => {
    renderMenu();
    expect(screen.getAllByRole("button", { name: "Limpiar filtros" }).length).toBe(1);
  });
});

describe("filter panel facets", () => {
  it("keeps selected authors visible above the search results", async () => {
    renderMenu({ authors: [authorKey("George Orwell")] });
    const input = screen.getByRole("searchbox", { name: /Buscar autor/ });
    await fireEvent.input(input, { target: { value: "dickens" } });
    expect(screen.getByText("George Orwell")).toBeTruthy();
    expect(screen.getByText("Charles Dickens")).toBeTruthy();
    expect(screen.queryByText("Aldous Huxley")).toBeNull();
    expect(screen.getAllByText("Seleccionado").length).toBe(1);
  });

  it("labels the selected count and gives clipping counts an accessible name", () => {
    renderMenu({ kinds: ["highlight", "note"] });
    expect(screen.getAllByLabelText("Seleccionados: 2").length).toBeGreaterThan(0);
    expect(
      screen.getAllByLabelText(translate("es", "library.clippingCount", { count: 2 })).length,
    ).toBeGreaterThan(0);
  });

  it("replaces the bottom fade with a show-more control", async () => {
    renderMenu();
    const remaining = GROUPS.length - 5;
    expect(screen.queryByText("Mary Shelley")).toBeNull();
    const button = screen.getByRole("button", {
      name: `Ver ${countText("es", "author", remaining)} más`,
    });
    await fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Ver menos" })).toBeTruthy();
    expect(screen.getByText("Mary Shelley")).toBeTruthy();
  });

  it("pairs the Type and Status facets in one row", () => {
    const { container } = renderMenu();
    const grid = container.querySelector(".grid-cols-2");
    expect(grid).toBeTruthy();
    expect(grid?.textContent).toContain(translate("es", "filters.kind"));
    expect(grid?.textContent).toContain(translate("es", "filters.status"));
  });

  it("uses switches for the fixed facets and checkboxes for authors and tags", () => {
    renderMenu({ kinds: ["highlight"], favoritesOnly: true });

    expect(screen.getAllByRole("switch")).toHaveLength(5);
    expect(screen.getAllByRole("checkbox")).toHaveLength(7);
    expect(screen.getByRole("switch", { name: translate("es", "kind.highlight") })).toBeTruthy();
    expect(screen.getByRole("switch", { name: translate("es", "kind.note") })).toBeTruthy();
    expect(screen.getByRole("switch", { name: translate("es", "kind.bookmark") })).toBeTruthy();
    expect(screen.getByRole("switch", { name: translate("es", "fav.toggle") })).toBeTruthy();
    expect(screen.getByRole("switch", { name: translate("es", "edit.toggle") })).toBeTruthy();
  });

  it("toggles a status switch", async () => {
    const mocks = renderMenu();
    await fireEvent.click(screen.getByRole("switch", { name: translate("es", "fav.toggle") }));
    expect(mocks.onToggleFavorites).toHaveBeenCalledOnce();
  });
});

describe("empty facets", () => {
  it("compacts the tag hint when there are no tags", () => {
    renderMenu({ tags: [] });
    expect(screen.getByText("Añade etiquetas a tus recortes para filtrar.")).toBeTruthy();
    expect(screen.queryByText("Todavía no hay etiquetas.")).toBeNull();
  });
});
