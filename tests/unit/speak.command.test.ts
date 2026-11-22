import {
  BotVoiceBusyError,
  UserNotInVoiceError,
  UnknownAudioClipError,
  BotVoicePermissionError,
} from "@infrastructure/errors/domain.errors.js";

import { SPEAK_COST } from "@features/voice/voice.constants.js";
import { AUDIO_CHOICES } from "@features/voice/audio-files.util.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { container } from "@sapphire/framework";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const GUILD = "guild-1";
const SPEAKER = "speaker-1";
const VOICE_CHANNEL = "voice-1";

const creditPoints = vi.hoisted(() => vi.fn());
const subtractPointsFromUser = vi.hoisted(() => vi.fn());
const botCanSpeakInChannel = vi.hoisted(() => vi.fn());
const playAudioInVoiceChannel = vi.hoisted(() => vi.fn());
const getVoiceConnection = vi.hoisted(() => vi.fn());
const voice = vi.hoisted(() => ({ channel: null as { id: string } | null }));

vi.mock("@core/services/user.service.js", () => ({ creditPoints, subtractPointsFromUser }));
vi.mock("@shared/utils/verify-bot-permissions.util.js", () => ({ botCanSpeakInChannel }));
vi.mock("@features/voice/voice-playback.util.js", () => ({ playAudioInVoiceChannel }));
vi.mock("@discordjs/voice", () => ({ getVoiceConnection }));
vi.mock("@shared/utils/guild-context.util.js", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  requireGuildMember: () => ({ guildId: GUILD, member: { id: SPEAKER, voice } }),
}));

container.client = { options: {} } as never;

const { SpeakCommand } = await import("@features/voice/commands/speak.command.js");

const command = new SpeakCommand(
  { store: { name: "commands" }, path: "speak.command.ts", name: "speak", root: process.cwd() } as never,
  {},
);

const [firstClip] = AUDIO_CHOICES;

if (!firstClip) {
  throw new Error("The audio catalogue is empty, so /speak cannot be tested");
}

let reply: ReturnType<typeof vi.fn>;
let editReply: ReturnType<typeof vi.fn>;

function stubInteraction(audio = firstClip?.value): ChatInputCommandInteraction {
  return {
    guildId: GUILD,
    user: { id: SPEAKER },
    guild: { members: { fetchMe: vi.fn().mockResolvedValue({ id: "bot-1" }) } },
    options: { getString: () => audio },
    reply,
    deferReply: vi.fn().mockResolvedValue(undefined),
    editReply,
  } as unknown as ChatInputCommandInteraction;
}

beforeEach(() => {
  reply = vi.fn().mockResolvedValue(undefined);
  editReply = vi.fn().mockResolvedValue(undefined);
  voice.channel = { id: VOICE_CHANNEL };

  creditPoints.mockReset().mockResolvedValue({ points: 100 });
  subtractPointsFromUser.mockReset().mockResolvedValue({ points: 75 });
  botCanSpeakInChannel.mockReset().mockReturnValue(true);
  playAudioInVoiceChannel.mockReset().mockResolvedValue(undefined);
  getVoiceConnection.mockReset().mockReturnValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SpeakCommand", () => {
  // Normal case: the clip is paid for and played in the caller's voice channel.
  it("charges and plays the chosen clip", async () => {
    await command.chatInputRun(stubInteraction());

    expect(subtractPointsFromUser).toHaveBeenCalledWith(GUILD, SPEAKER, SPEAK_COST);
    expect(playAudioInVoiceChannel).toHaveBeenCalledWith(voice.channel, expect.stringContaining(firstClip.value));
    expect(editReply).toHaveBeenCalledWith(expect.stringContaining(firstClip.name));
  });

  it("refuses a caller who is not in a voice channel, without charging", async () => {
    voice.channel = null;

    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(UserNotInVoiceError);

    expect(subtractPointsFromUser).not.toHaveBeenCalled();
  });

  it("refuses while the bot is already speaking in the guild, without charging", async () => {
    getVoiceConnection.mockReturnValue({});

    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(BotVoiceBusyError);

    expect(subtractPointsFromUser).not.toHaveBeenCalled();
  });

  // Permissions are checked before paying, so a missing permission cannot eat the points.
  it("refuses a channel the bot cannot speak in, without charging", async () => {
    botCanSpeakInChannel.mockReturnValue(false);

    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(BotVoicePermissionError);

    expect(subtractPointsFromUser).not.toHaveBeenCalled();
  });

  // The option is limited to choices, but a stale client could still send a removed clip.
  it("refuses a clip that is not in the catalogue, without charging", async () => {
    await expect(command.chatInputRun(stubInteraction("../../.env"))).rejects.toBeInstanceOf(UnknownAudioClipError);

    expect(subtractPointsFromUser).not.toHaveBeenCalled();
    expect(playAudioInVoiceChannel).not.toHaveBeenCalled();
  });

  it("plays nothing when the caller cannot pay", async () => {
    subtractPointsFromUser.mockResolvedValue(undefined);

    await command.chatInputRun(stubInteraction());

    expect(playAudioInVoiceChannel).not.toHaveBeenCalled();
    expect(reply).toHaveBeenCalledWith(expect.stringContaining(String(SPEAK_COST)));
  });

  // Error handling: a failed join or playback gives the points back and says so.
  it("refunds the caller when playback fails", async () => {
    playAudioInVoiceChannel.mockRejectedValue(new Error("join timeout"));

    await command.chatInputRun(stubInteraction());

    expect(creditPoints).toHaveBeenCalledWith(GUILD, SPEAKER, SPEAK_COST);
    expect(editReply).toHaveBeenCalledWith(expect.stringContaining(String(SPEAK_COST)));
  });

  // Regression: the busy check and the voice join were separated by awaits, so two /speak calls in the same
  // guild both passed the check and both paid.
  it("charges only one of two simultaneous calls in the same guild", async () => {
    const [first, second] = await Promise.allSettled([
      command.chatInputRun(stubInteraction()),
      command.chatInputRun(stubInteraction()),
    ]);

    expect(subtractPointsFromUser).toHaveBeenCalledOnce();
    expect(first.status).toBe("fulfilled");
    expect(second).toMatchObject({ status: "rejected", reason: expect.any(BotVoiceBusyError) as unknown });
  });

  // The reservation must be released on every path, or the guild would stay busy until a restart.
  it("frees the guild again after a call that failed", async () => {
    botCanSpeakInChannel.mockReturnValueOnce(false);
    await expect(command.chatInputRun(stubInteraction())).rejects.toBeInstanceOf(BotVoicePermissionError);

    await command.chatInputRun(stubInteraction());

    expect(playAudioInVoiceChannel).toHaveBeenCalledOnce();
  });

  it("frees the guild again after a call that played", async () => {
    await command.chatInputRun(stubInteraction());
    await command.chatInputRun(stubInteraction());

    expect(playAudioInVoiceChannel).toHaveBeenCalledTimes(2);
  });
});
