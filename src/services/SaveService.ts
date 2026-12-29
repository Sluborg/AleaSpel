import type { Strands } from '../data/hair';
import { FURNITURE, isStarter } from '../data/furniture';
import { rollTraits } from './PetCare';

// Versioned save data in localStorage.
// To change the schema: bump SAVE_VERSION, update SaveData, add a migration from the previous version.

export const SAVE_VERSION = 16;
const STORAGE_KEY = 'aleaspel.save';
// The last save this version could not use as it was: before a migration, from a newer version
// (after a rollback) or unreadable. One copy per version, never deleted by the game.
const BACKUP_KEY = 'aleaspel.save.backup';
const COPIES = 5; // of games that another one from the cloud took the place of

export interface Position {
  x: number;
  y: number;
}

// One piece of furniture the team owns. Several of the same kind are allowed. Stored pieces wait
// in the room's Förråd (inventory); `z` is a manual layer set with the layer buttons (cleared when
// the piece is dragged, so it sorts by where it stands again).
export interface FurnitureItem {
  uid: string;
  def: string; // furniture id in data/furniture.ts, or a house part in data/exterior.ts
  x: number;
  y: number;
  z?: number;
  stored?: boolean;
}

export interface Trophy {
  place: 1 | 2 | 3;
  date: string; // YYYY-MM-DD
}

