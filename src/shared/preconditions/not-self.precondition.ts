import { userOptions } from "@shared/utils/command-options.util.js";
import { getUserErrorMessage } from "@shared/utils/error-messages.util.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { Precondition } from "@sapphire/framework";

declare module "@sapphire/framework" {
  interface Preconditions {
    NotSelf: never;
  }
}

/** Rejects the command if any user option, including in subcommands, is the caller. */
export class NotSelfPrecondition extends Precondition {
  public constructor(context: Precondition.LoaderContext, options: Precondition.Options) {
    super(context, { ...options, name: "NotSelf" });
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction) {
    if (!interaction.inGuild()) {
      return this.ok();
    }

    return userOptions(interaction.options.data).some((user) => user.id === interaction.user.id)
      ? this.error({ message: getUserErrorMessage("target_is_self"), context: { code: "target_is_self" } })
      : this.ok();
  }
}
