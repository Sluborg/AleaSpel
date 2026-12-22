import Phaser from 'phaser';

// Fix a UI object and everything inside it to the screen. Input hit tests use each object's own
// scroll factor, so children of a pinned container must be pinned too.
export function pin<T extends Phaser.GameObjects.GameObject>(obj: T): T {
  (obj as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor?.(0, 1);
  if (obj instanceof Phaser.GameObjects.Container) obj.list.forEach((c) => pin(c));
  return obj;
}
