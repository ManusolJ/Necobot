import { BotPermissionsNotVerified } from "@infrastructure/errors/domain.errors.js";

import { requireBotMember } from "@shared/utils/guild-context.util.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { describe, expect, it, vi } from "vitest";

function stubInteraction(guild: unknown): ChatInputCommandInteraction {
  return { guild } as unknown as ChatInputCommandInteraction;
}

describe("requireBotMember", () => {
  // The bot's member is cached from the gateway, so most commands need no API call.
  it("uses the cached bot member without calling the API", async () => {
    const me = { id: "bot-1" };
    const fetchMe = vi.fn();

    expect(await requireBotMember(stubInteraction({ members: { me, fetchMe } }))).toBe(me);
    expect(fetchMe).not.toHaveBeenCalled();
  });

  it("fetches the bot member when it is not cached", async () => {
    const fetched = { id: "bot-1" };
    const fetchMe = vi.fn().mockResolvedValue(fetched);

    expect(await requireBotMember(stubInteraction({ members: { me: null, fetchMe } }))).toBe(fetched);
  });

  it("throws outside a guild", async () => {
    await expect(requireBotMember(stubInteraction(null))).rejects.toBeInstanceOf(BotPermissionsNotVerified);
  });
});
