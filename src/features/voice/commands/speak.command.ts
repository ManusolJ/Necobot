import { logger } from "@infrastructure/config/logger.config.js";
import {
  BotVoiceBusyError,
  UserNotInVoiceError,
  BotVoicePermissionError,
  BotPermissionsNotVerified,
} from "@infrastructure/errors/domain.errors.js";

import { subtractPointsFromUser, sumPointsToUser } from "@core/services/user.service.js";

import { requireGuildMember } from "@shared/utils/guild-context.util.js";
import { getUserErrorMessage } from "@shared/utils/error-messages.util.js";
import { botCanSpeakInChannel } from "@shared/utils/verify-bot-permissions.util.js";

import { SPEAK_COST } from "../voice.constants.js";
import { playAudioInVoiceChannel } from "../voice-playback.util.js";
import { AUDIO_CHOICES, resolveAudioPath } from "../audio-files.util.js";

import type { VoiceBasedChannel, ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { getVoiceConnection } from "@discordjs/voice";

const speakingGuilds = new Set<string>();

/** /speak, pays SPEAK_COST to play a clip in the caller's voice channel. Refunds if the bot cannot join or play. */
export class SpeakCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured", "NotExcluded"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("speak")
        .setDescription(`Me uno a tu canal de voz y digo una de mis frases (${SPEAK_COST}pts).`)
        .addStringOption((option) =>
          option
            .setName("audio")
            .setDescription("La frase que quieres que diga.")
            .setRequired(true)
            .addChoices(...AUDIO_CHOICES),
        ),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const { guildId, member } = requireGuildMember(interaction);
    const audioFile = interaction.options.getString("audio", true);

    const voiceChannel = member.voice.channel;
    if (!voiceChannel) {
      throw new UserNotInVoiceError(interaction.user.id);
    }

    if (getVoiceConnection(guildId) || speakingGuilds.has(guildId)) {
      throw new BotVoiceBusyError(guildId);
    }

    // The voice connection only exists once playback starts, so without this reservation two calls made
    // close together would both pass the check above and both pay.
    speakingGuilds.add(guildId);

    try {
      await this.speak(interaction, guildId, member.id, voiceChannel, audioFile);
    } finally {
      speakingGuilds.delete(guildId);
    }
  }

  private async speak(
    interaction: ChatInputCommandInteraction,
    guildId: string,
    userId: string,
    voiceChannel: VoiceBasedChannel,
    audioFile: string,
  ): Promise<void> {
    const bot = await interaction.guild?.members.fetchMe();
    if (!bot) {
      throw new BotPermissionsNotVerified();
    }

    if (!botCanSpeakInChannel(bot, voiceChannel)) {
      throw new BotVoicePermissionError(voiceChannel.id);
    }

    const audioPath = resolveAudioPath(audioFile);
    if (!audioPath) {
      throw new Error(`Audio file not in catalog: ${audioFile}`);
    }

    const charged = await subtractPointsFromUser(guildId, userId, SPEAK_COST);
    if (!charged) {
      await interaction.reply(
        `Huh?! ¿Quieres que diga algo? ¿Qué te parece esto?: "No tienes suficientes puntos para hacerme hablar, nyahaha!" Consigue **${SPEAK_COST}** puntos y hablamos.`,
      );
      return;
    }

    await interaction.deferReply();

    try {
      await playAudioInVoiceChannel(voiceChannel, audioPath);
    } catch (error) {
      logger.error({ err: error, guildId, audioFile }, "Failed to play audio in voice channel");
      await sumPointsToUser(guildId, userId, SPEAK_COST);
      await interaction.editReply(
        `${getUserErrorMessage("voice_connection_failed")} Te he devuelto los **${SPEAK_COST}** puntos.`,
      );
      return;
    }

    const label = AUDIO_CHOICES.find((choice) => choice.value === audioFile)?.name ?? audioFile;

    await interaction.editReply(
      `Reproduciendo **${label}** en <#${voiceChannel.id}>. Te ha costado **${SPEAK_COST}** puntos; te quedan **${charged.points}**.`,
    );
  }
}
