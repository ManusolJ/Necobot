import {
  MINE_COST,
  MINE_TIMEOUT_MS,
  MINE_ADMIN_PENALTY,
  MINE_TRIGGER_CHANCE,
  MINE_NO_POINT_PENALTY,
} from "@features/minefield/minefield.constants.js";

import type { ChatInputCommandInteraction, Message } from "discord.js";

import { container } from "@sapphire/framework";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const GUILD = "guild-1";
const MAIN_CHANNEL = "main-1";
const PLAYER = "player-1";

const isUserExcluded = vi.hoisted(() => vi.fn());
const recordMineHit = vi.hoisted(() => vi.fn());
const subtractPointsFromUser = vi.hoisted(() => vi.fn());
const armMines = vi.hoisted(() => vi.fn());
const getGuildState = vi.hoisted(() => vi.fn());
const restoreMine = vi.hoisted(() => vi.fn());
const tryConsumeMine = vi.hoisted(() => vi.fn());
const getGuildSettings = vi.hoisted(() => vi.fn());

vi.mock("@core/services/user.service.js", () => ({ isUserExcluded, recordMineHit, subtractPointsFromUser }));
vi.mock("@core/services/guild.service.js", () => ({
  armMines,
  restoreMine,
  getGuildState,
  tryConsumeMine,
  getGuildSettings,
}));
vi.mock("@shared/utils/guild-context.util.js", () => ({
  requireGuildMember: () => ({ guildId: GUILD, member: { id: PLAYER, displayName: "Jugador" } }),
}));

container.client = { options: {} } as never;

const { MinefieldCommand } = await import("@features/minefield/commands/minefield.command.js");
const { MinefieldTriggerListener } = await import("@features/minefield/listeners/minefield-trigger.listener.js");

const command = new MinefieldCommand(
  { store: { name: "commands" }, path: "minefield.command.ts", name: "minefield", root: process.cwd() } as never,
  {},
);

const listener = new MinefieldTriggerListener(
  { store: { name: "listeners" }, path: "x.ts", name: "MinefieldTrigger", root: process.cwd() } as never,
  { event: "messageCreate" },
);

let reply: ReturnType<typeof vi.fn>;
let timeout: ReturnType<typeof vi.fn>;

beforeEach(() => {
  reply = vi.fn().mockResolvedValue(undefined);
  timeout = vi.fn().mockResolvedValue(undefined);

  isUserExcluded.mockReset().mockResolvedValue(false);
  recordMineHit.mockReset().mockResolvedValue({ points: 0 });
  subtractPointsFromUser.mockReset().mockResolvedValue({ points: 40 });
  armMines.mockReset().mockResolvedValue({ guildId: GUILD, activeMines: 3 });
  getGuildState.mockReset().mockResolvedValue({ guildId: GUILD, activeMines: 1 });
  restoreMine.mockReset().mockResolvedValue(undefined);
  tryConsumeMine.mockReset().mockResolvedValue(true);
  getGuildSettings.mockReset().mockResolvedValue({ mainChannelId: MAIN_CHANNEL });

  // Below the trigger chance, so a mine goes off unless a test says otherwise.
  vi.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("MinefieldCommand", () => {
  function stubInteraction(quantity: number): ChatInputCommandInteraction {
    return { guildId: GUILD, options: { getInteger: () => quantity }, reply } as unknown as ChatInputCommandInteraction;
  }

  // Normal case: the price scales with the number of mines and the guild's counter grows by the same number.
  it("charges per mine and arms that many", async () => {
    await command.chatInputRun(stubInteraction(3));

    expect(subtractPointsFromUser).toHaveBeenCalledWith(GUILD, PLAYER, 3 * MINE_COST);
    expect(armMines).toHaveBeenCalledWith(GUILD, 3);
    expect(reply).toHaveBeenCalledWith(expect.stringContaining("**3**"));
  });

  it("arms nothing when the player cannot pay", async () => {
    subtractPointsFromUser.mockResolvedValue(undefined);

    await command.chatInputRun(stubInteraction(2));

    expect(armMines).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ flags: expect.any(Number) as number }));
  });
});

