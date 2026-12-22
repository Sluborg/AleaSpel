import Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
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
import { applyHue, artImage, clothesPicture, hasArt, medalLabel } from '../ui/art';
import { createButton, paint } from '../ui/Button';
import { DEFAULT_OCCASION, outfitFor } from '../data/occasions';
import { DEFAULT_TINT } from '../data/wardrobe';
import { putOn } from '../services/Dress';
import { GymnastView } from '../ui/GymnastView';
import { openPanel, PANEL_DEPTH, panelText } from '../ui/Panel';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { ScrollList } from '../ui/ScrollList';
import { BaseScene } from './BaseScene';
import { Sound } from '../services/Sound';

const COLS = 3;
const TILE_W = 212;
const TILE_H = 322;

const TILE_GAP = 14;
const LIST_TOP = 350;
// Kläder filter chips (Skor, Väskor, ...): rows below the tabs, at most CHIPS_PER_ROW a row.
const CHIP_Y = 395;
const CHIP_ROW = 120;
const CHIPS_PER_ROW = 5;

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
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.addTitle('Butiken');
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
    this.medalText = medalLabel(this, GAME_WIDTH / 2, 175, `${save.medals} medaljer`, {
      fontFamily: FONT,
      fontSize: '40px',
      color: '#ffd84d',
      fontStyle: 'bold',
    });

    SHOP_TABS.forEach((t, i) => {
      const x = GAME_WIDTH / 2 + (i - (SHOP_TABS.length - 1) / 2) * 215;
      this.layer!.add(
        createButton(
          this,
          x,
          270,
          t.label,
          () => {
            this.tab = t.kind;
            this.group = 0;
            this.build();
          },
          {
            width: 200,
            fontSize: 34,
            tone: t.kind === this.tab ? 'main' : 'light',
            icon: t.art,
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
        this.add
          .text(GAME_WIDTH / 2, 600, 'Kommer snart!', {
            fontFamily: FONT,
            fontSize: '44px',
            color: COLORS.textMuted,
          })
          .setOrigin(0.5),
      );
      return;
    }
    this.list = new ScrollList(this, listTop, GAME_HEIGHT - 20);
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
            fontSize: 26,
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
    const g = this.add.graphics();
    g.fillStyle(owned ? 0x2f4a3a : 0x3a2752, 1).fillRoundedRect(
      -TILE_W / 2,
      -TILE_H / 2,
      TILE_W,
      TILE_H,
      30,
    );
    const def = FURNITURE.find((f) => f.id === item.id);
    const artKey = item.art ?? (def ? (furnitureArtKey(this, def) ?? '') : item.id);
    const art = hasArt(this, artKey);
    if (item.color !== undefined && !art) {
      g.fillStyle(item.color, 1).fillRoundedRect(-55, -TILE_H / 2 + 22, 110, 66, 16);
    }
    c.add(g);
    c.add(
      art && item.kind === 'clothes'
        ? clothesPicture(this, artKey, 150, 76, 0, -TILE_H / 2 + 54)
        : art
          ? applyHue(artImage(this, 0, -TILE_H / 2 + 60, artKey, 150, 96), item.hue)
          : this.add.text(0, -TILE_H / 2 + 55, item.icon, { fontSize: '44px' }).setOrigin(0.5),
    );
    c.add(
      this.add
        .text(0, -36, item.name, {
          fontFamily: FONT,
          fontSize: '26px',
          color: COLORS.text,
          fontStyle: 'bold',
        })
        .setOrigin(0.5),
    );
    const name = c.list[c.list.length - 1] as Phaser.GameObjects.Text;
    name.setScale(Math.min(1, (TILE_W - 20) / name.width));
    // Events (data/events.ts) get their name on the ribbon; otherwise NY! for this week's news.
    if (item.event || isNew(item.release, localDate())) {
      const ribbon = this.add.graphics();
      const label = item.event ?? 'NY!';
      const w = Math.max(74, label.length * 14 + 30);
      ribbon
        .fillStyle(item.event ? 0x2f9e5b : 0xff4f7b, 1)
        .fillRoundedRect(-TILE_W / 2 + 8, -TILE_H / 2 + 8, w, 36, 18);
      c.add(ribbon);
      c.add(
        this.add
          .text(-TILE_W / 2 + 8 + w / 2, -TILE_H / 2 + 26, label, {
            fontFamily: FONT,
            fontSize: '22px',
            color: '#ffffff',
            fontStyle: 'bold',
          })
          .setOrigin(0.5),
      );
    }
    // Where it ends up, so she knows which room to look in.
    const where = whereIs(item);
    c.add(
      this.add
        .text(0, -5, `${where.icon} ${where.place}`, {
          fontFamily: FONT,
          fontSize: '21px',
          color: COLORS.textMuted,
        })
        .setOrigin(0.5),
    );
    const afford = medals >= item.price;
    // The whole tile is the button; the pill says the price.
    const pillY = TILE_H / 2 - 58;
    g.fillStyle(paint(owned ? theme.mint : afford ? theme.berry : theme.secondaryKey));
    g.fillRoundedRect(-85, pillY - 36, 170, 72, 36);
    c.add(
      this.add
        .text(0, pillY, owned ? 'Köpt ✓' : `🏅 ${item.price}`, {
          fontFamily: FONT,
          fontSize: '32px',
          color: COLORS.text,
          fontStyle: 'bold',
        })
        .setOrigin(0.5),
    );
    c.setSize(TILE_W, TILE_H).setInteractive({ useHandCursor: true });
    onTap(c, () => this.show(item, owned));
    // How many the team already has (furniture can be bought again, extra ones go to the Förråd).
    if (item.kind === 'furniture' && have > 0) {
      const badge = this.add.graphics();
      badge.fillStyle(0x4f8a5f, 1).fillRoundedRect(TILE_W / 2 - 78, -TILE_H / 2 + 10, 68, 40, 20);
      c.add(badge);
      c.add(
        this.add
          .text(TILE_W / 2 - 44, -TILE_H / 2 + 30, `×${have}`, {
            fontFamily: FONT,
            fontSize: '24px',
            color: COLORS.text,
            fontStyle: 'bold',
          })
          .setOrigin(0.5),
      );
    }
    if (!owned && !afford) {
      c.add(
        this.add
          .text(0, 23, `${item.price - medals} till`, {
            fontFamily: FONT,
            fontSize: '20px',
            color: COLORS.textMuted,
          })
          .setOrigin(0.5),
      );
    }
    return c;
  }

  // The big picture: clothes on the active gymnast, everything else as it looks in the room.
  private picture(item: ShopItem, y: number, h: number): Phaser.GameObjects.GameObject[] {
    const def = FURNITURE.find((f) => f.id === item.id);
    const key = item.art ?? (def ? (furnitureArtKey(this, def) ?? '') : item.id);
    if (!hasArt(this, key))
      return [this.add.text(GAME_WIDTH / 2, y, item.icon, { fontSize: '160px' }).setOrigin(0.5)];
    if (item.kind !== 'clothes')
      return [applyHue(artImage(this, GAME_WIDTH / 2, y, key, 440, h * 0.8), item.hue)];
    const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest;
    const entry = manifest.assets.find((a) => a.id === key);
    const gymnast = SaveService.activeGymnast();
    const outfit = outfitFor(gymnast, DEFAULT_OCCASION);
    if (entry) putOn(outfit, entry, DEFAULT_TINT);
    const view = new GymnastView(
      this,
      270,
      y,
      h,
      { ...gymnast, outfit, looks: { [DEFAULT_OCCASION]: outfit } },
      DEFAULT_OCCASION,
    );
    // The thing itself up close beside her: shoes and bracelets are small on a whole gymnast.
    const tile = this.add.graphics();
    tile.fillStyle(paint(theme.paper)).fillRoundedRect(455, y - 100, 200, 200, 30);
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
    const where = whereIs(item);
    const panel = openPanel(this, item.name);
    panel.add(...this.picture(item, 600, 640));
    const line = (text: string) => panel.add(panelText(this, GAME_WIDTH / 2, 985, text, 32));
    const button = (label: string, run: () => void) =>
      panel.add(createButton(this, GAME_WIDTH / 2, 1095, label, run, { width: 440 }));
    if (owned) {
      line(`Du har den redan! ${where.text}`);
      button('Gå dit', () => this.goTo(item));
    } else if (missing > 0) {
      line(`Du behöver ${missing} ${missing === 1 ? 'medalj' : 'medaljer'} till.`);
      button('Vinn medaljer', () => this.visit('MinigameHub'));
    } else {
      line(`Du har ${save.medals} medaljer.`);
      button(`Köp för 🏅 ${item.price}`, () => {
        panel.close();
        this.buy(item);
      });
    }
  }

  private goTo(item: ShopItem): void {
    const { scene } = whereIs(item);
    if (scene === 'Wardrobe')
      this.scene.start(scene, { gymnastId: SaveService.activeGymnast().id });
    else this.visit(scene);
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
    const panel = openPanel(this, 'Den är din!');
    panel.add(
      ...this.picture(item, 590, 620),
      panelText(this, GAME_WIDTH / 2, 965, `${item.name}\n${whereIs(item).text}`, 34),
      createButton(this, GAME_WIDTH / 2 - 155, 1105, 'Gå dit', () => this.goTo(item), {
        width: 290,
      }),
      createButton(this, GAME_WIDTH / 2 + 155, 1105, 'Handla mer', () => panel.close(), {
        width: 290,
        tone: 'light',
      }),
    );
    for (let i = 0; i < 10; i++) {
      const s = this.add
        .text(GAME_WIDTH / 2 + Phaser.Math.Between(-250, 250), 700, '⭐', { fontSize: '40px' })
        .setOrigin(0.5)
        .setDepth(PANEL_DEPTH + 5);
      this.tweens.add({
        targets: s,
        y: 700 - Phaser.Math.Between(200, 480),
        alpha: 0,
        duration: 1200,
        delay: i * 60,
        onComplete: () => s.destroy(),
      });
    }
  }
}
