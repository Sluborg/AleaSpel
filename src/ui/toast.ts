import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { iconText } from './IconText';
import { PANEL_DEPTH } from './Panel';
import { pin } from './pin';

const NAME = 'toast';
const LINE = 34; // letters

// Long messages go on two or three lines.
const wrap = (s: string) => s.replace(new RegExp(`(.{1,${LINE}})(\\s+|$)`, 'g'), '$1\n').trimEnd();

// A short message on a light pill, readable on any background. Never blocks a touch; a new
// message replaces the old one.
export function toast(scene: Phaser.Scene, message: string, y = 1010, hold = 2200): void {
  scene.children.getByName(NAME)?.destroy();
  const c = iconText(scene, GAME_WIDTH / 2, y + 20, wrap(message), {
    size: 32,
    pill: true,
    maxWidth: GAME_WIDTH - 40,
  });
  pin(c)
    .setName(NAME)
    .setDepth(PANEL_DEPTH + 10)
    .setAlpha(0);
  scene.tweens.chain({
    targets: c,
    tweens: [
      { alpha: 1, y, duration: 180, ease: 'Sine.out' },
      { alpha: 0, delay: hold, duration: 300 },
    ],
    onComplete: () => c.destroy(),
  });
}
