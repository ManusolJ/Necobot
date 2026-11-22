import type { CommandInteractionOption, User } from "discord.js";

/** Every user picked in the command's options, including inside subcommands. */
export function userOptions(options: readonly CommandInteractionOption[]): User[] {
  return options.flatMap((option) => [...(option.user ? [option.user] : []), ...userOptions(option.options ?? [])]);
}
