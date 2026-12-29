import { newDot, ribbon } from '../ui/ribbon';
import { News } from '../services/News';
import { createButton, paint, type ButtonOptions } from '../ui/Button';
import theme from '../ui/theme.json';
import { wornTint } from '../ui/wornTint';
import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, BLEED, view } from '../config';
import { ASSET_MANIFEST_KEY, type AssetEntry, type AssetManifest } from '../data/assets';
import {
  CATEGORY_TABS,
  DEFAULT_TINT,
  drawnLayers,
  FACE_CATEGORIES,
  FACE_REGION,
  HAIR_REGION,
  HEAD_CENTRE_Y,
  itemArt,
  strandArt,
  type DrawnLayer,
  FEET,
  hiddenUnder,
  paletteFor,
  layerOfCategory,
  wardrobeItems,
} from '../data/wardrobe';
import { HAIR_DEFAULT, HAIR_DEFAULT_TINT, HAIR_LAYER, HAIR_PALETTE } from '../data/hair';
import { colourOf, nearestColour } from '../data/colours';
import { allStrands, ensureArt, gymnastArt, letGoOfLayers, thumbId } from '../services/AssetStream';
import {
  DEFAULT_OCCASION,
  OCCASIONS,
  bareHead,
  headLook,
  lookTarget,
  outfitFor,
} from '../data/occasions';
import { isLockedClothing, shopItems } from '../data/shop';
import { SaveService, type Gymnast } from '../services/SaveService';

import { putOn, tryOn } from '../services/Dress';
import { onTap } from '../ui/tap';
import { toast } from '../ui/toast';
import { burst } from '../ui/effects';
import { StrandFinder, strandsPicture, strandsTexture } from '../ui/strands';
import { Sound } from '../services/Sound';
import { backdrop, clothesPicture, groundShadow, iconOrEmoji } from '../ui/art';
import type { IconText } from '../ui/IconText';
import { ScrollList } from '../ui/ScrollList';
import {
  cross,
  panelText,
  PICTURE_BG,
  roundedFrame,
  tileRing,
  tileShape,
  panelCount,
} from '../ui/Panel';
import { onResize } from '../ui/fit';
import { GymnastView, MASTER_H, MASTER_W } from '../ui/GymnastView';
import { BaseScene, LOOK } from './BaseScene';
import type { ShopTrip } from './ShopScene';

// The tiles, by what they show: clothes, a close look at a part of her face, a whole head.
interface Tiles {
  cols: number;
  w: number;
  h: number;
}
const CLOTHES: Tiles = { cols: 3, w: 172, h: 172 };
const NEAR: Tiles = { cols: 3, w: 172, h: 110 };
const HEADS: Tiles = { cols: 4, w: 126, h: 126 };
const TILE_GAP = 10;
// The kinds of clothes down the left side, the figure and her choices to the right of them.
const SIDE_W = 164;
const SIDE_TOP = 142;
const LIST_TOP = 706;
const FIGURE_X = 402;
const LEGS_Y = 560; // a word between the buttons
// The buttons to the right of her, all as wide.
const RIGHT_X = 631;
const RIGHT_W = 150;
const BEFORE = [134, 150] as const;
// Före and Nu beside each other.
const PAIR_X = [303, 581] as const;
const PAIR_Y = 190;
// Closer to her hair, to colour one strand at a time: all of it but the tips of long hair.
const STRANDS = { x: 362, y: 402, scale: 2.8, middle: 268, left: 172, right: 552, top: 130 };
const REACH = 46; // a finger this far beside a strand still means it
// Closer still: two fingers or Zooma. Then a finger that goes this far moves the picture. Let go
// under `least` it is all of her hair again.
const CLOSER = { button: 2, least: 1.15, most: 3, slide: 26 };
const HAIR = { left: 260, right: 764, top: 110, bottom: 860 }; // on the master: where she can look
const LOCKS = { x: 408, y: 290 }; // the hair beside her face
const HEAD_H = 96; // the two buttons over the colours
const WHITE = 0xffffff;
export type WardrobeMode = 'clothes' | 'face' | 'all';
// What she did before Sminkbordet or a trip to Butiken, so Före and Ångra still know when she comes back.
export interface WardrobeVisit {
  start: Gymnast;
  past: Gymnast[];
  future?: Gymnast[];
  chosen?: [string, number][]; // the colours she gave things
}
export interface WardrobeData {
  gymnastId?: string;
  occasion?: string;
  mode?: WardrobeMode;
  visit?: WardrobeVisit;
  tab?: string;
  wear?: string; // just bought or unpacked: comes on at once, and back leads to where she got it
}

const FACE_TABS = new Set(['Ögon', 'Bryn', 'Mun', 'Frisyr', 'Smink']);
const snapshot = (g: Gymnast): Gymnast => JSON.parse(JSON.stringify(g));

