import { SaveService, type Gymnast } from './SaveService';

// The Tävlingsdag under way. It is kept on the phone, beside the save: the phone may throw the app
// out in the middle of it. It is worth nothing in itself, so it needs no place in the save format.

// One gymnast's routine in the team competition.
export interface TeamResult {
  gymnastId: string;
  gameId: string;
  stars: number;
  max: number;
}

export interface TeamDay {
  results: TeamResult[];
  finished: boolean;
}

const KEY = 'aleaspel.teamday';
const isResult = (r: Partial<TeamResult> | null): r is TeamResult =>
  typeof r?.gymnastId === 'string' && Number.isFinite(r.stars) && Number.isFinite(r.max);

let memory: TeamDay = { results: [], finished: false }; // when the phone keeps nothing
let refused = false; // the storage is full or closed: what lies there is old

function stored(): TeamDay {
  if (refused) return memory;
  try {
    const old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<TeamDay> | null;
    if (Array.isArray(old?.results))
      return { results: old.results.filter(isResult), finished: old.finished === true };
  } catch {
    // Unreadable or refused.
  }
  return memory;
}

export const TeamDays = {
  get: stored,

  set(next: TeamDay): void {
    memory = next;
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
      refused = false;
    } catch {
      refused = true;
      // No storage: the day lives as long as the app.
    }
  },

  // Whose turn it is, in the order of the team. Nobody: all are done and the stars can be counted.
  next(): Gymnast | undefined {
    const { results, finished } = stored();
    return SaveService.get().gymnasts.find(
      (g) => finished || !results.some((r) => r.gymnastId === g.id),
    );
  },

  // A routine is done: it counts from now on, also if the app stops before she taps Klar.
  add(result: TeamResult): void {
    const now = stored();
    if (now.finished) return;
    const others = now.results.filter((r) => r.gymnastId !== result.gymnastId);
    this.set({ ...now, results: [...others, result] });
  },
};
