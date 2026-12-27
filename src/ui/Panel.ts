import Phaser from 'phaser';
import { BLEED, FONT, GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH } from '../config';
import { createButton, paint } from './Button';
import { pin } from './pin';
import { onTap, settleTaps } from './tap';
import theme from './theme.json';

export const PANEL_DEPTH = 60000;
const LEFT = 30;

export interface PanelOptions {
  top?: number;
  bottom?: number;
  // false: no ✕, and neither a tap outside nor the phone's back button closes it (a game's start
  // and result cards, which have their own buttons).
  closable?: boolean;
  outside?: boolean; // false: only ✕ and the back button close it, not a tap beside it
  shade?: boolean; // false: the scene behind stays bright and usable (the house builder)
  animate?: boolean;
  onClose?: () => void; // she closed it herself (✕, a tap outside, the phone's back button)
}

export interface Panel {
  add(...objs: Phaser.GameObjects.GameObject[]): void;
  onDestroy(fn: () => void): void;
  close(): void; // takes it away without calling onClose
  dismiss(): void; // the same as tapping ✕
}

const open = new WeakMap<Phaser.Scene, Panel[]>();

export function panelCount(scene: Phaser.Scene): number {
  return open.get(scene)?.length ?? 0;
}

export const TOAST = 'toast'; // the name of the word on the screen (ui/toast.ts)

// The phone's back button closes the top pop-up first. True when there was one.
export function dismissTopPanel(scene: Phaser.Scene): boolean {
  const top = open.get(scene)?.at(-1);
  top?.dismiss();
  return !!top;
}

// The one pop-up of the game: a light card with its title on top and a round ✕ in the upper right
// corner. Tapping outside it closes it too. `title` may be empty (the house builder).
export function openPanel(scene: Phaser.Scene, title: string, options: PanelOptions = {}): Panel {
  const {
    top = 150,
    bottom = 1210,
    closable = true,
    outside = true,
    shade = true,
    animate = true,
  } = options;
  const root = scene.add.container(0, 0).setDepth(PANEL_DEPTH);
  const w = GAME_WIDTH - 2 * LEFT;
  const stack = open.get(scene) ?? [];
  open.set(scene, stack);
  const panel: Panel = {
    add: (...objs) => {
      root.add(objs);
      objs.forEach((o) => pin(o));
    },
    onDestroy: (fn) => void root.once('destroy', fn),
    close: () => {
      if (shade) settleTaps(); // a quick second tap is not for what lay behind it
      root.destroy();
    },
    dismiss: () => {
      panel.close();
      options.onClose?.();
    },
  };
  if (closable) {
    stack.push(panel);
    root.once('destroy', () => Phaser.Utils.Array.Remove(stack, panel));
  }
  if (shade) {
    settleTaps();
    // It would shine over the veil. A warning stays: it may have come with the same tap.
    const word = scene.children.getByName(TOAST);
    if (!word?.getData('warning')) word?.destroy();
    const dim = scene.add
      .rectangle(0, -BLEED, GAME_WIDTH, GAME_HEIGHT + 2 * BLEED, paint(theme.night), 0.55)
      .setOrigin(0)
      .setInteractive();
    if (closable && outside) onTap(dim, panel.dismiss);
    panel.add(dim);
  }
  // Taps on the card itself never reach what is behind it.
  const card = scene.add
    .zone(GAME_WIDTH / 2, (top + bottom) / 2, w, bottom - top)
    .setInteractive({ cursor: 'default' });
  panel.add(card, cardShape(scene, top, bottom));
  if (title) {
    const t = panelText(scene, GAME_WIDTH / 2, top + 76, title, 48);
    t.setScale(Math.min(1, (w - 2 * (MIN_TOUCH + 36)) / t.width));
    panel.add(t);
  }
  if (closable)
    panel.add(closeButton(scene, LEFT + w - MIN_TOUCH / 2 - 14, top + 72, panel.dismiss));
  if (animate) {
    root.setAlpha(0);
    scene.tweens.add({ targets: root, alpha: 1, duration: 140 });
  }
  return panel;
}

// The light card itself, also used for the play area of the small games.
export function cardShape(scene: Phaser.Scene, top: number, bottom: number) {
  const w = GAME_WIDTH - 2 * LEFT;
  const g = scene.add.graphics();
  g.fillStyle(paint(theme.shadow), 0.22);
  g.fillRoundedRect(LEFT, top + 8, w, bottom - top, theme.panelRadius);
  g.fillStyle(paint(theme.lavender)).fillRoundedRect(LEFT, top, w, bottom - top, theme.panelRadius);
  g.lineStyle(4, paint(theme.paper), 0.9);
  g.strokeRoundedRect(LEFT + 2, top + 2, w - 4, bottom - top - 4, theme.panelRadius);
  return g;
}

