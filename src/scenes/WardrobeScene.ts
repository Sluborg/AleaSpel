import { arrowButton, createButton, paint } from '../ui/Button';
import theme from '../ui/theme.json';
import { wornTint } from '../ui/wornTint';
import Phaser from 'phaser';
import { FONT, GAME_HEIGHT, GAME_WIDTH, BLEED, view } from '../config';
import { ASSET_MANIFEST_KEY, type AssetEntry, type AssetManifest } from '../data/assets';
import {
  ANCHORS_KEY,
  CATEGORY_TABS,
  drawnLayers,
  FACE_CATEGORIES,
  FACE_REGION,
  HAIR_REGION,
  HEAD_CENTRE_Y,
  paletteFor,
  layerOfCategory,
  layerRegion,
  wardrobeItems,
  type Anchors,
} from '../data/wardrobe';
import {
  BALD_BASE_ID,
  HAIR_DEFAULT,
  HAIR_DEFAULT_TINT,
  HAIR_LAYER,
  hairBackId,
} from '../data/hair';
import { ensureArt } from '../services/AssetStream';
import { DEFAULT_OCCASION, OCCASIONS, lookTarget, outfitFor } from '../data/occasions';
import { isLockedClothing } from '../data/shop';
import { SaveService, type Gymnast } from '../services/SaveService';

import { putOn } from '../services/Dress';
import { onTap } from '../ui/tap';
import { cross, PICTURE_BG, tileShape } from '../ui/Panel';
import { GymnastView, MASTER_H } from '../ui/GymnastView';
import { pictureBounds } from '../ui/itemBounds';
import { BaseScene } from './BaseScene';

