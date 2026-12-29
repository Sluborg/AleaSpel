import Phaser from 'phaser';
import { BLEED, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { colourOf } from '../data/colours';
import { BALD_BASE_ID } from '../data/hair';
import PICTURE_BOXES from '../data/pictureBoxes.json';
import { BASE_BODY_ID } from '../data/wardrobe';
import type { Tone } from '../data/gymEquipment';
import { thumbId } from '../services/AssetStream';
import { drawLayer } from './layerPixels';
import theme from './theme.json';
import { layerLike } from './layerPixels';
import { wornTint } from './wornTint';

// Helpers for delivered art (manifest ids). Every caller falls back to its placeholder when the
// texture is missing, so the game never depends on a specific delivery.
export function hasArt(scene: Phaser.Scene, key: string): boolean {
  return scene.textures.exists(key);
}

// A picture as a flat shape in the colour of the lines: a star not won, a heart not given. (A tint
// fill leaves a white rim.)
export function unlitArt(scene: Phaser.Scene, key: string): string {
  const flat = `__unlit_${key}`;
  if (scene.textures.exists(flat)) return flat;
  const { width, height } = scene.textures.get(key).getSourceImage();
  const texture = scene.textures.createCanvas(flat, width, height);
  if (!texture) return key;
  const { context } = texture;
  context.drawImage(scene.textures.get(key).getSourceImage() as HTMLImageElement, 0, 0);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = theme.line;
  context.fillRect(0, 0, width, height);
  texture.refresh();
  return flat;
}

// Display height of `key` when scaled to `width`, keeping its aspect ratio.
export function artHeight(scene: Phaser.Scene, key: string, width: number): number {
  const src = scene.textures.get(key).getSourceImage() as { width: number; height: number };
  return Math.round((width * src.height) / src.width);
}

// A backdrop (720x1280 manifest id) behind everything. Without `area` it fills the screen. With
// a room rectangle it covers that rectangle's rows, tiled sideways (every other copy mirrored so
// the seams match) when the room is wider than the screen. Returns false when the id is missing
// so the caller draws its placeholder.
export function backdrop(
  scene: Phaser.Scene,
  key: string,
  area?: { left: number; top: number; right: number; bottom: number },
  near?: { x: number; y: number; zoom: number }, // nearer, round this point
): boolean {
  if (!hasArt(scene, key)) return false;
  const before = scene.children.length;
  if (COVER.has(key)) {
    cover(scene, key);
    return true;
  }
  const width = area ? area.right + area.left : GAME_WIDTH;
  for (let i = 0; i * GAME_WIDTH < width; i++) {
    const img = scene.add
      .image(i * GAME_WIDTH, 0, key)
      .setOrigin(0)
      .setDepth(-100000)
      .setFlipX(i % 2 === 1);
    const sy = img.height / GAME_HEIGHT;
    img.setScale(GAME_WIDTH / img.width, 1 / sy);
    if (area) img.setCrop(0, area.top * sy, img.width, (area.bottom - area.top) * sy);
    // Tall screens: carry on past the design edges (config BLEED).
    if (!area || area.top <= 0) edge(scene, key, i, 'top');
    if (!area || area.bottom >= GAME_HEIGHT) edge(scene, key, i, 'bottom');
  }
  if (near)
    for (const o of scene.children.list.slice(before) as Phaser.GameObjects.Image[]) {
      o.setPosition(near.x + (o.x - near.x) * near.zoom, near.y + (o.y - near.y) * near.zoom);
      o.setScale(o.scaleX * near.zoom, o.scaleY * near.zoom);
    }
  return true;
}

// A room painting drawn smaller than the screen (RoomScene's lens): side by side with mirrored
// copies, the ceiling drawn on upwards, and the floor (from row `floorRow` down) drawn deeper and
// then mirrored, so it reaches the bottom of any phone.
const FLOOR_DEEPER = 1.8;
export function roomPainting(
  scene: Phaser.Scene,
  key: string,
  floorRow: number,
  lens: { scale: number; top: number; width: number },
): boolean {
  if (!hasArt(scene, key)) return false;
  const { scale, top } = lens;
  const floorY = top + floorRow * scale;
  for (let i = 0; i * GAME_WIDTH < lens.width; i++) {
    // Rows `from`..`to` of the painting, `h` high from `y` down; `turned` upside down.
    const part = (from: number, to: number, y: number, h: number, turned = false) => {
      const img = scene.add.image(i * GAME_WIDTH * scale, 0, key).setOrigin(0);
      const px = img.height / GAME_HEIGHT; // picture rows per unit
      const sy = h / ((to - from) * px);
      img
        .setCrop(0, from * px, img.width, (to - from) * px)
        .setScale((GAME_WIDTH * scale) / img.width, turned ? -sy : sy)
        .setY(turned ? y + to * px * sy : y - from * px * sy)
        .setFlipX(i % 2 === 1)
        .setDepth(-100000);
    };
    part(0, CEILING_ROWS, top - BLEED * 2, BLEED * 2 + 1);
    part(0, floorRow, top, floorRow * scale + 1);
    const deep = (GAME_HEIGHT - floorRow) * scale * FLOOR_DEEPER;
    for (let n = 0, y = floorY; y < GAME_HEIGHT + BLEED; n++, y += deep)
      part(floorRow, GAME_HEIGHT, y, deep + 1, n % 2 === 1);
  }
  return true;
}

// Paintings with things all the way down to their lower edge (a mirror would double them): they
// grow to fill a tall screen instead, and lose a little at the sides.
const COVER = new Set(['bg_welcome']);
function cover(scene: Phaser.Scene, key: string): void {
  const img = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(-100000);
  const fill = () =>
    img.setScale(Math.max(GAME_WIDTH / img.width, scene.scale.height / img.height));
  fill();
  scene.scale.on('resize', fill);
  img.once('destroy', () => scene.scale.off('resize', fill));
}

// Past the painting's edge: mirrored, so the seam always matches (sky, clouds, floor). Under a
// ceiling (CEILINGS) a mirror would hang lamps and windows upside down, so there the first rows
// are drawn out upwards instead: wallpaper stripes and beams simply go on.
const CEILINGS = new Set([
  'bg_house_room',
  'bg_gym_hall',
  'bg_team_room',
  'bg_shop',
  'bg_pet_room',
  'bg_dressing_room',
]);
const CEILING_ROWS = 3;
function edge(scene: Phaser.Scene, key: string, i: number, side: 'top' | 'bottom'): void {
  const img = scene.add.image(i * GAME_WIDTH, side === 'top' ? 0 : GAME_HEIGHT, key);
  const sx = GAME_WIDTH / img.width;
  img.setDepth(-100000);
  if (side === 'top' && CEILINGS.has(key)) {
    const sy = BLEED / CEILING_ROWS;
    img.setCrop(0, 0, img.width, CEILING_ROWS).setOrigin(0).setScale(sx, sy);
    img.setY(-BLEED).setFlipX(i % 2 === 1);
    return;
  }
  img
    .setOrigin(0, side === 'top' ? 1 : 0)
    .setScale(sx, GAME_HEIGHT / img.height)
    .setFlip(i % 2 === 1, true);
}

// A medal count: icon_medal image (or the emoji) followed by text. originX 0, 0.5 or 1.
export function medalLabel(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  style: Phaser.Types.GameObjects.Text.TextStyle,
  originX = 0.5,
): Phaser.GameObjects.Container {
  const size = parseInt(String(style.fontSize ?? '32'), 10) * 1.2;
  const useIcon = hasArt(scene, 'icon_medal');
  const t = scene.add.text(0, 0, useIcon ? label : `🏅 ${label}`, style).setOrigin(0, 0.5);
  const gap = useIcon ? size + 10 : 0;
  const total = t.width + gap;
  const c = scene.add.container(x - total * originX, y);
  if (useIcon) c.add(artImage(scene, size / 2, 0, 'icon_medal', size, size));
  t.setX(gap);
  c.add(t);
  return c;
}

// A ground shadow that follows `who`: along the floor when it runs, smaller when it jumps. `foot` is
// how far below its middle it stands.
export function followShadow(
  scene: Phaser.Scene,
  who: Phaser.GameObjects.Container & { hop?: number },
  foot: number,
  w: number,
  floorAt?: () => number, // when the floor under her changes (a sloping beam, the mat in front of it)
  feetAt?: () => number, // when her feet are not right under her middle
): Phaser.GameObjects.Image {
  const start = who.y + foot;
  const floor = floorAt?.() ?? start;
  const shadow = groundShadow(scene, who.x, floor, w);
  const { scaleX, scaleY } = shadow;
  // Where she is in the scene, also when she hangs in something that turns.
  const m = new Phaser.GameObjects.Components.TransformMatrix();
  const parent = new Phaser.GameObjects.Components.TransformMatrix();
  const follow = () => {
    const y = floorAt?.() ?? start;
    who.getWorldTransformMatrix(m, parent);
    const up = Math.max(0, y - foot - m.ty) + (who.hop ?? 0);
    const k = Phaser.Math.Clamp(1 - up / 500, 0.45, 1);
    shadow
      .setPosition(feetAt?.() ?? m.tx, y)
      .setScale(scaleX * k, scaleY * k)
      .setVisible(who.visible && !who.getData('aside')); // small in the corner during a challenge
  };
  scene.events.on('postupdate', follow);
  shadow.once('destroy', () => scene.events.off('postupdate', follow));
  return shadow;
}

// A soft white light behind something, `size` across.
export function softGlow(scene: Phaser.Scene, x: number, y: number, size: number) {
  const key = 'soft-glow';
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, 256, 256)!;
    const g = tex.context.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    g.addColorStop(0.5, 'rgba(255, 255, 255, 0.6)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    tex.context.fillStyle = g;
    tex.context.fillRect(0, 0, 256, 256);
    tex.refresh();
  }
  return scene.add.image(x, y, key).setDisplaySize(size, size);
}

