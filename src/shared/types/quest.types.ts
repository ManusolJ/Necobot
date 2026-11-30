/** Something a member did that a daily quest can ask for. Each one is emitted by the feature that does it. */
export type QuestAction =
  | "beg_success"
  | "scan"
  | "monster_drink"
  | "slap"
  | "gift"
  | "mines_planted"
  | "uwufy"
  | "speak"
  | "duel_bot_win"
  | "duel_win"
  | "bot_mention"
  | "book_found";

export interface QuestActionEvent {
  guildId: string;
  userId: string;
  action: QuestAction;
  /** Progress this counts for (mines planted at once, for example). Defaults to 1. */
  amount?: number;
  /** A number some quests set a minimum on: points gifted, the duel's bet. */
  value?: number;
  /** For scans: the tag the image got, or undefined when nothing was recognised. */
  tag?: string;
}
