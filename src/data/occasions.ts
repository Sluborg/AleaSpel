// Clothing occasions: a gymnast has one look per occasion (clothes, shoes, make-up, accessories),
// while face and hair are shared. Scenes pick the occasion: Klubbstugan = chill, Mitt gym =
// träning, Tävlingar = tävling, Mina hus and Laget = vardag, events = fest.
import type { Gymnast, WornItem } from '../services/SaveService';
import { colourOf } from './colours';
import { HAIR_LAYER } from './hair';
import { FACE_CATEGORIES } from './wardrobe';

export interface Occasion {
  id: string;
  name: string; // Swedish
  icon: string;
}

export const OCCASIONS: Occasion[] = [
  { id: 'vardag', name: 'Vardag', icon: '🏠' },
  { id: 'traning', name: 'Träning', icon: '🤸' },
  { id: 'fest', name: 'Fest', icon: '🎉' },
];

export const DEFAULT_OCCASION = 'vardag';

// Looks that are put aside for now (Stefan 2026-12-23: too many to choose from): the scenes that ask
// for them show another one. What she saved in them stays in the save. To bring one back, take it
// out of here and put its row in OCCASIONS ('Tävling', 'Chill').
const INSTEAD: Record<string, string> = { tavling: 'traning', chill: 'vardag' };
const shown = (occasion: string) => INSTEAD[occasion] ?? occasion;

// Layers that are part of the shared look (face and hair). Everything else belongs to an occasion.
const SHARED_LAYERS = new Set(['body', 'eyes', 'brows', 'mouth', 'hair_back', 'hair_front']);

export function isSharedLayer(layer: string): boolean {
  return SHARED_LAYERS.has(layer);
}

// The look for an occasion, falling back to vardag and then to the shared outfit's clothes.
export function lookOf(gymnast: Gymnast, occasion: string): Record<string, WornItem> {
  const looks = gymnast.looks ?? {};
  const own = looks[shown(occasion)] ?? looks[DEFAULT_OCCASION];
  if (own) return own;
  return Object.fromEntries(Object.entries(gymnast.outfit).filter(([l]) => !isSharedLayer(l)));
}

// The complete outfit to draw: shared face and hair plus the occasion's look.
export function outfitFor(gymnast: Gymnast, occasion: string): Record<string, WornItem> {
  const shared = Object.fromEntries(
    Object.entries(gymnast.outfit).filter(([l]) => isSharedLayer(l)),
  );
  const hair = shared[HAIR_LAYER];
  const strands = hair && gymnast.strands?.[hair.item];
  if (strands) shared[HAIR_LAYER] = { ...hair, strands };
  return { ...shared, ...lookOf(gymnast, occasion) };
}

// ... and what is under it. Until she chooses something there herself: a top and short shorts in the
// colour of what she wears over them, or the grey suit when she wears nothing else. A leotard needs
// nothing.
const CLOTHES = ['tops', 'onepiece', 'bottoms', 'outerwear'];
export function dressedIn(gymnast: Gymnast, occasion: string): Record<string, WornItem> {
  const outfit = outfitFor(gymnast, occasion);
  if (outfit.undersuit) return outfit;
  if (!CLOTHES.some((l) => outfit[l]))
    return { ...outfit, undersuit: { item: 'under_full', tint: 0xd4d4d4 } };
  const over = outfit.tops ?? outfit.onepiece;
  if (!outfit.tops && over?.item.startsWith('leotard_')) return outfit;
  // Her tummy shows under a short top: not as if the top went on.
  const same = over && over.item !== 'top_crop';
  // Short white shorts under a jumper or a jacket look like underwear: dark ones do not.
  const bare = !outfit.bottoms && (over ? over.item === 'top_jul' : true);
  const tint = (same && colourOf(over.item, over.tint)) || (bare ? 0x3a3a4a : 0xffffff);
  return { ...outfit, undersuit: { item: 'under_vest', tint } };
}

// The same gymnast without hat and glasses, while she works on the face: they hide brows and eyes, and
// a hat changes the hair under it. They stay in the look.
export function bareHead(gymnast: Gymnast, occasion: string): Gymnast {
  const look = { ...lookOf(gymnast, occasion) };
  delete look.acc_head;
  delete look.acc_face;
  return { ...gymnast, looks: { ...gymnast.looks, [shown(occasion)]: look } };
}

// Only what is on her head as a small picture: her hair, her face and her make-up.
export function headLook(gymnast: Gymnast, occasion: string): Record<string, WornItem> {
  return Object.fromEntries(
    Object.entries(outfitFor(gymnast, occasion)).filter(
      ([layer]) => layer === HAIR_LAYER || FACE_CATEGORIES.has(layer),
    ),
  );
}

// The record to write a layer into for an occasion; creates the look from its fallback first.
export function lookTarget(gymnast: Gymnast, occasion: string, layer: string) {
  if (isSharedLayer(layer)) return gymnast.outfit;
  const id = shown(occasion);
  gymnast.looks ??= {};
  // Copies of the things too: a colour changed in one look stays there.
  gymnast.looks[id] ??= structuredClone(lookOf(gymnast, id));
  return gymnast.looks[id];
}
