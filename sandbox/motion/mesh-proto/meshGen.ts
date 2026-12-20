import {
  MASTER_H,
  MASTER_W,
  type AnchorsData,
  type BoneDef,
  type SkeletonBoneId,
  type SkinnedMeshData,
  type VertexWeight,
} from './types';

export const BONE_ORDER: readonly SkeletonBoneId[] = [
  'pelvis',
  'torso',
  'neck',
  'head',
  'upperArmL',
  'lowerArmL',
  'upperArmR',
  'lowerArmR',
  'thighL',
  'shinL',
  'footL',
  'thighR',
  'shinR',
  'footR',
] as const;

export const BONE_INDEX: Record<SkeletonBoneId, number> = Object.fromEntries(
  BONE_ORDER.map((id, i) => [id, i]),
) as Record<SkeletonBoneId, number>;

/**
 * Builds the 14-bone bind-pose skeleton from public/assets/base/anchors.json.
 * L/R follow screen space (left = gymnast's right side), matching src/data/rig.ts.
 */
export function buildSkeleton(anchors: AnchorsData): BoneDef[] {
  const p = anchors.points;
  const shoulderL = { x: 428, y: 446 };
  const shoulderR = { x: 596, y: 446 };
  const elbowL = {
    x: Math.round((shoulderL.x + p.wristL.x) / 2),
    y: Math.round((shoulderL.y + p.wristL.y) / 2),
  };
  const elbowR = {
    x: Math.round((shoulderR.x + p.wristR.x) / 2),
    y: Math.round((shoulderR.y + p.wristR.y) / 2),
  };
  const hipL = { x: 452, y: 770 };
  const hipR = { x: 572, y: 770 };

  return [
    {
      id: 'pelvis',
      parent: null,
      x: p.waist.x,
      y: 740,
      tipX: p.waist.x,
      tipY: p.waist.y,
    },
    {
      id: 'torso',
      parent: 'pelvis',
      x: p.waist.x,
      y: p.waist.y,
      tipX: p.neck.x,
      tipY: p.neck.y,
    },
    {
      id: 'neck',
      parent: 'torso',
      x: p.neck.x,
      y: 382,
      tipX: p.neck.x,
      tipY: p.chin.y,
    },
    {
      id: 'head',
      parent: 'neck',
      x: p.neck.x,
      y: 356,
      tipX: p.headTop.x,
      tipY: p.headTop.y,
    },
    {
      id: 'upperArmL',
      parent: 'torso',
      x: shoulderL.x,
      y: shoulderL.y,
      tipX: elbowL.x,
      tipY: elbowL.y,
    },
    {
      id: 'lowerArmL',
      parent: 'upperArmL',
      x: elbowL.x,
      y: elbowL.y,
      tipX: p.fingertipsL.x,
      tipY: p.fingertipsL.y,
    },
    {
      id: 'upperArmR',
      parent: 'torso',
      x: shoulderR.x,
      y: shoulderR.y,
      tipX: elbowR.x,
      tipY: elbowR.y,
    },
    {
      id: 'lowerArmR',
      parent: 'upperArmR',
      x: elbowR.x,
      y: elbowR.y,
      tipX: p.fingertipsR.x,
      tipY: p.fingertipsR.y,
    },
    {
      id: 'thighL',
      parent: 'pelvis',
      x: hipL.x,
      y: hipL.y,
      tipX: p.kneeL.x,
      tipY: p.kneeL.y,
    },
    {
      id: 'shinL',
      parent: 'thighL',
      x: p.kneeL.x,
      y: p.kneeL.y,
      tipX: p.ankleL.x,
      tipY: p.ankleL.y,
    },
    {
      id: 'footL',
      parent: 'shinL',
      x: p.ankleL.x,
      y: p.ankleL.y,
      tipX: p.soleL.x,
      tipY: p.soleL.y,
    },
    {
      id: 'thighR',
      parent: 'pelvis',
      x: hipR.x,
      y: hipR.y,
      tipX: p.kneeR.x,
      tipY: p.kneeR.y,
    },
    {
      id: 'shinR',
      parent: 'thighR',
      x: p.kneeR.x,
      y: p.kneeR.y,
      tipX: p.ankleR.x,
      tipY: p.ankleR.y,
    },
    {
      id: 'footR',
      parent: 'shinR',
      x: p.ankleR.x,
      y: p.ankleR.y,
      tipX: p.soleR.x,
      tipY: p.soleR.y,
    },
  ];
}

