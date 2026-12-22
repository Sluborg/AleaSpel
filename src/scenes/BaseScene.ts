import Phaser from 'phaser';
import { COLORS, FONT, GAME_WIDTH, MIN_TOUCH } from '../config';
import { missingAssets, queueAssets } from '../services/AssetStream';
import { armBack, type CanGoBack } from '../services/Back';
import { Sound } from '../services/Sound';
import { createButton } from '../ui/Button';
import { paint } from '../ui/Button';
import { dusk } from '../ui/dusk';
import { fitCamera } from '../ui/fit';
import { dismissTopPanel } from '../ui/Panel';
import { soundToggle } from '../ui/soundToggle';
import { isTap } from '../ui/tap';
import theme from '../ui/theme.json';

const NO_ART_WAIT = new Set(['MainMenu', 'AvatarEditor']);
// Scenes without a painting of their own play in front of the evening meadow. Every other scene
// shows it only while its art loads.
const EVENING = new Set([
  'AvatarEditor',
  'MinigameHub',
  'TeamCompetition',
  'Shop',
  'Pets',
  'MoveLab',
]);
// Registry key: the place she came from when she entered a scene from somewhere else than the menu.
const cameFrom = (key: string) => `from.${key}`;

export abstract class BaseScene extends Phaser.Scene implements CanGoBack {
  private back?: () => void;

  // Runs on every start, before preload and create: centre the design area on tall screens.
  init(): void {
    fitCamera(this);
    Sound.enter(this);
    this.back = undefined;
    this.input.on('gameobjectup', (p: Phaser.Input.Pointer) => isTap(p) && Sound.tap());
    if (this.scene.key === 'MainMenu') {
      for (const key of Object.keys(this.registry.getAll()))
        if (key.startsWith(cameFrom(''))) this.registry.remove(key);
      this.events.once(Phaser.Scenes.Events.CREATE, () => soundToggle(this, 654, 186));
      return;
    }
    armBack();
    // A short fade instead of a hard cut between places.
    this.events.once(Phaser.Scenes.Events.CREATE, () =>
      this.cameras.main.fadeIn(180, 0x47, 0x32, 0x61),
    );
    const evening = dusk(this);
    if (!EVENING.has(this.scene.key))
      this.events.once(Phaser.Scenes.Events.CREATE, () => evening?.destroy());
  }

  preload(): void {
    if (NO_ART_WAIT.has(this.scene.key)) return;
    const missing = missingAssets(this);
    if (!missing.length) return;
    const label = this.add
      .text(GAME_WIDTH / 2, 640, 'Laddar…', {
        fontFamily: FONT,
        fontSize: '36px',
        color: COLORS.text,
      })
      .setOrigin(0.5);
    const progress = (p: number) => label.setText('Laddar… ' + Math.round(p * 100) + ' %');
    this.load.on('progress', progress);
    this.load.once('complete', () => {
      this.load.off('progress', progress);
      label.destroy();
    });
    queueAssets(this, missing);
  }
  protected addTitle(title: string, y = 90): Phaser.GameObjects.Text {
    const text = this.add
      .text(GAME_WIDTH / 2, y, title, {
        fontFamily: FONT,
        fontSize: '56px',
        color: COLORS.text,
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setScrollFactor(0, 1);
    // Long titles shrink so they never touch the back button or the right-hand corner button.
    return text.setScale(Math.min(1, (GAME_WIDTH - 2 * 160) / text.width));
  }

  // The title on a light pill, for scenes with a bright painting behind it.
  protected addPillTitle(title: string, x: number, y: number, maxWidth: number) {
    const text = this.add
      .text(0, 0, title, {
        fontFamily: FONT,
        fontSize: '42px',
        color: theme.plum,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    text.setScale(Math.min(1, (maxWidth - 64) / text.width));
    const w = text.displayWidth + 64;
    const g = this.add.graphics();
    g.fillStyle(paint(theme.shadow), 0.17).fillRoundedRect(-w / 2, -36, w, 84, 42);
    g.fillStyle(paint(theme.paper), 0.94).fillRoundedRect(-w / 2, -42, w, 84, 42);
    return this.add.container(x, y, [g, text]).setScrollFactor(0, 1);
  }

  // Go somewhere from inside a place (a door, a pet, Gå dit): its back arrow returns here.
  protected visit(key: string, data?: object): void {
    this.registry.set(cameFrom(key), this.scene.key);
    this.scene.start(key, data);
  }

  // The phone's back button: a pop-up closes first, then the same as the arrow.
  goBack(): boolean {
    if (dismissTopPanel(this)) return true;
    this.back?.();
    return !!this.back;
  }

  protected setBack(run: () => void): void {
    this.back = run;
  }

  // Always in the upper left. Without a target it goes back to where she came from.
  protected addBackButton(target?: string, data?: object): Phaser.GameObjects.Container {
    this.back ??= () =>
      this.scene.start(
        target ?? (this.registry.get(cameFrom(this.scene.key)) as string | undefined) ?? 'MainMenu',
        data,
      );
    const pad = 20;
    const button = createButton(
      this,
      pad + MIN_TOUCH / 2,
      pad + MIN_TOUCH / 2,
      '',
      () => this.goBack(),
      { width: MIN_TOUCH, height: MIN_TOUCH },
    );
    // A drawn arrow sits exactly in the middle (the ← glyph's font metrics put it off-centre).
    const arrow = this.add.graphics();
    arrow.fillStyle(0xffffff, 1);
    arrow.fillRoundedRect(-8, -6, 28, 12, 6);
    arrow.fillTriangle(-22, 0, -4, -18, -4, 18);
    button.add(arrow);
    return button.setDepth(1000).setScrollFactor(0, 1);
  }
}
