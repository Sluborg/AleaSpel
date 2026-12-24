import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import { giftEvent } from '../data/events';
import { FURNITURE } from '../data/furniture';
import { whereIs, type ShopItem } from '../data/shop';
import { ensureArt, thumbId } from '../services/AssetStream';
import { openGift, waitingGifts, type GiftReward } from '../services/Gifts';
import { localDate } from '../services/SaveService';
import { Sound } from '../services/Sound';
import {
  applyHue,
  artImage,
  backdrop,
  clothesPicture,
  followShadow,
  hasArt,
  softGlow,
} from '../ui/art';
import { createButton } from '../ui/Button';
import { confetti } from '../ui/effects';
import { iconText } from '../ui/IconText';
import { furnitureArtKey } from '../ui/furnitureView';
import { onTap } from '../ui/tap';
import { BaseScene } from './BaseScene';

const BOX_Y = 640;
const TAPS_TO_OPEN = 3;

// Daglig present: tap the box a few times, it opens with confetti and shows what was inside.
export class GiftScene extends BaseScene {
  private box?: Phaser.GameObjects.Container;
  private lid?: Phaser.GameObjects.Container;
  private boxArt?: Phaser.GameObjects.Image;
  private taps = 0;

  constructor() {
    super('Gift');
  }

  create(): void {
    if (!backdrop(this, 'bg_welcome')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle(giftEvent(localDate()) ? 'Julklappar' : 'Daglig present');
    this.addBackButton();
    this.taps = 0;
    const waiting = waitingGifts();
    this.drawBox(waiting > 0);
    if (!waiting) {
      this.say('Nästa present kommer\ni morgon!');
      return;
    }
    this.say(
      waiting > 1
        ? `${waiting} presenter väntar!\nTryck ${TAPS_TO_OPEN} gånger på paketet!`
        : `Tryck ${TAPS_TO_OPEN} gånger\npå paketet!`,
    );
  }

  private say(text: string): void {
    iconText(this, GAME_WIDTH / 2, 990, text, { size: 40, pill: true }).setName('say');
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
    onTap(this.box!, () => this.tapBox());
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
    if (!this.box || this.taps >= TAPS_TO_OPEN) return;
    this.taps++;
    Sound.play('shake');
    this.tweens.add({
      targets: this.box,
      angle: { from: -8 * this.taps, to: 8 * this.taps },
      duration: 70,
      yoyo: true,
      repeat: 1,
      onComplete: () => this.box?.setAngle(0),
    });
    if (this.taps < TAPS_TO_OPEN) return;
    const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined;
    const reward = openGift(manifest);
    if (!reward) return;
    this.box.disableInteractive();
    this.tweens.killTweensOf(this.box);
    this.box.setAngle(0).setY(BOX_Y);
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
    ensureArt(this, this.rewardArt(reward.item), () => {
      loaded = true;
      go();
    });
  }

  private rewardArt(item: ShopItem | undefined): string[] {
    if (!item) return [];
    const def = FURNITURE.find((f) => f.id === item.id);
    return [item.art ?? (def ? (def.art ?? `furn_${def.id}`) : thumbId(item.id))];
  }

  private reveal(reward: GiftReward): void {
    this.children.getByName('say')?.destroy();
    if (this.boxArt && hasArt(this, 'ui_gift_open')) {
      // Same centre; the open box is a little wider (the lid sits to the right).
      const open = artImage(this, 0, 0, 'ui_gift_open', 420, 420);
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
    Sound.play('gift');
    confetti(this, 20, 40, { x: GAME_WIDTH / 2, y: BOX_Y - 60 });
    const c = this.add.container(GAME_WIDTH / 2, BOX_Y - 230).setDepth(10);
    const glow = softGlow(this, 0, 0, 460);
    c.add(glow);
    c.add(this.rewardPicture(reward.item));
    c.setScale(0);
    this.tweens.add({ targets: c, scale: 1, duration: 500, delay: 250, ease: 'Back.out' });
    this.tweens.add({
      targets: glow,
      scale: glow.scale * 1.15,
      duration: 700,
      yoyo: true,
      repeat: -1,
    });

    const special = FURNITURE.find((f) => f.id === reward.item?.id)?.giftOnly;
    const name = reward.item
      ? `${special ? '⭐ ' : ''}Du fick: ${reward.item.name}!`
      : 'Du fick medaljer!';
    const lines = [name, reward.item && whereIs(reward.item).text, `+${reward.medals} 🏅`];
    iconText(this, GAME_WIDTH / 2, 985, lines.filter(Boolean).join('\n'), {
      size: 36,
      pill: true,
      maxWidth: GAME_WIDTH - 40,
    });
    const more = waitingGifts() > 0;
    createButton(this, GAME_WIDTH / 2, 1170, more ? 'Öppna nästa' : 'Klar', () =>
      this.scene.start(more ? 'Gift' : 'MainMenu'),
    );
  }

  private rewardPicture(item: ShopItem | undefined): Phaser.GameObjects.GameObject {
    if (!item) return artImage(this, 0, 0, 'icon_medal', 240, 240);
    const def = FURNITURE.find((f) => f.id === item.id);
    const key = item.art ?? (def ? (furnitureArtKey(this, def) ?? '') : item.id);
    if (item.kind === 'clothes' && hasArt(this, thumbId(key)))
      return clothesPicture(this, key, 280, 280);
    if (hasArt(this, key)) return applyHue(artImage(this, 0, 0, key, 280, 280), item.hue);
    return this.add.text(0, 0, item.icon, { fontSize: '160px' }).setOrigin(0.5);
  }
}
