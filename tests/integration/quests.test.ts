import { advanceQuest, getGuildUser } from "@core/services/user.service.js";
import { getGuildState, startGuildQuest } from "@core/services/guild.service.js";

import { resetDatabase, seedGuild, useMigratedDatabase } from "../helpers/database.js";

import { beforeAll, beforeEach, describe, expect, it } from "vitest";

const GUILD = "guild-1";
const USER = "user-1";

const MONDAY_NOON = new Date("2026-11-30T11:00:00.000Z");
const TUESDAY_NOON = new Date("2026-12-01T11:00:00.000Z");

const SLAP_THREE = { goal: 3, reward: 35 };

function step(startedAt: Date, amount = 1): { startedAt: Date; amount: number; goal: number; reward: number } {
  return { startedAt, amount, ...SLAP_THREE };
}

beforeAll(async () => {
  await useMigratedDatabase();
});

beforeEach(async () => {
  await resetDatabase();
  await seedGuild(GUILD);
});

describe("advanceQuest", () => {
  it("counts progress until the goal, then pays the reward once", async () => {
    expect(await advanceQuest(GUILD, USER, step(MONDAY_NOON))).toEqual({ status: "progress", progress: 1 });
    expect(await advanceQuest(GUILD, USER, step(MONDAY_NOON))).toEqual({ status: "progress", progress: 2 });

    const done = await advanceQuest(GUILD, USER, step(MONDAY_NOON));

    expect(done.status).toBe("completed");
    const user = await getGuildUser(GUILD, USER);
    expect(user).toMatchObject({ points: 35, historicalPoints: 35, questsCompleted: 1 });
    expect(user?.questCompletedAt).not.toBeNull();
  });

  it("ignores further actions once the quest is completed", async () => {
    await advanceQuest(GUILD, USER, step(MONDAY_NOON, 3));

    expect(await advanceQuest(GUILD, USER, step(MONDAY_NOON))).toEqual({ status: "already_completed" });
    expect(await getGuildUser(GUILD, USER)).toMatchObject({ points: 35, questsCompleted: 1 });
  });

  it("adds the action's amount, so one big action can complete it", async () => {
    expect((await advanceQuest(GUILD, USER, step(MONDAY_NOON, 5))).status).toBe("completed");
  });

  it("starts from zero on a new quest, even after completing the previous one", async () => {
    await advanceQuest(GUILD, USER, step(MONDAY_NOON, 3));

    expect(await advanceQuest(GUILD, USER, step(TUESDAY_NOON))).toEqual({ status: "progress", progress: 1 });
  });

  it("drops leftover progress from an unfinished earlier quest", async () => {
    await advanceQuest(GUILD, USER, step(MONDAY_NOON, 2));

    expect(await advanceQuest(GUILD, USER, step(TUESDAY_NOON))).toEqual({ status: "progress", progress: 1 });
  });

  it("completes only once when two actions arrive together", async () => {
    await advanceQuest(GUILD, USER, step(MONDAY_NOON, 2));

    const results = await Promise.all([
      advanceQuest(GUILD, USER, step(MONDAY_NOON)),
      advanceQuest(GUILD, USER, step(MONDAY_NOON)),
    ]);

    expect(results.filter((result) => result.status === "completed")).toHaveLength(1);
    expect(await getGuildUser(GUILD, USER)).toMatchObject({ points: 35, questsCompleted: 1 });
  });
});

describe("startGuildQuest", () => {
  const start = (startedAt: Date, questId = "violencia-gratuita") =>
    startGuildQuest({ guildId: GUILD, questId, startedAt, usedQuestIds: [questId] });

  it("starts a day's quest once, so the cron and the boot catch-up cannot both start one", async () => {
    expect(await start(MONDAY_NOON)).toBe(true);
    expect(await start(MONDAY_NOON, "charlatan")).toBe(false);

    expect(await getGuildState(GUILD)).toMatchObject({
      questId: "violencia-gratuita",
      questStartedAt: MONDAY_NOON,
      usedQuestIds: ["violencia-gratuita"],
    });
  });

  it("starts the next day's quest", async () => {
    await start(MONDAY_NOON);

    expect(await start(TUESDAY_NOON, "charlatan")).toBe(true);
    expect((await getGuildState(GUILD))?.questId).toBe("charlatan");
  });

  it("does nothing for a guild that never ran setup", async () => {
    expect(await startGuildQuest({ guildId: "unknown", questId: "x", startedAt: MONDAY_NOON, usedQuestIds: [] })).toBe(
      false,
    );
  });
});
