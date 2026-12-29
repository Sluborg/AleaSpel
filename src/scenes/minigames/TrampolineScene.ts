import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { equipment } from '../../ui/apparatus';
import { backdrop, followShadow } from '../../ui/art';
import { MINIGAMES } from '../../data/minigames';
import { PatternGameScene } from './PatternGameScene';
import { Sound } from '../../services/Sound';
import { burst } from '../../ui/effects';
import { drawCue, goodMs } from '../../ui/cues';

const MAT_Y = 1010;
const GYMNAST_H = 360;
const STAND_Y = MAT_Y - GYMNAST_H / 2 + 10;
const TAPS = 3; // landings to tap at in a round
const LOW = 150; // the first bounce of a round, and how much each good tap adds
const HIGHER = 85;

const TAP_NOW = 'Tryck när hon landar!';
const airMs = (height: number) => 700 + height * 1.5; // from one landing to the next

// Studsmatta: tap when she lands and she bounces higher, three times. Then she does her move on the
// highest jump. A star for every landing.
export class TrampolineScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'trampoline')!;
  protected readonly introText = `Tryck när {name} landar,\nså studsar hon högre!\nSedan gör hon sin rörelse.`;
  private hits = 0;
  private clock = 0; // ms into the round, on the game's own clock
  private landAt?: number; // the landing she should tap at now
  private late = false; // that landing went by without a tap, and she is still on her way up
  private asking = false; // there is a landing left to tap at in this round
  private told?: Phaser.Time.TimerEvent; // how her last tap was, on the sign
  private boost = 0; // extra height for the bounce under way
  private good = 0; // ms from the landing that count
  private cue!: Phaser.GameObjects.Graphics;

  private bed?: Phaser.GameObjects.Image;

  constructor() {
    super('Trampoline');
  }

  protected drawWorld(): void {
    const g = this.add.graphics();
    // In the hall like the other apparatus; the meadow is for Stjärnhopp.
    if (!backdrop(this, 'bg_gym_hall')) {
      g.fillGradientStyle(0x7fc8ff, 0x7fc8ff, 0xd8f1ff, 0xd8f1ff, 1);
      g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      g.fillStyle(0xffffff, 0.9);
      for (const [x, y, r] of [
        [120, 300, 50],
        [180, 280, 70],
        [250, 310, 55],
        [520, 520, 45],
        [580, 500, 65],
        [650, 530, 50],
      ])
        g.fillCircle(x, y, r);
      g.fillStyle(0x8fd36b, 1).fillRect(0, MAT_Y + 40, GAME_WIDTH, GAME_HEIGHT - MAT_Y - 40);
    }
    // The middle of the painted bed is where she stands.
    this.bed = equipment(
      this,
      'equip_trampoline',
      GAME_WIDTH / 2,
      MAT_Y + 31,
      640,
      this.apparatus?.hue,
    );
    if (this.bed) return;
    g.fillStyle(0x4a4a55, 1);
    g.fillRect(150, MAT_Y, 24, 120).fillRect(GAME_WIDTH - 174, MAT_Y, 24, 120);
    g.fillStyle(0x2b6cb0, 1).fillEllipse(GAME_WIDTH / 2, MAT_Y, 560, 70);
    g.fillStyle(0x1a1a2e, 1).fillEllipse(GAME_WIDTH / 2, MAT_Y, 480, 46);
  }

  protected gymnastStart() {
    return { x: GAME_WIDTH / 2, y: STAND_Y, height: GYMNAST_H };
  }

  create(data: { gymnastId?: string }): void {
    super.create(data);
    const shadow = followShadow(this, this.view, GYMNAST_H / 2 - 10, 170);
    this.children.moveBelow(shadow, this.view);
    this.cue = this.add.graphics().setDepth(90);
    this.landAt = undefined;
    this.told = undefined;
    this.late = false;
    this.good = goodMs(this.level);
    this.input.on('pointerdown', () => this.tap());
  }

  protected playRound(): void {
    this.hits = 0;
    this.clock = 0;
    this.late = false;
    this.asking = true;
    this.say(TAP_NOW);
    this.hop(1);
  }

  // Bounces 1 to 3 end in a landing to tap at; on the fourth, the highest, she does her move.
  private hop(no: number): void {
    const last = no > TAPS;
    if (last) {
      this.asking = false;
      if (!this.told) this.say();
      const air = airMs(LOW + HIGHER * this.hits);
      // A somersault begins as she leaves the bed; the rest when a late tap has had its time.
      const now = this.hits > 0 && this.move?.pose === 'flip';
      if (now) this.performPose(air);
      else this.time.delayedCall(this.good, () => this.hits && this.performPose(air - this.good));
    }
    this.bounceUp(LOW + HIGHER * this.hits, !last, () => {
      if (!last) return this.hop(no + 1);
      this.told?.remove();
      this.told = undefined;
      this.award(this.hits);
      this.roundDone();
    });
  }

  // One bounce, `height` up. A tap just after the landing counts too, and lifts the bounce that has
  // begun.
  private bounceUp(height: number, asks: boolean, landed: () => void): void {
    const ms = airMs(height);
    const start = this.clock;
    let toAsk = asks; // once
    const s = this.view.scaleX;
    this.boost = 0;
    let lift = 0;
    const land = start + ms;
    this.tweens.add({
      targets: { t: 0 },
      t: 1,
      duration: ms,
      onUpdate: (tween) => {
        const t = tween.progress;
        this.clock = start + t * ms;
        if (toAsk && t > 0.35) {
          toAsk = false;
          this.landAt = land;
        }
        if (t > 0.5) this.late = false;
        lift += (this.boost - lift) * 0.2;
        this.view.setY(STAND_Y - 4 * (height + lift) * t * (1 - t));
        this.showCue();
      },
      onComplete: () => {
        this.clock = land;
        this.view
          .setScale(s)
          .setAngle(0)
          .setPosition(GAME_WIDTH / 2, STAND_Y);
        this.bounce();
        landed();
      },
    });
  }

  private showCue(): void {
    if (this.landAt === undefined) return void this.cue.clear();
    const left = this.landAt - this.clock;
    if (left < -this.good) {
      this.landAt = undefined; // missed
      this.late = true;
      return void this.cue.clear();
    }
    drawCue(this.cue, GAME_WIDTH / 2, MAT_Y + 6, left, 74, this.good);
  }

  // How her tap was, long enough to read; then what to do, if there is more to do.
  private tell(words: string): void {
    Sound.play('almost');
    this.say(words);
    this.told?.remove();
    this.told = this.time.delayedCall(1000, () => {
      this.told = undefined;
      this.say(this.asking ? TAP_NOW : undefined);
    });
  }

  private tap(): void {
    // On her way up it is an answer to the landing she just missed, not to the next one.
    if (this.late) {
      this.late = false;
      return this.tell('Lite för sent!');
    }
    if (this.landAt === undefined) return;
    const left = this.landAt - this.clock;
    if (left > this.good * 2.2) return; // far too early: she can still get this one
    this.landAt = undefined;
    this.cue.clear();
    if (left > this.good) return this.tell('Lite för tidigt!');
    this.hits++;
    this.boost = left < 0 ? HIGHER : 0; // the next bounce has begun already
    Sound.play('star1');
    burst(this, GAME_WIDTH / 2, MAT_Y, 'star', 4);
  }

  // The bed gives a little when she lands.
  private bounce(): void {
    Sound.play('thud');
    if (!this.bed) return;
    const s = this.bed.scaleX;
    this.bed.setScale(s);
    this.tweens.add({
      targets: this.bed,
      scaleY: s * 0.93,
      scaleX: s * 1.02,
      duration: 90,
      yoyo: true,
      onComplete: () => this.bed?.setScale(s),
    });
  }

  // Her move, in the air.
  private performPose(ms: number): void {
    if (!this.move) return;
    switch (this.move.pose) {
      case 'flip':
        this.salto(ms);
        break;
      // Real body poses from the cut-out rig.
      default:
        void this.rigPose();
    }
  }
}
