export type ReminderUnit = "minutes" | "hours" | "days";

export interface ReminderPayload {
  userId: string;
  channelId: string;
  note: string | null;
}
