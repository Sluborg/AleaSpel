// Pattern templates for the finger-pattern minigames, as points in a unit square (0..1).
// Drawn on the move card and matched against the player's stroke. Adding a shape = a row.
export interface Pt {
  x: number;
  y: number;
}

export interface ShapeDef {
  id: string;
  name: string; // Swedish
  closed: boolean; // closed shapes may start anywhere along the path
  points: Pt[];
  also?: Pt[][]; // other lines that are as good, matched like `points`
  rather?: Pt[][]; // closed shapes: `also` counts only when she drew none of these instead
  // Other pictures of it that count, each as its lines. Only how it looks matters, not the order.
  looks?: Pt[][][];
  unlike?: Pt[][][]; // pictures on the way there that do not count yet
}

const poly = (...pts: [number, number][]): Pt[] => pts.map(([x, y]) => ({ x, y }));
const param = (n: number, f: (t: number) => [number, number]): Pt[] =>
  Array.from({ length: n }, (_, i) => {
    const [x, y] = f(i / (n - 1));
    return { x, y };
  });

const circle = (x: number, y: number, r: number) =>
  param(24, (t) => [x + r * Math.cos(t * Math.PI * 2), y + r * Math.sin(t * Math.PI * 2)]);
const spiral = (n: number) =>
  param(30 * n, (t) => [
    0.5 + 0.5 * (0.15 + 0.85 * t) * Math.cos(t * n * Math.PI * 2),
    0.5 + 0.5 * (0.15 + 0.85 * t) * Math.sin(t * n * Math.PI * 2),
  ]);
const oval = (w: number, h: number) =>
  param(40, (t) => [w * Math.cos(t * Math.PI * 2), h * Math.sin(t * Math.PI * 2)]);

const peaks = (n: number, h = 1): Pt[] =>
  Array.from({ length: 2 * n + 1 }, (_, i) => ({ x: i / (2 * n), y: i % 2 ? 0 : h }));
const upsideDown = (pts: Pt[]): Pt[] => pts.map((p) => ({ x: p.x, y: 1 - p.y }));
// A star drawn round its edge, with no lines through the middle; `r`: how far in between the points.
const starEdge = (r: number): Pt[] =>
  Array.from({ length: 11 }, (_, i) => {
    const a = (i * Math.PI) / 5;
    const d = i % 2 ? r : 0.5;
    return { x: 0.5 + d * Math.sin(a), y: 0.5 - d * Math.cos(a) };
  });
// A triangle, a square, a pentagon; `turn`: 0.5 puts a side at the top.
const corners = (n: number, turn: number): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = ((i + turn) * 2 * Math.PI) / n;
    return { x: 0.5 + 0.5 * Math.sin(a), y: 0.5 - 0.5 * Math.cos(a) };
  });
// A flower of five round petals; `r`: how far in between them.
const petals = (r: number): Pt[] =>
  param(81, (t) => {
    const d = r + (0.5 - r) * Math.sqrt(Math.abs(Math.cos(t * Math.PI * 5)));
    return [0.5 + d * Math.sin(t * Math.PI * 2), 0.5 - d * Math.cos(t * Math.PI * 2)];
  });
// An S as she writes it, with a hook at each end; `w` wide.
const bow = (cy: number, w: number, from: number, to: number) =>
  param(24, (t) => {
    const a = ((from + (to - from) * t) * Math.PI) / 180;
    return [0.5 + (w / 2) * Math.cos(a), cy + 0.25 * Math.sin(a)];
  });
const letterS = (w: number, hook: number) => [
  ...bow(0.25, w, -hook, -270),
  ...bow(0.75, w, -90, 180 - hook),
];

