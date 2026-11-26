import {
  BotCannotCleanChannel,
  MemberCannotCleanChannel,
  ArchiveChannelUnavailable,
  CleanStartMessageNotFound,
} from "@infrastructure/errors/domain.errors.js";

import { CLEAN_CANCELLED, CLEAN_TIMED_OUT } from "@features/moderation/moderation.messages.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { container } from "@sapphire/framework";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChannelType, Collection, PermissionFlagsBits } from "discord.js";

const GUILD = "guild-1";
const MODERATOR = "moderator-1";
const TARGET_CHANNEL = "target-channel";
const ARCHIVE_CHANNEL = "archive-channel";
const START_ID = "100000000000000001";

const getGuildChannel = vi.hoisted(() => vi.fn());
const botCanCleanChannel = vi.hoisted(() => vi.fn());
const botCanArchiveInChannel = vi.hoisted(() => vi.fn());
const channelFetch = vi.hoisted(() => vi.fn());

vi.mock("@core/services/guild.service.js", () => ({ getGuildChannel }));
vi.mock("@shared/utils/verify-bot-permissions.util.js", () => ({ botCanCleanChannel, botCanArchiveInChannel }));
vi.mock("@shared/utils/guild-context.util.js", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireGuildMember: () => ({
    guildId: GUILD,
    member: { id: MODERATOR, user: { tag: "mod#0001" } },
  }),
}));

container.client = { options: {}, channels: { fetch: channelFetch } } as never;

const { CleanCommand } = await import("@features/moderation/commands/clean.command.js");

const command = new CleanCommand(
  { store: { name: "commands" }, path: "clean.command.ts", name: "clean", root: process.cwd() } as never,
  {},
);

interface StubMessage {
  id: string;
  content: string;
  createdAt: Date;
  createdTimestamp: number;
  bulkDeletable: boolean;
  author: { tag: string };
  attachments: Collection<string, { name: string }>;
}

function stubMessage(id: string, createdTimestamp: number, bulkDeletable = true): StubMessage {
  return {
    id,
    content: `contenido ${id}`,
    createdAt: new Date(createdTimestamp),
    createdTimestamp,
    bulkDeletable,
    author: { tag: "user#0001" },
    attachments: new Collection(),
  };
}

function collectionOf(messages: StubMessage[]): Collection<string, StubMessage> {
  return new Collection(messages.map((message) => [message.id, message]));
}

let history: StubMessage[];
let target: {
  id: string;
  name: string;
  guildId: string;
  type: ChannelType;
  bulkDelete: ReturnType<typeof vi.fn>;
  permissionsFor: ReturnType<typeof vi.fn>;
  messages: { fetch: ReturnType<typeof vi.fn> };
};
let threadSend: ReturnType<typeof vi.fn>;
let threadCreate: ReturnType<typeof vi.fn>;
let awaitMessageComponent: ReturnType<typeof vi.fn>;
let editReply: ReturnType<typeof vi.fn>;
let order: string[];

function stubInteraction(options: { amount?: number; from?: string } = {}): ChatInputCommandInteraction {
  return {
    guildId: GUILD,
    user: { id: MODERATOR },
    guild: { members: { fetchMe: vi.fn().mockResolvedValue({ id: "bot-1" }) } },
    options: {
      getChannel: () => target,
      getInteger: () => options.amount ?? null,
      getString: () => options.from ?? null,
    },
    deferReply: vi.fn().mockResolvedValue(undefined),
    editReply,
  } as unknown as ChatInputCommandInteraction;
}

function lastReplyText(): string {
  const payload: unknown = editReply.mock.calls.at(-1)?.[0];
  return typeof payload === "string" ? payload : ((payload as { content?: string }).content ?? "");
}

function confirmWith(customId: string): { update: ReturnType<typeof vi.fn>; deferUpdate: ReturnType<typeof vi.fn> } {
  const button = { customId, update: vi.fn().mockResolvedValue(undefined), deferUpdate: vi.fn() };
  button.deferUpdate.mockResolvedValue(undefined);
  awaitMessageComponent.mockResolvedValue(button);
  return button;
}

