import { DISCORD_MAX_MESSAGE_LENGTH } from "@shared/constants/config.constants.js";

import { GREETING_MESSAGES } from "@features/greeting/greeting.messages.js";

import { describe, expect, it } from "vitest";

const DAY_NAMES = {
  1: "Lunes",
  2: "Martes",
  3: "Miércoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sábado",
  7: "Domingo",
} as const;

describe("greeting messages", () => {
  it.each(Object.entries(DAY_NAMES))("weekday %s has at least one greeting", (weekday) => {
    expect(GREETING_MESSAGES[Number(weekday) as keyof typeof DAY_NAMES].length).toBeGreaterThan(0);
  });

  // The convention: "<Día> de <Tema>: ...". Also catches a message filed under the wrong day.
  it.each(Object.entries(DAY_NAMES))("every greeting for weekday %s starts with %s", (weekday, dayName) => {
    for (const message of GREETING_MESSAGES[Number(weekday) as keyof typeof DAY_NAMES]) {
      expect(message).toMatch(new RegExp(`^${dayName} de [^:]+: \\S`, "u"));
    }
  });

  it("keeps every greeting within one Discord message", () => {
    for (const message of Object.values(GREETING_MESSAGES).flat()) {
      expect(message.length).toBeLessThanOrEqual(DISCORD_MAX_MESSAGE_LENGTH);
    }
  });
});
