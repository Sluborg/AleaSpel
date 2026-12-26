// Presents: two a day that wait for her, the pile at Christmas, silver and gold. Runs the real
// services against a fake localStorage and any date. Part of `npm run test:saves`.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const out = mkdtempSync(join(tmpdir(), 'alea-gifts-'));
const entry = join(process.cwd(), 'scripts/test-gifts-entry.ts');
await build({
  configFile: false,
  logLevel: 'error',
  build: { outDir: out, minify: false, lib: { entry, formats: ['es'], fileName: 'gifts' } },
});
const manifest = JSON.parse(readFileSync('public/assets/manifest.json', 'utf-8'));
const store = new Map();
let full = false;
globalThis.localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => {
    if (full) throw new Error('full');
    store.set(k, String(v));
  },
  removeItem: (k) => void store.delete(k),
};
let run = 0;
const file = pathToFileURL(join(out, 'gifts.js')).href;
const start = () => import(`${file}?${++run}`); // as after a page load
const fresh = async (claimed) => {
  store.clear();
  full = false;
  const g = await start();
  g.SaveService.update((d) => (d.gifts.claimed = claimed));
  return g;
};
const at = (text) => new Date(text.replace(' ', 'T') + ':00');
const openAll = (g, now) => {
  const got = [];
  for (let r = g.openGift(manifest, now); r; r = g.openGift(manifest, now)) got.push(r);
  return got;
};
const ok = (name) => console.log('ok   ', name);

let g = await fresh('2027-03-01');
const waiting = (t) => g.waitingGifts(at(t));
assert.deepEqual(
  ['2027-03-01 20:00', '2027-03-02 07:59', '2027-03-02 08:00', '2027-03-02 16:00'].map(waiting),
  [0, 0, 1, 2],
);
assert.equal(waiting('2027-03-05 09:00'), 7);
ok('one comes at 8 and one at 16, and they wait');

for (const time of ['05:00', '09:00', '17:00']) {
  g = await fresh('');
  const now = at(`2027-03-02 ${time}`);
  assert.equal(g.waitingGifts(now), time === '17:00' ? 2 : 1);
  assert.equal(openAll(g, now).length, time === '17:00' ? 2 : 1);
}
ok('a new player gets as many as the menu says');

g = await fresh('2027-03-01');
assert.equal(openAll(g, at('2027-03-02 09:00')).length, 1);
g = await start();
assert.equal(waiting('2027-03-02 10:00'), 0);
assert.equal(g.nextGiftAt(at('2027-03-02 10:00')), 'klockan 16');
assert.equal(waiting('2027-03-02 16:00'), 1);
assert.equal(waiting('2027-02-20 16:00'), 0);
assert.equal(openAll(g, at('2027-03-02 17:00')).length, 1);
assert.equal(g.SaveService.get().gifts.claimed, '2027-03-02');
assert.equal(g.nextGiftAt(at('2027-03-02 17:00')), 'i morgon klockan 8');
assert.equal(waiting('2027-03-03 08:00'), 1);
ok('an opened one stays opened, after a reload and with the clock set back');

assert.equal(waiting('2027-06-01 12:00') >= 19, true);
assert.equal(waiting('2027-06-01 12:00') <= 20, true);
assert.equal(openAll(g, at('2027-06-01 12:00')).length >= 19, true);
assert.equal(waiting('2027-06-01 12:00'), 0);
assert.equal(waiting('2027-06-01 16:00'), 1);
ok('after a long time about twenty wait, then two a day again');

g = await fresh('');
assert.equal(waiting('2027-03-01 09:00'), 1);
assert.equal(openAll(g, at('2027-03-01 09:00')).length, 1);
assert.equal(waiting('2027-03-01 16:00'), 1);
g = await fresh('');
assert.equal(openAll(g, at('2027-03-01 07:00')).length, 1);
assert.equal(g.nextGiftAt(at('2027-03-01 07:01')), 'klockan 8');
assert.equal(waiting('2027-03-01 08:00'), 1);
assert.equal(waiting('2027-03-01 16:00'), 2);
ok('a new player has one at once');

g = await fresh('');
assert.equal(waiting('2027-03-01 17:00'), 2);
assert.equal(waiting('2027-03-02 00:01'), 2);
assert.equal(waiting('2027-03-02 09:00'), 3);
assert.equal(openAll(g, at('2027-03-02 09:00')).length, 3);
ok("a new player's unopened ones wait too");

g = await fresh('2027-03-22');
assert.equal(waiting('2027-03-10 12:00'), 0);
assert.equal(g.nextGiftAt(at('2027-03-10 12:00')), 'den 23 mars');
assert.equal(g.nextGiftAt(at('2027-03-21 12:00')), 'den 23 mars');
assert.equal(g.nextGiftAt(at('2027-03-22 12:00')), 'i morgon klockan 8');
ok('with the clock set back it says which day the next one comes');

g = await fresh('2026-12-23');
assert.equal(waiting('2026-12-24 07:00'), 10);
assert.equal(waiting('2026-12-27 17:00'), 18);
const jul = openAll(g, at('2026-12-27 17:00'));
assert.equal(jul.length, 18);
g = await start();
assert.equal(waiting('2026-12-27 18:00'), 0);
for (let d = 28; d < 32; d++) openAll(g, at(`2026-12-${d} 17:00`));
assert.equal(waiting('2027-01-01 08:00'), 1);
const event = new Set([
  ...g.giftEvent('2026-12-24').items,
  ...g.giftEvent('2026-12-24').gifts.also,
]);
const first = jul.map((r) => r.items[0].id);
assert.equal(new Set(first).size, 18);
assert.ok(first.every((id) => event.has(id)));
ok('Christmas: ten extra wait, each present has a new Christmas thing, the pile comes once');
assert.equal(openAll(await fresh('2026-12-23'), at('2027-01-07 07:00')).length > 0, true);

const { owned, furniture } = g.SaveService.get();
assert.equal(new Set(owned).size, owned.length);
assert.equal(new Set(furniture.map((f) => f.uid)).size, furniture.length);
ok('no clothes twice');

const n = { gold: 0, silver: 0, plain: 0 };
g = await fresh('2027-01-31');
for (let d = 0; d < 1500; d++) {
  const now = new Date(2027, 1, 1 + d, 17);
  g.SaveService.update((s) => (s.gifts.claimed = g.localDate(new Date(2027, 1, d))));
  for (let i = 0; i < 2; i++) {
    const { kind } = g.nextGift(now);
    n[kind]++;
    assert.equal(g.nextGift(now).kind, kind);
    if (d < 40)
      assert.equal(g.openGift(manifest, now).items.length, { plain: 1, silver: 2, gold: 3 }[kind]);
    else g.GiftCount.set(g.localDate(now), i + 1);
  }
}
assert.ok(
  Math.abs(n.gold / 3000 - 0.1) < 0.02 && Math.abs(n.silver / 3000 - 0.25) < 0.03,
  JSON.stringify(n),
);
ok(
  `gold ${(n.gold / 30).toFixed(1)} %, silver ${(n.silver / 30).toFixed(1)} %, with three and two things`,
);

g = await fresh('2027-03-01');
full = true;
console.error = console.warn = () => {}; // the service says so each time
assert.equal(openAll(g, at('2027-03-03 17:00')).length, 4);
ok('a phone that keeps nothing gives no endless presents');
g = await start();
assert.equal(waiting('2027-03-03 17:00'), 4);
ok('...and what was not saved is there again after a reload');
rmSync(out, { recursive: true });
