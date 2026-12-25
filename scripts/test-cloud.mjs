// The cloud's server (cloud/) against a real SQLite with the same tables: `npm run test:cloud`.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker, { answer, tidyCode } from '../cloud/src/index.ts';
import { CODE_WORDS, HELLOS, isBad, isPlain } from '../cloud/src/words.ts';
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
  // As over the network: others get their turn between two questions.
  const later = () => new Promise((done) => setImmediate(done));
  return {
    bind: (...v) => prepare(sql, v),
    first: () => later().then(() => go('get') ?? null),
    all: () => later().then(() => ({ results: go('all') })),
    run: () => later().then(() => go('run')),
    now: () => go('run'),
  };
};
// All or nothing, with nobody in between.
const batch = async (list) => {
  await new Promise((done) => setImmediate(done));
  for (const s of list) s.now();
};
const env = {
  DB: { prepare, batch },
  OWNER_KEY: 'owner-key-for-the-test',
  CHECK_KEY: 'check-key-for-the-test',
  ORIGINS: 'https://sluborg.github.io http://localhost:4207',
};
const DAY = 24 * 60 * 60 * 1000;
let now = Date.UTC(2026, 11, 24, 12);

let alone = true; // the questions can only be counted for one visit at a time
const call = async (method, path, key, body) => {
  asked = 0;
  const request = new Request('https://cloud.test' + path, {
    method,
    headers: { Authorization: `Bearer ${key ?? ''}` },
    body: body && JSON.stringify(body),
  });
  const got = await answer(request, env, now);
  assert.ok(!alone || asked <= 25, `${method} ${path} asked the database ${asked} times`);
  return JSON.parse(JSON.stringify(got));
};
const refused = (status, why, promise) =>
  assert.rejects(promise, (e) => {
    assert.equal(`${e.status} ${e.message}`, `${status} ${why}`);
    return true;
  });
// All at the same time. How many got each answer.
const together = async (calls) => {
  alone = false;
  const all = await Promise.all(
    calls.map((run) =>
      run().then(
        () => 'ok',
        (e) => e.message,
      ),
    ),
  );
  alone = true;
  return all.reduce((sum, w) => ({ ...sum, [w]: (sum[w] ?? 0) + 1 }), {});
};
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

const put = (p, name, more, extra) =>
  call('PUT', '/save', p.secret, { device: p.device, save: saveOf(name, more), ...extra });
const cloudCopy = async (p) => (await call('GET', '/save', p.secret)).save;
const typed = alea.secret.toLowerCase().replaceAll('-', ' ');
const back = await call('GET', '/save', typed);
assert.equal(back.save.medals, 111);
assert.equal(back.code, alea.code);
assert.equal(back.secret, alea.secret);
now += 1000;
await put(alea, 'Alma', { medals: 112 });
ok('reading the game for a new phone changes nothing for the old one');

const next = { ...alea, device: 'the-new-phone' };
await refused(409, 'moved', put(next, 'Alma', { medals: 111 }, { at: back.at }));
assert.equal((await cloudCopy(alea)).medals, 112);
const { at } = await call('GET', '/save', alea.secret);
now += 1000;
await put(next, 'Alma', { medals: 112 }, { at });
await put(next, 'Alma', { medals: 113 }, { at }); // the first answer got lost
await refused(409, 'moved', put(alea, 'Alma', { medals: 0 }));
assert.equal((await cloudCopy(alea)).medals, 113);
ok('a new phone takes over with the latest save only, and the old one cannot write over it');

now += 1000;
await put(alea, 'Alma', { medals: 7 }, { mine: true });
assert.equal((await cloudCopy(alea)).medals, 7);
await refused(409, 'moved', put(next, 'Alma'));
const kept = db.prepare('SELECT json FROM save WHERE player = 1 ORDER BY day').all();
assert.equal(JSON.parse(kept.at(-2).json).medals, 113);
assert.equal(kept.length, 10);
now += 1000;
const both = await together([
  () => put(next, 'Alma', { medals: 8 }, { mine: true }),
  () => put(alea, 'Alma', { medals: 9 }),
]);
assert.ok(both.ok >= 1);
const { device } = db.prepare('SELECT device FROM player WHERE id = 1').get();
assert.equal((await cloudCopy(alea)).medals, device === next.device ? 8 : 9);
if (device !== alea.device) await put(alea, 'Alma', {}, { mine: true });
ok('she can go on with the game on the old phone, and what the other one sent is kept');

const again = await call('POST', '/player', '', { device: alea.device, save: saveOf('Alma') });
assert.equal(again.secret, alea.secret);
const twice = { device: 'a-slow-telephone', save: saveOf('Sara') };
await together([1, 2, 3].map(() => () => call('POST', '/player', '', twice)));
const slow = db.prepare("SELECT secret FROM player WHERE device = 'a-slow-telephone'").all();
assert.equal(slow.length, 1);
await call('DELETE', '/player', slow[0].secret);
ok('a phone that did not get the answer gets the same player again');

