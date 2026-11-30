import { setUserUwufication } from "@core/services/user.service.js";
import { payForAction } from "@core/services/paid-action.service.js";

import { pickRandom } from "@shared/utils/pick-random.util.js";
import { emitQuestAction } from "@shared/utils/quest-events.util.js";
import { formatMessage } from "@shared/utils/format-message.util.js";
import { requireGuildMember } from "@shared/utils/guild-context.util.js";

import { UWUFY_APPLIED, UWUFY_NO_POINTS } from "../uwufier.messages.js";
import { UWUFY_COST, UWUFY_MESSAGE_COUNT } from "../uwufier.constants.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { MessageFlags, InteractionContextType } from "discord.js";

/**
 * /uwufier, pays UWUFY_COST to uwufy the target's next UWUFY_MESSAGE_COUNT messages.
 * Replaces any count they had left instead of adding to it.
 */
export class UwufierCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured", "NotExcluded", "NotABot", "NotExcludedTarget"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("uwufier")
        .setContexts(InteractionContextType.Guild)
        .setDescription(
          `Haz que los siguientes ${String(UWUFY_MESSAGE_COUNT)} mensajes de alguien sean uwuficados (${String(UWUFY_COST)}pts)`,
        )
        .addUserOption((option) =>
          option.setName("user").setDescription("Quien quieres que uwufique").setRequired(true),
        ),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const target = interaction.options.getUser("user", true);
    const { guildId, member } = requireGuildMember(interaction);

    const outcome = await payForAction(guildId, member.id, UWUFY_COST, async () => {
      await setUserUwufication(guildId, target.id, UWUFY_MESSAGE_COUNT);

      await interaction.reply({
        content: formatMessage(pickRandom(UWUFY_APPLIED), {
          user: `<@${target.id}>`,
          count: UWUFY_MESSAGE_COUNT,
        }),
        allowedMentions: { users: [target.id] },
        flags: MessageFlags.Ephemeral,
      });
    });

    if (!outcome.paid) {
      await interaction.reply({ content: UWUFY_NO_POINTS, flags: MessageFlags.Ephemeral });
      return;
    }

    emitQuestAction({ guildId, userId: member.id, action: "uwufy" });
  }
}
