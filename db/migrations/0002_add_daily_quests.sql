ALTER TABLE "user_state" ADD COLUMN "quest_progress" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "user_state" ADD COLUMN "quest_progress_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_stats" ADD COLUMN "quests_completed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "guild_state" ADD COLUMN "quest_id" text;--> statement-breakpoint
ALTER TABLE "guild_state" ADD COLUMN "quest_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "guild_state" ADD COLUMN "used_quest_ids" text[] DEFAULT '{}'::text[] NOT NULL;