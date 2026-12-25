// Small pictures of every wardrobe layer (public/assets/thumbs/<id>.webp) for the lists in Garderob
// and Butiken. The layers themselves are 1024x1536 (6 MB each in the phone's memory), so only what
// a gymnast wears is loaded in full size. Run after adding or changing wardrobe art; validate:art
// checks it.
//
// Also the layers as the game loads them (public/assets/layers/<id>.<version>.webp, lossless): most of a
// 1024x1536 picture is empty, so only the part with something on it is kept, and where that part lies
// on the master goes to src/data/layerBoxes.json. A phone keeps files by name, so a changed picture
// gets a new name. The PNG files stay the originals.
//
// Usage: npm run art:thumbs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { readPng, alphaOf } from './lib.mjs';

const ROOT = 'public/assets';
const SIZE = 220; // longest side of a piece of clothing
const { faceRegion, hairRegion } = JSON.parse(readFileSync('src/data/wardrobe.json', 'utf-8'));
const FACE = new Set(['eyes', 'brows', 'mouth', 'eyeshadow', 'blush', 'lips', 'facepaint']);

// The visible part. A bracelet on each wrist, or a clip on each side of the head, would be two dots
// far apart: then the left one of the pair fills the picture.
function visible(png) {
  const alpha = alphaOf(png);
  const box = (from, to) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -1, -1];
    for (let y = 0; y < png.height; y++)
      for (let x = from; x <= to; x++) {
        if (alpha[y * png.width + x] < 32) continue;
        [x0, x1] = [Math.min(x0, x), Math.max(x1, x)];
        [y0, y1] = [Math.min(y0, y), Math.max(y1, y)];
      }
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  const all = box(0, png.width - 1);
  if (all.w <= all.h * 2.5) return all;
  const middle = Math.round(all.x + all.w / 2);
  const half = box(all.x, middle);
  return half.x + half.w > middle - all.w * 0.1 ? all : half;
}

// Everything that is not empty, with a little air so that its edge stays soft, on a grid of 8 pixels so
// that the game can halve it (three times) and get the same pixels as from the whole picture.
const AIR = 4;
const GRID = 8;
function filled(png) {
  const alpha = alphaOf(png);
  let [x0, y0, x1, y1] = [png.width, png.height, 0, 0];
  for (let y = 0; y < png.height; y++)
    for (let x = 0; x < png.width; x++) {
      if (!alpha[y * png.width + x]) continue;
      [x0, x1] = [Math.min(x0, x), Math.max(x1, x + 1)];
      [y0, y1] = [Math.min(y0, y), Math.max(y1, y + 1)];
    }
  const low = (v) => Math.max(0, Math.floor((v - AIR) / GRID) * GRID);
  const high = (v, end) => Math.min(end, Math.ceil((v + AIR) / GRID) * GRID);
  const [x, y] = [low(x0), low(y0)];
  return [x, y, high(x1, png.width) - x, high(y1, png.height) - y];
}

const manifest = JSON.parse(readFileSync(`${ROOT}/manifest.json`, 'utf-8'));
const boxes = {};
const sha = (file) => createHash('sha1').update(readFileSync(file)).digest('hex');
rmSync(`${ROOT}/layers`, { recursive: true, force: true });
mkdirSync(`${ROOT}/layers`, { recursive: true });
for (const a of manifest.assets.filter((x) => /^(wardrobe|base)\//.test(x.file))) {
  const src = `${ROOT}/${a.file}`;
  const [x, y, w, h] = filled(readPng(src));
  const version = sha(src).slice(0, 6);
  boxes[a.id] = { x, y, w, h, version };
  const lossless = ['-define', 'webp:lossless=true', '-define', 'webp:method=6'];
  const crop = ['-crop', `${w}x${h}+${x}+${y}`, '+repage'];
  execFileSync('convert', [src, ...crop, ...lossless, `${ROOT}/layers/${a.id}.${version}.webp`]);
}
writeFileSync('src/data/layerBoxes.json', JSON.stringify(boxes, null, 2) + '\n');
mkdirSync(`${ROOT}/thumbs`, { recursive: true });
const made = {};
// Where on her a shoe or the sun hat was cut out, to show the foot in it or its inside (ui/art.ts).
const worn = {};
for (const a of manifest.assets.filter((x) => x.file.startsWith('wardrobe/'))) {
  const src = `${ROOT}/${a.file}`;
  const r = a.category.startsWith('hair_')
    ? hairRegion
    : FACE.has(a.category)
      ? faceRegion
      : visible(readPng(src));
  if (a.category === 'shoes' || a.id === 'hat_sun') worn[a.id] = [r.x, r.y, r.w, r.h];
  const whole = r === hairRegion || r === faceRegion;
  const args = [src, '-crop', `${r.w}x${r.h}+${r.x}+${r.y}`, '+repage'];
  if (!whole) args.push('-resize', `${SIZE}x${SIZE}>`);
  else if (r === hairRegion) args.push('-resize', '50%');
  args.push('-quality', '88', '-define', 'webp:alpha-quality=100', '-define', 'webp:method=6');
  execFileSync('convert', [...args, `${ROOT}/thumbs/${a.id}.webp`]);
  made[a.id] = sha(src).slice(0, 12);
}
writeFileSync('assets/source/thumbs.json', JSON.stringify(made, null, 2) + '\n');
writeFileSync('src/data/pictureBoxes.json', JSON.stringify(worn, null, 2) + '\n');
console.log(`${Object.keys(made).length} small pictures`);
