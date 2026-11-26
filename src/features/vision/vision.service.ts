import type { LabelScore } from "@infrastructure/ai/label-score.type.js";

import { classifyImage, warmUpImageClassifier } from "@infrastructure/ai/clip.client.js";

import type { VisionTag } from "./vision-tag.type.js";
import type { VisionResult } from "./vision-result.type.js";

import { VISION_TAGS, VISION_LABEL_GROUPS } from "./vision.constants.js";

const TAG_BY_ID = new Map<string, VisionTag>(VISION_TAGS.map((tag) => [tag.id, tag]));

/** Keeps the best scoring tag if it reaches its minConfidence. Distractor labels are never reported. */
export function resolveVisionTag(scores: readonly LabelScore[]): VisionResult {
  let best: { tag: VisionTag; score: number } | undefined;

  for (const { label, score } of scores) {
    const tag = TAG_BY_ID.get(label);
    if (tag && (!best || score > best.score)) {
      best = { tag, score };
    }
  }

  if (!best || best.score < best.tag.minConfidence) {
    return { status: "unknown" };
  }

  return { status: "tagged", tagId: best.tag.id, confidence: best.score };
}

/** Loads the model and encodes every tag's prompts on boot, so scans only run the image side. Never throws. */
export async function warmUpVision(): Promise<void> {
  await warmUpImageClassifier(VISION_LABEL_GROUPS);
}

/** "unavailable" means the classifier failed; "unknown" means it ran and recognised nothing. */
export async function analyzeImage(image: Blob): Promise<VisionResult> {
  const scores = await classifyImage(image, VISION_LABEL_GROUPS);

  if (!scores) {
    return { status: "unavailable" };
  }

  return resolveVisionTag(scores);
}
