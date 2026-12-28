import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, BLEED } from '../config';
import { teamInRoom } from '../services/AssetStream';
import { SaveService, type Gymnast, type Position } from '../services/SaveService';
import { roomPainting } from '../ui/art';
import { createButton, paint } from '../ui/Button';
import { CONFETTI, confettiBit } from '../ui/effects';
import { iconText } from '../ui/IconText';
import theme from '../ui/theme.json';
import { GymnastView } from '../ui/GymnastView';
import { PetView } from '../ui/PetView';
import { petSpecies } from '../data/pets';
import { FURNITURE } from '../data/furniture';
import { pin } from '../ui/pin';
import { roomTabs, ROW_2 } from '../ui/roomTabs';
import { toast } from '../ui/toast';
import { SOUNDS, type SoundId } from '../data/sounds';
import { Sound } from '../services/Sound';
import { VISITED } from './BaseScene';
import { biggerThings, ROOM_WORLD_W, RoomScene, type Placeable } from './RoomScene';

const ROOM = { left: 20, top: 90, right: ROOM_WORLD_W - 20 };
const FLOOR_Y = 655; // the floor in room units (spots in the save)
// The same wall as in Mitt rum (its floor starts at row 830). The things here are 230 px per metre
// and those in Mitt rum 290 (data/furniture.ts): drawn that much bigger, a sofa is as big in both.
const PAINTED_FLOOR = 830;
const BIGGER = 290 / 230;
const { wall: WALL, things: THINGS } = biggerThings(BIGGER, FLOOR_Y, PAINTED_FLOOR);
const SILLS = {
  row: FLOOR_Y - (PAINTED_FLOOR - 676) / BIGGER,
  from: 115 / BIGGER,
  to: 605 / BIGGER,
  every: 720 / BIGGER,
};
const GYMNAST_H = 320; // pets are drawn to scale next to the gymnast (PetSpecies.roomSize)
// Where the pets sit until she moves them: the floor under each one's feet. Clear of the first
// furniture, and the front ones far enough down that a pony's ears stay under the names behind it.
const PET_SPOTS = [
  [400, 1430],
  [690, 1450],
  [975, 1450],
  [160, 1450],
  [1260, 1450],
  [1120, 1230],
];
// Then where the floor is emptiest, the same spot every time.
const MORE_SPOTS = [1450, 1330, 1210].flatMap((y, row) =>
  Array.from({ length: 13 }, (_, i) => [150 + i * 150 + (row % 2) * 70, y]),
);
function petSpot(i: number): number[] {
  while (PET_SPOTS.length <= i) {
    const room = (s: number[]) =>
      Math.min(...PET_SPOTS.map((p) => Math.hypot(p[0] - s[0], (p[1] - s[1]) * 1.5)));
    PET_SPOTS.push(MORE_SPOTS.reduce((best, s) => (room(s) > room(best) + 1 ? s : best)));
  }
  return PET_SPOTS[i];
}
// Where the gymnasts stand until she moves them: side by side, so all three are in sight when they dance.
// Their own spots are kept with the pets', by id.
const SPOTS: Position[] = [
  { x: 790, y: 900 },
  { x: 980, y: 850 },
  { x: 1170, y: 850 },
];
// More of them for a big team, the closest to the others first. Only where no furniture stands.
const FREE_SPOTS: Position[] = [860, 900, 960, 1060, 1160]
  .flatMap((y) => Array.from({ length: 23 }, (_, i) => ({ x: 380 + i * 75, y })))
  .sort((a, b) => fromTheMiddle(a) - fromTheMiddle(b));
function fromTheMiddle(s: Position): number {
  return Math.abs(s.x - SPOTS[1].x) + Math.abs(s.y - 860);
}
const NEAR = 110; // she gives another one she did not choose to stand by this much room
const HIDDEN = 28; // so close only one of them is seen
// Before each had a spot of her own there was one, for the active gymnast.
const OLD_KEY = 'gymnast';

const NEW_PET = 'new'; // VISITED, when she went to get one

// Huset, Lagrummet: the team's room, next door to Mitt rum. The team's pets live here (drag them
// around, tap one to say hi and visit it), the active gymnast hangs out, the cups stand here and it
// is where the team has its party.
export class ClubhouseScene extends RoomScene {
  protected readonly title = '';
  protected readonly floorRow = FLOOR_Y;
  protected readonly furnitureRoom = 'clubhouse' as const;
  protected readonly lens = THINGS;
  protected readonly sills = SILLS;

  constructor() {
    super('Clubhouse');
  }

  protected bounds() {
    return ROOM;
  }

  protected drawRoom(): void {
    if (!roomPainting(this, 'bg_team_room', PAINTED_FLOOR, WALL))
      this.plainRoom(FLOOR_Y, 0xe3d3f5, 0xf2bd92);
  }

