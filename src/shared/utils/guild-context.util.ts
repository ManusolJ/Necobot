import { GuildMemberNotFound } from "@infrastructure/errors/discord.errors.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { GuildMember } from "discord.js";

const UNKNOWN_GUILD = "unknown";

/** Throws GuildMemberNotFound outside a guild. */
export function requireGuildId(interaction: ChatInputCommandInteraction): string {
  if (interaction.guildId === null) {
    throw new GuildMemberNotFound(UNKNOWN_GUILD);
  }

  return interaction.guildId;
}

/** Throws GuildMemberNotFound outside a guild or when the member is not cached. */
export function requireGuildMember(interaction: ChatInputCommandInteraction): {
  guildId: string;
  member: GuildMember;
} {
  const guildId = requireGuildId(interaction);

  if (!(interaction.member instanceof GuildMember)) {
    throw new GuildMemberNotFound(guildId);
  }

  return { guildId, member: interaction.member };
}
