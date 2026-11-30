import { subtractPointsFromUser } from "@core/services/user.service.js";
import { armMines, getGuildSettings } from "@core/services/guild.service.js";

import { formatMessage } from "@shared/utils/format-message.util.js";
import { emitQuestAction } from "@shared/utils/quest-events.util.js";
import { requireGuildMember } from "@shared/utils/guild-context.util.js";

import { MAX_MINES_PER_PURCHASE, MINE_COST } from "../minefield.constants.js";
import { MINEFIELD_ARMED, MINEFIELD_NOT_ENOUGH_POINTS } from "../minefield.messages.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { MessageFlags, InteractionContextType } from "discord.js";

/** /minefield, buys mines for the main channel at MINE_COST each. */
export class MinefieldCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured", "NotExcluded"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("minefield")
        .setContexts(InteractionContextType.Guild)
        .setDescription(`Planta minas en el canal principal (${MINE_COST}pts por mina)`)
        .addIntegerOption((option) =>
          option
            .setName("quantity")
            .setDescription(`Cuantas minas quieres plantar (1-${MAX_MINES_PER_PURCHASE})`)
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(MAX_MINES_PER_PURCHASE),
        ),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const { guildId, member } = requireGuildMember(interaction);
    const quantity = interaction.options.getInteger("quantity", true);

    const cost = quantity * MINE_COST;
    const plural = quantity === 1 ? "" : "s";

    const charged = await subtractPointsFromUser(guildId, member.id, cost);
    if (!charged) {
      await interaction.reply({
        content: formatMessage(MINEFIELD_NOT_ENOUGH_POINTS, { user: member.displayName, cost, quantity, plural }),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const state = await armMines(guildId, quantity);
    const settings = await getGuildSettings(guildId);

    await interaction.reply(
      formatMessage(MINEFIELD_ARMED, {
        quantity,
        plural,
        channel: `<#${settings?.mainChannelId}>`,
        active: state.activeMines,
        balance: charged.points,
      }),
    );

    emitQuestAction({ guildId, userId: member.id, action: "mines_planted", amount: quantity });
  }
}
