import { transferPoints } from "@core/services/user.service.js";

import type { CustomDeniedMessages } from "@shared/types/command.types.js";

import { formatMessage } from "@shared/utils/format-message.util.js";
import { emitQuestAction } from "@shared/utils/quest-events.util.js";
import { requireGuildMember } from "@shared/utils/guild-context.util.js";

import { GIFT_SENT, GIFT_TO_BOT, GIFT_TO_SELF, GIFT_TO_EXCLUDED, GIFT_NOT_ENOUGH_POINTS } from "../economy.messages.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { MessageFlags, InteractionContextType } from "discord.js";

/** /gift, gives points to another member. It does not count as their historical points. */
export class GiftCommand extends Command implements CustomDeniedMessages {
  public readonly deniedMessages = {
    target_is_bot: GIFT_TO_BOT,
    target_is_self: GIFT_TO_SELF,
    target_excluded: GIFT_TO_EXCLUDED,
  };

  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured", "NotExcluded", "NotABot", "NotSelf", "NotExcludedTarget"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("gift")
        .setContexts(InteractionContextType.Guild)
        .setDescription("Regala puntos a otro usuario del servidor")
        .addUserOption((option) => option.setName("user").setDescription("Quien recibe tus puntos").setRequired(true))
        .addIntegerOption((option) =>
          option.setName("amount").setDescription("Cuantos puntos regalas").setRequired(true).setMinValue(1),
        ),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const { guildId, member } = requireGuildMember(interaction);
    const target = interaction.options.getUser("user", true);
    const amount = interaction.options.getInteger("amount", true);

    const charged = await transferPoints(guildId, member.id, target.id, amount);

    if (!charged) {
      await interaction.reply({
        content: formatMessage(GIFT_NOT_ENOUGH_POINTS, { amount, user: member.displayName }),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    await interaction.reply(
      formatMessage(GIFT_SENT, {
        giver: `<@${member.id}>`,
        receiver: `<@${target.id}>`,
        amount,
        balance: charged.points,
      }),
    );

    emitQuestAction({ guildId, userId: member.id, action: "gift", value: amount });
  }
}
