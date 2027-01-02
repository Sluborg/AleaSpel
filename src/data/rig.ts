// Cut-out rig (movement plan, stage 2): the gymnast is split into eleven parts that turn at their
// joints (including a one-piece skirt part hanging from the waist/hips for dresses and skirts).
// Every layer (body, clothes, accessories) is split with a cached part map at runtime, so a sleeve
// moves with its arm while wide skirts and jacket hems stay with the torso/hips.
// All coordinates are master pixels (1024x1536 canvas).
//
//   joint   the point the part turns around (its parent keeps still there)
//   parent  the part it hangs from ('' = the root, which never turns on its own)
//   bone    a line through the part; a pixel belongs to the part whose bone is nearest, after
//           subtracting the part's radius (thick parts claim more)
//   radius  half the thickness of the part
//   cap     radius of the round end at the joint (ui/rig.ts), so no gap shows when it bends; keep it
//           inside the limb's width
//   front   drawn in front of its parent; other parts tuck behind their parent, which hides the cap
// Each part draws every layer in layer order.
export type RigPart =
  | 'torso'
  | 'skirt'
  | 'thighL'
  | 'shinL'
  | 'thighR'
  | 'shinR'
  | 'upperArmL'
  | 'lowerArmL'
  | 'upperArmR'
  | 'lowerArmR'
  | 'sideL'
  | 'sideR'
  | 'hipL'
  | 'hipR'
  | 'head';

export interface RigPartDef {
  id: RigPart;
  parent: RigPart | '';
  joint: [number, number];
  bone: [number, number, number, number];
  radius: number;
  cap: number;
  front?: boolean;
  // Radius of the parent's round end around this joint (the parent keeps the pixels within it),
  // so a bent knee or elbow shows a round joint instead of a cut corner.
  round?: number;
  // The part also takes the pixels behind its joint (the shoulder ball rides with the arm).
  behindJoint?: boolean;
  // The cap also carries the parent's pixels on the near side of the joint (the crotch of a
  // leotard rides with the thigh), so spreading the legs shows fabric instead of a gap.
  capFill?: boolean;
  // Pixels the part may not take: right of xMax / left of xMin (an arm never takes the torso side).
  xMax?: number;
  xMin?: number;
}

// Waist line where a dress splits into bodice (torso) and one-piece skirt (skirt).
export const SKIRT_CUT_Y = 620;

// L/R are as seen on screen (left = the gymnast's right hand, like the anchors).
export const RIG_PARTS: RigPartDef[] = [
  { id: 'torso', parent: '', joint: [512, 600], bone: [512, 400, 512, 700], radius: 94, cap: 0 },
  {
    id: 'skirt',
    parent: 'torso',
    joint: [512, SKIRT_CUT_Y],
    bone: [512, SKIRT_CUT_Y, 512, 1100],
    radius: 140,
    cap: 0,
    front: true,
  },
  {
    id: 'thighL',
    parent: 'torso',
    joint: [452, 770],
    bone: [452, 770, 447, 1065],
    radius: 55,
    cap: 66,
    capFill: true,
    round: 42,
  },
  {
    id: 'shinL',
    parent: 'thighL',
    joint: [447, 1065],
    bone: [447, 1065, 443, 1400],
    radius: 45,
    cap: 34,
    round: 46,
  },
  {
    id: 'thighR',
    parent: 'torso',
    joint: [572, 770],
    bone: [572, 770, 575, 1061],
    radius: 55,
    cap: 66,
    capFill: true,
    round: 42,
  },
  {
    id: 'shinR',
    parent: 'thighR',
    joint: [575, 1061],
    bone: [575, 1061, 581, 1400],
    radius: 45,
    cap: 34,
    round: 46,
  },
  {
    id: 'upperArmL',
    parent: 'torso',
    joint: [428, 446],
    bone: [428, 446, 362, 605],
    radius: 38,
    cap: 24,
    behindJoint: true,
    xMax: 424,
  },
  {
    id: 'lowerArmL',
    parent: 'upperArmL',
    joint: [362, 605],
    bone: [362, 605, 288, 890],
    radius: 32,
    cap: 20,
    xMax: 424,
    round: 26,
  },
  {
    id: 'upperArmR',
    parent: 'torso',
    joint: [596, 446],
    bone: [596, 446, 662, 605],
    radius: 38,
    cap: 24,
    behindJoint: true,
    xMin: 600,
  },
  {
    id: 'lowerArmR',
    parent: 'upperArmR',
    joint: [662, 605],
    bone: [662, 605, 735, 890],
    radius: 32,
    cap: 20,
    xMin: 600,
    round: 26,
  },
  // The wedge of cloth or skin in each armpit: whole when her arm hangs, and gone when it is lifted.
  // On the arm it stuck out as a spike, on the body as a flap. It is cut out of the upper arm
  // (`armpit`), never by its bone.
  {
    id: 'sideL',
    parent: 'torso',
    joint: [424, 600], // the edge of her body,
    bone: [512, 600, 512, 601],
    radius: 0,
    cap: 0,
  },
  {
    id: 'sideR',
    parent: 'torso',
    joint: [600, 600],
    bone: [512, 600, 512, 601],
    radius: 0,
    cap: 0,
  },
  // The same at the side of each hip: gone when the leg goes out, where it was a corner over the thigh.
  {
    id: 'hipL',
    parent: 'torso',
    joint: [396, 770],
    bone: [396, 770, 396, 771],
    radius: 0,
    cap: 0,
  },
  {
    id: 'hipR',
    parent: 'torso',
    joint: [628, 770],
    bone: [628, 770, 628, 771],
    radius: 0,
    cap: 0,
  },
  {
    id: 'head',
    parent: 'torso',
    joint: [512, 372],
    bone: [512, 130, 512, 372],
    radius: 0,
    cap: 34,
  },
];

