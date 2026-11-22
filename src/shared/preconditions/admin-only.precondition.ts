import { getUserErrorMessage } from "@shared/utils/error-messages.util.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { PermissionFlagsBits } from "discord.js";
import { Precondition } from "@sapphire/framework";

declare module "@sapphire/framework" {
  interface Preconditions {
    AdminOnly: never;
  }
}

/**
 * Requires the Administrator permission. setDefaultMemberPermissions only hides a command, and server admins
 * can open it to other roles in the integration settings; this check holds either way.
 */
export class AdminOnlyPrecondition extends Precondition {
  public constructor(context: Precondition.LoaderContext, options: Precondition.Options) {
    super(context, { ...options, name: "AdminOnly" });
  }

  public override chatInputRun(interaction: ChatInputCommandInteraction) {
    return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
      ? this.ok()
      : this.error({ message: getUserErrorMessage("admin_only"), context: { code: "admin_only" } });
  }
}
