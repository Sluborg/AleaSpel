// Pet games, foods, and happy reaction data. Each pet has a hidden preference (-1, 0, +1) for
// every game and food, discovered by trying it. Adding a food or game = adding a row here.
// Cozy pillar: pets only ever play happy, gentle reactions.
export type GameKind =
  'ball' | 'tapfast' | 'pattern' | 'hold' | 'rub' | 'hide' | 'mouse' | 'frisbee' | 'bubbles';

export type PetReactionId = 'hop' | 'wiggle' | 'ear_twitch' | 'heart_pop';
export type PetCareAction = 'feed' | 'brush' | 'pet' | 'play';

export interface PetReactionStep {
  y?: number; // upward lift as a share of pet canvas height (positive = up)
  scaleX?: number;
  scaleY?: number;
  angle?: number; // body rock in degrees around the paws
  earTilt?: number; // -1..1 ear-perk pulse (nudges face & flashes ear-perk glints)
  duration: number; // ms
  ease?: string;
}

export interface PetReactionDef {
  id: PetReactionId;
  hearts: number; // number of soft floating hearts to pop during the reaction
  heartDelay?: number; // ms before popping hearts
  steps: PetReactionStep[];
}

// Gentle continuous breathing anchored at the paws so a pet never looks frozen.
export const PET_IDLE_BREATH = {
  scaleX: 0.988,
  scaleY: 1.028,
  duration: 1550,
  ease: 'Sine.easeInOut',
} as const;

export const PET_REACTIONS: Record<PetReactionId, PetReactionDef> = {
  hop: {
    id: 'hop',
    hearts: 1,
    heartDelay: 140,
    steps: [
      { scaleX: 1.08, scaleY: 0.9, angle: 0, y: 0, duration: 110, ease: 'Sine.easeOut' },
      { scaleX: 0.94, scaleY: 1.08, angle: -4, y: 0.14, duration: 190, ease: 'Quad.easeOut' },
      { scaleX: 1.07, scaleY: 0.92, angle: 0, y: 0, duration: 170, ease: 'Quad.easeIn' },
      { scaleX: 0.97, scaleY: 1.04, angle: 3, y: 0.06, duration: 130, ease: 'Quad.easeOut' },
      { scaleX: 1, scaleY: 1, angle: 0, y: 0, duration: 130, ease: 'Sine.easeOut' },
    ],
  },
  wiggle: {
    id: 'wiggle',
    hearts: 2,
    heartDelay: 120,
    steps: [
      { angle: -9, scaleX: 1.05, scaleY: 0.96, y: 0.02, duration: 105, ease: 'Sine.easeInOut' },
      { angle: 9, scaleX: 1.05, scaleY: 0.96, y: 0.03, duration: 110, ease: 'Sine.easeInOut' },
      { angle: -8, scaleX: 1.04, scaleY: 0.97, y: 0.02, duration: 105, ease: 'Sine.easeInOut' },
      { angle: 7, scaleX: 1.03, scaleY: 0.98, y: 0.01, duration: 105, ease: 'Sine.easeInOut' },
      { angle: -4, scaleX: 1.01, scaleY: 0.99, y: 0, duration: 95, ease: 'Sine.easeInOut' },
      { angle: 0, scaleX: 1, scaleY: 1, y: 0, duration: 100, ease: 'Sine.easeOut' },
    ],
  },
  ear_twitch: {
    id: 'ear_twitch',
    hearts: 1,
    heartDelay: 160,
    steps: [
      { scaleX: 0.97, scaleY: 1.05, angle: 5, earTilt: 1, duration: 85, ease: 'Quad.easeOut' },
      { scaleX: 1.02, scaleY: 0.98, angle: -2, earTilt: 0, duration: 80, ease: 'Sine.easeInOut' },
      { scaleX: 0.96, scaleY: 1.06, angle: -5, earTilt: -1, duration: 90, ease: 'Quad.easeOut' },
      { scaleX: 0.99, scaleY: 1.02, angle: 3, earTilt: 0, duration: 160, ease: 'Sine.easeInOut' },
      { scaleX: 1, scaleY: 1, angle: 0, earTilt: 0, duration: 130, ease: 'Sine.easeOut' },
    ],
  },
  heart_pop: {
    id: 'heart_pop',
    hearts: 3,
    heartDelay: 110,
    steps: [
      { scaleX: 1.08, scaleY: 0.91, angle: -3, y: 0, duration: 140, ease: 'Sine.easeOut' },
      { scaleX: 0.95, scaleY: 1.07, angle: 3, y: 0.07, duration: 200, ease: 'Back.easeOut' },
      { scaleX: 1, scaleY: 1, angle: 0, y: 0, duration: 180, ease: 'Sine.easeOut' },
    ],
  },
};

