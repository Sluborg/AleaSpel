// The cloud's server (cloud/) against a real SQLite with the same tables: `npm run test:cloud`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { answer, tidyCode } from '../cloud/src/index.ts';
import { CODE_WORDS, HELLOS, isBad } from '../cloud/src/words.ts';
import { HELLOS as DRAWN } from '../src/data/hellos.ts';

const db = new DatabaseSync(':memory:');
db.exec(readFileSync('cloud/schema.sql', 'utf-8'));
let asked = 0; // a free account may ask the database 50 times per visit
// D1 as the server uses it.
const prepare = (sql, values = []) => {
  const go = (how) => {
    asked++;
    return db.prepare(sql)[how](...values);
  };
  return {
    bind: (...v) => prepare(sql, v),
    first: async () => go('get') ?? null,
    all: async () => ({ results: go('all') }),
    run: async () => go('run'),
  };
};
const batch = async (list) => {
  for (const s of list) await s.run();
};
const env = {
  DB: { prepare, batch },
  OWNER_KEY: 'owner-key-for-the-test',
  CHECK_KEY: 'check-key-for-the-test',
  ORIGINS: 'https://sluborg.github.io http://localhost:4207',
};
const DAY = 24 * 60 * 60 * 1000;
let now = Date.UTC(2026, 11, 24, 12);

const call = async (method, path, key, body) => {
  asked = 0;
  const request = new Request('https://cloud.test' + path, {
    method,
    headers: { Authorization: `Bearer ${key ?? ''}` },
    body: body && JSON.stringify(body),
  });
  const got = await answer(request, env, now);
  assert.ok(asked <= 25, `${method} ${path} asked the database ${asked} times`);
  return JSON.parse(JSON.stringify(got));
};
const refused = (status, why, promise) =>
  assert.rejects(promise, (e) => {
    assert.equal(`${e.status} ${e.message}`, `${status} ${why}`);
    return true;
  });
const ok = (name) => console.log('ok   ', name);

const saveOf = (name, more = {}) => ({
  version: 16,
  gymnasts: [{ id: 'g1', name, outfit: { onepiece: { item: 'leotard_basic' } }, bests: {} }],
  pets: [{ id: 'p1', name: 'Morris', species: 'cat' }],
  furniture: [
    { uid: 'a', def: 'bed', x: 1, y: 2 },
    { uid: 'b', def: 'sofa', x: 0, y: 0, stored: true },
  ],
  activeGymnastId: 'g1',
  medals: 5,
  owned: [],
  gifts: { claimed: '2026-12-24' },
  ...more,
});
const join = async (name, device = `phone-of-${name}`) => ({
  ...(await call('POST', '/player', '', { device, save: saveOf(name) })),
  device,
});

