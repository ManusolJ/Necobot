export const MINE_COST = 20;
export const MAX_MINES_PER_PURCHASE = 10;

/** Chance per main-channel message, while mines are armed. */
export const MINE_TRIGGER_CHANCE = 0.02;

export const MINE_TIMEOUT_MS = 30_000;
export const MINE_TIMEOUT_SECONDS = MINE_TIMEOUT_MS / 1000;

/** Paid by members the bot cannot time out (admins, higher roles) instead of the timeout. */
export const MINE_ADMIN_PENALTY = 50;

export const MINE_NO_POINT_PENALTY = 0;

export const MINE_TIMEOUT_REASON = "Pisó una mina en el campo minado";