// Maps every care action (Mata, Borsta, Klappa, Leka) to a happy reaction.
export const PET_CARE_REACTIONS: Record<PetCareAction, PetReactionId> = {
  feed: 'hop',
  brush: 'ear_twitch',
  pet: 'heart_pop',
  play: 'wiggle',
};

export interface PetGame {
  id: string;
  name: string; // Swedish
  icon: string;
  kind: GameKind;
  reaction: PetReactionId;
  art?: string; // icon manifest id, default icon_pet_<id>
}

export const PET_GAMES: PetGame[] = [
  { id: 'ball', name: 'Boll', icon: '⚽', kind: 'ball', reaction: 'wiggle' },
  { id: 'jump', name: 'Hopplek', icon: '🐾', kind: 'tapfast', reaction: 'hop' },
  { id: 'trick', name: 'Trick', icon: '🌀', kind: 'pattern', reaction: 'hop' },
  { id: 'balance', name: 'Balans', icon: '🪵', kind: 'hold', reaction: 'ear_twitch' },
  {
    id: 'belly',
    name: 'Magkli',
    icon: '🤲',
    kind: 'rub',
    reaction: 'wiggle',
    art: 'icon_pet_bellyrub',
  },
  { id: 'hide', name: 'Kurragömma', icon: '📦', kind: 'hide', reaction: 'ear_twitch' },
  { id: 'mouse', name: 'Fånga musen', icon: '🐭', kind: 'mouse', reaction: 'hop' },
  { id: 'frisbee', name: 'Frisbee', icon: '🥏', kind: 'frisbee', reaction: 'wiggle' },
  { id: 'bubbles', name: 'Bubblor', icon: '🫧', kind: 'bubbles', reaction: 'heart_pop' },
];

export interface PetFood {
  id: string;
  name: string; // Swedish
  icon: string;
  favouriteOf: string[]; // species ids that always love it
}

export const PET_FOODS: PetFood[] = [
  { id: 'fish', name: 'Fisk', icon: '🐟', favouriteOf: ['cat', 'roundcat'] },
  { id: 'bone', name: 'Ben', icon: '🦴', favouriteOf: ['dog'] },
  { id: 'carrot', name: 'Morot', icon: '🥕', favouriteOf: ['rabbit', 'guinea', 'capybara'] },
  { id: 'apple', name: 'Äpple', icon: '🍎', favouriteOf: ['pony', 'llama'] },
  { id: 'seeds', name: 'Frön', icon: '🌻', favouriteOf: ['hamster'] },
  { id: 'cheese', name: 'Ost', icon: '🧀', favouriteOf: [] },
  { id: 'berries', name: 'Bär', icon: '🍓', favouriteOf: ['reindeer'] },
  { id: 'cookie', name: 'Kaka', icon: '🍪', favouriteOf: [] },
];

export function petReactionById(id: PetReactionId): PetReactionDef {
  return PET_REACTIONS[id];
}

export function reactionForCare(action: PetCareAction): PetReactionId {
  return PET_CARE_REACTIONS[action];
}

export function reactionForGame(gameId: string): PetReactionId {
  return PET_GAMES.find((g) => g.id === gameId)?.reaction ?? PET_CARE_REACTIONS.play;
}

export function activityName(id: string): string {
  return (PET_GAMES.find((g) => g.id === id) ?? PET_FOODS.find((f) => f.id === id))?.name ?? id;
}
