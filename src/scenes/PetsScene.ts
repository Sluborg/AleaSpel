import Phaser from 'phaser';
import { COLORS, FONT, GAME_WIDTH, view } from '../config';
import { nearestColour } from '../data/colours';
import { PET_FOODS, PET_GAMES, type PetFood, type PetGame } from '../data/petActivities';
import {
  PET_PATTERNS,
  PET_ACCESSORIES,
  type PetLook,
  PET_COLORS,
  PET_SPECIES,
  petSpecies,
} from '../data/pets';
import { ensureArt, letGoOfPetLooks, petArt } from '../services/AssetStream';
import { applyDecay, care, react, rollTraits, wish } from '../services/PetCare';
import { SaveService, type Pet, type PetNeeds } from '../services/SaveService';
import { arrowButton, createButton, paint } from '../ui/Button';
import { bottomSheet, openPanel, panelCount, panelText, tileShape, type Panel } from '../ui/Panel';
import { onTap } from '../ui/tap';
import { toast, toastOn } from '../ui/toast';
import theme from '../ui/theme.json';
import { openNameInput } from '../ui/NameInput';
import { artImage, backdrop, followShadow, groundShadow, hasArt, iconOrEmoji } from '../ui/art';
import { burst, type Spark } from '../ui/effects';
import { iconText, nameTag, type IconText } from '../ui/IconText';
import { PetView } from '../ui/PetView';
import { BaseScene } from './BaseScene';
import { PET_GAME_RUNNERS } from './pets/petGames';
import { SOUNDS, type SoundId } from '../data/sounds';
import { Sound } from '../services/Sound';
import { onResize } from '../ui/fit';

const PET_X = GAME_WIDTH / 2;
const PET_Y = 540;
const PET_SIZE = 460;
const BRUSH_SIZE = 190;
const BRUSH_TIPS = { x: -0.21, y: 0.32 }; // from the middle of its picture, in shares of its size
const FLOOR_Y = 760;
const PET_FOOT = PET_Y + PET_SIZE * 0.44; // where it sits
const PET_ROOM = 'bg_pet_room';
const SHEET_TOP = 790;

const NEEDS: { key: keyof PetNeeds; label: string; color: number; wish: string }[] = [
  { key: 'food', label: 'Mat', color: 0xffa24c, wish: 'Jag är hungrig!' },
  { key: 'clean', label: 'Ren', color: 0x5aa9ff, wish: 'Borsta mig!' },
  { key: 'fun', label: 'Lek', color: 0x7ed957, wish: 'Vi leker!' },
];

// How a pet reacts to a game or food it loves (1), likes (0) or does not like (-1).
const REACTIONS: Record<number, { text: string; spark?: Spark; game: number; food: number }> = {
  1: { text: 'Älskar det!', spark: 'heart', game: 30, food: 45 },
  0: { text: 'Kul!', spark: 'star', game: 15, food: 30 },
  [-1]: { text: 'Nja…', game: 5, food: 15 },
};
const FOOD_TEXT: Record<number, string> = { 1: 'Mums!', 0: 'Gott!', [-1]: 'Nja…' };
// On a food or a game she has tried with this pet.
const MARK: Record<number, string> = { 1: '❤', 0: '⭐', [-1]: 'Nja' };

type Mode = 'idle' | 'brush' | 'game';

// The colour a new animal of this kind has in the list, and so also on the card after it.
const firstColor = (species: string) =>
  petSpecies(species).color ??
  PET_COLORS[(PET_SPECIES.findIndex((s) => s.id === species) + 1) % PET_COLORS.length];

// Lagets djur: the team's pets. Adopt, name, feed, brush, cuddle and play games.
// Every pet has a secret personality: it loves, likes or dislikes each game and food.
export class PetsScene extends BaseScene {
  private index = 0;
  private mode: Mode = 'idle';
  private layer?: Phaser.GameObjects.Container;
  private pet?: PetView;
  private bars: Phaser.GameObjects.Graphics[] = [];
  private barY = 978;
  private bubble?: Phaser.GameObjects.Container;
  private busy = false;
  private cleanup?: () => void;
  private meal?: () => void; // food given that does not count yet
  private adopting = false;

