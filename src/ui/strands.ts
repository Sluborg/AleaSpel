import type Phaser from 'phaser';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import { BALD_BASE_ID, hairBackId, strandsId, type Strands } from '../data/hair';
import { drawLayer, layerLike, layerPlace } from './layerPixels';

// Coloured strands. Every layer of a hairstyle has a map (scripts/art/hair, `strand_map`) that says
// which strand each pixel belongs to: red = its number x STEP, green = how much of the pixel she can
// colour. The layer is then drawn in all its colours at once.
const STEP = 16;
type Region = { x: number; y: number; w: number; h: number }; // in master pixels
type Source = HTMLImageElement | HTMLCanvasElement;

interface StrandMap extends Region {
  data: Uint8ClampedArray;
}

function mapOf(scene: Phaser.Scene, layerId: string): StrandMap | undefined {
  const id = strandsId(layerId);
  if (!scene.textures.exists(id)) return undefined;
  const { assets } = scene.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest;
  const [x, y] = assets.find((a) => a.id === id)?.at ?? [0, 0];
  const image = scene.textures.get(id).getSourceImage() as Source;
  const { width: w, height: h } = image;
  const c = canvas(w, h);
  c.drawImage(image, 0, 0);
  return { x, y, w, h, data: c.getImageData(0, 0, w, h).data };
}

function canvas(width: number, height: number): CanvasRenderingContext2D {
  const made = Object.assign(document.createElement('canvas'), { width, height });
  return made.getContext('2d', { willReadFrequently: true })!;
}

const css = (tint: number) => '#' + tint.toString(16).padStart(6, '0');

// The hair in `source`, which shows `from` of the master, in her colour `tint` and with her strands.
export function strandsPicture(
  scene: Phaser.Scene,
  layerId: string,
  strands: Strands | undefined,
  tint: number | undefined,
  source: Source,
  from: Region,
): HTMLCanvasElement | undefined {
  const map = strands && Object.keys(strands).length ? mapOf(scene, layerId) : undefined;
  if (!strands || !map) return undefined;
  const own = tint ?? 0xffffff;
  // The colour of every pixel, a little soft where two strands meet.
  const { data, w, h } = map;
  const paint = canvas(w, h);
  const img = paint.createImageData(w, h);
  const at = (i: number) => strands[data[i] / STEP] ?? own;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i += 4) {
      const mine = at(i);
      let [r, g, b, count] = [0, 0, 0, 0];
      for (let dy = y ? -1 : 0; dy <= (y < h - 1 ? 1 : 0); dy++)
        for (let dx = x ? -1 : 0; dx <= (x < w - 1 ? 1 : 0); dx++) {
          const j = i + (dy * w + dx) * 4;
          if (!data[j] && j !== i) continue; // beside the hair
          const c = data[j] ? at(j) : mine;
          r += c >> 16;
          g += (c >> 8) & 255;
          b += c & 255;
          count++;
        }
      const part = data[i + 1] / 255;
      const mix = (sum: number, base: number) => (sum / count) * part + base * (1 - part);
      img.data[i] = mix(r, own >> 16);
      img.data[i + 1] = mix(g, (own >> 8) & 255);
      img.data[i + 2] = mix(b, own & 255);
      img.data[i + 3] = 255;
    }
  paint.putImageData(img, 0, 0);
  const { width, height } = source;
  const [sx, sy] = [width / from.w, height / from.h];
  const out = document.createElement('canvas');
  Object.assign(out, { width, height });
  const c = out.getContext('2d')!;
  c.fillStyle = css(own);
  c.fillRect(0, 0, width, height);
  c.imageSmoothingQuality = 'high';
  c.drawImage(paint.canvas, (map.x - from.x) * sx, (map.y - from.y) * sy, w * sx, h * sy);
  // The light and the shadows of the hair, and its edge.
  c.globalCompositeOperation = 'multiply';
  c.drawImage(source, 0, 0);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(source, 0, 0);
  return out;
}

// The same as a texture that lies where the layer `key` lies on the master. Draw it instead of that
// layer, with no tint. Undefined without strands.
export function strandsTexture(
  scene: Phaser.Scene,
  key: string,
  strands?: Strands,
  tint?: number,
): string | undefined {
  if (!strands) return undefined;
  const sort = Object.entries(strands).map(([n, colour]) => `${n}.${colour.toString(16)}`);
  const name = `${key}@strands-${[tint?.toString(16), ...sort].join('-')}`;
  if (scene.textures.exists(name)) return name;
  const source = scene.textures.get(key).getSourceImage() as Source;
  const picture = strandsPicture(scene, key, strands, tint, source, layerPlace(scene, key));
  if (!picture) return undefined;
  return layerLike(scene, name, key, (c) => c.drawImage(picture, 0, 0)) ? name : undefined;
}

