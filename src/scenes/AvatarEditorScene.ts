import { isTap } from '../ui/tap';
import { COLORS, GAME_WIDTH } from '../config';
import { SaveService, createGymnast } from '../services/SaveService';
import { backdrop, groundShadow } from '../ui/art';
import { arrowButton, createButton } from '../ui/Button';
import { GymnastView } from '../ui/GymnastView';
import { nameTag } from '../ui/IconText';
import { openNameInput } from '../ui/NameInput';
import { toast } from '../ui/toast';
import { DEFAULT_OCCASION, OCCASIONS } from '../data/occasions';
import { FEET } from '../data/wardrobe';
import { BaseScene } from './BaseScene';

const MAX_GYMNASTS = 8;
const VIEW_Y = 640;
const VIEW_H = 700;
const LOOKS_Y = 1065;
const BUTTONS_Y = 1190;

// "Lag": the team's selection screen. Choose a gymnast (the arrows beside her name), browse her looks (one per
// occasion, data/occasions.ts) by tapping a look or swiping her, and "Ändra"
// opens Garderob for that look. The shown gymnast is the active one (used in Tävlingar).
export class AvatarEditorScene extends BaseScene {
  private layer?: Phaser.GameObjects.Container;

  // The scene survives editor round trips. Keep navigation out of saved looks.
  private readonly occasions = new Map<string, string>();
  private get shownOccasion(): string {
    return this.occasions.get(SaveService.activeGymnast().id) ?? DEFAULT_OCCASION;
  }
  private set shownOccasion(id: string) {
    this.occasions.set(SaveService.activeGymnast().id, id);
  }

  constructor() {
    super('AvatarEditor');
  }

  create(): void {
    if (!backdrop(this, 'bg_welcome')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle('Lag', 330, 300);
    this.addBackButton();
    this.build();
  }

  private build(): void {
    this.layer?.destroy();
    const layer = this.add.container(0, 0);
    this.layer = layer;
    const save = SaveService.get();
    const gymnast = SaveService.activeGymnast();
    const index = save.gymnasts.indexOf(gymnast);
    const n = save.gymnasts.length;

    // The gymnast's name (tap to change it) between the arrows to the others.
    layer.add(
      nameTag(this, GAME_WIDTH / 2, 215, gymnast.name, 400, () =>
        openNameInput(this, gymnast.name, (name) => {
          // gymnast is the object inside the save data.
          SaveService.update(() => (gymnast.name = name));
          this.build();
        }),
      ),
    );
    if (n > 1) {
      const go = (d: number) => {
        const next = save.gymnasts[(index + d + n) % n];
        SaveService.update((data) => (data.activeGymnastId = next.id));
        this.build();
      };
      layer.add(arrowButton(this, 75, 215, -1, () => go(-1)));
      layer.add(arrowButton(this, GAME_WIDTH - 75, 215, 1, () => go(1)));
    }

    // The gymnast, big, wearing the chosen look. Tap = Ändra; swipe = next/previous look.
    layer.add(groundShadow(this, GAME_WIDTH / 2, VIEW_Y + VIEW_H * FEET + 8, 270));
    const view = new GymnastView(this, GAME_WIDTH / 2, VIEW_Y, VIEW_H, gymnast, this.shownOccasion);
    view.setSize(420, VIEW_H).setInteractive({ useHandCursor: true });
    let down: { x: number; y: number } | undefined;
    view.on('pointerdown', (p: Phaser.Input.Pointer) => (down = { x: p.x, y: p.y }));
    view.on('pointerup', (p: Phaser.Input.Pointer) => {
      const dx = down ? p.x - down.x : 0;
      const dy = down ? p.y - down.y : 0;
      down = undefined;
      if (!isTap(p)) return;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) this.stepLook(dx < 0 ? 1 : -1);
      else if (p.getDistance() < 24) this.openWardrobe(gymnast.id, 'clothes');
    });
    // Keep the original continuous drawing in the studio, including the neck and shoulders.
    layer.add(view);

    // Look cards, one per occasion.
    const w = (GAME_WIDTH - 40) / OCCASIONS.length;
    OCCASIONS.forEach((o, i) => {
      const selected = o.id === this.shownOccasion;
      const x = 20 + w * (i + 0.5);
      const c = createButton(
        this,
        x,
        LOOKS_Y,
        o.name,
        () => {
          if (o.id === this.shownOccasion) return;
          this.shownOccasion = o.id;
          this.build();
        },
        {
          width: w - 10,
          tone: selected ? 'main' : 'light',
          size: 'tab',
        },
      );
      layer.add(c);
    });

    // Keep face and clothing actions separate.
    const edit = createButton(
      this,
      187,
      BUTTONS_Y,
      'Garderob',
      () => this.openWardrobe(gymnast.id, 'clothes'),
      { width: 334 },
    );
    layer.add(edit);
    // A gymnast with no saved look yet: Garderob pulses so a new player sees where to dress her.
    if (!Object.keys(gymnast.looks ?? {}).length) {
      const pulse = this.tweens.add({
        targets: edit,
        scale: 1.04,
        duration: 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
      edit.once('destroy', () => pulse.remove());
    }
    layer.add(
      createButton(this, 533, BUTTONS_Y, 'Ansikte', () => this.openWardrobe(gymnast.id, 'face'), {
        width: 334,
      }),
    );
    // In the corner, apart from what changes the gymnast she sees.
    const add = () =>
      n < MAX_GYMNASTS
        ? this.addGymnast()
        : toast(this, `Laget är fullt! Ni är ${MAX_GYMNASTS} gymnaster.`, 930);
    layer.add(createButton(this, 621, 75, '+ Ny', add, { width: 170, tone: 'light' }));
  }

  private stepLook(d: number): void {
    const i = OCCASIONS.findIndex((o) => o.id === this.shownOccasion);
    this.shownOccasion = OCCASIONS[(i + d + OCCASIONS.length) % OCCASIONS.length].id;
    this.build();
  }

  private addGymnast(): void {
    const save = SaveService.get();
    const nextIndex =
      Math.max(0, ...save.gymnasts.map((g) => Number(g.id.replace(/\D/g, '')) || 0)) + 1;
    const gymnast = createGymnast(nextIndex);
    openNameInput(
      this,
      gymnast.name,
      (newName) => {
        gymnast.name = newName;
        this.saveNew(gymnast);
      },
      { title: 'Vad ska hon heta?' },
    );
  }

  private saveNew(gymnast: ReturnType<typeof createGymnast>): void {
    SaveService.update((data) => {
      data.gymnasts.push(gymnast);
      data.activeGymnastId = gymnast.id;
    });
    this.build();
  }

  // Garderob opens on the look shown here (Art reads `occasion`; older builds ignore it).
  // Garderob (clothes) and Ansikte (eyes, brows, mouth, hair and Smink) are two modes of Wardrobe.
  private openWardrobe(gymnastId: string, mode: 'clothes' | 'face'): void {
    this.scene.start('Wardrobe', { gymnastId, occasion: this.shownOccasion, mode });
  }
}
