import type Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import { FEET } from '../data/wardrobe';
import { Cloud, cloudWords, type Friend } from '../services/Cloud';
import { guestSave } from '../services/Guest';
import { SaveService, type SaveData } from '../services/SaveService';
import { backdrop, groundShadow } from '../ui/art';
import { arrowButton, createButton } from '../ui/Button';
import { GymnastView } from '../ui/GymnastView';
import { askPart, friendName, openHellos } from '../ui/hellos';
import { iconText } from '../ui/IconText';
import { toast } from '../ui/toast';
import { BaseScene } from './BaseScene';

const MID = GAME_WIDTH / 2;
const VIEW_Y = 555;
const VIEW_H = 700;

// A friend's team, as it was saved when she came. From here she visits the friend's rooms.
export class FriendScene extends BaseScene {
  private friend?: Friend;
  private save?: SaveData;
  private index = 0;
  private busy = false;
  private layer?: Phaser.GameObjects.Container;

  constructor() {
    super('Friend');
  }

  create(data: { friend?: Friend }): void {
    // Without a friend she comes back from the rooms: the same one, as she left it.
    if (data.friend) this.save = undefined;
    this.friend = data.friend ?? this.friend;
    this.sys.settings.data = {}; // Phaser would give her the friend from the list again
    this.busy = false;
    this.layer = undefined;
    this.cameras.main.setBackgroundColor(COLORS.background);
    backdrop(this, 'bg_welcome');
    this.addBackButton('Friends');
    const { friend } = this;
    if (!friend) return void this.scene.start('Friends');
    this.addTitle(`Hos ${friendName(friend)}`);
    // Always there, also when the friend's game cannot be shown.
    createButton(this, MID, 1200, 'Ta bort', () => askPart(this, friend, () => this.part()), {
      width: 170,
      tone: 'light',
      size: 'tab',
    });
    if (this.save) return this.build();
    const wait = iconText(this, MID, 600, 'Hämtar…', { size: 38, pill: true });
    Cloud.visit(friend.id)
      .then(({ save }) => {
        if (!wait.scene) return;
        const manifest = this.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined;
        const guest = guestSave(save, manifest);
        if (guest === 'newer') return void wait.setText(cloudWords({ message: 'newer' }));
        wait.destroy();
        this.save = guest;
        this.index = guest.gymnasts.findIndex((g) => g.id === guest.activeGymnastId);
        this.build();
      })
      .catch((err: unknown) => wait.scene && wait.setText(cloudWords(err)));
  }

  private build(): void {
    const { save, friend } = this;
    if (!save || !friend) return;
    this.layer?.destroy();
    const layer = (this.layer = this.add.container(0, 0));
    const n = save.gymnasts.length;
    const gymnast = save.gymnasts[this.index] ?? save.gymnasts[0];
    layer.add(groundShadow(this, MID, VIEW_Y + VIEW_H * FEET + 8, 230));
    const view = new GymnastView(this, MID, VIEW_Y, VIEW_H, gymnast);
    layer.add(view);
    layer.add(iconText(this, MID, 935, gymnast.name, { size: 38, pill: true, maxWidth: 420 }));
    if (n > 1)
      for (const dir of [-1, 1] as const)
        layer.add(
          arrowButton(this, dir < 0 ? 75 : GAME_WIDTH - 75, VIEW_Y, dir, () => {
            this.index = (this.index + dir + n) % n;
            this.build();
          }),
        );
    layer.add([
      createButton(this, MID - 170, 1060, 'Gå in', () => this.goIn(save), {
        width: 320,
        icon: 'icon_my_room',
      }),
      createButton(this, MID + 170, 1060, 'Skicka', () => openHellos(this, friend), {
        width: 320,
        tone: 'light',
        icon: 'icon_heart',
      }),
    ]);
  }

  private part(): void {
    if (this.busy || !this.friend) return;
    this.busy = true;
    Cloud.part(this.friend.id).then(
      () => this.scene.isActive() && this.scene.start('Friends'),
      (err: unknown) => {
        this.busy = false;
        if (this.scene.isActive()) toast(this, cloudWords(err));
      },
    );
  }

  private goIn(save: SaveData): void {
    SaveService.visit(save, friendName(this.friend));
    this.visit('Home');
  }
}
