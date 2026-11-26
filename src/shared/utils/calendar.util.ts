import { BOT_TIMEZONE } from "@shared/constants/config.constants.js";

import { DateTime } from "luxon";

// Every date helper here works in BOT_TIMEZONE.

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return DateTime.fromJSDate(a, { zone: BOT_TIMEZONE }).hasSame(DateTime.fromJSDate(b, { zone: BOT_TIMEZONE }), "day");
}

export function isFriday(now: Date = new Date()): boolean {
  return DateTime.fromJSDate(now, { zone: BOT_TIMEZONE }).weekday === 5;
}

export function nowInBotZone(): DateTime {
  return DateTime.now().setZone(BOT_TIMEZONE);
}

export function daysInMonth(month: number, year: number): number {
  return DateTime.fromObject({ year, month, day: 1 }, { zone: BOT_TIMEZONE }).daysInMonth ?? 0;
}
