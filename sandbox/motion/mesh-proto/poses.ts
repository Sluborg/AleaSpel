import type { PoseDef, PoseId, PoseKeyframe, SkeletonBoneId } from './types';

export const POSES: readonly PoseDef[] = [
  {
    id: 'andas',
    label: 'Andas',
    description: 'Rest/idle breathing — verifies zero hip nubs and crisp face.',
    loop: true,
    peakIndex: 0,
    keyframes: [
      {
        angles: { upperArmL: 2.5, upperArmR: -2.5, head: 1 },
        scaleY: 1.014,
        scaleX: 0.994,
        duration: 1200,
        ease: 'sine',
      },
      {
        angles: { upperArmL: 0, upperArmR: 0, head: 0 },
        scaleY: 1,
        scaleX: 1,
        duration: 1200,
        ease: 'sine',
      },
    ],
  },
  {
    id: 'vinka',
    label: 'Vinka',
    description: 'High right arm wave (-125 deg) + elbow bend + waist tilt.',
    loop: true,
    peakIndex: 1,
    keyframes: [
      {
        angles: {
          torso: -4,
          head: 6,
          upperArmL: 10,
          upperArmR: -125,
          lowerArmR: -26,
        },
        bagSway: -5,
        duration: 380,
        ease: 'backOut',
      },
      {
        angles: {
          torso: -5,
          head: 7,
          upperArmL: 12,
          upperArmR: -125,
          lowerArmR: 12,
        },
        bagSway: 4,
        duration: 280,
        ease: 'sine',
      },
      {
        angles: {
          torso: -4,
          head: 5,
          upperArmL: 10,
          upperArmR: -125,
          lowerArmR: -28,
        },
        bagSway: -4,
        duration: 280,
        ease: 'sine',
      },
      {
        angles: {
          torso: -5,
          head: 7,
          upperArmL: 12,
          upperArmR: -125,
          lowerArmR: 12,
        },
        bagSway: 4,
        duration: 280,
        ease: 'sine',
      },
      {
        angles: {},
        bagSway: 0,
        duration: 420,
        ease: 'sine',
      },
    ],
  },
  {
    id: 'seger',
    label: 'Seger',
    description: 'Victory V-arms (±140 deg) + cheerful hop.',
    loop: true,
    peakIndex: 0,
    keyframes: [
      {
        angles: {
          upperArmL: 140,
          lowerArmL: 8,
          upperArmR: -140,
          lowerArmR: -8,
          thighL: 5,
          thighR: -5,
          footL: 8,
          footR: -8,
        },
        liftY: 0.04,
        scaleY: 1.025,
        scaleX: 0.985,
        bagSway: 5,
        duration: 340,
        ease: 'backOut',
      },
      {
        angles: {
          upperArmL: 146,
          lowerArmL: 4,
          upperArmR: -146,
          lowerArmR: -4,
          thighL: 6,
          thighR: -6,
        },
        liftY: 0.06,
        scaleY: 1.03,
        scaleX: 0.98,
        bagSway: -4,
        duration: 340,
        ease: 'sine',
      },
      {
        angles: {
          upperArmL: 140,
          lowerArmL: 8,
          upperArmR: -140,
          lowerArmR: -8,
        },
        liftY: 0,
        scaleY: 0.98,
        scaleX: 1.02,
        bagSway: 2,
        duration: 380,
        ease: 'quadIn',
      },
      {
        angles: {},
        liftY: 0,
        scaleY: 1,
        scaleX: 1,
        bagSway: 0,
        duration: 450,
        ease: 'sine',
      },
    ],
  },
  {
    id: 'armar_upp',
    label: 'Armar upp',
    description: 'Overhead raise (±165 deg) — primary armpit UV stretch stress test.',
    loop: true,
    peakIndex: 1,
    keyframes: [
      {
        angles: {
          upperArmL: -14,
          lowerArmL: -8,
          upperArmR: 14,
          lowerArmR: 8,
          thighL: 6,
          shinL: -10,
          thighR: -6,
          shinR: 10,
        },
        scaleY: 0.91,
        scaleX: 1.05,
        bagSway: 4,
        duration: 240,
        ease: 'sine',
      },
      {
        angles: {
          upperArmL: 165,
          lowerArmL: 4,
          upperArmR: -165,
          lowerArmR: -4,
          footL: 12,
          footR: -12,
        },
        liftY: 0.09,
        scaleY: 1.05,
        scaleX: 0.97,
        bagSway: -6,
        duration: 380,
        ease: 'quadOut',
      },
      {
        angles: {
          upperArmL: 165,
          lowerArmL: 4,
          upperArmR: -165,
          lowerArmR: -4,
          footL: 10,
          footR: -10,
        },
        liftY: 0.09,
        scaleY: 1.04,
        scaleX: 0.97,
        bagSway: -2,
        duration: 550,
        ease: 'sine',
      },
      {
        angles: {},
        liftY: 0,
        scaleY: 1,
        scaleX: 1,
        bagSway: 0,
        duration: 420,
        ease: 'quadIn',
      },
    ],
  },
  {
    id: 'gren',
    label: 'Gren',
    description: 'Wide straddle (±62 deg legs, ±95 deg arms) — crotch seam & tutu/bag test.',
    loop: true,
    peakIndex: 1,
    keyframes: [
      {
        angles: {
          upperArmL: -10,
          upperArmR: 10,
          thighL: 5,
          shinL: -8,
          thighR: -5,
          shinR: 8,
        },
        scaleY: 0.92,
        scaleX: 1.05,
        duration: 220,
        ease: 'sine',
      },
      {
        angles: {
          upperArmL: 95,
          lowerArmL: 4,
          upperArmR: -95,
          lowerArmR: -4,
          thighL: 62,
          shinL: -4,
          footL: 14,
          thighR: -62,
          shinR: 4,
          footR: -14,
        },
        liftY: 0.1,
        scaleY: 1.02,
        scaleX: 1,
        bagSway: 6,
        duration: 360,
        ease: 'quadOut',
      },
      {
        angles: {
          upperArmL: 95,
          lowerArmL: 4,
          upperArmR: -95,
          lowerArmR: -4,
          thighL: 62,
          shinL: -4,
          footL: 14,
          thighR: -62,
          shinR: 4,
          footR: -14,
        },
        liftY: 0.1,
        scaleY: 1.02,
        scaleX: 1,
        bagSway: -3,
        duration: 600,
        ease: 'sine',
      },
      {
        angles: {},
        liftY: 0,
        scaleY: 1,
        scaleX: 1,
        bagSway: 0,
        duration: 400,
        ease: 'quadIn',
      },
    ],
  },
  {
    id: 'landning',
    label: 'Landning',
    description: 'Controlled landing — bent knees, waist give, flexed ankles, then salute.',
    loop: true,
    peakIndex: 1,
    keyframes: [
      {
        angles: { upperArmL: 115, upperArmR: -115, footL: 10, footR: -10 },
        liftY: 0.1,
        scaleY: 1.03,
        scaleX: 0.98,
        duration: 260,
        ease: 'quadOut',
      },
      {
        angles: {
          torso: 4,
          head: -4,
          upperArmL: 78,
          lowerArmL: 14,
          upperArmR: -78,
          lowerArmR: -14,
          thighL: 16,
          shinL: -24,
          footL: 10,
          thighR: -16,
          shinR: 24,
          footR: -10,
        },
        liftY: 0,
        scaleY: 0.93,
        scaleX: 1.05,
        bagSway: 8,
        duration: 240,
        ease: 'quadOut',
      },
      {
        angles: {
          torso: 4,
          head: -4,
          upperArmL: 78,
          lowerArmL: 14,
          upperArmR: -78,
          lowerArmR: -14,
          thighL: 16,
          shinL: -24,
          footL: 10,
          thighR: -16,
          shinR: 24,
          footR: -10,
        },
        liftY: 0,
        scaleY: 0.93,
        scaleX: 1.05,
        bagSway: 3,
        duration: 450,
        ease: 'sine',
      },
      {
        angles: {
          upperArmL: 140,
          upperArmR: -140,
        },
        liftY: 0,
        scaleY: 1.02,
        scaleX: 1,
        bagSway: -4,
        duration: 360,
        ease: 'backOut',
      },
      {
        angles: {},
        liftY: 0,
        scaleY: 1,
        scaleX: 1,
        bagSway: 0,
        duration: 420,
        ease: 'sine',
      },
    ],
  },
];

