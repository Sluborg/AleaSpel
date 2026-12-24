import Phaser from 'phaser';
import { BLEED, GAME_WIDTH, GAME_HEIGHT } from '../config';
import { createButton, paint } from './Button';
import theme from './theme.json';

// What the apparatus games show her to do. The same look means the same thing in every game:
// a ring that closes in on another = tap when they meet; two big arrows = left and right.

const GOLD = 0xffbc28;
const GREEN = 0x17865e;

// Milliseconds from the right moment that still count.
export const PERFECT_MS = 110;
export const GOOD_MS = 230;
// Tighter on the higher levels (1-5).
export const goodMs = (level: number) => GOOD_MS * [1.1, 1, 0.88, 0.76, 0.65][level - 1];

// Two rings at (x, y): the still one, and one that is `left` ms from closing in on it.
export function drawCue(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  left: number,
  r = 74,
  good = GOOD_MS,
): void {
  g.clear();
  const near = Math.abs(left) <= good;
  g.fillStyle(near ? 0x7be0a8 : 0xffef88, 0.35).fillCircle(x, y, r);
  g.lineStyle(10, near ? GREEN : GOLD, 1).strokeCircle(x, y, r);
  if (left > 0)
    g.lineStyle(8, 0xffffff, Phaser.Math.Clamp(1.6 - left / 900, 0.15, 1)).strokeCircle(
      x,
      y,
      r + left * 0.22,
    );
}

export type Side = -1 | 1;

// The left and right button: big, low on the screen, but anywhere on that half counts. `down`
// tells which side she holds, `onPress` runs at the touch itself (these games are about timing).
export class SidePads {
  onPress?: (side: Side) => void;
  private readonly pads: Phaser.GameObjects.Container[];
  private readonly held = new Map<number, Side>();

  constructor(scene: Phaser.Scene) {
    const sideOf = (p: Phaser.Input.Pointer): Side => (p.x < GAME_WIDTH / 2 ? -1 : 1);
    const down = (p: Phaser.Input.Pointer) => {
      const side = sideOf(p);
      this.held.set(p.id, side);
      this.onPress?.(side);
    };
    scene.add
      .zone(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT + 2 * BLEED)
      .setInteractive()
      .on('pointerdown', down);
    this.pads = ([-1, 1] as const).map((side) => {
      const pad = createButton(
        scene,
        GAME_WIDTH / 2 + side * 180,
        GAME_HEIGHT - 105,
        '',
        () => {},
        { width: 320, size: 'huge', tone: 'light' },
      );
      const arrow = scene.add.graphics().fillStyle(paint(theme.plum), 1);
      arrow.fillTriangle(-26 * side, -38, -26 * side, 38, 34 * side, 0);
      arrow.y = -theme.buttons.depth / 2;
      pad.add(arrow);
      return pad.on('pointerdown', down).setDepth(150).setVisible(false);
    });
    // A thumb that slides over to the other side presses there.
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.held.has(p.id)) this.held.set(p.id, sideOf(p));
    });
    const up = (p: Phaser.Input.Pointer) => this.held.delete(p.id);
    scene.input.on('pointerup', up).on('pointerupoutside', up);
  }

  get down(): -1 | 0 | 1 {
    return [...this.held.values()].pop() ?? 0;
  }

  show(on: boolean): void {
    this.pads.forEach((p) => p.setVisible(on));
  }

  // Lights up the side to press now (0 none).
  light(side: -1 | 0 | 1): void {
    this.pads.forEach((p, i) => {
      const on = side === (i ? 1 : -1);
      p.setAlpha(on || !side ? 1 : 0.55).setScale(on ? 1.05 : 1);
    });
  }
}