// A light tile on a card or in front of a painting. The chosen one has the pink frame.
export function tileShape(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  o: { selected?: boolean; radius?: number; fill?: string; shadow?: boolean } = {},
): Phaser.GameObjects.Graphics {
  const { selected = false, radius = 28, fill = theme.paper, shadow = false } = o;
  const g = scene.add.graphics();
  const rect = [x - w / 2, y - h / 2, w, h] as const;
  if (shadow)
    g.fillStyle(paint(theme.shadow), 0.17).fillRoundedRect(rect[0], rect[1] + 6, w, h, radius);
  g.fillStyle(paint(fill)).fillRoundedRect(...rect, radius);
  if (selected) ring(g, ...rect, radius);
  return g;
}

function ring(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  return g.lineStyle(7, paint(theme.accent)).strokeRoundedRect(x, y, w, h, r);
}

// The ring of a chosen tile on its own, for on top of its picture.
export function tileRing(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 28,
): Phaser.GameObjects.Graphics {
  return ring(scene.add.graphics(), x - w / 2, y - h / 2, w, h, radius);
}

// Rounds the corners of a square picture: a frame in the tile's own colour, drawn over it.
export function roundedFrame(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  color: string = theme.paper,
): Phaser.GameObjects.Image {
  const key = `frame/${Math.round(w)}/${Math.round(h)}/${radius}/${color}`;
  const edge = 4;
  if (!scene.textures.exists(key)) {
    const W = Math.round(w) + edge * 2;
    const H = Math.round(h) + edge * 2;
    const tex = scene.textures.createCanvas(key, W * 2, H * 2)!;
    const c = tex.context;
    c.scale(2, 2);
    c.beginPath();
    c.roundRect(0, 0, W, H, 10);
    c.roundRect(edge + 1, edge + 1, W - edge * 2 - 2, H - edge * 2 - 2, radius);
    c.fillStyle = color;
    c.fill('evenodd');
    tex.refresh();
  }
  return scene.add.image(x, y, key).setScale(0.5);
}

// Behind pictures of things: a little darker than paper, so white clothes show too.
export const PICTURE_BG = '#DDCEF2';

// A drawn cross with round ends, centred in what it is added to.
export function cross(scene: Phaser.Scene, r: number, color: string) {
  const g = scene.add.graphics();
  g.lineStyle(r * 0.6, paint(color))
    .lineBetween(-r, -r, r, r)
    .lineBetween(r, -r, -r, r);
  g.fillStyle(paint(color));
  for (const [dx, dy] of [
    [-r, -r],
    [r, r],
    [r, -r],
    [-r, r],
  ])
    g.fillCircle(dx, dy, r * 0.3);
  return g;
}

// The light sheet at the bottom of a scene, on which its buttons lie. Taps on it go no further.
export function bottomSheet(scene: Phaser.Scene, top: number): Phaser.GameObjects.Container {
  const h = GAME_HEIGHT - top;
  const g = scene.add.graphics();
  g.fillStyle(paint(theme.shadow), 0.17);
  g.fillRoundedRect(0, top - 6, GAME_WIDTH, h + BLEED, theme.panelRadius);
  g.fillStyle(paint(theme.lavender));
  g.fillRoundedRect(0, top, GAME_WIDTH, h + BLEED, theme.panelRadius);
  const shield = scene.add.zone(GAME_WIDTH / 2, top + h / 2, GAME_WIDTH, h).setInteractive();
  return scene.add.container(0, 0, [shield, g]);
}

// The round ✕, drawn so it sits exactly in the middle.
function closeButton(scene: Phaser.Scene, x: number, y: number, run: () => void) {
  const b = createButton(scene, x, y, '', run, { width: MIN_TOUCH, tone: 'light' });
  b.add(cross(scene, 15, theme.plum));
  return b.setName('close');
}

// Text on a panel, plum unless another colour is given.
export function panelText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  s: string,
  size: number,
  color: string = theme.plum,
): Phaser.GameObjects.Text {
  return scene.add
    .text(x, y, s, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      fontStyle: 'bold',
      align: 'center',
    })
    .setOrigin(0.5);
}
