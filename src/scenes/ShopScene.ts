import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, view } from '../config';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import {
  CLOTHES_GROUPS,
  isNew,
  SHOP_TABS,
  shopItems,
  whereIs,
  type ShopItem,
  type ShopKind,
} from '../data/shop';
import { FURNITURE } from '../data/furniture';
import { localDate, newUid, SaveService } from '../services/SaveService';
import { furnitureArtKey } from '../ui/furnitureView';
import { applyHue, artImage, backdrop, clothesPicture, hasArt } from '../ui/art';
import { createButton, paint } from '../ui/Button';
import { burst } from '../ui/effects';
import { iconText } from '../ui/IconText';
import { DEFAULT_OCCASION, outfitFor } from '../data/occasions';
import { letGoOfLayers, thumbId } from '../services/AssetStream';
import { putOn } from '../services/Dress';
import { GymnastView } from '../ui/GymnastView';
import { openPanel, PANEL_DEPTH, panelText, PICTURE_BG, tileShape } from '../ui/Panel';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { ScrollList } from '../ui/ScrollList';
import { BaseScene } from './BaseScene';
import { Sound } from '../services/Sound';

const COLS = 3;
const TILE_W = 212;
const TILE_H = 318;
const PIC_H = 136;

const TILE_GAP = 14;
const TABS_Y = 205;
const LIST_TOP = 275;
// Kläder filter chips (Skor, Väskor, ...): rows below the tabs, at most CHIPS_PER_ROW a row.
const CHIP_Y = 325;
const CHIP_ROW = 120;
const CHIPS_PER_ROW = 5;

type Tone = 'berry' | 'mint' | 'secondaryKey';

// Butiken: spend medals on furniture, apparatus and clothes. Tap a thing to see it big (clothes on
// her own gymnast) before buying, so a tap never spends medals by surprise.
export class ShopScene extends BaseScene {
  private tab: ShopKind = 'furniture';
  private group = 0; // index in CLOTHES_GROUPS (Kläder tab)
  private layer?: Phaser.GameObjects.Container;
  private list?: ScrollList;
  private medalText?: Phaser.GameObjects.Container;

  constructor() {
    super('Shop');
  }

