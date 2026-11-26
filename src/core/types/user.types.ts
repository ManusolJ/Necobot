import type { UserData, UserState, UserStats } from "@infrastructure/database/schema/user.schema.js";

export type GuildUser = UserData & Omit<UserState, "guildId" | "userId"> & Omit<UserStats, "guildId" | "userId">;

export interface Birthday {
  day: number;
  month: number;
}
