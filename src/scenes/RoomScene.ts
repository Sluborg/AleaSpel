import Phaser from 'phaser';
import { BLEED, COLORS, FONT, GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH } from '../config';
import { FURNITURE, type FurnitureDef } from '../data/furniture';
import { SaveService, type Position } from '../services/SaveService';
import { Sound } from '../services/Sound';
import { applyHue, artImage, type VisibleBox } from '../ui/art';
import theme from '../ui/theme.json';
import { paint, createButton } from '../ui/Button';
import { ScrollList } from '../ui/ScrollList';
import { fitCamera } from '../ui/fit';
import { BaseScene } from './BaseScene';
import {
  furnitureArtKey,
  furnitureBox,
  furnitureFoot,
  furnitureShape,
  furnitureSize,
} from '../ui/furnitureView';

export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// One draggable thing in a room. `build` returns the children of its container (centred at 0,0).
export interface Placeable {
  id: string;
  width: number;
  height: number;
  x: number;
  y: number;
  build: () => Phaser.GameObjects.GameObject[];
  onTap?: () => void;
  flat?: boolean; // rugs, mats, wall items: always behind standing things
  z?: number; // manual layer (set with the layer buttons)
  foot?: number; // distance from the centre down to where it stands; default height / 2
  lift?: number; // extra depth for small pieces (drawn in front of big ones nearby)
  def?: string; // furniture id, for pieces of furniture
  box?: VisibleBox; // visible part (shares of width/height) for taps and the outline; default all
}

export type FurnitureRoom = 'house' | 'clubhouse' | 'garden';

// Rooms are wider than the screen: drag the floor to look around, like Toca Boca.
export const ROOM_WORLD_W = GAME_WIDTH * 2;
// The painting covers the whole screen, ceiling to floor; bounds() only limits where things stand.
export const WHOLE_ROOM = { left: 0, top: 0, right: ROOM_WORLD_W, bottom: GAME_HEIGHT };

const TAP_DISTANCE = 9; // a drag shorter than this counts as a tap (fingers wobble on phones)
const EDGE = 42; // dragging an item this close to the screen edge scrolls the room
const EDGE_SPEED = 0.42;
const STANDING = 10000; // depth offset of standing things over flat ones
// Small pieces (lamps, plants) usually stand on or next to bigger ones: sort them as if they stood
// this much further forward, so a lamp by the bed is drawn in front of it. Small = the visible
// part of the art is at most this wide.
const SMALL_WIDTH = 180;
const SMALL_LIFT = 140;
const BAR_Y = GAME_HEIGHT - theme.footer / 2;

const LAYER_BUTTONS = [
  { icon: '⏫', art: 'icon_layer_front', label: 'Överst', dir: 'front' },
  { icon: '🔼', art: 'icon_layer_forward', label: 'Fram', dir: 'forward' },
  { icon: '🔽', art: 'icon_layer_backward', label: 'Bakåt', dir: 'backward' },
  { icon: '⏬', art: 'icon_layer_back', label: 'Underst', dir: 'back' },
] as const;
type LayerDir = (typeof LAYER_BUTTONS)[number]['dir'];

// Base for rooms with drag-and-drop (Mina hus, Mitt gym, Klubbstugan): places items, keeps them
// inside the room, sorts depth by where things stand, saves positions on drop, turns short drags
// into taps, scrolls sideways, and (for furniture rooms) offers layer buttons and the Förråd.
export abstract class RoomScene extends BaseScene {
  protected abstract readonly title: string;
  // Set in furniture rooms: pieces of that room come from the save and can be stored.
  protected readonly furnitureRoom?: FurnitureRoom;
  private dragFrom = new Map<string, Position>();
  private dragging?: Phaser.GameObjects.Container;
  private selected?: Phaser.GameObjects.Container;
  private bar?: Phaser.GameObjects.Container;
  private outline?: Phaser.GameObjects.Graphics;
  private pan?: { x: number; scroll: number; moved: boolean };
  private arrows: Phaser.GameObjects.Container[] = [];
  private grip?: {
    pointer: Phaser.Input.Pointer;
    x: number;
    y: number;
    moving: boolean;
  };