  // Where she is: the pets, or the game she plays with one of them.
  private heading!: IconText;
  constructor() {
    super('Pets');
  }

  create(data: { petId?: string; adopt?: boolean } = {}): void {
    this.cameras.main.setBackgroundColor(COLORS.wall);
    // As near as the pet: it is a pet on its rug, not a giant in a small room.
    backdrop(this, PET_ROOM, undefined, { x: PET_X, y: PET_FOOT, zoom: 1.5 });
    this.mode = 'idle';
    this.adopting = false;
    this.heading = this.addTitle('Djur');
    this.addBackButton();
    const pets = SaveService.get().pets;
    SaveService.update(() => pets.forEach((p) => applyDecay(p)));
    const wanted = pets.findIndex((p) => p.id === data.petId);
    if (wanted >= 0) this.index = wanted;
    this.sys.settings.data = {}; // Phaser would give her that one the next time too
    this.index = Math.min(this.index, Math.max(0, pets.length - 1));
    this.meal = undefined;
    this.events.once('shutdown', () => {
      this.cleanup?.();
      this.meal?.();
    });
    this.build();
    // Not while the pet eats, is brushed or plays.
    const doing = () => this.busy || this.mode !== 'idle';
    onResize(this, () => this.build(), doing);
    if (data.adopt && !pets.length) this.openAdopt();
  }

  // Brushing and games are steps inside the pet room: back goes to the pet first.
  goBack(): boolean {
    if (this.mode === 'idle' || panelCount(this)) return super.goBack();
    this.backToIdle();
    return true;
  }

  private pets(): Pet[] {
    return SaveService.get().pets;
  }

  private current(): Pet | undefined {
    return this.pets()[this.index];
  }

  // Rebuilds everything below the title.
  private build(): void {
    this.meal?.();
    this.cleanup?.();
    this.cleanup = undefined;
    this.layer?.destroy();
    this.layer = this.add.container(0, 0);
    this.bars = [];
    this.busy = false;
    if (this.mode === 'idle') this.heading.setText('Djur');
    const pet = this.current();

    if (!pet) {
      this.layer.add(this.addPill('Laget har inget djur än', GAME_WIDTH / 2, 700, 600));
      this.layer.add(
        createButton(this, GAME_WIDTH / 2, 1000, 'Hämta ett djur', () => this.openAdopt()),
      );
      return;
    }

    this.pet = new PetView(this, PET_X, PET_Y, PET_SIZE, pet.species, pet.color, pet);
    this.pet.setInteractive({ useHandCursor: true });
    onTap(this.pet, () => this.onPetTap());
    // A wide soft shadow, and a dark one close under it.
    const shadow = (w: number) => followShadow(this, this.pet!, PET_FOOT - PET_Y, PET_SIZE * w);
    this.layer.add([shadow(0.95), shadow(0.62), this.pet]);

    if (this.mode !== 'idle') return;

    if (this.pets().length > 1) {
      const n = this.pets().length;
      const go = (d: number) => {
        this.index = (this.index + d + n) % n;
        this.build();
      };
      this.layer.add(arrowButton(this, 75, PET_Y, -1, () => go(-1)));
      this.layer.add(arrowButton(this, GAME_WIDTH - 75, PET_Y, 1, () => go(1)));
    }

    // A tall phone shows more of the sheet: spread out over it.
    const more = Math.min(1, view.bleed / 160);
    this.layer.add(bottomSheet(this, SHEET_TOP));
    this.layer.add(
      nameTag(this, 360, 868 + 15 * more, pet.name, 440, () =>
        openNameInput(this, pet.name, (n) => this.save(() => (pet.name = n), true), {
          title: 'Vad heter djuret?',
        }),
      ),
    );

    this.barY = 978 + 30 * more;
    NEEDS.forEach((need, i) => {
      const x = 130 + i * 230;
      this.layer!.add(
        this.text(x - 86, this.barY - 22, need.label, 28, theme.plum).setOrigin(0, 0.5),
      );
      const bar = this.add.graphics();
      bar.setData({ x: x - 90, key: need.key, color: need.color });
      this.bars.push(bar);
      this.layer!.add(bar);
    });
    this.drawBars();

    const action = (
      x: number,
      y: number,
      label: string,
      fn: () => void,
      width = 200,
      tone: 'main' | 'light' = 'main',
      icon?: string,
    ) => this.layer!.add(createButton(this, x, y, label, fn, { width, tone, icon }));
    action(127, 1085 + 50 * more, 'Mata', () => this.openFoods(), 224, 'main', 'pet_bowl');
    action(360, 1085 + 50 * more, 'Borsta', () => this.startBrush(), 224, 'main', 'pet_brush');
    action(593, 1085 + 50 * more, 'Leka', () => this.openGames(), 224, 'main', 'toy_ball');
    action(245, 1208 + 80 * more, 'Stil', () => this.editLook(pet.species, pet), 200, 'light');
    action(475, 1208 + 80 * more, 'Om mig', () => this.openAbout(), 200, 'light');
    // In the corner, like a new gymnast in Laget: it is not about this pet.
    action(621, 75, '+ Nytt', () => this.openAdopt(), 170, 'light');
    this.showWish();
  }

