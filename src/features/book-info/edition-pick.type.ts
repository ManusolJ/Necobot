import type { BookVolume } from "@infrastructure/books/book-volume.type.js";

export interface EditionPick {
  work: BookVolume;
  related: BookVolume[];
  edition: BookVolume | undefined;
}
