import { wornTint } from '../ui/wornTint';
import Phaser from 'phaser';
import { ensureArt, gymnastArt } from '../services/AssetStream';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import { DEFAULT_OCCASION, dressedIn } from '../data/occasions';
import { BAR_GRIP_POSE, moveById, moveUsesRig } from '../data/moves';
import { RIG_PARTS, type RigPart } from '../data/rig';
import { allowed, BODY_KEYS, figure, mirrored, STAND } from '../data/skeleton';
import { HAIR_LAYER } from '../data/hair';
import { HEAD_LAYERS } from '../data/rig';
import { drawnLayers } from '../data/wardrobe';
import { strandsTexture } from './strands';
import type { Gymnast } from '../services/SaveService';
import {
  buildRig,
  cleanBodyTexture,
  smallTexture,
  vestTexture,
  cutLayer,
  type Rig,
  type RigCut,
  type RigLayer,
} from './rig';

// The master canvas is 1024x1536; every layer is drawn at the same position and scale.
export const MASTER_W = 1024;
export const MASTER_H = 1536;

// Feet of the master (image pixels, measured bbox bottom), canvas centre, body middle, and
// overhead bar grip height (palms when arms are raised to BAR_GRIP_POSE).
const FEET_Y = 1436;
const CENTRE_Y = MASTER_H / 2;
const BODY_MID_Y = (124 + 1436) / 2;
export const GRIP_Y = 58;

// Draws a gymnast (master + worn items in layer order) centred at (x, y), in the look of an
// occasion (see data/occasions.ts). play(move) animates the whole gymnast (data/moves.ts):
//   feet    squash, stretch and lift, pivoting at the feet
//   spinner rotation around the middle of the body (or around GRIP_Y for bars moves)
//   rig     body parts turning at their joints (data/rig.ts), built the first time a move with a
//           pose plays; until then the layers are plain images (cheaper)
// Where a move on the floor takes her, one look every WAY_MS: along the floor, where her feet's
// container is, and how high off the floor she is.
type Ease = (v: number) => number;
interface Way {
  x: number[];
  y: number[];
  lift: number[];
}
const WAY_MS = 10;

// What of her can stand on the floor in a cartwheel or a roll, on the master.
const CONTACTS: { id: string; part: RigPart; x: number; y: number }[] = [
  { id: 'footL', part: 'shinL', x: 443, y: FEET_Y },
  { id: 'footR', part: 'shinR', x: 581, y: FEET_Y },
  { id: 'handL', part: 'lowerArmL', x: 296, y: 862 },
  { id: 'handR', part: 'lowerArmR', x: 728, y: 862 },
  { id: 'head', part: 'head', x: 512, y: 128 },
  { id: 'templeL', part: 'head', x: 404, y: 240 },
  { id: 'templeR', part: 'head', x: 620, y: 240 },
  { id: 'shoulderL', part: 'torso', x: 424, y: 440 },
  { id: 'shoulderR', part: 'torso', x: 600, y: 440 },
  { id: 'hipL', part: 'torso', x: 402, y: 770 },
  { id: 'hipR', part: 'torso', x: 622, y: 770 },
  { id: 'kneeL', part: 'shinL', x: 408, y: 1065 },
  { id: 'kneeR', part: 'shinR', x: 614, y: 1065 },
];

