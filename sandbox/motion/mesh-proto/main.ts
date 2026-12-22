import Phaser from 'phaser';
import {
  buildBagMesh,
  buildBodyMesh,
  buildSkeleton,
  buildSkirtMesh,
  extractAlphaMask,
} from './meshGen';
import { BAG_BBOX, bakeOutfit, SKIRT_BBOX, type BakedOutfit } from './outfitBaker';
import { POSES, poseById, samplePose } from './poses';
import { SkinnedPhaserMesh, skinVertices, solveSkeleton } from './skin2d';
import {
  MASTER_H,
  MASTER_W,
  type AnchorsData,
  type BoneDef,
  type BoneWorld,
  type OutfitId,
  type PerfMetrics,
  type PoseId,
  type SkinMode,
  type SkinnedMeshData,
} from './types';

// Assets live under public/assets/, served at /assets/ by Vite dev server.
const ASSET_BASE = '/assets';
const SCENE_W = 412;
const SCENE_H = 600;
const CHAR_X = SCENE_W / 2;
const CHAR_Y = 322;
const CHAR_VIEW_H = 445;
const SCALE = CHAR_VIEW_H / MASTER_H;

interface ProtoController {
  setOutfit: (outfit: OutfitId) => void;
  setPose: (pose: PoseId) => void;
  setFreeze: (freeze: boolean) => void;
  setWireframe: (wire: boolean) => void;
  setSkinMode: (mode: SkinMode) => void;
  getMetrics: () => PerfMetrics;
  ready: boolean;
}

declare global {
  interface Window {
    __meshProto?: ProtoController;
  }
}

class MeshProtoScene extends Phaser.Scene {
  private bones: BoneDef[] = [];
  private worldBones: BoneWorld[] = [];
  private bodyData!: SkinnedMeshData;
  private skirtData!: SkinnedMeshData;
  private bagData!: SkinnedMeshData;

  private bodyMesh!: SkinnedPhaserMesh;
  private skirtMesh!: SkinnedPhaserMesh;
  private bagMesh!: SkinnedPhaserMesh;
  private debugGfx!: Phaser.GameObjects.Graphics;

  private baked!: BakedOutfit;
  private outfit: OutfitId = 'bare';
  private poseId: PoseId = 'andas';
  private freezePeak = false;
  private showWire = false;
  private skinMode: SkinMode = 'angle';
  private poseElapsedMs = 0;

  private skinMsSmooth = 0;
  private fpsSmooth = 60;
  private onMetrics?: (m: PerfMetrics) => void;
  private metricsTick = 0;

  constructor(initial: {
    outfit: OutfitId;
    pose: PoseId;
    freeze: boolean;
    wire: boolean;
    skin: SkinMode;
    onMetrics: (m: PerfMetrics) => void;
  }) {
    super('MeshProto');
    this.outfit = initial.outfit;
    this.poseId = initial.pose;
    this.freezePeak = initial.freeze;
    this.showWire = initial.wire;
    this.skinMode = initial.skin;
    this.onMetrics = initial.onMetrics;
  }

  preload(): void {
    this.load.json('anchors', `${ASSET_BASE}/base/anchors.json`);
    this.load.image('master', `${ASSET_BASE}/base/master.png`);
    this.load.image(
      'leotard_longsleeve',
      `${ASSET_BASE}/wardrobe/onepiece/leotard_longsleeve_tint.png`,
    );
    this.load.image('skirt_tutu', `${ASSET_BASE}/wardrobe/bottoms/skirt_tutu_tint.png`);
    this.load.image('shoes_ballet', `${ASSET_BASE}/wardrobe/shoes/shoes_ballet_tint.png`);
    this.load.image('bag_heart', `${ASSET_BASE}/wardrobe/acc_bag/bag_heart_tint.png`);
    this.load.image('eyes_blue', `${ASSET_BASE}/wardrobe/eyes/eyes_blue.png`);
    this.load.image('mouth_smile', `${ASSET_BASE}/wardrobe/mouth/mouth_smile.png`);
  }

