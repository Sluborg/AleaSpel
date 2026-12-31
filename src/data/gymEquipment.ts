// One colour for a whole picture: how much of red, green and blue its light becomes, and how much
// of its own colours it keeps (0 to 1).
export interface Tone {
  rgb: [number, number, number];
  keep: number;
  light?: [number, number, number]; // how bright red, green and blue count; more red = red things paler
}

// Apparatus in Mitt gym. Each row is placeable like furniture and starts a minigame when tapped.
// Adding equipment = a row (graphics are placeholder shapes until art arrives).
export interface EquipmentDef {
  id: string;
  name: string;
  minigame?: string; // minigame id from minigames.ts; without one it only stands there
  width: number;
  height: number;
  color: number;
  defaultX: number;
  defaultY: number;
  price?: number; // medals; no price = free from the start
  release?: string; // YYYY-MM-DD: not in Butiken before (Veckans nyheter, shop.ts)
  flat?: boolean; // lies on the floor: always behind standing apparatus
  hangs?: boolean; // on the wall (with flat)
  art?: string; // manifest id when it is not equip_<id without eq_>
  hue?: number | Tone; // colour variant of the art: hue shift in degrees, or all in one colour
}

export function equipmentArtId(def: EquipmentDef): string {
  return def.art ?? `equip_${def.id.replace(/^eq_/, '')}`;
}

// Where the apparatus touches the floor, for art seen a little from the side: one shadow under each
// foot. Middle of the foot (x, y) and width of its shadow, as shares of the picture.
export const ART_FEET: Record<string, [number, number, number][]> = {
  equip_beam: [
    [0.17, 0.75, 0.34],
    [0.87, 0.635, 0.32],
  ],
  equip_bars: [
    [0.21, 0.79, 0.42],
    [0.83, 0.83, 0.4],
  ],
  equip_vault: [
    [0.62, 0.72, 0.7],
    [0.42, 0.93, 0.76],
  ],
};

export const GYM_EQUIPMENT: EquipmentDef[] = [
  {
    id: 'eq_trampoline',
    name: 'Studsmatta',
    minigame: 'trampoline',
    width: 260,
    height: 110,
    color: 0x2b6cb0,
    defaultX: 240,
    defaultY: 1090,
  },
  {
    id: 'eq_beam',
    name: 'Bom',
    minigame: 'beam',
    width: 440,
    height: 96,
    color: 0xd9b48c,
    defaultX: 620,
    defaultY: 860,
  },
  {
    id: 'eq_bars',
    name: 'Barr',
    minigame: 'bars',
    width: 360,
    height: 300,
    color: 0x7a7a85,
    defaultX: 190,
    defaultY: 740,
  },
  {
    id: 'eq_vault',
    name: 'Hopp',
    minigame: 'vault',
    width: 240,
    height: 144,
    color: 0x5aa9ff,
    defaultX: 640,
    defaultY: 1180,
  },
  {
    id: 'eq_mat',
    name: 'Fristående',
    minigame: 'floor',
    width: 330,
    height: 114,
    color: 0x4f8fd0,
    defaultX: 300,
    defaultY: 1330,
    flat: true,
  },
  // Butiken (Gym tab): extra apparatus and mats, bought once with medals.
  {
    id: 'eq_mat_pink',
    name: 'Rosa matta',
    minigame: 'floor',
    width: 330,
    height: 114,
    color: 0xff9ad0,
    defaultX: 1200,
    defaultY: 1290,
    price: 3,
    flat: true,
    art: 'equip_mat',
    hue: 100,
  },
  {
    id: 'eq_mat_lilac',
    name: 'Lila matta',
    minigame: 'floor',
    width: 330,
    height: 114,
    color: 0xc9a2ff,
    defaultX: 1560,
    defaultY: 1240,
    price: 3,
    flat: true,
    art: 'equip_mat',
    hue: 45,
  },
  {
    id: 'eq_minitramp',
    name: 'Minitramp',
    minigame: 'trampoline',
    width: 170,
    height: 80,
    color: 0xff6fae,
    defaultX: 1250,
    defaultY: 1030,
    price: 6,
    art: 'equip_trampoline',
    hue: -45,
  },
  {
    id: 'eq_beam_low',
    name: 'Mintbom',
    minigame: 'beam',
    width: 340,
    height: 84,
    color: 0xffe4b5,
    defaultX: 1500,
    defaultY: 840,
    price: 5,
    art: 'equip_beam',
    hue: { rgb: [0.8, 1.3, 1.12], keep: 0 },
  },
  {
    id: 'eq_vault_gold',
    name: 'Guldbock',
    minigame: 'vault',
    width: 240,
    height: 144,
    color: 0xffd84d,
    defaultX: 1880,
    defaultY: 980,
    price: 9,
    art: 'equip_vault',
    hue: { rgb: [1.3, 1.1, 0.5], keep: 0.2 },
  },
  // Things that belong in a gym (T-542): nothing to play on them, she builds her own hall.
  {
    id: 'eq_foampit',
    name: 'Skumgrop',
    width: 330,
    height: 330,
    color: 0xffd1e8,
    defaultX: 960,
    defaultY: 1110,
    price: 9,
    release: '2026-12-31',
  },
  {
    id: 'eq_ball',
    name: 'Pilatesboll',
    width: 170,
    height: 170,
    color: 0xffd1e8,
    defaultX: 930,
    defaultY: 1340,
    price: 4,
    release: '2026-12-31',
  },
  {
    id: 'eq_mushroom',
    name: 'Svampen',
    width: 210,
    height: 210,
    color: 0xffd1e8,
    defaultX: 1600,
    defaultY: 1075,
    price: 7,
    release: '2027-01-25',
  },
  {
    id: 'eq_banner',
    name: 'Vimplar',
    width: 420,
    height: 420,
    color: 0xffd1e8,
    defaultX: 1000,
    defaultY: 540,
    price: 5,
    release: '2027-02-01',
    hangs: true,
    flat: true,
  },
  {
    id: 'eq_podium',
    name: 'Prispall',
    width: 330,
    height: 330,
    color: 0xffd1e8,
    defaultX: 1880,
    defaultY: 770,
    price: 8,
    release: '2027-02-01',
  },
  {
    id: 'eq_bench',
    name: 'Bänk',
    width: 300,
    height: 300,
    color: 0xffd1e8,
    defaultX: 1000,
    defaultY: 840,
    price: 5,
    release: '2027-02-08',
  },
  {
    id: 'eq_wedge',
    name: 'Kilmatta',
    width: 330,
    height: 330,
    color: 0xffd1e8,
    defaultX: 1900,
    defaultY: 1300,
    price: 5,
    release: '2027-02-15',
  },
  {
    id: 'eq_chalk',
    name: 'Kritskål',
    width: 140,
    height: 140,
    color: 0xffd1e8,
    defaultX: 1230,
    defaultY: 830,
    price: 4,
    release: '2027-02-22',
  },
];
