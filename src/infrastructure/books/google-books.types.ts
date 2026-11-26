export interface GoogleBooksResponse {
  items?: GoogleBooksVolume[];
}

export interface GoogleBooksVolume {
  id?: string;
  volumeInfo?: GoogleBooksVolumeInfo;
}

export interface GoogleBooksVolumeInfo {
  title?: string;
  subtitle?: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  description?: string;
  pageCount?: number;
  categories?: string[];
  averageRating?: number;
  ratingsCount?: number;
  language?: string;
  infoLink?: string;
  imageLinks?: { thumbnail?: string };
  industryIdentifiers?: { type?: string; identifier?: string }[];
}

export interface BookVolume {
  id: string;
  title: string;
  subtitle: string | undefined;
  authors: string[];
  publisher: string | undefined;
  publishedDate: string | undefined;
  description: string | undefined;
  pageCount: number | undefined;
  categories: string[];
  averageRating: number | undefined;
  ratingsCount: number | undefined;
  language: string | undefined;
  isbn: string | undefined;
  thumbnail: string | undefined;
  link: string | undefined;
}