export class GymnastView extends Phaser.GameObjects.Container {
  private readonly feet: Phaser.GameObjects.Container;
  private readonly spinner: Phaser.GameObjects.Container;
  private tweenChain?: Phaser.Tweens.TweenChain;
  private readonly scale0: number;
  private layers: RigLayer[] = [];
  private rig?: Rig;
  private rigReady?: Promise<void>;
  private pivotMasterY = BODY_MID_Y;
  private gripMode = false;
  private fists = true;
  // Bumped by refresh() and by every play(), so stale rig builds and moves stop.
  private outfitGen = 0;
  private playGen = 0;
  private dressing = 0;
  left = false; // she faces left in her moves, and not right
  private held = false; // she stays in the last pose of a move
  private shown: { pose: Partial<Record<string, number>>; frame: number } = { pose: {}, frame: -9 };
  private lift?: number; // off the floor, while she rolls or turns a cartwheel on it

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly viewHeight: number,
    gymnast: Gymnast,
    occasion = DEFAULT_OCCASION,
  ) {
    super(scene, x, y);
    scene.add.existing(this);
    this.scale0 = viewHeight / MASTER_H;
    const feetY = (FEET_Y - CENTRE_Y) * this.scale0;
    const midY = (BODY_MID_Y - CENTRE_Y) * this.scale0;
    this.feet = scene.add.container(0, feetY);
    this.spinner = scene.add.container(0, midY - feetY);
    this.feet.add(this.spinner);
    this.add(this.feet);
    this.refresh(gymnast, occasion);
  }

  // Distance in local pixels from the raised gripping hands (GRIP_Y) down to the view centre.
  // Placing the gymnast at (0, view.gripOffsetY()) under a bar pivot puts her palms on the bar.
  gripOffsetY(): number {
    return (CENTRE_Y - GRIP_Y) * this.scale0;
  }

  // How far the middle she turns around in the air is below the middle of the picture.
  middleY(): number {
    return (BODY_MID_Y - CENTRE_Y) * this.scale0;
  }

  // Keeps arms raised on the bar and rotates around GRIP_Y even between moves (BarsScene / Barr lab).
  // `fists` false: she reaches up with open hands, there is no bar.
  setGripMode(enabled: boolean, fists = true): Promise<void> {
    if (this.gripMode && !enabled) this.shows(BAR_GRIP_POSE);
    this.gripMode = enabled;
    this.fists = fists;
    if (!enabled) {
      this.setPivot('mid');
      if (this.rig) {
        this.rig.setGripHands(false);
        this.setPose({});
        this.showRig(false);
      }
      return Promise.resolve();
    }
    this.setPivot('grip');
    const apply = () => {
      if (!this.gripMode || !this.rig) return;
      this.setPose(BAR_GRIP_POSE);
      this.rig.setGripHands(this.fists);
      this.showRig(true);
    };
    if (this.rig) {
      apply();
      return Promise.resolve();
    }
    return this.prepareRig().then(apply);
  }

  // Hanging on the bar and turning around it this fast (degrees a second, clockwise more than 0): her legs
  // come after.
  swing(speed: number): void {
    if (!this.gripMode || !this.rig || this.tweenChain?.isPlaying()) return;
    this.behind = Phaser.Math.Linear(this.behind, Phaser.Math.Clamp(speed / 18, -18, 20), 0.15);
    const hip = this.behind;
    const knee = Math.max(0, -hip * 0.9);
    this.setPose({ ...BAR_GRIP_POSE, hipL: hip, hipR: hip + 3, kneeL: knee, kneeR: knee });
    this.swingHair();
  }
  private behind = 0;

  // Walking on something narrow, leaning `lean` degrees as a whole: her arms are out, and she bends
  // against it at her waist. `step`: -1 to 1, the foot she lifts.
  balance(lean: number, step: number): void {
    if (!this.rig || this.gripMode || this.tweenChain?.isPlaying()) return;
    this.poised = Math.min(1, this.poised + 0.08);
    const k = this.poised;
    const arm = (v: number) => Phaser.Math.Linear(STAND.raiseL, v, k);
    const [l, r] = [Math.max(0, -step) * k, Math.max(0, step) * k];
    const pose = {
      side: -1.15 * lean * k,
      raiseL: arm(96 + 1.6 * lean),
      raiseR: arm(96 - 1.6 * lean),
      elbowL: 8 * k,
      elbowR: 8 * k,
      ...{ hipL: 34 * l, kneeL: 58 * l, outL: 8 * l },
      ...{ hipR: 34 * r, kneeR: 58 * r, outR: 8 * r },
    };
    this.showRig(true);
    this.setPose(pose, 1);
    this.shows(pose);
    this.held = true;
    this.swingHair();
  }
  private poised = 0;

  // Moves the spinner pivot between BODY_MID_Y and GRIP_Y without shifting the gymnast on screen.
  private setPivot(pivot: 'mid' | 'grip'): void {
    const targetY = pivot === 'grip' ? GRIP_Y : BODY_MID_Y;
    if (this.pivotMasterY === targetY) return;
    this.pivotMasterY = targetY;
    const feetY = (FEET_Y - CENTRE_Y) * this.scale0;
    const pivotY = (targetY - CENTRE_Y) * this.scale0;
    const offY = (CENTRE_Y - targetY) * this.scale0;
    this.spinner.setPosition(0, pivotY - feetY);
    for (const child of this.spinner.list) {
      if (child === this.rig?.root) {
        this.rig.root.setPosition(
          (-MASTER_W / 2) * this.scale0,
          offY - (MASTER_H / 2) * this.scale0,
        );
      } else {
        (child as Phaser.GameObjects.Image).setPosition(0, offY);
      }
    }
  }

  // Plays a move from data/moves.ts. Resolves when it ends (never for looping moves). `ms`: in this
  // time on the scene's own clock, for a move that fits a jump. `to`: a move on the floor takes her no
  // further than this x. `from`: she is turned this far already, and it takes her on to standing. It
  // begins in the pose she is in.
  play(moveId: string, fit: { ms?: number; to?: number; from?: number } = {}): Promise<void> {
    // The screen closed while the pose was being made ready: nothing comes after this move. (An
    // answer here made a dance that starts its next move run forever, and the game froze.)
    if (!this.scene) return new Promise(() => undefined);
    const move = moveById(moveId);
    const held = this.held;
    this.stopMove();
    const gen = ++this.playGen;
    if (!move) return Promise.resolve();
    const needsRig = moveUsesRig(move) || this.gripMode;
    if (needsRig && !this.rig) {
      // First pose: cut the layers (a few frames), then play unless another move came first.
      // As with every move that is stopped, that one gives no answer.
      return this.prepareRig().then(() => {
        if (this.scene && gen !== this.playGen) return new Promise(() => undefined);
        return !this.scene || this.rig ? this.play(moveId, fit) : undefined;
      });
    }
    const useGripPivot = move.pivot === 'grip' || this.gripMode;
    this.setPivot(useGripPivot ? 'grip' : 'mid');
    if (this.rig) this.showRig(needsRig);
    const h = this.viewHeight;
    const feetY = this.feet.y;
    // Between two steps of a move a frame or two go by without a new pose, and a move may end in one.
    const now = held || this.scene.game.loop.frame - this.shown.frame <= 3;
    const pose: Partial<Record<string, number>> = now
      ? this.shown.pose
      : this.gripMode
        ? BAR_GRIP_POSE
        : {};
    // She lands facing the way she came down.
    const flip = this.left || (moveId === 'stick' && (pose.turn ?? 0) < -20);
    const turned = fit.from ?? 0;
    const turn = (angle: number) => turned + angle * (1 - Math.abs(turned) / 360);
    const grip = BAR_GRIP_POSE.raiseL ?? 180;
    return new Promise((resolve) => {
      // Every value is tweened on one plain object and copied to the containers each frame:
      // Phaser wraps `angle` to -180..180, so a flip from -180 to -360 would take the wrong way.
      const st: Record<string, number> = {
        hold: 0,
        clock: 0,
        y: feetY,
        scaleX: 1,
        scaleY: 1,
        angle: turned,
      };
      for (const key of BODY_KEYS) st[key] = pose[key] ?? STAND[key];
      let way: Way | undefined;
      let gone = 0; // so far along it
      const draw = () => {
        this.feet.setPosition(0, st.y).setScale(st.scaleX, st.scaleY);
        this.spinner.setAngle(st.angle);
        if (this.rig) {
          this.shows(st);
          this.setPose(st, move.ground ? Math.max(0, 1 - (feetY - st.y) / (0.03 * h)) : 0);
          const onBar =
            useGripPivot &&
            Math.abs(st.y - feetY) < 1 &&
            Math.abs(st.raiseL - grip) < 15 &&
            Math.abs(st.raiseR - grip) < 15;
          this.rig.setGripHands(onBar && this.fists);
        }
      };
      const steps = move.steps.map((s) => {
        // `hold` keeps steps that change nothing (a pause) a valid tween.
        const props: Record<string, number> = { hold: 0 };
        if (s.y !== undefined) props.y = feetY - s.y * h;
        if (s.scaleX !== undefined) props.scaleX = s.scaleX;
        if (s.scaleY !== undefined) props.scaleY = s.scaleY;
        if (s.angle !== undefined) props.angle = turn(s.angle);
        const body = s.body && flip ? mirrored(s.body) : s.body;
        if (body && this.rig)
          for (const key of BODY_KEYS)
            if (key !== 'turn' || body.turn !== undefined) props[key] = body[key] ?? STAND[key];
        return { props, duration: s.duration, ease: s.ease ?? 'Sine.easeInOut', easeY: s.easeY };
      });
      if (move.ground && this.rig) {
        way = this.wayOf(steps, st, draw, feetY);
        const { x } = way;
        const off = move.stands === 'along' ? 0 : x[x.length - 1] / (x.length - 1);
        way.x = x.map((v, i) => (move.stands ? v - off * i : 0));
      }
      const all = (way?.x.at(-1) ?? 0) * this.scaleX;
      const room = fit.to === undefined || !all ? 1 : (fit.to - this.x) / all;
      const reach = Phaser.Math.Clamp(room, 0, 1) * this.scaleX;
      const apply = () => {
        if (gen !== this.playGen) return; // stopped in this very frame: the next move has begun
        draw();
        this.swingHair();
        if (!way) return;
        const at = st.clock / WAY_MS;
        const i = Math.min(Math.floor(at), way.x.length - 1);
        const between = (list: number[]) =>
          Phaser.Math.Linear(list[i], list[Math.min(i + 1, list.length - 1)], at - i);
        this.feet.y = between(way.y);
        this.lift = between(way.lift);
        const x = between(way.x) * reach;
        this.x += x - gone;
        gone = x;
      };
      apply();
      let clock = 0;
      const tweens = steps.map(({ props, duration, ease, easeY }) => ({
        targets: st,
        props: {
          ...props,
          ...(easeY && 'y' in props && { y: { value: props.y, ease: easeY } }),
          clock: { value: (clock += duration), ease: 'Linear' },
        },
        duration,
        ease,
        onUpdate: apply,
      }));
      this.tweenChain = this.scene.tweens.chain({
        tweens,
        loop: move.loop ? -1 : 0,
        onComplete: () => {
          this.lift = undefined;
          this.held = gen === this.playGen && !!move.holds;
          if (gen === this.playGen && !move.holds) {
            if (way) this.feet.setPosition(0, feetY);
            this.spinner.setAngle(0);
            if (this.gripMode && this.rig) {
              this.setPivot('grip');
              this.setPose(BAR_GRIP_POSE);
              this.rig.setGripHands(this.fists);
              this.showRig(true);
            } else {
              this.setPivot('mid');
              if (this.rig) {
                this.rig.setGripHands(false);
                this.showRig(false);
              }
            }
          }
          resolve();
        },
      });
      // Moves play at real speed even when a scene slows its other tweens (easy levels).
      this.tweenChain.setTimeScale(
        fit.ms ? clock / fit.ms : 1 / (this.scene.tweens.timeScale || 1),
      );
    });
  }

  // A cartwheel or a roll: whatever is lowest, a hand, a foot, her back, stands on the floor, and she
  // moves along so that it stays on its spot there. In the air she goes on as fast as she came. Worked
  // out for the whole move before it begins, so it is the same on a slow phone.
  private wayOf(
    steps: { props: Record<string, number>; duration: number; ease: string; easeY?: Ease }[],
    st: Record<string, number>,
    draw: () => void,
    feetY: number,
  ): Way {
    const way: Way = { x: [], y: [], lift: [] };
    const start = { ...st };
    let on = 'footL'; // the leg she steps off from, going to the right
    let spot: number | undefined; // where that one stands
    let [x, speed] = [0, 0];
    const look = () => {
      draw();
      const at = this.contacts();
      const lowest = at.reduce((a, b) => (b.y > a.y ? b : a));
      // She stays on the one she stands on while two of them are as low.
      const low = at.find((c) => c.id === on && c.y > lowest.y - 2) ?? lowest;
      const lift = feetY - st.y;
      if (lift > 1) x += speed;
      else if (on === low.id && spot !== undefined) {
        speed = Phaser.Math.Linear(speed, spot - low.x - x, 0.3);
        x = spot - low.x;
      }
      on = low.id;
      spot = x + low.x;
      way.x.push(x);
      way.y.push(this.feet.y + feetY - lowest.y - lift);
      way.lift.push(lift);
    };
    look();
    let left = WAY_MS; // to the next look
    for (const { props, duration, ease, easeY } of steps) {
      const from = { ...st };
      const eased = Phaser.Tweens.Builders.GetEaseFunction(ease);
      const to = (ms: number) => {
        const k = eased(ms / duration);
        for (const key in props) st[key] = from[key] + (props[key] - from[key]) * k;
        if (easeY && 'y' in props) st.y = from.y + (props.y - from.y) * easeY(ms / duration);
      };
      let ms = left;
      for (; ms <= duration; ms += WAY_MS) {
        to(ms);
        look();
      }
      left = ms - duration;
      to(duration);
    }
    look();
    Object.assign(st, start);
    return way;
  }

  // Where her hands, feet, back ... are now, in this view.
  private contacts(): { id: string; x: number; y: number }[] {
    const [world, mine, tmp] = [0, 0, 0].map(
      () => new Phaser.GameObjects.Components.TransformMatrix(),
    );
    this.getWorldTransformMatrix(mine, tmp);
    return CONTACTS.map(({ id, part, x, y }) => {
      const [jx, jy] = RIG_PARTS.find((p) => p.id === part)!.joint;
      this.rig!.joints[part].getWorldTransformMatrix(world, tmp);
      const p = world.transformPoint(...this.rig!.pointOn(part, x - jx, y - jy));
      const at = mine.applyInverse(p.x, p.y);
      return { id, x: at.x, y: at.y };
    });
  }

  // How high a move has lifted her feet above the ground now.
  get hop(): number {
    if (this.lift !== undefined) return this.lift * this.scaleY;
    return Math.max(0, (FEET_Y - CENTRE_Y) * this.scale0 - this.feet.y) * this.scaleY;
  }

  // Stops the current move and returns to the rest pose (or bar grip when gripMode is active).
  stopMove(): void {
    this.held = false;
    this.poised = 0;
    this.lift = undefined;
    this.tweenChain?.stop();
    this.tweenChain = undefined;
    const feetY = (FEET_Y - CENTRE_Y) * this.scale0;
    this.feet.setPosition(0, feetY).setScale(1);
    this.spinner.setAngle(0);
    this.setPivot(this.gripMode ? 'grip' : 'mid');
    if (this.rig) {
      this.setPose(this.gripMode ? BAR_GRIP_POSE : {});
      this.rig.setGripHands(this.gripMode && this.fists);
      this.showRig(this.gripMode);
    }
  }
  // Her ponytail hangs down whichever way she is turned, stays behind when she flies up or falls, and
  // swings out after.
  private hair = { angle: 0, speed: 0, x: 0, y: 0, time: 0 };
  private swingHair(): void {
    if (!this.rig) return;
    const { hair } = this;
    const at = this.rig.joints.head.getWorldTransformMatrix();
    const now = this.scene.game.loop.time;
    const s = (now - hair.time) / 1000;
    if (s <= 0) return;
    const tall = this.viewHeight;
    const [vx, vy] = [(at.tx - hair.x) / tall / s, (at.ty - hair.y) / tall / s];
    Object.assign(hair, { x: at.tx, y: at.ty, time: now });
    // The first look in a while: it hangs as drawn.
    if (s > 0.2) return this.rig.swingHair((hair.angle = hair.speed = 0));
    const down = Math.atan2(0.35 * vx, Math.max(0.15, 1 - 0.35 * vy));
    const head = Math.atan2(at.b, at.a);
    const wanted = Phaser.Math.RadToDeg(Phaser.Math.Angle.Wrap(down - head));
    // Out from her and up, never through her: her head is in the way.
    const to = Phaser.Math.Clamp(-Math.abs(wanted), -115, 0);
    for (let left = Math.min(s, 0.05); left > 0; left -= 0.008) {
      const step = Math.min(left, 0.008);
      hair.speed += ((to - hair.angle) * 170 - hair.speed * 13) * step;
      hair.angle = Phaser.Math.Clamp(hair.angle + hair.speed * step, -125, 14);
    }
    this.rig.swingHair(hair.angle);
  }

  // The pose on the screen in this frame: the next move goes on from it.
  private shows(pose: Partial<Record<string, number>>): void {
    this.shown = { pose: { ...pose }, frame: this.scene.game.loop.frame };
  }

  private showRig(enabled: boolean) {
    for (const child of this.spinner.list) {
      (child as Phaser.GameObjects.Image).setVisible((child === this.rig?.root) === enabled);
    }
  }

  // Bends her joints, as far as her skeleton lets them (data/skeleton.ts).
  // `floor`: see showFigure.
  private setPose(pose: Partial<Record<string, number>>, floor = 0): void {
    const rig = this.rig!;
    const body = allowed(pose);
    const fig = figure(body);
    const angle = rig.showFigure(fig, body, floor);
    // One-piece skirt hanging from the waist: widens a little on straddle/star (more would show as a
    // step at the waist), shortens when legs tuck or
    // pike, and swings gently when both legs kick to one side (bars tuck/kip).
    const { thighL: tl, thighR: tr, shinL: sl, shinR: sr } = angle;
    const { thighL, thighR, shinL, shinR } = fig.bones;
    const spread = Math.max(0, tl - tr);
    const meanThigh = (tl + tr) / 2;
    const thighLen = (thighL.short + thighR.short) / 2;
    const shinLen = (shinL.short + shinR.short) / 2;
    const kneeBend = (Math.abs(sl) + Math.abs(sr)) / 2;
    const spreadT = Math.min(1, spread / 124);
    const sideT = Math.min(1, Math.abs(meanThigh) / 80);
    const bendT = Math.min(1, kneeBend / 100);
    const lenFactor = 0.55 * thighLen + 0.45 * shinLen;
    // Seen from the side it lies over her thighs in front and hangs down behind.
    const turned = Math.abs(fig.near);
    const most = 20 + 26 * turned;
    const skirtAngle = Phaser.Math.Clamp(meanThigh * (0.55 + 0.1 * turned), -most, most);
    const skirtScaleX = 1 + spreadT * 0.04 + (1 - thighLen) * 0.06 + bendT * 0.04;
    // Spread legs lift the skirt: its hem ends where they come out, and it widens over them.
    const lifted = Math.min(1, 270 / Math.max(1, rig.skirtLength));
    const skirtScaleY = Math.min(
      1 - Math.max(spreadT, sideT * 0.8) * (1 - lifted),
      Math.max(
        // A short skirt still shows below a jacket when she tucks.
        Phaser.Math.Clamp(230 / Math.max(1, rig.skirtLength), 0.52, 1),
        (0.38 + 0.62 * lenFactor) * (1 - spreadT * 0.24 - sideT * 0.12 - bendT * 0.12),
      ),
    );
    // Both legs to one side: it swings a little and widens, so it still covers her hips.
    rig.flareSkirt(Math.max(spreadT, sideT * 0.85) * (1 - 0.35 * turned));
    rig.joints.skirt.setAngle(skirtAngle).setScale(skirtScaleX, skirtScaleY);
    rig.setLift(Math.abs(angle.upperArmL), Math.abs(angle.upperArmR), angle.thighL, -angle.thighR);
  }

  // Builds the jointed rig in the background, one layer per frame, then swaps it in for the
  // plain layer images. Scenes that will play poses can call this early; play() calls it anyway.
  prepareRig(): Promise<void> {
    this.rigReady ??= this.cutRig(this.outfitGen);
    return this.rigReady;
  }

  private async cutRig(gen: number): Promise<void> {
    const scale = this.scale0;
    // Cut at about the shown size (with headroom for sharp phones), at most full size.
    const res = Math.min(1, Math.ceil(((this.viewHeight * 1.6) / MASTER_H) * 4) / 4);
    const cut: RigCut[] = [];
    for (const l of this.layers) {
      await new Promise((r) => setTimeout(r, 0));
      if (gen !== this.outfitGen || !this.scene) return;
      cut.push({ l, pieces: cutLayer(this.scene, l.key, l.layer, res) });
    }
    this.rig = buildRig(this.scene, cut, res);
    const offY = (CENTRE_Y - this.pivotMasterY) * scale;
    this.rig.root
      .setPosition((-MASTER_W / 2) * scale, offY - (MASTER_H / 2) * scale)
      .setScale(scale);
    this.rig.root.setVisible(false);
    this.spinner.add(this.rig.root);
    if (this.gripMode) {
      this.setPose(BAR_GRIP_POSE);
      this.rig.setGripHands(this.fists);
      this.showRig(true);
    }
  }

  // Dresses her. Art that is not in memory yet is fetched first: until then she keeps what she has on.
  refresh(gymnast: Gymnast, occasion = DEFAULT_OCCASION): void {
    const turn = ++this.dressing;
    const outfit = dressedIn(gymnast, occasion);
    ensureArt(this.scene, gymnastArt(gymnast, occasion), () => {
      if (turn === this.dressing && this.scene) this.dress(outfit);
    });
  }

  private dress(outfit: ReturnType<typeof dressedIn>): void {
    this.spinner.removeAll(true);
    this.rig = undefined;
    this.rigReady = undefined;
    this.outfitGen++;
    this.layers = [];
    const scale = this.viewHeight / MASTER_H;
    // Layers sit at the canvas centre; the spinner is at pivotMasterY, so offset them.
    const offY = (CENTRE_Y - this.pivotMasterY) * scale;
    const manifest = this.scene.cache.json.get(ASSET_MANIFEST_KEY) as AssetManifest | undefined;
    const known = new Set((manifest?.assets ?? []).map((a) => a.id));
    const has = (id: string) => known.has(id) && this.scene.textures.exists(id);
    // Hair and what sits on top of it (hats, glasses) lie over the shoulders and clothes.
    let overHair = false;
    const jacket = !!outfit.outerwear && has(outfit.outerwear.item);
    let bodyDrawn = false;
    for (const d of drawnLayers(outfit, has)) {
      const { layer } = d;
      const strands = strandsTexture(this.scene, d.key, d.strands, d.tint);
      const tint = strands ? undefined : d.tint;
      const key =
        strands ??
        (layer === 'body'
          ? cleanBodyTexture(this.scene, d.key)
          : jacket && (layer === 'tops' || layer === 'onepiece')
            ? vestTexture(this.scene, d.key, layer, outfit.outerwear!.item)
            : d.key);
      const small = smallTexture(this.scene, key, scale);
      const img = this.scene.add
        .image(0, offY, small)
        .setScale((scale * MASTER_H) / this.scene.textures.getFrame(small).realHeight);
      const alpha = d.amount === undefined ? undefined : Math.max(0, Math.min(1, d.amount));
      if (tint !== undefined) wornTint(img, tint);
      if (alpha !== undefined) img.setAlpha(alpha);
      this.spinner.add(img);
      overHair ||= layer === HAIR_LAYER;
      const front = overHair && HEAD_LAYERS.has(layer);
      const back = layer !== 'body' && !bodyDrawn;
      bodyDrawn ||= layer === 'body';
      this.layers.push({ key, layer, tint, alpha, front, back });
    }
  }
}
