import type { RedditPost } from "@infrastructure/reddit/reddit-post.type.js";

import { getPostedCopypastaIds } from "@core/services/copypasta-history.service.js";

import { DISCORD_MAX_MESSAGE_LENGTH } from "@shared/consts/config.constants.js";

import { COPYPASTA_MIN_LENGTH, COPYPASTA_MAX_LENGTH, COPYPASTA_MEMORY_DAYS } from "./copypasta.constants.js";

const DAY_MS = 24 * 60 * 60 * 1_000;

/** Removes Reddit superscript markup: ^(...). */
function cleanBody(selftext: string): string {
  return selftext.replace(/\^\(.*?\)\s?/gu, "").trim();
}

/**
 * Random post at least COPYPASTA_MIN_LENGTH long and not posted in the last COPYPASTA_MEMORY_DAYS.
 * Prefers posts up to COPYPASTA_MAX_LENGTH, which fit in one message.
 */
export async function pickCopypasta(posts: RedditPost[]): Promise<RedditPost | undefined> {
  const recentPostIds = new Set(await getPostedCopypastaIds(new Date(Date.now() - COPYPASTA_MEMORY_DAYS * DAY_MS)));

  const eligible = posts
    .map((post) => ({ ...post, selftext: cleanBody(post.selftext) }))
    .filter((post) => post.selftext.length >= COPYPASTA_MIN_LENGTH && !recentPostIds.has(post.id));

  const preferred = eligible.filter((post) => post.selftext.length <= COPYPASTA_MAX_LENGTH);
  const pool = preferred.length > 0 ? preferred : eligible;

  return pool[Math.floor(Math.random() * pool.length)];
}

/** Bold title and body, cut to fit one Discord message. */
export function formatCopypasta(post: RedditPost): string {
  const header = `**${post.title}**\n\n`;
  const room = DISCORD_MAX_MESSAGE_LENGTH - header.length;
  const body = room > 3 && post.selftext.length > room ? `${post.selftext.slice(0, room - 3)}...` : post.selftext;

  return `${header}${body}`.slice(0, DISCORD_MAX_MESSAGE_LENGTH);
}
