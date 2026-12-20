import { COLORS, FONT, GAME_WIDTH, MIN_TOUCH } from '../config';
import { SaveService, createGymnast } from '../services/SaveService';
import theme from '../ui/theme.json';
import { createButton } from '../ui/Button';
import { GymnastView } from '../ui/GymnastView';
import { openNameInput } from '../ui/NameInput';
import { DEFAULT_OCCASION, OCCASIONS } from '../data/occasions';
import { BaseScene } from './BaseScene';

const MAX_GYMNASTS = 8;
const VIEW_Y = 640;
const VIEW_H = 700;
const LOOKS_Y = 1065;
const BUTTONS_Y = 1190;

// "Mitt lag": the team's selection screen. Choose a gymnast (◀ name ▶), browse her looks (one per
// occasion: Vardag, Träning, Tävling, Fest, Chill) by tapping a look or swiping her, and "Ändra"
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
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.addTitle('Mitt lag');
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

    // Gymnast switcher: ◀ name ▶
    const name = this.add
      .text(GAME_WIDTH / 2, 215, gymnast.name, {
        fontFamily: FONT,
        fontSize: '44px',
        color: COLORS.text,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    name.setScale(Math.min(1, 380 / name.width));
    layer.add(name);
    if (n > 1) {
      layer.add(
        this.add
          .text(
            GAME_WIDTH / 2,
            262,
            `${index + 1} av ${n} · ${OCCASIONS.find((o) => o.id === this.shownOccasion)?.name ?? ''}`,
            {
              fontFamily: FONT,
              fontSize: '24px',
              color: COLORS.textMuted,
            },
          )
          .setOrigin(0.5),
      );
      const go = (d: number) => {
        const next = save.gymnasts[(index + d + n) % n];
        SaveService.update((data) => (data.activeGymnastId = next.id));
        this.build();
      };
      layer.add(createButton(this, 90, 230, '◀', () => go(-1), { width: MIN_TOUCH }));
      layer.add(
        createButton(this, GAME_WIDTH - 90, 230, '▶', () => go(1), {
          width: MIN_TOUCH,
        }),
      );
    }

    // The gymnast, big, wearing the chosen look. Tap = Ändra; swipe = next/previous look.
    const glow = this.add.ellipse(
      GAME_WIDTH / 2,
      VIEW_Y + VIEW_H / 2 - 20,
      360,
      70,
      0x000000,
      0.18,
    );
    layer.add(glow);
    const view = new GymnastView(this, GAME_WIDTH / 2, VIEW_Y, VIEW_H, gymnast, this.shownOccasion);
    view.setSize(420, VIEW_H).setInteractive({ useHandCursor: true });
    let downX: number | undefined;
    view.on('pointerdown', (p: Phaser.Input.Pointer) => (downX = p.x));
    view.on('pointerup', (p: Phaser.Input.Pointer) => {
      const dx = downX === undefined ? 0 : p.x - downX;
      downX = undefined;
      if (Math.abs(dx) > 60) this.stepLook(dx < 0 ? 1 : -1);
      else this.openWardrobe(gymnast.id, 'clothes');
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
          height: 120,
          tone: selected ? 'main' : 'light',
          fontSize: theme.type.tab,
        },
      );
      layer.add(c);
    });

    // Keep face and clothing actions separate.
    layer.add(
      createButton(
        this,
        70,
        BUTTONS_Y,
        'Namn',
        () =>
          openNameInput(this, gymnast.name, (newName) => {
            // gymnast is the object inside the save data.
            SaveService.update(() => {
              gymnast.name = newName;
            });
            this.build();
          }),
        {
          width: MIN_TOUCH,
          height: MIN_TOUCH,
          color: 0x6b5a85,
          fontSize: theme.type.tab,
        },
      ),
    );
    const edit = createButton(
      this,
      253,
      BUTTONS_Y,
      'Garderob',
      () => this.openWardrobe(gymnast.id, 'clothes'),
      { width: 220, fontSize: 28 },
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
      createButton(this, 480, BUTTONS_Y, 'Ansikte', () => this.openWardrobe(gymnast.id, 'face'), {
        width: 190,
        fontSize: 28,
        color: 0xff6fae,
      }),
    );
    if (n < MAX_GYMNASTS) {
      layer.add(
        createButton(this, GAME_WIDTH - 70, BUTTONS_Y, 'Ny', () => this.addGymnast(), {
          width: MIN_TOUCH,
          height: MIN_TOUCH,
          fontSize: theme.type.action,
          color: 0x6b5a85,
        }),
      );
    }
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
      { title: 'Vad ska hon heta?', onCancel: () => this.saveNew(gymnast) },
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
