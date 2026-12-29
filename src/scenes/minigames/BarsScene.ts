import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config';
import { bars, equipment } from '../../ui/apparatus';
import { artImage, backdrop, followShadow } from '../../ui/art';
import { burst } from '../../ui/effects';
import { MINIGAMES } from '../../data/minigames';
import { TRACKS, type Track } from '../../data/tracks';
import { PatternGameScene } from './PatternGameScene';
import { paint } from '../../ui/Button';
import theme from '../../ui/theme.json';
import { Sound } from '../../services/Sound';

const BAR_X = GAME_WIDTH / 2;
// Lowered so 180 deg handstand, giant swing top, and release flight stay completely below the
// move card (y = 140..360) while hanging feet remain above the blue landing mat (y = 960).
const BAR_Y = 655;
const GYMNAST_H = 290;
// Time for three laps, by level; the other tasks get EXTRA on top of their share of it.
const TIME_MS = [9600, 8700, 7800, 7200, 6600];
const TOP_SPEED = 620; // degrees per second: how fast she can follow the finger
const RING = 240; // from the bar to the middle of the track, when it is round
const PICTURE = 720; // the track's own picture: this wide and high, the bar in its middle
// Half the width of the track: narrower with the level, and with every round. Never narrower than
// a child's finger.
const HALF = [92, 86, 80, 73, 66];
const NARROWER = 4.5;
const NARROWEST = 48;
const BACK = 145; // turned back this far she goes the wrong way
const OWN = 90; // the least of a lap that the finger does; she may swing down the last bit
const NEAR = 14; // this far beside it is still on it

// What she does, three things a round and a star for each.
//   lap: once around. turn: once around the other way. two: twice around in one go.
//   hold: a handstand, still on top. catch: let go at the star and take the bar again.
//   off: let go in the green, down on the mat.
type Task = 'lap' | 'turn' | 'two' | 'hold' | 'catch' | 'off';
const EXTRA: Record<Task, number> = {
  lap: 0,
  turn: 700,
  two: 2200,
  hold: 1800,
  catch: 1800,
  off: 1800,
};
const SAY: Record<Task, string> = {
  lap: 'Snurra med fingret!',
  turn: 'Byt håll!',
  two: 'Två varv!',
  hold: 'Stanna högst upp!',
  catch: 'Släpp vid stjärnan!',
  off: 'Snurra och släpp i det gröna!',
};
// How many of a round's three are tricks, by level and round; the rest are laps. Which ones and in
// what order is new every game. The last round always ends with the way down.
const TRICKS = [
  [1, 1, 2, 2, 2],
  [1, 2, 2, 2, 2],
  [2, 2, 2, 3, 3],
  [2, 3, 3, 3, 3],
  [3, 3, 3, 3, 3],
];
const KNOWN: Task[][] = [
  ['turn', 'hold'],
  ['turn', 'hold', 'catch'],
  ['turn', 'hold', 'catch'],
  ['turn', 'hold', 'catch', 'two'],
  ['turn', 'hold', 'catch', 'two'],
];

function routine(level: number): Task[][] {
  const { Shuffle } = Phaser.Utils.Array;
  let bag: Task[] = [];
  let before: Task = 'lap';
  // A round never begins with the trick the last one ended on.
  const order = (tasks: Task[]) => {
    if (tasks[0] === before && before !== 'lap') tasks.push(...tasks.splice(0, 1));
    before = tasks[tasks.length - 1];
    return tasks;
  };
  return TRICKS[level - 1].map((n, round, all) => {
    const last = round === all.length - 1;
    const picked: Task[] = [];
    while (picked.length < (last ? n - 1 : n)) {
      if (!bag.some((t) => !picked.includes(t))) bag = [...bag, ...Shuffle([...KNOWN[level - 1]])];
      const at = bag.findIndex((t) => !picked.includes(t));
      picked.push(...bag.splice(at, 1));
    }
    // The first trick of a game comes after a lap, so she has the feel of it.
    if (!round && n === 1) return order(['lap', ...picked, 'lap']);
    while (picked.length < (last ? 2 : 3)) picked.push('lap');
    return last ? [...order(Shuffle(picked)), 'off'] : order(Shuffle(picked));
  });
}

