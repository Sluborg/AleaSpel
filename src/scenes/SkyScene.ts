import { BLEED, FONT } from '../config';
import { SaveService } from '../services/SaveService';
import { artImage, backdrop } from '../ui/art';
import { GymnastView } from '../ui/GymnastView';
import { introCard, resultCard } from '../ui/gameCards';
import { BaseScene } from './BaseScene';
import { Sound } from '../services/Sound';

// Tap once per jump as the gymnast passes the gold ring. The target moves with each jump.
export class SkyScene extends BaseScene {
  constructor() {
    super('Sky');
  }
  create() {
    backdrop(this, 'bg_trampoline_field');
    this.add.rectangle(360, 640, 720, 1280 + 2 * BLEED, 0x372752, 0.17);
    this.addBackButton();
    const text = (x: number, y: number, msg: string, size = 36) =>
      this.add
        .text(x, y, msg, {
          fontFamily: FONT,
          fontSize: size + 'px',
          fontStyle: 'bold',
          align: 'center',
          color: '#462964',
          stroke: '#ffffff',
          strokeThickness: 8,
        })
        .setOrigin(0.5);
    this.addPillTitle('Stjärnhopp', 360, 79, 400);
    const best = SaveService.get().skyBest ?? 0;
    const info = text(360, 163, 'Rekord  ' + best + ' / 5');
    artImage(this, 360, 956, 'equip_trampoline', 520, 303);
    const ring = this.add.circle(360, 380, 85, 0xffef88, 0.42).setStrokeStyle(10, 0xffbc28);
    const radius = ring.radius;
    const inTarget = () => Math.abs(hero.y - ring.y) <= radius;
    const hero = new GymnastView(this, 360, 803, 286, SaveService.activeGymnast(), 'traning');
    // A sibling stays at the scoring origin even while the pose changes.
    const halo = this.add.circle(hero.x, hero.y, 35, 0x473261).setStrokeStyle(4, 0xffffff);
    const star = this.add.star(hero.x, hero.y, 5, 14, 29, 0xffda43).setStrokeStyle(3, 0xfffbdf);
    const syncMarker = () => {
      halo.setY(hero.y);
      star.setY(hero.y);
      if (open) ring.setStrokeStyle(10, inTarget() ? 0x17865e : 0xffbc28);
    };
    const feedback = text(540, 430, '', 32);
    let score = 0,
      round = 0,
      open = false;
    const tap = this.add.zone(360, 640, 720, 1280 + 2 * BLEED).setInteractive();
    tap.on('pointerdown', () => {
      if (!open) return;
      open = false;
      const hit = inTarget();
      Sound.play(hit ? 'star2' : 'almost');
      if (hit) {
        score++;
        void hero.play('pose_tuck');
      }
      ring.setStrokeStyle(10, hit ? 0x32d4a3 : 0xff899f);
      feedback.setText(hit ? 'Snyggt!' : 'Nästan!').setY(ring.y - 85);
      info.setText('Hopp ' + round + ' / 5     Träffar ' + score);
    });
    const finish = () => {
      tap.destroy();
      ring.destroy();
      halo.destroy();
      star.destroy();
      feedback.destroy();
      SaveService.update((s) => {
        s.medals += score;
        s.skyBest = Math.max(score, best);
      });
      info.setText('Rekord  ' + Math.max(score, best) + ' / 5');
      void hero.play('victory');
      Sound.play(score > best ? 'win' : 'done');
      resultCard(this, {
        title: score > best ? '🎉 Nytt rekord!' : score ? 'Bra jobbat!' : 'Bra kämpat!',
        stars: score,
        max: 5,
        reward: score ? `+${score} 🏅` : 'Snart går det!',
        status: `Rekord ${Math.max(score, best)}   ·   Du har ${SaveService.get().medals} 🏅`,
        note: 'Fler träffar ger fler 🏅!',
        again: () => this.scene.restart(),
        done: () => this.goBack(),
      });
    };
    const jump = () => {
      const y = [355, 422, 480, 382, 518][round++];
      info.setText('Hopp ' + round + ' / 5     Träffar ' + score);
      feedback.setText('');
      ring.setY(y).setStrokeStyle(10, 0xffbc28);

      this.time.delayedCall(500, () => {
        open = true;
        Sound.play('boing');
        this.tweens.add({
          targets: hero,
          onUpdate: syncMarker,
          y: 340,
          duration: 1040,
          yoyo: true,
          ease: 'Quad.out',
          onComplete: () => {
            open = false;
            this.tweens.add({
              targets: hero,
              onUpdate: syncMarker,
              y: 826,
              scaleY: 0.91,
              duration: 130,
              yoyo: true,
              onComplete: () => {
                if (round === 5) finish();
                else jump();
              },
            });
          },
        });
      });
    };
    introCard(this, {
      title: 'Stjärnhopp',
      how: 'Tryck på skärmen\nnär stjärnan är i ringen!',
      status: best ? `Rekord: ${best} av 5` : 'Första gången!',
      go: jump,
    });
  }
}