  private text(x: number, y: number, s: string, size: number, color: string) {
    return this.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold' })
      .setOrigin(0.5);
  }

  private drawBars(): void {
    const pet = this.current();
    if (!pet) return;
    for (const bar of this.bars) {
      const x = bar.getData('x') as number;
      const w = (bar.getData('w') as number | undefined) ?? 180;
      const y = this.barY;
      const v = pet.needs[bar.getData('key') as keyof PetNeeds];
      bar.clear();
      bar.fillStyle(paint(theme.line)).fillRoundedRect(x, y, w, 26, 13);
      bar
        .fillStyle(bar.getData('color') as number, 1)
        .fillRoundedRect(x, y, Math.max(26, (w * v) / 100), 26, 13);
    }
  }

  private save(change: () => void, rebuild = false): void {
    SaveService.update(change);
    if (rebuild) this.build();
    else {
      this.drawBars();
      this.showWish();
    }
  }

  // --- reactions ---------------------------------------------------------

  private sparkle(x: number, y: number, kind: Spark = 'heart', count = 4): void {
    burst(this, x, y, kind, count);
  }

  private say(text: string): void {
    toast(this, text, 300, 1100);
    this.wordFirst();
  }

  // The bubble waits until the word is gone: they share the air above the pet.
  private wordFirst(): void {
    const { bubble } = this;
    const word = toastOn(this);
    if (!bubble || !word) return;
    bubble.setVisible(false);
    word.once('destroy', () => bubble.active && bubble.setVisible(true));
  }

  private showWish(): void {
    this.bubble?.destroy();
    this.bubble = undefined;
    const pet = this.current();
    if (!pet || this.mode !== 'idle') return;
    const w = wish(pet);
    if (!w) return;
    const text = NEEDS.find((n) => n.key === w)!.wish;
    const bubble = this.add.container(GAME_WIDTH / 2 + 150, 250).setDepth(40);
    const g = this.add.graphics();
    for (const [colour, alpha, dy] of [
      [theme.shadow, 0.17, 6],
      [theme.paper, 1, 0],
    ] as const) {
      g.fillStyle(paint(colour), alpha).fillRoundedRect(-150, dy - 45, 300, 90, 40);
      g.fillCircle(-90, dy + 60, 14).fillCircle(-115, dy + 85, 8);
    }
    bubble.add([g, this.text(0, 0, text, 32, theme.plum)]);
    this.bubble = bubble;
    this.layer?.add(bubble);
    this.wordFirst();
  }

  // --- care --------------------------------------------------------------

  private onPetTap(): void {
    const pet = this.current();
    if (!pet || this.mode !== 'idle' || this.busy) return;
    this.voice(pet);
    this.save(() => care(pet, 'fun', 4));
    // Its ears come up where the bubble is.
    const { bubble } = this;
    bubble?.setVisible(false);
    void this.pet
      ?.reactToCare('pet')
      .then(() => bubble?.active && !toastOn(this) && bubble.setVisible(true));
  }

