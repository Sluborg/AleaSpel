import Phaser from 'phaser';
import {
  PET_IDLE_BREATH,
  petReactionById,
  reactionForCare,
  reactionForGame,
  type PetCareAction,
  type PetReactionId,
} from '../data/petActivities';
import {
  petSpecies,
  PET_FITS,
  PET_PATTERNS,
  LIGHT_PATTERN,
  PET_ACCESSORIES,
  type PetFit,
  type PetLook,
} from '../data/pets';
import { ensureArt } from '../services/AssetStream';
import { hasArt } from './art';
import { drawLayer } from './layerPixels';
import { PET_SVG_SIZE, petTextureKey } from './petSvg';

// Delivered pet art: 1024x1024, feet on y = 942, centred (see docs/art-requests.md row 10).
const ART_SIZE = 1024;
const ART_Y_OFFSET = 60; // lines the art's feet up with the SVG placeholder's
const ART_FOOT_Y = 490; // local y of the feet inside PetView (942 - 512 + 60)
const SVG_FOOT_Y = 170;

const HEART_TEX_KEY = '__pet_heart_tex';
const HEART_TINTS = [0xff5c8a, 0xff85a2, 0xffa6c1];

// The outside of the ears, where the glint sits: in 1024 units from the middle of the art.
const EARS: Record<string, [y: number, left: number, right: number]> = {
  cat: [-350, -264, 288],
  dog: [-340, -262, 332],
  rabbit: [-410, -218, 217],
  guinea: [-310, -233, 225],
  hamster: [-315, -265, 279],
  pony: [-405, -227, 103],
  reindeer: [-312, -302, 302],
  capybara: [-332, -216, 214],
  roundcat: [-312, -226, 306],
  llama: [-362, -158, 182],
};

function ensureHeartTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(HEART_TEX_KEY)) return HEART_TEX_KEY;
  const g = scene.add.graphics();
  // Soft white rim so pink hearts read cleanly over sunlit windows and dark rooms alike.
  g.fillStyle(0xffffff, 0.95);
  g.fillCircle(20, 21, 17);
  g.fillCircle(44, 21, 17);
  g.fillTriangle(5, 26, 59, 26, 32, 56);
  // Inner tintable heart body.
  g.fillStyle(0xfff0f5, 1);
  g.fillCircle(20, 21, 13.5);
  g.fillCircle(44, 21, 13.5);
  g.fillTriangle(9, 25, 55, 25, 32, 50);
  g.generateTexture(HEART_TEX_KEY, 64, 58);
  g.destroy();
  return HEART_TEX_KEY;
}

