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
  // Extra presents every day of the event, more on some days. They hold the event's own things (and
  // `also`, though those are not in Butiken yet) for as long as the team lacks some.
  gifts?: { daily: number; days?: Record<string, number>; also?: string[] };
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
      daily: 4,
      days: { '2026-12-24': 10, '2026-12-25': 6 },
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

// The event with extra presents on that day, if there is one.
export function giftEvent(today: string): GameEvent | undefined {
  return EVENTS.find((e) => e.gifts && e.from <= today && today <= e.to);
}

export function extraGiftsOn(today: string): number {
  const gifts = giftEvent(today)?.gifts;
  return gifts ? (gifts.days?.[today] ?? gifts.daily) : 0;
}

export function eventOf(itemId: string): GameEvent | undefined {
  return EVENTS.find((e) => e.items.includes(itemId));
}

// False only for an item that belongs to an event outside its dates.
export function isInSeason(itemId: string, today: string): boolean {
  const e = eventOf(itemId);
  return !e || (e.from <= today && today <= e.to);
}