  // Where each was last time, in her own room and in a friend's.
  private static rooms = new WeakMap<object, Map<string, Position>>();
  private gymnasts: (() => GymnastView | undefined)[] = []; // the active one first
  private team: Gymnast[] = []; // who they are
  private party?: Phaser.GameObjects.Container;
  private festButton?: Phaser.GameObjects.Container;
  private petButton?: Phaser.GameObjects.Container; // only before the first pet

  protected afterBuild(): void {
    this.party = undefined;
    this.petButton = undefined;
    // Lagfest: unlocked by the team's first cup from Tävlingsdag.
    const unlocked = SaveService.visiting || SaveService.get().team.trophies.length > 0;
    const fest = createButton(
      this,
      GAME_WIDTH - 112,
      ROW_2,
      'Fest',
      () =>
        unlocked
          ? this.toggleParty()
          : toast(this, 'Vinn en pokal på Tävlingsdag i gymmet, så får laget ha fest! 🏆'),
      { width: 200, tone: unlocked ? 'main' : 'light', icon: 'icon_party' },
    );
    this.festButton = fest;
    roomTabs(this, (key) => this.swapTo(key));
    pin(fest).setDepth(40000);

    // No pet yet: a fixed button left of Fest.
    if (!SaveService.get().pets.length && !SaveService.visiting) {
      const get = createButton(
        this,
        182,
        ROW_2,
        'Hämta ett djur',
        () => {
          this.registry.set(VISITED, NEW_PET);
          this.visit('Pets', { adopt: true });
        },
        {
          width: 324,
        },
      );
      this.petButton = pin(get).setDepth(40000);
    }
  }

  // The button's word; its picture makes room for the longer one.
  private festWord(word: 'Fest' | 'Stoppa'): void {
    const text = this.festButton?.getAt<Phaser.GameObjects.Text>(1);
    const icon = this.festButton?.list[2] as Phaser.GameObjects.Image | undefined;
    text?.setText(word).setX(icon && word === 'Fest' ? (icon.displayWidth + 8) / 2 : 0);
    icon?.setVisible(word === 'Fest');
  }

  // Back from a pet the room opens at the pet, also when she just got it.
  protected opensAt(): string {
    const visited = this.registry.get(VISITED) as string | undefined;
    this.registry.remove(VISITED);
    const id = visited === NEW_PET ? `pet:${SaveService.get().pets.at(-1)?.id}` : visited;
    return id && this.items().some((o) => o.getData('id') === id) ? id : super.opensAt();
  }

  protected get look(): string {
    return this.party ? 'fest' : super.look;
  }

  // They go back to their places first.
  protected busy(): boolean {
    return !!this.party || super.busy();
  }

  protected dances(obj: Phaser.GameObjects.Container): boolean {
    return !!this.party && /^(gymnast|pet):/.test(String(obj.getData('id')));
  }

