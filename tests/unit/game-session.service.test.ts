import { beforeEach, describe, expect, it, vi } from "vitest";

const GUILD = "guild-1";
const SESSION_ID = 7;

const applyGuildUserDelta = vi.hoisted(() => vi.fn());
const deductGuildUserPoints = vi.hoisted(() => vi.fn());
const lockGuildUserBalances = vi.hoisted(() => vi.fn());
const completeGameSession = vi.hoisted(() => vi.fn());

vi.mock("@core/repositories/user.repository.js", () => ({
  applyGuildUserDelta,
  deductGuildUserPoints,
  lockGuildUserBalances,
}));
vi.mock("@core/repositories/game-session.repository.js", () => ({ completeGameSession }));

const { settleGameSession } = await import("@core/services/game-session.service.js");

beforeEach(() => {
  applyGuildUserDelta.mockReset().mockResolvedValue({ points: 100 });
  lockGuildUserBalances.mockReset().mockResolvedValue([]);
  completeGameSession.mockReset().mockResolvedValue({ id: SESSION_ID, guildId: GUILD });
});

describe("settleGameSession", () => {
  // A payout to two players runs alongside gifts and other payouts; it must lock both balances up front.
  it("locks every paid balance before crediting anyone", async () => {
    await settleGameSession(SESSION_ID, { "player-b": 50, "player-a": 50 });

    const tx: unknown = lockGuildUserBalances.mock.calls[0]?.[2];
    expect(lockGuildUserBalances).toHaveBeenCalledWith(GUILD, ["player-b", "player-a"], tx);
    expect(lockGuildUserBalances.mock.invocationCallOrder[0]).toBeLessThan(
      applyGuildUserDelta.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("locks nothing when the session was already closed", async () => {
    completeGameSession.mockResolvedValue(undefined);

    await expect(settleGameSession(SESSION_ID, { "player-a": 50 })).rejects.toThrow();

    expect(lockGuildUserBalances).not.toHaveBeenCalled();
  });
});
