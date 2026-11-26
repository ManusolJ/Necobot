import type { AttachmentBuilder } from "discord.js";

export type VisionTagId =
  | "cat"
  | "dog"
  | "fish"
  | "bird"
  | "snake"
  | "pizza"
  | "cheese"
  | "banana"
  | "chili_pepper"
  | "milk"
  | "energy_drink"
  | "necoarc"
  | "truck"
  | "dice"
  | "book"
  | "bed"
  | "car"
  | "plant"
  | "toilet"
  | "anime";

export interface VisionTag {
  id: VisionTagId;
  minConfidence: number;
  prompts: readonly string[];
}

export type VisionResult =
  { status: "tagged"; tagId: VisionTagId; confidence: number } | { status: "unknown" } | { status: "unavailable" };

export interface Inspection {
  result: VisionResult;
  file: AttachmentBuilder;
}
