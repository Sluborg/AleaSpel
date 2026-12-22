import Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import {
  CLOTHES_GROUPS,
  isNew,
  SHOP_TABS,
  shopItems,
  type ShopItem,
  type ShopKind,
} from '../data/shop';
import { FURNITURE } from '../data/furniture';
import { localDate, newUid, SaveService } from '../services/SaveService';
import { furnitureArtKey } from '../ui/furnitureView';
import { applyHue, artImage, clothesPicture, hasArt, medalLabel } from '../ui/art';
import { createButton } from '../ui/Button';
import { ScrollList } from '../ui/ScrollList';
import { BaseScene } from './BaseScene';
import { Sound } from '../services/Sound';

const COLS = 3;
const TILE_W = 212;
const TILE_H = 322;

// The room a bought item goes to (furniture: its `room`; gym things: the gym; clothes: Garderob).
function placeOf(item: ShopItem): { icon: string; place: string } {
  if (item.kind === 'gym') return { icon: '🤸', place: 'Mitt gym' };
  if (item.kind === 'clothes') return { icon: '👗', place: 'Garderob' };
  const room = FURNITURE.find((f) => f.id === item.id)?.room ?? 'house';
  return room === 'garden'
    ? { icon: '🌳', place: 'Trädgården' }
    : room === 'clubhouse'
      ? { icon: '🏡', place: 'Klubbstugan' }
      : { icon: '🏠', place: 'Mina hus' };
}
const TILE_GAP = 14;
const LIST_TOP = 350;
// Kläder filter chips (Skor, Väskor, ...): rows below the tabs, at most CHIPS_PER_ROW a row.
const CHIP_Y = 395;
const CHIP_ROW = 120;
const CHIPS_PER_ROW = 5;

// Butiken: spend medals on furniture (and clothes, when Visuals adds priced items).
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

  private build(): void {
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
            color: t.kind === this.tab ? COLORS.primary : 0x6b5a85,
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
    const where = placeOf(item);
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
    const label = owned ? 'Köpt ✓' : `🏅 ${item.price}`;
    const btn = createButton(this, 0, TILE_H / 2 - 62, label, () => this.buy(item), {
      width: 180,
      height: 84,
      fontSize: 30,
      color: owned ? 0x4f8a5f : afford ? COLORS.primary : 0x6b5a85,
    });
    if (owned || !afford) btn.disableInteractive();
    c.add(btn);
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
    this.build();
    const t = this.add
      .text(
        GAME_WIDTH / 2,
        600,
        def
          ? `📦 ${item.name} ligger i Lådan\ni ${placeOf(item).place}!`
          : item.kind === 'gym'
            ? `🎉 ${item.name} står i ${placeOf(item).place}!`
            : `🎉 ${item.name} finns i ${placeOf(item).place}!`,
        {
          fontFamily: FONT,
          fontSize: '44px',
          align: 'center',
          wordWrap: { width: GAME_WIDTH - 80 },
          color: '#ffffff',
          fontStyle: 'bold',
          stroke: '#3a2a4a',
          strokeThickness: 8,
        },
      )
      .setOrigin(0.5)
      .setDepth(500);
    this.tweens.add({
      targets: t,
      y: 520,
      alpha: 0,
      duration: 1600,
      delay: 600,
      onComplete: () => t.destroy(),
    });
    for (let i = 0; i < 10; i++) {
      const s = this.add
        .text(GAME_WIDTH / 2 + Phaser.Math.Between(-200, 200), 640, '⭐', { fontSize: '40px' })
        .setOrigin(0.5)
        .setDepth(500);
      this.tweens.add({
        targets: s,
        y: 640 - Phaser.Math.Between(150, 320),
        alpha: 0,
        duration: 1200,
        delay: i * 60,
        onComplete: () => s.destroy(),
      });
    }
  }
}
