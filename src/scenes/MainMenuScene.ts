import type Phaser from 'phaser';
import theme from '../ui/theme.json';
import { FONT } from '../config';
import { MENU_ENTRIES } from '../data/menu';
import { startPrefetch } from '../services/AssetStream';
import { waitingGifts } from '../services/Gifts';
import { EVENTS, isEventActive } from '../data/events';
import { localDate, SaveService } from '../services/SaveService';
import { GymnastView } from '../ui/GymnastView';
import { artImage, medalLabel } from '../ui/art';
import { meadow } from '../ui/meadow';
import { onTap } from '../ui/tap';
import { BaseScene } from './BaseScene';

const ink = theme.plum;
export class MainMenuScene extends BaseScene {
  constructor() {
    super('MainMenu');
  }
  create() {
    meadow(this);
    const today = localDate();
    if (EVENTS.some((e) => e.snow && isEventActive(e.id, today))) {
      // Keep snow behind every hit target and off the menu labels.
      for (let i = 0; i < 28; i++) {
        const x = (i * 193) % 720;
        const flake = this.add.circle(x, -180, 3 + (i % 4), 0xffffff, 0.78);
        this.tweens
          .add({
            targets: flake,
            y: 1080,
            x: x + 44,
            alpha: { from: 0.8, to: 0 },
            duration: 8500 + (i % 5) * 750,
            repeat: -1,
          })
          .seek(i * 295, 100);
      }
    }
    const art = (x: number, y: number, id: string, w: number, h = w) =>
      artImage(this, x, y, id, w, h);
    const label = (x: number, y: number, s: string, size = 29) =>
      this.add
        .text(x, y, s, {
          fontFamily: FONT,
          fontSize: size + 'px',
          fontStyle: 'bold',
          color: ink,
        })
        .setOrigin(0.5);
    const pill = (x: number, y: number, w: number, h: number, color = 0xfffdf7) => {
      const g = this.add.graphics().setPosition(x, y);
      g.fillStyle(0x513267, 0.17).fillRoundedRect(-w / 2, 6 - h / 2, w, h, h / 2);
      g.fillStyle(color).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
      return g;
    };
    // The picture gives a little under the finger, like every other button.
    const go = (
      x: number,
      y: number,
      w: number,
      h: number,
      key: string,
      picture?: Phaser.GameObjects.Image,
    ) => {
      const z = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
      onTap(z, () => this.scene.start(key));
      if (!picture) return;
      const scale = picture.scale;
      z.on('pointerdown', () => picture.setScale(scale * 0.95));
      z.on('pointerout', () => picture.setScale(scale));
      z.on('pointerup', () => picture.setScale(scale));
    };
    art(188, 965, 'garden_pond', 260, 173);
    const logo = art(360, 108, 'logo_aleaspel', 364, 185).setInteractive();
    let hold: Phaser.Time.TimerEvent | undefined;
    logo.on('pointerdown', () => {
      hold = this.time.delayedCall(1000, () => this.scene.start('MoveLab'));
    });
    logo.on('pointerup', () => hold?.remove());
    logo.on('pointerout', () => hold?.remove());
    pill(621, 88, 166, 75);

    medalLabel(this, 621, 88, String(SaveService.get().medals), {
      fontFamily: FONT,
      fontSize: '34px',
      color: ink,
      fontStyle: 'bold',
    });

    const gift = art(86, 87, 'icon_menu_gift', 112);
    const n = waitingGifts();
    if (n) {
      this.add.circle(128, 46, 24, 0xff427a);
      label(128, 45, String(n), 28).setColor('#fff');
      this.tweens.add({
        targets: gift,
        angle: 10,
        yoyo: true,
        duration: 230,
        repeat: -1,
        repeatDelay: 1450,
      });
    }
    go(86, 87, 148, 138, 'Gift', gift);
    const place = (key: string, x: number, y: number, w: number, id?: string) => {
      const entry = MENU_ENTRIES.find((a) => a.scene === key);
      // Anchor each cut-out at its visible footprint, ignoring transparent padding.
      const ground = y - 46;
      const shadow = (cx: number, cy: number, width: number, height: number) => {
        for (let i = 0; i < 8; i++) {
          const scale = 1.15 - i * 0.1;
          this.add.ellipse(cx, cy, width * scale, height * scale, 0x384f42, 0.04);
        }
      };
      const beam = key === 'Gym';
      const trampoline = key === 'Sky';
      if (beam) {
        shadow(x - 69, ground - 4, 87, 30);
        shadow(x + 73, ground - 29, 87, 30);
      } else {
        shadow(x, ground - (trampoline ? 12 : 7), w, trampoline ? 58 : 46);
      }
      const piece = art(x, ground, id ?? entry!.art, w, 212);
      // Lower edge of the feet in each square source image.
      const baseline = beam
        ? 405 / 512
        : trampoline
          ? 445 / 512
          : key === 'Pets'
            ? 483 / 512
            : 246 / 256;
      piece.setOrigin(0.5, baseline);
      if (key === 'Pets') art(x + 71, ground - 32, 'icon_menu_pets', 86);
      const name = entry?.label ?? 'Stjärnhopp';
      pill(x, y, Math.max(166, name.length * 17 + 38), 58);
      label(x, y, name, 28);
      go(x, y - 88, 255, 241, key, piece);
    };
    place('Home', 157, 488, 232);
    place('Clubhouse', 560, 474, 231);
    place('Gym', 146, 781, 231, 'equip_beam');
    place('Pets', 565, 781, 195, 'garden_pethouse');
    place('Sky', 545, 1044, 225, 'equip_trampoline');
    const hero = new GymnastView(this, 331, 910, 198, SaveService.activeGymnast());
    void hero.play('idle');
    const move = (x: number, y: number) => {
      this.tweens.killTweensOf(hero);
      const duration = Math.min(670, Math.hypot(x - hero.x, y - hero.y) * 1.6 + 120);
      this.tweens.add({
        targets: hero,
        x,
        y,
        duration,
        ease: 'Sine.inOut',
        onUpdate: (t) => {
          hero.angle = 6 * Math.sin(t.progress * Math.PI * 6);
        },
        onComplete: () => {
          hero.angle = 0;
        },
      });
    };
    this.add
      .zone(360, 685, 720, 800)
      .setDepth(-1)
      .setInteractive()
      .on('pointerup', (p: Phaser.Input.Pointer) => move(p.x, p.worldY - 60));
    pill(360, 1164, 684, 175);
    ['AvatarEditor', 'MinigameHub', 'Shop'].forEach((key, i) => {
      const e = MENU_ENTRIES.find((a) => a.scene === key)!;
      const x = 142 + 218 * i;
      const picture = art(x, 1136, e.art, 114, 106);
      label(x, 1212, e.label, 29);
      go(x, 1161, 206, 173, key, picture);
    });
    // Release name + version (CLAUDE.md: always visible on the main menu).
    this.add
      .text(360, 1266, `${__APP_NAME__} · v${__APP_VERSION__}`, {
        fontFamily: FONT,
        fontSize: '19px',
        color: ink,
      })
      .setOrigin(0.5)
      .setAlpha(0.75);
    // The menu is up: fetch the other scenes' art in the background.
    startPrefetch(this);
  }
}
