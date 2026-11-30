import { logger } from "@infrastructure/config/logger.config.js";

import { getChannelsByPurpose } from "@core/services/guild.service.js";

import { nowInBotZone } from "@shared/utils/calendar.util.js";
import { pickRandom } from "@shared/utils/pick-random.util.js";

import { buildQuestEmbed, questPeriodStart, startDailyQuest } from "@features/quests/quest.service.js";

import { GREETING_MESSAGES } from "./greeting.messages.js";
import { GREETING_CHANNEL_PURPOSE } from "./greeting.constants.js";

import type { DateTime, WeekdayNumbers } from "luxon";

import { container } from "@sapphire/framework";

/**
 * Today's greetings. Uses the ISO weekday of `now` (in the bot's zone, since `now` comes from nowInBotZone), which
 * unlike localWeekday does not depend on the machine's locale. luxon types weekday as a plain number because an
 * invalid DateTime has NaN; for a valid one it is always 1 to 7.
 */
function greetingsFor(now: DateTime): readonly string[] {
  return now.isValid ? GREETING_MESSAGES[now.weekday as WeekdayNumbers] : [];
}

/**
 * In every guild with a bot channel, starts the day's quest and posts the greeting followed by the quest.
 * The quest is claimed before posting, so running this twice in a day (cron and boot catch-up) posts once.
 * A guild whose bot channel is unavailable is skipped without starting its quest.
 */
export async function runDailyGreeting(now: DateTime = nowInBotZone()): Promise<void> {
  const channels = await getChannelsByPurpose(GREETING_CHANNEL_PURPOSE);

  if (channels.length === 0) {
    logger.debug("No guild has a bot channel configured; skipping the daily greeting");
    return;
  }

  const startedAt = questPeriodStart(now);
  const greetings = greetingsFor(now);

  if (greetings.length === 0) {
    logger.warn({ weekday: now.weekday }, "No greeting messages for today; posting the quest without one");
  }

  for (const { guildId, channelId } of channels) {
    try {
      const channel = await container.client.channels.fetch(channelId).catch(() => null);

      if (!channel?.isSendable()) {
        logger.warn({ guildId, channelId }, "Bot channel unavailable; skipping this guild's greeting and quest");
        continue;
      }

      const quest = await startDailyQuest(guildId, startedAt);

      if (!quest) {
        logger.debug({ guildId, startedAt }, "Today's quest already started; not greeting again");
        continue;
      }

      // The quest is already claimed at this point, so a missing greeting must not cost the guild its quest post.
      if (greetings.length > 0) {
        await channel.send({ content: pickRandom(greetings), allowedMentions: { parse: [] } });
      }
      await channel.send({ embeds: [buildQuestEmbed(quest)] });

      logger.info({ guildId, quest: quest.id }, "Posted the daily greeting and quest");
    } catch (error) {
      logger.error({ err: error, guildId, channelId }, "Daily greeting failed for this guild");
    }
  }
}
