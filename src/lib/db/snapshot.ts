import type { DbPort } from "./port";

export const WRITE_SNAPSHOT_SQL = "VACUUM INTO $1";

export async function writeSnapshot(port: DbPort, path: string): Promise<void> {
  await port.execute(WRITE_SNAPSHOT_SQL, [path]);
}