const TILE = 121;
const INK = theme.plum;
export type WardrobeMode = 'clothes' | 'face' | 'all';
const FACE_TABS = new Set(['Ögon', 'Bryn', 'Mun', 'Hår']);
const accessoryNames: Record<string, string> = {
  acc_head: 'Huvud',
  acc_face: 'Glasögon',
  acc_neck: 'Hals',
  acc_wrist: 'Armband',
  acc_bag: 'Väskor',
  accessories: 'Pynt',
};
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
  // Session brush, independent of undo snapshots and each gymnast's saved look.
  private lastTint?: number;
  private shadePage = 0;
  private zoom = false;
  private page = 0;
  private readonly pagesByTab = new Map<string, number>();
  private items: AssetEntry[] = [];
  private hair: 'new' | 'loading' | 'tried' = 'new';
  constructor() {
    super('Wardrobe');
  }
  create(data: { gymnastId?: string; occasion?: string; mode?: WardrobeMode }) {
    this.cameras.main.setBackgroundColor(paint(theme.blush));
    this.gymnast =
      SaveService.get().gymnasts.find((g) => g.id === data.gymnastId) ??
      SaveService.activeGymnast();
    this.occasion = OCCASIONS.find((o) => o.id === data.occasion)?.id ?? DEFAULT_OCCASION;
    this.mode = data.mode ?? 'clothes';
    this.startLook = snapshot(this.gymnast);
    this.past = [];
    this.future = [];
    this.items = wardrobeItems(this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest).filter(
      (i) =>
        (this.textures.exists(i.id) || i.category === HAIR_LAYER) &&
        !isLockedClothing(i.id, SaveService.get().owned),
    );
    this.panel = undefined;
    this.page = 0;
    this.palette = false;
    this.hair = 'new';
    this.pagesByTab.clear();
    const first = this.tabs()[0];
    this.tab = first?.label ?? '';
    // Starts on the whole of her; Zooma shows the feet.
    this.zoom = this.mode === 'face';
    this.add.ellipse(360, 489, 620, 724, 0xfffbfd);
    this.add.ellipse(360, 676, 229, 24, 0xd3a4ca, 0.36);
    this.view = new GymnastView(this, 360, 394, 640, this.gymnast, this.occasion);
    const clip = this.make.graphics({}, false);
    clip.fillStyle(0xffffff).fillRect(0, -BLEED, GAME_WIDTH, 703 + BLEED);
    this.view.setMask(clip.createGeometryMask());
    this.events.once('shutdown', () => clip.destroy());
    this.renderPanel();
    // Whose look this is, in one pill: a second one would lie over her head.
    const look = OCCASIONS.find((o) => o.id === this.occasion)?.name ?? '';
    const about = this.mode === 'face' ? 'Ansikte' : look;
    this.addTitle(`${this.gymnast.name}  ·  ${about}`, 330, 300);
    this.addBackButton('AvatarEditor');
  }
  private tabs() {
    const all = CATEGORY_TABS.flatMap((t) =>
      t.label === 'Pynt'
        ? t.categories.map((c) => ({
            label: accessoryNames[c],
            categories: [c],
          }))
        : [t],
    ).filter((t) => t.categories.some((c) => this.items.some((i) => i.category === c)));
    if (this.mode === 'clothes') {
      const priority = (category: string) =>
        category === 'shoes' ? 0 : category === 'acc_bag' ? 1 : 2;
      all.sort((a, b) => priority(a.categories[0]) - priority(b.categories[0]));
    }
    return all.filter(
      (t) =>
        this.mode === 'all' ||
        (this.mode === 'face') === (FACE_TABS.has(t.label) || t.label === 'Smink'),
    );
  }
  private currentTab() {
    return this.tabs().find((t) => t.label === this.tab);
  }
  private look() {
    return outfitFor(this.gymnast, this.occasion);
  }
  private renderPanel() {
    this.panel?.destroy();
    const ui = this.add.container(0, 0);
    this.panel = ui;
    const box = (x: number, y: number, w: number, h: number, bg: number, r = 26) => {
      const g = this.add.graphics();
      g.fillStyle(bg).fillRoundedRect(x - w / 2, y - h / 2, w, h, r);
      ui.add(g);
      return g;
    };
    const text = (x: number, y: number, label: string, size: number, color = INK) => {
      const t = this.add
        .text(x, y, label, {
          fontFamily: FONT,
          fontStyle: 'bold',
          fontSize: size + 'px',
          color,
          align: 'center',
        })
        .setOrigin(0.5);
      ui.add(t);
      return t;
    };
    const button = (
      x: number,
      y: number,
      w: number,
      h: number,
      label: string,
      action: () => void,
      active = false,
      enabled = true,
    ) => {
      const hit = createButton(this, x, y, label, action, {
        width: w,
        height: h,

        fontSize: h > 90 ? theme.type.action : theme.type.tab,
        tone: active ? 'main' : 'light',
      });
      ui.add(hit);
      if (!enabled) hit.disableInteractive().setVisible(false);
      return hit;
    };
    const tab = this.currentTab();
    const cat = tab?.categories[0] ?? '';
    this.focusLayer = layerOfCategory(cat) ?? cat;
    const hair = this.focusLayer === HAIR_LAYER;
    // A gymnast who never chose a hairstyle has the one painted on the master.
    const worn = this.look()[this.focusLayer] ?? (hair ? { item: HAIR_DEFAULT } : undefined);
    const palette = paletteFor(this.focusLayer);
    const swatch = hair ? HAIR_DEFAULT_TINT : 0xffffff;
    const options = this.items.filter((i) => tab?.categories.includes(i.category));
    const tintable = options.find((i) => i.id === worn?.item)?.tintable;
    const factor = this.zoom ? (this.mode === 'face' && !hair ? 3.8 : hair ? 2.1 : 2.45) : 1;
    const focus = hair
      ? 330
      : cat === 'shoes' || cat === 'socks'
        ? 1380
        : cat === 'bottoms'
          ? 983
          : cat === 'acc_neck'
            ? 395
            : cat === 'acc_bag' || cat === 'acc_wrist'
              ? 718
              : this.mode === 'face' || cat === 'acc_head' || cat === 'acc_face'
                ? HEAD_CENTRE_Y
                : 603;
    // The whole figure stands clear of the title, high hair and hats too.
    const middle = this.mode === 'face' && !hair ? 408 : 391;
    this.view
      .setScale(this.zoom ? factor : 0.94)
      .setY(this.zoom ? middle - (((focus - MASTER_H / 2) * 640) / MASTER_H) * factor : 407);
    button(621, 75, 170, 110, this.zoom ? 'Hel figur' : 'Zooma', () => {
      this.zoom = !this.zoom;
      this.renderPanel();
    });
    button(
      85,
      226,
      145,
      98,
      'Ångra',
      () => this.restore(this.past, this.future),
      false,
      !!this.past.length,
    );
    button(
      635,
      226,
      145,
      98,
      'Gör om',
      () => this.restore(this.future, this.past),
      false,
      !!this.future.length,
    );
    const compare = button(85, 625, 145, 98, 'Före', () => {});
    compare.on('pointerdown', () => this.view.refresh(this.startLook, this.occasion));
    const release = () => this.view.refresh(this.gymnast, this.occasion);
    compare.on('pointerup', release).on('pointerout', release);
    const shadesPerPage = 24;
    if (tintable) {
      // Track the garment in full view and stay beside the detail when zoomed.
      const colorY = this.zoom
        ? 391
        : Phaser.Math.Clamp(394 + ((focus - MASTER_H / 2) * 640) / MASTER_H, 355, 622);
      const toggle = button(
        614,
        colorY,
        184,
        theme.touch,
        !this.palette ? 'Färg' : hair ? 'Frisyr' : 'Plagg',
        () => {
          const index = palette.indexOf(worn!.tint ?? -1);
          this.shadePage = Math.max(0, Math.floor(index / shadesPerPage));
          this.palette = !this.palette;
          this.renderPanel();
        },
        this.palette,
      );
      if (!this.palette) {
        const caption = toggle.getAt(1) as Phaser.GameObjects.Text;
        caption.setX(24);
        toggle.add(
          this.add.circle(-51, 0, 23, worn!.tint ?? swatch).setStrokeStyle(4, paint(theme.plum)),
        );
      }
    } else if (this.mode === 'face') button(635, 625, 145, 98, 'Smink', () => this.makeup(), true);
    // Reaches past the design bottom on tall screens (config BLEED).
    box(360, 1011 + BLEED / 2, 720, 618 + BLEED, paint(theme.lavender), theme.panelRadius);
    if (this.palette && tintable) {
      const pageSize = shadesPerPage;
      const pages = Math.ceil(palette.length / pageSize);
      if (pages > 1)
        button(360, 766, 360, 110, 'Fler färger  ' + (this.shadePage + 1) + ' / ' + pages, () => {
          this.shadePage = (this.shadePage + 1) % pages;
          this.renderPanel();
        });
      palette
        .slice(this.shadePage * pageSize, (this.shadePage + 1) * pageSize)
        .forEach((color, i) => {
          const x = 70 + (i % 6) * 116,
            y = 883 + Math.floor(i / 6) * theme.touch;
          const dot = this.add.circle(x, y, 31, color).setStrokeStyle(4, 0xffffff);
          if ((worn!.tint ?? swatch) === color) dot.setStrokeStyle(6, 0x493060);
          ui.add([
            dot,
            onTap(this.add.zone(x, y, theme.touch, theme.touch).setInteractive(), () =>
              this.setTint(this.focusLayer, color),
            ),
          ]);
        });
      return;
    }
    const tabs = this.tabs().filter((t) => t.label !== 'Smink');
    const cols = this.mode === 'face' ? Math.max(1, tabs.length) : 4;
    const step = 688 / cols;
    const pitch = theme.touch + theme.space.gap;
    tabs.forEach((t, i) => {
      button(
        16 + ((i % cols) + 0.5) * step,
        712 + theme.touch / 2 + Math.floor(i / cols) * pitch,
        step - theme.space.gap,
        78,
        t.label,
        () => {
          if (this.tab === t.label) return;
          this.pagesByTab.set(this.tab, this.page);
          this.tab = t.label;
          this.page = this.pagesByTab.get(this.tab) ?? 0;
          this.zoom = this.mode === 'face' || ['shoes', 'socks'].includes(t.categories[0]);
          this.renderPanel();
        },
        t.label === this.tab,
      );
    });
    const top = 712 + Math.ceil(tabs.length / cols) * pitch;
    const styles = hair ? this.loadHair(options) : undefined;
    if (hair && !styles?.length) {
      text(360, top + 90, styles ? 'Frisyrerna går inte att hämta just nu.' : 'Laddar...', 34);
      return;
    }
    const rows = Math.max(1, Math.floor((GAME_HEIGHT + view.bleed - top) / 139));
    const list = styles ?? [null, ...options];
    // More than fits: the last place holds the arrow to the next page.
    const more = list.length > rows * 5;
    const capacity = more ? rows * 5 - 1 : rows * 5;
    const pages = Math.ceil(list.length / capacity);
    // Keep the viewport independent of outfit snapshots in both history directions.
    this.page = Math.min(this.page, pages - 1);
    const place = (i: number) => ({ x: 84 + (i % 5) * 138, y: top + 75 + Math.floor(i / 5) * 139 });
    if (more) {
      const { x, y } = place(capacity);
      const next = () => {
        this.page = (this.page + 1) % pages;
        this.renderPanel();
      };
      ui.add(arrowButton(this, x, y, this.page < pages - 1 ? 1 : -1, next));
    }
    list.slice(this.page * capacity, (this.page + 1) * capacity).forEach((item, i) => {
      const selected = item ? item.id === worn?.item : !worn;
      const { x, y } = place(i);
      ui.add(this.tile(x, y, item, selected, worn?.tint));
    });
  }
  // The hairstyles are fetched the first time the Hår tab opens. A style is offered once all its
  // art is here; what failed (no network) is tried again the next time the tab opens.
  private loadHair(styles: AssetEntry[]): AssetEntry[] | undefined {
    const here = (id: string) => this.textures.exists(id);
    const complete = (s: AssetEntry) => here(s.id) && here(hairBackId(s.id)) && here(BALD_BASE_ID);
    if (this.hair === 'tried' || styles.every(complete)) return styles.filter(complete);
    if (this.hair === 'new') {
      this.hair = 'loading';
      const art = [BALD_BASE_ID, ...styles.flatMap((s) => [s.id, hairBackId(s.id)])];
      ensureArt(this, art, () => {
        this.hair = 'tried';
        if (this.focusLayer === HAIR_LAYER) this.renderPanel();
      });
    }
    return undefined;
  }
  private makeup() {
    this.scene.start('Makeup', {
      gymnastId: this.gymnast.id,
      occasion: this.occasion,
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
    this.view.refresh(this.gymnast, this.occasion);
    this.renderPanel();
  }
  private save(change: (g: Gymnast) => void) {
    const before = snapshot(this.gymnast);
    SaveService.update(() => change(this.gymnast));
    if (JSON.stringify(before) === JSON.stringify(this.gymnast)) return;
    this.past.push(before);
    if (this.past.length > 60) this.past.shift();
    this.future = [];
    this.view.refresh(this.gymnast, this.occasion);
    this.renderPanel();
  }
  private tile(x: number, y: number, item: AssetEntry | null, selected: boolean, tint?: number) {
    const c = this.add.container(x, y);
    c.add([
      tileShape(this, 0, 0, TILE, TILE, { selected }),
      tileShape(this, 0, 0, TILE - 16, TILE - 16, { radius: 20, fill: PICTURE_BG }),
    ]);
    if (item) {
      const face = FACE_CATEGORIES.has(item.category);
      const hair = item.category === HAIR_LAYER;
      // Face parts: the same zoomed face crop for every tile, the part drawn on her face.
      const r = face
        ? FACE_REGION
        : hair
          ? HAIR_REGION
          : (pictureBounds(this, item.id) ??
            layerRegion(
              layerOfCategory(item.category) ?? '',
              this.cache.json.get(ANCHORS_KEY) as Anchors,
            ));
      const inner = face || hair ? TILE - 18 : TILE - 30;
      const s = Math.min(inner / r.w, inner / r.h);
      const layerImage = (key: string) =>
        this.add
          .image(-(r.x + r.w / 2) * s, -(r.y + r.h / 2) * s, key)
          .setOrigin(0)
          .setCrop(r.x, r.y, r.w, r.h)
          .setScale(s);
      if (face || hair) {
        // Her own face and hair with this one part changed.
        const parts = Object.entries(this.look()).filter(
          ([key]) => FACE_CATEGORIES.has(key) || key === HAIR_LAYER,
        );
        const part = {
          item: item.id,
          tint: hair ? (tint ?? HAIR_DEFAULT_TINT) : item.tintable ? tint : undefined,
        };
        const look = { ...Object.fromEntries(parts), [this.focusLayer]: part };
        for (const d of drawnLayers(look, (id) => this.textures.exists(id))) {
          const img = layerImage(d.key).setAlpha(d.amount ?? 1);
          if (d.tint !== undefined) wornTint(img, d.tint);
          c.add(img);
        }
      } else {
        const img = layerImage(item.id);
        const preview = selected ? tint : this.lastTint;
        if (item.tintable && preview !== undefined) wornTint(img, preview);
        c.add(img);
      }
    } else {
      c.add(cross(this, 18, theme.secondaryKey));
    }
    c.setSize(TILE, TILE).setInteractive({ useHandCursor: true });
    onTap(c, () => this.wear(item));
    return c;
  }

  private wear(item: AssetEntry | null): void {
    const tab = this.currentTab();
    if (!tab) return;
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
      putOn(target, item, this.lastTint);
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
      this.lastTint = color;
      w.tint = color;
    });
  }
}
