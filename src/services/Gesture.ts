// Pattern matcher for the finger-pattern minigames. The player's stroke is compared with a
// shape template (data/gestureShapes.ts): both are resampled, moved to their centre and scaled
// to the same size, then the average point distance gives an accuracy 0..1. Not rotation
// invariant (a V is not a caret), but drawing direction and, for closed shapes, the start point
// do not matter.
import { SHAPES, shapeById, type Pt } from '../data/gestureShapes';

const N = 48;

function pathLength(pts: Pt[]): number {
  let len = 0;
  for (let i = 1; i < pts.length; i++)
    len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return len;
}

// Resamples to n evenly spaced points along the path.
function resample(pts: Pt[], n = N): Pt[] {
  const step = pathLength(pts) / (n - 1);
  const out: Pt[] = [pts[0]];
  let acc = 0;
  const src = pts.slice();
  for (let i = 1; i < src.length; i++) {
    const d = Math.hypot(src[i].x - src[i - 1].x, src[i].y - src[i - 1].y);
    if (acc + d >= step && d > 0) {
      const t = (step - acc) / d;
      const q = {
        x: src[i - 1].x + t * (src[i].x - src[i - 1].x),
        y: src[i - 1].y + t * (src[i].y - src[i - 1].y),
      };
      out.push(q);
      src.splice(i, 0, q);
      acc = 0;
    } else acc += d;
  }
  while (out.length < n) out.push(pts[pts.length - 1]);
  return out.slice(0, n);
}

// Centre at the origin, scale the larger side to 1 (aspect kept, so a flat circle is penalised).
function normalize(pts: Pt[]): Pt[] {
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const w = Math.max(...xs) - Math.min(...xs);
  const h = Math.max(...ys) - Math.min(...ys);
  const s = Math.max(w, h, 1e-6);
  const cx = xs.reduce((a, b) => a + b, 0) / pts.length;
  const cy = ys.reduce((a, b) => a + b, 0) / pts.length;
  return pts.map((p) => ({ x: (p.x - cx) / s, y: (p.y - cy) / s }));
}

function avgDistance(a: Pt[], b: Pt[]): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.hypot(a[i].x - b[i].x, a[i].y - b[i].y);
  return d / a.length;
}

// Light smoothing so finger jitter does not inflate the path length.
function smooth(pts: Pt[]): Pt[] {
  if (pts.length < 5) return pts;
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    const a = pts[i - 1];
    const b = pts[i + 1];
    return { x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4 };
  });
}

function rotateStart(pts: Pt[], offset: number): Pt[] {
  const body = pts.slice(0, -1); // closed templates repeat the first point at the end
  const r = [...body.slice(offset), ...body.slice(0, offset)];
  return [...r, r[0]];
}

// All her lines so far, 0..1. Where the picture counts, no line is thought between two of hers.
export function linesAccuracy(lines: Pt[][], shapeId: string): number {
  const last = lines[lines.length - 1] ?? [];
  const alone = Math.max(accuracy(last, shapeId), lookAccuracy([last], shapeId));
  const all = shapeById(shapeId).looks
    ? lookAccuracy(lines, shapeId)
    : accuracy(lines.reduce(joinStrokes, []), shapeId);
  return Math.max(alone, all);
}

// Two lines as one, joined where their ends are nearest: a heart in two halves, a triangle side by
// side.
function joinStrokes(a: Pt[], b: Pt[]): Pt[] {
  if (!a.length || !b.length) return a.length ? a : b;
  const [ra, rb] = [a.slice().reverse(), b.slice().reverse()];
  const ways = [
    [a, b],
    [a, rb],
    [ra, b],
    [ra, rb],
  ];
  const gap = ([p, q]: Pt[][]) =>
    Math.hypot(p[p.length - 1].x - q[0].x, p[p.length - 1].y - q[0].y);
  const [first, second] = ways.reduce((best, w) => (gap(w) < gap(best) ? w : best));
  return [...first, ...second];
}

// Accuracy 0..1: 1 = traced the template, about 0.5 = clearly the shape but sloppy, 0 = another
// shape or a scribble.
export function accuracy(raw: Pt[], shapeId: string): number {
  if (raw.length < 6 || pathLength(raw) < 80) return 0;
  // 0.04 is a careful trace on a phone, 0.30 is a different shape.
  return Math.max(0, Math.min(1, 1 - (matchDistance(raw, shapeId) - 0.04) / 0.26));
}

// How many times a line round the middle goes far out and in again: 5 for the edge of a star.
function spikes(ring: Pt[]): number {
  const far = ring.map((p) => Math.hypot(p.x, p.y));
  const mean = far.reduce((a, b) => a + b, 0) / far.length;
  const spread = Math.sqrt(far.reduce((s, d) => s + (d - mean) ** 2, 0) / far.length);
  if (spread < mean * 0.12) return 0; // nearly round, or a pentagon
  let count = 0;
  let out: boolean | undefined;
  // Once round, and on until where it began.
  for (const d of [...far, ...far]) {
    if (d > mean * 1.05 && out !== true) {
      if (out === false) count++;
      out = true;
    } else if (d < mean * 0.95) out = false;
  }
  return Math.round(count / 2);
}

