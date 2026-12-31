import { FONT, GAME_WIDTH } from '../config';
import { ART_FEET, GYM_EQUIPMENT, equipmentArtId, type EquipmentDef } from '../data/gymEquipment';
import { gamePicture, MINIGAMES, WARMUP_GAMES, type MinigameDef } from '../data/minigames';
import { levelOf } from '../services/Difficulty';
import { SaveService, type Position } from '../services/SaveService';
import {
  applyHue,
  artHeight,
  artImage,
  hasArt,
  iconOrEmoji,
  roomPainting,
  visibleBottom,
  visibleBox,
  type VisibleBox,
} from '../ui/art';
import { createButton } from '../ui/Button';
import { iconText } from '../ui/IconText';
import { openPanel, tileShape } from '../ui/Panel';
import { pin } from '../ui/pin';
import { ROW_2 } from '../ui/roomTabs';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { biggerThings, ROOM_WORLD_W, RoomScene, type Placeable } from './RoomScene';

const HALL = { left: 20, top: 90, right: ROOM_WORLD_W - 20 };
const FLOOR_Y = 710; // where the painted floor starts
const { wall: WALL, things: THINGS } = biggerThings(1.25, FLOOR_Y);

// Gymmet: everything gymnastics. Drag the apparatus around; tap one to choose Träna (no medals,
// records untouched) or Tävla. Tävlingsdag and the Uppvärmning games are the buttons on top.
export class GymScene extends RoomScene {
  protected readonly title = 'Gym';
  protected readonly floorRow = FLOOR_Y;
  protected readonly lens = THINGS;

  // The apparatus she played on: back from the game, the room opens there.
  private static played?: string;

  constructor() {
    super('Gym');
  }

  protected bounds() {
    return HALL;
  }

  // Not past the last apparatus, where there is nothing. With one in her hand all the way.
  protected maxScroll(): number {
    const all = super.maxScroll();
    if (this.carrying()) return all;
    const last = Math.max(...this.items().map((o) => this.drawnRect(o).right));
    const end = Math.max(last + 24 - GAME_WIDTH, this.cameras.main.scrollX, 0);
    return Math.min(all, end);
  }

  protected drawRoom(): void {
    if (roomPainting(this, 'bg_gym_hall', FLOOR_Y, WALL)) return;
    this.plainRoom(FLOOR_Y, 0xe8d3b6, 0x6fa8dc);
  }

  protected placeables(): Placeable[] {
    const { gym, owned } = SaveService.get();
    return GYM_EQUIPMENT.filter((e) => !e.price || owned.includes(e.id)).map((def) => {
      const pos = gym.equipment[def.id] ?? { x: def.defaultX, y: def.defaultY };
      const key = this.artKey(def);
      const height = key ? artHeight(this, key, def.width) + (def.minigame ? 50 : 0) : def.height;
      const feet = key ? this.feet(key, def) : undefined;
      return {
        id: def.id,
        width: def.width,
        height,
        x: pos.x,
        y: pos.y,
        build: () => this.equipmentShape(def),
        onTap: def.minigame ? () => this.openGame(def) : undefined,
        reaction: def.minigame ? undefined : 'star',
        flat: def.flat,
        hangs: def.hangs,
        nail: def.hangs,
        sign: def.minigame ? 56 / this.lens.scale : 0,
        shadow: def.hangs ? undefined : def.flat ? def.width : def.width * 1.12, // thick mats lie closer
        box: key ? this.touchBox(key, def, height) : undefined,
        // A beam stands at an angle: its rear foot is on the floor too.
        ground: def.hangs
          ? undefined
          : FLOOR_Y + 10 + (key && def.flat ? this.lies(key, def) : this.depth(feet)),
        feet,
        foot: key
          ? (def.minigame ? -15 : 0) +
            (visibleBottom(this, key) - 0.5) * artHeight(this, key, def.width)
          : def.height / 2,
      };
    });
  }

  // Taps count on the apparatus and its name, not in the empty air above it.
  private touchBox(key: string, def: EquipmentDef, height: number): VisibleBox {
    const art = artHeight(this, key, def.width);
    const seen = visibleBox(this, key);
    const top = (height - art) / 2 - (def.minigame ? 15 : 0);
    return {
      left: seen.left,
      right: seen.right,
      top: (top + seen.top * art) / height,
      bottom: (top + seen.bottom * art + (def.minigame ? 58 : 0)) / height,
    };
  }

  // How far up the picture the rear foot stands from the front one.
  private depth(feet: { y: number }[] = []): number {
    const ys = feet.map((f) => f.y);
    return ys.length ? (Math.max(...ys) - Math.min(...ys)) * this.lens.scale : 0;
  }

  // How far up the picture a thick mat's rear edge lies: all of it but the mat's own thickness.
  private lies(key: string, def: EquipmentDef): number {
    const seen = visibleBox(this, key);
    return (seen.bottom - seen.top) * artHeight(this, key, def.width) * 0.8 * this.lens.scale;
  }

  private feet(key: string, def: EquipmentDef) {
    const h = artHeight(this, key, def.width);
    return ART_FEET[key]?.map(([x, y, w]) => ({
      x: (x - 0.5) * def.width,
      y: (y - 0.5) * h - (def.minigame ? 15 : 0),
      w: w * def.width,
    }));
  }

