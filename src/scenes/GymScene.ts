import { FONT } from '../config';
import { GYM_EQUIPMENT, equipmentArtId, type EquipmentDef } from '../data/gymEquipment';
import { MINIGAMES } from '../data/minigames';
import { SaveService, type Position } from '../services/SaveService';
import { applyHue, artHeight, hasArt, roomPainting, visibleBottom } from '../ui/art';
import { iconText } from '../ui/IconText';
import { ROOM_WORLD_W, RoomScene, type Placeable } from './RoomScene';

const HALL = { left: 20, top: 90, right: ROOM_WORLD_W - 20 };
const FLOOR_Y = 710; // where the painted floor starts

// Mitt gym: the team's training hall. Drag the apparatus around; tap one to practise its
// minigame (no medals, records untouched).
export class GymScene extends RoomScene {
  protected readonly title = 'Mitt gym';

  constructor() {
    super('Gym');
  }

  protected bounds() {
    return HALL;
  }

  protected drawRoom(): void {
    if (roomPainting(this, 'bg_gym_hall', FLOOR_Y, this.lens)) return;
    this.plainRoom(FLOOR_Y, 0xe8d3b6, 0x6fa8dc);
  }

  protected placeables(): Placeable[] {
    const { gym, owned } = SaveService.get();
    return GYM_EQUIPMENT.filter((e) => !e.price || owned.includes(e.id)).map((def) => {
      const pos = gym.equipment[def.id] ?? { x: def.defaultX, y: def.defaultY };
      const key = this.artKey(def);
      const height = key ? artHeight(this, key, def.width) + (def.minigame ? 50 : 0) : def.height;
      return {
        id: def.id,
        width: def.width,
        height,
        x: pos.x,
        y: pos.y,
        build: () => this.equipmentShape(def),
        onTap: def.minigame ? () => this.practise(def.minigame) : undefined,
        flat: def.flat,
        ground: FLOOR_Y + 10,
        foot: key
          ? (def.minigame ? -15 : 0) +
            (visibleBottom(this, key) - 0.5) * artHeight(this, key, def.width)
          : def.height / 2,
      };
    });
  }

  protected savePosition(id: string, pos: Position): void {
    SaveService.update((data) => {
      data.gym.equipment[id] = pos;
    });
  }

  private practise(minigameId: string): void {
    const game = MINIGAMES.find((g) => g.id === minigameId);
    if (!game?.available) return;
    this.scene.start(game.scene, {
      gymnastId: SaveService.activeGymnast().id,
      practice: true,
      returnTo: 'Gym',
    });
  }

  // Delivered equipment art is `equip_<id without eq_>`.
  private artKey(def: EquipmentDef): string | null {
    const key = equipmentArtId(def);
    return hasArt(this, key) ? key : null;
  }

  private equipmentShape(def: EquipmentDef): Phaser.GameObjects.GameObject[] {
    const key = this.artKey(def);
    if (key) {
      const img = this.add.image(0, def.minigame ? -15 : 0, key);
      img.setScale(def.width / img.width);
      applyHue(img, def.hue);
      const children: Phaser.GameObjects.GameObject[] = [img];
      if (def.minigame) {
        // A small "Träna" pill just under the apparatus' visible bottom.
        const bottom = img.y + (visibleBottom(this, key) - 0.5) * img.displayHeight;
        children.push(...this.practicePill(bottom + 6));
      }
      return children;
    }
    const shape = this.add
      .rectangle(0, 0, def.width, def.height, def.color)
      .setStrokeStyle(4, 0x000000, 0.25);
    // Low equipment has room for one line only.
    const low = def.height < 100;
    const label = this.add
      .text(0, low ? 0 : -6, def.name, {
        fontFamily: FONT,
        fontSize: '30px',
        color: '#ffffff',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    const children: Phaser.GameObjects.GameObject[] = [shape, label];
    if (def.minigame && !low) {
      children.push(
        this.add
          .text(0, def.height / 2 - 4, 'Träna', {
            fontFamily: FONT,
            fontSize: '22px',
            color: '#ffffff',
          })
          .setOrigin(0.5, 1),
      );
    }
    return children;
  }

  private practicePill(top: number): Phaser.GameObjects.GameObject[] {
    return [iconText(this, 0, top + 24, 'Träna', { size: 24 / this.lens.scale, pill: true })];
  }
}
