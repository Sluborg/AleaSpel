import type Phaser from 'phaser';

// One rule for every touch in the game: a tap is a press and a release on the same thing. A press
// that turned into a scroll, a pan or a drag is not a tap, whatever the finger is over when it
// lets go. ScrollList and RoomScene call `cancelTap`; buttons and `onTap` ask `isTap`.
const cancelled = new WeakMap<Phaser.Input.Pointer, number>();

// A pop-up or a place has just opened or closed: a press in the next moment was meant for what was there
// before (a quick double tap), not for what is there now.
const SETTLE_MS = 350;
let settled = 0;

export function settleTaps(ms = SETTLE_MS): void {
  settled = performance.now() + ms;
}

export function cancelTap(p: Phaser.Input.Pointer): void {
  cancelled.set(p, p.downTime);
}

export function isTap(p: Phaser.Input.Pointer): boolean {
  // The phone took the touch away (a call, a swipe from the edge): not a tap either.
  return cancelled.get(p) !== p.downTime && p.downTime >= settled && !p.wasCanceled;
}

// Runs `run` on a real tap on an interactive object.
export function onTap<T extends Phaser.GameObjects.GameObject>(
  obj: T,
  run: (p: Phaser.Input.Pointer) => void,
): T {
  let owner: number | undefined;
  obj.on('pointerdown', (p: Phaser.Input.Pointer) => (owner = p.id));
  obj.on('pointerout', () => (owner = undefined));
  obj.on('pointerup', (p: Phaser.Input.Pointer) => {
    const fire = owner === p.id && isTap(p);
    owner = undefined;
    if (fire) run(p);
  });
  return obj;
}
