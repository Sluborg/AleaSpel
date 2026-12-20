export const MASTER_W = 1024;
export const MASTER_H = 1536;

export type BoneId =
  | 'pelvis'
  | 'torso'
  | 'head'
  | 'upperArmL'
  | 'lowerArmL'
  | 'handL'
  | 'upperArmR'
  | 'lowerArmR'
  | 'handR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR';

// T-051 specifies a 14-bone skeleton: we keep pelvis, torso, head, upper/lower/hand arms (6),
// and thigh/shin/foot legs (6) = 15 if both pelvis+torso, or 14 if hands share forearm.
// Wait: let's match the exact 14-bone list from section 5 of the audit:
// pelvis, torso, head, upperArmL/R, lowerArmL/R, handL/R (or omit hands? Let's check!).
// Actually: pelvis(1) + torso(1) + head(1) + upperArm(2) + lowerArm(2) + hand(2) + thigh(2) + shin(2) + foot(2) = 15.
// Let's keep all 14 canonical bones cleanly by merging pelvis+torso? NO! Waist bend needs pelvis + torso!
// Let's check audit section 3: "14-bone 2D skeleton (pelvis -> torso -> head, upperArmL/R -> lowerArmL/R -> handL/R,
// thighL/R -> shinL/R -> footL/R)" — wait: 1+1+1 + 2+2+2 + 2+2+2 = 15; or without separate handL/R or with neck/head = 14.
// Let's use the exact 14 bones: pelvis, torso, head, upperArmL/R, lowerArmL/R, thighL/R, shinL/R, footL/R (13) + neck?
// Or pelvis(root), torso, head, upperArmL/R, lowerArmL/R, handL/R, thighL/R, shinL/R, footL/R?
// Let's define exactly 14 bones: pelvis, torso, head, upperArmL, lowerArmL, handL, upperArmR, lowerArmR, handR,
// thighL, shinL, footL, thighR, shinR — wait, footR must mirror footL!
// So symmetric human skeleton with waist + pointed toes + wrists is 15 bones, OR without wrists (hands on lowerArm) is 13,
// OR with waist (torso) + chest/neck is 14! Let's check:
// pelv(1) + torso(2) + neck(3) + head(4) + upperArmL/R(6) + lowerArmL/R(8) + thighL/R(10) + shinL/R(12) + footL/R(14) = EXACTLY 14 symmetric bones!

export type SkeletonBoneId =
  | 'pelvis'
  | 'torso'
  | 'neck'
  | 'head'
  | 'upperArmL'
  | 'lowerArmL'
  | 'upperArmR'
  | 'lowerArmR'
  | 'thighL'
  | 'shinL'
  | 'footL'
  | 'thighR'
  | 'shinR'
  | 'footR';

export interface AnchorPoint {
  x: number;
  y: number;
}

export interface AnchorsData {
  canvas: { width: number; height: number };
  bbox: { x: number; y: number; w: number; h: number };
  centerX: number;
  points: Record<string, AnchorPoint>;
}

export interface BoneDef {
  id: SkeletonBoneId;
  parent: SkeletonBoneId | null;
  /** Bind-pose joint position in master pixels (1024x1536). */
  x: number;
  y: number;
  /** Optional tip position for wireframe/debug bone visualization. */
  tipX: number;
  tipY: number;
}

export interface BoneWorld {
  x: number;
  y: number;
  /** World rotation delta from bind pose, in radians (clockwise in screen space). */
  angle: number;
  /** Local rotation delta relative to parent, in radians. */
  localAngle: number;
  /** Local length scale along the bone (1 = rest). */
  scaleY: number;
}

export interface VertexWeight {
  /** Bone indices into the 14-bone array. */
  bones: number[];
  /** Corresponding weights summing to 1.0. */
  weights: number[];
  /** Primary child-of-parent pair for volume-preserving 2D angle blending, if applicable. */
  blendPair?: {
    parentIdx: number;
    childIdx: number;
    childWeight: number;
  };
}

export interface SkinnedMeshData {
  name: string;
  /** Bind-pose vertex positions in master pixels: [x0, y0, x1, y1, ...]. */
  bindPos: Float32Array;
  /** Texture UVs in [0, 1]: [u0, v0, u1, v1, ...]. */
  uvs: Float32Array;
  /** Triangle vertex indices (3 per face), ordered back-to-front. */
  indices: Uint16Array;
  /** Per-vertex bone weights. */
  weights: VertexWeight[];
  /** Region tag per vertex for debugging. */
  vertexCount: number;
  faceCount: number;
}

export type SkinMode = 'lbs' | 'angle';
export type OutfitId = 'bare' | 'dressed';
export type PoseId = 'andas' | 'vinka' | 'seger' | 'armar_upp' | 'gren' | 'landning';

export interface PoseKeyframe {
  /** Bone angles in degrees (positive = clockwise on screen, matching src/data/moves.ts). */
  angles: Partial<Record<SkeletonBoneId, number>>;
  /** Optional root lift in character heights (positive = up). */
  liftY?: number;
  /** Optional pelvis horizontal shift in master pixels. */
  shiftX?: number;
  /** Optional whole-body scaleX / scaleY for breathing/squash-stretch. */
  scaleX?: number;
  scaleY?: number;
  /** Optional subtle bag pendulum sway angle in degrees. */
  bagSway?: number;
  /** Duration in milliseconds to ease into this keyframe. */
  duration: number;
  ease?: 'sine' | 'quadOut' | 'quadIn' | 'backOut';
}

export interface PoseDef {
  id: PoseId;
  label: string;
  description: string;
  loop: boolean;
  /** Index of the peak keyframe used when "Freeze Peak" is enabled. */
  peakIndex: number;
  keyframes: PoseKeyframe[];
}

export interface PerfMetrics {
  fps: number;
  skinMs: number;
  bakeMs: number;
  vramMB: number;
  drawCalls: number;
  vertices: number;
  triangles: number;
  renderer: 'WebGL' | 'Canvas';
}
