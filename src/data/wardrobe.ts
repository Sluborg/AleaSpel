// Wardrobe data for the game: layer order, Swedish labels, colour palette, items from the manifest.
// Layers and regions are shared with the tooling in wardrobe.json. Adding clothes = manifest rows.
import wardrobe from './wardrobe.json';
import { colourOf, PALETTE } from './colours';
import type { AssetEntry, AssetManifest } from './assets';
import {
  BALD_BASE_ID,
  HAIR_DEFAULT_TINT,
  HAIR_LAYER,
  HAIR_PALETTE,
  hairBackId,
  UNDER_HAT,
  strandsId,
  type Strands,
} from './hair';

export const ANCHORS_KEY = 'base-anchors';
// Her as the game draws her: the master with bare arms and legs (scripts/art/undersuit.py).
export const BASE_BODY_ID = 'base_bare';

export interface Anchors {
  bbox: { x: number; y: number; w: number; h: number };
  points: Record<string, { x: number; y: number }>;
}

export interface WardrobeLayer {
  id: string;
  order: number;
  region: Record<'top' | 'bottom' | 'left' | 'right', string | number>;
}

export const LAYERS: WardrobeLayer[] = [...wardrobe.layers].sort((a, b) => a.order - b.order);

// Tabs in the wardrobe, in this order. Only tabs with items are shown. A tab can hold several
// categories (Smink: one layer per kind of make-up, so they combine).
export interface WardrobeTab {
  label: string;
  categories: string[];
  region?: { x: number; y: number; w: number; h: number }; // her own face, this close, as its picture
  near?: { x: number; y: number; w: number; h: number }; // what its wide tiles show of her face
  picture?: string; // the item on the tab, when the first one does not say what is in it
}
export const CATEGORY_TABS: WardrobeTab[] = [
  {
    label: 'Ögon',
    categories: ['eyes'],
    region: { x: 428, y: 232, w: 172, h: 86 },
    near: { x: 428, y: 223, w: 172, h: 104 },
  },
  // With the whole eye under the brow, so nothing is cut.
  {
    label: 'Bryn',
    categories: ['brows'],
    region: { x: 424, y: 206, w: 176, h: 106 },
    near: { x: 424, y: 206, w: 176, h: 106 },
  },
  {
    label: 'Mun',
    categories: ['mouth'],
    region: { x: 462, y: 307, w: 112, h: 65 },
    near: { x: 454, y: 301, w: 128, h: 77 },
  },
  { label: 'Frisyr', categories: ['hair_front'] },
  { label: 'Smink', categories: ['eyeshadow', 'blush', 'lips', 'facepaint'] },
  // Clothes: the big pieces first, what goes with them after.
  { label: 'Dräkter', categories: ['onepiece'] },
  { label: 'Tröjor', categories: ['tops'] },
  { label: 'Byxor', categories: ['bottoms'] },
  { label: 'Jackor', categories: ['outerwear'] },
  { label: 'Underställ', categories: ['undersuit'] },
  { label: 'Strumpor', categories: ['socks'] },
  { label: 'Skor', categories: ['shoes'] },
  { label: 'Väskor', categories: ['acc_bag'] },
  { label: 'Hattar', categories: ['acc_head'], picture: 'hat_beanie' },
  { label: 'Glasögon', categories: ['acc_face'] },
  { label: 'Pynt', categories: ['accessories', 'acc_neck', 'acc_wrist'] },
];

// Make-up starts in this colour. Clothes: see data/colours.ts.
export const DEFAULT_TINT = 0xff6fae;

export function paletteFor(layer: string): number[] {
  return layer === HAIR_LAYER ? HAIR_PALETTE : PALETTE;
}

// Face tabs zoom the gymnast to the head, and their tiles show a zoomed face crop.
export const FACE_CATEGORIES = new Set([
  'eyes',
  'brows',
  'mouth',
  'eyeshadow',
  'blush',
  'lips',
  'facepaint',
]);
// Face crop in master pixels (tiles) and the head centre (zoom).
export const FACE_REGION = wardrobe.faceRegion;
export const HEAD_CENTRE_Y = 265;
// Her soles below the middle of a GymnastView, as a share of its height.
export const FEET = (1436 - 768) / 1536;
// Hair tiles show the whole head and the hair down to the shoulders.
export const HAIR_REGION = wardrobe.hairRegion;

