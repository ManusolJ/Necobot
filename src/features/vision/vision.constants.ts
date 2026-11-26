import type { LabelGroup } from "@infrastructure/ai/label-group.type.js";

import type { VisionTag } from "./vision-tag.type.js";

export const VISION_IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export const VISION_DOWNLOAD_TIMEOUT_MS = 10_000;

export const VISION_IMAGE_MIME_TYPES: readonly string[] = ["image/png", "image/jpeg", "image/webp"];

/**
 * Prompts read like the alt text CLIP was trained on: "a photo of ...". Each one names the object in a setting
 * people actually photograph it in, and stays clear of other tags.
 * A tag's prompts are averaged into one vector, so a tag can have as many prompts as it needs without scoring higher.
 * minConfidence starts at 0.5 everywhere.
 */
export const VISION_TAGS: readonly VisionTag[] = [
  {
    id: "cat",
    prompts: [
      "a photo of a cat",
      "a photo of a kitten",
      "a close-up photo of a cat",
      "a low resolution photo of a cat",
    ],
    minConfidence: 0.5,
  },
  {
    id: "dog",
    prompts: ["a photo of a dog", "a photo of a puppy", "a close-up photo of a dog", "a low resolution photo of a dog"],
    minConfidence: 0.5,
  },
  {
    id: "fish",
    prompts: [
      "a photo of a fish",
      "a close-up photo of a fish",
      "a photo of a fish in an aquarium",
      "a photo of a freshly caught fish",
    ],
    minConfidence: 0.5,
  },
  {
    id: "bird",
    prompts: ["a photo of a bird", "a photo of a pigeon", "a photo of a parrot", "a close-up photo of a bird"],
    minConfidence: 0.5,
  },
  {
    id: "snake",
    prompts: [
      "a photo of a snake",
      "a photo of a coiled snake",
      "a close-up photo of a snake",
      "a photo of a pet snake in a terrarium",
    ],
    minConfidence: 0.5,
  },
  {
    id: "pizza",
    prompts: [
      "a photo of a pizza",
      "a photo of a slice of pizza",
      "a close-up photo of a pizza",
      "a photo of a pizza in a delivery box",
    ],
    minConfidence: 0.5,
  },
  {
    id: "cheese",
    prompts: [
      "a photo of a cheese board",
      "a photo of slices of cheese",
      "a photo of a block of cheese",
      "a photo of a wheel of cheese",
    ],
    minConfidence: 0.5,
  },
  {
    id: "banana",
    prompts: [
      "a photo of a banana",
      "a photo of a peeled banana",
      "a photo of a bunch of bananas",
      "a close-up photo of a banana",
    ],
    minConfidence: 0.5,
  },
  {
    id: "chili_pepper",
    prompts: [
      "a photo of a chili pepper",
      "a photo of jalapeno peppers",
      "a photo of red chili peppers",
      "a close-up photo of a hot pepper",
    ],
    minConfidence: 0.5,
  },
  {
    id: "milk",
    prompts: [
      "a photo of a glass of milk",
      "a photo of a carton of milk",
      "a photo of a bottle of milk",
      "a photo of milk being poured",
    ],
    minConfidence: 0.5,
  },
  {
    id: "energy_drink",
    prompts: [
      "a photo of Monster Energy drink",
      "a photo of a Monster Energy can",
      "a close-up photo of a Monster Energy can",
    ],
    minConfidence: 0.5,
  },
  {
    id: "necoarc",
    prompts: [
      "Neco-Arc from Melty Blood",
      "a drawing of Neco-Arc, the chibi cat girl",
      "a chibi cat girl with a huge head, cat ears and a cat mouth",
      "a meme of a chibi cat girl with a smug face",
    ],
    minConfidence: 0.5,
  },
  {
    id: "truck",
    prompts: [
      "a photo of a truck",
      "a photo of a semi-trailer truck",
      "a photo of a delivery truck",
      "a photo of a large truck on the road",
    ],
    minConfidence: 0.5,
  },
  {
    id: "dice",
    prompts: [
      "a photo of dice",
      "a photo of a pair of dice",
      "a close-up photo of a die",
      "a photo of polyhedral dice for tabletop games",
    ],
    minConfidence: 0.5,
  },
  {
    id: "book",
    prompts: ["a photo of a book", "a photo of an open book", "a photo of a stack of books", "a photo of a bookshelf"],
    minConfidence: 0.5,
  },
  {
    id: "bed",
    prompts: [
      "a photo of a bed",
      "a photo of an unmade bed",
      "a photo of a bedroom with a bed",
      "a photo of a bed with pillows and blankets",
    ],
    minConfidence: 0.5,
  },
  {
    id: "car",
    prompts: [
      "a photo of a car",
      "a photo of a sports car",
      "a close-up photo of a car",
      "a photo of a car parked on the street",
    ],
    minConfidence: 0.5,
  },
  {
    id: "plant",
    prompts: [
      "a photo of a plant",
      "a photo of a houseplant",
      "a photo of a potted plant",
      "a photo of a bouquet of flowers",
    ],
    minConfidence: 0.5,
  },
  {
    id: "toilet",
    prompts: [
      "a photo of a toilet",
      "a photo of a public restroom",
      "a photo of a bathroom with a toilet",
      "a close-up photo of a toilet bowl",
    ],
    minConfidence: 0.5,
  },
  {
    id: "anime",
    prompts: [
      "an anime drawing of a cat girl",
      "an anime drawing of a character",
      "an anime character with cat ears",
      "a digital illustration of an anime girl",
    ],
    minConfidence: 0.5,
  },
];

/**
 * Labels that belong to no tag. They take score away from the tags, so unrelated images come out as unknown.
 * The near misses (lizard, bus, soda can...) catch things that look like a tag but are not one.
 */
export const VISION_DISTRACTOR_PROMPTS: readonly string[] = [
  "a photo of a person",
  "a selfie of a person",
  "a photo of an object",
  "a photo of a landscape",
  "a photo of a lizard",
  "a photo of a rodent",
  "a photo of a plate of food",
  "a photo of a dessert",
  "a photo of a can of soda",
  "a photo of a cup of coffee",
  "a photo of a motorcycle",
  "a photo of a bus",
  "a photo of a room",
  "a meme with text on it",
  "a screenshot of a website",
  "a screenshot of a video game",
  "a screenshot of a chat conversation",
];

/** What the classifier scores an image against: one group per tag (labelled with its id) and one per distractor. */
export const VISION_LABEL_GROUPS: readonly LabelGroup[] = [
  ...VISION_TAGS.map((tag) => ({ label: tag.id, prompts: tag.prompts })),
  ...VISION_DISTRACTOR_PROMPTS.map((prompt) => ({ label: prompt, prompts: [prompt] })),
];
