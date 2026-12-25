import { COLORS } from '../config';
import { SaveService, type Position } from '../services/SaveService';
import { roomPainting } from '../ui/art';
import { roomTabs } from '../ui/roomTabs';
import { ROOM_WORLD_W, RoomScene, type Placeable } from './RoomScene';

const ROOM = { left: 20, top: 90, right: ROOM_WORLD_W - 20 };
const FLOOR_Y = 830; // where the painted floor starts
const GYMNAST_H = 400; // 1.4 m, as in Lagrummet
const FEET_Y = 1406; // on the free floor in front of the furniture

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

  // It is her room: she is in it. RoomScene saves the furniture itself; where she stands is not saved.
  protected placeables(): Placeable[] {
    const g = SaveService.activeGymnast();
    const at = this.stood('she') ?? { x: 844, y: FEET_Y - GYMNAST_H * 0.47 };
    return [this.gymnastItem(g, GYMNAST_H, at).item];
  }

  protected savePosition(_id: string, pos: Position): void {
    this.standAt('she', pos);
  }
}
