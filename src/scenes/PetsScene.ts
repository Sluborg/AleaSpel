import Phaser from 'phaser';
import { COLORS, FONT, GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH } from '../config';
import { PET_FOODS, PET_GAMES, type PetFood, type PetGame } from '../data/petActivities';
import {
  PET_PATTERNS,
  PET_ACCESSORIES,
  type PetLook,
  PET_COLORS,
  PET_SPECIES,
  petSpecies,
} from '../data/pets';
import { ensureArt, petArt } from '../services/AssetStream';
import { applyDecay, care, react, rollTraits, wish } from '../services/PetCare';
import { SaveService, type Pet, type PetNeeds } from '../services/SaveService';
import { createButton, paint } from '../ui/Button';
import { openPanel, panelCount, panelText, type Panel } from '../ui/Panel';
import { onTap } from '../ui/tap';
import { toast } from '../ui/toast';
import theme from '../ui/theme.json';
import { openNameInput } from '../ui/NameInput';
import { artImage, hasArt, iconOrEmoji } from '../ui/art';
import { PetView } from '../ui/PetView';
import { BaseScene } from './BaseScene';
import { PET_GAME_RUNNERS } from './pets/petGames';
import { SOUNDS, type SoundId } from '../data/sounds';
import { Sound } from '../services/Sound';

const PET_X = GAME_WIDTH / 2;
const PET_Y = 540;
const PET_SIZE = 460;
const FLOOR_Y = 760;
const PET_ROOM = 'bg_pet_room';
const PANEL = 0x3a2752;

const NEEDS: { key: keyof PetNeeds; label: string; color: number; wish: string }[] = [
  { key: 'food', label: 'Mat', color: 0xffa24c, wish: 'Jag är hungrig!' },
  { key: 'clean', label: 'Ren', color: 0x5aa9ff, wish: 'Borsta mig!' },
  { key: 'fun', label: 'Lek', color: 0x7ed957, wish: 'Vi leker!' },
];

// How a pet reacts to a game or food it loves (1), likes (0) or does not like (-1).
const REACTIONS: Record<number, { text: string; symbol: string; game: number; food: number }> = {
  1: { text: 'Älskar det!', symbol: '❤', game: 30, food: 45 },
  0: { text: 'Kul!', symbol: '⭐', game: 15, food: 30 },
  [-1]: { text: 'Nja...', symbol: '💤', game: 5, food: 15 },
};
const FOOD_TEXT: Record<number, string> = { 1: 'Mums!', 0: 'Gott!', [-1]: 'Nja...' };
const MARK: Record<number, string> = { 1: '❤', 0: '🙂', [-1]: '✗' };

type Mode = 'idle' | 'brush' | 'game';

// Lagets djur: the team's pets. Adopt, name, feed, brush, cuddle and play games.
// Every pet has a secret personality: it loves, likes or dislikes each game and food.
export class PetsScene extends BaseScene {
  private index = 0;
  private mode: Mode = 'idle';
  private layer?: Phaser.GameObjects.Container;
  private pet?: PetView;
  private bars: Phaser.GameObjects.Graphics[] = [];
  private bubble?: Phaser.GameObjects.Container;
  private busy = false;
  private cleanup?: () => void;
  private adopting = false;

  constructor() {
    super('Pets');
  }

  create(data: { petId?: string } = {}): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.mode = 'idle';
    this.adopting = false;
    this.addPillTitle('Lagets djur', GAME_WIDTH / 2, 79, 400).setDepth(100);
    this.addBackButton();
    const pets = SaveService.get().pets;
    SaveService.update(() => pets.forEach((p) => applyDecay(p)));
    const wanted = pets.findIndex((p) => p.id === data.petId);
    if (wanted >= 0) this.index = wanted;
    this.index = Math.min(this.index, Math.max(0, pets.length - 1));
    this.events.once('shutdown', () => this.cleanup?.());
    this.build();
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
    this.cleanup?.();
    this.cleanup = undefined;
    this.layer?.destroy();
    this.layer = this.add.container(0, 0);
    this.bars = [];
    this.busy = false;
    const pet = this.current();

