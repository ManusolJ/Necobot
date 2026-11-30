import { logger } from "@infrastructure/config/logger.config.js";

import { isUserExcluded } from "@core/services/user.service.js";

import { emitQuestAction } from "@shared/utils/quest-events.util.js";

import { generateChatReply } from "../conversation.service.js";
import {
  AI_BUSY_REPLY,
  AI_MAX_IN_FLIGHT,
  AI_FALLBACK_REPLY,
  AI_REPLY_MAX_LENGTH,
  AI_USER_COOLDOWN_MS,
  AI_USER_TEXT_MAX_LENGTH,
} from "../conversation.constants.js";

import type { Message, MessageMentionOptions } from "discord.js";

import { Events, Listener } from "@sapphire/framework";

const lastRequestAt = new Map<string, number>();

const inFlightChannels = new Set<string>();

const CONTROL_TOKEN_PATTERN = /<\|[^|>]{1,32}\|>/gu;

function mentionPattern(botId: string): RegExp {
  return new RegExp(`<@!?${botId}>`, "gu");
}

/** Removes model control tokens such as <|im_start|> that a user could type to break the prompt. */
function sanitize(value: string): string {
  return value.replaceAll(CONTROL_TOKEN_PATTERN, "").trim();
}

function pruneExpiredCooldowns(now: number): void {
  for (const [key, at] of lastRequestAt) {
    if (now - at >= AI_USER_COOLDOWN_MS) {
      lastRequestAt.delete(key);
    }
  }
}

/**
 * Answers mentions of the bot in character. One request per user every AI_USER_COOLDOWN_MS; one at a time
 * per channel and AI_MAX_IN_FLIGHT overall, otherwise it sends the busy reply.
 */
export class MentionReplyListener extends Listener<typeof Events.MessageCreate> {
  public constructor(context: Listener.LoaderContext, options: Listener.Options) {
    super(context, { ...options, event: Events.MessageCreate });
  }

  public override async run(message: Message): Promise<void> {
    if (!message.inGuild() || message.author.bot) {
      return;
    }

    const botId = this.container.client.user?.id;
    if (!botId) {
      return;
    }

    if (!message.mentions.has(botId, { ignoreEveryone: true, ignoreRoles: true })) {
      return;
    }

    if (await isUserExcluded(message.guildId, message.author.id)) {
      return;
    }

    const now = Date.now();
    const cooldownKey = `${message.guildId}:${message.author.id}`;
    const last = lastRequestAt.get(cooldownKey);
    if (last !== undefined && now - last < AI_USER_COOLDOWN_MS) {
      return;
    }
    pruneExpiredCooldowns(now);
    lastRequestAt.set(cooldownKey, now);

    const allowedMentions: MessageMentionOptions = { parse: [], repliedUser: true };

    if (inFlightChannels.has(message.channelId) || inFlightChannels.size >= AI_MAX_IN_FLIGHT) {
      try {
        await message.reply({ content: AI_BUSY_REPLY, allowedMentions });
      } catch (error) {
        logger.error({ err: error, channelId: message.channelId, userId: message.author.id }, "Busy reply failed");
      }
      return;
    }

    const text =
      sanitize(message.content.replaceAll(mentionPattern(botId), "")).slice(0, AI_USER_TEXT_MAX_LENGTH) ||
      "(te menciona sin decir nada)";
    const authorName = sanitize(message.member?.displayName ?? message.author.username);

    inFlightChannels.add(message.channelId);
    try {
      await message.channel.sendTyping();
      const reply = await generateChatReply(message.channelId, authorName, text);

      await message.reply({
        content: (reply ?? AI_FALLBACK_REPLY).slice(0, AI_REPLY_MAX_LENGTH),
        allowedMentions,
      });

      // Only a real answer counts: the fallback means the model never replied.
      if (reply) {
        emitQuestAction({ guildId: message.guildId, userId: message.author.id, action: "bot_mention" });
      }
    } catch (error) {
      logger.error({ err: error, channelId: message.channelId, userId: message.author.id }, "Mention reply failed");
    } finally {
      inFlightChannels.delete(message.channelId);
    }
  }
}
