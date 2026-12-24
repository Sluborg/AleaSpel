import type Phaser from 'phaser';
import { EVENTS, isEventActive } from '../data/events';
import { areaOf, TUNES, type AreaId, type Tune } from '../data/music';
import { SOUNDS, type SoundId, type Tone } from '../data/sounds';
import { localDate } from './SaveService';

// All sound is made here from data (data/music.ts, data/sounds.ts): nothing to download. Phaser
// owns the audio context: it unlocks it on the first touch and silences it when the game is hidden.
// On/off is a setting of this device, not part of the save.
const SETTING_KEY = 'aleaspel.sound';
const MUSIC_VOLUME = 0.34;
const EFFECT_VOLUME = 0.55;
const FADE = 0.8;
const RATE = 24000; // plenty for soft bells, and half the memory of 48 kHz

const SEMITONE: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function noteHz(note: string): number {
  const m = /^([a-g])([#b]?)(\d)$/i.exec(note);
  if (!m) throw new Error(`Unknown note ${note}`);
  const midi =
    12 * (Number(m[3]) + 1) +
    SEMITONE[m[1].toLowerCase()] +
    (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

function noise(ctx: BaseAudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buffer.getChannelData(0);
  let seed = 1234;
  for (let i = 0; i < d.length; i++) {
    seed = (seed * 16807) % 2147483647;
    d[i] = (seed / 2147483647) * 2 - 1;
  }
  return buffer;
}

function tone(ctx: BaseAudioContext, out: AudioNode, puff: AudioBuffer, t: Tone, start: number) {
  const at = start + (t.at ?? 0);
  const end = at + t.len;
  const soft = Math.min(t.soft ?? 0.004, t.len / 2);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, at);
  env.gain.linearRampToValueAtTime(t.vol, at + soft);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  env.connect(out);
  let into: AudioNode = env;
  if (t.band) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = t.q ?? 1;
    f.frequency.setValueAtTime(t.band[0], at);
    if (t.band[1]) f.frequency.exponentialRampToValueAtTime(t.band[1], end);
    f.connect(env);
    into = f;
  }
  let source: OscillatorNode | AudioBufferSourceNode;
  if (t.hz) {
    const o = ctx.createOscillator();
    o.type = t.wave ?? 'sine';
    o.frequency.setValueAtTime(t.hz, at);
    if (t.to) o.frequency.exponentialRampToValueAtTime(t.to, end);
    source = o;
  } else {
    const s = ctx.createBufferSource();
    s.buffer = puff;
    s.loop = true;
    source = s;
  }
  source.connect(into);
  source.start(at);
  source.stop(end + 0.02);
}

const LEADS: Record<Tune['lead'], (hz: number, vol: number) => Tone[]> = {
  glock: (hz, v) => [
    { hz, len: 1.3, vol: v },
    { hz: hz * 2.76, len: 0.25, vol: v * 0.2 },
    { hz: hz / 2, len: 0.5, vol: v * 0.25 },
  ],
  box: (hz, v) => [
    { hz, len: 1.8, vol: v * 0.9 },
    { hz: hz * 4, len: 0.35, vol: v * 0.12 },
  ],
  marimba: (hz, v) => [
    { hz, len: 0.55, vol: v },
    { hz: hz / 2, len: 0.45, vol: v * 0.5 },
    { hz: hz * 4, len: 0.08, vol: v * 0.2 },
  ],
};

// One tune as a seamless loop: the notes that ring past the end are laid over the beginning.
export async function renderTune(tune: Tune): Promise<AudioBuffer> {
  const beat = 60 / tune.bpm;
  const length = tune.chords.length * tune.beats * beat;
  const tail = 2.5;
  const ctx = new OfflineAudioContext(1, Math.ceil((length + tail) * RATE), RATE);
  const puff = noise(ctx);
  const dry = ctx.createGain();
  dry.connect(ctx.destination);
  // A small warm room.
  const echo = ctx.createDelay(1);
  echo.delayTime.value = beat * 0.75;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 1800;
  const wet = ctx.createGain();
  wet.gain.value = 0.22;
  dry.connect(echo).connect(damp).connect(wet);
  wet.connect(ctx.destination);
  wet.connect(echo);

  const time = (bar: number, b: number) => {
    const whole = Math.floor(b);
    const off = b - whole;
    const late = Math.abs(off - 0.5) < 0.01 ? (tune.swing ?? 0) * 0.5 : 0;
    return (bar * tune.beats + whole + off + late) * beat;
  };
  const play = (tones: Tone[], at: number) => tones.forEach((t) => tone(ctx, dry, puff, t, at));

  tune.chords.forEach((entry, bar) => {
    const names = entry.split(' ');
    const span = tune.beats / names.length;
    names.forEach((name, i) => {
      const m = /^([A-G][#b]?)(m?)$/.exec(name);
      if (!m) throw new Error(`Unknown chord ${name}`);
      const root = noteHz(`${m[1]}3`);
      const low = root > 200 ? root / 2 : root;
      const chord = [1, 2 ** ((m[2] ? 3 : 4) / 12), 2 ** (7 / 12)].map((r) => root * r * 2);
      play([{ hz: low, len: beat * 1.6, vol: 0.34, wave: 'triangle' }], time(bar, i * span));
      if (span === 4)
        play([{ hz: low * 1.5, len: beat, vol: 0.24, wave: 'triangle' }], time(bar, 2));
      // Plucked chord on the other beats, one string after the other like an ukulele.
      for (let b = 1; b < span; b++)
        chord.forEach((hz, n) =>
          play(
            [{ at: n * 0.018, hz, len: 0.42, vol: 0.075, wave: 'triangle' }],
            time(bar, i * span + b),
          ),
        );
    });
    if (tune.shaker)
      for (let b = 0; b < tune.beats; b += 0.5) {
        const strong = b % 1 === 0;
        const vol = strong ? 0.035 : 0.018;
        play(
          tune.shaker === 'sleigh'
            ? [
                { len: 0.14, vol: vol * 1.6, band: [7600], q: 5 },
                { hz: 5270, len: 0.12, vol: vol * 0.3 },
                { hz: 6410, len: 0.1, vol: vol * 0.25 },
              ]
            : [{ len: 0.06, vol: vol * 1.4, soft: 0.012, band: [5600] }],
          time(bar, b),
        );
      }
    let b = 0;
    for (const token of tune.melody[bar].split(' ')) {
      const [note, beats] = token.split(':');
      if (note !== '-') play(LEADS[tune.lead](noteHz(note), 0.3), time(bar, b));
      b += beats ? Number(beats) : 1;
    }
    if (Math.abs(b - tune.beats) > 0.01) throw new Error(`Bar ${bar + 1} has ${b} beats`);
  });

  const whole = (await ctx.startRendering()).getChannelData(0);
  const n = Math.round(length * RATE);
  const loop = new Float32Array(whole.subarray(0, n));
  for (let i = n; i < whole.length; i++) loop[i - n] += whole[i];
  const buffer = new AudioBuffer({ length: n, sampleRate: RATE, numberOfChannels: 1 });
  buffer.copyToChannel(loop, 0);
  return buffer;
}

class SoundService {
  private ctx?: AudioContext;
  private effects?: GainNode;
  private master?: GainNode;
  private puff?: AudioBuffer;
  private area?: AreaId;
  private playing?: { area: AreaId; source: AudioBufferSourceNode; gain: GainNode };
  private loops = new Map<AreaId, AudioBuffer>(); // the last two, newest last
  private lastEffect = -1;
  private on = true;

  constructor() {
    try {
      this.on = localStorage.getItem(SETTING_KEY) !== 'off';
    } catch {
      // private window: sound stays on
    }
  }

  get enabled(): boolean {
    return this.on;
  }

  setEnabled(on: boolean): void {
    this.on = on;
    try {
      localStorage.setItem(SETTING_KEY, on ? 'on' : 'off');
    } catch {
      // the choice lasts until the page is closed
    }
    if (on) void this.follow();
    else this.stopMusic();
  }

  // Every scene start: use the game's audio context and change tune when the area changes.
  enter(scene: Phaser.Scene): void {
    const ctx = (scene.sound as { context?: AudioContext }).context;
    if (!ctx) return; // no Web Audio on this device: a silent game
    if (ctx !== this.ctx) {
      this.ctx = ctx;
      this.puff = noise(ctx);
      this.master = ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(ctx.destination);
      this.effects = ctx.createGain();
      this.effects.gain.value = EFFECT_VOLUME;
      this.effects.connect(this.master);
      ctx.addEventListener('statechange', () => void this.follow());
    }
    const area = areaOf(scene.scene.key);
    const today = localDate();
    const event = EVENTS.find((e) => e.tune && isEventActive(e.id, today));
    this.area = area === 'meadow' ? (event?.tune ?? area) : area;
    void this.follow();
  }

  // `pitch` 2 is an octave up.
  play(id: SoundId, pitch = 1): void {
    const { ctx, effects, puff } = this;
    if (!this.on || !ctx || !effects || !puff || ctx.state !== 'running') return;
    this.lastEffect = ctx.currentTime;
    for (const t of SOUNDS[id] as Tone[])
      tone(
        ctx,
        effects,
        puff,
        { ...t, hz: t.hz && t.hz * pitch, to: t.to && t.to * pitch },
        ctx.currentTime + 0.005,
      );
  }

  // The plain button sound, unless what was tapped already made a sound of its own.
  tap(): void {
    const before = this.ctx?.currentTime ?? 0;
    window.setTimeout(() => {
      if (this.lastEffect < before - 0.05) this.play('tap');
    }, 0);
  }

  private stopMusic(): void {
    const { ctx, playing } = this;
    this.playing = undefined;
    if (!ctx || !playing) return;
    const now = ctx.currentTime;
    playing.gain.gain.cancelScheduledValues(now);
    playing.gain.gain.setValueAtTime(playing.gain.gain.value, now);
    playing.gain.gain.linearRampToValueAtTime(0, now + FADE);
    playing.source.stop(now + FADE);
  }

  private async follow(): Promise<void> {
    const { ctx, area, master } = this;
    if (!this.on || !ctx || !master || !area || ctx.state !== 'running') return;
    if (this.playing?.area === area) return;
    let loop = this.loops.get(area);
    if (!loop) {
      try {
        loop = await renderTune(TUNES[area]);
      } catch (err) {
        console.warn('Sound: could not make the music', err);
        return;
      }
    }
    this.loops.delete(area);
    this.loops.set(area, loop);
    if (this.loops.size > 2) this.loops.delete([...this.loops.keys()][0]);
    // She may have moved on, or switched the sound off, while the tune was made.
    if (this.area !== area || !this.on || this.playing?.area === area) return;
    this.stopMusic();
    const source = ctx.createBufferSource();
    source.buffer = loop;
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(MUSIC_VOLUME, ctx.currentTime + FADE);
    source.connect(gain).connect(master);
    source.start();
    this.playing = { area, source, gain };
  }
}

export const Sound = new SoundService();
