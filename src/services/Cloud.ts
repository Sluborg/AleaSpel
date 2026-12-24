// The cloud (cloud/ in the repo): keeps a copy of the save and connects friends. The phone's own save
// is always the one that counts; without a connection, or without an address, the game is as before.
// What this phone knows about it lies beside the save, so SAVE_VERSION is not touched.
import { SaveService, type Gymnast } from './SaveService';

const URL_BASE = (import.meta.env.VITE_CLOUD_URL as string | undefined)?.replace(/\/$/, '') ?? '';
const KEY = 'aleaspel.cloud';
const SEND_AFTER = 15_000; // after the last change
const LOOK_AGAIN = 60_000; // how often the menu may ask for news
const PATIENCE = 12_000;

export interface Friend {
  id: number;
  code: string;
  state: 'friend' | 'asked' | 'asks'; // `asks`: waits for her answer
  gymnast?: Gymnast; // not for one who has not answered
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
}

export class CloudError extends Error {}

class CloudService {
  readonly on = !!URL_BASE;
  friends: Friend[] = [];
  hellos: Hello[] = [];
  private own: Own = { device: '' };
  private timer?: number;
  private asked = -Infinity;
  private listeners = new Set<() => void>();

  constructor() {
    if (!this.on) return;
    try {
      const old = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Own | null;
      if (old && typeof old.device === 'string') this.own = old;
    } catch {
      // Unreadable: the secret code brings it back.
    }
    if (!this.own.device)
      this.own.device = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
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
    return this.own.code ?? '';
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

  private keep(change: Partial<Own>): void {
    Object.assign(this.own, change);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.own));
    } catch {
      // Until the page closes.
    }
  }

  private async call<T>(method: string, path: string, body?: object, last = false): Promise<T> {
    let answer: Response;
    try {
      answer = await fetch(URL_BASE + path, {
        method,
        headers: {
          Authorization: `Bearer ${this.own.secret ?? ''}`,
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
    if (!answer.ok) throw new CloudError(got.error ?? 'server');
    return got;
  }

  private later(): void {
    if (!this.joined || this.own.moved) return;
    if (!this.own.waits) this.keep({ waits: true });
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.send(), SEND_AFTER);
  }

  private async send(last = false): Promise<void> {
    if (!this.joined || this.own.moved) return;
    window.clearTimeout(this.timer);
    const save = SaveService.own();
    const text = JSON.stringify(save);
    try {
      // A browser takes at most 64 kB from a page that is closing: a bigger save goes the usual way.
      const small = new Blob([text]).size < 60_000;
      await this.call('PUT', '/save', { device: this.own.device, save }, last && small);
      if (JSON.stringify(SaveService.own()) === text) this.keep({ waits: false });
    } catch (err) {
      if ((err as Error).message === 'moved') this.keep({ moved: true, waits: false });
      // Anything else: `waits` stays, so the next change or the next start sends it.
    }
  }

  async join(): Promise<void> {
    const { device } = this.own;
    const { secret, code } = await this.call<{ secret: string; code: string }>('POST', '/player', {
      device,
      save: SaveService.own(),
    });
    this.keep({ secret, code, waits: false, moved: false });
  }

  // The game with this secret code comes to this phone, instead of what is here. Starts the page anew.
  async bring(secret: string): Promise<void> {
    const before = this.own.secret;
    this.own.secret = secret;
    try {
      const { save, code } = await this.call<{ save: object; code: string }>('POST', '/restore', {
        device: this.own.device,
      });
      if (!SaveService.replace(save)) throw new CloudError('newer');
      this.keep({ secret, code, waits: false, moved: false });
    } catch (err) {
      this.own.secret = before;
      throw err;
    }
    location.reload();
  }

  async look(now = false): Promise<void> {
    if (!this.joined || (!now && performance.now() - this.asked < LOOK_AGAIN)) return;
    this.asked = performance.now();
    const got = await this.call<{ code: string; friends: Friend[]; hellos: Hello[] }>(
      'GET',
      '/player',
    );
    this.friends = got.friends;
    this.hellos = got.hellos;
    for (const run of this.listeners) run();
  }

  ask = (code: string) => this.call<{ state: string }>('POST', '/friend', { code });
  answer = (id: number, yes: boolean) => this.call('POST', '/friend/answer', { id, yes });
  part = (id: number) => this.call('DELETE', `/friend/${id}`);
  visit = (id: number) => this.call<{ save: unknown }>('GET', `/friend/${id}`);
  hello = (id: number, emoji: string) => this.call('POST', '/hello', { id, emoji });

  async seen(): Promise<void> {
    const id = this.hellos.at(-1)?.id;
    this.hellos = [];
    if (id) await this.call('POST', '/hello/seen', { id });
  }
}

export const Cloud = new CloudService();

// What went wrong, in her words.
export function cloudWords(err: unknown): string {
  const words: Record<string, string> = {
    away: 'Det går inte att nå internet just nu.\nProva igen om en stund!',
    code: 'Ingen har den koden. Titta en gång till!',
    self: 'Det är din egen kod!',
    secret: 'Den hemliga koden finns inte.\nTitta en gång till!',
    many: 'Det går inte att ha fler vänner nu.',
    asks: 'Det var många koder i dag.\nProva igen i morgon!',
    waiting: 'Din vän har inte tittat än.\nVänta lite med nästa!',
    friend: 'Ni är inte vänner längre.',
    off: 'Vänner är avstängt för ditt lag.\nPrata med en vuxen.',
    full: 'Det är fullt just nu. Prova igen i morgon!',
    newer: 'Ditt spel behöver bli nytt först.\nStäng det och öppna igen!',
  };
  return words[(err as Error)?.message] ?? 'Något gick fel. Prova igen om en stund!';
}
