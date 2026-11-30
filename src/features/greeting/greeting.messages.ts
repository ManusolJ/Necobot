import type { WeekdayNumbers } from "luxon";

export const MONDAY_MESSAGES: readonly string[] = [
  "Lunes de Chamba: hay quien dice que trabajar da proposito. Es mentira.",
  "Lunes de Trabajo: se ha terminado el finde y ahora toca volver a la depresion diaria",
  "Lunes de Mendigar: el finde os ha dejado sin un punto. Pasaos por /beg y suplicad con dignidad... o sin ella. (´；ω；)",
  "Lunes de Café: nadie en este servidor es persona antes del tercer café. Yo tampoco, pero yo soy una diosa. (－‸ლ)",
];

export const TUESDAY_MESSAGES: readonly string[] = [
  "Martes de Frieren: Lleva 1000 años viva y sigue bitchless. Casi igual que tú. (≡^ω^≡)",
  "Martes de Procrastinación: ¿Por qué hacer hoy lo que puedes dejar para mañana... o la semana que viene? (¬‿¬)",
  "Martes de Slaps: hoy se reparte sin mirar a quién. Vosotros tenéis /slap y yo tengo palomitas. (ง'̀-'́)ง",
];
export const WEDNESDAY_MESSAGES: readonly string[] = [
  "Miércoles de Ecuador: ya habéis sobrevivido a media semana. No os acostumbréis, nyaha~ (￣▽￣)",
  "Miércoles de Xokas: Hora de performar al maximo nivel, Goddamit. No vamos a dodgear el miercoles. (≧∇≦)ﾉ",
  "Miércoles de Minas: el canal principal está muy tranquilo. Demasiado tranquilo. Sería una pena que alguien usara /minefield. (◕‿◕)",
];
export const THURSDAY_MESSAGES: readonly string[] = [
  "Jueves de Juernes(?): aguantad un día más, plebeyos. Mañana el Monster sabe mejor. (=ↀωↀ=)",
  "Jueves de Uwu: uwuficar a un amigo es un acto de amor. Demostradlo con /uwufier. (⁄ ⁄•⁄ω⁄•⁄ ⁄)",
  "Jueves de Duelos: piedra, papel o tijeras, y el que pierda que llore en privado. Retad a alguien con /duel. (ง •̀ω•́)ง",
];
export const FRIDAY_MESSAGES: readonly string[] = [
  "Viernes de Fiesta: por fin. Si hoy no hacéis nada productivo, os lo perdono. Solo hoy. (ﾉ◕ヮ◕)ﾉ",
  "Viernes de Zaza: el finde está a la vuelta de la esquina y vosotros ya estáis en otro plano. Burunyaa~ (◉ω◉)",
  "Viernes de Monster: hoy el Monster suma puntos en vez de quitarlos. Enseñadme el vuestro con /monster-time. ヽ(>∀<☆)ノ",
];
export const SATURDAY_MESSAGES: readonly string[] = [
  "Sábado de Gaming: tocad hierba, dicen. Yo digo que la hierba no da puntos. (⌐■ω■)",
  "Sábado de Karaoke: meteos en un canal de voz, que con /speak os deleito con mi voz divina. ♪(´▽｀)",
  "Sábado de Animales: Debemos mantener la agenda y mandar mas fotos de michis por el servidor. Nyaa~ (•ω•)",
];
export const SUNDAY_MESSAGES: readonly string[] = [
  "Domingo de Bajón: mañana es lunes y lo sabéis. Disfrutad mientras podáis. (╥ω╥)",
  "Domingo de Resaca: no hagáis ruido, que la diosa felina tiene jaqueca. (－ω－) zzZ",
  "Domingo de Neco-Arc: el día del Señor. Y el Señor soy yo. Arrodillaos. Burunyaa~ (=^･ω･^=)",
  "Domingo de Lectura: cultivad la mente, plebeyos. Buscad algo decente con /book-info. (｡•̀ᴗ-)✧",
];

/**
 * Greetings for each day, keyed by ISO weekday: 1 is Monday and 7 is Sunday, as luxon's DateTime.weekday returns it
 * whatever the machine's locale. The Record type makes the compiler require all seven days.
 */
export const GREETING_MESSAGES: Record<WeekdayNumbers, readonly string[]> = {
  1: MONDAY_MESSAGES,
  2: TUESDAY_MESSAGES,
  3: WEDNESDAY_MESSAGES,
  4: THURSDAY_MESSAGES,
  5: FRIDAY_MESSAGES,
  6: SATURDAY_MESSAGES,
  7: SUNDAY_MESSAGES,
};
