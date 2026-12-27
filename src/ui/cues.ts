import Phaser from 'phaser';
import { BLEED, GAME_WIDTH, GAME_HEIGHT, view } from '../config';
import { createButton, paint } from './Button';
import { onResize } from './fit';
import theme from './theme.json';

// What the apparatus games show her to do. The same look means the same thing in every game:
// a ring that closes in on another = tap when they meet; two big arrows = lean left and right,
// two footprints = a step with each foot.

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

// A right foot around (0, 0), seen from above.
const SOLE = [
  [-24, -10],
  [-10, -21],
  [10, -17],
  [23, -3],
  [21, 13],
  [15, 29],
  [11, 43],
  [-3, 48],
  [-13, 39],
  [-13, 23],
  [-20, 7],
  [-24, -10],
];
const TOES = [
  [-19, -35, 11],
  [0, -36, 7.5],
  [14, -30, 6.5],
  [25, -21, 6],
  [33, -10, 5.5],
];

export type Side = -1 | 1;

// The left and right button: big, low on the screen, but anywhere on that half counts. `down`
// tells which side she holds, `onPress` runs at the touch itself (these games are about timing).
export class SidePads {
  onPress?: (side: Side) => void;
  private readonly pads: Phaser.GameObjects.Container[];
  private readonly held = new Map<number, Side>();

  private pulse?: Phaser.Tweens.Tween;
  private calling: -1 | 0 | 1 = 0; // the side that pulses

  constructor(
    private readonly scene: Phaser.Scene,
    look: 'arrows' | 'feet' = 'arrows',
  ) {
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
      const pad = createButton(scene, GAME_WIDTH / 2 + side * 180, this.low(), '', () => {}, {
        width: 320,
        size: 'huge',
        tone: 'light',
      });
      const sign = scene.add.graphics().fillStyle(paint(theme.plum), 1);
      if (look === 'feet') {
        // Bare, the big toe on the inside.
        sign.fillPoints(
          new Phaser.Curves.Spline(SOLE.map(([x, y]) => [x * side, y])).getPoints(60),
        );
        TOES.forEach(([x, y, r]) => sign.fillCircle(x * side, y, r));
      } else sign.fillTriangle(-26 * side, -38, -26 * side, 38, 34 * side, 0);
      sign.y = -theme.buttons.depth / 2;
      pad.add(sign);
      // A pale pad is paler, not a window: paper behind it, so the floor does not show through. It has
      // the pad's shape, also when that is pressed (its sign goes down with its face).
      const paper = scene.add.graphics().setDepth(149);
      const { width: w, height: h } = pad;
      const rest = sign.y;
      let drawn = -1;
      const follow = () => {
        const down = sign.y - rest;
        paper.setPosition(pad.x, pad.y).setScale(pad.scale).setVisible(pad.visible);
        if (down === drawn) return;
        drawn = down;
        paper.clear().fillStyle(paint(theme.paper));
        paper.fillRoundedRect(
          1 - w / 2,
          1 - h / 2 + down,
          w - 2,
          h - 2 - down,
          theme.buttons.radius,
        );
      };
      scene.events.on('postupdate', follow);
      pad.once('destroy', () => scene.events.off('postupdate', follow));
      return pad.on('pointerdown', down).setDepth(150).setVisible(false);
    });
    onResize(scene, () => this.pads.forEach((p) => p.setY(this.low())));
    // A thumb that slides over to the other side presses there.
    scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.held.has(p.id)) this.held.set(p.id, sideOf(p));
    });
    const up = (p: Phaser.Input.Pointer) => this.held.delete(p.id);
    scene.input.on('pointerup', up).on('pointerupoutside', up);
  }

  // Nearer her thumbs on a tall phone.
  private low(): number {
    return GAME_HEIGHT - 95 + Math.min(view.bleed, 80);
  }

  get down(): -1 | 0 | 1 {
    return [...this.held.values()].pop() ?? 0;
  }

  get shown(): boolean {
    return this.pads[0].visible;
  }

  show(on: boolean): void {
    this.pads.forEach((p) => p.setVisible(on));
  }

  // Lights up the side to press now (0 none). `call`: it pulses until the next change.
  light(side: -1 | 0 | 1, call = false): void {
    if (call && this.pulse && side === this.calling) return; // it goes on
    this.calling = side;
    this.pulse?.remove();
    this.pulse = undefined;
    this.pads.forEach((p, i) => {
      const on = side === (i ? 1 : -1);
      const alpha = on || !side ? 1 : 0.55;
      p.list.forEach((o) => (o as Phaser.GameObjects.Graphics).setAlpha(alpha));
      p.setScale(on ? 1.05 : 1);
      if (on && call)
        this.pulse = this.scene.tweens.add({
          targets: p,
          scale: { from: 1, to: 1.08 },
          duration: 380,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.inOut',
        });
    });
  }
}