  // Its own sound (a row in data/sounds.ts with the species' id), else a sparkle.
  private voice(pet: Pet): void {
    Sound.play(pet.species in SOUNDS ? (pet.species as SoundId) : 'sparkle');
  }

  private feed(food: PetFood): void {
    const pet = this.current();
    if (!pet) return;
    if (this.busy) return this.say(`${pet.name} äter redan!`);
    this.busy = true;
    // Its wish is heard, and its ears come up there when it hops for the food.
    this.bubble?.destroy();
    this.bubble = undefined;
    // The bowl belongs to this picture of this pet: it goes when she looks at another or brushes.
    const { layer, pet: eater } = this;
    const bowl = this.add
      .container(PET_X + 90, SHEET_TOP - 82)
      .setDepth(30)
      .setAlpha(0);
    const g = this.add.graphics();
    if (hasArt(this, 'pet_bowl')) bowl.add(artImage(this, 0, -10, 'pet_bowl', 170, 170));
    else g.fillStyle(0xff6fae, 1).fillEllipse(0, 0, 150, 50);
    const foodKey = `food_${food.id}`;
    const meal = hasArt(this, foodKey)
      ? artImage(this, 0, -34, foodKey, 90, 90)
      : this.add.text(0, -30, food.icon, { fontSize: '56px' }).setOrigin(0.5);
    bowl.add([g, meal]);
    layer?.add(bowl);
    this.tweens.add({ targets: bowl, alpha: 1, duration: 200 });
    const liking = react(pet, food.id);
    const r = REACTIONS[liking];
    // The food counts once, also when she looks at another pet or leaves before it is finished.
    let eaten = false;
    const eat = () => {
      if (eaten) return;
      eaten = true;
      this.meal = undefined;
      care(pet, 'food', r.food);
    };
    this.meal = () => SaveService.update(eat);
    this.time.delayedCall(300, () => {
      if (this.layer !== layer) {
        this.save(eat);
        return;
      }
      Sound.play('munch');
      // Bite by bite, down into the bowl. What it does not like it only tastes.
      const whole = meal.scale;
      const bites = liking < 0 ? 1 : 4;
      for (let i = 1; i <= bites; i++)
        this.tweens.add({
          targets: meal,
          scale: whole * (1 - i / 4),
          y: meal.y + i * 5,
          duration: 90,
          delay: i * 220,
        });
      void eater?.reactToCare('feed').then(() => {
        if (!this.scene.isActive()) return;
        if (this.layer !== layer) {
          this.save(eat);
          return;
        }
        this.say(FOOD_TEXT[liking]);
        if (r.spark) this.sparkle(PET_X, PET_Y - 120, r.spark, liking === 1 ? 6 : 3);
        this.tweens.add({
          targets: bowl,
          alpha: 0,
          duration: 400,
          delay: 500,
          onComplete: () => bowl.destroy(),
        });
        this.busy = false;
        this.save(eat);
      });
    });
  }

  // The brush with the tips of its bristles on the fur at (x, y). The picture shows it from behind,
  // bristles down to the left and handle up to the right. It leans with the pet's shape, so the
  // bristles point at the fur: down on her head, inwards along her sides, mirrored on the left.
  // `ease`: how much of the turn it makes now, so it follows the finger softly.
  private holdBrush(brush: Phaser.GameObjects.Image, x: number, y: number, ease = 1): void {
    const side = Phaser.Math.Clamp((x - PET_X) / (PET_SIZE * 0.34), -1, 1);
    // Changes hands only when it is clearly on the other side, not back and forth in the middle.
    if (Math.abs(side) > 0.25 && brush.flipX !== side < 0)
      brush.setFlipX(side < 0).setAngle(-brush.angle);
    const hand = brush.flipX ? -1 : 1;
    const lean = Phaser.Math.Linear(-24, 26, Phaser.Math.Clamp(side * hand, 0, 1));
    brush.setAngle(Phaser.Math.Linear(brush.angle, lean * hand, ease));
    const tips = new Phaser.Math.Vector2(BRUSH_TIPS.x * hand, BRUSH_TIPS.y);
    tips.scale(BRUSH_SIZE).rotate(brush.rotation);
    brush.setPosition(x - tips.x, y - tips.y);
  }

