// How many presents of a heap she has opened: of a day (the key is the day) or of an event's pile (its
// id). Kept on the phone beside the save, like Tävlingsdag: what was in them is in the save.
const KEY = 'aleaspel.presents';
const DAYS = 3; // days further back are done with, an event's pile is always remembered

type Counts = [string, number][];
let memory: Counts = []; // when the phone keeps nothing
let refused = false; // the storage is full or closed: what lies there is old

function counts(): Counts {
  if (refused) return memory;
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown;
    if (Array.isArray(old))
      return old.filter(
        (c): c is [string, number] =>
          Array.isArray(c) && typeof c[0] === 'string' && Number.isFinite(c[1]),
      );
  } catch {
    // Unreadable or refused.
  }
  return memory;
}

export const GiftCount = {
  get: (heap: string): number => counts().find(([h]) => h === heap)?.[1] ?? 0,

  // `keep` false: what was in the present did not get saved, so the count is not either.
  set(heap: string, opened: number, keep = true): void {
    const isDay = ([h]: Counts[number]) => /^\d{4}-/.test(h);
    const all: Counts = [[heap, opened], ...counts().filter(([h]) => h !== heap)];
    memory = [...all.filter(isDay).slice(0, DAYS), ...all.filter((c) => !isDay(c))];
    refused = !keep;
    if (!keep) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(memory));
    } catch {
      refused = true;
    }
  },
};
