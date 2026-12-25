import type Phaser from 'phaser';
import { GAME_HEIGHT, view } from '../config';

// Centres the 720x1280 design area on a taller canvas (see BLEED in config.ts). Called when a
// scene starts and after every resize. Only the vertical scroll and bounds change; rooms keep
// their sideways scroll.
export function fitCamera(scene: Phaser.Scene): void {
  const cam = scene.cameras.main;
  if (!cam) return;
  if (cam.useBounds) {
    const b = cam.getBounds();
    cam.setBounds(b.x, -view.bleed, b.width, GAME_HEIGHT + 2 * view.bleed);
  }
  cam.setScroll(cam.scrollX, -view.bleed);
}

// Runs `place` again when the screen changes its height, for what stands lower on a tall phone.
export function onResize(scene: Phaser.Scene, place: () => void): void {
  scene.scale.on('resize', place);
  scene.events.once('shutdown', () => scene.scale.off('resize', place));
}
