import { strandsTexture } from '../ui/strands';
import { wornTint } from '../ui/wornTint';
import Phaser from 'phaser';
import { GAME_WIDTH, MIN_TOUCH, view } from '../config';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import {
  DEFAULT_OCCASION,
  OCCASIONS,
  bareHead,
  dressedIn,
  lookTarget,
  outfitFor,
} from '../data/occasions';
import { DEFAULT_TINT, drawnLayers, FACE_REGION, isPart, itemArt } from '../data/wardrobe';
import { SaveService, type Gymnast, type WornItem } from '../services/SaveService';
import { artCropped, backdrop, visibleBox } from '../ui/art';
import { onResize } from '../ui/fit';
import { drawLayer } from '../ui/layerPixels';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { createButton, paint } from '../ui/Button';
import { burst } from '../ui/effects';
import type { IconText } from '../ui/IconText';
import { bottomSheet, panelText, tileShape } from '../ui/Panel';
import { ensureArt, thumbId } from '../services/AssetStream';
import { BaseScene } from './BaseScene';
import type { WardrobeVisit } from './WardrobeScene';

// Sminkbordet: make-up by rubbing. The face fills the screen; she picks a kind of make-up and a
// colour and rubs the right spot with her finger. The longer she rubs the stronger it gets (amount
// 0-1 on the worn item, five steps), Ångra takes back the last stroke, Sudda takes it all off, Klar
// goes back. The sheet asks from the top: what, which shape, which colour, how strong.
// The spot to rub is where the make-up art is drawn (its visible box), so new make-up art needs
// no new code. Opened from Mitt lag with { gymnastId, occasion }.
interface Tool {
  layer: string;
  name: string;
  hint: string;
  pair?: 'cheeks' | 'lids'; // one on each side of her face
}
const TOOLS: Tool[] = [
  { layer: 'blush', name: 'Rouge', hint: 'Gnid på kinderna!', pair: 'cheeks' },
  { layer: 'eyeshadow', name: 'Ögon', hint: 'Gnid på ögonlocken!', pair: 'lids' },
  { layer: 'lips', name: 'Läppar', hint: 'Gnid på läpparna!' },
  { layer: 'facepaint', name: 'Ansikte', hint: 'Gnid på kinden!' },
];
const COLOURS = [0xff6fae, 0xff4f7b, 0xff8a3d, 0xffd84d, 0x7ed957, 0x5aa9ff, 0x8f7bff, 0xc77dff];
const MASTER_W = 1024;
const MASTER_H = 1536;
// Where make-up lies on the master, with room round it.
const PAINTED = { x: 400, y: 220, w: 224, h: 152 };
const CHEEK_Y = 314; // the middle of her cheek there
const SCALE = 1.99; // master px -> design px
const FACE_X = GAME_WIDTH / 2;
const FACE_Y = 474;
const RUB_STEP = 32; // px of rubbing for the first step of a stroke
const RUB_MORE = 170; // and for each step after it, about once across the cheeks
const STEP = 0.2; // strength added per step
const RUB_TOP = 210;
const SHEET_TOP = 646;
const KINDS_Y = 716;
const SHAPES_Y = 828;
const COLOURS_Y = 940;
const STRENGTH_Y = 1088;
const BUTTONS_Y = 1216;
const ZONE_ROOM = 20; // rubbing just beside the paint counts too
const PAIR_SHARE = 0.38; // of the painted part's width, for each cheek or eyelid
const VARIANT_W = 120;
const SWATCHES = 4;

interface Layer {
  item: string;
  tint?: number;
  amount: number;
}

export class MakeupScene extends BaseScene {
  private gymnast!: Gymnast;
  private occasion = DEFAULT_OCCASION;
  private layers = new Map<string, Layer>();
  private images = new Map<string, Phaser.GameObjects.Image>();
  private tools: Tool[] = [];
  private tool?: Tool;
  private undo: { layer: string; before: Layer | undefined }[] = [];
  private visitor?: WardrobeVisit;
  private tab?: string; // where she was in Ansikte
  private rubbed = 0;
  private zoomed = false;
  private faceImages: Phaser.GameObjects.Image[] = [];
  private softened = new Set<string>();

  private stroke?: { layer: string; before: Layer | undefined; changed: boolean };
  private hint?: IconText;
  private zoneMark?: Phaser.GameObjects.Graphics;
  private ui?: Phaser.GameObjects.Container;

  constructor() {
    super('Makeup');
  }

