import { STAND, type Body } from './skeleton';

// Whole-body moves for the gymnast. A move is a list of steps played in order; each step tweens her to
// the given values. Adding a move = adding a row.
//   body    how far her joints are bent (data/skeleton.ts), in degrees. Joints left out go back to how
//           she stands; only `turn` stays as it is until a step says otherwise.
//   y       lift in view heights (0.1 = a tenth of the gymnast's height, up is positive)
//   scaleX  horizontal scale (negative = facing the other way), scaleY vertical scale (squash)
//   angle   rotation on the screen around the middle of the body: a cartwheel when she faces us, a
//           somersault when she is seen from the side
// Values not given in a step keep their current value. Every move ends standing, facing us.
export type Pose = Partial<Body>;
export interface MoveStep {
  body?: Pose;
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
  // She is on the floor all the time: what is lowest (hand, foot, back) stands on it. `y` lifts her
  // off it.
  ground?: boolean;
  // With `ground`: what she stands on stays on its spot too, and her body moves, so nothing slides.
  // 'along' takes her somewhere, 'foot' is on one foot and back again. Without it she is on both feet
  // and her body stays in the middle.
  stands?: 'along' | 'foot';
  // She keeps the last pose, for the move that comes at once: a take-off ends in the air.
  holds?: boolean;
  // Rotation pivot for `angle`: 'mid' = middle of the body (default), 'grip' = raised hands on bar.
  pivot?: 'mid' | 'grip';
}

// Both legs, both arms, or one of them.
const legs = (hip: number, knee = 0, out = 0): Pose => ({
  hipL: hip,
  hipR: hip,
  kneeL: knee,
  kneeR: knee,
  outL: out,
  outR: out,
});
const legL = (hip: number, knee = 0, out = 0): Pose => ({ hipL: hip, kneeL: knee, outL: out });
const legR = (hip: number, knee = 0, out = 0): Pose => ({ hipR: hip, kneeR: knee, outR: out });
const armL = (raise: number, plane = 90, elbow = 0, twist = 0): Pose => ({
  raiseL: raise,
  planeL: plane,
  elbowL: elbow,
  twistL: twist,
});
const armR = (raise: number, plane = 90, elbow = 0, twist = 0): Pose => ({
  raiseR: raise,
  planeR: plane,
  elbowR: elbow,
  twistR: twist,
});
const arms = (raise: number, plane = 90, elbow = 0, twist = 0): Pose => ({
  ...armL(raise, plane, elbow, twist),
  ...armR(raise, plane, elbow, twist),
});
const FRONT: Pose = { turn: 0 };
const SIDE: Pose = { turn: 90 }; // to the right, where she goes

// Her head is wider than her shoulders, so arms straight up would go behind it: raised arms lean out
// and bend at the elbow, beside her head.
const ARMS_UP: Pose = arms(158, 90, 18, 90);
// Seen from the side they go straight up by her ears.
const REACH: Pose = arms(172, 10);
// Overhead grip on the high bar: straight arms, hands wider than her head, palms at GRIP_Y.
export const BAR_GRIP_POSE: Pose = arms(171.5);

const UP: MoveStep = { body: FRONT, duration: 210, ease: 'Sine.easeInOut' }; // ... and she stands

