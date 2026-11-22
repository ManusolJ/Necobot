import { logger } from "@infrastructure/config/logger.config.js";

import type { ReminderPayload } from "@features/reminders/reminder-payload.type.js";

import { MAX_PENDING_REMINDERS } from "@features/reminders/reminder.constants.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { container } from "@sapphire/framework";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CHANNEL = "channel-1";
const USER = "user-1";
const NOW = new Date("2026-11-22T12:00:00Z");

const createTask = vi.hoisted(() => vi.fn());
const listTasks = vi.hoisted(() => vi.fn());
const channelFetch = vi.hoisted(() => vi.fn());

container.client = { options: {}, channels: { fetch: channelFetch } } as never;
container.tasks = { create: createTask, list: listTasks } as never;

const { ReminderCommand } = await import("@features/reminders/commands/reminder.command.js");
const { ReminderTask } = await import("@features/reminders/scheduled-tasks/reminder.task.js");

const command = new ReminderCommand(
  { store: { name: "commands" }, path: "reminder.command.ts", name: "reminder", root: process.cwd() } as never,
  {},
);

const task = new ReminderTask(
  { store: { name: "scheduled-tasks" }, path: "reminder.task.ts", name: "reminder", root: process.cwd() } as never,
  {},
);

let reply: ReturnType<typeof vi.fn>;

function stubInteraction(unit: string, quantity: number, note: string | null = null): ChatInputCommandInteraction {
  return {
    channelId: CHANNEL,
    user: { id: USER },
    options: {
      getString: (name: string) => (name === "unit" ? unit : note),
      getInteger: () => quantity,
    },
    reply,
  } as unknown as ChatInputCommandInteraction;
}

function replyContent(): string {
  return (reply.mock.calls[0]?.[0] as { content: string }).content;
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  reply = vi.fn().mockResolvedValue(undefined);
  createTask.mockReset().mockResolvedValue(undefined);
  listTasks.mockReset().mockResolvedValue([]);
  channelFetch.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("ReminderCommand", () => {
  it.each([
    ["minutes", 5, 5 * 60_000],
    ["hours", 2, 2 * 3_600_000],
    ["days", 3, 3 * 86_400_000],
  ])("schedules %s at the right delay", async (unit, quantity, delay) => {
    await command.chatInputRun(stubInteraction(unit, quantity));

    expect(createTask).toHaveBeenCalledWith(expect.objectContaining({ name: "reminder" }), {
      repeated: false,
      delay,
    });
  });

  // The job carries everything the task needs once the bot may have restarted.
  it("stores the channel, the user and the note in the job", async () => {
    await command.chatInputRun(stubInteraction("minutes", 1, "sacar la basura"));

    const payload = (createTask.mock.calls[0]?.[0] as { payload: ReminderPayload }).payload;
    expect(payload).toEqual({ channelId: CHANNEL, userId: USER, note: "sacar la basura" });
  });

  it("stores a missing note as null", async () => {
    await command.chatInputRun(stubInteraction("minutes", 1));

    const payload = (createTask.mock.calls[0]?.[0] as { payload: ReminderPayload }).payload;
    expect(payload.note).toBeNull();
  });

  // The confirmation shows the fire time as a Discord timestamp, so each user sees it in their own zone.
  it("confirms privately with the time it will fire", async () => {
    await command.chatInputRun(stubInteraction("hours", 1));

    const firesAt = Math.floor((NOW.getTime() + 3_600_000) / 1000);
    expect(replyContent()).toContain(`<t:${firesAt}:R>`);
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ flags: expect.any(Number) as number }));
  });

  // If the queue is down, the user must not be told the reminder was saved.
  it("does not confirm when the job cannot be queued", async () => {
    createTask.mockRejectedValue(new Error("Redis unavailable"));

    await expect(command.chatInputRun(stubInteraction("minutes", 1))).rejects.toThrow();

    expect(reply).not.toHaveBeenCalled();
  });
});

/** A queued job as BullMQ returns it: the task name and its payload. */
function queued(userId: string, name = "reminder"): { name: string; data: ReminderPayload } {
  return { name, data: { channelId: CHANNEL, userId, note: null } };
}

describe("ReminderCommand pending limit", () => {
  // Every reminder is a Redis job, so one member must not be able to queue them without limit.
  it("refuses a new reminder once the user has the maximum pending", async () => {
    listTasks.mockResolvedValue(Array.from({ length: MAX_PENDING_REMINDERS }, () => queued(USER)));

    await command.chatInputRun(stubInteraction("minutes", 5));

    expect(createTask).not.toHaveBeenCalled();
    expect(replyContent()).toContain(String(MAX_PENDING_REMINDERS));
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ flags: expect.any(Number) as number }));
  });

  it("allows a reminder just below the limit", async () => {
    listTasks.mockResolvedValue(Array.from({ length: MAX_PENDING_REMINDERS - 1 }, () => queued(USER)));

    await command.chatInputRun(stubInteraction("minutes", 5));

    expect(createTask).toHaveBeenCalledOnce();
  });

  // Only this user's reminders count, not other users' or other kinds of job.
  it("does not count other users' reminders or other jobs", async () => {
    listTasks.mockResolvedValue([
      ...Array.from({ length: MAX_PENDING_REMINDERS }, () => queued("someone-else")),
      ...Array.from({ length: MAX_PENDING_REMINDERS }, () => queued(USER, "birthdaySweep")),
    ]);

    await command.chatInputRun(stubInteraction("minutes", 5));

    expect(createTask).toHaveBeenCalledOnce();
  });

  it("looks only at reminders still waiting to fire", async () => {
    await command.chatInputRun(stubInteraction("minutes", 5));

    expect(listTasks).toHaveBeenCalledWith({ types: ["delayed"] });
  });
});

describe("ReminderTask", () => {
  const payload: ReminderPayload = { channelId: CHANNEL, userId: USER, note: "sacar la basura" };

  // Normal case: the reminder pings only the user who asked for it.
  it("pings only the user who set the reminder", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    channelFetch.mockResolvedValue({ isSendable: () => true, send });

    await task.run(payload);

    expect(send).toHaveBeenCalledWith({
      content: expect.stringContaining("sacar la basura") as string,
      allowedMentions: { users: [USER] },
    });
  });

  it("still reminds the user when no note was given", async () => {
    const send = vi.fn().mockResolvedValue(undefined);
    channelFetch.mockResolvedValue({ isSendable: () => true, send });

    await task.run({ ...payload, note: null });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ content: expect.stringContaining(`<@${USER}>`) as string }),
    );
  });

  // The note is the user's own text, so it stays out of the logs.
  it("does not log the note when it drops a reminder", async () => {
    const warn = vi.spyOn(logger, "warn").mockImplementation(() => undefined);
    channelFetch.mockResolvedValue(null);

    await task.run(payload);

    expect(JSON.stringify(warn.mock.calls)).not.toContain("sacar la basura");
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ channelId: CHANNEL, userId: USER }),
      expect.any(String),
    );
  });

  // A deleted channel drops the reminder instead of failing the job forever.
  it("drops the reminder when the channel is gone", async () => {
    channelFetch.mockRejectedValue(new Error("Unknown Channel"));

    await expect(task.run(payload)).resolves.toBeUndefined();
  });

  it("drops the reminder when the channel cannot receive messages", async () => {
    const send = vi.fn();
    channelFetch.mockResolvedValue({ isSendable: () => false, send });

    await task.run(payload);

    expect(send).not.toHaveBeenCalled();
  });
});
