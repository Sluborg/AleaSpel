import Phaser from 'phaser';
import { moveById as bodyMoveById } from '../../data/moves';
import { FONT, GAME_WIDTH } from '../../config';
import { shapeById, type Pt } from '../../data/gestureShapes';
import { GYM_EQUIPMENT, type EquipmentDef } from '../../data/gymEquipment';
import { medalsFor, moveById, type MinigameDef, type MoveDef } from '../../data/minigames';
import { linesAccuracy, stars } from '../../services/Gesture';
import { SaveService, type Gymnast } from '../../services/SaveService';
import { TeamDays } from '../../services/TeamDay';
import { introCard, PRACTISED, recordText, resultCard, wonText } from '../../ui/gameCards';
import { artImage } from '../../ui/art';
import { tileShape } from '../../ui/Panel';
import { scorePop } from '../../ui/effects';
import { iconText, type IconText } from '../../ui/IconText';
import theme from '../../ui/theme.json';
import { GymnastView } from '../../ui/GymnastView';
import { LEVEL_TIME_SCALE, adjustLevel, levelNews, levelOf } from '../../services/Difficulty';
import { BaseScene } from '../BaseScene';
import { Sound } from '../../services/Sound';

// Shared engine for the apparatus games: start card, rounds, stars, medals, records and the result
// panel. A subclass draws its world, positions the gymnast and plays each round its own way. Each
// apparatus is one kind of game, the same every round:
//   - `draws` false: the subclass runs the whole round and calls award() and then roundDone().
//   - `draws` true (Fristående): a card shows a pattern to draw; the subclass opens and closes the
//     drawing window and gets the stars in onPattern().
const MIN_STROKE = 60; // design px: shorter strokes are taps, not patterns
const LIFT_MS = 650; // she may lift her finger this long and go on with the next line
const SALTO_ALL = 4 / 3; // a quarter of it is for when she is down
export const TAKE_OFF_MS = 380; // her knees before a jump
const SKIP_MS = 460;
// Between rounds she reacts with one of these, picked at random so it is not the same every time.
// Never a jump: she has just made one.
const REACT_GREAT = ['victory', 'salute', 'cheer'];
const REACT_GOOD = ['salute', 'wave', 'bow'];
const REACT_MISS = ['wobble'];

// How far a line gets from where it began: a thumb that trembles gets nowhere.
const reach = (line: Pt[]) =>
  Math.max(...line.map((q) => Math.hypot(q.x - line[0].x, q.y - line[0].y)));

function strokeLength(pts: { x: number; y: number }[]): number {
  let d = 0;
  for (let i = 1; i < pts.length; i++)
    d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return d;
}

// Card text sits right of the pattern preview (which spans x -265..-115 on the card).
const CARD_TEXT_X = 95;
const CARD_TEXT_W = 370;

export abstract class PatternGameScene extends BaseScene {
  protected abstract readonly def: MinigameDef;
  protected abstract readonly introText: string;
  protected readonly draws: boolean = false;
  protected gymnast!: Gymnast;
  protected view!: GymnastView;
  protected move?: MoveDef;
  protected round = 0;
  private trail!: Phaser.GameObjects.Graphics;
  private card!: Phaser.GameObjects.Container;
  private cardShape!: Phaser.GameObjects.Graphics;
  private cardName!: Phaser.GameObjects.Text;
  private cardHint!: Phaser.GameObjects.Text;
  private progress!: IconText;
  private score!: IconText;
  private teacher?: Phaser.GameObjects.Image; // shows how to draw, until her first line
  private stroke: Pt[] = []; // the line under her finger
  private lines: Pt[][] = []; // her lines before it
  private best = 0; // accuracy so far
  private lifted?: Phaser.Time.TimerEvent; // counts when she does not go on
  private drawing = false;
  // Every finger on the screen has its line. The one that goes furthest draws, so a thumb that holds
  // the phone does nothing, whether it was there first or comes later.
  private readonly fingers = new Map<Phaser.Input.Pointer, Pt[]>();
  private drawer?: Phaser.Input.Pointer;
  private live = false; // a round's card is showing: strokes may start
  private pending = false; // a full stroke was drawn before the window opened
  private accepting = false;
  private evaluated = false;
  private total = 0;
  private maxTotal = 0;
  private done = false;
  private lastPopup?: Phaser.GameObjects.Container;
  protected apparatus?: EquipmentDef; // the one she tapped in Gymmet, with its own colours
  private practice = false; // from Mitt gym: no medals, records untouched
  private team = false; // from Tävlingsdag: stars go to the team, medals come from the placement
  private returnTo = 'Gym';
  protected level = 1; // this gymnast's level in this game (1-5)
  private ending = false; // roundDone already ran for this round
  private lastGot = 0; // this round's result for the gymnast's reaction (0 none, 2 good, 3 perfect)
  private seen: string[] = []; // moves of this game, so the same one does not come twice
  private hint?: IconText;

