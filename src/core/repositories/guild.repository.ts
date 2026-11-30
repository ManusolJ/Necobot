import type { DbExecutor } from "@infrastructure/database/client.js";
import type {
  GuildState,
  GuildChannel,
  GuildSettings,
  ChannelPurpose,
  GuildChannelInsert,
  GuildSettingsInsert,
} from "@infrastructure/database/schema/guild.schema.js";

import { db } from "@infrastructure/database/client.js";
import { guildState, guildChannels, guildSettings } from "@infrastructure/database/schema/guild.schema.js";

import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";

export async function findGuildSettings(
  guildId: string,
  executor: DbExecutor = db,
): Promise<GuildSettings | undefined> {
  const [row] = await executor.select().from(guildSettings).where(eq(guildSettings.guildId, guildId));

  return row;
}

export async function findGuildState(guildId: string, executor: DbExecutor = db): Promise<GuildState | undefined> {
  const [row] = await executor.select().from(guildState).where(eq(guildState.guildId, guildId));

  return row;
}

/** Returns undefined if the guild never ran setup (it has no guild_state row). */
export async function incrementGuildMines(
  guildId: string,
  count: number,
  executor: DbExecutor = db,
): Promise<GuildState | undefined> {
  const [row] = await executor
    .update(guildState)
    .set({ activeMines: sql`${guildState.activeMines} + ${count}` })
    .where(eq(guildState.guildId, guildId))
    .returning();

  return row;
}

/** Takes one mine if any is left. Returns undefined when none were. */
export async function consumeGuildMine(guildId: string, executor: DbExecutor = db): Promise<GuildState | undefined> {
  const [row] = await executor
    .update(guildState)
    .set({ activeMines: sql`${guildState.activeMines} - 1` })
    .where(and(eq(guildState.guildId, guildId), gt(guildState.activeMines, 0)))
    .returning();

  return row;
}

/**
 * Inserts the settings, or updates only the fields in `updates`, and makes sure the guild_state row exists.
 * With empty `updates` an existing row is left as it is and returned.
 */
export async function upsertGuildSettings(
  settings: GuildSettingsInsert,
  updates: Partial<GuildSettingsInsert>,
  executor: DbExecutor = db,
): Promise<GuildSettings | undefined> {
  return executor.transaction(async (tx) => {
    const insert = tx.insert(guildSettings).values(settings);

    const [row] =
      Object.keys(updates).length === 0
        ? await insert.onConflictDoNothing().returning()
        : await insert.onConflictDoUpdate({ target: guildSettings.guildId, set: updates }).returning();

    await tx.insert(guildState).values({ guildId: settings.guildId }).onConflictDoNothing();

    return row ?? findGuildSettings(settings.guildId, tx);
  });
}

export async function upsertGuildChannel(
  channel: GuildChannelInsert,
  executor: DbExecutor = db,
): Promise<GuildChannel | undefined> {
  const [row] = await executor
    .insert(guildChannels)
    .values(channel)
    .onConflictDoUpdate({
      target: [guildChannels.guildId, guildChannels.purpose],
      set: { channelId: channel.channelId },
    })
    .returning();

  return row;
}

/** Channels with this purpose in every guild. */
export async function findChannelsByPurpose(
  purpose: ChannelPurpose,
  executor: DbExecutor = db,
): Promise<GuildChannel[]> {
  return executor.select().from(guildChannels).where(eq(guildChannels.purpose, purpose));
}

export async function findGuildChannel(
  guildId: string,
  purpose: ChannelPurpose,
  executor: DbExecutor = db,
): Promise<GuildChannel | undefined> {
  const [row] = await executor
    .select()
    .from(guildChannels)
    .where(and(eq(guildChannels.guildId, guildId), eq(guildChannels.purpose, purpose)));

  return row;
}

/**
 * Makes `questId` the guild's quest from `startedAt` and saves the round's used quests. Only applies when the
 * current quest started before `startedAt`, so it starts each day's quest once. Returns undefined when today's quest
 * had already started, or the guild never ran setup.
 */
export async function claimGuildQuestStart(
  input: { guildId: string; questId: string; startedAt: Date; usedQuestIds: readonly string[] },
  executor: DbExecutor = db,
): Promise<GuildState | undefined> {
  const { guildId, questId, startedAt, usedQuestIds } = input;

  const [row] = await executor
    .update(guildState)
    .set({ questId, questStartedAt: startedAt, usedQuestIds: [...usedQuestIds] })
    .where(
      and(
        eq(guildState.guildId, guildId),
        or(isNull(guildState.questStartedAt), lt(guildState.questStartedAt, startedAt)),
      ),
    )
    .returning();

  return row;
}
