import Phaser from 'phaser';
import theme from '../ui/theme.json';
import { FONT, GAME_WIDTH } from '../config';
import { MEADOW_PLACES, MENU_ROW, ROW_STEP, type MenuPlace } from '../data/menu';
import { startPrefetch } from '../services/AssetStream';
import { waitingGifts } from '../services/Gifts';
import { EVENTS, isEventActive } from '../data/events';
import { localDate, SaveService } from '../services/SaveService';
import { GymnastView } from '../ui/GymnastView';
import { artImage, groundShadow, medalLabel } from '../ui/art';
import { friendsNews } from '../ui/friendsNews';
import { iconText } from '../ui/IconText';
import { meadow } from '../ui/meadow';
import { onTap } from '../ui/tap';
import { BaseScene } from './BaseScene';

const ink = theme.plum;
// How wide the sign with a place's name is.
const signWidth = (name: string) => Math.max(166, name.length * 17 + 46);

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
    const logo = art(360, 108, 'logo_aleaspel', 364, 185).setInteractive();
    let hold: Phaser.Time.TimerEvent | undefined;
    logo.on('pointerdown', () => {
      // Long, so that a child who rests a finger here stays in the menu.
      hold = this.time.delayedCall(4000, () => this.scene.start('MoveLab'));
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
    const place = ({ scene, label: name, art: id, x, y, width }: MenuPlace) => {
      const ground = y - 42;
      for (let i = 0; i < 8; i++) {
        const scale = 1.1 - i * 0.1;
        this.add.ellipse(x, ground - 10, width * 0.94 * scale, 58 * scale, 0x384f42, 0.04);
      }
      // Every building stands on row 490 of its 512 px picture.
      const piece = art(x, ground, id, width).setOrigin(0.5, 490 / 512);
      pill(x, y, signWidth(name), 62);
      label(x, y, name, 32);
      go(x, y - width * 0.4, width, width * 0.86 + 20, scene, piece);
    };
    MEADOW_PLACES.forEach(place);
    // As far down as she goes: her name stays above the bar at the bottom.
    const heroAt = { x: 400, y: 856 };
    const heroH = 300;
    const underHer = groundShadow(this, heroAt.x, heroAt.y + heroH * 0.47, 124);
    const hero = new GymnastView(this, heroAt.x, heroAt.y, heroH, SaveService.activeGymnast());
    void hero.play('idle');
    const name = iconText(this, 0, 0, SaveService.activeGymnast().name, {
      size: 32,
      pill: true,
      maxWidth: 220,
    });
    // Her whole name stays on the screen, also when she walks to its edge.
    const half = name.getBounds().width / 2 + 40;
    const sign = () =>
      name.setPosition(
        Math.max(half, Math.min(GAME_WIDTH - half, hero.x)),
        hero.y + heroH * 0.47 + 32,
      );
    sign();
    // She is who one wants to tap: to her clothes, hair and face.
    // Under the places, over the grass. She walks to the finger, so the next tap there only pleases her.
    let arrived = -Infinity;
    const her = this.add
      .zone(hero.x, hero.y + 20, 120, heroH + 60)
      .setDepth(-0.5)
      .setInteractive({ useHandCursor: true });
    onTap(her, () => {
      if (this.time.now - arrived > 1500) return void this.scene.start('AvatarEditor');
      void hero.play('happy').then(() => hero.play('idle'));
    });
    // In front of a place's name she only stops for a moment, then she walks home.
    const covers = (x: number, y: number) =>
      MEADOW_PLACES.some(
        (p) => Math.abs(x - p.x) < signWidth(p.label) / 2 + 45 && y - 180 < p.y && y + 235 > p.y,
      );
    // The menu may stay open until the next present, or overnight: then it is drawn again, when nobody
    // touches it and she is back in her place.
    this.time.addEvent({
      delay: 2000,
      loop: true,
      callback: () => {
        if (waitingGifts() === n && localDate() === today) return;
        if (this.input.activePointer.isDown || arrived === Infinity) return;
        if (hero.x === heroAt.x && hero.y === heroAt.y) this.scene.restart();
        else move(heroAt.x, heroAt.y);
      },
    });
    let home: Phaser.Time.TimerEvent | undefined;
    const move = (x: number, y: number) => {
      this.tweens.killTweensOf(hero);
      home?.remove();
      arrived = Infinity;
      const duration = Math.min(670, Math.hypot(x - hero.x, y - hero.y) * 1.6 + 120);
      this.tweens.add({
        targets: hero,
        x,
        y,
        duration,
        ease: 'Sine.inOut',
        onUpdate: (t) => {
          hero.angle = 6 * Math.sin(t.progress * Math.PI * 6);
          underHer.setPosition(hero.x, hero.y + heroH * 0.47);
          her.setPosition(hero.x, hero.y + 20);
          sign();
        },
        onComplete: () => {
          hero.angle = 0;
          arrived = this.time.now;
          if (covers(x, y)) home = this.time.delayedCall(2500, () => move(heroAt.x, heroAt.y));
        },
      });
    };
    this.add
      .zone(360, 685, 720, 800)
      .setDepth(-1)
      .setInteractive()
      .on('pointerup', (p: Phaser.Input.Pointer) => {
        // Clear of her medals at the top and the sound button below them, and not on the roof of the gym.
        const y = Phaser.Math.Clamp(p.worldY - 60, 310, heroAt.y);
        move(Phaser.Math.Clamp(p.x, 60, y < 440 ? 410 - (y - 310) * 1.3 : GAME_WIDTH - 60), y);
      });
    pill(360, 1164, 580, 175);
    for (const { scene, label: name, art: id, x, y, width } of MENU_ROW) {
      const picture = art(x, y - 76, id, width, 106);
      label(x, y, name, 29);
      go(x, y - 51, Math.min(256, ROW_STEP), 173, scene, picture);
      if (scene === 'Friends') friendsNews(this, x + 52, y - 118);
    }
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
