import Phaser from 'phaser';
import { BONE_INDEX } from './meshGen';
import {
  MASTER_H,
  MASTER_W,
  type BoneDef,
  type BoneWorld,
  type SkeletonBoneId,
  type SkinMode,
  type SkinnedMeshData,
} from './types';

const DEG2RAD = Math.PI / 180;

/**
 * Evaluates 2D forward kinematics for the 14-bone skeleton.
 * Angles are in degrees (positive = clockwise on screen, matching src/data/moves.ts).
 */
export function solveSkeleton(
  bones: readonly BoneDef[],
  anglesDeg: Partial<Record<SkeletonBoneId, number>>,
  out: BoneWorld[],
  rootShiftX = 0,
  rootShiftY = 0,
): BoneWorld[] {
  for (let i = 0; i < bones.length; i++) {
    const def = bones[i];
    const localRad = (anglesDeg[def.id] ?? 0) * DEG2RAD;
    if (def.parent === null) {
      out[i] = {
        x: def.x + rootShiftX,
        y: def.y + rootShiftY,
        angle: localRad,
        localAngle: localRad,
        scaleY: 1,
      };
    } else {
      const pIdx = BONE_INDEX[def.parent];
      const pDef = bones[pIdx];
      const pWorld = out[pIdx];
      const dx = def.x - pDef.x;
      const dy = def.y - pDef.y;
      const c = Math.cos(pWorld.angle);
      const s = Math.sin(pWorld.angle);
      out[i] = {
        x: pWorld.x + dx * c - dy * s,
        y: pWorld.y + dx * s + dy * c,
        angle: pWorld.angle + localRad,
        localAngle: localRad,
        scaleY: 1,
      };
    }
  }
  return out;
}

/**
 * Deforms bind-pose vertices in master pixels (1024x1536) using either:
 * - `'lbs'`: standard 2D Linear Blend Skinning (weighted sum of rigid bone transforms).
 * - `'angle'`: volume-preserving 2D Dual-Angle Skinning (blends parent-child joint rotation
 *   directly around the shared joint pivot, preventing candy-wrapper collapse at 140-165 deg).
 */
export function skinVertices(
  mesh: SkinnedMeshData,
  bones: readonly BoneDef[],
  world: readonly BoneWorld[],
  mode: SkinMode,
  outXY: Float32Array,
  extraSwivel?: { pivotX: number; pivotY: number; angleRad: number; startY: number; endY: number },
): void {
  const n = mesh.vertexCount;
  const bind = mesh.bindPos;
  const weights = mesh.weights;

  // Precompute cos/sin per bone once per frame.
  const cosA = new Float32Array(bones.length);
  const sinA = new Float32Array(bones.length);
  for (let b = 0; b < bones.length; b++) {
    cosA[b] = Math.cos(world[b].angle);
    sinA[b] = Math.sin(world[b].angle);
  }

  for (let i = 0; i < n; i++) {
    const bx = bind[i * 2];
    const by = bind[i * 2 + 1];
    const vw = weights[i];
    let x = 0;
    let y = 0;

    if (mode === 'angle' && vw.blendPair) {
      const { parentIdx, childIdx, childWeight } = vw.blendPair;
      const pDef = bones[parentIdx];
      const cDef = bones[childIdx];
      const pW = world[parentIdx];
      const cW = world[childIdx];

      // Rotate bind vertex around the child's bind joint by childWeight * child.localAngle,
      // then transform by the parent bone's world rigid transform: 100% volume-preserving!
      const partAngle = cW.localAngle * childWeight;
      const cp = Math.cos(partAngle);
      const sp = Math.sin(partAngle);
      const rx = bx - cDef.x;
      const ry = by - cDef.y;
      const lx = cDef.x + rx * cp - ry * sp - pDef.x;
      const ly = cDef.y + rx * sp + ry * cp - pDef.y;

      const pc = cosA[parentIdx];
      const ps = sinA[parentIdx];
      x = pW.x + lx * pc - ly * ps;
      y = pW.y + lx * ps + ly * pc;
    } else {
      const bIds = vw.bones;
      const bWs = vw.weights;
      for (let k = 0; k < bIds.length; k++) {
        const bi = bIds[k];
        const w = bWs[k];
        const def = bones[bi];
        const bw = world[bi];
        const dx = bx - def.x;
        const dy = by - def.y;
        const c = cosA[bi];
        const s = sinA[bi];
        x += w * (bw.x + dx * c - dy * s);
        y += w * (bw.y + dx * s + dy * c);
      }
    }

    // Optional pendulum sway for crossbody bag pouch (below shoulder strap).
    if (extraSwivel && Math.abs(extraSwivel.angleRad) > 1e-4) {
      const t = Math.max(
        0,
        Math.min(1, (by - extraSwivel.startY) / Math.max(1, extraSwivel.endY - extraSwivel.startY)),
      );
      if (t > 0) {
        const a = extraSwivel.angleRad * t;
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        const sx = x - extraSwivel.pivotX;
        const sy = y - extraSwivel.pivotY;
        x = extraSwivel.pivotX + sx * cs - sy * sn;
        y = extraSwivel.pivotY + sx * sn + sy * cs;
      }
    }

    outXY[i * 2] = x;
    outXY[i * 2 + 1] = y;
  }
}

