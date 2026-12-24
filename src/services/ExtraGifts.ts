import { extraGiftsOn } from '../data/events';

// The extra presents of an event day (Jul), and how many of them she has opened. Kept on the phone
// beside the save, like Tävlingsdag: what was in them is in the save, the count is only for today.
const KEY = 'aleaspel.extragifts';

let memory = { day: '', opened: 0 }; // when the phone keeps nothing
let refused = false; // the storage is full or closed: what lies there is old

function openedOn(day: string): number {
  let at = memory;
  if (!refused)
    try {
      const old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<typeof memory> | null;
      if (typeof old?.day === 'string' && Number.isFinite(old.opened)) at = old as typeof memory;
    } catch {
      // Unreadable or refused.
    }
  return at.day === day ? at.opened : 0;
}

export const ExtraGifts = {
  left: (day: string): number => Math.max(0, extraGiftsOn(day) - openedOn(day)),

  opened(day: string): void {
    memory = { day, opened: openedOn(day) + 1 };
    try {
      localStorage.setItem(KEY, JSON.stringify(memory));
      refused = false;
    } catch {
      refused = true;
    }
  },
};
