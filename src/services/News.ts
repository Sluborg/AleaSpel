// Things she has got and not touched yet: they come first with NY! in Låda and Garderob. Kept on the
// phone beside the save: losing it loses only the ribbon.
const KEY = 'aleaspel.new';
const MAX = 60;
let list: string[] | undefined;

function ids(): string[] {
  if (list) return list;
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as unknown;
    list = Array.isArray(old) ? old.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    list = [];
  }
  return list;
}

function keep(next: string[]): void {
  list = next.slice(0, MAX);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // It lasts until the page closes.
  }
}

export const News = {
  has: (id: string): boolean => ids().includes(id),
  add: (id: string): void => keep([id, ...ids().filter((x) => x !== id)]),
  seen: (id: string): void => {
    if (ids().includes(id)) keep(ids().filter((x) => x !== id));
  },
  // The newest first, everything else in the order it had.
  first: <T>(things: T[], id: (t: T) => string): T[] => {
    const at = (t: T) => {
      const i = ids().indexOf(id(t));
      return i < 0 ? MAX : i;
    };
    return [...things].sort((a, b) => at(a) - at(b));
  },
};