  // --- subclass hooks ------------------------------------------------------

  protected abstract drawWorld(): void;
  protected abstract gymnastStart(): { x: number; y: number; height: number };
  // Play one round and call roundDone() when it is over. Drawing: call openWindow() when it may
  // start and closeWindow() when it must end.
  protected abstract playRound(): void;
  // Reaction to the drawn pattern (called right after evaluation, with the stars earned).
  protected onPattern(got: number): void {
    void got;
  }

  create(data: {
    gymnastId?: string;
    practice?: boolean;
    team?: boolean;
    returnTo?: string;
    apparatus?: string;
  }): void {
    const gymnasts = SaveService.get().gymnasts;
    this.gymnast = gymnasts.find((g) => g.id === data.gymnastId) ?? SaveService.activeGymnast();
    this.practice = data.practice ?? false;
    this.apparatus = GYM_EQUIPMENT.find((e) => e.id === data.apparatus);
    this.team = data.team ?? false;
    this.returnTo = data.returnTo ?? 'Gym';
    this.round = 0;
    this.total = 0;
    this.maxTotal = 0;
    this.done = false;
    this.drawing = false;
    this.accepting = false;
    this.evaluated = false;
    this.live = false;
    this.pending = false;
    this.ending = false;
    this.seen = [];
    this.hint = undefined;
    this.level = levelOf(this.gymnast, this.def.id);
    // Lower levels play slower: more time to read the card and draw.
    this.time.timeScale = LEVEL_TIME_SCALE[this.level - 1];
    this.tweens.timeScale = LEVEL_TIME_SCALE[this.level - 1];

    this.drawWorld();
    this.addBackButton(this.returnTo);
    const start = this.gymnastStart();
    this.view = new GymnastView(
      this,
      start.x,
      start.y,
      start.height,
      this.gymnast,
      this.practice ? 'traning' : 'tavling',
    );
    void this.view.prepareRig(); // cut the rig now, so the first pose starts on time
    this.trail = this.add.graphics().setDepth(200);
    this.buildCard();
    this.score = iconText(this, GAME_WIDTH / 2, 79, '', { size: 32, pill: true });
    this.progress = iconText(this, GAME_WIDTH - 20, 79, '', { size: 32, pill: true, originX: 1 });
    this.teacher = undefined;

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    this.showIntro();
  }

  // --- card ------------------------------------------------------------------

