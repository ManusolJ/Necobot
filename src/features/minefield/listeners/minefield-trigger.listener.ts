import { logger } from "@infrastructure/config/logger.config.js";

import { isUserExcluded, recordMineHit } from "@core/services/user.service.js";
import { getGuildState, restoreMine, tryConsumeMine, getGuildSettings } from "@core/services/guild.service.js";

import { formatMessage } from "@shared/utils/format-message.util.js";

import { MINE_HIT_PENALTY, MINE_HIT_TIMEOUT } from "../minefield.messages.js";
import {
  MINE_TIMEOUT_MS,
  MINE_ADMIN_PENALTY,
  MINE_TRIGGER_CHANCE,
  MINE_TIMEOUT_REASON,
  MINE_TIMEOUT_SECONDS,
  MINE_NO_POINT_PENALTY,
} from "../minefield.constants.js";

import type { Message } from "discord.js";

import { PermissionFlagsBits } from "discord.js";
import { Events, Listener } from "@sapphire/framework";

/**
 * Each main-channel message has MINE_TRIGGER_CHANCE to set off one armed mine. The author is timed out, or pays
 * MINE_ADMIN_PENALTY if the bot cannot time them out. Excluded members are never hit.
 */
export class MinefieldTriggerListener extends Listener<typeof Events.MessageCreate> {
  public constructor(context: Listener.LoaderContext, options: Listener.Options) {
    super(context, { ...options, event: Events.MessageCreate });
  }

  public override async run(message: Message): Promise<void> {
    if (!message.inGuild() || message.author.bot) {
      return;
    }

    if (Math.random() >= MINE_TRIGGER_CHANCE) {
      return;
    }

    const state = await getGuildState(message.guildId);
    if (!state || state.activeMines <= 0) {
      return;
    }

    const settings = await getGuildSettings(message.guildId);
    if (!settings?.mainChannelId || message.channelId !== settings.mainChannelId) {
      return;
    }

    if (await isUserExcluded(message.guildId, message.author.id)) {
      return;
    }

    if (!(await tryConsumeMine(message.guildId))) {
      return;
    }

    let announcement: string;

    try {
      announcement = await this.detonate(message);
    } catch (error) {
      await restoreMine(message.guildId);
      logger.error(
        { err: error, guildId: message.guildId, userId: message.author.id },
        "Failed to apply mine detonation; mine restored",
      );
      return;
    }

    await message.reply(announcement).catch((error: unknown) => {
      logger.warn({ err: error, guildId: message.guildId }, "Failed to announce mine detonation");
    });
  }

  private async detonate(message: Message<true>): Promise<string> {
    const member = message.member;
    const isAdmin = member?.permissions.has(PermissionFlagsBits.Administrator) ?? false;

    if (!isAdmin && member?.moderatable) {
      await member.timeout(MINE_TIMEOUT_MS, MINE_TIMEOUT_REASON);
      await recordMineHit(message.guildId, message.author.id, MINE_NO_POINT_PENALTY);

      return formatMessage(MINE_HIT_TIMEOUT, { user: member.displayName, seconds: MINE_TIMEOUT_SECONDS });
    }

    await recordMineHit(message.guildId, message.author.id, MINE_ADMIN_PENALTY);

    return formatMessage(MINE_HIT_PENALTY, { user: `<@${message.author.id}>`, penalty: MINE_ADMIN_PENALTY });
  }
}
