import { describe, expect, it } from "vitest";
import { escapeLike, renameBook, renameTag, type DbPort } from "./db";

class RacingPort implements DbPort {
  private selects = 0;

  constructor(private readonly winningId: number) {}

  async select<T>(): Promise<T[]> {
    this.selects += 1;
    return (this.selects === 1 ? [] : [{ id: this.winningId }]) as T[];
  }

  async execute(): Promise<never> {
    throw new Error("UNIQUE constraint failed");
  }
}

describe("escapeLike", () => {
  it("escapes %, _ and backslash", () => {
    expect(escapeLike("a%b_c\\d")).toBe("a\\%b\\_c\\\\d");
  });
});

describe("rename races", () => {
  it("turns a book UNIQUE race into the merge suggestion", async () => {
    await expect(renameBook(new RacingPort(12), 5, "Dune", null)).resolves.toEqual({
      status: "merge-required",
      existingBookId: 12,
    });
  });

  it("turns a tag UNIQUE race into the merge suggestion", async () => {
    await expect(renameTag(new RacingPort(7), 5, "focus")).resolves.toEqual({
      status: "merge-required",
      existingTagId: 7,
    });
  });
});
