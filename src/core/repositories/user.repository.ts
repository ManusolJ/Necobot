import type { DbExecutor } from "@infrastructure/database/client.js";

import { db } from "@infrastructure/database/client.js";
import { userData, userState, userStats } from "@infrastructure/database/schema/user.schema.js";

import type { Birthday, GuildUser, QuestAdvance } from "@core/types/user.types.js";

import type { SQL } from "drizzle-orm";
import type { PgTable, PgUpdateSetSource } from "drizzle-orm/pg-core";

import { and, asc, eq, gt, gte, inArray, isNull, lt, ne, or, sql } from "drizzle-orm";

// A guild member is three rows: user_data, user_state and user_stats. Writes go through writeGuildUser,
// which creates any missing row, so the three always exist together.

type UserTable = typeof userData | typeof userState | typeof userStats;

type DailyStampColumn = typeof userState.lastDrunkAt | typeof userState.lastBeggedAt;

interface GuildUserCounterDeltas {
  points?: number;
  timesBegged?: number;
  timesSlapped?: number;
  scannedThings?: number;
  activatedMines?: number;
  monstersDrunk?: number;
  historicalPoints?: number;
}

/**
 * values: inserted for a new row. set: applied to an existing row (defaults to values).
 * setWhere: the update to an existing row only runs when this holds.
 */
interface RowWrite<TTable extends UserTable> {
  values: Omit<TTable["$inferInsert"], "guildId" | "userId">;
  set?: PgUpdateSetSource<TTable>;
  setWhere?: SQL;
}

interface GuildUserWrite {
  data?: RowWrite<typeof userData> | undefined;
  state?: RowWrite<typeof userState> | undefined;
  stats?: RowWrite<typeof userStats> | undefined;
}

const STATS_COUNTERS = ["timesBegged", "timesSlapped", "scannedThings", "activatedMines", "monstersDrunk"] as const;

const GUILD_USER_COLUMNS = {
  guildId: userData.guildId,
  userId: userData.userId,
  birthdayDay: userData.birthdayDay,
  birthdayMonth: userData.birthdayMonth,
  birthdayCheeredYear: userData.birthdayCheeredYear,
  birthdayWarnedYear: userData.birthdayWarnedYear,
  excludedAt: userData.excludedAt,
  points: userState.points,
  uwufiedMessagesLeft: userState.uwufiedMessagesLeft,
  lastBeggedAt: userState.lastBeggedAt,
  lastDrunkAt: userState.lastDrunkAt,
  questProgress: userState.questProgress,
  questProgressAt: userState.questProgressAt,
  questCompletedAt: userState.questCompletedAt,
  historicalPoints: userStats.historicalPoints,
  timesBegged: userStats.timesBegged,
  timesSlapped: userStats.timesSlapped,
  scannedThings: userStats.scannedThings,
  activatedMines: userStats.activatedMines,
  monstersDrunk: userStats.monstersDrunk,
  questsCompleted: userStats.questsCompleted,
  gambledPoints: userStats.gambledPoints,
};

function memberOf(table: UserTable, guildId: string, userId: string): SQL | undefined {
  return and(eq(table.guildId, guildId), eq(table.userId, userId));
}

function selectGuildUsers(executor: DbExecutor) {
  return executor
    .select(GUILD_USER_COLUMNS)
    .from(userData)
    .innerJoin(userState, and(eq(userState.guildId, userData.guildId), eq(userState.userId, userData.userId)))
    .innerJoin(userStats, and(eq(userStats.guildId, userData.guildId), eq(userStats.userId, userData.userId)));
}

/** Returns false when setWhere blocked the update. */
async function upsertRow<TTable extends UserTable>(
  executor: DbExecutor,
  table: TTable,
  guildId: string,
  userId: string,
  write: RowWrite<TTable> | undefined,
): Promise<boolean> {
  const target: PgTable = table;

  if (!write) {
    await executor.insert(target).values({ guildId, userId }).onConflictDoNothing();

    return true;
  }

  const set: Record<string, unknown> = write.set ?? write.values;

  const written = await executor
    .insert(target)
    .values({ guildId, userId, ...write.values })
    .onConflictDoUpdate({
      target: [table.guildId, table.userId],
      set,
      ...(write.setWhere ? { setWhere: write.setWhere } : {}),
    })
    .returning({ userId: table.userId });

  return written.length > 0;
}

/**
 * Upserts the three rows in one transaction and returns the member.
 * Returns undefined when a guarded write (setWhere) did not apply.
 */
