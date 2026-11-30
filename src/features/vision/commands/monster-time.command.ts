import { recordDrink, claimDailyDrink, releaseDailyDrink } from "@core/services/user.service.js";

import { isFriday } from "@shared/utils/calendar.util.js";
import { randomInt } from "@shared/utils/random-int.util.js";
import { pickRandom } from "@shared/utils/pick-random.util.js";
import { emitQuestAction } from "@shared/utils/quest-events.util.js";
import { formatMessage } from "@shared/utils/format-message.util.js";
import { requireGuildMember } from "@shared/utils/guild-context.util.js";

import type { Inspection, VisionResult } from "../vision.types.js";

import { analyzeImage } from "../vision.service.js";
import { VISION_FALLBACK } from "../vision.messages.js";
import { assertSupportedImage, downloadImage } from "../image-attachment.util.js";
import { MAX_POINTS_CHANGE_PER_DRINK, MIN_POINTS_CHANGE_PER_DRINK } from "../monster.constants.js";
import { FRIDAY_MONSTER, IS_NOT_FRIDAY, MONSTER_COOLDOWN, NOT_A_MONSTER } from "../monster.messages.js";

import type { Attachment, ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { AttachmentBuilder, MessageFlags, InteractionContextType } from "discord.js";

/**
 * /monster-time, once a day: show a Monster can. On Fridays it pays; on other days it costs the same range.
 * If the picture is not a Monster or the scan fails, the day's attempt is handed back.
 */
export class MonsterTimeCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured", "NotExcluded"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("monster-time")
        .setContexts(InteractionContextType.Guild)
        .setDescription("Enseñame un monster un viernes y te dare una recompensa (mas te vale que sea viernes)")
        .addAttachmentOption((option) =>
          option.setName("monster").setDescription("Tu precioso monstruo").setRequired(true),
        ),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    const { guildId, member } = requireGuildMember(interaction);
    const attachment = interaction.options.getAttachment("monster", true);

    assertSupportedImage(attachment);

    const claim = await claimDailyDrink(guildId, member.id);

    if (!claim) {
      await interaction.reply({
        content: formatMessage(pickRandom(MONSTER_COOLDOWN), { user: member.displayName }),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    let counted = false;

    try {
      await interaction.deferReply();

      const inspection = await this.inspect(interaction, attachment);

      if (!inspection) {
        return;
      }

      if (!this.isMonster(inspection.result)) {
        await interaction.editReply({
          content: formatMessage(pickRandom(NOT_A_MONSTER), { user: member.displayName }),
          files: [inspection.file],
        });
        return;
      }

      const friday = isFriday();
      const amount = randomInt(MIN_POINTS_CHANGE_PER_DRINK, MAX_POINTS_CHANGE_PER_DRINK);

      await recordDrink(guildId, member.id, friday ? amount : -amount);
      counted = true;

      await interaction.editReply({
        content: this.buildReply(member.displayName, amount, friday),
        files: [inspection.file],
      });

      emitQuestAction({ guildId, userId: member.id, action: "monster_drink" });
    } finally {
      if (!counted) {
        await releaseDailyDrink(guildId, member.id, claim.previous);
      }
    }
  }

  private async inspect(
    interaction: ChatInputCommandInteraction,
    attachment: Attachment,
  ): Promise<Inspection | undefined> {
    const image = await downloadImage(attachment);

    if (!image) {
      await interaction.editReply(VISION_FALLBACK);
      return undefined;
    }

    const file = new AttachmentBuilder(Buffer.from(await image.arrayBuffer()), { name: attachment.name });
    const result = await analyzeImage(image);

    if (result.status === "unavailable") {
      await interaction.editReply({ content: VISION_FALLBACK, files: [file] });
      return undefined;
    }

    return { file, result };
  }

  private isMonster(result: VisionResult): boolean {
    return result.status === "tagged" && result.tagId === "energy_drink";
  }

  private buildReply(displayName: string, points: number, friday: boolean): string {
    const messages = friday ? FRIDAY_MONSTER : IS_NOT_FRIDAY;

    return formatMessage(pickRandom(messages), { user: displayName, points });
  }
}
