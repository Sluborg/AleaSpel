import Phaser from 'phaser';
import { FONT, MIN_TOUCH } from '../config';
import { isTap } from './tap';
import theme from './theme.json';

export const paint = (hex: string) => parseInt(hex.slice(1), 16);
type Tone = 'main' | 'light' | 'secondary' | 'success' | 'back';
// Every button is one touch target high with the same letters. `tab` is for rows of choices, where
// many small words share the width; `huge` is the one button of a reaction game. Nothing else.
const SIZES = {
  normal: { height: MIN_TOUCH, font: theme.type.button },
  tab: { height: MIN_TOUCH, font: theme.type.tab },
  huge: { height: 170, font: 64 },
};
export interface ButtonOptions {
  width?: number;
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
  // BaseScene adds a white arrow to an empty button. An icon-only button still has its own tone.
  const caption = label || options.emoji || '';
  const tone =
    options.tone ??
    (!caption && !options.icon
      ? 'back'
      : options.color === paint(theme.secondaryKey)
        ? 'secondary'
        : options.color === paint(theme.successKey)
          ? 'success'
          : 'main');
  const style = theme.buttons;
  const colors = style[tone === 'secondary' ? 'light' : tone];
  const center = options.compact ? Phaser.Math.Clamp(x, w / 2, scene.scale.width - w / 2) : x;
  const c = scene.add.container(center, y).setSize(w, h).setInteractive({ useHandCursor: true });
  const bg = scene.add.graphics();
  const t = scene.add
    .text(0, 0, caption, {
      fontFamily: FONT,
      fontSize: size.font + 'px',
      fontStyle: 'bold',
      color: colors.ink,
      align: 'center',
    })
    .setOrigin(0.5);
  // WardrobeScene moves child 1 to make room for its colour swatch.
  c.add([bg, t]);
  const room = w - 2 * theme.space.gap;
  const gap = caption ? theme.space.gap : 0;
  if (options.icon && scene.textures.exists(options.icon)) {
    const icon = scene.add.image(0, 0, options.icon);
    const side = caption ? Math.min(60, Math.max(30, room - t.width - gap)) : 70;
    icon.setScale(side / Math.max(icon.width, icon.height));
    const offset = icon.displayWidth + gap;
    t.setScale(Math.min(1, (room - offset) / Math.max(1, t.width)));
    t.x = offset / 2;
    icon.x = caption ? -(t.displayWidth + gap) / 2 : 0;
    c.add(icon);
  } else {
    if (options.icon && !caption) t.setText('?');
    t.setScale(Math.min(1, room / Math.max(1, t.width)));
  }

  const r = style.radius,
    x0 = -w / 2,
    height = h - style.depth;
  const rim = paint(colors.edge),
    white = paint(theme.white);
  let pressed = false;
  function draw(down: boolean) {
    // Keep the hit box stationary, including the bottom lip. Move the face and its contents together.
    const top = -h / 2 + (down ? style.travel : 0);
    bg.clear();
    bg.fillStyle(paint(theme.shadow), 0.22).fillRoundedRect(x0, top + 4, w, h / 2 - top, r);
    bg.fillStyle(rim).fillRoundedRect(x0, top, w, h / 2 - top, r);
    bg.fillStyle(paint(colors.face)).fillRoundedRect(x0 + 2, top + 1, w - 4, height - 1, r - 2);
    // Layer short, curved bands so Canvas and WebGL get the same soft bevel.
    for (let i = 0; i < 5; i++) {
      const inset = 5 + i;
      const band = 23 - i * 3;
      bg.fillStyle(white, down ? 0.026 : 0.061).fillRoundedRect(
        x0 + inset,
        top + 4,
        w - 2 * inset,
        band,
        band / 2,
      );
      bg.fillStyle(rim, 0.07).fillRoundedRect(
        x0 + inset,
        top + height - band - 3,
        w - 2 * inset,
        band,
        band / 2,
      );
    }
    bg.lineStyle(3, white, down ? 0.17 : 0.41).strokeRoundedRect(
      x0 + 4,
      top + 3,
      w - 8,
      height - 5,
      r - 4,
    );
    bg.fillStyle(white, down ? 0.24 : 0.77).fillRoundedRect(x0 + 19, top + 9, 23, 6, 3);
    bg.fillCircle(x0 + 49, top + 12, 2.7);
    if (options.size === 'tab' && tone === 'main') {
      bg.fillStyle(white, 0.94).fillRoundedRect(-15, top + height - 16, 30, 6, 3);
    }
    if (down) bg.fillStyle(rim, 0.16).fillRoundedRect(x0 + 2, top + 1, w - 4, height - 1, r - 2);
  }
  draw(false);
  Phaser.Actions.IncY(c.list, -style.depth / 2, 0, 1);
  function press(down: boolean) {
    if (pressed === down) return;
    pressed = down;
    draw(down);
    // Include arrows and swatches added by callers after construction.
    Phaser.Actions.IncY(c.list, down ? style.travel : -style.travel, 0, 1);
  }
  const fingers = new Set<number>(); // that pressed it: with two, the first to lift counts
  const letGo = (p: Phaser.Input.Pointer) => {
    const had = fingers.delete(p.id);
    if (!fingers.size) press(false);
    return had;
  };
  c.on('pointerdown', (p: Phaser.Input.Pointer) => {
    fingers.add(p.id);
    press(true);
  });
  c.on('pointerout', letGo);
  c.on('pointermove', (p: Phaser.Input.Pointer) => {
    if (fingers.has(p.id) && !isTap(p)) letGo(p);
  });
  c.on('pointerup', (p: Phaser.Input.Pointer) => {
    if (!letGo(p) || !isTap(p)) return;
    fingers.clear();
    press(false);
    onClick();
  });
  return c;
}

// The one "more this way" button: light, with a drawn arrowhead in the middle.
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
  g.y = -theme.buttons.depth / 2;
  b.add(g);
  return b;
}
