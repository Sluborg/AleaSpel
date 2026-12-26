import Phaser from 'phaser';
import BOXES from '../data/layerBoxes.json';

// A gymnast's layers (her body, her clothes) are drawn on one 1024x1536 canvas, the master, and most
// of each is empty. The game loads only the part with something on it (scripts/art/thumbs.mjs), a
// twentieth on average, and its frame says where on the master that part lies. So Phaser draws,
// scales and crops such a picture just like the whole one: `img.width` is 1024. Code that reads the
// pixels itself uses `drawLayer`. The pets' pictures (1024x1024) are cut the same way.
const MASTER = { w: 1024, h: 1536 };
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  version: string;
  of?: number[]; // a pet: the size of the whole picture, when it is not the master's
}
const boxes: Partial<Record<string, Box>> = BOXES;

// The file a layer is loaded from; undefined for other art.
export function layerFile(id: string): string | undefined {
  const box = boxes[id];
  return box && `layers/${id}.${box.version}.webp`;
}

// Where a layer begins on the master, from the top.
export function layerTop(id: string): number {
  return boxes[id]?.y ?? Infinity;
}

// Says of a texture that it is the part at (x, y) of a `w` x `h` picture.
function placeOn(tex: Phaser.Textures.Texture, w: number, h: number, x: number, y: number): void {
  const frame = tex.get();
  frame.setTrim(w, h, x, y, frame.cutWidth, frame.cutHeight);
}

// Puts every layer in its place as soon as it is loaded. Once per game.
export function placeLayers(textures: Phaser.Textures.TextureManager): void {
  textures.on(Phaser.Textures.Events.ADD, (key: string, tex: Phaser.Textures.Texture) => {
    const box = boxes[key];
    if (box) placeOn(tex, box.of?.[0] ?? MASTER.w, box.of?.[1] ?? MASTER.h, box.x, box.y);
  });
}

// The whole picture `key` drawn `w` x `h` with its corner at (x, y), empty parts and all.
export function drawLayer(
  ctx: CanvasRenderingContext2D,
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  x = 0,
  y = 0,
): void {
  const f = scene.textures.get(key).get();
  const [sx, sy] = [w / f.realWidth, h / f.realHeight];
  const source = f.source.image as CanvasImageSource;
  ctx.drawImage(source, x + f.x * sx, y + f.y * sy, f.cutWidth * sx, f.cutHeight * sy);
}

// Where on the master the pixels of a layer lie.
export function layerPlace(scene: Phaser.Scene, key: string) {
  const { x, y, cutWidth: w, cutHeight: h } = scene.textures.get(key).get();
  return { x, y, w, h };
}

// A new texture that lies where `like` lies, `share` of its size. `paint` draws it, in the pixels of
// the part itself.
export function layerLike(
  scene: Phaser.Scene,
  key: string,
  like: string,
  paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  share = 1,
): boolean {
  const f = scene.textures.get(like).get();
  const [w, h] = [Math.round(f.cutWidth * share), Math.round(f.cutHeight * share)];
  const tex = scene.textures.createCanvas(key, w, h);
  if (!tex) return false;
  paint(tex.context, w, h);
  tex.refresh();
  placeOn(tex, f.realWidth * share, f.realHeight * share, f.x * share, f.y * share);
  return true;
}