    // The pet room: the bg_pet_room backdrop (art request 160) from the ceiling down to the rug, or
    // the drawn placeholder when the art is missing.
    if (hasArt(this, PET_ROOM)) {
      const img = this.add.image(0, 0, PET_ROOM).setOrigin(0);
      const sy = img.height / GAME_HEIGHT;
      img.setCrop(0, 0, img.width, (FLOOR_Y + 50) * sy).setScale(GAME_WIDTH / img.width, 1 / sy);
      const above = this.add.image(0, 0, PET_ROOM).setOrigin(0, 1).setFlipY(true);
      above.setScale(GAME_WIDTH / img.width, 1 / sy);
      this.layer.add([above, img]);
    } else {
      const room = this.add.graphics();
      room.fillStyle(0xf6e7d2, 1).fillRoundedRect(20, 170, GAME_WIDTH - 40, FLOOR_Y - 140, 36);
      room.fillStyle(0xd9b48c, 1).fillRoundedRect(20, FLOOR_Y - 90, GAME_WIDTH - 40, 140, 36);
      this.layer.add(room);
    }

    if (!pet) {
      this.layer.add(this.addPillTitle('Laget har inget djur än', GAME_WIDTH / 2, 700, 600));
      this.layer.add(
        createButton(this, GAME_WIDTH / 2, 1000, 'Hämta ett djur', () => this.openAdopt()),
      );
      return;
    }

    this.pet = new PetView(this, PET_X, PET_Y, PET_SIZE, pet.species, pet.color, pet);
    this.pet.setInteractive({ useHandCursor: true });
    onTap(this.pet, () => this.onPetTap());
    this.layer.add(this.pet);

    if (this.mode !== 'idle') return;

    if (this.pets().length > 1) {
      const n = this.pets().length;
      const go = (d: number) => {
        this.index = (this.index + d + n) % n;
        this.build();
      };
      this.layer.add(createButton(this, 85, PET_Y, '◀', () => go(-1), { width: MIN_TOUCH }));
      this.layer.add(
        createButton(this, GAME_WIDTH - 85, PET_Y, '▶', () => go(1), { width: MIN_TOUCH }),
      );
    }

    const name = this.text(255, 858, `${pet.name} ✎`, 48, COLORS.text);
    name.setScale(Math.min(1, 418 / name.width));
    onTap(name.setInteractive({ useHandCursor: true }), () =>
      openNameInput(this, pet.name, (n) => this.save(() => (pet.name = n), true), {
        title: 'Vad heter djuret?',
      }),
    );
    this.layer.add(name);
    this.layer.add(
      createButton(this, 578, 855, 'Stil', () => this.editLook(pet.species, pet), {
        width: 186,
        fontSize: 34,
        tone: 'light',
      }),
    );

