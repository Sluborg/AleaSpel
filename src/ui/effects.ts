import Phaser from 'phaser';
import { BLEED, GAME_HEIGHT, GAME_WIDTH } from '../config';
import type { Reaction } from '../data/furniture';
import { artImage, hasArt } from './art';
import { iconText } from './IconText';
import { pin } from './pin';

// The one confetti palette: the game's own pastels.
export const CONFETTI = [0xff8fc0, 0xffd76a, 0x8ecbff, 0x9fe0bd, 0xc9a2ff];

export type Spark = Reaction | 'bubble';
const SPARKS: Record<Spark, string> = {
  star: 'icon_star',
  heart: 'icon_heart',
  paw: 'icon_menu_pets',
  cookie: 'food_cookie',
  apple: 'food_apple',
  cup: 'trophy_gold',
  bubble: 'icon_pet_bubbles',
};
export const SPARK_ART = Object.values(SPARKS);

// A few small pictures that float up and fade: joy over a pet, a thing in a room, a purchase.
export function burst(
  scene: Phaser.Scene,
  x: number,
  y: number,
  kind: Spark,
  count = 4,
  o: { spread?: number; rise?: number; depth?: number; size?: number } = {},
): void {
  const { spread = 80, rise = 200, depth = 50, size = 52 } = o;
  const key = hasArt(scene, SPARKS[kind]) ? SPARKS[kind] : SPARKS.star;
  if (!hasArt(scene, key)) return;
  for (let i = 0; i < count; i++) {
    const s = count > 1 ? size * Phaser.Math.FloatBetween(0.8, 1.15) : size;
    const dx = count > 1 ? Phaser.Math.Between(-spread, spread) : 0;
    const img = artImage(scene, x + dx, y, key, s, s)
      .setDepth(depth)
      .setAlpha(0);
    scene.tweens.add({
      targets: img,
      y: y - rise * Phaser.Math.FloatBetween(0.6, 1.1),
      angle: Phaser.Math.Between(-25, 25),
      alpha: { from: 1, to: 0 },
      duration: 1100,
      delay: i * 90,
      ease: 'Sine.out',
      onComplete: () => img.destroy(),
    });
  }
}

// One rounded paper bit, falling from above the screen (or from `from`, a burst out of a box).
export function confettiBit(
  scene: Phaser.Scene,
  depth: number,
  from?: { x: number; y: number },
  colours = CONFETTI,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(Phaser.Utils.Array.GetRandom(colours));
  if (Math.random() < 0.3) g.fillCircle(0, 0, 9);
  else g.fillRoundedRect(-8, -13, 16, 26, 6);
  g.setAngle(Phaser.Math.Between(0, 180));
  const fall = () =>
    scene.tweens.add({
      targets: g,
      y: GAME_HEIGHT + BLEED,
      angle: g.angle + Phaser.Math.Between(-540, 540),
      duration: Phaser.Math.Between(2200, 3600),
      ease: from ? 'Sine.in' : 'Linear',
      onComplete: () => g.destroy(),
    });
  if (!from) {
    g.setPosition(Phaser.Math.Between(20, GAME_WIDTH - 20), -Phaser.Math.Between(20, 260));
    fall();
    return pin(g);
  }
  g.setPosition(from.x, from.y);
  scene.tweens.add({
    targets: g,
    x: from.x + Phaser.Math.Between(-340, 340),
    y: from.y - Phaser.Math.Between(100, 500),
    duration: 700,
    ease: 'Cubic.out',
    onComplete: fall,
  });
  return pin(g);
}

export function confetti(
  scene: Phaser.Scene,
  depth: number,
  count = 30,
  from?: { x: number; y: number },
  colours = CONFETTI,
): void {
  for (let i = 0; i < count; i++)
    scene.time.delayedCall(from ? 0 : i * 50, () => confettiBit(scene, depth, from, colours));
}

// Beams of light that turn slowly behind something good.
export function lightBeams(
  scene: Phaser.Scene,
  x: number,
  y: number,
  r: number,
  colour: number,
): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  const n = 12;
  for (const [reach, alpha] of [
    [1, 0.22],
    [0.8, 0.22],
    [0.6, 0.22],
  ]) {
    g.fillStyle(colour, alpha);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const [p, q] = [a - 0.12, a + 0.12].map((b) => [
        Math.cos(b) * r * reach,
        Math.sin(b) * r * reach,
      ]);
      g.fillTriangle(0, 0, p[0], p[1], q[0], q[1]);
    }
  }
  scene.tweens.add({ targets: g, angle: 360, duration: 24000, repeat: -1 });
  return g;
}

// A ring of light that grows and fades.
export function ring(scene: Phaser.Scene, x: number, y: number, r: number, colour: number): void {
  const g = scene.add.graphics({ x, y }).setDepth(9);
  g.lineStyle(16, colour, 1).strokeCircle(0, 0, r);
  g.setScale(0.3);
  scene.tweens.add({
    targets: g,
    scale: 1.3,
    alpha: 0,
    duration: 550,
    ease: 'Cubic.out',
    onComplete: () => g.destroy(),
  });
}

// What she got for a round ("⭐⭐ Bra!"): pops in on a light pill and floats away.
export function scorePop(
  scene: Phaser.Scene,
  message: string,
  y = 640,
): Phaser.GameObjects.Container {
  const t = iconText(scene, GAME_WIDTH / 2, y, message, {
    size: 54,
    pill: true,
    maxWidth: GAME_WIDTH - 60,
  }).setDepth(250);
  t.setScale(0.5);
  scene.tweens.add({ targets: t, scale: 1, duration: 220, ease: 'Back.out' });
  scene.tweens.add({
    targets: t,
    y: y - 60,
    alpha: 0,
    duration: 500,
    delay: 950,
    onComplete: () => t.destroy(),
  });
  return t;
}