// The green on the track, in degrees from where she hangs, the way she goes: its middle, and how
// far to each side by level.
const GREEN = { hold: [180], catch: [100, 120, 140], off: [110, 130] };
const GREEN_HALF = [38, 34, 30, 27, 24];
const HOLD_MS = [600, 700, 800, 900, 1000];
const CATCH_MS = [900, 800, 700, 550, 400]; // she still counts as caught this long after a flight

interface Hand {
  angle?: number;
  turned: number;
  // Where it is, from its last event: Phaser's own worldY is wrong for a finger that is still.
  x: number;
  y: number;
  fromX: number; // where it came down
  fromY: number;
}

// Barr: she hangs from the high bar. Draw circles around the bar with a finger and she swings
// along. The finger stays on a track that gets narrower, and each round has its own three things to
// do on it (ROUTINES) before the time is up.
export class BarsScene extends PatternGameScene {
  protected readonly def = MINIGAMES.find((g) => g.id === 'bars')!;
  protected readonly introText = `Snurra runt stången\nmed fingret, så snurrar {name}!\nHåll dig på banan.`;
  private pivot!: Phaser.GameObjects.Container;
  private spinning = false;
  private routine: Task[][] = [];
  private tasks: Task[] = [];
  private greenAt = 0; // the middle of the green in this task
  private did = 0; // how many of them she has done
  private from = 0; // where she hung when the task began, in degrees
  private once = false; // the first of two laps is done
  private wrong = false; // she has been told that she goes the wrong way
  private far = 0; // the furthest she came before that; then the least, before she turned again
  private held = 0; // ms still in the green
  private base = 0; // where she was when the finger began on this lap; it moves when she only swings
  private flying = false; // between the bar and the bar
  private caught = false;
  private star!: Phaser.GameObjects.Image; // in the middle of the green
  private off = 0; // when the finger left the track (0: it is on it)
  private side: 1 | -1 = 1; // the way she goes: 1 is clockwise
  private limit = 0; // ms she has
  private wanted = 0; // where the finger has turned her to, in degrees since the start
  private turned = 0; // where she is
  private left = 0; // ms
  // Every finger on the screen: its angle around the bar and how far it has turned. The one that
  // has turned the most is hers, so a thumb that holds the phone does nothing.
  private readonly hands = new Map<Phaser.Input.Pointer, Hand>();
  private turner?: Phaser.Input.Pointer;
  private touched = false;
  private tracks: Track[] = []; // a new one for each round
  private track!: Phaser.GameObjects.Image;
  private drawn = ''; // what the track's picture shows
  private guide!: Phaser.GameObjects.Graphics;
  private signs!: Phaser.GameObjects.Graphics; // the arrows, in front of the bars
  private frame!: Phaser.GameObjects.Graphics; // the bars, in front of the track
  private hand!: Phaser.GameObjects.Image;
  private hangY = 134;

  constructor() {
    super('Bars');
  }

