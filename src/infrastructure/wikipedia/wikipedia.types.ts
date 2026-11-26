export interface WikidataEntitiesResponse {
  entities?: Record<
    string,
    {
      sitelinks?: Record<
        string,
        {
          title?: string;
        }
      >;
    }
  >;
}

export interface WikidataSearchResponse {
  query?: {
    search?: {
      title?: string;
    }[];
  };
}

export interface WikipediaSummaryResponse {
  type?: string;
  title?: string;
  extract?: string;
  thumbnail?: { source?: string };
  content_urls?: { desktop?: { page?: string } };
}

export interface WorkSummary {
  title: string;
  extract: string;
  language: string;
  url: string | undefined;
  thumbnail: string | undefined;
}
