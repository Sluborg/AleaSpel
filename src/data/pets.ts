// Pet species and colours. Adding a species = a row here (shape parameters for the placeholder SVG).
export type EarType = 'cat' | 'dog' | 'rabbit' | 'round' | 'pony';
export type TailType = 'cat' | 'dog' | 'puff' | 'none' | 'pony';

export interface PetSpecies {
  id: string;
  name: string; // Swedish
  names: string[]; // suggested, the first that no other pet has
  ears: EarType;
  tail: TailType;
  headR: number; // head radius in the 400x400 SVG
  bodyW: number; // body half-width
  bodyH: number; // body half-height
  snout: boolean;
  pose: 'sit' | 'stand';
  roomSize: number; // drawn size in rooms, as a share of the gymnast's height
  color?: number; // the fur it has in the list; default the next one of PET_COLORS
  artDown?: number; // how much lower than the others it stands in its pictures, room for tall ears
}

export const PET_SPECIES: PetSpecies[] = [
  {
    id: 'cat',
    name: 'Katt',
    names: ['Misse', 'Smulan', 'Tusse', 'Sixten', 'Lova', 'Tiger'],
    ears: 'cat',
    tail: 'cat',
    headR: 88,
    bodyW: 92,
    bodyH: 70,
    snout: false,
    pose: 'sit',
    roomSize: 0.36,
  },
  {
    id: 'dog',
    name: 'Hund',
    names: ['Bella', 'Ludde', 'Molly', 'Zorro', 'Vilda', 'Charlie'],
    ears: 'dog',
    tail: 'dog',
    headR: 90,
    bodyW: 100,
    bodyH: 72,
    snout: true,
    pose: 'sit',
    roomSize: 0.42,
  },
  {
    id: 'rabbit',
    name: 'Kanin',
    names: ['Stampe', 'Skutt', 'Majken', 'Klöver', 'Snövit', 'Hoppsan'],
    ears: 'rabbit',
    tail: 'puff',
    headR: 80,
    bodyW: 90,
    bodyH: 74,
    snout: false,
    pose: 'sit',
    roomSize: 0.36,
  },
  {
    id: 'guinea',
    name: 'Marsvin',
    names: ['Nöff', 'Pudding', 'Kaka', 'Bullen', 'Rosa', 'Sigge'],
    ears: 'round',
    tail: 'none',
    headR: 84,
    bodyW: 118,
    bodyH: 70,
    snout: false,
    pose: 'sit',
    roomSize: 0.3,
  },
  {
    id: 'hamster',
    name: 'Hamster',
    names: ['Pippi', 'Nöten', 'Kotte', 'Pyret', 'Knyttet', 'Popcorn'],
    ears: 'round',
    tail: 'none',
    headR: 96,
    bodyW: 96,
    bodyH: 80,
    snout: false,
    pose: 'sit',
    roomSize: 0.24,
  },
  {
    id: 'pony',
    name: 'Ponny',
    names: ['Stjärna', 'Blixten', 'Måne', 'Prinsen', 'Saga', 'Silver'],
    ears: 'pony',
    tail: 'pony',
    headR: 84,
    bodyW: 120,
    bodyH: 76,
    snout: true,
    pose: 'stand',
    roomSize: 0.75,
    artDown: 24,
  },
  {
    id: 'reindeer',
    name: 'Renkalv',
    color: 0xa86b3c,
    names: ['Rudolf', 'Snöflinga', 'Lingon', 'Frost', 'Mossa', 'Kotten'],
    ears: 'round',
    tail: 'puff',
    headR: 84,
    bodyW: 84,
    bodyH: 72,
    snout: true,
    pose: 'stand',
    roomSize: 0.62,
  },
  {
    id: 'capybara',
    name: 'Kapybara',
    color: 0xa86b3c,
    names: ['Kapy', 'Mochi', 'Bulan', 'Plask', 'Kokos', 'Lugna'],
    ears: 'round',
    tail: 'none',
    headR: 92,
    bodyW: 112,
    bodyH: 80,
    snout: true,
    pose: 'sit',
    roomSize: 0.44,
  },
  {
    id: 'roundcat',
    name: 'Myskatt',
    color: 0x9aa0a6,
    names: ['Bulle', 'Mysan', 'Pluffis', 'Dumle', 'Fluffan', 'Semlan'],
    ears: 'cat',
    tail: 'cat',
    headR: 98,
    bodyW: 110,
    bodyH: 74,
    snout: false,
    pose: 'sit',
    roomSize: 0.4,
  },
  {
    id: 'llama',
    name: 'Lama',
    color: 0xfdf6ec,
    names: ['Lollo', 'Ullis', 'Tofsen', 'Karamell', 'Moln', 'Dolly'],
    ears: 'rabbit',
    tail: 'puff',
    headR: 76,
    bodyW: 96,
    bodyH: 78,
    snout: true,
    pose: 'stand',
    roomSize: 0.72,
  },
];

export const PET_COLORS: number[] = [
  0xfdf6ec, 0xf3d9a4, 0xf2a65a, 0xa86b3c, 0x9aa0a6, 0x4a4a55, 0xf7b8d0, 0xc9b6f2,
];

export function petSpecies(id: string): PetSpecies {
  return PET_SPECIES.find((s) => s.id === id) ?? PET_SPECIES[0];
}

// The patterns are brown. On fur as dark as they are they show in this light colour instead.
export const LIGHT_PATTERN: Record<number, number> = { 0xa86b3c: 0xf7dfb8, 0x4a4a55: 0xd8d8e4 };

// An absent choice is the original v15 appearance.
export const PET_PATTERNS = [
  { id: 'spots', name: 'Fläckar' },
  { id: 'stripes', name: 'Ränder' },
  { id: 'tabby', name: 'Tigrerad' },
] as const;
export const PET_ACCESSORIES = [
  { id: 'bow', name: 'Rosett' },
  { id: 'collar', name: 'Halsband' },
  { id: 'blanket', name: 'Mantel' },
] as const;

export interface PetLook {
  pattern?: string;
  accessory?: string;
}

// Coordinates in a 256-square view of the registered art. Face and chest
// centres differ on the turned pony. Place the bow beside the ear.
export interface PetFit {
  forehead: [number, number];
  neck: [number, number, number];
  bow: [number, number];
  mouth: readonly [number, number]; // between the lips
}
export const PET_FITS: Record<string, PetFit> = {
  cat: { forehead: [133, 35], neck: [133, 137, 45], bow: [83, 46], mouth: [132, 120] },
  dog: { forehead: [137, 21], neck: [135, 119, 46], bow: [83, 37], mouth: [138, 102] },
  rabbit: { forehead: [128, 59], neck: [128, 149, 39], bow: [98, 53], mouth: [128, 139] },
  guinea: { forehead: [128, 26], neck: [128, 151, 73], bow: [75, 56], mouth: [128, 130] },
  hamster: { forehead: [131, 38], neck: [131, 149, 67], bow: [80, 51], mouth: [131, 123] },
  pony: { forehead: [111, 30], neck: [113, 113, 30], bow: [76, 40], mouth: [112, 103] },
  reindeer: { forehead: [129, 58], neck: [129, 134, 29], bow: [97, 60], mouth: [129, 121] },
  capybara: { forehead: [128, 52], neck: [128, 146, 55], bow: [80, 45], mouth: [129, 124] },
  roundcat: { forehead: [148, 55], neck: [148, 152, 62], bow: [95, 50], mouth: [148, 126] },
  llama: { forehead: [131, 52], neck: [130, 115, 27], bow: [107, 30], mouth: [131, 99] },
};
