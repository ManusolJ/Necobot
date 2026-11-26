import { logger } from "@infrastructure/config/logger.config.js";

import { createSerialQueue } from "@shared/utils/serial-queue.util.js";

import type { LabelScore } from "./label-score.type.js";
import type { LabelGroup } from "./label-group.type.js";

import { normalizedRows, scoreLabelGroups } from "./clip-scoring.util.js";
import { CLIP_LOGIT_SCALE, VISION_MODEL_NAME, VISION_MODEL_CACHE_DIR } from "./clip.constants.js";

import type { Tensor } from "@huggingface/transformers";

import { resolve } from "node:path";
import {
  AutoProcessor,
  AutoTokenizer,
  RawImage,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
  env as transformersEnv,
} from "@huggingface/transformers";

const MODEL_CACHE_PATH = resolve(VISION_MODEL_CACHE_DIR);

transformersEnv.cacheDir = MODEL_CACHE_PATH;

interface ImageEncoder {
  processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
  model: Awaited<ReturnType<typeof CLIPVisionModelWithProjection.from_pretrained>>;
}

let imageEncoderPromise: Promise<ImageEncoder> | undefined;

/**
 * Prompt text to its normalized CLIP vector. Prompts are constants, so this fills once (at warm-up) and every scan
 * after that only runs the image model.
 */
const promptVectors = new Map<string, Float32Array>();

/** One inference at a time: onnxruntime already spreads each one across the CPU cores, so overlapping them only slows all. */
const runInference = createSerialQueue();

/** Loads the image side of CLIP once and shares the promise. A failed load is forgotten so the next call retries. */
async function loadImageEncoder(): Promise<ImageEncoder> {
  imageEncoderPromise ??= Promise.all([
    AutoProcessor.from_pretrained(VISION_MODEL_NAME, { cache_dir: MODEL_CACHE_PATH }),
    CLIPVisionModelWithProjection.from_pretrained(VISION_MODEL_NAME, { cache_dir: MODEL_CACHE_PATH }),
  ]).then(([processor, model]) => ({ processor, model }));

  try {
    return await imageEncoderPromise;
  } catch (error) {
    imageEncoderPromise = undefined;
    throw error;
  }
}

/**
 * Encodes the prompts that have no vector yet. The text model is loaded only for this and disposed straight after,
 * since nothing else needs it. Must run inside runInference.
 */
async function encodeMissingPrompts(prompts: readonly string[]): Promise<void> {
  const missing = [...new Set(prompts)].filter((prompt) => !promptVectors.has(prompt));
  if (missing.length === 0) {
    return;
  }

  const [tokenizer, textModel] = await Promise.all([
    AutoTokenizer.from_pretrained(VISION_MODEL_NAME, { cache_dir: MODEL_CACHE_PATH }),
    CLIPTextModelWithProjection.from_pretrained(VISION_MODEL_NAME, { cache_dir: MODEL_CACHE_PATH }),
  ]);

  try {
    const { text_embeds } = (await textModel(tokenizer(missing, { padding: true, truncation: true }))) as {
      text_embeds: Tensor;
    };

    normalizedRows(text_embeds.data as Float32Array, text_embeds.dims).forEach((vector, i) => {
      const prompt = missing[i];
      if (prompt !== undefined) {
        promptVectors.set(prompt, vector);
      }
    });
  } finally {
    await textModel.dispose();
  }
}

function allPrompts(groups: readonly LabelGroup[]): string[] {
  return groups.flatMap((group) => group.prompts);
}

/** Loads the image model and encodes every prompt at startup, so the first scan is not slow. Never throws. */
export async function warmUpImageClassifier(groups: readonly LabelGroup[]): Promise<void> {
  try {
    await runInference(async () => {
      await loadImageEncoder();
      await encodeMissingPrompts(allPrompts(groups));
    });
    logger.info({ model: VISION_MODEL_NAME, prompts: promptVectors.size }, "Image classifier ready");
  } catch (error) {
    logger.error({ err: error, model: VISION_MODEL_NAME }, "Failed to warm up the image classifier");
  }
}

/**
 * Scores the image against each group (see scoreLabelGroups). Scores add up to 1 and keep the order of `groups`.
 * Returns undefined if the model or the image fails.
 */
export async function classifyImage(image: Blob, groups: readonly LabelGroup[]): Promise<LabelScore[] | undefined> {
  try {
    return await runInference(async () => {
      const { processor, model } = await loadImageEncoder();
      await encodeMissingPrompts(allPrompts(groups));

      const { image_embeds } = (await model(await processor(await RawImage.fromBlob(image)))) as {
        image_embeds: Tensor;
      };
      const [imageVector] = normalizedRows(image_embeds.data as Float32Array, image_embeds.dims);
      if (!imageVector) {
        throw new Error("The vision model returned no embedding");
      }

      return scoreLabelGroups(imageVector, groups, promptVectors, CLIP_LOGIT_SCALE);
    });
  } catch (error) {
    logger.error({ err: error, model: VISION_MODEL_NAME }, "Image classification failed");
    return undefined;
  }
}
