import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, BLEED } from '../config';
import { SaveService, type Position } from '../services/SaveService';
import { hasArt, roomPainting, visibleBox } from '../ui/art';
import { createButton, paint } from '../ui/Button';
import { CONFETTI, confettiBit } from '../ui/effects';
import { iconText } from '../ui/IconText';
import theme from '../ui/theme.json';
import { GymnastView } from '../ui/GymnastView';
import { PetView } from '../ui/PetView';
import { petSpecies } from '../data/pets';
import type { FurnitureDef } from '../data/furniture';
import { trophyView } from '../ui/trophy';
import { openPanel, panelText } from '../ui/Panel';
import { pin } from '../ui/pin';
import { onTap } from '../ui/tap';
import { toast } from '../ui/toast';
import { SOUNDS, type SoundId } from '../data/sounds';
import { Sound } from '../services/Sound';
import { ROOM_WORLD_W, RoomScene, type Placeable } from './RoomScene';

const GYM_DOOR = 'ext_door_1';
const DOOR_X = ROOM_WORLD_W - 360; // door centre, in the middle of the last wall
const DOOR_H = 380; // visible door height: clearly taller than the gymnast (GYMNAST_H)

const ROOM = { left: 20, top: 90, right: ROOM_WORLD_W - 20 };
const FLOOR_Y = 655; // where the painted floor starts
const ROW_2 = 204; // buttons under the title and Lådan: the floor stays free
const GYMNAST_H = 320; // pets are drawn to scale next to the gymnast (PetSpecies.roomSize)
const GYMNAST_KEY = 'gymnast'; // her spot is kept with the pets' spots

// Klubbstugan: the team's club house, joined to the gym. The team's pets live here (drag them
// around, tap one to say hi and visit it), the active gymnast hangs out, and a door leads to the gym.
export class ClubhouseScene extends RoomScene {
  protected readonly title = 'Klubbstugan';
  protected readonly furnitureRoom = 'clubhouse' as const;

  constructor() {
    super('Clubhouse');
  }

  protected bounds() {
    return ROOM;
  }

  protected drawRoom(): void {
    if (!roomPainting(this, 'bg_clubhouse_room', FLOOR_Y, this.lens))
      this.plainRoom(FLOOR_Y, 0xf7d9c4, 0xd9a27a);
    // The door to the gym on the right wall: the house door art standing on the floor line, or a
    // drawn door as the fallback.
    const { scale } = this.lens;
    const [x, y] = [this.drawnX(DOOR_X), this.drawnY(FLOOR_Y)];
    if (hasArt(this, GYM_DOOR)) {
      // Scale so the visible door (not the art's transparent margin) is DOOR_H tall.
      const box = visibleBox(this, GYM_DOOR);
      const img = this.add.image(x, y, GYM_DOOR).setOrigin(0.5, box.bottom);
      img.setScale((DOOR_H * scale) / ((box.bottom - box.top) * img.height));
    } else {
      const door = this.add.graphics({ x, y }).setScale(scale);
      door.fillStyle(0x8fd36b, 1).fillRoundedRect(-60, -250, 120, 250, 12);
      door.fillStyle(0x4a7a2a, 1).fillCircle(30, -120, 8);
    }
  }

  private gymnastView?: GymnastView;
  private party?: Phaser.GameObjects.Container;
  private festButton?: Phaser.GameObjects.Container;

  protected afterBuild(): void {
    this.party = undefined;
    // Lagfest: unlocked by the team's first cup from Tävlingsdag.
    const unlocked = SaveService.get().team.trophies.length > 0;
    const fest = createButton(
      this,
      GAME_WIDTH - 112,
      ROW_2,
      'Fest',
      () =>
        unlocked
          ? this.toggleParty()
          : toast(this, 'Vinn en pokal på Tävlingsdag, så får laget ha fest! 🏆'),
      { width: 200, tone: unlocked ? 'main' : 'light', icon: 'icon_party' },
    );
    this.festButton = fest;
    pin(fest).setDepth(40000);

    // A sign over the door, so it reads as the way to the gym.
    const doorX = this.drawnX(DOOR_X);
    const doorH = DOOR_H * this.lens.scale;
    const floor = this.drawnY(FLOOR_Y);
    iconText(this, doorX, floor - doorH - 30, 'Gymmet', { size: 28, pill: true });
    const door = this.add
      .zone(doorX, floor - doorH / 2, 170, doorH)
      .setInteractive({ useHandCursor: true });
    door.setData('door', true);
    onTap(door, () => this.visit('Gym'));

    // No pet yet: a fixed button left of Fest.
    if (!SaveService.get().pets.length) {
      const get = createButton(this, 190, ROW_2, 'Hämta ett djur', () => this.visit('Pets'), {
        width: 340,
      });
      pin(get).setDepth(40000);
    }
  }