  private startBrush(): void {
    const pet = this.current();
    if (!pet) return;
    this.mode = 'brush';
    this.build();
    this.heading.setText('Borsta');
    this.layer!.add(this.addPill(`Dra fingret över ${pet.name}!`, GAME_WIDTH / 2, 215, 560));
    this.layer!.add(createButton(this, GAME_WIDTH / 2, 1090, 'Klar', () => this.backToIdle()));
    // How clean it is, filling up as she brushes.
    this.barY = 960;
    const ren = NEEDS.find((n) => n.key === 'clean')!;
    const bar = this.add.graphics();
    bar.setData({ x: GAME_WIDTH / 2 - 220, w: 440, key: ren.key, color: ren.color });
    this.bars.push(bar);
    this.layer!.add([
      iconText(this, GAME_WIDTH / 2, 915, ren.label, { size: 30, pill: true }),
      bar,
    ]);
    this.drawBars();
    const brush = hasArt(this, 'pet_brush_side')
      ? artImage(this, 0, 0, 'pet_brush_side', BRUSH_SIZE, BRUSH_SIZE).setDepth(60)
      : null;
    if (brush) {
      this.layer!.add(brush);
      this.holdBrush(brush, PET_X + 95, PET_Y - 150);
    }
    // Where each finger was. The brush is in the one that is on the pet, not in a thumb that holds the phone.
    const was = new Map<Phaser.Input.Pointer, Phaser.Math.Vector2>();
    let hand: Phaser.Input.Pointer | undefined;
    let dist = 0;
    let strokes = 0; // even a clean one likes a few
    let done: Phaser.Time.TimerEvent | undefined;
    const up = (p: Phaser.Input.Pointer) => {
      was.delete(p);
      if (hand === p) hand = undefined;
    };
    const move = (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      const off = Phaser.Math.Distance.Between(p.x, p.worldY, PET_X, PET_Y) > PET_SIZE * 0.42;
      if (!off || (!hand && p.getDistance() > 40)) hand = p;
      if (brush && p === hand) this.holdBrush(brush, p.x, p.worldY, 0.3);
      if (off) return;
      const last = was.get(p);
      if (last) dist += Phaser.Math.Distance.Between(p.x, p.worldY, last.x, last.y);
      was.set(p, new Phaser.Math.Vector2(p.x, p.worldY));
      if (dist > 60) {
        dist = 0;
        strokes++;
        Sound.play('brush');
        this.sparkle(p.x, p.worldY, 'star', 1);
        void this.pet?.reactToCare('brush', { interrupt: false });
        SaveService.update(() => care(pet, 'clean', 4));
        this.drawBars();
        if (pet.needs.clean >= 100 && strokes >= 8) {
          this.input.off('pointermove', move); // done once
          void this.pet?.reactToCare('pet');
          this.sparkle(PET_X, PET_Y - 120, 'heart', 5);
          this.say('Så fin!');
          Sound.play('sparkle');
          done = this.time.delayedCall(700, () => this.backToIdle());
        }
      }
    };
    this.input.on('pointermove', move).on('pointerup', up).on('pointerupoutside', up);
    this.cleanup = () => {
      done?.remove();
      this.input.off('pointermove', move).off('pointerup', up).off('pointerupoutside', up);
    };
  }

