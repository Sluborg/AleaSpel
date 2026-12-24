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
const READ_MS = 400; // card is shown this long before the prep bounce

// Studsmatta: the gymnast bounces; draw the pattern on the card while she is in the air.
export class TrampolineScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'trampoline')!;
  protected readonly introText = `{name} hoppar 5 gånger.\nRita mönstret på kortet\nmedan hon är i luften!`;
  private gotStars = 0;

  private bed?: Phaser.GameObjects.Image;

  constructor() {
    super('Trampoline');
  }

  protected drawWorld(): void {
    const g = this.add.graphics();
    if (!backdrop(this, 'bg_trampoline_field')) {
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
    this.bed = equipment(this, 'equip_trampoline', GAME_WIDTH / 2, MAT_Y + 31, 640);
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
  }

  protected playRound(): void {
    this.gotStars = 0;
    this.openWindow();
    // Time to read the card, a small prep bounce, then the big jump.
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
    Sound.play('boing');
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
        this.bounce();
        this.roundDone();
      },
    });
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