  create(): void {
    const anchors = this.cache.json.get('anchors') as AnchorsData;
    const masterImg = this.textures.get('master').getSourceImage() as HTMLImageElement;
    const mask = extractAlphaMask(masterImg);

    this.bones = buildSkeleton(anchors);
    this.worldBones = new Array<BoneWorld>(this.bones.length);
    this.bodyData = buildBodyMesh(mask, anchors);
    this.skirtData = buildSkirtMesh(SKIRT_BBOX);
    this.bagData = buildBagMesh(BAG_BBOX);

    // Subtle ground shadow matching MoveLabScene
    const feetScreenY = CHAR_Y + (1436 - MASTER_H / 2) * SCALE;
    this.add.ellipse(CHAR_X, feetScreenY + 4, 154, 24, 0x000000, 0.34);

    // Bake initial outfit
    this.baked = bakeOutfit(this, this.outfit, 0.5);

    // Build Phaser.GameObjects.Mesh layers (ortho 1:1 pixel mapping)
    this.bodyMesh = new SkinnedPhaserMesh(
      this,
      CHAR_X,
      CHAR_Y,
      this.baked.bodyKey,
      this.bodyData,
      CHAR_VIEW_H,
    );
    this.skirtMesh = new SkinnedPhaserMesh(
      this,
      CHAR_X,
      CHAR_Y,
      this.baked.skirtKey ?? this.baked.bodyKey,
      this.skirtData,
      CHAR_VIEW_H,
    );
    this.bagMesh = new SkinnedPhaserMesh(
      this,
      CHAR_X,
      CHAR_Y,
      this.baked.bagKey ?? this.baked.bodyKey,
      this.bagData,
      CHAR_VIEW_H,
    );
    this.skirtMesh.setVisible(this.baked.skirtKey !== null);
    this.bagMesh.setVisible(this.baked.bagKey !== null);

    this.debugGfx = this.add.graphics();
    this.debugGfx.setDepth(100);

    // Apply initial pose immediately before first paint
    this.stepSkinning();
    this.pushMetrics();

    if (window.__meshProto) {
      window.__meshProto.ready = true;
    }
  }

  setOutfit(outfit: OutfitId): void {
    if (this.outfit === outfit) return;
    this.outfit = outfit;
    this.baked = bakeOutfit(this, outfit, 0.5);
    this.bodyMesh.setTexture(this.baked.bodyKey);
    if (this.baked.skirtKey) {
      this.skirtMesh.setTexture(this.baked.skirtKey);
      this.skirtMesh.setVisible(true);
    } else {
      this.skirtMesh.setVisible(false);
    }
    if (this.baked.bagKey) {
      this.bagMesh.setTexture(this.baked.bagKey);
      this.bagMesh.setVisible(true);
    } else {
      this.bagMesh.setVisible(false);
    }
    this.stepSkinning();
    this.pushMetrics();
  }

  setPose(poseId: PoseId): void {
    this.poseId = poseId;
    this.poseElapsedMs = 0;
    this.stepSkinning();
    this.pushMetrics();
  }

  setFreeze(freeze: boolean): void {
    this.freezePeak = freeze;
    this.stepSkinning();
    this.pushMetrics();
  }

  setWireframe(wire: boolean): void {
    this.showWire = wire;
    this.stepSkinning();
  }

  setSkinMode(mode: SkinMode): void {
    this.skinMode = mode;
    this.stepSkinning();
  }

  getMetrics(): PerfMetrics {
    const dressed = this.outfit === 'dressed';
    const vertices =
      this.bodyData.vertexCount +
      (dressed ? this.skirtData.vertexCount + this.bagData.vertexCount : 0);
    const triangles =
      this.bodyData.faceCount + (dressed ? this.skirtData.faceCount + this.bagData.faceCount : 0);
    return {
      fps: Math.round(this.fpsSmooth),
      skinMs: Number(this.skinMsSmooth.toFixed(3)),
      bakeMs: Number(this.baked.bakeMs.toFixed(2)),
      vramMB: Number((this.baked.vramBytes / (1024 * 1024)).toFixed(2)),
      drawCalls: this.baked.drawCalls,
      vertices,
      triangles,
      renderer: this.game.renderer.type === Phaser.WEBGL ? 'WebGL' : 'Canvas',
    };
  }

