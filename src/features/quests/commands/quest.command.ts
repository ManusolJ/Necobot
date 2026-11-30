import { getGuildUser } from "@core/services/user.service.js";

import { requireGuildMember } from "@shared/utils/guild-context.util.js";

import { QUEST_NO_ACTIVE } from "../quest.messages.js";
import { getActiveQuest, buildQuestEmbed, describeProgress } from "../quest.service.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { MessageFlags, InteractionContextType } from "discord.js";

/** /quest, shows today's quest and the member's progress on it. */
export class QuestCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("quest")
        .setContexts(InteractionContextType.Guild)
        .setDescription("Muestra la misión del día y cuánto te falta para completarla"),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const { guildId, member } = requireGuildMember(interaction);
    const active = await getActiveQuest(guildId);

    if (!active) {
      await interaction.reply({ content: QUEST_NO_ACTIVE, flags: MessageFlags.Ephemeral });
      return;
    }

    const user = await getGuildUser(guildId, member.id);

    await interaction.reply({
      embeds: [buildQuestEmbed(active.quest, describeProgress(user, active))],
      flags: MessageFlags.Ephemeral,
    });
  }
}
