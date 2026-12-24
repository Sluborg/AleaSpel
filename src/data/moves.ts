import type { RigPose } from './rig';

// Whole-body moves for the gymnast (movement plan, stage 1). A move is a list of steps played in
// order; each step tweens the gymnast's pose to the given values. Adding a move = adding a row.
//   y       lift in view heights (0.1 = a tenth of the gymnast's height, up is positive)
//   scaleX  horizontal scale (negative = facing the other way), scaleY vertical scale (squash)
//   angle   rotation in degrees around the middle of the body
//   pose    joint angles of the cut-out rig (data/rig.ts) in degrees, positive = clockwise on
//           screen: arms and legs on the left of the screen swing outwards and up with positive
//           angles, those on the right with negative. Joints left out of a pose go back to 0.
//   stretch length of rig parts with the pose (1 = as drawn): 0.4 on a thigh = a thigh pointing at
//           the viewer (tuck, pike, sitting). Parts left out go back to 1.
// Values not given in a step keep their current value. Every move ends back in the rest pose.
export interface MoveStep {
  pose?: RigPose;
  stretch?: RigPose;
  y?: number;
  scaleX?: number;
  scaleY?: number;
  angle?: number;
  duration: number; // ms
  ease?: string; // Phaser ease name
}

export interface MoveDef {
  id: string;
  steps: MoveStep[];
  loop?: boolean;
  // Rotation pivot for `angle`: 'mid' = middle of the body (default), 'grip' = raised hands on bar.
  pivot?: 'mid' | 'grip';
}

// Her head is wider than her shoulders, so arms straight up would go behind it: raised arms lean out
// and bend at the elbow, beside her head.
const ARMS_UP: RigPose = { upperArmL: 136, lowerArmL: 18, upperArmR: -136, lowerArmR: -18 };
// Overhead grip on the high bar: straight arms, hands wider than her head, palms at GRIP_Y.
export const BAR_GRIP_POSE: RigPose = { upperArmL: 149, upperArmR: -149 };

const REST: MoveStep = {
  y: 0,
  scaleX: 1,
  scaleY: 1,
  angle: 0,
  pose: {},
  duration: 160,
  ease: 'Sine.easeOut',
};