// Cache separate layers by species and option, never by pet or combination.
// Pattern ink is clipped to the actual fur alpha and sits behind the face.
function lookTexture(scene: Phaser.Scene, fur: Phaser.GameObjects.Image, fit: PetFit, id: string) {
  const key = '__look_' + fur.texture.key + '_' + id;
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, 512, 512);
  if (!texture) return;
  const ctx = texture.context;
  ctx.scale(2, 2);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const [x, y, w] = fit.neck;
  const [fx, fy] = fit.forehead;
  function shape(path: string, fill: string, edge?: string, width = 2) {
    const p = new Path2D(path);
    ctx.fillStyle = fill;
    ctx.fill(p);
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = width;
      ctx.stroke(p);
    }
  }
  function oval(cx: number, cy: number, rx: number, ry: number, fill: string, angle = 0) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, angle, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  const ink = 'rgba(85,44,55,0.46)';
  if (id === 'spots') {
    oval(fx + 20, fy + 8, 18, 14, ink, -0.5);
    oval(fx - 12, fy + 16, 8, 7, ink);
    oval(fx + 1, fy + 29, 5, 4, ink);
    oval(x - w * 0.75, y + 23, 16, 19, ink, -0.4);
    oval(x + w * 0.52, y + 40, 13, 12, ink);
    oval(x + w * 0.76, y + 20, 6, 6, ink);
    oval(x - 10, y + 58, 7, 6, ink);
  } else if (id === 'stripes' || id === 'tabby') {
    ctx.save();
    ctx.translate(fx, fy);
    if (id === 'tabby') {
      shape(
        'M-29 -6 Q-25 16 -12 32 L0 21 L12 32 Q25 16 29 -6 Q17 1 11 19 L0 8 L-11 19 Q-17 1 -29 -6',
        ink,
      );
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        for (const h of [0, 11])
          shape('M70 ' + (y - fy - 42 + h) + ' q-14 3 -32 0 q16 13 32 10z', ink);
        ctx.restore();
      }
    } else {
      for (const i of [-1, 0, 1]) {
        ctx.save();
        ctx.translate(i * 22, -4);
        ctx.rotate(i * 0.26);
        shape('M-8 -8 L8 -8 Q8 17 0 39 Q-8 17 -8 -8', ink);
        ctx.restore();
      }
    }
    ctx.restore();
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale((side * w) / 46, 1);
      for (const h of [18, 37, 56]) {
        ctx.translate(0, h);
        shape('M77 -8 Q39 -4 13 7 Q48 8 77 5 Z', ink);
        ctx.translate(0, -h);
      }
      ctx.restore();
    }
  } else if (id === 'bow') {
    ctx.save();
    ctx.translate(...fit.bow);
    ctx.rotate(-0.29);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      shape('M1 0 Q13 3 16 20 L8 17 L3 22 L-1 1Z', '#ec4380', '#85244d');
      shape('M0 0 Q26 -23 24 -5 Q29 18 2 6Z', '#ff609c', '#85244d');
      shape('M4 3 Q18 -2 20 6 Q17 10 4 3', '#ba275f');
      oval(16, -6, 5, 1.8, '#ffc6d9', -0.4);
      ctx.restore();
    }
    oval(0, 2, 7, 7, '#962351');
    oval(0, 1, 6, 6, '#ffb0ca');
    oval(-1, -1, 2, 2, 'white');
    ctx.restore();
  } else {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w / 46, 1);
    if (id === 'blanket') {
      shape(
        'M-43 -4 Q0 15 43 -4 Q58 11 65 45 Q24 54 0 18 Q-24 54 -65 45 Q-58 11 -43 -4',
        '#8154cd',
        '#503680',
      );
      shape('M-62 38 Q-30 47 0 13 Q30 47 62 38 L64 44 Q24 54 0 18 Q-24 54 -64 44Z', '#ffd785');
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        shape('M40 11 L43 19 L50 22 L43 25 L40 32 L37 25 L30 22 L37 19 Z', '#fff2c6');
        ctx.restore();
      }
    }
    shape(
      'M-45 -6 Q0 10 45 -6 L45 4 Q0 22 -45 4Z',
      id === 'collar' ? '#22bfbf' : '#bd9aff',
      id === 'collar' ? '#155573' : '#503680',
    );
    ctx.restore();
    oval(x, y + 15, 10, 10, '#9b5528');
    oval(x, y + 15, 8.5, 8.5, '#ffcc42');
    oval(x - 2, y + 12, 3, 2, '#fff6b8', -0.45);
  }
  if (id !== 'bow' && id !== 'collar') {
    ctx.globalCompositeOperation = 'destination-in';
    drawLayer(ctx, scene, fur.texture.key, 256, 256);
  }
  texture.refresh();
  return key;
}

