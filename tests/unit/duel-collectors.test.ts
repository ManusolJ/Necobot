import type * as DuelService from "@features/duel/duel.service.js";

import { DUEL_DEFAULT_BET, DUEL_VS_BOT_REWARD } from "@features/duel/duel.constants.js";
import { DUEL_NOT_FOR_YOU, DUEL_ALREADY_CHOSE, DUEL_CHOICE_REGISTERED } from "@features/duel/duel.messages.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { ChannelType } from "discord.js";
import { EventEmitter } from "node:events";
import { container } from "@sapphire/framework";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const GUILD = "guild-1";
const BOT = "bot-1";
const CHALLENGER = "challenger-1";
const TARGET = "target-1";
const OUTSIDER = "outsider-1";
const MAIN_CHANNEL = "main-1";
const SESSION_ID = 7;

const getGuildUser = vi.hoisted(() => vi.fn());
const isUserExcluded = vi.hoisted(() => vi.fn());
const grantPoints = vi.hoisted(() => vi.fn());
const getGuildSettings = vi.hoisted(() => vi.fn());
const botCanSendMessagesInChannel = vi.hoisted(() => vi.fn());
const openDuel = vi.hoisted(() => vi.fn());
const acceptDuel = vi.hoisted(() => vi.fn());
const cancelDuel = vi.hoisted(() => vi.fn());
const attachDuelMessage = vi.hoisted(() => vi.fn());
const settleDuelWin = vi.hoisted(() => vi.fn());
const settleDuelDraw = vi.hoisted(() => vi.fn());
const settleDuelAbandoned = vi.hoisted(() => vi.fn());
const channelFetch = vi.hoisted(() => vi.fn());

vi.mock("@core/services/user.service.js", () => ({ getGuildUser, isUserExcluded, grantPoints }));
vi.mock("@core/services/guild.service.js", () => ({ getGuildSettings }));
vi.mock("@shared/utils/verify-bot-permissions.util.js", () => ({ botCanSendMessagesInChannel }));
vi.mock("@shared/utils/guild-context.util.js", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireGuildMember: () => ({ guildId: GUILD, member: { id: CHALLENGER, displayName: "Retador" } }),
}));
vi.mock("@features/duel/duel.service.js", async (importOriginal) => ({
  ...(await importOriginal<typeof DuelService>()),
  openDuel,
  acceptDuel,
  cancelDuel,
  settleDuelWin,
  settleDuelDraw,
  attachDuelMessage,
  settleDuelAbandoned,
}));

container.client = { options: {}, user: { id: BOT }, channels: { fetch: channelFetch } } as never;

const { DuelCommand } = await import("@features/duel/commands/duel.command.js");

const command = new DuelCommand(
  { store: { name: "commands" }, path: "duel.command.ts", name: "duel", root: process.cwd() } as never,
  {},
);

/** Stands in for a discord.js collector: stop() ends it once, with the reason, like the real one. */
class FakeCollector extends EventEmitter {
  private ended = false;

  public collect(button: Button): void {
    if (!this.ended) {
      this.emit("collect", button);
    }
  }

  public stop(reason = "user"): void {
    if (this.ended) {
      return;
    }

    this.ended = true;
    this.emit("end", new Map(), reason);
  }
}

interface Button {
  user: { id: string };
  customId: string;
  reply: ReturnType<typeof vi.fn>;
  update: ReturnType<typeof vi.fn>;
}

function press(userId: string, customId: string): Button {
  return {
    user: { id: userId },
    customId,
    reply: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
  };
}

let collectors: FakeCollector[];
let message: {
  id: string;
  channelId: string;
  edit: ReturnType<typeof vi.fn>;
  createMessageComponentCollector: () => FakeCollector;
};
let interactionEditReply: ReturnType<typeof vi.fn>;

function lastCollector(): FakeCollector {
  const collector = collectors.at(-1);

  if (!collector) {
    throw new Error("No collector was created");
  }

  return collector;
}

