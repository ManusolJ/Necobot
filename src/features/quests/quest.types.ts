import type { QuestAction, QuestActionEvent } from "@shared/types/quest.types.js";

export interface Quest {
  /** Stable key stored in guild_state. Never rename one that has been used. */
  id: string;
  name: string;
  task: string;
  /** Progress needed: actions done, or the sum of their amounts. */
  goal: number;
  /** Points paid on completion. They count as historical points. */
  reward: number;
  action: QuestAction;
  /** Extra condition an action must meet to count, such as a minimum bet or a scan tag. */
  accepts?: (event: QuestActionEvent) => boolean;
}

export interface ActiveQuest {
  quest: Quest;
  startedAt: Date;
}
