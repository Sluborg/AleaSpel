import { wornTint } from '../ui/wornTint';
import { BAR_SLOPE } from './apparatus';
import { ARM_REST, type Body, type Figure } from '../data/skeleton';
import Phaser from 'phaser';
import {
  HEAD_LAYERS,
  hipExtra,
  jointRound,
  NECK_CUT_Y,
  RIG_PARTS,
  rigLabelMap,
  rigLayerRule,
  SIDES,
  SLEEVE_ALL,
  type RigLayerRule,
  SKIRT_CUT_Y,
  type RigPart,
} from '../data/rig';
import { drawLayer, layerLike, layerPlace } from './layerPixels';

// Splits layer textures into rig parts (data/rig.ts) and builds the joint hierarchy.
// Part textures are cut once per texture and resolution and cached in the texture manager as
// `<key>@<part>@<res>`; every gymnast wearing the item reuses them.

// Derives a defringed copy of the base body texture (`<key>@clean`), leaving master.png
// byte-identical per asset-spec.md. Removes the pale rim around dark hair contours (head & bun)
// and outer green-screen/magenta edge spill across the whole silhouette so the figure reads
// cleanly on both dark and light backgrounds.
export function cleanBodyTexture(scene: Phaser.Scene, key: string): string {
  const cleanKey = `${key}@clean`;
  if (scene.textures.exists(cleanKey)) return cleanKey;
  if (!scene.textures.exists(key)) return key;

  const { realWidth: w, realHeight: h } = scene.textures.get(key).get();
  const whole = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = whole.getContext('2d', { willReadFrequently: true });
  if (!ctx) return key;
  drawLayer(ctx, scene, key, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const out = img.data;

  // Tight visible bbox avoids scanning empty transparent margins.
  let x0 = w;
  let y0 = h;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (src[(y * w + x) * 4 + 3] >= 20) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return key;
  x0 = Math.max(0, x0 - 2);
  y0 = Math.max(0, y0 - 2);
  x1 = Math.min(w - 1, x1 + 2);
  y1 = Math.min(h - 1, y1 + 2);
  const bw = x1 - x0 + 1;
  const bh = y1 - y0 + 1;

  // Boundary-seeded BFS: compute inward distance (0..10 px) from transparent pixels.
  const distIn = new Uint8Array(bw * bh);
  const q = new Int32Array(bw * bh);
  let qh = 0;
  let qt = 0;
  for (let by = 0; by < bh; by++) {
    const sy = y0 + by;
    for (let bx = 0; bx < bw; bx++) {
      const bi = by * bw + bx;
      if (src[(sy * w + x0 + bx) * 4 + 3] >= 20) distIn[bi] = 255;
    }
  }
  // Seed only transparent pixels that border at least one visible pixel.
  for (let by = 0; by < bh; by++) {
    for (let bx = 0; bx < bw; bx++) {
      const bi = by * bw + bx;
      if (distIn[bi] !== 0) continue;
      if (
        (bx > 0 && distIn[bi - 1] > 0) ||
        (bx + 1 < bw && distIn[bi + 1] > 0) ||
        (by > 0 && distIn[bi - bw] > 0) ||
        (by + 1 < bh && distIn[bi + bw] > 0)
      ) {
        q[qt++] = bi;
      }
    }
  }
  while (qh < qt) {
    const p = q[qh++];
    const d = distIn[p];
    if (d >= 10) continue;
    const bx = p % bw;
    const by = (p - bx) / bw;
    const nd = d + 1;
    if (bx > 0 && distIn[p - 1] > nd) {
      distIn[p - 1] = nd;
      q[qt++] = p - 1;
    }
    if (bx + 1 < bw && distIn[p + 1] > nd) {
      distIn[p + 1] = nd;
      q[qt++] = p + 1;
    }
    if (by > 0 && distIn[p - bw] > nd) {
      distIn[p - bw] = nd;
      q[qt++] = p - bw;
    }
    if (by + 1 < bh && distIn[p + bw] > nd) {
      distIn[p + bw] = nd;
      q[qt++] = p + bw;
    }
  }

  // Walk along steepest ascent of distIn to sample clean interior colour at depth >= targetD.
  const sampleInterior = (bx0: number, by0: number, targetD: number): [number, number, number] => {
    let cx = bx0;
    let cy = by0;
    for (let step = 0; step < 10; step++) {
      const cd = distIn[cy * bw + cx];
      if (cd >= targetD) break;
      let bestX = cx;
      let bestY = cy;
      let bestD = cd;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= bh) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx;
          if (nx < 0 || nx >= bw) continue;
          const nd = distIn[ny * bw + nx];
          if (nd > bestD) {
            bestD = nd;
            bestX = nx;
            bestY = ny;
          }
        }
      }
      if (bestX === cx && bestY === cy) break;
      cx = bestX;
      cy = bestY;
    }
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let n = 0;
    const minD = Math.max(3, targetD - 1);
    for (let dy = -1; dy <= 1; dy++) {
      const ny = cy + dy;
      if (ny < 0 || ny >= bh) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const nx = cx + dx;
        if (nx < 0 || nx >= bw) continue;
        if (distIn[ny * bw + nx] >= minD) {
          const o = ((y0 + ny) * w + (x0 + nx)) * 4;
          if (src[o + 3] >= 245) {
            sr += src[o];
            sg += src[o + 1];
            sb += src[o + 2];
            n++;
          }
        }
      }
    }
    if (!n) {
      const o = ((y0 + cy) * w + (x0 + cx)) * 4;
      return [src[o], src[o + 1], src[o + 2]];
    }
    return [sr / n, sg / n, sb / n];
  };

  for (let by = 1; by < bh - 1; by++) {
    const sy = y0 + by;
    const inHead = sy < NECK_CUT_Y;
    // Her arms and legs have no such rim (scripts/art/undersuit.py), only her hands and feet.
    const limb = sy > 400 && sy < 1316;
    for (let bx = 1; bx < bw - 1; bx++) {
      const d = distIn[by * bw + bx];
      if (d === 0 || d > 6) continue;
      if (limb && (sy < 765 || Math.abs(x0 + bx - 512) < 170)) continue;
      const o = (sy * w + (x0 + bx)) * 4;
      const a = src[o + 3];
      if (a === 0) continue;
      const r = src[o];
      const g = src[o + 1];
      const b = src[o + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const magenta = r > g + 16 && b > g + 16;

      // 1. Outermost 1-2 px: neutralise green-screen/magenta spill and pale edge pixels.
      if (d <= 2 && (a < 245 || magenta || d === 1)) {
        const [ir, ig, ib] = sampleInterior(bx, by, inHead ? 7 : 4);
        const innerLuma = 0.299 * ir + 0.587 * ig + 0.114 * ib;
        const blend = d === 1 ? 1.0 : innerLuma < 125 ? 0.92 : magenta ? 0.85 : 0.45;
        out[o] = Math.round(r * (1 - blend) + ir * blend);
        out[o + 1] = Math.round(g * (1 - blend) + ig * blend);
        out[o + 2] = Math.round(b * (1 - blend) + ib * blend);
        if (d === 1 && a < 90) out[o + 3] = Math.round(a * 0.55);
        continue;
      }

      // 2. Head/hair contour (d = 2..6): remove the bright pale/white rim around dark hair & bun.
      if (d >= 2 && d <= 6 && inHead) {
        const [ir, ig, ib] = sampleInterior(bx, by, 7);
        const innerLuma = 0.299 * ir + 0.587 * ig + 0.114 * ib;
        if (innerLuma < 125 && luma > innerLuma + 8) {
          const tDist = Math.max(0, Math.min(1, (7 - d) / 4.5));
          const tLuma = Math.max(0, Math.min(1, (luma - innerLuma - 6) / 35));
          const blend = Math.min(1, tDist * (0.55 + 0.45 * tLuma));
          out[o] = Math.round(r * (1 - blend) + ir * blend);
          out[o + 1] = Math.round(g * (1 - blend) + ig * blend);
          out[o + 2] = Math.round(b * (1 - blend) + ib * blend);
        }
      }
    }
  }

  ctx.putImageData(img, 0, 0);
  const at = layerPlace(scene, key);
  const made = layerLike(scene, cleanKey, key, (c) => c.drawImage(whole, -at.x, -at.y));
  return made ? cleanKey : key;
}

interface PartMaps {
  w: number;
  h: number;
  // Part index (into RIG_PARTS) of every pixel.
  labels: Uint8Array;
  // Joint caps per part, as [target pixel, source pixel] pairs. A part tucked behind its parent
  // gets a round end: the half disc beyond its joint is filled with its own pixels mirrored across
  // the joint, so a bend shows more of the limb instead of a gap. The head (in front) keeps the
  // neck pixels around its joint as they are.
  caps: Int32Array[];
  // Bleed per part, as [pixel, neighbour] pairs: the pixel is copied when the neighbour (one of
  // the part's own pixels) is solid, so the part reaches past its edge only where it has a surface.
  bleed: Int32Array[];
  // Alpha factor (0-255) of every pixel: a part's cut edge over a part drawn behind it fades out
  // over FADE pixels, so a bend never shows a hard cut line. At rest the part behind carries the
  // same pixels (bleed), so nothing changes.
  fade: Uint8Array;
}

const maps = new Map<string, PartMaps>();
const BLEED = 2;
const FADE = 2;
const INSET = 5;
const SHOULDER_FILL = 42; // up to the top of her shoulder

// True when part b is drawn behind part a and meets it at a joint.
function behind(a: number, b: number): boolean {
  const pa = RIG_PARTS[a];
  const pb = RIG_PARTS[b];
  return (pb.parent === pa.id && !pb.front) || (!!pa.front && pa.parent === pb.id);
}

