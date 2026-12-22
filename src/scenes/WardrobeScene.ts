import { createButton, paint } from '../ui/Button';
import theme from '../ui/theme.json';
import { wornTint } from '../ui/wornTint';
import Phaser from 'phaser';
import { COLORS, FONT, GAME_WIDTH, BLEED } from '../config';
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
  itemRule,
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

import { GymnastView, MASTER_H } from '../ui/GymnastView';
import { itemBounds } from '../ui/itemBounds';
import { BaseScene } from './BaseScene';

const TILE = 121;
const TILE_ART = 'ui_tile';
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
  private hairLoading = false;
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
    this.hairLoading = false;
    this.pagesByTab.clear();
    const first = this.tabs()[0];
    this.tab = first?.label ?? '';
    this.zoom = this.mode === 'face' || first?.categories[0] === 'shoes';
    this.add.ellipse(360, 489, 620, 724, 0xfffbfd);
    this.add.ellipse(360, 676, 229, 24, 0xd3a4ca, 0.36);
    this.view = new GymnastView(this, 360, 394, 640, this.gymnast, this.occasion);
    const clip = this.make.graphics({}, false);
    clip.fillStyle(0xffffff).fillRect(0, 123, GAME_WIDTH, 580);
    this.view.setMask(clip.createGeometryMask());
    this.events.once('shutdown', () => clip.destroy());
    this.renderPanel();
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
      if (!enabled) hit.disableInteractive().setAlpha(0.46);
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
    // Headwear above master row 120 would sit under the 122-unit header.
    const head = this.look().acc_head?.item;
    const tall =
      head && this.textures.exists(head) && (itemBounds(this, head)?.y ?? MASTER_H) < 120;
    const factor = this.zoom ? (this.mode === 'face' && !hair ? 4.15 : hair ? 2.1 : 2.45) : 1;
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
    this.view
      .setScale(!this.zoom && tall ? 0.94 : factor)
      .setY(
        this.zoom ? 391 - (((focus - MASTER_H / 2) * 640) / MASTER_H) * factor : tall ? 407 : 394,
      );
    box(360, 61, 720, 122, paint(theme.blush), 0);
    button(98, 63, 160, 91, 'Klar', () => this.scene.start('AvatarEditor'), true);
    text(360, 44, this.mode === 'face' ? 'Ansikte' : 'Garderob', 40);
    const subtitle = text(
      360,
      91,
      this.gymnast.name + ' · ' + (OCCASIONS.find((o) => o.id === this.occasion)?.name ?? ''),
      24,
    );
    subtitle.setScale(Math.min(1, 317 / subtitle.width));
    button(623, 63, 158, 91, this.zoom ? 'Hel figur' : 'Zooma', () => {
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
            this.add
              .zone(x, y, theme.touch, theme.touch)
              .setInteractive()
              .on('pointerup', () => this.setTint(this.focusLayer, color)),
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
    if (hair && !this.loadHair(options)) {
      text(360, top + 90, 'Laddar...', 34);
      return;
    }
    const rows = Math.max(1, Math.floor((1280 - top) / 139));
    const capacity = rows * 5;
    const list = hair ? options : [null, ...options];
    const pages = Math.ceil(list.length / capacity);
    // Keep the viewport independent of outfit snapshots in both history directions.
    this.page = Math.min(this.page, pages - 1);
    if (pages > 1) {
      button(93, 425, 164, 110, 'Fler ' + (this.page + 1) + ' / ' + pages, () => {
        this.page = (this.page + 1) % pages;
        this.renderPanel();
      });
    }
    list.slice(this.page * capacity, (this.page + 1) * capacity).forEach((item, i) => {
      const selected = item ? item.id === worn?.item : !worn;
      ui.add(
        this.tile(
          84 + (i % 5) * 138,
          top + 75 + Math.floor(i / 5) * 139,
          item,
          selected,
          worn?.tint,
        ),
      );
    });
  }
  // The hairstyles are fetched the first time the Hår tab opens. True when they are all here.
  private loadHair(styles: AssetEntry[]): boolean {
    const art = [BALD_BASE_ID, ...styles.flatMap((s) => [s.id, hairBackId(s.id)])];
    if (art.every((id) => this.textures.exists(id))) return true;
    if (!this.hairLoading) {
      this.hairLoading = true;
      ensureArt(this, art, () => {
        this.hairLoading = false;
        if (this.focusLayer === HAIR_LAYER) this.renderPanel();
      });
    }
    return false;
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
    // Tile art (ui_tile: white inside a soft lilac frame) with the drawn tile as fallback.
    const art = this.textures.exists(TILE_ART);
    if (art) c.add(this.add.image(0, 0, TILE_ART).setDisplaySize(TILE, TILE));
    const g = this.add.graphics();
    if (!art) {
      g.fillStyle(0xf6eefc, 1);
      g.fillRoundedRect(-TILE / 2, -TILE / 2, TILE, TILE, 24);
    }
    if (selected) {
      g.lineStyle(8, COLORS.primary, 1);
      g.strokeRoundedRect(-TILE / 2, -TILE / 2, TILE, TILE, 24);
    }
    c.add(g);
    if (item) {
      const face = FACE_CATEGORIES.has(item.category);
      const hair = item.category === HAIR_LAYER;
      // Face parts: the same zoomed face crop for every tile, the part drawn on her face.
      const r = face
        ? FACE_REGION
        : hair
          ? HAIR_REGION
          : (itemBounds(this, item.id) ??
            layerRegion(
              layerOfCategory(item.category) ?? '',
              this.cache.json.get(ANCHORS_KEY) as Anchors,
            ));
      const inner = face || hair ? TILE - 18 : art ? TILE - 34 : TILE - 16;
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
      c.add(
        this.add
          .text(0, 0, '✕', {
            fontFamily: FONT,
            fontSize: '64px',
            color: '#9a86b8',
          })
          .setOrigin(0.5),
      );
    }
    if (selected) {
      const b = this.add.graphics();
      b.fillStyle(COLORS.primary, 1);
      b.fillCircle(TILE / 2 - 14, -TILE / 2 + 14, 22);
      c.add(b);
      c.add(
        this.add
          .text(TILE / 2 - 14, -TILE / 2 + 14, '✓', {
            fontFamily: FONT,
            fontSize: '30px',
            color: '#ffffff',
            fontStyle: 'bold',
          })
          .setOrigin(0.5),
      );
    }
    c.setSize(TILE, TILE).setInteractive({ useHandCursor: true });
    c.on('pointerup', () => this.wear(item));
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
      target[layer] =
        item.tintable && this.lastTint !== undefined
          ? { item: item.id, tint: this.lastTint }
          : { item: item.id };
      // Clipping rules: this item takes off what it excludes, and anything that excludes this
      // layer comes off (a dress replaces tops, a top takes off the dress).
      const rule = itemRule(item.id);
      for (const l of rule?.excludes ?? []) delete lookTarget(g, this.occasion, l)[l];
      for (const [l, w] of Object.entries(target)) {
        if (l === layer) continue;
        const other = itemRule(w.item);
        if (
          other?.excludes?.includes(layer) ||
          rule?.excludesItem?.test(w.item) ||
          other?.excludesItem?.test(item.id)
        )
          delete target[l];
      }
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
