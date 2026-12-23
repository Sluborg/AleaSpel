// Butiken: what medals can buy. Furniture rows come from furniture.ts (rows with a price).
// Gym rows are apparatus with a price in gymEquipment.ts (bought once, they appear in Mitt gym).
// Clothes are manifest ids with a price here; the wardrobe hides them until owned.
import type { AssetManifest } from './assets';
import { eventOf, isInSeason } from './events';
import { FURNITURE, isClosed } from './furniture';
import { GYM_EQUIPMENT, equipmentArtId } from './gymEquipment';
import { localDate } from '../services/SaveService';

export type ShopKind = 'furniture' | 'gym' | 'clothes';

export interface ShopItem {
  id: string; // furniture id or manifest id
  kind: ShopKind;
  name: string;
  price: number;
  icon: string;
  color?: number;
  art?: string; // manifest id for the tile picture
  hue?: number;
  release?: string; // YYYY-MM-DD: hidden before, marked NY! for NEW_DAYS after
  category?: string; // clothes: the wardrobe category (for the Kläder chips)
  event?: string; // event name (data/events.ts), shown as a ribbon
}

// Veckans nyheter: a row with `release` stays out of Butiken (and the gifts) until that day and is
// marked NY! for a week after. Spread new rows a week apart so something new arrives every week.
export const NEW_DAYS = 7;

export function isReleased(release: string | undefined, today: string): boolean {
  return !release || release <= today;
}

