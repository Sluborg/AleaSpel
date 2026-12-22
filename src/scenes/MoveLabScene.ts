import Phaser from 'phaser';
import { COLORS, FONT, GAME_WIDTH } from '../config';
import { MOVES } from '../data/moves';
import { SaveService } from '../services/SaveService';
import { createButton } from '../ui/Button';
import { GymnastView } from '../ui/GymnastView';
import { BaseScene } from './BaseScene';

// Rörelselabbet: a test bench for the gymnast's moves (Stefan and Motion, not part of the game
// loop). Floor/air moves sit on the default page; slot 16 ("Barr") switches to the bar rail where
// every bars move turns around the raised hands on the bar. Reached with a long press on the logo.
const NAMES: Record<string, string> = {
  idle: 'Andas',
  happy: 'Glad',
  jump: 'Hoppa',
  spin: 'Snurra',
  flip: 'Volt',
  wobble: 'Vingla',
  bow: 'Buga',
  wave: 'Vinka',
  sit: 'Sitta',
  victory: 'Seger',
  arms_up: 'Armar upp',
  star: 'Stjärna',
  landing: 'Landning',
  pose_tuck: 'Grupperad',
  pose_pike: 'Pikerad',
  pose_straddle: 'Gren',
  bar_swing: 'Sväng',
  bar_hip_circle: 'Bukomsväng',
  bar_kip: 'Kipp',
  bar_handstand: 'Handstående',
  bar_knee_lift: 'Knälyft',
  bar_release: 'Släpp & fång',
  bar_giant: 'Jättesväng',
};
const PLANNED = ['wave', 'victory', 'arms_up', 'star', 'landing', 'sit'];
const BAR_MOVES = [
  'bar_swing',
  'bar_hip_circle',
  'bar_kip',
  'bar_handstand',
  'bar_knee_lift',
  'bar_release',
  'bar_giant',
];
// Four columns so every move fits above the bottom edge at MIN_TOUCH (110).
const COLS = 4;
const BTN_W = 160;
const BTN_H = 110;
const GRID_TOP = 830;
const BAR_Y = 480;
// Sized and anchored so even the highest jumps (Armar upp, Volt, Hoppa, Stjärna, Seger) stay
// clear below the title and status line while resting feet sit on the shadow above the buttons.
const FLOOR_H = 400;
const FLOOR_Y = 572;
const BAR_H = 300;

export class MoveLabScene extends BaseScene {
  private view?: GymnastView;
  private status?: Phaser.GameObjects.Text;
  private shadow?: Phaser.GameObjects.Ellipse;
  private barRail?: Phaser.GameObjects.Graphics;
  private grid?: Phaser.GameObjects.Container;
  private mode: 'floor' | 'bars' = 'floor';

  constructor() {
    super('MoveLab');
  }

  create(): void {
    this.mode = 'floor';
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.addTitle('Rörelselabbet');
    this.addBackButton();
    this.shadow = this.add.ellipse(GAME_WIDTH / 2, 748, 220, 38, 0x000000, 0.25);
    this.barRail = this.add.graphics().setVisible(false);
    this.barRail.fillStyle(0x7a7a85, 1);
    this.barRail.fillRect(120, 360, 18, 400).fillRect(GAME_WIDTH - 138, 360, 18, 400);
    this.barRail.fillStyle(0xd9b48c, 1);
    this.barRail.fillRoundedRect(108, BAR_Y - 9, GAME_WIDTH - 216, 18, 9);

    this.status = this.add
      .text(GAME_WIDTH / 2, 148, 'Tryck på en rörelse', {
        fontFamily: FONT,
        fontSize: '30px',
        color: COLORS.textMuted,
      })
      .setOrigin(0.5);

    this.buildStage();
    this.buildGrid();
  }

  private buildStage(): void {
    this.view?.destroy();
    const isBars = this.mode === 'bars';
    this.barRail?.setVisible(isBars);
    this.shadow?.setVisible(!isBars);
    const h = isBars ? BAR_H : FLOOR_H;
    const view = new GymnastView(this, GAME_WIDTH / 2, FLOOR_Y, h, SaveService.activeGymnast());
    if (isBars) {
      view.setPosition(GAME_WIDTH / 2, BAR_Y + view.gripOffsetY());
      void view.setGripMode(true);
    } else {
      void view.prepareRig();
    }
    this.view = view;
  }

  private buildGrid(): void {
    this.grid?.destroy();
    this.grid = this.add.container(0, 0);
    const isBars = this.mode === 'bars';
    const ids = isBars
      ? BAR_MOVES
      : [
          ...MOVES.filter((m) => m.pivot !== 'grip' && !m.id.startsWith('bar_')).map((m) => m.id),
          ...PLANNED.filter((p) => !MOVES.some((m) => m.id === p)),
        ];

    ids.forEach((id, i) => {
      const x = GAME_WIDTH / 2 + ((i % COLS) - (COLS - 1) / 2) * (BTN_W + 16);
      const y = GRID_TOP + Math.floor(i / COLS) * (BTN_H + 12);
      const ready = MOVES.some((m) => m.id === id);
      const label = ready ? (NAMES[id] ?? id) : `${NAMES[id] ?? id}\nsnart`;
      const b = createButton(this, x, y, label, () => this.play(id), {
        width: BTN_W,
        height: BTN_H,
        fontSize: !ready ? 22 : label.length > 9 ? 20 : 26,
        color: ready ? COLORS.primary : 0x6b5a85,
      });
      if (!ready) b.disableInteractive().setAlpha(0.6);
      this.grid!.add(b);
    });

    // Toggle button between floor moves and bar-grip moves (slot 16 on floor, slot 8 on bars).
    const toggleIdx = ids.length;
    const tx = GAME_WIDTH / 2 + ((toggleIdx % COLS) - (COLS - 1) / 2) * (BTN_W + 16);
    const ty = GRID_TOP + Math.floor(toggleIdx / COLS) * (BTN_H + 12);
    const toggle = createButton(
      this,
      tx,
      ty,
      isBars ? 'Golv' : 'Barr',
      () => {
        this.mode = isBars ? 'floor' : 'bars';
        this.status?.setText(
          this.mode === 'bars' ? 'Barr: grepp på stången' : 'Tryck på en rörelse',
        );
        this.buildStage();
        this.buildGrid();
      },
      { width: BTN_W, height: BTN_H, fontSize: 28, color: 0x6a4c93 },
    );
    this.grid.add(toggle);
  }

  private play(id: string): void {
    const started = this.time.now;
    this.status?.setText(`${NAMES[id] ?? id} …`);
    void this.view?.play(id).then(() => {
      const ms = Math.round(this.time.now - started);
      this.status?.setText(`${NAMES[id] ?? id}: ${ms} ms`);
      if (this.scene.isActive() && this.mode === 'floor') void this.view?.play('idle');
    });
  }
}