/**
 * Wraps a Phaser.GameObjects.Mesh configured with setOrtho(width, height) so deformed
 * master-pixel coordinates map 1:1 to Phaser scene pixels with zero perspective distortion.
 */
export class SkinnedPhaserMesh {
  public readonly mesh: Phaser.GameObjects.Mesh;
  public readonly deformedXY: Float32Array;
  private readonly data: SkinnedMeshData;
  private readonly viewScale: number;
  private readonly originX: number;
  private readonly originY: number;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    textureKey: string,
    data: SkinnedMeshData,
    viewHeight: number,
  ) {
    this.data = data;
    this.viewScale = viewHeight / MASTER_H;
    this.originX = MASTER_W / 2;
    this.originY = MASTER_H / 2;
    this.deformedXY = new Float32Array(data.bindPos.length);
    this.deformedXY.set(data.bindPos);

    const mesh = scene.add.mesh(x, y, textureKey);
    mesh.hideCCW = false;
    mesh.ignoreDirtyCache = true;

    const initialVerts = new Array<number>(data.vertexCount * 2);
    for (let i = 0; i < data.vertexCount; i++) {
      initialVerts[i * 2] = (data.bindPos[i * 2] - this.originX) * this.viewScale;
      initialVerts[i * 2 + 1] = -(data.bindPos[i * 2 + 1] - this.originY) * this.viewScale;
    }

    mesh.addVertices(initialVerts, Array.from(data.uvs), Array.from(data.indices), false);
    this.mesh = mesh;
    this.syncOrtho();
  }

  /**
   * Exact 1:1 pixel orthographic projection:
   * Vertex.transformCoordinatesLocal computes vx = (x/scaleX)*width, vy = -(y/scaleY)*height.
   * Phaser's Mesh.setTexture() resets mesh.width/height to the texture frame size, so we must
   * re-sync setOrtho(mesh.width, mesh.height) after creation and after every texture swap.
   */
  private syncOrtho(): void {
    this.mesh.setOrtho(this.mesh.width, this.mesh.height, -1000, 1000);
  }

  /**
   * Copies deformed master-pixel coordinates into the Phaser Mesh's Vertex objects in place.
   * Also applies optional whole-body squash/stretch pivoting at the feet (y = 1436).
   */
  syncFromDeformed(scaleX = 1, scaleY = 1, liftPx = 0): void {
    const indices = this.data.indices;
    const verts = this.mesh.vertices;
    const xy = this.deformedXY;
    const ox = this.originX;
    const oy = this.originY;
    const s = this.viewScale;
    const feetY = 1436;

    for (let k = 0; k < indices.length; k++) {
      const idx = indices[k] * 2;
      const mx = ox + (xy[idx] - ox) * scaleX;
      const my = feetY + (xy[idx + 1] - feetY) * scaleY;
      const v = verts[k];
      v.x = (mx - ox) * s;
      v.y = -((my - oy) * s - liftPx);
    }
  }

  setTexture(textureKey: string): void {
    this.mesh.setTexture(textureKey);
    this.syncOrtho();
  }

  setVisible(visible: boolean): void {
    this.mesh.setVisible(visible);
  }

  destroy(): void {
    this.mesh.destroy();
  }
}