function stubInteraction(opponent: { id: string; bot: boolean } | null): ChatInputCommandInteraction {
  return {
    guildId: GUILD,
    guild: { members: { fetchMe: vi.fn().mockResolvedValue({ id: BOT }) } },
    options: { getUser: () => opponent, getInteger: () => DUEL_DEFAULT_BET },
    reply: vi.fn().mockResolvedValue(undefined),
    fetchReply: vi.fn().mockResolvedValue(message),
    editReply: interactionEditReply,
  } as unknown as ChatInputCommandInteraction;
}

/** Lets the fire-and-forget button handlers run to completion. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    await new Promise((resolve) => setImmediate(resolve));
  }
}

beforeEach(() => {
  collectors = [];
  interactionEditReply = vi.fn().mockResolvedValue(undefined);
  message = {
    id: "message-1",
    channelId: MAIN_CHANNEL,
    edit: vi.fn().mockResolvedValue(undefined),
    createMessageComponentCollector: () => {
      const collector = new FakeCollector();
      collectors.push(collector);
      return collector;
    },
  };

  getGuildUser.mockReset().mockResolvedValue({ points: 100 });
  isUserExcluded.mockReset().mockResolvedValue(false);
  grantPoints.mockReset().mockResolvedValue({ points: 101 });
  getGuildSettings.mockReset().mockResolvedValue({ mainChannelId: MAIN_CHANNEL });
  botCanSendMessagesInChannel.mockReset().mockReturnValue(true);
  openDuel.mockReset().mockResolvedValue({ id: SESSION_ID });
  acceptDuel.mockReset().mockResolvedValue(true);
  cancelDuel.mockReset().mockResolvedValue(undefined);
  attachDuelMessage.mockReset().mockResolvedValue(undefined);
  settleDuelWin.mockReset().mockResolvedValue(undefined);
  settleDuelDraw.mockReset().mockResolvedValue(undefined);
  settleDuelAbandoned.mockReset().mockResolvedValue(undefined);
  channelFetch.mockReset().mockResolvedValue({
    id: MAIN_CHANNEL,
    type: ChannelType.GuildText,
    send: vi.fn().mockResolvedValue(message),
  });

  // pickRandom floors Math.random, so the bot always throws rock.
  vi.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("DuelCommand versus the bot", () => {
  // Normal case: beating the bot's rock with paper pays the token prize.
  it("pays the reward when the player wins", async () => {
    await command.chatInputRun(stubInteraction(null));
    const button = press(CHALLENGER, "duel-paper");

    lastCollector().collect(button);
    await flush();

    expect(grantPoints).toHaveBeenCalledWith(GUILD, CHALLENGER, DUEL_VS_BOT_REWARD);
    expect(button.update).toHaveBeenCalledOnce();
  });

  // Normal case: losing to the bot costs nothing and pays nothing.
  it("pays nothing when the player loses", async () => {
    await command.chatInputRun(stubInteraction(null));

    lastCollector().collect(press(CHALLENGER, "duel-scissors"));
    await flush();

    expect(grantPoints).not.toHaveBeenCalled();
  });

  // Picking the bot itself as the opponent is the same as leaving the option empty.
  it("plays against the bot when the bot is named as the opponent", async () => {
    await command.chatInputRun(stubInteraction({ id: BOT, bot: true }));

    lastCollector().collect(press(CHALLENGER, "duel-paper"));
    await flush();

    expect(openDuel).not.toHaveBeenCalled();
    expect(grantPoints).toHaveBeenCalledOnce();
  });

  // Only the player who started the duel may answer it.
  it("turns away another member's click", async () => {
    await command.chatInputRun(stubInteraction(null));
    const button = press(OUTSIDER, "duel-paper");

    lastCollector().collect(button);
    await flush();

    expect(button.reply).toHaveBeenCalledWith(expect.objectContaining({ content: DUEL_NOT_FOR_YOU }));
    expect(grantPoints).not.toHaveBeenCalled();
  });

  // Timeout: the message is closed and nothing is paid.
  it("closes the message without paying when nobody chooses", async () => {
    await command.chatInputRun(stubInteraction(null));

    lastCollector().stop("time");
    await flush();

    expect(interactionEditReply).toHaveBeenCalledWith(expect.objectContaining({ components: [] }));
    expect(grantPoints).not.toHaveBeenCalled();
  });

  // Regression: the reward was granted before the collector stopped, so a double click paid twice.
  it("pays the reward once when the winning button is double-clicked", async () => {
    await command.chatInputRun(stubInteraction(null));

    lastCollector().collect(press(CHALLENGER, "duel-paper"));
    lastCollector().collect(press(CHALLENGER, "duel-paper"));
    await flush();

    expect(grantPoints).toHaveBeenCalledOnce();
  });
});

describe("DuelCommand invite", () => {
  // Only the challenged member may accept or refuse.
  it("turns away a click from anyone but the target", async () => {
    await command.chatInputRun(stubInteraction({ id: TARGET, bot: false }));
    const button = press(OUTSIDER, "duel-accept");

    lastCollector().collect(button);
    await flush();

    expect(button.reply).toHaveBeenCalledWith(expect.objectContaining({ content: DUEL_NOT_FOR_YOU }));
    expect(acceptDuel).not.toHaveBeenCalled();
  });

  // Refusing refunds the challenger exactly once, even though stopping the collector also fires "end".
  it("refunds the challenger once when the target refuses", async () => {
    await command.chatInputRun(stubInteraction({ id: TARGET, bot: false }));
    const button = press(TARGET, "duel-deny");

    lastCollector().collect(button);
    await flush();

    expect(cancelDuel).toHaveBeenCalledOnce();
    expect(cancelDuel).toHaveBeenCalledWith(SESSION_ID);
    expect(button.update).toHaveBeenCalledWith(expect.objectContaining({ components: [] }));
  });

  // The target's stake is taken on accept; if they cannot cover it, the whole duel is called off.
  it("calls the duel off when the target cannot cover the stake on accept", async () => {
    acceptDuel.mockResolvedValue(false);
    await command.chatInputRun(stubInteraction({ id: TARGET, bot: false }));

    lastCollector().collect(press(TARGET, "duel-accept"));
    await flush();

    expect(acceptDuel).toHaveBeenCalledWith(SESSION_ID, DUEL_DEFAULT_BET);
    expect(cancelDuel).toHaveBeenCalledOnce();
    expect(collectors).toHaveLength(1);
  });

  // Accepting moves the same message on to the rock-paper-scissors phase.
  it("opens the choice phase once the target accepts", async () => {
    await command.chatInputRun(stubInteraction({ id: TARGET, bot: false }));
    const button = press(TARGET, "duel-accept");

    lastCollector().collect(button);
    await flush();

    expect(cancelDuel).not.toHaveBeenCalled();
    expect(button.update).toHaveBeenCalledWith(expect.objectContaining({ components: [expect.anything()] }));
    expect(collectors).toHaveLength(2);
  });

  // Timeout: an unanswered invite refunds the challenger and closes the message.
  it("refunds the challenger when the invite expires", async () => {
    await command.chatInputRun(stubInteraction({ id: TARGET, bot: false }));

    lastCollector().stop("time");
    await flush();

    expect(cancelDuel).toHaveBeenCalledWith(SESSION_ID);
    expect(message.edit).toHaveBeenCalledWith(expect.objectContaining({ components: [] }));
  });

  // Regression: a double click on "Aceptar" ran acceptDuel twice, and the second call took the target's stake again.
  it("takes the target's stake once when accept is double-clicked", async () => {
    await command.chatInputRun(stubInteraction({ id: TARGET, bot: false }));

    lastCollector().collect(press(TARGET, "duel-accept"));
    lastCollector().collect(press(TARGET, "duel-accept"));
    await flush();

    expect(acceptDuel).toHaveBeenCalledOnce();
  });
});

describe("DuelCommand choice phase", () => {
  async function startChoicePhase(): Promise<FakeCollector> {
    await command.chatInputRun(stubInteraction({ id: TARGET, bot: false }));
    lastCollector().collect(press(TARGET, "duel-accept"));
    await flush();

    return lastCollector();
  }

  // Normal case: rock beats scissors, so the challenger takes the pot.
  it("pays the winner once both have chosen", async () => {
    const phase = await startChoicePhase();

    phase.collect(press(CHALLENGER, "duel-rock"));
    await flush();
    phase.collect(press(TARGET, "duel-scissors"));
    await flush();

    expect(settleDuelWin).toHaveBeenCalledWith(SESSION_ID, CHALLENGER, DUEL_DEFAULT_BET);
    expect(settleDuelAbandoned).not.toHaveBeenCalled();
  });

  it("pays the target when the target wins", async () => {
    const phase = await startChoicePhase();

    phase.collect(press(CHALLENGER, "duel-rock"));
    await flush();
    phase.collect(press(TARGET, "duel-paper"));
    await flush();

    expect(settleDuelWin).toHaveBeenCalledWith(SESSION_ID, TARGET, DUEL_DEFAULT_BET);
  });

  // A draw hands both stakes back.
  it("settles a draw when both choose the same", async () => {
    const phase = await startChoicePhase();

    phase.collect(press(CHALLENGER, "duel-paper"));
    await flush();
    phase.collect(press(TARGET, "duel-paper"));
    await flush();

    expect(settleDuelDraw).toHaveBeenCalledWith(SESSION_ID, CHALLENGER, TARGET, DUEL_DEFAULT_BET);
  });

  // The first choice is acknowledged privately, so the rival cannot see it.
  it("confirms the first choice privately and waits for the rival", async () => {
    const phase = await startChoicePhase();
    const button = press(CHALLENGER, "duel-rock");

    phase.collect(button);
    await flush();

    expect(button.reply).toHaveBeenCalledWith(expect.objectContaining({ content: DUEL_CHOICE_REGISTERED }));
    expect(settleDuelWin).not.toHaveBeenCalled();
  });

  // A player cannot change their weapon after seeing nothing change.
  it("refuses a second choice from the same player", async () => {
    const phase = await startChoicePhase();
    const second = press(CHALLENGER, "duel-paper");

    phase.collect(press(CHALLENGER, "duel-rock"));
    await flush();
    phase.collect(second);
    await flush();

    expect(second.reply).toHaveBeenCalledWith(expect.objectContaining({ content: DUEL_ALREADY_CHOSE }));
  });

  it("turns away a member who is not in the duel", async () => {
    const phase = await startChoicePhase();
    const button = press(OUTSIDER, "duel-rock");

    phase.collect(button);
    await flush();

    expect(button.reply).toHaveBeenCalledWith(expect.objectContaining({ content: DUEL_NOT_FOR_YOU }));
  });

  // Timeout: whoever chose gets their stake back; whoever did not loses it.
  it("refunds only the player who chose when time runs out", async () => {
    const phase = await startChoicePhase();

    phase.collect(press(TARGET, "duel-rock"));
    await flush();
    phase.stop("time");
    await flush();

    expect(settleDuelAbandoned).toHaveBeenCalledWith(SESSION_ID, [TARGET], DUEL_DEFAULT_BET);
    expect(message.edit).toHaveBeenCalled();
  });

  // Regression: the collector was stopped only after the settlement finished, so a timer firing meanwhile also
  // settled the duel as abandoned.
  it("does not settle as abandoned while a win is being settled", async () => {
    let finishWin: () => void = () => undefined;
    settleDuelWin.mockReturnValue(new Promise<void>((resolve) => (finishWin = resolve)));
    const phase = await startChoicePhase();

    phase.collect(press(CHALLENGER, "duel-rock"));
    await flush();
    phase.collect(press(TARGET, "duel-scissors"));
    await flush();
    phase.stop("time");
    finishWin();
    await flush();

    expect(settleDuelAbandoned).not.toHaveBeenCalled();
  });
});