const alea = await join('Alma');
const vera = await join('Vera');
assert.match(alea.secret, /^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
assert.match(alea.code, /^[A-Z]+-\d{4}$/);
assert.equal(new Set(CODE_WORDS).size, CODE_WORDS.length);
assert.equal(tidyCode(' kanin 4821 '), 'KANIN-4821');
ok('a new player gets a secret code and a friend code');

for (let i = 0; i < 12; i++) {
  now += DAY;
  await call('PUT', '/save', alea.secret, {
    device: alea.device,
    save: saveOf('Alma', { medals: i }),
  });
  await call('PUT', '/save', alea.secret, {
    device: alea.device,
    save: saveOf('Alma', { medals: 100 + i }),
  });
}
const copies = db.prepare('SELECT * FROM save WHERE player = 1 ORDER BY day').all();
assert.equal(copies.length, 10);
assert.equal(JSON.parse(copies.at(-1).json).medals, 111);
ok('the last save of each day is kept, for ten days');

await refused(400, 'save', call('PUT', '/save', alea.secret, { device: alea.device, save: {} }));
await refused(
  413,
  'big',
  call('PUT', '/save', alea.secret, {
    device: alea.device,
    save: saveOf('Alma', { owned: ['x'.repeat(200_000)] }),
  }),
);
await refused(401, 'secret', call('GET', '/player', 'AAAA-BBBB-CCCC'));
await refused(401, 'secret', call('GET', '/player', ''));
await refused(401, 'secret', call('GET', '/player', alea.code));
ok('no save without the secret code, and only what looks like one');

const typed = alea.secret.toLowerCase().replaceAll('-', ' ');
const back = await call('POST', '/restore', typed, { device: 'the-new-phone' });
assert.equal(back.save.medals, 111);
assert.equal(back.code, alea.code);
await refused(
  409,
  'moved',
  call('PUT', '/save', alea.secret, { device: alea.device, save: saveOf('Alma', { medals: 0 }) }),
);
alea.device = 'the-new-phone';
await call('PUT', '/save', alea.secret, { device: alea.device, save: saveOf('Alma') });
ok('the secret code moves the game to a new phone, and the old one cannot write over it');

const home = (p) => call('GET', '/player', p.secret);
const friends = async (p) => (await home(p)).friends;
await refused(404, 'code', call('POST', '/friend', alea.secret, { code: 'KANIN-0000' }));
await refused(400, 'self', call('POST', '/friend', alea.secret, { code: alea.code }));
await call('POST', '/friend', alea.secret, { code: vera.code.toLowerCase() });
const [mine] = await friends(alea);
const [hers] = await friends(vera);
assert.equal(mine.state, 'asked');
assert.equal(mine.gymnast, undefined);
assert.equal(hers.state, 'asks');
assert.equal(hers.gymnast.name, 'Alma');
await refused(404, 'friend', call('GET', `/friend/${mine.id}`, alea.secret));
await refused(
  404,
  'friend',
  call('POST', '/friend/answer', alea.secret, { id: mine.id, yes: true }),
);
ok('nobody sees anything until the other one has said yes');

await call('POST', '/friend/answer', vera.secret, { id: hers.id, yes: true });
const seen = (await call('GET', `/friend/${mine.id}`, alea.secret)).save;
assert.equal(seen.gymnasts[0].name, 'Vera');
assert.equal(seen.furniture.length, 1);
assert.equal(seen.gifts, undefined);
assert.ok(!JSON.stringify([seen, await home(alea)]).includes(vera.secret));
ok('friends see team, room and pets, but not presents, Låda or the secret code');

await call('POST', '/hello', alea.secret, { id: mine.id, emoji: 'heart' });
await refused(400, 'emoji', call('POST', '/hello', alea.secret, { id: mine.id, emoji: 'dum' }));
await call('POST', '/hello', alea.secret, { id: mine.id, emoji: 'star' });
await call('POST', '/hello', alea.secret, { id: mine.id, emoji: 'paw' });
await refused(429, 'waiting', call('POST', '/hello', alea.secret, { id: mine.id, emoji: 'paw' }));
const { hellos } = await home(vera);
assert.deepEqual(
  hellos.map((h) => [h.sender, h.emoji]),
  [1, 1, 1].map((id, i) => [id, ['heart', 'star', 'paw'][i]]),
);
await call('POST', '/hello/seen', vera.secret, { id: hellos[1].id });
assert.equal((await home(vera)).hellos.length, 1);
assert.deepEqual(
  HELLOS,
  DRAWN.map((h) => h.id),
);
ok('only the ready-made pictures, three at a time');

for (const name of ['Fuck', 'f u c k', 'Fuuuck', 'KUK', 'h0ra', 'Din dum', 'B@js', 'jävla katt'])
  assert.ok(isBad(name), name);
for (const name of [
  'Thora',
  'Fanny',
  'Killen',
  'Kisse',
  'Dumbo',
  'Fia',
  'Assar',
  'Döris',
  'Sporre',
  'Slutis',
  'Morris',
  'Gymnast 1',
  'Åsa-Li',
  'Essex',
  'Hoppsan',
  'Kukri',
])
  assert.ok(!isBad(name), name);
ok('the word filter takes bad words and leaves ordinary names');

await call('PUT', '/save', vera.secret, { device: vera.device, save: saveOf('Fuck') });
assert.equal((await friends(alea))[0].gymnast.name, 'Gymnast');
await call('PUT', '/save', vera.secret, { device: vera.device, save: saveOf('Lärarn e sur') });
const { names } = await call('GET', '/names', env.CHECK_KEY);
assert.ok(names.some((n) => n.name === 'Lärarn e sur' && !n.stopped));
assert.ok(!JSON.stringify(names).includes(vera.secret));
await call('POST', '/names', env.CHECK_KEY, {
  ok: names.map((n) => n.name).filter((n) => n !== 'Lärarn e sur'),
  bad: ['Lärarn e sur'],
});
assert.equal((await call('GET', '/names', env.CHECK_KEY)).names.length, 0);
assert.equal((await friends(alea))[0].gymnast.name, 'Gymnast');
assert.equal(
  (await call('GET', `/friend/${mine.id}`, alea.secret)).save.gymnasts[0].name,
  'Gymnast',
);
const nora = await join('Lärarn e sur');
assert.equal((await call('GET', '/names', env.CHECK_KEY)).names.length, 0);
ok('a name found bad in the daily check is hidden at once, also when someone else takes it');

await refused(401, 'key', call('GET', '/names', alea.secret));
await refused(401, 'key', call('GET', '/admin', env.CHECK_KEY));
await assert.rejects(answer(new Request('https://x/admin'), { ...env, OWNER_KEY: undefined }));
const { players } = await call('GET', '/admin', env.OWNER_KEY);
assert.equal(players.find((p) => p.id === 1).secret, alea.secret);
assert.match(players.find((p) => p.id === 1).names, /Alma/);
ok('the owner can look up the codes, the daily check cannot');

await call('POST', '/names', env.CHECK_KEY, { off: 2 });
assert.equal((await friends(alea)).length, 0);
assert.equal((await home(alea)).hellos.length, 0);
await refused(404, 'friend', call('GET', `/friend/${mine.id}`, alea.secret));
await refused(403, 'off', call('POST', '/friend', vera.secret, { code: nora.code }));
await call('PUT', '/save', vera.secret, { device: vera.device, save: saveOf('Vera') });
await call('POST', '/admin', env.OWNER_KEY, { id: 2, off: false });
assert.equal((await friends(alea)).length, 1);
ok('a player who is shut off is gone for the others, still saves, and can come back');

for (let i = 0; i < 25; i++)
  await call('POST', '/friend', nora.secret, { code: 'X-1' }).catch(() => 0);
await refused(429, 'asks', call('POST', '/friend', nora.secret, { code: alea.code }));
now += DAY;
await call('POST', '/friend', nora.secret, { code: alea.code });
const noraId = (await friends(alea)).find((f) => f.state === 'asks').id;
await call('POST', '/friend/answer', alea.secret, { id: noraId, yes: false });
assert.equal((await friends(nora)).length, 0);
await call('POST', '/friend', nora.secret, { code: alea.code });
await call('POST', '/friend', alea.secret, { code: nora.code });
assert.equal((await friends(nora))[0].state, 'friend');
await call('DELETE', `/friend/${noraId}`, alea.secret);
assert.equal((await friends(nora)).length, 0);
ok('no is no, two who ask each other are friends, and codes cannot be guessed all day');

now += DAY;
for (let i = 0; i < 100; i++) await join('Kopia' + i);
await refused(429, 'full', join('En till'));
ok('nobody can fill the database with players');

const nowThen = now;
now += 200 * DAY;
await call('PUT', '/save', alea.secret, { device: alea.device, save: saveOf('Alma') });
await call('DELETE', '/player', nora.secret);
await refused(401, 'secret', home(nora));
db.prepare('UPDATE player SET seen = ? WHERE id > 1').run(Date.now() - 400 * DAY);
db.prepare('UPDATE player SET seen = ? WHERE id = 1').run(Date.now());
for (let i = 0; i < 20; i++) await worker.scheduled({}, env);
for (const table of ['save', 'name'])
  assert.deepEqual(
    db
      .prepare(`SELECT DISTINCT player FROM ${table}`)
      .all()
      .map((r) => r.player),
    [1],
  );
assert.equal(db.prepare('SELECT COUNT(*) AS n FROM friend').get().n, 0);
assert.ok(now > nowThen);
ok('a player who leaves, or has been away for a year, leaves nothing behind');

const visit = (origin, method = 'GET') =>
  worker.fetch(
    new Request('https://x/player', {
      method,
      headers: { Origin: origin, Authorization: `Bearer ${alea.secret}` },
    }),
    env,
  );
const good = await visit('https://sluborg.github.io');
assert.equal(good.headers.get('Access-Control-Allow-Origin'), 'https://sluborg.github.io');
assert.equal((await good.json()).code, alea.code);
assert.equal(
  (await visit('https://elsewhere.example')).headers.get('Access-Control-Allow-Origin'),
  null,
);
assert.equal((await visit('https://sluborg.github.io', 'OPTIONS')).status, 204);
const wrong = await worker.fetch(new Request('https://x/player'), env);
assert.equal(wrong.status, 401);
ok('only the game may call it from a page');
