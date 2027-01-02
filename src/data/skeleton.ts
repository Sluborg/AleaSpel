// Her skeleton. A move says how far each joint is bent (MoveStep.body, data/moves.ts), in the body's own
// terms, and the bones are turned in three dimensions and seen by a camera in front of her, a little from
// above. What she looks like follows from that: a thigh that points at us gets short, a limb on the far
// side goes behind her and is darker, and seen from the side (`turn`) her knees go forwards.
// No joint goes further than LIMITS, and a knee or an elbow only bends its own way.
//
// L and R are as seen on screen (data/rig.ts). Degrees; left out = as she stands.
export interface Body {
  turn: number; // which way she faces: 0 us, 90 the right of the screen, -90 the left
  lean: number; // her trunk bent forward over her hips (back: negative)
  side: number; // her trunk to the right of the screen, seen from the front
  curl: number; // her back rounded
  nod: number; // her chin down (up: negative), on top of what her head does with her trunk
  // Hip: thigh forward of straight down (back: negative) and out to its side; knee: the heel towards her seat.
  hipL: number;
  outL: number;
  kneeL: number;
  hipR: number;
  outR: number;
  kneeR: number;
  // Shoulder: how far the arm is raised from hanging (180 = straight up, less than 0 = backwards) and
  // along which side of her (0 forwards, 90 out to the side). Elbow: the forearm forwards; `twist` turns the
  // way it bends, 90 = upwards, or in over her head when the arm is up.
  raiseL: number;
  planeL: number;
  elbowL: number;
  twistL: number;
  raiseR: number;
  planeR: number;
  elbowR: number;
  twistR: number;
}

// As the master is drawn: her arms hang a little out from her sides.
export const ARM_REST = 22.5;
export const STAND: Body = {
  turn: 0,
  lean: 0,
  side: 0,
  curl: 0,
  nod: 0,
  hipL: 0,
  outL: 0,
  kneeL: 0,
  hipR: 0,
  outR: 0,
  kneeR: 0,
  raiseL: ARM_REST,
  planeL: 90,
  elbowL: 0,
  twistL: 0,
  raiseR: ARM_REST,
  planeR: 90,
  elbowR: 0,
  twistR: 0,
};
export const BODY_KEYS = Object.keys(STAND) as (keyof Body)[];

// How far the joints of a supple young gymnast go.
const LIMB = {
  hip: [-35, 150],
  out: [-20, 90],
  knee: [0, 145],
  raise: [-65, 180],
  plane: [-25, 110],
  elbow: [0, 145],
  twist: [-60, 120],
} as const;
export const LIMITS: Record<keyof Body, readonly [number, number]> = {
  turn: [-180, 180],
  lean: [-45, 120],
  side: [-40, 40],
  curl: [0, 70],
  nod: [-45, 50],
  hipL: LIMB.hip,
  outL: LIMB.out,
  kneeL: LIMB.knee,
  hipR: LIMB.hip,
  outR: LIMB.out,
  kneeR: LIMB.knee,
  raiseL: LIMB.raise,
  planeL: LIMB.plane,
  elbowL: LIMB.elbow,
  twistL: LIMB.twist,
  raiseR: LIMB.raise,
  planeR: LIMB.plane,
  elbowR: LIMB.elbow,
  twistR: LIMB.twist,
};
// Out to the side an arm stops at her body, and only behind her it goes further back.
const leastRaised = (plane: number): number => Math.min(0, -65 + Math.max(0, plane));

const clamp = (v: number, [lo, hi]: readonly [number, number]) => Math.min(hi, Math.max(lo, v));

// The pose her skeleton allows that is closest to `want`.
// The same pose facing the other way.
export const mirrored = (pose: Partial<Body>): Partial<Body> =>
  Object.fromEntries(
    Object.entries(pose).map(([key, v]) => [
      key.replace(/[LR]$/, (s) => (s === 'L' ? 'R' : 'L')),
      key === 'turn' || key === 'side' ? -v : v,
    ]),
  );

export function allowed(want: Partial<Record<string, number>>): Body {
  const body = { ...STAND };
  for (const key of BODY_KEYS)
    body[key] = /^hip/.test(key) ? (want[key] ?? 0) : clamp(want[key] ?? STAND[key], LIMITS[key]);
  body.raiseL = Math.max(body.raiseL, leastRaised(body.planeL));
  body.raiseR = Math.max(body.raiseR, leastRaised(body.planeR));
  // A hip is as far bent as the angle between the thigh and her trunk.
  const [back, front] = LIMB.hip;
  body.hipL = clamp(body.hipL, [back - body.lean, front - body.lean]);
  body.hipR = clamp(body.hipR, [back - body.lean, front - body.lean]);
  return body;
}

