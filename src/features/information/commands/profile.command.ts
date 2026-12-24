import { getGuildUser } from "@core/services/user.service.js";

import { requireGuildMember } from "@shared/utils/guild-context.util.js";
import { BOT_DISPLAY_NAME, EMBED_COLOR } from "@shared/constants/branding.constants.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { EmbedBuilder, InteractionContextType } from "discord.js";

export class ProfileCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("profile")
        .setContexts(InteractionContextType.Guild)
        .setDescription("Muestra tu perfil con todas tus estadisticas del servidor"),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const { guildId, member } = requireGuildMember(interaction);
    const user = await getGuildUser(guildId, member.id);

    const embed = new EmbedBuilder()
      .setColor(EMBED_COLOR)
      .setAuthor({ name: member.displayName, iconURL: member.displayAvatarURL() })
      .setThumbnail(member.displayAvatarURL({ size: 256 }))
      .setTitle("Perfil del servidor")
      .addFields(
        { name: "Puntos", value: String(user?.points ?? 0), inline: true },
        { name: "Puntos históricos", value: String(user?.historicalPoints ?? 0), inline: true },
        { name: "Veces mendigado", value: String(user?.timesBegged ?? 0), inline: true },
        { name: "Minas pisadas", value: String(user?.activatedMines ?? 0), inline: true },
        { name: "Monsters bebidos", value: String(user?.monstersDrunk ?? 0), inline: true },
        { name: "Cosas escaneadas", value: String(user?.scannedThings ?? 0), inline: true },
        { name: "Slaps recibidos", value: String(user?.timesSlapped ?? 0), inline: true },
        { name: "Misiones completadas", value: String(user?.questsCompleted ?? 0), inline: true },
        { name: "Fichas apostadas", value: String(user?.gambledPoints ?? 0), inline: true },
      )
      .setFooter({ text: BOT_DISPLAY_NAME })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }
}
