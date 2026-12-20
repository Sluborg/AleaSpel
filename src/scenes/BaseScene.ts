import Phaser from 'phaser';
import { COLORS, FONT, GAME_WIDTH, MIN_TOUCH } from '../config';
import { missingAssets, queueAssets } from '../services/AssetStream';
import { createButton } from '../ui/Button';
import { fitCamera } from '../ui/fit';

const NO_ART_WAIT = new Set(['MainMenu', 'AvatarEditor']);
export abstract class BaseScene extends Phaser.Scene {
  // Runs on every start, before preload and create: centre the design area on tall screens.
  init(): void {
    fitCamera(this);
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

  protected addBackButton(target = 'MainMenu', data?: object): Phaser.GameObjects.Container {
    const pad = 20;
    const button = createButton(
      this,
      pad + MIN_TOUCH / 2,
      pad + MIN_TOUCH / 2,
      '',
      () => this.scene.start(target, data),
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
