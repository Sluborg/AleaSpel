import { COLORS } from '../config';
import { roomPainting } from '../ui/art';
import { roomTabs } from '../ui/roomTabs';
import { ROOM_WORLD_W, RoomScene, type Placeable } from './RoomScene';

const ROOM = { left: 20, top: 90, right: ROOM_WORLD_W - 20 };
const FLOOR_Y = 830; // where the painted floor starts

// Huset, Mitt rum: the gymnast's own room. Furniture pieces from the save (free ones, bought ones taken
// out of Lådan); drag to move, tap for what to do with a piece. Trädgården (GardenScene) has no way
// in for now, see CLOSED_ROOMS in data/furniture.ts.
export class HomeScene extends RoomScene {
  protected readonly title = '';
  protected readonly floorRow = FLOOR_Y;
  protected readonly furnitureRoom = 'house' as const;

  constructor() {
    super('Home');
  }

  protected bounds() {
    return ROOM;
  }

  protected drawRoom(): void {
    if (roomPainting(this, 'bg_house_room', FLOOR_Y, this.lens)) return;
    this.plainRoom(FLOOR_Y, COLORS.wall, COLORS.floor);
  }

  protected afterBuild(): void {
    roomTabs(this, (key) => this.swapTo(key));
  }

  protected placeables(): Placeable[] {
    return [];
  }

  // Only furniture pieces live here; RoomScene saves those itself.
  protected savePosition(): void {}
}