const TORSO = RIG_PARTS.findIndex((p) => p.id === 'torso');
const SKIRT = RIG_PARTS.findIndex((p) => p.id === 'skirt');
const SKIRT_UNDERLAP = 36; // master px of dress cloth kept on torso behind the waist seam

// How far a layer reaches outwards from a joint, the mean of left and right (master px).
function reachAt(parts: RigPart[], src: Uint8ClampedArray, w: number, res: number): number {
  let sum = 0;
  parts.forEach((id, side) => {
    const [ax, ay, bx, by] = RIG_PARTS.find((p) => p.id === id)!.bone;
    const len = Math.hypot(bx - ax, by - ay);
    const out = side === 0 ? 1 : -1;
    const nx = (-(by - ay) / len) * out;
    const ny = ((bx - ax) / len) * out;
    let d = 0;
    while (d < 60) {
      const x = Math.round((ax + nx * d) * res);
      const y = Math.round((ay + ny * d) * res);
      if (src[(y * w + x) * 4 + 3] < 128) break;
      d++;
    }
    sum += d;
  });
  return Math.round(sum / 4) * 2;
}

// The rule of a layer with its elbows and knees measured, so their round ends are exactly as wide
// as the cloth. No cloth at the joint (short sleeves, shorts): the part's own round end stays.
function measuredRule(rule: RigLayerRule, src: Uint8ClampedArray, w: number, res: number) {
  const at = (parts: RigPart[]) => {
    const d = rule.skip.includes(parts[0]) ? 0 : reachAt(parts, src, w, res);
    // The body's round end stays just inside the clothes', so no skin shows as a line around it.
    return d >= 12 ? (rule.hardEdge ? d : d - 4) : undefined;
  };
  const elbow = at(['lowerArmL', 'lowerArmR']);
  const elbowRound = elbow && rule.hardEdge ? elbow + 3 : elbow; // or a bent sleeve gets a nick
  const kneeRound = rule.kneeRound ?? at(['shinL', 'shinR']);
  return {
    ...rule,
    id: `${rule.id}-${elbowRound ?? ''}-${kneeRound ?? ''}`,
    elbowRound,
    kneeRound,
  };
}

function partMaps(res: number, rule: RigLayerRule): PartMaps {
  const id = `${res}|${rule.id}`;
  const cached = maps.get(id);
  if (cached) return cached;
  const { w, h, labels } = rigLabelMap(res, rule);
  const caps = RIG_PARTS.map((p, k) => {
    const pairs: number[] = [];
    // The wedge fills the top of her shoulder too, where a gap opens when her hands meet in front.
    if (p.id === 'hipL' || p.id === 'hipR') return new Int32Array(0);
    if (SIDES.has(p.id)) {
      const arm = RIG_PARTS.findIndex(
        (q) => q.id === (p.id === 'sideL' ? 'upperArmL' : 'upperArmR'),
      );
      const [cx, cy] = RIG_PARTS[arm].joint.map((v) => v * res);
      const r = SHOULDER_FILL * res;
      for (let y = Math.floor(cy - r); y < cy + r; y++)
        for (let x = Math.floor(cx - r); x < cx + r; x++)
          if (
            [arm, TORSO].includes(labels[y * w + x]) &&
            Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < r
          )
            pairs.push(y * w + x, y * w + x);
      return Int32Array.from(pairs);
    }
    // A part this layer never reaches carries nothing along (a leotard has no thighs).
    if (!p.cap || !p.parent || rule.skip.includes(p.id) || (rule.openTop && /^shin/.test(p.id)))
      return new Int32Array(0);
    const parent = RIG_PARTS.findIndex((q) => q.id === p.parent);
    const ball = p.behindJoint ? rule.shoulder : undefined;
    const measured = ball ?? (p.capFill ? undefined : jointRound(rule, p.id));
    const rc = (measured ?? p.cap) * res;
    // The copy under the parent's round end reaches the whole round end.
    const r = Math.max(measured ?? p.cap, p.round ?? 0) * res;
    const cx = p.joint[0] * res;
    const cy = p.joint[1] * res;
    const [ax, ay, bx, by] = p.bone;
    const len = Math.hypot(bx - ax, by - ay);
    const ux = (bx - ax) / len;
    const uy = (by - ay) / len;
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(h, Math.ceil(cy + r)); y++) {
      for (let x = Math.max(0, Math.floor(cx - r)); x < Math.min(w, Math.ceil(cx + r)); x++) {
        const i = y * w + x;
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        const d = Math.hypot(dx, dy);
        if (labels[i] === k || d > r) continue;
        // The hip reaches further outwards than inwards; its inner side is the round end only.
        const inner = (512 * res - cx) * dx > 0;
        const hip = rule.hipRound ?? p.round ?? p.cap;
        const widest = hip + hipExtra(p.joint[0], (x + 0.5) / res, d / res, hip);
        if (p.capFill && inner && d > widest * res) continue;
        if (p.front) {
          if (d > rc) continue;
          if (labels[i] === parent) pairs.push(i, i);
          continue;
        }
        if (ball) {
          // Cloth from her right side for both: a print on the other must not show twice.
          const j = p.joint[0] > 512 ? y * w + w - 1 - x : i;
          if (labels[i] === parent && labels[j] === parent) pairs.push(i, j);
          continue;
        }
        const t = dx * ux + dy * uy;
        // The parent's pixels next to the joint ride along underneath: the crotch of a leotard
        // (capFill) and the parent's round end (round), so a squashed or turned parent shows
        // this part below instead of a gap.
        if (t >= 0 && (p.capFill || p.round) && labels[i] === parent) {
          pairs.push(i, i);
          continue;
        }
        if (d > rc) continue;
        // Mirror across the joint line (perpendicular to the bone), behind the joint only.
        // At the hip from nearer, so the short leg of shorts is long enough for it.
        const back = (p.capFill ? 1.5 : 2) * Math.min(t, 0);
        const sx = Math.floor(x - back * ux);
        const sy = Math.floor(y - back * uy);
        if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
        const j = sy * w + sx;
        if (labels[j] === k || (p.round && labels[j] === parent)) pairs.push(i, j);
      }
    }
    return Int32Array.from(pairs);
  });
  // Bleed: every part reaches BLEED pixels past its edge, so the seams between parts never show
  // the background through the soft (filtered) texture edges.
  const bleed = RIG_PARTS.map(() => [] as number[]);
  // Only pixels near a border between parts can bleed: mark them first.
  const near = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const l = labels[y * w + x];
      const edge =
        (x + 1 < w && labels[y * w + x + 1] !== l) || (y + 1 < h && labels[(y + 1) * w + x] !== l);
      if (!edge) continue;
      for (let dy = -BLEED; dy <= BLEED + 1; dy++) {
        for (let dx = -BLEED; dx <= BLEED + 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) near[ny * w + nx] = 1;
        }
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!near[i]) continue;
      let seen = 1 << labels[i];
      for (let dy = -BLEED; dy <= BLEED; dy++) {
        for (let dx = -BLEED; dx <= BLEED; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const l = labels[ny * w + nx];
          if (seen & (1 << l)) continue;
          seen |= 1 << l;
          // A part in front needs none: the one behind it goes on under its edge.
          if (behind(l, labels[i])) continue;
          bleed[l].push(i, ny * w + nx);
        }
      }
    }
  }
  // For dresses split at the waist, keep a small strip of skirt cloth on the torso underneath
  // the waist joint so tilting the skirt in bars/tuck never exposes a gap at the hip corners.
  if (rule.skirtCutY && rule.skirtCutY > 0) {
    const y0 = Math.max(0, Math.floor(SKIRT_CUT_Y * res));
    const y1 = Math.min(h - 1, Math.ceil((SKIRT_CUT_Y + SKIRT_UNDERLAP) * res));
    const x0 = Math.max(0, Math.floor((512 - 96) * res));
    const x1 = Math.min(w - 1, Math.ceil((512 + 96) * res));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        if (labels[i] === SKIRT) bleed[TORSO].push(i, i);
      }
    }
  }
  const fade = new Uint8Array(w * h).fill(255);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!near[i]) continue;
      const a = labels[i];
      let d2 = Infinity;
      for (let dy = -FADE; dy <= FADE; dy++) {
        for (let dx = -FADE; dx <= FADE; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const b = labels[ny * w + nx];
          if (rule.hardEdge && a !== SKIRT) continue;
          if (b !== a && behind(a, b)) d2 = Math.min(d2, dx * dx + dy * dy);
        }
      }
      if (d2 < Infinity) fade[i] = Math.round(255 * Math.min(1, (Math.sqrt(d2) - 0.5) / FADE));
    }
  }
  const m = { w, h, labels, caps, bleed: bleed.map((b) => Int32Array.from(b)), fade };
  maps.set(id, m);
  return m;
}

// Clears small loose bits (cut-off slivers of a neighbouring part) from a part image: every
// 8-connected group of visible pixels smaller than ISLAND of the largest group, or than
// ISLAND_PX master pixels, goes.
const ISLAND = 0.03;
const ISLAND_PX = 400;
function dropIslands(data: Uint8ClampedArray, w: number, h: number, res: number): void {
  const comp = new Int32Array(w * h);
  const sizes = [0];
  const stack: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (comp[i] || !data[i * 4 + 3]) continue;
    const id = sizes.length;
    let size = 0;
    comp[i] = id;
    stack.push(i);
    while (stack.length) {
      const q = stack.pop()!;
      size++;
      const qx = q % w;
      const qy = (q - qx) / w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = qx + dx;
          const ny = qy + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const n = ny * w + nx;
          if (comp[n] || !data[n * 4 + 3]) continue;
          comp[n] = id;
          stack.push(n);
        }
      }
    }
    sizes.push(size);
  }
  const min = Math.max(Math.max(...sizes) * ISLAND, ISLAND_PX * res * res);
  for (let i = 0; i < w * h; i++) if (comp[i] && sizes[comp[i]] < min) data[i * 4 + 3] = 0;
}