  protected drawWorld(): void {
    const g = (this.frame = this.add.graphics());
    if (!backdrop(this, 'bg_gym_hall')) {
      g.fillStyle(0xf6e7d2, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
      g.fillStyle(0xe8d3b6, 1).fillRect(0, 0, GAME_WIDTH, 300);
      g.fillStyle(0x6fa8dc, 1).fillRect(0, 1000, GAME_WIDTH, GAME_HEIGHT - 1000);
    }
    if (equipment(this, 'equip_mat', GAME_WIDTH / 2, 1050, 700)) {
      this.frame = this.add.graphics();
      bars(this.frame, 118, GAME_WIDTH - 118, BAR_Y, 829, 1010);
      return;
    }
    g.fillStyle(0x4f8fd0, 1).fillRoundedRect(20, 960, GAME_WIDTH - 40, 90, 20);
    // Uprights, the low bar behind and the high bar in front.
    g.fillStyle(0x7a7a85, 1);
    g.fillRect(120, 530, 20, 470).fillRect(GAME_WIDTH - 140, 530, 20, 470);
    g.fillStyle(0xc9a06c, 1).fillRoundedRect(130, 820, GAME_WIDTH - 260, 18, 9);
    g.fillStyle(0xd9b48c, 1).fillRoundedRect(110, BAR_Y - 9, GAME_WIDTH - 220, 18, 9);
  }

  protected gymnastStart() {
    return { x: BAR_X, y: BAR_Y + this.hangY, height: GYMNAST_H };
  }

  create(data: { gymnastId?: string }): void {
    super.create(data);
    this.hangY = this.view.gripOffsetY();
    // Re-parent the gymnast under a pivot at the bar with her raised hands at (0, 0) on the bar,
    // so rotating the pivot turns her around her grip, not her head.
    this.pivot = this.add.container(BAR_X, BAR_Y);
    this.pivot.add(this.view);
    this.view.setPosition(0, this.hangY);
    const shadow = followShadow(this, this.view, GYMNAST_H / 2 - 8, 130, () => 1070);
    this.children.moveBelow(shadow, this.pivot);
    void this.view.setGripMode(true);
    this.spinning = false;
    this.routine = routine(this.level);
    // Round first, to learn it; then a new shape every round.
    const [round, ...shapes] = TRACKS;
    this.tracks = [round, ...Phaser.Utils.Array.Shuffle(shapes)];
    this.drawn = '';
    if (!this.textures.exists('bars-track'))
      this.textures.createCanvas('bars-track', PICTURE, PICTURE);
    this.track = this.add.image(BAR_X, BAR_Y, 'bars-track').setVisible(false);
    this.children.moveBelow(this.track, this.frame);
    this.guide = this.add.graphics();
    this.children.moveBelow(this.guide, this.frame);
    this.signs = this.add.graphics();
    this.children.moveBelow(this.signs, this.pivot);
    this.star = artImage(this, 0, 0, 'icon_star', 64, 64).setVisible(false);
    this.children.moveAbove(this.star, this.signs);
    this.hand = artImage(this, 0, 0, 'icon_hand', 110, 110);
    this.hand.setDepth(200).setVisible(false);
    this.hands.clear();
    this.turner = undefined;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      for (const f of this.hands.values()) f.turned = 0;
      const [x, y] = [p.x, p.worldY];
      this.hands.set(p, { angle: this.angleOf(x, y), turned: 0, x, y, fromX: x, fromY: y });
      if (!this.turner?.isDown) this.turner = p;
      if (this.flying) this.caught = true;
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => p.isDown && this.turn(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      this.hands.delete(p);
      if (p !== this.turner) return;
      this.turner = undefined;
      this.letGo();
    });
  }

  // Between rounds she keeps hold of the bar: a happy little swing instead of a cheer.
  protected override react(got: number): Promise<void> {
    if (this.round >= this.def.rounds) return super.react(got);
    this.tweens.add({
      targets: this.pivot,
      angle: got > 0 ? 14 : 5,
      duration: 150,
      yoyo: true,
      repeat: 1,
      ease: 'Sine.inOut',
    });
    return Promise.resolve();
  }

  protected playRound(): void {
    this.tweens.killTweensOf(this.pivot);
    this.pivot.setAngle(0);
    this.view.setPosition(0, this.hangY);
    void this.view.setGripMode(true);
    this.side = 1;
    this.tasks = this.routine[this.round - 1];
    this.limit = this.tasks.reduce((ms, t) => ms + TIME_MS[this.level - 1] / 3 + EXTRA[t], 0);
    this.wanted = this.turned = this.from = 0;
    this.did = this.held = this.off = 0;
    this.flying = false;
    this.left = this.limit;
    for (const f of this.hands.values())
      Object.assign(f, { angle: this.angleOf(f.x, f.y), turned: 0 });
    this.touched = false;
    this.spinning = true;
    this.begin();
  }

  private get task(): Task {
    return this.tasks[Math.min(this.did, this.tasks.length - 1)];
  }

  private begin(): void {
    this.held = 0;
    this.wrong = this.once = false;
    const greens = GREEN[this.task as keyof typeof GREEN];
    this.greenAt = greens ? Phaser.Utils.Array.GetRandom(greens) : 0;
    // The finger points out where to stay; at the star she lets go.
    this.star.setTexture(this.task === 'hold' ? 'icon_hand' : 'icon_star').setDisplaySize(72, 72);
    if (this.task === 'turn') this.side = this.side > 0 ? -1 : 1;
    this.far = this.base = this.gone;
    this.tell();
  }

