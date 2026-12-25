import Phaser from 'phaser';

import theme from './theme.json';
import { paint } from './Button';
import { panelCount } from './Panel';
import { cancelTap } from './tap';

const FRICTION = 0.0042; // how fast a flick slows down, per ms

// Vertical drag-to-scroll container clipped to a viewport. Put items into `content`, then call
// `setContentHeight`. A scroll never presses what the finger started on, a flick rolls on, and
// what is scrolled out of the viewport cannot be tapped.
export class ScrollList {
  readonly content: Phaser.GameObjects.Container;
  private readonly maskShape: Phaser.GameObjects.Graphics;
  private readonly bar: Phaser.GameObjects.Graphics;
  private contentHeight = 0;
  // Every finger in the list. The one that slides moves it, so a thumb that holds the phone does not.
  private readonly fingers = new Map<Phaser.Input.Pointer, { y: number; scroll: number }>();
  private driver?: Phaser.Input.Pointer;
  private speed = 0;
  private readonly level: number;
  private readonly handlers: [string, (...args: never[]) => void][];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly top: number,
    private readonly bottom: number,
    private readonly barX = scene.scale.width - 10,
    // Two lists side by side: each has its own part of the width.
    left = 0,
    right = scene.scale.width,
  ) {
    // The list only listens while its own pop-up is the top one.
    this.level = panelCount(scene);
    this.content = scene.add.container(0, top);
    this.maskShape = scene.make.graphics({}, false);
    this.maskShape.fillStyle(paint(theme.white)).fillRect(left, top, right - left, bottom - top);
    this.content.setMask(this.maskShape.createGeometryMask());
    this.bar = scene.add.graphics();
    scene.children.moveBelow(this.bar, this.content); // the frame of the chosen tile goes over it

    this.handlers = [
      [
        'pointerdown',
        (p: Phaser.Input.Pointer) => {
          if (panelCount(scene) !== this.level) return;
          if (p.worldY < top || p.worldY > bottom || p.worldX < left || p.worldX > right) return;
          if (Math.abs(this.speed) > 0.05) cancelTap(p); // this touch only stops the roll
          this.speed = 0;
          this.fingers.set(p, { y: p.worldY, scroll: this.content.y });
        },
      ],
      [
        'pointermove',
        (p: Phaser.Input.Pointer) => {
          const f = this.fingers.get(p);
          if (!f || !p.isDown) return;
          if (!this.driver?.isDown && Math.abs(p.worldY - f.y) > theme.dragThreshold) {
            this.driver = p;
            f.scroll = this.content.y;
            // The tiles move under the others too: none of them is a tap any more.
            for (const other of this.fingers.keys()) cancelTap(other);
          }
          if (this.driver === p) this.scrollTo(f.scroll + (p.worldY - f.y));
        },
      ],
      [
        'pointerup',
        (p: Phaser.Input.Pointer) => {
          if (!this.fingers.delete(p) || this.driver !== p) return;
          // Pointer velocity is per move event (about 16 ms); a finger that rested gives none.
          const fresh = p.upTime - p.moveTime < 60;
          if (fresh) this.speed = Phaser.Math.Clamp(p.velocity.y / 16, -3.2, 3.2);
          this.driver = undefined;
        },
      ],
      [
        'wheel',
        (_p: unknown, _o: unknown, _dx: number, dy: number) => {
          if (panelCount(scene) === this.level) this.scrollTo(this.content.y - dy);
        },
      ],
    ];
    for (const [event, fn] of this.handlers) scene.input.on(event, fn);
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.roll);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.still);
  }

  // Call after filling `content`: sets how far it scrolls and limits taps to the visible part.
  setContentHeight(h: number): void {
    this.contentHeight = h;
    this.clip(this.content);
    this.scrollTo(this.content.y);
  }

  // How far down the list is scrolled, to keep the place when a list is built again.
  get offset(): number {
    return this.top - this.content.y;
  }

  set offset(v: number) {
    this.scrollTo(this.top - v);
  }

  // Keep the list (and its clip) fixed on screen in a scene whose camera scrolls.
  setScrollFactor(f: number): this {
    this.content.setScrollFactor(f, 1);
    this.maskShape.setScrollFactor(f, 1);
    this.bar.setScrollFactor(f, 1);
    return this;
  }

  setDepth(d: number): this {
    this.content.setDepth(d);
    this.bar.setDepth(d);
    return this;
  }

  destroy(): void {
    for (const [event, fn] of this.handlers) this.scene.input.off(event, fn);
    this.still();
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.still);
    this.content.destroy();
    this.maskShape.destroy();
    this.bar.destroy();
  }

  // The scene's own events outlive its lists.
  private readonly still = (): void => {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.roll);
  };

  private readonly roll = (_time: number, delta: number): void => {
    if (!this.speed) return;
    const before = this.content.y;
    this.scrollTo(before + this.speed * delta);
    this.speed *= Math.exp(-FRICTION * delta);
    if (Math.abs(this.speed) < 0.02 || this.content.y === before) this.speed = 0;
  };

  // A mask only hides: without this a button scrolled in under the tabs would still take taps.
  private clip(obj: Phaser.GameObjects.GameObject): void {
    if (obj instanceof Phaser.GameObjects.Container) obj.list.forEach((o) => this.clip(o));
    const input = obj.input;
    if (!input || obj.getData('clipped')) return;
    obj.setData('clipped', true);
    const inside = input.hitAreaCallback;
    const matrix = new Phaser.GameObjects.Components.TransformMatrix();
    const parent = new Phaser.GameObjects.Components.TransformMatrix();
    const at = new Phaser.Math.Vector2();
    input.hitAreaCallback = (area, x, y, go) => {
      if (!inside(area, x, y, go)) return false;
      const o = go as unknown as Phaser.GameObjects.Zone;
      o.getWorldTransformMatrix(matrix, parent);
      matrix.transformPoint(x - o.displayOriginX, y - o.displayOriginY, at);
      return at.y >= this.top && at.y <= this.bottom;
    };
  }

  private scrollTo(y: number): void {
    const view = this.bottom - this.top;
    const minY = Math.min(this.top, this.bottom - this.contentHeight);
    this.content.y = Phaser.Math.Clamp(y, minY, this.top);
    // A slim bar shows that there is more, and where in the list she is.
    this.bar.clear();
    if (this.contentHeight <= view + 1) return;
    const h = Math.max(60, (view * view) / this.contentHeight);
    const at = this.top + ((this.top - this.content.y) / (this.contentHeight - view)) * (view - h);
    this.bar.fillStyle(paint(theme.line), 0.85).fillRoundedRect(this.barX - 4, at, 8, h, 4);
  }
}
