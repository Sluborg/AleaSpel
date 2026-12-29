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
  // She is on the floor all the time: what is lowest (hand, foot, back) stands still there and she
  // moves along, so nothing slides. `y` lifts her off it. She ends where she comes to.
  ground?: boolean;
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

// Her arms straight up beside her head, to stand on.
const ON_HANDS: RigPose = { upperArmL: 150, lowerArmL: 4, upperArmR: -150, lowerArmR: -4 };
// Curled up in a ball, seen from the side: her knees to the right, the way she goes, her back round
// (shorter), her chin down to her knees and her hands round her shins.
const BALL: Pick<MoveStep, 'pose' | 'stretch'> = {
  pose: {
    thighL: -132,
    shinL: 144,
    thighR: -140,
    shinR: 150,
    upperArmL: -46,
    lowerArmL: 8,
    upperArmR: -46,
    lowerArmR: 58,
    head: 50,
  },
  stretch: { torso: 0.76, thighL: 0.85, thighR: 0.85 },
};
// Coming down from a turn: arms out, a little open.
const OPEN: RigPose = { upperArmL: 105, upperArmR: -105, thighL: 6, thighR: -6 };

// A somersault in the air, `way` 1 forwards: she turns as she leaves the floor, curls up, goes round
// fast as a ball and stretches out again. The scene lifts her.
const salto = (way: 1 | -1): MoveStep[] => [
  { pose: { ...ARMS_UP, head: 14 }, angle: 24 * way, duration: 70, ease: 'Sine.easeIn' },
  { ...BALL, angle: 110 * way, duration: 140, ease: 'Linear' },
  { ...BALL, angle: 295 * way, duration: 250, ease: 'Linear' },
  { pose: OPEN, angle: 360 * way, duration: 190, ease: 'Sine.easeOut' },
  { pose: OPEN, angle: 360 * way, duration: 110 },
  { pose: {}, angle: 360 * way, duration: 200, ease: 'Sine.easeInOut' },
];