  private buildCard(): void {
    const bg = tileShape(this, 0, 0, 600, 220, { radius: 38, shadow: true });
    this.cardShape = this.add.graphics();
    this.cardName = this.add
      .text(CARD_TEXT_X, -40, '', {
        fontFamily: FONT,
        fontSize: '48px',
        color: theme.plum,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.cardHint = this.add
      .text(CARD_TEXT_X, 38, '', {
        fontFamily: FONT,
        fontSize: '36px',
        color: theme.plum,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.card = this.add.container(GAME_WIDTH / 2, 250, [
      bg,
      this.cardShape,
      this.cardName,
      this.cardHint,
    ]);
    this.card.setDepth(100).setVisible(false);
  }

  // The pattern drawn on the card, with a dot where to start.
  private drawShapePreview(points: Pt[]): void {
    const g = this.cardShape;
    const size = 150;
    const ox = -190 - size / 2;
    const oy = -size / 2;
    g.clear();
    g.lineStyle(10, 0xff4f7b, 1);
    g.beginPath();
    points.forEach((p, i) =>
      i ? g.lineTo(ox + p.x * size, oy + p.y * size) : g.moveTo(ox + p.x * size, oy + p.y * size),
    );
    g.strokePath();
    g.fillStyle(0x3a2a4a, 1).fillCircle(ox + points[0].x * size, oy + points[0].y * size, 11);
  }

  private showIntro(): void {
    const best = this.gymnast.bests[this.def.id];
    introCard(this, {
      title: this.def.name,
      how: this.introText.replace('{name}', this.gymnast.name),
      status: [
        this.practice && 'Träning',
        `Nivå ${this.level}`,
        // Practice keeps no record: it is not the first time again and again.
        !(this.practice && best === undefined) && recordText(best),
      ]
        .filter(Boolean)
        .join('   ·   '),
      go: () => this.time.delayedCall(300, () => this.nextRound()),
    });
  }

  // Every jump: she bends her knees and swings her arms as she takes off, does `air` from the moment
  // she leaves the floor, `ms` long (not first on the top), and lands. Then landed() for her knees.
  protected async leap(to: {
    top: number; // y of her middle on the top
    x?: number;
    y?: number; // where she comes down, when it is not where she stood
    ms: number;
    ready?: number; // ms for her knees before it, 0 when they have been
    air: () => void;
  }): Promise<void> {
    const { view } = this;
    if (to.ready !== 0) await view.play('takeoff', { ms: to.ready ?? TAKE_OFF_MS });
    const [from, land] = [view.y, to.y ?? view.y];
    // Up slower and slower, down faster and faster, the same pull all the way.
    const [up, down] = [Math.sqrt(from - to.top), Math.sqrt(land - to.top)];
    const rise = (to.ms * up) / (up + down);
    Sound.play('whoosh');
    this.turning = true;
    to.air();
    if (to.x !== undefined) this.tweens.add({ targets: view, x: to.x, duration: to.ms });
    await new Promise<void>((resolve) => {
      this.tweens.chain({
        targets: view,
        tweens: [
          { y: to.top, duration: rise, ease: 'Quad.out' },
          { y: land, duration: to.ms - rise, ease: 'Quad.in' },
        ],
        onComplete: () => resolve(),
      });
    });
    view.setPosition(to.x ?? view.x, land);
    Sound.play('thud');
  }

  // Her move in the air, for `ms`: a somersault, or the pose of the row pose_<pose> in data/moves.ts.
  protected flight(ms: number): void {
    const pose = this.move?.pose;
    if (pose === 'flip') return this.salto(ms);
    this.turning = true;
    void this.view.play(`pose_${pose ?? 'straight'}`, { ms: ms * SALTO_ALL });
  }

  // A skip to the side, facing the way she goes, on her way to where the next move begins.
  protected async skip(x: number, y = this.view.y, height = 90): Promise<void> {
    this.view.left = x < this.view.x;
    const air = () => void this.view.play('pose_skip', { ms: SKIP_MS * SALTO_ALL });
    await this.leap({ x, y, top: Math.min(y, this.view.y) - height, ms: SKIP_MS, ready: 260, air });
    this.view.left = false;
  }

  // A move that she does on the floor, on her hands or rolling: its row in data/moves.ts.
  protected get tumble(): string | undefined {
    const { pose, turn } = this.move ?? {};
    return pose === 'flip' && turn && bodyMoveById(turn)?.ground ? turn : undefined;
  }

  protected turning = false; // in a somersault or a pose in the air, or just down from one

  // A somersault in the air: she opens up just before she lands, in `ms` of the game's time.
  // Then landed() for her knees.
  protected salto(
    ms: number,
    move = this.move?.turn === 'salto_back' ? 'salto_back' : 'salto',
    from = 0,
  ): void {
    this.turning = true;
    void this.view.play(move, { ms: ms * SALTO_ALL, from });
  }

  // Her knees give after a somersault.
  protected landed(): Promise<void> {
    if (!this.turning) return Promise.resolve();
    this.turning = false;
    return this.view.play('stick', { to: this.view.x });
  }

  // --- rounds ------------------------------------------------------------------

  private nextRound(): void {
    // Last round's "⭐ Bra!" must not linger over the new round.
    this.lastPopup?.destroy();
    this.lastPopup = undefined;
    if (this.round >= this.def.rounds) return this.finish();
    this.round++;
    this.ending = false;
    this.move = this.pickMove();
    this.progress.setText(`${this.round} / ${this.def.rounds}`);
    this.score.setText(`⭐ ${this.total}`);
    this.maxTotal += 3;
    if (!this.draws) return this.playRound();
    const shape = shapeById(this.move.shape);
    this.drawShapePreview(shape.points);
    // Long names shrink to stay right of the pattern preview.
    this.cardName.setText(this.move.name).setScale(1);
    this.cardName.setScale(Math.min(1, CARD_TEXT_W / this.cardName.width));
    this.cardHint
      .setText(`Rita: ${shape.name.length > 1 ? shape.name.toLowerCase() : shape.name}`)
      .setScale(1);
    this.cardHint.setScale(Math.min(1, CARD_TEXT_W / this.cardHint.width));
    if (this.round === 1) this.showHow(shape.points);
    this.card.setVisible(true).setScale(0.6);
    this.tweens.add({ targets: this.card, scale: 1, duration: 250, ease: 'Back.out' });
    this.stroke = [];
    this.fingers.clear();
    this.lines = [];
    this.best = 0;
    this.lifted?.remove();
    this.drawing = false;
    this.trail.clear();
    this.evaluated = false;
    this.accepting = false;
    this.pending = false;
    this.live = true;
    this.playRound();
  }

  // A hand draws the first pattern over her, again and again until she tries.
  private showHow(points: Pt[]): void {
    const size = 300;
    const at = (p: Pt) => ({ x: GAME_WIDTH / 2 + (p.x - 0.5) * size, y: 640 + (p.y - 0.5) * size });
    const path = new Phaser.Curves.Path(at(points[0]).x, at(points[0]).y);
    points.slice(1).forEach((p) => path.lineTo(at(p).x, at(p).y));
    // The tip of the finger on the line.
    const hand = artImage(this, 0, 0, 'icon_hand', 110, 110).setDepth(210);
    this.teacher = hand;
    const line = this.add.graphics().setDepth(205);
    hand.once('destroy', () => line.destroy());
    const drawn = { t: 0 };
    this.tweens.add({
      targets: drawn,
      t: 1,
      duration: 1500,
      repeat: -1,
      repeatDelay: 300,
      onUpdate: (tween) => {
        if (!hand.active) return void tween.remove();
        const { t } = drawn;
        const tip = path.getPoint(t);
        hand.setPosition(tip.x + 20, tip.y + 40);
        line.clear().lineStyle(14, 0xff4f7b, 0.45).beginPath();
        for (let i = 0; i <= 40; i++) {
          const p = path.getPoint((t * i) / 40);
          if (i) line.lineTo(p.x, p.y);
          else line.moveTo(p.x, p.y);
        }
        line.strokePath();
      },
    });
  }

  protected openWindow(): void {
    this.accepting = true;
    // A pattern finished just before the window opened counts now, a tick later so the subclass
    // has set up its window timer first.
    if (this.pending && !this.evaluated) this.time.delayedCall(0, () => this.evaluate());
  }

  // Harder levels bring harder moves: level 1 only easy ones, level 4 and up all of them.
  private pickMove(): MoveDef {
    const all = this.def.moves.map(moveById);
    const maxDiff = this.level <= 1 ? 1 : this.level <= 3 ? 2 : 3;
    let pool = all.filter((m) => m.difficulty <= maxDiff);
    if (this.level >= 5) pool = pool.filter((m) => m.difficulty >= 2);
    // The way down from the beam comes last.
    if (this.round < this.def.rounds) pool = pool.filter((m) => m.id !== 'dismount');
    if (!pool.length) pool = all;
    // A new one each round, as long as there are any.
    if (pool.every((m) => this.seen.includes(m.id))) this.seen = this.seen.slice(-1);
    const fresh = pool.filter((m) => !this.seen.includes(m.id));
    const move = Phaser.Utils.Array.GetRandom(fresh.length ? fresh : pool);
    this.seen.push(move.id);
    return move;
  }

  // What to do now, in a pill under the top row. Undefined takes it away.
  protected say(msg?: string): void {
    this.hint?.destroy();
    this.hint = msg
      ? iconText(this, GAME_WIDTH / 2, 190, msg, { size: 38, pill: true, maxWidth: 660 }).setDepth(
          200,
        )
      : undefined;
  }

  // The stars of a round.
  protected award(got: number): void {
    this.total += got;
    this.lastGot = got;
    this.score.setText(`⭐ ${this.total}`);
    this.say();
    Sound.play((['almost', 'star1', 'star2', 'star3'] as const)[got]);
    this.popup(`${'⭐'.repeat(got)} ${['Nästan!', 'Bra!', 'Jättebra!', 'Perfekt!'][got]}`.trim());
  }

  private popup(msg: string, y = 250): void {
    this.lastPopup?.destroy();
    // In the move card's place, which has done its job: over her it would hide the move she drew.
    this.card.setVisible(false);
    this.lastPopup = scorePop(this, msg, y);
  }

  // Ends the drawing window; evaluates what was drawn if the player has not lifted the finger.
  protected closeWindow(): void {
    if (!this.accepting) return;
    if (!this.evaluated) this.evaluate();
    this.accepting = false;
  }

  protected get patternDone(): boolean {
    return this.evaluated;
  }

  protected roundDone(): void {
    if (this.ending) return; // once per round, however many timers end it
    this.ending = true;
    this.closeWindow();
    this.teacher?.destroy();
    this.live = false;
    // Between rounds the gymnast reacts with a whole-body move (her apparatus move is done).
    const cheered = this.react(this.lastGot);
    this.lastGot = 0;
    let waiting = true;
    const next = () => {
      if (!waiting) return;
      waiting = false;
      this.card.setVisible(false);
      this.trail.clear();
      this.nextRound();
    };
    // Not before she is done: a salute is longer than a wave.
    this.time.delayedCall(650, () => void cheered.then(next));
    this.time.delayedCall(5000, next); // never stuck, also not cut off on a slow phone
  }

  protected react(got: number): Promise<void> {
    const pool = got >= 3 ? REACT_GREAT : got > 0 ? REACT_GOOD : REACT_MISS;
    const move = Phaser.Utils.Array.GetRandom(pool);
    // Her knees take the landing first.
    return this.landed().then(() => this.view.play(move));
  }

  // --- drawing -----------------------------------------------------------------

  // Drawing may start as soon as the card shows (not only once the window is open), so a quick
  // player never loses a stroke. A stroke too short to be a pattern (a stray tap) is ignored and
  // she can simply draw again.
  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.live || this.evaluated) return;
    if (this.drawing && this.drawer !== p && this.drawer?.isDown) {
      this.fingers.set(p, [{ x: p.x, y: p.worldY }]);
      return;
    }
    this.teacher?.destroy();
    this.drawing = true;
    this.pending = false;
    this.lifted?.remove();
    // What the others did before this line does not count.
    for (const line of this.fingers.values()) line.splice(0, line.length - 1);
    this.fingers.set(p, [{ x: p.x, y: p.worldY }]);
    this.follow(p);
  }

  private follow(p: Phaser.Input.Pointer): void {
    this.drawer = p;
    this.stroke = this.fingers.get(p) ?? [];
    this.ink();
  }

  // Each line in one go: piece by piece there would be a nick at every joint.
  private ink(): void {
    this.trail.clear().lineStyle(14, 0xff4f7b, 1);
    for (const line of [...this.lines, this.stroke])
      if (line.length > 1) this.trail.strokePoints(line as Phaser.Math.Vector2[]);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const line = this.fingers.get(p);
    if (!line || !this.drawing || this.evaluated) return;
    const last = line[line.length - 1];
    const to = { x: p.x, y: p.worldY };
    if (Math.hypot(to.x - last.x, to.y - last.y) < 4) return;
    line.push(to);
    if (p === this.drawer) this.ink();
    else if (reach(line) > reach(this.stroke)) this.follow(p);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    this.fingers.delete(p);
    if (!this.drawing || p !== this.drawer) return;
    const short = strokeLength(this.stroke) < MIN_STROKE;
    const [other] = this.fingers.keys();
    if (short && other && !this.evaluated) return this.follow(other);
    this.drawing = false;
    if (this.evaluated) return;
    if (short) {
      this.stroke = [];
      if (!this.lines.length) return void this.trail.clear();
    }
    this.addLine();
    // All right already: it counts now. Else she may go on with another line.
    if (this.judge() === 3) this.count();
    else this.lifted = this.time.delayedCall(LIFT_MS, () => this.count());
  }

  // Her line counts together with those before it, or alone when she began again.
  private addLine(): void {
    if (!this.move || !this.stroke.length) return;
    this.lines.push(this.stroke);
    this.best = Math.max(this.best, linesAccuracy(this.lines, this.move.shape));
    this.stroke = [];
  }

  private count(): void {
    if (this.accepting) this.evaluate();
    else this.pending = true;
  }

  private judge(): number {
    return this.move ? stars(this.best, this.move.difficulty) : 0;
  }

  private evaluate(): void {
    if (!this.move) return;
    this.lifted?.remove();
    this.evaluated = true;
    // The drawn line goes, so it does not lie across her while she moves.
    this.tweens.add({
      targets: this.trail,
      alpha: 0,
      duration: 250,
      onComplete: () => this.trail.clear().setAlpha(1),
    });
    if (this.drawing) this.addLine(); // time is up while she draws
    const got = this.judge();
    this.award(got);
    this.onPattern(got);
  }

  // --- result --------------------------------------------------------------------

  private finish(): void {
    if (this.done) return;
    this.done = true;
    const earned = this.practice || this.team ? 0 : medalsFor(this.def, this.total, this.level);
    const prev = this.gymnast.bests[this.def.id] ?? 0;
    // A first few stars without a medal are no record yet.
    const record = !this.practice && (this.team || earned > 0) && this.total > prev;
    let level = levelNews(this.level, this.level);
    if (!this.practice) {
      SaveService.update((d) => {
        d.medals += earned;
        this.gymnast.bests[this.def.id] = Math.max(prev, this.total);
        const after = adjustLevel(this.gymnast, this.def.id, this.total, this.maxTotal);
        level = levelNews(this.level, after, record);
      });
    }

    Sound.play(record ? 'win' : 'done');
    void this.view.play(record ? 'victory' : 'bow');
    const result = {
      gymnastId: this.gymnast.id,
      gameId: this.def.id,
      stars: this.total,
      max: this.maxTotal,
    };
    if (this.team) TeamDays.add(result);
    const next = TeamDays.next();
    resultCard(this, {
      title: record ? '🎉 Nytt rekord!' : this.total ? 'Bra jobbat!' : 'Bra kämpat!',
      stars: this.total,
      max: this.maxTotal,
      ...(this.practice
        ? { status: PRACTISED }
        : this.team
          ? { ...level, reward: next ? `Nu kör ${next.name}!` : 'Nu räknar vi ⭐!' }
          : wonText(earned, level, this.total >= this.maxTotal)),
      doneLabel: this.team ? (next ? 'Nästa' : 'Se resultat') : undefined,
      // On Tävlingsdag every gymnast performs once.
      again: this.team
        ? undefined
        : () =>
            this.scene.restart({
              gymnastId: this.gymnast.id,
              practice: this.practice,
              apparatus: this.apparatus?.id,
              returnTo: this.returnTo,
            }),
      done: () => this.scene.start(this.returnTo, this.team ? {} : undefined),
    });
  }
}
