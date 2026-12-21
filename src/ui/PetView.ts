import Phaser from 'phaser';
import {
  PET_IDLE_BREATH,
  petReactionById,
  reactionForCare,
  reactionForGame,
  type PetCareAction,
  type PetReactionId,
} from '../data/petActivities';
import { petSpecies } from '../data/pets';
import { hasArt } from './art';
import { PET_SVG_SIZE, petTextureKey } from './petSvg';

// Delivered pet art: 1024x1024, feet on y = 942, centred (see docs/art-requests.md row 10).
const ART_SIZE = 1024;
const ART_Y_OFFSET = 60; // lines the art's feet up with the SVG placeholder's
const ART_FOOT_Y = 490; // local y of the feet inside PetView (942 - 512 + 60)
const SVG_FOOT_Y = 170;

const HEART_TEX_KEY = '__pet_heart_tex';
const HEART_TINTS = [0xff5c8a, 0xff85a2, 0xffa6c1];

// Ear-glint anchor positions in local canvas space (top-left/right near each species' ears).
const EAR_ANCHOR_Y: Record<string, number> = {
  cat: -350,
  dog: -340,
  rabbit: -410,
  guinea: -310,
  hamster: -315,
  pony: -405,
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
  private readonly earGlint: Phaser.GameObjects.Graphics;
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
  ) {
    super(scene, x, y);
    scene.add.existing(this);
    const s = petSpecies(species).id;
    this.speciesId = s;
    const art = hasArt(scene, `pet_${s}_fur`) && hasArt(scene, `pet_${s}_face`);
    this.canvasSize = art ? ART_SIZE : PET_SVG_SIZE;
    const dy = art ? ART_Y_OFFSET : 0;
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
    const earY = (EAR_ANCHOR_Y[s] ?? -340) * earScale - this.footY;
    const earX = 275 * earScale;
    this.earGlint = scene.add.graphics().setVisible(false);
    this.earGlint.lineStyle(14 * earScale, 0xffe066, 0.95);
    this.earGlint.lineBetween(
      earX,
      earY - 12 * earScale,
      earX + 42 * earScale,
      earY - 52 * earScale,
    );
    this.earGlint.lineBetween(
      earX + 20 * earScale,
      earY + 26 * earScale,
      earX + 68 * earScale,
      earY + 12 * earScale,
    );

    this.paws.add([this.fur, this.face, this.earGlint]);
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
    });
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
        this.earGlint.setScale(tilt < 0 ? -1 : 1, 1);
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
