import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config';

// The painting includes sky and foreground beyond the design area. Keep the
// horizon aligned with the houses and crop only the sides on extra-tall phones.
export function meadow(scene: Phaser.Scene) {
  const field = scene.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'menu_meadow');
  const cover = () => {
    field.setScale(Math.max(GAME_WIDTH / field.width, scene.scale.height / field.height));
  };
  cover();
  scene.scale.on('resize', cover);
  field.once('destroy', () => scene.scale.off('resize', cover));
}
