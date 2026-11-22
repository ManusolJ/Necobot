import { logger } from "@infrastructure/config/logger.config.js";

import type { CustomDeniedMessages } from "@shared/types/denied-messages.type.js";

import { safeReply } from "@shared/utils/safe-reply.util.js";
import { formatMessage } from "@shared/utils/format-message.util.js";

import type { ChatInputCommand, ChatInputCommandDeniedPayload, UserError } from "@sapphire/framework";

import { MessageFlags } from "discord.js";
import { Events, Listener } from "@sapphire/framework";

function hasDeniedMessages(command: ChatInputCommand): command is ChatInputCommand & CustomDeniedMessages {
  return "deniedMessages" in command;
}

/** The command's own message for this code, if it has one; otherwise the precondition's message. */
export function deniedMessage(error: UserError, command: ChatInputCommand): string {
  const { code, targetId } = (error.context ?? {}) as { code?: string; targetId?: string };
  const custom = code !== undefined && hasDeniedMessages(command) ? command.deniedMessages[code] : undefined;

  return custom === undefined ? error.message : formatMessage(custom, { target: targetId ? `<@${targetId}>` : "" });
}

/** Shows the failed precondition's message to the user, privately. */
export class CommandDeniedListener extends Listener<typeof Events.ChatInputCommandDenied> {
  public constructor(context: Listener.LoaderContext, options: Listener.Options) {
    super(context, { ...options, event: Events.ChatInputCommandDenied });
  }

  public override async run(error: UserError, payload: ChatInputCommandDeniedPayload): Promise<void> {
    logger.info(
      {
        command: payload.command.name,
        userId: payload.interaction.user.id,
        guildId: payload.interaction.guildId,
        identifier: error.identifier,
        reason: error.message,
      },
      "Command denied by precondition",
    );

    await safeReply(payload.interaction, {
      content: deniedMessage(error, payload.command),
      flags: MessageFlags.Ephemeral,
    });
  }
}