  update(_time: number, delta: number): void {
    if (!this.bones.length) return;
    const clampedDelta = Math.min(delta, 50);
    if (!this.freezePeak) {
      this.poseElapsedMs += clampedDelta;
    }
    this.stepSkinning();

    const instFps = this.game.loop.actualFps || 60;
    this.fpsSmooth = this.fpsSmooth * 0.88 + instFps * 0.12;
    this.metricsTick += clampedDelta;
    if (this.metricsTick >= 150) {
      this.metricsTick = 0;
      this.pushMetrics();
    }
  }

  private stepSkinning(): void {
    const t0 = performance.now();
    const pose = poseById(this.poseId);
    const sampled = samplePose(pose, this.poseElapsedMs, this.freezePeak);

    solveSkeleton(this.bones, sampled.angles, this.worldBones);

    const liftPx = sampled.liftY * CHAR_VIEW_H;
    skinVertices(
      this.bodyData,
      this.bones,
      this.worldBones,
      this.skinMode,
      this.bodyMesh.deformedXY,
    );
    this.bodyMesh.syncFromDeformed(sampled.scaleX, sampled.scaleY, liftPx);

    if (this.outfit === 'dressed') {
      skinVertices(
        this.skirtData,
        this.bones,
        this.worldBones,
        this.skinMode,
        this.skirtMesh.deformedXY,
      );
      this.skirtMesh.syncFromDeformed(sampled.scaleX, sampled.scaleY, liftPx);

      const torsoWorld = this.worldBones[1];
      skinVertices(
        this.bagData,
        this.bones,
        this.worldBones,
        this.skinMode,
        this.bagMesh.deformedXY,
        {
          pivotX: torsoWorld.x - 62,
          pivotY: torsoWorld.y - 180,
          angleRad: (sampled.bagSway * Math.PI) / 180,
          startY: 440,
          endY: 750,
        },
      );
      this.bagMesh.syncFromDeformed(sampled.scaleX, sampled.scaleY, liftPx);
    }

    const elapsed = performance.now() - t0;
    this.skinMsSmooth =
      this.skinMsSmooth === 0 ? elapsed : this.skinMsSmooth * 0.85 + elapsed * 0.15;

    this.debugGfx.clear();
    if (this.showWire) {
      this.drawWireframeAndBones(sampled.scaleX, sampled.scaleY, liftPx);
    }
  }

  private drawWireframeAndBones(scaleX: number, scaleY: number, liftPx: number): void {
    const toScreen = (mx: number, my: number): [number, number] => {
      const ox = MASTER_W / 2;
      const oy = MASTER_H / 2;
      const feetY = 1436;
      const sx = ox + (mx - ox) * scaleX;
      const sy = feetY + (my - feetY) * scaleY;
      return [CHAR_X + (sx - ox) * SCALE, CHAR_Y + (sy - oy) * SCALE - liftPx];
    };

    const drawMeshWire = (
      data: SkinnedMeshData,
      xy: Float32Array,
      color: number,
      alpha: number,
    ) => {
      this.debugGfx.lineStyle(1, color, alpha);
      const idx = data.indices;
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i] * 2;
        const b = idx[i + 1] * 2;
        const c = idx[i + 2] * 2;
        const [ax, ay] = toScreen(xy[a], xy[a + 1]);
        const [bx, by] = toScreen(xy[b], xy[b + 1]);
        const [cx, cy] = toScreen(xy[c], xy[c + 1]);
        this.debugGfx.strokeTriangle(ax, ay, bx, by, cx, cy);
      }
    };

    drawMeshWire(this.bodyData, this.bodyMesh.deformedXY, 0x5df2ff, 0.42);
    if (this.outfit === 'dressed') {
      drawMeshWire(this.skirtData, this.skirtMesh.deformedXY, 0xff9ef0, 0.55);
      drawMeshWire(this.bagData, this.bagMesh.deformedXY, 0xffe066, 0.65);
    }

    // Draw the 14-bone skeleton overlay
    this.debugGfx.lineStyle(2.5, 0xff5fa8, 0.95);
    for (let i = 0; i < this.bones.length; i++) {
      const def = this.bones[i];
      const w = this.worldBones[i];
      const [jx, jy] = toScreen(w.x, w.y);
      const dx = def.tipX - def.x;
      const dy = def.tipY - def.y;
      const tx = w.x + dx * Math.cos(w.angle) - dy * Math.sin(w.angle);
      const ty = w.y + dx * Math.sin(w.angle) + dy * Math.cos(w.angle);
      const [ex, ey] = toScreen(tx, ty);
      this.debugGfx.lineBetween(jx, jy, ex, ey);
      this.debugGfx.fillStyle(0xffffff, 1);
      this.debugGfx.fillCircle(jx, jy, 3.5);
    }
  }

  private pushMetrics(): void {
    this.onMetrics?.(this.getMetrics());
  }
}

