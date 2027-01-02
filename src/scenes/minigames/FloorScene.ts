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
const JUMP_MS = 1400;
// Where a cartwheel begins and where it ends at most.
const LEFT = 66;
const RIGHT = GAME_WIDTH - 78; // a step is taken past it in a landing
const ROLL_LEFT = 195; // a roll is short: in the middle of the mat
// Her time to draw: she bends her knees so many times.
const BOUNCES = 6;
const BOUNCE_MS = 2900 / BOUNCES;
const READ_MS = 900; // the card is shown this long before that

// Fristående: her floor routine. Draw the pattern on the card while she gets ready, and she does
// the move. All the patterns are here, a new one each round.
export class FloorScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'floor')!;
  protected readonly introText = `{name} gör 5 rörelser på golvet.\nRita mönstret med fingret,\nså gör hon rörelsen!`;
  protected override readonly draws = true;
  private gotStars = 0;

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
    this.openWindow();
    const away = Math.abs(this.view.x - GAME_WIDTH / 2) > 4;
    const back = away ? this.skip(GAME_WIDTH / 2, STAND_Y, 50) : Promise.resolve();
    // On a slow phone she may still be on her way.
    this.time.delayedCall(READ_MS, () => void back.then(() => this.bounce()));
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
    else void this.jump();
  }

  private async jump(): Promise<void> {
    // On the way she turns.
    const on = this.move?.pose !== 'flip' ? 0 : this.move.turn === 'salto_back' ? -90 : 90;
    const x = this.view.x + on;
    await this.leap({ x, top: APEX, ms: JUMP_MS, air: () => this.flight(JUMP_MS) });
    this.roundDone();
  }

  // A cartwheel, a roll: along the mat, and back to the middle.
  private async tumbling(): Promise<void> {
    const left = this.tumble === 'roll' ? ROLL_LEFT : LEFT;
    if (this.view.x > left + 4) {
      await this.skip(left);
      await this.landed();
    }
    Sound.play('whoosh');
    await this.view.play(this.tumble!, { to: RIGHT });
    await this.skip(GAME_WIDTH / 2);
    this.roundDone();
  }

  protected onPattern(got: number): void {
    this.gotStars = got;
  }
}
