import type { BookVolume } from "@infrastructure/books/google-books.types.js";

export interface BookRequest {
  title: string;
  language: string;
  author: string | undefined;
}

export interface BookDetails {
  title: string;
  authors: string[];
  categories: string[];
  isbn: string | undefined;
  link: string | undefined;
  subtitle: string | undefined;
  publisher: string | undefined;
  pageCount: number | undefined;
  thumbnail: string | undefined;
  ratingsCount: number | undefined;
  averageRating: number | undefined;
  publishedDate: string | undefined;
  synopsis: BookSynopsis | undefined;
  source: "google_books" | "wikipedia";
}

export interface BookSynopsis {
  text: string;
  url: string | undefined;
  language: string | undefined;
  source: "google_books" | "wikipedia";
}

export type BookLookup = { status: "found"; book: BookDetails } | { status: "not_found" } | { status: "unavailable" };

export interface EditionPick {
  work: BookVolume;
  related: BookVolume[];
  edition: BookVolume | undefined;
}