// Everything above this line belongs to the head (a clean cut across the neck).
export const NECK_CUT_Y = 374;
// Where a wide jacket's armhole seam is widest (RigLayerRule.armhole).
const SHOULDER_Y = 470;

// Layers that move with the head as a whole (face, hair, hats). hair_back is drawn behind the body
// but still turns with the head.
export const HEAD_LAYERS = new Set([
  'hair_back',
  'eyes',
  'brows',
  'mouth',
  'eyeshadow',
  'blush',
  'lips',
  'facepaint',
  'acc_face',
  'acc_head',
  'hair_front',
]);

// Data-driven cut rules per item id or wardrobe layer. Adding a new dress_* or skirt_* item
// needs no code change; leotards, trousers and base body keep the default split.
type Crease = readonly (readonly [number, number])[];

export interface RigLayerRule {
  id: string;
  skip: readonly RigPart[];
  // Pixels at or below this master Y go to `skirt` instead of torso/legs (forearm sleeves still
  // stay on lowerArmL/R when sleeveClamp is set).
  skirtCutY?: number;
  // Keeps lowerArmL/R inside the tight elbow-to-wrist sleeve corridor so wide skirts and jacket
  // hems below the waist never get grabbed by the hands.
  sleeveClamp?: boolean;
  // The whole item has sleeves: everything outside the sleeve line below the chest is sleeve, so a
  // puffy cuff never leaves its edge behind on the body.
  sleeves?: boolean;
  // For a wide jacket: where its armhole seam runs, as the distance from the middle line at y = 460
  // and at y = 540, so its side and a print by the seam stay on the body when she lifts her arm.
  armhole?: readonly [number, number];
  // Wide cloth has its crease in the armpit farther out than her own (CREASE).
  armpit?: Crease;
  // The tip of a wide shoulder, this far from the middle line and out, goes in with that wedge.
  tip?: number;
  // The sleeve covers her upper arm, which is not drawn: only slivers of it would show.
  coversArm?: number;
  // How much of the shoulder (radius, master px) the sleeve carries along behind the body, so there is
  // a round shoulder when the arm lifts.
  shoulder?: number;
  // Long legs: the round end at the hip is as wide as the thigh, so no loose bits hang beside it. On
  // shorts it stays small, so most of the cloth goes with the thigh.
  hipRound?: number;
  // Round end at the elbow and knee (master px): as wide as the cloth, so a bent joint has no
  // corners. Measured on each item when it is cut (ui/rig.ts); default: the part's own `round`.
  elbowRound?: number;
  kneeRound?: number;
  openTop?: true; // ends at her knee: nothing of it goes on up under the thigh
  // A red bow at the waist (left, top, right, bottom): stays whole on the body, however close the
  // sleeve is and wherever the skirt swings.
  redBow?: readonly [number, number, number, number];
  // Covers her hand: on the bar her fist is drawn in its colour.
  mitten?: boolean;
  // Turns with the head as one piece.
  onHead?: boolean;
  // A thin chain falls into small bits; they are not scraps to clean away.
  thin?: boolean;
  // Clothes keep a hard cut edge; a faded one would show the body as a thin pale line.
  hardEdge?: boolean;
}

