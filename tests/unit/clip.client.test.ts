import type { LabelGroup } from "@infrastructure/ai/label-group.type.js";

import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  tokenizer: vi.fn(),
  processor: vi.fn(),
  textModel: Object.assign(vi.fn(), { dispose: vi.fn() }),
  visionModel: vi.fn(),
  loadTokenizer: vi.fn(),
  loadProcessor: vi.fn(),
  loadTextModel: vi.fn(),
  loadVisionModel: vi.fn(),
}));

vi.mock("@huggingface/transformers", () => ({
  env: {},
  RawImage: { fromBlob: () => Promise.resolve("raw-image") },
  AutoTokenizer: { from_pretrained: mocks.loadTokenizer },
  AutoProcessor: { from_pretrained: mocks.loadProcessor },
  CLIPTextModelWithProjection: { from_pretrained: mocks.loadTextModel },
  CLIPVisionModelWithProjection: { from_pretrained: mocks.loadVisionModel },
}));

const loadClient = () => import("@infrastructure/ai/clip.client.js");

const PROMPT_VECTORS: Record<string, number[]> = { cat: [1, 0], dog: [0, 1] };
const CAT_IMAGE = [[1, 0]];

const groups: LabelGroup[] = [
  { label: "cat", prompts: ["cat"] },
  { label: "dog", prompts: ["dog"] },
];

const image = new Blob([new Uint8Array([1])]);

function tensor(rows: number[][]): { data: Float32Array; dims: number[] } {
  return { data: new Float32Array(rows.flat()), dims: [rows.length, rows[0]?.length ?? 0] };
}

let client: Awaited<ReturnType<typeof loadClient>>;

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.tokenizer.mockImplementation((texts: string[]) => ({ texts }));
  mocks.processor.mockResolvedValue({ pixel_values: "pixels" });
  mocks.textModel.mockImplementation(({ texts }: { texts: string[] }) =>
    Promise.resolve({ text_embeds: tensor(texts.map((text) => PROMPT_VECTORS[text] ?? [0, 0])) }),
  );
  mocks.textModel.dispose.mockResolvedValue([]);
  mocks.visionModel.mockResolvedValue({ image_embeds: tensor(CAT_IMAGE) });
  mocks.loadTokenizer.mockResolvedValue(mocks.tokenizer);
  mocks.loadProcessor.mockResolvedValue(mocks.processor);
  mocks.loadTextModel.mockResolvedValue(mocks.textModel);
  mocks.loadVisionModel.mockResolvedValue(mocks.visionModel);

  // The client keeps the models and prompt vectors in module state, so each test gets a fresh copy.
  vi.resetModules();
  client = await loadClient();
});

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

describe("classifyImage", () => {
  it("scores every group in order, as probabilities", async () => {
    const scores = await client.classifyImage(image, groups);

    expect(scores?.map((score) => score.label)).toEqual(["cat", "dog"]);
    expect(scores?.[0]?.score).toBeGreaterThan(0.99);
  });

  // The point of the cache: the text model runs once, not on every scan.
  it("encodes the prompts once and frees the text model", async () => {
    await client.classifyImage(image, groups);
    await client.classifyImage(image, groups);

    expect(mocks.textModel).toHaveBeenCalledOnce();
    expect(mocks.tokenizer).toHaveBeenCalledWith(["cat", "dog"], expect.anything());
    expect(mocks.textModel.dispose).toHaveBeenCalledOnce();
    expect(mocks.visionModel).toHaveBeenCalledTimes(2);
  });

  it("only encodes prompts it has not seen before", async () => {
    await client.classifyImage(image, [{ label: "cat", prompts: ["cat"] }]);
    await client.classifyImage(image, groups);

    expect(mocks.tokenizer).toHaveBeenLastCalledWith(["dog"], expect.anything());
  });

  // Two scans at once must not run the model at the same time.
  it("runs one classification at a time", async () => {
    let active = 0;
    let peak = 0;
    const releases: (() => void)[] = [];

    mocks.visionModel.mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise<void>((resolve) => releases.push(resolve));
      active--;
      return { image_embeds: tensor(CAT_IMAGE) };
    });

    const first = client.classifyImage(image, groups);
    const second = client.classifyImage(image, groups);

    await flush();
    expect(mocks.visionModel).toHaveBeenCalledOnce();

    releases[0]?.();
    await flush();
    releases[1]?.();

    expect(await first).toHaveLength(2);
    expect(await second).toHaveLength(2);
    expect(peak).toBe(1);
  });

  it("returns undefined for a failed classification and keeps serving", async () => {
    mocks.visionModel.mockRejectedValueOnce(new Error("bad image"));

    expect(await client.classifyImage(image, groups)).toBeUndefined();
    expect(await client.classifyImage(image, groups)).toHaveLength(2);
  });

  it("retries loading the model after a failed load", async () => {
    mocks.loadVisionModel.mockRejectedValueOnce(new Error("download failed"));

    expect(await client.classifyImage(image, groups)).toBeUndefined();
    expect(await client.classifyImage(image, groups)).toHaveLength(2);
    expect(mocks.loadVisionModel).toHaveBeenCalledTimes(2);
  });
});

describe("warmUpImageClassifier", () => {
  it("encodes the prompts up front, so a scan only runs the image model", async () => {
    await client.warmUpImageClassifier(groups);
    expect(mocks.textModel).toHaveBeenCalledOnce();
    expect(mocks.visionModel).not.toHaveBeenCalled();

    await client.classifyImage(image, groups);

    expect(mocks.textModel).toHaveBeenCalledOnce();
    expect(mocks.visionModel).toHaveBeenCalledOnce();
  });

  it("does not throw when the model fails to load", async () => {
    mocks.loadTextModel.mockRejectedValueOnce(new Error("download failed"));

    await expect(client.warmUpImageClassifier(groups)).resolves.toBeUndefined();
  });
});