// Curled up in a ball: her back round, her chin down to her knees and her hands round her shins.
const BALL: Pose = {
  ...SIDE,
  ...legs(128, 138),
  ...arms(-16, 4, 110),
  lean: 14,
  curl: 60,
  nod: 30,
};
// Coming down from a turn: arms out, a little open.
const OPEN: Pose = { ...arms(124, 70), ...legs(12, 10, 5) };
// Ready to jump: deep in her knees, bent forward over her feet, her arms swung back.
const CROUCH: Pose = { ...arms(-45, 15), ...legs(72, 100, 6), lean: 38, nod: -8 };
// Every jump begins like this: down, and up again with her arms; as they pass her head she is off.
const TAKE_OFF: MoveStep[] = [
  { body: CROUCH, duration: 210, ease: 'Sine.easeInOut' },
  { duration: 40 },
  { body: ARMS_UP, duration: 170, ease: 'Sine.easeIn' },
];
// ... and ends in her knees.
const KNEES: MoveStep = {
  body: { ...arms(84, 50), ...legs(54, 78, 6), lean: 26 },
  duration: 120,
  ease: 'Quad.easeOut',
};
// A whole jump on the spot, `y` high and `ms` in the air, with `air` on the way up and OPEN down.
const jump = (y: number, ms: number, air: Partial<MoveStep>): MoveStep[] => [
  ...TAKE_OFF,
  { ...air, y, duration: ms / 2, ease: 'Quad.easeOut' },
  { body: OPEN, y: 0, duration: ms / 2, ease: 'Quad.easeIn' },
  KNEES,
  { duration: 60 },
  UP,
];
// A pose in the air. The scene lifts her: three quarters of it are the flight, as in a somersault.
const inAir = (body: Pose): MoveStep[] => [
  { body, duration: 210, ease: 'Sine.easeOut' },
  { duration: 340 },
  { body: OPEN, duration: 180, ease: 'Sine.easeInOut' },
  { duration: 70 },
  UP,
];

// A somersault in the air, `way` 1 forwards: she turns as she leaves the floor, curls up, goes round
// fast as a ball and stretches out again. The scene lifts her.
const salto = (way: 1 | -1): MoveStep[] => [
  {
    body: { ...SIDE, ...REACH, nod: 10 * way },
    angle: 24 * way,
    duration: 70,
    ease: 'Sine.easeIn',
  },
  { body: BALL, angle: 110 * way, duration: 140, ease: 'Linear' },
  { body: BALL, angle: 295 * way, duration: 250, ease: 'Linear' },
  { body: OPEN, angle: 360 * way, duration: 190, ease: 'Sine.easeOut' },
  { body: OPEN, angle: 360 * way, duration: 110 },
  { ...UP, angle: 360 * way },
];

