import type { VisionTagId } from "./vision-tag-id.type.js";

export interface VisionTag {
  id: VisionTagId;
  /** Summed score of this tag's prompts needed to report it. */
  minConfidence: number;
  prompts: readonly string[];
}
