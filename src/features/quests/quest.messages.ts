export const QUEST_EMBED_TITLE = "Misión del día: {name}";

export const QUEST_GOAL_LABEL = "Objetivo";

export const QUEST_REWARD_LABEL = "Recompensa";

export const QUEST_PROGRESS_LABEL = "Tu progreso";

export const QUEST_REWARD_VALUE = "{reward} puntos";

export const QUEST_FOOTER = "La misión cambia cada día a las {hour}:00. Una vez por persona.";

export const QUEST_PROGRESS_DONE = "Completada. Vuelve mañana, plebeyo.";

export const QUEST_NO_ACTIVE =
  "Hoy no hay misión, plebeyo. O no ha llegado el mediodía o aquí nadie ha configurado el canal del bot.";

export const QUEST_COMPLETED_MESSAGES: readonly string[] = [
  "Nyaha~ {user} ha completado **{quest}** y se lleva **{reward}** puntos. Hasta un reloj roto acierta dos veces al día.",
  "Burunyaa~ misión **{quest}** cumplida por {user}. Toma **{reward}** puntos y no te acostumbres.",
  "{user} ha terminado **{quest}**. **{reward}** puntos para ti. Mañana más, si me apetece.",
  "Vaya, {user} ha hecho algo útil por una vez: **{quest}** completada. **{reward}** puntos, nyaha~.",
];