  protected savePosition(id: string, pos: Position): void {
    SaveService.update((data) => {
      data.gym.equipment[id] = pos;
    });
  }

  protected afterBuild(): void {
    if (GymScene.played) this.lookAt(GymScene.played);
    GymScene.played = undefined;
    pin(this.addMedals()).setDepth(39000);
    const button = (
      x: number,
      label: string,
      icon: string,
      tone: 'main' | 'light',
      run: () => void,
    ) => pin(createButton(this, x, ROW_2, label, run, { width: 334, icon, tone })).setDepth(39000);
    button(187, 'Tävlingsdag', 'trophy_gold', 'main', () =>
      this.scene.start('TeamCompetition', {}),
    );
    button(533, 'Uppvärmning', 'icon_warmup', 'light', () => this.openWarmups());
  }

  private play(game: MinigameDef, practice: boolean, def?: EquipmentDef): void {
    GymScene.played = def?.id;
    this.scene.start(game.scene, {
      gymnastId: SaveService.activeGymnast().id,
      gameId: game.id,
      practice,
      apparatus: def?.id,
      returnTo: 'Gym',
    });
  }

  private status(game: MinigameDef): string {
    const gymnast = SaveService.activeGymnast();
    const best = gymnast.bests[game.id];
    return `Nivå ${levelOf(gymnast, game.id)}${best !== undefined ? `   ·   Rekord ${best} ⭐` : ''}`;
  }

  // What to do on an apparatus: two or three big choices with a line that says what they mean.
  private openGame(def: EquipmentDef): void {
    const game = MINIGAMES.find((g) => g.id === def.minigame);
    if (!game?.available) return;
    const { bonus } = game;
    const choices = [
      {
        label: 'Tävla',
        icon: 'icon_compete',
        text: 'Vinn 🏅 och slå rekord',
        tone: 'main' as const,
        run: () => this.play(game, false, def),
      },
      {
        label: 'Träna',
        icon: 'icon_train',
        text: 'Öva så mycket du vill',
        tone: 'light' as const,
        run: () => this.play(game, true, def),
      },
      ...(bonus
        ? [
            {
              label: bonus.name,
              icon: 'icon_star',
              text: 'Fånga stjärnor i luften',
              tone: 'light' as const,
              run: () => {
                GymScene.played = def.id;
                this.visit(bonus.scene, { apparatus: def.id });
              },
            },
          ]
        : []),
    ];
    const top = 230;
    const first = top + 510;
    const panel = openPanel(this, def.name, { top, bottom: first + choices.length * 176 - 44 });
    const key = this.artKey(def);
    if (key) panel.add(applyHue(artImage(this, GAME_WIDTH / 2, top + 260, key, 330, 230), def.hue));
    panel.add(
      iconText(
        this,
        GAME_WIDTH / 2,
        top + 415,
        `${SaveService.activeGymnast().name}   ·   ${this.status(game)}`,
        {
          size: 30,
          color: theme.secondaryKey,
          maxWidth: 600,
        },
      ),
    );
    choices.forEach((c, i) => {
      const y = first + i * 176;
      panel.add(
        createButton(this, GAME_WIDTH / 2, y, c.label, c.run, {
          width: 440,
          icon: c.icon,
          tone: c.tone,
        }),
        iconText(this, GAME_WIDTH / 2, y + 78, c.text, { size: 27, maxWidth: 600 }),
      );
    });
  }

  // The quick games, one row each with her record.
  private openWarmups(): void {
    const top = 200;
    const rowH = 134;
    const first = top + 215;
    const panel = openPanel(this, 'Uppvärmning', {
      top,
      bottom: first + WARMUP_GAMES.length * rowH - 30,
    });
    WARMUP_GAMES.forEach((game, i) => {
      const y = first + i * rowH;
      const w = GAME_WIDTH - 110;
      const hit = this.add
        .zone(GAME_WIDTH / 2, y, w, rowH - 14)
        .setInteractive({ useHandCursor: true });
      onTap(hit, () => this.play(game, false));
      panel.add(
        tileShape(this, GAME_WIDTH / 2, y, w, rowH - 14, { shadow: true }),
        hit,
        iconOrEmoji(this, 122, y, gamePicture(game), game.icon, 88),
        iconText(this, 186, y - 22, game.name, { size: 34, originX: 0, maxWidth: 440 }),
        iconText(this, 186, y + 26, this.status(game), {
          size: 26,
          originX: 0,
          color: theme.secondaryKey,
          maxWidth: 440,
        }),
      );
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
        // Its name on a small sign just under the apparatus' visible bottom.
        const bottom = img.y + (visibleBottom(this, key) - 0.5) * img.displayHeight;
        children.push(
          iconText(this, 0, bottom + 30, def.name, { size: 24 / this.lens.scale, pill: true }),
        );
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
          .text(0, def.height / 2 - 4, 'Välj', {
            fontFamily: FONT,
            fontSize: '22px',
            color: '#ffffff',
          })
          .setOrigin(0.5, 1),
      );
    }
    return children;
  }
}
