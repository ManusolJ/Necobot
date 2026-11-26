import {
  dot,
  average,
  softmax,
  normalize,
  normalizedRows,
  scoreLabelGroups,
} from "@infrastructure/ai/clip-scoring.util.js";

import { describe, expect, it } from "vitest";

function vector(...values: number[]): Float32Array {
  return new Float32Array(values);
}

describe("clip scoring maths", () => {
  it("normalizes a vector to length 1 and leaves a zero vector alone", () => {
    expect([...normalize(vector(3, 4))]).toEqual([expect.closeTo(0.6), expect.closeTo(0.8)]);
    expect([...normalize(vector(0, 0))]).toEqual([0, 0]);
  });

  it("splits a [rows, width] tensor into normalized rows", () => {
    const rows = normalizedRows(vector(2, 0, 0, 5), [2, 2]);

    expect(rows.map((row) => [...row])).toEqual([
      [1, 0],
      [0, 1],
    ]);
  });

  it("averages vectors into a normalized mean", () => {
    const mean = average([vector(1, 0), vector(0, 1)]);

    expect([...mean]).toEqual([expect.closeTo(Math.SQRT1_2), expect.closeTo(Math.SQRT1_2)]);
  });

  it("turns logits into probabilities that add up to 1, even for large logits", () => {
    const probabilities = softmax([100, 100, 0]);

    expect(probabilities[0]).toBeCloseTo(0.5);
    expect(probabilities[1]).toBeCloseTo(0.5);
    expect(probabilities.reduce((sum, value) => sum + value, 0)).toBeCloseTo(1);
  });

  it("computes cosine similarity for normalized vectors", () => {
    expect(dot(vector(1, 0), vector(0, 1))).toBe(0);
    expect(dot(vector(1, 0), vector(1, 0))).toBe(1);
  });
});

describe("scoreLabelGroups", () => {
  const promptVectors = new Map([
    ["cat a", vector(1, 0)],
    ["cat b", vector(1, 0)],
    ["cat c", vector(1, 0)],
    ["dog", vector(0, 1)],
  ]);

  it("scores each group in order and gives the matching one most of the probability", () => {
    const scores = scoreLabelGroups(
      vector(1, 0),
      [
        { label: "dog", prompts: ["dog"] },
        { label: "cat", prompts: ["cat a"] },
      ],
      promptVectors,
      100,
    );

    expect(scores.map((score) => score.label)).toEqual(["dog", "cat"]);
    expect(scores[1]?.score).toBeGreaterThan(0.99);
  });

  // The reason for averaging: three identical prompts must not beat one.
  it("does not reward a group for having more prompts", () => {
    const image = normalize(vector(1, 1));
    const scores = scoreLabelGroups(
      image,
      [
        { label: "cat", prompts: ["cat a", "cat b", "cat c"] },
        { label: "dog", prompts: ["dog"] },
      ],
      promptVectors,
      100,
    );

    expect(scores[0]?.score).toBeCloseTo(0.5);
    expect(scores[1]?.score).toBeCloseTo(0.5);
  });

  it("throws when a prompt was never encoded", () => {
    expect(() => scoreLabelGroups(vector(1, 0), [{ label: "x", prompts: ["missing"] }], promptVectors, 100)).toThrow(
      /missing/u,
    );
  });
});