// A pet drawn from two layers: tinted fur + untinted face. Uses the delivered art
// (`pet_<species>_fur/face`) when present, else the SVG placeholder. Animates gentle idle
// breathing and data-driven happy reactions (hop, wiggle, ear_twitch, heart_pop) on an inner
// paw-anchored paws container so scene tweens on PetView itself never conflict.
export class PetView extends Phaser.GameObjects.Container {
  readonly speciesId: string;
  private readonly canvasSize: number;
  private readonly footY: number;
  private readonly paws: Phaser.GameObjects.Container;
  private readonly fur: Phaser.GameObjects.Image;
  private readonly face: Phaser.GameObjects.Image;
  private readonly faceBaseY: number;
  private readonly mouthAt: { x: number; y: number };
  private readonly earGlint: Phaser.GameObjects.Graphics;
  private readonly earX: [number, number]; // the outside of the ears, left and right
  private readonly fxLayer: Phaser.GameObjects.Container;
  private idleTween?: Phaser.Tweens.Tween;
  private reactionChain?: Phaser.Tweens.TweenChain;
  private pendingResolve?: () => void;
  private heartTimer?: Phaser.Time.TimerEvent;
  private reactionGen = 0;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    size: number,
    species: string,
    color: number,
    look: PetLook = {},
  ) {
    super(scene, x, y);
    scene.add.existing(this);
    const s = petSpecies(species).id;
    this.speciesId = s;
    const art = hasArt(scene, `pet_${s}_fur`) && hasArt(scene, `pet_${s}_face`);
    this.canvasSize = art ? ART_SIZE : PET_SVG_SIZE;
    const dy = art ? ART_Y_OFFSET - (petSpecies(s).artDown ?? 0) : 0;
    this.footY = art ? ART_FOOT_Y : SVG_FOOT_Y;
    this.faceBaseY = dy - this.footY;

    // Paw-anchored inner container: breathing, hops, and wiggles keep paws grounded.
    this.paws = scene.add.container(0, this.footY);
    this.fur = scene.add
      .image(0, this.faceBaseY, art ? `pet_${s}_fur` : petTextureKey(s, 'fur'))
      .setTint(color);
    this.face = scene.add.image(
      0,
      this.faceBaseY,
      art ? `pet_${s}_face` : petTextureKey(s, 'face'),
    );

    // Tiny playful ear-perk glint lines toggled per ear side during ear_twitch (zero per-frame alloc).
    const earScale = this.canvasSize / ART_SIZE;
    const [earY, left, right] = EARS[s];
    this.earX = [left * earScale, right * earScale];
    this.earGlint = scene.add.graphics().setVisible(false);
    this.earGlint.y = earY * earScale - this.footY;
    this.earGlint.lineStyle(14 * earScale, 0xffe066, 0.95);
    // Beside the ear, never on it.
    this.earGlint.lineBetween(20 * earScale, -12 * earScale, 62 * earScale, -52 * earScale);
    this.earGlint.lineBetween(40 * earScale, 26 * earScale, 88 * earScale, 12 * earScale);

    const fit: PetFit = art
      ? PET_FITS[s]
      : { forehead: [128, 56], neck: [128, 161, 49], bow: [85, 65], mouth: [128, 126] };
    const unit = this.canvasSize / 256;
    this.mouthAt = { x: (fit.mouth[0] - 128) * unit, y: dy + (fit.mouth[1] - 128) * unit };
    const layer = (id?: string, light?: number) => {
      if (!id || !fit) return;
      // The painted one, else the one drawn in code.
      const painted = `pet_${s}_${id}`;
      const place = (key?: string) =>
        key &&
        img.setTexture(key).setDisplaySize(this.canvasSize, this.canvasSize).setVisible(true);
      const img = scene.add.image(0, this.faceBaseY, '__WHITE').setVisible(false);
      if (light) img.setTintFill(light).setAlpha(0.82); // a little of the fur shows through
      this.paws.add(img);
      const show = () => {
        if (!img.scene) return;
        if (art && hasArt(scene, painted)) place(painted);
        else place(lookTexture(scene, this.fur, fit, id));
      };
      if (art) ensureArt(scene, [painted], show);
      else show();
    };
    this.paws.add(this.fur);
    layer(PET_PATTERNS.find((row) => row.id === look.pattern)?.id, LIGHT_PATTERN[color]);
    this.paws.add(this.face);
    layer(PET_ACCESSORIES.find((row) => row.id === look.accessory)?.id);
    this.paws.add(this.earGlint);
    this.fxLayer = scene.add.container(0, 0);
    this.add([this.paws, this.fxLayer]);
    this.setScale(size / this.canvasSize);
    this.setSize(this.canvasSize, this.canvasSize);

    this.startIdleBreath();
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.reactionGen++;
      this.idleTween?.stop();
      this.reactionChain?.stop();
      this.heartTimer?.remove();
      this.pendingResolve?.(); // who waits for it (feeding) goes on
      this.pendingResolve = undefined;
    });
  }

  // Where its mouth is now, in the space it stands in.
  mouth(): { x: number; y: number } {
    return { x: this.x + this.mouthAt.x * this.scaleX, y: this.y + this.mouthAt.y * this.scaleY };
  }

  setColor(color: number): void {
    this.fur.setTint(color);
  }

  get isReacting(): boolean {
    return this.reactionChain !== undefined;
  }

  // Plays a data-driven happy reaction from petActivities.ts and resumes idle breathing after.
  playReaction(id: PetReactionId, opts?: { interrupt?: boolean }): Promise<void> {
    if (!this.scene || !this.active) return Promise.resolve();
    if (opts?.interrupt === false && this.reactionChain) return Promise.resolve();
    const def = petReactionById(id);
    this.stopReaction(false);
    const gen = ++this.reactionGen;
    const st = {
      y: 0,
      scaleX: 1,
      scaleY: 1,
      angle: 0,
      earTilt: 0,
    };
    const apply = () => {
      if (!this.active) return;
      this.paws
        .setPosition(0, this.footY - st.y * this.canvasSize)
        .setScale(st.scaleX, st.scaleY)
        .setAngle(st.angle);
      // The face stays on the fur: the fur art has eye/nose shapes under the face layer, so any
      // face offset shows doubled eyes. The ear perk reads through the glint and body angle.
      const tilt = st.earTilt;
      this.earGlint.setVisible(Math.abs(tilt) > 0.35);
      if (this.earGlint.visible) {
        this.earGlint.setScale(tilt < 0 ? -1 : 1, 1).setX(this.earX[tilt < 0 ? 0 : 1]);
      }
    };
    apply();

    if (def.hearts > 0) {
      this.heartTimer = this.scene.time.delayedCall(def.heartDelay ?? 120, () => {
        if (gen === this.reactionGen && this.active) this.popHearts(def.hearts);
      });
    }

    return new Promise((resolve) => {
      this.pendingResolve = resolve;
      const tweens = def.steps.map((s) => {
        const props: Record<string, number> = {};
        if (s.y !== undefined) props.y = s.y;
        if (s.scaleX !== undefined) props.scaleX = s.scaleX;
        if (s.scaleY !== undefined) props.scaleY = s.scaleY;
        if (s.angle !== undefined) props.angle = s.angle;
        if (s.earTilt !== undefined) props.earTilt = s.earTilt;
        return {
          targets: st,
          props,
          duration: s.duration,
          ease: s.ease ?? 'Sine.easeInOut',
          onUpdate: apply,
        };
      });
      this.reactionChain = this.scene.tweens.chain({
        tweens,
        onComplete: () => {
          if (gen === this.reactionGen && this.active) {
            this.reactionChain = undefined;
            this.resetBody();
            this.startIdleBreath();
          }
          if (this.pendingResolve === resolve) this.pendingResolve = undefined;
          resolve();
        },
      });
    });
  }

  reactToCare(action: PetCareAction, opts?: { interrupt?: boolean }): Promise<void> {
    return this.playReaction(reactionForCare(action), opts);
  }

  reactToGame(gameId: string, opts?: { interrupt?: boolean }): Promise<void> {
    return this.playReaction(reactionForGame(gameId), opts);
  }

  stopReaction(resumeIdle = true): void {
    this.reactionGen++;
    // Tween chain stop() fires onStop, not onComplete: settle the caller's promise here so code
    // awaiting a reaction (feeding) never hangs when a tap interrupts it.
    const pending = this.pendingResolve;
    this.pendingResolve = undefined;
    this.reactionChain?.stop();
    pending?.();
    this.reactionChain = undefined;
    this.heartTimer?.remove();
    this.heartTimer = undefined;
    this.idleTween?.stop();
    this.idleTween = undefined;
    this.resetBody();
    if (resumeIdle && this.active) this.startIdleBreath();
  }

  private resetBody(): void {
    this.paws.setPosition(0, this.footY).setScale(1, 1).setAngle(0);
    this.face.setPosition(0, this.faceBaseY);
    this.earGlint.setVisible(false);
  }

  private startIdleBreath(): void {
    if (!this.scene || !this.active) return;
    this.idleTween?.stop();
    this.idleTween = this.scene.tweens.add({
      targets: this.paws,
      scaleX: PET_IDLE_BREATH.scaleX,
      scaleY: PET_IDLE_BREATH.scaleY,
      duration: PET_IDLE_BREATH.duration,
      yoyo: true,
      repeat: -1,
      ease: PET_IDLE_BREATH.ease,
    });
  }

  private popHearts(count: number): void {
    if (!this.scene || !this.active) return;
    const key = ensureHeartTexture(this.scene);
    const unit = this.canvasSize / ART_SIZE;
    const baseY = -395 * unit;
    for (let i = 0; i < count; i++) {
      const spread = count === 1 ? 0 : (i - (count - 1) / 2) * 165 * unit;
      const startX = spread + Phaser.Math.Between(-24, 24) * unit;
      const startY = baseY + Phaser.Math.Between(-20, 20) * unit;
      const heart = this.scene.add
        .image(startX, startY, key)
        .setTint(HEART_TINTS[i % HEART_TINTS.length])
        .setScale(1.0 * unit)
        .setAlpha(1);
      this.fxLayer.add(heart);
      this.scene.tweens.add({
        targets: heart,
        x: startX + Phaser.Math.Between(-55, 55) * unit,
        y: startY - Phaser.Math.Between(160, 240) * unit,
        scale: (2.15 + (i % 2) * 0.35) * unit,
        alpha: { from: 1, to: 0 },
        angle: Phaser.Math.Between(-16, 16),
        duration: 900,
        delay: i * 90,
        ease: 'Quad.easeOut',
        onComplete: () => heart.destroy(),
      });
    }
  }
}
