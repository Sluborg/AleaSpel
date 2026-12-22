import type Phaser from 'phaser';
import { MIN_TOUCH } from '../config';
import { Sound } from '../services/Sound';
import { paint } from './Button';
import theme from './theme.json';
import { onTap } from './tap';

// A small round loudspeaker button: tap to switch all sound on or off.
export function soundToggle(scene: Phaser.Scene, x: number, y: number) {
  const g = scene.add.graphics();
  const draw = () => {
    g.clear();
    g.fillStyle(paint(theme.shadow), 0.17).fillCircle(0, 5, 36);
    g.fillStyle(paint(theme.paper), 1).fillCircle(0, 0, 36);
    g.fillStyle(paint(theme.plum), Sound.enabled ? 1 : 0.45);
    g.fillRoundedRect(-20, -8, 14, 16, 3);
    g.fillTriangle(-12, 0, 3, -17, 3, 17);
    g.lineStyle(5, paint(Sound.enabled ? theme.plum : theme.berry), 1);
    if (Sound.enabled) {
      for (const r of [9, 18]) g.beginPath().arc(5, 0, r, -0.8, 0.8).strokePath();
    } else g.lineBetween(10, -8, 24, 8).lineBetween(24, -8, 10, 8);
  };
  draw();
  const button = scene.add
    .container(x, y, [g])
    .setSize(MIN_TOUCH, MIN_TOUCH)
    .setInteractive({ useHandCursor: true });
  onTap(button, () => {
    Sound.setEnabled(!Sound.enabled);
    draw();
  });
  return button;
}