async function writeGuildUser(
  guildId: string,
  userId: string,
  write: GuildUserWrite,
  executor: DbExecutor,
): Promise<GuildUser | undefined> {
  return executor.transaction(async (tx) => {
    const data = await upsertRow(tx, userData, guildId, userId, write.data);
    const state = await upsertRow(tx, userState, guildId, userId, write.state);
    const stats = await upsertRow(tx, userStats, guildId, userId, write.stats);

    if (!data || !state || !stats) {
      return undefined;
    }

    return findGuildUser(guildId, userId, tx);
  });
}

export async function findGuildUser(
  guildId: string,
  userId: string,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const [row] = await selectGuildUsers(executor).where(memberOf(userData, guildId, userId));

  return row;
}

/** The member's exclusion stamp, read from user_data alone. Undefined when the member has no row. */
export async function findGuildUserExcludedAt(
  guildId: string,
  userId: string,
  executor: DbExecutor = db,
): Promise<Date | null | undefined> {
  const [row] = await executor
    .select({ excludedAt: userData.excludedAt })
    .from(userData)
    .where(memberOf(userData, guildId, userId));

  return row?.excludedAt;
}

/** The member's uwufied-message counter, read from user_state alone. Undefined when the member has no row. */
export async function findGuildUserUwufiedMessagesLeft(
  guildId: string,
  userId: string,
  executor: DbExecutor = db,
): Promise<number | undefined> {
  const [row] = await executor
    .select({ uwufiedMessagesLeft: userState.uwufiedMessagesLeft })
    .from(userState)
    .where(memberOf(userState, guildId, userId));

  return row?.uwufiedMessagesLeft;
}

/**
 * Locks the members' balances until the transaction ends. Locks are always taken in user id order, so two
 * transactions touching the same members wait for each other instead of deadlocking. Members with no row are
 * skipped. Must run inside a transaction.
 */
export async function lockGuildUserBalances(
  guildId: string,
  userIds: readonly string[],
  executor: DbExecutor,
): Promise<{ userId: string; points: number }[]> {
  if (userIds.length === 0) {
    return [];
  }

  return executor
    .select({ userId: userState.userId, points: userState.points })
    .from(userState)
    .where(and(eq(userState.guildId, guildId), inArray(userState.userId, [...new Set(userIds)])))
    .orderBy(asc(userState.userId))
    .for("update");
}

/** Takes points only if the balance covers them. Returns undefined otherwise, or when the member has no row. */
export async function deductGuildUserPoints(
  guildId: string,
  userId: string,
  amount: number,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const [charged] = await executor
    .update(userState)
    .set({ points: sql`${userState.points} - ${amount}` })
    .where(and(memberOf(userState, guildId, userId), gte(userState.points, amount)))
    .returning({ userId: userState.userId });

  return charged ? findGuildUser(guildId, userId, executor) : undefined;
}

/**
 * Adds each delta to the member's counters, creating the member if needed.
 * A new member starts at max(0, delta) points, so nobody is created in debt.
 */
export async function applyGuildUserDelta(
  input: {
    guildId: string;
    userId: string;
    deltas: GuildUserCounterDeltas;
  },
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const { guildId, userId, deltas } = input;

  const state: RowWrite<typeof userState> | undefined =
    deltas.points === undefined
      ? undefined
      : {
          values: { points: Math.max(0, deltas.points) },
          set: { points: sql`${userState.points} + ${deltas.points}` },
        };

  const statsValues: RowWrite<typeof userStats>["values"] = {};
  const statsSet: PgUpdateSetSource<typeof userStats> = {};

  if (deltas.historicalPoints !== undefined) {
    statsValues.historicalPoints = Math.max(0, deltas.historicalPoints);
    statsSet.historicalPoints = sql`${userStats.historicalPoints} + ${deltas.historicalPoints}`;
  }

  for (const counter of STATS_COUNTERS) {
    const delta = deltas[counter];

    if (delta !== undefined) {
      statsValues[counter] = delta;
      statsSet[counter] = sql`${userStats[counter]} + ${delta}`;
    }
  }

  const stats = Object.keys(statsSet).length === 0 ? undefined : { values: statsValues, set: statsSet };

  return writeGuildUser(guildId, userId, { state, stats }, executor);
}

export async function setGuildUserExclusion(
  guildId: string,
  userId: string,
  excludedAt: Date | null,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  return writeGuildUser(guildId, userId, { data: { values: { excludedAt } } }, executor);
}

/** Sets how many of the member's next messages get uwufied. Replaces the count, does not add to it. */
export async function setGuildUserUwufication(
  guildId: string,
  userId: string,
  numberOfMessages: number,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  return writeGuildUser(guildId, userId, { state: { values: { uwufiedMessagesLeft: numberOfMessages } } }, executor);
}