interface AlphaRuns {
  width: number;
  height: number;
  alpha: Uint8Array;
}

/** Extracts a binary alpha mask from master.png at full or reduced scale. */
export function extractAlphaMask(img: HTMLImageElement | HTMLCanvasElement): AlphaRuns {
  const c = document.createElement('canvas');
  c.width = MASTER_W;
  c.height = MASTER_H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, MASTER_W, MASTER_H);
  const rgba = ctx.getImageData(0, 0, MASTER_W, MASTER_H).data;
  const alpha = new Uint8Array(MASTER_W * MASTER_H);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = rgba[i * 4 + 3] > 18 ? 1 : 0;
  }
  return { width: MASTER_W, height: MASTER_H, alpha };
}

/** Finds opaque horizontal [minX, maxX] span inside a search window [xMin..xMax] at row y. */
function measureSpan(
  mask: AlphaRuns,
  y: number,
  xMin: number,
  xMax: number,
  fallback: [number, number],
): [number, number] {
  const row = Math.max(0, Math.min(mask.height - 1, Math.round(y)));
  const lo = Math.max(0, Math.floor(xMin));
  const hi = Math.min(mask.width - 1, Math.ceil(xMax));
  let left = -1;
  let right = -1;
  const base = row * mask.width;
  for (let x = lo; x <= hi; x++) {
    if (mask.alpha[base + x]) {
      if (left < 0) left = x;
      right = x;
    }
  }
  if (left < 0) return fallback;
  return [left, right];
}

function makeWeight(
  entries: Array<[SkeletonBoneId, number]>,
  blendPair?: [SkeletonBoneId, SkeletonBoneId, number],
): VertexWeight {
  const filtered = entries.filter(([, w]) => w > 1e-4);
  const sum = filtered.reduce((acc, [, w]) => acc + w, 0) || 1;
  return {
    bones: filtered.map(([id]) => BONE_INDEX[id]),
    weights: filtered.map(([, w]) => w / sum),
    blendPair: blendPair
      ? {
          parentIdx: BONE_INDEX[blendPair[0]],
          childIdx: BONE_INDEX[blendPair[1]],
          childWeight: blendPair[2],
        }
      : undefined,
  };
}

class MeshBuilder {
  private coords: number[] = [];
  private uvList: number[] = [];
  private weightList: VertexWeight[] = [];
  private triList: number[] = [];

  addVertex(x: number, y: number, weight: VertexWeight): number {
    const idx = this.coords.length / 2;
    this.coords.push(x, y);
    this.uvList.push(x / MASTER_W, y / MASTER_H);
    this.weightList.push(weight);
    return idx;
  }

  addQuad(a: number, b: number, c: number, d: number): void {
    this.triList.push(a, b, c, a, c, d);
  }

  addTri(a: number, b: number, c: number): void {
    this.triList.push(a, b, c);
  }

  /** Rebuilds the triangle index list in a custom painter order while sharing vertices. */
  build(name: string, orderedTriangles?: number[]): SkinnedMeshData {
    const tris = orderedTriangles ?? this.triList;
    return {
      name,
      bindPos: Float32Array.from(this.coords),
      uvs: Float32Array.from(this.uvList),
      indices: Uint16Array.from(tris),
      weights: this.weightList,
      vertexCount: this.coords.length / 2,
      faceCount: tris.length / 3,
    };
  }
}