// Item rules against clipping, matched on the item id:
//   order    draw order that replaces the layer's order (a tutu goes over a leotard)
//   excludes layers taken off when this item is worn (a dress replaces tops);
//            wearing something in an excluded layer takes this item off again.
//   front    manifest id of the part of the item that lies in front of the hair; the item itself is
//            then drawn at `order` (the brim of a sun hat goes behind her head)
export interface ItemRule {
  match: RegExp;
  order?: number;
  excludes?: string[];
  excludesItem?: RegExp;
  front?: string;
  // Another picture that belongs to it: a part behind her (order), or stones that keep their own colour.
  also?: { id: string; order?: number; plain?: true };
  // Worn together with an item that covers it: drawn at this order, or as this other item. The
  // first that fits counts.
  under?: { with: RegExp; order?: number; as?: string }[];
  overLeotard?: number; // draw order with a leotard on: trousers go over it, but under a dress
  overLeotardWith?: RegExp; // ... only together with one of these
}
const OPEN_MOUTHS = ['open', 'o', 'tongue', 'grin'];
export const ITEM_RULES: ItemRule[] = [
  // Its straps would show beside those of what she wears over it.
  ...['under_vest', 'under_legs'].map((id) => ({
    match: new RegExp(`^${id}$`),
    under: [{ with: /^(top|tshirt|dress|leotard)_/, as: `${id}_low` }],
  })),
  // A tutu draws above a leotard and would cut across the dress. Keep only this
  // skirt conflict, leaving shorts and leggings underneath the dress.
  { match: /^dress_/, excludes: ['tops'], excludesItem: /^skirt_tutu/ },
  // Under a jacket or a long top the tutu sits lower, so it comes out below the hem and not beside it.
  {
    match: /^skirt_tutu/,
    order: 55,
    under: [{ with: /^(jacket_|top_(jul|sailor|sport)|tshirt_)/, as: 'skirt_tutu_low' }],
  },
  { match: /^(pants|shorts)_/, overLeotard: 52 },
  // Leggings go under a leotard, but with a top or a jacket over it only its lowest corner would show,
  // and that looks like underpants.
  { match: /^leggings_/, overLeotard: 52, overLeotardWith: /^(tshirt|top|jacket)_/ },
  // A dress to the floor covers the shoes, and long trousers the top of the knee socks.
  // The back of a wide shaft goes behind her leg, or it cuts a piece off it.
  {
    match: /^shoes_boots$/,
    order: 15,
    front: 'shoes_boots_front',
    under: [{ with: /^dress_lucia/, order: 48 }],
  },
  {
    match: /^shoes_snow$/,
    order: 15,
    front: 'shoes_snow_front',
    under: [{ with: /^dress_lucia/, order: 48 }],
  },
  { match: /^(shoes|skates)_/, under: [{ with: /^dress_lucia/, order: 48 }] },
  // Socks go round the end of the leggings: behind them their edge stands out like small horns.
  // The same with tight joggers. Jeans hide the frill in their cuff.
  {
    match: /^socks_(frill|ankle)/,
    under: [
      { with: /^(leggings_|pants_jogger)/, order: 41 },
      { with: /^pants_/, as: 'socks_ankle' },
    ],
  },
  {
    match: /^socks_knee/,
    under: [
      { with: /^(leggings_|pants_jogger)/, as: 'socks_ankle', order: 41 },
      { with: /^pants_/, as: 'socks_ankle' },
    ],
  },
  // Round the sleeve of a jacket, and up under a padded one.
  {
    match: /^wristbands$/,
    under: [
      { with: /^jacket_cloud/, order: 69 },
      { with: /^jacket_(track|varsity)/, as: 'wristbands_wide' },
    ],
  },
  // Lip colour goes round an open mouth, not over teeth and tongue.
  {
    match: /^lips_/,
    under: OPEN_MOUTHS.map((m) => ({
      with: new RegExp(`^mouth_${m}$`),
      as: `lips_on_${m}`,
    })),
  },
  // The bag itself is on her back, the straps in front.
  { match: /^bag_backpack$/, also: { id: 'bag_backpack_back', order: 15 } },
  // Leg warmers go outside the trousers.
  { match: /^socks_legwarmers/, under: [{ with: /^(leggings|pants)_/, order: 41 }] },
  // Its brim goes round behind her head, behind the hair too.
  { match: /^hat_sun$/, order: 5, front: 'hat_sun_front' },
];