// The strands of a style as she sees them from the front, to find the one under a finger. What hangs
// behind her counts only where neither her hair nor she is in front of it.
const AREA: Region = { x: 180, y: 30, w: 664, h: 900 }; // where hair can be, as in paint.py
export class StrandFinder {
  private readonly seen: Uint8Array;
  private readonly part: Uint8Array; // how much of the pixel
  readonly numbers: number[]; // the ones that can be seen, from left to right

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly style: string,
  ) {
    this.seen = new Uint8Array(AREA.w * AREA.h);
    this.part = new Uint8Array(AREA.w * AREA.h);
    const pixels = (key: string) => {
      const c = canvas(AREA.w, AREA.h);
      drawLayer(c, scene, key, 1024, 1536, -AREA.x, -AREA.y);
      return c.getImageData(0, 0, AREA.w, AREA.h).data;
    };
    const [front, back] = [mapOf(scene, style), mapOf(scene, hairBackId(style))];
    const [hair, body] = [pixels(style), pixels(BALD_BASE_ID)];
    const middle = new Map<number, [number, number]>();
    const read = (map: StrandMap | undefined, x: number, y: number, i: number) => {
      const [mx, my] = [x + AREA.x - (map?.x ?? 0), y + AREA.y - (map?.y ?? 0)];
      if (!map || mx < 0 || my < 0 || mx >= map.w || my >= map.h) return;
      const at = (my * map.w + mx) * 4;
      if (!map.data[at]) return;
      const n = map.data[at] / STEP;
      this.seen[i] = n;
      this.part[i] = map.data[at + 1];
      const [sum, count] = middle.get(n) ?? [0, 0];
      middle.set(n, [sum + x, count + 1]);
    };
    for (let y = 0, i = 0; y < AREA.h; y++)
      for (let x = 0; x < AREA.w; x++, i++)
        if (hair[i * 4 + 3] > 100) read(front, x, y, i);
        else if (body[i * 4 + 3] < 100) read(back, x, y, i);
    this.numbers = [...middle.entries()]
      .filter(([, [, count]]) => count > 60)
      .sort(([, a], [, b]) => a[0] / a[1] - b[0] / b[1])
      .map(([n]) => n);
  }

  // The strand at (x, y) on the master, or the nearest one within `reach`.
  at(x: number, y: number, reach: number): number | undefined {
    const [cx, cy] = [Math.round(x - AREA.x), Math.round(y - AREA.y)];
    let best: { n: number; d: number } | undefined;
    for (let py = Math.max(0, cy - reach); py <= Math.min(AREA.h - 1, cy + reach); py++)
      for (let px = Math.max(0, cx - reach); px <= Math.min(AREA.w - 1, cx + reach); px++) {
        const n = this.seen[py * AREA.w + px];
        const d = Math.hypot(px - cx, py - cy);
        if (n && d <= reach && (!best || d < best.d) && this.numbers.includes(n)) best = { n, d };
      }
    return best?.n;
  }

  // One strand as a white picture with the light of the hair, and where its corner lies on the master.
  // The caller removes the texture.
  picture(n: number, key: string): { x: number; y: number } | undefined {
    let [x0, y0, x1, y1] = [AREA.w, AREA.h, -1, -1];
    for (let i = 0; i < this.seen.length; i++) {
      if (this.seen[i] !== n) continue;
      const x = i % AREA.w;
      const y = (i - x) / AREA.w;
      [x0, y0] = [Math.min(x0, x), Math.min(y0, y)];
      [x1, y1] = [Math.max(x1, x), Math.max(y1, y)];
    }
    const tex = x1 < 0 ? null : this.scene.textures.createCanvas(key, x1 - x0 + 1, y1 - y0 + 1);
    if (!tex) return undefined;
    const { context: c, width: w, height: h } = tex;
    const [x, y] = [x0 + AREA.x, y0 + AREA.y];
    for (const id of [hairBackId(this.style), this.style])
      drawLayer(c, this.scene, id, 1024, 1536, -x, -y);
    const img = c.getImageData(0, 0, w, h);
    for (let i = 0; i < w * h; i++) {
      const from = (y0 + Math.floor(i / w)) * AREA.w + x0 + (i % w);
      img.data[i * 4 + 3] = this.seen[from] === n ? this.part[from] : 0;
    }
    c.putImageData(img, 0, 0);
    tex.refresh();
    return { x, y };
  }
}
