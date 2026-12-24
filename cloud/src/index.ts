// AleaSpel's cloud: keeps a copy of the save, lets friends look at each other's team, house and pets
// and leave each other one of ten pictures. A Cloudflare Worker with a D1 database (schema.sql).
// The game works without it. Tested by `npm run test:cloud`.
import { CODE_WORDS, HELLOS, isBad } from './words.ts';

export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface Env {
  DB: { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown> };
  OWNER_KEY?: string; // Stefan: everything, the secret codes too
  CHECK_KEY?: string; // the daily check: names only
  ORIGINS?: string; // the pages the game may run on, with spaces between
}
interface Player {
  id: number;
  secret: string;
  code: string;
  device: string;
  created: number;
  seen: number;
  off: number;
  day: string;
  asks: number;
}
type Json = Record<string, unknown>;

const DAY = 24 * 60 * 60 * 1000;
const MAX_SAVE = 200_000; // characters; a full save is some tens of thousands
const COPIES = 10;
const NEW_PER_DAY = 100; // new players a day in all, so that nobody can fill the database
const ASKS_PER_DAY = 20; // friend codes one player may try in a day
const MAX_FRIENDS = 50;
const HELLOS_WAITING = 3; // from one friend, until they are seen
const LETTERS = '23456789ABCDEFGHJKMNPQRSTVWXYZ'; // none that look like another

class Refuse extends Error {
  readonly status: number;
  constructor(status: number, why: string) {
    super(why);
    this.status = status;
  }
}

const day = (now: number) => new Date(now).toISOString().slice(0, 10);

function random(below: number): number {
  const limit = 2 ** 32 - (2 ** 32 % below);
  for (;;) {
    const [n] = crypto.getRandomValues(new Uint32Array(1));
    if (n < limit) return n % below;
  }
}
const newSecret = () =>
  [0, 1, 2]
    .map(() => Array.from({ length: 4 }, () => LETTERS[random(LETTERS.length)]).join(''))
    .join('-');
const newCode = () => `${CODE_WORDS[random(CODE_WORDS.length)]}-${1000 + random(9000)}`;

