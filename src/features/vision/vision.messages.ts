import type { VisionTagId } from "./vision-tag-id.type.js";

export const VISION_TAG_MESSAGES: Record<VisionTagId, readonly string[]> = {
  cat: [
    "Nyaha~ ¡Un gatito! Mucho mas bonito que tu, mono con teclado.",
    "Un gato. Por fin alguien que entiende en este servidor, {user}.",
    "Bonito felino, {user}. Tiene más dignidad que tú siendo un animal.",
    "Burunyaa~ ese michi tiene un destello en los ojos que indica su clara superioridad, {user}.",
  ],
  dog: [
    "Perro detectado, {user}, pero los gatos siguen ganando.",
    "Un perro. Leal, obediente, sin criterio propio... me recuerda a ti, {user}.",
    "Nyaha~ un chucho. Bueno, {user}, al menos uno de los dos tiene excusa para babear.",
  ],
  fish: [
    "Nyaha~ ¿Un pescado? Que mal huele... Ah no, que eres tu. Disculpa.",
    "Un pez. ¿Me lo traes de ofrenda, {user}? Por fin entiendes cuál es tu lugar.",
    "Un pez, {user}. Memoria de tres segundos, igual que tú, pero él al menos sabe nadar.",
  ],
  bird: [
    "Una cosa con alas, tambien llamado 'pajaro'. Tengo entendido que estan muy ricos.",
    "Burunyaa~ un pajarraco. Más libre que tú, {user}, que llevas tres días sin salir de casa.",
    "Nyaha~ un pájaro, {user}. Si es una paloma, no la toques. Una vez escuche que es un bicho muy apreciado en Peru.",
  ],
  snake: [
    "Una serpiente, {user}. Tranquilo, entre reptiles os entendéis.",
    "Nyaha~ un churro con colmillos. Aléjalo de mí, {user}, o te slapeo.",
    "Una cosa pegajosa y que se arrastra... Ah, y una serpiente. A veces me cuesta diferenciaros.",
  ],
  pizza: [
    "Pizza detectada, {user}. ¿Y mi trozo? Nyaha~ ya me parecía.",
    "Una pizza. Si lleva piña, {user}, borra esa foto y luego bórrate tú.",
    "Burunyaa~ el plato favorito de la gente que no sabe cocinar. Bien hecho, {user}.",
  ],
  cheese: [
    "Delicioso y salado. Hay quien diria que le recuerda a ti.",
    "Queso. El único amor verdadero que vas a conocer en tu vida.",
    "Burunyaa~ queso, {user}. Huele casi tan fuerte como tu habitación.",
  ],
  banana: [
    "Banana detectada. Potasio para tu única neurona funcional, {user}.",
    "Un plátano. Nyaha~ ...ya tengo la canción en la cabeza y es culpa tuya.",
    "Un plátano, {user}. Úsalo como escala, que es para lo que sirven en internet.",
  ],
  chili_pepper: [
    "Un chile. Cómetelo entero, {user}, quiero ver cómo lloras.",
    "Nyaha~ picante. Igual que yo, pero yo no te hago llorar... o sí, {user}.",
    "Burunyaa~ un pimiento del infierno, {user}. Ponle un poco de salsa y disfrutalo.",
  ],
  milk: [
    "Leche. Ahora échale Pepsi.",
    "Burunyaa~ Si me das un poco, podria cambiartelo por puntos...",
    "Un vaso de leche, {user}. ¡Que quieres? ¿Que te felicite por tomar algo decente en vez de emborracharte?",
  ],
  energy_drink: [
    "Espero que seas viernes, {user}. Por que sino... Bueno, ya sabes. Tendre que usar este ladrillo.",
    "Nyaha~ una bebida energética. El desayuno de los campeones, si los campeones tuviesen taquicardia, {user}.",
    "{user}, espero que te des cuenta que no vas a llegar a mas de 60 años. Pero bueno, para lo que aportas esta bien.",
  ],
  necoarc: [
    "Esa soy yo, {user}. Arrodíllate, sucio, estás ante una imagen sagrada.",
    "Burunyaa~ ¡pero si soy YO! Por fin algo que merece la pena en este servidor, {user}.",
    "Nyaha~ la belleza divina en estado puro. Ponla de fondo de pantalla, {user}, te lo permito.",
  ],
  truck: [
    "Nyaha~ Una vez vi una cabra conduciendo uno de estos atropellar un ciervo.",
    "Burunyaa~ un camión, {user}. Lleva más carga que tu historial de búsqueda, y ya es decir.",
    "Un camión. Ponte delante, {user}, a lo mejor te isekaiean a un mundo donde le caigas bien a alguien.",
  ],
  dice: [
    "Nyaha~ dados, {user}. Seguro que sacas un 1. Siempre sacas un 1.",
    "Dados. Tíralos con /roll, {user}, que tu suerte en la vida real ya sabemos cómo va.",
    "Burunyaa~ un friki de los dados. Tu DM te odia en secreto, {user}, pero seguro que ya lo sabias.",
  ],
  book: [
    "Un libro. ¿Sabes leer, {user}? Nyaha~ me sorprendes.",
    "Libros detectados. Pásalo por /book-info, {user}, que seguro que no te lo has terminado.",
    "Burunyaa~ un libro, {user}. Ponlo de decoración, que es lo único que vas a hacer con él.",
  ],
  bed: [
    "Una cama. Son las tantas y sigues ahí, ¿verdad, {user}?",
    "Nyaha~ tu hábitat natural, {user}. Mira qué bien camuflado estás.",
    "Burunyaa~ una cama, {user}. Por desgracia, de uso personal para ti.",
  ],
  car: [
    "Un coche. ¿Es tuyo, {user}? Nyaha~ no, claro que no.",
    "Burunyaa~ bonito coche. Lástima que vayas en autobús, {user}.",
    "Coche detectado, {user}. Cuatro ruedas, más que neuronas tienes tú.",
  ],
  plant: [
    "Una planta. Cuídala mejor que a ti mismo, {user}, que tampoco es difícil.",
    "Nyaha~ una planta, {user}. Ella hace la fotosíntesis, tú solo consumes oxígeno.",
    "Burunyaa~ algo verde y vivo en tu casa, {user}. Me alegro de que no sea la comida de la nevera.",
  ],
  toilet: [
    "Un váter. ¿Por qué me enseñas esto, {user}? ¿POR QUÉ?",
    "Nyaha~ el trono de {user}. Por fin un sitio donde mandas.",
    "Burunyaa~ un inodoro. Que... ¿Que es esa mancha oscura? Olvidalo, no quiero saberlo.",
  ],
  anime: [
    "Detecto trazos 2D y cero vida social. Todo en orden, {user}.",
    "Un dibujito. Mis respetos, {user}, tienes el gusto exactamente donde esperaba.",
    "Nyaha~ anime. Claro que sí, {user}. Nunca cambies, sobre todo porque no puedes.",
  ],
};

export const VISION_UNKNOWN: readonly string[] = [
  "Eso no es nada reconocible, {user}. Como tu aportación al servidor.",
  "Burunyaa~ mi visión divina no alcanza a comprender esa imagen. Prueba con un gato.",
  "Nyaha~ he mirado eso fijamente y sigo sin saber qué es. Enséñame algo mejor, {user}.",
  "No tengo ni idea de qué es eso, {user}, y tampoco me pagan lo suficiente para averiguarlo.",
];

export const VISION_FALLBACK = "Ta muy oscuro por aqui asi que no veo nada. Prueba en un rato, plebeyo.";