/**
 * Generates a single manifold, silhouette-conforming 2D triangle mesh (~300 triangles)
 * directly from master.png's alpha silhouette + anchors.json.
 *
 * Key topological invariants:
 * - Zero triangles cross the empty armpit-to-waist gap (y > 524).
 * - Zero triangles cross the empty inner-thigh gap (y > 792).
 * - Head, neck, shoulders, torso, pelvis, arms, and legs share exact seam vertices so the
 *   character deforms as one seamless body (D-103).
 * - Faces are emitted back-to-front (legs -> torso -> arms -> head) so arms naturally draw
 *   in front of the torso/hips if they cross.
 */
export function buildBodyMesh(mask: AlphaRuns, anchors: AnchorsData): SkinnedMeshData {
  const b = new MeshBuilder();
  const cx = anchors.centerX; // 512

  const legTris: number[] = [];
  const torsoTris: number[] = [];
  const armTris: number[] = [];
  const headTris: number[] = [];

  const pushQuad = (target: number[], a: number, bIdx: number, c: number, d: number) => {
    target.push(a, bIdx, c, a, c, d);
  };

  // --- 1. TORSO + PELVIS (11 rows x 5 cols, y = 375..792) ---
  // Exact anatomical landmarks: neck(375), shoulderTop(402), shoulder(446), chest(486),
  // armpit(524), rib(564), waist(604), lowerWaist(668), upperHip(728), midHip(764), hipSeam/crotch(792).
  const torsoRows: Array<{ y: number; pelvisW: number; neckW: number; isShoulderZone: boolean }> = [
    { y: 375, pelvisW: 0, neckW: 0.45, isShoulderZone: false },
    { y: 402, pelvisW: 0, neckW: 0.08, isShoulderZone: true },
    { y: 446, pelvisW: 0, neckW: 0, isShoulderZone: true },
    { y: 486, pelvisW: 0, neckW: 0, isShoulderZone: true },
    { y: 524, pelvisW: 0.05, neckW: 0, isShoulderZone: true },
    { y: 564, pelvisW: 0.25, neckW: 0, isShoulderZone: false },
    { y: 604, pelvisW: 0.55, neckW: 0, isShoulderZone: false },
    { y: 668, pelvisW: 0.85, neckW: 0, isShoulderZone: false },
    { y: 728, pelvisW: 1.0, neckW: 0, isShoulderZone: false },
    { y: 764, pelvisW: 1.0, neckW: 0, isShoulderZone: false },
    { y: 792, pelvisW: 1.0, neckW: 0, isShoulderZone: false },
  ];

  // Shoulder seam x-coordinates separating torso from arms inside y=402..524.
  const seamLByY = new Map<number, number>([
    [402, 444],
    [446, 430],
    [486, 424],
    [524, 421],
  ]);
  const seamRByY = new Map<number, number>([
    [402, 580],
    [446, 594],
    [486, 600],
    [524, 603],
  ]);

  const torsoGrid: number[][] = [];
  for (let r = 0; r < torsoRows.length; r++) {
    const { y, pelvisW, neckW, isShoulderZone } = torsoRows[r];
    let leftX: number;
    let rightX: number;
    if (isShoulderZone) {
      leftX = seamLByY.get(y)!;
      rightX = seamRByY.get(y)!;
    } else if (y === 375) {
      const [sL, sR] = measureSpan(mask, y, 450, 574, [478, 545]);
      leftX = sL - 4;
      rightX = sR + 4;
    } else {
      // Search torso window strictly between arms (410..614 at rib/waist, 378..646 at hips).
      const searchPad = y >= 668 ? 378 : 420;
      const [sL, sR] = measureSpan(mask, y, searchPad, MASTER_W - searchPad, [425, 599]);
      leftX = sL - 4;
      rightX = sR + 4;
    }

    const xs = [leftX, leftX + (cx - leftX) * 0.52, cx, cx + (rightX - cx) * 0.48, rightX];

    const rowIds: number[] = [];
    for (let c = 0; c < 5; c++) {
      let w: VertexWeight;
      if (r === 0) {
        w = makeWeight(
          [
            ['torso', 1 - neckW],
            ['neck', neckW],
          ],
          ['torso', 'neck', neckW],
        );
      } else if (isShoulderZone && (c === 0 || c === 4)) {
        // Keep shoulder seam mostly anchored to torso (small blend on LBS only; no 2D-DQS
        // blendPair so vertices above/below the shoulder pivot never flap outward at 165 deg).
        const armBone: SkeletonBoneId = c === 0 ? 'upperArmL' : 'upperArmR';
        const armShare = y === 402 ? 0.08 : y === 446 ? 0.18 : y === 486 ? 0.2 : 0.12;
        w = makeWeight([
          ['torso', 1 - armShare],
          [armBone, armShare],
        ]);
      } else if (r === torsoRows.length - 2 && (c === 0 || c === 4)) {
        // Smooth mid-hip transition (y = 764) prevents squared steps on Gren (±62 deg).
        const thighBone: SkeletonBoneId = c === 0 ? 'thighL' : 'thighR';
        w = makeWeight(
          [
            ['pelvis', 0.84],
            [thighBone, 0.16],
          ],
          ['pelvis', thighBone, 0.16],
        );
      } else if (r === torsoRows.length - 1) {
        // Hip/crotch seam row (y = 792): outer hip shares smoothly with thigh, crotch stays on pelvis.
        if (c === 0) {
          w = makeWeight(
            [
              ['pelvis', 0.58],
              ['thighL', 0.42],
            ],
            ['pelvis', 'thighL', 0.42],
          );
        } else if (c === 1) {
          w = makeWeight(
            [
              ['pelvis', 0.68],
              ['thighL', 0.32],
            ],
            ['pelvis', 'thighL', 0.32],
          );
        } else if (c === 3) {
          w = makeWeight(
            [
              ['pelvis', 0.68],
              ['thighR', 0.32],
            ],
            ['pelvis', 'thighR', 0.32],
          );
        } else if (c === 4) {
          w = makeWeight(
            [
              ['pelvis', 0.58],
              ['thighR', 0.42],
            ],
            ['pelvis', 'thighR', 0.42],
          );
        } else {
          w = makeWeight([['pelvis', 1]]);
        }
      } else {
        const torsoW = 1 - pelvisW;
        w =
          pelvisW > 0 && torsoW > 0
            ? makeWeight(
                [
                  ['pelvis', pelvisW],
                  ['torso', torsoW],
                ],
                ['pelvis', 'torso', torsoW],
              )
            : makeWeight([[pelvisW >= 0.5 ? 'pelvis' : 'torso', 1]]);
      }
      rowIds.push(b.addVertex(xs[c], y, w));
    }
    torsoGrid.push(rowIds);
  }

  for (let r = 0; r < torsoGrid.length - 1; r++) {
    for (let c = 0; c < 4; c++) {
      pushQuad(
        torsoTris,
        torsoGrid[r][c],
        torsoGrid[r][c + 1],
        torsoGrid[r + 1][c + 1],
        torsoGrid[r + 1][c],
      );
    }
  }

  // --- 2. HEAD + NECK (4 rows x 5 cols, y = 112..375, sharing bottom row with torsoGrid[0]) ---
  // Head vertices above y=356 are 100% rigid on `head` so eyes, brows, mouth, and makeup never warp.
  const headYs = [112, 238, 354];
  const headGrid: number[][] = [];
  for (let r = 0; r < headYs.length; r++) {
    const y = headYs[r];
    const leftX = y === 354 ? 464 : 398;
    const rightX = y === 354 ? 560 : 626;
    const xs = [leftX, leftX + (cx - leftX) * 0.5, cx, cx + (rightX - cx) * 0.5, rightX];
    const w =
      y === 354
        ? makeWeight(
            [
              ['neck', 0.15],
              ['head', 0.85],
            ],
            ['neck', 'head', 0.85],
          )
        : makeWeight([['head', 1]]);
    headGrid.push(xs.map((x) => b.addVertex(x, y, w)));
  }
  headGrid.push(torsoGrid[0]); // exact shared neck seam row!

  for (let r = 0; r < headGrid.length - 1; r++) {
    for (let c = 0; c < 4; c++) {
      pushQuad(
        headTris,
        headGrid[r][c],
        headGrid[r][c + 1],
        headGrid[r + 1][c + 1],
        headGrid[r + 1][c],
      );
    }
  }

  // --- 3. LEFT & RIGHT ARMS (shoulder fan + 9-row 3-column strip down to fingertips) ---
  const buildArm = (side: 'L' | 'R') => {
    const upperBone: SkeletonBoneId = side === 'L' ? 'upperArmL' : 'upperArmR';
    const lowerBone: SkeletonBoneId = side === 'L' ? 'lowerArmL' : 'lowerArmR';
    const torsoEdgeCol = side === 'L' ? 0 : 4;

    // 4 shared torso seam vertices at torso rows 1..4 (y = 402, 446, 486, 524).
    const shoulderRows = [1, 2, 3, 4];
    const armStrip: number[][] = []; // each row = [outer, mid, inner]

    for (let i = 0; i < shoulderRows.length; i++) {
      const tr = shoulderRows[i];
      const y = torsoRows[tr].y;
      const seamVert = torsoGrid[tr][torsoEdgeCol];
      const seamX = side === 'L' ? seamLByY.get(y)! : seamRByY.get(y)!;

      // Measure outer edge of the arm/shoulder in master.png (+4 px tight pad avoids halo fringe).
      const [sL, sR] =
        side === 'L'
          ? measureSpan(mask, y, 250, seamX, [363, seamX])
          : measureSpan(mask, y, seamX, 775, [seamX, 659]);
      const outerX = side === 'L' ? Math.min(sL - 4, seamX - 20) : Math.max(sR + 4, seamX + 20);
      const midX = (outerX + seamX) * 0.5;

      // Smooth linear blend weights across the deltoid/axilla without radial flapping.
      const outerArmW = y === 402 ? 0.35 : y === 446 ? 0.72 : y === 486 ? 0.92 : 1.0;
      const midArmW = y === 402 ? 0.22 : y === 446 ? 0.48 : y === 486 ? 0.65 : 0.72;

      const outerV = b.addVertex(
        outerX,
        y,
        makeWeight([
          ['torso', 1 - outerArmW],
          [upperBone, outerArmW],
        ]),
      );
      const midV = b.addVertex(
        midX,
        y,
        makeWeight([
          ['torso', 1 - midArmW],
          [upperBone, midArmW],
        ]),
      );
      armStrip.push([outerV, midV, seamVert]);
    }

    // Free arm rows below the armpit (y = 548..922) — strictly disjoint from the torso!
    const armYs: Array<{ y: number; lowerW: number }> = [
      { y: 548, lowerW: 0.0 },
      { y: 580, lowerW: 0.15 },
      { y: 608, lowerW: 0.5 }, // elbow joint
      { y: 638, lowerW: 0.85 },
      { y: 690, lowerW: 1.0 },
      { y: 745, lowerW: 1.0 },
      { y: 785, lowerW: 1.0 }, // wrist
      { y: 840, lowerW: 1.0 },
      { y: 922, lowerW: 1.0 }, // fingertips
    ];

    for (const { y, lowerW } of armYs) {
      // Strictly bound search window away from torso so we never pick up torso pixels!
      const torsoInnerLimit = y < 600 ? 416 : y < 740 ? 404 : 365;
      const [sL, sR] =
        side === 'L'
          ? measureSpan(mask, y, 250, torsoInnerLimit, [285, 340])
          : measureSpan(mask, y, MASTER_W - torsoInnerLimit, 775, [684, 739]);

      const outerX = side === 'L' ? sL - 5 : sR + 5;
      // Keep inner arm edge tightly padded (+3 px) without crossing into the torso gap.
      const innerX =
        side === 'L'
          ? Math.min(sR + 3, torsoInnerLimit + 2)
          : Math.max(sL - 3, MASTER_W - torsoInnerLimit - 2);
      const midX = (outerX + innerX) * 0.5;

      const w =
        lowerW > 0 && lowerW < 1
          ? makeWeight(
              [
                [upperBone, 1 - lowerW],
                [lowerBone, lowerW],
              ],
              [upperBone, lowerBone, lowerW],
            )
          : makeWeight([[lowerW >= 0.5 ? lowerBone : upperBone, 1]]);

      armStrip.push([
        b.addVertex(outerX, y, w),
        b.addVertex(midX, y, w),
        b.addVertex(innerX, y, w),
      ]);
    }

    for (let r = 0; r < armStrip.length - 1; r++) {
      // Ensure consistent triangle winding for both left and right sides.
      if (side === 'L') {
        pushQuad(armTris, armStrip[r][0], armStrip[r][1], armStrip[r + 1][1], armStrip[r + 1][0]);
        pushQuad(armTris, armStrip[r][1], armStrip[r][2], armStrip[r + 1][2], armStrip[r + 1][1]);
      } else {
        pushQuad(armTris, armStrip[r][2], armStrip[r][1], armStrip[r + 1][1], armStrip[r + 1][2]);
        pushQuad(armTris, armStrip[r][1], armStrip[r][0], armStrip[r + 1][0], armStrip[r + 1][1]);
      }
    }
  };

  buildArm('L');
  buildArm('R');

  // --- 4. LEFT & RIGHT LEGS (sharing pelvis bottom row y = 792, then independent down to 1446) ---
  const buildLeg = (side: 'L' | 'R') => {
    const thighBone: SkeletonBoneId = side === 'L' ? 'thighL' : 'thighR';
    const shinBone: SkeletonBoneId = side === 'L' ? 'shinL' : 'shinR';
    const footBone: SkeletonBoneId = side === 'L' ? 'footL' : 'footR';

    const pelvisBottom = torsoGrid[torsoGrid.length - 1];
    // [outer, mid, inner] sharing exact pelvis seam vertices at y = 792.
    const legStrip: number[][] = [
      side === 'L'
        ? [pelvisBottom[0], pelvisBottom[1], pelvisBottom[2]]
        : [pelvisBottom[4], pelvisBottom[3], pelvisBottom[2]],
    ];

    const legRows: Array<{
      y: number;
      pelvisW: number;
      shinW: number;
      footW: number;
    }> = [
      { y: 816, pelvisW: 0.28, shinW: 0, footW: 0 },
      { y: 858, pelvisW: 0.08, shinW: 0, footW: 0 },
      { y: 925, pelvisW: 0, shinW: 0, footW: 0 },
      { y: 1005, pelvisW: 0, shinW: 0.1, footW: 0 },
      { y: 1063, pelvisW: 0, shinW: 0.5, footW: 0 }, // knee joint
      { y: 1115, pelvisW: 0, shinW: 0.9, footW: 0 },
      { y: 1195, pelvisW: 0, shinW: 1.0, footW: 0 },
      { y: 1272, pelvisW: 0, shinW: 0.9, footW: 0.1 },
      { y: 1306, pelvisW: 0, shinW: 0.5, footW: 0.5 }, // ankle joint
      { y: 1365, pelvisW: 0, shinW: 0, footW: 1.0 },
      { y: 1442, pelvisW: 0, shinW: 0, footW: 1.0 }, // sole + ballet shoe margin
    ];

    for (const { y, pelvisW, shinW, footW } of legRows) {
      // Strictly search left of cx-1 (511) for L leg, right of cx+1 (513) for R leg.
      const [sL, sR] =
        side === 'L'
          ? measureSpan(mask, y, 370, cx - 1, [405, 495])
          : measureSpan(mask, y, cx + 1, 654, [529, 619]);

      // Foot margin for ballet shoes (x=403..619) without excess empty fringe.
      const outerPad = y >= 1306 ? 10 : 5;
      const outerX = side === 'L' ? sL - outerPad : sR + outerPad;
      // Never cross the center crotch line (cx = 512) so left & right legs stay topologically clean!
      const innerX = side === 'L' ? Math.min(sR + 3, cx - 1) : Math.max(sL - 3, cx + 1);
      const midX = (outerX + innerX) * 0.5;

      const makeRowWeight = (col: 0 | 1 | 2): VertexWeight => {
        if (pelvisW > 0) {
          // Inner thigh near crotch holds slightly more pelvis weight so Gren (±62°) stretches smoothly.
          const pW = Math.min(0.85, col === 2 ? pelvisW * 1.35 : pelvisW);
          return makeWeight(
            [
              ['pelvis', pW],
              [thighBone, 1 - pW],
            ],
            ['pelvis', thighBone, 1 - pW],
          );
        }
        if (footW > 0 && shinW > 0) {
          return makeWeight(
            [
              [shinBone, shinW],
              [footBone, footW],
            ],
            [shinBone, footBone, footW],
          );
        }
        if (footW >= 1) return makeWeight([[footBone, 1]]);
        if (shinW > 0 && shinW < 1) {
          return makeWeight(
            [
              [thighBone, 1 - shinW],
              [shinBone, shinW],
            ],
            [thighBone, shinBone, shinW],
          );
        }
        return makeWeight([[shinW >= 1 ? shinBone : thighBone, 1]]);
      };

      legStrip.push([
        b.addVertex(outerX, y, makeRowWeight(0)),
        b.addVertex(midX, y, makeRowWeight(1)),
        b.addVertex(innerX, y, makeRowWeight(2)),
      ]);
    }

    for (let r = 0; r < legStrip.length - 1; r++) {
      if (side === 'L') {
        pushQuad(legTris, legStrip[r][0], legStrip[r][1], legStrip[r + 1][1], legStrip[r + 1][0]);
        pushQuad(legTris, legStrip[r][1], legStrip[r][2], legStrip[r + 1][2], legStrip[r + 1][1]);
      } else {
        pushQuad(legTris, legStrip[r][2], legStrip[r][1], legStrip[r + 1][1], legStrip[r + 1][2]);
        pushQuad(legTris, legStrip[r][1], legStrip[r][0], legStrip[r + 1][0], legStrip[r + 1][1]);
      }
    }
  };

  buildLeg('L');
  buildLeg('R');

  // Painter's order: legs behind pelvis/torso, arms in front of torso, head on top.
  return b.build('body', [...legTris, ...torsoTris, ...armTris, ...headTris]);
}

