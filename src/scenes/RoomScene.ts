import { iconText } from '../ui/IconText';
import { openTrophies } from '../ui/trophyShelf';
import { ribbon } from '../ui/ribbon';
import { News } from '../services/News';
import Phaser from 'phaser';
import { BLEED, COLORS, GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH, view } from '../config';
import { DEFAULT_OCCASION } from '../data/occasions';
import { ART_BASE, FURNITURE, type FurnitureDef, type Reaction } from '../data/furniture';
import { SaveService, type Gymnast, type Position } from '../services/SaveService';
import { Sound } from '../services/Sound';
import {
  applyHue,
  artImage,
  baseShadow,
  groundShadow,
  iconOrEmoji,
  type VisibleBox,
} from '../ui/art';
import { burst } from '../ui/effects';
import theme from '../ui/theme.json';
import { arrowButton, createButton } from '../ui/Button';
import { panelCount, openPanel, PANEL_DEPTH, panelText, tileShape } from '../ui/Panel';
import { pin } from '../ui/pin';
import { GymnastView } from '../ui/GymnastView';
import { ScrollList } from '../ui/ScrollList';
import { Sliding } from '../ui/sliding';
import { isTap, onTap } from '../ui/tap';
import { toast, toastOn } from '../ui/toast';
import { fitCamera, onResize } from '../ui/fit';
import { BaseScene, LOOK } from './BaseScene';
import {
  furnitureBox,
  furnitureFoot,
  furnitureShape,
  furnitureSize,
  furnitureArtKey,
} from '../ui/furnitureView';

export interface Bounds {
  left: number;
  top: number;
  right: number;
}

// One draggable thing in a room. `build` returns the children of its container (centred at 0,0).
export interface Placeable {
  id: string;
  width: number;
  height: number;
  x: number;
  y: number;
  build: () => Phaser.GameObjects.GameObject[];
  onTap?: () => void; // its label says what a tap does (Träna): no selection
  onSelect?: () => void; // its own little reaction when it is picked (a pet, the gymnast)
  reaction?: Reaction; // floats up when it is tapped, for what is not furniture
  action?: PlaceAction; // what can be done with it, as a button in the bar
  flat?: boolean; // rugs, mats, wall items: always behind standing things
  hangs?: boolean; // from the ceiling, in a cord
  nail?: boolean; // on its own nail instead
  z?: number; // manual layer (set with the layer buttons)
  foot?: number; // distance from the centre down to where it stands; default height / 2
  ground?: number; // its foot never comes above this (gym apparatus stay off the wall)
  stands?: FurnitureDef['stands']; // carries things, or only stands on the floor
  seat?: number; // where its seat or top begins (FurnitureDef)
  top?: FurnitureDef['top']; // its table top, or how far down one can lie on it (FurnitureDef)
  edge?: FurnitureDef['edge'];
  planks?: FurnitureDef['planks'];
  sign?: number; // room for the name under its foot, which stays on the screen too
  def?: string; // furniture id, for pieces of furniture
  feet?: { x: number; y: number; w: number }[]; // a shadow under each foot instead of one for all
  base?: readonly (readonly [number, number])[]; // or a shadow between its corners on the floor (ART_BASE)
  shadow?: number; // width of its shadow on the floor; default a little wider than itself
  box?: VisibleBox; // visible part (shares of width/height) for taps and the outline; default all
}

// Where a thing is in the save, in room units, with the layer she chose.
type Spot = Position & { z?: number };

export interface PlaceAction {
  label: string;
  run: () => void;
}

export type FurnitureRoom = 'house' | 'clubhouse' | 'garden';

// Positions (in the save, in the data rows and in bounds()) are room units. A room is drawn smaller
// than that, painting and things alike, so a lot of it fits on the screen: drawn = units * scale,
// moved down by `top`. Only RoomScene and the painting know about it.
export interface Lens {
  scale: number;
  top: number; // where unit y 0 is drawn
  width: number; // of the whole room, in units. Wider than the screen: drag the floor to look around
}
export const ROOM_WORLD_W = GAME_WIDTH * 3;
export const ROOM_SCALE = 0.64;
export const ROOM_LENS: Lens = { scale: ROOM_SCALE, top: 100, width: ROOM_WORLD_W };
// Some rooms have things made for a smaller scale (their sizes and spots are in the save and the data
// rows). They are drawn `bigger` times larger in front of a wall as big as in the other rooms:
// `things` is their lens, `wall` the painting's. Unit row `floor` lies on row `painted` of the wall.
export function biggerThings(bigger: number, floor: number, painted = floor) {
  const wall: Lens = { ...ROOM_LENS, width: ROOM_LENS.width * bigger };
  const scale = ROOM_LENS.scale * bigger;
  const things: Lens = {
    ...ROOM_LENS,
    scale,
    top: wall.top + painted * wall.scale - floor * scale,
  };
  return { wall, things };
}

const TAP_DISTANCE = 9; // a drag shorter than this counts as a tap (fingers wobble on phones)
const EDGE = 42; // dragging an item this close to the screen edge scrolls the room
const EDGE_SPEED = 0.42;
const STANDING = 10000; // depth offset of standing things over flat ones
// The card with buttons for the piece she picked.
const CARD_ROW = MIN_TOUCH + 8;
const SIGN = 'sign'; // how many cups there are
const CARD_TOP = 146; // under the title, when the piece stands where the card would be

const CLOSE = 32; // two friends this close to each other look like one
const isFigure = (o: Phaser.GameObjects.Container) =>
  /^(gymnast|pet):/.test(o.getData('id') as string);