  private startGame(game: PetGame): void {
    const pet = this.current();
    if (!pet) return;
    this.mode = 'game';
    this.build();
    this.heading.setText(game.name);
    const { layer } = this;
    let hint: Phaser.GameObjects.Container | undefined;
    const showHint = (t: string) => {
      if (this.layer !== layer) return; // she has left the game
      hint?.destroy();
      hint = t ? this.addPill(t, GAME_WIDTH / 2, 215, 640) : undefined;
      if (hint) this.layer?.add(hint);
    };
    const player = this.pet!;
    let ended = false;
    const finish = () => {
      // Once, and never after she has left the game.
      if (ended || this.layer !== layer) return;
      ended = true;
      const liking = react(pet, game.id);
      const r = REACTIONS[liking];
      Sound.play(liking === 1 ? 'star3' : 'star1');
      // No hearts for a game it does not like.
      if (liking >= 0) void this.pet?.reactToGame(game.id);
      // Where the hint was: the game's own signs are still up.
      showHint('');
      toast(this, r.text, 215, 900);
      if (r.spark) this.sparkle(PET_X, PET_Y - 120, r.spark, liking === 1 ? 6 : 3);
      SaveService.update(() => care(pet, 'fun', r.game));
      this.time.delayedCall(1400, () => this.layer === layer && this.backToIdle());
    };
    const stop = PET_GAME_RUNNERS[game.kind]({
      scene: this,
      pet: player,
      name: pet.name,
      home: { x: PET_X, y: PET_Y },
      floorY: FLOOR_Y,
      width: GAME_WIDTH,
      add: (obj) => this.layer?.add(obj),
      hint: showHint,
      sparkle: (x, y, kind, count) => this.sparkle(x, y, kind, count),
      finish,
    });
    // She may leave in the middle of a throw: the pet's run and what comes after it stop there.
    this.cleanup = () => {
      ended = true;
      this.tweens.killTweensOf(player);
      stop();
    };
  }

  private backToIdle(): void {
    this.mode = 'idle';
    this.build();
  }

  // --- pickers -----------------------------------------------------------

  // Grid of icon tiles; known likes are marked so the player learns the personality.
  private tiles(
    modal: Panel,
    rows: { id: string; icon: string; name: string; art?: string }[],
    perRow: number,
    onPick: (id: string) => void,
    artKey: (row: { id: string; art?: string }) => string,
  ): void {
    const pet = this.current()!;
    const w = perRow === 3 ? 192 : 142;
    const h = perRow === 3 ? 200 : 180;
    rows.forEach((row, i) => {
      const x = GAME_WIDTH / 2 + ((i % perRow) - (perRow - 1) / 2) * (w + 16);
      const y = 300 + h / 2 + Math.floor(i / perRow) * (h + 20);
      const g = tileShape(this, x, y, w, h);
      const known = pet.known.includes(row.id);
      // Room for the mark in the corner.
      const icon = iconOrEmoji(
        this,
        x,
        y - (known ? 17 : 25),
        artKey(row),
        row.icon,
        known ? 92 : 100,
      );
      const label = this.text(x, y + h / 2 - 32, row.name, perRow === 3 ? 25 : 28, theme.plum);
      modal.add(g, icon, label);
      if (known) {
        modal.add(
          iconText(this, x + w / 2 + 8, y - h / 2 + 8, MARK[pet.traits[row.id] ?? 0], {
            size: 24,
            originX: 1,
            pill: true,
            color: theme.secondaryKey,
          }),
        );
      }
      const hit = this.add.zone(x, y, w, h).setInteractive({ useHandCursor: true });
      onTap(hit, () => {
        modal.close();
        onPick(row.id);
      });
      modal.add(hit);
    });
  }

  private openFoods(): void {
    const modal = openPanel(this, 'Vad vill du ge?', { bottom: 720 });
    this.tiles(
      modal,
      PET_FOODS,
      4,
      (id) => this.feed(PET_FOODS.find((f) => f.id === id)!),
      (row) => `food_${row.id}`,
    );
  }

  private openGames(): void {
    const modal = openPanel(this, 'Vilken lek?', { bottom: 980 });
    this.tiles(
      modal,
      PET_GAMES,
      3,
      (id) => this.startGame(PET_GAMES.find((g) => g.id === id)!),
      (row) => row.art ?? `icon_pet_${row.id}`,
    );
  }

