// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY, countText, translate } from "../../shared/i18n";
import { groupBooksByAuthor, type AuthorGroup } from "../../shared/library";
import type { SidebarView } from "./sidebar";
import type { Book } from "../../shared/types";
import { installDomStubs, testI18n } from "../../test/component";
import BookSidebar from "./BookSidebar.svelte";

const BOOKS: Book[] = [
  { id: 1, title: "A Tale of Two Cities", author: "Charles Dickens", clipping_count: 1 },
  { id: 2, title: "Animal Farm", author: "George Orwell", clipping_count: 2 },
  { id: 3, title: "Dracula", author: "Bram Stoker", clipping_count: 2 },
];
const GROUPS: AuthorGroup[] = groupBooksByAuthor(BOOKS);

interface SidebarProps {
  books: Book[];
  groups: AuthorGroup[];
  view: SidebarView;
  selectedId: number | null;
  totalCount: number;
  onViewChange: (view: SidebarView) => void;
  onSelect: (id: number | null) => void;
  onSortBy: (key: "title" | "author") => void;
  onSortDirToggle: () => void;
  onImport: () => void;
  onOpenLibrary: () => void;
  onOpenStats: () => void;
  onOpenReminders: () => void;
  reminderCount?: number;
  libraryActionsDisabled?: boolean;
}

function renderSidebar(overrides: Partial<SidebarProps> = {}) {
  const mocks = {
    onViewChange: vi.fn((_: SidebarView): void => {}),
    onSelect: vi.fn((_: number | null): void => {}),
    onSortBy: vi.fn((_: "title" | "author"): void => {}),
    onSortDirToggle: vi.fn((): void => {}),
    onImport: vi.fn((): void => {}),
    onOpenLibrary: vi.fn((): void => {}),
    onOpenStats: vi.fn((): void => {}),
    onOpenReminders: vi.fn((): void => {}),
  };
  const props: SidebarProps = {
    books: BOOKS,
    groups: GROUPS,
    view: "books",
    selectedId: null,
    totalCount: 49,
    reminderCount: 2,
    ...mocks,
    ...overrides,
  };
  const view = render(BookSidebar, {
    props,
    context: new Map([[I18N_CONTEXT_KEY, testI18n("es")]]),
  });
  return { ...mocks, container: view.container };
}

beforeAll(() => installDomStubs());
afterEach(() => cleanup());

describe("sidebar toolbar", () => {
  it("keeps the view switch and replaces the three sort pills with one trigger", () => {
    const mocks = renderSidebar();
    expect(screen.queryByRole("button", { name: "Título" })).toBeNull();
    expect(screen.getByRole("button", { name: /Ordenar libros/ }).getAttribute("aria-haspopup")).toBe(
      "menu",
    );
    void fireEvent.click(screen.getByRole("button", { name: "Por autor" }));
    expect(mocks.onViewChange).toHaveBeenCalledWith("authors");
  });

  it("changes sort key and direction from the menu", async () => {
    const mocks = renderSidebar();
    const trigger = screen.getByRole("button", { name: /Ordenar libros/ });
    await fireEvent.click(trigger);
    await fireEvent.click(screen.getByRole("menuitemradio", { name: "Autor" }));
    expect(mocks.onSortBy).toHaveBeenCalledWith("author");
    await fireEvent.click(trigger);
    await fireEvent.click(screen.getByRole("menuitem", { name: translate("es", "sort.ascending") }));
    expect(mocks.onSortDirToggle).toHaveBeenCalledOnce();
  });

  it("closes the sort menu with Escape", async () => {
    renderSidebar();
    await fireEvent.click(screen.getByRole("button", { name: /Ordenar libros/ }));
    expect(screen.getByRole("menu")).toBeTruthy();
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

describe("sidebar search", () => {
  it("filters the list by title or author", async () => {
    renderSidebar();
    const input = screen.getByRole("searchbox", { name: /Buscar libro o autor/ });
    await fireEvent.input(input, { target: { value: "orwell" } });
    expect(screen.getByText("Animal Farm")).toBeTruthy();
    expect(screen.queryByText("Dracula")).toBeNull();
  });

  it("shows an empty state and clears the local query", async () => {
    renderSidebar();
    const input = screen.getByRole("searchbox", { name: /Buscar libro o autor/ });
    await fireEvent.input(input, { target: { value: "zzz" } });
    expect(screen.getByText("Sin coincidencias.")).toBeTruthy();
    await fireEvent.click(screen.getByRole("button", { name: "Limpiar búsqueda" }));
    expect(screen.getByText("Dracula")).toBeTruthy();
  });

  it("unmounts a collapsed author group's books until it expands", async () => {
    renderSidebar({ view: "authors" });
    const group = screen.getByRole("button", { name: /Charles Dickens/ });
    await fireEvent.click(group);
    expect(screen.queryByText("A Tale of Two Cities")).toBeNull();
    expect(group.getAttribute("aria-expanded")).toBe("false");
    await fireEvent.click(group);
    expect(screen.getByText("A Tale of Two Cities")).toBeTruthy();
    expect(group.getAttribute("aria-expanded")).toBe("true");
  });

  it("reveals matches inside a collapsed author group", async () => {
    renderSidebar({ view: "authors" });
    await fireEvent.click(screen.getByRole("button", { name: /Charles Dickens/ }));
    expect(screen.queryByRole("button", { name: /A Tale of Two Cities/ })).toBeNull();

    const input = screen.getByRole("searchbox", { name: /Buscar libro o autor/ });
    await fireEvent.input(input, { target: { value: "tale" } });

    expect(screen.getByRole("button", { name: /A Tale of Two Cities/ })).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Charles Dickens/ }).getAttribute("aria-expanded"),
    ).toBe("true");
  });
});

describe("sidebar counts and rhythm", () => {
  it("says what the all-books count measures and labels clipping badges", () => {
    renderSidebar();
    const subtitle = translate("es", "sidebar.groupCounts", {
      books: countText("es", "book", 3),
      clippings: countText("es", "clipping", 49),
    });
    expect(screen.getByText(subtitle)).toBeTruthy();
    const label = translate("es", "library.clippingCount", { count: 2 });
    expect(screen.getAllByLabelText(label).length).toBeGreaterThan(0);
  });

  it("gives rows breathing room and wraps long titles", () => {
    const { container } = renderSidebar({
      books: [{ id: 9, title: "Around the World in Eighty Days", author: null, clipping_count: 1 }],
    });
    expect(container.querySelector("[data-sidebar-list]")?.className).toContain("space-y-1");
    expect(screen.getByText("Around the World in Eighty Days").className).toContain("line-clamp-2");
  });
});

describe("sidebar footer", () => {
  it("renders library actions as tooltipped icon buttons", () => {
    renderSidebar();
    for (const name of [
      "Importar",
      "Gestionar biblioteca",
      "Estadísticas de lectura",
      "Recordatorios",
    ]) {
      expect(screen.getByRole("button", { name }).getAttribute("title")).toBe(name);
    }
  });

  it("keeps library-only actions disabled without a library", () => {
    renderSidebar({ libraryActionsDisabled: true });
    expect(screen.getByRole("button", { name: "Gestionar biblioteca" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByRole("button", { name: "Estadísticas de lectura" })).toHaveProperty(
      "disabled",
      true,
    );
    expect(screen.getByRole("button", { name: "Importar" })).toHaveProperty("disabled", false);
  });
});