  private tell(): void {
    if (this.wrong) return this.say('Åt andra hållet!');
    if (this.once) return this.say('Ett varv till!');
    // First in a round there is no way to change yet.
    this.say(!this.did && this.task === 'turn' ? 'Följ pilarna!' : SAY[this.task]);
  }

  // Half the width of the track in this round.
  private get half(): number {
    return Math.max(NARROWEST, HALF[this.level - 1] - (this.round - 1) * NARROWER);
  }

  private get shape(): Track {
    return this.tracks[(Math.max(1, this.round) - 1) % this.tracks.length];
  }

  // The middle of the track at this angle around the bar (degrees, 0 is right and 90 is down).
  private spot(degrees: number): { x: number; y: number } {
    const { far } = this.shape;
    const at = Phaser.Math.Wrap(degrees, 0, 360);
    const i = Math.floor(at) % 360;
    const d = RING * Phaser.Math.Linear(far[i], far[(i + 1) % 360], at - Math.floor(at));
    const a = Phaser.Math.DegToRad(at);
    return { x: BAR_X + Math.cos(a) * d, y: BAR_Y + Math.sin(a) * d };
  }

  // Where the finger is around the bar; undefined beside the track.
  private angleOf(x: number, y: number): number | undefined {
    const dx = x - BAR_X;
    const dy = y - BAR_Y;
    const at = Phaser.Math.RadToDeg(Math.atan2(dy, dx));
    // The track bends: the nearest of it may be a bit to the side.
    for (let by = -60; by <= 60; by += 3) {
      const s = this.spot(at + by);
      if (Math.hypot(s.x - x, s.y - y) <= this.half + NEAR) return at;
    }
    return undefined;
  }

  private turn(p: Phaser.Input.Pointer): void {
    const f = this.hands.get(p);
    if (!f) return;
    f.x = p.x;
    f.y = p.worldY;
    if (!this.spinning) return;
    const before = f.angle;
    f.angle = this.angleOf(f.x, f.y);
    if (f.angle === undefined || before === undefined) return;
    const by = Phaser.Math.Angle.WrapDegrees(f.angle - before);
    f.turned += by;
    const lead = this.turner && this.hands.get(this.turner);
    if (!lead || Math.abs(f.turned) > Math.abs(lead.turned)) this.turner = p;
    if (p !== this.turner || this.flying) return;
    // She can only be a little behind: a very quick finger does not store up laps.
    this.wanted = Phaser.Math.Clamp(this.wanted + by, this.turned - 170, this.turned + 170);
    this.touched = true;
  }

  // How far she has come in this task, the way it goes.
  private get gone(): number {
    return (this.turned - this.from) * this.side;
  }

  private get green(): boolean {
    if (!this.greenAt || (this.task === 'off' && this.gone < 270)) return false;
    // The handstand is on top whichever way she comes.
    const off = Phaser.Math.Angle.WrapDegrees(this.gone - this.greenAt);
    return Math.abs(off) <= GREEN_HALF[this.level - 1];
  }