  // Lagfest: lights down, disco spots, confetti, the team dances in Fest looks and the pets hop.
  // The same button (Stoppa) ends it.
  private toggleParty(): void {
    if (this.party) return this.endParty();
    this.dressTeam('fest');
    const party = this.add.container(0, 0).setDepth(30000);
    this.party = party;
    this.festWord('Stoppa');
    this.lookTo(this.gather(), 450);
    // Dusk and moving lights on the wall and the floor, behind the guests: nobody is dark or pale.
    const dark = this.add
      .rectangle(0, -BLEED, GAME_WIDTH, GAME_HEIGHT + 2 * BLEED, paint(theme.night), 0.45)
      .setOrigin(0);
    const lights = this.add.container(0, 0, [dark]).setDepth(9999);
    CONFETTI.forEach((c, i) => {
      const spot = this.add.image(120 + i * 120, 500, this.spotlight()).setTint(c);
      spot.setDisplaySize(400, 260).setAlpha(0.4).setBlendMode('ADD');
      lights.add(spot);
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
    pin(lights);
    party.setData({ confetti, lights });
    this.sortByDepth();
    pin(party);
    this.petButton?.setVisible(false);
    // Dance: the gymnast cycles happy moves, pets hop to the beat.
    const dance = ['happy', 'arms_up', 'star', 'jump'];
    this.gymnasts.forEach((find, i) => {
      let step = i;
      const next = (): void => {
        const view = find();
        if (this.party !== party || !view?.scene) return;
        void view.play(dance[step++ % dance.length]).then(next);
      };
      next();
    });
    // The animal hops inside its place in the room, so the place can be moved and saved meanwhile.
    for (const pet of this.dancers()) {
      this.tweens.add({
        targets: pet,
        y: -40,
        duration: 260,
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 250),
        ease: 'Sine.out',
      });
    }
  }

  // The dusk lies on the wall and the floor, under everything in the room: nothing of hers goes dark.
  protected override sortByDepth(): void {
    super.sortByDepth();
    const lights = this.party?.getData('lights') as Phaser.GameObjects.Container | undefined;
    lights?.setDepth(Math.min(9999, ...this.items().map((o) => o.depth - 0.1)));
  }

  // The team dances together: who stands far away comes to the active one, and goes back afterwards.
  // Gives the middle of them.
  private gather(): number {
    this.landAll();
    const from = this.places();
    this.aside();
    const team = this.gymnasts.flatMap((find) => find()?.parentContainer ?? []);
    const middle = (xs: number[]) => (Math.min(...xs) + Math.max(...xs)) / 2;
    const at = team.map((o) => o.x);
    if (Math.max(...at) - Math.min(...at) < GAME_WIDTH - 200) {
      this.walk(from);
      return middle(at);
    }
    const [first, ...others] = team;
    const step = 190 * this.lens.scale;
    const room = this.maxScroll() + GAME_WIDTH;
    // Beside her, on the floor: she may be up on a shelf.
    const under = this.carrier(first);
    const foot = Math.max(this.footOf(first), under ? this.footOf(under) : 0, this.floorRow + 40);
    // One on each side, or both on the same when she stands by the wall, a step further away from
    // something tall that would hide them. Whoever is most to the left goes to the left.
    const x = (n: number) => first.x + n * step;
    const sides = [
      [-1, 1],
      [1, 2],
      [-2, -1],
      [-1, 2],
      [-2, 1],
      [2, 3],
      [-3, -2],
      [1, 3],
      [-3, -1],
    ];
    const inRoom = sides.filter((s) => s.every((n) => x(n) > step / 2 && x(n) < room - step / 2));
    others.sort((a, b) => a.x - b.x);
    const side = inRoom.find((s) => s.every((n) => !this.hides(x(n), foot))) ?? inRoom[0];
    others.forEach((o, i) => {
      const back = { x: o.x, y: o.y };
      const y = o.y + (foot - this.footOf(o)) * this.lens.scale;
      o.setPosition(first.x + side[i] * step, y);
      o.setData({ back, moved: false }); // her place in the save stays
    });
    this.sortByDepth();
    this.aside(undefined, others);
    const dance = middle(team.map((o) => o.x));
    this.walk(from);
    return dance;
  }

  // Would more than the feet of a girl who stands there be behind a piece of furniture?
  private hides(x: number, foot: number): boolean {
    return this.items().some((o) => {
      if (!/^furn:/.test(String(o.getData('id'))) || this.footOf(o) <= foot) return false;
      const r = this.drawnRect(o);
      const shin = this.drawnY(foot - GYMNAST_H * 0.15);
      return x > r.left - 20 && x < r.right + 20 && r.top < shin;
    });
  }

  // Back where they stood, but not one she has moved meanwhile (letDown).
  private walkBack(): void {
    this.landAll();
    const from = this.places();
    const home = this.figures().filter((o) => o.getData('back'));
    for (const o of home) {
      const back = o.getData('back') as Position;
      o.setPosition(back.x, back.y).setData('back', undefined);
    }
    // Something may have been put in front of her place meanwhile.
    this.aside(undefined, home);
    this.walk(from);
  }

  private dressTeam(occasion?: string): void {
    // Not teamInRoom() again: its order changes when one of them is moved.
    this.gymnasts.forEach((find, i) => find()?.refresh(this.team[i], occasion));
  }

  private dancers(): PetView[] {
    return this.children.list.flatMap((o) =>
      o instanceof Phaser.GameObjects.Container
        ? o.list.filter((c): c is PetView => c instanceof PetView)
        : [],
    );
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
    this.petButton?.setVisible(true);
    // Looping disco and confetti tweens outlive their targets unless killed first.
    for (const box of [party, party?.getData('lights') as typeof party]) {
      if (box) this.tweens.killTweensOf(box.list);
      box?.destroy();
    }
    for (const find of this.gymnasts) {
      find()?.stopMove();
      void find()?.play('idle');
    }
    this.dressTeam();
    this.walkBack();
    for (const pet of this.dancers()) {
      this.tweens.killTweensOf(pet);
      pet.setY(0);
    }
  }

  // Does a piece of furniture stand where she would?
  private furnished(s: Position): boolean {
    return SaveService.get().furniture.some((f) => {
      const def = FURNITURE.find((d) => d.id === f.def);
      if (!def || def.room !== 'clubhouse' || f.stored || def.flat) return false;
      const side = def.width / 2 + 45;
      const deep = def.height / 2 + GYMNAST_H * 0.4;
      return Math.abs(f.x - s.x) < side && Math.abs(f.y - s.y) < deep;
    });
  }

  // Each where she was put. The others side by side in the order of the team, so nobody changes place
  // because another one is active now, and never on top of one another.
  private gymnastSpots(): Map<string, Position> {
    const { clubhouse, gymnasts, activeGymnastId } = SaveService.get();
    const old = clubhouse.pets[OLD_KEY];
    if (old && !clubhouse.pets[activeGymnastId]) clubhouse.pets[activeGymnastId] = old;
    delete clubhouse.pets[OLD_KEY]; // saved with the next thing that is
    const here = teamInRoom().sort((a, b) => gymnasts.indexOf(a) - gymnasts.indexOf(b));
    const at = new Map<string, Position>();
    // On the free floor side by side counts more than in front of and behind.
    const clear = (s: Position, of: Position[], deep = 1) =>
      of.every((p) => Math.hypot(p.x - s.x, (p.y - s.y) / deep) > NEAR);
    const free = (s: Position, deep = 1) => clear(s, [...at.values()], deep);
    // Someone was put where another one stood who was away: the one moved last keeps the spot.
    for (const id of Object.keys(clubhouse.pets).reverse()) {
      const s = clubhouse.pets[id];
      const alone = [...at.values()].every((p) => Math.hypot(p.x - s.x, p.y - s.y) > HIDDEN);
      if (alone && here.some((g) => g.id === id)) at.set(id, s);
    }
    // Where those of the team stood who are not in the room now: they may come back.
    const away = gymnasts.flatMap((g) => (here.includes(g) ? [] : (clubhouse.pets[g.id] ?? [])));
    // Where she stood last time she was here comes first.
    const stood = ClubhouseScene.rooms.get(clubhouse.pets);
    for (const g of here) {
      const s = stood?.get(g.id);
      if (!at.has(g.id) && s && free(s)) at.set(g.id, s);
    }
    // Until one of them is moved they stand where they always did, whatever stands there.
    const moved = gymnasts.some((g) => clubhouse.pets[g.id]);
    const bare = (s: Position) => !moved || !this.furnished(s);
    for (const g of here) {
      if (at.has(g.id)) continue;
      const own = SPOTS[gymnasts.indexOf(g) % SPOTS.length];
      const spots = [
        ...[own, ...SPOTS].filter((s) => free(s)),
        ...FREE_SPOTS.filter((s) => free(s, 3)),
      ];
      const best = spots.filter((s) => bare(s) && clear(s, away));
      at.set(g.id, best[0] ?? spots.find(bare) ?? spots[0] ?? own);
    }
    ClubhouseScene.rooms.set(clubhouse.pets, at);
    return at;
  }

  protected placeables(): Placeable[] {
    const { clubhouse, pets } = SaveService.get();
    const spots = this.gymnastSpots();
    this.team = teamInRoom();
    const team = this.team.map((g) => this.gymnastItem(g, GYMNAST_H, spots.get(g.id)!));
    this.gymnasts = team.map((g) => g.view);
    const gymnastItems = team.map(({ item }) => ({
      ...item,
      onSelect: () => this.party || item.onSelect?.(), // she is dancing
    }));
    const petItems = pets.map((pet, i): Placeable => {
      const size = Math.round(GYMNAST_H * petSpecies(pet.species).roomSize);
      const [spotX, spotY] = petSpot(i);
      const pos = clubhouse.pets[pet.id] ?? { x: spotX, y: spotY - size * 0.47 };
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
            maxWidth: 200 / this.lens.scale,
          });
          return [view, name];
        },
        foot: size * 0.47,
        sign: 60 / this.lens.scale,
        onSelect: () => {
          Sound.play(pet.species in SOUNDS ? (pet.species as SoundId) : 'sparkle');
          void view?.reactToCare('pet');
        },
        action: {
          label: `Lek med ${pet.name}`,
          run: () => {
            this.registry.set(VISITED, `pet:${pet.id}`);
            this.visit('Pets', { petId: pet.id });
          },
        },
      };
    });
    return [...gymnastItems, ...petItems];
  }

  // The others stay where they stand too, also close beside the one she moves.
  protected savePosition(id: string, pos: Position): void {
    const { pets } = SaveService.get().clubhouse;
    const stood = ClubhouseScene.rooms.get(pets);
    const key = id.split(':')[1];
    for (const g of [...this.team].reverse()) {
      const at = stood?.get(g.id);
      const saved = pets[g.id];
      const same = at && saved && at.x === saved.x && at.y === saved.y;
      if (id.startsWith('gymnast:') && g.id !== key && at && !same) this.standAt(g.id, at);
    }
    stood?.set(key, pos);
    this.standAt(key, pos);
  }
}
