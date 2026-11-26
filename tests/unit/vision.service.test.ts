import type { LabelScore } from "@infrastructure/ai/label-score.type.js";

import { VISION_TAG_MESSAGES } from "@features/vision/vision.messages.js";
import { VISION_TAGS, VISION_LABEL_GROUPS, VISION_DISTRACTOR_PROMPTS } from "@features/vision/vision.constants.js";

import { describe, expect, it, vi } from "vitest";

const classifyImage = vi.hoisted(() => vi.fn());

vi.mock("@infrastructure/ai/clip.client.js", () => ({
  classifyImage,
  warmUpImageClassifier: vi.fn(),
}));

const { analyzeImage, resolveVisionTag } = await import("@features/vision/vision.service.js");

function threshold(id: string): number {
  const tag = VISION_TAGS.find((candidate) => candidate.id === id);
  if (!tag) {
    throw new Error(`Unknown tag in fixture: ${id}`);
  }
  return tag.minConfidence;
}

/** One score per label group, like classifyImage returns. Unlisted labels share whatever is left. */
function scores(given: Record<string, number>): LabelScore[] {
  const rest = VISION_LABEL_GROUPS.filter((group) => !(group.label in given));
  const leftover = (1 - Object.values(given).reduce((sum, value) => sum + value, 0)) / rest.length;

  return VISION_LABEL_GROUPS.map(({ label }) => ({ label, score: given[label] ?? leftover }));
}

describe("resolveVisionTag", () => {
  it("reports a tag that reaches its threshold", () => {
    const result = resolveVisionTag(scores({ cat: 0.9 }));

    expect(result).toEqual({ status: "tagged", tagId: "cat", confidence: 0.9 });
  });

  it("stays unknown when the best tag sits just under its threshold", () => {
    const result = resolveVisionTag(scores({ cat: threshold("cat") - 0.01 }));

    expect(result).toEqual({ status: "unknown" });
  });

  it("picks the highest scoring tag when several are present", () => {
    const result = resolveVisionTag(scores({ cat: 0.3, dog: 0.6 }));

    expect(result).toMatchObject({ status: "tagged", tagId: "dog" });
  });

  it("never reports a distractor, however high it scores", () => {
    const result = resolveVisionTag(scores({ [VISION_DISTRACTOR_PROMPTS[0] ?? ""]: 0.95 }));

    expect(result).toEqual({ status: "unknown" });
  });

  it("ignores labels that belong to no tag", () => {
    expect(resolveVisionTag([{ label: "a prompt nobody registered", score: 1 }])).toEqual({ status: "unknown" });
  });

  it("returns unknown for an empty score list", () => {
    expect(resolveVisionTag([])).toEqual({ status: "unknown" });
  });
});

describe("analyzeImage", () => {
  it("classifies against every tag and distractor", async () => {
    classifyImage.mockResolvedValueOnce(scores({ necoarc: 0.97 }));

    expect(await analyzeImage(new Blob([]))).toMatchObject({ status: "tagged", tagId: "necoarc" });
    expect(classifyImage).toHaveBeenCalledWith(expect.any(Blob), VISION_LABEL_GROUPS);
  });

  it("reports unavailable when the classifier fails", async () => {
    classifyImage.mockResolvedValueOnce(undefined);

    expect(await analyzeImage(new Blob([]))).toEqual({ status: "unavailable" });
  });
});

describe("vision tag configuration", () => {
  // VISION_TAG_MESSAGES is a Record over VisionTagId, so its keys are every tag id the type declares.
  it("defines prompts for every tag id", () => {
    const configured = new Set(VISION_TAGS.map((tag) => tag.id));

    expect(Object.keys(VISION_TAG_MESSAGES).filter((id) => !configured.has(id as never))).toEqual([]);
  });

  it("gives every tag at least one reply message and one prompt", () => {
    for (const tag of VISION_TAGS) {
      expect(VISION_TAG_MESSAGES[tag.id].length).toBeGreaterThan(0);
      expect(tag.prompts.length).toBeGreaterThan(0);
    }
  });

  it("does not reuse a prompt across tags or distractors", () => {
    const prompts = [...VISION_TAGS.flatMap((tag) => tag.prompts), ...VISION_DISTRACTOR_PROMPTS];

    expect(new Set(prompts).size).toBe(prompts.length);
  });

  it("keeps every threshold between 0 and 1", () => {
    for (const tag of VISION_TAGS) {
      expect(tag.minConfidence).toBeGreaterThan(0);
      expect(tag.minConfidence).toBeLessThan(1);
    }
  });
});
