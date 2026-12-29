// The tracks in Barr: how far from the bar the middle of the track lies, for each of the 360 degrees
// (0 is right, 90 straight down), as a share of its size. A new one is one row.
export interface Track {
  id: string;
  far: number[];
}

const DEG = Math.PI / 180;
const DEGREES = Array.from({ length: 360 }, (_, a) => a);

// Soft corners: a finger does not turn on the spot, and the track is wide.
function soft(far: number[], by: number): number[] {
  const near = Array.from({ length: by * 2 + 1 }, (_, i) => i - by);
  const share = near.map((d) => Math.exp(-2 * (d / by) ** 2));
  const all = share.reduce((a, b) => a + b, 0);
  return far.map(
    (_, a) => near.reduce((sum, d, i) => sum + far[(a + d + 360) % 360] * share[i], 0) / all,
  );
}

// `shape`: the distance for an angle from straight up, in degrees.
const track = (id: string, shape: (fromTop: number) => number, by = 8): Track => ({
  id,
  far: soft(
    DEGREES.map((a) => shape(((a + 90 + 180) % 360) - 180)),
    by,
  ),
});

// How far out a heart's edge is at this angle from straight up.
function heart(fromTop: number): number {
  const want = Math.abs(fromTop);
  for (let t = 0; t <= 180; t += 0.5) {
    const c = (n: number) => Math.cos(n * t * DEG);
    const x = 16 * Math.sin(t * DEG) ** 3;
    const y = 13 * c(1) - 5 * c(2) - 2 * c(3) - c(4) + 2;
    if (Math.atan2(x, y) / DEG >= want) return Math.hypot(x, y) / 16;
  }
  return 15 / 16;
}

export const TRACKS: Track[] = [
  track('circle', () => 1),
  track('heart', (a) => 0.7 * heart(a) + 0.33, 6),
  track('flower', (a) => 0.72 + 0.36 * Math.abs(Math.cos(2.5 * a * DEG)) ** 0.6, 7),
  track('star', (a) => 1.13 - 0.46 * Math.abs(Math.sin(2.5 * a * DEG)) ** 0.75, 7),
  track(
    'egg',
    (a) =>
      0.92 /
      Math.hypot(Math.sin(a * DEG) / 0.86, Math.cos(a * DEG) / (Math.abs(a) < 90 ? 1.16 : 0.96)),
    20,
  ),
  track(
    'square',
    (a) => 0.84 / Math.max(Math.abs(Math.sin(a * DEG)), Math.abs(Math.cos(a * DEG))),
    10,
  ),
];