  protected abstract bounds(): Bounds;
  protected abstract drawRoom(): void;
  protected abstract placeables(): Placeable[];
  protected abstract savePosition(id: string, pos: Position): void;
  // Extra scene setup after the items exist (buttons, hints).
  protected afterBuild(): void {}
  // Extra things drawn on a piece of furniture (for example the cup count on the Prisskåp).
  protected furnitureExtras(def: FurnitureDef): Phaser.GameObjects.GameObject[] {
    void def;
    return [];
  }
  // An extra action shown above the layer buttons when a piece is tapped.
  protected furnitureAction(def: FurnitureDef): { label: string; run: () => void } | undefined {
    void def;
    return undefined;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.cameras.main.setBounds(0, 0, ROOM_WORLD_W, GAME_HEIGHT);
    this.cameras.main.setScroll(0, 0);
    fitCamera(this);
    this.dragFrom.clear();
    this.grip = undefined;
    this.dragging = undefined;
    this.selected = undefined;
    this.bar = undefined;
    this.pan = undefined;
    this.drawRoom();
    for (const obj of this.children.list) (obj as Phaser.GameObjects.Image).setDepth?.(-100000);
    if (this.furnitureRoom) this.addPillTitle(this.title, 329, 79, 370).setDepth(39000);
    else this.addPillTitle(this.title, GAME_WIDTH / 2, 79, 400).setDepth(39000);
    this.addBackButton();
    for (const item of [...this.furniturePlaceables(), ...this.placeables()]) this.place(item);
    this.sortByDepth();
    this.outline = this.add.graphics().setDepth(STANDING * 3);
    this.afterBuild();
    if (this.furnitureRoom) this.addStoreButton();
    this.showFinger();
    // Arrows at the edges: tap to slide most of a screen that way (dragging the floor works too).
    this.arrows = [-1, 1].map((dir) => {
      const t = createButton(
        this,
        dir < 0 ? 48 : GAME_WIDTH - 48,
        520,
        dir < 0 ? '‹' : '›',
        () => this.slide(dir),
        { width: 80, height: 96, compact: true, tone: 'light', fontSize: 58 },
      );
      return pin(t).setDepth(39000).setAlpha(0.91);
    });
    this.setupInput();
  }

  update(_time: number, delta: number): void {
    const cam = this.cameras.main;
    const grip = this.grip;
    if (this.dragging && grip?.moving && grip.pointer.isDown) {
      const p = grip.pointer;
      const dir = p.x < EDGE ? -1 : p.x > GAME_WIDTH - EDGE ? 1 : 0;
      if (dir)
        cam.setScroll(
          Phaser.Math.Clamp(
            cam.scrollX + dir * EDGE_SPEED * Math.min(33, delta),
            0,
            ROOM_WORLD_W - GAME_WIDTH,
          ),
          cam.scrollY,
        );
      this.positionAtPointer(this.dragging, p);
    }
    this.arrows[0]?.setVisible(cam.scrollX > 4);
    this.arrows[1]?.setVisible(cam.scrollX < ROOM_WORLD_W - GAME_WIDTH - 4);
    if (this.selected && this.outline) {
      // The piece scrolled out of view (arrows or a pan): let go of it so the bar never points
      // at something she cannot see.
      const sx = this.selected.x - cam.scrollX;
      if (!this.dragging && (sx < -40 || sx > GAME_WIDTH + 40)) this.select(undefined);
      else this.drawOutline(this.selected);
    }
  }

  private slide(dir: number): void {
    const cam = this.cameras.main;
    const max = ROOM_WORLD_W - GAME_WIDTH;
    const to = Phaser.Math.Clamp(cam.scrollX + dir * GAME_WIDTH * 0.8, 0, max);
    this.tweens.add({
      targets: cam,
      scrollX: to,
      duration: 350,
      ease: 'Sine.inOut',
    });
  }

