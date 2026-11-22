import { isUserExcluded } from "@core/services/user.service.js";

import { userOptions } from "@shared/utils/command-options.util.js";
import { getUserErrorMessage } from "@shared/utils/error-messages.util.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { Precondition } from "@sapphire/framework";

declare module "@sapphire/framework" {
  interface Preconditions {
    NotExcludedTarget: never;
  }
}

/** Rejects the command if any user option, including in subcommands, is a member an admin excluded. */
export class NotExcludedTargetPrecondition extends Precondition {
  public constructor(context: Precondition.LoaderContext, options: Precondition.Options) {
    super(context, { ...options, name: "NotExcludedTarget" });
  }

  public override async chatInputRun(interaction: ChatInputCommandInteraction) {
    if (!interaction.inGuild()) {
      return this.ok();
    }

    for (const user of userOptions(interaction.options.data)) {
      if (await isUserExcluded(interaction.guildId, user.id)) {
        return this.error({
          message: getUserErrorMessage("target_excluded"),
          context: { code: "target_excluded", targetId: user.id },
        });
      }
    }

    return this.ok();
  }
}