export function isNew(release: string | undefined, today: string): boolean {
  if (!release || release > today) return false;
  const [y, m, d] = release.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const days = (Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86400000;
  return days < NEW_DAYS;
}

export const SHOP_TABS: { kind: ShopKind; label: string; icon: string }[] = [
  { kind: 'furniture', label: 'Möbler', icon: 'icon_tab_furniture' },
  { kind: 'gym', label: 'Gym', icon: 'icon_tab_gym' },
  { kind: 'clothes', label: 'Kläder', icon: 'icon_tab_clothes' },
];

// Clothes rows: manifest id -> price and Swedish name. A wardrobe item without a row is a free
// starter; every row is sold in Butiken (so nothing paid is out of reach). `gift: true` rows are
// also Daglig present surprises.
export interface ClothesRow {
  name: string;
  price: number;
  icon: string;
  release?: string;
  gift?: boolean;
}
export const CLOTHES_PRICES: Record<string, ClothesRow> = {
  top_jul: { name: 'Jultröja', price: 6, icon: '🎄' },
  dress_lucia: { name: 'Luciaklänning', price: 9, icon: '🕯️' },
  hat_tomte: { name: 'Tomteluva', price: 4, icon: '🎅' },
  shoes_snow: { name: 'Snökängor', price: 6, icon: '👢' },
  scarf_jul: { name: 'Julhalsduk', price: 4, icon: '🧣' },
  // Art batch B30/B31 (row 170). The first five come at once, then three a week (Veckans nyheter).
  shoes_sneakers: { name: 'Sneakers', price: 6, icon: '👟' },
  shoes_ballet: { name: 'Ballerinaskor', price: 6, icon: '🩰' },
  bag_heart: { name: 'Hjärtväska', price: 7, icon: '👜' },
  glasses_heart: { name: 'Hjärtglasögon', price: 8, icon: '🕶️' },
  headband_cat: { name: 'Kattdiadem', price: 7, icon: '🐱' },
  shoes_sandals: { name: 'Sandaler', price: 5, icon: '👡', release: '2026-10-11' },
  socks_knee: { name: 'Knästrumpor', price: 4, icon: '🧦', release: '2026-10-11' },
  hat_sun: { name: 'Solhatt', price: 8, icon: '👒', release: '2026-10-11' },
  shoes_gym: { name: 'Gympaskor', price: 4, icon: '👟', release: '2026-10-18' },
  hat_beanie: { name: 'Mössa', price: 7, icon: '🧢', release: '2026-10-18' },
  necklace_heart: { name: 'Hjärthalsband', price: 6, icon: '📿', release: '2026-10-18' },
  top_sailor: { name: 'Sjömanströja', price: 6, icon: '👚', release: '2026-12-21' },
  top_bow: { name: 'Rosettblus', price: 7, icon: '🎀', release: '2027-01-04' },
  top_sport: { name: 'Sportlinne', price: 5, icon: '⭐', release: '2027-01-18' },
  pants_denim: { name: 'Jeans', price: 7, icon: '👖', release: '2026-12-21' },
  pants_jogger: { name: 'Träningsbyxor', price: 6, icon: '👖', release: '2027-01-11' },
  shorts_ruffle: { name: 'Volangshorts', price: 5, icon: '🩳', release: '2027-01-04' },
  dress_party: { name: 'Festklänning', price: 9, icon: '👗', release: '2027-01-11' },
  dress_pleated: { name: 'Tennisklänning', price: 8, icon: '🎾', release: '2026-12-28' },
  dress_rose: { name: 'Rosklänning', price: 10, icon: '🌹', release: '2027-01-18' },
  jacket_cloud: { name: 'Dunjacka', price: 9, icon: '🧥', release: '2026-12-28' },
  jacket_varsity: { name: 'Lagjacka', price: 8, icon: '🧥', release: '2027-01-11' },
  shoes_strap: { name: 'Finskor', price: 6, icon: '👠', release: '2027-01-04' },
  shoes_high: { name: 'Höga sneakers', price: 8, icon: '👟', release: '2026-12-28' },
  bag_bunny: { name: 'Kaninväska', price: 8, icon: '🐰', release: '2026-12-21' },
  hat_frost: { name: 'Frostmössa', price: 5, icon: '❄️', release: '2027-01-07' },
  mittens_frost: { name: 'Stickade vantar', price: 4, icon: '🧤', release: '2027-01-07' },
  scarf_frost: { name: 'Halsvärmare', price: 4, icon: '🧣', release: '2027-01-07' },
  skates_frost: { name: 'Skridskor', price: 7, icon: '⛸️', release: '2027-01-07' },
  jacket_frost: { name: 'Täckjacka', price: 9, icon: '🧥', release: '2027-01-07' },
  // Were gift-only; sold too since T-403 (playtest: "dåligt utbud, t.ex. skor"), a bit dearer.
  shoes_boots: { name: 'Glitterboots', price: 10, icon: '👢', gift: true },
  headband_bunny: { name: 'Kanindiadem', price: 9, icon: '🐰', gift: true },
  socks_frill: { name: 'Volangstrumpor', price: 6, icon: '🧦', gift: true },
  clip_star: { name: 'Stjärnspänne', price: 6, icon: '⭐', gift: true },
  bracelet_beads: { name: 'Pärlarmband', price: 7, icon: '📿', gift: true },
};

// Clothes that can also come as a Daglig present surprise.
export const GIFT_CLOTHES: Record<string, ClothesRow> = Object.fromEntries(
  Object.entries(CLOTHES_PRICES).filter(([, c]) => c.gift),
);

// Filter chips in the Kläder tab, by wardrobe category. Chips without items are hidden; 'Alla'
// (no categories) lists everything, grouped in this order so shoes come first.
export interface ClothesGroup {
  label: string;
  categories?: string[];
}
export const CLOTHES_GROUPS: ClothesGroup[] = [
  { label: 'Alla' },
  { label: 'Skor', categories: ['shoes'] },
  { label: 'Väskor', categories: ['acc_bag'] },
  { label: 'Plagg', categories: ['onepiece', 'tops', 'bottoms', 'outerwear', 'socks'] },
  // The same words and kinds as in Garderob.
  { label: 'Hattar', categories: ['acc_head'] },
  { label: 'Glasögon', categories: ['acc_face'] },
  { label: 'Pynt', categories: ['accessories', 'acc_neck', 'acc_wrist'] },
  { label: 'Smink', categories: ['eyeshadow', 'blush', 'lips', 'facepaint'] },
  { label: 'Hår', categories: ['hair_front', 'hair_back'] },
];

// Index of the chip a category belongs to (unknown categories sort last).
export function clothesGroupIndex(category: string | undefined): number {
  const i = CLOTHES_GROUPS.findIndex((g) => g.categories?.includes(category ?? ''));
  return i < 0 ? CLOTHES_GROUPS.length : i;
}

// Garderob shows a clothing item only when it is free or the team owns it.
export function isLockedClothing(id: string, owned: readonly string[]): boolean {
  return id in CLOTHES_PRICES && !owned.includes(id);
}

export function shopItems(manifest: AssetManifest | undefined, today = localDate()): ShopItem[] {
  const furniture: ShopItem[] = FURNITURE.filter((f) => f.price && !isClosed(f)).map((f) => ({
    id: f.id,
    kind: 'furniture',
    name: f.name,
    price: f.price!,
    icon: f.icon ?? '🪑',
    color: f.color,
    release: f.release,
  }));
  const gym: ShopItem[] = GYM_EQUIPMENT.filter((e) => e.price).map((e) => ({
    id: e.id,
    kind: 'gym',
    name: e.name,
    price: e.price!,
    icon: '🤸',
    color: e.color,
    art: equipmentArtId(e),
    hue: e.hue,
    release: e.release,
  }));
  const category = new Map((manifest?.assets ?? []).map((a) => [a.id, a.category]));
  const clothes: ShopItem[] = Object.entries(CLOTHES_PRICES)
    .filter(([id]) => category.has(id))
    .map(([id, c]) => ({
      id,
      kind: 'clothes' as const,
      name: c.name,
      price: c.price,
      icon: c.icon,
      release: c.release,
      category: category.get(id),
    }));
  // New things first, then clothes by chip (shoes first), then by price.
  return [...furniture, ...gym, ...clothes]
    .filter((i) => isReleased(i.release, today) && isInSeason(i.id, today))
    .map((i) => ({ ...i, event: eventOf(i.id)?.name }))
    .sort(
      (a, b) =>
        Number(isNew(b.release, today)) - Number(isNew(a.release, today)) ||
        clothesGroupIndex(a.category) - clothesGroupIndex(b.category) ||
        a.price - b.price,
    );
}

export function isForSale(id: string): boolean {
  return (
    id in CLOTHES_PRICES ||
    FURNITURE.some((f) => f.id === id && f.price) ||
    GYM_EQUIPMENT.some((e) => e.id === id && e.price)
  );
}

// Where a bought or given thing is, so she always knows where to look. Butiken and Daglig present
// say it the same way.
export interface Whereabouts {
  place: string;
  text: string; // without 'den' or 'de': it is said about one thing and about a pair of shoes
  scene: string;
}
export function whereIs(item: Pick<ShopItem, 'id' | 'kind'>): Whereabouts {
<<<<<<< HEAD
  if (item.kind === 'gym') return { place: 'Gymmet', text: 'Står i Gymmet.', scene: 'Gym' };
=======
  if (item.kind === 'gym') return { place: 'Mitt gym', text: 'Står i Mitt gym.', scene: 'Gym' };
>>>>>>> origin/integrate/alea2
  if (item.kind === 'clothes')
    return {
      place: 'Garderob',
      text: 'Finns i Garderoben.',
      scene: 'Wardrobe',
    };
  const room = FURNITURE.find((f) => f.id === item.id)?.room ?? 'house';
  const [place, scene] = {
    garden: ['Trädgården', 'Garden'],
    clubhouse: ['Lagrummet', 'Clubhouse'],
    house: ['Mitt rum', 'Home'],
  }[room];
  return { place, scene, text: `Ligger i Lådan i ${place}.` };
}
