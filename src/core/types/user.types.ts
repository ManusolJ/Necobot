import type { UserData, UserState, UserStats } from "@infrastructure/database/schema/user.schema.js";

export type GuildUser = UserData & Omit<UserState, "guildId" | "userId"> & Omit<UserStats, "guildId" | "userId">;

export interface Birthday {
  day: number;
  month: number;
}

/** What advancing a member's daily quest did. */
export type QuestAdvance =
  { status: "already_completed" } | { status: "progress"; progress: number } | { status: "completed"; user: GuildUser };
