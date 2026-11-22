import { createSerialQueue } from "@shared/utils/serial-queue.util.js";

import { describe, expect, it } from "vitest";

/** A task that records when it starts and ends, and finishes only when released. */
function controllable(name: string, log: string[]): { task: () => Promise<string>; release: () => void } {
  let release: () => void = () => undefined;
  const done = new Promise<void>((resolve) => (release = resolve));

  return {
    task: async () => {
      log.push(`${name} start`);
      await done;
      log.push(`${name} end`);
      return name;
    },
    release: () => release(),
  };
}

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

describe("createSerialQueue", () => {
  // The point of the queue: a second task waits until the first one has finished.
  it("runs tasks one at a time, in call order", async () => {
    const run = createSerialQueue();
    const log: string[] = [];
    const first = controllable("a", log);
    const second = controllable("b", log);

    const results = [run(first.task), run(second.task)];
    await flush();
    expect(log).toEqual(["a start"]);

    first.release();
    await flush();
    second.release();

    expect(await Promise.all(results)).toEqual(["a", "b"]);
    expect(log).toEqual(["a start", "a end", "b start", "b end"]);
  });

  // A failure belongs to its own caller and must not block the tasks queued behind it.
  it("keeps going after a task fails", async () => {
    const run = createSerialQueue();
    const failure = new Error("model crashed");

    const failed = run(() => Promise.reject(failure));
    const next = run(() => Promise.resolve("ok"));

    await expect(failed).rejects.toBe(failure);
    expect(await next).toBe("ok");
  });

  it("gives each queue its own line", async () => {
    const log: string[] = [];
    const blocked = controllable("a", log);

    void createSerialQueue()(blocked.task);
    const other = await createSerialQueue()(() => Promise.resolve("free"));

    expect(other).toBe("free");
    blocked.release();
  });
});