  create(data: {
    gymnastId?: string;
    occasion?: string;
    visit?: WardrobeVisit;
    tab?: string;
  }): void {
    this.visitor = data.visit;
    this.tab = data.tab;
    if (!backdrop(this, 'bg_dressing_room')) this.cameras.main.setBackgroundColor(0xf6e1ea);
    this.gymnast =
      SaveService.get().gymnasts.find((g) => g.id === data.gymnastId) ??
      SaveService.activeGymnast();
    this.occasion = data.occasion ?? DEFAULT_OCCASION;
    this.layers.clear();
    this.images.clear();
    this.undo = [];
    this.faceImages = [];
    this.stroke = undefined;
    this.zoomed = false;
    this.colourPage = 0;
    this.events.once('shutdown', () => {
      for (const key of this.softened) this.textures.remove(key);
      this.softened.clear();
    });
    const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined;
    const outfit = dressedIn(bareHead(this.gymnast, this.occasion), this.occasion);
    // One tool per kind of make-up that has art; worn make-up keeps its item, else the first one.
    this.tools = TOOLS.filter((t) =>
      (manifest?.assets ?? []).some((a) => a.category === t.layer && this.textures.exists(a.id)),
    );
    for (const t of this.tools) {
      const worn = outfit[t.layer];
      const item = worn?.item ?? (manifest?.assets ?? []).find((a) => a.category === t.layer)!.id;
      // Make-up art is white and coloured by its tint, so a new layer starts pink.
      this.layers.set(t.layer, {
        item,
        tint: worn ? worn.tint : DEFAULT_TINT,
        amount: worn ? (worn.amount ?? 1) : 0,
      });
    }
    this.drawFace(outfit);
    // Sminkbordet opens from Ansikte (the face mode of Garderob) and goes back there.
    // Every touch is kept at once, as in Garderob; Ångra and Sudda are there to take it off.
    this.setBack(() => this.leave());
    this.addBackButton();
    // Make-up belongs to one look, like clothes: say which.
    const look = OCCASIONS.find((o) => o.id === this.occasion)?.name;
    this.addTitle(look ? `Smink  ·  ${look}` : 'Smink', 330, 300);
    this.hint = this.addPill('', GAME_WIDTH / 2, 178, 600, 34).setDepth(21);
    this.zoneMark = this.add.graphics().setDepth(15);
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.rub(p));
    this.input.on('pointerup', () => this.endStroke());
    this.input.on('pointerupoutside', () => this.endStroke());
    const toggle = () => {
      const button = createButton(
        this,
        631,
        75,
        this.zoomed ? 'Hela' : 'Zooma',
        () => {
          this.zoomed = !this.zoomed;
          this.pick(this.tool);
          button.destroy();
          toggle();
        },
        { width: 150, tone: 'light' },
      ).setDepth(30);
    };
    toggle();

