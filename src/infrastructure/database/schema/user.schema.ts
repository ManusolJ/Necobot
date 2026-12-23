import { guildSettings } from "./guild.schema.js";

import { foreignKey, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

/**
 * A guild member is three rows sharing (guild_id, user_id): user_data, user_state and user_stats.
 * This one holds who they are: birthday and opt-out.
 */
export const userData = pgTable(
  "user_data",
  {
    guildId: text("guild_id")
      .notNull()
      .references(() => guildSettings.guildId, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    birthdayDay: integer("birthday_day"),
    birthdayMonth: integer("birthday_month"),
    // Last year the birthday gift was paid, so it is paid once a year.
    birthdayCheeredYear: integer("birthday_cheered_year"),
    // Last year the "birthday in a week" warning was posted.
    birthdayWarnedYear: integer("birthday_warned_year"),
    // Set when an admin excludes the member from the bot; null means they take part.
    excludedAt: timestamp("excluded_at", { withTimezone: true }),
  },
  (table) => [primaryKey({ columns: [table.guildId, table.userId] })],
);

export type UserData = typeof userData.$inferSelect;

/** What a member has now: balance and daily cooldowns. Points can go negative after penalties. */
export const userState = pgTable(
  "user_state",
  {
    guildId: text("guild_id").notNull(),
    userId: text("user_id").notNull(),
    points: integer("points").notNull().default(0),
    // Stored in the is_uwufied column, named before it became a counter.
    uwufiedMessagesLeft: integer("is_uwufied").notNull().default(0),
    // Last /beg and last /monster-time attempt. Each is allowed once per day in BOT_TIMEZONE.
    lastBeggedAt: timestamp("last_begged_at", { withTimezone: true }),
    lastDrunkAt: timestamp("last_drinked_at", { withTimezone: true }),
    // Daily quest. Progress belongs to the quest that started at questProgressAt; a newer quest starts it again
    // from zero. That quest is done once progress reaches its goal; questCompletedAt records when.
    questProgress: integer("quest_progress").notNull().default(0),
    questProgressAt: timestamp("quest_progress_at", { withTimezone: true }),
    questCompletedAt: timestamp("quest_completed_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId] }),
    foreignKey({
      columns: [table.guildId, table.userId],
      foreignColumns: [userData.guildId, userData.userId],
    }).onDelete("cascade"),
  ],
);

export type UserState = typeof userState.$inferSelect;

/** Lifetime counters shown on /profile. historicalPoints counts points the bot granted, not transfers or refunds. */
export const userStats = pgTable(
  "user_stats",
  {
    guildId: text("guild_id").notNull(),
    userId: text("user_id").notNull(),
    historicalPoints: integer("historical_points").notNull().default(0),
    timesBegged: integer("times_begged").notNull().default(0),
    timesSlapped: integer("times_slapped").notNull().default(0),
    scannedThings: integer("scanned_things").notNull().default(0),
    activatedMines: integer("activated_mines").notNull().default(0),
    monstersDrunk: integer("monsters_drinked").notNull().default(0),
    questsCompleted: integer("quests_completed").notNull().default(0),
    // Lifetime points spent on casino chips. Written only by the casino API; cashing out never lowers it.
    gambledPoints: integer("gambled_points").notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.guildId, table.userId] }),
    foreignKey({
      columns: [table.guildId, table.userId],
      foreignColumns: [userData.guildId, userData.userId],
    }).onDelete("cascade"),
  ],
);

export type UserStats = typeof userStats.$inferSelect;
