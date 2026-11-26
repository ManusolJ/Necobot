import { logger } from "@infrastructure/config/logger.config.js";

import {
  isUserUwufied,
  isUserExcluded,
  consumeUwufiedMessage,
  restoreUwufiedMessage,
} from "@core/services/user.service.js";

import { BOT_DISPLAY_NAME } from "@shared/constants/branding.constants.js";
import { botCanRewriteMessages } from "@shared/utils/verify-bot-permissions.util.js";

import { uwuifyText } from "../uwufier.service.js";
import { UWUFY_MAX_INPUT_LENGTH, UWUFY_MAX_OUTPUT_LENGTH } from "../uwufier.constants.js";

import type { Message, TextChannel, Webhook } from "discord.js";

import { ChannelType } from "discord.js";
import { Events, Listener } from "@sapphire/framework";

/**
 * Rewrites an uwufied member's messages: reposts the uwufied text through a webhook with their name and avatar,
 * then deletes the original. Each rewrite uses one of their remaining messages; a failed one gives it back.
 */
export class TransformMessageListener extends Listener<typeof Events.MessageCreate> {
  private readonly webhooks = new WeakMap<TextChannel, Promise<Webhook>>();

  public constructor(context: Listener.LoaderContext, options: Listener.Options) {
    super(context, { ...options, event: Events.MessageCreate });
  }

  public override async run(message: Message): Promise<void> {
    if (!message.inGuild() || message.author.bot || message.webhookId !== null) {
      return;
    }

    if (message.content.length === 0 || message.content.length > UWUFY_MAX_INPUT_LENGTH) {
      return;
    }

    if (!(await isUserUwufied(message.guildId, message.author.id))) {
      return;
    }

    if (await isUserExcluded(message.guildId, message.author.id)) {
      return;
    }

    if (message.channel.type !== ChannelType.GuildText) {
      return;
    }

    if (!botCanRewriteMessages(message.guild.members.me ?? undefined, message.channel)) {
      return;
    }

    const uwu = uwuifyText(message.content);

    if (uwu === undefined || uwu.length > UWUFY_MAX_OUTPUT_LENGTH) {
      return;
    }

    if (!(await consumeUwufiedMessage(message.guildId, message.author.id))) {
      return;
    }

    if (!(await this.rewrite(message, message.channel, uwu))) {
      await restoreUwufiedMessage(message.guildId, message.author.id);
    }
  }

  private async rewrite(message: Message<true>, channel: TextChannel, content: string): Promise<boolean> {
    try {
      const webhook = await this.resolveWebhook(channel);

      await webhook.send({
        content,
        username: message.member?.displayName ?? message.author.username,
        avatarURL: message.author.displayAvatarURL(),
        allowedMentions: { parse: [] },
      });

      await message.delete();

      return true;
    } catch (error) {
      this.webhooks.delete(channel);

      logger.error(
        { err: error, guildId: message.guildId, channelId: channel.id, messageId: message.id },
        "Failed to rewrite a message through the webhook",
      );

      return false;
    }
  }

  /** Caches the lookup itself, so messages arriving together share one webhook instead of each creating one. */
  private resolveWebhook(channel: TextChannel): Promise<Webhook> {
    let webhook = this.webhooks.get(channel);

    if (!webhook) {
      webhook = this.findOrCreateWebhook(channel);
      this.webhooks.set(channel, webhook);
    }

    return webhook;
  }

  private async findOrCreateWebhook(channel: TextChannel): Promise<Webhook> {
    const existing = await channel.fetchWebhooks();
    const owned = existing.find((hook) => hook.owner?.id === channel.client.user.id && hook.token !== null);

    return owned ?? channel.createWebhook({ name: BOT_DISPLAY_NAME });
  }
}
