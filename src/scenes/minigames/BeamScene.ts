import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { equipment } from '../../ui/apparatus';
import { backdrop, followShadow } from '../../ui/art';
import { MINIGAMES } from '../../data/minigames';
import { PatternGameScene } from './PatternGameScene';
import { Sound } from '../../services/Sound';
import { SidePads } from '../../ui/cues';
import theme from '../../ui/theme.json';

const BEAM_Y = 850; // top of the beam
const BEAM_LEFT = 70;
const BEAM_RIGHT = GAME_WIDTH - 70;
const GYMNAST_H = 320;
const THIGH = (295 / 1536) * GYMNAST_H; // 295 of the drawing's 1536 rows
const STAND_Y = BEAM_Y - GYMNAST_H / 2 + 8;
const BEAM_SLOPE = 0.0925; // rise per pixel of the painted beam
const WALK_MS = 4200; // from one stop to the next
const FALL = 26; // degrees: past this she loses her balance
const STEADY = 11; // up to this she stands straight (the green part of the scale)
const FLIP_ON = 24; // so far a somersault takes her
const WHEEL_FROM = 88; // a cartwheel needs nearly all of the beam
const SCALE_Y = 330; // the scale that shows how much she leans

// Bom: she walks along the beam and leans to one side or the other. Hold the arrow on the other
// side to keep her straight. Every stop ends in a move, the last one in the dismount.
export class BeamScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'beam')!;
  protected readonly introText = `{name} går på bommen och vinglar.\nTryck ◀ eller ▶\nså att hon står rakt!`;
  private pads!: SidePads;
  private gauge!: Phaser.GameObjects.Graphics;
  private walking = false;
  private lean = 0; // degrees, right is positive
  private speed = 0; // degrees per second
  private push = 0; // what makes her lean, new every now and then
  private pushFor = 0;
  private walked = 0; // ms of this round
  private falls = 0;
  private steady = 0; // ms of it that she stood straight
  private fromX = 0;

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
    this.painted = !!equipment(
      this,
      'equip_beam',
      GAME_WIDTH / 2,
      BEAM_Y + 60,
      664,
      this.apparatus?.hue,
      [
        [0.16, 0.95, 230],
        [0.89, 0.7, 210],
      ],
    );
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
    this.walking = false;
    this.pads = new SidePads(this);
    this.gauge = this.add.graphics().setDepth(90);
    const foot = GYMNAST_H / 2 - 8;
    // Under her feet, also when she leans.
    const feet = () => this.view.x - Math.sin(Phaser.Math.DegToRad(this.lean)) * foot;
    const floor = () => (this.landing ? BEAM_Y + 262 : this.standY() + foot);
    this.children.moveBelow(followShadow(this, this.view, foot, 110, floor, feet), this.view);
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
    this.lean = this.speed = this.walked = this.steady = this.pushFor = this.falls = 0;
    this.fromX = this.view.x;
    this.walking = true;
    this.pads.show(true);
    this.say('Håll henne rak!');
  }

  update(_time: number, delta: number): void {
    if (!this.walking) return;
    const ms = Math.min(50, delta) * this.tweens.timeScale;
    const dt = ms / 1000;
    this.walked += ms;
    this.pushFor -= ms;
    if (this.pushFor <= 0) {
      // Pushed to one side for a while, harder on the higher levels. First a calm moment.
      const calm = this.walked < 500;
      const side = Phaser.Math.RND.sign();
      this.push = calm ? 0 : side * (30 + 6 * this.level);
      this.pushFor = calm ? 500 : Phaser.Math.Between(700, 1100);
    }
    // Leaning makes her lean more, like a broom on a hand; the arrows push her back.
    this.speed += (this.lean * 4 + this.push + this.pads.down * 95) * dt;
    this.speed *= Math.exp(-2.2 * dt);
    this.lean += this.speed * dt;
    if (Math.abs(this.lean) <= STEADY) this.steady += ms;
    // The arrow lights up as she begins to tip, early enough to follow it and stay in the green.
    const soon = this.lean + this.speed * 0.4;
    this.pads.light(Math.abs(soon) > 3 ? (soon > 0 ? -1 : 1) : 0);
    if (Math.abs(this.lean) > FALL) return this.slip();

    const t = Math.min(1, this.walked / WALK_MS);
    const x = Phaser.Math.Linear(this.fromX, this.stationX(this.round), t);
    const step = Math.abs(Math.sin(t * Math.PI * 7)) * 7;
    this.stand(x, step);
    this.drawGauge();
    if (t >= 1) this.arrive();
  }

  // On the beam at x, leaning around her feet.
  private stand(x: number, up = 0): void {
    const h = GYMNAST_H / 2 - 8;
    const a = Phaser.Math.DegToRad(this.lean);
    this.view
      .setPosition(x + Math.sin(a) * h, this.standY(x) + h - Math.cos(a) * h - up)
      .setAngle(this.lean);
  }

  private drawGauge(): void {
    const g = this.gauge.clear();
    const at = (deg: number) => Phaser.Math.DegToRad(deg * 2.6 - 90);
    const y = SCALE_Y + 110;
    g.lineStyle(44, 0xffffff, 0.95).beginPath().arc(360, y, 150, at(-29), at(29)).strokePath();
    g.lineStyle(28, 0xffb3c9, 1).beginPath().arc(360, y, 150, at(-27), at(27)).strokePath();
    g.lineStyle(28, 0x7be0a8, 1).beginPath().arc(360, y, 150, at(-STEADY), at(STEADY)).strokePath();
    const a = at(Phaser.Math.Clamp(this.lean, -26, 26));
    const [cx, cy] = [360 + Math.cos(a) * 150, y + Math.sin(a) * 150];
    g.fillStyle(0xffffff, 1).fillCircle(cx, cy, 24);
    g.fillStyle(Phaser.Display.Color.HexStringToColor(theme.plum).color, 1).fillCircle(cx, cy, 17);
  }

  private rest(): void {
    this.walking = false;
    this.pads.show(false);
    this.gauge.clear();
  }

  // Back up from leaning, around her feet.
  private straighten(x: number, duration: number, then: () => void): void {
    this.tweens.add({
      targets: this,
      lean: 0,
      duration,
      ease: 'Sine.inOut',
      onUpdate: () => {
        this.stand(x);
        if (this.pads.shown) this.drawGauge(); // she goes on walking: the scale follows her back
      },
      onComplete: then,
    });
  }

  // At the stop: stars for how long she stood straight, then her move.
  private arrive(): void {
    this.rest();
    const share = this.steady / this.walked;
    const straight = share >= 0.8 ? 3 : share >= 0.6 ? 2 : share >= 0.4 ? 1 : 0;
    const got = this.falls ? Math.min(straight, 2 - this.falls) : straight;
    this.straighten(this.stationX(this.round), 160, () => {
      this.award(Math.max(0, got));
      this.perform(got);
    });
  }

  // She does her move, better with more stars.
  private perform(got: number): void {
    if (got <= 0 && this.round < this.def.rounds) {
      this.time.delayedCall(700, () => this.roundDone());
      return;
    }
    const last = this.round === this.def.rounds;
    const done = () => this.roundDone();
    if (last) {
      // Dismount: up from the beam and down on the mat in front of it, a flip if she did well.
      this.landing = true;
      this.tweens.add({ targets: this.view, x: GAME_WIDTH / 2 + 40, duration: 900 });
      if (got >= 2) this.salto(900, 'salto');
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
    if (this.tumble) return void this.wheel(done);
    switch (this.move?.pose) {
      case 'flip':
        Sound.play('whoosh');
        // A step further along the beam, as she turns.
        this.salto(840);
        this.tweens.add({ targets: this.view, x: this.view.x + FLIP_ON, duration: 840 });
        this.tweens.chain({
          targets: this.view,
          tweens: [
            { y: this.standY() - 170, duration: 420, ease: 'Quad.out' },
            { y: this.standY(this.view.x + FLIP_ON), duration: 420, ease: 'Quad.in' },
          ],
          onComplete: () => {
            Sound.play('thud');
            void this.landed().then(done);
          },
        });
        break;
      case 'straddle': {
        const posed = this.rigPose();
        this.tweens.add({
          targets: this.view,
          y: this.standY() - 110,
          duration: 510 * this.tweens.timeScale, // as long in the air as pose_straddle, at real speed
          ease: 'Quad.out',
          yoyo: true,
          onComplete: () => void posed.then(done),
        });
        break;
      }
      case 'tuck': {
        // Knäböj: her legs fold and she sinks just as much, so her feet stay on the beam.
        void this.rigPose();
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

  // A cartwheel along the beam, and back to where she was.
  private async wheel(done: () => void): Promise<void> {
    const back = this.view.x;
    const hop = (x: number) =>
      new Promise<void>((resolve) => {
        const from = this.view.x;
        this.tweens.add({
          targets: { t: 0 },
          t: 1,
          duration: 380,
          onUpdate: ({ progress: t }) => {
            this.view.x = Phaser.Math.Linear(from, x, t);
            this.view.y = this.standY() - 45 * Math.sin(t * Math.PI);
          },
          onComplete: () => {
            this.view.setPosition(x, this.standY(x));
            resolve();
          },
        });
      });
    await hop(WHEEL_FROM);
    Sound.play('whoosh');
    // The beam runs uphill: she follows it.
    const follow = () => this.view.setY(this.standY());
    this.events.on('postupdate', follow);
    await this.view.play(this.tumble!, { to: GAME_WIDTH - WHEEL_FROM });
    this.events.off('postupdate', follow);
    await hop(back);
    done();
  }

  // She loses her balance: she catches herself, and on she goes from the same place.
  private slip(): void {
    this.walking = false;
    this.falls++;
    this.speed = this.pushFor = 0;
    this.lean = Phaser.Math.Clamp(this.lean, -FALL, FALL);
    const x = Phaser.Math.Linear(
      this.fromX,
      this.stationX(this.round),
      Math.min(1, this.walked / WALK_MS),
    );
    Sound.play('almost');
    this.pads.light(0);
    this.straighten(x, 480, () => (this.walking = true));
  }
}
