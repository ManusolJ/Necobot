/**
 * Scores the images in assets/image-recognition-test the way /scan does (same label groups, same scoring code),
 * shows what each one would be tagged as, suggests a minConfidence per tag and times the model.
 *
 * The expected tag comes from the file name (cat.jpg, cat-2.jpg) or from a sub-folder (cat/whatever.jpg).
 * Files or folders named unknown/none/other are images that should match no tag.
 *
 * Usage: npm run vision:calibrate [-- <folder>]
 * The first run downloads the CLIP text and vision models into .model-cache.
 */
import { normalizedRows, scoreLabelGroups } from "@infrastructure/ai/clip-scoring.util.js";
import { CLIP_LOGIT_SCALE, VISION_MODEL_NAME, VISION_MODEL_CACHE_DIR } from "@infrastructure/ai/clip.constants.js";

import type { VisionTagId } from "@features/vision/vision-tag-id.type.js";

import { VISION_TAGS, VISION_LABEL_GROUPS } from "@features/vision/vision.constants.js";

import type { Tensor } from "@huggingface/transformers";

import { fileURLToPath } from "node:url";
import { performance } from "node:perf_hooks";
import { readdirSync, statSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import {
  env,
  RawImage,
  AutoTokenizer,
  AutoProcessor,
  CLIPTextModelWithProjection,
  CLIPVisionModelWithProjection,
} from "@huggingface/transformers";

type Expected = VisionTagId | "unknown";

interface ImageResult {
  file: string;
  expected: Expected | undefined;
  scores: Map<string, number>;
}

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const UNKNOWN_NAMES = new Set(["unknown", "none", "other"]);
const ALIASES: Record<string, VisionTagId> = {
  chilli: "chili_pepper",
  chili: "chili_pepper",
  monster: "energy_drink",
  "neco-arc": "necoarc",
};

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const imageDir = resolve(repoRoot, process.argv[2] ?? "assets/image-recognition-test");
const tagIds = new Set<string>(VISION_TAGS.map((tag) => tag.id));

env.cacheDir = resolve(repoRoot, VISION_MODEL_CACHE_DIR);

function write(line = ""): void {
  process.stdout.write(`${line}\n`);
}

function expectedFor(file: string): Expected | undefined {
  const folder = basename(dirname(file)).toLowerCase();
  const stem = basename(file, extname(file))
    .toLowerCase()
    .replace(/[-_ ]?\d+$/u, "");

  for (const name of [folder, stem]) {
    if (UNKNOWN_NAMES.has(name)) {
      return "unknown";
    }
    const id = ALIASES[name] ?? name.replaceAll("-", "_");
    if (tagIds.has(id)) {
      return id as VisionTagId;
    }
  }
  return undefined;
}

function listImages(dir: string): string[] {
  return readdirSync(dir)
    .map((name) => join(dir, name))
    .flatMap((path) => (statSync(path).isDirectory() ? listImages(path) : [path]))
    .filter((path) => IMAGE_EXTENSIONS.has(extname(path).toLowerCase()))
    .sort();
}

function pad(value: string | number, width: number): string {
  return (typeof value === "number" ? value.toFixed(2) : value).padEnd(width);
}

/** The tag /scan would report: the best tag if it reaches its minConfidence, otherwise unknown. */
function verdict(scores: ReadonlyMap<string, number>): { tag: Expected; best: string; score: number } {
  const ranked = VISION_TAGS.map((tag) => ({ tag, score: scores.get(tag.id) ?? 0 })).sort((a, b) => b.score - a.score);
  const top = ranked[0];
  if (!top) {
    return { tag: "unknown", best: "-", score: 0 };
  }

  return { tag: top.score >= top.tag.minConfidence ? top.tag.id : "unknown", best: top.tag.id, score: top.score };
}

async function main(): Promise<void> {
  const files = listImages(imageDir);
  if (files.length === 0) {
    throw new Error(`No images in ${imageDir}`);
  }

  write(`Loading ${VISION_MODEL_NAME} (first run downloads it into ${VISION_MODEL_CACHE_DIR})...`);
  const [tokenizer, processor, textModel, visionModel] = await Promise.all([
    AutoTokenizer.from_pretrained(VISION_MODEL_NAME),
    AutoProcessor.from_pretrained(VISION_MODEL_NAME),
    CLIPTextModelWithProjection.from_pretrained(VISION_MODEL_NAME),
    CLIPVisionModelWithProjection.from_pretrained(VISION_MODEL_NAME),
  ]);

  // What the bot does once at warm-up.
  const prompts = [...new Set(VISION_LABEL_GROUPS.flatMap((group) => group.prompts))];
  const textStart = performance.now();
  const { text_embeds } = (await textModel(tokenizer(prompts, { padding: true, truncation: true }))) as {
    text_embeds: Tensor;
  };
  const textMs = performance.now() - textStart;
  const promptVectors = new Map(
    normalizedRows(text_embeds.data as Float32Array, text_embeds.dims).map((vector, i) => [prompts[i] ?? "", vector]),
  );

  // What the bot does on each scan.
  const results: ImageResult[] = [];
  let imageMs = 0;
  for (const file of files) {
    const image = await RawImage.read(file);
    const imageStart = performance.now();
    const { image_embeds } = (await visionModel(await processor(image))) as { image_embeds: Tensor };
    const [imageVector] = normalizedRows(image_embeds.data as Float32Array, image_embeds.dims);
    if (!imageVector) {
      throw new Error(`No embedding for ${file}`);
    }
    const scores = scoreLabelGroups(imageVector, VISION_LABEL_GROUPS, promptVectors, CLIP_LOGIT_SCALE);
    imageMs += performance.now() - imageStart;

    results.push({
      file: relative(imageDir, file),
      expected: expectedFor(file),
      scores: new Map(scores.map(({ label, score }) => [label, score])),
    });
  }

  const width = Math.max(...results.map((result) => result.file.length)) + 2;

  write();
  write("RESULTS (as /scan would answer, with the current minConfidence)");
  write(`${pad("image", width)}${pad("expected", 14)}${pad("result", 14)}${pad("score", 7)}best label overall`);
  let correct = 0;
  for (const { file, expected, scores } of results) {
    const { tag, best, score } = verdict(scores);
    const [topLabel, topScore] = [...scores].sort(([, a], [, b]) => b - a)[0] ?? ["?", 0];
    const ok = tag === expected;
    correct += ok ? 1 : 0;
    const note = ok ? "" : tag === "unknown" ? `   <-- wrong (best tag ${best})` : "   <-- wrong";
    write(
      `${pad(file, width)}${pad(expected ?? "?", 14)}${pad(tag, 14)}${pad(score, 7)}` +
        `${topLabel} (${topScore.toFixed(2)})${note}`,
    );
  }
  write(`${correct}/${results.length} correct`);

  write();
  write("SUGGESTED minConfidence");
  write(`${pad("tag", 14)}${pad("now", 6)}${pad("own min", 9)}${pad("others max", 12)}suggestion`);
  for (const tag of VISION_TAGS) {
    const own = results.filter((result) => result.expected === tag.id).map((result) => result.scores.get(tag.id) ?? 0);
    const others = results
      .filter((result) => result.expected !== tag.id)
      .map((result) => result.scores.get(tag.id) ?? 0);
    const ownMin = own.length > 0 ? Math.min(...own) : undefined;
    const othersMax = others.length > 0 ? Math.max(...others) : 0;
    const suggestion =
      ownMin === undefined
        ? "no test image"
        : ownMin > othersMax
          ? ((ownMin + othersMax) / 2).toFixed(2)
          : "overlaps another image: add prompts or distractors";
    write(`${pad(tag.id, 14)}${pad(tag.minConfidence, 6)}${pad(ownMin ?? "-", 9)}${pad(othersMax, 12)}${suggestion}`);
  }

  write();
  write("TIMING (CPU, this machine)");
  write(`encoding all ${prompts.length} prompts (once, at warm-up): ${textMs.toFixed(0)} ms`);
  write(`per scan:                                  ${(imageMs / results.length).toFixed(0)} ms`);
}

await main();