export function poseById(id: PoseId): PoseDef {
  return POSES.find((p) => p.id === id) ?? POSES[0];
}

function applyEase(t: number, ease: PoseKeyframe['ease']): number {
  const c = Math.max(0, Math.min(1, t));
  switch (ease) {
    case 'quadOut':
      return 1 - (1 - c) * (1 - c);
    case 'quadIn':
      return c * c;
    case 'backOut': {
      const s = 1.4;
      const u = c - 1;
      return 1 + (s + 1) * u * u * u + s * u * u;
    }
    case 'sine':
    default:
      return 0.5 - 0.5 * Math.cos(Math.PI * c);
  }
}

export interface SampledPose {
  angles: Partial<Record<SkeletonBoneId, number>>;
  liftY: number;
  scaleX: number;
  scaleY: number;
  bagSway: number;
}

const REST_KF: PoseKeyframe = {
  angles: {},
  liftY: 0,
  scaleX: 1,
  scaleY: 1,
  bagSway: 0,
  duration: 0,
};

/** Evaluates a pose at time `elapsedMs`, or returns its exact peak frame when `freezePeak` is true. */
export function samplePose(pose: PoseDef, elapsedMs: number, freezePeak: boolean): SampledPose {
  if (freezePeak) {
    const pk = pose.keyframes[pose.peakIndex] ?? REST_KF;
    return {
      angles: { ...pk.angles },
      liftY: pk.liftY ?? 0,
      scaleX: pk.scaleX ?? 1,
      scaleY: pk.scaleY ?? 1,
      bagSway: pk.bagSway ?? 0,
    };
  }

  const total = pose.keyframes.reduce((s, k) => s + k.duration, 0) || 1;
  let t = pose.loop ? elapsedMs % total : Math.min(elapsedMs, total);

  let prev: PoseKeyframe = REST_KF;
  if (pose.loop && pose.keyframes.length > 0) {
    prev = pose.keyframes[pose.keyframes.length - 1];
  }

  for (let i = 0; i < pose.keyframes.length; i++) {
    const cur = pose.keyframes[i];
    if (t <= cur.duration || i === pose.keyframes.length - 1) {
      const u = cur.duration > 0 ? applyEase(t / cur.duration, cur.ease) : 1;
      const angles: Partial<Record<SkeletonBoneId, number>> = {};
      const keys = new Set<SkeletonBoneId>([
        ...(Object.keys(prev.angles) as SkeletonBoneId[]),
        ...(Object.keys(cur.angles) as SkeletonBoneId[]),
      ]);
      for (const k of keys) {
        const a = prev.angles[k] ?? 0;
        const b = cur.angles[k] ?? 0;
        angles[k] = a + (b - a) * u;
      }
      const lerp = (a: number, b: number) => a + (b - a) * u;
      return {
        angles,
        liftY: lerp(prev.liftY ?? 0, cur.liftY ?? 0),
        scaleX: lerp(prev.scaleX ?? 1, cur.scaleX ?? 1),
        scaleY: lerp(prev.scaleY ?? 1, cur.scaleY ?? 1),
        bagSway: lerp(prev.bagSway ?? 0, cur.bagSway ?? 0),
      };
    }
    t -= cur.duration;
    prev = cur;
  }

  return { angles: {}, liftY: 0, scaleX: 1, scaleY: 1, bagSway: 0 };
}
