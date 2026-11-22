import { AdminOnlyPrecondition } from "@shared/preconditions/admin-only.precondition.js";

import type { ChatInputCommandInteraction } from "discord.js";

import { describe, expect, it } from "vitest";
import { container } from "@sapphire/framework";
import { PermissionFlagsBits, PermissionsBitField } from "discord.js";

container.client = { options: {} } as never;

const { PunishCommand } = await import("@features/moderation/commands/punish.command.js");
const { ExcludeCommand } = await import("@features/moderation/commands/exclude.command.js");
const { SettingsCommand } = await import("@features/guild-settings/commands/settings.command.js");
const { AddChannelCommand } = await import("@features/guild-settings/commands/add-channel.command.js");

function build<T>(Ctor: new (context: never, options: never) => T, store: string, name: string): T {
  const context = { store: { name: store }, path: `${name}.ts`, name, root: process.cwd() };
  return new Ctor(context as never, {} as never);
}

const adminOnly = build(AdminOnlyPrecondition, "preconditions", "AdminOnly");

function withPermissions(permissions: bigint[] | null): ChatInputCommandInteraction {
  return {
    memberPermissions: permissions === null ? null : new PermissionsBitField(permissions),
  } as unknown as ChatInputCommandInteraction;
}

describe("AdminOnly", () => {
  it("allows an administrator", async () => {
    const result = await adminOnly.chatInputRun(withPermissions([PermissionFlagsBits.Administrator]));

    expect(result.isOk()).toBe(true);
  });

  // Server admins can open these commands to other roles in the integration settings; the bot still refuses.
  it("rejects a member without the Administrator permission", async () => {
    const result = await adminOnly.chatInputRun(withPermissions([PermissionFlagsBits.ManageMessages]));

    expect(result.isErr()).toBe(true);
    expect(result.unwrapErr().context).toEqual({ code: "admin_only" });
  });

  it("rejects when the permissions are unknown, such as in a direct message", async () => {
    const result = await adminOnly.chatInputRun(withPermissions(null));

    expect(result.isErr()).toBe(true);
  });
});

describe("admin commands", () => {
  it.each([
    ["punish", PunishCommand],
    ["exclude", ExcludeCommand],
    ["settings", SettingsCommand],
    ["add-channel", AddChannelCommand],
  ] as const)("/%s runs behind AdminOnly", (name, Ctor) => {
    const command = build(Ctor as new (context: never, options: never) => { preconditions: unknown }, "commands", name);
    const names = (command.preconditions as { entries: { name: string }[] }).entries.map((entry) => entry.name);

    expect(names).toContain("AdminOnly");
  });
});