describe("MinefieldTriggerListener", () => {
  interface MemberStub {
    displayName: string;
    moderatable: boolean;
    isAdmin: boolean;
  }

  function stubMessage(
    overrides: { channelId?: string; bot?: boolean; inGuild?: boolean; member?: Partial<MemberStub> | null } = {},
  ): Message {
    const member =
      overrides.member === null
        ? null
        : {
            displayName: "Jugador",
            moderatable: true,
            ...overrides.member,
            permissions: { has: () => overrides.member?.isAdmin ?? false },
            timeout,
          };

    return {
      guildId: GUILD,
      channelId: overrides.channelId ?? MAIN_CHANNEL,
      author: { id: PLAYER, bot: overrides.bot ?? false },
      member,
      inGuild: () => overrides.inGuild ?? true,
      reply,
    } as unknown as Message;
  }

  // Normal case: a regular member is timed out and loses no points.
  it("times out a regular member who steps on a mine", async () => {
    await listener.run(stubMessage());

    expect(timeout).toHaveBeenCalledWith(MINE_TIMEOUT_MS, expect.any(String));
    expect(recordMineHit).toHaveBeenCalledWith(GUILD, PLAYER, MINE_NO_POINT_PENALTY);
    expect(reply).toHaveBeenCalledOnce();
  });

  // Admins cannot be timed out, so they pay points instead.
  it("charges an admin instead of timing them out", async () => {
    await listener.run(stubMessage({ member: { isAdmin: true } }));

    expect(timeout).not.toHaveBeenCalled();
    expect(recordMineHit).toHaveBeenCalledWith(GUILD, PLAYER, MINE_ADMIN_PENALTY);
  });

  it("charges a member the bot cannot moderate", async () => {
    await listener.run(stubMessage({ member: { moderatable: false } }));

    expect(timeout).not.toHaveBeenCalled();
    expect(recordMineHit).toHaveBeenCalledWith(GUILD, PLAYER, MINE_ADMIN_PENALTY);
  });

  it("ignores bots and direct messages", async () => {
    await listener.run(stubMessage({ bot: true }));
    await listener.run(stubMessage({ inGuild: false }));

    expect(getGuildState).not.toHaveBeenCalled();
    expect(tryConsumeMine).not.toHaveBeenCalled();
  });

  it("does nothing while the guild has no armed mines", async () => {
    getGuildState.mockResolvedValue({ guildId: GUILD, activeMines: 0 });

    await listener.run(stubMessage());

    expect(tryConsumeMine).not.toHaveBeenCalled();
  });

  // Mines are planted in the main channel only.
  it("does nothing outside the main channel", async () => {
    await listener.run(stubMessage({ channelId: "other-channel" }));

    expect(tryConsumeMine).not.toHaveBeenCalled();
  });

  it("does nothing when the roll misses", async () => {
    vi.spyOn(Math, "random").mockReturnValue(MINE_TRIGGER_CHANCE);

    await listener.run(stubMessage());

    expect(tryConsumeMine).not.toHaveBeenCalled();
  });

  // Opt-out is first-class: an excluded member never triggers a mine.
  it("never detonates on an excluded member", async () => {
    isUserExcluded.mockResolvedValue(true);

    await listener.run(stubMessage());

    expect(tryConsumeMine).not.toHaveBeenCalled();
    expect(recordMineHit).not.toHaveBeenCalled();
  });

  // Two messages can race for the last mine; the loser must do nothing.
  it("does nothing when another message already took the last mine", async () => {
    tryConsumeMine.mockResolvedValue(false);

    await listener.run(stubMessage());

    expect(recordMineHit).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
  });

  // Error handling: a failed detonation gives the mine back and stays quiet.
  it("puts the mine back when the detonation fails", async () => {
    timeout.mockRejectedValue(new Error("Missing Permissions"));

    await listener.run(stubMessage());

    expect(restoreMine).toHaveBeenCalledWith(GUILD);
    expect(reply).not.toHaveBeenCalled();
  });

  // A failed announcement must not undo a detonation that already happened.
  it("keeps the detonation when the announcement fails", async () => {
    reply.mockRejectedValue(new Error("Unknown Message"));

    await expect(listener.run(stubMessage())).resolves.toBeUndefined();

    expect(restoreMine).not.toHaveBeenCalled();
  });
});
