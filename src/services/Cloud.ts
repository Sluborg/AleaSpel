// The cloud (cloud/ in the repo): keeps a copy of the save and connects friends. The phone's own save
// is always the one that counts; without a connection, or without an address, the game is as before.
// What this phone knows about it lies beside the save, so SAVE_VERSION is not touched.
import { SaveService } from './SaveService';

const URL_BASE = (import.meta.env.VITE_CLOUD_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const KEY = 'aleaspel.cloud';
const SEND_AFTER = 15_000; // after the last change
const LOOK_AGAIN = 60_000; // how often the menu may ask for news, and a save that failed is sent again
const PATIENCE = 12_000;

export interface Friend {
  id: number;
  code: string;
  state: 'friend' | 'asked' | 'asks'; // `asks`: waits for her answer
  name?: string; // not before there is a yes, or before it has been checked
}
export interface Hello {
  id: number;
  sender: number;
  emoji: string;
}
interface Own {
  device: string;
  secret?: string;
  code?: string;
  waits?: boolean; // something is not sent yet
  moved?: boolean; // another phone has the game now
  at?: number; // the save this phone was given: it takes over from the other phone with it
  earlier?: string[]; // secret codes this phone had before, if she did not write one down
}
const newDevice = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
const current = () => JSON.stringify(SaveService.own());

export class CloudError extends Error {}

class CloudService {
  readonly on = !!URL_BASE;
  friends: Friend[] = [];
  hellos: Hello[] = [];
  private own: Own = { device: '' };
  private timer?: number;
  private asked = -Infinity;
  private held = false; // another game is on its way here: nothing is sent meanwhile
  private listeners = new Set<() => void>();

  constructor() {
    if (!this.on) return;
    try {
      const old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Own | null;
      if (old && typeof old.device === 'string') this.own = old;
    } catch {
      // Unreadable: the secret code brings it back.
    }
    this.own.device ||= newDevice();
    SaveService.onChange(() => this.later());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && this.own.waits) void this.send(true);
    });
    if (this.own.waits) this.later();
  }

  get joined(): boolean {
    return !!this.own.secret;
  }
  get code(): string {
    return (this.own.code ?? '').trim();
  }
  get secret(): string {
    return this.own.secret ?? '';
  }
  get moved(): boolean {
    return !!this.own.moved;
  }
  // What waits for her: greetings and questions.
  get news(): number {
    return this.hellos.length + this.friends.filter((f) => f.state === 'asks').length;
  }

  // Calls `run` when news comes, until the returned function is called.
  listen(run: () => void): () => void {
    this.listeners.add(run);
    return () => void this.listeners.delete(run);
  }

  private tell(): void {
    for (const run of this.listeners) run();
  }

  // False: the phone did not take it, so it lasts until the page closes.
  private keep(change: Partial<Own>): boolean {
    Object.assign(this.own, change);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.own));
      return true;
    } catch {
      return false;
    }
  }

  // This phone belongs to another player from now on, or to nobody. Every time with a new name for
  // the phone, so the server never takes it for the one it was before.
  private become(next: Partial<Own>): void {
    const { secret, earlier = [] } = this.own;
    const before = secret && secret !== next.secret ? [secret] : [];
    this.friends = [];
    this.hellos = [];
    this.own = { device: newDevice() };
    this.keep({ ...next, earlier: [...earlier, ...before].slice(-5) });
    this.tell();
  }

  // `secret`: another one than this phone's.
  private async call<T>(
    method: string,
    path: string,
    body?: object,
    { last = false, secret = this.own.secret } = {},
  ): Promise<T> {
    const hers = !!secret && secret === this.own.secret;
    let answer: Response;
    try {
      answer = await fetch(URL_BASE + path, {
        method,
        headers: {
          Authorization: `Bearer ${secret ?? ''}`,
          ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
        keepalive: last,
        signal: last ? undefined : AbortSignal.timeout(PATIENCE),
      });
    } catch {
      throw new CloudError('away');
    }
    const got = (await answer.json().catch(() => ({ error: 'server' }))) as T & { error?: string };
    if (answer.ok) return got;
    // The player is erased. Her game is here as before, and she may begin again.
    if (got.error === 'secret' && hers) {
      if (secret === this.own.secret) this.become({});
      throw new CloudError('gone');
    }
    throw new CloudError(got.error ?? 'server');
  }

  private later(): void {
    if (!this.joined || this.own.moved) return;
    if (!this.own.waits) this.keep({ waits: true });
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.send(), SEND_AFTER);
  }

  private async send(last = false): Promise<void> {
    if (!this.joined || this.own.moved || this.held) return;
    await this.push({}, last).catch(() => {
      // `waits` stays: again in a while, or with the next change or start.
      if (this.own.waits) this.timer = window.setTimeout(() => void this.send(), LOOK_AGAIN);
    });
  }

  private async push(more: object = {}, last = false): Promise<void> {
    window.clearTimeout(this.timer);
    const { secret, device, at } = this.own;
    const text = current();
    const body = { device, at, save: SaveService.own(), ...more };
    // A browser takes at most 64 kB from a page that is closing: a bigger save goes the usual way.
    const small = new Blob([text]).size < 60_000;
    try {
      await this.call('PUT', '/save', body, { last: last && small });
    } catch (err) {
      if ((err as Error).message === 'moved' && this.own.device === device) {
        this.keep({ moved: true, waits: false, at: undefined });
        this.tell();
      }
      throw err;
    }
    if (this.own.secret === secret)
      this.keep({ moved: false, waits: current() !== text, at: undefined });
  }

  async join(): Promise<void> {
    this.keep({}); // the same phone if the answer is lost and she tries again
    const { device } = this.own;
    const text = current();
    const { secret, code } = await this.call<{ secret: string; code: string }>('POST', '/player', {
      device,
      save: SaveService.own(),
    });
    this.keep({ secret, code });
    if (current() !== text) this.later();
  }

  // The game with this secret code comes to this phone, instead of what is here. First it is read,
  // then it is put in place here, and only then the other phone lets go of it. Starts the page anew.
  async bring(secret = this.secret): Promise<void> {
    this.held = true;
    try {
      if (this.joined && this.own.waits && !this.own.moved) await this.push();
      // Room for the code that is written after the save: the two must never belong to different games.
      if (!this.keep({ code: this.code.padEnd(200) })) throw new CloudError('room');
      let why = await this.take(secret);
      // The other phone saved in the same moment: its latest, or else the choice she has when moved.
      for (let i = 0; i < 2 && why === 'moved'; i++)
        why = await this.take(secret).catch(() => undefined);
    } finally {
      this.keep({ code: this.code });
      this.held = false;
    }
    location.reload();
    return new Promise(() => undefined); // nothing more happens on this page
  }

  // Throws when nothing has changed. Returns what went wrong after that: it is sent later.
  private async take(secret: string): Promise<string | undefined> {
    const { save, ...game } = await this.call<{
      save: object;
      at: number;
      secret: string;
      code: string;
    }>('GET', '/save', undefined, { secret });
    const stopped = SaveService.replace(save);
    if (stopped) throw new CloudError(stopped);
    this.become({ ...game, waits: true });
    return this.push().then(
      () => undefined,
      (err: Error) => err.message,
    );
  }

  // The game on this phone is the one that counts, not the one on the other phone.
  stay = () => this.push({ mine: true });

  async look(now = false): Promise<void> {
    if (!this.joined || this.own.moved) return;
    if (!now && performance.now() - this.asked < LOOK_AGAIN) return;
    this.asked = performance.now();
    if (this.own.waits) void this.send();
    const { secret } = this.own;
    const got = await this.call<{ code: string; friends: Friend[]; hellos: Hello[] }>(
      'GET',
      '/player',
    );
    if (this.own.secret !== secret) return;
    if (got.code !== this.code) this.keep({ code: got.code });
    this.friends = got.friends;
    this.hellos = got.hellos;
    this.tell();
  }

  ask = (code: string) => this.call<{ state: string }>('POST', '/friend', { code });
  answer = (id: number, yes: boolean) => this.call('POST', '/friend/answer', { id, yes });
  part = async (id: number) => {
    await this.call('DELETE', `/friend/${id}`);
    this.friends = this.friends.filter((f) => f.id !== id);
  };
  visit = (id: number) => this.call<{ save: unknown }>('GET', `/friend/${id}`);
  hello = (id: number, emoji: string) => this.call('POST', '/hello', { id, emoji });

  // A new friend code; the old one stops working.
  async renew(): Promise<void> {
    this.keep(await this.call<{ code: string }>('POST', '/code', {}));
  }

  // She has seen these.
  async seen(hellos: Hello[]): Promise<void> {
    this.hellos = this.hellos.filter((h) => !hellos.includes(h));
    await this.call('POST', '/hello/seen', { ids: hellos.map((h) => h.id) });
  }
}

