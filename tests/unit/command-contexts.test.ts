import type { ApplicationCommandRegistry } from "@sapphire/framework";

import { readdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { Command, container } from "@sapphire/framework";
import { InteractionContextType, SlashCommandBuilder } from "discord.js";

vi.mock("@infrastructure/ai/clip.client.js", () => ({ classifyImage: vi.fn(), warmUpImageClassifier: vi.fn() }));

container.client = { options: {}, user: { id: "bot-1" } } as never;

/** /deploy works from DMs on purpose: it can target a guild by id. */
const DM_ALLOWED = new Set(["deploy"]);

const COMMAND_FILES = readdirSync("src/features", { recursive: true })
  .map((entry) => String(entry).replaceAll("\\", "/"))
  .filter((path) => path.includes("/commands/") && path.endsWith(".command.ts"));

async function registeredContexts(file: string): Promise<{ name: string; contexts: unknown }> {
  const module = (await import(pathToFileURL(`src/features/${file}`).href)) as Record<string, unknown>;
  const CommandClass = Object.values(module).find(
    (value): value is new (context: never, options: never) => Command =>
      typeof value === "function" && value.prototype instanceof Command,
  );

  if (!CommandClass) {
    throw new Error(`${file} exports no command`);
  }

  const name = file.split("/").at(-1)?.replace(".command.ts", "") ?? file;
  const context = { store: { name: "commands" }, path: file, name, root: process.cwd() };
  const command = new CommandClass(context as never, {} as never);
  const builder = new SlashCommandBuilder();
  const registry = {
    registerChatInputCommand: (build: (builder: SlashCommandBuilder) => unknown) => build(builder),
  } as unknown as ApplicationCommandRegistry;

  await command.registerApplicationCommands?.(registry);

  return { name: builder.name, contexts: builder.toJSON().contexts };
}

describe("command contexts", () => {
  it("finds the commands", () => {
    expect(COMMAND_FILES.length).toBeGreaterThan(0);
  });

  // Guild-only commands registered for DMs show up there and fail; they must be hidden instead.
  it.each(COMMAND_FILES)("registers %s for guilds only", async (file) => {
    const { name, contexts } = await registeredContexts(file);

    if (DM_ALLOWED.has(name)) {
      expect(contexts).toBeUndefined();
      return;
    }

    expect(contexts).toEqual([InteractionContextType.Guild]);
  });
});
