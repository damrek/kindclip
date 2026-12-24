import type { DbPort } from "./port";
import { getSetting, setSetting, SETTINGS_KEYS } from "./settings";
import { foldText } from "../library";

/** Fill the folded search columns once per database, then set the marker.
 * The marker is written only after both passes finish, so a failure midway
 * leaves it unset and the next launch retries the whole backfill. */
export async function backfillSearchFolding(port: DbPort): Promise<void> {
  if ((await getSetting(port, SETTINGS_KEYS.searchFolding)) !== null) {
    return;
  }

  let clippingCursor = 0;
  for (;;) {
    const rows = await port.select<{
      id: number;
      content: string | null;
      content_edited: string | null;
    }>(
      "SELECT id, content, content_edited FROM clippings WHERE id > $1 ORDER BY id LIMIT 100",
      [clippingCursor],
    );
    if (rows.length === 0) {
      break;
    }
    await batchUpdateFolded(
      port,
      "clippings",
      "content_folded",
      "content_edited_folded",
      rows.map((row) => ({
        id: row.id,
        v1: foldText(row.content ?? ""),
        v2: row.content_edited === null ? null : foldText(row.content_edited),
      })),
    );
    clippingCursor = rows[rows.length - 1].id;
  }

  let bookCursor = 0;
  for (;;) {
    const rows = await port.select<{
      id: number;
      title: string;
      author: string | null;
    }>("SELECT id, title, author FROM books WHERE id > $1 ORDER BY id LIMIT 100", [bookCursor]);
    if (rows.length === 0) {
      break;
    }
    await batchUpdateFolded(
      port,
      "books",
      "title_folded",
      "author_folded",
      rows.map((row) => ({
        id: row.id,
        v1: foldText(row.title),
        v2: foldText(row.author ?? ""),
      })),
    );
    bookCursor = rows[rows.length - 1].id;
  }

  await setSetting(port, SETTINGS_KEYS.searchFolding, "1");
}

async function batchUpdateFolded(
  port: DbPort,
  table: string,
  col1: string,
  col2: string,
  rows: Array<{ id: number; v1: unknown; v2: unknown }>,
): Promise<void> {
  if (rows.length === 0) {
    return;
  }
  const params: unknown[] = [];
  const case1: string[] = [];
  const case2: string[] = [];
  const ids: number[] = [];
  let param = 1;
  for (const row of rows) {
    ids.push(row.id);
    case1.push(`WHEN $${param} THEN $${param + 1}`);
    case2.push(`WHEN $${param} THEN $${param + 2}`);
    params.push(row.id, row.v1, row.v2);
    param += 3;
  }
  const idPlaceholders = ids.map(() => `$${param++}`).join(", ");
  params.push(...ids);
  await port.execute(
    `UPDATE ${table} SET ${col1} = CASE id ${case1.join(" ")} END, ${col2} = CASE id ${case2.join(" ")} END WHERE id IN (${idPlaceholders})`,
    params,
  );
}