export const Cloud = new CloudService();

// What went wrong, in her words.
export function cloudWords(err: unknown): string {
  const words: Record<string, string> = {
    away: 'Det går inte att nå internet.\nProva igen om en stund!',
    code: 'Ingen har den koden.\nTitta en gång till!',
    self: 'Det är din egen kod!',
    secret: 'Den hemliga koden finns inte.\nTitta en gång till!',
    many: 'Det går inte att ha fler vänner.',
    no: 'Du kan inte fråga\nden spelaren just nu.',
    asks: 'Det var många koder i dag.\nProva igen i morgon!',
    waiting: 'Din vän har inte tittat än.\nVänta lite med nästa!',
    friend: 'Ni är inte vänner längre.',
    off: 'Vänner är avstängt för ditt lag.\nPrata med en vuxen.',
    full: 'Det är fullt just nu.\nProva igen i morgon!',
    newer: 'Ditt spel behöver bli nytt först.\nStäng det och öppna igen!',
    room: 'Det finns inte plats på telefonen.\nSpelet är som förut.',
    moved: 'Ditt lag spelar på\nen annan telefon nu.',
    gone: 'Dina vänner är borta, men ditt\nlag är kvar. Tryck på Börja!',
  };
  return words[(err as Error)?.message] ?? 'Något gick fel.\nProva igen om en stund!';
}