  // The button's word; its picture makes room for the longer one.
  private festWord(word: 'Fest' | 'Stoppa'): void {
    const text = this.festButton?.getAt<Phaser.GameObjects.Text>(1);
    const icon = this.festButton?.list[2] as Phaser.GameObjects.Image | undefined;
    text?.setText(word).setX(icon && word === 'Fest' ? (icon.displayWidth + 8) / 2 : 0);
    icon?.setVisible(word === 'Fest');
  }

  // Lagfest: lights down, disco spots, confetti, the gymnast in her Fest look dances and the pets
  // hop. The same button (Stoppa) ends it.
  private toggleParty(): void {
    if (this.party) return this.endParty();
    const gymnast = SaveService.activeGymnast();
    this.gymnastView?.refresh(gymnast, 'fest');
    const party = this.add.container(0, 0).setDepth(30000);
    this.party = party;
    this.festWord('Stoppa');
    const dark = this.add
      .rectangle(0, -BLEED, GAME_WIDTH, GAME_HEIGHT + 2 * BLEED, paint(theme.night), 0.45)
      .setOrigin(0);
    party.add(dark);
    CONFETTI.forEach((c, i) => {
      const spot = this.add.image(120 + i * 120, 500, this.spotlight()).setTint(c);
      spot.setDisplaySize(400, 260).setAlpha(0.4).setBlendMode('ADD');
      party.add(spot);
      this.tweens.add({
        targets: spot,
        x: { from: 80 + i * 60, to: GAME_WIDTH - 80 - i * 40 },
        y: { from: 420 + (i % 2) * 300, to: 1100 - (i % 3) * 200 },
        duration: 1200 + i * 250,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
    });
    const confetti = this.time.addEvent({
      delay: 120,
      loop: true,
      callback: () => party.add(confettiBit(this, 0)),
    });
    party.setData('confetti', confetti);
    pin(party);
    // Dance: the gymnast cycles happy moves, pets hop to the beat.
    const dance = ['happy', 'arms_up', 'star', 'jump'];
    let step = 0;
    const next = (): void => {
      if (this.party !== party || !this.gymnastView?.scene) return;
      void this.gymnastView.play(dance[step++ % dance.length]).then(next);
    };
    next();
    for (const obj of this.children.list) {
      if (!(obj instanceof Phaser.GameObjects.Container)) continue;
      const id = obj.getData('id') as string | undefined;
      if (!id?.startsWith('pet:') || id === `pet:${GYMNAST_KEY}`) continue;
      this.tweens.add({
        targets: obj,
        y: obj.y - 40,
        duration: 260,
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 250),
        ease: 'Sine.out',
      });
      obj.setData('partyY', obj.y);
    }
  }

  // A soft round light (white in the middle, fading out), made once.
  private spotlight(): string {
    const key = 'spotlight';
    if (this.textures.exists(key)) return key;
    const t = this.textures.createCanvas(key, 128, 128)!;
    const g = t.context.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.4)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    t.context.fillStyle = g;
    t.context.fillRect(0, 0, 128, 128);
    t.refresh();
    return key;
  }

  private endParty(): void {
    const party = this.party;
    this.party = undefined;
    this.festWord('Fest');
    (party?.getData('confetti') as Phaser.Time.TimerEvent | undefined)?.remove();
    // Looping disco and confetti tweens outlive their targets unless killed first.
    if (party) this.tweens.killTweensOf(party.list);
    party?.destroy();
    this.gymnastView?.stopMove();
    void this.gymnastView?.play('idle');
    this.gymnastView?.refresh(SaveService.activeGymnast(), 'chill');
    for (const obj of this.children.list) {
      if (!(obj instanceof Phaser.GameObjects.Container)) continue;
      const y = obj.getData('partyY') as number | undefined;
      if (y === undefined) continue;
      this.tweens.killTweensOf(obj);
      obj.setY(y).setData('partyY', undefined);
    }
  }

