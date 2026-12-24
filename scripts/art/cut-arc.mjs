// Cuts eye shadow along the soft arc of `shadow_soft`, so it ends over the lid of every eye picture
// and not in a ragged line around the lashes of the default eyes. Run after extract-makeup.mjs
// (without --cut-eyes).
//
// Usage: node scripts/art/cut-arc.mjs shadow_wing
import { readPng, writePng } from './lib.mjs';

const DIR = 'public/assets/wardrobe/eyeshadow/';
const file = `${DIR}${process.argv[2]}_tint.png`;
const arc = readPng(`${DIR}shadow_soft_tint.png`);
const out = readPng(file);
const { width: W, height: H } = out;
const FADE = 4; // px
const SMOOTH = 5; // columns on each side
const SLOPE = 0.6; // past the ends of an arc the line goes on downwards

// The lowest visible row of the arc in every column, one arc per eye.
const arcs = [];
for (let x = 0; x < W; x++) {
  let y = H - 1;
  while (y >= 0 && arc.data[(y * W + x) * 4 + 3] < 110) y--;
  if (y < 0) continue;
  if (arcs.at(-1)?.at(-1).x === x - 1) arcs.at(-1).push({ x, y });
  else arcs.push([{ x, y }]);
}
const gap = (a, x) => Math.max(a[0].x - x, x - a.at(-1).x, 0);
const row = (x) => {
  const a = arcs.reduce((p, q) => (gap(q, x) < gap(p, x) ? q : p));
  const at = Math.min(a.length - 1, Math.max(0, x - a[0].x));
  return a[at].y + gap(a, x) * SLOPE;
};
for (let x = 0; x < W; x++) {
  let line = 0;
  for (let d = -SMOOTH; d <= SMOOTH; d++) line += row(x + d) / (2 * SMOOTH + 1);
  for (let y = 0; y < H; y++) {
    const i = (y * W + x) * 4 + 3;
    const v = Math.round(out.data[i] * Math.max(0, Math.min(1, (line + 1 - y) / FADE)));
    out.data[i] = v < 6 ? 0 : v;
  }
}
writePng(file, out);