// The soft shadow of something `w` wide that stands at (x, y).
export function groundShadow(scene: Phaser.Scene, x: number, y: number, w: number) {
  const key = 'soft-shadow';
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, 128, 128)!;
    const g = tex.context.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, alpha] of [
      [0, 1],
      [0.45, 0.8],
      [0.75, 0.3],
      [1, 0],
    ])
      g.addColorStop(at, `rgba(74, 34, 52, ${alpha})`);
    tex.context.fillStyle = g;
    tex.context.fillRect(0, 0, 128, 128);
    tex.refresh();
  }
  const h = Math.min(90, w * 0.3);
  return scene.add
    .image(x, y - h * 0.2, key)
    .setDisplaySize(w, h)
    .setAlpha(0.5);
}

// The same for something with corners or legs, seen from the side: the floor under it is dark between
// `corners` (where it touches the floor, in the scene's units, in order around it), most at each corner.
export function baseShadow(
  scene: Phaser.Scene,
  name: string,
  corners: readonly { x: number; y: number }[],
): Phaser.GameObjects.Image {
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const wide = Math.max(...xs) - left;
  const high = Math.max(...ys) - top;
  const soft = Math.min(16, wide * 0.08);
  const edge = soft * 3;
  const key = `soft-shadow:${name}`;
  if (!scene.textures.exists(key)) {
    const w = Math.ceil(wide + edge * 2);
    const tex = scene.textures.createCanvas(key, w, Math.ceil(high + edge * 2))!;
    const g = tex.context;
    // Only the blurred shadow of the shape is drawn, the shape itself is outside the picture.
    const blurred = (alpha: number, blur: number, draw: () => void) => {
      g.save();
      g.shadowColor = `rgba(74, 34, 52, ${alpha})`;
      g.shadowBlur = blur;
      g.shadowOffsetX = w * 2;
      g.translate(edge - left - w * 2, edge - top);
      g.beginPath();
      draw();
      g.fill();
      g.restore();
    };
    blurred(0.6, soft * 1.5, () => {
      corners.forEach((c, i) => (i ? g.lineTo(c.x, c.y) : g.moveTo(c.x, c.y)));
      g.closePath();
    });
    for (const c of corners)
      blurred(0.4, soft * 1.1, () =>
        g.ellipse(c.x, c.y - soft * 0.2, soft * 2, soft * 0.9, 0, 0, Math.PI * 2),
      );
    tex.refresh();
  }
  return scene.add.image(left - edge, top - edge, key).setOrigin(0);
}