  // The Prisskåp shows how many cups the team has won and opens the trophy shelf.
  protected furnitureExtras(def: FurnitureDef): Phaser.GameObjects.GameObject[] {
    if (def.action !== 'trophies') return [];
    const count = SaveService.get().team.trophies.length;
    if (!count) return [];
    return [
      iconText(this, def.width / 2 - 14, -60, String(count), {
        size: 24 / this.lens.scale,
        pill: true,
      }),
    ];
  }

  protected furnitureAction(def: FurnitureDef) {
    if (def.action !== 'trophies') return undefined;
    return { label: 'Visa pokaler', run: () => this.openTrophies() };
  }

  private openTrophies(): void {
    this.deselect();
    // Best first (gold, silver, bronze), newest first within each.
    const trophies = [...SaveService.get().team.trophies]
      .reverse()
      .sort((a, b) => a.place - b.place);
    const panel = openPanel(this, 'Prisskåpet', {
      bottom:
        trophies.length > 16 ? 1210 : 700 + Math.max(0, Math.ceil(trophies.length / 4) - 2) * 190,
    });
    if (!trophies.length) {
      panel.add(
        panelText(
          this,
          GAME_WIDTH / 2,
          460,
          'Inga pokaler än.\n\nVinn en plats på pallen\npå Tävlingsdag!',
          36,
        ),
      );
    }
    const perRow = 4;
    const cell = (GAME_WIDTH - 120) / perRow;
    trophies.slice(0, 16).forEach((t, i) => {
      const x = 60 + cell * ((i % perRow) + 0.5);
      const y = 380 + Math.floor(i / perRow) * 190;
      const [, month, day] = t.date.split('-').map(Number);
      panel.add(
        trophyView(this, x, y, 135, t.place),
        panelText(this, x, y + 88, `${day}/${month}`, 26),
      );
    });
    if (trophies.length > 16)
      panel.add(panelText(this, GAME_WIDTH / 2, 1150, `+ ${trophies.length - 16} till`, 30));
  }

  protected placeables(): Placeable[] {
    const { clubhouse, pets } = SaveService.get();
    // The active gymnast hangs out here too: drag her, tap her to change her clothes.
    const gymnast = SaveService.activeGymnast();
    const gPos = clubhouse.pets[GYMNAST_KEY] ?? { x: 230, y: FLOOR_Y + 130 };
    const gymnastItem: Placeable = {
      id: `pet:${GYMNAST_KEY}`,
      width: 150,
      height: GYMNAST_H,
      x: gPos.x,
      y: gPos.y,
      foot: GYMNAST_H * 0.47,
      shadow: 120,
      build: () => {
        const view = new GymnastView(this, 0, 0, GYMNAST_H, gymnast, 'chill');
        this.gymnastView = view;
        void view.play('idle');
        this.children.remove(view); // the room container owns it
        return [view];
      },
      onSelect: () => {
        if (this.party) return;
        Sound.play('sparkle');
        void this.gymnastView?.play('happy').then(() => this.gymnastView?.play('idle'));
      },
      action: { label: `Klä om ${gymnast.name}`, run: () => this.visit('AvatarEditor') },
    };
    const petItems = pets.map((pet, i): Placeable => {
      const size = Math.round(GYMNAST_H * petSpecies(pet.species).roomSize);
      const pos = clubhouse.pets[pet.id] ?? {
        x: 480 + (i % 3) * 230,
        y: 1000 + Math.floor(i / 3) * 210,
      };
      let view: PetView | undefined;
      return {
        id: `pet:${pet.id}`,
        width: size * 0.7,
        height: size * 0.9,
        x: pos.x,
        y: pos.y,
        build: () => {
          view = new PetView(this, 0, 0, size, pet.species, pet.color, pet);
          this.children.remove(view); // the room container owns it
          const name = iconText(this, 0, size * 0.45 + 34, pet.name, {
            size: 24 / this.lens.scale,
            pill: true,
          });
          return [view, name];
        },
        foot: size * 0.47,
        onSelect: () => {
          Sound.play(pet.species in SOUNDS ? (pet.species as SoundId) : 'sparkle');
          void view?.reactToCare('pet');
        },
        action: {
          label: `Lek med ${pet.name}`,
          run: () => this.visit('Pets', { petId: pet.id }),
        },
      };
    });
    return [gymnastItem, ...petItems];
  }

  protected savePosition(id: string, pos: Position): void {
    SaveService.update((data) => {
      if (id.startsWith('pet:')) data.clubhouse.pets[id.slice(4)] = pos;
    });
  }
}
