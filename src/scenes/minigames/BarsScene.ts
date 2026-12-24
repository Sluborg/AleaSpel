import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { bars, equipment } from '../../ui/apparatus';
import { backdrop, followShadow } from '../../ui/art';
import { MINIGAMES } from '../../data/minigames';
import { PatternGameScene } from './PatternGameScene';
import { Sound } from '../../services/Sound';

const BAR_X = GAME_WIDTH / 2;
// Lowered so 180 deg handstand, giant swing top, and release flight stay completely below the
// move card (y = 140..360) while hanging feet remain above the blue landing mat (y = 960).
const BAR_Y = 655;
const GYMNAST_H = 290;
const WINDOW_MS = 3600;
const READ_MS = 400;

// Barr: she hangs by her hands from the high bar and swings while you draw; a good pattern
// becomes a full swing around the grip (or a release move), a miss is a small dangle.
export class BarsScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'bars')!;
  protected readonly introText = `{name} gungar på barren.\nRita mönstret medan hon\nsvänger, så snurrar hon!`;
  private pivot!: Phaser.GameObjects.Container;
  private swing?: Phaser.Tweens.Tween;
  private windowTimer?: Phaser.Time.TimerEvent;
  private hangY = 134;

  constructor() {
    super('Bars');
  }

  protected drawWorld(): void {
    const g = this.add.graphics();
    if (!backdrop(this, 'bg_gym_hall')) {
      g.fillStyle(0xf6e7d2, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      g.fillStyle(0xe8d3b6, 1).fillRect(0, 0, GAME_WIDTH, 300);
      g.fillStyle(0x6fa8dc, 1).fillRect(0, 1000, GAME_WIDTH, GAME_HEIGHT - 1000);
    }
    if (equipment(this, 'equip_mat', GAME_WIDTH / 2, 1050, 700)) {
      bars(this.add.graphics(), 118, GAME_WIDTH - 118, BAR_Y, 829, 1010);
      return;
    }
    g.fillStyle(0x4f8fd0, 1).fillRoundedRect(20, 960, GAME_WIDTH - 40, 90, 20);
    // Uprights, the low bar behind and the high bar in front.
    g.fillStyle(0x7a7a85, 1);
    g.fillRect(120, 530, 20, 470).fillRect(GAME_WIDTH - 140, 530, 20, 470);
    g.fillStyle(0xc9a06c, 1).fillRoundedRect(130, 820, GAME_WIDTH - 260, 18, 9);
    g.fillStyle(0xd9b48c, 1).fillRoundedRect(110, BAR_Y - 9, GAME_WIDTH - 220, 18, 9);
  }

  protected gymnastStart() {
    return { x: BAR_X, y: BAR_Y + this.hangY, height: GYMNAST_H };
  }

  create(data: { gymnastId?: string }): void {
    super.create(data);
    this.hangY = this.view.gripOffsetY();
    // Re-parent the gymnast under a pivot at the bar with her raised hands at (0, 0) on the bar,
    // so rotating the pivot turns her around her grip, not her head.
    this.pivot = this.add.container(BAR_X, BAR_Y);
    this.pivot.add(this.view);
    this.view.setPosition(0, this.hangY);
    const shadow = followShadow(this, this.view, GYMNAST_H / 2 - 8, 130, () => 1070);
    this.children.moveBelow(shadow, this.pivot);
    void this.view.setGripMode(true);
  }

  protected override letGo(): void {
    this.tweens.killTweensOf(this.pivot);
    // In front of the task's card, like on the other apparatus.
    this.pivot.setAngle(0).setDepth(160);
    void this.view.setGripMode(false);
  }

  protected override takeHold(): void {
    this.pivot.setDepth(0);
    this.view.stopMove(); // a cheer that still ran took her hands off the bar again
    void this.view.setGripMode(true);
  }

  protected override rigPose(): void {
    const pose = this.move?.pose;
    if (pose === 'tuck') void this.view.play('bar_tuck');
    else if (pose === 'pike') void this.view.play('bar_pike');
    else super.rigPose();
  }

  // Between rounds she keeps hold of the bar: a happy little swing instead of a cheer.
  protected override react(got: number): void {
    if (this.round >= this.def.rounds) return super.react(got);
    this.tweens.add({
      targets: this.pivot,
      angle: got > 0 ? 14 : 5,
      duration: 150,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.inOut',
    });
  }

  protected playRound(): void {
    this.tweens.killTweensOf(this.pivot);
    this.pivot.setAngle(0);
    this.view.setPosition(0, this.hangY);
    void this.view.setGripMode(true);
    this.time.delayedCall(READ_MS, () => {
      this.openWindow();
      this.swing = this.tweens.add({
        targets: this.pivot,
        angle: { from: -35, to: 35 },
        duration: 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
      this.windowTimer = this.time.delayedCall(WINDOW_MS, () => {
        this.swing?.stop();
        this.tweens.add({
          targets: this.pivot,
          angle: 0,
          duration: 300,
          onComplete: () => this.roundDone(),
        });
      });
    });
  }

  protected onPattern(got: number): void {
    this.windowTimer?.remove();
    this.swing?.stop();
    const done = () => {
      this.pivot.setAngle(0);
      this.view
        .setPosition(0, this.hangY)
        .setAngle(0)
        .setScale(this.view.scaleX > 0 ? this.view.scaleX : -this.view.scaleX);
      void this.view.setGripMode(true);
      this.roundDone();
    };
    if (got === 0) {
      this.tweens.add({
        targets: this.pivot,
        angle: { from: this.pivot.angle, to: 8 },
        duration: 250,
        yoyo: true,
        repeat: 1,
        onComplete: done,
      });
      return;
    }
    Sound.play('whoosh');
    const last = this.round === this.def.rounds;
    if (last) {
      // Dismount: one giant swing around the grip, let go and land on the mat.
      this.tweens.add({
        targets: this.pivot,
        angle: this.pivot.angle + 360,
        duration: 800,
        ease: 'Sine.in',
        onComplete: () => {
          void this.view.setGripMode(false);
          this.pivot.remove(this.view);
          this.add.existing(this.view);
          this.view.setPosition(BAR_X + 60, BAR_Y + this.hangY).setAngle(0);
          this.tweens.add({
            targets: this.view,
            // On the mat, in front of the bars.
            x: BAR_X + 90,
            y: 1070 - GYMNAST_H / 2 + 8,
            angle: got >= 2 ? 360 : 0,
            duration: 650,
            ease: 'Quad.in',
            onComplete: () => this.roundDone(),
          });
        },
      });
      return;
    }
    if (this.move?.id === 'handstand') {
      // Swing up around the grip to balanced handstand over the bar, hold, then swing down.
      this.tweens.add({
        targets: this.pivot,
        angle: 180,
        duration: 560,
        ease: 'Quad.out',
        onComplete: () => {
          this.time.delayedCall(320, () => {
            this.tweens.add({
              targets: this.pivot,
              angle: 360,
              duration: 520,
              ease: 'Quad.in',
              onComplete: done,
            });
          });
        },
      });
      return;
    }
    switch (this.move?.pose) {
      case 'flip':
        this.tweens.add({
          targets: this.pivot,
          angle: this.pivot.angle + 720,
          duration: 1300,
          ease: 'Sine.inOut',
          onComplete: done,
        });
        break;
      case 'straddle':
        // Release and catch: fly up above the bar in straddle, then catch back on the grip.
        // Release peak (-85) keeps her head well clear below the move card (bottom at y = 360).
        // Her arms are back up in the grip before her hands reach the bar (bar_release_flight).
        void this.view.setGripMode(false);
        void this.view.play('bar_release_flight');
        this.tweens.add({
          targets: this.pivot,
          angle: 0,
          duration: 200,
          ease: 'Sine.out',
        });
        // The flight runs at real speed (like the pose), so the arms are always up in time.
        this.tweens.add({
          targets: this.view,
          y: -85,
          duration: 450 * (this.tweens.timeScale || 1),
          yoyo: true,
          ease: 'Quad.out',
          onComplete: () => {
            this.view.stopMove();
            done();
          },
        });
        break;
      case 'pike':
      case 'tuck':
        this.tweens.add({
          targets: this.pivot,
          angle: this.pivot.angle + 360,
          duration: 900,
          ease: 'Sine.inOut',
          onComplete: done,
        });
        this.rigPose();
        break;
      default:
        this.tweens.add({
          targets: this.pivot,
          angle: this.pivot.angle + 360,
          duration: 900,
          ease: 'Sine.inOut',
          onComplete: done,
        });
    }
  }
}
