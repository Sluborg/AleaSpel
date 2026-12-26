import type Phaser from 'phaser';
import type { Tone } from '../data/gymEquipment';
import theme from './theme.json';
import { applyHue, artImage, groundShadow, visibleBox } from './art';
import { paint } from './Button';

// The gym equipment in the minigames: the same painted pieces as in Mitt gym. Each returns
// undefined when its art is missing, so the scene can draw its simple version.
export function equipment(
  scene: Phaser.Scene,
  key: string,
  x: number,
  y: number,
  width: number,
  hue?: number | Tone, // a bought one in its own colours
  feet?: [number, number, number][], // one that stands on feet: where each one is (share of the picture) and how wide
): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(key)) return undefined;
  const image = artImage(scene, x, y, key, width, 4096);
  // A soft shadow on the floor, that comes out a little under its lower edge.
  const b = visibleBox(scene, key);
  const wide = (b.right - b.left) * image.displayWidth;
  const foot = image.getTopCenter().y! + b.bottom * image.displayHeight;
  if (feet) {
    const top = foot - (b.bottom - b.top) * image.displayHeight;
    for (const [fx, fy, w] of feet) {
      const s = groundShadow(scene, x - wide / 2 + fx * wide, 0, w);
      s.setY(top + fy * (foot - top)).setDisplaySize(w, w * 0.3);
      scene.children.moveBelow(s, image);
    }
    return applyHue(image, hue);
  }
  const high = Math.min(120, wide * 0.3);
  const shadow = groundShadow(scene, x, 0, wide * 1.1).setY(foot + 26 - high * 0.47);
  shadow.setDisplaySize(wide * 1.1, high);
  scene.children.moveBelow(shadow, image);
  return applyHue(image, hue);
}

// A round tube with a light and a dark side, standing or lying, in the style of the painted
// equipment. For the bars, which must be exactly straight where she grips them.
export function tube(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  dark: number,
): void {
  const r = Math.min(w, h) / 2;
  g.fillStyle(dark, 1).fillRoundedRect(x, y, w, h, r);
  if (w > h) {
    g.fillStyle(color, 1).fillRoundedRect(x, y, w, h * 0.72, r * 0.72);
    g.fillStyle(0xffffff, 0.35).fillRoundedRect(x + r, y + h * 0.16, w - 2 * r, h * 0.16, h * 0.08);
  } else {
    g.fillStyle(color, 1).fillRoundedRect(x, y, w * 0.72, h, r * 0.72);
    g.fillStyle(0xffffff, 0.6).fillRoundedRect(x + w * 0.16, y + r, w * 0.16, h - 2 * r, w * 0.08);
  }
}

const LILAC = 0xb48ae6;
const LILAC_DARK = 0x8f66c4;
const WOOD = 0xf0a75c;
const WOOD_DARK = 0xc97c38;

export function bars(
  g: Phaser.GameObjects.Graphics,
  left: number,
  right: number,
  highY: number,
  lowY: number,
  floorY: number,
): void {
  g.fillStyle(paint(theme.shadow), 0.14);
  for (const x of [left, right]) g.fillEllipse(x, floorY + 14, 150, 30);
  tube(g, left, lowY - 9, right - left, 18, WOOD, WOOD_DARK);
  for (const x of [left, right]) {
    tube(g, x - 13, highY, 26, floorY - highY, 0xffffff, 0xd9d0e6);
    tube(g, x - 60, floorY - 14, 120, 34, LILAC, LILAC_DARK);
    tube(g, x - 20, lowY - 24, 40, 48, LILAC, LILAC_DARK);
    tube(g, x - 22, highY - 26, 44, 54, 0xffffff, 0xd9d0e6);
  }
  tube(g, left, highY - 10, right - left, 20, WOOD, WOOD_DARK);
}
