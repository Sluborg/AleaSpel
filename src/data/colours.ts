// The colours clothes come in, and the colour each piece has before she chooses one herself.
// Every hue in a light, a medium and a strong shade (that is also how colour strength is chosen),
// then neutrals.
const HUES = {
  pink: 0xff6fae,
  rose: 0xff4f7b,
  orange: 0xff8a3d,
  yellow: 0xffd84d,
  green: 0x7ed957,
  teal: 0x3fd0c9,
  blue: 0x5aa9ff,
  purple: 0x8f7bff,
  lilac: 0xc77dff,
  brown: 0xb07a4f,
};
const mix = (a: number, b: number, t: number) => {
  const ch = (c: number, sh: number) => (c >> sh) & 255;
  const m = (sh: number) => Math.round(ch(a, sh) + (ch(b, sh) - ch(a, sh)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
};
type Hue = keyof typeof HUES;
const light = (h: Hue) => mix(HUES[h], 0xffffff, 0.55);
// A light orange is the colour of her skin: in a suit like that she looks bare. So that one is a little
// stronger, also on what she coloured before that.
const LIKE_SKIN = light('orange');
const APRICOT = 0xffae70;
const strong = (h: Hue) => mix(HUES[h], 0x000000, 0.35);
const hues = Object.keys(HUES) as Hue[];
const [WHITE, SILVER, GREY] = [0xffffff, 0xd9d9e0, 0x9aa0a6];

export const PALETTE: number[] = [
  ...hues.map((h) => (h === 'orange' ? APRICOT : light(h))),
  ...hues.map((h) => HUES[h]),
  ...hues.map(strong),
  WHITE,
  SILVER,
  GREY,
  0x5c5c6e,
  0x3a3a4a,
  0x1e1e28,
];

// A new tintable piece gets a row here, else it is white until she colours it.
const FIRST_COLOUR: Record<string, number> = {
  leotard_basic: HUES.pink,
  leotard_longsleeve: HUES.purple,
  leotard_sleeveless: strong('rose'), // no new girl starts in it, the plain one looks just like it
  dress_basic: light('lilac'),
  dress_party: HUES.lilac,
  dress_pleated: light('teal'),
  dress_rose: HUES.rose,
  tshirt_basic: HUES.yellow,
  top_crop: light('pink'),
  top_sailor: light('blue'),
  top_bow: light('rose'),
  top_sport: HUES.teal,
  shorts_gym: HUES.blue,
  leggings_basic: HUES.purple,
  shorts_bike: strong('lilac'),
  skirt_tutu: light('pink'),
  pants_denim: strong('blue'),
  pants_jogger: light('purple'),
  shorts_ruffle: HUES.orange,
  jacket_track: HUES.teal,
  jacket_cloud: light('blue'),
  jacket_varsity: HUES.rose,
  jacket_frost: light('purple'),
  under_sleeves: light('pink'),
  under_legs: light('purple'),
  under_full: light('teal'),
  slippers_gym: light('pink'),
  shoes_ballet: HUES.pink,
  shoes_boots: HUES.lilac,
  shoes_gym: HUES.blue,
  shoes_sandals: light('brown'),
  shoes_sneakers: HUES.rose,
  shoes_strap: strong('rose'),
  shoes_high: HUES.yellow,
  skates_frost: light('blue'),
  socks_ankle: light('yellow'),
  socks_frill: light('pink'),
  socks_knee: light('lilac'),
  socks_legwarmers: light('rose'),
  bag_small: HUES.orange,
  bag_heart: HUES.rose,
  bag_bunny: light('pink'),
  bag_backpack: HUES.blue,
  bag_tote: light('yellow'),
  bow_hair: HUES.pink,
  bow_big: HUES.rose,
  headband_flowers: light('pink'),
  headband_basic: HUES.blue,
  clip_star: HUES.yellow,
  hat_beanie: HUES.teal,
  hat_sun: light('yellow'),
  headband_cat: strong('purple'),
  headband_bunny: light('pink'),
  hat_frost: light('blue'),
  glasses_round: strong('brown'),
  glasses_heart: HUES.pink,
  glasses_square: 0x3a3a4a,
  glasses_sun: 0x3a3a4a,
  medal_gold: HUES.yellow,
  necklace_heart: HUES.pink,
  necklace_star: HUES.yellow,
  scarf_frost: light('lilac'),
  wristbands: HUES.green,
  bracelet_beads: light('teal'),
  wrist_scrunchie: HUES.lilac,
  wrist_watch: HUES.purple,
  mittens_frost: HUES.rose,
};

// The colour a piece is drawn in: the one she chose, else its own first one.
export function colourOf(item: string, chosen?: number): number | undefined {
  return chosen === undefined ? FIRST_COLOUR[item] : chosen === LIKE_SKIN ? APRICOT : chosen;
}

// The colour in `palette` that looks most like `colour` (one from the start of the game may not be a dot).
export function nearestColour(palette: number[], colour: number | undefined): number | undefined {
  if (colour === undefined || palette.includes(colour)) return colour;
  const rgb = (c: number) => [c >> 16, (c >> 8) & 255, c & 255];
  const [r, g, b] = rgb(colour);
  const far = (c: number) => {
    const [x, y, z] = rgb(c);
    return Math.hypot(x - r, y - g, z - b);
  };
  return palette.reduce((a, c) => (far(c) < far(a) ? c : a));
}
