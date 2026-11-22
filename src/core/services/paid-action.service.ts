import { logger } from "@infrastructure/config/logger.config.js";

import { creditPoints, subtractPointsFromUser } from "@core/services/user.service.js";

import type { GuildUser } from "@shared/types/guild-user.type.js";

export type PaidActionOutcome<T> = { paid: false } | { paid: true; balance: GuildUser; result: T };

/**
 * Charges `cost`, then runs `action`. If the balance does not cover it, nothing runs and `paid` is false.
 * If `action` throws, the cost is refunded and the error rethrown; a failed refund is only logged.
 */
export async function payForAction<T>(
  guildId: string,
  userId: string,
  cost: number,
  action: () => Promise<T>,
): Promise<PaidActionOutcome<T>> {
  const balance = await subtractPointsFromUser(guildId, userId, cost);

  if (!balance) {
    return { paid: false };
  }

  try {
    return { paid: true, balance, result: await action() };
  } catch (error) {
    await refund(guildId, userId, cost);
    throw error;
  }
}

async function refund(guildId: string, userId: string, cost: number): Promise<void> {
  try {
    await creditPoints(guildId, userId, cost);
  } catch (error) {
    logger.error({ err: error, guildId, userId, cost }, "Failed to refund a paid action that did not go through");
  }
}