export function jointRound(rule: RigLayerRule, part: RigPart): number | undefined {
  if (part === 'lowerArmL' || part === 'lowerArmR') return rule.elbowRound;
  if (part === 'thighL' || part === 'thighR') return rule.hipRound;
  if (part === 'shinL' || part === 'shinR') return rule.kneeRound;
  return undefined;
}

export const SIDES = new Set<RigPart>(['sideL', 'sideR', 'hipL', 'hipR']);
const ARMS: RigPart[] = ['upperArmL', 'lowerArmL', 'upperArmR', 'lowerArmR'];
const LEGS: RigPart[] = ['thighL', 'shinL', 'thighR', 'shinR'];

const RULE_DEFAULT: RigLayerRule = { id: 'default', skip: ['skirt'] };
const RULE_NO_ARMS: RigLayerRule = { id: 'noArms', skip: ['skirt', ...ARMS], hardEdge: true };
// A leotard ends above the legs: cut with them, its lower tip hung from the thighs in a straddle.
const RULE_LEOTARD: RigLayerRule = { id: 'leotard', skip: ['skirt', ...LEGS], hardEdge: true };
const RULE_TOP: RigLayerRule = {
  id: 'top',
  skip: ['skirt', ...LEGS],
  sleeveClamp: true,
  sleeves: true,
  hardEdge: true,
};
const RULE_DRESS: RigLayerRule = {
  id: 'dress',
  skip: LEGS,
  skirtCutY: SKIRT_CUT_Y,
  sleeveClamp: true,
  hardEdge: true,
};
const RULE_SKIRT: RigLayerRule = { id: 'skirt', skip: [...ARMS, ...LEGS], skirtCutY: 0 };

// Hangs on the body: a bag by her hip must not follow the arm in front of it.
const RULE_ON_BODY: RigLayerRule = { id: 'onBody', skip: ['skirt', ...ARMS, ...LEGS] };

// A scarf lies round the neck, over any collar: all of it turns with the head.
const RULE_SCARF: RigLayerRule = { id: 'scarf', skip: [], onHead: true };
const RULE_NECK: RigLayerRule = { ...RULE_ON_BODY, id: 'neck', thin: true };

export const SLEEVE_ALL = 9999;

export const ITEM_RIG_RULES: { match: RegExp; rule: RigLayerRule }[] = [
  {
    match: /^jacket_frost/,
    rule: {
      ...RULE_TOP,
      id: 'topFrost',
      tip: 90,
      coversArm: SLEEVE_ALL,
      // Along its armhole seam.
      armpit: [
        [447, 119],
        [470, 112],
        [490, 107],
        [510, 104],
        [540, 101],
        [604, 102],
      ],
    },
  },
  {
    match: /^top_jul/,
    rule: {
      ...RULE_TOP,
      id: 'topKnit',
      tip: 90,
      coversArm: SLEEVE_ALL,
      armpit: [
        [470, 107],
        [490, 101],
        [510, 99],
        [540, 95],
        [565, 93],
      ],
    },
  },
  {
    match: /^top_sailor/,
    rule: {
      ...RULE_TOP,
      id: 'topSailor',
      tip: 90,
      coversArm: 548, // the hem, and a little of the inside
      armpit: [
        [470, 108],
        [500, 106],
        [520, 104],
        [540, 101],
        [565, 97],
      ],
    },
  },
  {
    match: /^jacket_cloud/,
    rule: {
      ...RULE_TOP,
      id: 'topCloud',
      armpit: [
        [470, 99],
        [490, 104],
        [510, 104],
        [540, 101],
        [565, 96],
      ],
    },
  },
  {
    match: /^jacket_varsity/,
    rule: {
      ...RULE_TOP,
      id: 'topVarsity',
      tip: 90,
      armpit: [
        [470, 107],
        [490, 102],
        [510, 99],
        [565, 99],
      ],
    },
  },
  { match: /^scarf_/, rule: RULE_SCARF },
  { match: /^mittens_/, rule: { ...RULE_DEFAULT, id: 'mitten', mitten: true } },
  // Cut just like the body, which it covers everywhere.
  { match: /^under_/, rule: { ...RULE_DEFAULT, id: 'under', hardEdge: true } },
  { match: /^pants_/, rule: { ...RULE_NO_ARMS, id: 'pants', hipRound: 58 } },
  // They begin right at the knee, so there is nothing to measure: wider than what is under them.
  {
    match: /^socks_legwarmers/,
    rule: { ...RULE_NO_ARMS, id: 'warmers', kneeRound: 52, openTop: true },
  },
  { match: /^leotard_/, rule: RULE_LEOTARD },
  { match: /^dress_lucia/, rule: { ...RULE_DRESS, id: 'dressBow', redBow: [380, 540, 720, 682] } },
  { match: /^dress_/, rule: RULE_DRESS },
  { match: /^skirt_/, rule: RULE_SKIRT },
];

