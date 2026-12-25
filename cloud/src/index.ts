// AleaSpel's cloud: keeps a copy of the save, lets friends look at each other's team, house and pets
// and leave each other one of ten pictures. A Cloudflare Worker with a D1 database (schema.sql).
// The game works without it. Tested by `npm run test:cloud`.
import { CODE_WORDS, HELLOS, isBad, isPlain } from './words.ts';

export interface Statement {
  bind(...values: unknown[]): Statement;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface Env {
  DB: { prepare(sql: string): Statement; batch(list: Statement[]): Promise<unknown> };
  OWNER_KEY?: string; // Stefan: everything, the secret codes too
  CHECK_KEY?: string; // the daily check: reads and judges names, and may shut a player off
  ORIGINS?: string; // the pages the game may run on, with spaces between
}
interface Player {
  id: number;
  secret: string;
  code: string;
  device: string;
  off: number;
}
type Json = Record<string, unknown>;

const DAY = 24 * 60 * 60 * 1000;
const MAX_SAVE = 200_000; // characters; a full save is some tens of thousands
const COPIES = 10;
const NEW_PER_DAY = 100; // new players a day in all, so that nobody can fill the database
const ASKS_PER_DAY = 20; // friend codes one player may try in a day
const MAX_FRIENDS = 50;
const HELLOS_WAITING = 3; // from one friend, until they are seen
const QUIET = 30 * DAY; // after a no or a goodbye the same player may not ask again
const MAX_NAME = 16; // as in the game (src/ui/NameInput.ts)
const MOST = { gymnasts: 12, pets: 60 }; // what the game shows of a friend (src/services/Guest.ts)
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

const tidyName = (x: unknown): string =>
  typeof x === 'string'
    ? x
        .replace(/[\s\p{C}]+/gu, ' ')
        .trim()
        .slice(0, MAX_NAME)
    : '';

interface Copy {
  json: string;
  names: string[];
  name: string; // of the gymnast she plays with
}

function checkSave(save: unknown): Copy {
  if (!isRow(save) || typeof save.version !== 'number' || !rows(save.gymnasts).length)
    throw new Refuse(400, 'save');
  const json = JSON.stringify(save);
  if (json.length > MAX_SAVE) throw new Refuse(413, 'big');
  const gymnasts = rows(save.gymnasts);
  const active = gymnasts.find((g) => g.id === save.activeGymnastId) ?? gymnasts[0];
  const names = [active, ...gymnasts, ...rows(save.pets)].map((x) => tidyName(x.name));
  return { json, names: [...new Set(names)].filter(Boolean).slice(0, 100), name: names[0] };
}

// A name as others may see it. The daily check knows best; before it has looked, only what is
// plainly a name is shown.
const shown = (name: string, state: string | null | undefined, instead: string) =>
  state === 'ok' || (state !== 'bad' && isPlain(name) && !isBad(name)) ? name : instead;

// The save as a friend may see it: no presents, nothing that lies in Låda, and no bad names.
function forFriends(json: string, states: Map<string, string>): Json {
  const save = JSON.parse(json) as Json;
  const clean = (list: unknown, most: number, instead: string) =>
    rows(list)
      .slice(0, most)
      .map((x) => {
        const name = tidyName(x.name);
        return { ...x, name: shown(name, states.get(name), instead) };
      });
  return {
    version: save.version,
    gymnasts: clean(save.gymnasts, MOST.gymnasts, 'Gymnast'),
    pets: clean(save.pets, MOST.pets, 'Djur'),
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

  // Only the phone that has the game writes (`device`), also when two do it at the same moment.
  // One statement for all names: a free account may ask the database 50 times per visit.
  private keep(player: number, device: string, { json, names, name }: Copy): Statement[] {
    const list = JSON.stringify(names);
    return [
      this.sql(
        `INSERT INTO save (player, day, at, json) SELECT ?1, ?2, ?3, ?4
         WHERE EXISTS (SELECT 1 FROM player WHERE id = ?1 AND device = ?5)
         ON CONFLICT (player, day) DO UPDATE SET at = ?3, json = ?4`,
        player,
        day(this.now),
        this.now,
        json,
        device,
      ),
      this.sql(
        `DELETE FROM save WHERE player = ?1 AND day NOT IN
         (SELECT day FROM save WHERE player = ?1 ORDER BY day DESC LIMIT ${COPIES})`,
        player,
      ),
      // Names she no longer has need no check, so nobody can fill the list with them.
      this.sql(
        `DELETE FROM name WHERE player = ?1 AND state = 'new'
         AND name NOT IN (SELECT value FROM json_each(?2))`,
        player,
        list,
      ),
      // A name that has been checked once, whoever had it, needs no second look.
      this.sql(
        `INSERT OR IGNORE INTO name (player, name, state, at) SELECT ?1, j.value,
         COALESCE((SELECT state FROM name WHERE name = j.value AND state <> 'new' LIMIT 1), 'new'), ?3
         FROM json_each(?2) j`,
        player,
        list,
        this.now,
      ),
      this.sql('UPDATE player SET seen = ?, name = ? WHERE id = ?', this.now, name, player),
    ];
  }

  // Runs until the codes it makes up are free.
  private async unique<T>(run: () => Promise<T>): Promise<T> {
    for (let i = 0; ; i++)
      try {
        return await run();
      } catch (err) {
        if (i === 8) throw err;
      }
  }

  // The answer may get lost on its way: the same phone asking again gets the player it has.
  async create(body: Json): Promise<Json> {
    const save = checkSave(body.save);
    const device = this.device(body);
    await this.unique(() =>
      this.sql(
        `INSERT INTO player (secret, code, device, created, seen) SELECT ?1, ?2, ?3, ?4, ?4
         WHERE (SELECT COUNT(*) FROM player WHERE created > ?5) < ${NEW_PER_DAY}
         AND NOT EXISTS (SELECT 1 FROM player WHERE device = ?3)`,
        newSecret(),
        newCode(),
        device,
        this.now,
        this.now - DAY,
      ).run(),
    );
    const p = await this.sql('SELECT * FROM player WHERE device = ?', device).first<Player>();
    if (!p) throw new Refuse(429, 'full');
    await this.env.DB.batch(this.keep(p.id, device, save));
    return { secret: p.secret, code: p.code };
  }

  // A new friend code; the old one leads nowhere.
  async renew(p: Player): Promise<Json> {
    const code = await this.unique(async () => {
      const next = newCode();
      await this.sql('UPDATE player SET code = ? WHERE id = ?', next, p.id).run();
      return next;
    });
    return { code };
  }

  private device(body: Json): string {
    const { device } = body;
    if (typeof device !== 'string' || device.length < 8 || device.length > 64)
      throw new Refuse(400, 'device');
    return device;
  }

  // Only the phone that has the game now may save: another one would write over it. Another phone
  // takes over when it has the latest save (`at`, from `read`), or when she chose that its own game
  // is the one that counts (`mine`).
  async save(p: Player, body: Json): Promise<Json> {
    const device = this.device(body);
    const copy = checkSave(body.save);
    const batch = this.keep(p.id, device, copy);
    if (device !== p.device) {
      const { at } = await this.latest(p.id);
      if (!body.mine && body.at !== at) throw new Refuse(409, 'moved');
      batch.unshift(
        this.sql(
          `UPDATE player SET device = ?2 WHERE id = ?1
           AND ?3 = (SELECT at FROM save WHERE player = ?1 ORDER BY day DESC LIMIT 1)`,
          p.id,
          device,
          at,
        ),
      );
      // What the other phone sent today stays as a copy of its own, after yesterday's.
      if (body.mine)
        batch.unshift(
          this.sql(
            `UPDATE save SET day = ?3 || ' ' || at WHERE player = ?1 AND day = ?2`,
            p.id,
            day(this.now),
            day(this.now - DAY),
          ),
        );
    }
    await this.env.DB.batch(batch);
    // The other phone may have saved in the same moment.
    if (device !== p.device && (await this.player(p.secret)).device !== device)
      throw new Refuse(409, 'moved');
    return { at: this.now };
  }

  // The game for another phone. Nothing changes here before that phone has it and saves.
  async read(p: Player): Promise<Json> {
    const { json, at } = await this.latest(p.id);
    return { save: JSON.parse(json), at, secret: p.secret, code: p.code };
  }

  private async latest(player: number): Promise<{ json: string; at: number }> {
    const row = await this.sql(
      'SELECT json, at FROM save WHERE player = ? ORDER BY day DESC LIMIT 1',
      player,
    ).first<{ json: string; at: number }>();
    if (!row) throw new Refuse(404, 'save');
    return row;
  }

  async home(p: Player): Promise<Json> {
    if (p.off) return { code: p.code, friends: [], hellos: [] };
    const { results } = await this.sql(
      `SELECT p.id, p.code, p.name, f.yes, f.a = ?1 AS mine,
       (SELECT state FROM name n WHERE n.player = p.id AND n.name = p.name) AS state
       FROM friend f JOIN player p ON p.id = CASE WHEN f.a = ?1 THEN f.b ELSE f.a END
       WHERE (f.a = ?1 OR f.b = ?1) AND p.off = 0 ORDER BY f.at`,
      p.id,
    ).all<{
      id: number;
      code: string;
      name: string;
      yes: number;
      mine: number;
      state: string | null;
    }>();
    const hellos = await this.sql(
      'SELECT id, sender, emoji FROM hello WHERE receiver = ? ORDER BY id',
      p.id,
    ).all<{ id: number; sender: number; emoji: string }>();
    const friends = new Set(results.filter((f) => f.yes).map((f) => f.id));
    // Who she has asked is only a code until there is a yes. Who asks her can write anything as a
    // name, so she sees it only when it has been checked.
    const nameOf = (f: (typeof results)[number]) => {
      if (f.yes) return shown(f.name, f.state, 'Gymnast');
      return !f.mine && f.state === 'ok' ? f.name : undefined;
    };
    return {
      code: p.code,
      friends: results.map((f) => ({
        id: f.id,
        code: f.code,
        state: f.yes ? 'friend' : f.mine ? 'asked' : 'asks',
        name: nameOf(f),
      })),
      hellos: hellos.results.filter((h) => friends.has(h.sender)),
    };
  }

  // The state is what became of it: `asked`, `again` (had asked before), `friend` (both have asked:
  // that is a yes) or `already`.
  async ask(p: Player, body: Json): Promise<Json> {
    this.social(p);
    const counted = await this.sql(
      `UPDATE player SET asks = CASE day WHEN ?2 THEN asks + 1 ELSE 1 END, day = ?2
       WHERE id = ?1 AND (day <> ?2 OR asks < ${ASKS_PER_DAY}) RETURNING id`,
      p.id,
      day(this.now),
    ).first();
    if (!counted) throw new Refuse(429, 'asks');
    const code = tidyCode(body.code);
    if (code === p.code) throw new Refuse(400, 'self');
    const other = await this.sql(
      'SELECT * FROM player WHERE code = ? AND off = 0',
      code,
    ).first<Player>();
    if (!other) throw new Refuse(404, 'code');
    const count = (id: string) =>
      `(SELECT COUNT(*) FROM friend WHERE a = ${id} OR b = ${id}) < ${MAX_FRIENDS}`;
    const asked = await this.sql(
      `INSERT INTO friend (a, b, at) SELECT ?1, ?2, ?3
       WHERE NOT EXISTS (SELECT 1 FROM friend WHERE (a = ?1 AND b = ?2) OR (a = ?2 AND b = ?1))
       AND NOT EXISTS (SELECT 1 FROM refusal WHERE a = ?1 AND b = ?2 AND at > ?4)
       AND ${count('?1')} AND ${count('?2')} RETURNING a`,
      p.id,
      other.id,
      this.now,
      this.now - QUIET,
    ).first();
    if (asked) return { state: 'asked' };
    const old = await this.between(p.id, other.id);
    if (old?.yes) return { state: 'already' };
    if (old?.a === p.id) return { state: 'again' };
    if (old) return this.answer(p, { id: other.id, yes: true });
    const no = await this.sql(
      'SELECT 1 FROM refusal WHERE a = ? AND b = ? AND at > ?',
      p.id,
      other.id,
      this.now - QUIET,
    ).first();
    throw new Refuse(409, no ? 'no' : 'many');
  }

  private social(p: Player): void {
    if (p.off) throw new Refuse(403, 'off');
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
    await this.env.DB.batch([
      this.sql('UPDATE friend SET yes = 1, at = ? WHERE a = ? AND b = ?', this.now, id, p.id),
      this.sql('DELETE FROM refusal WHERE a = ? AND b = ?', p.id, id),
    ]);
    const now = await this.between(p.id, id);
    if (!now?.yes) throw new Refuse(404, 'friend');
    return { state: 'friend' };
  }

  // No to a question, or no longer friends: the other one may not ask again for a while. Taking back
  // a question of her own is neither.
  async part(p: Player, id: number): Promise<Json> {
    await this.env.DB.batch([
      this.sql(
        `INSERT OR REPLACE INTO refusal (a, b, at) SELECT ?2, ?1, ?3 FROM friend
         WHERE (a = ?2 AND b = ?1) OR (a = ?1 AND b = ?2 AND yes = 1)`,
        p.id,
        id,
        this.now,
      ),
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
    const { json } = await this.latest(id);
    const { results } = await this.sql(
      `SELECT name, state FROM name WHERE player = ? AND state <> 'new'`,
      id,
    ).all<{ name: string; state: string }>();
    return { save: forFriends(json, new Map(results.map((r) => [r.name, r.state]))) };
  }

  async hello(p: Player, body: Json): Promise<Json> {
    const { id } = await this.friend(p, Number(body.id));
    const { emoji } = body;
    if (typeof emoji !== 'string' || !HELLOS.includes(emoji)) throw new Refuse(400, 'emoji');
    const sent = await this.sql(
      `INSERT INTO hello (sender, receiver, emoji, at) SELECT ?1, ?2, ?3, ?4
       WHERE (SELECT COUNT(*) FROM hello WHERE sender = ?1 AND receiver = ?2) < ${HELLOS_WAITING}
       RETURNING id`,
      p.id,
      id,
      emoji,
      this.now,
    ).first();
    if (!sent) throw new Refuse(429, 'waiting');
    return {};
  }

  // She has seen these.
  async seen(p: Player, body: Json): Promise<Json> {
    await this.sql(
      'DELETE FROM hello WHERE receiver = ? AND id IN (SELECT value FROM json_each(?))',
      p.id,
      JSON.stringify(Array.isArray(body.ids) ? body.ids.slice(0, 200).map(Number) : []),
    ).run();
    return {};
  }

  // Everything about a player. Also what happens a year after the last visit.
  async erase(id: number): Promise<Json> {
    await this.env.DB.batch([
      this.sql('DELETE FROM hello WHERE sender = ?1 OR receiver = ?1', id),
      this.sql('DELETE FROM friend WHERE a = ?1 OR b = ?1', id),
      this.sql('DELETE FROM refusal WHERE a = ?1 OR b = ?1', id),
      this.sql('DELETE FROM name WHERE player = ?', id),
      this.sql('DELETE FROM save WHERE player = ?', id),
      this.sql('DELETE FROM player WHERE id = ?', id),
    ]);
    return {};
  }

  async old(): Promise<void> {
    await this.sql('DELETE FROM refusal WHERE at < ?', this.now - QUIET).run();
    const { results } = await this.sql(
      'SELECT id FROM player WHERE seen < ? LIMIT 7',
      this.now - 365 * DAY,
    ).all<{ id: number }>();
    for (const { id } of results) await this.erase(id);
  }

  // The daily check: names nobody has looked at. No codes and no saves. One from each player at a
  // time, so that one with a hundred names does not hide the others.
  async names(): Promise<Json> {
    const { results } = await this.sql(
      `SELECT player, name FROM name WHERE state = 'new'
       ORDER BY ROW_NUMBER() OVER (PARTITION BY player ORDER BY at), at LIMIT 500`,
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
    case 'GET /save':
      return cloud.read(p);
    case 'POST /code':
      return cloud.renew(p);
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
