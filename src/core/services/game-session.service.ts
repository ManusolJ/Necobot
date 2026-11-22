import { db } from "@infrastructure/database/client.js";
import { GameSessionPersistError } from "@infrastructure/errors/domain.errors.js";

import {
  applyGuildUserDelta,
  deductGuildUserPoints,
  lockGuildUserBalances,
} from "@core/repositories/user.repository.js";
import {
  findGameSession,
  insertGameSession,
  completeGameSession,
  findOpenGameSessions,
  setGameSessionMessage,
  findGameSessionForUpdate,
  setGameSessionChallengedStake,
} from "@core/repositories/game-session.repository.js";

import type { GameKind } from "@shared/types/game-kind.type.js";
import type { DbExecutor } from "@shared/types/db-executor.type.js";
import type { GameSession } from "@shared/types/game-session.type.js";

// Games that hold points. openGameSession takes the challenger's stake, stakeChallenged takes the other
// player's, and settleGameSession pays out and closes. refundGameSession returns every stake.
// recoverOpenGameSessions refunds whatever a previous process left open.

async function credit(guildId: string, userId: string, points: number, executor: DbExecutor): Promise<void> {
  if (points <= 0) {
    return;
  }

  if (!(await applyGuildUserDelta({ guildId, userId, deltas: { points } }, executor))) {
    throw new GameSessionPersistError({ guildId });
  }
}

/** Takes the challenger's stake and opens the session. Returns undefined if they cannot cover it. */
export async function openGameSession(input: {
  guildId: string;
  kind: GameKind;
  challengerId: string;
  challengedId?: string;
  stake: number;
}): Promise<GameSession | undefined> {
  const { guildId, kind, challengerId, challengedId, stake } = input;

  return db.transaction(async (tx) => {
    if (!(await deductGuildUserPoints(guildId, challengerId, stake, tx))) {
      return undefined;
    }

    const session = await insertGameSession(
      {
        guildId,
        kind,
        challengerId,
        challengedId: challengedId ?? null,
        challengerStake: stake,
        createdAt: new Date(),
      },
      tx,
    );

    if (!session) {
      throw new GameSessionPersistError({ guildId });
    }

    return session;
  });
}

/** Takes the challenged player's stake, once. False if the session is closed, already staked, or they cannot pay. */
export async function stakeChallenged(sessionId: number, stake: number): Promise<boolean> {
  return db.transaction(async (tx) => {
    const session = await findGameSessionForUpdate(sessionId, tx);

    if (!session?.challengedId || session.completedAt !== null) {
      return false;
    }

    // The stake is overwritten, not added, so a second accept would take points the refund never returns.
    if (session.challengedStake > 0) {
      return false;
    }

    if (!(await deductGuildUserPoints(session.guildId, session.challengedId, stake, tx))) {
      return false;
    }

    if (!(await setGameSessionChallengedStake(sessionId, stake, tx))) {
      throw new GameSessionPersistError({ guildId: session.guildId, sessionId });
    }

    return true;
  });
}

/** Remembers the game's message so boot recovery can close it. */
export async function attachGameSessionMessage(sessionId: number, channelId: string, messageId: string): Promise<void> {
  await setGameSessionMessage(sessionId, channelId, messageId);
}

/** Closes the session and credits each user their payout. Throws if it was already closed. */
export async function settleGameSession(sessionId: number, payouts: Record<string, number>): Promise<GameSession> {
  return db.transaction(async (tx) => {
    const session = await completeGameSession(sessionId, new Date(), tx);

    if (!session) {
      throw new GameSessionPersistError({ guildId: "unknown", sessionId });
    }

    // Same lock order as transferPoints, so a payout and a gift between the same players cannot deadlock.
    await lockGuildUserBalances(session.guildId, Object.keys(payouts), tx);

    for (const [userId, points] of Object.entries(payouts)) {
      await credit(session.guildId, userId, points, tx);
    }

    return session;
  });
}

function refundPayouts(session: GameSession): Record<string, number> {
  const payouts: Record<string, number> = { [session.challengerId]: session.challengerStake };

  if (session.challengedId && session.challengedStake > 0) {
    payouts[session.challengedId] = (payouts[session.challengedId] ?? 0) + session.challengedStake;
  }

  return payouts;
}

/** Returns every stake taken. Does nothing (undefined) for a closed or missing session. */
export async function refundGameSession(sessionId: number): Promise<GameSession | undefined> {
  const session = await findGameSession(sessionId);

  if (!session || session.completedAt !== null) {
    return undefined;
  }

  return settleGameSession(sessionId, refundPayouts(session));
}

/** Refunds every open session. Runs on boot, when any open session belonged to the previous process. */
export async function recoverOpenGameSessions(): Promise<GameSession[]> {
  const recovered: GameSession[] = [];

  for (const session of await findOpenGameSessions()) {
    recovered.push(await settleGameSession(session.id, refundPayouts(session)));
  }

  return recovered;
}