  private openAbout(): void {
    const pet = this.current();
    if (!pet) return;
    const all = [
      ...PET_GAMES.map((g) => ({ id: g.id, icon: g.icon, art: g.art ?? `icon_pet_${g.id}` })),
      ...PET_FOODS.map((f) => ({ id: f.id, icon: f.icon, art: `food_${f.id}` })),
    ];
    const known = all.filter((a) => pet.known.includes(a.id));
    const perRow = 7;
    const cell = 84;
    const groups = [
      { label: '❤ Älskar', value: 1 },
      { label: '⭐ Gillar', value: 0 },
      { label: '🤍 Gillar inte', value: -1 },
    ].map((g) => {
      const items = known.filter((a) => (pet.traits[a.id] ?? 0) === g.value);
      return { ...g, items, h: Math.max(1, Math.ceil(items.length / perRow)) * cell + 24 };
    });
    const top = 150;
    const bottom = top + 204 + groups.reduce((sum, g) => sum + g.h + 74, 0);
    const modal = openPanel(this, 'Om mig', { top, bottom });
    let y = top + 226;
    for (const g of groups) {
      modal.add(iconText(this, 74, y, g.label, { size: 34, originX: 0 }));
      y += 32;
      modal.add(tileShape(this, GAME_WIDTH / 2, y + g.h / 2, GAME_WIDTH - 116, g.h));
      // Nothing here: a secret still, or she knows that there is nothing.
      if (!g.items.length && known.length === all.length)
        modal.add(panelText(this, 125, y + 54, 'Inget', 30));
      else if (!g.items.length)
        modal.add(
          this.add
            .graphics()
            .fillStyle(paint(theme.lavender))
            .fillRoundedRect(73, y + 19, 70, 70, 18),
          panelText(this, 108, y + 54, '?', 40, theme.secondaryKey),
        );
      g.items.forEach((a, i) => {
        const x = 108 + (i % perRow) * cell;
        modal.add(
          iconOrEmoji(this, x, y + 54 + Math.floor(i / perRow) * cell, a.art, a.icon, cell - 14),
        );
      });
      y += g.h + 42;
    }
    const secrets = all.length - known.length;
    modal.add(
      iconText(
        this,
        GAME_WIDTH / 2,
        top + 148,
        secrets
          ? `${secrets} ${secrets === 1 ? 'hemlighet' : 'hemligheter'} kvar!\nMata och lek för att hitta ${secrets === 1 ? 'den' : 'dem'}.`
          : `🎉 Du vet allt om ${pet.name}!`,
        { size: 30 },
      ),
    );
  }

  // --- adoption ----------------------------------------------------------

  // Every species shows in the adoption modal: load their art first (usually prefetched already).
  private openAdopt(): void {
    if (this.adopting) return;
    this.adopting = true;
    ensureArt(this, petArt(PET_SPECIES.map((s) => s.id)), () => {
      this.adopting = false;
      this.showAdopt();
    });
  }

  private showAdopt(): void {
    // Rows of three, the last one in the middle when it is short.
    const [per, high] = [3, 222];
    const rows = Math.ceil(PET_SPECIES.length / per);
    const top = 130;
    const modal = openPanel(this, 'Välj ett djur', { top, bottom: top + 178 + rows * high });
    PET_SPECIES.forEach((sp, i) => {
      const row = Math.floor(i / per);
      const inRow = Math.min(per, PET_SPECIES.length - row * per);
      const x = GAME_WIDTH / 2 + ((i % per) - (inRow - 1) / 2) * 200;
      const y = top + 265 + row * high;
      const tile = tileShape(this, x, y, 184, high - 14);
      const view = new PetView(this, x, y - 22, 146, sp.id, firstColor(sp.id));
      const label = this.text(x, y + 76, sp.name, 30, theme.plum);
      const hit = this.add.zone(x, y, 184, high - 14).setInteractive({ useHandCursor: true });
      onTap(hit, () => {
        modal.close();
        this.editLook(sp.id);
      });
      modal.add(tile, view, label, hit);
    });
  }

