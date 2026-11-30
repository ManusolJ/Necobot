import { BOT_TIMEZONE } from "@shared/constants/config.constants.js";

import type { EmbedBuilder } from "discord.js";

import { DateTime } from "luxon";
import { container } from "@sapphire/framework";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getChannelsByPurpose: vi.fn(),
  getGuildState: vi.fn(),
  startGuildQuest: vi.fn(),
  fetchChannel: vi.fn(),
}));

vi.mock("@core/services/guild.service.js", () => ({
  getChannelsByPurpose: mocks.getChannelsByPurpose,
  getGuildState: mocks.getGuildState,
  startGuildQuest: mocks.startGuildQuest,
  getGuildChannel: vi.fn(),
}));
vi.mock("@core/services/user.service.js", () => ({ advanceQuest: vi.fn(), isUserExcluded: vi.fn() }));

// One distinct message per day, so a test can tell which day's list was used. Wednesday has none.
vi.mock("@features/greeting/greeting.messages.js", () => ({
  GREETING_MESSAGES: {
    1: ["monday"],
    2: ["tuesday"],
    3: [],
    4: ["thursday"],
    5: ["friday"],
    6: ["saturday"],
    7: ["sunday"],
  },
}));

container.client = { channels: { fetch: mocks.fetchChannel } } as never;

const { runDailyGreeting } = await import("@features/greeting/greeting.service.js");

function noonOn(date: string): DateTime {
  return DateTime.fromISO(`${date}T12:00`, { zone: BOT_TIMEZONE });
}

const NOON = noonOn("2026-11-30"); // a Monday

function sendableChannel() {
  return { isSendable: () => true, send: vi.fn().mockResolvedValue(undefined) };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getGuildState.mockResolvedValue({
    guildId: "g1",
    activeMines: 0,
    questId: null,
    questStartedAt: null,
    usedQuestIds: [],
  });
  mocks.startGuildQuest.mockResolvedValue(true);
});

describe("runDailyGreeting", () => {
  it("posts the greeting, then the day's quest, in the bot channel", async () => {
    const channel = sendableChannel();
    mocks.getChannelsByPurpose.mockResolvedValue([{ guildId: "g1", purpose: "bot", channelId: "c1" }]);
    mocks.fetchChannel.mockResolvedValue(channel);

    await runDailyGreeting(NOON);

    expect(mocks.getChannelsByPurpose).toHaveBeenCalledWith("bot");
    expect(mocks.startGuildQuest).toHaveBeenCalledWith(
      expect.objectContaining({ guildId: "g1", startedAt: NOON.toJSDate() }),
    );
    expect(channel.send).toHaveBeenCalledTimes(2);

    const [greeting] = channel.send.mock.calls[0] as [{ content: string }];
    const [quest] = channel.send.mock.calls[1] as [{ embeds: EmbedBuilder[] }];
    expect(greeting.content).toBe("monday");
    expect(quest.embeds[0]?.data.title).toMatch(/^Misión del día/u);
  });

  // ISO weekdays: 1 is Monday and 7 is Sunday, on any machine locale.
  it.each([
    ["2026-11-30", "monday"],
    ["2026-12-04", "friday"],
    ["2026-12-05", "saturday"],
    ["2026-12-06", "sunday"],
  ])("greets %s with that weekday's messages", async (date, expected) => {
    const channel = sendableChannel();
    mocks.getChannelsByPurpose.mockResolvedValue([{ guildId: "g1", purpose: "bot", channelId: "c1" }]);
    mocks.fetchChannel.mockResolvedValue(channel);

    await runDailyGreeting(noonOn(date));

    expect(channel.send).toHaveBeenNthCalledWith(1, expect.objectContaining({ content: expected }));
  });

  it("still posts the quest on a day with no greeting messages", async () => {
    const channel = sendableChannel();
    mocks.getChannelsByPurpose.mockResolvedValue([{ guildId: "g1", purpose: "bot", channelId: "c1" }]);
    mocks.fetchChannel.mockResolvedValue(channel);

    await runDailyGreeting(noonOn("2026-12-02"));

    expect(channel.send).toHaveBeenCalledOnce();
    expect(channel.send).toHaveBeenCalledWith({ embeds: [expect.any(Object)] });
  });

  it("does not greet twice when today's quest already started", async () => {
    const channel = sendableChannel();
    mocks.getChannelsByPurpose.mockResolvedValue([{ guildId: "g1", purpose: "bot", channelId: "c1" }]);
    mocks.fetchChannel.mockResolvedValue(channel);
    mocks.startGuildQuest.mockResolvedValue(false);

    await runDailyGreeting(NOON);

    expect(channel.send).not.toHaveBeenCalled();
  });

  it("skips an unavailable channel without starting that guild's quest", async () => {
    mocks.getChannelsByPurpose.mockResolvedValue([{ guildId: "g1", purpose: "bot", channelId: "gone" }]);
    mocks.fetchChannel.mockRejectedValue(new Error("Unknown Channel"));

    await runDailyGreeting(NOON);

    expect(mocks.startGuildQuest).not.toHaveBeenCalled();
  });

  it("keeps going when one guild fails", async () => {
    const failing = { isSendable: () => true, send: vi.fn().mockRejectedValue(new Error("Missing Access")) };
    const working = sendableChannel();
    mocks.getChannelsByPurpose.mockResolvedValue([
      { guildId: "g1", purpose: "bot", channelId: "c1" },
      { guildId: "g2", purpose: "bot", channelId: "c2" },
    ]);
    mocks.fetchChannel.mockImplementation((id: string) => Promise.resolve(id === "c1" ? failing : working));

    await runDailyGreeting(NOON);

    expect(working.send).toHaveBeenCalledTimes(2);
  });

  it("does nothing when no guild has a bot channel", async () => {
    mocks.getChannelsByPurpose.mockResolvedValue([]);

    await runDailyGreeting(NOON);

    expect(mocks.fetchChannel).not.toHaveBeenCalled();
  });
});
