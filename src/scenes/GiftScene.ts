import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import { giftEvent, type GameEvent } from '../data/events';
import { FURNITURE } from '../data/furniture';
import type { Tone } from '../data/gymEquipment';
import { whereIs, type ShopItem } from '../data/shop';
import { ensureArt, thumbId } from '../services/AssetStream';
import {
  nextGift,
  nextGiftAt,
  openGift,
  pileUntil,
  waitingGifts,
  type GiftKind,
  type GiftReward,
} from '../services/Gifts';
import { localDate } from '../services/SaveService';
import { Sound } from '../services/Sound';
import {
  applyHue,
  artImage,
  backdrop,
  clothesPicture,
  followShadow,
  groundShadow,
  hasArt,
  softGlow,
  visibleBox,
} from '../ui/art';
import { createButton } from '../ui/Button';
import { burst, confetti, CONFETTI, lightBeams, ring } from '../ui/effects';
import { iconText } from '../ui/IconText';
import { furnitureArtKey } from '../ui/furnitureView';
import { isTap, onTap } from '../ui/tap';
import { BaseScene } from './BaseScene';

const BOX_Y = 640;

// Every present looks the same at first. After its taps it opens, or turns into silver, and silver
// opens or turns into gold. Silver and gold are the painted box in another tone.
interface Stage {
  taps: number;
  cheer: string;
  light: number;
  bits: number[]; // its confetti
  tone?: Tone;
}
const STAGES: Record<GiftKind, Stage> = {
  plain: { taps: 3, cheer: '', light: 0xffa6d3, bits: CONFETTI },
  silver: {
    taps: 3,
    cheer: 'Silverpaket!\nTryck mer!',
    light: 0xffffff,
    bits: [0xffffff, 0xdfe6fa, 0xb4c2ea, 0x8ecbff],
    tone: { rgb: [1.14, 1.16, 1.26], keep: 0 },
  },
  gold: {
    taps: 5,
    cheer: 'GULDPAKET!\nTryck, tryck, tryck!',
    light: 0xffd23c,
    bits: [0xffd23c, 0xfff0a0, 0xffb000, 0xff8fc0],
    tone: { rgb: [1.38, 1.1, 0.42], keep: 0.15 },
  },
};
const WAY: Record<GiftKind, GiftKind[]> = {
  plain: ['plain'],
  silver: ['plain', 'silver'],
  gold: ['plain', 'silver', 'gold'],
};
// The sound climbs this scale, tap by tap.
const CALM_MS = 900; // this long without a tap, and she has stopped drumming
const CLIMB = [-5, -3, -1, 0, 2, 4, 5, 7, 9, 11, 14];

// Daglig present: tap the box a few times, it opens with confetti and shows what was inside.
export class GiftScene extends BaseScene {
  private box?: Phaser.GameObjects.Container;
  private lid?: Phaser.GameObjects.Container;
  private boxArt?: Phaser.GameObjects.Image;
  private glow?: Phaser.GameObjects.Image;
  private way: GiftKind[] = []; // what it still turns into, now first
  private left = 0; // taps until something happens
  private taps = 0; // all of them
  private busy = false; // turning, or opened
  private around: (Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle)[] = []; // the event's own things by the present
  private now = new Date(); // which present it is does not change while she taps