// The visible (opaque) part of a texture as shares of its size (0..1). Art has transparent
// margins; this is where it really starts and ends.
export interface VisibleBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
const boxes = new Map<string, VisibleBox>();
export function visibleBox(scene: Phaser.Scene, key: string): VisibleBox {
  const known = boxes.get(key);
  if (known) return known;
  const box = { left: 0, top: 0, right: 1, bottom: 1 };
  try {
    const { realWidth: width, realHeight: height } = scene.textures.get(key).get();
    const src = { width, height };
    const canvas = document.createElement('canvas');
    canvas.width = src.width;
    canvas.height = src.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      drawLayer(ctx, scene, key, width, height);
      const data = ctx.getImageData(0, 0, src.width, src.height).data;
      let [x0, y0, x1, y1] = [src.width, src.height, -1, -1];
      for (let y = 0; y < src.height; y += 2) {
        for (let x = 0; x < src.width; x += 2) {
          if (data[(y * src.width + x) * 4 + 3] <= 40) continue;
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
      }
      if (x1 >= 0) {
        box.left = x0 / src.width;
        box.top = y0 / src.height;
        box.right = Math.min(1, (x1 + 2) / src.width);
        box.bottom = Math.min(1, (y1 + 2) / src.height);
      }
    }
  } catch {
    // Keep the whole texture.
  }
  boxes.set(key, box);
  return box;
}