/** Uses one uwufied message. Returns undefined when none were left. */
export async function consumeGuildUserUwufication(
  guildId: string,
  userId: string,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const [consumed] = await executor
    .update(userState)
    .set({ uwufiedMessagesLeft: sql`${userState.uwufiedMessagesLeft} - 1` })
    .where(and(memberOf(userState, guildId, userId), gt(userState.uwufiedMessagesLeft, 0)))
    .returning({ userId: userState.userId });

  return consumed ? findGuildUser(guildId, userId, executor) : undefined;
}

/** Gives back one uwufied message after a failed rewrite. */
export async function restoreGuildUserUwufication(
  guildId: string,
  userId: string,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const [restored] = await executor
    .update(userState)
    .set({ uwufiedMessagesLeft: sql`${userState.uwufiedMessagesLeft} + 1` })
    .where(memberOf(userState, guildId, userId))
    .returning({ userId: userState.userId });

  return restored ? findGuildUser(guildId, userId, executor) : undefined;
}

export async function setGuildUserBirthday(
  guildId: string,
  userId: string,
  birthday: Birthday,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  return writeGuildUser(
    guildId,
    userId,
    { data: { values: { birthdayDay: birthday.day, birthdayMonth: birthday.month } } },
    executor,
  );
}

/** Members of every guild whose birthday matches one of the keys. Excluded members are left out. */
export async function findGuildUsersByBirthday(
  keys: readonly Birthday[],
  executor: DbExecutor = db,
): Promise<GuildUser[]> {
  if (keys.length === 0) {
    return [];
  }

  const matches = keys.map((key) => and(eq(userData.birthdayDay, key.day), eq(userData.birthdayMonth, key.month)));

  return selectGuildUsers(executor).where(and(or(...matches), isNull(userData.excludedAt)));
}

/** Stamps the year and credits the gift in one transaction. Returns undefined if this year was already paid. */
export async function claimGuildUserBirthdayGift(
  guildId: string,
  userId: string,
  year: number,
  points: number,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  return executor.transaction(async (tx) => {
    const [claimed] = await tx
      .update(userData)
      .set({ birthdayCheeredYear: year })
      .where(
        and(
          memberOf(userData, guildId, userId),
          or(isNull(userData.birthdayCheeredYear), ne(userData.birthdayCheeredYear, year)),
        ),
      )
      .returning({ userId: userData.userId });

    if (!claimed) {
      return undefined;
    }

    await tx
      .update(userState)
      .set({ points: sql`${userState.points} + ${points}` })
      .where(memberOf(userState, guildId, userId));

    await tx
      .update(userStats)
      .set({ historicalPoints: sql`${userStats.historicalPoints} + ${points}` })
      .where(memberOf(userStats, guildId, userId));

    return findGuildUser(guildId, userId, tx);
  });
}

/** Stamps the warning year. Returns undefined if this year's warning was already claimed. */
export async function claimGuildUserBirthdayWarning(
  guildId: string,
  userId: string,
  year: number,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const [claimed] = await executor
    .update(userData)
    .set({ birthdayWarnedYear: year })
    .where(
      and(
        memberOf(userData, guildId, userId),
        or(isNull(userData.birthdayWarnedYear), ne(userData.birthdayWarnedYear, year)),
      ),
    )
    .returning({ userId: userData.userId });

  return claimed ? findGuildUser(guildId, userId, executor) : undefined;
}

function notStampedSince(column: DailyStampColumn, since: Date): SQL {
  return sql`(${isNull(column)} OR ${lt(column, since)})`;
}

/** Stamps today's /monster-time attempt. Returns undefined if one was already stamped since startOfDay. */
export async function claimGuildUserDailyDrink(
  guildId: string,
  userId: string,
  startOfDay: Date,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  return writeGuildUser(
    guildId,
    userId,
    {
      state: {
        values: { lastDrunkAt: new Date() },
        setWhere: notStampedSince(userState.lastDrunkAt, startOfDay),
      },
    },
    executor,
  );
}

/** Overwrites the /monster-time stamp. Used to hand an attempt back. */
export async function setGuildUserLastDrunkAt(
  guildId: string,
  userId: string,
  at: Date | null,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const [updated] = await executor
    .update(userState)
    .set({ lastDrunkAt: at })
    .where(memberOf(userState, guildId, userId))
    .returning({ userId: userState.userId });

  return updated ? findGuildUser(guildId, userId, executor) : undefined;
}