export const SHAPES: ShapeDef[] = [
  {
    id: 'circle',
    name: 'Cirkel',
    closed: true,
    points: param(40, (t) => [
      0.5 + 0.5 * Math.cos(t * Math.PI * 2 - Math.PI / 2),
      0.5 + 0.5 * Math.sin(t * Math.PI * 2 - Math.PI / 2),
    ]),
  },
  { id: 'v', name: 'V', closed: false, points: poly([0, 0], [0.5, 1], [1, 0]) },
  {
    id: 'zigzag',
    name: 'Sicksack',
    closed: false,
    points: peaks(2),
    // One more is as good, and so is one that begins at the top.
    also: [peaks(3, 0.55), peaks(3, 0.8)]
      .flatMap((l) => [l, upsideDown(l)])
      .concat([1, 0.7, 0.45].map((h) => upsideDown(peaks(2, h)))),
  },
  {
    id: 'triangle',
    name: 'Triangel',
    closed: true,
    points: poly([0.5, 0], [1, 1], [0, 1], [0.5, 0]),
  },
  {
    id: 'square',
    name: 'Fyrkant',
    closed: true,
    points: poly([0, 0], [1, 0], [1, 1], [0, 1], [0, 0]),
  },
  {
    id: 's',
    name: 'S',
    closed: false,
    points: letterS(0.7, 25),
    also: [
      letterS(0.55, 25),
      letterS(1, 25),
      letterS(0.7, 60),
      param(40, (t) => [0.5 - 0.5 * Math.sin(t * Math.PI * 2), t]), // with no hooks
    ],
  },
  {
    id: 'star',
    name: 'Stjärna',
    closed: true,
    points: poly([0.5, 0], [0.8, 1], [0, 0.38], [1, 0.38], [0.2, 1], [0.5, 0]),
    also: [0.2, 0.26, 0.32].map(starEdge),
    rather: [
      circle(0.5, 0.5, 0.5),
      ...[3, 4, 5].flatMap((n) => [corners(n, 0), corners(n, 0.5)]),
      ...[0.42, 0.36, 0.3].map(petals),
    ],
  },
  {
    id: 'heart',
    name: 'Hjärta',
    closed: true,
    points: param(40, (t) => {
      const a = t * Math.PI * 2;
      const x = 16 * Math.sin(a) ** 3;
      const y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      return [0.5 + x / 34, 0.5 - y / 34];
    }),
  },
  { id: 'peak', name: 'Topp', closed: false, points: poly([0, 1], [0.5, 0], [1, 1]) },
  {
    id: 'u',
    name: 'U',
    closed: false,
    points: param(30, (t) => [0.5 - 0.5 * Math.cos(Math.PI * t), Math.sin(Math.PI * t)]),
  },
  { id: 'l', name: 'L', closed: false, points: poly([0, 0], [0, 1], [0.75, 1]) },
  { id: 'm', name: 'M', closed: false, points: poly([0, 1], [0, 0], [0.5, 0.65], [1, 0], [1, 1]) },
  {
    id: 'wave',
    name: 'Våg',
    closed: false,
    points: param(40, (t) => [t, 0.5 - 0.45 * Math.sin(t * Math.PI * 3)]),
    also: [param(40, (t) => [t, 0.5 + 0.45 * Math.sin(t * Math.PI * 3)])], // down first
  },
  {
    id: 'diamond',
    name: 'Diamant',
    closed: true,
    points: poly([0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0.5, 0]),
  },
  {
    id: 'house',
    name: 'Hus',
    closed: false,
    points: poly([0, 1], [0, 0.4], [0.5, 0], [1, 0.4], [1, 1]),
    looks: [
      // with a floor, a low or a high roof; the same with a line under the roof
      ...[0.36, 0.55].flatMap((r) => {
        const walls = poly([0, r], [0, 1], [1, 1], [1, r]);
        const roof = poly([0, r], [0.5, 0], [1, r]);
        return [
          [walls, roof],
          [walls, roof, poly([0, r], [1, r])],
          [poly([0, 1], [0, r], [0.5, 0], [1, r], [1, 1])],
          // a wide roof, with and without a line under it
          ...[0.12, 0.25].flatMap((out) => {
            const eaves = poly([-out, r], [0.5, 0], [1 + out, r]);
            return [
              [walls, eaves],
              [walls, eaves, poly([-out, r], [1 + out, r])],
            ];
          }),
        ];
      }),
    ],
    unlike: [
      [poly([0, 0], [0, 1]), poly([1, 0], [1, 1])], // two walls
      [poly([0, 1], [0, 0], [1, 0], [1, 1])], // and a ceiling
      [poly([0, 0], [0, 1], [1, 1], [1, 0])], // or a floor
      [corners(5, 0)],
      ...[2, 2.5, 3].map((n) => [spiral(n)]),
    ],
  },
  {
    id: 'infinity',
    name: 'Åtta',
    closed: true,
    points: param(48, (t) => {
      const a = t * Math.PI * 2;
      return [0.5 + 0.5 * Math.sin(a), 0.5 + 0.3 * Math.sin(2 * a)];
    }),
    looks: [
      [circle(0.5, 0.25, 0.25), circle(0.5, 0.75, 0.25)], // standing, as she writes it
      [circle(0.5, 0.17, 0.17), circle(0.5, 0.67, 0.33)], // with a small head
      [circle(0.25, 0.5, 0.25), circle(0.75, 0.5, 0.25)],
    ],
    unlike: [[oval(0.5, 1)], [oval(1, 0.5)]],
  },
];

export const shapeById = (id: string) => SHAPES.find((s) => s.id === id) ?? SHAPES[0];
