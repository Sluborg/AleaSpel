import Phaser from 'phaser';
import { FONT, MIN_TOUCH } from '../config';
import { artImage, hasArt, unlitArt } from './art';
import { paint } from './Button';
import { onTap } from './tap';
import theme from './theme.json';

// The game's own small pictures. Texts may be written with these signs; they are drawn as our art,
// so no phone shows its own emoji next to the painted icons.
export const SIGNS: Record<string, string> = {
  '🏅': 'icon_medal',
  '⭐': 'icon_star',
  '❤': 'icon_heart',
  '🤍': 'icon_heart', // unlit
  '🏆': 'trophy_gold',
  '🥇': 'trophy_gold',
  '🥈': 'trophy_silver',
  '🥉': 'trophy_bronze',
  '🎁': 'icon_menu_gift',
  '🎉': 'icon_party',
  '✏': 'icon_pencil',
  '✓': 'icon_check',
};
const SPLIT = new RegExp(`(${Object.keys(SIGNS).join('|')})`, 'u');

export interface IconTextOptions {
  size?: number;
  color?: string;
  originX?: number; // 0 left, 0.5 centre, 1 right
  pill?: boolean; // on a light pill, readable in front of any painting
  fill?: string; // the pill's colour
  maxWidth?: number; // long texts shrink to this (the pill included)
}

// One or more lines of text with icons in them, centred on y.
export class IconText extends Phaser.GameObjects.Container {
  private readonly opt: Required<Omit<IconTextOptions, 'maxWidth'>> & { maxWidth?: number };

  shrunk = 1; // how much smaller than asked, to fit maxWidth

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    text: string,
    options: IconTextOptions = {},
  ) {
    super(scene, x, y);
    const { size = 32, color = theme.plum, originX = 0.5, pill = false } = options;
    const { fill = theme.paper, maxWidth } = options;
    this.opt = { size, color, originX, pill, fill, maxWidth };
    scene.add.existing(this);
    this.setText(text);
  }

  setText(text: string): this {
    if (!this.scene) return this; // taken away: something she left behind still counted
    const { size, maxWidth } = this.opt;
    this.layout(text, size);
    this.shrunk = maxWidth && this.width > maxWidth ? maxWidth / this.width : 1;
    if (this.shrunk < 1) this.layout(text, size * this.shrunk);
    return this;
  }

  private layout(text: string, size: number): void {
    this.removeAll(true);
    if (!text) {
      this.setSize(0, 0);
      return;
    }
    const { color, originX, pill, fill } = this.opt;
    const icon = size * 1.2;
    const lineH = size * 1.32;
    const lines = text.split('\n').map((line) => {
      const parts = line
        .split(SPLIT)
        .filter(Boolean)
        .map((part) => {
          const key = SIGNS[part];
          if (key && hasArt(this.scene, key)) {
            const art = part === '🤍' ? unlitArt(this.scene, key) : key;
            return { obj: artImage(this.scene, 0, 0, art, icon, icon), w: icon };
          }
          const obj = this.scene.add
            .text(0, 0, part, {
              fontFamily: FONT,
              fontSize: `${size}px`,
              fontStyle: 'bold',
              color,
            })
            .setOrigin(0.5);
          return { obj, w: obj.width };
        });
      return { parts, w: parts.reduce((s, p) => s + p.w, 0) };
    });
    const pad = pill ? size * 0.8 : 0;
    const inner = Math.max(...lines.map((l) => l.w));
    const w = inner + 2 * pad;
    const h = lines.length * lineH + (pill ? size * 0.75 : 0);
    const left = -w * originX;
    if (pill) {
      const r = Math.min(42, h / 2);
      const g = this.scene.add.graphics();
      g.fillStyle(paint(theme.shadow), 0.17).fillRoundedRect(left, 6 - h / 2, w, h, r);
      g.fillStyle(paint(fill), 0.94).fillRoundedRect(left, -h / 2, w, h, r);
      this.add(g);
    }
    lines.forEach(({ parts, w: lw }, i) => {
      // Lines are centred, except in left or right aligned texts without a pill.
      let x = left + pad + (inner - lw) * (pill ? 0.5 : originX);
      const y = (i - (lines.length - 1) / 2) * lineH;
      for (const p of parts) {
        this.add(p.obj.setPosition(x + p.w / 2, y));
        x += p.w;
      }
    });
    this.setSize(w, h);
  }
}

export function iconText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  options?: IconTextOptions,
): IconText {
  return new IconText(scene, x, y, text, options);
}

// A gymnast's or a pet's name with a pencil: tap it to change the name.
export function nameTag(
  scene: Phaser.Scene,
  x: number,
  y: number,
  name: string,
  maxWidth: number,
  rename: () => void,
): Phaser.GameObjects.Container {
  const label = iconText(scene, 0, 0, `${name} ✏`, { size: 42, pill: true, maxWidth });
  const hit = scene.add.zone(0, 0, label.width, MIN_TOUCH).setInteractive({ useHandCursor: true });
  onTap(hit, rename);
  return scene.add.container(x, y, [label, hit]);
}
