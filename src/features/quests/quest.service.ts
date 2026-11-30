import { logger } from "@infrastructure/config/logger.config.js";

import type { GuildUser } from "@core/types/user.types.js";

import { advanceQuest, isUserExcluded } from "@core/services/user.service.js";
import { getGuildState, getGuildChannel, startGuildQuest } from "@core/services/guild.service.js";

import type { QuestActionEvent } from "@shared/types/quest.types.js";

import { nowInBotZone } from "@shared/utils/calendar.util.js";
import { pickRandom } from "@shared/utils/pick-random.util.js";
import { formatMessage } from "@shared/utils/format-message.util.js";
import { BOT_DISPLAY_NAME, EMBED_COLOR } from "@shared/constants/branding.constants.js";

import type { Quest, ActiveQuest } from "./quest.types.js";

import { QUESTS, QUEST_ROTATION_HOUR, QUEST_CHANNEL_PURPOSE } from "./quest.constants.js";
import {
  QUEST_FOOTER,
  QUEST_GOAL_LABEL,
  QUEST_EMBED_TITLE,
  QUEST_REWARD_LABEL,
  QUEST_REWARD_VALUE,
  QUEST_PROGRESS_DONE,
  QUEST_PROGRESS_LABEL,
  QUEST_COMPLETED_MESSAGES,
} from "./quest.messages.js";

import type { DateTime } from "luxon";

import { EmbedBuilder } from "discord.js";
import { container } from "@sapphire/framework";

const QUEST_BY_ID = new Map(QUESTS.map((quest) => [quest.id, quest]));

/** When the quest running at `now` started: today at QUEST_ROTATION_HOUR, or yesterday's if that hour has not come yet. */
export function questPeriodStart(now: DateTime = nowInBotZone()): Date {
  const todays = now.set({ hour: QUEST_ROTATION_HOUR, minute: 0, second: 0, millisecond: 0 });

  return (now < todays ? todays.minus({ days: 1 }) : todays).toJSDate();
}

/**
 * Picks a quest not used yet in this round. When every quest has been used the round starts again, avoiding
 * `previousId` so the same quest never runs two days in a row. Ids of quests that no longer exist are dropped.
 */
export function pickNextQuest(
  usedQuestIds: readonly string[],
  previousId: string | null,
): { quest: Quest; usedQuestIds: string[] } {
  let used = usedQuestIds.filter((id) => QUEST_BY_ID.has(id));
  let pool = QUESTS.filter((quest) => !used.includes(quest.id));

  if (pool.length === 0) {
    used = [];
    pool = QUESTS.filter((quest) => quest.id !== previousId);
  }

  const quest = pickRandom(pool.length > 0 ? pool : QUESTS);

  return { quest, usedQuestIds: [...used, quest.id] };
}

/** The guild's quest, if one is running now. A quest left over from a day the greeting did not run does not count. */
export async function getActiveQuest(
  guildId: string,
  now: DateTime = nowInBotZone(),
): Promise<ActiveQuest | undefined> {
  const state = await getGuildState(guildId);
  const quest = state?.questId ? QUEST_BY_ID.get(state.questId) : undefined;

  if (!quest || state?.questStartedAt?.getTime() !== questPeriodStart(now).getTime()) {
    return undefined;
  }

  return { quest, startedAt: state.questStartedAt };
}

/**
 * Starts the guild's quest for the day beginning at `startedAt`. Returns the quest, or undefined when that day's
 * quest had already started (so the cron and the boot catch-up never start two) or the guild never ran setup.
 */
export async function startDailyQuest(guildId: string, startedAt: Date): Promise<Quest | undefined> {
  const state = await getGuildState(guildId);

  if (!state || (state.questStartedAt && state.questStartedAt >= startedAt)) {
    return undefined;
  }

  const { quest, usedQuestIds } = pickNextQuest(state.usedQuestIds, state.questId);

  return (await startGuildQuest({ guildId, questId: quest.id, startedAt, usedQuestIds })) ? quest : undefined;
}

/** "2/3", or the completed note, for the member's progress on the active quest. */
export function describeProgress(user: GuildUser | undefined, active: ActiveQuest): string {
  const progress = user?.questProgressAt?.getTime() === active.startedAt.getTime() ? user.questProgress : 0;

  if (progress >= active.quest.goal) {
    return QUEST_PROGRESS_DONE;
  }

  return `${String(progress)}/${String(active.quest.goal)}`;
}

export function buildQuestEmbed(quest: Quest, progress?: string): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle(formatMessage(QUEST_EMBED_TITLE, { name: quest.name }))
    .setDescription(quest.task)
    .addFields(
      { name: QUEST_GOAL_LABEL, value: String(quest.goal), inline: true },
      { name: QUEST_REWARD_LABEL, value: formatMessage(QUEST_REWARD_VALUE, { reward: quest.reward }), inline: true },
    )
    .setFooter({ text: `${BOT_DISPLAY_NAME} · ${formatMessage(QUEST_FOOTER, { hour: QUEST_ROTATION_HOUR })}` });

  if (progress !== undefined) {
    embed.addFields({ name: QUEST_PROGRESS_LABEL, value: progress, inline: true });
  }

  return embed;
}

async function announceCompletion(guildId: string, userId: string, quest: Quest): Promise<void> {
  const channelId = (await getGuildChannel(guildId, QUEST_CHANNEL_PURPOSE))?.channelId;
  const channel = channelId ? await container.client.channels.fetch(channelId).catch(() => null) : null;

  if (!channel?.isSendable()) {
    logger.warn({ guildId, channelId }, "Quest channel unavailable; completion paid but not announced");
    return;
  }

  await channel.send({
    content: formatMessage(pickRandom(QUEST_COMPLETED_MESSAGES), {
      user: `<@${userId}>`,
      quest: quest.name,
      reward: quest.reward,
    }),
    allowedMentions: { users: [userId] },
  });
}

/**
 * Counts an action towards the guild's active quest when it is the kind the quest asks for. Completing the quest
 * pays the reward and announces it in the quest channel. Excluded members never progress.
 * Returns whether the action counted.
 */
export async function recordQuestAction(event: QuestActionEvent, now: DateTime = nowInBotZone()): Promise<boolean> {
  const active = await getActiveQuest(event.guildId, now);

  if (!active || active.quest.action !== event.action || (active.quest.accepts && !active.quest.accepts(event))) {
    return false;
  }

  if (await isUserExcluded(event.guildId, event.userId)) {
    return false;
  }

  const result = await advanceQuest(event.guildId, event.userId, {
    startedAt: active.startedAt,
    amount: event.amount ?? 1,
    goal: active.quest.goal,
    reward: active.quest.reward,
  });

  if (result.status === "completed") {
    logger.info({ guildId: event.guildId, userId: event.userId, quest: active.quest.id }, "Quest completed");
    await announceCompletion(event.guildId, event.userId, active.quest);
  }

  return result.status !== "already_completed";
}