export const MOVES: MoveDef[] = [
  {
    id: 'idle',
    loop: true,
    steps: [
      { scaleY: 1.012, scaleX: 0.995, duration: 1400, ease: 'Sine.easeInOut' },
      { scaleY: 1, scaleX: 1, duration: 1400, ease: 'Sine.easeInOut' },
    ],
  },
  {
    id: 'happy',
    steps: [
      { scaleY: 0.94, scaleX: 1.04, duration: 110, ease: 'Sine.easeOut' },
      { y: 0.08, scaleY: 1.05, scaleX: 0.97, duration: 180, ease: 'Quad.easeOut' },
      { y: 0, scaleY: 1, scaleX: 1, duration: 170, ease: 'Quad.easeIn' },
      { scaleY: 0.95, scaleX: 1.03, duration: 90 },
      REST,
    ],
  },
  {
    id: 'jump',
    steps: [
      { scaleY: 0.88, scaleX: 1.07, duration: 180, ease: 'Sine.easeOut' },
      { y: 0.35, scaleY: 1.08, scaleX: 0.95, duration: 340, ease: 'Quad.easeOut' },
      { y: 0, scaleY: 1, scaleX: 1, duration: 320, ease: 'Quad.easeIn' },
      { scaleY: 0.9, scaleX: 1.06, duration: 110 },
      REST,
    ],
  },
  {
    id: 'flip',
    steps: [
      { scaleY: 0.88, scaleX: 1.07, duration: 160 },
      { y: 0.45, scaleY: 1, scaleX: 1, angle: -180, duration: 380, ease: 'Quad.easeOut' },
      { y: 0, angle: -360, duration: 380, ease: 'Quad.easeIn' },
      { angle: 0, scaleY: 0.9, scaleX: 1.06, duration: 1 },
      REST,
    ],
  },
  {
    id: 'wobble',
    steps: [
      { angle: -6, duration: 180, ease: 'Sine.easeInOut' },
      { angle: 6, duration: 300, ease: 'Sine.easeInOut' },
      { angle: -3, duration: 240, ease: 'Sine.easeInOut' },
      { angle: 0, duration: 180, ease: 'Sine.easeInOut' },
    ],
  },
  {
    id: 'bow',
    steps: [
      { angle: 12, scaleY: 0.97, duration: 260, ease: 'Sine.easeOut' },
      { angle: 12, duration: 250 },
      REST,
    ],
  },
  {
    id: 'wave',
    steps: [
      { pose: { upperArmR: -125, lowerArmR: -25 }, duration: 320, ease: 'Back.easeOut' },
      { pose: { upperArmR: -125, lowerArmR: 15 }, duration: 220 },
      { pose: { upperArmR: -125, lowerArmR: -30 }, duration: 220 },
      { pose: { upperArmR: -125, lowerArmR: 15 }, duration: 220 },
      { pose: { upperArmR: -125, lowerArmR: -25 }, duration: 220 },
      { ...REST, duration: 320 },
    ],
  },
  {
    id: 'victory',
    steps: [
      {
        pose: { upperArmL: 130, lowerArmL: 18, upperArmR: -130, lowerArmR: -18 },
        scaleY: 1.02,
        duration: 300,
        ease: 'Back.easeOut',
      },
      {
        pose: ARMS_UP,
        y: 0.03,
        duration: 220,
      },
      { y: 0, duration: 200 },
      { pose: { upperArmL: 130, lowerArmL: 18, upperArmR: -130, lowerArmR: -18 }, duration: 500 },
      { ...REST, duration: 300 },
    ],
  },
  {
    id: 'arms_up',
    steps: [
      {
        pose: { upperArmL: -20, lowerArmL: -10, upperArmR: 20, lowerArmR: 10 },
        scaleY: 0.88,
        scaleX: 1.07,
        duration: 200,
        ease: 'Sine.easeOut',
      },
      {
        pose: ARMS_UP,
        y: 0.35,
        scaleY: 1.06,
        scaleX: 0.96,
        duration: 340,
        ease: 'Quad.easeOut',
      },
      { y: 0, scaleY: 1, scaleX: 1, duration: 320, ease: 'Quad.easeIn' },
      { pose: { upperArmL: 120, upperArmR: -120 }, scaleY: 0.9, scaleX: 1.06, duration: 120 },
      REST,
    ],
  },
  {
    id: 'star',
    steps: [
      { scaleY: 0.88, scaleX: 1.07, duration: 180, ease: 'Sine.easeOut' },
      {
        pose: { upperArmL: 115, upperArmR: -115, thighL: 22, shinL: -3, thighR: -22, shinR: 3 },
        y: 0.32,
        scaleY: 1,
        scaleX: 1,
        duration: 340,
        ease: 'Quad.easeOut',
      },
      { duration: 120 },
      { pose: {}, y: 0, duration: 300, ease: 'Quad.easeIn' },
      { scaleY: 0.9, scaleX: 1.06, duration: 110 },
      REST,
    ],
  },
  {
    id: 'landing',
    steps: [
      { y: 0.25, duration: 1 },
      { y: 0, duration: 260, ease: 'Quad.easeIn' },
      {
        pose: {
          upperArmL: 75,
          lowerArmL: 10,
          upperArmR: -75,
          lowerArmR: -10,
          thighL: 7,
          shinL: -9,
          thighR: -7,
          shinR: 9,
        },
        stretch: { thighL: 0.82, thighR: 0.82 },
        scaleY: 0.94,
        scaleX: 1.05,
        duration: 160,
        ease: 'Quad.easeOut',
      },
      { duration: 250 },
      {
        pose: ARMS_UP,
        scaleY: 1.02,
        scaleX: 1,
        duration: 320,
        ease: 'Back.easeOut',
      },
      { duration: 400 },
      { ...REST, duration: 300 },
    ],
  },
  // Apparatus poses (scenes play them mid-air, e.g. inside a flip): into the pose, hold, back.
  {
    id: 'pose_straight',
    steps: [
      { pose: ARMS_UP, duration: 220, ease: 'Quad.easeOut' },
      { duration: 500 },
      { ...REST, duration: 260 },
    ],
  },
  // Seat drop: her legs to the side, or they would be stumps seen from the front.
  {
    id: 'pose_sit',
    steps: [
      {
        pose: { thighL: 80, shinL: -34, thighR: 68, shinR: -28, upperArmL: 44, upperArmR: -44 },
        duration: 220,
        ease: 'Quad.easeOut',
      },
      { duration: 500 },
      { ...REST, duration: 260 },
    ],
  },
  {
    id: 'pose_tuck',
    steps: [
      {
        pose: { thighL: -6, thighR: 6, upperArmL: -8, lowerArmL: -30, upperArmR: 8, lowerArmR: 30 },
        stretch: { thighL: 0.35, thighR: 0.35 },
        duration: 220,
        ease: 'Quad.easeOut',
      },
      { duration: 500 },
      { ...REST, duration: 260 },
    ],
  },
  {
    id: 'pose_pike',
    steps: [
      {
        pose: { upperArmL: -12, lowerArmL: -8, upperArmR: 12, lowerArmR: 8 },
        stretch: { thighL: 0.3, shinL: 0.3, thighR: 0.3, shinR: 0.3 },
        duration: 220,
        ease: 'Quad.easeOut',
      },
      { duration: 500 },
      { ...REST, duration: 260 },
    ],
  },
  {
    id: 'pose_straddle',
    steps: [
      {
        pose: { thighL: 62, thighR: -62, upperArmL: 95, upperArmR: -95 },
        duration: 240,
        ease: 'Quad.easeOut',
      },
      { duration: 500 },
      { ...REST, duration: 260 },
    ],
  },
  // Bars apparatus poses (played while hands stay gripping the bar in BarsScene).
  // Legs stay together and bend at the knees with full natural length (no `stretch` shortening).
  {
    id: 'bar_tuck',
    pivot: 'grip',
    steps: [
      {
        pose: { ...BAR_GRIP_POSE, thighL: 82, shinL: -102, thighR: 70, shinR: -96 },
        duration: 220,
        ease: 'Quad.easeOut',
      },
      { duration: 480 },
      { pose: BAR_GRIP_POSE, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_pike',
    pivot: 'grip',
    steps: [
      {
        pose: { ...BAR_GRIP_POSE, thighL: 64, shinL: -38, thighR: 54, shinR: -34 },
        duration: 220,
        ease: 'Quad.easeOut',
      },
      { duration: 480 },
      { pose: BAR_GRIP_POSE, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  // Full bars moves for Rörelselabbet (every turn pivots around GRIP_Y = the hands on the bar).
  {
    id: 'bar_swing',
    pivot: 'grip',
    steps: [
      { pose: BAR_GRIP_POSE, angle: -36, duration: 360, ease: 'Sine.easeInOut' },
      { pose: BAR_GRIP_POSE, angle: 36, duration: 520, ease: 'Sine.easeInOut' },
      { pose: BAR_GRIP_POSE, angle: -24, duration: 460, ease: 'Sine.easeInOut' },
      { pose: BAR_GRIP_POSE, angle: 0, duration: 340, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_hip_circle',
    pivot: 'grip',
    steps: [
      {
        pose: { ...BAR_GRIP_POSE, thighL: 82, shinL: -102, thighR: 70, shinR: -96 },
        angle: -25,
        duration: 240,
        ease: 'Sine.easeOut',
      },
      {
        pose: { ...BAR_GRIP_POSE, thighL: 82, shinL: -102, thighR: 70, shinR: -96 },
        angle: 360,
        duration: 850,
        ease: 'Sine.easeInOut',
      },
      { pose: BAR_GRIP_POSE, angle: 360, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_kip',
    pivot: 'grip',
    steps: [
      {
        pose: { ...BAR_GRIP_POSE, thighL: 64, shinL: -38, thighR: 54, shinR: -34 },
        angle: -30,
        duration: 240,
        ease: 'Sine.easeOut',
      },
      {
        pose: { ...BAR_GRIP_POSE, thighL: 64, shinL: -38, thighR: 54, shinR: -34 },
        angle: 360,
        duration: 860,
        ease: 'Sine.easeInOut',
      },
      { pose: BAR_GRIP_POSE, angle: 360, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_handstand',
    pivot: 'grip',
    steps: [
      { pose: BAR_GRIP_POSE, angle: -30, duration: 240, ease: 'Sine.easeOut' },
      { pose: BAR_GRIP_POSE, angle: 180, duration: 560, ease: 'Quad.easeOut' },
      { pose: BAR_GRIP_POSE, angle: 180, duration: 420 },
      { pose: BAR_GRIP_POSE, angle: 360, duration: 520, ease: 'Quad.easeIn' },
      { pose: BAR_GRIP_POSE, angle: 360, duration: 120 },
    ],
  },
  {
    id: 'bar_knee_lift',
    pivot: 'grip',
    steps: [
      {
        pose: { ...BAR_GRIP_POSE, thighL: 74, shinL: -78, thighR: 64, shinR: -74 },
        angle: 28,
        duration: 300,
        ease: 'Quad.easeOut',
      },
      {
        pose: { ...BAR_GRIP_POSE, thighL: 74, shinL: -78, thighR: 64, shinR: -74 },
        angle: -20,
        duration: 360,
        ease: 'Sine.easeInOut',
      },
      { pose: BAR_GRIP_POSE, angle: 0, duration: 300, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_release',
    pivot: 'grip',
    steps: [
      { pose: BAR_GRIP_POSE, angle: -35, duration: 240, ease: 'Sine.easeOut' },
      {
        pose: { thighL: 58, thighR: -58, upperArmL: 105, upperArmR: -105 },
        y: 0.34,
        angle: 0,
        duration: 360,
        ease: 'Quad.easeOut',
      },
      {
        pose: { thighL: 58, thighR: -58, upperArmL: 105, upperArmR: -105 },
        y: 0.34,
        angle: 0,
        duration: 200,
      },
      { pose: BAR_GRIP_POSE, y: 0, angle: 18, duration: 340, ease: 'Quad.easeIn' },
      { pose: BAR_GRIP_POSE, angle: 0, duration: 240, ease: 'Sine.easeOut' },
    ],
  },
  // Släpp och fång in BarsScene (the scene lifts her 450 ms and drops her back in 450 ms): straddle
  // over the bar, then arms up into the grip and legs together before the hands reach the bar.
  {
    id: 'bar_release_flight',
    steps: [
      {
        pose: { thighL: 62, thighR: -62, upperArmL: 105, upperArmR: -105 },
        duration: 240,
        ease: 'Quad.easeOut',
      },
      { duration: 260 },
      { pose: BAR_GRIP_POSE, duration: 300, ease: 'Sine.easeInOut' },
      { pose: BAR_GRIP_POSE, duration: 200 },
    ],
  },
  {
    id: 'bar_giant',
    pivot: 'grip',
    steps: [
      { pose: BAR_GRIP_POSE, angle: -35, duration: 260, ease: 'Sine.easeOut' },
      { pose: BAR_GRIP_POSE, angle: 720, duration: 1250, ease: 'Sine.easeInOut' },
      { pose: BAR_GRIP_POSE, angle: 720, duration: 160 },
    ],
  },
];

// True when a move bends joints, so the gymnast needs the cut-out rig.
export function moveUsesRig(move: MoveDef): boolean {
  return move.steps.some(
    (s) =>
      (s.pose && Object.values(s.pose).some((v) => v)) ||
      (s.stretch && Object.values(s.stretch).some((v) => v !== 1)),
  );
}

export function moveById(id: string): MoveDef | undefined {
  return MOVES.find((m) => m.id === id);
}
