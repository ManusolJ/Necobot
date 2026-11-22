import { logger } from "@infrastructure/config/logger.config.js";

import { pickRandom } from "@shared/utils/pick-random.util.js";

import type { RedditSession } from "./reddit-session.type.js";

import {
  REDDIT_TOKEN_URL,
  ANDROID_CLIENT_ID,
  REDDIT_TIMEOUT_MS,
  ANDROID_OS_VERSIONS,
  REDDIT_MEDIA_CODECS,
  ANDROID_APP_VERSIONS,
  REDDIT_TOKEN_LEEWAY_MS,
  REDDIT_ERROR_BODY_LOG_LIMIT,
} from "./reddit.constants.js";

import { randomUUID } from "node:crypto";

let cachedSession: RedditSession | undefined;
let pendingSession: Promise<RedditSession | undefined> | undefined;

function randomQualityOfService(): string {
  return (Math.floor(Math.random() * 99_000 + 1_000) / 1_000).toFixed(3);
}

/** Headers Reddit's Android app sends with every request. */
export function buildAndroidHeaders(session: Omit<RedditSession, "accessToken" | "expiresAt">): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent": session.userAgent,
    "client-vendor-id": session.deviceId,
    "X-Reddit-Device-Id": session.deviceId,
    "x-reddit-compression": "1",
    "x-reddit-retry": "algo=no-retries",
    "x-reddit-qos": randomQualityOfService(),
    "x-reddit-media-codecs": REDDIT_MEDIA_CODECS,
  };

  if (session.loid) {
    headers["x-reddit-loid"] = session.loid;
  }

  if (session.session) {
    headers["x-reddit-session"] = session.session;
  }

  return headers;
}

/** Requests a logged-out token the way Reddit's Android app does, with a random device id and app version. */
async function mintSession(): Promise<RedditSession | undefined> {
  const deviceId = randomUUID();
  const appVersion = pickRandom(ANDROID_APP_VERSIONS);
  const osVersion = pickRandom(ANDROID_OS_VERSIONS);
  const userAgent = `Reddit/${appVersion}/Android ${String(osVersion)}`;

  try {
    const response = await fetch(REDDIT_TOKEN_URL, {
      method: "POST",
      headers: {
        ...buildAndroidHeaders({ deviceId, userAgent, loid: undefined, session: undefined }),
        Authorization: `Basic ${Buffer.from(`${ANDROID_CLIENT_ID}:`).toString("base64")}`,
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: JSON.stringify({ scopes: ["*", "email", "pii"] }),
      signal: AbortSignal.timeout(REDDIT_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = await response.text();
      logger.error(
        { status: response.status, body: body.slice(0, REDDIT_ERROR_BODY_LOG_LIMIT) },
        "Reddit token request failed",
      );
      return undefined;
    }

    const data = (await response.json()) as { access_token?: string; expires_in?: number };

    if (!data.access_token || typeof data.expires_in !== "number") {
      logger.error(
        { hasToken: Boolean(data.access_token), expiresInType: typeof data.expires_in },
        "Reddit token response was missing a token or an expiry",
      );
      return undefined;
    }

    return {
      accessToken: data.access_token,
      expiresAt: Date.now() + Math.max(data.expires_in * 1_000 - REDDIT_TOKEN_LEEWAY_MS, 0),
      deviceId,
      userAgent,
      loid: response.headers.get("x-reddit-loid") ?? undefined,
      session: response.headers.get("x-reddit-session") ?? undefined,
    };
  } catch (error) {
    logger.error({ err: error }, "Reddit token request errored");
    return undefined;
  }
}

/**
 * Returns the cached token, minting a new one when it is missing or about to expire. Calls made while a token is
 * being minted wait for that one instead of minting their own. Undefined if minting fails.
 */
export async function getSession(): Promise<RedditSession | undefined> {
  if (cachedSession && Date.now() < cachedSession.expiresAt) {
    return cachedSession;
  }

  pendingSession ??= mintSession()
    .then((session) => {
      cachedSession = session;
      return session;
    })
    .finally(() => {
      pendingSession = undefined;
    });

  return pendingSession;
}

/** Drops the cached token, e.g. after a 401. */
export function invalidateSession(): void {
  cachedSession = undefined;
}