beforeEach(() => {
  order = [];
  history = [stubMessage("3", 3_000), stubMessage("1", 1_000), stubMessage("2", 2_000)];
  target = {
    id: TARGET_CHANNEL,
    name: "general",
    guildId: GUILD,
    type: ChannelType.GuildText,
    bulkDelete: vi.fn().mockImplementation(() => {
      order.push("delete");
      return Promise.resolve(new Collection());
    }),
    permissionsFor: vi.fn().mockReturnValue({ has: () => true }),
    messages: {
      fetch: vi.fn().mockImplementation((query: unknown) => {
        if (typeof query === "string") {
          return Promise.resolve(history.find((message) => message.id === query));
        }

        return Promise.resolve(collectionOf(history));
      }),
    },
  };

  threadSend = vi.fn().mockImplementation(() => {
    order.push("archive");
    return Promise.resolve(undefined);
  });
  threadCreate = vi.fn().mockResolvedValue({ id: "thread-1", send: threadSend });
  awaitMessageComponent = vi.fn();
  editReply = vi.fn().mockResolvedValue({ awaitMessageComponent });

  getGuildChannel.mockReset().mockResolvedValue(undefined);
  botCanCleanChannel.mockReset().mockReturnValue(true);
  botCanArchiveInChannel.mockReset().mockReturnValue(true);
  channelFetch.mockReset().mockResolvedValue({
    id: ARCHIVE_CHANNEL,
    type: ChannelType.GuildText,
    threads: { create: threadCreate },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CleanCommand guards", () => {
  // A malformed start id is refused before anything is fetched or deleted.
  it("refuses a start id that is not a snowflake", async () => {
    await expect(command.chatInputRun(stubInteraction({ from: "not-an-id" }))).rejects.toBeInstanceOf(
      CleanStartMessageNotFound,
    );

    expect(target.messages.fetch).not.toHaveBeenCalled();
  });

  it("refuses when the bot cannot read or delete in the channel", async () => {
    botCanCleanChannel.mockReturnValue(false);

    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(BotCannotCleanChannel);

    expect(target.bulkDelete).not.toHaveBeenCalled();
  });

  // A configured archive that the bot cannot use must stop the clean, or messages would vanish without a copy.
  it("refuses when the configured archive channel is unusable", async () => {
    getGuildChannel.mockResolvedValue({ guildId: GUILD, purpose: "archive", channelId: ARCHIVE_CHANNEL });
    botCanArchiveInChannel.mockReturnValue(false);

    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(ArchiveChannelUnavailable);

    expect(target.bulkDelete).not.toHaveBeenCalled();
  });

  it("refuses with a start id that is not in the channel", async () => {
    await expect(command.chatInputRun(stubInteraction({ from: START_ID }))).rejects.toBeInstanceOf(
      CleanStartMessageNotFound,
    );

    expect(target.bulkDelete).not.toHaveBeenCalled();
  });

  it("reports an empty channel without deleting anything", async () => {
    history = [];

    await command.chatInputRun(stubInteraction());

    expect(target.bulkDelete).not.toHaveBeenCalled();
    expect(lastReplyText()).toContain(TARGET_CHANNEL);
  });

  // Regression: only the bot's permissions on the target channel were checked, so a moderator with Manage
  // Messages elsewhere could clean, and archive, a channel they cannot even see.
  it("refuses a channel the moderator cannot view or manage", async () => {
    target.permissionsFor.mockReturnValue({ has: () => false });
    getGuildChannel.mockResolvedValue({ guildId: GUILD, purpose: "archive", channelId: ARCHIVE_CHANNEL });

    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(MemberCannotCleanChannel);

    expect(target.messages.fetch).not.toHaveBeenCalled();
    expect(threadCreate).not.toHaveBeenCalled();
    expect(target.bulkDelete).not.toHaveBeenCalled();
  });

  // The check is made on the moderator, against the channel being cleaned, for every permission a clean uses.
  it("checks the moderator's own permissions on the target channel", async () => {
    const has = vi.fn().mockReturnValue(true);
    target.permissionsFor.mockReturnValue({ has });
    confirmWith("clean-cancel");

    await command.chatInputRun(stubInteraction());

    expect(target.permissionsFor).toHaveBeenCalledWith(expect.objectContaining({ id: MODERATOR }));
    expect(has).toHaveBeenCalledWith([
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.ManageMessages,
    ]);
  });
});

describe("CleanCommand with an archive channel", () => {
  beforeEach(() => {
    getGuildChannel.mockResolvedValue({ guildId: GUILD, purpose: "archive", channelId: ARCHIVE_CHANNEL });
  });

  // The copy must exist before anything is deleted.
  it("archives the messages before deleting them", async () => {
    await command.chatInputRun(stubInteraction());

    expect(threadCreate).toHaveBeenCalledOnce();
    expect(order.indexOf("archive")).toBeLessThan(order.indexOf("delete"));
  });

  // Archived content is user text, so it must never ping anyone.
  it("posts the archive with every mention disabled", async () => {
    await command.chatInputRun(stubInteraction());

    for (const [payload] of threadSend.mock.calls as [{ allowedMentions: unknown }][]) {
      expect(payload.allowedMentions).toEqual({ parse: [] });
    }
  });

  it("archives the messages oldest first", async () => {
    await command.chatInputRun(stubInteraction());

    const archived = (threadSend.mock.calls as [{ content: string }][]).map(([payload]) => payload.content).join("\n");

    expect(archived.indexOf("contenido 1")).toBeLessThan(archived.indexOf("contenido 2"));
    expect(archived.indexOf("contenido 2")).toBeLessThan(archived.indexOf("contenido 3"));
  });

  // Discord refuses to bulk-delete messages older than 14 days; they are skipped and reported.
  it("deletes only bulk-deletable messages and reports the rest", async () => {
    history = [stubMessage("1", 1_000, false), stubMessage("2", 2_000)];

    await command.chatInputRun(stubInteraction());

    const deleted = target.bulkDelete.mock.calls[0]?.[0] as StubMessage[];
    expect(deleted.map((message) => message.id)).toEqual(["2"]);
    expect(lastReplyText()).toContain("**1**");
    expect(lastReplyText()).toContain("thread-1");
  });

  it("does not ask for confirmation", async () => {
    await command.chatInputRun(stubInteraction());

    expect(awaitMessageComponent).not.toHaveBeenCalled();
  });
});

describe("CleanCommand without an archive channel", () => {
  // Without a copy, the moderator has to confirm before anything is lost.
  it("deletes after the moderator confirms", async () => {
    const button = confirmWith("clean-confirm");

    await command.chatInputRun(stubInteraction());

    expect(button.deferUpdate).toHaveBeenCalled();
    expect(target.bulkDelete).toHaveBeenCalledOnce();
  });

  it("deletes nothing when the moderator cancels", async () => {
    const button = confirmWith("clean-cancel");

    await command.chatInputRun(stubInteraction());

    expect(target.bulkDelete).not.toHaveBeenCalled();
    expect(button.update).toHaveBeenCalledWith(expect.objectContaining({ content: CLEAN_CANCELLED }));
  });

  it("deletes nothing when the confirmation times out", async () => {
    awaitMessageComponent.mockRejectedValue(new Error("time"));

    await command.chatInputRun(stubInteraction());

    expect(target.bulkDelete).not.toHaveBeenCalled();
    expect(lastReplyText()).toBe(CLEAN_TIMED_OUT);
  });

  // Only the moderator who ran the command can confirm it.
  it("accepts the confirmation only from the moderator who asked", async () => {
    confirmWith("clean-cancel");

    await command.chatInputRun(stubInteraction());

    const { filter } = awaitMessageComponent.mock.calls[0]?.[0] as { filter: (press: unknown) => boolean };
    expect(filter({ user: { id: MODERATOR } })).toBe(true);
    expect(filter({ user: { id: "someone-else" } })).toBe(false);
  });
});

describe("CleanCommand message selection", () => {
  it("fetches the requested number of latest messages", async () => {
    confirmWith("clean-cancel");

    await command.chatInputRun(stubInteraction({ amount: 5 }));

    expect(target.messages.fetch).toHaveBeenCalledWith({ limit: 5 });
  });

  // With a start id, the start message is included and the rest are the ones after it.
  it("starts at the given message and fetches the newer ones", async () => {
    history = [stubMessage(START_ID, 1_000), stubMessage("200000000000000002", 2_000)];
    confirmWith("clean-cancel");

    await command.chatInputRun(stubInteraction({ amount: 3, from: START_ID }));

    expect(target.messages.fetch).toHaveBeenCalledWith(START_ID);
    expect(target.messages.fetch).toHaveBeenCalledWith({ after: START_ID, limit: 2 });
  });

  it("fetches only the start message when the amount is one", async () => {
    history = [stubMessage(START_ID, 1_000)];
    confirmWith("clean-cancel");

    await command.chatInputRun(stubInteraction({ amount: 1, from: START_ID }));

    expect(target.messages.fetch).toHaveBeenCalledOnce();
  });
});
