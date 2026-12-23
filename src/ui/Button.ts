import Phaser from 'phaser';
import { COLORS, FONT, MIN_TOUCH } from '../config';
import { isTap } from './tap';
import theme from './theme.json';

export const paint = (hex: string) => parseInt(hex.slice(1), 16);
type Tone = 'main' | 'light' | 'secondary' | 'success';
// Every button is one touch target high with the same letters. `tab` is for rows of choices, where
// many small words share the width; `huge` is the one button of a reaction game. Nothing else.
const SIZES = {
  normal: { height: MIN_TOUCH, font: theme.type.button },
  tab: { height: MIN_TOUCH, font: theme.type.tab },
  huge: { height: 170, font: 64 },
};
export interface ButtonOptions {
  width?: number; // wide enough for its word: longer words are squeezed, and look smaller
  size?: keyof typeof SIZES;
  color?: number;
  icon?: string;
  emoji?: string;
  tone?: Tone;
  layout?: 'row' | 'stack';
  compact?: boolean;
}

// Shared paint and input handling for Canvas and WebGL. A release after dragging
// furniture across an action, or after scrolling a list, must never activate the action.
export function createButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  options: ButtonOptions = {},
) {
  const min = MIN_TOUCH;
  const size = SIZES[options.size ?? 'normal'];
  const w = Math.max(min, options.width ?? 440),
    h = size.height;
  const tone =
    options.tone ??
    (options.color === paint(theme.secondaryKey)
      ? 'secondary'
      : options.color === paint(theme.successKey)
        ? 'success'
        : 'main');
  const light = tone === 'light';
  const fill = paint(
    {
      main: theme.berry,
      secondary: theme.plum,
      light: theme.paper,
      success: theme.mint,
    }[tone],
  );
  // Keep compact edge controls fully on the playfield after expanding the target.
  const center = options.compact ? Phaser.Math.Clamp(x, w / 2, scene.scale.width - w / 2) : x;
  const c = scene.add.container(center, y).setSize(w, h).setInteractive({ useHandCursor: true });
  const bg = scene.add.graphics();
  c.add(bg);
  const r = Math.min(w, h) * theme.pillRatio;
  function draw(down: boolean) {
    bg.clear();
    bg.fillStyle(paint(theme.shadow), 0.19).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);
    bg.fillStyle(down ? paint(light ? theme.lavender : theme.pressed) : fill).fillRoundedRect(
      -w / 2,
      -h / 2,
      w,
      h,
      r,
    );
    bg.lineStyle(
      3,
      light ? paint(theme.line) : paint(theme.white),
      light ? 1 : 0.36,
    ).strokeRoundedRect(1 - w / 2, 1 - h / 2, w - 2, h - 2, r);
  }
  draw(false);
  // Back navigation supplies its own arrow on the empty container.
  const caption = label || options.emoji;
  if (caption) {
    const t = scene.add
      .text(0, 0, caption, {
        fontFamily: FONT,
        fontSize: size.font + 'px',
        color: light ? theme.plum : COLORS.text,
        fontStyle: 'bold',
        align: 'center',
      })
      .setOrigin(0.5);
    t.setScale(
      Math.min(
        1,
        (w - 2 * theme.space.gap) / Math.max(1, t.width),
        (h * 0.78) / Math.max(1, t.height),
      ),
    );
    c.add(t);
  }
  let owner: number | undefined;
  const reset = () => {
    owner = undefined;
    draw(false);
    c.setScale(1);
  };
  c.on('pointerdown', (p: Phaser.Input.Pointer) => {
    owner = p.id;
    draw(true);
    c.setScale(0.97);
  });
  c.on('pointerout', reset);
  c.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (owner === p.id && !isTap(p)) reset();
  });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    const fire = owner === p.id && isTap(p);
    reset();
    if (fire) onClick();
  });
  return c;
}

// The one "more this way" button: round, light, with a drawn arrowhead in the middle.
export function arrowButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  dir: -1 | 1,
  onClick: () => void,
) {
  const b = createButton(scene, x, y, '', onClick, { width: MIN_TOUCH, tone: 'light' });
  const g = scene.add.graphics();
  g.lineStyle(10, paint(theme.plum));
  g.beginPath();
  g.moveTo(-8 * dir, -20)
    .lineTo(10 * dir, 0)
    .lineTo(-8 * dir, 20)
    .strokePath();
  g.fillStyle(paint(theme.plum));
  g.fillCircle(-8 * dir, -20, 5)
    .fillCircle(10 * dir, 0, 5)
    .fillCircle(-8 * dir, 20, 5);
  b.add(g);
  return b;
}
