import { ribbon } from '../ui/ribbon';
import { News } from '../services/News';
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
import { createButton } from '../ui/Button';
import { burst } from '../ui/effects';
import { iconText } from '../ui/IconText';
import { DEFAULT_OCCASION, outfitFor } from '../data/occasions';
import { letGoOfLayers, thumbId } from '../services/AssetStream';
import { tryOn } from '../services/Dress';
import { onResize } from '../ui/fit';
import { GymnastView } from '../ui/GymnastView';
import { openPanel, PANEL_DEPTH, panelText, PICTURE_BG, tileShape } from '../ui/Panel';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { ScrollList } from '../ui/ScrollList';
import { BaseScene, SHOP_PLACE } from './BaseScene';
import type { WardrobeData } from './WardrobeScene';
import { Sound } from '../services/Sound';

const COLS = 3;
const TILE_W = 212;
const TILE_H = 318;
const PIC_H = 136;

const TILE_GAP = 14;
const TABS_Y = 205;
const LIST_TOP = 275;
// Kläder filter chips (Skor, Väskor, ...): one row below the tabs.
const CHIP_Y = 325;
const CHIP_GAP = 8;

// A trip here from Garderob: `closet` leads back to the same gymnast, look, kind and way back, and
// `categories` is the kind of clothes she was looking at.
export interface ShopTrip {
  gymnastId: string;
  occasion: string;
  categories: string[];
  closet: WardrobeData;
}

// Butiken: spend medals on furniture, apparatus and clothes. Tap a thing to see it big (clothes on
// her own gymnast) before buying, so a tap never spends medals by surprise.
export class ShopScene extends BaseScene {
  private tab: ShopKind = 'furniture';
  private group = 0; // index in CLOTHES_GROUPS (Kläder tab)
  private layer?: Phaser.GameObjects.Container;
  private list?: ScrollList;
  private medalText?: Phaser.GameObjects.Container;
  private trip?: ShopTrip;
  private first: string[] = []; // the kind of clothes she came for lies first

  constructor() {
    super('Shop');
  }

  create(data: Partial<ShopTrip>): void {
    // The data of an old trip is still there when she comes from the menu.
    const trip = this.origin === 'Wardrobe' && data.closet ? (data as ShopTrip) : undefined;
    if (trip && trip !== this.trip) {
      this.tab = 'clothes';
      this.registry.remove(SHOP_PLACE);
      this.first = trip.categories;
      this.group = CLOTHES_GROUPS.findIndex((g) =>
        g.categories?.some((c) => trip.categories.includes(c)),
      );
    }
    this.trip = trip;
    if (!backdrop(this, 'bg_shop')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle('Butik', 330, 340);
    this.addBackButton(undefined, trip?.closet);
    this.build(this.registry.get(SHOP_PLACE) as number | undefined);
    this.registry.remove(SHOP_PLACE);
    onResize(this, () => this.build(this.list?.offset));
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
            this.first = [];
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
      this.chips(items);
      listTop = CHIP_Y + theme.touch / 2 + 10;
      const cats = CLOTHES_GROUPS[this.group]?.categories;
      if (cats) items = items.filter((i) => cats.includes(i.category ?? ''));
    }
    // What she can not buy again lies last, and what she came for first.
    const rank = (i: ShopItem) =>
      this.owned(i) ? 2 : this.first.includes(i.category ?? '') ? 0 : 1;
    items.sort((a, b) => rank(a) - rank(b));
    if (!items.length) {
      this.layer.add(
        iconText(this, GAME_WIDTH / 2, 600, 'Kommer snart!', { size: 44, pill: true }),
      );
      return;
    }
    this.list = new ScrollList(this, listTop, GAME_HEIGHT + view.bleed);
    // Nothing left to buy here: something to be proud of.
    const top = items.every((i) => this.owned(i)) ? 110 : 20;
    if (top > 20)
      this.list.content.add(
        iconText(this, GAME_WIDTH / 2, 62, 'Du har allt här! 🎉', { size: 38, pill: true }),
      );
    items.forEach((item, i) => {
      const x = GAME_WIDTH / 2 + ((i % COLS) - (COLS - 1) / 2) * (TILE_W + TILE_GAP);
      const y = top + Math.floor(i / COLS) * (TILE_H + TILE_GAP) + TILE_H / 2;
      this.list!.content.add(this.tile(x, y, item, save.medals));
    });
    this.list.setContentHeight(top + Math.ceil(items.length / COLS) * (TILE_H + TILE_GAP) + 20);
    this.list.offset = keep;
  }

  // Kläder chips: 'Alla' plus every group with something for sale.
  private chips(items: ShopItem[]): void {
    const shown = CLOTHES_GROUPS.map((g, i) => ({ g, i })).filter(
      ({ g }) => !g.categories || items.some((it) => g.categories!.includes(it.category ?? '')),
    );
    if (!shown.some(({ i }) => i === this.group)) this.group = 0;
    shown.forEach(({ g, i }, n) => {
      const x = GAME_WIDTH / 2 + (n - (shown.length - 1) / 2) * (theme.touch + CHIP_GAP);
      this.layer!.add(
        createButton(
          this,
          x,
          CHIP_Y,
          g.label,
          () => {
            this.group = i;
            this.first = [];
            this.build();
          },
          {
            width: theme.touch,
            size: 'tab',
            tone: i === this.group ? 'main' : 'light',
          },
        ),
      );
    });
  }

  // Clothes and apparatus are bought once, furniture again and again (it goes to Lådan).
  private owned(item: ShopItem): boolean {
    return item.kind !== 'furniture' && SaveService.get().owned.includes(item.id);
  }

