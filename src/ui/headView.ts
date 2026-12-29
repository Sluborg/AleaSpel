import type Phaser from 'phaser';
import { DEFAULT_OCCASION, headLook } from '../data/occasions';
import { drawnLayers, FACE_REGION, HAIR_REGION } from '../data/wardrobe';
import { ensureArt, headArt, thumbId } from '../services/AssetStream';
import type { Gymnast } from '../services/SaveService';
import { layerPlace, layerTop } from './layerPixels';
import { PICTURE_BG } from './Panel';
import { strandsPicture } from './strands';
import theme from './theme.json';
import { paintTinted } from './wornTint';

// The part of her that shows, in master pixels: her head and a little of her shoulders, and from
// further away when her hair stands high (buns, a ponytail).
const HEAD = { x: 367, y: 80, w: 290 };
const HIGH_HEAD = { x: 346, y: 42, w: 332 };
const HIGH = 100; // the top of high hair lies above this
const SHARP = 2; // pixels per design unit
const RIM = 3;
let made = 0;

export interface HeadOptions {
  occasion?: string; // whose make-up she wears
  radius?: number; // of the corners, else it is round
}

// A gymnast's head as a small picture with a light rim, `size` high and wide, around (0, 0). Made
// from small pictures (`headArt`), so a whole team or a friend takes hardly any memory. What it
// needs is loaded here when the scene has not done it, and the head shows when it is there.
export function headView(
  scene: Phaser.Scene,
  gymnast: Gymnast,
  size: number,
  { occasion = DEFAULT_OCCASION, radius = size / 2 }: HeadOptions = {},
): Phaser.GameObjects.Container {
  const view = scene.add.container(0, 0).setSize(size, size);
  ensureArt(scene, headArt(gymnast, occasion), () => {
    if (!view.scene) return;
    const key = `head/${++made}`;
    const picture = scene.textures.createCanvas(key, size * SHARP, size * SHARP)!;
    const c = picture.context;
    c.imageSmoothingQuality = 'high';
    c.scale(SHARP, SHARP);
    const shape = (inset: number, colour: string) => {
      c.beginPath();
      c.roundRect(inset, inset, size - 2 * inset, size - 2 * inset, radius - inset);
      c.fillStyle = colour;
      c.fill();
    };
    shape(0, theme.paper);
    shape(RIM, PICTURE_BG);
    c.clip();
    drawHead(scene, c, gymnast, occasion, size);
    picture.refresh();
    view.add(scene.add.image(0, 0, key).setScale(1 / SHARP));
    view.once('destroy', () => scene.textures.remove(key));
  });
  return view;
}

function drawHead(
  scene: Phaser.Scene,
  c: CanvasRenderingContext2D,
  gymnast: Gymnast,
  occasion: string,
  size: number,
): void {
  const has = (id: string) => scene.textures.exists(id);
  const small = (id: string) => (has(thumbId(id)) ? thumbId(id) : id);
  const layers = drawnLayers(headLook(gymnast, occasion), (id) => has(small(id)));
  const high = layers.some((d) => d.layer.startsWith('hair') && layerTop(d.key) < HIGH);
  const head = high ? HIGH_HEAD : HEAD;
  const s = size / head.w;
  for (const d of layers) {
    const key = small(d.key);
    const source = scene.textures.get(key).getSourceImage() as HTMLImageElement;
    // A small picture shows her hair or her face, the body is whole.
    const from =
      d.layer === 'body'
        ? layerPlace(scene, key)
        : d.layer.startsWith('hair')
          ? HAIR_REGION
          : FACE_REGION;
    c.globalAlpha = d.amount ?? 1;
    const strands = strandsPicture(scene, d.key, d.strands, source, from);
    for (const picture of [d.tint === undefined ? source : tinted(source, d.tint), strands])
      if (picture)
        c.drawImage(picture, (from.x - head.x) * s, (from.y - head.y) * s, from.w * s, from.h * s);
  }
}

// White art in her colour.
function tinted(source: HTMLImageElement, tint: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  paintTinted(canvas.getContext('2d')!, source, tint);
  return canvas;
}
