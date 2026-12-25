import type Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config';
import { Cloud, cloudWords, type Friend } from '../services/Cloud';
import { Sound } from '../services/Sound';
import { artImage, backdrop } from '../ui/art';
import { createButton } from '../ui/Button';
import { confetti } from '../ui/effects';
import { friendName, helloArt } from '../ui/hellos';
import { openNameInput } from '../ui/NameInput';
import { openPanel, panelText, tileShape } from '../ui/Panel';
import { ScrollList } from '../ui/ScrollList';
import { onTap } from '../ui/tap';
import { toast } from '../ui/toast';
import { BaseScene } from './BaseScene';

const MID = GAME_WIDTH / 2;
const ROW = 150;
const LIST_TOP = 330;
const LIST_BOTTOM = 1090;

// Vänner: her friend code, the friends and what they have sent. Nothing is saved in the cloud before
// she has pressed Börja here.
export class FriendsScene extends BaseScene {
  private layer?: Phaser.GameObjects.Container;
  private list?: ScrollList;
  private busy = false;

  constructor() {
    super('Friends');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.layer = undefined;
    this.list = undefined;
    this.busy = false;
    backdrop(this, 'bg_welcome');
    this.addTitle('Vänner');
    this.addBackButton('MainMenu');
    this.build();
    if (Cloud.joined && !Cloud.moved) void this.look();
  }

  private async look(): Promise<void> {
    try {
      await Cloud.look(true);
    } catch (err) {
      if (this.scene.isActive()) toast(this, cloudWords(err));
      return;
    }
    if (!this.scene.isActive()) return;
    this.build();
    if (Cloud.hellos.length) this.showHellos();
  }