/**
 * Builds a lightweight 4-column x 4-row draped mesh (25 verts, 32 tris) for wide skirts/tutus
 * (skirt_tutu_tint.png bbox [304,624..718,826]). Weighted smoothly across pelvis + thighL/thighR
 * so the tutu stretches and flares cleanly over Gren (±62°) without ever splitting down the middle.
 */
export function buildSkirtMesh(bbox: {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}): SkinnedMeshData {
  const b = new MeshBuilder();
  const cols = 4;
  const rows = 4;
  const grid: number[][] = [];
  const bw = bbox.x1 - bbox.x0;
  const bh = bbox.y1 - bbox.y0;

  for (let r = 0; r <= rows; r++) {
    const ty = r / rows; // 0 = waistband, 1 = bottom hem
    const y = bbox.y0 + ty * bh;
    const row: number[] = [];
    for (let c = 0; c <= cols; c++) {
      const tx = c / cols; // 0 = far left, 0.5 = center, 1 = far right
      const x = bbox.x0 + tx * bw;
      // Waistband rides with pelvis/torso; outer lower hem gently follows the matching thigh!
      let w: VertexWeight;
      if (r === 0) {
        w = makeWeight(
          [
            ['pelvis', 0.75],
            ['torso', 0.25],
          ],
          ['pelvis', 'torso', 0.25],
        );
      } else if (tx < 0.45) {
        const legPull = ty * (1 - tx * 2) * 0.42;
        w = makeWeight(
          [
            ['pelvis', 1 - legPull],
            ['thighL', legPull],
          ],
          ['pelvis', 'thighL', legPull],
        );
      } else if (tx > 0.55) {
        const legPull = ty * ((tx - 0.5) * 2) * 0.42;
        w = makeWeight(
          [
            ['pelvis', 1 - legPull],
            ['thighR', legPull],
          ],
          ['pelvis', 'thighR', legPull],
        );
      } else {
        // Center column stays anchored to pelvis so the tutu NEVER splits!
        w = makeWeight([['pelvis', 1]]);
      }
      const idx = b.addVertex(x, y, w);
      row.push(idx);
    }
    grid.push(row);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      b.addQuad(grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]);
    }
  }

  const mesh = b.build('skirt');
  // Remap UVs to the cropped skirt overlay texture [0..1] x [0..1].
  for (let i = 0; i < mesh.vertexCount; i++) {
    mesh.uvs[i * 2] = (mesh.bindPos[i * 2] - bbox.x0) / bw;
    mesh.uvs[i * 2 + 1] = (mesh.bindPos[i * 2 + 1] - bbox.y0) / bh;
  }
  return mesh;
}