export const LAYER_RIG_RULES: Record<string, RigLayerRule> = {
  bottoms: RULE_NO_ARMS,
  socks: RULE_NO_ARMS,
  shoes: RULE_NO_ARMS,
  tops: RULE_TOP,
  outerwear: RULE_TOP,
  acc_bag: RULE_ON_BODY,
  acc_neck: RULE_NECK,
};

export function rigLayerRule(layer: string, itemId = ''): RigLayerRule {
  return (
    ITEM_RIG_RULES.find((r) => r.match.test(itemId))?.rule ?? LAYER_RIG_RULES[layer] ?? RULE_DEFAULT
  );
}

// Forearm sleeve corridor (elbow to wrist) in master pixels: sleeves end at the wrist (y <= 785)
// and stay close to the forearm bone, clearly separated from flared skirts and jacket hems.
const SLEEVE_MAX_Y = 785;
const SLEEVE_RADIUS = 54;
// The gap between a sleeve and the body, measured on the jackets and dresses with sleeves: how far
// from the middle line (x = 512) the sleeve starts at height y.
const SLEEVE_LINE_Y = 540;
const pastSleeveLine = (mx: number, my: number) => Math.abs(mx - 512) >= 109 + (my - 620) * 0.3;

// The crease in her armpit where the arm meets the body, as [height, distance from the middle line].
// Between the body's straight side and this line lies a small wedge (parts sideL and sideR).
const CREASE: Crease = [
  [470, 99],
  [490, 95],
  [510, 92],
  [530, 88],
];
const inWedge = (line: Crease, mx: number, my: number) => {
  // From the shoulder it curves out to the crease.
  const n = line.findIndex(([y]) => y > my);
  if (n < 0 || my < 446) return false;
  const [y0, d0] = line[n - 1] ?? [446, 88];
  const [y1, d1] = line[n];
  return Math.abs(mx - 512) < d0 + ((my - y0) / (y1 - y0)) * (d1 - d0);
};

// Towards the other leg the round end of the hip is as wide as the thigh, so no loose bit of it hangs
// down when the legs part.
const HIP_INNER = 16;
export const hipExtra = (jx: number, mx: number, d: number, round: number) =>
  round > 50 ? 0 : Math.max(0, ((mx - jx) * Math.sign(512 - jx)) / (d || 1)) * HIP_INNER;

// Outside the round end of the hip, from the top of the thigh and a little up (parts hipL and hipR).
const HIP_SLOPE = 0.4;
const onHip = (mx: number, my: number, round: number) => {
  const out = Math.abs(mx - 512) - 60;
  const up = 770 - my;
  return up > 0 && up < out * HIP_SLOPE && Math.hypot(out, up) >= round;
};

function distToSegment(
  mx: number,
  my: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t0 = ((mx - ax) * dx + (my - ay) * dy) / (dx * dx + dy * dy);
  const t = t0 > 1 ? 1 : t0 < 0 ? 0 : t0;
  return Math.hypot(mx - ax - t * dx, my - ay - t * dy);
}

