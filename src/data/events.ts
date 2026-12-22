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
    ],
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

export function eventOf(itemId: string): GameEvent | undefined {
  return EVENTS.find((e) => e.items.includes(itemId));
}

// False only for an item that belongs to an event outside its dates.
export function isInSeason(itemId: string, today: string): boolean {
  const e = eventOf(itemId);
  return !e || (e.from <= today && today <= e.to);
}