export class WardrobeScene extends BaseScene {
  private gymnast!: Gymnast;
  private startLook!: Gymnast;
  private view!: GymnastView;
  private panel?: Phaser.GameObjects.Container;
  private past: Gymnast[] = [];
  private future: Gymnast[] = [];
  private mode: WardrobeMode = 'clothes';
  private occasion = DEFAULT_OCCASION;
  private tab = '';
  private focusLayer = '';
  private palette = false;
  // Colours she gave things on this visit (and has on), so a thing keeps its colour when it comes back.
  private readonly chosen = new Map<string, number>();
  private comparing = false;
  // Slingor: which style the strands are found in, the colour in her hand (undefined = back to her own).
  private strands = false;
  private finder?: { style: string; find: StrandFinder };
  private brush?: number = 0xff69ad;
  private held?: { finger: number; n?: number; picture?: Phaser.GameObjects.Image };
  // How close to her hair, and what is in the middle of the picture then, on the master.
  private near = { scale: 1, x: MASTER_W / 2, y: STRANDS.middle };
  private spot = LOCKS; // the last strand she touched: Zooma goes there
  private moved = false; // she has found out that the picture moves
  private readonly fingers = new Map<number, Phaser.Input.Pointer>(); // on her hair
  private grip?: { scale: number; far: number; x: number; y: number }; // where they took hold
  private glints: Phaser.GameObjects.Image[] = [];
  private sign?: IconText;
  private shadows: Phaser.GameObjects.Image[] = [];
  private before?: Phaser.GameObjects.RenderTexture;
  private beforeView?: GymnastView;
  private list?: ScrollList;
  private side?: ScrollList;
  private zoom = false;
  private wasBare = false;
  private get bare(): boolean {
    return this.mode === 'face' && (this.zoom || this.comparing || this.tab === 'Frisyr');
  }
  private room: { img: Phaser.GameObjects.Image; x: number; y: number; sx: number; sy: number }[] =
    [];
  private items: AssetEntry[] = [];
  constructor() {
    super('Wardrobe');
  }
  create(data: WardrobeData) {
    const room = backdrop(this, 'bg_dressing_room');
    if (!room) this.cameras.main.setBackgroundColor(paint(theme.blush));
    this.room = this.children.list
      .filter((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image)
      .map((img) => ({ img, x: img.x, y: img.y, sx: img.scaleX, sy: img.scaleY }));
    this.gymnast =
      SaveService.get().gymnasts.find((g) => g.id === data.gymnastId) ??
      SaveService.activeGymnast();
    this.occasion = OCCASIONS.find((o) => o.id === data.occasion)?.id ?? DEFAULT_OCCASION;
    this.registry.set(LOOK, this.occasion);
    this.mode = data.mode ?? 'clothes';
    this.startLook = data.visit?.start ?? snapshot(this.gymnast);
    this.past = data.visit?.past ?? [];
    // The paint from Sminkbordet is one step back.
    const last = this.past.at(-1);
    if (last && this.seen(last) === this.seen(this.gymnast)) this.past.pop();
    this.future = data.visit?.future ?? [];
    if (!this.origin) this.leadBack('Wardrobe', 'AvatarEditor');
    this.items = wardrobeItems(this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest).filter(
      (i) =>
        this.textures.exists(thumbId(i.id)) && !isLockedClothing(i.id, SaveService.get().owned),
    );
    // What she just got lies first, also after she has tried it on.
    this.items = News.first(this.items, (i) => i.id);
    this.panel = undefined;
    this.list = undefined;
    this.side = undefined;
    this.before = undefined;
    this.beforeView = undefined;
    this.palette = false;
    this.comparing = false;
    this.strands = false;
    this.finder = undefined;
    this.held = undefined;
    this.fingers.clear();
    this.grip = undefined;
    this.glints = [];
    this.chosen.clear();
    for (const [item, tint] of data.visit?.chosen ?? []) this.chosen.set(item, tint);
    this.remember();
    const start = this.tabs().find((t) => t.label === data.tab) ?? this.tabs()[0];
    const bought = this.items.find((i) => i.id === data.wear);
    this.tab =
      this.tabs().find((t) => bought && t.categories.includes(bought.category))?.label ??
      start?.label ??
      '';
    // Starts on the whole of her; Zooma shows the feet.
    this.zoom = this.mode === 'face';
    if (!room) this.add.ellipse(442, 489, 560, 724, 0xfffbfd);
    this.shadows = [groundShadow(this, 0, 0, 100), groundShadow(this, 0, 0, 100)];
    this.view = new GymnastView(this, FIGURE_X, 394, 640, this.shown(this.gymnast), this.occasion);
    const clip = this.make.graphics({}, false);
    clip.fillStyle(0xffffff).fillRect(0, -BLEED, GAME_WIDTH, 703 + BLEED);
    const mask = clip.createGeometryMask();
    for (const o of [this.view, ...this.shadows]) o.setMask(mask);
    this.events.once('shutdown', () => clip.destroy());
    this.wasBare = this.bare;
    this.snapBefore();
    this.renderPanel();
    // New things show: a jacket over a new top comes off, and Ångra brings it back.
    if (bought) {
      News.seen(bought.id);
      this.save((g) => {
        const layer = layerOfCategory(bought.category);
        if (!layer) return;
        this.focusLayer = layer;
        const target = lookTarget(g, this.occasion, layer);
        const worn = target[layer]?.item === bought.id ? target[layer].tint : undefined;
        tryOn(target, bought, worn ?? this.chosen.get(bought.id));
      });
    }
    // Whose look this is, in one pill: a second one would lie over her head.
    const look = OCCASIONS.find((o) => o.id === this.occasion)?.name ?? '';
    const about = this.mode === 'face' ? 'Ansikte' : look;
    this.sign = this.addTitle(`${this.gymnast.name}  ·  ${about}`, 330, 300);
    // A long name stays readable: then it stands alone.
    if (this.sign.shrunk < 0.5) {
      this.sign.destroy();
      this.sign = this.addTitle(this.gymnast.name, 330, 300);
    }
    this.placeTitle();
    this.addBackButton();
    onResize(this, () => this.renderPanel());
    // A second finger anywhere, also on the list: she is not colouring.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.held && p.id !== this.held.finger) this.dropStrand();
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (this.grip) this.slide();
      else this.hold(p);
    });
    const drop = (p: Phaser.Input.Pointer) => {
      if (p.id === this.held?.finger) this.dropStrand(p.wasCanceled ? undefined : p);
      if (!this.fingers.delete(p.id)) return;
      if (this.fingers.size) return this.takeHold();
      this.grip = undefined;
      // Nearly all of her hair is all of it.
      const { scale } = this.near;
      if (!this.strands || scale === 1 || scale > CLOSER.least) return;
      this.closer(1, MASTER_W / 2, STRANDS.middle);
      this.renderPanel();
    };
    this.input.on('pointerup', drop).on('pointerupoutside', drop);
  }
  private tabs() {
    return CATEGORY_TABS.filter(
      (t) =>
        (this.mode === 'all' || (this.mode === 'face') === FACE_TABS.has(t.label)) &&
        this.items.some((i) => t.categories.includes(i.category)),
    );
  }
  private currentTab() {
    return this.tabs().find((t) => t.label === this.tab);
  }
  // Close to her clothes the pill would lie over her eyes.
  private placeTitle() {
    this.sign?.setVisible(this.mode === 'face' || !this.zoom || this.comparing);
    if (this.strands && !this.comparing && this.near.scale > 1) this.sign?.setVisible(false);
  }
  private look() {
    return outfitFor(this.gymnast, this.occasion);
  }
  // What she has on keeps its colour when it comes back.
  private remember() {
    for (const { item, tint } of Object.values(this.look()))
      if (tint === undefined) this.chosen.delete(item);
      else this.chosen.set(item, tint);
  }
  // Everything on her, to compare two moments.
  private seen(g: Gymnast) {
    return JSON.stringify(Object.entries(outfitFor(g, this.occasion)).sort());
  }
  // What she looked like when Garderob opened, in small. A tap shows both beside each other.
  private snapBefore() {
    const [w, h] = BEFORE;
    const face = this.mode === 'face';
    const height = face ? 420 : h + 14;
    const y = face ? h / 2 - ((HEAD_CENTRE_Y - 20) / MASTER_H - 0.5) * height : h / 2 + 2;
    this.before?.destroy();
    const picture = this.add.renderTexture(RIGHT_X, 226, w, h).setDepth(1);
    this.before = picture;
    // What she has taken off since then may need to be fetched again.
    ensureArt(this, gymnastArt(this.startLook, this.occasion), () => {
      if (picture !== this.before) return;
      const small = new GymnastView(
        this,
        w / 2,
        y,
        height,
        this.shown(this.startLook, face),
        this.occasion,
      );
      picture.draw(small);
      small.destroy();
    });
  }
  private placeViews(factor: number, y: number) {
    this.beforeView?.destroy();
    this.beforeView = undefined;
    this.placeTitle();
    // Under her feet, however close we are.
    const shadow = (i: number, x: number, middle: number, scale: number) => {
      const w = 250 * Math.min(scale, 1.3);
      this.shadows[i]
        .setDisplaySize(w, w * 0.22)
        .setPosition(x, middle + 640 * FEET * scale)
        .setVisible(middle + 640 * FEET * scale < LIST_TOP);
    };
    this.shadows[1].setVisible(false);
    this.placeRoom(this.comparing ? 0 : y + 640 * FEET * factor);
    if (!this.comparing) {
      const aside = ((this.near.x - MASTER_W / 2) * 640 * factor) / MASTER_H;
      const x = this.strands ? STRANDS.x - aside : FIGURE_X;
      this.view.setPosition(x, y).setScale(factor);
      shadow(0, x, y, factor);
      return;
    }
    const face = this.mode === 'face';
    const scale = face ? 1.7 : 0.7; // rabbit ears clear the buttons above
    const at = face ? 430 - (((HEAD_CENTRE_Y + 30 - MASTER_H / 2) * 640) / MASTER_H) * scale : 468;
    const [before, now] = PAIR_X;
    this.beforeView = new GymnastView(
      this,
      before,
      at,
      640,
      this.shown(this.startLook),
      this.occasion,
    )
      .setScale(scale)
      .setMask(this.view.mask as Phaser.Display.Masks.GeometryMask);
    this.view.setPosition(now, at).setScale(scale);
    shadow(0, before, at, scale);
    shadow(1, now, at, scale);
  }
  // The room comes closer with her when her feet are in the picture, so she stands on the floor.
  private placeRoom(feet: number) {
    const near = feet > 0 && feet < 560;
    const k = near ? 1.4 : 1;
    const by = near ? feet - (407 + 640 * FEET * 0.94) * k : 0;
    for (const { img, x, y, sx, sy } of this.room)
      img.setPosition(FIGURE_X * (1 - k) + x * k, y * k + by).setScale(sx * k, sy * k);
  }
  private renderPanel() {
    if (this.bare !== this.wasBare) this.view.refresh(this.shown(this.gymnast), this.occasion);
    this.wasBare = this.bare;
    this.panel?.destroy();
    const keep = this.list?.offset ?? 0;
    const sideKeep = this.side?.offset ?? 0;
    this.list?.destroy();
    this.side?.destroy();
    const ui = this.add.container(0, 0);
    this.panel = ui;
    const button = (
      y: number,
      label: string,
      action: () => void,
      options: ButtonOptions = {},
      x = RIGHT_X,
    ) => {
      const b = createButton(this, x, y, label, action, {
        width: RIGHT_W,
        size: 'tab',
        tone: 'light',
        ...options,
      });
      ui.add(b);
      return b;
    };
    const tab = this.currentTab();
    const cat = tab?.categories[0] ?? '';
    if (!tab?.categories.some((c) => layerOfCategory(c) === this.focusLayer))
      this.focusLayer = layerOfCategory(cat) ?? cat;
    // In a tab with several layers the colours are for the one she wears.
    const layers = (tab?.categories ?? []).map((c) => layerOfCategory(c) ?? c);
    const dyed = (l: string) => this.items.find((i) => i.id === this.look()[l]?.item)?.tintable;
    if (!dyed(this.focusLayer))
      this.focusLayer =
        layers.find(dyed) ??
        [this.focusLayer, ...layers].find((l) => this.look()[l]) ??
        this.focusLayer;
    const hair = this.focusLayer === HAIR_LAYER;
    // A gymnast who never chose a hairstyle has the one painted on the master.
    const worn = this.look()[this.focusLayer] ?? (hair ? { item: HAIR_DEFAULT } : undefined);
    const options = this.items.filter((i) => tab?.categories.includes(i.category));
    const tintable = options.find((i) => i.id === worn?.item)?.tintable;
    const colour =
      worn && (hair ? (worn.tint ?? HAIR_DEFAULT_TINT) : (colourOf(worn.item, worn.tint) ?? WHITE));
    // Both hands in the picture, and her neck too when she wears something there.
    const wrists = cat === 'accessories' && !!this.look().acc_wrist;
    const both = wrists && !!this.look().acc_neck;
    const factor = this.zoom
      ? this.mode === 'face' && !hair
        ? 3.4
        : hair
          ? 2
          : wrists
            ? 1.5
            : 2.45
      : 0.94;
    const focus = hair
      ? 330
      : cat === 'shoes' || cat === 'socks'
        ? 1380
        : cat === 'bottoms'
          ? 983
          : wrists
            ? both
              ? 620
              : 760
            : cat === 'accessories'
              ? 395
              : cat === 'acc_bag'
                ? 718
                : this.mode === 'face' || cat === 'acc_head' || cat === 'acc_face'
                  ? HEAD_CENTRE_Y
                  : 603;
    // The whole figure stands clear of the title, high hair and hats too.
    const middle = this.mode === 'face' && !hair ? 408 : 391;
    if (this.strands && !this.comparing) this.placeHair();
    else
      this.placeViews(
        factor,
        this.zoom ? middle - (((focus - MASTER_H / 2) * 640) / MASTER_H) * factor : 407,
      );
    const changed = this.seen(this.gymnast) !== this.seen(this.startLook);
    // On the card that renderPanel draws again each time.
    this.before?.setVisible(changed && !this.comparing).setDepth(1);
    if (this.comparing) {
      const keep = () => this.compare(false);
      const putBack = () => this.putBack();
      // The button and the girl under it do the same: she taps the one she wants.
      const [before, now] = PAIR_X;
      const top = PAIR_Y + theme.touch / 2;
      for (const [x, label, run] of [
        [before, 'Före', putBack],
        [now, 'Nu', keep],
      ] as const) {
        const girl = this.add
          .zone(x, (top + LIST_TOP) / 2, now - before - 8, LIST_TOP - top)
          .setInteractive({ useHandCursor: true });
        ui.add(onTap(girl, run));
        button(PAIR_Y, label, run, { size: 'normal', tone: run === keep ? 'main' : 'light' }, x);
      }
    } else {
      button(
        75,
        (this.strands ? this.near.scale > 1 : this.zoom) ? 'Hela' : 'Zooma',
        () => {
          if (this.strands)
            this.closer(this.near.scale > 1 ? 1 : CLOSER.button, this.spot.x, this.spot.y);
          else this.zoom = !this.zoom;
          this.renderPanel();
        },
        { size: 'normal' },
      );
      if (changed) {
        const h = BEFORE[1];
        const hit = this.add
          .zone(RIGHT_X, 238, RIGHT_W, h + 44)
          .setInteractive({ useHandCursor: true });
        ui.add([
          tileShape(this, RIGHT_X, 238, RIGHT_W, h + 44, { shadow: true }),
          onTap(hit, () => this.compare(true)),
          panelText(this, RIGHT_X, 226 + h / 2 + 14, 'Före', 24),
        ]);
      }
      if (this.past.length) button(405, 'Ångra', () => this.restore(this.past, this.future));
      if (this.future.length) button(521, 'Gör om', () => this.restore(this.future, this.past));
      if (tintable) {
        const toggle = button(
          637,
          this.palette ? 'Klar' : 'Färg',
          () => {
            this.palette = !this.palette;
            this.strands = false;
            this.list!.offset = 0;
            this.renderPanel();
          },
          { tone: this.palette ? 'main' : 'light' },
        );
        if (!this.palette) {
          const word = toggle.getAt<Phaser.GameObjects.Text>(1).setX(28);
          const dot = this.add.circle(-36, word.y, 22, colour);
          toggle.add(dot.setStrokeStyle(4, paint(theme.plum)));
        }
      }
    }
    // The choices, to the right of the kinds. Reaches past the design bottom (config BLEED).
    const bottom = GAME_HEIGHT + view.bleed;
    const sheet = this.add.graphics();
    sheet
      .fillStyle(paint(theme.lavender))
      .fillRoundedRect(SIDE_W + 4, LIST_TOP, 720, 600 + BLEED, theme.panelRadius);
    ui.addAt(sheet, 0);
    const top = this.palette && hair && tintable ? this.hairButtons(ui) : LIST_TOP + 8;
    this.list = new ScrollList(this, top, bottom, GAME_WIDTH - 8, SIDE_W, GAME_WIDTH);
    const cell = (i: number, cols: number, w: number, h = w) => ({
      x: (SIDE_W + GAME_WIDTH) / 2 + ((i % cols) - (cols - 1) / 2) * w,
      y: 10 + h * (Math.floor(i / cols) + 0.5),
    });
    if (this.strands) this.strandColours(cell);
    else if (this.palette && tintable) {
      const palette = paletteFor(this.focusLayer);
      // A colour from the start of the game may lie between two dots: the closest one is hers.
      const nearest = nearestColour(palette, colour);
      // With two things on, she picks here which one the colours are for.
      const worn = options.filter(
        (i) => i.tintable && layers.some((l) => this.look()[l]?.item === i.id),
      );
      const top = worn.length > 1 ? CLOTHES.h : 0;
      if (top)
        worn.forEach((item, i) => {
          const layer = layerOfCategory(item.category) ?? '';
          const c = this.add.container(cell(i, worn.length, CLOTHES.w).x, 10 + top / 2 - 6);
          const on = layer === this.focusLayer;
          c.add([
            tileShape(this, 0, 0, 150, 150, { selected: on }),
            tileShape(this, 0, 0, 134, 134, { radius: 20, fill: PICTURE_BG }),
            ...this.itemPicture(item, 120, 120),
          ]);
          c.setSize(150, 150).setInteractive({ useHandCursor: true });
          onTap(c, () => {
            this.focusLayer = layer;
            this.renderPanel();
          });
          this.list!.content.add(c);
        });
      palette.forEach((c, i) => {
        const { x, y: row } = cell(i, 5, theme.touch);
        const y = top + row;
        const dot = this.add.circle(x, y, 38, c).setStrokeStyle(4, 0xffffff);
        if (nearest === c) this.list!.content.add(this.add.circle(x, y, 47, paint(theme.accent)));
        const hit = this.add.zone(x, y, theme.touch, theme.touch).setInteractive();
        this.list!.content.add([dot, onTap(hit, () => this.setTint(this.focusLayer, c))]);
      });
      this.list.setContentHeight(30 + top + Math.ceil(palette.length / 5) * theme.touch);
    } else {
      const list = hair ? options : [null, ...options];
      const size = tab?.near ? NEAR : hair ? HEADS : CLOTHES;
      const at = (i: number) => cell(i, size.cols, size.w + TILE_GAP, size.h + TILE_GAP);
      list.forEach((item, i) => {
        const on = (l: string) => this.look()[l]?.item;
        const selected = item
          ? layers.some((l) => on(l) === item.id) || item.id === worn?.item
          : !layers.some(on);
        this.list!.content.add(this.tile(at(i), size, item, selected));
      });
      const more = this.isMoreInShop(tab?.categories ?? []);
      if (more) this.list.content.add(this.shopTile(at(list.length), size));
      const rows = Math.ceil((list.length + Number(more)) / size.cols);
      this.list.setContentHeight(30 + rows * (size.h + TILE_GAP));
    }
    this.list.offset = keep;
    this.renderSide(bottom, sideKeep);
  }
  // The kinds of things, down the left side: a picture and its word.
  private renderSide(bottom: number, keep: number) {
    const tabs = this.tabs();
    const all = wardrobeItems(this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest);
    const room = bottom - SIDE_TOP - 8;
    const row = Phaser.Math.Clamp(room / tabs.length, theme.touch, 124);
    const side = new ScrollList(this, SIDE_TOP, bottom, SIDE_W - 6, 0, SIDE_W);
    this.side = side;
    tabs.forEach((t, i) => {
      const selected = t.label === this.tab;
      const c = this.add.container(SIDE_W / 2, row * (i + 0.5));
      c.add(tileShape(this, 0, 0, SIDE_W - 16, row - 8, { selected, radius: 24, shadow: true }));
      const first =
        all.find((x) => x.id === t.picture && this.textures.exists(thumbId(x.id))) ??
        this.items.find((x) => t.categories.includes(x.category));
      const size = row - 48;
      const pic = this.add.container(0, -14);
      const paint = this.items.filter((x) => ['blush_heart', 'lips_gloss'].includes(x.id));
      const face = t.region ?? (t.label === 'Smink' ? FACE_REGION : undefined);
      const own = face ?? (t.label === 'Frisyr' ? HAIR_REGION : undefined);
      if (own) {
        const s = Math.min(size / own.h, 124 / own.w);
        const [w, h] = [own.w * s, own.h * s];
        pic.add([
          tileShape(this, 0, 0, w, h, { radius: 16, fill: PICTURE_BG }),
          ...this.head(t.label === 'Smink' ? paint : [], own, s),
          roundedFrame(this, 0, 0, w, h, 16),
        ]);
      } else if (first) pic.add(this.itemPicture(first, size, 116));
      c.add([pic, panelText(this, 0, row / 2 - 24, t.label, 23)]);
      if (this.items.some((x) => t.categories.includes(x.category) && News.has(x.id)))
        c.add(newDot(this, SIDE_W / 2 - 20, 16 - row / 2));
      c.setSize(SIDE_W, row).setInteractive({ useHandCursor: true });
      onTap(c, () => {
        if (t.label === 'Smink') return this.makeup();
        if (selected && !this.palette) return;
        this.tab = t.label;
        this.palette = false;
        this.strands = false;
        this.comparing = false;
        this.list!.offset = 0;
        this.zoom = this.mode === 'face' || ['shoes', 'socks'].includes(t.categories[0]);
        this.renderPanel();
      });
      side.content.add(c);
    });
    side.setContentHeight(row * tabs.length + 8);
    side.offset = keep;
  }
  // Hela shows all of her, with hat and glasses: they are only put aside, close to the face.
  private shown(g: Gymnast, bare = this.bare): Gymnast {
    return bare ? bareHead(g, this.occasion) : g;
  }
  // The arrow leaves the colours first, or the two girls, with the new look on.
  goBack(): boolean {
    if ((!this.comparing && !this.palette) || panelCount(this)) return super.goBack();
    if (this.palette) {
      this.palette = false;
      this.strands = false;
      this.list!.offset = 0;
      this.renderPanel();
    } else this.compare(false);
    return true;
  }
  private compare(on: boolean) {
    this.comparing = on;
    this.waitSign?.setVisible(!on); // it would lie over her feet
    this.renderPanel();
  }
  // The old look on again, as a copy: what she changes after that does not reach Före.
  private putBack() {
    const { outfit, looks, strands } = snapshot(this.startLook);
    this.save((g) => {
      g.strands = strands;
      g.outfit = outfit;
      g.looks = looks;
    });
  }
  private isMoreInShop(categories: string[]) {
    const { owned } = SaveService.get();
    return shopItems(this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest).some(
      (i) => categories.includes(i.category ?? '') && !owned.includes(i.id),
    );
  }
  // To Butiken for more of this kind. Everything here is as she left it when she comes back.
  private toShop() {
    const closet: WardrobeData = {
      gymnastId: this.gymnast.id,
      occasion: this.occasion,
      mode: this.mode,
      tab: this.tab,
      visit: {
        start: this.startLook,
        past: this.past,
        future: this.future,
        chosen: [...this.chosen],
      },
    };
    const trip: ShopTrip = {
      gymnastId: this.gymnast.id,
      occasion: this.occasion,
      categories: this.currentTab()?.categories ?? [],
      closet,
    };
    this.visit('Shop', trip);
  }
  private makeup() {
    this.scene.start('Makeup', {
      gymnastId: this.gymnast.id,
      occasion: this.occasion,
      tab: this.tab,
      visit: {
        start: this.startLook,
        past: [...this.past, snapshot(this.gymnast)],
        chosen: [...this.chosen],
      },
    });
  }
  private restore(from: Gymnast[], to: Gymnast[]) {
    const prior = from.pop();
    if (!prior) return;
    to.push(snapshot(this.gymnast));
    SaveService.update(() => {
      this.gymnast.outfit = prior.outfit;
      this.gymnast.looks = prior.looks;
      this.gymnast.strands = prior.strands;
    });
    if (!this.strands) this.palette = false;
    this.changed();
  }
  private save(change: (g: Gymnast) => void) {
    const before = snapshot(this.gymnast);
    const seen = JSON.stringify(this.look());
    SaveService.update(() => change(this.gymnast));
    if (JSON.stringify(this.look()) === seen) return; // nothing to undo
    this.past.push(before);
    if (this.past.length > 60) this.past.shift();
    this.future = [];
    this.changed();
  }
  private waiting?: Phaser.Time.TimerEvent;
  private waitSign?: Phaser.GameObjects.Container;
  private changes = 0;
  private changed() {
    this.comparing = false;
    if (this.strands && this.finder?.style !== this.style) this.palette = this.strands = false;
    this.remember();
    this.view.refresh(this.shown(this.gymnast), this.occasion);
    this.renderPanel();
    // The small heads down the side show what she wears now, as soon as it is here.
    const now = gymnastArt(this.gymnast, this.occasion);
    const change = ++this.changes;
    if (now.some((id) => !this.textures.exists(id))) {
      this.wait(true);
      ensureArt(this, now, () => {
        if (change !== this.changes) return; // she wears something else by now
        this.wait(false);
        this.renderPanel();
        if (now.some((id) => !this.textures.exists(id)))
          toast(this, 'Inget internet just nu.\nDet syns när nätet är tillbaka.', LEGS_Y);
      });
    } else this.wait(false);
    // Some of what she tried stays in memory for a quick way back, the rest is let go.
    const worn = [this.gymnast, this.startLook].flatMap((g) => [
      ...gymnastArt(g, this.occasion),
      ...allStrands(g),
    ]);
    if (this.strands) worn.push(...this.strandsNeed);
    letGoOfLayers(this, worn, 8);
  }
  // A sign by her while something she put on is still on its way (a slow network).
  private wait(on: boolean) {
    this.waiting?.remove();
    this.waitSign?.destroy();
    this.waiting = this.waitSign = undefined;
    if (!on) return;
    this.waiting = this.time.delayedCall(400, () => {
      this.waitSign = this.addPill('Laddar…', FIGURE_X, 640, 260, 32).setVisible(!this.comparing);
    });
  }
  // A thing as a picture around (0, 0). Parts of the face and hair are drawn on her own head.
  private itemPicture(item: AssetEntry, h: number, w = h): Phaser.GameObjects.GameObject[] {
    const face = FACE_CATEGORIES.has(item.category);
    const hair = item.category === HAIR_LAYER;
    if (!face && !hair) return [clothesPicture(this, item.id, w, h, 0, 0, this.colour(item))];
    const r = face ? (this.currentTab()?.near ?? FACE_REGION) : HAIR_REGION;
    const s = Math.min(w / r.w, h / r.h);
    return this.head([item], r, s);
  }
  // Her own head in `r` (master pixels) with these parts on it, or as it is.
  private head(items: AssetEntry[], r: typeof FACE_REGION, s: number, without = '') {
    const parts = headLook(this.gymnast, this.occasion);
    delete parts[without];
    const look = {
      ...parts,
      ...Object.fromEntries(
        items.map((i) => [
          layerOfCategory(i.category) ?? '',
          { item: i.id, tint: this.colour(i), strands: this.gymnast.strands?.[i.id] },
        ]),
      ),
    };
    const own = new Set(items.flatMap((i) => itemArt(i.id)));
    const t = items[0]?.category === HAIR_LAYER ? HAIR_REGION : FACE_REGION; // what a small picture shows
    const here = (id: string) => this.textures.exists(id);
    // The part itself comes from its small picture, which shows just this piece of her head.
    return drawnLayers(look, (id) => here(id) || (own.has(id) && here(thumbId(id)))).flatMap(
      (d) => {
        const small = own.has(d.key) && here(thumbId(d.key));
        if (!small && !here(d.key)) return [];
        const strands = small
          ? this.smallStrands(d, t)
          : strandsTexture(this, d.key, d.strands, d.tint);
        const img = small
          ? this.add
              .image(
                (t.x - r.x - r.w / 2) * s,
                (t.y - r.y - r.h / 2) * s,
                strands ?? thumbId(d.key),
              )
              .setOrigin(0)
              .setDisplaySize(t.w * s, t.h * s)
          : this.add
              .image(-(r.x + r.w / 2) * s, -(r.y + r.h / 2) * s, strands ?? d.key)
              .setOrigin(0)
              .setScale(s);
        const k = small ? img.width / t.w : 1;
        const [x, y] = small ? [r.x - t.x, r.y - t.y] : [r.x, r.y];
        img.setCrop(x * k, y * k, r.w * k, r.h * k);
        if (d.tint !== undefined && !strands) wornTint(img, d.tint);
        return [img.setAlpha(d.amount ?? 1)];
      },
    );
  }
  // A small picture of a layer of her hair, which shows `of`, with her strands in it.
  private smallStrands(d: DrawnLayer, of: typeof FACE_REGION): string | undefined {
    if (!d.strands) return undefined;
    const key = `${thumbId(d.key)}@strands-${JSON.stringify([d.tint, d.strands])}`;
    if (this.textures.exists(key)) return key;
    const source = this.textures.get(thumbId(d.key)).getSourceImage() as HTMLImageElement;
    const picture = strandsPicture(this, d.key, d.strands, d.tint, source, of);
    if (picture) this.textures.addCanvas(key, picture);
    return picture && key;
  }
  // The colour she gave a thing last, else the one it comes in. Hair keeps her hair colour.
  private colour(item: AssetEntry): number | undefined {
    if (!item.tintable) return undefined;
    if (item.category === HAIR_LAYER) return this.look()[HAIR_LAYER]?.tint ?? HAIR_DEFAULT_TINT;
    if (FACE_CATEGORIES.has(item.category)) return DEFAULT_TINT;
    return colourOf(item.id, this.chosen.get(item.id));
  }
  private tile(
    { x, y }: { x: number; y: number },
    { w, h }: Tiles,
    item: AssetEntry | null,
    selected: boolean,
  ) {
    const c = this.add.container(x, y);
    c.add([
      tileShape(this, 0, 0, w, h, { selected }),
      tileShape(this, 0, 0, w - 16, h - 16, { radius: 20, fill: PICTURE_BG }),
    ]);
    const near = this.currentTab()?.near;
    const whole = near ?? item?.category === HAIR_LAYER;
    // Her own eyes, brows or mouth, instead of a cross that says 'no eyes'.
    if (!item && near)
      c.add(this.head([], near, Math.min((w - 18) / near.w, (h - 18) / near.h), this.focusLayer));
    else if (item) c.add(this.itemPicture(item, h - (whole ? 18 : 30), w - (whole ? 18 : 30)));
    else c.add(cross(this, 18, theme.secondaryKey));
    if (whole) {
      c.add(roundedFrame(this, 0, 0, w - 18, h - 18, 20));
      // The frame's corners lie over the ring of a chosen tile.
      if (selected) c.add(tileRing(this, 0, 0, w, h));
    }
    if (item && News.has(item.id))
      c.add(ribbon(this, -2 - w / 2, 12 - h / 2, 'NY!', 0).setScale(0.85));
    c.setSize(w, h).setInteractive({ useHandCursor: true });
    onTap(c, () => this.wear(item));
    return c;
  }
  // Last in the list: more of this kind to buy.
  private shopTile({ x, y }: { x: number; y: number }, { w, h }: Tiles) {
    const c = this.add.container(x, y, [
      tileShape(this, 0, 0, w, h),
      iconOrEmoji(this, 0, -18, 'icon_menu_shop', '🛍️', h * 0.6),
      panelText(this, 0, h / 2 - 28, 'Butik', theme.type.tab),
    ]);
    c.setSize(w, h).setInteractive({ useHandCursor: true });
    return onTap(c, () => this.toShop());
  }

  private wear(item: AssetEntry | null): void {
    const tab = this.currentTab();
    if (!tab) return;
    if (item) News.seen(item.id);
    const layers = tab.categories.map((c) => layerOfCategory(c) ?? c);
    const multi = layers.length > 1;
    const dressed = () => /^dress_/.test(this.look().onepiece?.item ?? '');
    const dress = dressed();
    this.save((g) => {
      if (!item) {
        for (const l of layers) delete lookTarget(g, this.occasion, l)[l];
        return;
      }
      const layer = layerOfCategory(item.category);
      if (!layer) return;
      this.focusLayer = layer;
      const target = lookTarget(g, this.occasion, layer);
      // In a tab with several layers (Smink), tapping a worn item takes it off again.
      if (multi && target[layer]?.item === item.id) {
        delete target[layer];
        return;
      }
      if (target[layer]?.item === item.id) return;
      if (layer === HAIR_LAYER) {
        // A new cut keeps her hair colour.
        target[layer] = { item: item.id, tint: target[layer]?.tint ?? HAIR_DEFAULT_TINT };
        return;
      }
      putOn(target, item, this.chosen.get(item.id));
    });
    const under = item && hiddenUnder(this.look(), item.id);
    // A top or a tutu does not go with a dress.
    const off = dress && !dressed() && item && item.category !== 'onepiece';
    // Under the jacket is the new one, not the dress.
    const where = under && (off ? `Den nya är ${under.toLowerCase()}!` : `${under}!`);
    const words = [off && 'Klänningen åkte av!', where].filter((s) => !!s);
    if (words.length) toast(this, words.join('\n'), LEGS_Y);
  }

  private setTint(layer: string, color: number): void {
    this.save((g) => {
      const target = lookTarget(g, this.occasion, layer);
      if (layer === HAIR_LAYER) {
        target[layer] = { item: target[layer]?.item ?? HAIR_DEFAULT, tint: color };
        return;
      }
      const w = target[layer];
      if (!w) return;
      this.chosen.set(w.item, color);
      w.tint = color;
    });
    // Nothing on her changed: where the thing is.
    const under = hiddenUnder(this.look(), this.look()[layer]?.item ?? '');
    if (under) toast(this, `${under}!`, LEGS_Y);
  }

  // --- strands ---------------------------------------------------------------------

  private get style(): string {
    return this.look()[HAIR_LAYER]?.item ?? HAIR_DEFAULT;
  }
  private get strandsNeed(): string[] {
    return [...itemArt(this.style), ...strandArt(this.style, { 1: 0 })];
  }
  // Her whole hair in one colour, or one strand at a time. Returns where the colours begin.
  private hairButtons(ui: Phaser.GameObjects.Container): number {
    const y = LIST_TOP + 8 + HEAD_H / 2 + 4;
    const room = GAME_WIDTH - SIDE_W;
    ['Hela håret', 'Slingor'].forEach((label, i) => {
      const on = this.strands === (i === 1);
      const x = SIDE_W + 4 + room * (0.26 + 0.48 * i);
      const run = () => (on ? undefined : this.showStrands(i === 1));
      ui.add(
        createButton(this, x, y, label, run, {
          width: room * 0.46,
          size: 'tab',
          tone: on ? 'main' : 'light',
        }),
      );
    });
    return LIST_TOP + 8 + HEAD_H;
  }
  private showStrands(on: boolean) {
    this.list!.offset = 0;
    if (!on) {
      this.strands = false;
      this.renderPanel();
      return;
    }
    const style = this.style;
    this.wait(true);
    ensureArt(this, this.strandsNeed, () => {
      this.wait(false);
      if (!this.palette || this.style !== style) return; // she went on to something else
      if (this.strandsNeed.some((id) => !this.textures.exists(id)))
        return toast(this, 'Inget internet just nu.\nProva igen om en stund.', LEGS_Y);
      this.finder = { style, find: new StrandFinder(this, style) };
      this.strands = true;
      this.near = { scale: 1, x: MASTER_W / 2, y: STRANDS.middle };
      this.spot = LOCKS;
      this.renderPanel();
      this.glimmer();
    });
  }
  // Her hair as close as she wants it.
  private placeHair() {
    const scale = STRANDS.scale * this.near.scale;
    const y = STRANDS.y - (((this.near.y - MASTER_H / 2) * 640) / MASTER_H) * scale;
    this.placeViews(scale, y);
  }
  // `scale` times as close, with (x, y) of the master in the middle. All of her hair can come there,
  // more of it the closer she is, and she never gets lost.
  private closer(scale: number, x: number, y: number) {
    const s = Phaser.Math.Clamp(scale, 1, CLOSER.most);
    const free = Math.min(1, (s - 1) * 2);
    const within = (v: number, middle: number, from: number, to: number) =>
      Phaser.Math.Clamp(v, middle + (from - middle) * free, middle + (to - middle) * free);
    this.near = {
      scale: s,
      x: within(x, MASTER_W / 2, HAIR.left, HAIR.right),
      y: within(y, STRANDS.middle, HAIR.top, HAIR.bottom),
    };
    // What lay on her hair stays where it was.
    this.glints.forEach((l) => l.destroy());
    this.glints = [];
  }
  // The middle of her fingers and how far apart they are.
  private between() {
    const all = [...this.fingers.values()];
    const x = all.reduce((sum, p) => sum + p.worldX, 0) / all.length;
    const y = all.reduce((sum, p) => sum + p.worldY, 0) / all.length;
    const far = Math.max(1, ...all.map((p) => 2 * Math.hypot(p.worldX - x, p.worldY - y)));
    return { x, y, far };
  }
  // Her fingers hold on to the spot of her hair under them.
  private takeHold() {
    this.dropStrand();
    const { x, y, far } = this.between();
    const { scale } = this.near;
    const k = (640 / MASTER_H) * STRANDS.scale * scale;
    this.grip = {
      scale,
      far,
      x: this.near.x + (x - STRANDS.x) / k,
      y: this.near.y + (y - STRANDS.y) / k,
    };
  }
  private slide() {
    const { grip } = this;
    if (!grip || !this.strands || this.comparing) return;
    const { x, y, far } = this.between();
    const was = this.near.scale > 1;
    const wide = this.fingers.size > 1 ? far / grip.far : 1;
    const scale = Phaser.Math.Clamp(grip.scale * wide, 1, CLOSER.most);
    const k = (640 / MASTER_H) * STRANDS.scale * scale;
    this.closer(scale, grip.x - (x - STRANDS.x) / k, grip.y - (y - STRANDS.y) / k);
    const learned = !this.moved && was;
    this.moved ||= was;
    if (was === this.near.scale > 1 && !learned) this.placeHair();
    else this.renderPanel(); // the button and the pill change their words
  }
  // The strands light up one after the other: here they are.
  private glimmer() {
    this.finder!.find.numbers.forEach((n, i) => {
      const light = this.strandPicture(n)?.setAlpha(0);
      if (light) {
        this.glints.push(light);
        this.tweens.add({
          targets: light,
          alpha: 0.75,
          duration: 170,
          delay: 250 + i * 90,
          yoyo: true,
          onComplete: () => light.destroy(),
        });
      }
    });
  }
  private lit = 0;
  private strandPicture(n: number): Phaser.GameObjects.Image | undefined {
    const key = `strand/${++this.lit}`;
    const at = this.finder?.find.picture(n, key);
    if (!at) return undefined;
    const { x, y, scale } = this.view;
    const k = (640 / MASTER_H) * scale;
    const image = this.add
      .image(x + (at.x - MASTER_W / 2) * k, y + (at.y - MASTER_H / 2) * k, key)
      .setOrigin(0)
      .setScale(k)
      .setMask(this.view.mask as Phaser.Display.Masks.GeometryMask);
    this.children.moveTo(image, this.children.getIndex(this.view) + 1); // under words and buttons
    return image.once('destroy', () => this.textures.remove(key));
  }
  // The colours for one strand. First her own colour back.
  private strandColours(
    cell: (i: number, cols: number, w: number) => { x: number; y: number },
  ): void {
    const ui = this.panel!;
    const own = this.look()[HAIR_LAYER]?.tint ?? HAIR_DEFAULT_TINT;
    const mine = this.gymnast.strands?.[this.style] ?? {};
    // Not over the two of her, before and now.
    if (!this.comparing) {
      const { left, right, top } = STRANDS;
      const area = this.add
        .zone((left + right) / 2, (top + LIST_TOP) / 2, right - left, LIST_TOP - top)
        .setInteractive();
      area.on('pointerdown', (p: Phaser.Input.Pointer) => {
        // Fingers that went up outside the window are gone.
        for (const [id, f] of this.fingers) if (!f.isDown) this.fingers.delete(id);
        this.fingers.set(p.id, p);
        if (this.fingers.size > 1) return this.takeHold();
        this.grip = undefined;
        this.held = { finger: p.id };
        this.hold(p);
      });
      ui.add(area);
      const close = this.near.scale > 1;
      if (close ? !this.moved : !Object.keys(mine).length)
        ui.add(
          this.addPill(
            close ? 'Dra för att se mer!' : 'Tryck på en slinga!',
            STRANDS.x,
            664,
            370,
            32,
          ),
        );
    }
    const add = (i: number, tint: number, chosen: boolean, colour?: number) => {
      const { x, y } = cell(i, 5, theme.touch);
      if (chosen) this.list!.content.add(this.add.circle(x, y, 47, paint(theme.accent)));
      const dot = this.add.circle(x, y, 38, tint).setStrokeStyle(4, 0xffffff);
      const hit = this.add.zone(x, y, theme.touch, theme.touch).setInteractive();
      this.list!.content.add([
        dot,
        ...(colour === undefined ? [cross(this, 13, theme.white).setPosition(x, y)] : []),
        onTap(hit, () => {
          this.brush = colour;
          this.renderPanel();
        }),
      ]);
    };
    add(0, own, this.brush === undefined);
    // The bright ones first here.
    const colours = [...HAIR_PALETTE.slice(12), ...HAIR_PALETTE.slice(0, 12)];
    colours.forEach((c, i) => add(i + 1, c, this.brush === c, c));
    const rows = Math.ceil((HAIR_PALETTE.length + 1) / 5);
    let height = 30 + rows * theme.touch;
    if (Object.keys(mine).length) {
      const all = () => this.save((g) => delete g.strands?.[this.style]);
      const x = (SIDE_W + GAME_WIDTH) / 2;
      this.list!.content.add(
        createButton(this, x, height + 40, 'Ta bort alla slingor', all, {
          width: 420,
          size: 'tab',
          tone: 'light',
        }),
      );
      height += 110;
    }
    this.list!.setContentHeight(height);
  }
  // The strand under her finger shows its new colour at once; she can slide to the right one.
  private hold(p: Phaser.Input.Pointer) {
    if (p.id !== this.held?.finger) return;
    if (!this.strands || !this.finder || this.comparing) return this.dropStrand();
    // Close up the strands are wide: a finger that goes on moves the picture instead.
    const gone = Math.hypot(p.worldX - p.downX, p.y - p.downY);
    if (this.near.scale > 1 && gone > CLOSER.slide) return this.takeHold();
    const k = (640 / MASTER_H) * this.view.scale;
    const { left, right, top } = STRANDS;
    const inside = p.x > left && p.x < right && p.worldY > top && p.worldY < LIST_TOP;
    const x = (p.x - this.view.x) / k + MASTER_W / 2;
    const y = (p.worldY - this.view.y) / k + MASTER_H / 2;
    const n = inside ? this.finder.find.at(x, y, Math.round(REACH / k)) : undefined;
    if (n === this.held.n) return;
    if (n !== undefined) this.spot = { x, y };
    this.held.picture?.destroy();
    const picture = n === undefined ? undefined : this.strandPicture(n);
    if (picture)
      wornTint(picture, this.colourFor(n!) ?? this.look()[HAIR_LAYER]?.tint ?? HAIR_DEFAULT_TINT);
    this.held = { finger: p.id, n, picture };
  }
  // The same colour once more takes it away.
  private colourFor(n: number): number | undefined {
    const now = this.gymnast.strands?.[this.style]?.[n];
    return now === this.brush ? undefined : this.brush;
  }
  // Lets go of it: with the finger `p` in its new colour, else as it was.
  private dropStrand(p?: Phaser.Input.Pointer) {
    const { n, picture } = this.held ?? {};
    this.held = undefined;
    picture?.destroy();
    if (!p || n === undefined || !this.strands) return;
    const { style } = this;
    const colour = this.colourFor(n);
    this.save((g) => {
      // The hair painted on her becomes one she has chosen.
      g.outfit[HAIR_LAYER] ??= { item: HAIR_DEFAULT, tint: HAIR_DEFAULT_TINT };
      const mine = { ...g.strands?.[style] };
      if (colour === undefined) delete mine[n];
      else mine[n] = colour;
      g.strands = { ...g.strands, [style]: mine };
      if (!Object.keys(mine).length) delete g.strands[style];
    });
    Sound.play(colour === undefined ? 'tap' : 'sparkle');
    if (colour !== undefined) burst(this, p.x, p.worldY, 'star', 3, { rise: 70, size: 34 });
  }
}
