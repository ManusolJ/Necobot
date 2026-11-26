import { guildSettings } from "./guild.schema.js";

import { integer, pgTable, text, timestamp } from "drizzle-orm/pg-core";

/**
 * A game that holds points. The row is written when a stake is taken; completedAt null means still open.
 * Open rows are refunded on boot, since the process that ran them is gone.
 */
export const gameSessions = pgTable("game_sessions", {
  id: integer("id").primaryKey().generatedByDefaultAsIdentity(),
  guildId: text("guild_id")
    .notNull()
    .references(() => guildSettings.guildId, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  challengerId: text("challenger_id").notNull(),
  challengedId: text("challenged_id"),
  challengerStake: integer("challenger_stake").notNull().default(0),
  // 0 until the challenged player accepts.
  challengedStake: integer("challenged_stake").notNull().default(0),
  // The game's message, so boot recovery can close it.
  channelId: text("channel_id"),
  messageId: text("message_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export type GameSession = typeof gameSessions.$inferSelect;
export type GameSessionInsert = typeof gameSessions.$inferInsert;
