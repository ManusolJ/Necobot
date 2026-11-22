import { beforeEach, describe, expect, it, vi } from "vitest";

const GUILD = "guild-1";
const PAYER = "payer-1";
const COST = 25;

const creditPoints = vi.hoisted(() => vi.fn());
const subtractPointsFromUser = vi.hoisted(() => vi.fn());

vi.mock("@core/services/user.service.js", () => ({ creditPoints, subtractPointsFromUser }));

const { payForAction } = await import("@core/services/paid-action.service.js");

beforeEach(() => {
  creditPoints.mockReset().mockResolvedValue({ points: 100 });
  subtractPointsFromUser.mockReset().mockResolvedValue({ points: 75 });
});

describe("payForAction", () => {
  // Normal case: the cost is taken, the action runs, and the caller gets the new balance and the result.
  it("charges, runs the action and returns its result", async () => {
    const outcome = await payForAction(GUILD, PAYER, COST, () => Promise.resolve("done"));

    expect(subtractPointsFromUser).toHaveBeenCalledWith(GUILD, PAYER, COST);
    expect(outcome).toEqual({ paid: true, balance: { points: 75 }, result: "done" });
    expect(creditPoints).not.toHaveBeenCalled();
  });

  it("does not run the action when the balance does not cover the cost", async () => {
    subtractPointsFromUser.mockResolvedValue(undefined);
    const action = vi.fn();

    expect(await payForAction(GUILD, PAYER, COST, action)).toEqual({ paid: false });
    expect(action).not.toHaveBeenCalled();
  });

  // Error handling: a failed action gives the points back and the caller still sees the original error.
  it("refunds and rethrows when the action fails", async () => {
    const failure = new Error("Unknown interaction");

    await expect(payForAction(GUILD, PAYER, COST, () => Promise.reject(failure))).rejects.toBe(failure);

    expect(creditPoints).toHaveBeenCalledWith(GUILD, PAYER, COST);
  });

  it("keeps the original error when the refund also fails", async () => {
    const failure = new Error("Unknown interaction");
    creditPoints.mockRejectedValue(new Error("database down"));

    await expect(payForAction(GUILD, PAYER, COST, () => Promise.reject(failure))).rejects.toBe(failure);
  });
});