// How far down one can stand or lie on it at x (shares of its width and height): the round front of a table
// top, or where the footboard of a bed or the front of a sofa begins.
function frontEdge(on: Phaser.GameObjects.Container, x: number): number | undefined {
  const top = on.getData('top') as FurnitureDef['top'];
  if (top) {
    const aside = Phaser.Math.Clamp(x * 2 - 1, -0.95, 0.95);
    return top[0] + top[1] * Math.sqrt(1 - aside * aside);
  }
  const edge = on.getData('edge') as FurnitureDef['edge'];
  if (!edge) return undefined;
  const i = Phaser.Math.Clamp(
    edge.findIndex((p) => p[0] >= x),
    x > edge[0][0] ? 1 : 0,
    edge.length - 1,
  );
  if (!i || x >= edge[edge.length - 1][0]) return edge[i ? edge.length - 1 : 0][1];
  const [a, b] = [edge[i - 1], edge[i]];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

// Base for rooms with drag-and-drop (Mina hus, Mitt gym, Klubbstugan): places items, keeps them
// inside the room, sorts depth by where things stand, saves positions on drop, turns short drags
// into taps and scrolls sideways. A tap picks a thing: it reacts, gets a frame, and a bar at the
// card says what she can do with it. Klar, or a tap on the floor, lets go of it.
export abstract class RoomScene extends BaseScene {
  protected abstract readonly title: string; // empty in Huset: its tabs stand there
  protected abstract readonly floorRow: number; // where the floor starts, in room units
  // Set in furniture rooms: pieces of that room come from the save and can be stored.
  protected readonly furnitureRoom?: FurnitureRoom;
  protected readonly lens: Lens = ROOM_LENS;
  // The window sills of the painting, in room units: small things can stand there.
  protected readonly sills?: { row: number; from: number; to: number; every: number };
  private dragFrom = new Map<string, Position>();
  private underway = new Map<Phaser.GameObjects.Container, Position>(); // and where each is going
  private dragging?: Phaser.GameObjects.Container;
  private riders: { obj: Phaser.GameObjects.Container; x: number; y: number }[] = []; // on it, moving along
  private guests: Phaser.GameObjects.Container[] = []; // dance now, sat on it before
  private selected?: Phaser.GameObjects.Container;
  private bar?: Phaser.GameObjects.Container;
  private outline?: Phaser.GameObjects.Graphics;
  private storeButton?: Phaser.GameObjects.Container;
  private endFinger?: () => void; // while the finger shows how
  private readonly pan = new Sliding();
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
  // The room as two plain colours, if its painting is missing.
  protected plainRoom(floorRow: number, wall: number, floor: number): void {
    const w = this.drawnX(this.lens.width);
    const y = this.drawnY(floorRow);
    const g = this.add.graphics();
    g.fillStyle(wall).fillRect(0, -BLEED, w, BLEED + y);
    g.fillStyle(floor).fillRect(0, y, w, GAME_HEIGHT + BLEED - y);
  }
  // Extra scene setup after the items exist (buttons, hints).
  protected afterBuild(): void {}
  // A shelf with the team's cups shows how many there are, and opens them.
  private furnitureExtras(def: FurnitureDef): Phaser.GameObjects.GameObject[] {
    const count = def.action === 'trophies' ? SaveService.get().team.trophies.length : 0;
    if (!count) return [];
    return [
      // Above the shelf, where nothing that stands beside it hides the number.
      iconText(this, 0, -def.height / 2 - 26, `🏆 ${count}`, {
        size: 24 / this.lens.scale,
        pill: true,
      }).setName(SIGN),
    ];
  }
  // An extra action shown above the layer buttons when a piece is tapped.
  private furnitureAction(def: FurnitureDef): PlaceAction | undefined {
    if (def.action !== 'trophies') return undefined;
    return {
      label: 'Visa pokaler',
      run: () => {
        this.select(undefined);
        openTrophies(this);
      },
    };
  }

  // Where a gymnast or a pet stands in Huset (SaveData.clubhouse). The one moved last is last.
  protected standAt(key: string, pos: Position): void {
    SaveService.update(({ clubhouse }) => {
      delete clubhouse.pets[key];
      clubhouse.pets[key] = pos;
    });
  }

  // A gymnast in the room: drag her, tap her and she is happy, and can be dressed.
  protected gymnastItem(g: Gymnast, height: number, at: Position) {
    let view: GymnastView | undefined;
    const item: Placeable = {
      id: `gymnast:${g.id}`,
      width: height * 0.47,
      height,
      ...at,
      foot: height * 0.47,
      shadow: height * 0.375,
      build: () => {
        view = new GymnastView(this, 0, 0, height, g);
        void view.play('idle');
        this.children.remove(view); // the room container owns it
        return [view];
      },
      onSelect: () => {
        Sound.play('sparkle');
        void view?.play('happy').then(() => view?.play('idle'));
      },
      action: {
        label: `Klä om ${g.name}`,
        run: () => {
          SaveService.update((d) => (d.activeGymnastId = g.id));
          this.registry.set(LOOK, this.look);
          this.visit('AvatarEditor');
        },
      },
    };
    return { item, view: () => view };
  }

  // Whom the room opens at.
  protected opensAt(): string {
    return `gymnast:${SaveService.get().activeGymnastId}`;
  }

  // The clothes the room shows her in.
  protected get look(): string {
    return DEFAULT_OCCASION;
  }

  // From room units to where it is drawn, and back.
  protected drawnX = (x: number) => x * this.lens.scale;
  protected drawnY = (y: number) => this.lens.top + y * this.lens.scale;
  private unitX = (x: number) => x / this.lens.scale;
  private unitY = (y: number) => (y - this.lens.top) / this.lens.scale;
  protected maxScroll(): number {
    return this.drawnX(this.lens.width) - GAME_WIDTH;
  }
  // The floor goes on to the very edge of the screen, on tall phones too.
  protected floorEnd(): number {
    return this.unitY(GAME_HEIGHT + view.bleed - 12);
  }

  // `show`: the piece to open the room at (just bought in Butiken).
  create(data?: { show?: string }): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.cameras.main.setBounds(0, 0, this.drawnX(this.lens.width), GAME_HEIGHT);
    this.cameras.main.setScroll(0, 0);
    fitCamera(this);
    this.dragFrom.clear();
    this.underway.clear();
    this.grip = undefined;
    this.dragging = undefined;
    this.endFinger = undefined;
    this.selected = undefined;
    this.bar = undefined;
    this.pan.letGo();
    this.storeButton = undefined;
    this.drawRoom();
    for (const obj of this.children.list) (obj as Phaser.GameObjects.Image).setDepth?.(-100000);
    if (this.title) this.addTitle(this.title, 330, 340);
    this.addBackButton().setDepth(39000);
    this.placeAll([...this.furniturePlaceables(), ...this.placeables()]);
    this.sortByDepth();
    this.outline = this.add.graphics().setDepth(STANDING * 3);
    this.afterBuild();
    // The active girl is in the picture, and as much of the room as there is place for.
    const first = this.opensAt();
    const her = this.items().find((o) => o.getData('id') === first);
    if (her) {
      const to = her.x + 100 - GAME_WIDTH / 2;
      // Not a finger's width from the end of the room, with an arrow that leads nowhere.
      const end = this.maxScroll() + GAME_WIDTH / 2;
      this.lookTo(to < GAME_WIDTH / 2 + 20 ? 0 : to > end - 20 ? end : to);
    }
    if (this.furnitureRoom && !SaveService.visiting) this.addStoreButton();
    // Just bought: it lies in the box, so the box opens with it first.
    const fresh = SaveService.get().furniture.some((f) => f.stored && f.def === data?.show);
    if (fresh) this.time.delayedCall(450, () => panelCount(this) || this.openStore(data?.show));
    else this.showFinger();
    // Arrows at the edges: tap to slide most of a screen that way (dragging the floor works too).
    this.arrows = ([-1, 1] as const).map((dir) => {
      const t = arrowButton(this, dir < 0 ? 65 : GAME_WIDTH - 65, 520, dir, () => this.slide(dir));
      return pin(t).setDepth(39000);
    });
    this.setupInput();
    onResize(
      this,
      () => this.refit(),
      () => this.busy(),
    );
    // Phaser keeps it for the next visit, which should open as usual.
    this.sys.settings.data = {};
    if (data?.show) this.lookAt(data.show);
  }

  // Scrolls the room so this piece is in the middle.
  protected lookAt(id: string, duration = 0): void {
    const shown = this.items().find((o) => o.getData('id') === id);
    if (!shown) return;
    this.lookTo(shown.x, duration);
  }

  protected lookTo(x: number, duration = 0): void {
    const to = Phaser.Math.Clamp(x - GAME_WIDTH / 2, 0, this.maxScroll());
    const cam = this.cameras.main;
    if (duration) this.tweens.add({ targets: cam, scrollX: to, duration, ease: 'Sine.inOut' });
    else cam.scrollX = to;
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
            this.maxScroll(),
          ),
          cam.scrollY,
        );
      this.positionAtPointer(this.dragging, p);
    }
    this.arrows[0]?.setVisible(cam.scrollX > 4);
    this.arrows[1]?.setVisible(cam.scrollX < this.maxScroll() - 4);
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
    const to = Phaser.Math.Clamp(cam.scrollX + dir * GAME_WIDTH * 0.8, 0, this.maxScroll());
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
        this.pan.land(p);
        // A finger that starts on a door may still be looking around.
        if (this.dragging || over.some((o) => !o.getData('door'))) return;
        this.tweens.killTweensOf(cam);
        this.pan.down(p, p.x);
      },
    );
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const by = this.pan.move(p, p.x, panelCount(this) > 0);
      if (by) cam.setScroll(Phaser.Math.Clamp(cam.scrollX - by, 0, this.maxScroll()), cam.scrollY);
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.pan.up(p) && isTap(p) && p.getDistance() < theme.dragThreshold)
        this.select(undefined);
    });

    this.input.on('dragstart', (p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => {
      if (this.dragging) return;
      this.pan.letGo();
      this.tweens.killTweensOf(cam);
      this.tweens.killTweensOf(obj);
      this.landAll();
      this.grip = {
        pointer: p,
        x: obj.x - cam.scrollX - p.x,
        y: obj.y - p.y,
        moving: false,
      };
      this.dragFrom.set(obj.getData('id') as string, { x: obj.x, y: obj.y });
      this.dragging = obj;
      // What lies on it comes along.
      this.riders = this.items()
        .filter((o) => this.isOn(o, obj) && !o.getData('back')) // not one who only dances there
        .sort((a, b) => a.depth - b.depth)
        .map((o) => ({ obj: o, x: o.x - obj.x, y: o.y - obj.y }));
      // Those who dance now and go back to it afterwards.
      this.guests = this.items().filter((o) => {
        const back = o.getData('back') as Position | undefined;
        if (!back || o === obj) return false;
        const { x, y } = o;
        o.setPosition(back.x, back.y);
        const on = this.isOn(o, obj);
        o.setPosition(x, y);
        return on;
      });
      obj.setScale(this.lens.scale);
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
      const home = obj.getData('home') as Position | undefined;
      obj.setData('home', undefined);
      if (!moving) {
        if (home) obj.setPosition(home.x, home.y);
        this.sortByDepth();
        if (!isTap(p)) return; // the second of a quick double tap
        const onTap = obj.getData('onTap') as (() => void) | undefined;
        if (onTap) onTap();
        else if (obj.getData('selectable')) {
          this.select(obj);
          this.react(obj);
        } else this.react(obj);
        return;
      }
      const riders = this.riders.map((r) => r.obj);
      const { guests } = this;
      this.riders = [];
      this.guests = [];
      if (this.overStore(obj, p)) {
        // The bed goes in the box, the bear on it goes back where it was.
        const from = this.dragFrom.get(id)!;
        for (const o of riders) o.setPosition(o.x + from.x - obj.x, o.y + from.y - obj.y);
        return this.store(obj, riders);
      }
      Sound.play('place');
      // Gymnasts and pets do not go in the box: they land beside the arrow, not behind it.
      if (this.atStore(p)) {
        const { right } = this.drawnRect(obj);
        obj.x -= Math.max(0, right - (this.cameras.main.scrollX + GAME_WIDTH - 140));
      }
      // A layer she chose moves with the piece, so it still sorts naturally where it lands.
      this.snap(obj);
      this.shiftLayer([obj, ...riders], obj.y - this.dragFrom.get(id)!.y);
      const from = this.dragFrom.get(id)!;
      this.letDown([obj, ...riders]);
      for (const o of guests) this.bring(o, obj.x - from.x, obj.y - from.y);
      if (this.selected === obj) this.select(obj); // the card may have to move out of the way
    });
  }

  // Saves where things stand now. With them what the room itself moved when it opened: it belongs
  // together with what stands on it.
  private keep(...things: Phaser.GameObjects.Container[]): void {
    for (const o of new Set([...things, ...this.items().filter((i) => i.getData('moved'))])) {
      o.setData('moved', false);
      const id = o.getData('id') as string;
      const z = o.getData('z') as number | undefined;
      const pos = this.snap(o);
      o.setData('spot', { ...pos, z });
      if (id.startsWith('furn:'))
        this.saveFurniture(id.slice(5), (f) => {
          Object.assign(f, pos);
          if (z === undefined) delete f.z;
          else f.z = z;
        });
      else this.savePosition(id, pos);
    }
  }

  // The sofa she sat on was moved while she danced: that is where she goes back.
  private bring(obj: Phaser.GameObjects.Container, dx: number, dy: number): void {
    const back = obj.getData('back') as Position | undefined;
    if (!back) return;
    const to = { x: back.x + dx, y: back.y + dy };
    const pos = { x: Math.round(this.unitX(to.x)), y: Math.round(this.unitY(to.y)) };
    obj.setData({ back: to, spot: { ...pos, z: obj.getData('z') as number | undefined } });
    this.savePosition(obj.getData('id') as string, pos);
  }

  // Layers she chose move along with the piece, `by` in drawn units, so the order on it stays.
  private shiftLayer(things: Phaser.GameObjects.Container[], by: number): void {
    for (const o of things) {
      const z = o.getData('z') as number | undefined;
      if (z !== undefined) o.setData('z', z + by / this.lens.scale);
    }
  }

  // To whole room units, as in the save: what lies on what is the same the next time.
  private snap(obj: Phaser.GameObjects.Container): Position {
    const pos = { x: Math.round(this.unitX(obj.x)), y: Math.round(this.unitY(obj.y)) };
    obj.setPosition(this.drawnX(pos.x), this.drawnY(pos.y));
    return pos;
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
      this.bar?.setVisible(false); // nothing in the way while she moves it
      obj.setDepth(STANDING * 2);
      this.riders.forEach((r, i) => r.obj.setDepth(STANDING * 2 + 1 + i));
    }
    this.clampInto(obj, this.unitX(x), this.unitY(y));
    for (const r of this.riders) r.obj.setPosition(obj.x + r.x, obj.y + r.y);
    // The box opens up when a piece is held over it.
    this.storeButton?.setScale(this.overStore(obj, p) ? 1.18 : 1);
  }

  private overStore(obj: Phaser.GameObjects.Container, p: Phaser.Input.Pointer): boolean {
    return (obj.getData('id') as string).startsWith('furn:') && this.atStore(p);
  }

  private atStore(p: Phaser.Input.Pointer): boolean {
    return !!this.storeButton && p.x > GAME_WIDTH - 200 && p.worldY < 140;
  }

  // Keeps a piece inside the room. Its visible foot, not the transparent margin under the art, is
  // what has to stay on the floor. `x` and `y` are room units.
  private clampInto(obj: Phaser.GameObjects.Container, x: number, y: number): void {
    const b = this.bounds();
    const foot = obj.getData('foot') as number;
    const highest = Math.max(b.top + obj.height / 2, (obj.getData('ground') as number) - foot);
    // What hangs from the ceiling stays above the floor.
    const lowest = obj.getData('hangs')
      ? this.floorRow - obj.height / 2 - 20
      : this.floorEnd() - foot - (obj.getData('sign') as number);
    obj.setPosition(
      this.drawnX(Phaser.Math.Clamp(x, b.left + obj.width / 2, b.right - obj.width / 2)),
      this.drawnY(Phaser.Math.Clamp(y, highest, Math.max(highest, lowest))),
    );
  }

  // Instead of a text box: the first time a room opens after the game starts, a finger drags a
  // piece a little way and back. Any touch stops it and puts the piece back.
  private static fingerShown = new Set<string>();
  private showFinger(): void {
    if (RoomScene.fingerShown.has(this.scene.key)) return;
    const cam = this.cameras.main;
    const middle = cam.scrollX + GAME_WIDTH / 2;
    // Low on the piece, so she sees what the finger holds. Higher where a name stands under it.
    const lowOn = (o: Phaser.GameObjects.Container) =>
      o.y + o.height * (o.getData('sign') ? -0.12 : 0.12) * this.lens.scale;
    const covered = (o: Phaser.GameObjects.Container) =>
      this.items().some((on) => on.depth > o.depth && this.drawnRect(on).contains(o.x, lowOn(o)));
    const targets = this.children.list.filter(
      (o): o is Phaser.GameObjects.Container =>
        o instanceof Phaser.GameObjects.Container &&
        /^(?!gymnast)/.test(String(o.getData('id') ?? 'gymnast')) && // the girls stand close
        o.input?.draggable === true &&
        Math.abs(o.x - middle) < GAME_WIDTH / 2 - 140 &&
        !covered(o) &&
        !this.items().some((on) => this.carrier(on) === o), // what lies on it would stay in the air
    );
    if (!targets.length) return;
    RoomScene.fingerShown.add(this.scene.key);
    // Not into the thing next to it.
    const crowded = (target: Phaser.GameObjects.Container, by: number) => {
      const path = Phaser.Geom.Rectangle.Clone(this.drawnRect(target));
      path.width += Math.abs(by);
      path.x += Math.min(0, by);
      // Names are wider than small pets.
      Phaser.Geom.Rectangle.Inflate(path, target.getData('sign') ? 60 : 8, 0);
      return this.items().some(
        (o) => o !== target && Phaser.Geom.Rectangle.Overlaps(path, this.drawnRect(o)),
      );
    };
    // Towards the middle if there is room, else the other way while it stays in the picture, else
    // not as far; a piece that can do neither leaves it to the next one.
    const inward = (o: Phaser.GameObjects.Container) => (o.x > middle ? -1 : 1);
    const way = (o: Phaser.GameObjects.Container, far: number) =>
      [far * inward(o), -far * inward(o)].find(
        (by) => Math.abs(o.x + by - middle) < GAME_WIDTH / 2 - 100 && !crowded(o, by),
      );
    let target = targets[0];
    let dx = 50 * inward(target);
    for (const far of [150, 90]) {
      const free = targets.find((o) => way(o, far) !== undefined);
      if (!free) continue;
      target = free;
      dx = way(free, far)!;
      break;
    }
    const home = { x: target.x, y: target.y };
    const hand = iconOrEmoji(this, home.x, lowOn(target), 'icon_hand', '👆', 92)
      .setOrigin(0.6, 0.05)
      .setDepth(STANDING * 6)
      .setAlpha(0);
    // From the side where a name stands under the piece, so she can read it.
    if (target.getData('sign')) hand.setAngle(-60);
    const big = hand.scale;
    const both = [hand, target];
    // Where a tap opens something (Gymmet) the finger taps first: the piece gives a little jump.
    const { scale } = target;
    const tap = target.getData('onTap')
      ? [
          { targets: hand, scale: 0.8 * big, duration: 160, delay: 150 },
          { targets: target, scale: 1.07 * scale, duration: 130, yoyo: true },
          { targets: hand, scale: big, duration: 160 },
          { targets: hand, alpha: 1, duration: 500 },
        ]
      : [];
    const chain = this.tweens.chain({
      tweens: [
        { targets: hand, alpha: 1, duration: 300, delay: 700 },
        ...tap,
        { targets: hand, scale: 0.85 * big, duration: 180 },
        { targets: both, x: `+=${dx}`, duration: 750, ease: 'Sine.inOut' },
        { targets: both, x: `-=${dx}`, duration: 650, ease: 'Sine.inOut', delay: 250 },
        { targets: hand, scale: big, duration: 180 },
        { targets: hand, alpha: 0, duration: 300, delay: 300 },
      ],
      repeat: 1,
      onComplete: () => stop(),
    });
    this.endFinger = () => {
      chain.stop();
      if (hand.active) hand.destroy();
      this.input.off('pointerdown', stop);
      if (target.active) target.setScale(scale);
      this.endFinger = undefined;
    };
    const stop = () => {
      this.endFinger?.();
      // After this touch's own handlers: a piece she grabbed mid-demo stays in her hand (the drag
      // saves it); anything else goes back where it was saved.
      this.time.delayedCall(0, () => {
        // Held: only a drag moves it, a tap puts it back (dragend).
        if (this.dragging === target) target.setData('home', home);
        else if (target.active) target.setPosition(home.x, home.y);
      });
    };
    this.input.once('pointerdown', stop);
  }

  // Everything where it was saved, the biggest first: a piece on another stays on it, wherever that
  // is. What was saved up on the wall, but stands on the floor now, comes down with all that lies on it.
  private placeAll(items: Placeable[]): void {
    const all = items.map((item) => {
      const obj = this.place(item);
      obj.setData('spot', { x: item.x, y: item.y, z: item.z });
      return obj.setPosition(this.drawnX(item.x), this.drawnY(item.y));
    });
    this.settle(all);
  }

  // The screen got lower or taller: everything as if she came into the room now, from where it is
  // saved, so nothing is moved in the save by that. The card comes along.
  private refit(): void {
    this.landAll();
    this.endFinger?.();
    const all = this.items();
    for (const o of all) {
      const { x, y, z } = o.getData('spot') as Spot;
      o.setPosition(this.drawnX(x), this.drawnY(y)).setData({ z, moved: false });
    }
    this.settle(all);
    this.sortByDepth();
    if (this.selected) this.select(this.selected);
  }

  // Not now: the screen's new height has to wait.
  protected busy(): boolean {
    return !!this.dragging;
  }

  // She has a thing in her hand and it moves (a finger on it is not enough).
  protected carrying(): boolean {
    return !!this.dragging && !!this.grip?.moving;
  }

  private settle(all: Phaser.GameObjects.Container[]): void {
    const toTop = (obj: Phaser.GameObjects.Container) => {
      const up = this.toTop(obj);
      if (!up) return false;
      obj.y += up;
      this.shiftLayer([obj], up);
      this.snap(obj);
      obj.setData('moved', true);
      return true;
    };
    const settle = (obj: Phaser.GameObjects.Container) => {
      if (toTop(obj) || this.carrier(obj)) return;
      let riders = all.filter((o) => this.isOn(o, obj));
      const { x, y } = obj;
      this.clampInto(obj, this.unitX(x), this.unitY(y));
      obj.y += this.fall(obj);
      this.snap(obj);
      if (Math.hypot(obj.x - x, obj.y - y) < 0.01) return;
      // What stood in front of it comes along too, else it would stand on it now.
      const now = all.filter((o) => this.isOn(o, obj) && !riders.includes(o));
      riders = [...riders, ...now];
      this.shiftLayer([obj, ...riders], obj.y - y);
      for (const o of [obj, ...riders]) {
        if (o !== obj) this.snap(o.setPosition(o.x + obj.x - x, o.y + obj.y - y));
        o.setData('moved', true);
      }
      toTop(obj); // it may have come down before the footboard of a bed
    };
    const stands = (o: Phaser.GameObjects.Container) => !!o.getData('stands');
    all
      .filter(stands)
      .sort((a, b) => this.drawnRect(b).width - this.drawnRect(a).width)
      .forEach(settle);
    all.filter((o) => !stands(o)).forEach(settle);
  }

  private place(item: Placeable): Phaser.GameObjects.Container {
    const seen = this.visibleRect(item.width, item.height, item.box);
    const container = this.add.container(0, 0, item.build()).setScale(this.lens.scale);
    if (item.feet) {
      container.addAt(
        item.feet.map((f) => groundShadow(this, f.x, f.y, f.w)),
        0,
      );
    } else if (item.base) {
      const at = item.base.map(([x, y]) => ({
        x: seen.x - item.width / 2 + x * seen.width,
        y: seen.y - item.height / 2 + y * seen.height,
      }));
      container.addAt(baseShadow(this, item.def ?? item.id, at), 0);
    } else if (!item.flat || item.shadow) {
      const x = seen.centerX - item.width / 2;
      const w = item.shadow ?? seen.width * 1.12;
      container.addAt(groundShadow(this, x, item.foot ?? item.height / 2, w), 0);
    }
    if (item.hangs && !item.nail) {
      // Its cord goes on up, past the top of any phone.
      const cord = this.add.rectangle(
        seen.centerX - item.width / 2,
        seen.y - item.height / 2 + 4,
        4,
        1600,
        0xb9a3a8,
      );
      container.addAt(cord.setOrigin(0.5, 1), 0);
    }
    container.setSize(item.width, item.height);
    container.setData({
      id: item.id,
      onTap: item.onTap,
      flat: item.flat ?? false,
      hangs: item.hangs ?? false,
      z: item.z,
      foot: item.foot ?? item.height / 2,
      ground: item.ground ?? -Infinity,
      stands: item.stands,
      seat: item.seat ?? 0,
      top: item.top,
      edge: item.edge,
      planks: item.planks,
      sign: item.sign ?? 0,
      selectable: item.id.startsWith('furn:') || !!item.action,
      onSelect: item.onSelect,
      reaction: item.reaction,
      action: item.action,
      def: item.def,
    });
    this.clampInto(container, item.x, item.y);
    // Taps hit the visible part (at least MIN_TOUCH square on the screen), not the art's transparent margin.
    const v = seen;
    container.setData('rect', v);
    const touch = MIN_TOUCH / this.lens.scale;
    const w = Math.max(touch, v.width),
      h = Math.max(touch, v.height);
    // At a friend's she looks around and taps things, but moves nothing.
    const guest = SaveService.visiting;
    container.setInteractive({
      draggable: !guest,
      useHandCursor: true,
      hitArea: new Phaser.Geom.Rectangle(v.centerX - w / 2, v.centerY - h / 2, w, h),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
    });
    if (guest) {
      container.setData('door', true); // the floor can be dragged from here too
      onTap(container, () => {
        this.react(container);
        if (FURNITURE.find((f) => f.id === item.def)?.action === 'trophies') openTrophies(this);
      });
    }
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

  // What is drawn over what, always the same way:
  //   1. flat things (rugs, what hangs on the wall)
  //   2. everything that stands, the one furthest down the screen in front
  //   3. what lies on a bed, table, sofa ... is over it, wherever on it it lies
  // A layer she chose with the buttons (`z`) counts for 1 and 2, but never puts a thing under
  // what it lies on.
  private floorDepth(obj: Phaser.GameObjects.Container): number {
    return (
      (obj.getData('z') as number | undefined) ??
      (obj.getData('flat') ? 0 : STANDING) + this.footOf(obj)
    );
  }

  protected footOf(obj: Phaser.GameObjects.Container): number {
    return this.unitY(obj.y) + (obj.getData('foot') as number);
  }

  private depthOf(obj: Phaser.GameObjects.Container): number {
    const under = this.carrier(obj);
    if (!under) return this.floorDepth(obj);
    // Counted from the piece it is on, so the order there is the same wherever that piece goes. What is
    // on the table on the bed keeps closer to the table than anything else on the bed.
    let step = 1e-6;
    for (let o = this.carrier(under); o; o = this.carrier(o)) step /= 300;
    const on = this.depthOf(under) + (1000 + this.footOf(obj) - this.footOf(under)) * step;
    const z = obj.getData('z') as number | undefined;
    return z !== undefined && z > this.depthOf(under) ? z : on;
  }

  // The bed, table, sofa ... this thing lies on: its foot is inside the picture of it. When there
  // are several, the one it is most in the middle of, so a plant on a table stays there when the
  // bed is put in front. Furniture stands on the floor, behind what is in front of it, unless
  // it would be hidden altogether: then it was put on the bigger piece (the toy box on the bed).
  protected carrier(obj: Phaser.GameObjects.Container): Phaser.GameObjects.Container | undefined {
    if (obj.getData('flat')) return undefined;
    const own = this.drawnRect(obj);
    const y = obj.y + (obj.getData('foot') as number) * this.lens.scale;
    const found: { o: Phaser.GameObjects.Container; off: number }[] = [];
    for (const o of this.items()) {
      if (o === obj || o.getData('stands') !== 'under') continue;
      const r = this.drawnRect(o);
      const on = obj.getData('stands')
        ? own.width < r.width && Phaser.Geom.Rectangle.ContainsRect(r, own)
        : r.contains(obj.x, y) && y >= r.y + r.height * (o.getData('seat') as number);
      const off = Math.hypot((obj.x - r.centerX) / r.width, (y - r.centerY) / r.height);
      if (on) found.push({ o, off });
    }
    // On the table that stands on the bed: it lies on the table.
    const under = found.length > 1 ? found.map(({ o }) => this.carrier(o)) : [];
    const [best] = found.filter(({ o }) => !under.includes(o)).sort((a, b) => a.off - b.off);
    return best?.o;
  }

  // Everything on it, also what is in the toy box on the bed.
  private isOn(obj: Phaser.GameObjects.Container, what: Phaser.GameObjects.Container): boolean {
    const under = this.carrier(obj);
    return !!under && (under === what || this.isOn(under, what));
  }

  protected items(): Phaser.GameObjects.Container[] {
    return this.children.list.filter(
      (o): o is Phaser.GameObjects.Container =>
        o instanceof Phaser.GameObjects.Container && !!o.getData('id'),
    );
  }

  protected sortByDepth(): void {
    for (const obj of this.items()) {
      obj.setDepth(this.depthOf(obj));
      this.liftSign(obj);
    }
  }

  // The number of cups stands above what she put on the shelf.
  private liftSign(obj: Phaser.GameObjects.Container): void {
    const sign = obj.getByName(SIGN) as Phaser.GameObjects.Container | null;
    if (!sign) return;
    const half = (sign.getBounds().width / 2) * 1.1;
    const tops = this.items()
      .filter((o) => this.isOn(o, obj))
      .map((o) => this.drawnRect(o))
      .filter((r) => r.right > obj.x - half && r.left < obj.x + half)
      .map((r) => (r.top - obj.y) / this.lens.scale);
    sign.setY(Math.min(-obj.height / 2, ...tops) - 26);
  }

  // --- selection and layer buttons ------------------------------------------------------

  // Clears the selection and its buttons (for example before a panel opens).
  protected deselect(): void {
    this.select(undefined);
  }

  // The phone's back button with a piece of furniture chosen puts its card away first. The arrow is
  // a place she taps herself, so that one still leaves the room.
  letGo(): boolean {
    if (!this.selected || panelCount(this)) return false;
    this.deselect();
    return true;
  }

  private select(obj: Phaser.GameObjects.Container | undefined): void {
    this.selected = obj;
    this.bar?.destroy();
    this.bar = undefined;
    this.outline?.clear();
    if (!obj) return;
    toastOn(this)?.destroy(); // it would lie over her buttons
    this.drawOutline(obj);
    const def = FURNITURE.find((f) => f.id === obj.getData('def'));
    const furniture = (obj.getData('id') as string).startsWith('furn:');
    const action = def
      ? this.furnitureAction(def)
      : (obj.getData('action') as PlaceAction | undefined);
    const light = 'light' as const;
    const done = { label: 'Klar', w: 128, tone: 'main' as const, run: () => this.deselect() };
    const rows = furniture
      ? [
          ...(action ? [[{ ...action, w: 688, tone: light }]] : []),
          [
            { label: 'Framför', w: 164, tone: light, run: () => this.layer(obj, 1) },
            { label: 'Bakom', w: 150, tone: light, run: () => this.layer(obj, -1) },
            { label: 'Lägg undan', w: 222, tone: light, run: () => this.store(obj) },
            done,
          ],
        ]
      : [[...(action ? [{ ...action, w: 552, tone: light }] : []), done]];
    // The card lies at the bottom of the screen, or under the title when the piece stands there.
    const h = rows.length * CARD_ROW + 8;
    const low = GAME_HEIGHT + view.bleed - h - 16;
    const r = this.drawnRect(obj);
    const sign = (obj.getData('sign') as number) * this.lens.scale; // its name stays in sight too
    const top = r.bottom + sign > low - 8 ? CARD_TOP : low;
    const bar = this.add
      .container(0, 0)
      .setScrollFactor(0, 1)
      .setDepth(STANDING * 4 + 10); // above the room's own buttons
    bar.add([
      // Taps on the card never fall through to what is under it.
      this.add.zone(GAME_WIDTH / 2, top + h / 2, GAME_WIDTH - 16, h).setInteractive(),
      tileShape(this, GAME_WIDTH / 2, top + h / 2, GAME_WIDTH - 16, h, {
        shadow: true,
        radius: theme.panelRadius,
        fill: theme.lavender,
      }),
    ]);
    rows.forEach((row, i) => {
      let x = 16;
      for (const b of row) {
        bar.add(
          createButton(this, x + b.w / 2, top + 8 + CARD_ROW * i + MIN_TOUCH / 2, b.label, b.run, {
            width: b.w,
            tone: b.tone,
          }),
        );
        x += b.w + 8;
      }
    });
    this.bar = pin(bar);
  }

  // A tapped piece with a `reaction` wobbles and lets a few small pictures float up.
  private react(obj: Phaser.GameObjects.Container): void {
    (obj.getData('onSelect') as (() => void) | undefined)?.();
    const def = FURNITURE.find((f) => f.id === obj.getData('def'));
    const reaction = def?.reaction ?? (obj.getData('reaction') as Reaction | undefined);
    if (!reaction) return;
    Sound.play('sparkle');
    const { scale } = this.lens;
    this.tweens.add({
      targets: obj,
      scaleX: scale * 1.08,
      scaleY: scale * 0.92,
      duration: 90,
      yoyo: true,
    });
    burst(this, obj.x, obj.y - (obj.height / 2) * scale, reaction, 4, {
      spread: (obj.width / 3) * scale,
      depth: STANDING * 3 + 1,
    });
  }

  // Who jumps up and down gets no frame: she would leave it.
  protected dances?(obj: Phaser.GameObjects.Container): boolean;

  private drawOutline(obj: Phaser.GameObjects.Container): void {
    if (!this.outline) return;
    this.outline.clear();
    if (this.dances?.(obj)) return;
    this.outline.lineStyle(6, COLORS.primary, 1);
    const v = this.drawnRect(obj);
    this.outline.strokeRoundedRect(v.x - 8, v.y - 8, v.width + 16, v.height + 16, 18);
  }

  // Where the visible part of a piece is drawn.
  protected drawnRect(obj: Phaser.GameObjects.Container): Phaser.Geom.Rectangle {
    const v = obj.getData('rect') as Phaser.Geom.Rectangle;
    const { scale } = this.lens;
    return new Phaser.Geom.Rectangle(
      obj.x + (v.x - obj.width / 2) * scale,
      obj.y + (v.y - obj.height / 2) * scale,
      v.width * scale,
      v.height * scale,
    );
  }

  // One step in front of (1) or behind (-1) the next piece it touches, so every tap can be seen.
  private layer(obj: Phaser.GameObjects.Container, dir: 1 | -1): void {
    const mine = this.drawnRect(obj);
    // What lies on it comes along. What lies on something goes back only among the things there.
    const under = this.carrier(obj);
    const riders = this.items().filter((o) => this.isOn(o, obj));
    const beyond = this.items()
      .filter((o) => o !== obj && !riders.includes(o) && !this.isOn(obj, o))
      .filter((o) => dir > 0 || !under || this.isOn(o, under))
      .filter((o) => (this.depthOf(o) - this.depthOf(obj)) * dir > 0)
      .sort((a, b) => (this.depthOf(a) - this.depthOf(b)) * dir);
    let next = beyond.findIndex((o) => Phaser.Geom.Rectangle.Overlaps(mine, this.drawnRect(o)));
    if (next < 0) {
      toast(this, dir > 0 ? 'Den är redan längst fram' : 'Den är redan längst bak');
      return;
    }
    // Past the whole sofa with everything on it, not in between.
    const hit = beyond[next];
    beyond.forEach((o, i) => {
      if (i > next && (this.isOn(o, hit) || this.isOn(hit, o))) next = i;
    });
    const passed = this.depthOf(beyond[next]);
    const after = beyond[next + 1];
    const end = under && dir < 0 ? this.depthOf(under) : passed + 2 * dir;
    const z = (passed + (after ? this.depthOf(after) : end)) / 2;
    this.shiftLayer(riders, (z - this.depthOf(obj)) * this.lens.scale);
    obj.setData({ z, front: false });
    this.keep(obj, ...riders);
    this.sortByDepth();
    this.tweens.add({ targets: obj, scale: this.lens.scale * 1.08, duration: 90, yoyo: true });
  }

  // --- furniture pieces and the Förråd ---------------------------------------------------------

  private roomDefs(): FurnitureDef[] {
    return FURNITURE.filter((f) => (f.room ?? 'house') === this.furnitureRoom);
  }

  // How a piece of furniture stands, lies or hangs. Big pieces stay on the floor; small ones may stand
  // on a table or the window sill.
  private standing(def: FurnitureDef, width: number) {
    const small = !def.flat && !def.stands;
    // A rug lies on the floor with all of it.
    const { top, bottom } = furnitureBox(this, def);
    const high = (bottom - top) * furnitureSize(this, def).height;
    // So do all the legs of a sofa, not only the one in front.
    const base = def.flat ? undefined : ART_BASE[furnitureArtKey(this, def) ?? ''];
    const ys = base?.map(([, y]) => y) ?? [0];
    const deep = def.flat ? 1 : Math.max(...ys) - Math.min(...ys);
    return {
      flat: def.flat,
      base,
      hangs: def.hangs,
      nail: def.nail,
      foot: furnitureFoot(this, def),
      stands: def.stands,
      seat: def.seat,
      top: def.top,
      edge: def.edge,
      planks: def.planks,
      ground: def.hangs || small ? undefined : this.floorRow + high * deep,
      shadow: def.thick ? width : undefined,
    };
  }

  private furniturePlaceables(): Placeable[] {
    if (!this.furnitureRoom) return [];
    const defs = new Map(this.roomDefs().map((d) => [d.id, d]));
    return SaveService.get()
      .furniture.filter((f) => !f.stored && defs.has(f.def))
      .map((f) => {
        const def = defs.get(f.def)!;
        const { width, height } = furnitureSize(this, def);
        const unmoved = def.oldDefault?.[0] === f.x && def.oldDefault[1] === f.y;
        return {
          id: `furn:${f.uid}`,
          width,
          height,
          x: unmoved ? def.defaultX : f.x,
          y: unmoved ? def.defaultY : f.y,
          z: f.z,
          ...this.standing(def, width),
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

  // How far a thing that is let go in the air comes down, as it is drawn: to the floor, or to the window
  // sill if it is small and right above it.
  private fall(obj: Phaser.GameObjects.Container): number {
    const light = !obj.getData('flat') && !obj.getData('hangs') && !obj.getData('stands');
    const foot = this.footOf(obj);
    if (!light || foot >= this.floorRow || this.carrier(obj)) return 0;
    const x = this.unitX(obj.x);
    const { sills } = this;
    // Not a pet, nor a mirror or a board.
    const small = (obj.getData('id') as string).startsWith('furn:') && obj.width <= 210;
    const above =
      sills &&
      small &&
      foot < sills.row + 50 && // a little below it she meant it too
      x % sills.every > sills.from &&
      x % sills.every < sills.to;
    return ((above ? sills.row : this.floorRow + 30) - foot) * this.lens.scale;
  }

  // Let go in front of the legs of a table it would hang there in the air, and so it would on the footboard
  // of a bed or before the books of a shelf: it goes up on it, or down on the floor if that is nearer. How
  // far, as it is drawn.
  private toTop(obj: Phaser.GameObjects.Container): number {
    const y = obj.y;
    const z = obj.getData('z') as number | undefined;
    let by = 0;
    // Up on the bed it may have come before the legs of the table that stands there.
    for (let i = 0; i < 4; i++) {
      const step = this.stepToTop(obj);
      if (Math.abs(step) < 3) break;
      by += step;
      obj.y = y + by;
      if (z !== undefined) obj.setData('z', z + by / this.lens.scale);
    }
    obj.y = y;
    if (z !== undefined) obj.setData('z', z);
    return by;
  }

  // Where one stands in front of it: on the floor, or on the bed that carries it if there is room.
  private inFrontOf(on: Phaser.GameObjects.Container, atX: number): number {
    const front = this.drawnRect(on).bottom + 2;
    const under = this.carrier(on);
    if (!under) return front;
    const r = this.drawnRect(under);
    const edge = frontEdge(under, Phaser.Math.Clamp((atX - r.x) / r.width, 0, 1));
    return edge !== undefined && front <= r.y + r.height * edge
      ? front
      : this.inFrontOf(under, atX);
  }

  private stepToTop(obj: Phaser.GameObjects.Container): number {
    const on = this.carrier(obj);
    if (!on || obj.getData('stands')) return 0;
    const r = this.drawnRect(on);
    const x = Phaser.Math.Clamp((obj.x - r.x) / r.width, 0, 1);
    const y = this.drawnY(this.footOf(obj));
    const floor = this.inFrontOf(on, obj.x);
    let edge = frontEdge(on, x);
    const planks = on.getData('planks') as FurnitureDef['planks'];
    if (planks) {
      const rows = planks.map(([left, right]) => r.y + r.height * (left + (right - left) * x));
      const girl = (obj.getData('id') as string).startsWith('gymnast:');
      if (!girl && this.drawnRect(obj).height < r.height) {
        const to = [...rows, floor].sort((a, b) => Math.abs(a - y) - Math.abs(b - y))[0];
        return Math.abs(to - y) < 1.5 ? 0 : to - y;
      }
      // A girl, or what is taller than the shelf, can only stand on top of it, if it has a top.
      edge = planks[0][0] < 0.2 ? planks[0][0] : -1;
    }
    if (edge === undefined) return 0;
    const top = r.y + r.height * edge;
    if (y <= top + 1) return 0;
    // A girl or a pet does not jump up from there.
    const near = edge < 0 ? 0 : isFigure(obj) ? 0.35 : 0.7;
    return y - top < (floor - top) * near ? top - y : floor - y;
  }

  // Let go against the back of a sofa it would stand behind it, nearly out of sight: it slides down on
  // the seat instead. Who is seen over the back may stand there. How far down, as it is drawn.
  // `by`: when it has fallen that far.
  private toSeat(obj: Phaser.GameObjects.Container, by: number): number {
    if (obj.getData('flat') || obj.getData('hangs') || obj.getData('stands')) return 0;
    const own = this.drawnRect(obj);
    own.y += by;
    const y = this.drawnY(this.footOf(obj)) + by;
    const row = this.footOf(this.carrier(obj) ?? obj) + by / this.lens.scale; // on the bed behind the sofa: hidden with it
    const z = obj.getData('z') as number | undefined;
    for (const o of this.items()) {
      if (o === obj || o.getData('stands') !== 'under' || this.footOf(o) <= row) continue;
      if (z !== undefined && z + by / this.lens.scale > this.depthOf(o)) continue; // she put it in front
      const r = this.drawnRect(o);
      const seat = r.y + r.height * (o.getData('seat') as number);
      const hidden = r.contains(obj.x, y) && r.y - own.y < own.height / 2;
      if (hidden && y < seat && own.width < r.width) return seat - y + 2;
    }
    return 0;
  }

  // Let go against a solid thing that stands further down it would land behind it, out of sight (a pet in
  // the door of Djurhus): it goes to the nearest spot in front of something or beside it where it is seen,
  // and where nothing that stands there ends up on it. How far it goes; `by`: how far it falls anyway.
  private outFront(obj: Phaser.GameObjects.Container, by: number): Position {
    const stay = { x: 0, y: by };
    if (obj.getData('flat') || obj.getData('hangs') || this.carrier(obj)) return stay;
    const from = { x: obj.x, y: obj.y };
    const z = obj.getData('z') as number | undefined;
    const put = (to: Position) => {
      obj.setPosition(from.x + to.x, from.y + to.y);
      if (z !== undefined) obj.setData('z', z + to.y / this.lens.scale);
    };
    const others = this.items().filter((o) => o !== obj && !o.getData('flat'));
    const riders = () => others.filter((o) => this.carrier(o) === obj);
    const before = riders();
    const friends = others.filter(isFigure);
    put(stay);
    let best = stay;
    // A piece of furniture may stand behind another one, as long as something of it is seen.
    // Friends may stand close together.
    const solid = others.filter((o) => !isFigure(o));
    if (this.outOfSight(obj, solid, obj.getData('stands') ? 0.8 : isFigure(obj) ? 0.5 : 0.6)) {
      const own = this.drawnRect(obj);
      const foot = this.footOf(obj);
      const b = this.bounds();
      const lowest = Math.max(foot, this.floorEnd() - (obj.getData('sign') as number));
      const spots = others.flatMap((o) => {
        const r = this.drawnRect(o);
        return [
          { x: 0, y: by + (this.footOf(o) + 2 - foot) * this.lens.scale },
          { x: r.x - own.right, y: by },
          { x: r.right - own.x, y: by },
        ];
      });
      const far = (s: Position) => Math.hypot(s.x, s.y - by);
      const seen = spots
        .filter((s) => s.y >= by && foot + (s.y - by) / this.lens.scale <= lowest)
        .filter(
          (s) => own.x + s.x >= this.drawnX(b.left) && own.right + s.x <= this.drawnX(b.right),
        )
        .sort((a, c) => far(a) - far(c))
        .find((s) => {
          put(s);
          if (this.outOfSight(obj, others, 0.35)) return false;
          // Nor does a girl step up on a table, or in front of a friend.
          if (isFigure(obj) && this.carrier(obj)) return false;
          if (isFigure(obj) && friends.some((o) => this.outOfSight(o, [obj], 0.35))) return false;
          return riders().every((o) => before.includes(o));
        });
      best = seen ?? stay;
    }
    obj.setPosition(from.x, from.y);
    if (z !== undefined) obj.setData('z', z);
    return best;
  }

  // Let go on a plant or a friend it would be gone behind it: it goes in front, on the floor as well as on
  // a table. Moves it there; how far, as it is drawn.
  private toFront(obj: Phaser.GameObjects.Container): Position {
    const small = (o: Phaser.GameObjects.Container) =>
      isFigure(o) ||
      ((o.getData('id') as string).startsWith('furn:') &&
        !['flat', 'hangs', 'stands'].some((key) => o.getData(key)));
    const from = { x: obj.x, y: obj.y };
    if (!small(obj)) return { x: 0, y: 0 };
    this.snap(obj);
    const others = this.items().filter((o) => o !== obj && small(o));
    const solid = this.items().filter((o) => o !== obj && !small(o) && !o.getData('flat'));
    const covering = () => {
      if (!this.outOfSight(obj, others, 0.7)) return [];
      const own = this.drawnRect(obj);
      const depth = this.depthOf(obj);
      return others.filter(
        (o) => this.depthOf(o) > depth && Phaser.Geom.Rectangle.Overlaps(own, this.drawnRect(o)),
      );
    };
    const go = (x: number, y: number) => {
      const by = y - obj.y;
      obj.setPosition(x, y);
      this.shiftLayer([obj], by);
    };
    const lowest = this.floorEnd() - (obj.getData('sign') as number);
    let front = covering();
    // Before the friend it may stand behind the next one.
    for (let i = 0; i < 4 && front.length; i++) {
      const row = Math.min(Math.max(...front.map((o) => this.footOf(o))) + 2, lowest);
      const down = Math.max(0, row - this.footOf(obj)) * this.lens.scale;
      const before = { x: obj.x, y: obj.y };
      go(obj.x, obj.y + down);
      go(obj.x, obj.y + this.toTop(obj)); // as far as the table goes
      this.snap(obj);
      // Not down behind the sofa that the friend stands behind.
      const gone = this.outOfSight(obj, solid, 0.6);
      if (gone) go(before.x, before.y);
      front = covering();
      if (down < 1 || gone) break;
    }
    // Nor may she hide a friend herself, or two of them stand as one.
    const friends = others.filter(isFigure);
    const crowded = () =>
      covering().length > 0 ||
      this.outOfSight(obj, solid, 0.7) ||
      friends.some(
        (o) =>
          this.outOfSight(o, [obj], 0.7) ||
          Math.hypot(o.x - obj.x, o.y - obj.y) < CLOSE * this.lens.scale,
      );
    const on = this.carrier(obj);
    // The layer of a girl or a pet is not saved, and a toy in front of the tummy of a friend on the floor
    // hangs in the air: they go a little aside. On a table a toy may lie on top of the heap.
    const heap = !isFigure(obj) && on;
    if (!heap && (front.length || (isFigure(obj) && crowded()))) {
      const { x, y } = obj;
      const b = this.bounds();
      const half = this.drawnRect(obj).width / 2;
      const seen = [...Array(20).keys()]
        .flatMap((i) => [x - (i + 1) * 12, x + (i + 1) * 12])
        .filter((to) => to - half >= this.drawnX(b.left) && to + half <= this.drawnX(b.right))
        .find((to) => {
          obj.setPosition(to, y);
          return this.carrier(obj) === on && !crowded();
        });
      obj.setPosition(seen ?? x, y);
      this.snap(obj);
      front = covering();
    }
    if (front.length && !isFigure(obj)) {
      const z = Math.max(...front.map((o) => this.depthOf(o))) + 1e-7;
      obj.setData({ z, front: true });
    }
    return { x: obj.x - from.x, y: obj.y - from.y };
  }

  // Is more than `most` of it behind other things, where it stands now?
  private outOfSight(
    obj: Phaser.GameObjects.Container,
    others: Phaser.GameObjects.Container[],
    most: number,
  ): boolean {
    const own = this.drawnRect(obj);
    const depth = this.depthOf(obj);
    const before = others.filter(
      (o) =>
        Phaser.Geom.Rectangle.Overlaps(own, this.drawnRect(o)) &&
        this.depthOf(o) > depth &&
        !this.isOn(o, obj),
    );
    return before.length > 0 && this.hidden(obj, own, before) > most;
  }

  // How much of `obj`, drawn in `own`, these things cover, looked at in their pictures.
  private hidden(
    obj: Phaser.GameObjects.Container,
    own: Phaser.Geom.Rectangle,
    by: Phaser.GameObjects.Container[],
  ): number {
    const steps = [0.1, 0.3, 0.5, 0.7, 0.9];
    let points = obj.getData('points') as Position[] | undefined;
    if (!points) {
      const all = steps.flatMap((x) => steps.map((y) => ({ x, y })));
      // Between the legs of a table there is nothing to hide.
      const solid = all.filter((p) =>
        this.paintedAt(obj, own.x + own.width * p.x, own.y + own.height * p.y),
      );
      points = solid.length ? solid : all;
      obj.setData('points', points);
    }
    const covered = points.filter((p) =>
      by.some((o) => this.paintedAt(o, own.x + own.width * p.x, own.y + own.height * p.y)),
    );
    return covered.length / points.length;
  }

  private paintedAt(obj: Phaser.GameObjects.Container, x: number, y: number): boolean {
    // A girl or a pet moves all the time: about where the body is.
    if (isFigure(obj)) {
      const r = this.drawnRect(obj);
      return Math.abs(x - r.centerX) < r.width * 0.3 && y > r.top && y < r.bottom;
    }
    return obj.list.some((o) => {
      if (!(o instanceof Phaser.GameObjects.Image) || o.texture.key.startsWith('soft-shadow'))
        return false;
      const at = o.getWorldTransformMatrix().applyInverse(x, y);
      const [px, py] = [Math.floor(at.x + o.displayOriginX), Math.floor(at.y + o.displayOriginY)];
      return this.textures.getPixelAlpha(px, py, o.texture.key) > 200;
    });
  }

  // She let go of these: saved where they are, and what hangs in the air falls first. The same for what lay
  // on the bed when that went into the box.
  protected letDown(things: Phaser.GameObjects.Container[]): void {
    for (const o of things) o.setData('back', undefined); // she stands here now
    const loose = things.filter((o) => {
      const on = this.carrier(o);
      return !on || !things.includes(on);
    });
    // The layer it got where it lay before (toFront). What only comes along keeps its own.
    for (const o of loose) if (o.getData('front')) o.setData({ z: undefined, front: false });
    const down = (o: Phaser.GameObjects.Container) => {
      const by = this.fall(o) || this.toTop(o);
      const seat = this.toSeat(o, by);
      const to = seat ? { x: 0, y: by + seat } : this.outFront(o, by);
      // There it may have come before the legs of a table.
      const { x, y } = o;
      const z = o.getData('z') as number | undefined;
      o.setPosition(x + to.x, y + to.y);
      if (z !== undefined) o.setData('z', z + to.y / this.lens.scale);
      const more = this.toTop(o);
      o.setPosition(x, y).setData('z', z);
      return { x: to.x, y: to.y + more };
    };
    const falls = loose.map((o) => ({
      by: down(o),
      all: [o, ...things.filter((p) => this.isOn(p, o))],
    }));
    for (const f of falls) {
      // To whole room units together: half a unit is enough to change the order on a table.
      const [o, ...riders] = f.all;
      const from = { x: o.x, y: o.y };
      o.setPosition(o.x + f.by.x, o.y + f.by.y);
      this.snap(o);
      f.by = { x: o.x - from.x, y: o.y - from.y };
      for (const p of riders) p.setPosition(p.x + f.by.x, p.y + f.by.y);
      this.shiftLayer(f.all, f.by.y);
    }
    for (const f of falls) {
      const to = this.toFront(f.all[0]);
      f.by = { x: f.by.x + to.x, y: f.by.y + to.y };
    }
    // What a table was put behind does not hang in front of its legs.
    for (const o of this.items()) {
      const up = things.includes(o) ? 0 : this.toTop(o);
      if (!up) continue;
      o.y += up;
      this.shiftLayer([o], up);
      this.keep(o);
      falls.push({ by: { x: 0, y: up }, all: [o] });
    }
    // Saved where they land at once: she may leave the room while they fall.
    this.keep(...things);
    falls.push(...this.aside(things.filter((o) => !isFigure(o))));
    for (const { by, all } of falls)
      if (by.x || by.y)
        for (const o of all) {
          const to = { x: o.x, y: o.y };
          o.setPosition(o.x - by.x, o.y - by.y);
          this.moveTo(o, to, 260, by.x || by.y < 0 ? 'Sine.inOut' : 'Bounce.out');
        }
    this.sortByDepth();
  }

  // A girl or a pet who can no longer be seen behind what was put there (`by`; without it: behind
  // anything) takes a step. They stand there already when this returns.
  protected aside(by?: Phaser.GameObjects.Container[], who = this.figures()) {
    return who
      .filter((o) => !by?.includes(o) && (!by || this.outOfSight(o, by, 0.25)))
      .flatMap((o) => {
        const step = this.outFront(o, 0);
        if (!step.x && !step.y) return [];
        o.setPosition(o.x + step.x, o.y + step.y);
        this.shiftLayer([o], step.y);
        // At Fest she only dances there: her place in the save stays.
        if (!o.getData('back')) this.keep(o);
        return [{ by: step, all: [o] }];
      });
  }

  // They are where they are going: shown walking there from where they were.
  protected walk(from: Map<Phaser.GameObjects.Container, Position>): void {
    for (const [o, was] of from) {
      const to = { x: o.x, y: o.y };
      if (to.x === was.x && to.y === was.y) continue;
      this.moveTo(o.setPosition(was.x, was.y), to, 450, 'Sine.inOut');
    }
  }

  protected places(): Map<Phaser.GameObjects.Container, Position> {
    return new Map(this.figures().map((o) => [o, { x: o.x, y: o.y }]));
  }

  protected figures(): Phaser.GameObjects.Container[] {
    return this.items().filter(isFigure);
  }

  // Something goes there by itself. A touch anywhere, and it is there at once (landAll): stopped on the
  // way it would stay hanging in the air.
  protected moveTo(
    obj: Phaser.GameObjects.Container,
    to: Position,
    duration: number,
    ease: string,
  ): void {
    this.underway.set(obj, to);
    this.tweens.add({
      targets: obj,
      ...to,
      duration,
      ease,
      onComplete: () => {
        this.underway.delete(obj);
        this.sortByDepth();
      },
    });
  }

  protected landAll(): void {
    for (const [o, to] of this.underway) {
      this.tweens.killTweensOf(o);
      o.setPosition(to.x, to.y);
    }
    this.underway.clear();
  }

  private store(
    obj: Phaser.GameObjects.Container,
    riders = this.items().filter((o) => this.isOn(o, obj)),
  ): void {
    Sound.play('store');
    const id = obj.getData('id') as string;
    this.saveFurniture(id.slice(5), (f) => {
      f.stored = true;
      f.z = undefined;
    });
    this.select(undefined);
    obj.disableInteractive().setDepth(STANDING * 3);
    obj.setData('id', undefined); // not one of the room's things any more
    this.letDown(riders);
    this.storeButton?.setScale(1);
    this.tweens.add({
      targets: obj,
      scale: this.lens.scale * 0.2,
      alpha: 0,
      x: this.cameras.main.scrollX + GAME_WIDTH - 75,
      y: 75,
      duration: 350,
      onComplete: () => obj.destroy(),
    });
  }

  private addStoreButton(): void {
    this.storeButton = createButton(this, GAME_WIDTH - 112, 79, 'Låda', () => this.openStore(), {
      width: 200,
      tone: 'light',
      icon: 'icon_storage',
    });
    pin(this.storeButton).setDepth(STANDING * 4);
  }

  private openStore(first?: string): void {
    this.select(undefined);
    const defs = new Map(this.roomDefs().map((d) => [d.id, d]));
    const stored = SaveService.get().furniture.filter((f) => f.stored && defs.has(f.def));
    const order = News.first([...new Set(stored.map((f) => f.def))], (d) => d).sort(
      (a, b) => Number(b === first) - Number(a === first),
    );
    const groups = order.map((def) => ({
      def: defs.get(def)!,
      uids: stored.filter((f) => f.def === def).map((f) => f.uid),
    }));
    const tileW = 296;
    const tileH = 250;
    const rows = Math.ceil(groups.length / 2);
    // Just as tall as what is in the box, up to the whole screen.
    const listH = Math.min(900, rows * (tileH + 24) + 10);
    const panel = openPanel(this, 'Låda', { bottom: groups.length ? 310 + listH : 900 });
    if (!groups.length) {
      panel.add(
        panelText(
          this,
          GAME_WIDTH / 2,
          560,
          'Lådan är tom.\n\nDra en sak hit upp till lådan\nnär du vill lägga undan den.\n\nNya saker finns i butiken!',
          34,
        ),
      );
      return;
    }
    const list = new ScrollList(this, 290, 290 + listH, GAME_WIDTH - 42).setScrollFactor(0);
    list.setDepth(PANEL_DEPTH + 1);
    panel.onDestroy(() => list.destroy());
    groups.forEach((g, i) => {
      const x = GAME_WIDTH / 2 + ((i % 2) - 0.5) * (tileW + 24);
      const y = 10 + Math.floor(i / 2) * (tileH + 24) + tileH / 2;
      const c = this.add.container(x, y);
      const tg = tileShape(this, 0, 0, tileW, tileH);
      const key = furnitureArtKey(this, g.def);
      const count = g.uids.length > 1 ? `  ×${g.uids.length}` : '';
      c.add([
        tg,
        key
          ? applyHue(artImage(this, 0, -30, key, 180, 140), g.def.hue)
          : this.add.rectangle(0, -30, 140, 90, g.def.color).setStrokeStyle(4, 0x6b4a55),
        iconText(this, 0, tileH / 2 - 40, `${g.def.name}${count}`, {
          size: 28,
          maxWidth: tileW - 40,
        }),
      ]);
      if (News.has(g.def.id)) c.add(ribbon(this, -tileW / 2 + 12, -tileH / 2 + 28, 'NY!', 0));
      c.setSize(tileW, tileH).setInteractive({ useHandCursor: true });
      onTap(c, () => {
        panel.close();
        this.unstore(g.uids[0], g.def);
      });
      list.content.add(pin(c));
    });
    list.setContentHeight(rows * (tileH + 24) + 10);
  }

  // Take a piece out of the Förråd and put it on the floor, in the middle of the view if it is free.
  private unstore(uid: string, def: FurnitureDef): void {
    Sound.play('lift');
    News.seen(def.id);
    const b = this.bounds();
    const { width, height } = furnitureSize(this, def);
    const x = Phaser.Math.Clamp(
      this.unitX(this.cameras.main.scrollX + GAME_WIDTH / 2),
      b.left + width / 2,
      b.right - width / 2,
    );
    const y = def.hangs ? def.defaultY : this.unitY(900) - (def.flat ? 0 : height / 2 - 60);
    const obj = this.place({
      id: `furn:${uid}`,
      width,
      height,
      x,
      y,
      ...this.standing(def, width),
      def: def.id,
      box: furnitureBox(this, def),
      build: () => [...furnitureShape(this, def), ...this.furnitureExtras(def)],
    });
    this.toFreeSpot(obj, x, y);
    const at = { x: this.unitX(obj.x), y: this.unitY(obj.y) };
    obj.setData('spot', at);
    this.saveFurniture(uid, (f) => Object.assign(f, { stored: false, ...at, z: undefined }));
    this.sortByDepth();
    obj.setScale(this.lens.scale * 0.3);
    this.tweens.add({
      targets: obj,
      scale: this.lens.scale,
      duration: 300,
      ease: 'Back.out',
    });
    this.select(obj);
  }

  // Near (x, y), where it hides the least of the other things and is hidden the least itself.
  private toFreeSpot(obj: Phaser.GameObjects.Container, x: number, y: number): void {
    const { hangs, flat } = obj.data.values as { hangs: boolean; flat: boolean };
    const { scrollX } = this.cameras.main;
    const arrows = this.arrows
      .filter((a) => a.visible)
      .map((a) => new Phaser.Geom.Rectangle(scrollX + a.x - 55, a.y - 55, 110, 110));
    const area = (r: Phaser.Geom.Rectangle) => Math.max(0, r.width) * Math.max(0, r.height);
    const others = this.items().filter((o) => o !== obj);
    const thick = (o: Phaser.GameObjects.Container) =>
      FURNITURE.some((f) => f.id === o.getData('def') && f.thick);
    let best: { x: number; y: number; cost: number } | undefined;
    for (const down of hangs ? [0] : [0, 90, -90, 180, -180, 270, -270])
      for (const side of [0, 80, -80, 160, -160, 240, -240]) {
        this.clampInto(obj, x + this.unitX(side), y + down / this.lens.scale);
        const own = this.drawnRect(obj);
        const whole = own.x >= scrollX + 8 && own.right <= scrollX + GAME_WIDTH - 8;
        const onWall = !hangs && this.footOf(obj) < this.floorRow;
        if ((side && !whole) || onWall) continue;
        let cost = Math.hypot(side, down) / 4000;
        for (const o of others) {
          const r = this.drawnRect(o);
          const both =
            area(Phaser.Geom.Rectangle.Intersection(own, r)) / Math.min(area(own), area(r));
          // Things may stand on a rug, and it is worse to be hidden than to hide.
          // A corner does not matter much, nearly all of it does.
          const under = o.getData('flat') && !flat && !thick(o);
          cost +=
            both *
            (1 + 2 * both) *
            (under ? 0.3 : this.floorDepth(o) > this.floorDepth(obj) ? 2 : 1);
        }
        // Nobody ends up standing on it, and it does not end up on something.
        if (this.carrier(obj) || others.some((o) => this.carrier(o) === obj)) cost += 0.5;
        // The number of cups above a shelf is not under an arrow either.
        const sign = obj.getByName(SIGN);
        const all = sign
          ? new Phaser.Geom.Rectangle(own.x, own.y - 60, own.width, own.height + 60)
          : own;
        for (const a of arrows) cost += area(Phaser.Geom.Rectangle.Intersection(all, a)) / area(a);
        if (!best || cost < best.cost) best = { x: obj.x, y: obj.y, cost };
      }
    if (best) obj.setPosition(best.x, best.y);
    else this.clampInto(obj, x, y);
  }
}

type SaveFurniture = ReturnType<typeof SaveService.get>['furniture'][number];