// Today's date in the player's own calendar (not UTC), as YYYY-MM-DD.
export function localDate(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function newUid(): string {
  return `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

// The free furniture every save starts with, placed at its default spot.
function starterFurniture(extra: string[] = [], placed: Record<string, Position> = {}) {
  return FURNITURE.filter((f) => isStarter(f) || extra.includes(f.id)).map((f): FurnitureItem => ({
    uid: newUid(),
    def: f.id,
    x: placed[f.id]?.x ?? f.defaultX,
    y: placed[f.id]?.y ?? f.defaultY,
  }));
}

// One worn item per wardrobe layer. tint is a 0xRRGGBB colour for tintable items.
export interface WornItem {
  item: string;
  tint?: number;
  strands?: Strands; // of a hairstyle, filled in by `outfitFor`; saved on the gymnast, per style
  amount?: number; // 0-1 strength (make-up from Sminkbordet); missing = full. Optional, old saves keep working.
}

export interface Gymnast {
  id: string;
  name: string;
  outfit: Record<string, WornItem>; // key = wardrobe layer id; face and hair are shared here
  looks?: Record<string, Record<string, WornItem>>; // occasion id -> clothes per layer
  bests: Record<string, number>; // minigame id -> best score (stars)
  strands?: Record<string, Strands>; // hairstyle id -> coloured strands. Optional, old saves keep working.
  levels?: Record<string, number>; // minigame id -> difficulty level 1-5 (services/Difficulty.ts)
}

export interface PetNeeds {
  food: number; // 0-100
  clean: number;
  fun: number;
}

// Pets belong to the team (not to a gymnast).
export interface Pet {
  id: string;
  name: string;
  species: string;
  color: number;
  needs: PetNeeds;
  updatedAt: number; // ms timestamp of the last needs update
  traits: Record<string, number>; // secret personality: game/food id -> -1, 0 or 1
  known: string[]; // traits the player has discovered
  pattern?: string; // fur pattern id in data/pets.ts; absent = plain (T-503)
  accessory?: string; // accessory id in data/pets.ts; absent = nothing worn (T-503)
}

export interface SaveData {
  hunt?: { day: string; mask: number };
  skyBest?: number;
  version: number;
  furniture: FurnitureItem[]; // every piece in Mina hus and Klubbstugan, placed or stored
  gymnasts: Gymnast[];
  pets: Pet[];
  medals: number; // currency won in Tävlingar, spent in Butiken
  owned: string[]; // clothes ids bought in Butiken (furniture is counted in `furniture`)
  activeGymnastId: string; // the gymnast shown in Laget and used in Tävlingar
  gym: {
    equipment: Record<string, Position>; // placed apparatus in Mitt gym
  };
  clubhouse: {
    pets: Record<string, Position>; // pet or gymnast id -> where it sits in Lagrum; 'home': she in Mitt rum
  };
  team: {
    days: number; // Tävlingsdag competitions completed
    wins: number; // first places
    podiums: number; // top three places
    trophies: Trophy[]; // one cup per top-three place, shown in Klubbstugan's Prisskåp
  };
  gifts: {
    claimed: string; // the day (YYYY-MM-DD) of the last opened Daglig present; '' = none yet
  };
}

// How a new gymnast looks, in turn, so a team is not the same girl eight times. The first one has the
// hair painted on the master.
const NEW_LOOKS: { leotard: number; hair?: WornItem }[] = [
  { leotard: 0xff56aa },
  { leotard: 0x3fd0c9, hair: { item: 'hair_long', tint: 0xe8b874 } },
  { leotard: 0x8f7bff, hair: { item: 'hair_curly', tint: 0x453c4a } },
  { leotard: 0xff8a3d, hair: { item: 'hair_braids', tint: 0xe0663c } },
  { leotard: 0x5aa9ff, hair: { item: 'hair_bob', tint: 0x6b4238 } },
  { leotard: 0xffd84d, hair: { item: 'hair_ponytail', tint: 0xffd98f } },
  { leotard: 0x7ed957, hair: { item: 'hair_wavy', tint: 0x8f5140 } },
  { leotard: 0xc77dff, hair: { item: 'hair_pigtails', tint: 0xd0905e } },
];

export function createGymnast(index: number): Gymnast {
  const { leotard, hair } = NEW_LOOKS[(index - 1) % NEW_LOOKS.length];
  return {
    id: `g${index}`,
    name: `Gymnast ${index}`,
    outfit: {
      onepiece: { item: 'leotard_basic', tint: leotard },
      ...(hair && { hair_front: { ...hair } }),
    },
    looks: {},
    bests: {},
    levels: {},
  };
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;

// MIGRATIONS[n] upgrades a save from version n to n + 1.
const MIGRATIONS: Record<number, Migration> = {
  1: (data) => ({ ...data, version: 2, gymnasts: [createGymnast(1)] }),
  2: (data) => ({ ...data, version: 3, pets: [] }),
  3: (data) => ({
    ...data,
    version: 4,
    pets: ((data.pets as Pet[]) ?? []).map((p) => ({
      ...p,
      traits: rollTraits(p.species),
      known: [],
    })),
  }),
  4: (data) => ({
    ...data,
    version: 5,
    medals: 0,
    gymnasts: ((data.gymnasts as Gymnast[]) ?? []).map((g) => ({ ...g, bests: {} })),
  }),
  5: (data) => ({ ...data, version: 6, owned: [] }),
  6: (data) => ({
    ...data,
    version: 7,
    activeGymnastId: ((data.gymnasts as Gymnast[]) ?? [])[0]?.id ?? 'g1',
  }),
  7: (data) => ({ ...data, version: 8, gym: { equipment: {} } }),
  8: (data) => ({ ...data, version: 9, clubhouse: { furniture: {}, pets: {} } }),
  9: (data) => ({ ...data, version: 10, team: { days: 0, wins: 0, podiums: 0 } }),
  // Looks per occasion: the clothes worn so far become the Vardag look.
  10: (data) => ({
    ...data,
    version: 11,
    gymnasts: ((data.gymnasts as Gymnast[]) ?? []).map((g) => ({
      ...g,
      looks: {
        vardag: Object.fromEntries(
          Object.entries(g.outfit ?? {}).filter(
            ([l]) => !['body', 'eyes', 'brows', 'mouth', 'hair_back', 'hair_front'].includes(l),
          ),
        ),
      },
    })),
  }),
  // Furniture becomes a list of pieces (buy several, keep some in the Förråd).
  11: (data) => {
    const owned = (data.owned as string[]) ?? [];
    const home = (data.home as { furniture?: Record<string, Position> })?.furniture ?? {};
    const club = (data.clubhouse as { furniture?: Record<string, Position> })?.furniture ?? {};
    const pets = (data.clubhouse as { pets?: Record<string, Position> })?.pets ?? {};
    const rest = { ...data };
    delete rest.home;
    return {
      ...rest,
      version: 12,
      furniture: starterFurniture(owned, { ...home, ...club }),
      owned: owned.filter((id) => !FURNITURE.some((f) => f.id === id)),
      clubhouse: { pets },
    };
  },
  // Difficulty levels per gymnast and game; everyone starts at level 1.
  12: (data) => ({
    ...data,
    version: 13,
    gymnasts: ((data.gymnasts as Gymnast[]) ?? []).map((g) => ({ ...g, levels: {} })),
  }),
  // Trophies: earlier wins become gold cups, other top-three places silver (the exact place
  // was not saved before v14).
  13: (data) => {
    const team = (data.team as { days: number; wins: number; podiums: number }) ?? {
      days: 0,
      wins: 0,
      podiums: 0,
    };
    const today = localDate();
    const trophies: Trophy[] = [
      ...Array.from({ length: team.wins }, (): Trophy => ({ place: 1, date: today })),
      ...Array.from({ length: Math.max(0, team.podiums - team.wins) }, (): Trophy => ({
        place: 2,
        date: today,
      })),
    ];
    return { ...data, version: 14, team: { ...team, trophies } };
  },
  // Daglig present: no gift opened yet, so a welcome gift waits.
  14: (data) => ({ ...data, version: 15, gifts: { claimed: '' } }),
  // Pets may have a pattern and an accessory. Both are optional, so existing pets stay as they are.
  15: (data) => ({ ...data, version: 16 }),
};

function createDefault(): SaveData {
  return {
    version: SAVE_VERSION,
    furniture: starterFurniture(),
    gymnasts: [createGymnast(1)],
    pets: [],
    medals: 0,
    owned: [],
    activeGymnastId: 'g1',
    gym: { equipment: {} },
    clubhouse: { pets: {} },
    team: { days: 0, wins: 0, podiums: 0, trophies: [] },
    gifts: { claimed: '' },
  };
}

function migrate(raw: Record<string, unknown>): SaveData {
  let data = raw;
  let version = typeof data.version === 'number' ? data.version : 0;
  while (version < SAVE_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) {
      console.warn(`SaveService: no migration from v${version}, resetting save`);
      return createDefault();
    }
    data = step(data);
    version = data.version as number;
  }
  return data as unknown as SaveData;
}

class SaveServiceImpl {
  private data: SaveData;
  private guest?: SaveData;
  private listeners: (() => void)[] = [];

  constructor() {
    this.data = this.load();
  }

  // The save that is on the screen: her own, or a friend's while she visits.
  get(): Readonly<SaveData> {
    return this.guest ?? this.data;
  }

  own(): Readonly<SaveData> {
    return this.data;
  }

  // A friend's save for the rooms to show (services/Guest.ts); nothing done there is kept. Without one
  // she is home again. BaseScene ends the visit when she goes anywhere but the friend's rooms.
  visit(guest?: SaveData, host = ''): void {
    this.guest = guest;
    this.host = host;
  }
  host = ''; // whose rooms she is in
  get visiting(): boolean {
    return !!this.guest;
  }

  // After every change of her own save.
  onChange(run: () => void): void {
    this.listeners.push(run);
  }

  update(mutator: (data: SaveData) => void): void {
    if (this.guest) return mutator(this.guest);
    mutator(this.data);
    this.persist();
    for (const run of this.listeners) run();
  }

  // The active gymnast, falling back to the first one.
  activeGymnast(): Gymnast {
    const { gymnasts, activeGymnastId } = this.get();
    return gymnasts.find((g) => g.id === activeGymnastId) ?? gymnasts[0];
  }

  reset(): void {
    this.data = createDefault();
    this.persist();
  }

  // Another save instead of hers, from the cloud. Hers is kept first, as a copy with the time in its
  // name. Returns what stopped it, and then nothing has changed.
  replace(save: object): 'newer' | 'broken' | 'room' | undefined {
    const version = Number((save as { version?: unknown }).version);
    if (version > SAVE_VERSION) return 'newer';
    try {
      if (version !== SAVE_VERSION && !MIGRATIONS[version]) return 'broken';
      migrate(structuredClone(save) as Record<string, unknown>);
    } catch {
      return 'broken';
    }
    const copy = `before-cloud.${new Date().toISOString()}`;
    if (!this.backup(copy, JSON.stringify(this.data))) return 'room';
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      localStorage.removeItem(`${BACKUP_KEY}.${copy}`);
      return 'room';
    }
    this.data = this.load();
    const copies = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '')
      .filter((key) => key.startsWith(`${BACKUP_KEY}.before-cloud.`))
      .sort();
    for (const key of copies.slice(0, -COPIES)) localStorage.removeItem(key);
    return undefined;
  }

  private load(): SaveData {
    try {
      const json = localStorage.getItem(STORAGE_KEY);
      if (!json) return createDefault();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(json) as Record<string, unknown>;
      } catch (err) {
        this.backup('unreadable', json);
        throw err;
      }
      const version = typeof parsed.version === 'number' ? parsed.version : 0;
      if (version === SAVE_VERSION) return parsed as unknown as SaveData;
      this.backup(`v${version}`, json);
      if (version > SAVE_VERSION) return this.fromNewer(version);
      return migrate(parsed);
    } catch (err) {
      console.warn('SaveService: could not read save', err);
      return createDefault();
    }
  }

  private backup(name: string, json: string): boolean {
    try {
      localStorage.setItem(`${BACKUP_KEY}.${name}`, json);
      return true;
    } catch (err) {
      console.warn('SaveService: could not back up save', err);
      return false;
    }
  }

  // The game was rolled back to an older version: go back to the newest copy it can read, taken
  // when that save was upgraded, instead of starting over.
  private fromNewer(version: number): SaveData {
    for (let v = SAVE_VERSION; v > 0; v--) {
      const json = localStorage.getItem(`${BACKUP_KEY}.v${v}`);
      if (!json) continue;
      console.warn(`SaveService: save is v${version}, using the v${v} backup`);
      return migrate(JSON.parse(json) as Record<string, unknown>);
    }
    console.warn(`SaveService: save is v${version} and there is no older backup, using defaults`);
    return createDefault();
  }

  // The phone did not take the last change (full or closed storage): it lasts until the page closes.
  refused = false;
  full = false; // refused by the phone, not because another window is ahead
  onFull?: () => void; // the first time it happens

  // Another window with the game has saved since this one read the save.
  behind = false;

  savedElsewhere(key: string | null, json: string | null): void {
    if (key === STORAGE_KEY && json && json !== JSON.stringify(this.data)) this.behind = true;
  }

  // Whether the phone takes the save again.
  retry(): boolean {
    if (this.full) this.persist();
    return !this.full;
  }

  private persist(): void {
    this.refused = this.behind;
    if (this.behind) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      this.refused = this.full = false;
    } catch (err) {
      this.refused = true;
      console.warn('SaveService: could not write save', err);
      if (!this.full) this.onFull?.();
      this.full = true;
    }
  }
}

export const SaveService = new SaveServiceImpl();

// For a save that is not on this phone (services/Guest.ts).
export const freshSave = createDefault;
export const upgradeSave = migrate;