// One cut piece of a layer: texture key and its top-left corner in master pixels.
export interface RigPiece {
  key: string;
  x: number;
  y: number;
}

const HEAD = RIG_PARTS.findIndex((p) => p.id === 'head');

// The label map with the red pixels of the bow moved to the torso.
function withBow(
  map: Uint8Array,
  src: Uint8ClampedArray,
  w: number,
  res: number,
  bow: readonly [number, number, number, number],
): Uint8Array {
  const labels = map.slice();
  const [x0, y0, x1, y1] = bow.map((v) => Math.round(v * res));
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = y * w + x;
      if (src[i * 4] > src[i * 4 + 1] * 1.25) labels[i] = TORSO;
    }
  return labels;
}

// The edge of an armhole is not a sleeve: a few pixels on an arm stay with what the arm hangs on.
const ARM_SCRAPS = 2600; // master px
function withoutArmScraps(map: Uint8Array, src: Uint8ClampedArray, res: number): Uint8Array {
  const count = RIG_PARTS.map(() => 0);
  for (let i = 0; i < map.length; i++) if (src[i * 4 + 3]) count[map[i]]++;
  const to = RIG_PARTS.map((_, k) => k);
  RIG_PARTS.forEach((p, k) => {
    if (!/Arm[LR]$/.test(p.id) || !count[k] || count[k] >= ARM_SCRAPS * res * res) return;
    to[k] = to[RIG_PARTS.findIndex((q) => q.id === p.parent)];
  });
  return to.every((t, k) => t === k) ? map : map.map((k) => to[k]);
}

// Cuts the texture `key` into rig parts. Head layers (face, hair, hats) go whole to the head.
export function cutLayer(
  scene: Phaser.Scene,
  key: string,
  layer: string,
  res: number,
): Map<RigPart, RigPiece> {
  const out = new Map<RigPart, RigPiece>();
  const tag = (part: RigPart) => `${key}@${part}@${res}`;
  const known = RIG_PARTS.filter((p) => scene.textures.exists(tag(p.id)));
  if (known.length || scene.textures.exists(`${key}@none@${res}`)) {
    for (const p of known) {
      const f = scene.textures.get(tag(p.id)).get();
      const { x, y } = f.customData as { x: number; y: number };
      out.set(p.id, { key: tag(p.id), x, y });
    }
    return out;
  }
  const w = Math.round(1024 * res);
  const h = Math.round(1536 * res);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  drawLayer(ctx, scene, key, w, h);
  const src = ctx.getImageData(0, 0, w, h).data;
  const base = rigLayerRule(layer, key);
  const headOnly = HEAD_LAYERS.has(layer) || !!base.onHead;
  const rule = headOnly ? base : measuredRule(base, src, w, res);
  const { labels: map, caps, bleed, fade } = partMaps(res, rule);
  const bowed = rule.redBow ? withBow(map, src, w, res, rule.redBow) : map;
  const cloth = layer === 'tops' || layer === 'onepiece';
  const labels = cloth ? withoutArmScraps(bowed, src, res) : bowed;
  // A cap pixel needs a visible source; a source taken from the parent must lie at least INSET
  // pixels inside the layer, so the parent's outline never rides along and pokes out.
  const inset = Math.max(1, Math.round(INSET * res));
  // Pixels moved to the body above (a bow, a scrap) are not spread back to the arm.
  const moved = (i: number) => labels[i] !== map[i] && /Arm[LR]$/.test(RIG_PARTS[map[i]].id);
  const capOk = (k: number, j: number) => {
    if (!src[j * 4 + 3] || moved(j)) return false;
    if (labels[j] === k || SIDES.has(RIG_PARTS[k].id)) return true;
    const x = j % w;
    const y = (j - x) / w;
    // The leg of shorts goes along whole, hem and all.
    const legs = layer === 'bottoms' || layer === 'undersuit';
    if (legs && RIG_PARTS[k].capFill && y > RIG_PARTS[k].joint[1] * res) return true;
    if (x < inset || y < inset || x >= w - inset || y >= h - inset) return false;
    return (
      src[(j - inset) * 4 + 3] > 200 &&
      src[(j + inset) * 4 + 3] > 200 &&
      src[(j - inset * w) * 4 + 3] > 200 &&
      src[(j + inset * w) * 4 + 3] > 200
    );
  };
  // A bleed pixel is used when it and the part's own neighbour are both solid.
  const solid = (i: number, j: number) =>
    !moved(i) && !moved(j) && src[i * 4 + 3] > 0 && src[j * 4 + 3] >= 160;
  const partOf = (i: number) => (headOnly ? HEAD : labels[i]);
  // Bounding box of each part's visible pixels, caps included.
  const box = RIG_PARTS.map(() => [w, h, -1, -1]);
  const grow = (k: number, i: number) => {
    const x = i % w;
    const y = (i - x) / w;
    const bb = box[k];
    if (x < bb[0]) bb[0] = x;
    if (y < bb[1]) bb[1] = y;
    if (x > bb[2]) bb[2] = x;
    if (y > bb[3]) bb[3] = y;
  };
  for (let i = 0; i < w * h; i++) if (src[i * 4 + 3]) grow(partOf(i), i);
  if (!headOnly) {
    caps.forEach((pairs, k) => {
      for (let n = 0; n < pairs.length; n += 2) if (capOk(k, pairs[n + 1])) grow(k, pairs[n]);
    });
    bleed.forEach((pairs, k) => {
      for (let n = 0; n < pairs.length; n += 2)
        if (solid(pairs[n], pairs[n + 1])) grow(k, pairs[n]);
    });
  }
  RIG_PARTS.forEach((p, k) => {
    const [x0, y0, x1, y1] = box[k];
    if (x1 < 0) return;
    const bw = x1 - x0 + 1;
    const bh = y1 - y0 + 1;
    const tex = scene.textures.createCanvas(tag(p.id), bw, bh);
    if (!tex) return;
    const img = tex.context.createImageData(bw, bh);
    const copy = (to: number, from: number) => {
      const o = ((((to / w) | 0) - y0) * bw + (to % w) - x0) * 4;
      for (let c = 0; c < 4; c++) img.data[o + c] = src[from * 4 + c];
    };
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        if (partOf(i) !== k || !src[i * 4 + 3]) continue;
        copy(i, i);
        if (!headOnly && fade[i] < 255) {
          const o = ((y - y0) * bw + x - x0) * 4 + 3;
          img.data[o] = (img.data[o] * fade[i]) / 255;
        }
      }
    }
    if (!headOnly) {
      const edge = bleed[k];
      for (let n = 0; n < edge.length; n += 2) {
        if (solid(edge[n], edge[n + 1])) copy(edge[n], edge[n]);
      }
      const pairs = caps[k];
      for (let n = 0; n < pairs.length; n += 2) {
        if (capOk(k, pairs[n + 1])) copy(pairs[n], pairs[n + 1]);
      }
    }
    if (layer === 'body' && /^(thigh|upperArm)/.test(p.id)) skinOnly(img.data);
    // On her face small marks belong there: freckles, hearts, stars.
    if (!rule.thin && !SIDES.has(p.id) && layer !== 'facepaint') dropIslands(img.data, bw, bh, res);
    tex.context.putImageData(img, 0, 0);
    tex.refresh();
    const piece = { key: tag(p.id), x: x0 / res, y: y0 / res };
    tex.get().customData = { x: piece.x, y: piece.y };
    out.set(p.id, piece);
  });
  // Marks a texture with no visible pixels as cut, so it is not read again.
  if (!out.size) scene.textures.createCanvas(`${key}@none@${res}`, 1, 1);
  return out;
}

// The white that is always on her body (scripts/art/undersuit.py) stays there: what of it lies on her
// arm or leg has the colour of her skin, or it showed beside her leotard when they move.
const SKIN = [253, 208, 181];
function skinOnly(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const light = Math.max(data[i], data[i + 1], data[i + 2]);
    if (data[i + 2] < light * 0.73) continue;
    for (let c = 0; c < 3; c++) data[i + c] = (light * SKIN[c]) / SKIN[0];
  }
}

// One worn layer for the rig: texture key, its wardrobe layer, tint and alpha.
export interface RigLayer {
  key: string;
  layer: string;
  tint?: number;
  alpha?: number;
  // Turns with the head but lies over the body and clothes (long hair over the shoulders).
  front?: boolean;
  // Goes behind her, hair and all (the brim of a sun hat).
  back?: boolean;
}

// The built rig: a container in master pixels with one container per part at its joint.
export interface Rig {
  root: Phaser.GameObjects.Container;
  joints: Record<RigPart, Phaser.GameObjects.Container>;
  // hair_back turns with the head but is drawn behind the body.
  headBack: Phaser.GameObjects.Container;
  // Head layers drawn over the body and clothes (RigLayer.front).
  headFront: Phaser.GameObjects.Container;
  // Hair beside the neck once more, over the arms (turns with the head); shown on the side of a
  // lifted arm.
  tails: Phaser.GameObjects.Container[];
  // How far each arm is lifted (degrees): which tails and armpit wedges show.
  setLift: (left: number, right: number, legL: number, legR: number) => void;
  // Crops the extended open fingers at the palm and shows wrapped fists on the bar line; while
  // gripping, the arms are turned each frame to reach them (overrides the pose's arm joints).
  setGripHands: (gripping: boolean) => void;
  // Widens the skirt towards its hem (0 = as drawn), so spread legs stay under it.
  flareSkirt: (amount: number) => void;
  // Turns every bone as her skeleton has it (data/skeleton.ts). The angles are returned, as the joints
  // have them: from one part to the next. `floor` 1: she stands on it with flat feet, 0: in the air.
  showFigure: (f: Figure, b: Body, floor?: number) => Record<string, number>;
  // Hair that hangs from a tie is turned this much there (0 = as drawn, less than 0 = away from her).
  swingHair: (angle: number) => void;
  // Where a point of her (master pixels from the joint of its part) is drawn now, in that part.
  pointOn: (part: RigPart, x: number, y: number) => [number, number];
  skirtLength: number; // from the waist to the longest hem, master px
}