  // Colour, pattern and accessory on one card, for a new pet and for one she has. The pet she has wears
  // what she taps at once, as in Garderob and Smink: closing the card any way she likes keeps it.
  private editLook(species: string, pet?: Pet): void {
    const modal = openPanel(this, 'Välj stil', { onClose: () => pet && this.build() });
    // All her patterns and accessories at once, so a tab shows them without waiting.
    const looks = [...PET_PATTERNS, ...PET_ACCESSORIES].map(({ id }) => `pet_${species}_${id}`);
    letGoOfPetLooks(this, species);
    let shown = true;
    // Once more when they are here: something of the others may have been on its way.
    ensureArt(this, looks, () => shown && letGoOfPetLooks(this, species));
    modal.onDestroy(() => {
      shown = false;
      this.time.delayedCall(0, () => letGoOfPetLooks(this));
    });
    const glow = this.add.graphics();
    glow.fillStyle(0xffffff, 0.55).fillCircle(360, 442, 178);
    const shadow = groundShadow(this, 360, 606, 300);
    let color = pet?.color ?? firstColor(species);
    const draft: PetLook = {};
    if (pet?.pattern) draft.pattern = pet.pattern;
    if (pet?.accessory) draft.accessory = pet.accessory;
    let tab: 'color' | 'pattern' | 'accessory' = 'color';
    const wear = () => {
      if (pet)
        SaveService.update(() => {
          delete pet.pattern;
          delete pet.accessory;
          Object.assign(pet, { color }, draft);
        });
      draw();
    };
    const choices = this.add.container(0, 0);
    modal.add(glow, shadow, choices);
    const draw = () => {
      choices.removeAll(true);
      choices.add(new PetView(this, 360, 446, 336, species, color, draft));
      const tabs = [
        ['color', 'Färg'],
        ['pattern', 'Mönster'],
        ['accessory', 'Pynt'],
      ] as const;
      tabs.forEach(([id, label], i) => {
        const pick = () => {
          tab = id;
          draw();
        };
        choices.add(
          createButton(this, 158 + i * 202, 690, label, pick, {
            width: 192,
            tone: tab === id ? 'main' : 'light',
          }),
        );
      });
      const tile = (x: number, y: number, h: number, selected: boolean, choose: () => void) => {
        const bg = tileShape(this, x, y, 140, h, { selected });
        const hit = this.add.zone(x, y, 148, h + 8).setInteractive({ useHandCursor: true });
        choices.add([bg, onTap(hit, choose)]);
      };
      if (tab === 'color') {
        // An old colour that is not a choice any more: the one nearest to it is marked.
        const near = nearestColour(PET_COLORS, color);
        PET_COLORS.forEach((c, i) => {
          const x = 132 + (i % 4) * 152;
          const y = 820 + Math.floor(i / 4) * 124;
          tile(x, y, 112, c === near, () => {
            color = c;
            wear();
          });
          choices.add(this.add.circle(x, y, 40, c).setStrokeStyle(3, paint(theme.line)));
        });
      } else {
        const key = tab;
        const rows = key === 'pattern' ? PET_PATTERNS : PET_ACCESSORIES;
        const clear = { id: undefined, name: key === 'pattern' ? 'Enfärgad' : 'Inget' };
        [clear, ...rows].forEach(({ id, name }, i) => {
          const x = 132 + i * 152;
          tile(x, 882, 236, draft[key] === id, () => {
            if (id) draft[key] = id;
            else delete draft[key];
            wear();
          });
          choices.add([
            new PetView(this, x, 850, 142, species, color, { ...draft, [key]: id }),
            this.text(x, 964, name, 26, theme.plum),
          ]);
        });
      }
    };
    draw();
    modal.add(
      createButton(this, GAME_WIDTH / 2, 1112, 'Klar', () => {
        if (pet) return modal.dismiss();
        // The card stays under the name pop-up: closing that one brings her back to the look.
        const adopt = (name: string) => {
          modal.close();
          const now = Date.now();
          this.save(() => {
            const pets = SaveService.get().pets;
            pets.push({
              id: `p${now}`,
              name,
              species,
              color,
              ...draft,
              needs: { food: 70, clean: 70, fun: 70 },
              updatedAt: now,
              traits: rollTraits(species),
              known: [],
            });
            this.index = pets.length - 1;
          }, true);
          this.sparkle(PET_X, PET_Y - 120, 'heart', 6);
          const added = this.current();
          if (added) this.voice(added);
        };
        const { names } = petSpecies(species);
        const taken = new Set(this.pets().map((p) => p.name));
        openNameInput(this, names.find((n) => !taken.has(n)) ?? names[0], adopt, {
          title: 'Vad ska djuret heta?',
        });
      }),
    );
  }
}
