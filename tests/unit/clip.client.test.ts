import { afterEach, describe, expect, it, vi } from "vitest";

const classifier = vi.hoisted(() => vi.fn());
const pipeline = vi.hoisted(() => vi.fn());

vi.mock("@huggingface/transformers", () => ({
  env: {},
  pipeline,
  RawImage: { fromBlob: () => Promise.resolve("raw-image") },
}));

const { classifyImage } = await import("@infrastructure/ai/clip.client.js");

const image = new Blob([new Uint8Array([1])]);

afterEach(() => {
  classifier.mockReset();
  pipeline.mockReset();
});

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

describe("classifyImage", () => {
  // Two scans at once must not run the model at the same time.
  it("runs one classification at a time", async () => {
    let active = 0;
    let peak = 0;
    const releases: (() => void)[] = [];

    pipeline.mockResolvedValue(classifier);
    classifier.mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active--;
      return [{ label: "cat", score: 1 }];
    });

    const first = classifyImage(image, ["cat"]);
    const second = classifyImage(image, ["cat"]);

    await flush();
    expect(classifier).toHaveBeenCalledOnce();

    releases[0]?.();
    await flush();
    releases[1]?.();

    expect(await first).toEqual([{ label: "cat", score: 1 }]);
    expect(await second).toEqual([{ label: "cat", score: 1 }]);
    expect(peak).toBe(1);
  });

  // Error handling: a failed classification reports undefined and does not block the next one.
  it("returns undefined for a failed classification and keeps serving", async () => {
    pipeline.mockResolvedValue(classifier);
    classifier.mockRejectedValueOnce(new Error("bad image")).mockResolvedValueOnce([{ label: "dog", score: 1 }]);

    expect(await classifyImage(image, ["dog"])).toBeUndefined();
    expect(await classifyImage(image, ["dog"])).toEqual([{ label: "dog", score: 1 }]);
  });
});
