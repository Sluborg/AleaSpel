import type Phaser from 'phaser';

import theme from './theme.json';
import { cancelTap } from './tap';

// What fingers slide (a list, a room) follows one of them: the one that has gone the farthest since
// the last finger came or went. So a thumb that holds the phone does not stop it, two fingers do not
// move it twice, and it never jumps when one lifts. ScrollList and RoomScene share this.
export class Sliding {
  private readonly fingers = new Map<
    Phaser.Input.Pointer,
    { from: number; at: number; gone: number }
  >();
  private lead?: Phaser.Input.Pointer;
  private movedAt = 0;
  // Where the leading finger was in its last moments: how fast it goes when it lets go.
  private trail: { t: number; at: number }[] = [];
  // How far it has moved in all, and what that was when each finger on the screen came down.
  private went = 0;
  private readonly landed = new Map<Phaser.Input.Pointer, number>();

  // Every finger on the screen, also those on a button beside it.
  land(p: Phaser.Input.Pointer): void {
    this.landed.set(p, this.went);
  }

  // A finger that may slide it. `at` is where it is along the way it slides.
  down(p: Phaser.Input.Pointer, at: number): void {
    // A finger the phone lost never let go.
    if (this.lead === p || !this.lead?.isDown) this.lead = undefined;
    this.fingers.set(p, { from: at, at, gone: 0 });
    this.again();
    // It lands on something that another finger moves right now.
    if (this.lead && performance.now() - this.movedAt < 150) cancelTap(p);
  }

  // How far to move it for this step. With `still` the finger is only followed.
  move(p: Phaser.Input.Pointer, at: number, still = false): number {
    const f = this.fingers.get(p);
    if (!f || !p.isDown) return 0;
    let by = at - f.at;
    f.at = at;
    if (still) return 0;
    f.gone += by;
    if (this.lead !== p) {
      // Clearly ahead: two that slide side by side do not take turns.
      const ahead = this.lead ? Math.abs(this.fingers.get(this.lead)?.gone ?? 0) : 0;
      if (Math.abs(f.gone) <= ahead + theme.dragThreshold) return 0;
      // What she has slid so far counts, but never twice.
      if (!this.lead) by = f.gone;
      this.lead = p;
      this.trail = [{ t: p.downTime, at: f.from }];
    }
    this.trail = [...this.trail.filter((s) => p.moveTime - s.t < 150), { t: p.moveTime, at }];
    this.went += Math.abs(by);
    this.movedAt = performance.now();
    // It moves under every finger on the screen: once it shows, none of them is a tap any more.
    for (const [q, then] of this.landed)
      if (q.isDown && (q === p || this.went - then > theme.dragThreshold)) cancelTap(q);
    return by;
  }

  // 'lead' if it was the finger that moved it, 'other' if it only lay there.
  up(p: Phaser.Input.Pointer): 'lead' | 'other' | undefined {
    if (!this.fingers.delete(p)) return undefined;
    if (this.lead !== p) return 'other';
    this.lead = undefined;
    this.again();
    return 'lead';
  }

  // How fast it was going when `p`, the lead, let go, per ms. Phaser's own velocity lags behind: it
  // starts from where the finger was last time, so a quick flick could roll the wrong way.
  speed(p: Phaser.Input.Pointer): number {
    const last = this.trail.at(-1);
    // A finger that rested before it let go gives none.
    if (!last || p.upTime - last.t > 60) return 0;
    // Back in time to the last turn: a flick that turns back at the end goes the new way. A tremble
    // as the finger lifts is no turn.
    let first = last;
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const s = this.trail[i];
      const way = Math.sign(first.at - last.at);
      const on = (s.at - first.at) * way; // farther from the end than any so far?
      if (Math.abs(first.at - last.at) > theme.dragThreshold && on < -theme.dragThreshold) break;
      if (!way || on >= 0 || Math.abs(s.at - last.at) > Math.abs(first.at - last.at)) first = s;
    }
    if (first === last) return 0;
    return (last.at - first.at) / Math.max(8, last.t - first.t);
  }

  letGo(): void {
    this.fingers.clear();
    this.lead = undefined;
  }

  // Nothing under the fingers on it is tapped (it rolls on by itself).
  cancelTaps(): void {
    for (const p of this.fingers.keys()) cancelTap(p);
  }

  private again(): void {
    for (const [p, f] of this.fingers)
      if (p.isDown) f.gone = 0;
      else this.fingers.delete(p);
  }
}