  update(_time: number, delta: number): void {
    if (!this.spinning) return;
    const ms = Math.min(50, delta) * this.tweens.timeScale;
    if (this.flying) return this.drawGuide();
    if (this.touched) this.left -= ms;
    const finger = this.turner && this.hands.get(this.turner);
    if (finger?.angle === undefined) {
      // Without a finger on the track she swings back down.
      const down = Math.round(this.turned / 360) * 360;
      this.wanted = Phaser.Math.Linear(this.wanted, down, 1 - Math.exp(-ms / 260));
    } else {
      // Her feet come to the finger, wherever on the track it took hold.
      let to = Phaser.Math.Angle.WrapDegrees(finger.angle - 90 - this.wanted);
      // About as far both ways: she goes the way of the arrows.
      if (to * this.side < -140) to += 360 * this.side;
      this.wanted += Phaser.Math.Clamp(to, -ms * 0.12, ms * 0.12);
    }
    // Beside the track; before she has begun a finger that only rests there says nothing.
    const moves =
      this.touched ||
      (!!finger && Math.hypot(finger.x - finger.fromX, finger.y - finger.fromY) > 60);
    this.stray(!!finger && finger.angle === undefined && moves);
    const most = (TOP_SPEED * ms) / 1000;
    const before = this.gone;
    this.turned += Phaser.Math.Clamp(this.wanted - this.turned, -most, most);
    if (finger?.angle === undefined) this.base += this.gone - before;
    this.base = Math.min(this.base, this.gone);
    // The first lap goes whichever way she likes.
    const free = !this.did && !this.once && this.task !== 'turn';
    if (free && this.turned * this.side < -5) {
      this.side = this.side > 0 ? -1 : 1;
      this.base = this.gone;
    }
    // The wrong way: never more than a lap to turn back, and the lap she has done stays done.
    if (this.gone < (this.once ? 180 : -270)) this.shift(1);
    // Let go on top of the bar she swings down to the end of a lap she has not done: once more.
    if (this.gone >= (this.once ? 719 : 359) && this.gone - this.base < OWN) this.shift(-1);
    this.pivot.setAngle(this.turned);
    this.watch(free || this.task === 'hold' || finger?.angle === undefined);
    if (!this.greenAt) {
      const around = this.task === 'two' ? 720 : 360;
      if (this.gone >= around - 1) this.next(this.from + around * this.side);
      else if (this.task === 'two' && !this.once && this.gone >= 360) {
        this.once = true;
        Sound.play('whoosh');
        burst(this, BAR_X, BAR_Y, 'star', 2);
        this.tell();
      }
    } else if (this.task === 'hold') {
      this.held = this.green && finger ? this.held + ms : Math.max(0, this.held - ms * 2);
      if (this.held >= HOLD_MS[this.level - 1]) this.next();
    }
    if (!this.spinning) return;
    this.drawGuide();
    if (this.left <= 0) this.finishSpin(this.did);
  }

  // A lap more or less behind her.
  private shift(laps: 1 | -1): void {
    this.from -= 360 * laps * this.side;
    this.far += 360 * laps;
    this.base = this.gone;
  }

  // Does she go the way of the arrows? Told when the finger has turned her back a good bit, until it
  // turns again. Swinging down by herself is no way at all.
  private watch(any: boolean): void {
    if (any) this.far = this.gone;
    else this.far = Math[this.wrong ? 'min' : 'max'](this.far, this.gone);
    const by = this.gone - this.far;
    if (this.wrong ? by < 40 : by > -BACK) return;
    this.wrong = !this.wrong;
    this.far = this.gone;
    this.tell();
  }

  // The finger is beside the track: it blinks, and a word when it stays there.
  private stray(on: boolean): void {
    const before = this.off;
    this.off = on ? before || this.time.now : 0;
    if (before && !on) this.tell();
    else if (on && this.time.now - before > 350 && before > 0) {
      this.off = -1; // said
      this.say('Håll dig på banan!');
    } else if (before < 0 && on) this.off = -1;
  }

  // One thing done: a star, and on to the next from where she hangs. On top of the bar it counts from
  // the bottom behind her, the way the next one goes: she may have stopped on either side of the top.
  private next(from?: number): void {
    this.did++;
    if (from !== undefined) this.from = from;
    Sound.play(this.task === 'lap' ? 'whoosh' : 'sparkle');
    burst(this, BAR_X, BAR_Y, 'star', 4);
    if (this.did >= this.tasks.length) this.finishSpin(this.did);
    else {
      this.begin();
      const laps = (this.turned * this.side) / 360;
      if (from !== undefined) return;
      this.from = Math.floor(laps) * 360 * this.side;
      this.far = this.base = this.gone;
    }
  }

