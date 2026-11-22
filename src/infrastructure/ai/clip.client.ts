import { logger } from "@infrastructure/config/logger.config.js";

import { createSerialQueue } from "@shared/utils/serial-queue.util.js";

import type { LabelScore } from "./label-score.type.js";
import type { ImageClassifier } from "./image-classifier.type.js";

import { VISION_MODEL_NAME, VISION_MODEL_CACHE_DIR } from "./clip.constants.js";

import { resolve } from "node:path";
import { env as transformersEnv, pipeline, RawImage } from "@huggingface/transformers";

const MODEL_CACHE_PATH = resolve(VISION_MODEL_CACHE_DIR);

transformersEnv.cacheDir = MODEL_CACHE_PATH;

let classifierPromise: Promise<ImageClassifier> | undefined;

/** One inference at a time: onnxruntime already spreads each one across the CPU cores, so overlapping them only slows all. */
const runInference = createSerialQueue();

/** Loads the CLIP model once and shares the promise. Callers clear it after a failure so the next call retries. */
function loadClassifier(): Promise<ImageClassifier> {
  classifierPromise ??= pipeline("zero-shot-image-classification", VISION_MODEL_NAME, {
    cache_dir: MODEL_CACHE_PATH,
  });

  return classifierPromise;
}

/** Loads the model at startup so the first scan is not slow. Never throws. */
export async function warmUpImageClassifier(): Promise<void> {
  try {
    await loadClassifier();
    logger.info({ model: VISION_MODEL_NAME }, "Image classifier ready");
  } catch (error) {
    classifierPromise = undefined;
    logger.error({ err: error, model: VISION_MODEL_NAME }, "Failed to warm up the image classifier");
  }
}

/** Scores the image against each label. Returns undefined if the model or the image fails. */
export async function classifyImage(image: Blob, labels: readonly string[]): Promise<LabelScore[] | undefined> {
  let classifier: ImageClassifier;

  try {
    classifier = await loadClassifier();
  } catch (error) {
    classifierPromise = undefined;
    logger.error({ err: error, model: VISION_MODEL_NAME }, "Failed to load the image classifier");
    return undefined;
  }

  try {
    return await runInference(async () => {
      const raw = await RawImage.fromBlob(image);

      return classifier(raw, [...labels], { hypothesis_template: "{}" });
    });
  } catch (error) {
    logger.error({ err: error }, "Image classification failed");
    return undefined;
  }
}
