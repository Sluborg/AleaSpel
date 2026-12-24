import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { HOUSE_PARTS, HOUSE_SLOTS, type HousePart, type HouseSlot } from '../data/exterior';
import { FURNITURE, isStarter } from '../data/furniture';
import { chooseHousePart, houseParts } from '../services/House';
import { SaveService, newUid } from '../services/SaveService';
import { applyHue, artImage, backdrop, hasArt } from '../ui/art';
import { createButton } from '../ui/Button';
import { houseView } from '../ui/houseView';
import { openPanel, type Panel } from '../ui/Panel';
import { pin } from '../ui/pin';
import { onTap } from '../ui/tap';
import { RoomScene, type Placeable } from './RoomScene';

const ROOM_WORLD_W = GAME_WIDTH * 2;
const WHOLE_ROOM = { left: 0, top: 0, right: ROOM_WORLD_W, bottom: GAME_HEIGHT };

const GARDEN = {
  left: 20,
  top: 460,
  right: ROOM_WORLD_W - 20,
};
const HOUSE_X = 360;
const GROUND = 830; // where the house stands
const HOUSE_DEPTH = 10000 + GROUND; // sorts with standing things (RoomScene depth rule)
const PANEL_TOP = 850;
const TILE = 120;

// Trädgården: the house from outside and its garden. Build the house from parts (wall, roof,
// door, windows, each in several colours), place garden things like furniture, tap the door to
// go inside (Mina hus). Closed for now (CLOSED_ROOMS in data/furniture.ts): nothing leads here. It
// is still drawn full size, without the lens of the indoor rooms.
export class GardenScene extends RoomScene {
  protected readonly title = 'Trädgården';
  protected readonly floorRow = 800;
  protected readonly furnitureRoom = 'garden' as const;
  protected readonly lens = { scale: 1, top: 0, width: ROOM_WORLD_W };
  private house?: Phaser.GameObjects.Container;
  private builder?: Panel;
  private buttons: Phaser.GameObjects.Container[] = []; // Bygg huset and Gå in
  private slot: HouseSlot = 'wall';

  constructor() {
    super('Garden');
  }

  create(): void {
    this.giveStarterGarden();
    this.house = undefined;
    this.builder = undefined;
    super.create();
  }

  // Saves from before the garden existed get its free pieces on the first visit. Checked per
  // piece, so a bush bought in Butiken before that visit does not hold back the free ones.
  private giveStarterGarden(): void {
    const free = FURNITURE.filter((f) => f.room === 'garden' && isStarter(f));
    SaveService.update((d) => {
      for (const f of free) {
        if (d.furniture.some((i) => i.def === f.id)) continue;
        d.furniture.push({
          uid: newUid(),
          def: f.id,
          x: f.defaultX,
          y: f.defaultY,
        });
      }
    });
  }

  protected bounds() {
    return GARDEN;
  }

  protected drawRoom(): void {
    if (backdrop(this, 'bg_trampoline_field', WHOLE_ROOM)) return;
    const g = this.add.graphics();
    g.fillStyle(0xbfe3ff, 1).fillRect(0, 0, ROOM_WORLD_W, 760);
    g.fillStyle(0x9ad97a, 1).fillRect(0, 760, ROOM_WORLD_W, GAME_HEIGHT - 760);
  }

  protected placeables(): Placeable[] {
    return [];
  }

  // Only furniture pieces live here; RoomScene saves those itself.
  protected savePosition(): void {}

  protected afterBuild(): void {
    this.drawHouse();
    const build = createButton(
      this,
      150,
      GAME_HEIGHT - 80,
      'Bygg huset',
      () => this.openBuilder(),
      {
        width: 260,
      },
    );
    const inside = createButton(
      this,
      GAME_WIDTH - 115,
      GAME_HEIGHT - 80,
      'Gå in',
      () => this.scene.start('Home'),
      { width: 200 },
    );
    this.buttons = [build, inside].map((b) => pin(b).setDepth(40000));
  }

  private drawHouse(): void {
    this.house?.destroy();
    const { container, door } = houseView(this, HOUSE_X, GROUND, houseParts());
    this.house = container.setDepth(HOUSE_DEPTH);
    // Tap the door to go inside.
    const zone = this.add.zone(door.x, door.y, Math.max(door.w, 110), Math.max(door.h, 110));
    zone.setInteractive({ useHandCursor: true }).setData('door', true);
    onTap(zone, () => this.scene.start('Home'));
    container.add(zone);
  }

  // --- house builder ------------------------------------------------------------------------

  private openBuilder(): void {
    this.deselect();
    const first = !this.builder;
    this.builder?.close();
    this.tweens.add({
      targets: this.cameras.main,
      scrollX: 0,
      duration: 300,
      ease: 'Sine.inOut',
    });
    // The house stays bright and in view above the panel, so every choice shows at once.
    const panel = openPanel(this, '', {
      top: PANEL_TOP,
      bottom: PANEL_TOP + 420,
      shade: false,
      animate: first,
      onClose: () => {
        this.builder = undefined;
        this.buttons.forEach((b) => b.setVisible(true));
      },
    });
    this.builder = panel;
    this.buttons.forEach((b) => b.setVisible(false));
    const tabW = 126;
    HOUSE_SLOTS.forEach((s, i) => {
      panel.add(
        createButton(
          this,
          104 + i * (tabW + 6),
          PANEL_TOP + 72,
          s.label,
          () => this.showSlot(s.slot),
          { width: tabW, size: 'tab', tone: s.slot === this.slot ? 'main' : 'light' },
        ),
      );
    });

    const chosen = houseParts()[this.slot].id;
    const parts = HOUSE_PARTS.filter((p) => p.slot === this.slot);
    const perRow = 5;
    parts.forEach((p, i) => {
      const x = 40 + ((GAME_WIDTH - 80) * ((i % perRow) + 0.5)) / perRow;
      const y = PANEL_TOP + 205 + Math.floor(i / perRow) * (TILE + 10);
      panel.add(this.partTile(x, y, p, p.id === chosen));
    });
  }

  private partTile(x: number, y: number, p: HousePart, chosen: boolean) {
    const c = this.add.container(x, y);
    const g = this.add.graphics();
    g.fillStyle(0xfffbfd, 1).fillRoundedRect(-TILE / 2, -TILE / 2, TILE, TILE, 20);
    if (chosen)
      g.lineStyle(8, COLORS.primary, 1).strokeRoundedRect(-TILE / 2, -TILE / 2, TILE, TILE, 20);
    c.add(g);
    if (hasArt(this, p.art))
      c.add(applyHue(artImage(this, 0, 0, p.art, TILE - 16, TILE - 16), p.hue));
    else c.add(this.add.rectangle(0, 0, TILE - 40, TILE - 40, p.color).setStrokeStyle(4, 0x6b4a55));
    c.setSize(TILE, TILE).setInteractive({ useHandCursor: true });
    onTap(c, () => {
      chooseHousePart(p);
      this.drawHouse();
      this.openBuilder();
    });
    return c;
  }

  private showSlot(slot: HouseSlot): void {
    this.slot = slot;
    this.openBuilder();
  }
}
