import { InvalidImageAttachmentError } from "@infrastructure/errors/domain.errors.js";

import { VISION_FALLBACK } from "@features/vision/vision.messages.js";
import { MAX_POINTS_CHANGE_PER_DRINK, MIN_POINTS_CHANGE_PER_DRINK } from "@features/vision/monster.constants.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { container } from "@sapphire/framework";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const GUILD = "guild-1";
const DRINKER = "drinker-1";
const PREVIOUS = new Date("2026-11-01T10:00:00Z");

const recordDrink = vi.hoisted(() => vi.fn());
const claimDailyDrink = vi.hoisted(() => vi.fn());
const releaseDailyDrink = vi.hoisted(() => vi.fn());
const isFriday = vi.hoisted(() => vi.fn());
const analyzeImage = vi.hoisted(() => vi.fn());
const downloadImage = vi.hoisted(() => vi.fn());
const assertSupportedImage = vi.hoisted(() => vi.fn());

vi.mock("@core/services/user.service.js", () => ({ recordDrink, claimDailyDrink, releaseDailyDrink }));
vi.mock("@shared/utils/calendar.util.js", () => ({ isFriday }));
vi.mock("@features/vision/vision.service.js", () => ({ analyzeImage }));
vi.mock("@features/vision/image-attachment.util.js", () => ({ downloadImage, assertSupportedImage }));
vi.mock("@shared/utils/guild-context.util.js", () => ({
  requireGuildMember: () => ({ guildId: GUILD, member: { id: DRINKER, displayName: "Bebedor" } }),
}));

container.client = { options: {} } as never;

const { MonsterTimeCommand } = await import("@features/vision/commands/monster-time.command.js");

const command = new MonsterTimeCommand(
  { store: { name: "commands" }, path: "monster-time.command.ts", name: "monster-time", root: process.cwd() } as never,
  {},
);

let reply: ReturnType<typeof vi.fn>;
let deferReply: ReturnType<typeof vi.fn>;
let editReply: ReturnType<typeof vi.fn>;

function stubInteraction(): ChatInputCommandInteraction {
  return {
    guildId: GUILD,
    options: { getAttachment: () => ({ id: "attachment-1", name: "monster.png" }) },
    reply,
    deferReply,
    editReply,
  } as unknown as ChatInputCommandInteraction;
}

const MONSTER = { status: "tagged", tagId: "energy_drink", confidence: 0.9 } as const;

beforeEach(() => {
  reply = vi.fn().mockResolvedValue(undefined);
  deferReply = vi.fn().mockResolvedValue(undefined);
  editReply = vi.fn().mockResolvedValue(undefined);

  recordDrink.mockReset().mockResolvedValue({ points: 10 });
  claimDailyDrink.mockReset().mockResolvedValue({ previous: PREVIOUS });
  releaseDailyDrink.mockReset().mockResolvedValue(undefined);
  isFriday.mockReset().mockReturnValue(true);
  analyzeImage.mockReset().mockResolvedValue(MONSTER);
  downloadImage.mockReset().mockResolvedValue(new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }));
  assertSupportedImage.mockReset();

  // randomInt floors Math.random, so the drink is always worth the minimum.
  vi.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("MonsterTimeCommand", () => {
  // Normal case: a Monster on a Friday pays, and the day's attempt stays used.
  it("pays for a Monster shown on a Friday", async () => {
    await command.chatInputRun(stubInteraction());

    expect(recordDrink).toHaveBeenCalledWith(GUILD, DRINKER, MIN_POINTS_CHANGE_PER_DRINK);
    expect(releaseDailyDrink).not.toHaveBeenCalled();
  });

  // Any other day, the same Monster costs points instead.
  it("charges for a Monster shown on any other day", async () => {
    isFriday.mockReturnValue(false);

    await command.chatInputRun(stubInteraction());

    expect(recordDrink).toHaveBeenCalledWith(GUILD, DRINKER, -MIN_POINTS_CHANGE_PER_DRINK);
  });

  it("keeps the reward inside the configured range", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.999);

    await command.chatInputRun(stubInteraction());

    expect(recordDrink).toHaveBeenCalledWith(GUILD, DRINKER, MAX_POINTS_CHANGE_PER_DRINK);
  });

  it("refuses a second attempt on the same day", async () => {
    claimDailyDrink.mockResolvedValue(undefined);

    await command.chatInputRun(stubInteraction());

    expect(deferReply).not.toHaveBeenCalled();
    expect(analyzeImage).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(expect.objectContaining({ flags: expect.any(Number) as number }));
  });

  // A file that is not an image is refused before the day's attempt is used.
  it("does not use the day's attempt on an unsupported file", async () => {
    assertSupportedImage.mockImplementation(() => {
      throw new InvalidImageAttachmentError("attachment-1", "text/plain");
    });

    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(InvalidImageAttachmentError);

    expect(claimDailyDrink).not.toHaveBeenCalled();
  });

  // The attempt is handed back whenever no drink was counted, so the user can try again today.
  it("hands the attempt back when the picture is not a Monster", async () => {
    analyzeImage.mockResolvedValue({ status: "tagged", tagId: "cat", confidence: 0.9 });

    await command.chatInputRun(stubInteraction());

    expect(recordDrink).not.toHaveBeenCalled();
    expect(releaseDailyDrink).toHaveBeenCalledWith(GUILD, DRINKER, PREVIOUS);
  });

  it("hands the attempt back when the image cannot be downloaded", async () => {
    downloadImage.mockResolvedValue(undefined);

    await command.chatInputRun(stubInteraction());

    expect(editReply).toHaveBeenCalledWith(VISION_FALLBACK);
    expect(releaseDailyDrink).toHaveBeenCalledWith(GUILD, DRINKER, PREVIOUS);
  });

  it("hands the attempt back when the classifier is unavailable", async () => {
    analyzeImage.mockResolvedValue({ status: "unavailable" });

    await command.chatInputRun(stubInteraction());

    expect(recordDrink).not.toHaveBeenCalled();
    expect(releaseDailyDrink).toHaveBeenCalledWith(GUILD, DRINKER, PREVIOUS);
  });

  it("hands the attempt back and rethrows when recording the drink fails", async () => {
    const failure = new Error("database down");
    recordDrink.mockRejectedValue(failure);

    await expect(command.chatInputRun(stubInteraction())).rejects.toBe(failure);

    expect(releaseDailyDrink).toHaveBeenCalledWith(GUILD, DRINKER, PREVIOUS);
  });

  // Once the drink is counted, a failed reply must not hand the attempt back.
  it("keeps the attempt used when only the final reply fails", async () => {
    editReply.mockRejectedValue(new Error("Unknown interaction"));

    await expect(command.chatInputRun(stubInteraction())).rejects.toThrow();

    expect(recordDrink).toHaveBeenCalledOnce();
    expect(releaseDailyDrink).not.toHaveBeenCalled();
  });
});