// Part index (into RIG_PARTS) for every pixel of a w x h map; res = map pixels per master pixel.
// A pixel belongs to the part whose bone is nearest after subtracting the part's radius. Limbs
// only claim pixels past their joint (the shoulder and hip stay with the body, so the limb turns
// out from under them). Labels are found per 4x4 block and per pixel only where parts meet.
export function rigLabelMap(
  res: number,
  rule: RigLayerRule = RULE_DEFAULT,
): { w: number; h: number; labels: Uint8Array } {
  const w = Math.round(1024 * res);
  const h = Math.round(1536 * res);
  const labels = new Uint8Array(w * h);
  const head = RIG_PARTS.findIndex((p) => p.id === 'head');
  const skirt = RIG_PARTS.findIndex((p) => p.id === 'skirt');
  const lowerArmL = RIG_PARTS.findIndex((p) => p.id === 'lowerArmL');
  const lowerArmR = RIG_PARTS.findIndex((p) => p.id === 'lowerArmR');
  const torso = RIG_PARTS.findIndex((p) => p.id === 'torso');
  const sideL = RIG_PARTS.findIndex((p) => p.id === 'sideL');
  const sideR = RIG_PARTS.findIndex((p) => p.id === 'sideR');
  const hipL = RIG_PARTS.findIndex((p) => p.id === 'hipL');
  const hipR = RIG_PARTS.findIndex((p) => p.id === 'hipR');
  // Only what has legs of its own.
  const thigh = RIG_PARTS.find((p) => p.id === 'thighL')!;
  const hips = rule.skip.includes('thighL') ? 0 : (rule.hipRound ?? thigh.round ?? 0);
  const arms = new Set(ARMS.map((id) => RIG_PARTS.findIndex((p) => p.id === id)));
  const skip = rule.skip;
  const bones = RIG_PARTS.map((p, i) => {
    const [ax, ay, bx, by] = p.bone;
    const dx = bx - ax;
    const dy = by - ay;
    const parent = RIG_PARTS.find((q) => q.id === p.parent);
    return {
      i,
      ax,
      ay,
      dx,
      dy,
      len2: dx * dx + dy * dy,
      r: p.radius,
      // Limbs start at their joint, unless they carry what lies behind it.
      fromJoint: p.parent !== '' && !p.behindJoint,
      // The parent keeps a round end around the joint.
      // The body's hip stays inside the clothes', so it never shows below the hem of shorts.
      round: parent
        ? (jointRound(rule, p.id) ?? (p.round ?? 0) - (p.capFill && !rule.hardEdge ? 9 : 0))
        : 0,
      jx: p.joint[0],
      jy: p.joint[1],
      xMax: p.xMax ?? Infinity,
      xMin: p.xMin ?? -Infinity,
    };
  }).filter(
    (b) =>
      b.i !== head &&
      b.i !== skirt &&
      !SIDES.has(RIG_PARTS[b.i].id) &&
      !skip.includes(RIG_PARTS[b.i].id),
  );

  // Past its elbow or knee a limb keeps only its round end; the corners beside it belong to the
  // next part, else they stick out as spikes when the joint bends.
  const next = bones.map((b) =>
    RIG_PARTS[b.i].parent
      ? bones.find((c) => c.round > 0 && RIG_PARTS[c.i].parent === RIG_PARTS[b.i].id)
      : undefined,
  );
  const [hole460, hole540] = rule.armhole ?? [0, 0];
  // Above the seam's widest point the shoulder is round, so no corner stands up when the arm lifts.
  const outsideArmhole = (mx: number, my: number) => {
    const up = Math.min(1, Math.max(0, (SHOULDER_Y - my) / (SHOULDER_Y - NECK_CUT_Y)));
    const seam = hole540 + ((540 - Math.max(my, SHOULDER_Y)) / 80) * (hole460 - hole540);
    return Math.abs(mx - 512) >= seam - 78 * (1 - Math.sqrt(1 - up * up));
  };
  const outsideSleeveLine = (mx: number, my: number) =>
    pastSleeveLine(mx, my) && Math.abs(mx - 512) >= hole540;
  const inSleeveL = (mx: number, my: number) =>
    my <= SLEEVE_MAX_Y &&
    mx < 512 &&
    outsideSleeveLine(mx, my) &&
    distToSegment(mx, my, 362, 605, 294, 774) <= SLEEVE_RADIUS;
  const inSleeveR = (mx: number, my: number) =>
    my <= SLEEVE_MAX_Y &&
    mx > 512 &&
    outsideSleeveLine(mx, my) &&
    distToSegment(mx, my, 662, 605, 729, 774) <= SLEEVE_RADIUS;

  const at = (x: number, y: number): number => {
    const mx = (x + 0.5) / res;
    const my = (y + 0.5) / res;
    if (my < NECK_CUT_Y) return head;
    if (rule.skirtCutY !== undefined && my >= rule.skirtCutY) {
      if (rule.sleeveClamp) {
        if (!skip.includes('lowerArmL') && inSleeveL(mx, my)) return lowerArmL;
        if (!skip.includes('lowerArmR') && inSleeveR(mx, my)) return lowerArmR;
      }
      return skirt;
    }
    let best = head;
    let bestD = Infinity;
    for (let n = 0; n < bones.length; n++) {
      const b = bones[n];
      const t0 = ((mx - b.ax) * b.dx + (my - b.ay) * b.dy) / b.len2;
      if (b.fromJoint && t0 < 0) continue;
      if (mx > b.xMax || mx < b.xMin) continue;
      if (b.round) {
        const d = Math.hypot(mx - b.jx, my - b.jy);
        if (d < b.round + (RIG_PARTS[b.i].capFill ? hipExtra(b.jx, mx, d, b.round) : 0)) continue;
      }
      const c = next[n];
      if (
        c &&
        (mx - c.ax) * c.dx + (my - c.ay) * c.dy > 0 &&
        Math.hypot(mx - c.jx, my - c.jy) >= c.round
      ) {
        continue;
      }
      if (rule.armhole && my <= SLEEVE_LINE_Y && arms.has(b.i) && !outsideArmhole(mx, my)) continue;
      if (rule.sleeveClamp && my > SLEEVE_LINE_Y) {
        const outside = outsideSleeveLine(mx, my);
        if (arms.has(b.i) ? !outside : outside && rule.sleeves) continue;
        if (!rule.sleeves) {
          if (b.i === lowerArmL && !inSleeveL(mx, my)) continue;
          if (b.i === lowerArmR && !inSleeveR(mx, my)) continue;
          if (arms.has(b.i) && my > SKIRT_CUT_Y + 8) continue;
        }
      }
      const t = t0 > 1 ? 1 : t0 < 0 ? 0 : t0;
      const ex = mx - b.ax - t * b.dx;
      const ey = my - b.ay - t * b.dy;
      const d = Math.sqrt(ex * ex + ey * ey) - b.r;
      if (d < bestD) {
        bestD = d;
        best = b.i;
      }
    }
    if (!rule.armhole && arms.has(best) && inWedge(rule.armpit ?? CREASE, mx, my))
      return mx < 512 ? sideL : sideR;
    // The tip of a wide shoulder goes the same way, else it stands out beside the lifted arm.
    if (rule.tip && best === torso && my > 400 && my < 500 && Math.abs(mx - 512) > rule.tip)
      return mx < 512 ? sideL : sideR;
    if (hips && RIG_PARTS[best].id === 'torso' && onHip(mx, my, hips))
      return mx < 512 ? hipL : hipR;
    return best;
  };
  const B = 4;
  for (let by = 0; by < h; by += B) {
    const y1 = Math.min(h, by + B) - 1;
    for (let bx = 0; bx < w; bx += B) {
      const x1 = Math.min(w, bx + B) - 1;
      const l = at(bx, by);
      const same = at(x1, by) === l && at(bx, y1) === l && at(x1, y1) === l;
      for (let y = by; y <= y1; y++) {
        for (let x = bx; x <= x1; x++) labels[y * w + x] = same ? l : at(x, y);
      }
    }
  }
  return { w, h, labels };
}

// Joint angles of a pose, in degrees (positive = clockwise on screen). Missing joints are 0.
export type RigPose = Partial<Record<RigPart, number>>;
