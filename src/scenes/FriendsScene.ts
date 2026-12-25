import type Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config';
import { Cloud, cloudWords, type Friend, type Hello } from '../services/Cloud';
import { Sound } from '../services/Sound';
import { artImage, backdrop } from '../ui/art';
import { ask } from '../ui/ask';
import { createButton, paint } from '../ui/Button';
import { confetti } from '../ui/effects';
import { askPart, friendName, helloArt } from '../ui/hellos';
import { openNameInput } from '../ui/NameInput';
import { openPanel, panelCount, panelText, tileShape, type Panel } from '../ui/Panel';
import { ScrollList } from '../ui/ScrollList';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { toast } from '../ui/toast';
import { BaseScene } from './BaseScene';

const MID = GAME_WIDTH / 2;
const ROW = 150;
const LIST_TOP = 330;
const LIST_BOTTOM = 1090;
const GROUPS = 6; // friends on one card of greetings

const fit = (t: Phaser.GameObjects.Text, room: number) => t.setScale(Math.min(1, room / t.width));

// Vänner: her friend code, the friends and what they have sent. Nothing is saved in the cloud before
// she has pressed Börja here.
export class FriendsScene extends BaseScene {
  private layer?: Phaser.GameObjects.Container;
  private list?: ScrollList;
  private busy = false;
  private stays = false; // a game is moving between two phones: she cannot leave
  private fresh = false; // something is new: shown as soon as no pop-up is open

