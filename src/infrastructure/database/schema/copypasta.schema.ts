import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

/** Copypastas already posted, so the daily task does not repeat one within COPYPASTA_MEMORY_DAYS. */
export const copypastaPosts = pgTable("copypasta_posts", {
  postId: text("post_id").primaryKey(),
  postedAt: timestamp("posted_at", { withTimezone: true }).notNull(),
});
