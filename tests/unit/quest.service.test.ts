import type { GuildUser } from "@core/types/user.types.js";

import { BOT_TIMEZONE } from "@shared/constants/config.constants.js";

import { QUESTS } from "@features/quests/quest.constants.js";

import { DateTime } from "luxon";
import { container } from "@sapphire/framework";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getGuildState: vi.fn(),
  getGuildChannel: vi.fn(),
  startGuildQuest: vi.fn(),
  advanceQuest: vi.fn(),
  isUserExcluded: vi.fn(),
  fetchChannel: vi.fn(),
  send: vi.fn(),
}));

vi.mock("@core/services/guild.service.js", () => ({
  getGuildState: mocks.getGuildState,
  getGuildChannel: mocks.getGuildChannel,
  startGuildQuest: mocks.startGuildQuest,
}));
vi.mock("@core/services/user.service.js", () => ({
  advanceQuest: mocks.advanceQuest,
  isUserExcluded: mocks.isUserExcluded,
}));

container.client = { channels: { fetch: mocks.fetchChannel } } as never;

const { questPeriodStart, pickNextQuest, getActiveQuest, startDailyQuest, describeProgress, recordQuestAction } =
  await import("@features/quests/quest.service.js");

const GUILD = "guild-1";
const USER = "user-1";

function at(iso: string): DateTime {
  return DateTime.fromISO(iso, { zone: BOT_TIMEZONE });
}

const AFTERNOON = at("2026-11-30T15:00");
const TODAY_NOON = at("2026-11-30T12:00").toJSDate();

function quest(id: string) {
  const found = QUESTS.find((candidate) => candidate.id === id);
  if (!found) {
    throw new Error(`Unknown quest in fixture: ${id}`);
  }
  return found;
}

function stateWith(questId: string | null, questStartedAt: Date | null, usedQuestIds: string[] = []) {
  return { guildId: GUILD, activeMines: 0, questId, questStartedAt, usedQuestIds };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isUserExcluded.mockResolvedValue(false);
  mocks.getGuildChannel.mockResolvedValue({ guildId: GUILD, purpose: "bot", channelId: "bot-channel" });
  mocks.fetchChannel.mockResolvedValue({ isSendable: () => true, send: mocks.send });
  mocks.send.mockResolvedValue(undefined);
});

describe("questPeriodStart", () => {
  it("is today's noon from noon onwards", () => {
    expect(questPeriodStart(at("2026-11-30T12:00"))).toEqual(TODAY_NOON);
    expect(questPeriodStart(AFTERNOON)).toEqual(TODAY_NOON);
  });

  it("is yesterday's noon before noon, so the morning still belongs to yesterday's quest", () => {
    expect(questPeriodStart(at("2026-11-30T11:59"))).toEqual(at("2026-11-29T12:00").toJSDate());
  });
});

describe("pickNextQuest", () => {
  it("never repeats a quest within a round", () => {
    const used = QUESTS.slice(0, -1).map((candidate) => candidate.id);
    const last = QUESTS.at(-1);

    const { quest: picked, usedQuestIds } = pickNextQuest(used, null);

    expect(picked).toBe(last);
    expect(usedQuestIds).toEqual([...used, last?.id]);
  });

  it("starts a new round when all were used, without repeating yesterday's", () => {
    const all = QUESTS.map((candidate) => candidate.id);

    for (let i = 0; i < 20; i++) {
      const { quest: picked, usedQuestIds } = pickNextQuest(all, "charlatan");

      expect(picked.id).not.toBe("charlatan");
      expect(usedQuestIds).toEqual([picked.id]);
    }
  });

  it("forgets ids of quests that no longer exist", () => {
    expect(pickNextQuest(["deleted-quest"], null).usedQuestIds).not.toContain("deleted-quest");
  });
});

describe("getActiveQuest", () => {
  it("returns the quest started at the current period's start", async () => {
    mocks.getGuildState.mockResolvedValue(stateWith("charlatan", TODAY_NOON));

    expect(await getActiveQuest(GUILD, AFTERNOON)).toEqual({ quest: quest("charlatan"), startedAt: TODAY_NOON });
  });

  it("ignores a quest left over from an earlier day", async () => {
    mocks.getGuildState.mockResolvedValue(stateWith("charlatan", at("2026-11-28T12:00").toJSDate()));

    expect(await getActiveQuest(GUILD, AFTERNOON)).toBeUndefined();
  });

  it("ignores an id that is not in the quest list", async () => {
    mocks.getGuildState.mockResolvedValue(stateWith("deleted-quest", TODAY_NOON));

    expect(await getActiveQuest(GUILD, AFTERNOON)).toBeUndefined();
  });
});

