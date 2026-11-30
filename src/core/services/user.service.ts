import { db } from "@infrastructure/database/client.js";
import { GuildUserPersistError } from "@infrastructure/errors/domain.errors.js";

import type { Birthday, GuildUser, QuestAdvance } from "@core/types/user.types.js";

import {
  findGuildUser,
  recordBegAttempt,
  applyGuildUserDelta,
  recordMonsterDrink,
  setGuildUserBirthday,
  deductGuildUserPoints,
  setGuildUserExclusion,
  findGuildUsersByBirthday,
  setGuildUserUwufication,
  claimGuildUserBirthdayGift,
  consumeGuildUserUwufication,
  restoreGuildUserUwufication,
  claimGuildUserDailyBeg,
  claimGuildUserDailyDrink,
  setGuildUserLastDrunkAt,
  claimGuildUserBirthdayWarning,
  findGuildUserExcludedAt,
  findGuildUserUwufiedMessagesLeft,
  lockGuildUserBalances,
  advanceGuildUserQuest,
} from "@core/repositories/user.repository.js";

import { nowInBotZone } from "@shared/utils/calendar.util.js";

// Point functions:
// - grantPoints: a reward from the bot; counts as historical points.
// - creditPoints: a plain credit (refunds, payouts); not counted.
// - subtractPointsFromUser: takes points only if the balance covers them.
// - recordX: applies a feature's points and bumps its counter on /profile.
// Functions that return a member throw GuildUserPersistError when the write returned nothing.

function orThrow(result: GuildUser | undefined, guildId: string, userId: string): GuildUser {
  if (!result) {
    throw new GuildUserPersistError(guildId, userId);
  }

  return result;
}

export async function getGuildUser(guildId: string, userId: string): Promise<GuildUser | undefined> {
  return findGuildUser(guildId, userId);
}

/** Runs on every command and many messages, so it reads one column instead of the whole member. */
export async function isUserExcluded(guildId: string, userId: string): Promise<boolean> {
  return (await findGuildUserExcludedAt(guildId, userId)) != null;
}

/** Runs on every message, so it reads one column instead of the whole member. */
export async function isUserUwufied(guildId: string, userId: string): Promise<boolean> {
  return ((await findGuildUserUwufiedMessagesLeft(guildId, userId)) ?? 0) > 0;
}

export async function setUserExclusion(guildId: string, userId: string, excluded: boolean): Promise<GuildUser> {
  return orThrow(await setGuildUserExclusion(guildId, userId, excluded ? new Date() : null), guildId, userId);
}

export async function setUserUwufication(
  guildId: string,
  userId: string,
  numberOfMessages: number,
): Promise<GuildUser> {
  return orThrow(await setGuildUserUwufication(guildId, userId, numberOfMessages), guildId, userId);
}

export async function consumeUwufiedMessage(guildId: string, userId: string): Promise<boolean> {
  return (await consumeGuildUserUwufication(guildId, userId)) !== undefined;
}

export async function restoreUwufiedMessage(guildId: string, userId: string): Promise<void> {
  await restoreGuildUserUwufication(guildId, userId);
}

export async function setUserBirthday(guildId: string, userId: string, birthday: Birthday): Promise<GuildUser> {
  return orThrow(await setGuildUserBirthday(guildId, userId, birthday), guildId, userId);
}

export async function getUsersWithBirthday(keys: readonly Birthday[]): Promise<GuildUser[]> {
  return findGuildUsersByBirthday(keys);
}

/** True if this call paid this year's gift. */
export async function claimBirthdayGift(
  guildId: string,
  userId: string,
  year: number,
  points: number,
): Promise<boolean> {
  return (await claimGuildUserBirthdayGift(guildId, userId, year, points)) !== undefined;
}

/** True if this call claimed this year's warning. */
export async function claimBirthdayWarning(guildId: string, userId: string, year: number): Promise<boolean> {
  return (await claimGuildUserBirthdayWarning(guildId, userId, year)) !== undefined;
}

/** Takes the penalty, which may leave the balance negative, and counts the mine. */
export async function recordMineHit(guildId: string, userId: string, pointPenalty: number): Promise<GuildUser> {
  return orThrow(
    await applyGuildUserDelta({
      guildId,
      userId,
      deltas: {
        points: -pointPenalty,
        activatedMines: 1,
      },
    }),
    guildId,
    userId,
  );
}

export async function recordBeg(guildId: string, userId: string, pointsEarned: number): Promise<GuildUser> {
  return orThrow(await recordBegAttempt({ guildId, userId, pointsEarned }), guildId, userId);
}

