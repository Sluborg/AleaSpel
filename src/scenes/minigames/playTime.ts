import type Phaser from 'phaser';

// How long she has played since now, in ms. Time with the phone put away does not count, so it never
// costs a star: a frame that took longer than this was no frame.
const FRAME_MAX = 250;

export function playTime(scene: Phaser.Scene): () => number {
  let ms = 0;
  let last = performance.now();
  const step = () => {
    const now = performance.now();
    if (!document.hidden) ms += Math.min(FRAME_MAX, now - last);
    last = now;
  };
  scene.events.on('update', step);
  scene.events.once('shutdown', () => scene.events.off('update', step));
  return () => ms;
}
