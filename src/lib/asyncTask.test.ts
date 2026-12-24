import { describe, expect, it } from "vitest";
import { AsyncTask } from "./asyncTask.svelte";

describe("AsyncTask", () => {
  it("runs one action at a time and reports the busy window", async () => {
    const task = new AsyncTask();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });

    const first = task.run(async () => {
      expect(task.busy).toBe(true);
      await gate;
      return 7;
    });
    const second = await task.run(async () => 9);

    expect(second).toEqual({ status: "skipped" });
    release();
    expect(await first).toEqual({ status: "done", value: 7 });
    expect(task.busy).toBe(false);
  });

  it("turns a failure into a message and always releases the busy flag", async () => {
    const task = new AsyncTask();
    const outcome = await task.run(
      async () => {
        throw new Error("database is locked");
      },
      { describe: (cause) => `failed: ${(cause as Error).message}` },
    );

    expect(outcome.status).toBe("failed");
    expect(task.error).toBe("failed: database is locked");
    expect(task.busy).toBe(false);
  });

  it("logs the raw cause under the given scope", async () => {
    const logged: string[] = [];
    const task = new AsyncTask((scope) => logged.push(scope));

    await task.run(
      async () => {
        throw new Error("disk full");
      },
      { scope: "backup" },
    );

    expect(logged).toEqual(["backup"]);
    expect(task.error).toBe("disk full");
  });

  it("sets the pending line and clears the previous error", async () => {
    const task = new AsyncTask();
    task.error = "old error";
    task.status = "old status";

    const outcome = await task.run(async () => "ok", { pending: "saving…" });

    expect(outcome).toEqual({ status: "done", value: "ok" });
    expect(task.status).toBe("saving…");
    expect(task.error).toBeNull();
  });
});
