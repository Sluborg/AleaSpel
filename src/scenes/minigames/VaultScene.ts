import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { equipment } from '../../ui/apparatus';
import { backdrop, followShadow } from '../../ui/art';
import { MINIGAMES } from '../../data/minigames';
import { PatternGameScene } from './PatternGameScene';
import { playTime } from './playTime';
import { Sound } from '../../services/Sound';
import { drawCue, GOOD_MS, PERFECT_MS, SidePads, type Side } from '../../ui/cues';

const FLOOR_Y = 1010;
const GYMNAST_H = 300;
const STAND_Y = FLOOR_Y - GYMNAST_H / 2 + 8;
const START_X = 110;
const BOARD_X = 262;
const TABLE_X = 400;
const LAND_X = 592;
const LAND_Y = STAND_Y + 22; // the middle of the mat
const APEX_Y = 545; // just over the table, and below the move card
const HANDS_Y = 598; // on her hands on the table
const STEPS = 6;
const LAST_MS = 900; // from the last step to the board
const FLIGHT_MS = 1600;
const POSE_MS = 980; // pose_tuck, pose_pike ..., which play at real speed on every level
const EARLY_MS = GOOD_MS * 1.4; // this long before the board a tap begins to count

// Hopp: run with left, right, left, right (the foot that shines), then tap when the rings meet on
// the board. A quick run gives a star, the right moment on the board two.
export class VaultScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'vault')!;
  protected readonly introText = `Spring fort!\nTryck vänster, höger, vänster.\nTryck när ringarna möts\npå hoppbrädan.`;
  private gotStars = 0;
  private slow = false; // the last run missed the star for speed
  private pads!: SidePads;
  private cue!: Phaser.GameObjects.Graphics;
  private steps = 0;
  private next: Side = -1;
  private ran = () => 0; // how long she has run, in ms
  private mode: 'wait' | 'run' | 'board' = 'wait';
  private ready = false; // the rings are close enough
  private missed = false; // no tap at the board
  private boardIn = 0; // ms until she is on the board

  constructor() {
    super('Vault');
  }

  protected drawWorld(): void {
    const g = this.add.graphics();
    if (!backdrop(this, 'bg_gym_hall')) {
      g.fillStyle(0xf6e7d2, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      g.fillStyle(0xe8d3b6, 1).fillRect(0, 0, GAME_WIDTH, 560);
      g.fillStyle(0xbfe3ff, 1);
      for (const x of [90, 300, 510]) g.fillRoundedRect(x, 120, 130, 170, 16);
      g.fillStyle(0x6fa8dc, 1).fillRect(0, FLOOR_Y, GAME_WIDTH, GAME_HEIGHT - FLOOR_Y);
    }
    if (this.textures.exists('equip_vault')) {
      g.fillStyle(0xffffff, 0.45).fillRoundedRect(-40, FLOOR_Y - 16, BOARD_X + 20, 56, 20);
      g.fillStyle(0xb48ae6, 0.9).fillRoundedRect(-40, FLOOR_Y - 10, BOARD_X + 14, 44, 16);
      equipment(this, 'equip_mat', LAND_X, FLOOR_Y + 26, 250);
      // The painted board stands under BOARD_X, the table right behind it.
      equipment(this, 'equip_vault', BOARD_X + 62, FLOOR_Y - 118, 420, this.apparatus?.hue);
      return;
    }
    // Runway, springboard, vault table, landing mat.
    g.fillStyle(0xd94f8c, 1).fillRect(0, FLOOR_Y, BOARD_X - 40, 14);
    g.fillStyle(0xf3d9a4, 1).fillTriangle(
      BOARD_X - 60,
      FLOOR_Y,
      BOARD_X + 40,
      FLOOR_Y,
      BOARD_X + 40,
      FLOOR_Y - 46,
    );
    g.fillStyle(0x7a7a85, 1).fillRect(TABLE_X - 14, FLOOR_Y - 250, 28, 250);
    g.fillStyle(0x5aa9ff, 1).fillRoundedRect(TABLE_X - 80, FLOOR_Y - 300, 160, 60, 24);
    g.fillStyle(0x4f8fd0, 1).fillRoundedRect(LAND_X - 100, FLOOR_Y - 30, 200, 40, 14);
  }

  protected gymnastStart() {
    return { x: START_X, y: STAND_Y, height: GYMNAST_H };
  }

  create(data: { gymnastId?: string }): void {
    super.create(data);
    this.slow = this.missed = false;
    this.mode = 'wait';
    this.pads = new SidePads(this, 'feet');
    this.pads.onPress = (side) => this.press(side);
    this.cue = this.add.graphics().setDepth(90);
    this.children.moveBelow(followShadow(this, this.view, 136, 130), this.view);
  }

  protected playRound(): void {
    this.gotStars = 0;
    // Back at the start for the next one: she comes into view there, instead of jumping back.
    if (this.view.x !== START_X) {
      this.view.stopMove();
      this.view.setPosition(START_X, STAND_Y).setAngle(0).setAlpha(0);
      this.tweens.add({ targets: this.view, alpha: 1, duration: 260 });
    }
    this.steps = 0;
    this.next = -1;
    this.mode = 'run';
    // What to do better than the last time.
    const run = this.slow ? 'Spring ännu fortare!' : 'Spring fort: vänster, höger!';
    // The tap gives the most stars.
    this.say(this.missed ? 'Tryck när ringarna möts!' : run);
    this.pads.show(true);
    this.pads.light(this.next, true);
  }

  private press(side: Side): void {
    if (this.mode === 'board') return this.jump();
    if (this.mode !== 'run') return;
    if (side !== this.next) return this.pads.light(this.next, true); // the other foot calls
    if (!this.steps) this.ran = playTime(this);
    this.steps++;
    this.next = side === 1 ? -1 : 1;
    this.pads.light(this.next);
    Sound.play('tap');
    // A step forward, leaning into it.
    const x = START_X + ((BOARD_X - 60 - START_X) * this.steps) / STEPS;
    this.tweens.add({ targets: this.view, x, duration: 110 });
    this.view.setAngle(5 * side).setY(STAND_Y - 24);
    this.tweens.add({ targets: this.view, y: STAND_Y, angle: 0, duration: 140 });
    if (this.steps === STEPS) this.toBoard();
  }

  // The last step takes her onto the board; the rings show when.
  private toBoard(): void {
    // Two and a half steps a second is a quick run on level 1, four on level 5.
    const quick = (STEPS - 1) * [400, 360, 320, 285, 250][this.level - 1];
    this.slow = this.ran() > quick;
    if (!this.slow) this.gotStars = 1;
    this.say('Vänta på ringarna …');
    this.ready = false;
    this.missed = true;
    this.boardIn = LAST_MS; // not the 0 of the round before: a double tap on the last step is too early
    this.pads.show(false);
    this.mode = 'board';
    const from = this.view.x;
    this.tweens.killTweensOf(this.view);
    this.view.setAngle(0).setY(STAND_Y);
    this.tweens.add({
      targets: { t: 0 },
      t: 1,
      duration: LAST_MS,
      onUpdate: (tween) => {
        const t = tween.progress;
        this.boardIn = LAST_MS * (1 - t);
        this.view.setPosition(
          Phaser.Math.Linear(START_X + (from - START_X), BOARD_X, t),
          STAND_Y - Math.abs(Math.sin(t * Math.PI * 3)) * 14,
        );
        if (this.mode !== 'board') return;
        drawCue(this.cue, BOARD_X, FLOOR_Y - 8, this.boardIn, 62, EARLY_MS);
        if (!this.ready && this.boardIn <= EARLY_MS) {
          this.ready = true;
          this.say('Tryck nu!');
        }
      },
      onComplete: () => {
        // A tap a moment after she has left the board counts as well.
        this.boardIn = 0;
        this.time.delayedCall(GOOD_MS, () => {
          this.mode = 'wait';
          this.cue.clear();
          this.say();
        });
        this.fly();
      },
    });
  }

  // Tapped at the board. Too early does not count: her thumbs may still be running.
  private jump(): void {
    if (this.boardIn > EARLY_MS) return;
    this.missed = false;
    this.mode = 'wait';
    this.cue.clear();
    this.say();
    this.gotStars += this.boardIn <= PERFECT_MS * 1.5 ? 2 : 1;
    Sound.play('star1');
  }

  private fly(): void {
    Sound.play('boing');
    const s = this.view.scaleX;
    const over = this.gotStars > 0 && this.tumble;
    if (over) this.salto(FLIGHT_MS, `vault_${over}`);
    else {
      // Over the table at the latest; earlier on a quick level, so her legs are straight when she
      // lands. A somersault begins a little before the top.
      const last = FLIGHT_MS - (POSE_MS + 60) * this.time.timeScale;
      const top = FLIGHT_MS * (this.move?.pose === 'flip' ? 0.36 : 0.5);
      const from = Math.min(top, last);
      this.time.delayedCall(from, () => this.pose(FLIGHT_MS - from));
    }
    // On her hands she stands on the table for a moment.
    const [up, on] = over ? [FLIGHT_MS * 0.42, FLIGHT_MS * 0.13] : [FLIGHT_MS / 2, 0];
    const down = FLIGHT_MS - up - on;
    const { x } = this.view;
    this.tweens.chain({
      targets: this.view,
      tweens: over
        ? [
            { x: TABLE_X - 6, duration: up },
            { x: TABLE_X + 6, duration: on },
            { x: LAND_X, duration: down },
          ]
        : [{ x: { from: x, to: LAND_X }, duration: FLIGHT_MS }],
    });
    this.tweens.chain({
      targets: this.view,
      tweens: [
        {
          y: over ? HANDS_Y : APEX_Y,
          duration: up,
          ease: 'Quad.out',
          onComplete: () => {
            this.award(this.gotStars);
          },
        },
        ...(over ? [{ y: HANDS_Y, duration: on }] : []),
        { y: LAND_Y, duration: down, ease: 'Quad.in' },
      ],
      onComplete: () => {
        this.view.setScale(s).setAngle(0).setY(LAND_Y);
        this.land();
      },
    });
  }

  private pose(ms: number): void {
    if (!this.move || this.gotStars === 0) return;
    switch (this.move.pose) {
      case 'flip':
        this.salto(ms);
        break;
      // Real body poses from the cut-out rig.
      default:
        void this.rigPose();
    }
  }

  // A stuck landing with two stars or more, else a stumble.
  private land(): void {
    Sound.play('thud');
    if (this.gotStars >= 2 && this.move?.pose === 'flip') this.roundDone();
    else if (this.gotStars >= 2) {
      this.tweens.add({
        targets: this.view,
        scaleY: this.view.scaleY * 0.9,
        duration: 120,
        yoyo: true,
        onComplete: () => this.roundDone(),
      });
    } else {
      this.tweens.add({
        targets: this.view,
        x: LAND_X + 40,
        angle: 12,
        duration: 200,
        yoyo: true,
        onComplete: () => {
          this.view.setAngle(0);
          this.roundDone();
        },
      });
    }
  }
}
