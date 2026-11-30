import type { ChannelPurpose } from "@infrastructure/database/schema/guild.schema.js";

import { QUEST_ROTATION_HOUR } from "@features/quests/quest.constants.js";

/** The greeting opens each day's quest, so it runs at the hour quests rotate. */
export const GREETING_HOUR = QUEST_ROTATION_HOUR;

export const GREETING_CRON = `0 ${String(GREETING_HOUR)} * * *`;

export const GREETING_CHANNEL_PURPOSE: ChannelPurpose = "bot";

export const GREETING_RETRY_ATTEMPTS = 3;
export const GREETING_RETRY_DELAY_MS = 300_000;