/** Stamps today's /beg. Returns undefined if one was already stamped since startOfDay. */
export async function claimGuildUserDailyBeg(
  guildId: string,
  userId: string,
  startOfDay: Date,
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  return writeGuildUser(
    guildId,
    userId,
    {
      state: {
        values: { lastBeggedAt: new Date() },
        setWhere: notStampedSince(userState.lastBeggedAt, startOfDay),
      },
    },
    executor,
  );
}

/** Applies the drink's points (negative on weekdays) and counts the drink. Only gains count as historical points. */
export async function recordMonsterDrink(
  input: {
    guildId: string;
    userId: string;
    pointsDelta: number;
  },
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const { guildId, userId, pointsDelta } = input;
  const now = new Date();
  const historicalGain = Math.max(0, pointsDelta);

  return writeGuildUser(
    guildId,
    userId,
    {
      state: {
        values: { points: Math.max(0, pointsDelta), lastDrunkAt: now },
        set: { points: sql`${userState.points} + ${pointsDelta}`, lastDrunkAt: now },
      },
      stats: {
        values: { historicalPoints: historicalGain, monstersDrunk: 1 },
        set: {
          historicalPoints: sql`${userStats.historicalPoints} + ${historicalGain}`,
          monstersDrunk: sql`${userStats.monstersDrunk} + 1`,
        },
      },
    },
    executor,
  );
}

/** Credits the beg reward (0 for a failed beg) and counts the attempt. */
export async function recordBegAttempt(
  input: {
    guildId: string;
    userId: string;
    pointsEarned: number;
  },
  executor: DbExecutor = db,
): Promise<GuildUser | undefined> {
  const { guildId, userId, pointsEarned } = input;
  const now = new Date();

  return writeGuildUser(
    guildId,
    userId,
    {
      state: {
        values: { points: pointsEarned, lastBeggedAt: now },
        set: { points: sql`${userState.points} + ${pointsEarned}`, lastBeggedAt: now },
      },
      stats: {
        values: { historicalPoints: pointsEarned, timesBegged: 1 },
        set: {
          historicalPoints: sql`${userStats.historicalPoints} + ${pointsEarned}`,
          timesBegged: sql`${userStats.timesBegged} + 1`,
        },
      },
    },
    executor,
  );
}

/**
 * Adds `amount` to the member's progress on the quest that started at `startedAt` (progress from an older quest
 * starts again from zero). Reaching `goal` stamps the quest as completed and pays `reward`, counted as historical
 * points, in the same transaction. A member who already completed this quest is left untouched.
 */
export async function advanceGuildUserQuest(
  input: {
    guildId: string;
    userId: string;
    startedAt: Date;
    amount: number;
    goal: number;
    reward: number;
  },
  executor: DbExecutor = db,
): Promise<QuestAdvance> {
  const { guildId, userId, startedAt, amount, goal, reward } = input;

  return executor.transaction(async (tx) => {
    for (const table of [userData, userState, userStats]) {
      await upsertRow(tx, table, guildId, userId, undefined);
    }

    // Completed means this quest's progress already reached the goal: no clock involved. The row lock taken here
    // holds until the transaction ends, so two actions at once cannot both complete it.
    const [advanced] = await tx
      .update(userState)
      .set({
        questProgress: sql`CASE WHEN ${eq(userState.questProgressAt, startedAt)} THEN ${userState.questProgress} + ${amount} ELSE ${amount} END`,
        questProgressAt: startedAt,
      })
      .where(
        and(
          memberOf(userState, guildId, userId),
          or(
            isNull(userState.questProgressAt),
            ne(userState.questProgressAt, startedAt),
            lt(userState.questProgress, goal),
          ),
        ),
      )
      .returning({ progress: userState.questProgress });

    if (!advanced) {
      return { status: "already_completed" };
    }

    if (advanced.progress < goal) {
      return { status: "progress", progress: advanced.progress };
    }

    await tx
      .update(userState)
      .set({ questCompletedAt: new Date(), points: sql`${userState.points} + ${reward}` })
      .where(memberOf(userState, guildId, userId));

    await tx
      .update(userStats)
      .set({
        historicalPoints: sql`${userStats.historicalPoints} + ${reward}`,
        questsCompleted: sql`${userStats.questsCompleted} + 1`,
      })
      .where(memberOf(userStats, guildId, userId));

    const user = await findGuildUser(guildId, userId, tx);

    if (!user) {
      throw new Error(`Member ${userId} vanished while completing a quest in ${guildId}`);
    }

    return { status: "completed", user };
  });
}
