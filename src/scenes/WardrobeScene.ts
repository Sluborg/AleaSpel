import { newDot, ribbon } from '../ui/ribbon';
import { News } from '../services/News';
import { createButton, paint } from '../ui/Button';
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
  FEET,
  paletteFor,
  layerOfCategory,
  wardrobeItems,
} from '../data/wardrobe';
import { HAIR_DEFAULT, HAIR_DEFAULT_TINT, HAIR_LAYER } from '../data/hair';
import { colourOf, nearestColour } from '../data/colours';
import { ensureArt, gymnastArt, letGoOfLayers, thumbId } from '../services/AssetStream';
import { DEFAULT_OCCASION, OCCASIONS, lookTarget, outfitFor } from '../data/occasions';
import { isLockedClothing } from '../data/shop';
import { SaveService, type Gymnast } from '../services/SaveService';

import { putOn } from '../services/Dress';
import { onTap } from '../ui/tap';
import { backdrop, clothesPicture, groundShadow } from '../ui/art';
import { iconText, type IconText } from '../ui/IconText';
import { ScrollList } from '../ui/ScrollList';
import { cross, panelText, PICTURE_BG, roundedFrame, tileRing, tileShape } from '../ui/Panel';
import { GymnastView, MASTER_H } from '../ui/GymnastView';
import { BaseScene } from './BaseScene';

const TILE = 126;
// The kinds of clothes down the left side, the figure and her choices to the right of them.
const SIDE_W = 164;
const SIDE_TOP = 142;
const LIST_TOP = 706;
const FIGURE_X = 402;
const RIGHT_X = 642;
const BEFORE = [114, 150] as const;
const WHITE = 0xffffff;
const INK = theme.plum;
export type WardrobeMode = 'clothes' | 'face' | 'all';
// What she did before Sminkbordet, so Före and the bent arrow still know when she comes back.
export interface WardrobeVisit {
  start: Gymnast;
  past: Gymnast[];
}
interface WardrobeData {
  gymnastId?: string;
  occasion?: string;
  mode?: WardrobeMode;
  visit?: WardrobeVisit;
  wear?: string; // just bought in Butiken: comes on at once, and back leads to Butiken
}

