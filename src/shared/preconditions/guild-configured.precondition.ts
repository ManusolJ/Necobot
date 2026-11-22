import { GuildNotConfiguredError } from "@infrastructure/errors/domain.errors.js";

import { getGuildSettings } from "@core/services/guild.service.js";

import { getUserErrorMessage } from "@shared/utils/error-messages.util.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { Precondition } from "@sapphire/framework";

declare module "@sapphire/framework" {
  interface Preconditions {
    GuildConfigured: never;
  }
}

/** Requires /settings to have been run in this guild. Rejects direct messages. */
export class GuildConfiguredPrecondition extends Precondition {
  public constructor(context: Precondition.LoaderContext, options: Precondition.Options) {
    super(context, { ...options, name: "GuildConfigured" });
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction) {
    if (!interaction.inGuild()) {
      return this.error({ message: getUserErrorMessage("guild_only"), context: { code: "guild_only" } });
    }

    const settings = await getGuildSettings(interaction.guildId);

    if (!settings || settings.setupCompletedAt == null) {
      const err = new GuildNotConfiguredError(interaction.guildId);
      return this.error({
        message: getUserErrorMessage(err.code),
        context: { code: err.code },
      });
    }

    return this.ok();
  }
}