  constructor() {
    super('Gift');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.wall); // seen at the edge when it shakes
    backdrop(this, 'bg_welcome');
    this.now = new Date();
    const event = giftEvent(localDate(this.now))?.gifts;
    const { one, many } = event?.word ?? { one: 'present', many: 'presenter' };
    this.addTitle(many[0].toUpperCase() + many.slice(1));
    this.addBackButton();
    const waiting = waitingGifts(this.now);
    this.way = [...WAY[nextGift(this.now)?.kind ?? 'plain']];
    this.left = STAGES.plain.taps;
    this.taps = 0;
    this.busy = false;
    this.decorate(event);
    this.drawBox(waiting > 0);
    if (!waiting) {
      this.say(`Nästa ${one} kommer\n${nextGiftAt(this.now)}!`);
      // It comes while she waits.
      this.time.addEvent({
        delay: 10000,
        loop: true,
        callback: () => waitingGifts() > 0 && this.scene.restart(),
      });
      return;
    }
    const last = pileUntil(this.now);
    // The presents of the days stay, only the pile goes.
    const some = last && last.left < waiting ? `${last.left} ` : '';
    const how = last ? `Öppna ${some}senast ${last.day}!` : 'Tryck på paketet!';
    this.say(waiting > 1 ? `${waiting} ${many} väntar!\n${how}` : how);
  }

  private get stage(): Stage {
    return STAGES[this.way[0]];
  }

  private say(text: string): Phaser.GameObjects.Container {
    this.children.getByName('say')?.destroy();
    return iconText(this, GAME_WIDTH / 2, 990, text, { size: 40, pill: true })
      .setName('say')
      .setDepth(30);
  }

  // A tree on the floor and a star in the window: behind the present, gone when it opens.
  private decorate(event: GameEvent['gifts']): void {
    this.around = (event?.around ?? [])
      .filter((a) => hasArt(this, a.art))
      .flatMap(({ art, x, y, size, stands }) => {
        const picture = artImage(this, x, y, art, size, size);
        if (!stands) {
          // In a cord from the ceiling, as in Mitt rum.
          const top = y - picture.displayHeight / 2 + visibleBox(this, art).top * size + 3;
          const cord = this.add.rectangle(x, top, 3, 1600, 0xb9a3a8).setOrigin(0.5, 1);
          this.children.moveBelow(cord, picture);
          return [cord, picture];
        }
        const { bottom } = visibleBox(this, art);
        picture.y -= (bottom - 0.5) * picture.displayHeight;
        const shadow = groundShadow(this, x, y + 4, size * 0.48).setAlpha(0.7);
        this.children.moveBelow(shadow, picture);
        return [shadow, picture];
      });
  }

  private drawBox(active: boolean): void {
    // Delivered art (ui_gift, swapped for ui_gift_open when it opens), else a drawn box.
    if (hasArt(this, 'ui_gift')) {
      this.boxArt = artImage(this, 0, 0, 'ui_gift', 380, 380);
      // Tomorrow's present: there, but asleep.
      if (!active) this.boxArt.setTint(0xb9a8d6);
      this.lid = undefined;
      this.box = this.add.container(GAME_WIDTH / 2, BOX_Y, [this.boxArt]);
    } else {
      this.boxArt = undefined;
      this.drawnBox(active);
    }
    this.children.moveBelow(followShadow(this, this.box!, 178, 330), this.box!);
    this.glow = softGlow(this, GAME_WIDTH / 2, BOX_Y, 640).setAlpha(0);
    this.children.moveBelow(this.glow, this.box!);
    this.box!.setSize(380, 380).setInteractive({ useHandCursor: true });
    if (!active) return;
    this.tweens.add({
      targets: this.box,
      y: BOX_Y - 20,
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    // On the press, so that two thumbs can drum on it.
    this.box!.on('pointerdown', (p: Phaser.Input.Pointer) => isTap(p) && this.tapBox());
  }

  private drawnBox(active: boolean): void {
    const body = this.add.graphics();
    const colour = active ? 0xff6fae : 0x8a7aa5;
    body.fillStyle(0x000000, 0.2).fillRoundedRect(-150, -60, 300, 230, 24);
    body.fillStyle(colour, 1).fillRoundedRect(-160, -80, 320, 240, 24);
    body.fillStyle(0xffd84d, 1).fillRect(-25, -80, 50, 240);
    const lidG = this.add.graphics();
    lidG.fillStyle(colour, 1).fillRoundedRect(-180, -60, 360, 70, 20);
    lidG.fillStyle(0xffd84d, 1).fillRect(-25, -60, 50, 70);
    lidG.fillStyle(0xffd84d, 1).fillEllipse(-50, -75, 90, 50).fillEllipse(50, -75, 90, 50);
    lidG.fillStyle(0xffb000, 1).fillCircle(0, -70, 20);
    this.lid = this.add.container(0, -60, [lidG]);
    this.box = this.add.container(GAME_WIDTH / 2, BOX_Y, [body, this.lid]);
  }

  private tapBox(): void {
    if (!this.box) return;
    if (this.busy) return this.spark();
    this.taps++;
    this.left--;
    this.spark();
    // It grows, shakes, glows and sparks more for every tap.
    const swing = Math.min(8 + this.taps * 2, 22);
    this.box.setScale(1 + this.taps * 0.03);
    this.tweens.add({
      targets: this.box,
      angle: { from: -swing, to: swing },
      duration: 70,
      yoyo: true,
      repeat: 1,
      onComplete: () => this.box?.setAngle(0),
    });
    this.glow?.setTint(this.stage.light).setAlpha(Math.min(1, 0.3 + this.taps * 0.07));
    // Hearts on gold: a gold star does not show there.
    const kind = this.way[0] === 'gold' ? 'heart' : 'star';
    burst(this, GAME_WIDTH / 2, BOX_Y - 40, kind, 2 + this.taps, { spread: 190, rise: 330 });
    if (this.left > 0) return;
    this.busy = true;
    if (this.way.length > 1) this.turn();
    else this.open();
  }

  // What every tap gives, also one that comes while the box is turning or opening.
  private spark(): void {
    const n = Math.min(Math.max(this.taps, 1), CLIMB.length);
    Sound.play('spark', 2 ** (CLIMB[n - 1] / 12));
    confetti(this, 20, 3 + n, { x: GAME_WIDTH / 2, y: BOX_Y - 60 }, this.stage.bits);
  }

  // Into silver, or from silver into gold.
  private turn(): void {
    const { box, boxArt } = this;
    if (!box) return;
    this.way.shift();
    const { taps, cheer, light, bits, tone } = this.stage;
    this.left = taps;
    const gold = this.way[0] === 'gold';
    this.tweens.add({
      targets: box,
      scale: box.scale * 0.72,
      duration: 260,
      ease: 'Back.in',
      onComplete: () => {
        boxArt?.preFX?.clear();
        if (boxArt) applyHue(boxArt, tone);
        Sound.play(gold ? 'gold' : 'silver');
        ring(this, GAME_WIDTH / 2, BOX_Y, 330, light);
        if (gold) ring(this, GAME_WIDTH / 2, BOX_Y, 470, light);
        confetti(this, 20, gold ? 45 : 25, { x: GAME_WIDTH / 2, y: BOX_Y - 60 }, bits);
        this.cameras.main.shake(gold ? 220 : 140, gold ? 0.006 : 0.004);
        this.glow?.setTint(light);
        this.children.getByName('beams')?.destroy();
        const beams = lightBeams(this, GAME_WIDTH / 2, BOX_Y, gold ? 520 : 400, light);
        this.children.moveBelow(beams.setName('beams'), this.glow!);
        const words = this.say(cheer).setScale(0.4);
        this.tweens.add({ targets: words, scale: 1, duration: 300, ease: 'Back.out' });
        this.tweens.add({
          targets: box,
          scale: 1 + this.taps * 0.03,
          duration: 320,
          ease: 'Back.out',
          onComplete: () => (this.busy = false),
        });
      },
    });
  }

  private open(): void {
    if (!this.box) return;
    const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined;
    const reward = openGift(manifest, this.now);
    if (!reward) {
      this.scene.restart();
      return;
    }
    this.tweens.killTweensOf(this.box);
    this.box.setAngle(0).setY(BOX_Y);
    this.tweens.add({ targets: this.box, scale: 1, duration: 200 });
    // What was inside takes their place.
    this.tweens.add({ targets: this.around, alpha: 0, duration: 300 });
    // Only the gift's own art is loaded, now that it is known (usually prefetched already).
    let waited = false;
    let loaded = false;
    const go = () => {
      if (waited && loaded) this.reveal(reward);
    };
    this.time.delayedCall(300, () => {
      waited = true;
      go();
    });
    this.time.delayedCall(900, () => !loaded && this.say('Vad kan det vara?'));
    ensureArt(
      this,
      reward.items.flatMap((i) => this.rewardArt(i)),
      () => {
        loaded = true;
        go();
      },
    );
  }

  private rewardArt(item: ShopItem): string[] {
    const def = FURNITURE.find((f) => f.id === item.id);
    if (item.art || def) return [item.art ?? def!.art ?? `furn_${def!.id}`];
    return [thumbId(item.id), item.id]; // clothes, also large: it is the only thing on the screen
  }

  private reveal(reward: GiftReward): void {
    this.box?.disableInteractive();
    this.children.getByName('say')?.destroy();
    if (this.boxArt && hasArt(this, 'ui_gift_open')) {
      // Same centre; the open box is a little wider (the lid sits to the right).
      const open = applyHue(artImage(this, 0, 0, 'ui_gift_open', 420, 420), this.stage.tone);
      this.boxArt.destroy();
      this.box?.add(open);
      open.setScale(open.scale * 0.8);
      this.tweens.add({ targets: open, scale: open.scale * 1.25, duration: 300, ease: 'Back.out' });
    }
    if (this.lid)
      this.tweens.add({
        targets: this.lid,
        y: -420,
        angle: 30,
        alpha: 0,
        duration: 500,
        ease: 'Back.in',
      });
    const { light, bits } = this.stage;
    const gold = this.way[0] === 'gold';
    Sound.play(gold ? 'fanfare' : 'gift');
    this.glow?.destroy();
    for (const b of this.children.getAll('name', 'beams')) b.destroy();
    ring(this, GAME_WIDTH / 2, BOX_Y, 330, light);
    confetti(this, 20, gold ? 90 : 40, { x: GAME_WIDTH / 2, y: BOX_Y - 60 }, bits);
    if (gold) {
      this.cameras.main.shake(260, 0.007);
      confetti(this, 20, 40, undefined, bits);
    }
    // Behind the box, so its colour stays clear.
    if (this.way[0] !== 'plain' && this.box)
      this.children.moveBelow(lightBeams(this, GAME_WIDTH / 2, BOX_Y - 230, 430, light), this.box);
    const c = this.add.container(GAME_WIDTH / 2, BOX_Y - 230).setDepth(10);
    const glow = softGlow(this, 0, 0, 460);
    c.add(glow);
    // Not while she still drums on the present: first she sees what she got.
    // By the finger's own clock: the game's stands still while a slow phone works.
    let last = performance.now();
    let pause = 0;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      pause = p.downTime - last;
      last = p.downTime;
    });
    const n = reward.items.length;
    if (!n) c.add(artImage(this, 0, 0, 'icon_medal', 240, 240));
    reward.items.forEach((item, i) => {
      const size = [280, 280, 230, 205][n];
      const at = this.add.container((i - (n - 1) / 2) * (size + 15), 0, [this.rewardPicture(item)]);
      c.add(at.setScale(size / 280));
      // A tap on the thing leads to it.
      onTap(
        at.setSize(280, 280).setInteractive({ useHandCursor: true }),
        () => pause > CALM_MS && this.visitThing(item),
      );
    });
    c.setScale(0);
    this.tweens.add({ targets: c, scale: 1, duration: 500, delay: 250, ease: 'Back.out' });
    this.tweens.add({
      targets: glow,
      scale: glow.scale * 1.15,
      duration: 700,
      yoyo: true,
      repeat: -1,
    });

    const names = reward.items.map((item) => item.name);
    const lines =
      n > 1
        ? [
            `Du fick: ${names[0]}${n > 2 ? ',' : ''}`,
            `${n > 2 ? '' : 'och '}${names.slice(1).join(' och ')}!`,
          ]
        : [n ? `Du fick: ${names[0]}!` : 'Du fick medaljer!'];
    if (n) lines.push(n > 1 ? 'Tryck på en sak så går vi dit!' : whereIs(reward.items[0]).text);
    lines.push(`+${reward.medals} 🏅`);
    iconText(this, GAME_WIDTH / 2, 985, lines.join('\n'), {
      size: 36,
      pill: true,
      maxWidth: GAME_WIDTH - 40,
    }).setDepth(30);
    const more = waitingGifts() > 0;
    // One thing has its own button, as in Butik. With several she taps the one she wants.
    const width = n === 1 ? 310 : undefined;
    createButton(
      this,
      GAME_WIDTH / 2 + (n === 1 ? 165 : 0),
      1170,
      more ? 'Öppna nästa' : 'Klar',
      () => this.scene.start(more ? 'Gift' : 'MainMenu'),
      { width },
    );
    if (n === 1)
      createButton(
        this,
        GAME_WIDTH / 2 - 165,
        1170,
        reward.items[0].kind === 'clothes' ? 'Ta på' : 'Gå dit',
        () => this.visitThing(reward.items[0]),
        { width, tone: 'light' },
      );
  }

  private rewardPicture(item: ShopItem): Phaser.GameObjects.GameObject {
    const def = FURNITURE.find((f) => f.id === item.id);
    const key = item.art ?? (def ? (furnitureArtKey(this, def) ?? '') : item.id);
    if (item.kind === 'clothes' && hasArt(this, thumbId(key)))
      return clothesPicture(this, key, 280, 280);
    if (hasArt(this, key)) return applyHue(artImage(this, 0, 0, key, 280, 280), item.hue);
    return this.add.text(0, 0, item.icon, { fontSize: '160px' }).setOrigin(0.5);
  }
}
