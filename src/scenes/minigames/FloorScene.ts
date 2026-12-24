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
const READ_MS = 900; // card is shown this long before the prep bounce

// Fristående: her floor routine. Draw the pattern on the card while she takes off, and she does
// the move. All the patterns are here, a new one each round.
export class FloorScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'floor')!;
  protected readonly introText = `{name} gör 5 rörelser på golvet.\nRita mönstret på kortet\ninnan hon landar!`;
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
    equipment(this, 'equip_mat', GAME_WIDTH / 2, MAT_Y + 20, 700);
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

  private jump(): void {
    Sound.play('whoosh');
    const scale = this.view.scaleX;
    this.tweens.add({
      targets: this.view,
      y: APEX,
      duration: UP_MS,
      ease: 'Quad.out',
      yoyo: true,
      onYoyo: () => this.performPose(),
      onComplete: () => {
        this.view
          .setScale(scale)
          .setAngle(0)
          .setPosition(GAME_WIDTH / 2, STAND_Y);
        Sound.play('thud');
        this.roundDone();
      },
    });
  }

  protected onPattern(got: number): void {
    this.gotStars = got;
  }

  // The pose plays at the apex if the pattern was already drawn.
  private performPose(): void {
    if (!this.move || !this.patternDone || this.gotStars === 0) return;
    const t = (props: object) =>
      this.tweens.add({ targets: this.view, duration: 300, yoyo: true, ...props });
    switch (this.move.pose) {
      // Real body poses from the cut-out rig.
      case 'tuck':
      case 'pike':
      case 'straddle':
        this.rigPose();
        break;
      case 'flip':
        this.tweens.add({
          targets: this.view,
          angle: this.flipAngle(),
          duration: 600,
          onComplete: () => this.view.setAngle(0),
        });
        break;
      default:
        t({ angle: 8 });
    }
  }
}
