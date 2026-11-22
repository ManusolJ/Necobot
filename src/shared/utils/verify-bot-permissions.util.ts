import type { GuildMember, TextChannel, VoiceBasedChannel } from "discord.js";

import { PermissionFlagsBits } from "discord.js";

// Checks on the bot's own permissions. Each returns false when the bot member is unknown.

export function botCanSendMessagesInChannel(bot: GuildMember | undefined, channel: TextChannel): boolean {
  if (!bot) {
    return false;
  }

  if (!channel.permissionsFor(bot).has(PermissionFlagsBits.SendMessages)) {
    return false;
  }

  return true;
}

/** What the uwufier needs: delete the original and repost it through a webhook. */
export function botCanRewriteMessages(bot: GuildMember | undefined, channel: TextChannel): boolean {
  if (!bot) {
    return false;
  }

  return channel
    .permissionsFor(bot)
    .has([PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ManageWebhooks, PermissionFlagsBits.SendMessages]);
}

export function botCanCleanChannel(bot: GuildMember | undefined, channel: TextChannel): boolean {
  if (!bot) {
    return false;
  }

  return channel
    .permissionsFor(bot)
    .has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages]);
}

export function botCanArchiveInChannel(bot: GuildMember | undefined, channel: TextChannel): boolean {
  if (!bot) {
    return false;
  }

  return channel
    .permissionsFor(bot)
    .has([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.CreatePublicThreads,
      PermissionFlagsBits.SendMessagesInThreads,
    ]);
}

export function botCanSpeakInChannel(bot: GuildMember | undefined, channel: VoiceBasedChannel): boolean {
  if (!bot) {
    return false;
  }

  return channel.permissionsFor(bot).has([PermissionFlagsBits.Connect, PermissionFlagsBits.Speak]);
}