  private tile(x: number, y: number, item: ShopItem, medals: number) {
    const owned = this.owned(item);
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
    if (item.event || (!owned && isNew(item.release, localDate())))
      c.add(
        ribbon(
          this,
          -TILE_W / 2 + 8,
          top + 6,
          item.event ?? 'NY!',
          0,
          item.event ? 'mint' : 'berry',
        ),
      );
    // How many the team already has (furniture can be bought again, extra ones go to Lådan).
    const have = SaveService.get().furniture.filter((f) => f.def === item.id).length;
    if (have > 0) c.add(ribbon(this, TILE_W / 2 - 8, top + 6, `×${have}`, 1, 'secondaryKey'));

    c.add([
      iconText(this, 0, 16, item.name, { size: 26, maxWidth: TILE_W - 20 }),
      // Where it ends up, so she knows which room to look in.
      iconText(this, 0, 49, whereIs(item).place, { size: 21, color: theme.secondaryKey }),
    ]);
    // The whole tile is the button; the tag at the bottom only says the price.
    const priceY = TILE_H / 2 - 48;
    const price = iconText(this, 0, priceY, owned ? '✓ Har' : `🏅 ${item.price}`, { size: 34 });
    if (!owned) c.add(tileShape(this, 0, priceY, 148, 62, { radius: 31, fill: theme.lavender }));
    c.add(price);
    if (!owned && medals < item.price) price.setAlpha(0.45);
    c.setSize(TILE_W, TILE_H).setInteractive({ useHandCursor: true });
    onTap(c, () => this.show(item, owned));
    return c;
  }

  // The big picture: clothes on the gymnast she is dressing, everything else as it looks in the room.
  private picture(item: ShopItem, y: number, h: number): Phaser.GameObjects.GameObject[] {
    const def = FURNITURE.find((f) => f.id === item.id);
    const key = item.art ?? (def ? (furnitureArtKey(this, def) ?? '') : item.id);
    if (!hasArt(this, item.kind === 'clothes' ? thumbId(key) : key))
      return [this.add.text(GAME_WIDTH / 2, y, item.icon, { fontSize: '160px' }).setOrigin(0.5)];
    if (item.kind !== 'clothes')
      return [applyHue(artImage(this, GAME_WIDTH / 2, y, key, 440, h * 0.8), item.hue)];
    const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest;
    const entry = manifest.assets.find((a) => a.id === key);
    const gymnast =
      SaveService.get().gymnasts.find((g) => g.id === this.trip?.gymnastId) ??
      SaveService.activeGymnast();
    const occasion = this.trip?.occasion ?? DEFAULT_OCCASION;
    const outfit = outfitFor(gymnast, occasion);
    if (entry) tryOn(outfit, entry);
    const dressed = { ...gymnast, outfit, looks: { [occasion]: outfit } };
    const view = new GymnastView(this, 270, y, h, dressed, occasion);
    // The thing itself up close beside her: shoes and bracelets are small on a whole gymnast.
    const tile = tileShape(this, 555, y, 200, 200, { fill: PICTURE_BG });
    const close: Phaser.GameObjects.GameObject[] = [
      tile,
      clothesPicture(this, key, 160, 150, 555, y),
    ];
    if (entry?.tintable) close.push(panelText(this, 555, y + 145, 'Fler färger\ni garderoben', 24));
    return [view, ...close];
  }

  private show(item: ShopItem, owned: boolean): void {
    const save = SaveService.get();
    const missing = item.price - save.medals;
    letGoOfLayers(this, undefined, 6); // what she tried on before
    const where = whereIs(item);
    const panel = openPanel(this, item.name);
    panel.add(...this.picture(item, 600, 640));
    // Two lines go up a little, away from the button.
    const line = (text: string) =>
      panel.add(panelText(this, GAME_WIDTH / 2, text.includes('\n') ? 968 : 985, text, 32));
    const button = (label: string, run: () => void) =>
      panel.add(createButton(this, GAME_WIDTH / 2, 1095, label, run, { width: 440 }));
    if (owned) {
      line(`Det här har du redan!\n${where.text}`);
      button(item.kind === 'clothes' ? 'Ta på' : 'Gå dit', () => this.goTo(item));
    } else if (missing > 0) {
      line(`Du behöver ${missing} ${missing === 1 ? 'medalj' : 'medaljer'} till.`);
      button('Vinn medaljer', () => {
        this.stay();
        this.visit('Gym');
      });
    } else {
      line(where.later);
      button(`Köp för ${item.price} ${item.price === 1 ? 'medalj' : 'medaljer'}`, () => {
        panel.close();
        this.buy(item);
      });
    }
  }

  // When she comes back the list is where she left it.
  private stay(): void {
    this.registry.set(SHOP_PLACE, this.list?.offset ?? 0);
  }

  // On a trip from Garderob the clothes come on there, on the same girl in the same look.
  private goTo(item: ShopItem): void {
    this.stay();
    if (this.trip && item.kind === 'clothes')
      this.scene.start('Wardrobe', { ...this.trip.closet, wear: item.id });
    else this.visitThing(item);
  }

  private buy(item: ShopItem): void {
    const save = SaveService.get();
    if (save.medals < item.price) return;
    if (this.owned(item)) return;
    const def = FURNITURE.find((f) => f.id === item.id);
    SaveService.update((d) => {
      d.medals -= item.price;
      if (def) d.furniture.push({ uid: newUid(), def: def.id, x: 0, y: 0, stored: true });
      else d.owned.push(item.id);
    });
    if (item.kind !== 'gym') News.add(item.id);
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