const home = (p) => call('GET', '/player', p.secret);
const friends = async (p) => (await home(p)).friends;
await refused(404, 'code', call('POST', '/friend', alea.secret, { code: 'KANIN-0000' }));
await refused(400, 'self', call('POST', '/friend', alea.secret, { code: alea.code }));
await call('POST', '/friend', alea.secret, { code: vera.code.toLowerCase() });
const [mine] = await friends(alea);
const [hers] = await friends(vera);
assert.equal(mine.state, 'asked');
assert.equal(mine.name, undefined);
assert.equal(hers.state, 'asks');
assert.equal(hers.name, undefined);
assert.equal(hers.code, alea.code);
await call('POST', '/names', env.CHECK_KEY, { ok: ['Alma'] });
assert.equal((await friends(vera))[0].name, 'Alma');
assert.equal((await call('POST', '/friend', alea.secret, { code: vera.code })).state, 'again');
await refused(404, 'friend', call('GET', `/friend/${mine.id}`, alea.secret));
await refused(
  404,
  'friend',
  call('POST', '/friend/answer', alea.secret, { id: mine.id, yes: true }),
);
ok('nobody sees anything until the other one has said yes, and only a checked name asks');

await call('POST', '/friend/answer', vera.secret, { id: hers.id, yes: true });
assert.equal((await call('POST', '/friend', alea.secret, { code: vera.code })).state, 'already');
const seen = (await call('GET', `/friend/${mine.id}`, alea.secret)).save;
assert.equal(seen.gymnasts[0].name, 'Vera');
assert.equal(seen.furniture.length, 1);
assert.equal(seen.gifts, undefined);
assert.ok(!JSON.stringify([seen, await home(alea)]).includes(vera.secret));
ok('friends see team, room and pets, but not presents, Låda or the secret code');

const send = (emoji) => () => call('POST', '/hello', alea.secret, { id: mine.id, emoji });
await send('heart')();
for (const bad of ['dum', ['heart'], undefined]) await refused(400, 'emoji', send(bad)());
assert.deepEqual(await together(Array.from({ length: 30 }, () => send('star'))), {
  ok: 2,
  waiting: 28,
});
const { hellos } = await home(vera);
assert.deepEqual(
  hellos.map((h) => [h.sender, h.emoji]),
  ['heart', 'star', 'star'].map((emoji) => [1, emoji]),
);
await call('POST', '/hello/seen', vera.secret, { ids: [hellos[0].id, hellos[2].id] });
await call('POST', '/hello/seen', alea.secret, { ids: [hellos[1].id] });
assert.deepEqual((await home(vera)).hellos, [hellos[1]]);
assert.deepEqual(
  HELLOS,
  DRAWN.map((h) => h.id),
);
ok('only the ready-made pictures, three at a time, and each waits until it is seen');

const bad =
  'Fuck,f u c k,fu ck,Fuuuck,KUK,Kuk1,Kukhuvud,h0ra,Hora1,Din dum,B@js,jävla katt,Jävel,Idioten';
for (const name of bad.split(',')) assert.ok(isBad(name), name);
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
  'Enigma',
  'Nigel',
  'Rappe',
  'Hatta',
  'As',
  'Nazira',
  'Minne Gerda',
])
  assert.ok(!isBad(name), name);
for (const name of ['Gymnast 1', 'Åsa-Li', 'Zoë']) assert.ok(isPlain(name), name);
for (const name of ['Ring 0701234567', 'Ida 123', 'a1b', 'x@y.se', 'Алиса', ''])
  assert.ok(!isPlain(name), name);
ok('the word filter takes bad words and leaves ordinary names');

const herName = async () => (await friends(alea))[0].name;
const strange = ['Fuck', 'Ring 0701234567', { a: 1 }, '\n\n', undefined];
for (const name of strange) {
  await put(vera, name);
  assert.equal(await herName(), 'Gymnast');
}
await put(vera, ' Anna\n\nMaria\u0000 ' + 'x'.repeat(5000));
assert.equal(await herName(), 'Anna Maria xxxxx');
await call('PUT', '/save', vera.secret, { device: vera.device, save: saveOf('Lärarn e sur') });
const { names } = await call('GET', '/names', env.CHECK_KEY);
assert.ok(names.some((n) => n.name === 'Lärarn e sur' && !n.stopped));
assert.ok(!JSON.stringify(names).includes(vera.secret));
await call('POST', '/names', env.CHECK_KEY, {
  ok: names.map((n) => n.name).filter((n) => n !== 'Lärarn e sur'),
  bad: ['Lärarn e sur'],
});
assert.equal((await call('GET', '/names', env.CHECK_KEY)).names.length, 0);
assert.equal(await herName(), 'Gymnast');
assert.equal(
  (await call('GET', `/friend/${mine.id}`, alea.secret)).save.gymnasts[0].name,
  'Gymnast',
);
const nora = await join('Lärarn e sur');
assert.equal((await call('GET', '/names', env.CHECK_KEY)).names.length, 0);
ok('a name found bad in the daily check is hidden at once, also when someone else takes it');

