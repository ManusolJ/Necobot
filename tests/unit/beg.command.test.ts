import type { QuestActionEvent } from "@shared/types/quest.types.js";

import { questEvents, QUEST_ACTION_EVENT } from "@shared/utils/quest-events.util.js";

import { BEG_MINIMUM_REWARD, BEG_FIRST_PASS_CHANCE, BEG_RETRY_PASS_CHANCE } from "@features/beg/beg.constants.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { container } from "@sapphire/framework";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

const GUILD = "guild-1";
const BEGGAR = "beggar-1";
const RETRY_ROLE = "role-1";

const recordBeg = vi.hoisted(() => vi.fn());
const claimDailyBeg = vi.hoisted(() => vi.fn());
const getGuildSettings = vi.hoisted(() => vi.fn());
const memberRoles = vi.hoisted(() => new Set<string>());

vi.mock("@core/services/user.service.js", () => ({ recordBeg, claimDailyBeg }));
vi.mock("@core/services/guild.service.js", () => ({ getGuildSettings }));
vi.mock("@shared/utils/guild-context.util.js", () => ({
  requireGuildMember: () => ({
    guildId: GUILD,
    member: { id: BEGGAR, displayName: "Mendigo", roles: { cache: memberRoles } },
  }),
}));

container.client = { options: {} } as never;

const { BegCommand } = await import("@features/beg/commands/beg.command.js");

const command = new BegCommand(
  { store: { name: "commands" }, path: "beg.command.ts", name: "beg", root: process.cwd() } as never,
  {},
);

let reply: ReturnType<typeof vi.fn>;
let followUp: ReturnType<typeof vi.fn>;

function stubInteraction(): ChatInputCommandInteraction {
  return { guildId: GUILD, reply, followUp } as unknown as ChatInputCommandInteraction;
}

/** Math.random is read in order: first roll, then message picks, retry roll and reward as the path needs them. */
function rolls(...values: number[]): void {
  const random = vi.spyOn(Math, "random").mockReturnValue(0);

  for (const value of values) {
    random.mockReturnValueOnce(value);
  }
}

const PASS = 0;
const FIRST_MISS = BEG_FIRST_PASS_CHANCE;
const RETRY_MISS = BEG_RETRY_PASS_CHANCE;

beforeEach(() => {
  reply = vi.fn().mockResolvedValue(undefined);
  followUp = vi.fn().mockResolvedValue(undefined);
  memberRoles.clear();

  recordBeg.mockReset().mockResolvedValue({ points: 0 });
  claimDailyBeg.mockReset().mockResolvedValue(true);
  getGuildSettings.mockReset().mockResolvedValue({ specialRoleId: RETRY_ROLE });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("BegCommand", () => {
  // A second beg the same day is refused privately and records nothing.
  it("refuses a second beg on the same day", async () => {
    claimDailyBeg.mockResolvedValue(false);

    await command.chatInputRun(stubInteraction());

    expect(recordBeg).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ flags: expect.any(Number) as number }));
  });

  // Normal case: a passing first roll pays a reward inside the configured range.
  it("pays a reward on a passing first roll", async () => {
    rolls(PASS);

    await command.chatInputRun(stubInteraction());

    expect(recordBeg).toHaveBeenCalledWith(GUILD, BEGGAR, BEG_MINIMUM_REWARD);
    expect(reply).toHaveBeenCalledOnce();
    expect(followUp).not.toHaveBeenCalled();
  });

  // The retry role is only looked up when it can matter.
  it("does not read the guild settings when the first roll passes", async () => {
    rolls(PASS);

    await command.chatInputRun(stubInteraction());

    expect(getGuildSettings).not.toHaveBeenCalled();
  });

  // A failed attempt still counts as a beg, with no points.
  it("records a failed beg with no reward for a member without the role", async () => {
    rolls(FIRST_MISS);

    await command.chatInputRun(stubInteraction());

    expect(recordBeg).toHaveBeenCalledWith(GUILD, BEGGAR, 0);
    expect(reply).toHaveBeenCalledOnce();
    expect(followUp).not.toHaveBeenCalled();
  });

  // Members with the special role get a second roll, announced before it happens.
  it("gives a member with the role a second roll that can pay", async () => {
    memberRoles.add(RETRY_ROLE);
    rolls(FIRST_MISS, PASS, PASS);

    await command.chatInputRun(stubInteraction());

    expect(recordBeg).toHaveBeenCalledOnce();
    expect(recordBeg).toHaveBeenCalledWith(GUILD, BEGGAR, BEG_MINIMUM_REWARD);
    expect(reply).toHaveBeenCalledOnce();
    expect(followUp).toHaveBeenCalledOnce();
  });

  it("records a failed beg when the second roll also misses", async () => {
    memberRoles.add(RETRY_ROLE);
    rolls(FIRST_MISS, PASS, RETRY_MISS);

    await command.chatInputRun(stubInteraction());

    expect(recordBeg).toHaveBeenCalledOnce();
    expect(recordBeg).toHaveBeenCalledWith(GUILD, BEGGAR, 0);
    expect(followUp).toHaveBeenCalledOnce();
  });

  it("gives no second roll when the guild has no special role", async () => {
    getGuildSettings.mockResolvedValue({ specialRoleId: null });
    memberRoles.add(RETRY_ROLE);
    rolls(FIRST_MISS);

    await command.chatInputRun(stubInteraction());

    expect(recordBeg).toHaveBeenCalledWith(GUILD, BEGGAR, 0);
    expect(followUp).not.toHaveBeenCalled();
  });
});

describe("BegCommand quest action", () => {
  function captureQuestActions(): QuestActionEvent[] {
    const events: QuestActionEvent[] = [];
    const listener = (event: QuestActionEvent): void => {
      events.push(event);
    };
    questEvents.on(QUEST_ACTION_EVENT, listener);
    onTestFinished(() => {
      questEvents.off(QUEST_ACTION_EVENT, listener);
    });
    return events;
  }

  // "Indigente Profesional" counts begs that paid, so only those are reported.
  it("reports a beg that paid", async () => {
    const events = captureQuestActions();
    rolls(PASS);

    await command.chatInputRun(stubInteraction());

    expect(events).toEqual([{ guildId: GUILD, userId: BEGGAR, action: "beg_success" }]);
  });

  it("does not report a beg that failed", async () => {
    const events = captureQuestActions();
    rolls(FIRST_MISS);

    await command.chatInputRun(stubInteraction());

    expect(events).toEqual([]);
  });
});
