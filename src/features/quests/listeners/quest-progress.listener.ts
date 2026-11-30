import type { QuestActionEvent } from "@shared/types/quest.types.js";

import { questEvents, QUEST_ACTION_EVENT } from "@shared/utils/quest-events.util.js";

import { recordQuestAction } from "../quest.service.js";

import { Listener } from "@sapphire/framework";

/** Checks every quest action the features emit against the guild's active quest. */
export class QuestProgressListener extends Listener {
  public constructor(context: Listener.LoaderContext, options: Listener.Options) {
    super(context, { ...options, emitter: questEvents, event: QUEST_ACTION_EVENT });
  }

  public override async run(event: QuestActionEvent): Promise<void> {
    await recordQuestAction(event);
  }
}
