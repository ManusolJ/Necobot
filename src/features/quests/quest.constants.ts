import type { ChannelPurpose } from "@infrastructure/database/schema/guild.schema.js";

import type { Quest } from "./quest.types.js";

/** A new quest starts every day at this hour (BOT_TIMEZONE), with the greeting. */
export const QUEST_ROTATION_HOUR = 12;

/** Where quests are announced and completed. */
export const QUEST_CHANNEL_PURPOSE: ChannelPurpose = "bot";

export const QUESTS: readonly Quest[] = [
  {
    id: "indigente-profesional",
    name: "Indigente Profesional.",
    task: "Consigue que te de puntos mediante una tirada de `/beg`.",
    goal: 1,
    reward: 40,
    action: "beg_success",
  },
  {
    id: "ojo-divino",
    name: "Ojo Divino.",
    task: "Enséñame con `/scan` algo que sepa reconocer.",
    goal: 1,
    reward: 40,
    action: "scan",
    accepts: (event) => event.tag !== undefined,
  },
  {
    id: "censo-felino",
    name: "Censo Felino.",
    task: "Escanea un gato con `/scan`. Uno de verdad, nada de dibujos.",
    goal: 1,
    reward: 60,
    action: "scan",
    accepts: (event) => event.tag === "cat",
  },
  {
    id: "autorretrato-divino",
    name: "Autorretrato Divino.",
    task: "Escanea una imagen mía con `/scan`. Sí, de mí.",
    goal: 1,
    reward: 80,
    action: "scan",
    accepts: (event) => event.tag === "necoarc",
  },
  {
    id: "coleccionista",
    name: "Coleccionista.",
    task: "Escanea 3 imágenes que sepa reconocer con `/scan`.",
    goal: 3,
    reward: 70,
    action: "scan",
    accepts: (event) => event.tag !== undefined,
  },
  {
    id: "hora-monster",
    name: "Hora Monster.",
    task: "Bebe un Monster con `/monster-time`. Si no es viernes, tú sabrás.",
    goal: 1,
    reward: 50,
    action: "monster_drink",
  },
  {
    id: "violencia-gratuita",
    name: "Violencia Gratuita.",
    task: "Reparte 3 slaps con `/slap`.",
    goal: 3,
    reward: 35,
    action: "slap",
  },
  {
    id: "filantropo",
    name: "Filántropo.",
    task: "Regala al menos 20 puntos a alguien con `/gift`.",
    goal: 1,
    reward: 30,
    action: "gift",
    accepts: (event) => (event.value ?? 0) >= 20,
  },
  {
    id: "sembrador",
    name: "Sembrador.",
    task: "Planta 3 minas con `/minefield`.",
    goal: 3,
    reward: 80,
    action: "mines_planted",
  },
  {
    id: "uwu-terrorista",
    name: "Uwu-terrorista.",
    task: "Uwufica a alguien con `/uwufier`.",
    goal: 1,
    reward: 70,
    action: "uwufy",
  },
  {
    id: "dj-neco",
    name: "DJ Neco.",
    task: "Hazme sonar en un canal de voz con `/speak`.",
    goal: 1,
    reward: 45,
    action: "speak",
  },
  {
    id: "contra-la-maquina",
    name: "Contra la Máquina.",
    task: "Gánale un duelo al bot con `/duel`.",
    goal: 1,
    reward: 30,
    action: "duel_bot_win",
  },
  {
    id: "duelista",
    name: "Duelista.",
    task: "Gana un duelo contra otro miembro apostando al menos 25 puntos con `/duel`.",
    goal: 1,
    reward: 60,
    action: "duel_win",
    accepts: (event) => (event.value ?? 0) >= 25,
  },
  {
    id: "charlatan",
    name: "Charlatán.",
    task: "Mencióname 3 veces para hablar conmigo.",
    goal: 3,
    reward: 40,
    action: "bot_mention",
  },
  {
    id: "lectura-obligatoria",
    name: "Lectura Obligatoria.",
    task: "Busca un libro con `/book-info`. Leerlo ya es pedir demasiado.",
    goal: 1,
    reward: 40,
    action: "book_found",
  },
];