const FACE_TABS = new Set(['Ögon', 'Bryn', 'Mun', 'Hår', 'Smink']);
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
  private sign?: IconText;
  private shadows: Phaser.GameObjects.Image[] = [];
  private before?: Phaser.GameObjects.RenderTexture;
  private beforeView?: GymnastView;
  private list?: ScrollList;
  private side?: ScrollList;
  private zoom = false;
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
    this.mode = data.mode ?? 'clothes';
    this.startLook = data.visit?.start ?? snapshot(this.gymnast);
    this.past = data.visit?.past ?? [];
    // The paint from Sminkbordet is one step back.
    const last = this.past.at(-1);
    const seen = (g: Gymnast) => JSON.stringify(Object.entries(outfitFor(g, this.occasion)).sort());
    if (last && seen(last) === seen(this.gymnast)) this.past.pop();
    this.future = [];
    this.items = wardrobeItems(this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest).filter(
      (i) =>
        this.textures.exists(thumbId(i.id)) && !isLockedClothing(i.id, SaveService.get().owned),
    );
    // What she just got lies first, also after she has tried it on.
    this.items = News.first(this.items, (i) => i.id);
    this.panel = undefined;
    this.list = undefined;
    this.side = undefined;
    this.beforeView = undefined;
    this.palette = false;
    this.comparing = false;
    this.chosen.clear();
    for (const w of Object.values(this.look()))
      if (w.tint !== undefined) this.chosen.set(w.item, w.tint);
    const first = this.tabs()[0];
    const bought = this.items.find((i) => i.id === data.wear);
    this.tab =
      this.tabs().find((t) => bought && t.categories.includes(bought.category))?.label ??
      first?.label ??
      '';
    // Starts on the whole of her; Zooma shows the feet.
    this.zoom = this.mode === 'face';
    if (!room) this.add.ellipse(442, 489, 560, 724, 0xfffbfd);
    this.shadows = [groundShadow(this, 0, 0, 100), groundShadow(this, 0, 0, 100)];
    this.view = new GymnastView(this, FIGURE_X, 394, 640, this.gymnast, this.occasion);
    const clip = this.make.graphics({}, false);
    clip.fillStyle(0xffffff).fillRect(0, -BLEED, GAME_WIDTH, 703 + BLEED);
    const mask = clip.createGeometryMask();
    for (const o of [this.view, ...this.shadows]) o.setMask(mask);
    this.events.once('shutdown', () => clip.destroy());
    this.snapBefore();
    this.renderPanel();
    if (bought && this.look()[layerOfCategory(bought.category) ?? '']?.item !== bought.id)
      this.wear(bought);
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
    this.addBackButton(data.wear ? undefined : 'AvatarEditor');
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
  }
  private look() {
    return outfitFor(this.gymnast, this.occasion);
  }
  // Undo and redo, as bent arrows.
  private historyButton(y: number, dir: -1 | 1, from: Gymnast[], to: Gymnast[]) {
    const b = createButton(this, RIGHT_X, y, '', () => this.restore(from, to), {
      width: theme.touch,
      tone: 'light',
    });
    const g = this.add.graphics();
    g.lineStyle(9, paint(INK))
      .beginPath()
      .arc(0, 6, 20, Math.PI, Math.PI * 2.35)
      .strokePath();
    g.fillStyle(paint(INK)).fillTriangle(-36, 2, -4, 2, -20, 24);
    b.add(g.setScale(-dir, 1));
    return b;
  }
  // What she looked like when Garderob opened, in small. A tap shows both beside each other.
  private snapBefore() {
    const [w, h] = BEFORE;
    const face = this.mode === 'face';
    const height = face ? 420 : h + 14;
    const y = face ? h / 2 - ((HEAD_CENTRE_Y - 20) / MASTER_H - 0.5) * height : h / 2 + 2;
    const picture = this.add.renderTexture(RIGHT_X, 226, w, h).setDepth(1);
    this.before = picture;
    // What she has taken off since then may need to be fetched again.
    ensureArt(this, gymnastArt(this.startLook, this.occasion), () => {
      const small = new GymnastView(this, w / 2, y, height, this.startLook, this.occasion);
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
      this.view.setPosition(FIGURE_X, y).setScale(factor);
      shadow(0, FIGURE_X, y, factor);
      return;
    }
    const face = this.mode === 'face';
    const scale = face ? 1.7 : 0.8;
    const at = face ? 430 - (((HEAD_CENTRE_Y + 30 - MASTER_H / 2) * 640) / MASTER_H) * scale : 442;
    this.beforeView = new GymnastView(this, 303, at, 640, this.startLook, this.occasion)
      .setScale(scale)
      .setMask(this.view.mask as Phaser.Display.Masks.GeometryMask);
    this.view.setPosition(581, at).setScale(scale);
    shadow(0, 303, at, scale);
    shadow(1, 581, at, scale);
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
    this.panel?.destroy();
    const keep = this.list?.offset ?? 0;
    const sideKeep = this.side?.offset ?? 0;
    this.list?.destroy();
    this.side?.destroy();
    const ui = this.add.container(0, 0);
    this.panel = ui;
    const button = (
      x: number,
      y: number,
      width: number,
      label: string,
      action: () => void,
      tone: 'main' | 'light' = 'light',
    ) => {
      const b = createButton(this, x, y, label, action, { width, tone });
      ui.add(b);
      return b;
    };
    const tab = this.currentTab();
    const cat = tab?.categories[0] ?? '';
    if (!tab?.categories.some((c) => layerOfCategory(c) === this.focusLayer))
      this.focusLayer = layerOfCategory(cat) ?? cat;
    // In a tab with several layers the colours are for the one she wears.
    const layers = (tab?.categories ?? []).map((c) => layerOfCategory(c) ?? c);
    if (!this.look()[this.focusLayer])
      this.focusLayer = layers.find((l) => this.look()[l]) ?? this.focusLayer;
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
    this.placeViews(
      factor,
      this.zoom ? middle - (((focus - MASTER_H / 2) * 640) / MASTER_H) * factor : 407,
    );
    // On the card that renderPanel draws again each time.
    this.before?.setVisible(!this.comparing).setDepth(1);
    if (this.comparing) {
      const back = () => this.compare(false);
      button(621, 75, 170, 'Klar', back, 'main');
      const area = this.add.zone(442, 420, 556, 560).setInteractive({ useHandCursor: true });
      ui.add([
        onTap(area, back),
        iconText(this, 303, 176, 'Före', { size: 32, pill: true }),
        iconText(this, 581, 176, 'Nu', { size: 32, pill: true }),
      ]);
    } else {
      button(621, 75, 170, this.zoom ? 'Hela' : 'Zooma', () => {
        this.zoom = !this.zoom;
        this.renderPanel();
      });
      const [w, h] = BEFORE;
      const hit = this.add
        .zone(RIGHT_X, 238, w + 16, h + 44)
        .setInteractive({ useHandCursor: true });
      ui.add([
        tileShape(this, RIGHT_X, 238, w + 16, h + 44, { shadow: true }),
        onTap(hit, () => this.compare(true)),
        panelText(this, RIGHT_X, 226 + h / 2 + 14, 'Före', 24),
      ]);
      if (this.past.length) ui.add(this.historyButton(405, -1, this.past, this.future));
      if (this.future.length) ui.add(this.historyButton(523, 1, this.future, this.past));
      if (tintable) {
        const toggle = button(
          618,
          637,
          184,
          !this.palette ? 'Färg' : hair ? 'Frisyr' : 'Plagg',
          () => {
            this.palette = !this.palette;
            this.list!.offset = 0;
            this.renderPanel();
          },
          this.palette ? 'main' : 'light',
        );
        if (!this.palette) {
          (toggle.getAt(1) as Phaser.GameObjects.Text).setX(24);
          toggle.add(this.add.circle(-51, 0, 23, colour).setStrokeStyle(4, paint(theme.plum)));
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
    this.list = new ScrollList(this, LIST_TOP + 8, bottom, GAME_WIDTH - 8, SIDE_W, GAME_WIDTH);
    const cell = (i: number, cols: number, pitch: number) => ({
      x: (SIDE_W + GAME_WIDTH) / 2 + ((i % cols) - (cols - 1) / 2) * pitch,
      y: 10 + pitch * (Math.floor(i / cols) + 0.5),
    });
    if (this.palette && tintable) {
      const palette = paletteFor(this.focusLayer);
      // A colour from the start of the game may lie between two dots: the closest one is hers.
      const nearest = nearestColour(palette, colour);
      palette.forEach((c, i) => {
        const { x, y } = cell(i, 5, theme.touch);
        const dot = this.add.circle(x, y, 38, c).setStrokeStyle(4, 0xffffff);
        if (nearest === c) this.list!.content.add(this.add.circle(x, y, 47, paint(theme.accent)));
        const hit = this.add.zone(x, y, theme.touch, theme.touch).setInteractive();
        this.list!.content.add([dot, onTap(hit, () => this.setTint(this.focusLayer, c))]);
      });
      this.list.setContentHeight(30 + Math.ceil(palette.length / 5) * theme.touch);
    } else {
      const list = hair ? options : [null, ...options];
      list.forEach((item, i) => {
        const { x, y } = cell(i, 4, TILE + 10);
        const on = (l: string) => this.look()[l]?.item;
        const selected = item
          ? layers.some((l) => on(l) === item.id) || item.id === worn?.item
          : !layers.some(on);
        this.list!.content.add(this.tile(x, y, item, selected));
      });
      this.list.setContentHeight(30 + Math.ceil(list.length / 4) * (TILE + 10));
    }
    this.list.offset = keep;
    this.renderSide(bottom, sideKeep);
  }
  // The kinds of things, down the left side: a picture and its word.
  private renderSide(bottom: number, keep: number) {
    const tabs = this.tabs();
    const room = bottom - SIDE_TOP - 8;
    const row = Phaser.Math.Clamp(room / tabs.length, theme.touch, 124);
    const side = new ScrollList(this, SIDE_TOP, bottom, SIDE_W - 6, 0, SIDE_W);
    this.side = side;
    tabs.forEach((t, i) => {
      const selected = t.label === this.tab;
      const c = this.add.container(SIDE_W / 2, row * (i + 0.5));
      c.add(tileShape(this, 0, 0, SIDE_W - 16, row - 8, { selected, radius: 24, shadow: true }));
      const first =
        this.items.find((x) => x.id === t.picture) ??
        this.items.find((x) => t.categories.includes(x.category));
      const size = row - 48;
      const pic = this.add.container(0, -14);
      const paint = this.items.filter((x) => ['blush_heart', 'lips_gloss'].includes(x.id));
      const face = t.region ?? (t.label === 'Smink' ? FACE_REGION : undefined);
      const own = face ?? (t.label === 'Hår' ? HAIR_REGION : undefined);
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
  private compare(on: boolean) {
    this.comparing = on;
    this.renderPanel();
  }
  private makeup() {
    this.scene.start('Makeup', {
      gymnastId: this.gymnast.id,
      occasion: this.occasion,
      visit: { start: this.startLook, past: [...this.past, snapshot(this.gymnast)] },
    });
  }
  private restore(from: Gymnast[], to: Gymnast[]) {
    const prior = from.pop();
    if (!prior) return;
    to.push(snapshot(this.gymnast));
    SaveService.update(() => {
      this.gymnast.outfit = prior.outfit;
      this.gymnast.looks = prior.looks;
    });
    this.palette = false;
    this.changed();
  }
  private save(change: (g: Gymnast) => void) {
    const before = snapshot(this.gymnast);
    SaveService.update(() => change(this.gymnast));
    if (JSON.stringify(before) === JSON.stringify(this.gymnast)) return;
    this.past.push(before);
    if (this.past.length > 60) this.past.shift();
    this.future = [];
    this.changed();
  }
  private waiting?: Phaser.Time.TimerEvent;
  private waitSign?: Phaser.GameObjects.Container;
  private changed() {
    this.comparing = false;
    this.view.refresh(this.gymnast, this.occasion);
    this.renderPanel();
    // The small heads down the side show what she wears now, as soon as it is here.
    const now = gymnastArt(this.gymnast, this.occasion);
    if (now.some((id) => !this.textures.exists(id))) {
      this.wait(true);
      ensureArt(this, now, () => {
        this.wait(false);
        this.renderPanel();
      });
    } else this.wait(false);
    // Some of what she tried stays in memory for a quick way back, the rest is let go.
    const worn = [this.gymnast, this.startLook].flatMap((g) => gymnastArt(g, this.occasion));
    letGoOfLayers(this, worn, 8);
  }
  // A sign by her while something she put on is still on its way (a slow network).
  private wait(on: boolean) {
    this.waiting?.remove();
    this.waitSign?.destroy();
    this.waiting = this.waitSign = undefined;
    if (!on) return;
    this.waiting = this.time.delayedCall(400, () => {
      this.waitSign = this.addPill('Laddar…', FIGURE_X, 640, 260, 32);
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
    const parts = Object.entries(this.look()).filter(
      ([key]) => key !== without && (FACE_CATEGORIES.has(key) || key === HAIR_LAYER),
    );
    const look = {
      ...Object.fromEntries(parts),
      ...Object.fromEntries(
        items.map((i) => [layerOfCategory(i.category) ?? '', { item: i.id, tint: this.colour(i) }]),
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
        const img = small
          ? this.add
              .image((t.x - r.x - r.w / 2) * s, (t.y - r.y - r.h / 2) * s, thumbId(d.key))
              .setOrigin(0)
              .setDisplaySize(t.w * s, t.h * s)
          : this.add
              .image(-(r.x + r.w / 2) * s, -(r.y + r.h / 2) * s, d.key)
              .setOrigin(0)
              .setCrop(r.x, r.y, r.w, r.h)
              .setScale(s);
        if (small) {
          const k = img.width / t.w;
          img.setCrop((r.x - t.x) * k, (r.y - t.y) * k, r.w * k, r.h * k);
        }
        if (d.tint !== undefined) wornTint(img, d.tint);
        return [img.setAlpha(d.amount ?? 1)];
      },
    );
  }
  // The colour she gave a thing last, else the one it comes in. Hair keeps her hair colour.
  private colour(item: AssetEntry): number | undefined {
    if (!item.tintable) return undefined;
    if (item.category === HAIR_LAYER) return this.look()[HAIR_LAYER]?.tint ?? HAIR_DEFAULT_TINT;
    if (FACE_CATEGORIES.has(item.category)) return DEFAULT_TINT;
    return colourOf(item.id, this.chosen.get(item.id));
  }
  private tile(x: number, y: number, item: AssetEntry | null, selected: boolean) {
    const c = this.add.container(x, y);
    c.add([
      tileShape(this, 0, 0, TILE, TILE, { selected }),
      tileShape(this, 0, 0, TILE - 16, TILE - 16, { radius: 20, fill: PICTURE_BG }),
    ]);
    const whole = item && (FACE_CATEGORIES.has(item.category) || item.category === HAIR_LAYER);
    const near = this.currentTab()?.near ?? FACE_REGION;
    // Her own eyes, brows or mouth, instead of a cross that says 'no eyes'.
    const plain =
      !item && this.currentTab()?.region
        ? this.head([], near, (TILE - 18) / Math.max(near.w, near.h), this.focusLayer)
        : undefined;
    if (item) c.add(this.itemPicture(item, whole ? TILE - 18 : TILE - 30));
    else if (plain) c.add(plain);
    else c.add(cross(this, 18, theme.secondaryKey));
    if (whole || plain) {
      c.add(roundedFrame(this, 0, 0, TILE - 18, TILE - 18, 20));
      // The frame's corners lie over the ring of a chosen tile.
      if (selected) c.add(tileRing(this, 0, 0, TILE, TILE));
    }
    if (item && News.has(item.id))
      c.add(ribbon(this, -2 - TILE / 2, 12 - TILE / 2, 'NY!', 0).setScale(0.85));
    c.setSize(TILE, TILE).setInteractive({ useHandCursor: true });
    onTap(c, () => this.wear(item));
    return c;
  }

  private wear(item: AssetEntry | null): void {
    const tab = this.currentTab();
    if (!tab) return;
    if (item) News.seen(item.id);
    const layers = tab.categories.map((c) => layerOfCategory(c) ?? c);
    const multi = layers.length > 1;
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
  }
}
