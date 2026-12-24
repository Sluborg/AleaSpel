import type { AreaId } from './music';

// Events: things that are only in Butiken and Daglig present during a date window (Juldagar,
// Påsk, ...). Adding an event or an item to one is a data row. Owned items are never taken away.
// Dates are local YYYY-MM-DD, both days included.
export interface GameEvent {
  id: string;
  name: string; // shown on the item in Butiken
  from: string;
  to: string;
  snow?: boolean;
  tune?: AreaId; // replaces the meadow's music (data/music.ts)
  items: string[]; // furniture ids, gym ids or wardrobe manifest ids
  // During the event every present holds one of its own things (or of `also`, though those are not in
  // Butiken yet), for as long as the team lacks some. `pile`: extra presents that wait from `from`
  // until she opens them or the event ends.
  gifts?: { pile: number; from: string; also?: string[] };
}

export const EVENTS: GameEvent[] = [
  {
    id: 'jul2026',
    name: 'Jul',
    from: '2026-12-01',
    to: '2027-01-06',
    snow: true,
    tune: 'jul',
    items: [
      'top_jul',
      'dress_lucia',
      'hat_tomte',
      'shoes_snow',
      'scarf_jul',
      'julgran',
      'advent',
      'julstjarna',
      'pepparkakshus',
      'julklappar',
      'julgran_rosa',
      'julgran_is',
      'julgran_lag',
      'julklappar_rosa',
      'julstjarna_rosa',
      'julstjarna_rod',
      'pepparkakshus_rosa',
      'advent_lila',
      'julnalle',
    ],
    gifts: {
      pile: 10,
      from: '2026-12-24',
      also: ['hat_frost', 'mittens_frost', 'scarf_frost', 'skates_frost'],
    },
  },
  {
    id: 'vinter2027',
    name: 'Vinterlov',
    from: '2027-01-07',
    to: '2027-02-28',
    snow: true,
    items: [
      'hat_frost',
      'mittens_frost',
      'scarf_frost',
      'skates_frost',
      'jacket_frost',
      'snowpal',
      'sled',
      'birdtable',
    ],
  },
];

export function isEventActive(id: string, today: string): boolean {
  const e = EVENTS.find((x) => x.id === id);
  return !!e && e.from <= today && today <= e.to;
}

// The event whose things are in the presents on that day, if there is one.
export function giftEvent(today: string): GameEvent | undefined {
  return EVENTS.find((e) => e.gifts && e.from <= today && today <= e.to);
}

export function eventOf(itemId: string): GameEvent | undefined {
  return EVENTS.find((e) => e.items.includes(itemId));
}

// False only for an item that belongs to an event outside its dates.
export function isInSeason(itemId: string, today: string): boolean {
  const e = eventOf(itemId);
  return !e || (e.from <= today && today <= e.to);
}