  // The finger lifts. In the green she flies: up over the bar, and a press takes it again.
  private letGo(): void {
    if (!this.spinning || this.flying || !this.greenAt) return;
    // Slipped off the track as it lifted: the word is about the trick.
    if (this.off) this.tell();
    this.off = 0;
    if (!this.green) return this.missed();
    if (this.task === 'hold') return this.answer('Håll kvar!');
    if (this.task === 'off') return this.next(this.from);
    this.flying = true;
    this.caught = false;
    this.say('Ta tag igen!');
    Sound.play('whoosh');
    const down = Math.round(this.turned / 360) * 360;
    this.release(() => {
      this.wanted = this.turned = down;
      this.pivot.setAngle(down);
      // She has the bar all the same. A press a little late counts too, else she may try again.
      const late = this.time.now + CATCH_MS[this.level - 1];
      const look = () => {
        if (!this.spinning || (!this.caught && this.time.now < late)) return;
        this.events.off('update', look);
        this.flying = false;
        for (const f of this.hands.values()) f.angle = this.angleOf(f.x, f.y);
        if (this.caught) return this.next(down);
        this.from = down;
        this.begin();
        this.answer('Ta tag lite snabbare!');
      };
      this.events.off('update', look).on('update', look);
      this.events.once('shutdown', () => this.events.off('update', look));
    });
  }

  // She let go outside the green: too early or too late. Down at the bottom it says nothing.
  private missed(): void {
    const at = Phaser.Math.Wrap(this.gone, 0, 360);
    if (at < 40 || at > 320) return;
    if (this.task === 'hold') return this.answer('Håll kvar!');
    if (this.wrong || this.far - this.gone > 40) return this.answer('Åt andra hållet!');
    if (this.task === 'off' && this.gone < 270) return this.answer('Ett varv först!');
    // The way down has its green on the second time around.
    const past =
      this.task === 'off' && this.gone < 360
        ? -1
        : Phaser.Math.Angle.WrapDegrees(this.gone - this.greenAt);
    this.answer(past < 0 ? 'Lite för tidigt!' : 'Lite för sent!');
  }

  // A word about what she just did, then what to do again.
  private answer(word: string): void {
    Sound.play('almost');
    this.say(word);
    const { did, round } = this;
    this.time.delayedCall(1300 * this.time.timeScale, () => {
      const same = this.spinning && !this.flying && did === this.did && round === this.round;
      if (same && !this.off) this.tell();
    });
  }

  // Up above the bar in straddle, then back on the grip. The top (-85) keeps her head below the
  // words. Her arms are back up before her hands reach the bar (bar_release_flight).
  private release(then: () => void): void {
    void this.view.setGripMode(false);
    void this.view.play('bar_release_flight');
    this.tweens.add({ targets: this.pivot, angle: 0, duration: 200, ease: 'Sine.out' });
    // The flight runs at real speed (like the pose), so the arms are always up in time.
    this.tweens.add({
      targets: this.view,
      y: -85,
      duration: 450 * (this.tweens.timeScale || 1),
      yoyo: true,
      ease: 'Quad.out',
      onComplete: () => {
        this.view.stopMove();
        void this.view.setGripMode(true);
        this.view.setPosition(0, this.hangY);
        then();
      },
    });
  }

