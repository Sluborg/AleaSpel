import Phaser from 'phaser';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { COLORS, GAME_WIDTH, view as screen } from '../config';
import { SaveService, createGymnast } from '../services/SaveService';
import { backdrop, groundShadow } from '../ui/art';
import { createButton } from '../ui/Button';
import { onResize } from '../ui/fit';
import { GymnastView } from '../ui/GymnastView';
import { headView } from '../ui/headView';
import { nameTag } from '../ui/IconText';
import { openNameInput } from '../ui/NameInput';
import { panelText, tileShape } from '../ui/Panel';
import { ScrollList } from '../ui/ScrollList';
import { toast } from '../ui/toast';
import { DEFAULT_OCCASION, OCCASIONS } from '../data/occasions';
import { FEET } from '../data/wardrobe';
import { BaseScene, LOOK } from './BaseScene';

const MAX_GYMNASTS = 8;
const LEFT = 24; // both rows of buttons and the team share this edge
const GAP = 12;
const FEET_Y = 944;
const VIEW_H = 700;
const LOOKS_Y = 1045;
const BUTTONS_Y = 1195;
// The team down the left side.
const SIDE_W = 148;
const SIDE_TOP = 146;
const NAME_W = SIDE_W - 20;
const NAME_MIN = 0.85;
const FIGURE_X = 436; // she stands to the right of it
const HEAD_ON_BUTTON = 72;

// "Lag": the team's selection screen. Choose a gymnast (their heads down the left side), browse her
// looks (one per occasion, data/occasions.ts) and dress her: Garderob and Ansikte open for that look.
// The shown gymnast is the active one (used in Tävlingar).
export class AvatarEditorScene extends BaseScene {
  private layer?: Phaser.GameObjects.Container;
  private side?: ScrollList;

  // One look for the whole team, so she dresses everyone for Fest without choosing it again. Garderob
  // sets it too: Lag shows what she just put on.
  private get occasion(): string {
    return (this.registry.get(LOOK) as string | undefined) ?? DEFAULT_OCCASION;
  }

  constructor() {
    super('AvatarEditor');
  }

