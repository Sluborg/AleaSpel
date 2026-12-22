import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';

const KEY = 'dusk';
const W = 480;
const HORIZON = 0.22; // the hills in the meadow painting, as a share of its height

// The main menu's meadow in the evening: the backdrop of every scene that has no painting of its
// own (Tävlingar, Butiken, Mitt lag, ...). Baked once from the meadow already in memory, so it
// costs no download, and dark enough for the white text and cards on top of it.
function bake(scene: Phaser.Scene): boolean {
  if (scene.textures.exists(KEY)) return true;
  if (!scene.textures.exists('menu_meadow')) return false;
  const src = scene.textures.get('menu_meadow').getSourceImage() as HTMLImageElement;
  const H = Math.round((W * src.height) / src.width);
  const texture = scene.textures.createCanvas(KEY, W, H);
  const ctx = texture?.getContext();
  if (!texture || !ctx) return false;
  ctx.drawImage(src, 0, 0, W, H);

  const wash = (mode: GlobalCompositeOperation, stops: [number, string][]) => {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.globalCompositeOperation = mode;
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  };
  // Evening colours over the day: the hue comes from the sunset, light and shade from the art.
  wash('color', [
    [0, 'rgba(84,72,190,0.7)'],
    [HORIZON, 'rgba(226,96,160,0.72)'],
    [0.42, 'rgba(120,78,190,0.7)'],
    [1, 'rgba(78,70,180,0.62)'],
  ]);
  wash('multiply', [
    [0, '#443a92'],
    [HORIZON * 0.7, '#5e3a8e'],
    [HORIZON, '#743a74'],
    [0.42, '#4f3a84'],
    [1, '#42387e'],
  ]);
  ctx.globalCompositeOperation = 'source-over';
  // Stars in the sky and fireflies over the grass. A fixed pattern: the same sky every time.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const dot = (x: number, y: number, r: number, color: string, alpha: number) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
    g.addColorStop(0, `rgba(${color},${alpha})`);
    g.addColorStop(0.25, `rgba(${color},${alpha * 0.5})`);
    g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
  };
  for (let i = 0; i < 70; i++)
    dot(random() * W, random() * H * HORIZON * 0.95, 0.6 + random(), '255,244,214', 0.85);
  for (let i = 0; i < 26; i++)
    dot(random() * W, H * (0.42 + random() * 0.55), 0.8 + random(), '255,226,140', 0.6);
  texture.refresh();
  return true;
}

// Framed exactly like the menu's meadow (ui/meadow.ts), so leaving the menu feels like evening
// falling over the same place.
export function dusk(scene: Phaser.Scene): Phaser.GameObjects.Image | undefined {
  if (!bake(scene)) return undefined;
  const field = scene.add
    .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, KEY)
    .setScrollFactor(0, 1)
    .setDepth(-100001);
  const cover = () =>
    field.setScale(Math.max(GAME_WIDTH / field.width, scene.scale.height / field.height));
  cover();
  scene.scale.on('resize', cover);
  field.once('destroy', () => scene.scale.off('resize', cover));
  return field;
}
