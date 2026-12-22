import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { paint } from './Button';
import { PANEL_DEPTH, panelText } from './Panel';
import { pin } from './pin';
import theme from './theme.json';

const NAME = 'toast';

// A short message on a light pill, readable on any background. Never blocks a touch; a new
// message replaces the old one.
export function toast(scene: Phaser.Scene, message: string, y = 1010, hold = 2200): void {
  scene.children.getByName(NAME)?.destroy();
  const t = panelText(scene, 0, 0, message, 32).setWordWrapWidth(GAME_WIDTH - 150);
  const w = t.width + 72;
  const h = t.height + 44;
  const g = scene.add.graphics();
  const r = Math.min(46, h / 2);
  g.fillStyle(paint(theme.shadow), 0.22).fillRoundedRect(-w / 2, 6 - h / 2, w, h, r);
  g.fillStyle(paint(theme.paper)).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  const c = scene.add.container(GAME_WIDTH / 2, y + 20, [g, t]);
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