  // One thing at a time; what goes wrong is said in her words.
  private async run(what: () => Promise<unknown>, then?: () => void): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      await what();
      if (this.scene.isActive()) then?.();
    } catch (err) {
      if (this.scene.isActive()) toast(this, cloudWords(err));
    } finally {
      this.busy = false;
    }
  }

  private build(): void {
    this.list?.destroy();
    this.list = undefined;
    this.layer?.destroy();
    this.layer = this.add.container(0, 0);
    if (Cloud.moved) this.buildMoved(this.layer);
    else if (Cloud.joined) this.buildFriends(this.layer);
    else this.buildStart(this.layer);
  }

  private card(layer: Phaser.GameObjects.Container, top: number, bottom: number): void {
    layer.add(
      tileShape(this, MID, (top + bottom) / 2, GAME_WIDTH - 60, bottom - top, {
        shadow: true,
        radius: 36,
      }),
    );
  }

  private buildStart(layer: Phaser.GameObjects.Container): void {
    this.card(layer, 250, 1010);
    layer.add([
      artImage(this, MID, 380, 'icon_menu_team', 200, 190),
      panelText(
        this,
        MID,
        600,
        'Titta på dina vänners\nlag, rum och djur, och\nskicka hjärtan och stjärnor!',
        38,
      ),
      panelText(
        this,
        MID,
        745,
        'Dina vänner ser vad dina\ngymnaster och djur heter.\nFråga en vuxen först!',
        28,
      ),
      createButton(this, MID, 890, 'Börja', () =>
        this.run(
          () => Cloud.join(),
          () => {
            this.build();
            this.showSecret();
          },
        ),
      ),
      createButton(this, MID, 1100, 'Jag har en hemlig kod', () => this.askSecret(), {
        width: 460,
        tone: 'light',
      }),
    ]);
  }

  private buildMoved(layer: Phaser.GameObjects.Container): void {
    this.card(layer, 320, 850);
    layer.add([
      panelText(this, MID, 500, 'Ditt lag spelar på\nen annan telefon nu.', 42),
      createButton(this, MID, 700, 'Hämta hit laget', () => this.confirmBring(Cloud.secret)),
    ]);
  }

  private buildFriends(layer: Phaser.GameObjects.Container): void {
    this.card(layer, 150, 310);
    layer.add([
      panelText(this, MID, 188, 'Min vänkod', 28),
      panelText(this, MID, 252, Cloud.code, 58),
      createButton(this, MID, 1175, 'Byt telefon', () => this.showSecret(), {
        width: 300,
        tone: 'light',
      }),
    ]);
    const order = { asks: 0, friend: 1, asked: 2 };
    const friends = [...Cloud.friends].sort((a, b) => order[a.state] - order[b.state]);
    if (!friends.length) {
      layer.add(
        createButton(this, MID, 385, 'Ny vän', () => this.askCode(), { icon: 'icon_plus' }),
      );
      this.card(layer, 560, 800);
      layer.add(
        panelText(this, MID, 680, 'Ge din vänkod till en vän,\neller skriv in din väns kod!', 36),
      );
      return;
    }
    layer.add(
      createButton(this, 621, 75, '+ Ny', () => this.askCode(), { width: 170, tone: 'light' }),
    );
    this.list = new ScrollList(this, LIST_TOP, LIST_BOTTOM);
    friends.forEach((f, i) => this.list!.content.add(this.row(f, 75 + i * ROW)));
    this.list.setContentHeight(friends.length * ROW + 10);
  }

  private row(f: Friend, y: number): Phaser.GameObjects.Container {
    const w = GAME_WIDTH - 60;
    const c = this.add.container(MID, y, [tileShape(this, 0, 0, w, ROW - 16, { shadow: true })]);
    const left = 34 - w / 2;
    const words = (text: string, dy: number, size: number, room: number) => {
      const t = panelText(this, left, dy, text, size).setOrigin(0, 0.5);
      return t.setScale(Math.min(1, room / t.width));
    };
    if (f.state === 'asks') {
      c.add([
        words(friendName(f), -24, 36, 300),
        words('vill bli din vän', 22, 26, 300),
        createButton(this, 80, 0, 'Ja', () => this.answer(f, true), { width: 150 }),
        createButton(this, 242, 0, 'Nej', () => this.answer(f, false), {
          width: 150,
          tone: 'light',
        }),
      ]);
      return c;
    }
    if (f.state === 'asked') {
      c.add([
        words(f.code, -24, 34, 400),
        words('har inte svarat än', 22, 26, 400),
        createButton(this, 222, 0, 'Ta bort', () => this.confirmPart(f), {
          width: 190,
          tone: 'light',
        }),
      ]);
      return c;
    }
    c.add([
      words(friendName(f), 0, 42, 440),
      createButton(this, 210, 0, 'Titta', () => this.open(f), { width: 210 }),
    ]);
    c.setSize(w, ROW - 16).setInteractive({ useHandCursor: true });
    onTap(c, () => this.open(f));
    return c;
  }

  private open(friend: Friend): void {
    this.visit('Friend', { friend });
  }

  private answer(f: Friend, yes: boolean): void {
    void this.run(
      () => Cloud.answer(f.id, yes).then(() => Cloud.look(true)),
      () => {
        this.build();
        if (!yes) return;
        Sound.play('gift');
        confetti(this, 100, 40);
        toast(this, `Du och ${friendName(f)} är vänner nu!`);
      },
    );
  }

  private confirmPart(f: Friend): void {
    const panel = openPanel(this, 'Ta bort?', { top: 420, bottom: 860 });
    panel.add(
      panelText(this, MID, 600, `${friendName(f)}\nförsvinner från dina vänner.`, 34),
      createButton(
        this,
        MID - 155,
        755,
        'Ta bort',
        () => {
          panel.close();
          void this.run(
            () => Cloud.part(f.id).then(() => Cloud.look(true)),
            () => this.build(),
          );
        },
        { width: 290, tone: 'light' },
      ),
      createButton(this, MID + 155, 755, 'Behåll', () => panel.close(), { width: 290 }),
    );
  }

  private askCode(): void {
    openNameInput(
      this,
      '',
      (code) => {
        if (!code) return;
        void this.run(
          () => Cloud.ask(code).then(() => Cloud.look(true)),
          () => {
            this.build();
            toast(this, 'Bra! Nu ska din vän svara ja.');
          },
        );
      },
      { title: 'Din väns kod' },
    );
  }

  private showSecret(): void {
    const panel = openPanel(this, 'Hemlig kod', { top: 260, bottom: 1060 });
    panel.add(
      tileShape(this, MID, 480, 560, 130),
      panelText(this, MID, 480, Cloud.secret, 56),
      panelText(
        this,
        MID,
        660,
        'Skriv upp den tillsammans\nmed en vuxen. Med den kommer\nditt spel tillbaka på en ny telefon.\n\nVisa den inte för någon annan!',
        32,
      ),
      createButton(this, MID, 835, 'Klar', () => panel.close()),
      createButton(
        this,
        MID,
        965,
        'Hämta mitt gamla spel',
        () => {
          panel.close();
          this.askSecret();
        },
        { tone: 'light' },
      ),
    );
  }

  private askSecret(): void {
    openNameInput(this, '', (code) => code && this.confirmBring(code), { title: 'Hemlig kod' });
  }

  private confirmBring(secret: string): void {
    const panel = openPanel(this, 'Hämta spelet?', { top: 380, bottom: 920 });
    panel.add(
      panelText(
        this,
        MID,
        610,
        'Då kommer det sparade spelet hit,\ni stället för spelet som är\npå den här telefonen nu.\n\nFråga en vuxen först!',
        32,
      ),
      createButton(
        this,
        MID - 155,
        810,
        'Hämta',
        () => {
          panel.close();
          void this.run(() => Cloud.bring(secret));
        },
        { width: 290, tone: 'light' },
      ),
      createButton(this, MID + 155, 810, 'Nej', () => panel.close(), { width: 290 }),
    );
  }

  // What friends have sent since the last time, one row for each friend.
  private showHellos(): void {
    const from = new Map<number, string[]>();
    for (const h of Cloud.hellos) {
      const art = helloArt(h.emoji);
      if (art) from.set(h.sender, [...(from.get(h.sender) ?? []), art]);
    }
    const rows = [...from].slice(0, 6);
    void Cloud.seen().catch(() => undefined);
    if (!rows.length) return;
    const top = 640 - 120 - rows.length * 65;
    const panel = openPanel(this, 'Till dig!', { top, bottom: top + 300 + rows.length * 130 });
    rows.forEach(([id, pictures], i) => {
      const y = top + 200 + i * 130;
      const name = panelText(
        this,
        80,
        y,
        friendName(Cloud.friends.find((f) => f.id === id)),
        36,
      ).setOrigin(0, 0.5);
      panel.add(name.setScale(Math.min(1, 230 / name.width)));
      pictures.slice(0, 3).forEach((art, k) => {
        const p = artImage(this, 390 + k * 115, y, art, 100, 100);
        panel.add(p);
        const { scale } = p;
        p.setScale(0);
        this.tweens.add({
          targets: p,
          scale,
          duration: 350,
          delay: 200 + 150 * (i + k),
          ease: 'Back.out',
        });
      });
    });
    panel.add(
      createButton(this, MID, top + 210 + rows.length * 130, 'Åh, tack!', () => panel.close()),
    );
    Sound.play('gift');
    confetti(this, 60000 + 5, 40);
  }
}