// Where the visible part of a texture ends, as a share of its height (0..1): where furniture
// stands on the floor.
export function visibleBottom(scene: Phaser.Scene, key: string): number {
  return visibleBox(scene, key).bottom;
}

// Shift the colours of an image around the colour wheel (degrees), or everything towards one colour,
// for colour variants of art that is already coloured (a multiplying tint can only darken). The
// colours are worked out once, into a picture of its own: the phone's own colour filter
// drew silver black on some phones.
export function applyHue<T extends Phaser.GameObjects.Image>(img: T, hue?: number | Tone): T {
  const base = img.texture.key.split('@hue-')[0];
  if (!hue) return img.texture.key === base ? img : img.setTexture(base);
  const key = `${base}@hue-${typeof hue === 'number' ? hue : JSON.stringify(hue)}`;
  if (!img.scene.textures.exists(key)) {
    const m = hueMatrix(hue);
    const { image } = img.scene.textures.get(base).get().source;
    const made = layerLike(img.scene, key, base, (c, w, h) => {
      c.drawImage(image as HTMLImageElement, 0, 0, w, h);
      const pixels = c.getImageData(0, 0, w, h);
      const d = pixels.data; // clamps to 0..255 itself
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
        for (let k = 0; k < 3; k++) d[i + k] = m[k][0] * r + m[k][1] * g + m[k][2] * b;
      }
      c.putImageData(pixels, 0, 0);
    });
    if (!made) return img;
  }
  return img.setTexture(key);
}

// How much of red, green and blue each colour gets.
function hueMatrix(hue: number | Tone): number[][] {
  if (typeof hue === 'number') {
    const d = new Phaser.Display.ColorMatrix().hue(hue).getData();
    return [0, 5, 10].map((at) => [d[at], d[at + 1], d[at + 2]]);
  }
  // Its light and shade stay, its own colours go (`keep` of them).
  return hue.rgb.map((v, c) =>
    (hue.light ?? [0.3, 0.55, 0.15]).map(
      (l, i) => (l * (1 - hue.keep) + (i === c ? hue.keep : 0)) * v,
    ),
  );
}

