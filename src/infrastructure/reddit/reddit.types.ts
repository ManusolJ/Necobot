export interface RedditListingResponse {
  data?: {
    children?: {
      data?: {
        id?: string;
        title?: string;
        selftext?: string;
        stickied?: boolean;
        over_18?: boolean;
      };
    }[];
  };
}

export interface RedditPost {
  id: string;
  title: string;
  selftext: string;
}

export interface RedditSession {
  accessToken: string;
  expiresAt: number;
  deviceId: string;
  userAgent: string;
  loid: string | undefined;
  session: string | undefined;
}

export type RedditTimeframe = "hour" | "day" | "week" | "month" | "year" | "all";