    this.pick(this.tools[0]);
    onResize(this, () => this.pick(this.tool));
  }

  // A tall phone: the sheet lies lower, nearer her thumb, and the face goes half as far.
  private get lower(): number {
    return Math.max(0, view.bleed - 24);
  }
  private get sheetTop(): number {
    return SHEET_TOP + this.lower;
  }

  // The face, big: the body and the worn layers, scaled around the face region.
  private drawFace(outfit: Record<string, WornItem>): void {
    const cx = FACE_REGION.x + FACE_REGION.w / 2;
    const cy = FACE_REGION.y + FACE_REGION.h / 2;
    const at = (key: string) => {
      const image = this.add
        .image(FACE_X + (MASTER_W / 2 - cx) * SCALE, FACE_Y + (MASTER_H / 2 - cy) * SCALE, key)
        .setScale(SCALE);
      this.faceImages.push(image);
      return image;
    };
    const all = { ...outfit, ...Object.fromEntries(this.layers) };
    for (const d of drawnLayers(all, (id) => this.textures.exists(id))) {
      const layer = this.layers.get(d.layer);
      const img = at(d.key);
      if (layer) this.soften(img, d.key);
      if (d.tint !== undefined) wornTint(img, d.tint);
      const strands = strandsTexture(this, d.key, d.strands);
      if (strands) at(strands);
      if (layer) {
        img.setAlpha(layer.amount);
        this.images.set(d.layer, img);
      }
    }
  }

  // Soften the alpha edge once per variant. Keep source art and saved item IDs unchanged. Only the
  // face is copied (a whole layer is 6 MB); the origin keeps it in its place on the master.
  private soften(img: Phaser.GameObjects.Image, id: string): void {
    const key = 'makeup-soft/' + id;
    const { x, y, w, h } = PAINTED;
    if (!this.softened.has(key)) {
      const tex = this.textures.createCanvas(key, w, h);
      if (!tex) return;
      tex.context.filter = 'blur(1.5px)';
      drawLayer(tex.context, this, id, MASTER_W, MASTER_H, -x, -y);
      tex.refresh();
      this.softened.add(key);
    }
    img.setTexture(key).setOrigin((MASTER_W / 2 - x) / w, (MASTER_H / 2 - y) / h);
  }

  private focus(layer: string) {
    const b = visibleBox(this, this.shown(layer));
    const scale = this.zoomed
      ? Math.min(4, 580 / ((b.right - b.left) * MASTER_W), 330 / ((b.bottom - b.top) * MASTER_H))
      : SCALE;
    const cx = this.zoomed
      ? ((b.left + b.right) * MASTER_W) / 2
      : FACE_REGION.x + FACE_REGION.w / 2;
    const cy = this.zoomed
      ? ((b.top + b.bottom) * MASTER_H) / 2
      : FACE_REGION.y + FACE_REGION.h / 2;
    for (const img of this.faceImages)
      img
        .setScale(scale)
        .setPosition(
          FACE_X + (MASTER_W / 2 - cx) * scale,
          (this.zoomed ? 430 : FACE_Y) + this.lower / 2 + (MASTER_H / 2 - cy) * scale,
        );
  }

  // The rectangle (design px) where a make-up item is drawn: where she should rub.
  // `least`: small paint still has a spot a finger can find.
  private zone(layer: string, least = 0): Phaser.Geom.Rectangle {
    const img = this.images.get(layer)!;
    const b = visibleBox(this, this.shown(layer));
    const [w, h] = [MASTER_W * img.scaleX, MASTER_H * img.scaleY];
    const left = img.x - w / 2;
    const top = img.y - h / 2;
    const r = new Phaser.Geom.Rectangle(
      left + b.left * w,
      top + b.top * h,
      (b.right - b.left) * w,
      (b.bottom - b.top) * h,
    );
    const more = (side: number) => Math.max(ZONE_ROOM, (least - side) / 2);
    return Phaser.Geom.Rectangle.Inflate(r, more(r.width), more(r.height));
  }

  private pick(tool: Tool | undefined): void {
    this.endStroke();
    this.tool = tool;
    // The dots start where her colour is.
    const at = COLOURS.indexOf(this.layers.get(tool?.layer ?? '')?.tint ?? DEFAULT_TINT);
    this.colourPage = Math.max(0, Math.floor(at / SWATCHES));
    this.drawUi();
    if (!tool) return;
    // Show where to rub: a soft blinking outline over the spot, one on each cheek or eyelid.
    this.focus(tool.layer);
    const z = this.zone(tool.layer);
    const mark = this.zoneMark!.clear().lineStyle(4, 0xffffff, 0.8).fillStyle(0xffffff, 0.3);
    if (tool.pair) {
      // On her cheeks the mark is smaller than the paint, in the middle of the cheek.
      const cheeks = tool.pair === 'cheeks';
      const w = z.width * (cheeks ? 0.27 : PAIR_SHARE);
      const h = cheeks ? z.width * 0.215 : z.height - ZONE_ROOM;
      const img = this.images.get(tool.layer)!;
      const y = cheeks ? img.y + (CHEEK_Y - MASTER_H / 2) * img.scaleY : z.centerY;
      const side = z.width * (cheeks ? 0.225 : PAIR_SHARE / 2) + (cheeks ? 0 : ZONE_ROOM / 2);
      for (const x of [z.left + side, z.right - side])
        mark.fillEllipse(x, y, w, h).strokeEllipse(x, y, w, h);
    } else mark.strokeRoundedRect(z.x, z.y, z.width, z.height, 30);
    this.tweens.killTweensOf(this.zoneMark!);
    this.zoneMark!.setAlpha(1);
    this.tweens.add({ targets: this.zoneMark, alpha: 0, duration: 500, yoyo: true, repeat: 2 });
  }

  private colourPage = 0;
  private drawUi(): void {
    const both = this.layers.get(this.tool?.layer ?? '')?.item === 'paint_freckles'; // on both cheeks
    this.hint?.setText(both ? 'Gnid på kinderna!' : (this.tool?.hint ?? 'Inget smink än'));
    this.ui?.destroy();
    const ui = this.add.container(0, this.lower).setDepth(30);
    this.ui = ui;
    ui.add(bottomSheet(this, SHEET_TOP)); // taps on it are not rubbing
    const w = (GAME_WIDTH - 40) / Math.max(1, this.tools.length);
    this.tools.forEach((t, i) =>
      ui.add(
        createButton(this, 20 + w * (i + 0.5), KINDS_Y, t.name, () => this.pick(t), {
          width: w - 10,
          size: 'tab',
          tone: t === this.tool ? 'main' : 'light',
        }),
      ),
    );
    const cur = this.tool && this.layers.get(this.tool.layer);
    // Variants of the chosen kind of make-up (all manifest items in that layer): tap to switch.
    if (this.tool && cur) {
      const variants = this.variants(this.tool.layer);
      variants.forEach((id, i) => {
        const x = GAME_WIDTH / 2 + (i - (variants.length - 1) / 2) * (VARIANT_W + 12);
        const y = SHAPES_Y;
        const tile = tileShape(this, x, y, VARIANT_W, 90, {
          selected: id === cur.item,
          radius: 20,
        });
        const soft = cur.item.startsWith('shadow') ? 0.03 : 0.12;
        const pic = artCropped(this, x, y, thumbId(id), VARIANT_W - 24, 66, soft);
        wornTint(pic, cur.tint ?? DEFAULT_TINT);
        const hit = this.add
          .zone(x, y, VARIANT_W, theme.touch)
          .setInteractive({ useHandCursor: true });
        onTap(hit, () => this.setVariant(id));
        ui.add([tile, pic, hit]);
      });
    }
    if (cur && this.tool) {
      const layer = this.tool.layer;
      ui.add(panelText(this, GAME_WIDTH / 2, STRENGTH_Y - 70, 'Styrka', 28));
      for (let i = 1; i <= 5; i++) {
        const x = 18 + i * 114,
          amount = i / 5,
          chosen = Math.abs(cur.amount - amount) < 0.01;
        // Her colour, bigger and stronger for every step. Without make-up none is chosen.
        const tile = tileShape(this, x, STRENGTH_Y, 88, 88, { selected: chosen, radius: 44 });
        const dot = this.add.circle(
          x,
          STRENGTH_Y,
          7.5 + i * 4.5,
          cur.tint ?? DEFAULT_TINT,
          0.12 + amount * 0.88,
        );
        const hit = this.add.zone(x, STRENGTH_Y, theme.touch, theme.touch).setInteractive();
        onTap(hit, () => {
          if (chosen) return;
          this.endStroke();
          this.undo.push({ layer, before: { ...cur } });
          this.apply(layer, { ...cur, amount });
        });
        ui.add([tile, dot, hit]);
      }
    }
    const swatches = SWATCHES;
    const rowY = COLOURS_Y;
    COLOURS.slice(this.colourPage * swatches, (this.colourPage + 1) * swatches).forEach((c, i) => {
      const x = 88 + i * 142;
      // The same dots as in Garderob.
      const dot = this.add.circle(x, rowY, 38, c).setStrokeStyle(4, 0xffffff);
      if (cur?.tint === c) ui.add(this.add.circle(x, rowY, 47, paint(theme.accent)));
      const hit = this.add.zone(x, rowY, theme.touch, theme.touch).setInteractive();
      onTap(hit, () => this.setColour(c));
      ui.add([dot, hit]);
    });
    if (COLOURS.length > swatches)
      ui.add(
        createButton(
          this,
          644,
          rowY,
          'Fler',
          () => {
            this.colourPage = (this.colourPage + 1) % Math.ceil(COLOURS.length / swatches);
            this.drawUi();
          },
          { width: theme.touch, size: 'tab', tone: 'light' },
        ),
      );
    ui.add(
      createButton(this, 130, BUTTONS_Y, 'Ångra', () => this.doUndo(), {
        width: 220,
        tone: 'light',
      }),
    );
    ui.add(
      createButton(this, 360, BUTTONS_Y, 'Sudda', () => this.clearTool(), {
        width: 200,
        tone: 'light',
      }),
    );
    ui.add(
      createButton(this, 590, BUTTONS_Y, 'Klar', () => this.leave(), {
        width: 220,
      }),
    );
  }

  private variants(layer: string): string[] {
    const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined;
    const all = (manifest?.assets ?? [])
      .filter((a) => a.category === layer && !isPart(a.id) && this.textures.exists(thumbId(a.id)))
      .map((a) => a.id)
      .slice(0, 5);
    // Round an open mouth every lip shape looks the same: nothing to choose.
    return new Set(all.map((id) => this.shown(layer, id))).size > 1 ? all : [];
  }

  private setVariant(id: string): void {
    if (!this.tool) return;
    const layer = this.tool.layer;
    const cur = this.layers.get(layer)!;
    if (cur.item === id) return;
    // Only the shapes she uses are in memory whole; the tiles are small pictures.
    ensureArt(this, itemArt(id), () => {
      if (!this.textures.exists(id)) return;
      this.endStroke();
      const now = this.layers.get(layer)!;
      this.undo.push({ layer, before: { ...now } });
      // A new shape shows at once, even before any rubbing.
      this.apply(layer, { ...now, item: id, amount: now.amount || STEP * 2 });
      if (this.tool?.layer === layer) this.pick(this.tool);
    });
  }

  private setColour(c: number): void {
    this.endStroke();
    if (!this.tool) return;
    const layer = this.tool.layer;
    const cur = this.layers.get(layer)!;
    if (cur.amount && cur.tint === c) return;
    this.undo.push({ layer, before: { ...cur } });
    this.apply(layer, { ...cur, tint: c, amount: cur.amount || STEP * 2 });
  }

  private clearTool(): void {
    this.endStroke();
    if (!this.tool) return;
    const layer = this.tool.layer;
    const cur = this.layers.get(layer)!;
    if (!cur.amount) return;
    this.undo.push({ layer, before: { ...cur } });
    this.apply(layer, { ...cur, amount: 0 });
  }

  // Every finger that rubs on the spot paints. A stroke is what she does until a finger lifts.
  private rub(p: Phaser.Input.Pointer): void {
    if (!this.tool || !p.isDown || p.worldY >= this.sheetTop || p.worldY < RUB_TOP) return;
    const layer = this.tool.layer;
    if (!this.zone(layer, MIN_TOUCH).contains(p.x, p.worldY)) return;
    if (!this.stroke) {
      this.stroke = { layer, before: { ...this.layers.get(layer)! }, changed: false };
      this.rubbed = 0;
    }
    const s = this.stroke;
    this.rubbed += Phaser.Math.Distance.Between(p.prevPosition.x, p.prevPosition.y, p.x, p.y);
    if (this.rubbed < (s.changed ? RUB_MORE : RUB_STEP)) return;
    this.rubbed = 0;
    const cur = this.layers.get(s.layer)!;
    if (cur.amount >= 1) return;
    this.apply(s.layer, { ...cur, amount: Math.min(1, Math.round((cur.amount + STEP) * 10) / 10) });
    s.changed = true;
    this.sparkle(p.x, p.worldY);
  }

  private endStroke(): void {
    const s = this.stroke;
    this.stroke = undefined;
    if (s?.changed) this.undo.push({ layer: s.layer, before: s.before });
  }

  private doUndo(): void {
    this.endStroke();
    const last = this.undo.pop();
    if (last?.before) {
      this.apply(last.layer, last.before);
      if (last.layer === this.tool?.layer) this.pick(this.tool);
    }
  }

  // The picture of a layer: lip colour takes the shape of her mouth.
  private shown(layer: string, item = this.layers.get(layer)!.item): string {
    const all = { ...outfitFor(this.gymnast, this.occasion), [layer]: { item } };
    const drawn = drawnLayers(all, (id) => id === item || this.textures.exists(id));
    return drawn.find((d) => d.layer === layer)?.key ?? item;
  }

  private apply(layer: string, value: Layer): void {
    this.layers.set(layer, value);
    const img = this.images.get(layer)!;
    this.soften(img, this.shown(layer));
    img.setAlpha(value.amount);
    if (value.tint !== undefined) wornTint(img, value.tint);
    else img.clearTint();
    this.keep(layer, value);
    this.drawUi();
  }

  private sparkle(x: number, y: number): void {
    burst(this, x, y, 'star', 1, { rise: 80, depth: 25, size: 40 });
  }

  private keep(layer: string, v: Layer): void {
    SaveService.update(() => {
      const target = lookTarget(this.gymnast, this.occasion, layer);
      if (v.amount <= 0) delete target[layer];
      else
        target[layer] = { item: v.item, tint: v.tint, ...(v.amount < 1 && { amount: v.amount }) };
    });
  }

  private leave(): void {
    this.scene.start('Wardrobe', this.faceMode());
  }

  private faceMode() {
    return {
      gymnastId: this.gymnast.id,
      occasion: this.occasion,
      mode: 'face',
      visit: this.visitor,
      tab: this.tab,
    };
  }
}
