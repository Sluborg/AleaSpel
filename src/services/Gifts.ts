import { News } from './News';
import type { AssetManifest } from '../data/assets';
import { FURNITURE, isClosed } from '../data/furniture';
import { giftEvent, isInSeason } from '../data/events';
import { CLOTHES_PRICES, GIFT_CLOTHES, isReleased, shopItems, type ShopItem } from '../data/shop';
import { GiftCount } from './GiftCount';
import { SaveService, localDate, newUid } from './SaveService';

// Presents: two a day (the player's own clock), at 8 and at 16. Unopened ones wait, up to MAX_WAITING.
// The first is waiting from the start. An event (Jul) can put a pile of extra ones there.
// A present holds one thing from Butiken (clothes and apparatus only if the team does not have them)
// or, half of the time, a gift-only surprise from furniture.ts (`giftOnly`), and a few medals.
// Some are silver (two things) or gold (three). Which ones is settled by the present itself, so the
// box shows it before it is opened and leaving the scene does not change it.
const HOURS = [8, 16];
const MAX_WAITING = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
export const GIFT_MEDALS = 5; // in the first present of a day
const MORE_MEDALS = 2; // in the others

export type GiftKind = 'plain' | 'silver' | 'gold';
const THINGS: Record<GiftKind, number> = { plain: 1, silver: 2, gold: 3 };
const GOLD = 0.1;
const SILVER = 0.25;

export interface GiftReward {
  items: ShopItem[];
  medals: number;
}