await call('POST', '/names', env.CHECK_KEY, { ok: ['Dick 2000'] });
await put(vera, 'Dick 2000');
assert.equal(await herName(), 'Gymnast');
await call('POST', '/names', env.CHECK_KEY, { ok: ['Dick 2000'] });
assert.equal(await herName(), 'Dick 2000');
for (let i = 0; i < 20; i++)
  await put(vera, 'Vera', {
    pets: Array.from({ length: 200 }, (_, k) => ({ name: `Djur ${i}x${k}` })),
  });
assert.equal(
  db.prepare("SELECT COUNT(*) AS n FROM name WHERE player = 2 AND state = 'new'").get().n,
  100,
);
await put(nora, 'Nora');
assert.ok(
  (await call('GET', '/names', env.CHECK_KEY)).names.slice(0, 2).some((n) => n.name === 'Nora'),
);
await put(vera, 'Vera');
ok('the check knows better than the filter, and nobody can fill it with names');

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

const ask = (p, other) => call('POST', '/friend', p.secret, { code: other.code });
const guesses = Array.from(
  { length: 120 },
  (_, i) => () => ask(nora, { code: `ANKA-${1000 + i}` }),
);
assert.deepEqual(await together(guesses), { code: 20, asks: 100 });
await refused(429, 'asks', ask(nora, alea));
now += DAY;
await ask(nora, alea);
const noraId = (await friends(alea)).find((f) => f.state === 'asks').id;
await call('POST', '/friend/answer', alea.secret, { id: noraId, yes: false });
assert.equal((await friends(nora)).length, 0);
await refused(409, 'no', ask(nora, alea));
now += 29 * DAY;
await refused(409, 'no', ask(nora, alea));
now += 2 * DAY;
await worker.scheduled({}, env);
assert.equal((await ask(nora, alea)).state, 'asked');
await call('DELETE', '/friend/1', nora.secret);
assert.equal((await ask(nora, alea)).state, 'asked');
ok('a no holds for thirty days, and a question of her own can be taken back');

assert.equal((await ask(alea, nora)).state, 'friend');
assert.equal((await friends(nora))[0].state, 'friend');
await call('POST', '/hello', nora.secret, { id: 1, emoji: 'heart' });
await call('DELETE', `/friend/${noraId}`, alea.secret);
assert.equal((await friends(nora)).length, 0);
assert.equal(
  (await home(alea)).hellos.some((h) => h.sender === noraId),
  false,
);
await refused(409, 'no', ask(nora, alea));
assert.equal((await ask(alea, nora)).state, 'asked');
assert.equal((await ask(nora, alea)).state, 'friend');
await call('DELETE', '/friend/1', nora.secret);
assert.equal((await ask(nora, alea)).state, 'asked'); // the old no went with the yes
await call('DELETE', '/friend/1', nora.secret);
await refused(409, 'no', ask(alea, nora));
now += 31 * DAY;
await together([() => ask(alea, nora), () => ask(nora, alea)]);
assert.equal((await friends(nora)).length, 1);
ok('two who ask each other are friends, and one who was removed may not ask for thirty days');

const { code: newCode } = await call('POST', '/code', alea.secret, {});
assert.notEqual(newCode, alea.code);
await refused(404, 'code', ask(vera, alea));
alea.code = newCode;
assert.equal((await home(alea)).code, newCode);
assert.equal((await ask(vera, alea)).state, 'already');
ok('with a new friend code the old one leads nowhere, and the friends stay');

now += DAY;
const crowd = [];
for (let i = 0; i < 48; i++) crowd.push(await join('Mia' + i));
for (const p of crowd) await ask(p, alea); // with Vera and Nora that is all there is room for
now += DAY;
const late = await Promise.all([1, 2, 3].map((i) => join('Sen' + i)));
assert.deepEqual(await together(late.map((p) => () => ask(p, alea))), { many: 3 });
await call('DELETE', `/friend/${noraId}`, alea.secret);
assert.deepEqual(await together(late.map((p) => () => ask(p, alea))), { ok: 1, many: 2 });
for (const p of [...crowd, ...late]) await call('DELETE', '/player', p.secret);
ok('nobody gets more than fifty friends, however many ask at once');

now += DAY;
const many = Array.from({ length: 130 }, (_, i) => () => join('Kopia' + i));
assert.deepEqual(await together(many), { ok: 100, full: 30 });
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
for (const table of ['friend', 'refusal', 'hello'])
  assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0, table);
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
