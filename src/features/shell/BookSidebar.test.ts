// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY, countText, translate } from "../../shared/i18n";
import type { Book } from "../../shared/types";
import { installDomStubs, testI18n } from "../../test/component";
import BookSidebar from "./BookSidebar.svelte";

const BOOKS: Book[] = [
  { id: 1, title: "A Tale of Two Cities", author: "Charles Dickens", clipping_count: 1 },
  { id: 2, title: "Animal Farm", author: "George Orwell", clipping_count: 2 },
  { id: 3, title: "Dracula", author: "Bram Stoker", clipping_count: 2 },
];
interface SidebarProps {
  books: Book[];
  selectedId: number | null;
  totalCount: number;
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
  it("has no author view switch and keeps one sort menu trigger", () => {
    renderSidebar();
    expect(screen.queryByRole("group", { name: "Vista" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Por autor" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Título" })).toBeNull();
    expect(screen.getByRole("button", { name: /Ordenar libros/ }).getAttribute("aria-haspopup")).toBe(
      "menu",
    );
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

  it("renders a flat book list with authors and no group controls", () => {
    renderSidebar();
    expect(screen.getByRole("button", { name: /A Tale of Two Cities/ })).toBeTruthy();
    expect(screen.getByText("Charles Dickens")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Expandir todo" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Contraer todo" })).toBeNull();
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
