import { recordSlap } from "@core/services/user.service.js";
import { payForAction } from "@core/services/paid-action.service.js";

import { assetPath } from "@shared/utils/asset-path.util.js";
import { pickRandom } from "@shared/utils/pick-random.util.js";
import { emitQuestAction } from "@shared/utils/quest-events.util.js";
import { formatMessage } from "@shared/utils/format-message.util.js";
import { requireGuildMember } from "@shared/utils/guild-context.util.js";

import { NO_POINTS_MESSAGE, SLAP_COST, SLAP_RESOLUTIONS } from "../slap.constants.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { AttachmentBuilder, MessageFlags, InteractionContextType } from "discord.js";

/** /slap, pays SLAP_COST to slap a member with a random image. Refunds if the slap cannot be sent. */
export class SlapCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured", "NotExcluded", "NotABot", "NotSelf", "NotExcludedTarget"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("slap")
        .setContexts(InteractionContextType.Guild)
        .setDescription("Dale un buen golpe a alguien en los inmecionables")
        .addUserOption((option) =>
          option.setName("user").setDescription("El usuario que quieres slapear").setRequired(true),
        ),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const target = interaction.options.getUser("user", true);
    const { guildId, member } = requireGuildMember(interaction);

    const outcome = await payForAction(guildId, member.id, SLAP_COST, async () => {
      await recordSlap(guildId, target.id);

      const resolution = pickRandom(SLAP_RESOLUTIONS);
      const attachment = new AttachmentBuilder(assetPath("img", resolution.image), { name: resolution.image });

      await interaction.reply({
        content: formatMessage(resolution.message, { user: `<@${target.id}>` }),
        files: [attachment],
      });
    });

    if (!outcome.paid) {
      await interaction.reply({ content: NO_POINTS_MESSAGE, flags: MessageFlags.Ephemeral });
      return;
    }

    emitQuestAction({ guildId, userId: member.id, action: "slap" });
  }
}
