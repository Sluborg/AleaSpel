import type Phaser from 'phaser';
import { paint } from './Button';
import { panelText } from './Panel';
import theme from './theme.json';

// A small coloured ribbon with a word: NY! or an event's name.
export function ribbon(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  originX: number,
  tone: 'berry' | 'mint' | 'secondaryKey' = 'berry',
): Phaser.GameObjects.Container {
  const text = panelText(scene, 0, 0, label, 21, theme.white);
  const w = text.width + 26;
  const g = scene.add.graphics();
  g.fillStyle(paint(theme[tone])).fillRoundedRect(-w / 2, -18, w, 36, 18);
  return scene.add.container(x + w * (0.5 - originX), y, [g, text]);
}

// The same news where a word has no room: a dot on the kind that holds something new.
export function newDot(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setPosition(x, y);
  g.fillStyle(0xffffff).fillCircle(0, 0, 15);
  return g.fillStyle(paint(theme.berry)).fillCircle(0, 0, 11);
}