// An image scaled to fit inside w x h, centred at (x, y).
export function artImage(
  scene: Phaser.Scene,
  x: number,
  y: number,
  key: string,
  w: number,
  h: number,
) {
  const img = scene.add.image(x, y, key);
  const s = Math.min(w / img.width, h / img.height);
  return img.setScale(s);
}

// An art icon (manifest id) fitted in a size x size box at (x, y), or the emoji as text when the
// id is missing, so data rows keep their emoji as the fallback.
export function iconOrEmoji(
  scene: Phaser.Scene,
  x: number,
  y: number,
  key: string | undefined,
  emoji: string,
  size: number,
): Phaser.GameObjects.Image | Phaser.GameObjects.Text {
  if (key && hasArt(scene, key)) return artImage(scene, x, y, key, size, size);
  return scene.add.text(x, y, emoji, { fontSize: `${Math.round(size * 0.8)}px` }).setOrigin(0.5);
}

// An image cropped to its visible part and fitted in w x h, centred at (x, y): for wardrobe items,
// which sit small on a full 1024x1536 canvas. `soft`: how much more of it comes along at the edges,
// which are fainter than what counts as visible (rouge).
export function artCropped(
  scene: Phaser.Scene,
  x: number,
  y: number,
  key: string,
  w: number,
  h: number,
  soft = 0,
): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, key);
  const seen = visibleBox(scene, key);
  const [mx, my] = [(seen.right - seen.left) * soft, (seen.bottom - seen.top) * soft];
  const b = {
    left: Math.max(0, seen.left - mx),
    top: Math.max(0, seen.top - my),
    right: Math.min(1, seen.right + mx),
    bottom: Math.min(1, seen.bottom + my),
  };
  const cw = (b.right - b.left) * img.width;
  const ch = (b.bottom - b.top) * img.height;
  img.setCrop(b.left * img.width, b.top * img.height, cw, ch);
  const s = Math.min(w / cw, h / ch);
  img.setScale(s);
  const cx = ((b.left + b.right) / 2) * img.width;
  const cy = ((b.top + b.bottom) / 2) * img.height;
  return img.setPosition(x + (img.width / 2 - cx) * s, y + (img.height / 2 - cy) * s);
}

// A piece of clothing as a picture (shop tile, gift, Garderob), from its small picture. An open shoe
// is shown with her foot in it, or it looks like a bag.
export function clothesPicture(
  scene: Phaser.Scene,
  id: string,
  w: number,
  h: number,
  x = 0,
  y = 0,
  colour = colourOf(id),
): Phaser.GameObjects.Image | Phaser.GameObjects.Container {
  const img = scene.add.image(x, y, thumbId(id));
  img.setScale(Math.min(w / img.width, h / img.height));
  const shown = img.displayWidth;
  if (img.scale > 1 && hasArt(scene, id)) {
    // Large: sharper from the clothes themselves, when they show the same piece of them.
    const b = visibleBox(scene, id);
    const { realWidth, realHeight } = scene.textures.get(id).get();
    const [cw, ch] = [(b.right - b.left) * realWidth, (b.bottom - b.top) * realHeight];
    if (Math.abs(cw / ch / (img.width / img.height) - 1) < 0.05)
      img
        .setTexture(id)
        .setScale(shown / cw)
        .setOrigin((b.left + b.right) / 2, (b.top + b.bottom) / 2);
  }
  if (colour !== undefined) wornTint(img, colour);
  const box = (PICTURE_BOXES as Record<string, number[]>)[id];
  const body = [BASE_BODY_ID, BALD_BASE_ID].find((k) => scene.textures.exists(k));
  if (!box || !body) return img;
  const [bx, by, bw, bh] = box;
  const s = shown / bw;
  const inside = scene.add.image(0, 0, body).setScale(s).setCrop(bx, by, bw, bh);
  inside.setPosition((inside.width / 2 - bx - bw / 2) * s, (inside.height / 2 - by - bh / 2) * s);
  return scene.add.container(x, y, [inside, img.setPosition(0, 0)]);
}
