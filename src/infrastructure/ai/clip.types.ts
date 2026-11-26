/** A label an image is scored against. Its prompts are averaged into one vector, so more prompts do not mean a higher score. */
export interface LabelGroup {
  label: string;
  prompts: readonly string[];
}

export interface LabelScore {
  label: string;
  score: number;
}