  private setupInput(): void {
    const cam = this.cameras.main;
    this.input.on(
      'pointerdown',
      (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (over.length || this.dragging) return;
        this.tweens.killTweensOf(cam);
        this.pan = { x: p.x, scroll: cam.scrollX, moved: false };
      },
    );
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!this.pan || !p.isDown) return;
      if (Math.abs(p.x - this.pan.x) > TAP_DISTANCE) this.pan.moved = true;
      if (this.pan.moved) cam.setScroll(this.pan.scroll - (p.x - this.pan.x), cam.scrollY);
    });
    this.input.on('pointerup', () => {
      if (this.pan && !this.pan.moved) this.select(undefined);
      this.pan = undefined;
    });

    this.input.on('dragstart', (p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => {
      if (this.dragging) return;
      this.pan = undefined;
      this.tweens.killTweensOf(cam);
      this.tweens.killTweensOf(obj);
      this.grip = {
        pointer: p,
        x: obj.x - cam.scrollX - p.x,
        y: obj.y - p.y,
        moving: false,
      };
      this.dragFrom.set(obj.getData('id') as string, { x: obj.x, y: obj.y });
      this.dragging = obj;
      obj.setScale(1);
    });
    this.input.on('drag', (p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) =>
      this.positionAtPointer(obj, p),
    );
    this.input.on('dragend', (p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => {
      if (obj !== this.dragging || this.grip?.pointer !== p) return;
      this.positionAtPointer(obj, p);
      const moving = this.grip.moving;
      this.grip = undefined;
      this.dragging = undefined;
      const id = obj.getData('id') as string;
      if (!moving) {
        this.sortByDepth();
        const onTap = obj.getData('onTap') as (() => void) | undefined;
        if (onTap) onTap();
        else if (obj.getData('selectable')) {
          this.select(obj);
          this.react(obj);
        }
        return;
      }
      Sound.play('place');
      // Manual depth survives moves until Auto is chosen.
      this.sortByDepth();
      const pos = { x: Math.round(obj.x), y: Math.round(obj.y) };
      if (id.startsWith('furn:')) this.saveFurniture(id.slice(5), (f) => Object.assign(f, pos));
      else this.savePosition(id, pos);
      if (this.selected === obj) this.drawOutline(obj);
    });
  }

  private positionAtPointer(obj: Phaser.GameObjects.Container, p: Phaser.Input.Pointer) {
    const grip = this.grip;
    if (!grip || this.dragging !== obj || p !== grip.pointer) return;
    const x = p.x + this.cameras.main.scrollX + grip.x,
      y = p.y + grip.y;
    if (!grip.moving) {
      const start = this.dragFrom.get(obj.getData('id'))!;
      if (Math.hypot(x - start.x, y - start.y) < TAP_DISTANCE) return;
      grip.moving = true;
      if (this.selected !== obj) this.select(undefined);
      obj.setDepth(STANDING * 2);
    }
    this.clampInto(obj, x, y);
  }

  // In furniture rooms a piece may stand right down to the bottom bar: its visible foot, not the
  // transparent margin under the art, is what has to stay above it.
  private clampInto(obj: Phaser.GameObjects.Container, x: number, y: number): void {
    const b = this.bounds();
    const below = this.furnitureRoom ? (obj.getData('foot') as number) : obj.height / 2;
    obj.setPosition(
      Phaser.Math.Clamp(x, b.left + obj.width / 2, b.right - obj.width / 2),
      Phaser.Math.Clamp(
        y,
        b.top + obj.height / 2,
        Math.max(
          b.top + obj.height / 2,
          (this.furnitureRoom ? Math.min(b.bottom, GAME_HEIGHT - theme.footer - 8) : b.bottom) -
            below,
        ),
      ),
    );
  }

  // Instead of a text box: the first time a room opens after the game starts, a finger drags a
  // piece a little way and back. Any touch stops it and puts the piece back.
  private static fingerShown = new Set<string>();
  private showFinger(): void {
    if (RoomScene.fingerShown.has(this.scene.key)) return;
    const cam = this.cameras.main;
    const target = this.children.list.find(
      (o): o is Phaser.GameObjects.Container =>
        o instanceof Phaser.GameObjects.Container &&
        typeof o.getData('id') === 'string' &&
        o.input?.draggable === true &&
        Math.abs(o.x - cam.scrollX - GAME_WIDTH / 2) < GAME_WIDTH / 2 - 140,
    );
    if (!target) return;
    RoomScene.fingerShown.add(this.scene.key);
    const home = { x: target.x, y: target.y };
    const dx = home.x - cam.scrollX > GAME_WIDTH / 2 ? -150 : 150;
    const hand = this.add
      .text(home.x, home.y, '👆', { fontSize: '96px' })
      .setOrigin(0.35, 0.05)
      .setDepth(STANDING * 6)
      .setAlpha(0);
    const both = [hand, target];
    const chain = this.tweens.chain({
      tweens: [
        { targets: hand, alpha: 1, duration: 300, delay: 700 },
        { targets: hand, scale: 0.85, duration: 180 },
        { targets: both, x: `+=${dx}`, duration: 750, ease: 'Sine.inOut' },
        { targets: both, x: `-=${dx}`, duration: 650, ease: 'Sine.inOut', delay: 250 },
        { targets: hand, scale: 1, duration: 180 },
        { targets: hand, alpha: 0, duration: 300, delay: 300 },
      ],
      repeat: 1,
      onComplete: () => stop(),
    });
    const stop = () => {
      chain.stop();
      if (hand.active) hand.destroy();
      this.input.off('pointerdown', stop);
      // After this touch's own handlers: a piece she grabbed mid-demo stays in her hand (the drag
      // saves it); anything else goes back where it was saved.
      this.time.delayedCall(0, () => {
        if (target.active && this.dragging !== target) target.setPosition(home.x, home.y);
      });
    };
    this.input.once('pointerdown', stop);
  }

  private place(item: Placeable): Phaser.GameObjects.Container {
    const container = this.add.container(item.x, item.y, item.build());
    container.setSize(item.width, item.height);
    container.setData({
      id: item.id,
      onTap: item.onTap,
      flat: item.flat ?? false,
      z: item.z,
      foot: item.foot ?? item.height / 2,
      lift: item.lift ?? 0,
      selectable: item.id.startsWith('furn:'),
      def: item.def,
    });
    if (this.furnitureRoom) this.clampInto(container, item.x, item.y);
    // Taps hit the visible part (at least MIN_TOUCH square), not the art's transparent margin.
    const v = this.visibleRect(item.width, item.height, item.box);
    container.setData('rect', v);
    const w = Math.max(MIN_TOUCH, v.width),
      h = Math.max(MIN_TOUCH, v.height);
    container.setInteractive({
      draggable: true,
      useHandCursor: true,
      hitArea: new Phaser.Geom.Rectangle(v.centerX - w / 2, v.centerY - h / 2, w, h),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
    });
    return container;
  }

  // The visible part of an item in its container's local space (0,0 = top-left of its size).
  private visibleRect(width: number, height: number, box?: VisibleBox): Phaser.Geom.Rectangle {
    const b = box ?? { left: 0, top: 0, right: 1, bottom: 1 };
    return new Phaser.Geom.Rectangle(
      b.left * width,
      b.top * height,
      (b.right - b.left) * width,
      (b.bottom - b.top) * height,
    );
  }

  // Standing things lower on screen are drawn in front; flat things (rugs, wall items) are
  // always behind them. A manual layer (`z`) wins until the player selects Auto.
  private autoDepth(obj: Phaser.GameObjects.Container): number {
    return (
      (obj.getData('flat') ? 0 : STANDING) +
      obj.y +
      (obj.getData('foot') as number) +
      (obj.getData('lift') as number)
    );
  }

  private depthOf(obj: Phaser.GameObjects.Container): number {
    return (obj.getData('z') as number | undefined) ?? this.autoDepth(obj);
  }

  private items(): Phaser.GameObjects.Container[] {
    return this.children.list.filter(
      (o): o is Phaser.GameObjects.Container =>
        o instanceof Phaser.GameObjects.Container && !!o.getData('id'),
    );
  }

  private sortByDepth(): void {
    for (const obj of this.items()) obj.setDepth(this.depthOf(obj));
  }

  // --- selection and layer buttons ------------------------------------------------------

  // Clears the selection and its buttons (for example before a panel opens).
  protected deselect(): void {
    this.select(undefined);
  }

  private select(obj: Phaser.GameObjects.Container | undefined): void {
    this.selected = obj;
    this.bar?.destroy();
    this.bar = undefined;
    this.outline?.clear();
    if (!obj) return;
    this.drawOutline(obj);
    const bar = this.add
      .container(0, 0)
      .setScrollFactor(0, 1)
      .setDepth(STANDING * 4 + 10); // above the room's own bottom buttons (Ute, Fest, Bygg)
    const bg = this.add.graphics();
    bg.fillStyle(paint(theme.lavender)).fillRect(
      0,
      GAME_HEIGHT - theme.footer,
      GAME_WIDTH,
      theme.footer + BLEED,
    );
    // Taps on the bar never fall through to buttons hidden under it.
    const shield = this.add.zone(GAME_WIDTH / 2, BAR_Y, GAME_WIDTH, theme.footer).setInteractive();
    bar.add([shield, bg]);
    const buttons = [
      ...LAYER_BUTTONS.map((b) => ({
        ...b,
        run: () => this.layer(obj, b.dir),
      })),
      {
        icon: '↕',
        art: '',
        label: 'Auto',
        run: () => {
          obj.setData('z', undefined);
          this.saveFurniture((obj.getData('id') as string).slice(5), (f) => {
            f.z = undefined;
          });
          this.sortByDepth();
          this.select(obj);
        },
      },
      ...(this.furnitureRoom
        ? [
            {
              icon: '📦',
              art: 'icon_storage',
              label: 'Lådan',
              run: () => this.store(obj),
            },
          ]
        : []),
    ];
    const def = FURNITURE.find((f) => f.id === obj.getData('def'));
    const action = def && this.furnitureAction(def);
    if (action) {
      bar.add(
        createButton(this, GAME_WIDTH / 2, BAR_Y - 160, action.label, action.run, {
          width: 420,
          fontSize: 36,
        }),
      );
    }
    const step = (GAME_WIDTH - 12) / buttons.length;
    buttons.forEach((b, i) =>
      bar.add(
        this.iconButton(
          6 + step * (i + 0.5),
          BAR_Y,
          step - 8,
          b,
          b.label === 'Auto' && obj.getData('z') === undefined,
        ),
      ),
    );
    this.bar = pin(bar);
  }

  private iconButton(
    x: number,
    y: number,
    w: number,
    b: { icon: string; art?: string; label: string; run: () => void },
    active = false,
  ) {
    return createButton(this, x, y, b.label, b.run, {
      width: w,
      height: 124,
      layout: 'stack',
      icon: b.art,
      emoji: b.icon,
      fontSize: b.art ? 22 : 26,
      tone: active ? 'main' : 'light',
    });
  }

  // A tapped piece with a `reaction` wobbles and lets a few emojis float up.
  private react(obj: Phaser.GameObjects.Container): void {
    const def = FURNITURE.find((f) => f.id === obj.getData('def'));
    if (!def?.reaction) return;
    Sound.play('sparkle');
    this.tweens.add({
      targets: obj,
      scaleX: 1.08,
      scaleY: 0.92,
      duration: 90,
      yoyo: true,
    });
    for (let i = 0; i < 4; i++) {
      const t = this.add
        .text(
          obj.x + Phaser.Math.Between(-obj.width / 3, obj.width / 3),
          obj.y - obj.height / 2,
          def.reaction,
          { fontSize: `${Phaser.Math.Between(40, 60)}px` },
        )
        .setOrigin(0.5)
        .setDepth(STANDING * 3 + 1)
        .setAlpha(0);
      this.tweens.add({
        targets: t,
        y: t.y - Phaser.Math.Between(120, 200),
        x: t.x + Phaser.Math.Between(-40, 40),
        alpha: { from: 1, to: 0 },
        delay: i * 110,
        duration: 1100,
        ease: 'Sine.out',
        onComplete: () => t.destroy(),
      });
    }
  }

  private drawOutline(obj: Phaser.GameObjects.Container): void {
    if (!this.outline) return;
    this.outline.clear();
    this.outline.lineStyle(6, COLORS.primary, 1);
    const v = obj.getData('rect') as Phaser.Geom.Rectangle;
    this.outline.strokeRoundedRect(
      obj.x - obj.width / 2 + v.x - 8,
      obj.y - obj.height / 2 + v.y - 8,
      v.width + 16,
      v.height + 16,
      18,
    );
  }

  private layer(obj: Phaser.GameObjects.Container, dir: LayerDir): void {
    const others = this.items()
      .filter((o) => o !== obj)
      .map((o) => this.depthOf(o))
      .sort((a, b) => a - b);
    const mine = this.depthOf(obj);
    let z = mine;
    if (!others.length) return;
    if (dir === 'front') z = others[others.length - 1] + 1;
    if (dir === 'back') z = others[0] - 1;
    if (dir === 'forward') {
      const next = others.find((d) => d > mine);
      if (next === undefined) return;
      const after = others.find((d) => d > next);
      z = after === undefined ? next + 1 : (next + after) / 2;
    }
    if (dir === 'backward') {
      const prev = [...others].reverse().find((d) => d < mine);
      if (prev === undefined) return;
      const before = [...others].reverse().find((d) => d < prev);
      z = before === undefined ? prev - 1 : (prev + before) / 2;
    }
    obj.setData('z', z);
    this.sortByDepth();
    this.select(obj);
    const id = obj.getData('id') as string;
    if (id.startsWith('furn:')) this.saveFurniture(id.slice(5), (f) => (f.z = z));
    this.tweens.add({ targets: obj, scale: 1.08, duration: 90, yoyo: true });
  }

  // --- furniture pieces and the Förråd ---------------------------------------------------------

  private roomDefs(): FurnitureDef[] {
    return FURNITURE.filter((f) => (f.room ?? 'house') === this.furnitureRoom);
  }

  private furniturePlaceables(): Placeable[] {
    if (!this.furnitureRoom) return [];
    const defs = new Map(this.roomDefs().map((d) => [d.id, d]));
    return SaveService.get()
      .furniture.filter((f) => !f.stored && defs.has(f.def))
      .map((f) => {
        const def = defs.get(f.def)!;
        const { width, height } = furnitureSize(this, def);
        return {
          id: `furn:${f.uid}`,
          width,
          height,
          x: f.x,
          y: f.y,
          z: f.z,
          flat: def.flat,
          foot: furnitureFoot(this, def),
          lift: smallLift(this, def),
          def: def.id,
          box: furnitureBox(this, def),
          build: () => [...furnitureShape(this, def), ...this.furnitureExtras(def)],
        };
      });
  }

  private saveFurniture(uid: string, change: (f: SaveFurniture) => void): void {
    SaveService.update((d) => {
      const f = d.furniture.find((i) => i.uid === uid);
      if (f) change(f);
    });
  }

  private store(obj: Phaser.GameObjects.Container): void {
    Sound.play('store');
    const id = obj.getData('id') as string;
    this.saveFurniture(id.slice(5), (f) => {
      f.stored = true;
      f.z = undefined;
    });
    this.select(undefined);
    obj.disableInteractive();
    this.tweens.add({
      targets: obj,
      scale: 0.2,
      alpha: 0,
      x: this.cameras.main.scrollX + GAME_WIDTH - 75,
      y: 75,
      duration: 350,
      onComplete: () => obj.destroy(),
    });
  }

  private addStoreButton(): void {
    const c = createButton(this, GAME_WIDTH - 104, 79, 'Lådan', () => this.openStore(), {
      width: 184,
      height: 106,
      icon: 'icon_storage',
      layout: 'row',
      tone: 'light',
      fontSize: 30,
    });
    pin(c).setDepth(STANDING * 4);
  }

  private openStore(): void {
    this.select(undefined);
    const modal = this.add
      .container(0, 0)
      .setScrollFactor(0, 1)
      .setDepth(STANDING * 5);
    const shade = this.add
      .rectangle(0, -BLEED, GAME_WIDTH, GAME_HEIGHT + 2 * BLEED, 0x000000, 0.5)
      .setOrigin(0);
    shade.setInteractive(); // swallow taps behind the panel
    const bg = this.add.graphics();
    bg.fillStyle(paint(theme.lavender), 1).fillRoundedRect(30, 150, GAME_WIDTH - 60, 1060, 36);
    const title = this.fixedText(GAME_WIDTH / 2, 230, 'Lådan', 48).setColor(theme.plum);
    modal.add([shade, bg, title]);

    const defs = new Map(this.roomDefs().map((d) => [d.id, d]));
    const stored = SaveService.get().furniture.filter((f) => f.stored && defs.has(f.def));
    const groups = [...new Set(stored.map((f) => f.def))].map((def) => ({
      def: defs.get(def)!,
      uids: stored.filter((f) => f.def === def).map((f) => f.uid),
    }));
    const close = () => {
      list?.destroy();
      modal.destroy();
    };
    let list: ScrollList | undefined;
    if (!groups.length) {
      modal.add(
        this.fixedText(
          GAME_WIDTH / 2,
          560,
          'Lådan är tom.\nVälj en sak i rummet och\ntryck på Lådan för att lägga\nundan den här.',
          32,
        )
          .setColor(theme.plum)
          .setAlign('center'),
      );
    } else {
      list = new ScrollList(this, 280, 1060);
      list.setScrollFactor(0).setDepth(STANDING * 5 + 1);
      const tileW = 300;
      const tileH = 250;
      groups.forEach((g, i) => {
        const x = GAME_WIDTH / 2 + ((i % 2) - 0.5) * (tileW + 24);
        const y = 20 + Math.floor(i / 2) * (tileH + 24) + tileH / 2;
        const c = this.add.container(x, y);
        const tg = this.add.graphics();
        tg.fillStyle(paint(theme.paper), 1).fillRoundedRect(
          -tileW / 2,
          -tileH / 2,
          tileW,
          tileH,
          26,
        );
        c.add(tg);
        const key = furnitureArtKey(this, g.def);
        c.add(
          key
            ? applyHue(artImage(this, 0, -30, key, 180, 140), g.def.hue)
            : this.add.rectangle(0, -30, 140, 90, g.def.color).setStrokeStyle(4, 0x6b4a55),
        );
        c.add(
          this.add
            .text(
              0,
              tileH / 2 - 40,
              `${g.def.name}${g.uids.length > 1 ? `  ×${g.uids.length}` : ''}`,
              {
                fontFamily: FONT,
                fontSize: '28px',
                color: theme.plum,
                fontStyle: 'bold',
              },
            )
            .setOrigin(0.5),
        );
        c.setSize(tileW, tileH).setInteractive({ useHandCursor: true });
        c.on('pointerup', () => {
          if (list?.wasDragged()) return;
          close();
          this.unstore(g.uids[0], g.def);
        });
        list!.content.add(c);
      });
      list.setContentHeight(20 + Math.ceil(groups.length / 2) * (tileH + 24) + 20);
    }
    const shut = this.makeCloseButton(close);
    modal.add(shut);
    pin(modal);
    if (list) pin(list.content);
  }

  private makeCloseButton(onClose: () => void): Phaser.GameObjects.Container {
    return createButton(this, GAME_WIDTH - 127, 230, 'Stäng', onClose, {
      width: 155,
      fontSize: 30,
    });
  }

  // Take a piece out of the Förråd and put it on the floor in the middle of the view.
  private unstore(uid: string, def: FurnitureDef): void {
    Sound.play('lift');
    const b = this.bounds();
    const { width, height } = furnitureSize(this, def);
    const x = Phaser.Math.Clamp(
      this.cameras.main.scrollX + GAME_WIDTH / 2,
      b.left + width / 2,
      b.right - width / 2,
    );
    const y = Phaser.Math.Clamp(b.bottom - 260, b.top + height / 2, b.bottom - height / 2);
    this.saveFurniture(uid, (f) => Object.assign(f, { stored: false, x, y, z: undefined }));
    const obj = this.place({
      id: `furn:${uid}`,
      width,
      height,
      x,
      y,
      flat: def.flat,
      foot: furnitureFoot(this, def),
      lift: smallLift(this, def),
      def: def.id,
      box: furnitureBox(this, def),
      build: () => [...furnitureShape(this, def), ...this.furnitureExtras(def)],
    });
    this.sortByDepth();
    obj.setScale(0.3);
    this.tweens.add({
      targets: obj,
      scale: 1,
      duration: 300,
      ease: 'Back.out',
    });
    this.select(obj);
  }

  private fixedText(x: number, y: number, s: string, size: number): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, s, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: COLORS.text,
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
      .setScrollFactor(0, 1)
      .setDepth(STANDING * 4);
  }
}

type SaveFurniture = ReturnType<typeof SaveService.get>['furniture'][number];

// Fix a UI object and everything inside it to the screen. Input hit tests use each object's own
// scroll factor, so children of a pinned container must be pinned too.
export function pin<T extends Phaser.GameObjects.GameObject>(obj: T): T {
  (obj as unknown as Phaser.GameObjects.Components.ScrollFactor).setScrollFactor?.(0, 1);
  if (obj instanceof Phaser.GameObjects.Container) obj.list.forEach((c) => pin(c));
  return obj;
}

function smallLift(scene: Phaser.Scene, def: FurnitureDef): number {
  const box = furnitureBox(scene, def);
  return !def.flat && def.width * (box.right - box.left) <= SMALL_WIDTH ? SMALL_LIFT : 0;
}