// Smallest average point distance between the stroke and the template (0 = identical).
export function matchDistance(raw: Pt[], shapeId: string): number {
  const shape = shapeById(shapeId);
  const stroke = normalize(resample(smooth(smooth(raw))));
  const reversed = stroke.slice().reverse();
  let best = Infinity;
  if (shape.closed) {
    // The player may start anywhere on a closed shape: try every start point.
    const also = spikes(stroke) === shape.spikes ? (shape.also ?? []) : [];
    for (const line of [shape.points, ...also]) {
      const ring = resample(line, N + 1);
      for (let off = 0; off < N; off++) {
        const t = normalize(resample(rotateStart(ring, off)));
        best = Math.min(best, avgDistance(stroke, t), avgDistance(reversed, t));
      }
    }
  } else {
    // As much line as in `also`: a straight line is not a narrow S, nor a V a zigzag.
    const also = (shape.also ?? []).filter(
      (line) => pathLength(stroke) > 0.75 * pathLength(normalize(resample(line))),
    );
    for (const line of [shape.points, ...also]) {
      const t = normalize(resample(line));
      best = Math.min(best, avgDistance(stroke, t), avgDistance(reversed, t));
    }
  }
  return best;
}

// The lines as a cloud of evenly spaced points, the middle at the origin. `like`: made as wide and
// high as this one (a wide house is a house too), but never stretched more than STRETCH.
const STRETCH = 5;
function cloud(lines: Pt[][], like?: { w: number; h: number }): Pt[] {
  const total = lines.reduce((sum, l) => sum + pathLength(l), 0);
  const pts = lines.flatMap((l) =>
    resample(l, Math.max(2, Math.round((96 * pathLength(l)) / total))),
  );
  const [xs, ys] = [pts.map((p) => p.x), pts.map((p) => p.y)];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [w, h] = [Math.max(x1 - x0, 1e-6), Math.max(y1 - y0, 1e-6)];
  const long = Math.max(w, h);
  let [sx, sy] = [1 / long, 1 / long];
  if (like) {
    const by = Math.min(STRETCH, Math.max(1 / STRETCH, like.w / like.h / (w / h)));
    if (w * by > h) [sx, sy] = [1 / w, 1 / (w * by)];
    else [sx, sy] = [by / h, 1 / h];
  }
  return pts.map((p) => ({ x: (p.x - (x0 + x1) / 2) * sx, y: (p.y - (y0 + y1) / 2) * sy }));
}

const sizeOf = (lines: Pt[][]) => {
  const [xs, ys] = [lines.flat().map((p) => p.x), lines.flat().map((p) => p.y)];
  return {
    w: Math.max(...xs) - Math.min(...xs) || 1e-6,
    h: Math.max(...ys) - Math.min(...ys) || 1e-6,
  };
};

// How far apart two pictures are: from every point to the nearest in the other, both ways.
function inkDistance(a: Pt[], b: Pt[]): number {
  const far = (from: Pt[], to: Pt[]) =>
    from.reduce((sum, p) => sum + Math.min(...to.map((q) => Math.hypot(p.x - q.x, p.y - q.y))), 0) /
    from.length;
  return (far(a, b) + far(b, a)) / 2;
}

// Nothing of the picture is missing: near almost every point of it there is a line of hers.
const NEAR = 0.16;
function covers(lines: Pt[][], look: Pt[][]): boolean {
  const drawn = cloud(lines, sizeOf(look));
  const want = cloud(look);
  const there = want.filter((q) => drawn.some((p) => Math.hypot(p.x - q.x, p.y - q.y) < NEAR));
  return there.length >= want.length * 0.92;
}

// Accuracy by how the lines look together, for shapes that children draw in several ways (`looks`).
// Counts only when they do not look more like another shape: a box is not a house.
export function lookAccuracy(lines: Pt[][], shapeId: string): number {
  const { looks, unlike = [] } = shapeById(shapeId);
  const length = (of: Pt[][]) => of.reduce((sum, l) => sum + pathLength(l), 0);
  if (!looks || length(lines) < 80) return 0;
  const to = (look: Pt[][]) => inkDistance(cloud(lines, sizeOf(look)), cloud(look));
  // As much line as in the picture: a scribble covers any shape.
  const ink = (of: Pt[][]) => length(of) / Math.max(sizeOf(of).w, sizeOf(of).h);
  const [least, most] = [Math.min(...looks.map(ink)) * 0.6, Math.max(...looks.map(ink)) * 1.6];
  if (ink(lines) < least || ink(lines) > most) return 0;
  const best = Math.min(...looks.filter((look) => covers(lines, look)).map(to));
  const others = [...SHAPES.filter((s) => s.id !== shapeId).map((s) => [s.points]), ...unlike].map(
    to,
  );
  if (Math.min(...others) < best) return 0;
  return Math.max(0, Math.min(1, 1 - (best - INK_GOOD) / INK_ROOM));
}
const INK_GOOD = 0.02;
const INK_ROOM = 0.1;

// Stars 0..3 from accuracy; harder moves need more accuracy for full marks.
export function stars(acc: number, difficulty: 1 | 2 | 3): number {
  const need = { 1: [0.25, 0.45, 0.65], 2: [0.3, 0.5, 0.72], 3: [0.35, 0.58, 0.78] }[difficulty];
  return acc >= need[2] ? 3 : acc >= need[1] ? 2 : acc >= need[0] ? 1 : 0;
}
