// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/svelte";
import { I18N_CONTEXT_KEY, translate } from "../../shared/i18n";
import type { ClippingRow } from "../../shared/types";
import { installDomStubs, testI18n } from "../../test/component";
import ReadingView from "./ReadingView.svelte";

const clipping: ClippingRow = {
  id: 1,
  title: "Animal Farm",
  author: "George Orwell",
  kind: "highlight",
  page: 12,
  location: "120-124",
  added_on_raw: "Monday, January 6, 2020 10:15:00 AM",
  added_on: "2020-01-06T10:15:00",
  content: "All animals are equal.",
  content_hash: "hash",
  favorite: false,
  content_edited: null,
  edited_at: null,
  tags: [],
};

interface Props {
  clipping: ClippingRow;
  query: string;
  position: number;
  total: number;
  canPrev: boolean;
  canNext: boolean;
  loading: boolean;
  error: string | null;
  quoted: boolean;
  onCopyQuote: () => void;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
}

function renderReading(overrides: Partial<Props> = {}) {
  const props: Props = {
    clipping,
    query: "",
    position: 1,
    total: 2,
    canPrev: false,
    canNext: true,
    loading: false,
    error: null,
    quoted: false,
    onCopyQuote: vi.fn(),
    onPrev: vi.fn(),
    onNext: vi.fn(),
    onClose: vi.fn(),
    ...overrides,
  };
  const view = render(ReadingView, {
    props,
    context: new Map([[I18N_CONTEXT_KEY, testI18n("en")]]),
  });
  return { ...view, props };
}

beforeAll(installDomStubs);
afterEach(cleanup);

describe("ReadingView page fetch cue", () => {
  it("shows the busy cue while loading and hides it when done", async () => {
    const view = renderReading({ loading: true });
    expect(screen.getByRole("status").textContent).toContain(
      translate("en", "reading.loading"),
    );
    expect(screen.getByRole("dialog").querySelector("[aria-busy='true']")).toBeTruthy();

    await view.rerender({ ...view.props, loading: false });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("dialog").querySelector("[aria-busy='false']")).toBeTruthy();
  });
});
