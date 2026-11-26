import type { LabelScore } from "./label-score.type.js";
import type { LabelGroup } from "./label-group.type.js";

/** Scales a vector to length 1, so a dot product between two of them is their cosine similarity. */
export function normalize(vector: Float32Array): Float32Array {
  let squares = 0;
  for (const value of vector) {
    squares += value * value;
  }

  const length = Math.sqrt(squares) || 1;

  return vector.map((value) => value / length);
}

/** Splits a [rows, width] embedding tensor into one normalized vector per row. */
export function normalizedRows(data: Float32Array, dims: readonly number[]): Float32Array[] {
  const [count = 0, width = 0] = dims;

  return Array.from({ length: count }, (_, row) => normalize(data.slice(row * width, (row + 1) * width)));
}

export function dot(left: Float32Array, right: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < left.length; i++) {
    sum += (left[i] ?? 0) * (right[i] ?? 0);
  }

  return sum;
}

/** The normalized mean of normalized vectors: CLIP's prompt ensembling. */
export function average(vectors: readonly Float32Array[]): Float32Array {
  const sum = new Float32Array(vectors[0]?.length ?? 0);
  for (const vector of vectors) {
    for (let i = 0; i < sum.length; i++) {
      sum[i] = (sum[i] ?? 0) + (vector[i] ?? 0);
    }
  }

  return normalize(sum);
}

export function softmax(logits: readonly number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map((logit) => Math.exp(logit - max));
  const total = exps.reduce((sum, value) => sum + value, 0);

  return exps.map((value) => value / total);
}

/**
 * Scores a normalized image vector against each group: the group's prompt vectors are averaged, compared with the
 * image, scaled by logitScale and turned into probabilities that add up to 1. Results keep the order of `groups`.
 * Throws if a prompt has no vector in `promptVectors`.
 */
export function scoreLabelGroups(
  imageVector: Float32Array,
  groups: readonly LabelGroup[],
  promptVectors: ReadonlyMap<string, Float32Array>,
  logitScale: number,
): LabelScore[] {
  const logits = groups.map((group) => {
    const vectors = group.prompts.map((prompt) => {
      const vector = promptVectors.get(prompt);
      if (!vector) {
        throw new Error(`No vector for prompt "${prompt}"`);
      }
      return vector;
    });

    return logitScale * dot(imageVector, average(vectors));
  });

  const probabilities = softmax(logits);

  return groups.map((group, i) => ({ label: group.label, score: probabilities[i] ?? 0 }));
}
