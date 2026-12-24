import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { equipment } from '../../ui/apparatus';
import { backdrop, followShadow } from '../../ui/art';
import { MINIGAMES } from '../../data/minigames';
import { PatternGameScene } from './PatternGameScene';
import { Sound } from '../../services/Sound';

const BEAM_Y = 900; // top of the beam
const BEAM_LEFT = 70;
const BEAM_RIGHT = GAME_WIDTH - 70;
const GYMNAST_H = 320;
const THIGH = (295 / 1536) * GYMNAST_H; // 295 of the drawing's 1536 rows
const STAND_Y = BEAM_Y - GYMNAST_H / 2 + 8;
const BEAM_SLOPE = 0.0925; // rise per pixel of the painted beam
const WINDOW_MS = 3800; // time to draw once she stands still
const READ_MS = 400;

// Bom: the gymnast walks along the beam and stops at each station; draw the pattern before she
// wobbles. The last round is the dismount onto the mat.
export class BeamScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'beam')!;
  protected readonly introText = `{name} går på bommen.\nRita mönstret innan\nhon börjar vingla!`;
  private wobble?: Phaser.Tweens.Tween;
  private windowTimer?: Phaser.Time.TimerEvent;

  private painted = false;

  constructor() {
    super('Beam');
  }

  protected drawWorld(): void {
    const g = this.add.graphics();
    if (!backdrop(this, 'bg_gym_hall')) {
      g.fillStyle(0xf6e7d2, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      g.fillStyle(0xe8d3b6, 1).fillRect(0, 0, GAME_WIDTH, 560);
      // Windows.
      g.fillStyle(0xbfe3ff, 1);
      for (const x of [90, 300, 510]) g.fillRoundedRect(x, 120, 130, 170, 16);
      g.fillStyle(0x6fa8dc, 1).fillRect(0, BEAM_Y + 170, GAME_WIDTH, GAME_HEIGHT - BEAM_Y - 170);
    }
    equipment(this, 'equip_mat', GAME_WIDTH / 2, BEAM_Y + 235, 700);
    this.painted = !!equipment(this, 'equip_beam', GAME_WIDTH / 2, BEAM_Y + 60, 664);
    if (this.painted) return;
    // Mat.
    g.fillStyle(0x4f8fd0, 1).fillRoundedRect(20, BEAM_Y + 130, GAME_WIDTH - 40, 90, 20);
    // Beam legs and beam.
    g.fillStyle(0x7a7a85, 1);
    g.fillRect(BEAM_LEFT + 30, BEAM_Y, 22, 150).fillRect(BEAM_RIGHT - 52, BEAM_Y, 22, 150);
    g.fillStyle(0xd9b48c, 1).fillRoundedRect(BEAM_LEFT, BEAM_Y, BEAM_RIGHT - BEAM_LEFT, 36, 10);
    g.fillStyle(0xb98b5e, 1).fillRect(BEAM_LEFT, BEAM_Y + 26, BEAM_RIGHT - BEAM_LEFT, 10);
  }

  private landing = false; // on her way down to the mat

  create(data: { gymnastId?: string }): void {
    super.create(data);
    this.landing = false;
    const foot = GYMNAST_H / 2 - 8;
    const floor = () => (this.landing ? BEAM_Y + 262 : this.standY() + foot);
    this.children.moveBelow(followShadow(this, this.view, foot, 110, floor), this.view);
  }

  protected gymnastStart() {
    return { x: this.stationX(0), y: this.standY(this.stationX(0)), height: GYMNAST_H };
  }

  // Where she stands at x: the painted beam runs a little uphill.
  private standY(x = this.view.x): number {
    return STAND_Y - (this.painted ? BEAM_SLOPE * (x - GAME_WIDTH / 2) : 0);
  }

  private stationX(round: number): number {
    const n = this.def.rounds;
    const inner = 130;
    return BEAM_LEFT + inner + ((BEAM_RIGHT - BEAM_LEFT - 2 * inner) * round) / n;
  }

  protected playRound(): void {
    const last = this.round === this.def.rounds;
    const tx = last ? this.stationX(this.def.rounds) : this.stationX(this.round);
    // Walk to the next station with small steps, then stand still and the window opens.
    this.tweens.add({
      targets: this.view,
      x: tx,
      duration: 900,
      ease: 'Sine.inOut',
      onUpdate: (tween) => {
        const step = Math.abs(Math.sin(tween.progress * Math.PI * 3)) * 8;
        this.view.setY(this.standY(this.view.x) - step);
      },
      onComplete: () => this.time.delayedCall(READ_MS, () => this.stand()),
    });
  }

  private stand(): void {
    this.openWindow();
    // Growing wobble: gentle at first, clearly urgent at the end of the window.
    this.wobble = this.tweens.add({
      targets: this.view,
      angle: { from: -3, to: 3 },
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.windowTimer = this.time.delayedCall(WINDOW_MS, () => {
      if (!this.patternDone) this.slip();
      this.roundDone();
    });
  }

  protected onPattern(got: number): void {
    this.windowTimer?.remove();
    this.wobble?.stop();
    this.view.setAngle(0);
    if (got === 0) {
      this.slip();
      this.time.delayedCall(600, () => this.roundDone());
      return;
    }
    const last = this.round === this.def.rounds;
    const done = () => this.roundDone();
    if (last) {
      // Dismount: up from the beam and down on the mat in front of it, a flip if the pattern was good.
      this.landing = true;
      this.tweens.add({ targets: this.view, x: GAME_WIDTH / 2 + 40, duration: 900 });
      this.tweens.add({ targets: this.view, angle: got >= 2 ? 360 : 0, duration: 760, delay: 80 });
      this.tweens.chain({
        targets: this.view,
        tweens: [
          { y: this.standY() - 130, duration: 350, ease: 'Quad.out' },
          { y: BEAM_Y + 262 - GYMNAST_H / 2 + 8, duration: 550, ease: 'Quad.in' },
        ],
        onComplete: () => {
          this.view.setAngle(0);
          Sound.play('thud');
          done();
        },
      });
      return;
    }
    switch (this.move?.pose) {
      case 'pike':
        this.rigPose();
        this.time.delayedCall(700, done);
        break;
      case 'flip':
        this.tweens.add({
          targets: this.view,
          y: this.standY() - 120,
          angle: 360,
          duration: 700,
          onComplete: () => {
            this.view.setAngle(0).setY(this.standY());
            done();
          },
        });
        break;
      case 'straddle':
        this.rigPose();
        this.tweens.add({
          targets: this.view,
          y: this.standY() - 90,
          duration: 320,
          yoyo: true,
          onComplete: done,
        });
        break;
      case 'tuck': {
        // Knäböj: her legs fold and she sinks just as much, so her feet stay on the beam.
        this.rigPose();
        const sink = () => this.view.setY(this.standY() + this.view.fold * THIGH);
        this.tweens
          .add({
            targets: { t: 0 },
            t: 1,
            duration: 1000, // pose_tuck, which plays at real speed on every level
            onUpdate: sink,
            onComplete: () => {
              this.view.setY(this.standY());
              done();
            },
          })
          .setTimeScale(1 / (this.tweens.timeScale || 1));
        break;
      }
      default:
        this.tweens.add({
          targets: this.view,
          y: this.standY() - 40,
          duration: 300,
          yoyo: true,
          onComplete: done,
        });
    }
  }

  // A miss: she dips off balance and catches herself.
  private slip(): void {
    this.wobble?.stop();
    this.tweens.add({
      targets: this.view,
      angle: { from: 0, to: 18 },
      y: this.standY() + 40,
      duration: 220,
      yoyo: true,
      onComplete: () => this.view.setAngle(0).setY(this.standY()),
    });
  }
}