function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(key: string, days: number): string {
  const d = parseDay(key);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

function daysSince(day: string, now: Date): number {
  const diff = parseDay(localDate(now)).getTime() - parseDay(day).getTime();
  return Math.max(0, Math.round(diff / DAY_MS));
}

// The save knows the last day whose presents are all opened (`claimed`). What she has opened after
// that day is counted beside the save (GiftCount).
function daily(now: Date): { first: string; opened: number; waiting: number } {
  let { claimed } = SaveService.get().gifts;
  const today = HOURS.filter((h) => now.getHours() >= h).length;
  if (!claimed) {
    // A new player always finds one, also before the first hour of the day.
    if (!today || SaveService.visiting)
      return { first: '', opened: 0, waiting: Math.max(1, today) };
    // Hers count from today: what she does not open waits, as for everyone.
    claimed = addDays(localDate(now), -1);
    SaveService.update((d) => (d.gifts.claimed = claimed));
  }
  const days = daysSince(claimed, now);
  const come = days ? (days - 1) * HOURS.length + today : 0;
  // Too many: the oldest days are gone.
  const lost = Math.max(0, Math.ceil((come - MAX_WAITING) / HOURS.length));
  const first = addDays(claimed, 1 + lost);
  const opened = GiftCount.get(first);
  return { first, opened, waiting: Math.max(0, come - lost * HOURS.length - opened) };
}

function pile(now: Date): { id: string; opened: number; waiting: number } | undefined {
  const event = giftEvent(localDate(now));
  if (!event?.gifts || localDate(now) < event.gifts.from) return undefined;
  const opened = GiftCount.get(event.id);
  return { id: event.id, opened, waiting: Math.max(0, event.gifts.pile - opened) };
}

// The last day for the pile, in her words, and how many are left in it, when it is close: what she has
// not opened then is gone.
const LAST_DAYS = 3;
export function pileUntil(now = new Date()): { left: number; day: string } | undefined {
  const left = pile(now)?.waiting;
  const event = left ? giftEvent(localDate(now)) : undefined;
  if (!left || !event || localDate(now) < addDays(event.to, -LAST_DAYS)) return undefined;
  const day = parseDay(event.to).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' });
  return { left, day };
}

// When the next one comes, in her words.
export function nextGiftAt(now = new Date()): string {
  const h = HOURS.find((x) => x > now.getHours());
  // The clock has gone back (a trip, or the phone was wrong): the next day with presents is further off.
  const next = parseDay(addDays(SaveService.get().gifts.claimed || localDate(now), 1));
  if (localDate(next) > addDays(localDate(now), 1))
    return `den ${next.toLocaleDateString('sv-SE', { day: 'numeric', month: 'long' })}`;
  // The save says when: a day whose presents are already opened gives no more.
  const today = daysSince(SaveService.get().gifts.claimed || localDate(now), now) > 0;
  return h && today ? `klockan ${h}` : `i morgon klockan ${HOURS[0]}`;
}

export function waitingGifts(now = new Date()): number {
  return daily(now).waiting + (pile(now)?.waiting ?? 0);
}

// A number from 0 to 1 that is always the same for the same text.
function lot(text: string): number {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32;
}

// The present on top of the heap: the pile first, then the oldest day's.
export function nextGift(now = new Date()): { key: string; kind: GiftKind } | undefined {
  const extra = pile(now);
  const day = daily(now);
  if (!extra?.waiting && !day.waiting) return undefined;
  const key = extra?.waiting ? `${extra.id}/${extra.opened}` : `${day.first}/${day.opened}`;
  const n = lot(key);
  return { key, kind: n < GOLD ? 'gold' : n < GOLD + SILVER ? 'silver' : 'plain' };
}

// What the event's presents hold: its own things that the team does not have yet.
function eventThings(manifest: AssetManifest | undefined, now: Date): ShopItem[] {
  const event = giftEvent(localDate(now));
  if (!event) return [];
  const { owned, furniture } = SaveService.get();
  const known = new Set((manifest?.assets ?? []).map((a) => a.id));
  return [...event.items, ...(event.gifts?.also ?? [])].flatMap((id): ShopItem[] => {
    const f = FURNITURE.find((x) => x.id === id);
    if (f)
      return isClosed(f) || furniture.some((p) => p.def === id)
        ? []
        : [{ id, kind: 'furniture', name: f.name, price: 0, icon: '🎁', hue: f.hue }];
    const c = CLOTHES_PRICES[id];
    return c && known.has(id) && !owned.includes(id)
      ? [{ id, kind: 'clothes', name: c.name, price: 0, icon: c.icon }]
      : [];
  });
}

const any = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

// One thing for a present: one of the event's own first, else something from Butiken or a surprise.
function pick(manifest: AssetManifest | undefined, now: Date, eventFirst: boolean, not: string[]) {
  const save = SaveService.get();
  const day = localDate(now);
  // `not`: already in this present.
  const things = eventFirst ? eventThings(manifest, now) : [];
  if (things.length) return any(things);
  // Two things that look the same (Julgran and Lagets julgran) never come together.
  const look = (id: string) => {
    const f = FURNITURE.find((x) => x.id === id);
    return f ? JSON.stringify([f.art ?? `furn_${f.id}`, f.hue]) : id;
  };
  const isNew = (id: string) => !not.some((n) => look(n) === look(id));
  const choices = shopItems(manifest, day).filter(
    (i) => isNew(i.id) && (i.kind === 'furniture' || !save.owned.includes(i.id)),
  );
  // Gift-only surprises the team does not have yet come first, half of the time.
  const surprises: ShopItem[] = FURNITURE.filter(
    (f) =>
      f.giftOnly &&
      isNew(f.id) &&
      !isClosed(f) &&
      isReleased(f.release, day) &&
      isInSeason(f.id, day) &&
      !save.furniture.some((p) => p.def === f.id),
  ).map((f) => ({ id: f.id, kind: 'furniture', name: f.name, price: 0, icon: '🎁', hue: f.hue }));
  // Gift-only clothes join the surprises once their art exists.
  const known = new Set((manifest?.assets ?? []).map((a) => a.id));
  for (const [id, c] of Object.entries(GIFT_CLOTHES)) {
    if (
      known.has(id) &&
      !save.owned.includes(id) &&
      isReleased(c.release, day) &&
      isInSeason(id, day)
    )
      surprises.push({ id, kind: 'clothes', name: c.name, price: 0, icon: c.icon });
  }
  const pool = surprises.length && Math.random() < 0.5 ? surprises : choices;
  return pool.length ? any(pool) : undefined;
}

// Opens the next present: picks what is in it, puts that in the save and returns it.
export function openGift(manifest: AssetManifest | undefined, now = new Date()): GiftReward | null {
  const next = nextGift(now);
  if (!next) return null;
  const heap = pile(now);
  const extra = !!heap?.waiting;
  const day = daily(now);
  const items: ShopItem[] = [];
  for (let i = 0; i < THINGS[next.kind]; i++) {
    const item = pick(
      manifest,
      now,
      i === 0,
      items.map((x) => x.id),
    );
    if (!item) break;
    items.push(item);
    SaveService.update((d) => {
      if (item.kind === 'furniture')
        d.furniture.push({ uid: newUid(), def: item.id, x: 0, y: 0, stored: true });
      else d.owned.push(item.id);
    });
    if (item.kind !== 'gym') News.add(item.id);
  }
  const each = !extra && !day.opened ? GIFT_MEDALS : MORE_MEDALS;
  const medals = items.length ? each : each * 2;
  // The very first one is the first of its day, unless it is too early for that one.
  const start = day.first ? undefined : addDays(localDate(now), -1);
  const opened = start && now.getHours() < HOURS[0] ? 0 : day.opened + 1;
  const last = !extra && opened >= HOURS.length;
  SaveService.update((d) => {
    d.medals += medals;
    if (!extra && start) d.gifts.claimed = start;
    else if (last) d.gifts.claimed = day.first;
  });
  if (heap?.waiting) GiftCount.set(heap.id, heap.opened + 1, !SaveService.refused);
  else GiftCount.set(day.first || localDate(now), opened, !SaveService.refused);
  return { items, medals };
}