// A layer with its cut pieces (cutLayer), ready for buildRig.
export interface RigCut {
  l: RigLayer;
  pieces: Map<RigPart, RigPiece>;
}

// Master Y where the palm ends and open straight fingers begin on lowerArmL/R (wrist is 774).
const HAND_PALM_Y = 812;
// Palm centres in master pixels when the arms are raised `angle` degrees, `hold` where along the bar
// the fists sit (the arms pass beside her head), and the
// bar point between them that bars moves turn around (GRIP_Y in GymnastView).
const GRIP_HANDS = [
  { centre: [434, 58], hold: -92, upper: 'upperArmL', lower: 'lowerArmL', angle: 160 },
  { centre: [590, 58], hold: 92, upper: 'upperArmR', lower: 'lowerArmR', angle: -160 },
] as const;
const GRIP_PIVOT = [512, 58] as const;

// A leg that points at us or away, in master pixels down from the joint of the part. What is this close to the knee comes nearer and stays round, and only what is above it gets short.
const KNEE_BALL = 60;
const ANKLE = 320; // from the knee
const THIGH_CUTS = [0, 60, 120, 180, 236];
const SHIN_CUTS = [0, 46, 80, 120, 170, 230, ANKLE];
const FOOT_CUTS = [326, 332, 338, 344, 350, 356, 362, 368];
const FOOT_LAP = 16; // the foot goes so far up under the shin, so no gap shows when it turns
const NEARER = 0.13; // so much bigger the far end of a bone is that points at us
const SHADOW = [0.84, 0.67, 0.63]; // what is left of red, green and blue in full shadow

// Her body leans over her thighs: the shadow comes in from here down to the joints of her legs (master
// Y), on her body as on her thighs so that no edge shows, and goes out towards the knee.
const HIP_SHADE_Y = 690;
const HIP_Y = 770;
// What hangs over her hips instead of lying on them stays in the light.
const LOOSE = /^(tops|outerwear|acc_)/;

// The colour of `tint` in shadow (0 = none, 1 = full).
function inShadow(tint: number, amount: number): number {
  const c = Phaser.Display.Color.IntegerToColor(tint);
  const [r, g, b] = SHADOW.map((s) => 1 - amount * (1 - s));
  return Phaser.Display.Color.GetColor(c.red * r, c.green * g, c.blue * b);
}

// Hair that hangs at one side, from a tie here (master pixels from the joint of her head).
const SWINGS = /^hair_(ponytail|braid_side)/;
const TIE = [30, -270];
const TAIL = 98; // ... and how far to the side of it the tail hangs

interface Shaded {
  img: Phaser.GameObjects.Image;
  tint: number;
  shade: boolean;
}

// A piece of a leg across it, from `top` to `bottom`.
interface LegStrip extends Shaded {
  x: number;
  y: number; // of the whole picture
  top: number;
  bottom: number;
}

// The same grip in a mitten of this colour: one round shape with a thumb, no fingers.
function buildGripMitten(scene: Phaser.Scene, tint: number): Phaser.GameObjects.Graphics {
  const shade = (k: number) => {
    const c = Phaser.Display.Color.IntegerToColor(tint);
    return Phaser.Display.Color.GetColor(c.red * k, c.green * k, c.blue * k);
  };
  const g = scene.add.graphics();
  g.fillStyle(shade(0.78), 1).fillRoundedRect(-36, -44, 72, 90, 28);
  g.fillStyle(shade(0.92), 1).fillRoundedRect(-33, -41, 66, 78, 26);
  g.lineStyle(3, shade(0.72), 0.8);
  for (const x of [-16, 0, 16]) g.lineBetween(x, -30, x, 26);
  g.lineStyle(3, shade(0.55), 0.9).strokeRoundedRect(-36, -44, 72, 90, 28);
  return g.setVisible(false);
}

// Draws one soft-shaded wrapped-finger grip around (0, 0), curling snugly around the bar rail.
function buildGripHand(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  // Soft knuckle shadow tucked behind the curled fingers (matches master.png peach skin tones).
  g.fillStyle(0xdc8c6c, 1);
  g.fillRoundedRect(-32, -42, 64, 86, 22);
  // Four individual curled fingers wrapping over the front face of the bar.
  for (let f = 0; f < 4; f++) {
    const fx = -26 + f * 13.5;
    const fy = -36 + (f === 0 || f === 3 ? 4 : 0);
    const fh = f === 0 || f === 3 ? 70 : 76;
    g.fillStyle(0xf8bfa0, 1);
    g.fillRoundedRect(fx, fy, 12.5, fh, 6);
    // Warm knuckle highlight near the top curve of the bar.
    g.fillStyle(0xffd7be, 0.75);
    g.fillRoundedRect(fx + 2, fy + 6, 8.5, 22, 4);
    // Soft finger-crease outline separating each finger.
    g.lineStyle(2.5, 0xb86c4e, 0.85);
    g.strokeRoundedRect(fx, fy, 12.5, fh, 6);
  }
  // Outer contour around the gripping fist so it reads cleanly against both bar and backdrop.
  g.lineStyle(3, 0xa85d42, 0.9);
  g.strokeRoundedRect(-28, -38, 56, 78, 16);
  g.setVisible(false);
  return g;
}

// Below her neck, hair farther out than this from the middle line, and above this row, hangs beside
// her and not behind her back.
const TAIL_X = 80;
const TAIL_Y = 470;
// Down to there it follows her neck and shoulders, as [height, distance from the middle line].
const NECKLINE = [
  [NECK_CUT_Y, 36],
  [390, 42],
  [398, 56],
  [406, 76],
  [410, TAIL_X],
];

// Lifted shoulders: how much narrower she is across them, how far up they go (master px), and
// where on the body that begins and ends.
const SHOULDER_IN = 0.16;
const SHOULDER_UP = 7;
const CHEST_STRIP = 8; // height of the strips the chest is drawn in, master px
const smooth = Phaser.Math.SmoothStep;
const shoulderAt = (y: number) => smooth(y, 376, 432) * (1 - smooth(y, 480, 620));

const SKIRT_STRIPS = 64;
const rad = Phaser.Math.DegToRad;

// Rotates (x, y) by `deg` degrees (clockwise on screen, like a container angle).
function turn(deg: number, x: number, y: number): [number, number] {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return [x * c - y * s, x * s + y * c];
}

// A top or a dress as it is worn under a jacket (`<key>@vest`): without sleeves, so a puffy or flared
// one does not stick out behind the jacket's shoulders, and no wider than the jacket down to its hem.
export function vestTexture(
  scene: Phaser.Scene,
  key: string,
  layer: string,
  jacket: string,
): string {
  const vest = `${key}@vest-${jacket}`;
  if (scene.textures.exists(vest)) return vest;
  const { realWidth: width, realHeight: height } = scene.textures.get(key).get();
  const whole = Object.assign(document.createElement('canvas'), { width, height });
  const ctx = whole.getContext('2d');
  if (!ctx) return key;
  const { w, h, labels } = rigLabelMap(0.25, rigLayerRule(layer, key));
  const arms = new Set(RIG_PARTS.flatMap((p, i) => (/Arm[LR]$/.test(p.id) ? [i] : [])));
  drawLayer(ctx, scene, key, width, height);
  const cell = width / w;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // The shoulder's own edge belongs to the body, but a puff or a frill there does not.
      const my = y * cell;
      const from = my < 460 ? 52 : 84;
      const outside = Math.abs((x + 0.5) * cell - 512) > from && my > 376 && my < 640;
      if (arms.has(labels[y * w + x]) || outside) ctx.clearRect(x * cell, y * cell, cell, cell);
    }
  const over = document.createElement('canvas');
  over.width = w;
  over.height = h;
  const look = over.getContext('2d', { willReadFrequently: true });
  if (look) {
    drawLayer(look, scene, jacket, w, h);
    const { data } = look.getImageData(0, 0, w, h);
    look.clearRect(0, 0, w, h);
    look.drawImage(whole, 0, 0, w, h);
    const own = look.getImageData(0, 0, w, h).data;
    const covers = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 200;
    // From the middle outwards, so its sleeves do not count.
    const span = (y: number) => {
      let left = w / 2;
      let right = w / 2;
      while (left > 0 && covers(left - 1, y)) left--;
      while (right < w - 1 && covers(right + 1, y)) right++;
      return { left, right };
    };
    // How wide the top itself is, edge to edge (it has no sleeves left).
    const width = (y: number) => {
      const row = own.subarray(y * w * 4, (y + 1) * w * 4).filter((_, i) => i % 4 === 3);
      return row.findLastIndex((a) => a > 200) - row.findIndex((a) => a > 200);
    };
    // A skirt is wide on purpose, and a long top comes out little by little towards the hem.
    let hem = h - 1;
    while (hem > 0 && !covers(w / 2, hem)) hem--;
    // A top about as wide as the jacket stays inside it down to the jacket's lowest corner (the hem
    // is higher at the sides than in the middle); a flared one comes out softly on the way down.
    const edge = span(Math.max(2, hem - Math.round(20 / cell)));
    const widest = Math.max(...[-20, 0, 12, 24].map((d) => width(hem + Math.round(d / cell))));
    const flared = (widest - edge.right + edge.left) * cell > 20;
    let corner = hem;
    const full = edge.right - edge.left;
    while (corner > 1 && span(corner).right - span(corner).left < full * 0.97) corner--;
    const [wide, slope, end] =
      layer === 'onepiece'
        ? [40, 1.2, Math.round(SKIRT_CUT_Y / cell)]
        : flared
          ? [40, 0.35, hem]
          : [6, 0.35, corner];
    const from = layer === 'onepiece' ? hem : end;
    // A frill at the neck stays inside the collar.
    for (let y = Math.round(360 / cell); y < h * 0.3; y++) {
      const row = data.subarray(y * w * 4, (y + 1) * w * 4).filter((_, i) => i % 4 === 3);
      const left = row.findIndex((a) => a > 200);
      if (left < 0) continue;
      ctx.clearRect(0, y * cell, left * cell, cell);
      const right = row.findLastIndex((a) => a > 200) + 1;
      ctx.clearRect(right * cell, y * cell, (w - right) * cell, cell);
    }
    for (let y = Math.round(h * 0.3); y < end; y++) {
      if (!covers(w / 2, y)) continue; // the neckline
      let { left, right } = span(y);
      const more = Math.max(0, wide - (from - y) * slope * cell) / cell;
      left = Math.max(0, left - more);
      right = Math.min(w, right + 1 + more);
      ctx.clearRect(0, y * cell, left * cell, cell);
      ctx.clearRect(right * cell, y * cell, (w - right) * cell, cell);
    }
    // A bow on the waist hangs down over the skirt, which stays whole for when she tucks.
    const bow = rigLayerRule(layer, key).redBow;
    if (bow)
      for (let y = end; y < Math.min(hem, bow[3] / cell); y++) {
        const { left, right } = span(y);
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          // Red, or its dark outline.
          const part = own[i + 3] > 0 && (own[i] > own[i + 1] * 1.25 || own[i + 1] < 120);
          if (part && (x < left || x > right)) ctx.clearRect(x * cell, y * cell, cell, cell);
        }
      }
  }
  const at = layerPlace(scene, key);
  const made = layerLike(scene, vest, key, (c) => c.drawImage(whole, -at.x, -at.y));
  return made ? vest : key;
}