// As she writes it: small letters, spaces or no dash at all.
export function tidyCode(text: unknown): string {
  const t = String(text ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return t.replace(/^([A-Z]+)(\d+)$/, '$1-$2');
}
export function tidySecret(text: unknown): string {
  const t = String(text ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return t.match(/.{1,4}/g)?.join('-') ?? '';
}

async function same(given: string, wanted: string | undefined): Promise<boolean> {
  if (!wanted || wanted.length < 16) return false; // a key that is missing opens nothing
  const hash = async (s: string) =>
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([hash(given), hash(wanted)]);
  return a.reduce((diff, x, i) => diff | (x ^ b[i]), 0) === 0;
}

const isRow = (x: unknown): x is Json => !!x && typeof x === 'object' && !Array.isArray(x);
const rows = (x: unknown): Json[] => (Array.isArray(x) ? x.filter(isRow) : []);

interface Copy {
  json: string;
  names: string[];
  face: string;
}

function checkSave(save: unknown): Copy {
  if (!isRow(save) || typeof save.version !== 'number' || !rows(save.gymnasts).length)
    throw new Refuse(400, 'save');
  const json = JSON.stringify(save);
  if (json.length > MAX_SAVE) throw new Refuse(413, 'big');
  const names = [...rows(save.gymnasts), ...rows(save.pets)]
    .map((x) => x.name)
    .filter((n): n is string => typeof n === 'string' && !!n.trim())
    .map((n) => n.slice(0, 40));
  const gymnasts = rows(save.gymnasts);
  const active = gymnasts.find((g) => g.id === save.activeGymnastId) ?? gymnasts[0];
  const { id, name, outfit, looks } = active;
  const face = JSON.stringify({ id, name, outfit, looks, bests: {} });
  return { json, names: [...new Set(names)].slice(0, 100), face };
}

// The save as a friend may see it: no presents, nothing that lies in Låda, and no bad names.
function forFriends(json: string, bad: Set<string>): Json {
  const save = JSON.parse(json) as Json;
  const clean = (list: unknown, instead: string) =>
    rows(list).map((x) => {
      const name = String(x.name ?? '').slice(0, 40);
      return { ...x, name: bad.has(name) || isBad(name) ? instead : name };
    });
  return {
    version: save.version,
    gymnasts: clean(save.gymnasts, 'Gymnast'),
    pets: clean(save.pets, 'Djur'),
    furniture: rows(save.furniture).filter((f) => !f.stored),
    activeGymnastId: save.activeGymnastId,
    gym: save.gym,
    clubhouse: save.clubhouse,
    team: save.team,
    owned: save.owned,
    medals: save.medals,
  };
}

class Cloud {
  private readonly env: Env;
  private readonly now: number;
  constructor(env: Env, now: number) {
    this.env = env;
    this.now = now;
  }

  private sql(text: string, ...values: unknown[]): Statement {
    const s = this.env.DB.prepare(text);
    return values.length ? s.bind(...values) : s;
  }

  async player(secret: string): Promise<Player> {
    const p = secret
      ? await this.sql('SELECT * FROM player WHERE secret = ?', tidySecret(secret)).first<Player>()
      : null;
    if (!p) throw new Refuse(401, 'secret');
    return p;
  }

  // One statement for all names: a free account may ask the database 50 times per visit.
  private keep(player: number, { json, names, face }: Copy): Statement[] {
    return [
      this.sql(
        `INSERT INTO save (player, day, at, json) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (player, day) DO UPDATE SET at = ?3, json = ?4`,
        player,
        day(this.now),
        this.now,
        json,
      ),
      this.sql(
        `DELETE FROM save WHERE player = ?1 AND day NOT IN
         (SELECT day FROM save WHERE player = ?1 ORDER BY day DESC LIMIT ${COPIES})`,
        player,
      ),
      // A name that has been checked once, whoever had it, needs no second look.
      this.sql(
        `INSERT OR IGNORE INTO name (player, name, state, at) SELECT ?1, j.value,
         COALESCE((SELECT state FROM name WHERE name = j.value AND state <> 'new' LIMIT 1), 'new'), ?3
         FROM json_each(?2) j`,
        player,
        JSON.stringify(names),
        this.now,
      ),
      this.sql('UPDATE player SET seen = ?, face = ? WHERE id = ?', this.now, face, player),
    ];
  }

  async create(body: Json): Promise<Json> {
    const save = checkSave(body.save);
    const device = this.device(body);
    const today = await this.sql(
      'SELECT COUNT(*) AS n FROM player WHERE created > ?',
      this.now - DAY,
    ).first<{ n: number }>();
    if ((today?.n ?? 0) >= NEW_PER_DAY) throw new Refuse(429, 'full');
    for (let i = 0; ; i++) {
      const [secret, code] = [newSecret(), newCode()];
      try {
        await this.sql(
          'INSERT INTO player (secret, code, device, created, seen) VALUES (?, ?, ?, ?, ?)',
          secret,
          code,
          device,
          this.now,
          this.now,
        ).run();
      } catch (err) {
        if (i < 8) continue; // the code was taken
        throw err;
      }
      const { id } = await this.player(secret);
      await this.env.DB.batch(this.keep(id, save));
      return { secret, code };
    }
  }

  private device(body: Json): string {
    const { device } = body;
    if (typeof device !== 'string' || device.length < 8 || device.length > 64)
      throw new Refuse(400, 'device');
    return device;
  }

  // Only the phone that has the game now may save: another one would write over it.
  async save(p: Player, body: Json): Promise<Json> {
    if (this.device(body) !== p.device) throw new Refuse(409, 'moved');
    await this.env.DB.batch(this.keep(p.id, checkSave(body.save)));
    return { at: this.now };
  }

  // The game comes to this phone, and this phone saves from now on.
  async restore(p: Player, body: Json): Promise<Json> {
    const device = this.device(body);
    const last = await this.latest(p.id);
    if (!last) throw new Refuse(404, 'save');
    await this.sql(
      'UPDATE player SET device = ?, seen = ? WHERE id = ?',
      device,
      this.now,
      p.id,
    ).run();
    return { save: JSON.parse(last), code: p.code };
  }

  private async latest(player: number): Promise<string | undefined> {
    const row = await this.sql(
      'SELECT json FROM save WHERE player = ? ORDER BY day DESC LIMIT 1',
      player,
    ).first<{ json: string }>();
    return row?.json;
  }

  private async badNames(player: number): Promise<Set<string>> {
    const { results } = await this.sql(
      `SELECT name FROM name WHERE player = ? AND state = 'bad'`,
      player,
    ).all<{ name: string }>();
    return new Set(results.map((r) => r.name));
  }

  async home(p: Player): Promise<Json> {
    const { results } = await this.sql(
      `SELECT p.id, p.code, p.face, f.yes, f.a = ?1 AS mine,
       EXISTS (SELECT 1 FROM name n WHERE n.player = p.id AND n.state = 'bad'
         AND n.name = json_extract(p.face, '$.name')) AS bad
       FROM friend f JOIN player p ON p.id = CASE WHEN f.a = ?1 THEN f.b ELSE f.a END
       WHERE (f.a = ?1 OR f.b = ?1) AND p.off = 0 ORDER BY f.at`,
      p.id,
    ).all<{ id: number; code: string; face: string; yes: number; mine: number; bad: number }>();
    const hellos = await this.sql(
      `SELECT h.id, h.sender, h.emoji, h.at FROM hello h JOIN player p ON p.id = h.sender
       WHERE h.receiver = ? AND p.off = 0 ORDER BY h.id`,
      p.id,
    ).all<{ id: number; sender: number; emoji: string; at: number }>();
    const who = p.off ? [] : results;
    return {
      code: p.code,
      off: !!p.off,
      friends: who.map((f) => ({
        id: f.id,
        code: f.code,
        state: f.yes ? 'friend' : f.mine ? 'asked' : 'asks',
        // The one who is asked sees who it is; the one who asks sees nothing until there is a yes.
        ...(f.yes || !f.mine ? { gymnast: this.face(f) } : {}),
      })),
      hellos: p.off ? [] : hellos.results,
    };
  }

  private face({ face, bad }: { face: string; bad: number }): Json {
    const g = JSON.parse(face) as Json;
    return bad || isBad(String(g.name)) ? { ...g, name: 'Gymnast' } : g;
  }

  async ask(p: Player, body: Json): Promise<Json> {
    this.social(p);
    const today = day(this.now);
    const asks = p.day === today ? p.asks : 0;
    if (asks >= ASKS_PER_DAY) throw new Refuse(429, 'asks');
    await this.sql('UPDATE player SET day = ?, asks = ? WHERE id = ?', today, asks + 1, p.id).run();
    const code = tidyCode(body.code);
    if (code === p.code) throw new Refuse(400, 'self');
    const other = await this.sql(
      'SELECT * FROM player WHERE code = ? AND off = 0',
      code,
    ).first<Player>();
    if (!other) throw new Refuse(404, 'code');
    const old = await this.between(p.id, other.id);
    // Both have asked: that is a yes.
    if (old && (old.yes || old.a === other.id)) {
      if (!old.yes) await this.answer(p, { id: other.id, yes: true });
      return { state: 'friend' };
    }
    if (!old) {
      for (const id of [p.id, other.id])
        if ((await this.count(id)) >= MAX_FRIENDS) throw new Refuse(409, 'many');
      await this.sql(
        'INSERT INTO friend (a, b, at) VALUES (?, ?, ?)',
        p.id,
        other.id,
        this.now,
      ).run();
    }
    return { state: 'asked' };
  }

  private social(p: Player): void {
    if (p.off) throw new Refuse(403, 'off');
  }

  private async count(id: number): Promise<number> {
    const row = await this.sql(
      'SELECT COUNT(*) AS n FROM friend WHERE a = ?1 OR b = ?1',
      id,
    ).first<{ n: number }>();
    return row?.n ?? 0;
  }

  private between(a: number, b: number) {
    return this.sql(
      'SELECT a, b, yes FROM friend WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)',
      a,
      b,
    ).first<{ a: number; b: number; yes: number }>();
  }

  async answer(p: Player, body: Json): Promise<Json> {
    this.social(p);
    const id = Number(body.id);
    if (!body.yes) return this.part(p, id);
    // Only the one who was asked can say yes.
    await this.sql(
      'UPDATE friend SET yes = 1, at = ? WHERE a = ? AND b = ?',
      this.now,
      id,
      p.id,
    ).run();
    const now = await this.between(p.id, id);
    if (!now?.yes) throw new Refuse(404, 'friend');
    return { state: 'friend' };
  }

  // No to a question, or no longer friends.
  async part(p: Player, id: number): Promise<Json> {
    await this.env.DB.batch([
      this.sql('DELETE FROM friend WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1)', p.id, id),
      this.sql(
        'DELETE FROM hello WHERE (sender = ?1 AND receiver = ?2) OR (sender = ?2 AND receiver = ?1)',
        p.id,
        id,
      ),
    ]);
    return {};
  }

  private async friend(p: Player, id: number): Promise<Player> {
    this.social(p);
    const other = await this.sql(
      'SELECT * FROM player WHERE id = ? AND off = 0',
      id,
    ).first<Player>();
    if (!other || !(await this.between(p.id, id))?.yes) throw new Refuse(404, 'friend');
    return other;
  }

  async visit(p: Player, id: number): Promise<Json> {
    await this.friend(p, id);
    const json = await this.latest(id);
    if (!json) throw new Refuse(404, 'save');
    return { save: forFriends(json, await this.badNames(id)) };
  }

  async hello(p: Player, body: Json): Promise<Json> {
    const { id } = await this.friend(p, Number(body.id));
    if (!HELLOS.includes(String(body.emoji))) throw new Refuse(400, 'emoji');
    const waiting = await this.sql(
      'SELECT COUNT(*) AS n FROM hello WHERE sender = ? AND receiver = ?',
      p.id,
      id,
    ).first<{ n: number }>();
    if ((waiting?.n ?? 0) >= HELLOS_WAITING) throw new Refuse(429, 'waiting');
    await this.sql(
      'INSERT INTO hello (sender, receiver, emoji, at) VALUES (?, ?, ?, ?)',
      p.id,
      id,
      body.emoji,
      this.now,
    ).run();
    return {};
  }

  // She has seen them, up to and with this one.
  async seen(p: Player, body: Json): Promise<Json> {
    await this.sql(
      'DELETE FROM hello WHERE receiver = ? AND id <= ?',
      p.id,
      Number(body.id) || 0,
    ).run();
    return {};
  }

  // Everything about a player. Also what happens a year after the last visit.
  async erase(id: number): Promise<Json> {
    await this.env.DB.batch([
      this.sql('DELETE FROM hello WHERE sender = ?1 OR receiver = ?1', id),
      this.sql('DELETE FROM friend WHERE a = ?1 OR b = ?1', id),
      this.sql('DELETE FROM name WHERE player = ?', id),
      this.sql('DELETE FROM save WHERE player = ?', id),
      this.sql('DELETE FROM player WHERE id = ?', id),
    ]);
    return {};
  }

  async old(): Promise<void> {
    const { results } = await this.sql(
      'SELECT id FROM player WHERE seen < ? LIMIT 8',
      this.now - 365 * DAY,
    ).all<{ id: number }>();
    for (const { id } of results) await this.erase(id);
  }

  // The daily check: names nobody has looked at. No codes and no saves.
  async names(): Promise<Json> {
    const { results } = await this.sql(
      `SELECT player, name FROM name WHERE state = 'new' ORDER BY at LIMIT 500`,
    ).all<{ player: number; name: string }>();
    return { names: results.map((r) => ({ ...r, stopped: isBad(r.name) })) };
  }

  async judge(body: Json): Promise<Json> {
    const mark = (list: unknown, state: string) =>
      this.sql(
        'UPDATE name SET state = ? WHERE name IN (SELECT value FROM json_each(?))',
        state,
        JSON.stringify(Array.isArray(list) ? list.slice(0, 500).map(String) : []),
      );
    await this.env.DB.batch([mark(body.ok, 'ok'), mark(body.bad, 'bad')]);
    return {};
  }

  async turn(id: number, off: boolean): Promise<Json> {
    await this.sql('UPDATE player SET off = ? WHERE id = ?', off ? 1 : 0, id).run();
    return {};
  }

  // For Stefan: who has which codes.
  async players(): Promise<Json> {
    const { results } = await this.sql(
      `SELECT p.id, p.code, p.secret, p.created, p.seen, p.off,
       (SELECT GROUP_CONCAT(name, ', ') FROM name WHERE player = p.id) AS names
       FROM player p ORDER BY p.seen DESC LIMIT 1000`,
    ).all<Json>();
    return { players: results };
  }
}

export async function answer(request: Request, env: Env, now = Date.now()): Promise<Json> {
  const cloud = new Cloud(env, now);
  const { pathname } = new URL(request.url);
  const [, area, what = ''] = pathname.split('/');
  const route = `${request.method} /${area}`;
  const key = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  const body: Json = {};
  if (request.method !== 'GET' && request.method !== 'DELETE') {
    const text = await request.text();
    if (text.length > MAX_SAVE + 1000) throw new Refuse(413, 'big');
    let given: unknown;
    try {
      given = JSON.parse(text);
    } catch {
      throw new Refuse(400, 'json');
    }
    if (isRow(given)) Object.assign(body, given);
  }

  if (area === 'admin' || area === 'names') {
    const owner = await same(key, env.OWNER_KEY);
    if (!owner && !(area === 'names' && (await same(key, env.CHECK_KEY))))
      throw new Refuse(401, 'key');
    if (route === 'GET /names') return cloud.names();
    if (route === 'POST /names')
      return body.off ? cloud.turn(Number(body.off), true) : cloud.judge(body);
    if (route === 'GET /admin') return cloud.players();
    if (route === 'POST /admin') return cloud.turn(Number(body.id), !!body.off);
    if (route === 'DELETE /admin') return cloud.erase(Number(what));
    throw new Refuse(404, 'route');
  }

  if (route === 'POST /player') return cloud.create(body);
  const p = await cloud.player(key);
  switch (route) {
    case 'GET /player':
      return cloud.home(p);
    case 'DELETE /player':
      return cloud.erase(p.id);
    case 'PUT /save':
      return cloud.save(p, body);
    case 'POST /restore':
      return cloud.restore(p, body);
    case 'POST /friend':
      return what === 'answer' ? cloud.answer(p, body) : cloud.ask(p, body);
    case 'GET /friend':
      return cloud.visit(p, Number(what));
    case 'DELETE /friend':
      return cloud.part(p, Number(what));
    case 'POST /hello':
      return what === 'seen' ? cloud.seen(p, body) : cloud.hello(p, body);
  }
  throw new Refuse(404, 'route');
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? '';
    const headers: Record<string, string> = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    if ((env.ORIGINS ?? '').split(' ').includes(origin) && origin) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
      headers['Access-Control-Allow-Methods'] = 'GET, POST, PUT, DELETE';
      headers['Access-Control-Max-Age'] = '86400';
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    try {
      return Response.json(await answer(request, env), { headers });
    } catch (err) {
      if (err instanceof Refuse)
        return Response.json({ error: err.message }, { status: err.status, headers });
      console.error(err);
      return Response.json({ error: 'server' }, { status: 500, headers });
    }
  },
  async scheduled(_event: unknown, env: Env): Promise<void> {
    await new Cloud(env, Date.now()).old();
  },
};