  // The track with its green, drawn again only when it looks different.
  private drawTrack(mid: number, open: boolean): void {
    const wide = this.half * 2;
    const blink = !!this.off && Math.floor(this.time.now / 160) % 2 > 0;
    const shown = this.greenAt > 0 && !this.flying;
    // How much of the handstand she has done, in steps.
    const held = Math.ceil((20 * this.held) / HOLD_MS[this.level - 1]) / 20;
    const track = this.shape;
    const look = [track.id, wide, blink, shown && [mid, open, held]].join();
    this.track.setVisible(true);
    if (look === this.drawn) return;
    this.drawn = look;
    const picture = this.textures.get('bars-track') as Phaser.Textures.CanvasTexture;
    const c = picture.context;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, PICTURE, PICTURE);
    c.lineJoin = 'round';
    const line = (from: number, to: number, width: number, colour: string) => {
      c.beginPath();
      const n = Math.ceil((to - from) / 2);
      for (let i = 0; i <= n; i++) {
        const { x, y } = this.spot(from + ((to - from) * i) / n);
        c.lineTo(x - BAR_X + PICTURE / 2, y - BAR_Y + PICTURE / 2);
      }
      if (to - from === 360) c.closePath();
      c.lineWidth = width;
      c.strokeStyle = colour;
      c.stroke();
    };
    line(0, 360, wide, blink ? '#ffdbe6' : '#e6dafb');
    c.globalCompositeOperation = 'source-atop';
    if (shown) {
      const h = GREEN_HALF[this.level - 1];
      line(mid - h, mid + h, wide + 40, open ? '#7be0a8' : '#d3f0df');
      if (held) line(mid - h, mid - h + 2 * h * held, wide + 40, '#3fbf7d');
    }
    // Its shape, to follow.
    c.setLineDash([2, 26]);
    c.lineCap = 'round';
    line(0, 360, 8, blink ? '#ffb3c8' : '#c9b5ef');
    c.setLineDash([]);
    c.lineCap = 'butt';
    c.globalCompositeOperation = 'destination-over';
    line(0, 360, wide + 12, blink ? '#ff8fb0' : '#b79be8');
    picture.refresh();
  }

  // The track around the bar with arrows on it, the green, a dot for each task and the time.
  private drawGuide(): void {
    const g = this.guide.clear();
    const shown = this.greenAt > 0 && !this.flying;
    const mid = 90 + this.from + this.greenAt * this.side;
    const open = this.task !== 'off' || this.gone >= 270;
    this.drawTrack(mid, open);
    const m = this.spot(mid);
    this.star.setPosition(m.x, m.y).setAlpha(open ? 1 : 0.4);
    this.star.setVisible(shown);
    const s = this.signs.clear();
    for (const spot of [0, 120, 240]) {
      const turn = ((this.limit - this.left) / 14) * this.side * 0.4;
      const a = spot + 30 + turn;
      // They fade by the star, and in the whole green in the handstand: there she stays.
      const away = Math.abs(Phaser.Math.Angle.WrapDegrees(a - mid));
      const near = this.task === 'hold' ? GREEN_HALF[this.level - 1] + 4 : 16;
      const seen = shown ? Phaser.Math.Clamp((away - near) / 8, 0, 1) : 1;
      if (!seen) continue;
      s.lineStyle(14, paint(theme.berry), seen);
      const { x, y } = this.spot(a);
      const [back, on] = [this.spot(a - 5 * this.side), this.spot(a + 5 * this.side)];
      const step = Math.hypot(on.x - back.x, on.y - back.y);
      const [tx, ty] = [(on.x - back.x) / step, (on.y - back.y) / step];
      // 60 from its point to its ends.
      s.beginPath()
        .moveTo(x - tx * 24 + ty * 30, y - ty * 24 - tx * 30)
        .lineTo(x + tx * 24, y + ty * 24)
        .lineTo(x - tx * 24 - ty * 30, y - ty * 24 + tx * 30)
        .strokePath();
    }
    this.tasks.forEach((_, i) => {
      const x = BAR_X + (i - 1) * 70;
      g.fillStyle(0xffffff, 1).fillCircle(x, 1130, 27);
      g.fillStyle(i < this.did ? 0xffbc28 : 0xe3d9f2, 1).fillCircle(x, 1130, 20);
    });
    g.fillStyle(0xffffff, 1).fillRoundedRect(190, 1180, 340, 30, 15);
    const w = Math.max(20, 328 * (this.left / this.limit));
    g.fillStyle(0x7be0a8, 1).fillRoundedRect(196, 1186, w, 18, 9);
    // Until she tries: a hand that shows how.
    this.hand.setVisible(!this.touched);
    if (!this.touched) {
      const { x, y } = this.spot(90 + (this.time.now / 8.7) * this.side);
      this.hand.setPosition(x + 20, y + 40);
    }
  }

  private finishSpin(got: number): void {
    this.spinning = false;
    this.guide.clear();
    this.track.setVisible(false);
    this.signs.clear();
    this.star.setVisible(false);
    this.hand.setVisible(false);
    this.award(got);
    if (this.task === 'off' && got === this.tasks.length) return this.away();
    // Down to hanging: the way she was going, or a little back when she has just passed it.
    const past = Phaser.Math.Wrap(this.turned * this.side, 0, 360);
    const to =
      Math[past < 150 ? 'floor' : 'ceil']((this.turned * this.side) / 360) * 360 * this.side;
    this.tweens.add({
      targets: this.pivot,
      angle: { from: this.turned, to: got ? to : Math.round(this.turned / 360) * 360 },
      duration: got ? 350 : 500,
      ease: 'Sine.out',
      onComplete: () => {
        this.pivot.setAngle(0);
        this.perform(got);
      },
    });
  }

  // The way down begins where she let go: up in a somersault and onto the mat, feet first.
  private away(): void {
    const angle = Phaser.Math.Angle.WrapDegrees(this.turned);
    const a = Phaser.Math.DegToRad(angle);
    const middle = this.view.middleY();
    const r = this.hangY + middle;
    void this.view.setGripMode(false);
    this.pivot.remove(this.view);
    this.add.existing(this.view);
    this.view.setPosition(BAR_X - Math.sin(a) * r, BAR_Y + Math.cos(a) * r - middle).setAngle(0);
    // On around to standing, curled up.
    Sound.play('whoosh');
    this.salto(850, this.side > 0 ? 'salto' : 'salto_back', angle);
    this.tweens.add({ targets: this.view, x: BAR_X + 90 * this.side, duration: 850 });
    this.tweens.chain({
      targets: this.view,
      tweens: [
        { y: this.view.y - 70, duration: 280, ease: 'Quad.out' },
        { y: 1070 - GYMNAST_H / 2 + 8, duration: 570, ease: 'Quad.in' },
      ],
      onComplete: () => {
        Sound.play('thud');
        this.roundDone();
      },
    });
  }

  // Two laps or more: she shows her move as well. The last round is the dismount.
  private perform(got: number): void {
    const done = () => {
      this.pivot.setAngle(0);
      this.view.setPosition(0, this.hangY).setAngle(0).setScale(Math.abs(this.view.scaleX));
      void this.view.setGripMode(true);
      this.roundDone();
    };
    if (got < 2 && this.round < this.def.rounds) return done();
    Sound.play('whoosh');
    const last = this.round === this.def.rounds;
    if (last) {
      // Dismount: one giant swing around the grip, let go and land on the mat.
      this.tweens.add({
        targets: this.pivot,
        angle: this.pivot.angle + 360,
        duration: 800,
        ease: 'Sine.in',
        onComplete: () => {
          void this.view.setGripMode(false);
          this.pivot.remove(this.view);
          this.add.existing(this.view);
          this.view.setPosition(BAR_X, BAR_Y + this.hangY).setAngle(0);
          // On the mat, in front of the bars.
          if (got >= 2) this.salto(850, 'salto');
          else {
            this.turning = true;
            void this.view.play('relax');
          }
          this.tweens.add({ targets: this.view, x: BAR_X + 90, duration: 850 });
          this.tweens.chain({
            targets: this.view,
            tweens: [
              { y: this.view.y - 90, duration: 300, ease: 'Quad.out' },
              { y: 1070 - GYMNAST_H / 2 + 8, duration: 550, ease: 'Quad.in' },
            ],
            onComplete: () => {
              Sound.play('thud');
              this.roundDone();
            },
          });
        },
      });
      return;
    }
    if (this.move?.id === 'handstand') {
      // Swing up around the grip to balanced handstand over the bar, hold, then swing down.
      this.tweens.add({
        targets: this.pivot,
        angle: 180,
        duration: 560,
        ease: 'Quad.out',
        onComplete: () => {
          this.time.delayedCall(320, () => {
            this.tweens.add({
              targets: this.pivot,
              angle: { from: 180, to: 360 },
              duration: 520,
              ease: 'Quad.in',
              onComplete: done,
            });
          });
        },
      });
      return;
    }
    switch (this.move?.pose) {
      case 'flip':
        this.tweens.add({
          targets: this.pivot,
          angle: this.pivot.angle + 720,
          duration: 1300,
          ease: 'Sine.inOut',
          onComplete: done,
        });
        break;
      case 'straddle':
        this.release(done);
        break;
      case 'pike':
      case 'tuck':
        this.tweens.add({
          targets: this.pivot,
          angle: this.pivot.angle + 360,
          duration: 900,
          ease: 'Sine.inOut',
          onComplete: done,
        });
        // The poses made for the bar keep her hands on it.
        void this.view.play(this.move.pose === 'pike' ? 'bar_pike' : 'bar_tuck');
        break;
      default:
        this.tweens.add({
          targets: this.pivot,
          angle: this.pivot.angle + 360,
          duration: 900,
          ease: 'Sine.inOut',
          onComplete: done,
        });
    }
  }
}