const HIGH_SHOES = /^(shoes_(boots|snow|high|sneakers)|skates_)/;
// What hides a thing. It comes off when she tries the thing on in Butiken or gets it as a present, so
// what is new always shows. In Garderob she chooses herself what goes over what, and is told where
// the thing went (UNDER, by the layer of what hides it).
// `partly`: a good part still shows, so in Garderob there is nothing to tell. `and`: so it does unless
// she wears one of these too.
const COVERS: { match: RegExp; by: RegExp; partly?: true; and?: RegExp }[] = [
  { match: /^(top|tshirt|leotard)_/, by: /^jacket_/ },
  { match: /^dress_/, by: /^jacket_/, partly: true },
  { match: /^leotard_/, by: /^top_jul/ },
  { match: /^leotard_(basic|sleeveless)/, by: /^(tshirt_|top_(sailor|sport|bow))/ },
  { match: /^shorts_gym/, by: /^top_(sailor|sport)/ },
  { match: /^wristbands/, by: /^jacket_cloud/ },
  { match: /^(shorts|skirt)_/, by: /^dress_/ },
  { match: /^(leggings|pants)_/, by: /^dress_(lucia|rose)/ },
  { match: /^socks_knee/, by: /^dress_lucia/ },
  { match: /^socks_knee/, by: /^dress_rose/, partly: true },
  { match: /^socks_(ankle|frill)/, by: HIGH_SHOES },
  { match: /^socks_knee/, by: /^(leggings|pants)_/, and: HIGH_SHOES },
];

const UNDER: Record<string, string> = {
  outerwear: 'Under jackan',
  tops: 'Under tröjan',
  onepiece: 'Under klänningen',
  bottoms: 'Under byxorna',
  shoes: 'I skorna',
};

export function hiddenUnder(look: Record<string, { item: string }>, itemId: string) {
  const worn = Object.entries(look);
  const wears = (which: RegExp) => worn.find(([, w]) => which.test(w.item));
  for (const c of COVERS) {
    if (!c.match.test(itemId) || c.partly || (c.and && !wears(c.and))) continue;
    const over = wears(c.by);
    if (over) return UNDER[over[0]];
  }
  return undefined;
}

export function covers(over: string, itemId: string): boolean {
  return COVERS.some((c) => c.match.test(itemId) && c.by.test(over));
}

export function itemRule(itemId: string): ItemRule | undefined {
  return ITEM_RULES.find((r) => r.match.test(itemId));
}

// Draw order of a worn item: its rule's order, else its layer's order.
export function drawOrder(layer: string, itemId: string): number {
  return itemRule(itemId)?.order ?? layerOrder(layer);
}

export function layerOfCategory(category: string): string | undefined {
  return wardrobe.categories.find((c) => c.id === category)?.layer;
}

export function layerOrder(layer: string): number {
  return LAYERS.find((l) => l.id === layer)?.order ?? 0;
}

// Pictures an item turns into, never worn by themselves.
const PARTS = [
  'skirt_tutu_low',
  'wristbands_wide',
  'under_vest_low',
  'under_legs_low',
  ...OPEN_MOUTHS.map((m) => `lips_on_${m}`),
];

export const isPart = (id: string): boolean => PARTS.includes(id);

export function wardrobeItems(manifest: AssetManifest | undefined): AssetEntry[] {
  const parts = new Set(ITEM_RULES.flatMap((r) => [r.front, r.also?.id]).concat(PARTS));
  return (manifest?.assets ?? []).filter(
    (a) =>
      a.category !== 'base' &&
      a.category !== 'hair_back' &&
      !parts.has(a.id) &&
      layerOfCategory(a.category) !== undefined,
  );
}

// Every art file a worn item may need: the item, its front part, and for a hairstyle its back
// part, the bald base and the style it turns into under a hat.
export function itemArt(id: string): string[] {
  const { front, also, under } = itemRule(id) ?? {};
  if (!id.startsWith('hair_'))
    return [id, front, also?.id, ...(under ?? []).map((u) => u.as)].filter((i) => i !== undefined);
  const styles = UNDER_HAT[id] ? [id, UNDER_HAT[id]] : [id];
  return [BALD_BASE_ID, ...styles.flatMap((s) => [s, hairBackId(s)])];
}

// ... and of a hairstyle with coloured strands: where they are.
export function strandArt(id: string, strands?: Strands): string[] {
  if (!strands || !Object.keys(strands).length) return [];
  return [id, ...(UNDER_HAT[id] ? [UNDER_HAT[id]] : [])].flatMap((s) => [
    strandsId(s),
    strandsId(hairBackId(s)),
  ]);
}

