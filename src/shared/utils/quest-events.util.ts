import type { QuestActionEvent } from "@shared/types/quest.types.js";

import { EventEmitter } from "node:events";

export const QUEST_ACTION_EVENT = "questAction";

/**
 * Carries quest actions from the features that perform them to the quests feature, which listens with a Sapphire
 * listener (emitter: questEvents). Features only emit; they never know which quest is active.
 */
export const questEvents = new EventEmitter();

/** Reports a quest action. Fire and forget: the quest listener handles and logs its own failures. */
export function emitQuestAction(event: QuestActionEvent): void {
  questEvents.emit(QUEST_ACTION_EVENT, event);
}
