import type { PieceType } from "./piece.type.js";

export interface GenerateOptions {
  name: string;
  type: PieceType;
  feature?: string | undefined;
  event?: string | undefined;
}
