// Every move of the gymnast against her skeleton (src/data/skeleton.ts): no joint asked to go further
// than it can, no joint thrown faster than a body can, and, standing still on the floor, her weight over
// her feet. Run with `npm run check:moves`.
import { build } from 'rolldown';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = mkdtempSync(join(tmpdir(), 'moves-'));
const load = async (input) => {
  const file = join(dir, `${input.replace(/\W/g, '_')}.mjs`);
  await build({ input, output: { file, format: 'esm' }, logLevel: 'silent' });
  return import(pathToFileURL(file));
};
const { MOVES } = await load('src/data/moves.ts');
const { allowed, BODY_KEYS, STAND } = await load('src/data/skeleton.ts');
rmSync(dir, { recursive: true });

const FASTEST = {
  knee: 1300,
  hip: 1100,
  out: 900,
  raise: 1500,
  elbow: 1500,
  lean: 700,
  turn: 1000,
};
const rad = Math.PI / 180;
const wrong = [];

// Where her weight is in front of her feet (master pixels), seen from her side.
function ahead(b) {
  const down = (a, n) => [Math.sin(a * rad) * n, Math.cos(a * rad) * n];
  const feet = ['L', 'R'].map((s) => {
    const [tx, ty] = down(b[`hip${s}`], 295 * Math.cos(b[`out${s}`] * rad));
    const [sx, sy] = down(b[`hip${s}`] - b[`knee${s}`], 320);
    return { x: tx + sx, y: ty + sy, mass: (0.1 * tx) / 2 + 0.06 * (tx + sx / 2) };
  });
  const top = 324 * Math.sin(b.lean * rad);
  const arms = ['L', 'R'].reduce((sum, s) => {
    const fore = Math.cos(b[`plane${s}`] * rad);
    return sum + 0.05 * (top + Math.sin((b[`raise${s}`] - b.lean) * rad) * 200 * fore);
  }, 0);
  const mass = 0.43 * top * 0.5 + 0.2 * top * 1.3 + arms + feet[0].mass + feet[1].mass;
  const low = Math.max(feet[0].y, feet[1].y);
  const on = feet.filter((f) => f.y > low - 25).map((f) => f.x);
  // Her foot goes from the heel, a little behind the ankle, to the toes.
  return { mass, heel: Math.min(...on) - 45, toe: Math.max(...on) + 95 };
}

for (const move of MOVES) {
  let now = { ...STAND };
  let angle = 0;
  for (const [i, step] of move.steps.entries()) {
    const at = `${move.id}, step ${i + 1}`;
    angle = step.angle ?? angle;
    const next = step.body ? { ...STAND, turn: now.turn, ...step.body } : now;
    const can = allowed(next);
    for (const key of BODY_KEYS) {
      if (Math.abs(can[key] - next[key]) > 0.01)
        wrong.push(`${at}: ${key} ${next[key]}, she can ${Math.round(can[key])}`);
      const most = FASTEST[key.replace(/[LR]$/, '')];
      const speed = (Math.abs(next[key] - now[key]) / step.duration) * 1000;
      if (most && i > 0 && speed > most) wrong.push(`${at}: ${key} at ${Math.round(speed)}°/s`);
    }
    now = next;
    // Only where she stays: the next step has no pose of its own.
    const stays = move.steps[i + 1] && !move.steps[i + 1].body && !move.steps[i + 1].y;
    if (!move.ground || !stays || angle % 360 || step.y) continue;
    const { mass, heel, toe } = ahead(now);
    if (mass < heel || mass > toe)
      wrong.push(
        `${at}: her weight at ${Math.round(mass)}, her feet ${Math.round(heel)} to ${Math.round(toe)}`,
      );
  }
}
for (const line of wrong) console.log('FAIL', line);
console.log(wrong.length ? `${wrong.length} wrong` : `ALL OK, ${MOVES.length} moves`);
process.exit(wrong.length ? 1 : 0);