/** Midnight in BOT_TIMEZONE. Daily cooldowns reset then. */
function startOfToday(): Date {
  return nowInBotZone().startOf("day").toJSDate();
}

/**
 * Uses today's /monster-time attempt. Returns the previous stamp for releaseDailyDrink, or undefined if
 * today was already used.
 */
export async function claimDailyDrink(guildId: string, userId: string): Promise<{ previous: Date | null } | undefined> {
  const previous = (await findGuildUser(guildId, userId))?.lastDrunkAt ?? null;

  return (await claimGuildUserDailyDrink(guildId, userId, startOfToday())) ? { previous } : undefined;
}

/** Hands today's attempt back by restoring the previous stamp. */
export async function releaseDailyDrink(guildId: string, userId: string, previous: Date | null): Promise<void> {
  await setGuildUserLastDrunkAt(guildId, userId, previous);
}

/** Claims today's beg attempt. False means the user already begged today. */
export async function claimDailyBeg(guildId: string, userId: string): Promise<boolean> {
  return (await claimGuildUserDailyBeg(guildId, userId, startOfToday())) !== undefined;
}

export async function recordDrink(guildId: string, userId: string, pointsDelta: number): Promise<GuildUser> {
  return orThrow(await recordMonsterDrink({ guildId, userId, pointsDelta }), guildId, userId);
}

export async function recordScan(guildId: string, userId: string): Promise<GuildUser> {
  return orThrow(
    await applyGuildUserDelta({
      guildId,
      userId,
      deltas: {
        scannedThings: 1,
      },
    }),
    guildId,
    userId,
  );
}

export async function recordSlap(guildId: string, userId: string): Promise<GuildUser> {
  return orThrow(
    await applyGuildUserDelta({
      guildId,
      userId,
      deltas: {
        timesSlapped: 1,
      },
    }),
    guildId,
    userId,
  );
}

export async function subtractPointsFromUser(
  guildId: string,
  userId: string,
  points: number,
): Promise<GuildUser | undefined> {
  return deductGuildUserPoints(guildId, userId, points);
}

/**
 * Moves points between members in one transaction. Returns the sender's row, or undefined if they cannot cover it.
 * The receiver's historical points do not change.
 */
export async function transferPoints(
  guildId: string,
  fromId: string,
  toId: string,
  points: number,
): Promise<GuildUser | undefined> {
  return db.transaction(async (tx) => {
    await lockGuildUserBalances(guildId, [fromId, toId], tx);

    const charged = await deductGuildUserPoints(guildId, fromId, points, tx);

    if (!charged) {
      return undefined;
    }

    if (!(await applyGuildUserDelta({ guildId, userId: toId, deltas: { points } }, tx))) {
      throw new GuildUserPersistError(guildId, toId);
    }

    return charged;
  });
}

export async function creditPoints(guildId: string, userId: string, points: number): Promise<GuildUser> {
  return orThrow(
    await applyGuildUserDelta({
      guildId,
      userId,
      deltas: { points },
    }),
    guildId,
    userId,
  );
}

export async function grantPoints(guildId: string, userId: string, points: number): Promise<GuildUser> {
  return orThrow(
    await applyGuildUserDelta({
      guildId,
      userId,
      deltas: { points, historicalPoints: points },
    }),
    guildId,
    userId,
  );
}

/**
 * Takes floor(points × percent). The balance is locked while the share is worked out, so nothing can change it
 * in between. Returns undefined when there is nothing to take.
 */
export async function confiscatePointsPercent(
  guildId: string,
  userId: string,
  percent: number,
): Promise<{ taken: number; user: GuildUser } | undefined> {
  return db.transaction(async (tx) => {
    const [balance] = await lockGuildUserBalances(guildId, [userId], tx);
    const taken = balance && balance.points > 0 ? Math.floor(balance.points * percent) : 0;

    if (taken <= 0) {
      return undefined;
    }

    const user = await deductGuildUserPoints(guildId, userId, taken, tx);

    return user ? { taken, user } : undefined;
  });
}

/**
 * Adds progress to the member's quest that started at `startedAt`, and completes it (paying `reward` as historical
 * points) when it reaches `goal`. A quest already completed is left alone.
 */
export async function advanceQuest(
  guildId: string,
  userId: string,
  quest: { startedAt: Date; amount: number; goal: number; reward: number },
): Promise<QuestAdvance> {
  return advanceGuildUserQuest({ guildId, userId, ...quest });
}