// --- Bootstrap & DOM HUD Wiring ---

function parseQuery() {
  const q = new URLSearchParams(window.location.search);
  const outfit: OutfitId = q.get('outfit') === 'dressed' ? 'dressed' : 'bare';
  const rawPose = q.get('pose') as PoseId | null;
  const pose: PoseId = POSES.some((p) => p.id === rawPose) ? rawPose! : 'andas';
  const freeze = q.get('freeze') === '1';
  const wire = q.get('wire') === '1';
  const skin: SkinMode = q.get('skin') === 'angle' ? 'angle' : 'lbs';
  return { outfit, pose, freeze, wire, skin };
}

function init(): void {
  const state = parseQuery();

  const metricsEl = document.getElementById('metrics')!;
  const poseDescEl = document.getElementById('pose-desc')!;
  const poseGridEl = document.getElementById('pose-grid')!;
  const btnBare = document.getElementById('btn-bare') as HTMLButtonElement;
  const btnDressed = document.getElementById('btn-dressed') as HTMLButtonElement;
  const btnAngle = document.getElementById('btn-angle') as HTMLButtonElement;
  const btnLbs = document.getElementById('btn-lbs') as HTMLButtonElement;
  const btnWire = document.getElementById('btn-wire') as HTMLButtonElement;
  const btnFreeze = document.getElementById('btn-freeze') as HTMLButtonElement;
  const btnSave = document.getElementById('btn-save') as HTMLButtonElement;

  const renderMetrics = (m: PerfMetrics) => {
    metricsEl.innerHTML =
      `<span><b>${m.fps}</b> fps</span>` +
      `<span>Skin <b>${m.skinMs.toFixed(2)}</b> ms</span>` +
      `<span>Bake <b>${m.bakeMs.toFixed(1)}</b> ms</span>` +
      `<span>VRAM <b>${m.vramMB.toFixed(2)}</b> MB</span>` +
      `<span><b>${m.triangles}</b> tris / <b>${m.drawCalls}</b> calls</span>` +
      `<span>${m.renderer} ortho</span>`;
  };

  const scene = new MeshProtoScene({
    ...state,
    onMetrics: renderMetrics,
  });

  const syncButtons = () => {
    btnBare.classList.toggle('active', state.outfit === 'bare');
    btnDressed.classList.toggle('active', state.outfit === 'dressed');
    btnAngle.classList.toggle('active', state.skin === 'angle');
    btnLbs.classList.toggle('active', state.skin === 'lbs');
    btnWire.classList.toggle('active', state.wire);
    btnFreeze.classList.toggle('active', state.freeze);
    poseDescEl.textContent = `${poseById(state.pose).label} (${state.outfit}, ${state.skin === 'angle' ? '2D-DQS' : 'LBS'}${state.freeze ? ', peak' : ''}) — ${poseById(state.pose).description}`;
    for (const btn of poseGridEl.querySelectorAll<HTMLButtonElement>('button')) {
      btn.classList.toggle('active', btn.dataset.pose === state.pose);
    }
  };

  for (const p of POSES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pill';
    b.dataset.pose = p.id;
    b.textContent = p.label;
    b.addEventListener('click', () => {
      state.pose = p.id;
      scene.setPose(p.id);
      syncButtons();
    });
    poseGridEl.appendChild(b);
  }

  btnBare.addEventListener('click', () => {
    state.outfit = 'bare';
    scene.setOutfit('bare');
    syncButtons();
  });
  btnDressed.addEventListener('click', () => {
    state.outfit = 'dressed';
    scene.setOutfit('dressed');
    syncButtons();
  });
  btnAngle.addEventListener('click', () => {
    state.skin = 'angle';
    scene.setSkinMode('angle');
    syncButtons();
  });
  btnLbs.addEventListener('click', () => {
    state.skin = 'lbs';
    scene.setSkinMode('lbs');
    syncButtons();
  });
  btnWire.addEventListener('click', () => {
    state.wire = !state.wire;
    scene.setWireframe(state.wire);
    syncButtons();
  });
  btnFreeze.addEventListener('click', () => {
    state.freeze = !state.freeze;
    scene.setFreeze(state.freeze);
    syncButtons();
  });

  const export412x915Png = () => {
    const stageCanvas = document.querySelector<HTMLCanvasElement>('#stage canvas');
    if (!stageCanvas) return;
    const out = document.createElement('canvas');
    out.width = 412;
    out.height = 915;
    const ctx = out.getContext('2d')!;
    // Background matching the 412x915 mobile shell
    ctx.fillStyle = '#2b1a3d';
    ctx.fillRect(0, 0, 412, 915);
    // Top header bar
    ctx.fillStyle = '#231433';
    ctx.fillRect(0, 0, 412, 108);
    ctx.fillStyle = '#fff6fc';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillText('T-051 · 2D Skinned Mesh', 12, 28);
    const m = scene.getMetrics();
    ctx.fillStyle = '#d8c6ee';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(
      `${m.fps} fps · Skin ${m.skinMs.toFixed(2)} ms · Bake ${m.bakeMs.toFixed(1)} ms · VRAM ${m.vramMB.toFixed(2)} MB`,
      12,
      52,
    );
    ctx.fillText(
      `${m.triangles} tris / ${m.drawCalls} calls · ${m.renderer} ortho · 412×915`,
      12,
      70,
    );
    ctx.fillStyle = '#ff9bc8';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(
      `${poseById(state.pose).label} · ${state.outfit} · ${state.skin === 'angle' ? '2D-DQS' : 'LBS'}${state.wire ? ' · wire' : ''}${state.freeze ? ' · peak' : ''}`,
      12,
      94,
    );
    // Draw live WebGL Phaser stage centred in the middle viewport area
    ctx.drawImage(stageCanvas, 0, 128, 412, 600);
    // Footer strip
    ctx.fillStyle = '#231433';
    ctx.fillRect(0, 790, 412, 125);
    ctx.fillStyle = '#b7a2d2';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(poseById(state.pose).description, 12, 822);

    const suffix = state.wire ? '-wire' : '';
    const filename = `${state.outfit}-${state.pose}${suffix}.png`;
    const link = document.createElement('a');
    link.download = filename;
    link.href = out.toDataURL('image/png');
    link.click();
  };

  btnSave.addEventListener('click', export412x915Png);

  window.__meshProto = {
    setOutfit: (o) => {
      state.outfit = o;
      scene.setOutfit(o);
      syncButtons();
    },
    setPose: (p) => {
      state.pose = p;
      scene.setPose(p);
      syncButtons();
    },
    setFreeze: (f) => {
      state.freeze = f;
      scene.setFreeze(f);
      syncButtons();
    },
    setWireframe: (w) => {
      state.wire = w;
      scene.setWireframe(w);
      syncButtons();
    },
    setSkinMode: (s) => {
      state.skin = s;
      scene.setSkinMode(s);
      syncButtons();
    },
    getMetrics: () => scene.getMetrics(),
    ready: false,
  };

  syncButtons();

  new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'stage',
    width: SCENE_W,
    height: SCENE_H,
    backgroundColor: '#2b1a3d',
    antialias: true,
    render: {
      preserveDrawingBuffer: true,
    },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [scene],
  });
}

init();