export const MOVES: MoveDef[] = [
  { id: 'salto', steps: salto(1) },
  { id: 'salto_back', steps: salto(-1) },
  // Down on her feet: her knees give, and up.
  {
    id: 'stick',
    ground: true,
    steps: [
      {
        pose: { upperArmL: 82, upperArmR: -82, thighL: 26, shinL: -34, thighR: -26, shinR: 34 },
        stretch: { thighL: 0.8, thighR: 0.8 },
        duration: 120,
        ease: 'Quad.easeOut',
      },
      { duration: 70 },
      { pose: {}, duration: 210, ease: 'Sine.easeInOut' },
    ],
  },
  // Her knees give and stretch while she waits to take off.
  {
    id: 'ready',
    ground: true,
    steps: [
      {
        pose: { upperArmL: 30, upperArmR: -30, thighL: 20, shinL: -26, thighR: -20, shinR: 26 },
        stretch: { thighL: 0.86, thighR: 0.86 },
        duration: 240,
      },
      { pose: {}, duration: 240 },
    ],
  },
  // Back to how she stands, from any pose.
  {
    id: 'relax',
    steps: [
      { pose: { upperArmL: 6, upperArmR: -6 }, duration: 220 },
      { pose: {}, duration: 40 },
    ],
  },
  // Over the vault: on her hands on the table after 40% of the flight, then off it.
  {
    id: 'vault_handspring',
    steps: [
      {
        pose: { ...ON_HANDS, thighL: 24, thighR: -12 },
        angle: 60,
        duration: 200,
        ease: 'Sine.easeIn',
      },
      { pose: { ...ON_HANDS, thighL: 44, thighR: -44 }, angle: 160, duration: 200, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 24, thighR: -24 }, angle: 200, duration: 90, ease: 'Linear' },
      { pose: { ...ARMS_UP, thighL: 14, thighR: 4 }, angle: 300, duration: 230, ease: 'Linear' },
      { pose: OPEN, angle: 360, duration: 180, ease: 'Sine.easeOut' },
      { duration: 300 },
    ],
  },
  // The same with her legs together, as in a rondat.
  {
    id: 'vault_round_off',
    steps: [
      {
        pose: { ...ON_HANDS, thighL: 40, thighR: -30 },
        angle: 60,
        duration: 200,
        ease: 'Sine.easeIn',
      },
      { pose: { ...ON_HANDS, thighL: 16, thighR: -30 }, angle: 160, duration: 200, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 4, thighR: -4 }, angle: 200, duration: 90, ease: 'Linear' },
      { pose: { ...ARMS_UP, thighL: 46, thighR: 38 }, angle: 290, duration: 230, ease: 'Linear' },
      { pose: OPEN, angle: 360, duration: 180, ease: 'Sine.easeOut' },
      { duration: 300 },
    ],
  },
  {
    id: 'cartwheel',
    ground: true,
    steps: [
      { pose: ARMS_UP, duration: 260, ease: 'Sine.easeOut' },
      // A step out to the side, arms by her ears.
      {
        pose: { ...ON_HANDS, thighR: -30, shinR: 6 },
        angle: 4,
        duration: 170,
        ease: 'Sine.easeInOut',
      },
      // Down over that leg, the other one swings up.
      {
        pose: { ...ON_HANDS, thighL: 40, thighR: -48 },
        angle: 58,
        duration: 180,
        ease: 'Sine.easeIn',
      },
      { pose: { ...ON_HANDS, thighL: 66, thighR: -84 }, angle: 112, duration: 130, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 76, thighR: -76 }, angle: 180, duration: 170, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 84, thighR: -66 }, angle: 248, duration: 170, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 48, thighR: -40 }, angle: 302, duration: 130, ease: 'Linear' },
      {
        pose: { ...ARMS_UP, thighL: 30, shinL: -6 },
        angle: 356,
        duration: 180,
        ease: 'Sine.easeOut',
      },
      { pose: ARMS_UP, angle: 360, duration: 180, ease: 'Sine.easeOut' },
      { duration: 220 },
      { pose: {}, angle: 360, duration: 240, ease: 'Sine.easeInOut' },
    ],
  },
  // As a cartwheel, but her legs meet at the top and come down together.
  {
    id: 'round_off',
    ground: true,
    steps: [
      { pose: ARMS_UP, duration: 240, ease: 'Sine.easeOut' },
      {
        pose: { ...ON_HANDS, thighR: -30, shinR: 6 },
        angle: 4,
        duration: 160,
        ease: 'Sine.easeInOut',
      },
      {
        pose: { ...ON_HANDS, thighL: 40, thighR: -48 },
        angle: 58,
        duration: 170,
        ease: 'Sine.easeIn',
      },
      { pose: { ...ON_HANDS, thighL: 50, thighR: -80 }, angle: 112, duration: 120, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 8, thighR: -12 }, angle: 184, duration: 170, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 58, thighR: 50 }, angle: 236, duration: 130, ease: 'Linear' },
      {
        pose: { upperArmL: 120, upperArmR: -120, thighL: 62, thighR: 54, shinL: -16, shinR: -16 },
        y: 0.05,
        angle: 290,
        duration: 110,
        ease: 'Linear',
      },
      {
        pose: { upperArmL: 95, upperArmR: -95, thighL: 26, shinL: -34, thighR: -20, shinR: 34 },
        stretch: { thighL: 0.85, thighR: 0.85 },
        y: 0,
        angle: 358,
        duration: 160,
        ease: 'Sine.easeOut',
      },
      { pose: ARMS_UP, angle: 360, duration: 240, ease: 'Sine.easeOut' },
      { duration: 220 },
      { pose: {}, angle: 360, duration: 220, ease: 'Sine.easeInOut' },
    ],
  },
  // Over on her hands and off them in a bow.
  {
    id: 'handspring',
    ground: true,
    steps: [
      { pose: ARMS_UP, duration: 220, ease: 'Sine.easeOut' },
      { pose: { ...ON_HANDS, thighR: -34, shinR: 10 }, angle: 10, duration: 160 },
      {
        pose: { ...ON_HANDS, thighL: 40, thighR: -52 },
        angle: 66,
        duration: 150,
        ease: 'Sine.easeIn',
      },
      { pose: { ...ON_HANDS, thighL: 40, thighR: -78 }, angle: 118, duration: 110, ease: 'Linear' },
      { pose: { ...ON_HANDS, thighL: 30, thighR: -30 }, angle: 190, duration: 150, ease: 'Linear' },
      {
        pose: { ...ON_HANDS, thighL: 6, thighR: -6 },
        angle: 230,
        y: 0.05,
        duration: 90,
        ease: 'Linear',
      },
      {
        pose: { ...ARMS_UP, thighL: 22, thighR: 12 },
        angle: 272,
        y: 0.24,
        duration: 100,
        ease: 'Linear',
      },
      {
        pose: { ...ARMS_UP, thighL: 26, thighR: 14 },
        angle: 318,
        y: 0.12,
        duration: 100,
        ease: 'Linear',
      },
      {
        pose: { upperArmL: 112, upperArmR: -112, thighL: 24, shinL: -30, thighR: -18, shinR: 30 },
        stretch: { thighL: 0.86, thighR: 0.86 },
        y: 0,
        angle: 360,
        duration: 170,
        ease: 'Sine.easeOut',
      },
      { pose: ARMS_UP, angle: 360, duration: 240, ease: 'Sine.easeOut' },
      { duration: 220 },
      { pose: {}, angle: 360, duration: 220, ease: 'Sine.easeInOut' },
    ],
  },
  // A roll on the floor, small as a ball, and up again.
  {
    id: 'roll',
    ground: true,
    steps: [
      { pose: ARMS_UP, duration: 220, ease: 'Sine.easeOut' },
      {
        pose: {
          thighL: -60,
          shinL: 96,
          thighR: -70,
          shinR: 100,
          upperArmL: -70,
          upperArmR: -80,
          head: 10,
        },
        angle: 20,
        duration: 260,
        ease: 'Sine.easeInOut',
      },
      { ...BALL, angle: 90, duration: 190, ease: 'Sine.easeIn' },
      { ...BALL, angle: 310, duration: 420, ease: 'Linear' },
      {
        pose: { thighL: -60, shinL: 90, thighR: -70, shinR: 94, upperArmL: -60, upperArmR: -70 },
        angle: 366,
        duration: 220,
        ease: 'Sine.easeOut',
      },
      { pose: ARMS_UP, angle: 360, duration: 300, ease: 'Sine.easeOut' },
      { duration: 200 },
      { pose: {}, angle: 360, duration: 220, ease: 'Sine.easeInOut' },
    ],
  },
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
      { pose: ARMS_UP, y: 0.14, scaleY: 1, scaleX: 1, angle: 16, duration: 90, ease: 'Linear' },
      { ...BALL, y: 0.4, angle: 90, duration: 150, ease: 'Sine.easeOut' },
      { ...BALL, y: 0.4, angle: 300, duration: 260, ease: 'Linear' },
      { pose: OPEN, y: 0, angle: 360, duration: 200, ease: 'Sine.easeIn' },
      { scaleY: 0.9, scaleX: 1.06, duration: 100 },
      { ...REST, angle: 360 },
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