// The layer at about the size it is shown. Shrunk to a third by the graphics card alone, only some
// of its pixels are looked at and thin arms and lines get jagged. Let go together with the layer.
// Large figures keep the whole one: Garderob zooms in on them.
export function smallTexture(scene: Phaser.Scene, key: string, scale: number): string {
  const size = scale <= 0.25 ? 0.25 : scale <= 0.33 ? 0.5 : 1;
  const small = `${key}@${size}`;
  if (size === 1 || scene.textures.exists(small)) return size === 1 ? key : small;
  let from = scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  // Half at a time, so every pixel counts.
  for (let at = 0.5; at > size; at /= 2) {
    const [w, h] = [Math.round(from.width / 2), Math.round(from.height / 2)];
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = canvas.getContext('2d');
    if (!ctx) return key;
    ctx.drawImage(from, 0, 0, w, h);
    from = canvas;
  }
  const made = layerLike(scene, small, key, (c, w, h) => c.drawImage(from, 0, 0, w, h), size);
  return made ? small : key;
}

export function buildRig(scene: Phaser.Scene, cut: RigCut[], res: number): Rig {
  const root = scene.add.container(0, 0);
  const joints = {} as Record<RigPart, Phaser.GameObjects.Container>;
  const byId = new Map(RIG_PARTS.map((p) => [p.id, p]));
  for (const p of RIG_PARTS) {
    const parent = p.parent ? byId.get(p.parent) : undefined;
    const c = scene.add.container(
      p.joint[0] - (parent?.joint[0] ?? 0),
      p.joint[1] - (parent?.joint[1] ?? 0),
    );
    joints[p.id] = c;
  }
  const torso = joints.torso;
  const headJoint = byId.get('head')!.joint;
  const torsoJoint = byId.get('torso')!.joint;
  const headBack = scene.add.container(headJoint[0] - torsoJoint[0], headJoint[1] - torsoJoint[1]);
  const headFront = scene.add.container(headBack.x, headBack.y);
  // A ponytail or pigtail hangs behind her, but in front of an arm that is lifted beside it.
  const tails = ([-1, 1] as const).map((side) => ({
    side,
    c: scene.add.container(headBack.x, headBack.y).setVisible(false),
  }));
  root.add(torso);
  torso.add(headBack);
  // Paper-doll order: a part's children go behind it (their joint caps hide under the parent),
  // except front parts (the head), which go on top.
  for (const p of RIG_PARTS) {
    for (const child of RIG_PARTS) {
      if (child.parent === p.id && !child.front) joints[p.id].add(joints[child.id]);
    }
  }
  // The top half of a dress and what is worn over a skirt (a jacket, a bag) lie over it.
  const overSkirt = scene.add.container(0, 0);
  const firstSkirt = cut.findIndex((c) => c.pieces.has('skirt'));
  const strips: { img: Phaser.GameObjects.Image; x: number; t: number }[] = [];
  let skirtLength = 0;
  // A jacket's sleeves cover her own upper arms and a leotard's; under them only slivers would show.
  // A wide short sleeve covers them down to its hem.
  const sleeve = Math.max(
    0,
    ...cut.map(({ l }) =>
      l.layer === 'outerwear' ? SLEEVE_ALL : (rigLayerRule(l.layer, l.key).coversArm ?? 0),
    ),
  );
  // The pictures of an arm lie in a frame that is pressed together along the bone, when it points at us.
  const armFrames = new Map<RigPart, { outer: Phaser.GameObjects.Container; imgs: Shaded[] }>();
  const armFrame = (id: RigPart) => {
    let frame = armFrames.get(id);
    if (!frame) {
      const [ax, ay, bx, by] = byId.get(id)!.bone;
      const rest = (Math.atan2(ax - bx, by - ay) * 180) / Math.PI;
      const inner = scene.add.container(0, 0).setAngle(-rest);
      const outer = scene.add.container(0, 0, inner).setAngle(rest);
      joints[id].add(outer);
      frame = { outer, imgs: [] };
      armFrames.set(id, frame);
    }
    return frame;
  };
  const legs = (['L', 'R'] as const).map((side) => ({
    thigh: joints[`thigh${side}`],
    shin: joints[`shin${side}`],
    knee: byId.get(`shin${side}`)!.joint[1] - byId.get(`thigh${side}`)!.joint[1],
    bent: false,
    whole: [] as Phaser.GameObjects.Image[],
    thighs: [] as LegStrip[],
    shins: [] as LegStrip[],
    foot: scene.add.container(0, ANKLE),
    feet: [] as LegStrip[],
  }));
  for (const leg of legs) leg.shin.add(leg.foot);
  // The legs also in strips, shown instead of the whole piece while her knees are bent towards us.
  const addLeg = (id: RigPart, l: RigLayer, whole: Phaser.GameObjects.Image) => {
    const leg = legs[id.endsWith('L') ? 0 : 1];
    const thigh = id.startsWith('thigh');
    leg.whole.push(whole);
    const { width, height } = whole.frame;
    const end = whole.y + height / res;
    const edges = [whole.y, ...(thigh ? THIGH_CUTS : [...SHIN_CUTS, ...FOOT_CUTS]), end].filter(
      (e, i, all) => i === 0 || i === all.length - 1 || (e > whole.y && e < end),
    );
    for (let i = 1; i < edges.length; i++) {
      const foot = !thigh && edges[i - 1] >= ANKLE;
      const lap = foot && edges[i - 1] === ANKLE ? FOOT_LAP : 0;
      const [from, to] = [Math.max(whole.y, edges[i - 1] - lap), edges[i]].map((e) =>
        Math.round((e - whole.y) * res),
      );
      if (to <= from) continue;
      const img = scene.add
        .image(whole.x, whole.y, whole.texture.key)
        .setOrigin(0)
        .setCrop(0, from, width, Math.min(to - from + 1, height - from))
        .setVisible(false);
      if (l.alpha !== undefined) img.setAlpha(l.alpha);
      (thigh ? leg.thighs : foot ? leg.feet : leg.shins).push({
        img,
        tint: l.tint ?? 0xffffff,
        shade: !LOOSE.test(l.layer),
        x: whole.x,
        y: whole.y,
        top: whole.y + from / res,
        bottom: whole.y + to / res,
      });
      (foot ? leg.foot : whole.parentContainer).add(img);
    }
  };
  // A ponytail or a plait at one side: it hangs on the other side of her when she has turned, and swings.
  const swinging: { img: Phaser.GameObjects.Image; x: number; y: number }[] = [];
  const addSwinging = (key: string, img: Phaser.GameObjects.Image) => {
    if (SWINGS.test(key)) swinging.push({ img, x: img.x, y: img.y });
  };
  let over = 1; // 1 = to the right, as drawn, -1 = to the left
  let swing = 0;
  const hangHair = () => {
    // On its way to the other side it slides behind her head, and is never so narrow as a spike.
    const wide = Math.sign(over || 1) * Math.max(0.55, Math.abs(over));
    const slide = TAIL * (over - wide);
    for (const { img, x, y } of swinging) {
      const [hx, hy] = turn(swing * wide, (x - TIE[0]) * wide, y - TIE[1]);
      img
        .setPosition(TIE[0] * wide + slide + hx, TIE[1] + hy)
        .setAngle(swing * wide)
        .setScale(wide / res, 1 / res);
    }
  };
  const swingHair = (angle: number) => {
    swing = angle;
    hangHair();
  };
  const gripCrops: Array<{ img: Phaser.GameObjects.Image; w: number; cropH: number }> = [];
  // The chest in strips, a left and a right half each, so either shoulder can go in; the rest whole.
  const trunk: {
    img: Phaser.GameObjects.Image;
    x: number;
    y: number;
    side: number; // 0 = the left half of her, 1 = the right, -1 = both
    k: number; // how much of her shoulder
    tint: number;
    ys?: number[]; // at the top of her legs: from here to here (master Y), for their shadow
    edge?: true; // at the side of her hip, not as far as the middle
  }[] = [];
  const addChest = (
    to: Phaser.GameObjects.Container,
    l: RigLayer,
    piece: RigPiece,
    joint: readonly [number, number],
    under?: Phaser.GameObjects.Container, // for what a dress keeps below its waist, behind the skirt
  ) => {
    const { width, height } = scene.textures.get(piece.key).get();
    const mid = Phaser.Math.Clamp(Math.round((512 - piece.x) * res), 0, width);
    const x = piece.x - joint[0];
    const y0 = piece.y - joint[1];
    const tint = l.tint ?? 0xffffff;
    const cut = (
      left: number,
      top: number,
      w: number,
      h: number,
      side = -1,
      k = 0,
      ys?: number[],
    ) => {
      const img = scene.add
        .image(x, y0, piece.key)
        .setOrigin(0)
        .setScale(1 / res)
        .setCrop(left, top, w, h);
      if (l.tint !== undefined) wornTint(img, l.tint);
      if (l.alpha !== undefined) img.setAlpha(l.alpha);
      (under && piece.y + top / res > SKIRT_CUT_Y ? under : to).add(img);
      trunk.push({ img, x, y: y0, side, k, tint, ys });
    };
    const step = Math.max(1, Math.round(CHEST_STRIP * res));
    let top = 0;
    const low = [HIP_SHADE_Y, HIP_Y].map((at) => Math.round((at - piece.y) * res));
    const shaded = !LOOSE.test(l.layer);
    while (top < height) {
      if (shaded && top >= low[0]) {
        const end = top < low[1] ? Math.min(low[1], height) : height;
        const ys = [top, end].map((v) => piece.y + v / res);
        const tall = Math.min(end - top + 1, height - top);
        for (const [side, left, w] of [
          [0, 0, mid],
          [1, mid, width - mid],
        ])
          if (w > 0) cut(left, top, w, tall, side, 0, ys);
        top = end;
        continue;
      }
      const y = piece.y + (top + step / 2) / res;
      const k = shoulderAt(y);
      let h = step;
      if (!k) {
        // Above or below the shoulders: all of it in one.
        const waist = (SKIRT_CUT_Y - piece.y) * res;
        while (top + h < height && !shoulderAt(piece.y + (top + h + step / 2) / res)) {
          if (under && top < waist && top + h >= waist) break;
          h += step;
        }
        if (shaded && top < low[0]) h = Math.min(h, low[0] - top);
        cut(0, top, width, Math.min(h + 1, height - top));
      } else {
        const tall = Math.min(h + 1, height - top);
        if (mid > 0) cut(0, top, mid, tall, 0, k);
        if (mid < width) cut(mid, top, width - mid, tall, 1, k);
      }
      top += h;
    }
  };
  for (const p of RIG_PARTS) {
    const c = joints[p.id];
    for (const [i, { l, pieces }] of cut.entries()) {
      const piece = pieces.get(p.id);
      if (!piece) continue;
      const hidden = sleeve && /^(body|onepiece)$/.test(l.layer) && /^upperArm/.test(p.id);
      if (hidden && sleeve === SLEEVE_ALL) continue;
      if (p.id === 'skirt') {
        // In strips across, each a little wider than the one above when the skirt flares.
        const frame = scene.textures.get(piece.key).get();
        const x = piece.x - p.joint[0];
        const y = piece.y - p.joint[1];
        const length = y + frame.height / res;
        skirtLength = Math.max(skirtLength, length);
        const h = Math.ceil(frame.height / SKIRT_STRIPS);
        for (let top = 0; top < frame.height; top += h) {
          const strip = scene.add
            .image(x, y, piece.key)
            .setOrigin(0)
            .setScale(1 / res)
            .setCrop(0, top, frame.width, Math.min(h + 1, frame.height - top));
          if (l.tint !== undefined) wornTint(strip, l.tint);
          if (l.alpha !== undefined) strip.setAlpha(l.alpha);
          c.add(strip);
          strips.push({
            img: strip,
            x,
            t: Phaser.Math.Clamp((y + (top + h / 2) / res) / length, 0, 1),
          });
        }
        continue;
      }
      if (p.id === 'torso' && l.layer !== 'hair_back' && !l.front) {
        const over = firstSkirt >= 0 && i >= firstSkirt;
        addChest(over ? overSkirt : c, l, piece, p.joint, i === firstSkirt ? c : undefined);
        continue;
      }
      const img = scene.add
        .image(piece.x - p.joint[0], piece.y - p.joint[1], piece.key)
        .setOrigin(0)
        .setScale(1 / res);
      if (l.tint !== undefined) wornTint(img, l.tint);
      if (l.alpha !== undefined) img.setAlpha(l.alpha);
      if (hidden) {
        const top = Math.max(0, Math.min(img.height, (sleeve - piece.y) * res));
        img.setCrop(0, top, img.width, img.height - top);
      }
      const front = l.front || rigLayerRule(l.layer, l.key).onHead;
      const behind = l.back && p.id === 'head';
      if (behind)
        // The brim of a sun hat: behind her head, in front of an arm that is lifted beside it.
        for (const { side, c: tail } of tails) {
          const half = Phaser.Math.Clamp((512 - piece.x) * res, 0, img.width);
          const copy = scene.add
            .image(img.x, img.y, piece.key)
            .setOrigin(0)
            .setScale(1 / res)
            .setCrop(side < 0 ? 0 : half, 0, side < 0 ? half : img.width - half, img.height);
          if (l.tint !== undefined) wornTint(copy, l.tint);
          tail.add(copy);
          addSwinging(l.key, copy);
        }
      if (l.layer === 'hair_back')
        for (const { side, c: tail } of tails) {
          // Above her shoulders all of it: her head and neck are drawn over it.
          const bands = [[0, (NECK_CUT_Y - piece.y) * res, 0]];
          for (let y = NECK_CUT_Y; y < TAIL_Y;) {
            const n = NECKLINE.findIndex(([at]) => at > y);
            const [y0, x0] = NECKLINE[n - 1] ?? [];
            const [y1, x1] = NECKLINE[n] ?? [];
            const next = n < 0 ? TAIL_Y : y + 4;
            const out = n < 0 ? TAIL_X : x0 + ((y + 4 - y0) / (y1 - y0)) * (x1 - x0);
            bands.push([(y - piece.y) * res, (next - piece.y) * res, out]);
            y = next;
          }
          for (const [from, to, out] of bands) {
            const top = Math.max(0, from);
            const bottom = Math.min(img.height, to);
            const left = Math.max(0, side < 0 ? 0 : (512 + out - piece.x) * res);
            const right = Math.min(img.width, side < 0 ? (512 - out - piece.x) * res : img.width);
            if (right <= left || bottom <= top) continue;
            const copy = scene.add
              .image(img.x, img.y, piece.key)
              .setOrigin(0)
              .setScale(1 / res)
              .setCrop(left, top, right - left, bottom - top);
            if (l.tint !== undefined) wornTint(copy, l.tint);
            tail.add(copy);
            addSwinging(l.key, copy);
          }
        }
      if (l.layer === 'hair_back') addSwinging(l.key, img);
      (l.layer === 'hair_back' || behind ? headBack : front ? headFront : c).add(img);
      if (/Arm[LR]$/.test(p.id) && !front) {
        const frame = armFrame(p.id);
        (frame.outer.list[0] as Phaser.GameObjects.Container).add(img);
        frame.imgs.push({ img, tint: l.tint ?? 0xffffff, shade: true });
      }
      if (/^(thigh|shin)/.test(p.id)) addLeg(p.id, l, img);
      if (/^(hip|side)/.test(p.id)) {
        const ys = LOOSE.test(l.layer) ? undefined : [piece.y, piece.y + img.height / res];
        const side = p.id.endsWith('L') ? 0 : 1;
        const tint = l.tint ?? 0xffffff;
        trunk.push({ img, x: img.x, y: img.y, side, k: 0, tint, ys, edge: true });
      }
      if (p.id === 'lowerArmL' || p.id === 'lowerArmR') {
        const frame = scene.textures.get(piece.key).get();
        const cropH = Math.max(
          1,
          Math.min(frame.height, Math.round((HAND_PALM_Y - piece.y) * res)),
        );
        gripCrops.push({ img, w: frame.width, cropH });
      }
    }
  }
  // Behind her head and in front of the arms.
  for (const { c } of tails) torso.addAt(c, torso.getIndex(joints.head));
  for (const p of RIG_PARTS) if (p.front && p.parent) joints[p.parent].add(joints[p.id]);
  torso.addAt(overSkirt, torso.getIndex(joints.skirt) + 1);
  torso.add(headFront);
  const part = (v: number) => Phaser.Math.Clamp(v, 0, 1);
  const at = (id: RigPart) => {
    const { joint, parent } = byId.get(id)!;
    const from = parent ? byId.get(parent)!.joint : [0, 0];
    return [joint[0] - from[0], joint[1] - from[1]];
  };
  let skirtWide = 1;
  const flareSkirt = (amount: number) => {
    for (const { img, x, t } of strips) {
      const k = (1 + amount * Math.pow(t, 0.7)) * skirtWide;
      img.setX(x * k).setScale(k / res, 1 / res);
    }
  };
  const hipShade = (k: number, y: number) =>
    0.5 * k * part((y - HIP_SHADE_Y) / (HIP_Y - HIP_SHADE_Y));
  const turned = (angle: number) => ((((angle + 180) % 360) + 360) % 360) - 180;
  const arms = (['L', 'R'] as const).map((side) => ({
    upper: joints[`upperArm${side}`],
    lower: joints[`lowerArm${side}`],
    elbow: at(`lowerArm${side}`),
  }));
  // How a leg is drawn now: where a point this far down a part goes.
  const ways = new Map<RigPart, (x: number, y: number) => [number, number]>();

  const showFigure = (f: Figure, b: Body, floor = 0): Record<string, number> => {
    const { wide, short: tall } = f.trunk;
    const angles: Record<string, number> = { torso: f.trunk.angle, head: f.head - f.trunk.angle };
    const sideways = Math.abs(f.near);
    // An arm out to the side takes its shoulder with it, up and in towards the neck.
    const lift = [b.raiseL * Math.sin(b.planeL / 57.3), b.raiseR * Math.sin(b.planeR / 57.3)].map(
      (a) => Phaser.Math.SmoothStep(a, 60, 140) * (1 - sideways),
    );
    const shade = (k: number) => [b.hipL, b.hipR].map((hip) => k * part(hip / 90));
    const [hipL, hipR] = shade(1 - 0.15 * sideways);
    for (const { img, x, y, side, k, tint, ys, edge } of trunk) {
      const sx = wide * (side < 0 ? 1 : 1 - SHOULDER_IN * k * lift[side]);
      img.setPosition(x * sx, y * tall).setScale(sx / res, tall / res);
      if (!ys) continue;
      const away = 0.3 * Math.max(0, f.near * (side ? 1 : -1));
      const own = side ? hipR : hipL;
      const inner = edge ? own : (hipL + hipR) / 2;
      const [l, r] = side ? [inner, own] : [own, inner];
      const dark = (amount: number, yy: number, outer: boolean) => {
        const hip = part((yy - HIP_SHADE_Y) / (HIP_Y - HIP_SHADE_Y));
        return inShadow(tint, part(away * (edge ? 1 : outer ? hip : 0) + hipShade(amount, yy)));
      };
      img.setTint(
        dark(l, ys[0], !side),
        dark(r, ys[0], !!side),
        dark(l, ys[1], !side),
        dark(r, ys[1], !!side),
      );
    }
    skirtWide = wide;
    ways.set('torso', (x, y) => [x * wide, y * tall]);
    for (const id of ['sideL', 'sideR', 'hipL', 'hipR', 'skirt'] as const)
      joints[id].setPosition(at(id)[0] * wide, at(id)[1] * tall);
    for (const c of [joints.head, headBack, headFront, ...tails.map((t) => t.c)])
      c.setPosition(0, at('head')[1] * tall);

    // The foot she stands on is the lower one; both when they are about as low.
    const low = (['L', 'R'] as const).map((side) =>
      [f.bones[`thigh${side}`], f.bones[`shin${side}`]].reduce(
        (sum, { short, angle }) => sum + short * Math.cos(angle / 57.3),
        0,
      ),
    );
    const stands = low.map((y) => 1 - part((Math.max(...low) - y - 0.12) / 0.2));
    for (const [i, side] of (['L', 'R'] as const).entries()) {
      const near = f.near * (i ? -1 : 1);
      const far = 0.3 * Math.max(0, -near);
      // The leg.
      const leg = legs[i];
      const [thighBone, shinBone] = [f.bones[`thigh${side}`], f.bones[`shin${side}`]];
      const [hip, knee] = i ? [b.hipR, b.kneeR] : [b.hipL, b.kneeL];
      const [hx, hy] = at(`thigh${side}`);
      leg.thigh.setPosition(hx * f.across, hy * tall + near * 9);
      angles[`thigh${side}`] = turned(thighBone.angle - f.trunk.angle);
      angles[`shin${side}`] = turned(shinBone.angle - thighBone.angle);
      const bent =
        Math.abs(thighBone.short - 1) > 0.002 ||
        Math.abs(shinBone.short - 1) > 0.002 ||
        sideways > 0.002 ||
        hip > 0.5;
      const ball = leg.knee - KNEE_BALL;
      const big = 1 + NEARER * thighBone.depth;
      const bigger = big + NEARER * shinBone.depth;
      const above = Math.max(0.04, (leg.knee * thighBone.short - KNEE_BALL * big) / ball);
      const thigh = (y: number) =>
        y <= 0 ? y : y < ball ? y * above : ball * above + (y - ball) * big;
      const below = Math.max(0.12, shinBone.short);
      const shin = (y: number) => (y <= 0 ? y : y - (1 - below) * Math.min(y, ANKLE));
      // The foot is flat on the floor under a leg that leans.
      const flat = floor * stands[i] * Phaser.Math.Clamp(-0.85 * turned(shinBone.angle), -38, 38);
      const toes = 0.75 * f.faces; // seen from the side they point where she faces
      leg.foot.setPosition(0, shin(ANKLE)).setAngle(flat);
      ways.set(`thigh${side}`, (x, y) => [x, thigh(y)]);
      ways.set(`shin${side}`, (x, y) => {
        if (y <= ANKLE) return [x, shin(y)];
        const [fx, fy] = turn(flat, x + toes * (y - ANKLE), y - ANKLE);
        return [fx, fy + shin(ANKLE)];
      });
      leg.shin.setPosition(at(`shin${side}`)[0], thigh(leg.knee));
      if (bent || leg.bent) {
        if (bent !== leg.bent) for (const img of leg.whole) img.setVisible(!bent);
        leg.bent = bent;
        const put = (
          all: LegStrip[],
          to: (y: number) => number,
          size: (y: number) => number,
          dark: (y: number) => number,
          bone: number, // how it lies on the screen: what is under it is in shadow
          along: (y: number) => number = () => 0,
        ) => {
          const under = 0.3 * Math.sin(bone / 57.3);
          for (const s of all) {
            const [from, end] = [to(s.top), to(s.bottom)];
            const k = (end - from) / (s.bottom - s.top);
            const w = size((s.top + s.bottom) / 2);
            s.img
              .setVisible(bent)
              .setPosition(s.x * w + along((s.top + s.bottom) / 2), from - (s.top - s.y) * k)
              .setScale(w / res, k / res);
            const tint = (y: number, more: number) =>
              inShadow(s.tint, s.shade ? part(dark(y) + Math.max(0, more)) : 0);
            s.img.setTint(
              tint(s.top, -under),
              tint(s.top, under),
              tint(s.bottom, -under),
              tint(s.bottom, under),
            );
          }
        };
        const hipDark = i ? hipR : hipL;
        const kneeDark = 0.34 * part(knee / 100);
        const [lit, lower] = [0.4 * thighBone.dark, 0.25 * shinBone.dark];
        // Below her body it is in a little shadow, and the knee is in the light.
        put(
          leg.thighs,
          thigh,
          (y) => 1 + (big - 1) * part(y / ball),
          (y) =>
            far * part(0.25 + y / 100) +
            lit * part(y / ball) +
            0.14 * part(knee / 100) * part((y - ball) / KNEE_BALL) +
            hipShade(hipDark, y + HIP_Y) * (1 - 0.85 * part((y - 60) / (ball - 60))),
          thighBone.angle,
        );
        put(
          leg.shins,
          shin,
          (y) => big + (bigger - big) * part(y / ANKLE),
          (y) => far + lower + kneeDark * (1 - part((y - 20) / 110)),
          shinBone.angle,
        );
        put(
          leg.feet,
          (y) => y - ANKLE,
          () => bigger,
          () => far + lower,
          shinBone.angle,
          (y) => toes * Math.max(0, y - ANKLE),
        );
      }
      // The arm.
      const [upperBone, lowerBone] = [f.bones[`upperArm${side}`], f.bones[`lowerArm${side}`]];
      const rest = i ? -ARM_REST : ARM_REST;
      angles[`upperArm${side}`] = turned(upperBone.angle - f.trunk.angle - rest);
      angles[`lowerArm${side}`] = turned(lowerBone.angle - upperBone.angle);
      const arm = arms[i];
      const [sx, sy] = at(`upperArm${side}`);
      const k = shoulderAt(byId.get(`upperArm${side}`)!.joint[1]);
      arm.upper.setPosition(
        sx * (1 - SHOULDER_IN * k * lift[i]) * f.across,
        sy * tall - SHOULDER_UP * lift[i] + near * 10,
      );
      const upperShort = Math.max(0.25, upperBone.short);
      arm.lower.setPosition(arm.elbow[0] * upperShort, arm.elbow[1] * upperShort);
      const elbow = i ? b.elbowR : b.elbowL;
      for (const [id, one, short, crease] of [
        [`upperArm${side}`, upperBone, upperShort, 0],
        [`lowerArm${side}`, lowerBone, Math.max(0.35, lowerBone.short), 0.3 * part(elbow / 110)],
      ] as const) {
        const frame = armFrames.get(id);
        if (!frame) continue;
        frame.outer.setScale(1 + 0.1 * one.depth, short);
        const dark = far + 0.45 * one.dark;
        const under = 0.22 * Math.sin(one.angle / 57.3);
        for (const { img, tint } of frame.imgs) {
          const at = (v: number, more: number) => inShadow(tint, part(v + Math.max(0, more)));
          img.setTint(
            at(dark + crease, -under),
            at(dark + crease, under),
            at(dark, -under),
            at(dark, under),
          );
        }
      }
    }
    for (const p of RIG_PARTS) if (p.id in angles) joints[p.id].setAngle(angles[p.id]);
    for (const c of [headBack, headFront, ...tails.map((t) => t.c)]) c.setAngle(angles.head);
    const side = 1 - 2 * Phaser.Math.SmoothStep(f.faces, 0.15, 0.7);
    if (side !== over) {
      over = side;
      hangHair();
    }
    layer(f, b);
    return angles;
  };
  // What is nearer lies over what is behind it: her arm on this side of her, or one she holds out to us,
  // over her body, and her nearer leg over the other.
  const lowestLeg = () =>
    torso.getIndex(legs[0].thigh) < torso.getIndex(legs[1].thigh) ? legs[0].thigh : legs[1].thigh;
  const placed = ['', ''];
  let first = '';
  const layer = (f: Figure, b: Body) => {
    for (const [i, side] of (['L', 'R'] as const).entries()) {
      const arm = arms[i];
      const near = f.near * (i ? -1 : 1);
      const [upper, lower] = [f.bones[`upperArm${side}`], f.bones[`lowerArm${side}`]];
      // Not an arm she holds up: her face is in front of that.
      const up = [upper, lower].some((b) => Math.abs(turned(b.angle - f.trunk.angle)) > 112);
      const before = !up && (near > 0.5 || (near > -0.5 && upper.depth > 0.5));
      // Only her forearm: her hands on her knees. The upper arm stays behind, so the shoulder keeps its
      // edge.
      const reaches =
        !before && !up && near > -0.3 && lower.depth > 0.35 && (i ? b.planeR : b.planeL) < 70;
      const place = before ? 'all' : reaches ? 'forearm' : near > 0.5 ? 'up' : '';
      if (place !== placed[i]) {
        placed[i] = place;
        if (arm.lower.parentContainer !== arm.upper) arm.upper.addAt(arm.lower, 0);
        if (before) torso.moveAbove(arm.upper, overSkirt);
        else if (near > 0.5) torso.moveBelow(arm.upper, joints.head);
        else torso.moveBelow(arm.upper, lowestLeg());
        if (reaches) torso.addAt(arm.lower, torso.getIndex(overSkirt) + 1);
      }
      if (reaches) {
        const { x, y } = arm.lower;
        const [ex, ey] = turn(arm.upper.angle, x, y);
        arm.lower
          .setPosition(arm.upper.x + ex, arm.upper.y + ey)
          .setAngle(arm.upper.angle + arm.lower.angle);
      }
    }
    const nearL = f.near * 2 + f.bones.thighL.depth - f.bones.thighR.depth;
    const top = nearL > 0.05 ? 'L' : 'R';
    if (top !== first) {
      first = top;
      const [under, over] = top === 'L' ? [legs[1], legs[0]] : [legs[0], legs[1]];
      if (torso.getIndex(under.thigh) > torso.getIndex(over.thigh))
        torso.moveAbove(over.thigh, under.thigh);
    }
  };
  const pointOn = (id: RigPart, x: number, y: number): [number, number] => {
    return ways.get(id)?.(x, y) ?? [x, y];
  };

  // Grip: the fists stay on the bar line (horizontal in the scene through the grip pivot) however
  // the body turns around it. Each fist slides along the bar to where its hand would be seen from
  // the front, stays level, and its arm reaches it (the elbow bends for a shorter reach, the arm
  // stretches a little for a longer one). Updated after every frame's tweens, before drawing.
  const mitten = cut.find(({ l }) => rigLayerRule(l.layer, l.key).mitten)?.l;
  const grips = GRIP_HANDS.map((h) => {
    const upper = joints[h.upper];
    const lower = joints[h.lower];
    const shoulder = byId.get(h.upper)!.joint;
    const elbow = byId.get(h.lower)!.joint;
    // Fist centre in the unturned upper arm's frame, the elbow there, and the forearm vector.
    const v0 = turn(-h.angle, h.centre[0] - shoulder[0], h.centre[1] - shoulder[1]);
    const e: [number, number] = [elbow[0] - shoulder[0], elbow[1] - shoulder[1]];
    const u: [number, number] = [v0[0] - e[0], v0[1] - e[1]];
    const fist = (
      mitten ? buildGripMitten(scene, mitten.tint ?? 0xffffff) : buildGripHand(scene)
    ).setPosition(GRIP_PIVOT[0] + h.hold, h.centre[1]);
    root.add(fist);
    return { ...h, upper, lower, v0, e, u, fist };
  });
  const rootM = new Phaser.GameObjects.Components.TransformMatrix();
  const torsoM = new Phaser.GameObjects.Components.TransformMatrix();
  const tmp = new Phaser.GameObjects.Components.TransformMatrix();
  const pt = new Phaser.Math.Vector2();

  const reach = (g: (typeof grips)[number], tx: number, ty: number) => {
    // Target relative to the shoulder, in the torso's frame.
    const dx = tx - g.upper.x;
    const dy = ty - g.upper.y;
    const d = Math.hypot(dx, dy);
    const full = Math.hypot(g.v0[0], g.v0[1]);
    let bend = 0;
    let k = 1;
    let hand: [number, number];
    if (d >= full) {
      // Longer reach: stretch the straight arm along its length (scaleY, like a pose `_len`).
      k = Math.sqrt(Math.max(d * d - g.v0[0] * g.v0[0], 1)) / Math.abs(g.v0[1]);
      hand = [g.v0[0], g.v0[1] * k];
    } else {
      // Shorter reach: bend the elbow, outwards (away from the body's middle line).
      const le = Math.hypot(g.e[0], g.e[1]);
      const lu = Math.hypot(g.u[0], g.u[1]);
      // The forearm's turn from the upper arm's line: now, and wanted for distance d.
      const now = Math.atan2(g.e[0] * g.u[1] - g.e[1] * g.u[0], g.e[0] * g.u[0] + g.e[1] * g.u[1]);
      const want = Math.acos(Phaser.Math.Clamp((d * d - le * le - lu * lu) / (2 * le * lu), -1, 1));
      let best = -Infinity;
      for (const sgn of [1, -1]) {
        const b = ((sgn * want - now) * 180) / Math.PI;
        const f = turn(b, g.u[0], g.u[1]);
        const h: [number, number] = [g.e[0] + f[0], g.e[1] + f[1]];
        const a = Math.atan2(dy, dx) - Math.atan2(h[1], h[0]);
        const elbowAt = turn((a * 180) / Math.PI, g.e[0], g.e[1]);
        const out = Math.abs(g.upper.x + elbowAt[0]);
        if (out > best) {
          best = out;
          bend = b;
        }
      }
      const f = turn(bend, g.u[0], g.u[1]);
      hand = [g.e[0] + f[0], g.e[1] + f[1]];
    }
    const a = Math.atan2(dy, dx) - Math.atan2(hand[1], hand[0]);
    g.upper.setAngle((a * 180) / Math.PI).setScale(1, k);
    g.lower.setAngle(bend);
  };

  let grippingNow = false;
  const updateGrip = () => {
    if (!grippingNow || !root.visible) return;
    root.getWorldTransformMatrix(rootM, tmp);
    joints.torso.getWorldTransformMatrix(torsoM, tmp);
    // The bar goes in through the grip pivot, up to the right in the picture (highBar).
    rootM.transformPoint(GRIP_PIVOT[0], GRIP_PIVOT[1], pt);
    const [barX, barY] = [pt.x, pt.y];
    const size = Math.hypot(rootM.a, rootM.b);
    // Keep each fist level: undo the root's turn (mirrored when the gymnast is flipped).
    const turned = Math.atan2(-rootM.c, rootM.d);
    const flipped = rootM.a * rootM.d - rootM.b * rootM.c < 0;
    for (const g of grips) {
      const [wx, wy] = [barX + g.hold * size, barY - g.hold * size * BAR_SLOPE];
      const along = -Math.atan(BAR_SLOPE);
      rootM.applyInverse(wx, wy, pt);
      g.fist.setPosition(pt.x, pt.y).setRotation(flipped ? turned - along : along - turned);
      torsoM.applyInverse(wx, wy, pt);
      reach(g, pt.x, pt.y);
    }
  };
  scene.events.on(Phaser.Scenes.Events.POST_UPDATE, updateGrip);
  root.once(Phaser.GameObjects.Events.DESTROY, () =>
    scene.events.off(Phaser.Scenes.Events.POST_UPDATE, updateGrip),
  );

  const setGripHands = (gripping: boolean) => {
    if (gripping === grippingNow) return;
    grippingNow = gripping;
    for (const g of grips) g.fist.setVisible(gripping);
    for (const g of gripCrops) {
      if (gripping) g.img.setCrop(0, 0, g.w, g.cropH);
      else g.img.setCrop();
    }
    if (gripping) updateGrip();
  };

  const setLift = (left: number, right: number, legL: number, legR: number) => {
    tails.forEach(({ side, c }) => c.setVisible((side < 0 ? left : right) > 50));
    // On the way up they go in under her body, so nothing jumps.
    for (const [side, lift] of [
      [joints.sideL, left],
      [joints.sideR, right],
    ] as const)
      side.setScale(Phaser.Math.Clamp((36 - lift) / 20, 0.01, 1), 1).setVisible(lift < 36);
    for (const [hip, out] of [
      [joints.hipL, legL],
      [joints.hipR, legR],
    ] as const)
      hip.setScale(Phaser.Math.Clamp((24 - out) / 18, 0.01, 1), 1).setVisible(out < 24);
  };

  return {
    root,
    joints,
    tails: tails.map((t) => t.c),
    setLift,
    headBack,
    headFront,
    setGripHands,
    flareSkirt,
    showFigure,
    pointOn,
    swingHair,
    skirtLength,
  };
}
