import { sql } from "drizzle-orm";
import { integer, pgEnum, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * What an /add-channel channel is for. bot: the daily greeting and quest. copypasta: the daily copypasta.
 * archive: /clean's copies. memes and announcements are reserved for planned features; no code reads them yet.
 */
export const channelPurpose = pgEnum("channel_purpose", ["bot", "memes", "copypasta", "announcements", "archive"]);

export type ChannelPurpose = (typeof channelPurpose.enumValues)[number];

/** Written by /settings. setupCompletedAt marks the guild as configured (see the GuildConfigured precondition). */
export const guildSettings = pgTable("guild_settings", {
  guildId: text("guild_id").primaryKey(),
  mainChannelId: text("main_channel_id"),
  // Members with this role get a second roll on /beg.
  specialRoleId: text("special_role_id"),
  setupCompletedAt: timestamp("setup_completed_at", { withTimezone: true }),
});

export type GuildSettings = typeof guildSettings.$inferSelect;
export type GuildSettingsInsert = typeof guildSettings.$inferInsert;

/** Per-guild values that change during play. activeMines: mines waiting in the main channel. */
export const guildState = pgTable("guild_state", {
  guildId: text("guild_id")
    .primaryKey()
    .references(() => guildSettings.guildId, { onDelete: "cascade" }),
  activeMines: integer("active_mines").notNull().default(0),
  // Today's quest and when it started. A quest runs until the next one starts.
  questId: text("quest_id"),
  questStartedAt: timestamp("quest_started_at", { withTimezone: true }),
  // Quests already used in this round, so none repeats until every quest has been used once.
  usedQuestIds: text("used_quest_ids")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
});

export type GuildState = typeof guildState.$inferSelect;

/** Extra channels registered with /add-channel, one per purpose per guild. */
export const guildChannels = pgTable(
  "guild_channels",
  {
    guildId: text("guild_id")
      .notNull()
      .references(() => guildSettings.guildId, { onDelete: "cascade" }),
    purpose: channelPurpose("purpose").notNull(),
    channelId: text("channel_id").notNull(),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.purpose] })],
);

export type GuildChannel = typeof guildChannels.$inferSelect;
export type GuildChannelInsert = typeof guildChannels.$inferInsert;
