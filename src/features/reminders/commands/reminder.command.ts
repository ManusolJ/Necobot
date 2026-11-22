import { formatMessage } from "@shared/utils/format-message.util.js";

import type { ReminderUnit } from "../reminder-unit.type.js";
import type { ReminderPayload } from "../reminder-payload.type.js";

import { MAX_PENDING_REMINDERS } from "../reminder.constants.js";
import { REMINDER_LIMIT_REACHED } from "../reminder.messages.js";

import type { ChatInputCommandInteraction } from "discord.js";
import type { ApplicationCommandRegistry, Awaitable } from "@sapphire/framework";

import { Command } from "@sapphire/framework";
import { MessageFlags, InteractionContextType } from "discord.js";

const MAX_QUANTITY = 60;
const MAX_NOTE_LENGTH = 200;

const UNIT_MS = {
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
} as const satisfies Record<ReminderUnit, number>;

function isReminderUnit(value: string): value is ReminderUnit {
  return Object.hasOwn(UNIT_MS, value);
}

/** /reminder, queues a one-off BullMQ job that mentions the user in this channel later. Survives restarts. */
export class ReminderCommand extends Command {
  public constructor(context: Command.LoaderContext, options: Command.Options) {
    super(context, {
      ...options,
      preconditions: ["GuildConfigured", "NotExcluded"],
    });
  }

  public override registerApplicationCommands(registry: ApplicationCommandRegistry): Awaitable<void> {
    registry.registerChatInputCommand((builder) =>
      builder
        .setName("reminder")
        .setContexts(InteractionContextType.Guild)
        .setDescription("Te aviso con una mención cuando pase el tiempo que elijas")
        .addStringOption((option) =>
          option
            .setName("unit")
            .setDescription("Unidad de tiempo")
            .setRequired(true)
            .addChoices(
              { name: "Minutos", value: "minutes" satisfies ReminderUnit },
              { name: "Horas", value: "hours" satisfies ReminderUnit },
              { name: "Días", value: "days" satisfies ReminderUnit },
            ),
        )
        .addIntegerOption((option) =>
          option
            .setName("quantity")
            .setDescription(`Cuantas unidades (1-${MAX_QUANTITY})`)
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(MAX_QUANTITY),
        )
        .addStringOption((option) =>
          option
            .setName("message")
            .setDescription("Qué quieres que te recuerde")
            .setRequired(false)
            .setMaxLength(MAX_NOTE_LENGTH),
        ),
    );
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction): Promise<void> {
    if ((await this.pendingReminders(interaction.user.id)) >= MAX_PENDING_REMINDERS) {
      await interaction.reply({
        content: formatMessage(REMINDER_LIMIT_REACHED, { max: MAX_PENDING_REMINDERS }),
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    const unit = interaction.options.getString("unit", true);
    const quantity = interaction.options.getInteger("quantity", true);
    const note = interaction.options.getString("message", false);

    const delay = quantity * UNIT_MS[isReminderUnit(unit) ? unit : "minutes"];
    const firesAt = Math.floor((Date.now() + delay) / 1000);

    const payload: ReminderPayload = {
      channelId: interaction.channelId,
      userId: interaction.user.id,
      note: note ?? null,
    };

    await this.container.tasks.create({ name: "reminder", payload }, { repeated: false, delay });

    await interaction.reply({
      content: `⏰ Hecho. Te aviso <t:${firesAt}:R> (<t:${firesAt}:f>).${note ? ` Recordatorio: **${note}**` : ""}`,
      flags: MessageFlags.Ephemeral,
    });
  }

  /** Reminders this user has queued that have not fired yet. */
  private async pendingReminders(userId: string): Promise<number> {
    const jobs = await this.container.tasks.list({ types: ["delayed"] });

    return jobs.filter((job) => job.name === "reminder" && (job.data as Partial<ReminderPayload>).userId === userId)
      .length;
  }
}
