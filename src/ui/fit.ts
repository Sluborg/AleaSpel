import type Phaser from 'phaser';
import { GAME_HEIGHT, view } from '../config';
import { panelCount } from './Panel';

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
// Behind a pop-up it waits until that is gone: a list made meanwhile would belong to the pop-up.
// It waits while `busy` too.
// Nothing to wait for (`behind`) when it only moves what is seen behind the pop-up.
export function onResize(
  scene: Phaser.Scene,
  place: () => void,
  busy = () => false,
  behind = false,
): void {
  const run = () => {
    scene.events.off('update', run);
    if ((panelCount(scene) && !behind) || busy()) scene.events.on('update', run);
    else place();
  };
  scene.scale.on('resize', run);
  scene.events.once('shutdown', () => {
    scene.scale.off('resize', run);
    scene.events.off('update', run);
  });
}