  create(): void {
    if (!backdrop(this, 'bg_welcome')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle('Lag', 330, 300);
    this.addBackButton();
    this.side = undefined;
    this.build();
    onResize(this, () => this.build());
  }

  private build(): void {
    this.layer?.destroy();
    const layer = this.add.container(0, 0);
    this.layer = layer;
    const save = SaveService.get();
    const gymnast = SaveService.activeGymnast();
    const { occasion } = this;
    const n = save.gymnasts.length;
    // A tall phone: the buttons go down towards the thumb, and she grows into the space.
    const lower = Math.max(0, screen.bleed - 40);
    const height = VIEW_H + Math.min(150, lower * 1.25);
    const x = n > 1 ? FIGURE_X : GAME_WIDTH / 2;
    this.team(LOOKS_Y + lower - theme.touch / 2 - GAP);

    // The gymnast's name (tap to change it).
    layer.add(
      nameTag(this, x, 215, gymnast.name, 400, () =>
        openNameInput(this, gymnast.name, (name) => {
          // gymnast is the object inside the save data.
          SaveService.update(() => (gymnast.name = name));
          this.build();
        }),
      ),
    );

    // The gymnast, big, wearing the chosen look. A tap opens Garderob.
    layer.add(groundShadow(this, x, FEET_Y + lower + 8, 270));
    const view = new GymnastView(
      this,
      x,
      FEET_Y + lower - height * FEET,
      height,
      gymnast,
      occasion,
    );
    view.setSize(420, height).setInteractive({ useHandCursor: true });
    onTap(view, (p) => p.getDistance() < 24 && this.openWardrobe('clothes'));
    // Keep the original continuous drawing in the studio, including the neck and shoulders.
    layer.add(view);

    // Look cards, one per occasion.
    const across = (count: number, i: number) => {
      const width = (GAME_WIDTH - 2 * LEFT - GAP * (count - 1)) / count;
      return { width, x: LEFT + width / 2 + i * (width + GAP) };
    };
    OCCASIONS.forEach((o, i) => {
      const { width, x } = across(OCCASIONS.length, i);
      const choose = () => {
        if (o.id === occasion) return;
        this.registry.set(LOOK, o.id);
        this.build();
      };
      const tone = o.id === occasion ? 'main' : 'light';
      layer.add(
        createButton(this, x, LOOKS_Y + lower, o.name, choose, { width, tone, size: 'tab' }),
      );
    });

    // Keep face and clothing actions separate.
    const [clothes, face] = [across(2, 0), across(2, 1)];
    const edit = createButton(
      this,
      clothes.x,
      BUTTONS_Y + lower,
      'Garderob',
      () => this.openWardrobe('clothes'),
      { width: clothes.width, icon: 'icon_tab_clothes' },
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
    // Her own head says what Ansikte is.
    const own = createButton(
      this,
      face.x,
      BUTTONS_Y + lower,
      'Ansikte',
      () => this.openWardrobe('face'),
      { width: face.width },
    );
    const word = own.getAt<Phaser.GameObjects.Text>(1);
    word.setX((HEAD_ON_BUTTON + GAP) / 2);
    own.add(
      headView(this, gymnast, HEAD_ON_BUTTON, { occasion }).setPosition(
        -(word.width + GAP) / 2,
        word.y,
      ),
    );
    layer.add(own);
    // In the corner, apart from what changes the gymnast she sees.
    const add = () =>
      n < MAX_GYMNASTS
        ? this.addGymnast()
        : toast(this, `Laget är fullt! Ni är ${MAX_GYMNASTS} gymnaster.`, 304);
    layer.add(createButton(this, 621, 75, '+ Ny', add, { width: 170, tone: 'light' }));
  }

  // Everyone's head down the left side, down to `bottom`. One gymnast is not a team yet.
  private team(bottom: number): void {
    const keep = this.side?.offset ?? 0;
    this.side?.destroy();
    this.side = undefined;
    const { gymnasts } = SaveService.get();
    if (gymnasts.length < 2) return;
    const active = SaveService.activeGymnast();
    const room = bottom - SIDE_TOP;
    // As high as there is room for, so that a full team shows on a tall phone.
    let row = Phaser.Math.Clamp(room / gymnasts.length, theme.touch + 8, 124);
    // More of them than that: the last one in the picture shows half, so she sees that there are more.
    if (row * gymnasts.length > room + 1) row = room / (Math.floor(room / row - 0.5) + 0.5);
    const x = LEFT + SIDE_W / 2;
    const side = new ScrollList(this, SIDE_TOP, bottom, LEFT / 2, 0, LEFT + SIDE_W + GAP);
    this.side = side;
    gymnasts.forEach((g, i) => {
      const c = this.add.container(x, row * (i + 0.5));
      const name = panelText(this, 0, row / 2 - 24, g.name, 24);
      // A long name a little smaller, and then cut: her whole name stands beside her when chosen.
      // An emoji is one of them, a flag too.
      const letters = [...new Intl.Segmenter().segment(g.name)].map((s) => s.segment);
      while (name.width * NAME_MIN > NAME_W) {
        letters.pop();
        name.setText(`${letters.join('')}…`);
      }
      name.setScale(Math.min(1, NAME_W / name.width));
      c.add([
        tileShape(this, 0, 0, SIDE_W, row - 8, {
          selected: g === active,
          radius: 24,
          shadow: true,
        }),
        headView(this, g, row - 44, { occasion: this.occasion }).setY(-16),
        name,
      ]);
      c.setSize(SIDE_W, row).setInteractive({ useHandCursor: true });
      onTap(c, () => {
        if (g === active) return;
        SaveService.update((data) => (data.activeGymnastId = g.id));
        this.build();
      });
      side.content.add(c);
    });
    side.setContentHeight(row * gymnasts.length);
    // The chosen one is always in the picture.
    const top = row * gymnasts.indexOf(active);
    side.offset = Phaser.Math.Clamp(keep, top + row - room, top);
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
    this.registry.set(LOOK, DEFAULT_OCCASION); // what she gets first is hers in every look
    this.build();
  }

  // Garderob opens on the look shown here.
  // Garderob (clothes) and Ansikte (eyes, brows, mouth, hair and Smink) are two modes of Wardrobe.
  private openWardrobe(mode: 'clothes' | 'face'): void {
    const { id } = SaveService.activeGymnast();
    this.visit('Wardrobe', { gymnastId: id, occasion: this.occasion, mode });
  }
}
