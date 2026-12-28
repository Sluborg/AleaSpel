import { wornTint } from '../ui/wornTint';
import Phaser from 'phaser';
import { ensureArt, gymnastArt } from '../services/AssetStream';
import { ASSET_MANIFEST_KEY, type AssetManifest } from '../data/assets';
import { DEFAULT_OCCASION, outfitFor } from '../data/occasions';
import { BAR_GRIP_POSE, moveById, moveUsesRig } from '../data/moves';
import { RIG_PARTS, type RigPart, type RigPose } from '../data/rig';
import { HAIR_LAYER } from '../data/hair';
import { HEAD_LAYERS } from '../data/rig';
import { drawnLayers } from '../data/wardrobe';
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
// What of her can stand on the floor in a cartwheel or a roll, on the master.
const CONTACTS: { id: string; part: RigPart; x: number; y: number }[] = [
  { id: 'footL', part: 'shinL', x: 443, y: FEET_Y },
  { id: 'footR', part: 'shinR', x: 581, y: FEET_Y },
  { id: 'handL', part: 'lowerArmL', x: 296, y: 862 },
  { id: 'handR', part: 'lowerArmR', x: 728, y: 862 },
  { id: 'head', part: 'head', x: 512, y: 128 },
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

  // Keeps arms raised on the bar and rotates around GRIP_Y even between moves (BarsScene / Barr lab).
  // `fists` false: she reaches up with open hands, there is no bar.
  setGripMode(enabled: boolean, fists = true): Promise<void> {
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
  // time on the scene's own clock, for a move that fits a jump. `reach`: how much of the way a move on
  // the floor takes her (1 = nothing slides).
  play(moveId: string, fit: { ms?: number; reach?: number } = {}): Promise<void> {
    // The screen closed while the pose was being made ready: nothing comes after this move. (An
    // answer here made a dance that starts its next move run forever, and the game froze.)
    if (!this.scene) return new Promise(() => undefined);
    const move = moveById(moveId);
    this.stopMove();
    const gen = ++this.playGen;
    if (!move) return Promise.resolve();
    const needsRig = moveUsesRig(move) || this.gripMode;
    if (needsRig && !this.rig) {
      // First pose: cut the layers (a few frames), then play unless another move came first.
      return this.prepareRig().then(() =>
        !this.scene || (gen === this.playGen && this.rig) ? this.play(moveId, fit) : undefined,
      );
    }
    const useGripPivot = move.pivot === 'grip' || this.gripMode;
    this.setPivot(useGripPivot ? 'grip' : 'mid');
    if (this.rig) this.showRig(needsRig);
    const h = this.viewHeight;
    const feetY = this.feet.y;
    const restPose: RigPose = this.gripMode ? BAR_GRIP_POSE : {};
    const gripL = BAR_GRIP_POSE.upperArmL ?? 149;
    const gripR = BAR_GRIP_POSE.upperArmR ?? -149;
    return new Promise((resolve) => {
      // Every value is tweened on one plain object and copied to the containers each frame:
      // Phaser wraps `angle` to -180..180, so a flip from -180 to -360 would take the wrong way.
      const st: Record<string, number> = { hold: 0, y: feetY, scaleX: 1, scaleY: 1, angle: 0 };
      for (const p of RIG_PARTS) {
        st[p.id] = restPose[p.id] ?? 0;
        st[`${p.id}_len`] = 1;
      }
      const roll = move.ground ? this.rollOn(fit.reach ?? 1) : undefined;
      const apply = () => {
        this.feet.setPosition(0, st.y).setScale(st.scaleX, st.scaleY);
        this.spinner.setAngle(st.angle);
        if (this.rig) {
          this.setPose(st);
          const onBar =
            useGripPivot &&
            Math.abs(st.y - feetY) < 1 &&
            Math.abs((st.upperArmL ?? 0) - gripL) < 15 &&
            Math.abs((st.upperArmR ?? 0) - gripR) < 15;
          this.rig.setGripHands(onBar && this.fists);
        }
        roll?.(feetY - st.y);
      };
      apply();
      const tweens = move.steps.map((s) => {
        // `hold` keeps steps that change nothing (a pause) a valid tween.
        const props: Record<string, number> = { hold: 0 };
        if (s.y !== undefined) props.y = feetY - s.y * h;
        if (s.scaleX !== undefined) props.scaleX = s.scaleX;
        if (s.scaleY !== undefined) props.scaleY = s.scaleY;
        if (s.angle !== undefined) props.angle = s.angle;
        if ((s.pose || s.stretch) && this.rig) {
          for (const p of RIG_PARTS) {
            if (s.pose) props[p.id] = s.pose[p.id] ?? 0;
            props[`${p.id}_len`] = s.stretch?.[p.id] ?? 1;
          }
        }
        return {
          targets: st,
          props,
          duration: s.duration,
          ease: s.ease ?? 'Sine.easeInOut',
          onUpdate: apply,
        };
      });
      this.tweenChain = this.scene.tweens.chain({
        tweens,
        loop: move.loop ? -1 : 0,
        onComplete: () => {
          this.lift = undefined;
          if (gen === this.playGen) {
            if (roll) this.feet.setPosition(0, feetY);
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
      const all = move.steps.reduce((sum, s) => sum + s.duration, 0);
      this.tweenChain.setTimeScale(fit.ms ? all / fit.ms : 1 / (this.scene.tweens.timeScale || 1));
    });
  }

  // A cartwheel or a roll: whatever is lowest, a hand, a foot, her back, stands on the floor, and she
  // moves along so that it stays on its spot there. Called with every new pose; `lift` is how far she
  // is off the floor (then she flies on as fast as she came).
  private rollOn(reach: number): (lift: number) => void {
    const world = new Phaser.GameObjects.Components.TransformMatrix();
    const tmp = new Phaser.GameObjects.Components.TransformMatrix();
    const mine = new Phaser.GameObjects.Components.TransformMatrix();
    const feetY = (FEET_Y - CENTRE_Y) * this.scale0;
    let on = '';
    let spot = 0; // where that one stands, in the scene
    let speed = 0; // px per ms
    let last = this.scene.time.now;
    return (lift) => {
      if (!this.rig) return;
      this.getWorldTransformMatrix(mine, tmp);
      const at = CONTACTS.map(({ id, part, x, y }) => {
        const [jx, jy] = RIG_PARTS.find((p) => p.id === part)!.joint;
        this.rig!.joints[part].getWorldTransformMatrix(world, tmp);
        const p = world.transformPoint(x - jx, y - jy);
        return { id, ...mine.applyInverse(p.x, p.y) };
      });
      const lowest = at.reduce((a, b) => (b.y > a.y ? b : a));
      // She stays on the one she stands on while two of them are as low.
      const low = at.find((c) => c.id === on && c.y > lowest.y - 2) ?? lowest;
      this.feet.y += feetY - lowest.y - lift;
      this.lift = lift;
      const now = this.scene.time.now;
      const by = low.x * this.scaleX;
      if (lift > 1) this.x += speed * (now - last);
      else if (on === low.id) {
        const to = this.x + (spot - by - this.x) * reach;
        if (now > last) speed = Phaser.Math.Linear(speed, (to - this.x) / (now - last), 0.4);
        this.x = to;
      }
      on = low.id;
      spot = this.x + by;
      last = now;
    };
  }

  // How high a move has lifted her feet above the ground now.
  get hop(): number {
    if (this.lift !== undefined) return this.lift * this.scaleY;
    return Math.max(0, (FEET_Y - CENTRE_Y) * this.scale0 - this.feet.y) * this.scaleY;
  }

  // How much of her thighs' length is folded away now (0 when she stands).
  get fold(): number {
    return this.rig?.root.visible ? 1 - this.rig.joints.thighL.scaleY : 0;
  }

  // Stops the current move and returns to the rest pose (or bar grip when gripMode is active).
  stopMove(): void {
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
  private showRig(enabled: boolean) {
    for (const child of this.spinner.list) {
      (child as Phaser.GameObjects.Image).setVisible((child === this.rig?.root) === enabled);
    }
  }

  // Joint angles and part lengths (`<part>_len`, 1 = as drawn). Lengths are absolute: a child
  // undoes its parent's squash, so a shin keeps its length under a foreshortened thigh.
  private setPose(st: Partial<Record<string, number>>): void {
    const rig = this.rig!;
    const len = (id: string) => st[`${id}_len`] ?? 1;
    for (const p of RIG_PARTS) {
      if (p.id === 'skirt') continue;
      const own = len(p.id);
      rig.joints[p.id].setAngle(st[p.id] ?? 0).setScale(1, p.parent ? own / len(p.parent) : own);
    }
    // Hands reaching in over the body (tuck, pike) go in front of it.
    const inward = (upper = 0, lower = 0) => upper >= 0 && upper <= 30 && upper + lower >= 18;
    rig.setArmsFront(
      inward(st.upperArmR, st.lowerArmR) && inward(-(st.upperArmL ?? 0), -(st.lowerArmL ?? 0)),
    );
    // One-piece skirt hanging from the waist: widens a little on straddle/star (more would show as a
    // step at the waist), shortens when legs tuck or
    // pike, and swings gently when both legs kick to one side (bars tuck/kip).
    const tl = st.thighL ?? 0;
    const tr = st.thighR ?? 0;
    const sl = st.shinL ?? 0;
    const sr = st.shinR ?? 0;
    const spread = Math.max(0, tl - tr);
    const meanThigh = (tl + tr) / 2;
    const thighLen = (len('thighL') + len('thighR')) / 2;
    const shinLen = (len('shinL') + len('shinR')) / 2;
    const kneeBend = (Math.abs(sl) + Math.abs(sr)) / 2;
    const spreadT = Math.min(1, spread / 124);
    const sideT = Math.min(1, Math.abs(meanThigh) / 80);
    const bendT = Math.min(1, kneeBend / 100);
    const lenFactor = 0.55 * thighLen + 0.45 * shinLen;
    const skirtAngle = Phaser.Math.Clamp(meanThigh * 0.55, -20, 20);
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
    rig.flareSkirt(Math.max(spreadT, sideT * 0.85));
    // The shoulders follow the arms from a little above level.
    const lift = (a: number) => Phaser.Math.SmoothStep(Math.abs(a), 60, 140);
    rig.liftShoulders(lift(st.upperArmL ?? 0), lift(st.upperArmR ?? 0));
    rig.joints.skirt.setAngle(skirtAngle).setScale(skirtScaleX, skirtScaleY);
    rig.headBack.setAngle(st.head ?? 0);
    rig.headFront.setAngle(st.head ?? 0);
    for (const c of rig.tails) c.setAngle(st.head ?? 0);
    rig.setLift(
      Math.abs(st.upperArmL ?? 0),
      Math.abs(st.upperArmR ?? 0),
      st.thighL ?? 0,
      -(st.thighR ?? 0),
    );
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
    const outfit = outfitFor(gymnast, occasion);
    ensureArt(this.scene, gymnastArt(gymnast, occasion), () => {
      if (turn === this.dressing && this.scene) this.dress(outfit);
    });
  }

  private dress(outfit: ReturnType<typeof outfitFor>): void {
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
      const { layer, tint } = d;
      const key =
        layer === 'body'
          ? cleanBodyTexture(this.scene, d.key)
          : jacket && (layer === 'tops' || layer === 'onepiece')
            ? vestTexture(this.scene, d.key, layer, outfit.outerwear!.item)
            : d.key;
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
