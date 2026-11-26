import { DISCORD_MAX_MESSAGE_LENGTH } from "@shared/constants/config.constants.js";

export const UWUFY_COST = 50;

export const UWUFY_MESSAGE_COUNT = 5;

export const UWUFY_MAX_INPUT_LENGTH = 1_000;
export const UWUFY_MAX_OUTPUT_LENGTH = DISCORD_MAX_MESSAGE_LENGTH;

// Probabilities (0 to 1) passed to the uwuifier library.
export const UWUFY_WORDS_CHANCE = 1;

export const UWUFY_SPACES_CHANCE = { faces: 0.05, actions: 0.04, stutters: 0.1 };

export const UWUFY_EXCLAMATIONS_CHANCE = 1;
