// Hairstyles. A style is two manifest items painted by scripts/art/hair: `<id>` (category
// hair_front: crown, fringe, locks over the shoulders) and `<id>_back` (hair_back: what hangs behind
// the body). The save holds only the front id, with its colour. A new style is a function in
// scripts/art/hair/styles.py; it shows up in the Frisyr tab through the manifest.

export const HAIR_LAYER = 'hair_front';

// The master without its painted hair. Drawn instead of the master when a hairstyle is worn.
export const BALD_BASE_ID = 'base_bald';

// The style and colour the master is painted with: what a gymnast without a chosen style has.
export const HAIR_DEFAULT = 'hair_bun';
export const HAIR_DEFAULT_TINT = 0xa1573f;

export const hairBackId = (id: string): string => `${id}_back`;

// Which strand of the style each pixel belongs to (scripts/art/hair, src/ui/strands.ts), for a layer.
export const strandsId = (layerId: string): string => `${layerId}_strands`;
// The strands she has coloured, by number. The same number is the same place in every style.
export type Strands = Record<string, number>;

// Styles with volume on top of the head turn into a low one under a hat (hat_*).
export const UNDER_HAT: Record<string, string> = {
  hair_ponytail: 'hair_ponytail_low',
  hair_bun_top: 'hair_bun',
  hair_buns_space: 'hair_buns_low',
};

// Hair colours: natural ones first, then the fun ones.
export const HAIR_PALETTE: number[] = [
  0x453c4a,
  0x6b4238,
  0x8f5140,
  HAIR_DEFAULT_TINT,
  0xd0905e,
  0xe8b874,
  0xffd98f,
  0xfff0cc,
  0xb8483a,
  0xe0663c,
  0xffa060,
  0xd8d3e0,
  0xffa3cf,
  0xff69ad,
  0xd84f9a,
  0xd0a6ff,
  0x9d73ff,
  0x8fc0ff,
  0x4f86ff,
  0x6fe3dc,
  0x7fdc8c,
  0xffe862,
  0xff6f6f,
  0xffffff,
];