  create(): void {
    if (!backdrop(this, 'bg_shop')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle('Butiken', 330, 340);
    this.addBackButton();
    this.build();
  }

  // `keep`: stay at the same place in the list (after buying something).
  private build(keep = 0): void {
    this.layer?.destroy();
    this.list?.destroy();
    this.list = undefined;
    this.layer = this.add.container(0, 0);
    const save = SaveService.get();
    this.medalText?.destroy();
    this.medalText = this.addMedals();

    SHOP_TABS.forEach((t, i) => {
      const x = GAME_WIDTH / 2 + (i - (SHOP_TABS.length - 1) / 2) * 228;
      this.layer!.add(
        createButton(
          this,
          x,
          TABS_Y,
          t.label,
          () => {
            this.tab = t.kind;
            this.group = 0;
            this.build();
          },
          {
            width: 216,
            tone: t.kind === this.tab ? 'main' : 'light',
            icon: t.icon,
          },
        ),
      );
    });

    let items = shopItems(
      this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined,
    ).filter((i) => i.kind === this.tab);
    let listTop = LIST_TOP;
    if (this.tab === 'clothes' && items.length) {
      const rows = this.chips(items);
      listTop = CHIP_Y + rows * CHIP_ROW - CHIP_ROW / 2 + 10;
      const cats = CLOTHES_GROUPS[this.group]?.categories;
      if (cats) items = items.filter((i) => cats.includes(i.category ?? ''));
    }
    if (!items.length) {
      this.layer.add(
        iconText(this, GAME_WIDTH / 2, 600, 'Kommer snart!', { size: 44, pill: true }),
      );
      return;
    }
    this.list = new ScrollList(this, listTop, GAME_HEIGHT + view.bleed);
    items.forEach((item, i) => {
      const x = GAME_WIDTH / 2 + ((i % COLS) - (COLS - 1) / 2) * (TILE_W + TILE_GAP);
      const y = 20 + Math.floor(i / COLS) * (TILE_H + TILE_GAP) + TILE_H / 2;
      this.list!.content.add(this.tile(x, y, item, this.count(item), save.medals));
    });
    this.list.setContentHeight(20 + Math.ceil(items.length / COLS) * (TILE_H + TILE_GAP) + 20);
    this.list.offset = keep;
  }

  // Kläder chips: 'Alla' plus every group with something for sale. Returns the number of rows.
  private chips(items: ShopItem[]): number {
    const shown = CLOTHES_GROUPS.map((g, i) => ({ g, i })).filter(
      ({ g }) => !g.categories || items.some((it) => g.categories!.includes(it.category ?? '')),
    );
    if (!shown.some(({ i }) => i === this.group)) this.group = 0;
    const rows = Math.ceil(shown.length / CHIPS_PER_ROW);
    shown.forEach(({ g, i }, n) => {
      const row = Math.floor(n / CHIPS_PER_ROW);
      const inRow = Math.min(CHIPS_PER_ROW, shown.length - row * CHIPS_PER_ROW);
      const x = GAME_WIDTH / 2 + ((n % CHIPS_PER_ROW) - (inRow - 1) / 2) * 134;
      this.layer!.add(
        createButton(
          this,
          x,
          CHIP_Y + row * CHIP_ROW,
          g.label,
          () => {
            this.group = i;
            this.build();
          },
          {
            width: 126,
            size: 'tab',
            tone: i === this.group ? 'main' : 'light',
          },
        ),
      );
    });
    return rows;
  }

  // Furniture can be bought again and again (it goes to the Förråd); clothes once.
  private count(item: ShopItem): number {
    const save = SaveService.get();
    return item.kind === 'furniture'
      ? save.furniture.filter((f) => f.def === item.id).length
      : save.owned.includes(item.id)
        ? 1
        : 0;
  }

  private tile(x: number, y: number, item: ShopItem, have: number, medals: number) {
    const owned = item.kind !== 'furniture' && have > 0;
    const c = this.add.container(x, y);
    const top = -TILE_H / 2;
    const picY = top + 14 + PIC_H / 2;
    // The picture lies on lilac, so white clothes show too.
    c.add([
      tileShape(this, 0, 0, TILE_W, TILE_H, { shadow: true }),
      tileShape(this, 0, picY, TILE_W - 28, PIC_H, { radius: 20, fill: PICTURE_BG }),
    ]);
    const def = FURNITURE.find((f) => f.id === item.id);
    const artKey = item.art ?? (def ? (furnitureArtKey(this, def) ?? '') : item.id);
    if (!hasArt(this, item.kind === 'clothes' ? thumbId(artKey) : artKey)) {
      c.add(this.add.text(0, picY, item.icon, { fontSize: '60px' }).setOrigin(0.5));
    } else if (item.kind === 'clothes') {
      c.add(clothesPicture(this, artKey, 156, PIC_H - 18, 0, picY));
    } else c.add(applyHue(artImage(this, 0, picY, artKey, 164, PIC_H - 12), item.hue));

    // Events (data/events.ts) get their name on the ribbon; otherwise NY! for this week's news.
    if (item.event || isNew(item.release, localDate()))
      c.add(
        this.tag(-TILE_W / 2 + 8, top + 24, item.event ?? 'NY!', 0, item.event ? 'mint' : 'berry'),
      );
    // How many the team already has (furniture can be bought again, extra ones go to Lådan).
    if (item.kind === 'furniture' && have > 0)
      c.add(this.tag(TILE_W / 2 - 8, top + 24, `×${have}`, 1, 'secondaryKey'));

    c.add([
      iconText(this, 0, 16, item.name, { size: 26, maxWidth: TILE_W - 20 }),
      // Where it ends up, so she knows which room to look in.
      iconText(this, 0, 49, whereIs(item).place, { size: 21, color: theme.secondaryKey }),
    ]);
    // The whole tile is the button; the tag at the bottom only says the price.
    const priceY = TILE_H / 2 - 48;
    const price = iconText(this, 0, priceY, owned ? '✓ Köpt' : `🏅 ${item.price}`, { size: 34 });
    if (!owned) c.add(tileShape(this, 0, priceY, 148, 62, { radius: 31, fill: theme.lavender }));
    c.add(price);
    if (!owned && medals < item.price) price.setAlpha(0.45);
    c.setSize(TILE_W, TILE_H).setInteractive({ useHandCursor: true });
    onTap(c, () => this.show(item, owned));
    return c;
  }

  // A small coloured tag on a tile's picture.
  private tag(x: number, y: number, label: string, originX: number, tone: Tone) {
    const text = panelText(this, 0, 0, label, 21, theme.white);
    const w = text.width + 26;
    const g = this.add.graphics();
    g.fillStyle(paint(theme[tone])).fillRoundedRect(-w / 2, -18, w, 36, 18);
    return this.add.container(x + w * (0.5 - originX), y, [g, text]);
  }

  // The big picture: clothes on the active gymnast, everything else as it looks in the room.
  private picture(item: ShopItem, y: number, h: number): Phaser.GameObjects.GameObject[] {
    const def = FURNITURE.find((f) => f.id === item.id);
    const key = item.art ?? (def ? (furnitureArtKey(this, def) ?? '') : item.id);
    if (!hasArt(this, item.kind === 'clothes' ? thumbId(key) : key))
      return [this.add.text(GAME_WIDTH / 2, y, item.icon, { fontSize: '160px' }).setOrigin(0.5)];
    if (item.kind !== 'clothes')
      return [applyHue(artImage(this, GAME_WIDTH / 2, y, key, 440, h * 0.8), item.hue)];
    const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest;
    const entry = manifest.assets.find((a) => a.id === key);
    const gymnast = SaveService.activeGymnast();
    const outfit = outfitFor(gymnast, DEFAULT_OCCASION);
    if (entry) putOn(outfit, entry, undefined);
    const view = new GymnastView(
      this,
      270,
      y,
      h,
      { ...gymnast, outfit, looks: { [DEFAULT_OCCASION]: outfit } },
      DEFAULT_OCCASION,
    );
    // The thing itself up close beside her: shoes and bracelets are small on a whole gymnast.
    const tile = tileShape(this, 555, y, 200, 200, { fill: PICTURE_BG });
    const close: Phaser.GameObjects.GameObject[] = [
      tile,
      clothesPicture(this, key, 160, 150, 555, y),
    ];
    if (entry?.tintable) close.push(panelText(this, 555, y + 145, 'Fler färger\ni Garderoben', 24));
    return [view, ...close];
  }

  private show(item: ShopItem, owned: boolean): void {
    const save = SaveService.get();
    const missing = item.price - save.medals;
    letGoOfLayers(this, undefined, 6); // what she tried on before
    const where = whereIs(item);
    const panel = openPanel(this, item.name);
    panel.add(...this.picture(item, 600, 640));
    const line = (text: string) => panel.add(panelText(this, GAME_WIDTH / 2, 985, text, 32));
    const button = (label: string, run: () => void) =>
      panel.add(createButton(this, GAME_WIDTH / 2, 1095, label, run, { width: 440 }));
    if (owned) {
      line(`Redan köpt!\n${where.text}`);
      button(item.kind === 'clothes' ? 'Ta på' : 'Gå dit', () => this.goTo(item));
    } else if (missing > 0) {
      line(`Du behöver ${missing} ${missing === 1 ? 'medalj' : 'medaljer'} till.`);
      button('Vinn medaljer', () => this.visit('Gym'));
    } else {
      line(`Du har ${save.medals} medaljer.`);
      button(`Köp för ${item.price} ${item.price === 1 ? 'medalj' : 'medaljer'}`, () => {
        panel.close();
        this.buy(item);
      });
    }
  }

  private goTo(item: ShopItem): void {
    const { scene } = whereIs(item);
    if (scene === 'Wardrobe')
      this.scene.start(scene, { gymnastId: SaveService.activeGymnast().id, wear: item.id });
    else this.visit(scene, { show: item.id });
  }

  private buy(item: ShopItem): void {
    const save = SaveService.get();
    if (save.medals < item.price) return;
    if (item.kind !== 'furniture' && save.owned.includes(item.id)) return;
    const def = FURNITURE.find((f) => f.id === item.id);
    SaveService.update((d) => {
      d.medals -= item.price;
      if (def) d.furniture.push({ uid: newUid(), def: def.id, x: 0, y: 0, stored: true });
      else d.owned.push(item.id);
    });
    Sound.play('buy');
    this.build(this.list?.offset);
    const panel = openPanel(this, 'Köpt!');
    panel.add(
      ...this.picture(item, 590, 620),
      panelText(this, GAME_WIDTH / 2, 965, `${item.name}\n${whereIs(item).text}`, 34),
      createButton(
        this,
        GAME_WIDTH / 2 - 155,
        1105,
        item.kind === 'clothes' ? 'Ta på' : 'Gå dit',
        () => this.goTo(item),
        {
          width: 290,
        },
      ),
      createButton(this, GAME_WIDTH / 2 + 155, 1105, 'Handla mer', () => panel.close(), {
        width: 290,
        tone: 'light',
      }),
    );
    burst(this, GAME_WIDTH / 2, 700, 'star', 10, {
      spread: 250,
      rise: 400,
      depth: PANEL_DEPTH + 5,
    });
  }
}
