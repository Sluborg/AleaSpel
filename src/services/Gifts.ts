import type { AssetManifest } from '../data/assets';
import { FURNITURE, isClosed } from '../data/furniture';
import { giftEvent, isInSeason } from '../data/events';
import { CLOTHES_PRICES, GIFT_CLOTHES, isReleased, shopItems, type ShopItem } from '../data/shop';
import { ExtraGifts } from './ExtraGifts';
import { SaveService, localDate, newUid } from './SaveService';

// Daglig present: a gift every day (the player's own calendar). Unopened gifts wait, up to
// MAX_WAITING. The first gift is waiting from the start. A gift holds one thing from Butiken
// (clothes and apparatus only if the team does not have them) or, half of the time, a gift-only
// surprise from furniture.ts (`giftOnly`), and a few medals.
const MAX_WAITING = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
export const GIFT_MEDALS = 5;
const EXTRA_MEDALS = 2; // in the extra presents of an event (Jul), which come many a day

export interface GiftReward {
  item?: ShopItem;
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

function today(now: Date): string {
  return localDate(now);
}

function daysSince(claimed: string, now: Date): number {
  const diff = parseDay(today(now)).getTime() - parseDay(claimed).getTime();
  return Math.max(0, Math.round(diff / DAY_MS));
}

export function waitingGifts(now = new Date()): number {
  return dailyGifts(now) + ExtraGifts.left(today(now));
}

function dailyGifts(now: Date): number {
  const { claimed } = SaveService.get().gifts;
  if (!claimed) return 1;
  return Math.min(MAX_WAITING, daysSince(claimed, now));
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

// Opens one waiting gift: picks the reward, puts it in the save and returns it.
export function openGift(manifest: AssetManifest | undefined, now = new Date()): GiftReward | null {
  if (!waitingGifts(now)) return null;
  const save = SaveService.get();
  const choices = shopItems(manifest, localDate(now)).filter(
    (i) => i.kind === 'furniture' || !save.owned.includes(i.id),
  );
  // Gift-only surprises the team does not have yet come first, half of the time.
  const surprises: ShopItem[] = FURNITURE.filter(
    (f) =>
      f.giftOnly &&
      !isClosed(f) &&
      isReleased(f.release, localDate(now)) &&
      isInSeason(f.id, localDate(now)) &&
      !save.furniture.some((p) => p.def === f.id),
  ).map((f) => ({ id: f.id, kind: 'furniture', name: f.name, price: 0, icon: '🎁', hue: f.hue }));
  // Gift-only clothes join the surprises once their art exists.
  const known = new Set((manifest?.assets ?? []).map((a) => a.id));
  for (const [id, c] of Object.entries(GIFT_CLOTHES)) {
    if (
      known.has(id) &&
      !save.owned.includes(id) &&
      isReleased(c.release, localDate(now)) &&
      isInSeason(id, localDate(now))
    )
      surprises.push({ id, kind: 'clothes', name: c.name, price: 0, icon: c.icon });
  }
  const things = eventThings(manifest, now);
  const pool = things.length
    ? things
    : surprises.length && Math.random() < 0.5
      ? surprises
      : choices;
  const item = pool.length ? pool[Math.floor(Math.random() * pool.length)] : undefined;
  // The day's own present first, then the extra ones.
  const extra = !dailyGifts(now);
  const each = extra ? EXTRA_MEDALS : GIFT_MEDALS;
  const medals = item ? each : each * 2;
  if (extra) ExtraGifts.opened(localDate(now));
  SaveService.update((d) => {
    const { claimed } = d.gifts;
    const days = claimed ? daysSince(claimed, now) : 0;
    // Mark one day as opened; gifts beyond MAX_WAITING are dropped.
    if (!extra)
      d.gifts.claimed = !claimed
        ? today(now)
        : days > MAX_WAITING
          ? addDays(today(now), -(MAX_WAITING - 1))
          : addDays(claimed, 1);
    d.medals += medals;
    if (item?.kind === 'furniture')
      d.furniture.push({ uid: newUid(), def: item.id, x: 0, y: 0, stored: true });
    else if (item) d.owned.push(item.id);
  });
  return { item, medals };
}
