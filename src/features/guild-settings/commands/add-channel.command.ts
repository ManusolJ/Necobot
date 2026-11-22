import { BotPermissionNotEnough } from "@infrastructure/errors/domain.errors.js";

import { registerGuildChannel } from "@core/services/guild.service.js";

import { requireGuildId, requireBotMember } from "@shared/utils/guild-context.util.js";
import { botCanSendMessagesInChannel } from "@shared/utils/verify-bot-permissions.util.js";

import { CHANNEL_PURPOSES } from "../guild-settings.constants.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { ChannelType, MessageFlags, PermissionFlagsBits, InteractionContextType } from "discord.js";

/** /add-channel, registers a channel for a purpose, replacing the previous one for that purpose. */
export class AddChannelCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["AdminOnly", "GuildConfigured"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("add-channel")
        .setContexts(InteractionContextType.Guild)
        .setDescription("Añade un canal adicional para el bot, usado como medio alternativo para algunas funciones")
        .addChannelOption((option) =>
          option
            .setName("channel")
            .setDescription("El canal de tu servidor que quieres añadir")
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText),
        )
        .addStringOption((option) =>
          option
            .setName("purpose")
            .setDescription("La funcion que tendra el canal añadido")
            .setRequired(true)
            .addChoices(CHANNEL_PURPOSES),
        )
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const bot = await requireBotMember(interaction);
    const channel = interaction.options.getChannel("channel", true, [ChannelType.GuildText]);
    const purpose = CHANNEL_PURPOSES.find((choice) => choice.value === interaction.options.getString("purpose", true));

    if (!purpose) {
      await interaction.reply({ content: "Esa función de canal no existe.", flags: MessageFlags.Ephemeral });
      return;
    }

    if (!botCanSendMessagesInChannel(bot, channel)) {
      throw new BotPermissionNotEnough(channel.id);
    }

    const saved = await registerGuildChannel({
      guildId: requireGuildId(interaction),
      channelId: channel.id,
      purpose: purpose.value,
    });

    await interaction.reply({
      content: `Canal registrado: <#${saved.channelId}> como **${purpose.name}**.`,
      flags: MessageFlags.Ephemeral,
    });
  }
}
