import { BLEED } from '../config';
import { SaveService } from '../services/SaveService';
import { applyHue, artImage, backdrop, followShadow, groundShadow, iconOrEmoji } from '../ui/art';
import { GYM_EQUIPMENT } from '../data/gymEquipment';
import { FEET } from '../data/wardrobe';
import { iconText } from '../ui/IconText';
import { GymnastView } from '../ui/GymnastView';
import { introCard, recordText, resultCard } from '../ui/gameCards';
import { BaseScene } from './BaseScene';
import { Sound } from '../services/Sound';

const TOP = 400; // how high her middle comes
const STARS = [310, 378, 436, 335, 474];

// A star hangs in a gold ring over the trampoline. She jumps with her arms up: tap when her hands
// are in the ring, and she takes the star. It hangs at a new height every jump.
export class SkyScene extends BaseScene {
  constructor() {
    super('Sky');
  }
  // `apparatus`: the trampoline she tapped in Gymmet, with its own colours.
  create(data: { apparatus?: string }) {
    backdrop(this, 'bg_trampoline_field');
    this.addBackButton();
    const text = (x: number, y: number, originX = 0.5) =>
      iconText(this, x, y, '', { size: 32, pill: true, originX });
    this.addTitle('Stjärnhopp');
    const best = SaveService.get().skyBest ?? 0;
    // Empty until she starts, like in the other games.
    const points = text(30, 178, 0);
    const progress = text(690, 178, 1);
    groundShadow(this, 360, 1085, 560);
    const own = GYM_EQUIPMENT.find((e) => e.id === data.apparatus);
    applyHue(artImage(this, 360, 956, 'equip_trampoline', 520, 303), own?.hue);
    const ring = this.add.circle(360, STARS[0], 85, 0xffef88, 0.42).setStrokeStyle(10, 0xffbc28);
    const star = iconOrEmoji(this, 360, STARS[0], 'icon_star', '⭐', 104);
    const hands = () => hero.y - hero.gripOffsetY();
    const inTarget = () => Math.abs(hands() - ring.y) <= ring.radius;
    const hero = new GymnastView(this, 360, 803, 286, SaveService.activeGymnast(), 'traning');
    this.children.moveBelow(followShadow(this, hero, 286 * FEET, 130), hero);
    const starScale = star.scale;
    const syncRing = () => {
      if (open) ring.setStrokeStyle(10, inTarget() ? 0x17865e : 0xffbc28);
    };
    const feedback = text(570, 430);
    let score = 0,
      round = 0,
      open = false,
      falling = false,
      missed = false;
    const tap = this.add.zone(360, 640, 720, 1280 + 2 * BLEED).setInteractive();
    tap.on('pointerdown', () => {
      if (!open) return;
      open = false;
      const hit = inTarget();
      Sound.play(hit ? 'star2' : 'almost');
      if (hit) {
        score++;
        // The star goes to the score.
        this.tweens.add({
          targets: star,
          x: 80,
          y: 178,
          scale: star.scale * 0.4,
          alpha: 0,
          duration: 420,
          ease: 'Sine.in',
          onComplete: () => points.setText(`⭐ ${score}`),
        });
      }
      ring.setStrokeStyle(10, hit ? 0x32d4a3 : 0xff899f);
      // Is she on her way to the ring, or already past it? Low stars she passes up and down.
      const early = hands() > ring.y !== falling;
      const miss = early ? 'För tidigt!' : 'För sent!';
      feedback.setText(hit ? 'Snyggt!' : miss).setY(ring.y);
    });
    const finish = () => {
      tap.destroy();
      ring.destroy();
      star.destroy();
      feedback.destroy();
      SaveService.update((s) => {
        s.medals += score;
        s.skyBest = Math.max(score, best);
      });
      void hero.play('victory');
      Sound.play(score > best ? 'win' : 'done');
      resultCard(this, {
        title: score > best ? '🎉 Nytt rekord!' : score ? 'Bra jobbat!' : 'Bra kämpat!',
        stars: score,
        max: 5,
        reward: score ? `+${score} 🏅` : 'Snart går det!',
        status: `Rekord ${Math.max(score, best)} ⭐   ·   Du har ${SaveService.get().medals} 🏅`,
        note: score < 5 ? 'Fler ⭐ ger fler 🏅!' : '',
        again: () => this.scene.restart(),
        done: () => this.goBack(),
      });
    };
    const jump = () => {
      const y = STARS[round++];
      points.setText(`⭐ ${score}`);
      progress.setText(`${round} / 5`);
      // She has not tapped: told until her next one.
      feedback.setText(missed ? 'Tryck på\nskärmen!' : '');
      feedback.setX(missed ? 584 : 570);
      if (missed) feedback.setY(y);
      ring.setY(y).setStrokeStyle(10, 0xffbc28);
      this.tweens.killTweensOf(star);
      star.setPosition(360, y).setScale(starScale).setAlpha(1);

      const off = () => {
        open = true;
        falling = false;
        Sound.play('boing');
        // Arms straight up all the way, so the ring can ask where her hands really are.
        void hero.setGripMode(true, false);
        this.tweens.add({
          targets: hero,
          onUpdate: syncRing,
          onYoyo: () => (falling = true),
          y: TOP,
          duration: 1040,
          yoyo: true,
          ease: 'Quad.out',
          onComplete: () => {
            missed = open;
            open = false;
            // The bed gives, and so do her knees.
            this.tweens.add({ targets: hero, y: 826, duration: 130, yoyo: true });
            void hero.setGripMode(false);
            void hero.play('stick').then(() => (round === 5 ? finish() : jump()));
          },
        });
      };
      // She bends her knees and swings her arms, then she is off.
      this.time.delayedCall(180, () => void hero.play('takeoff').then(off));
    };
    introCard(this, {
      title: 'Stjärnhopp',
      how: 'Tryck på skärmen\nnär hon når stjärnan!',
      status: recordText(SaveService.get().skyBest),
      go: jump,
    });
  }
}