describe("startDailyQuest", () => {
  it("picks an unused quest and claims the day", async () => {
    mocks.getGuildState.mockResolvedValue(stateWith(null, null));
    mocks.startGuildQuest.mockResolvedValue(true);

    const started = await startDailyQuest(GUILD, TODAY_NOON);

    expect(started).toBeDefined();
    expect(mocks.startGuildQuest).toHaveBeenCalledWith({
      guildId: GUILD,
      questId: started?.id,
      startedAt: TODAY_NOON,
      usedQuestIds: [started?.id],
    });
  });

  it("does nothing when today's quest already started", async () => {
    mocks.getGuildState.mockResolvedValue(stateWith("charlatan", TODAY_NOON));

    expect(await startDailyQuest(GUILD, TODAY_NOON)).toBeUndefined();
    expect(mocks.startGuildQuest).not.toHaveBeenCalled();
  });

  it("returns undefined when another run claimed the day first", async () => {
    mocks.getGuildState.mockResolvedValue(stateWith(null, null));
    mocks.startGuildQuest.mockResolvedValue(false);

    expect(await startDailyQuest(GUILD, TODAY_NOON)).toBeUndefined();
  });
});

describe("describeProgress", () => {
  const active = { quest: quest("violencia-gratuita"), startedAt: TODAY_NOON };
  const member = (questProgress: number, questProgressAt: Date | null) =>
    ({ questProgress, questProgressAt }) as GuildUser;

  it("shows progress on this quest", () => {
    expect(describeProgress(member(2, TODAY_NOON), active)).toBe("2/3");
  });

  it("shows zero for progress left over from another quest, or no member at all", () => {
    expect(describeProgress(member(2, at("2026-11-29T12:00").toJSDate()), active)).toBe("0/3");
    expect(describeProgress(undefined, active)).toBe("0/3");
  });

  it("says it is done once the goal is reached", () => {
    expect(describeProgress(member(3, TODAY_NOON), active)).not.toMatch(/\//u);
  });
});

describe("recordQuestAction", () => {
  function activeQuest(id: string): void {
    mocks.getGuildState.mockResolvedValue(stateWith(id, TODAY_NOON));
  }

  it("advances the quest by the action's amount", async () => {
    activeQuest("sembrador");
    mocks.advanceQuest.mockResolvedValue({ status: "progress", progress: 2 });

    const counted = await recordQuestAction(
      { guildId: GUILD, userId: USER, action: "mines_planted", amount: 2 },
      AFTERNOON,
    );

    expect(counted).toBe(true);
    expect(mocks.advanceQuest).toHaveBeenCalledWith(GUILD, USER, {
      startedAt: TODAY_NOON,
      amount: 2,
      goal: 3,
      reward: 80,
    });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("ignores actions of another kind", async () => {
    activeQuest("sembrador");

    expect(await recordQuestAction({ guildId: GUILD, userId: USER, action: "slap" }, AFTERNOON)).toBe(false);
    expect(mocks.advanceQuest).not.toHaveBeenCalled();
  });

  it("ignores actions the quest's condition rejects", async () => {
    activeQuest("censo-felino");

    expect(await recordQuestAction({ guildId: GUILD, userId: USER, action: "scan", tag: "dog" }, AFTERNOON)).toBe(
      false,
    );
    expect(await recordQuestAction({ guildId: GUILD, userId: USER, action: "scan" }, AFTERNOON)).toBe(false);
    expect(mocks.advanceQuest).not.toHaveBeenCalled();
  });

  it("ignores excluded members", async () => {
    activeQuest("indigente-profesional");
    mocks.isUserExcluded.mockResolvedValue(true);

    expect(await recordQuestAction({ guildId: GUILD, userId: USER, action: "beg_success" }, AFTERNOON)).toBe(false);
    expect(mocks.advanceQuest).not.toHaveBeenCalled();
  });

  it("does nothing without an active quest", async () => {
    mocks.getGuildState.mockResolvedValue(stateWith(null, null));

    expect(await recordQuestAction({ guildId: GUILD, userId: USER, action: "beg_success" }, AFTERNOON)).toBe(false);
  });

  it("announces a completion in the bot channel, mentioning only the member", async () => {
    activeQuest("indigente-profesional");
    mocks.advanceQuest.mockResolvedValue({ status: "completed", user: {} });

    await recordQuestAction({ guildId: GUILD, userId: USER, action: "beg_success" }, AFTERNOON);

    expect(mocks.fetchChannel).toHaveBeenCalledWith("bot-channel");
    const message = mocks.send.mock.calls[0]?.[0] as { content: string; allowedMentions: unknown };
    expect(message.content).toContain(`<@${USER}>`);
    expect(message.content).toContain("40");
    expect(message.allowedMentions).toEqual({ users: [USER] });
  });

  it("reports an already completed quest as not counted", async () => {
    activeQuest("indigente-profesional");
    mocks.advanceQuest.mockResolvedValue({ status: "already_completed" });

    expect(await recordQuestAction({ guildId: GUILD, userId: USER, action: "beg_success" }, AFTERNOON)).toBe(false);
    expect(mocks.send).not.toHaveBeenCalled();
  });
});

describe("quest list", () => {
  it("has unique ids and positive goals and rewards", () => {
    expect(new Set(QUESTS.map((candidate) => candidate.id)).size).toBe(QUESTS.length);

    for (const candidate of QUESTS) {
      expect(candidate.goal).toBeGreaterThan(0);
      expect(candidate.reward).toBeGreaterThan(0);
    }
  });
});
