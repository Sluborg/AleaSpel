import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { bars, equipment } from '../../ui/apparatus';
import { artImage, backdrop, followShadow } from '../../ui/art';
import { burst } from '../../ui/effects';
import { MINIGAMES } from '../../data/minigames';
import { PatternGameScene } from './PatternGameScene';
import { paint } from '../../ui/Button';
import theme from '../../ui/theme.json';
import { Sound } from '../../services/Sound';

const BAR_X = GAME_WIDTH / 2;
// Lowered so 180 deg handstand, giant swing top, and release flight stay completely below the
// move card (y = 140..360) while hanging feet remain above the blue landing mat (y = 960).
const BAR_Y = 655;
const GYMNAST_H = 290;
const TIME_MS = [9000, 7600, 6400, 5500, 4900]; // to spin her three times around, by level
const LAPS = 3;
const TOP_SPEED = 620; // degrees per second: how fast she can follow the finger
const RING = 250; // the path to draw around the bar

// Barr: she hangs from the high bar. Draw circles around the bar with a finger and she swings
// along; three laps, whichever way she likes, before the time is up.
export class BarsScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'bars')!;
  protected readonly introText = `Snurra runt stången\nmed fingret, så snurrar {name}!\nTre varv ger tre stjärnor.`;
  private pivot!: Phaser.GameObjects.Container;
  private spinning = false;
  private side: 1 | -1 = 1; // the way she goes: 1 is clockwise
  private limit = 0; // ms she has
  private wanted = 0; // where the finger has turned her to, in degrees since the start
  private turned = 0; // where she is
  private left = 0; // ms
  // Every finger on the screen: its angle around the bar and how far it has turned. The one that
  // has turned the most is hers, so a thumb that holds the phone does nothing.
  private readonly hands = new Map<Phaser.Input.Pointer, { angle?: number; turned: number }>();
  private turner?: Phaser.Input.Pointer;
  private touched = false;
  private guide!: Phaser.GameObjects.Graphics;
  private hand!: Phaser.GameObjects.Image;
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
    this.spinning = false;
    this.guide = this.add.graphics();
    this.children.moveBelow(this.guide, this.pivot);
    this.hand = artImage(this, 0, 0, 'icon_hand', 110, 110);
    this.hand.setDepth(200).setVisible(false);
    this.hands.clear();
    this.turner = undefined;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      for (const f of this.hands.values()) f.turned = 0;
      this.hands.set(p, { angle: this.angleOf(p), turned: 0 });
      if (!this.turner?.isDown) this.turner = p;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => p.isDown && this.turn(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      this.hands.delete(p);
      if (p === this.turner) this.turner = undefined;
    });
  }

  // Between rounds she keeps hold of the bar: a happy little swing instead of a cheer.
  protected override react(got: number): Promise<void> {
    if (this.round >= this.def.rounds) return super.react(got);
    this.tweens.add({
      targets: this.pivot,
      angle: got > 0 ? 14 : 5,
      duration: 150,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.inOut',
    });
    return Promise.resolve();
  }

  protected playRound(): void {
    this.tweens.killTweensOf(this.pivot);
    this.pivot.setAngle(0);
    this.view.setPosition(0, this.hangY);
    void this.view.setGripMode(true);
    this.side = 1;
    this.limit = TIME_MS[this.level - 1];
    this.wanted = this.turned = 0;
    this.left = this.limit;
    for (const f of this.hands.values()) Object.assign(f, { angle: undefined, turned: 0 });
    this.touched = false;
    this.spinning = true;
    this.say('Snurra med fingret!');
  }

  private angleOf(p: Phaser.Input.Pointer): number | undefined {
    const dx = p.x - BAR_X;
    const dy = p.worldY - BAR_Y;
    // Right at the bar a small move is half a turn.
    return Math.hypot(dx, dy) < 45 ? undefined : Phaser.Math.RadToDeg(Math.atan2(dy, dx));
  }

  private turn(p: Phaser.Input.Pointer): void {
    const f = this.hands.get(p);
    if (!this.spinning || !f) return;
    const before = f.angle;
    f.angle = this.angleOf(p);
    if (f.angle === undefined || before === undefined) return;
    const by = Phaser.Math.Angle.WrapDegrees(f.angle - before);
    f.turned += by;
    const lead = this.turner && this.hands.get(this.turner);
    if (!lead || Math.abs(f.turned) > Math.abs(lead.turned)) this.turner = p;
    if (p !== this.turner) return;
    // She can only be a little behind: a very quick finger does not store up laps.
    this.wanted = Phaser.Math.Clamp(this.wanted + by, this.turned - 170, this.turned + 170);
    this.touched = true;
  }

  private laps(): number {
    return Math.max(0, Math.floor((this.turned * this.side + 1) / 360));
  }

  update(_time: number, delta: number): void {
    if (!this.spinning) return;
    const ms = Math.min(50, delta) * this.tweens.timeScale;
    if (this.touched) this.left -= ms;
    const before = this.laps();
    // Without a finger she swings back down.
    if (!this.turner || this.hands.get(this.turner)?.angle === undefined) {
      const down = Math.round(this.turned / 360) * 360;
      this.wanted = Phaser.Math.Linear(this.wanted, down, 1 - Math.exp(-ms / 260));
    }
    const most = (TOP_SPEED * ms) / 1000;
    this.turned += Phaser.Math.Clamp(this.wanted - this.turned, -most, most);
    if (Math.abs(this.turned) > 5) this.side = this.turned > 0 ? 1 : -1;
    this.pivot.setAngle(this.turned);
    const laps = this.laps();
    if (laps > before) {
      Sound.play('whoosh');
      burst(this, BAR_X, BAR_Y, 'star', 4);
    }
    this.drawGuide(laps);
    if (laps >= LAPS || this.left <= 0) this.finishSpin(Math.min(LAPS, laps));
  }

  // The path around the bar with arrows on it, a dot for each lap, and the time as a bar.
  private drawGuide(laps: number): void {
    const g = this.guide.clear();
    g.lineStyle(16, 0xffffff, 0.8).strokeCircle(BAR_X, BAR_Y, RING);
    g.lineStyle(14, paint(theme.berry), 1);
    for (const at of [0, 120, 240]) {
      const a = Phaser.Math.DegToRad(at + 30 + ((this.limit - this.left) / 14) * this.side * 0.4);
      const [x, y] = [BAR_X + Math.cos(a) * RING, BAR_Y + Math.sin(a) * RING];
      const [tx, ty] = [-Math.sin(a) * this.side, Math.cos(a) * this.side];
      // 60 from its point to its ends.
      g.beginPath()
        .moveTo(x - tx * 24 + ty * 30, y - ty * 24 - tx * 30)
        .lineTo(x + tx * 24, y + ty * 24)
        .lineTo(x - tx * 24 - ty * 30, y - ty * 24 + tx * 30)
        .strokePath();
    }
    for (let i = 0; i < LAPS; i++) {
      const x = BAR_X + (i - 1) * 70;
      g.fillStyle(0xffffff, 1).fillCircle(x, 1130, 27);
      g.fillStyle(i < laps ? 0xffbc28 : 0xe3d9f2, 1).fillCircle(x, 1130, 20);
    }
    g.fillStyle(0xffffff, 1).fillRoundedRect(190, 1180, 340, 30, 15);
    const w = Math.max(20, 328 * (this.left / this.limit));
    g.fillStyle(0x7be0a8, 1).fillRoundedRect(196, 1186, w, 18, 9);
    // Until she tries: a hand that shows how.
    this.hand.setVisible(!this.touched);
    if (!this.touched) {
      const a = Phaser.Math.DegToRad(90) + (this.time.now / 500) * this.side;
      this.hand.setPosition(BAR_X + Math.cos(a) * RING + 20, BAR_Y + Math.sin(a) * RING + 40);
    }
  }

  private finishSpin(got: number): void {
    this.spinning = false;
    this.guide.clear();
    this.hand.setVisible(false);
    this.award(got);
    // Down to hanging, the way she was going.
    const to = Math.ceil((this.turned * this.side - 1) / 360) * 360 * this.side;
    this.tweens.add({
      targets: this.pivot,
      angle: { from: this.turned, to: got ? to : Math.round(this.turned / 360) * 360 },
      duration: got ? 350 : 500,
      ease: 'Sine.out',
      onComplete: () => {
        this.pivot.setAngle(0);
        this.perform(got);
      },
    });
  }

  // Two laps or more: she shows her move as well. The last round is the dismount.
  private perform(got: number): void {
    const done = () => {
      this.pivot.setAngle(0);
      this.view.setPosition(0, this.hangY).setAngle(0).setScale(Math.abs(this.view.scaleX));
      void this.view.setGripMode(true);
      this.roundDone();
    };
    if (got < 2 && this.round < this.def.rounds) return done();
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
          this.view.setPosition(BAR_X, BAR_Y + this.hangY).setAngle(0);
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
        // The poses made for the bar keep her hands on it.
        void this.view.play(this.move.pose === 'pike' ? 'bar_pike' : 'bar_tuck');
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