export const MOVES: MoveDef[] = [
  { id: 'salto', steps: salto(1) },
  { id: 'salto_back', steps: salto(-1) },
  // Down on her feet: her knees give, and up.
  { id: 'stick', ground: true, steps: [KNEES, { duration: 70 }, UP] },
  { id: 'takeoff', ground: true, holds: true, steps: TAKE_OFF },
  // Down on the trampoline and up again: only her knees and a swing of her arms, there is no time.
  {
    id: 'press',
    ground: true,
    holds: true,
    steps: [
      {
        body: { ...arms(50, 60), ...legs(46, 72, 6), lean: 16 },
        duration: 100,
        ease: 'Sine.easeOut',
      },
      { body: arms(100, 80), duration: 100, ease: 'Sine.easeIn' },
    ],
  },
  // Up and down on the trampoline: her arms go up with her and come down again on the way.
  {
    id: 'bounce',
    steps: [
      { body: ARMS_UP, duration: 260, ease: 'Sine.easeOut' },
      { body: arms(122), duration: 320, ease: 'Sine.easeInOut' },
      { body: { ...arms(70), ...legs(8, 10, 5) }, duration: 320, ease: 'Sine.easeInOut' },
    ],
  },
  // Running, one step each: a knee up and the other arm forward.
  {
    id: 'step_left',
    holds: true,
    steps: [
      {
        body: {
          ...SIDE,
          ...legL(72, 92),
          ...legR(-22, 12),
          ...armR(48, 8, 88),
          ...armL(-42, 8, 78),
          lean: 12,
        },
        duration: 70,
        ease: 'Sine.easeOut',
      },
      {
        body: { ...SIDE, ...legL(22, 16), ...legR(-8, 62), ...arms(8, 10, 84), lean: 10 },
        duration: 90,
        ease: 'Sine.easeIn',
      },
    ],
  },
  {
    id: 'step_right',
    holds: true,
    steps: [
      {
        body: {
          ...SIDE,
          ...legR(72, 92),
          ...legL(-22, 12),
          ...armL(48, 8, 88),
          ...armR(-42, 8, 78),
          lean: 12,
        },
        duration: 70,
        ease: 'Sine.easeOut',
      },
      {
        body: { ...SIDE, ...legR(22, 16), ...legL(-8, 62), ...arms(8, 10, 84), lean: 10 },
        duration: 90,
        ease: 'Sine.easeIn',
      },
    ],
  },
  // Standing still on the beam, one foot at the other knee.
  {
    id: 'balance',
    ground: true,
    stands: 'foot',
    steps: [
      { body: arms(110), duration: 260, ease: 'Sine.easeOut' },
      {
        body: { ...SIDE, ...arms(108, 78), ...legR(82, 118) },
        duration: 340,
        ease: 'Sine.easeInOut',
      },
      { body: { ...SIDE, ...REACH, ...legR(86, 122) }, duration: 300, ease: 'Sine.easeInOut' },
      { duration: 520 },
      { body: arms(108, 78), duration: 300, ease: 'Sine.easeInOut' },
      { ...UP, duration: 240 },
    ],
  },
  // On one foot, bent forward, the other leg high behind her.
  {
    id: 'arabesque',
    ground: true,
    stands: 'foot',
    steps: [
      { body: { ...SIDE, ...REACH }, duration: 300, ease: 'Sine.easeOut' },
      {
        body: {
          ...SIDE,
          ...armL(118, 12),
          ...armR(100, 78),
          ...legL(5),
          ...legR(-88, 0),
          lean: 46,
          nod: -14,
        },
        duration: 460,
        ease: 'Sine.easeInOut',
      },
      { duration: 560 },
      { body: { ...SIDE, ...arms(108, 78) }, duration: 340, ease: 'Sine.easeInOut' },
      { ...UP, duration: 240 },
    ],
  },
  // A straight leg up in front of her.
  {
    id: 'leg_lift',
    ground: true,
    stands: 'foot',
    steps: [
      { body: { ...SIDE, ...arms(108, 78) }, duration: 280, ease: 'Sine.easeOut' },
      {
        body: { ...SIDE, ...armL(165, 15), ...armR(104, 78), ...legR(104, 2), lean: -7 },
        duration: 440,
        ease: 'Sine.easeInOut',
      },
      { duration: 520 },
      { body: { ...SIDE, ...arms(108, 78) }, duration: 360, ease: 'Sine.easeInOut' },
      { ...UP, duration: 240 },
    ],
  },
  {
    id: 'squat',
    ground: true,
    stands: 'foot',
    steps: [
      { body: { ...SIDE, ...arms(90, 8) }, duration: 260, ease: 'Sine.easeOut' },
      {
        body: { ...SIDE, ...arms(118, 8), ...legs(98, 124), lean: 38, nod: -6 },
        duration: 420,
        ease: 'Sine.easeInOut',
      },
      { duration: 360 },
      { body: { ...SIDE, ...arms(90, 8) }, duration: 360, ease: 'Sine.easeInOut' },
      { ...UP, duration: 240 },
    ],
  },
  // Her knees give and stretch while she waits to take off.
  {
    id: 'ready',
    ground: true,
    steps: [
      { body: { ...arms(30, 60), ...legs(34, 54, 5), lean: 14 }, duration: 240 },
      { body: FRONT, duration: 240 },
    ],
  },
  // Back to how she stands, from any pose.
  {
    id: 'relax',
    steps: [
      { body: { ...FRONT, ...arms(28) }, duration: 220 },
      { body: FRONT, duration: 40 },
    ],
  },
  // Over the vault: on her hands on the table after 40% of the flight, then off it.
  {
    id: 'vault_handspring',
    steps: [
      {
        body: { ...SIDE, ...REACH, ...legs(-14, 8) },
        angle: 60,
        duration: 200,
        ease: 'Sine.easeIn',
      },
      { body: { ...SIDE, ...REACH, ...legs(-12) }, angle: 160, duration: 200, ease: 'Linear' },
      { body: { ...SIDE, ...REACH, ...legs(-4) }, angle: 200, duration: 90, ease: 'Linear' },
      {
        body: { ...SIDE, ...REACH, ...legs(-22, 10), lean: -14 },
        angle: 300,
        duration: 230,
        ease: 'Linear',
      },
      { body: OPEN, angle: 360, duration: 180, ease: 'Sine.easeOut' },
      { duration: 300 },
    ],
  },
  // Sideways onto her hands and down facing the way she came, as in a rondat.
  {
    id: 'vault_round_off',
    steps: [
      {
        body: { ...FRONT, ...arms(171), ...legL(0, 0, 40), ...legR(0, 0, 30) },
        angle: 60,
        duration: 200,
        ease: 'Sine.easeIn',
      },
      {
        body: { turn: -40, ...arms(171), ...legs(0, 0, 8) },
        angle: 160,
        duration: 200,
        ease: 'Linear',
      },
      { body: { turn: -90, ...REACH, ...legs(10) }, angle: 200, duration: 90, ease: 'Linear' },
      { body: { ...REACH, ...legs(52), lean: 10 }, angle: 290, duration: 230, ease: 'Linear' },
      { body: OPEN, angle: 360, duration: 180, ease: 'Sine.easeOut' },
      { duration: 300 },
    ],
  },
  {
    id: 'cartwheel',
    ground: true,
    stands: 'along',
    steps: [
      { body: { ...FRONT, ...ARMS_UP }, duration: 260, ease: 'Sine.easeOut' },
      // A step out to the side, arms by her ears.
      {
        body: { ...arms(172), ...legR(14, 22, 30), side: 4 },
        angle: 4,
        duration: 170,
        ease: 'Sine.easeInOut',
      },
      // Down over that leg, the other one swings up.
      {
        body: { ...arms(172), ...legL(0, 0, 44), ...legR(10, 16, 44) },
        angle: 58,
        duration: 180,
        ease: 'Sine.easeIn',
      },
      {
        body: { ...arms(172), ...legL(0, 0, 66), ...legR(0, 0, 80) },
        angle: 112,
        duration: 130,
        ease: 'Linear',
      },
      {
        body: { ...arms(172), ...legL(0, 0, 76), ...legR(0, 0, 76) },
        angle: 180,
        duration: 170,
        ease: 'Linear',
      },
      {
        body: { ...arms(172), ...legL(0, 0, 80), ...legR(0, 0, 66) },
        angle: 248,
        duration: 170,
        ease: 'Linear',
      },
      {
        body: { ...arms(172), ...legL(10, 16, 46), ...legR(0, 0, 40) },
        angle: 302,
        duration: 130,
        ease: 'Linear',
      },
      {
        body: { ...ARMS_UP, ...legL(12, 20, 28) },
        angle: 356,
        duration: 180,
        ease: 'Sine.easeOut',
      },
      { body: ARMS_UP, angle: 360, duration: 180, ease: 'Sine.easeOut' },
      { duration: 220 },
      { ...UP, angle: 360, duration: 240 },
    ],
  },
  // As a cartwheel, but her legs meet at the top, she turns, and comes down on both feet facing the way
  // she came.
  {
    id: 'round_off',
    ground: true,
    stands: 'along',
    steps: [
      { body: { ...FRONT, ...ARMS_UP }, duration: 240, ease: 'Sine.easeOut' },
      {
        body: { ...arms(172), ...legR(14, 22, 30), side: 4 },
        angle: 4,
        duration: 160,
        ease: 'Sine.easeInOut',
      },
      {
        body: { ...arms(172), ...legL(0, 0, 44), ...legR(10, 16, 44) },
        angle: 58,
        duration: 170,
        ease: 'Sine.easeIn',
      },
      {
        body: { ...arms(172), ...legL(0, 0, 50), ...legR(0, 0, 76) },
        angle: 112,
        duration: 120,
        ease: 'Linear',
      },
      {
        body: { turn: -50, ...arms(172, 60), ...legs(0, 0, 8) },
        angle: 184,
        duration: 170,
        ease: 'Linear',
      },
      { body: { turn: -90, ...REACH, ...legs(40) }, angle: 236, duration: 130, ease: 'Linear' },
      {
        body: { ...arms(140, 10), ...legs(66, 18), lean: 10 },
        y: 0.05,
        angle: 296,
        duration: 110,
        ease: 'Linear',
      },
      {
        body: { ...arms(100, 20), ...legs(54, 78), lean: 28 },
        y: 0,
        angle: 358,
        duration: 160,
        ease: 'Sine.easeOut',
      },
      { body: REACH, angle: 360, duration: 240, ease: 'Sine.easeOut' },
      { duration: 220 },
      { ...UP, angle: 360, duration: 240 },
    ],
  },
  // Over on her hands and off them in a bow.
  {
    id: 'handspring',
    ground: true,
    stands: 'along',
    steps: [
      { body: { ...SIDE, ...REACH }, duration: 240, ease: 'Sine.easeOut' },
      { body: { ...REACH, ...legR(42, 36), ...legL(-16, 4), lean: 8 }, angle: 6, duration: 180 },
      {
        body: { ...REACH, ...legR(52, 30), ...legL(-34, 4), lean: 20 },
        angle: 62,
        duration: 150,
        ease: 'Sine.easeIn',
      },
      {
        body: { ...REACH, ...legR(28, 8), ...legL(-44) },
        angle: 124,
        duration: 120,
        ease: 'Linear',
      },
      { body: { ...REACH, ...legR(0), ...legL(-18) }, angle: 190, duration: 150, ease: 'Linear' },
      {
        body: { ...REACH, ...legs(-16), lean: -10 },
        angle: 230,
        y: 0.05,
        duration: 90,
        ease: 'Linear',
      },
      {
        body: { ...REACH, ...legs(-26, 8), lean: -18 },
        angle: 272,
        y: 0.24,
        duration: 100,
        ease: 'Linear',
      },
      {
        body: { ...REACH, ...legs(-26, 18), lean: -18 },
        angle: 318,
        y: 0.12,
        duration: 100,
        ease: 'Linear',
      },
      {
        body: { ...arms(150, 15), ...legs(24, 46), lean: 4 },
        y: 0,
        angle: 360,
        duration: 170,
        ease: 'Sine.easeOut',
      },
      { body: REACH, angle: 360, duration: 240, ease: 'Sine.easeOut' },
      { duration: 220 },
      { ...UP, angle: 360, duration: 240 },
    ],
  },
  // A roll on the floor, small as a ball, and up again.
  {
    id: 'roll',
    ground: true,
    stands: 'along',
    steps: [
      { body: { ...SIDE, ...REACH }, duration: 240, ease: 'Sine.easeOut' },
      {
        body: { ...legs(102, 130), ...arms(96, 6), lean: 44, curl: 20, nod: 10 },
        angle: 8,
        duration: 300,
        ease: 'Sine.easeInOut',
      },
      {
        body: { ...legs(88, 84), ...arms(110, 6, 30), lean: 60, curl: 60, nod: 45 },
        angle: 62,
        duration: 210,
        ease: 'Sine.easeIn',
      },
      { body: BALL, angle: 180, duration: 190, ease: 'Linear' },
      { body: BALL, angle: 318, duration: 260, ease: 'Linear' },
      {
        body: { ...legs(104, 132), ...arms(92, 6), lean: 44, curl: 20 },
        angle: 360,
        duration: 220,
        ease: 'Sine.easeOut',
      },
      { body: REACH, angle: 360, duration: 340, ease: 'Sine.easeOut' },
      { duration: 200 },
      { ...UP, angle: 360, duration: 240 },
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
  { id: 'happy', ground: true, steps: jump(0.1, 340, { body: ARMS_UP }) },
  { id: 'jump', ground: true, steps: jump(0.35, 640, { body: ARMS_UP }) },
  {
    id: 'flip',
    ground: true,
    steps: [
      { ...TAKE_OFF[0], body: { ...SIDE, ...CROUCH } },
      { duration: 40 },
      { body: REACH, duration: 170, ease: 'Sine.easeIn' },
      { body: { ...REACH, nod: 14 }, y: 0.12, angle: 16, duration: 80, ease: 'Linear' },
      { body: BALL, y: 0.5, angle: 100, duration: 150, ease: 'Sine.easeOut' },
      { body: BALL, y: 0.5, angle: 290, duration: 250, ease: 'Linear' },
      { body: OPEN, y: 0, angle: 360, duration: 200, ease: 'Sine.easeIn' },
      { ...KNEES, angle: 360 },
      { duration: 60 },
      { ...UP, angle: 360 },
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
  // A curtsy: one foot behind the other, down and up.
  {
    id: 'bow',
    ground: true,
    stands: 'foot',
    steps: [
      {
        body: { ...arms(90, 80, 10), ...legL(4, 6), ...legR(-12, 12, -10) },
        duration: 240,
        ease: 'Sine.easeInOut',
      },
      {
        body: { ...arms(78, 80, 16), ...legL(40, 60, 4), ...legR(0, 62, -8), lean: 18, nod: 16 },
        duration: 300,
        ease: 'Sine.easeInOut',
      },
      { duration: 220 },
      { ...UP, duration: 320 },
    ],
  },
  // As a gymnast ends: one foot out, chest up, one arm high and then both.
  {
    id: 'salute',
    ground: true,
    stands: 'foot',
    steps: [
      {
        body: { ...armL(108), ...armR(158, 90, 18, 90), ...legL(6, 0, 16), lean: -4 },
        duration: 280,
        ease: 'Sine.easeOut',
      },
      { duration: 260 },
      { body: { ...ARMS_UP, ...legL(6, 0, 16), lean: -6 }, duration: 240, ease: 'Sine.easeInOut' },
      { duration: 340 },
      { ...UP, duration: 280 },
    ],
  },
  // Yes! Fists down to her sides and up again, her knees go with them.
  {
    id: 'cheer',
    ground: true,
    steps: [
      { body: ARMS_UP, duration: 220, ease: 'Sine.easeOut' },
      {
        body: { ...arms(70, 80, 105, 80), ...legs(38, 56, 6), lean: 12 },
        duration: 170,
        ease: 'Sine.easeInOut',
      },
      { body: ARMS_UP, duration: 190, ease: 'Sine.easeOut' },
      {
        body: { ...arms(70, 80, 105, 80), ...legs(38, 56, 6), lean: 12 },
        duration: 170,
        ease: 'Sine.easeInOut',
      },
      { body: ARMS_UP, duration: 190, ease: 'Sine.easeOut' },
      { duration: 160 },
      { ...UP, duration: 240 },
    ],
  },
  {
    id: 'wave',
    steps: [
      { body: armR(128, 84, 62, 78), duration: 320, ease: 'Back.easeOut' },
      { body: armR(128, 84, 18, 78), duration: 220 },
      { body: armR(128, 84, 66, 78), duration: 220 },
      { body: armR(128, 84, 18, 78), duration: 220 },
      { body: armR(128, 84, 62, 78), duration: 220 },
      { ...UP, duration: 320 },
    ],
  },
  {
    id: 'victory',
    ground: true,
    steps: [
      {
        body: { ...arms(70, 70), ...legs(30, 46, 5), lean: 10 },
        duration: 180,
        ease: 'Sine.easeOut',
      },
      { body: ARMS_UP, duration: 260, ease: 'Sine.easeInOut' },
      { duration: 240 },
      { body: arms(148, 90, 18, 90), duration: 240 },
      { body: ARMS_UP, duration: 240 },
      { ...UP, duration: 300 },
    ],
  },
  { id: 'arms_up', ground: true, steps: jump(0.35, 640, { body: ARMS_UP }) },
  {
    id: 'star',
    ground: true,
    steps: jump(0.32, 700, { body: { ...arms(138), ...legs(0, 0, 34) } }),
  },
  {
    id: 'landing',
    ground: true,
    steps: [
      { body: OPEN, y: 0.25, duration: 1 },
      { y: 0, duration: 260, ease: 'Quad.easeIn' },
      { ...KNEES, duration: 160 },
      { duration: 250 },
      { body: ARMS_UP, duration: 320, ease: 'Sine.easeInOut' },
      { duration: 400 },
      { ...UP, duration: 300 },
    ],
  },
  // Poses in the air: into the pose as she takes off, hold, and arms out for the landing.
  { id: 'pose_straight', steps: inAir(ARMS_UP) },
  // Seat drop: she sits in the air, her legs straight out in front of her.
  { id: 'pose_sit', steps: inAir({ ...SIDE, ...legs(88, 4), ...arms(-30, 20), lean: -6 }) },
  {
    id: 'pose_tuck',
    steps: inAir({ ...SIDE, ...legs(112, 128), ...arms(3, 6, 71), lean: 10, curl: 24, nod: 8 }),
  },
  {
    id: 'pose_pike',
    steps: inAir({ ...SIDE, ...legs(92, 2), ...arms(71, 4, 83), lean: 58, curl: 25, nod: 5 }),
  },
  { id: 'pose_straddle', steps: inAir({ ...legs(28, 0, 66), ...arms(118, 78), lean: 10 }) },
  // A leap along the floor, one leg in front and one behind.
  {
    id: 'pose_skip',
    steps: inAir({ ...SIDE, ...legL(72, 4), ...legR(-44, 6), ...armR(96, 20), ...armL(100, 82) }),
  },
  // Bars apparatus poses (played while hands stay gripping the bar in BarsScene).
  {
    id: 'bar_tuck',
    pivot: 'grip',
    steps: [
      {
        body: { ...BAR_GRIP_POSE, ...legs(108, 122) },
        duration: 220,
        ease: 'Quad.easeOut',
      },
      { duration: 480 },
      { body: BAR_GRIP_POSE, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_pike',
    pivot: 'grip',
    steps: [
      {
        body: { ...BAR_GRIP_POSE, ...legs(84, 6) },
        duration: 220,
        ease: 'Quad.easeOut',
      },
      { duration: 480 },
      { body: BAR_GRIP_POSE, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  // Full bars moves for Rörelselabbet (every turn pivots around GRIP_Y = the hands on the bar).
  {
    id: 'bar_swing',
    pivot: 'grip',
    steps: [
      { body: BAR_GRIP_POSE, angle: -36, duration: 360, ease: 'Sine.easeInOut' },
      { body: BAR_GRIP_POSE, angle: 36, duration: 520, ease: 'Sine.easeInOut' },
      { body: BAR_GRIP_POSE, angle: -24, duration: 460, ease: 'Sine.easeInOut' },
      { body: BAR_GRIP_POSE, angle: 0, duration: 340, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_hip_circle',
    pivot: 'grip',
    steps: [
      {
        body: { ...BAR_GRIP_POSE, ...legs(108, 122) },
        angle: -25,
        duration: 240,
        ease: 'Sine.easeOut',
      },
      {
        body: { ...BAR_GRIP_POSE, ...legs(108, 122) },
        angle: 360,
        duration: 850,
        ease: 'Sine.easeInOut',
      },
      { body: BAR_GRIP_POSE, angle: 360, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_kip',
    pivot: 'grip',
    steps: [
      {
        body: { ...BAR_GRIP_POSE, ...legs(84, 6) },
        angle: -30,
        duration: 240,
        ease: 'Sine.easeOut',
      },
      {
        body: { ...BAR_GRIP_POSE, ...legs(84, 6) },
        angle: 360,
        duration: 860,
        ease: 'Sine.easeInOut',
      },
      { body: BAR_GRIP_POSE, angle: 360, duration: 220, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_handstand',
    pivot: 'grip',
    steps: [
      { body: BAR_GRIP_POSE, angle: -30, duration: 240, ease: 'Sine.easeOut' },
      { body: BAR_GRIP_POSE, angle: 180, duration: 560, ease: 'Quad.easeOut' },
      { body: BAR_GRIP_POSE, angle: 180, duration: 420 },
      { body: BAR_GRIP_POSE, angle: 360, duration: 520, ease: 'Quad.easeIn' },
      { body: BAR_GRIP_POSE, angle: 360, duration: 120 },
    ],
  },
  {
    id: 'bar_knee_lift',
    pivot: 'grip',
    steps: [
      {
        body: { ...BAR_GRIP_POSE, ...legs(92, 96) },
        angle: 28,
        duration: 300,
        ease: 'Quad.easeOut',
      },
      {
        body: { ...BAR_GRIP_POSE, ...legs(92, 96) },
        angle: -20,
        duration: 360,
        ease: 'Sine.easeInOut',
      },
      { body: BAR_GRIP_POSE, angle: 0, duration: 300, ease: 'Sine.easeOut' },
    ],
  },
  {
    id: 'bar_release',
    pivot: 'grip',
    steps: [
      { body: BAR_GRIP_POSE, angle: -35, duration: 240, ease: 'Sine.easeOut' },
      {
        body: { ...legs(24, 0, 60), ...arms(127) },
        y: 0.34,
        angle: 0,
        duration: 360,
        ease: 'Quad.easeOut',
      },
      {
        body: { ...legs(24, 0, 60), ...arms(127) },
        y: 0.34,
        angle: 0,
        duration: 200,
      },
      { body: BAR_GRIP_POSE, y: 0, angle: 18, duration: 340, ease: 'Quad.easeIn' },
      { body: BAR_GRIP_POSE, angle: 0, duration: 240, ease: 'Sine.easeOut' },
    ],
  },
  // Släpp och fång in BarsScene (the scene lifts her 450 ms and drops her back in 450 ms): straddle
  // over the bar, then arms up into the grip and legs together before the hands reach the bar.
  {
    id: 'bar_release_flight',
    steps: [
      {
        body: { ...legs(24, 0, 64), ...arms(127) },
        duration: 240,
        ease: 'Quad.easeOut',
      },
      { duration: 260 },
      { body: BAR_GRIP_POSE, duration: 300, ease: 'Sine.easeInOut' },
      { body: BAR_GRIP_POSE, duration: 200 },
    ],
  },
  {
    id: 'bar_giant',
    pivot: 'grip',
    steps: [
      { body: BAR_GRIP_POSE, angle: -35, duration: 260, ease: 'Sine.easeOut' },
      { body: BAR_GRIP_POSE, angle: 720, duration: 1250, ease: 'Sine.easeInOut' },
      { body: BAR_GRIP_POSE, angle: 720, duration: 160 },
    ],
  },
];

// True when a move bends joints, so the gymnast needs the cut-out rig.
export function moveUsesRig(move: MoveDef): boolean {
  return move.steps.some(({ body = {} }) =>
    (Object.keys(body) as (keyof Body)[]).some((key) => body[key] !== STAND[key]),
  );
}

export function moveById(id: string): MoveDef | undefined {
  return MOVES.find((m) => m.id === id);
}
