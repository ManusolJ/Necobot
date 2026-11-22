import { deniedMessage } from "@shared/listeners/command-denied.listener.js";

import type { ChatInputCommand, UserError } from "@sapphire/framework";

import { describe, expect, it } from "vitest";
import { container } from "@sapphire/framework";

container.client = { options: {}, user: { id: "bot-1" } } as never;

const { GiftCommand } = await import("@features/economy/commands/gift.command.js");
const { DuelCommand } = await import("@features/duel/commands/duel.command.js");

const TARGET = "target-1";

function build<T>(Ctor: new (context: never, options: never) => T, name: string): T {
  const context = { store: { name: "commands" }, path: `${name}.command.ts`, name, root: process.cwd() };
  return new Ctor(context as never, {} as never);
}

function denial(code: string, targetId?: string): UserError {
  return { message: `generic ${code}`, context: { code, targetId } } as unknown as UserError;
}

const gift = build(GiftCommand, "gift") as unknown as ChatInputCommand;
const duel = build(DuelCommand, "duel") as unknown as ChatInputCommand;
const plain = { name: "slap" } as unknown as ChatInputCommand;

describe("deniedMessage", () => {
  // Commands without their own messages show the precondition's shared one.
  it("uses the precondition's message for a command without overrides", () => {
    expect(deniedMessage(denial("target_is_self"), plain)).toBe("generic target_is_self");
  });

  it("uses the precondition's message for a code the command does not override", () => {
    expect(deniedMessage(denial("user_excluded"), gift)).toBe("generic user_excluded");
  });

  it("uses the precondition's message when the error carries no code", () => {
    expect(deniedMessage({ message: "no code" } as unknown as UserError, gift)).toBe("no code");
  });

  // Regression: moving the target checks into preconditions replaced gift's and duel's own lines.
  it("keeps /gift's own lines", () => {
    expect(deniedMessage(denial("target_is_bot"), gift)).toContain("no necesitamos tu caridad");
    expect(deniedMessage(denial("target_is_self"), gift)).toContain("contabilidad creativa");
    expect(deniedMessage(denial("target_excluded", TARGET), gift)).toBe(
      `<@${TARGET}> está excluido de las actividades del bot. No acepto transferencias a cuentas congeladas.`,
    );
  });

  it("keeps /duel's own lines", () => {
    expect(deniedMessage(denial("target_is_self"), duel)).toContain("Busca ayuda. O un rival.");
    expect(deniedMessage(denial("target_excluded", TARGET), duel)).toBe(
      `<@${TARGET}> está excluido de las actividades del bot. No se puede duelar con fantasmas.`,
    );
  });
});
