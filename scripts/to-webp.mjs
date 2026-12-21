// Converts shipped PNG art (not the master, not wardrobe layers: validate:art reads those as PNG)
// to lossy WebP with alpha, updates the manifest `file` paths and removes the PNG from
// public/assets. The raw sources in assets/source/ stay untouched. Re-run after shipping new art
// (scripts/art/ship.mjs writes PNG). Needs ImageMagick (`magick` or `convert`) or `cwebp`.
//
// Usage: node scripts/to-webp.mjs [--dry]
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';

const ROOT = 'public/assets';
const CATEGORIES = new Set([
  'backdrops',
  'pets',
  'furniture',
  'equipment',
  'exterior',
  'icons',
  'ui',
  'food',
  'toys',
  'petstuff',
  'trophies',
]);
const QUALITY = '85';
const MIN_SAVING = 0.2; // keep the PNG when WebP saves less than this share
const dry = process.argv.includes('--dry');

function has(cmd) {
  try {
    execFileSync(cmd, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const encoder = has('cwebp')
  ? (src, out) =>
      execFileSync('cwebp', ['-quiet', '-q', QUALITY, '-alpha_q', '100', '-m', '6', src, '-o', out])
  : ['magick', 'convert'].some(has)
    ? (src, out) =>
        execFileSync(has('magick') ? 'magick' : 'convert', [
          src,
          '-quality',
          QUALITY,
          '-define',
          'webp:method=6',
          '-define',
          'webp:alpha-quality=100',
          out,
        ])
    : null;
if (!encoder) throw new Error('No WebP encoder found (install ImageMagick or cwebp).');

const manifestPath = `${ROOT}/manifest.json`;
const manifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
let before = 0;
let after = 0;
for (const a of manifest.assets) {
  if (!CATEGORIES.has(a.category) || !a.file.endsWith('.png')) continue;
  const src = `${ROOT}/${a.file}`;
  const file = a.file.replace(/\.png$/, '.webp');
  const out = `${ROOT}/${file}`;
  encoder(src, out);
  const size = statSync(src).size;
  const webp = statSync(out).size;
  if (webp > size * (1 - MIN_SAVING)) {
    rmSync(out);
    console.log(`keep ${a.file} (${size} -> ${webp})`);
    continue;
  }
  before += size;
  after += webp;
  console.log(`${a.file}: ${Math.round(size / 1024)} KB -> ${Math.round(webp / 1024)} KB`);
  if (dry) {
    rmSync(out);
    continue;
  }
  rmSync(src);
  a.file = file;
}
if (!dry) writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log(`total ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`);
