import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { equipment } from '../../ui/apparatus';
import { backdrop, followShadow } from '../../ui/art';
import { MINIGAMES } from '../../data/minigames';
import { PatternGameScene } from './PatternGameScene';
import { Sound } from '../../services/Sound';

const MAT_Y = 1010;
const GYMNAST_H = 360;
const STAND_Y = MAT_Y - GYMNAST_H / 2 + 10;
const APEX = 555; // her head stays below the move card
const UP_MS = 1000;
const PREP_MS = 900;
const EXTRA_MS = 450; // half of the little jump for a pattern drawn on her way down
// Where a cartwheel begins and where it ends at most.
const LEFT = 66;
const RIGHT = GAME_WIDTH - 66;
// As long as the jump the other moves are drawn in.
const BOUNCES = 6;
const BOUNCE_MS = (PREP_MS + 2 * UP_MS) / BOUNCES;
const FLIP_MS = 820; // up in a somersault
const READ_MS = 900; // card is shown this long before the prep bounce

// Fristående: her floor routine. Draw the pattern on the card while she takes off, and she does
// the move. All the patterns are here, a new one each round.
export class FloorScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'floor')!;
  protected readonly introText = `{name} gör 5 rörelser på golvet.\nRita mönstret med fingret,\nså gör hon rörelsen!`;
  protected override readonly draws = true;
  private gotStars = 0;
  private performed = false;

  constructor() {
    super('Floor');
  }

  protected drawWorld(): void {
    if (!backdrop(this, 'bg_gym_hall'))
      this.add
        .graphics()
        .fillStyle(0xf6e7d2, 1)
        .fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT)
        .fillStyle(0x6fa8dc, 1)
        .fillRect(0, 960, GAME_WIDTH, GAME_HEIGHT - 960);
    equipment(this, 'equip_mat', GAME_WIDTH / 2, MAT_Y + 20, 700, this.apparatus?.hue);
  }

  protected gymnastStart() {
    return { x: GAME_WIDTH / 2, y: STAND_Y, height: GYMNAST_H };
  }

  create(data: { gymnastId?: string }): void {
    super.create(data);
    const shadow = followShadow(this, this.view, GYMNAST_H / 2 - 10, 170);
    this.children.moveBelow(shadow, this.view);
  }

  protected playRound(): void {
    this.gotStars = 0;
    this.performed = false;
    this.openWindow();
    if (Math.abs(this.view.x - GAME_WIDTH / 2) > 4) void this.hop(GAME_WIDTH / 2);
    // A somersault or a cartwheel starts from the mat: she bounces a little until it is drawn.
    if (this.move?.pose === 'flip') return void this.time.delayedCall(READ_MS, () => this.bounce());
    // Time to read the card, she bends her knees, then jumps.
    this.time.delayedCall(READ_MS, () =>
      this.tweens.add({
        targets: this.view,
        y: STAND_Y + 30,
        scaleY: this.view.scaleY * 0.92,
        duration: PREP_MS / 2,
        yoyo: true,
        ease: 'Sine.inOut',
        onComplete: () => this.jump(),
      }),
    );
  }

  // Her feet stay on the mat, only her knees go; as soon as the pattern is drawn, off she goes.
  private bounce(left = BOUNCES): void {
    if (!this.patternDone && left) {
      void this.view.play('ready', { ms: BOUNCE_MS - 40 }); // up again before the next
      let gone = false; // a removed tween can still have one more update
      const next = () => {
        if (gone) return;
        gone = true;
        wait.remove();
        this.bounce(left - 1);
      };
      const wait = this.tweens.addCounter({
        duration: BOUNCE_MS,
        onUpdate: () => this.patternDone && next(),
        onComplete: next,
      });
      return;
    }
    this.closeWindow(); // counts a line she is still drawing
    if (!this.gotStars) this.roundDone();
    else if (this.tumble) void this.tumbling();
    else this.jump(FLIP_MS);
  }

  private jump(ms = UP_MS): void {
    Sound.play('whoosh');
    const scale = this.view.scaleX;
    // A somersault begins as she leaves the mat.
    const flip = this.move?.pose === 'flip';
    if (flip) this.performPose(2 * ms);
    this.tweens.add({
      targets: this.view,
      y: APEX,
      duration: ms,
      ease: 'Quad.out',
      yoyo: true,
      onYoyo: () => {
        if (!flip) this.performPose();
      },
      onComplete: () => {
        this.view.setScale(scale).setAngle(0).setY(STAND_Y);
        Sound.play('thud');
        this.closeWindow(); // counts a line she is still drawing
        if (this.performed || !this.gotStars) this.roundDone();
        else this.extraJump();
      },
    });
  }

  // She drew it after the top of the jump: she bounces once more and does it then.
  private extraJump(): void {
    Sound.play('whoosh');
    this.performPose();
    this.tweens.add({
      targets: this.view,
      y: STAND_Y - 190,
      duration: EXTRA_MS,
      ease: 'Quad.out',
      yoyo: true,
      onComplete: () => {
        this.view.setY(STAND_Y);
        Sound.play('thud');
        this.roundDone();
      },
    });
  }

  // A cartwheel, a roll: along the mat, and back to the middle.
  private async tumbling(): Promise<void> {
    this.performed = true;
    void this.view.play('relax');
    if (this.view.x > LEFT + 4) await this.hop(LEFT);
    Sound.play('whoosh');
    await this.view.play(this.tumble!, { to: RIGHT });
    await this.hop(GAME_WIDTH / 2);
    this.roundDone();
  }

  private hop(x: number): Promise<void> {
    return new Promise((resolve) => {
      this.tweens.add({ targets: this.view, x, duration: 320, ease: 'Sine.inOut' });
      this.tweens.add({
        targets: this.view,
        y: STAND_Y - 50,
        duration: 160,
        ease: 'Quad.out',
        yoyo: true,
        onComplete: () => {
          this.view.setPosition(x, STAND_Y);
          resolve();
        },
      });
    });
  }

  protected onPattern(got: number): void {
    this.gotStars = got;
  }

  // Other poses play at the apex, if the pattern was already drawn.
  private performPose(ms = 0): void {
    if (!this.move || !this.patternDone || this.gotStars === 0) return;
    this.performed = true;
    switch (this.move.pose) {
      case 'flip':
        this.salto(ms);
        // On the way she turns.
        this.tweens.add({
          targets: this.view,
          x: this.view.x + (this.move.turn === 'salto_back' ? -90 : 90),
          duration: ms,
        });
        break;
      // Real body poses from the cut-out rig.
      default:
        this.turning = true;
        void this.rigPose();
    }
  }
}