// One image of the dressed gymnast. `layer` is the wardrobe layer the item is worn in.
export interface DrawnLayer {
  key: string;
  layer: string;
  order: number;
  tint?: number;
  amount?: number;
  strands?: Strands; // coloured ones, drawn over it (ui/strands.ts)
}

// The gymnast as images, back to front, base body included. `has` tells whether the art of an id
// is loaded; a hairstyle that is not complete yet leaves the master with its painted hair.
export function drawnLayers(
  outfit: Record<string, { item: string; tint?: number; amount?: number; strands?: Strands }>,
  has: (id: string) => boolean,
): DrawnLayer[] {
  const out: DrawnLayer[] = [];
  const hair = outfit[HAIR_LAYER];
  let body = BASE_BODY_ID;
  if (hair) {
    const hat = outfit.acc_head?.item.startsWith('hat_') && has(outfit.acc_head.item);
    const complete = (id?: string) => !!id && has(id) && has(hairBackId(id)) && has(BALD_BASE_ID);
    const low = hat ? UNDER_HAT[hair.item] : undefined;
    const style = complete(low) ? low! : hair.item;
    if (complete(style)) {
      const tint = hair.tint ?? HAIR_DEFAULT_TINT;
      body = BALD_BASE_ID;
      const { strands } = hair;
      out.push(
        {
          key: hairBackId(style),
          layer: 'hair_back',
          order: layerOrder('hair_back'),
          tint,
          strands,
        },
        { key: style, layer: HAIR_LAYER, order: layerOrder(HAIR_LAYER), tint, strands },
      );
    }
  }
  if (has(body)) out.push({ key: body, layer: 'body', order: layerOrder('body') });
  for (const [layer, w] of Object.entries(outfit)) {
    if (layer === HAIR_LAYER || layer === 'hair_back' || !has(w.item)) continue;
    const { amount } = w;
    const wornWith = (u: { with: RegExp }) =>
      Object.values(outfit).find((o) => u.with.test(o.item) && has(o.item))?.item;
    const covered = itemRule(w.item)?.under?.find(wornWith);
    const key = covered?.as && has(covered.as) ? covered.as : w.item;
    const tint = colourOf(w.item, w.tint);
    const leotard = outfit.onepiece?.item.startsWith('leotard_');
    const overLeotard = (id: string) => {
      const rule = leotard ? itemRule(id) : undefined;
      const only = rule?.overLeotardWith;
      return !only || wornWith({ with: only }) ? rule?.overLeotard : undefined;
    };
    const over = overLeotard(key);
    // What goes round trousers that are over the leotard goes there too.
    const lifted = covered?.order === 41 && overLeotard(wornWith(covered)!);
    const order = lifted ? lifted + 1 : covered?.order;
    out.push({
      key,
      layer,
      order: order || over || drawOrder(layer, key),
      tint,
      amount,
    });
    const front = itemRule(key)?.front;
    if (front && has(front))
      out.push({
        key: front,
        layer,
        order: order || layerOrder(layer),
        tint,
        amount,
      });
    const also = itemRule(key)?.also;
    if (also && has(also.id))
      out.push({
        key: also.id,
        layer,
        order: also.order ?? (order || over || drawOrder(layer, key)),
        tint: also.plain ? undefined : tint,
        amount,
      });
  }
  return out.sort((a, b) => a.order - b.order);
}

// Resolves a layer region (anchor expressions) to a rectangle in master pixels.
export function layerRegion(layerId: string, anchors: Anchors) {
  const layer = LAYERS.find((l) => l.id === layerId);
  const b = anchors.bbox;
  const refs: Record<string, Record<string, number>> = {
    ...anchors.points,
    bbox: { left: b.x, right: b.x + b.w - 1, top: b.y, bottom: b.y + b.h - 1 },
  };
  const resolve = (e: string | number): number => {
    if (typeof e === 'number') return e;
    const m = /^([A-Za-z]+)\.([a-z]+)([+-]\d+)?$/.exec(e);
    return m ? (refs[m[1]]?.[m[2]] ?? 0) + Number(m[3] ?? 0) : 0;
  };
  const r = layer?.region ?? { top: 0, bottom: 1536, left: 0, right: 1024 };
  const left = Math.max(0, resolve(r.left));
  const top = Math.max(0, resolve(r.top));
  return {
    x: left,
    y: top,
    w: Math.min(1024, resolve(r.right)) - left,
    h: Math.min(1536, resolve(r.bottom)) - top,
  };
}
