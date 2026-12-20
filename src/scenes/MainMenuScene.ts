import theme from '../ui/theme.json';
import { FONT } from '../config';
import { MENU_ENTRIES } from '../data/menu';
import { waitingGifts } from '../services/Gifts';
import { localDate, SaveService } from '../services/SaveService';
import { GymnastView } from '../ui/GymnastView';
import { artImage, iconOrEmoji, medalLabel } from '../ui/art';
import { meadow } from '../ui/meadow';
import { BaseScene } from './BaseScene';

const ink = theme.plum;
export class MainMenuScene extends BaseScene {
  constructor() {
    super('MainMenu');
  }
  create() {
    meadow(this);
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
    const go = (x: number, y: number, w: number, h: number, key: string) => {
      const z = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
      z.on('pointerup', () => this.scene.start(key));
    };
    for (const x of [65, 253, 460, 655]) art(x, 319, 'ext_fence', 208, 75);
    for (const [x, y, w] of [
      [12, 328, 182],
      [680, 317, 178],
      [69, 323, 121],
      [706, 626, 212],
      [5, 639, 184],
      [35, 924, 170],
      [675, 978, 209],
    ])
      art(x, y, 'garden_tree', w);
    for (const [x, y] of [
      [20, 487],
      [654, 485],
      [65, 679],
      [680, 705],
      [28, 1040],
      [639, 1056],
    ])
      art(x, y, 'garden_bush', 126);
    art(188, 965, 'garden_pond', 260, 173);
    const logo = art(360, 108, 'logo_aleaspel', 364, 185).setInteractive();
    let hold: Phaser.Time.TimerEvent | undefined;
    logo.on('pointerdown', () => {
      hold = this.time.delayedCall(1000, () => this.scene.start('MoveLab'));
    });
    logo.on('pointerup', () => hold?.remove());
    logo.on('pointerout', () => hold?.remove());
    pill(621, 88, 166, 75);
    const balance = () =>
      medalLabel(this, 621, 88, String(SaveService.get().medals), {
        fontFamily: FONT,
        fontSize: '34px',
        color: ink,
        fontStyle: 'bold',
      });
    let coins = balance();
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
    go(86, 87, 148, 138, 'Gift');
    const place = (key: string, x: number, y: number, w: number, id?: string) => {
      const entry = MENU_ENTRIES.find((a) => a.scene === key);
      this.add.ellipse(x, y - 38, w * 0.92, 52, 0x437853, 0.22);
      art(x, y - 123, id ?? entry!.art, w, 212);
      if (key === 'Pets') art(x + 71, y - 71, 'icon_menu_pets', 86);
      if (key === 'Gym') art(x - 75, y - 75, 'garden_flowers', 93);
      const name = entry?.label ?? 'Stjärnhopp';
      pill(x, y, Math.max(166, name.length * 17 + 38), 58);
      label(x, y, name, 28);
      go(x, y - 88, 255, 241, key);
    };
    place('Home', 157, 488, 232);
    place('Clubhouse', 560, 474, 231);
    place('Gym', 146, 801, 231, 'equip_beam');
    place('Pets', 565, 781, 195, 'garden_pethouse');
    place('Sky', 545, 1044, 225, 'equip_trampoline');
    const hero = new GymnastView(this, 331, 910, 198, SaveService.activeGymnast());
    void hero.play('idle');
    const move = (x: number, y: number, done?: () => void) => {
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
          done?.();
        },
      });
    };
    this.add
      .zone(360, 685, 720, 800)
      .setDepth(-1)
      .setInteractive()
      .on('pointerup', (p: Phaser.Input.Pointer) => move(p.x, p.y - 60));
    const day = localDate();
    const previous = SaveService.get().hunt;
    let mask = previous?.day === day ? previous.mask : 0;
    const count = () => [1, 2, 4].filter((b) => mask & b).length;
    pill(360, 236, 390, 64, 0x60418c);
    const hint = label(360, 235, '', 28).setColor('#fff');
    const refresh = () =>
      hint.setText(
        mask === 7 ? 'Alla stjärnor hittade!' : 'Hitta stjärnorna   ' + count() + ' / 3',
      );
    refresh();
    const points = [
      [355, 386],
      [344, 633],
      [166, 958],
    ];
    points.forEach(([x, y], i) => {
      const bit = 1 << i;
      if (mask & bit) return;
      this.add.circle(x, y, 42, 0xfffbea, 0.75).setName('halo' + i);
      const star = iconOrEmoji(this, x, y, 'icon_star', '⭐', 75);
      this.tweens.add({
        targets: star,
        y: y - 9,
        duration: 650,
        delay: i * 120,
        ease: 'Sine.inOut',
        yoyo: true,
        repeat: -1,
      });
      const zone = this.add.zone(x, y, 108, 108).setInteractive({ useHandCursor: true });
      zone.once('pointerup', () => {
        zone.destroy();
        star.destroy();
        this.children.getByName('halo' + i)?.destroy();
        mask |= bit;
        const reward = mask === 7 ? 3 : 1;
        SaveService.update((s) => {
          s.hunt = { day, mask };
          s.medals += reward;
        });
        refresh();
        coins.destroy();
        coins = balance();
        move(i === 2 ? 324 : x, y - 38, () => {
          void hero.play('happy');
        });
        const pop = label(x, y - 46, '+' + reward, 47).setStroke('#fff', 9);
        this.tweens.add({
          targets: pop,
          y: y - 117,
          alpha: 0,
          duration: 1150,
          onComplete: () => pop.destroy(),
        });
      });
    });
    pill(360, 1173, 684, 175);
    ['AvatarEditor', 'MinigameHub', 'Shop'].forEach((key, i) => {
      const e = MENU_ENTRIES.find((a) => a.scene === key)!;
      const x = 142 + 218 * i;
      art(x, 1145, e.art, 114, 106);
      label(x, 1221, e.label, 29);
      go(x, 1170, 206, 173, key);
    });
    // Release name + version (CLAUDE.md: always visible on the main menu).
    this.add
      .text(360, 1272, `${__APP_NAME__} · v${__APP_VERSION__}`, {
        fontFamily: FONT,
        fontSize: '19px',
        color: ink,
      })
      .setOrigin(0.5)
      .setAlpha(0.75);
  }
}