    NEEDS.forEach((need, i) => {
      const x = 130 + i * 230;
      this.layer!.add(this.text(x - 90, 930, need.label, 30, COLORS.textMuted).setOrigin(0, 0.5));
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
    ) => this.layer!.add(createButton(this, x, y, label, fn, { width, fontSize: 36, tone }));
    action(130, 1070, 'Mata', () => this.openFoods());
    action(360, 1070, 'Borsta', () => this.startBrush());
    action(590, 1070, 'Leka', () => this.openGames());
    action(202, 1200, 'Om mig', () => this.openAbout(), 300, 'light');
    action(518, 1200, '+ Nytt djur', () => this.openAdopt(), 300, 'light');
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
      const v = pet.needs[bar.getData('key') as keyof PetNeeds];
      bar.clear();
      bar.fillStyle(PANEL, 1).fillRoundedRect(x, 960, 180, 28, 14);
      bar
        .fillStyle(bar.getData('color') as number, 1)
        .fillRoundedRect(x, 960, Math.max(28, 1.8 * v), 28, 14);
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

  private sparkle(x: number, y: number, symbol = '❤', count = 4): void {
    for (let i = 0; i < count; i++) {
      const h = this.add
        .text(x + Phaser.Math.Between(-80, 80), y, symbol, { fontSize: '44px', color: '#ff4f7b' })
        .setOrigin(0.5)
        .setDepth(50);
      this.tweens.add({
        targets: h,
        y: y - Phaser.Math.Between(120, 220),
        alpha: 0,
        duration: 1100,
        delay: i * 90,
        onComplete: () => h.destroy(),
      });
    }
  }

  private say(text: string): void {
    toast(this, text, 300, 1100);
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
    g.fillStyle(0xffffff, 1).fillRoundedRect(-150, -45, 300, 90, 40);
    g.fillCircle(-90, 60, 14).fillCircle(-115, 85, 8);
    bubble.add([g, this.text(0, 0, text, 32, '#6b4a55')]);
    this.bubble = bubble;
    this.layer?.add(bubble);
  }

  // --- care --------------------------------------------------------------

  private onPetTap(): void {
    const pet = this.current();
    if (!pet || this.mode !== 'idle' || this.busy) return;
    this.voice(pet);
    void this.pet?.reactToCare('pet');
    this.save(() => care(pet, 'fun', 4));
  }

  // Its own sound (a row in data/sounds.ts with the species' id), else a sparkle.
  private voice(pet: Pet): void {
    Sound.play(pet.species in SOUNDS ? (pet.species as SoundId) : 'sparkle');
  }

  private feed(food: PetFood): void {
    const pet = this.current();
    if (!pet || this.busy) return;
    this.busy = true;
    const bowl = this.add
      .container(PET_X + 70, FLOOR_Y + 10)
      .setDepth(30)
      .setAlpha(0);
    const g = this.add.graphics();
    if (hasArt(this, 'pet_bowl')) bowl.add(artImage(this, 0, -10, 'pet_bowl', 170, 170));
    else g.fillStyle(0xff6fae, 1).fillEllipse(0, 0, 150, 50);
    const foodKey = `food_${food.id}`;
    bowl.add([
      g,
      hasArt(this, foodKey)
        ? artImage(this, 0, -34, foodKey, 90, 90)
        : this.add.text(0, -30, food.icon, { fontSize: '56px' }).setOrigin(0.5),
    ]);
    this.tweens.add({ targets: bowl, alpha: 1, duration: 200 });
    const liking = react(pet, food.id);
    const r = REACTIONS[liking];
    this.time.delayedCall(300, () => {
      Sound.play('munch');
      void this.pet?.reactToCare('feed').then(() => {
        if (!this.scene.isActive()) return;
        this.say(FOOD_TEXT[liking]);
        this.sparkle(PET_X, PET_Y - 120, liking === 1 ? '😋' : r.symbol, liking === 1 ? 6 : 3);
        this.tweens.add({
          targets: bowl,
          alpha: 0,
          duration: 400,
          delay: 500,
          onComplete: () => bowl.destroy(),
        });
        this.busy = false;
        this.save(() => care(pet, 'food', r.food));
      });
    });
  }

  private startBrush(): void {
    const pet = this.current();
    if (!pet) return;
    this.mode = 'brush';
    this.build();
    this.layer!.add(this.addPillTitle('Dra fingret över djuret', GAME_WIDTH / 2, 215, 560));
    this.layer!.add(
      createButton(this, GAME_WIDTH / 2, 1070, 'Klar', () => this.backToIdle(), { width: 280 }),
    );
    const brush = hasArt(this, 'pet_brush')
      ? artImage(this, PET_X + 120, PET_Y - 60, 'pet_brush', 130, 130).setDepth(60)
      : null;
    if (brush) this.layer!.add(brush);
    let last: Phaser.Math.Vector2 | null = null;
    let dist = 0;
    const move = (p: Phaser.Input.Pointer) => {
      if (brush && p.isDown) brush.setPosition(p.x + 40, p.worldY - 30);
      if (!p.isDown) return (last = null);
      if (Phaser.Math.Distance.Between(p.x, p.worldY, PET_X, PET_Y) > PET_SIZE * 0.42) return;
      if (last) dist += Phaser.Math.Distance.Between(p.x, p.worldY, last.x, last.y);
      last = new Phaser.Math.Vector2(p.x, p.worldY);
      if (dist > 60) {
        dist = 0;
        Sound.play('brush');
        this.sparkle(p.x, p.worldY, '✨', 1);
        void this.pet?.reactToCare('brush', { interrupt: false });
        SaveService.update(() => care(pet, 'clean', 4));
        if (pet.needs.clean >= 100) {
          void this.pet?.reactToCare('pet');
          this.sparkle(PET_X, PET_Y - 120, '❤', 5);
          this.say('Så fin!');
          Sound.play('sparkle');
          this.time.delayedCall(700, () => this.backToIdle());
        }
      }
    };
    this.input.on('pointermove', move);
    this.cleanup = () => this.input.off('pointermove', move);
  }

  private startGame(game: PetGame): void {
    const pet = this.current();
    if (!pet) return;
    this.mode = 'game';
    this.build();
    let hint: Phaser.GameObjects.Container | undefined;
    const showHint = (t: string) => {
      hint?.destroy();
      hint = t ? this.addPillTitle(t, GAME_WIDTH / 2, 215, 640) : undefined;
      if (hint) this.layer?.add(hint);
    };
    this.layer!.add(this.text(GAME_WIDTH / 2, 900, `${game.icon} ${game.name}`, 48, COLORS.text));
    this.layer!.add(
      createButton(this, GAME_WIDTH / 2, 1070, 'Klar', () => this.backToIdle(), { width: 280 }),
    );
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      const liking = react(pet, game.id);
      const r = REACTIONS[liking];
      Sound.play(liking === 1 ? 'star3' : 'star1');
      void this.pet?.reactToGame(game.id);
      this.say(r.text);
      this.sparkle(PET_X, PET_Y - 120, r.symbol, liking === 1 ? 6 : 3);
      SaveService.update(() => care(pet, 'fun', r.game));
      this.time.delayedCall(1400, () => this.backToIdle());
    };
    this.cleanup = PET_GAME_RUNNERS[game.kind]({
      scene: this,
      pet: this.pet!,
      home: { x: PET_X, y: PET_Y },
      floorY: FLOOR_Y,
      width: GAME_WIDTH,
      add: (obj) => this.layer?.add(obj),
      hint: showHint,
      sparkle: (x, y, symbol, count) => this.sparkle(x, y, symbol, count),
      finish,
    });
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
      const y = 390 + Math.floor(i / perRow) * (h + 20);
      const g = this.add.graphics();
      g.fillStyle(paint(theme.paper)).fillRoundedRect(x - w / 2, y - h / 2, w, h, 26);
      const icon = iconOrEmoji(this, x, y - 25, artKey(row), row.icon, 100);
      const label = this.text(x, y + h / 2 - 32, row.name, perRow === 3 ? 25 : 28, theme.plum);
      modal.add(g, icon, label);
      if (pet.known.includes(row.id)) {
        modal.add(
          this.text(x + w / 2 - 28, y - h / 2 + 28, MARK[pet.traits[row.id] ?? 0], 32, '#ff4f7b'),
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
    const modal = openPanel(this, 'Vilken lek?', { bottom: 970 });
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
    const modal = openPanel(this, `Om ${pet.name}`, { bottom: 1060 });
    const all = [...PET_GAMES, ...PET_FOODS];
    const known = all.filter((a) => pet.known.includes(a.id));
    const groups: { label: string; value: number }[] = [
      { label: 'Älskar', value: 1 },
      { label: 'Gillar', value: 0 },
      { label: 'Gillar inte', value: -1 },
    ];
    let y = 320;
    for (const grp of groups) {
      const items = known.filter((a) => (pet.traits[a.id] ?? 0) === grp.value);
      modal.add(
        this.text(80, y, `${MARK[grp.value]} ${grp.label}`, 36, theme.plum).setOrigin(0, 0.5),
      );
      y += 40;
      const line = items.length ? items.map((a) => `${a.icon} ${a.name}`).join('   ') : '?';
      const t = this.add
        .text(80, y, line, {
          fontFamily: FONT,
          fontSize: '32px',
          color: theme.secondaryKey,
          wordWrap: { width: GAME_WIDTH - 160 },
        })
        .setOrigin(0, 0);
      modal.add(t);
      y += Math.max(90, t.height + 60);
    }
    const secrets = all.length - known.length;
    modal.add(
      panelText(
        this,
        GAME_WIDTH / 2,
        960,
        secrets
          ? `🤫 ${secrets} hemligheter kvar!\nMata och lek för att hitta dem.`
          : `🎉 Du vet allt om ${pet.name}!`,
        32,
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
    const modal = openPanel(this, 'Välj ett djur', { bottom: 870 });
    PET_SPECIES.forEach((sp, i) => {
      const x = 160 + (i % 3) * 200;
      const y = 420 + Math.floor(i / 3) * 290;
      const tile = this.add.graphics();
      tile.fillStyle(paint(theme.paper)).fillRoundedRect(x - 92, y - 120, 184, 250, 28);
      const view = new PetView(
        this,
        x,
        y - 20,
        170,
        sp.id,
        PET_COLORS[(i + 1) % PET_COLORS.length],
      );
      const label = this.text(x, y + 85, sp.name, 30, theme.plum);
      const hit = this.add.zone(x, y + 5, 184, 250).setInteractive({ useHandCursor: true });
      onTap(hit, () => {
        modal.close();
        this.editLook(sp.id);
      });
      modal.add(tile, view, label, hit);
    });
  }

  // Colour, pattern and accessory on one card, for a new pet and for one she has. Nothing is changed
  // until Klar.
  private editLook(species: string, pet?: Pet): void {
    const modal = openPanel(this, 'Välj stil');
    const glow = this.add.graphics();
    glow.fillStyle(0xffffff, 0.55).fillCircle(360, 442, 178);
    glow.fillStyle(paint(theme.line)).fillEllipse(360, 604, 250, 30);
    let color = pet?.color ?? PET_COLORS[1];
    const draft: PetLook = {};
    if (pet?.pattern) draft.pattern = pet.pattern;
    if (pet?.accessory) draft.accessory = pet.accessory;
    let tab: 'color' | 'pattern' | 'accessory' = 'color';
    const choices = this.add.container(0, 0);
    modal.add(glow, choices);
    const draw = () => {
      choices.removeAll(true);
      choices.add(new PetView(this, 360, 430, 370, species, color, draft));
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
            fontSize: 32,
            tone: tab === id ? 'main' : 'light',
          }),
        );
      });
      const tile = (x: number, y: number, h: number, selected: boolean, choose: () => void) => {
        const bg = this.add.graphics();
        bg.fillStyle(paint(theme.paper)).fillRoundedRect(x - 70, y - h / 2, 140, h, 24);
        if (selected)
          bg.lineStyle(6, paint(theme.berry)).strokeRoundedRect(x - 70, y - h / 2, 140, h, 24);
        const hit = this.add.zone(x, y, 148, h + 8).setInteractive({ useHandCursor: true });
        choices.add([bg, onTap(hit, choose)]);
      };
      if (tab === 'color') {
        PET_COLORS.forEach((c, i) => {
          const x = 132 + (i % 4) * 152;
          const y = 820 + Math.floor(i / 4) * 124;
          tile(x, y, 112, c === color, () => {
            color = c;
            draw();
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
            draw();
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
        if (pet) {
          modal.close();
          this.save(() => {
            pet.color = color;
            delete pet.pattern;
            delete pet.accessory;
            Object.assign(pet, draft);
          }, true);
          return;
        }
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
          this.sparkle(PET_X, PET_Y - 120, '❤', 6);
          const added = this.current();
          if (added) this.voice(added);
        };
        openNameInput(this, petSpecies(species).defaultName, adopt, {
          title: 'Vad heter djuret?',
        });
      }),
    );
  }
}
