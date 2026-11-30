import type {
  GuildState,
  GuildChannel,
  GuildSettings,
  ChannelPurpose,
  GuildChannelInsert,
  GuildSettingsInsert,
} from "@infrastructure/database/schema/guild.schema.js";

import { GuildChannelPersistError, GuildSettingsPersistError } from "@infrastructure/errors/domain.errors.js";

import {
  findGuildState,
  consumeGuildMine,
  findGuildChannel,
  findGuildSettings,
  incrementGuildMines,
  upsertGuildChannel,
  upsertGuildSettings,
  findChannelsByPurpose,
  claimGuildQuestStart,
} from "@core/repositories/guild.repository.js";

export async function getGuildSettings(guildId: string): Promise<GuildSettings | undefined> {
  return findGuildSettings(guildId);
}

export async function getGuildState(guildId: string): Promise<GuildState | undefined> {
  return findGuildState(guildId);
}

/** Saves /settings and marks the guild configured. Fields left undefined keep their stored value. */
export async function completeGuildSetup(input: GuildSettingsInsert): Promise<GuildSettings> {
  const updates: Partial<GuildSettingsInsert> = {};

  if (input.mainChannelId !== undefined) {
    updates.mainChannelId = input.mainChannelId;
  }

  if (input.specialRoleId !== undefined) {
    updates.specialRoleId = input.specialRoleId;
  }

  const result = await upsertGuildSettings({ ...input, setupCompletedAt: new Date() }, updates);

  if (!result) {
    throw new GuildSettingsPersistError(input.guildId);
  }

  return result;
}

export async function registerGuildChannel(input: GuildChannelInsert): Promise<GuildChannel> {
  const result = await upsertGuildChannel(input);

  if (!result) {
    throw new GuildChannelPersistError(input.guildId, input.purpose);
  }

  return result;
}

/** Throws if the guild never ran setup. */
export async function armMines(guildId: string, count: number): Promise<GuildState> {
  const result = await incrementGuildMines(guildId, count);

  if (!result) {
    throw new GuildSettingsPersistError(guildId);
  }

  return result;
}

/** True if a mine was taken; false when none were left (another message may have taken the last one). */
export async function tryConsumeMine(guildId: string): Promise<boolean> {
  return (await consumeGuildMine(guildId)) !== undefined;
}

/** Puts a mine back after a failed detonation. */
export async function restoreMine(guildId: string): Promise<void> {
  await incrementGuildMines(guildId, 1);
}

/** Channels with this purpose in every guild. */
export async function getChannelsByPurpose(purpose: ChannelPurpose): Promise<GuildChannel[]> {
  return findChannelsByPurpose(purpose);
}

export async function getGuildChannel(guildId: string, purpose: ChannelPurpose): Promise<GuildChannel | undefined> {
  return findGuildChannel(guildId, purpose);
}

/** Starts the guild's quest for the day beginning at `startedAt`. False when it had already started. */
export async function startGuildQuest(input: {
  guildId: string;
  questId: string;
  startedAt: Date;
  usedQuestIds: readonly string[];
}): Promise<boolean> {
  return (await claimGuildQuestStart(input)) !== undefined;
}