/**
 * Builds a lightweight 2-column x 4-row overlay mesh (15 verts, 16 tris) for crossbody bags
 * (bag_heart_tint.png bbox [437,401..654,756]). Top strap stays anchored to torso; bottom pouch
 * rides with pelvis so leg abduction never slices the bag!
 */
export function buildBagMesh(bbox: {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}): SkinnedMeshData {
  const b = new MeshBuilder();
  const cols = 2;
  const rows = 4;
  const grid: number[][] = [];
  const bw = bbox.x1 - bbox.x0;
  const bh = bbox.y1 - bbox.y0;

  for (let r = 0; r <= rows; r++) {
    const ty = r / rows; // 0 = shoulder strap top, 1 = heart pouch bottom
    const y = bbox.y0 + ty * bh;
    const pelvisW = Math.max(0, Math.min(1, (ty - 0.25) / 0.5));
    const torsoW = 1 - pelvisW;
    const w =
      pelvisW > 0 && torsoW > 0
        ? makeWeight(
            [
              ['pelvis', pelvisW],
              ['torso', torsoW],
            ],
            ['pelvis', 'torso', torsoW],
          )
        : makeWeight([[torsoW >= 0.5 ? 'torso' : 'pelvis', 1]]);

    const row: number[] = [];
    for (let c = 0; c <= cols; c++) {
      const tx = c / cols;
      row.push(b.addVertex(bbox.x0 + tx * bw, y, w));
    }
    grid.push(row);
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      b.addQuad(grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]);
    }
  }

  const mesh = b.build('bag');
  for (let i = 0; i < mesh.vertexCount; i++) {
    mesh.uvs[i * 2] = (mesh.bindPos[i * 2] - bbox.x0) / bw;
    mesh.uvs[i * 2 + 1] = (mesh.bindPos[i * 2 + 1] - bbox.y0) / bh;
  }
  return mesh;
}