  constructor() {
    super('Friends');
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COLORS.background);
    this.layer = undefined;
    this.list = undefined;
    this.busy = this.stays = this.fresh = false;
    backdrop(this, 'bg_welcome');
    this.addTitle('Vänner');
    this.addBackButton('MainMenu');
    this.build();
    if (Cloud.joined && !Cloud.moved) void this.look();
  }

  goBack(): boolean {
    return this.stays || super.goBack();
  }

  update(): void {
    if (!this.fresh || this.busy || panelCount(this)) return;
    this.fresh = false;
    this.build();
    if (Cloud.joined && !Cloud.moved) this.showHellos();
  }

  private async look(): Promise<void> {
    try {
      await Cloud.look(true);
    } catch (err) {
      if (this.scene.isActive()) this.say(cloudWords(err));
    }
    this.fresh = true;
  }

  // Beside the buttons, whichever card she has.
  private say(words: string): void {
    toast(this, words, Cloud.joined ? 1010 : 1215);
  }

  // One thing at a time; what goes wrong is said in her words and returned. `words`: what she waits
  // for when a game is on its way, else a card comes only if it takes long.
  private async run(
    what: () => Promise<unknown>,
    then?: () => void,
    words?: string,
  ): Promise<string | undefined> {
    if (this.busy) return undefined;
    this.busy = true;
    this.stays = !!words;
    let card: Panel | undefined;
    // The phone's own clock: the scene's runs late when the phone is busy.
    const late = window.setTimeout(
      () => (card = this.waitCard(words ?? 'Ett ögonblick…')),
      words ? 0 : 600,
    );
    const stop = () => window.clearTimeout(late);
    this.events.once('shutdown', stop);
    let why: string | undefined;
    try {
      await what();
    } catch (err) {
      why = (err as Error).message;
    }
    stop();
    this.events.off('shutdown', stop);
    card?.close();
    this.busy = this.stays = false;
    this.fresh = true;
    if (!this.scene.isActive()) return why;
    if (why) this.say(cloudWords({ message: why }));
    else then?.();
    return why;
  }

  private waitCard(words: string): Panel {
    const panel = openPanel(this, '', { top: 520, bottom: 760, closable: false });
    panel.add(panelText(this, MID, 605, words, 42));
    [-1, 0, 1].forEach((i) => {
      const dot = this.add.circle(MID + i * 50, 690, 13, paint(theme.accent));
      panel.add(dot);
      this.tweens.add({
        targets: dot,
        y: 672,
        duration: 320,
        delay: (i + 1) * 130,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
    });
    return panel;
  }

  private build(): void {
    const { offset } = this.list ?? { offset: 0 };
    this.list?.destroy();
    this.list = undefined;
    this.layer?.destroy();
    this.layer = this.add.container(0, 0);
    if (Cloud.moved) this.buildMoved(this.layer);
    else if (Cloud.joined) this.buildFriends(this.layer);
    else this.buildStart(this.layer);
    if (this.list) (this.list as ScrollList).offset = offset;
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
          () => this.showSecret(),
        ),
      ),
      createButton(this, MID, 1100, 'Jag har en hemlig kod', () => this.askSecret(), {
        width: 460,
        tone: 'light',
      }),
    ]);
  }

  private buildMoved(layer: Phaser.GameObjects.Container): void {
    this.card(layer, 300, 930);
    layer.add([
      panelText(this, MID, 440, 'Ditt lag spelar på\nen annan telefon nu.', 42),
      createButton(this, MID, 640, 'Hämta hit laget', () =>
        ask(
          this,
          'Hämta hit laget?',
          'Laget från den andra telefonen\nkommer hit.\n\nDet du har gjort på den här telefonen\nsedan dess försvinner.',
          'Hämta',
          () => this.bring(),
        ),
      ),
      createButton(
        this,
        MID,
        790,
        'Spela vidare här',
        () =>
          ask(
            this,
            'Spela vidare här?',
            'Då gäller laget på den här telefonen.\n\nDet du har gjort på den andra telefonen\nsedan dess försvinner.',
            'Spela här',
            () => void this.run(Cloud.stay, () => void this.look(), 'Flyttar laget…'),
          ),
        { tone: 'light' },
      ),
    ]);
  }

  private buildFriends(layer: Phaser.GameObjects.Container): void {
    this.card(layer, 150, 310);
    layer.add([
      panelText(this, MID, 188, 'Min vänkod', 28),
      fit(panelText(this, MID, 252, Cloud.code, 58), 600),
      createButton(this, MID - 155, 1175, 'Byt telefon', () => this.showSecret(), {
        width: 290,
        tone: 'light',
      }),
      createButton(this, MID + 155, 1175, 'Byt vänkod', () => this.askNewCode(), {
        width: 290,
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
    const words = (text: string, dy: number, size: number, room: number) =>
      fit(panelText(this, left, dy, text, size).setOrigin(0, 0.5), room);
    if (f.state === 'asks') {
      c.add([
        words(friendName(f), -24, 36, 280),
        words('vill bli din vän', 22, 26, 280),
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
        createButton(this, 222, 0, 'Ta bort', () => this.askPart(f), {
          width: 190,
          tone: 'light',
        }),
      ]);
      return c;
    }
    c.add([
      words(friendName(f), -20, 42, 375),
      words(f.code, 30, 26, 375),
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
      () => yes && this.newFriend(f.id),
    );
  }

  private newFriend(id: number): void {
    Sound.play('gift');
    confetti(this, 100, 40);
    this.say(`Du och ${friendName(Cloud.friends.find((f) => f.id === id))}\när vänner nu!`);
  }

  private askPart(f: Friend): void {
    askPart(this, f, () => void this.run(() => Cloud.part(f.id).then(() => Cloud.look(true))));
  }

  private askCode(typed = ''): void {
    openNameInput(this, typed, (code) => code && void this.sendCode(code), {
      title: 'Din väns kod',
    });
  }

  private async sendCode(code: string): Promise<void> {
    let state = '';
    const why = await this.run(
      () =>
        Cloud.ask(code).then((got) => {
          state = got.state;
          return Cloud.look(true);
        }),
      () => {
        const words: Record<string, string> = {
          asked: 'Bra! Nu ska din vän svara ja.',
          again: 'Du har redan frågat.\nNu ska din vän svara ja.',
          already: 'Ni är redan vänner!',
        };
        if (words[state]) return this.say(words[state]);
        const friend = Cloud.friends.at(-1); // the newest: both had asked
        if (friend) this.newFriend(friend.id);
      },
    );
    if (why === 'code' && this.scene.isActive()) this.askCode(code);
  }

  private askNewCode(): void {
    ask(
      this,
      'Byt vänkod?',
      `Du får en ny kod.\n${Cloud.code} slutar att fungera.\n\nDina vänner är kvar.`,
      'Byt',
      () => void this.run(() => Cloud.renew()),
      'Behåll',
    );
  }

  private showSecret(): void {
    const panel = openPanel(this, 'Hemlig kod', { top: 260, bottom: 1060 });
    panel.add(
      tileShape(this, MID, 480, 560, 130),
      fit(panelText(this, MID, 480, Cloud.secret, 56), 500),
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

  private askSecret(typed = ''): void {
    openNameInput(
      this,
      typed,
      (code) =>
        code &&
        ask(
          this,
          'Hämta spelet?',
          'Då kommer det sparade spelet hit.\n\nSpelet som är på den här telefonen\nnu försvinner härifrån.\n\nFråga en vuxen först!',
          'Hämta',
          () => this.bring(code),
        ),
      { title: 'Hemlig kod' },
    );
  }

  private bring(typed?: string): void {
    void this.run(() => Cloud.bring(typed), undefined, 'Hämtar laget…').then((why) => {
      if (why === 'secret' && this.scene.isActive()) this.askSecret(typed);
    });
  }

  // What friends have sent since the last time, one row for each friend. More friends than there is
  // room for come on the next card.
  private showHellos(): void {
    const from = new Map<number, Hello[]>();
    for (const h of Cloud.hellos)
      if (helloArt(h.emoji)) from.set(h.sender, [...(from.get(h.sender) ?? []), h]);
    const rows = [...from].slice(0, GROUPS);
    if (!rows.length) return;
    void Cloud.seen(rows.flatMap(([, hellos]) => hellos)).catch(() => undefined);
    const top = 640 - 120 - rows.length * 65;
    const panel = openPanel(this, 'Till dig!', { top, bottom: top + 300 + rows.length * 130 });
    panel.onDestroy(() => (this.fresh ||= from.size > GROUPS));
    rows.forEach(([id, hellos], i) => {
      const y = top + 200 + i * 130;
      const friend = Cloud.friends.find((f) => f.id === id);
      const line = (text: string, dy: number, size: number) =>
        panel.add(fit(panelText(this, 80, y + dy, text, size).setOrigin(0, 0.5), 230));
      line(friendName(friend), friend?.name ? -16 : 0, 36);
      if (friend?.name) line(friend.code, 24, 24);
      hellos.forEach(({ emoji }, k) => {
        const p = artImage(this, 390 + k * 115, y, helloArt(emoji)!, 100, 100);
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