type V3 = [number, number, number]; // right of the screen, down, towards us (when she faces us)
const rad = Math.PI / 180;
const sin = (d: number) => Math.sin(d * rad);
const cos = (d: number) => Math.cos(d * rad);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mix = (a: V3, k: number, b: V3, m: number): V3 => [
  a[0] * k + b[0] * m,
  a[1] * k + b[1] * m,
  a[2] * k + b[2] * m,
];
const unit = (a: V3): V3 => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const CAMERA = 9; // degrees from above
const THICK = 0.66; // how wide her trunk is seen from the side, beside from the front
const LIGHT: V3 = unit([-0.25, -0.75, 0.6]);

// A bone as it is drawn.
export interface Bone {
  angle: number; // on the screen, clockwise from straight down
  short: number; // its length, 1 = as drawn
  depth: number; // how much nearer its far end is than where it begins (-1 to 1)
  dark: number; // 0 = lit as in the drawing, 1 = turned away from the light
}

export interface Figure {
  trunk: { angle: number; short: number; wide: number };
  head: number; // angle on the screen
  across: number; // where a hip or shoulder at her side is drawn, 1 = as in the drawing, 0 = in the middle
  near: number; // how much nearer her left side on the screen is than her right one (-1 to 1)
  faces: number; // -1 = to the left, 0 = us, 1 = to the right
  bones: Record<'thighL' | 'shinL' | 'thighR' | 'shinR', Bone> &
    Record<'upperArmL' | 'lowerArmL' | 'upperArmR' | 'lowerArmR', Bone>;
}

export function figure(b: Body): Figure {
  const [ys, yc] = [sin(b.turn), cos(b.turn)];
  // Round her own axis, and then seen from a little above.
  const seen = ([x, y, z]: V3): V3 => {
    const near = -x * ys + z * yc;
    return [x * yc + z * ys, y * cos(CAMERA) + near * sin(CAMERA), near * cos(CAMERA)];
  };
  const bone = (d: V3): Bone => {
    const [x, y, z] = seen(d);
    const short = Math.hypot(x, y);
    // What we see of a round limb faces us as much as it can.
    const facing = unit(mix([0, 0, 1], 1, [x, y, z], -z));
    const lit = Math.max(0, dot(facing, LIGHT));
    return {
      angle: Math.atan2(-x, y) / rad,
      short: short / cos(CAMERA),
      depth: z,
      dark: Math.min(1, Math.max(0, (LIGHT[2] - lit) / LIGHT[2])),
    };
  };
  // What leans with her trunk: first forwards, then to the side.
  const leaning = (d: V3): V3 => {
    const [x, y, z] = d;
    const [s, c] = [sin(b.lean), cos(b.lean)];
    const [fy, fz] = [y * c + z * s, z * c - y * s];
    return [x * cos(b.side) - fy * sin(b.side), fy * cos(b.side) + x * sin(b.side), fz];
  };
  const arm = (way: -1 | 1, raise: number, plane: number, elbow: number, twist: number) => {
    const d: V3 = [way * sin(raise) * sin(plane), cos(raise), sin(raise) * cos(plane)];
    const ahead: V3 = [0, -0.3, 1];
    const n = unit(mix(ahead, 1, d, -dot(ahead, d)));
    const up = cross(d, n);
    const bends = mix(n, cos(twist), up, way * sin(twist));
    return [d, mix(d, cos(elbow), bends, sin(elbow))].map((v) => bone(leaning(v)));
  };
  const leg = (way: -1 | 1, hip: number, out: number, knee: number) => {
    const at = (flex: number): V3 => [way * sin(out), cos(out) * cos(flex), cos(out) * sin(flex)];
    return [at(hip), unit(at(hip - knee))].map(bone);
  };
  const trunk = bone(leaning([0, -1, 0]));
  const upright = leaning([0, -1, 0]);
  const nod = b.nod + 0.7 * b.curl;
  const head = bone(
    unit(
      mix(upright, 0.45, [0, -cos(nod), sin(nod)], 1), // she looks ahead, also when she leans
    ),
  );
  const turned = (angle: number) => ((angle + 360) % 360) - 180;
  const [thighL, shinL] = leg(-1, b.hipL, b.outL, b.kneeL);
  const [thighR, shinR] = leg(1, b.hipR, b.outR, b.kneeR);
  const [upperArmL, lowerArmL] = arm(-1, b.raiseL, b.planeL, b.elbowL, b.twistL);
  const [upperArmR, lowerArmR] = arm(1, b.raiseR, b.planeR, b.elbowR, b.twistR);
  return {
    trunk: {
      angle: turned(trunk.angle),
      short: trunk.short * (1 - 0.3 * sin(b.curl)),
      wide: Math.hypot(yc, THICK * ys),
    },
    head: turned(head.angle),
    across: yc,
    near: ys,
    faces: ys,
    bones: { thighL, shinL, thighR, shinR, upperArmL, lowerArmL, upperArmR, lowerArmR },
  };
}
