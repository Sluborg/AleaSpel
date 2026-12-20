import Phaser from 'phaser';
import { COLORS, FONT, MIN_TOUCH } from '../config';
import theme from './theme.json';

export const paint = (hex: string) => parseInt(hex.slice(1), 16);
type Tone = 'main' | 'light' | 'secondary' | 'success';
export interface ButtonOptions {
  width?: number;
  height?: number;
  fontSize?: number;
  color?: number;
  icon?: string;
  emoji?: string;
  tone?: Tone;
  layout?: 'row' | 'stack';
  compact?: boolean;
}

// Shared paint and input handling for Canvas and WebGL. A release after dragging
// furniture across an action must never activate the action.
export function createButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  options: ButtonOptions = {},
) {
  const min = options.compact ? 72 : MIN_TOUCH;
  const w = Math.max(min, options.width ?? 440),
    h = Math.max(min, options.height ?? MIN_TOUCH);
  const tone =
    options.tone ??
    (options.color === 0x6b5a85 ? 'secondary' : options.color === 0x4f8a5f ? 'success' : 'main');
  const light = tone === 'light';
  const fill = paint(
    {
      main: theme.berry,
      secondary: theme.plum,
      light: theme.paper,
      success: theme.mint,
    }[tone],
  );
  const c = scene.add.container(x, y).setSize(w, h).setInteractive({ useHandCursor: true });
  const bg = scene.add.graphics();
  c.add(bg);
  const r = Math.min(theme.radius, w / 2, h / 2);
  function draw(down: boolean) {
    bg.clear();
    bg.fillStyle(0x371b52, 0.19).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, r);
    bg.fillStyle(down ? paint(light ? theme.lavender : theme.pressed) : fill).fillRoundedRect(
      -w / 2,
      -h / 2,
      w,
      h,
      r,
    );
    bg.lineStyle(3, light ? paint(theme.line) : 0xffffff, light ? 1 : 0.36).strokeRoundedRect(
      1 - w / 2,
      1 - h / 2,
      w - 2,
      h - 2,
      r,
    );
  }
  draw(false);
  const stack = options.layout === 'stack';
  const icon =
    (options.layout || !label) && options.icon && scene.textures.exists(options.icon)
      ? options.icon
      : undefined;
  const emoji = stack && !icon && options.emoji;
  const size = icon ? Math.min(w, h) * (stack ? 0.48 : 0.57) : 0;
  const t = scene.add
    .text(0, 0, label || (icon ? '' : (options.emoji ?? '')), {
      fontFamily: FONT,
      fontSize: (options.fontSize ?? 40) + 'px',
      color: light ? theme.plum : COLORS.text,
      fontStyle: 'bold',
      align: 'center',
    })
    .setOrigin(0.5);
  const offset = icon && !stack && label ? size + 9 : 0;
  t.setScale(
    Math.min(
      1,
      (w - 14 - offset) / Math.max(t.width, 1),
      (stack && (icon || emoji) ? h * 0.34 : h * 0.78) / Math.max(t.height, 1),
    ),
  );
  t.setPosition(offset / 2, stack && (icon || emoji) ? h * 0.255 : 0);
  c.add(t);
  if (emoji)
    c.add(
      scene.add
        .text(0, -h * 0.162, emoji, {
          fontSize: '38px',
          color: light ? theme.plum : COLORS.text,
        })
        .setOrigin(0.5),
    );
  if (icon) {
    const img = scene.add.image(
      offset ? -(t.displayWidth + 9) / 2 : 0,
      stack ? -h * 0.155 : 0,
      icon,
    );
    c.add(img.setScale(size / Math.max(img.height, img.width)));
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
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    const fire = owner === p.id;
    reset();
    if (fire) onClick();
  });
  return c;
}
