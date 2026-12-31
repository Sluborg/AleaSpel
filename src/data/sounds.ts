// Sound effects as short lists of tones and noise puffs, played by services/Sound.ts. A new sound
// is a new row. Everything is soft and rounded, and nothing sounds like a failure.
export interface Tone {
  at?: number; // seconds after the sound starts
  hz?: number; // start pitch; left out = noise
  to?: number; // end pitch (glides)
  len: number; // seconds until silent
  vol: number;
  wave?: OscillatorType; // default sine
  soft?: number; // fade-in, seconds (default 0.004)
  band?: [number, number?]; // filter centre, gliding to the second value
  q?: number;
}

const chime = (notes: number[], step: number, vol: number, len = 0.5): Tone[] =>
  notes.flatMap((hz, i) => [
    { at: i * step, hz, len, vol },
    { at: i * step, hz: hz * 3, len: len * 0.4, vol: vol * 0.16 },
  ]);
// A voice: a buzzy tone through a moving mouth.
const voice = (
  at: number,
  hz: number,
  to: number,
  len: number,
  mouth: [number, number],
  vol = 0.5,
) => ({ at, hz, to, len, vol, wave: 'sawtooth', soft: 0.03, band: mouth, q: 3 }) as Tone;

export const SOUNDS = {
  tap: [
    { hz: 620, to: 880, len: 0.09, vol: 0.32 },
    { hz: 1760, len: 0.04, vol: 0.05 },
  ],
  lift: [{ hz: 420, to: 760, len: 0.13, vol: 0.32 }],
  place: [
    { hz: 300, to: 150, len: 0.16, vol: 0.55 },
    { len: 0.05, vol: 0.1, band: [900] },
  ],
  store: [{ hz: 760, to: 300, len: 0.22, vol: 0.32 }],
  sparkle: chime([1318.5, 1568, 2093], 0.05, 0.13, 0.35),
  star1: chime([659.3], 0.1, 0.3),
  star2: chime([659.3, 784], 0.11, 0.3),
  star3: chime([659.3, 784, 1046.5], 0.11, 0.3),
  almost: [
    { hz: 440, to: 415, len: 0.22, vol: 0.24, wave: 'triangle' },
    { at: 0.17, hz: 392, to: 370, len: 0.32, vol: 0.24, wave: 'triangle' },
  ],
  coin: chime([987.8, 1318.5], 0.08, 0.26, 0.55),
  buy: chime([784, 1046.5, 1318.5, 1568], 0.075, 0.24, 0.6),
  shake: [0, 0.07, 0.14].flatMap((at) => [
    { at, len: 0.06, vol: 0.2, band: [2600] as [number] },
    { at, hz: 240, to: 190, len: 0.06, vol: 0.3 },
  ]),
  // A tap on a present: a knock and a spark, higher for every tap.
  spark: [
    { hz: 210, to: 150, len: 0.09, vol: 0.38 },
    { len: 0.16, vol: 0.09, band: [4200, 7500] },
    ...chime([784, 1174.7], 0.045, 0.17, 0.3),
  ],
  // The present turns into silver, and then into gold.
  silver: [
    { len: 0.4, vol: 0.16, soft: 0.25, band: [700, 6500] },
    ...chime([659.3, 830.6, 987.8, 1318.5], 0.06, 0.2, 0.7).map((t) => ({
      ...t,
      at: t.at! + 0.12,
    })),
  ],
  gold: [
    { len: 0.5, vol: 0.2, soft: 0.3, band: [500, 7500] },
    { hz: 130.8, to: 261.6, len: 0.5, vol: 0.3, wave: 'triangle' },
    ...chime([784, 987.8, 1174.7, 1568, 1975.5, 2349.3], 0.055, 0.2, 0.9).map((t) => ({
      ...t,
      at: t.at! + 0.16,
    })),
  ],
  fanfare: [
    { len: 0.6, vol: 0.14, soft: 0.2, band: [900, 7000] },
    ...chime([523.3, 523.3, 659.3, 784], 0.11, 0.24, 0.4),
    ...chime([1046.5, 1318.5, 1568], 0, 0.18, 1.5).map((t) => ({ ...t, at: 0.46 })),
    ...chime([2093, 2349.3, 2637, 3136], 0.07, 0.07, 0.5).map((t) => ({ ...t, at: t.at! + 0.6 })),
  ],
  gift: [
    { len: 0.5, vol: 0.12, soft: 0.2, band: [900, 6000] },
    ...chime([523.3, 659.3, 784, 1046.5, 1318.5, 1568], 0.07, 0.24, 0.9),
  ],
  win: [
    ...chime([523.3, 523.3, 523.3, 659.3], 0.13, 0.26, 0.4),
    ...chime([784, 1046.5, 1318.5], 0, 0.2, 1.4).map((t) => ({ ...t, at: 0.56 })),
  ],
  done: chime([523.3, 659.3, 784], 0.12, 0.26, 0.7),
  boing: [{ hz: 170, to: 520, len: 0.34, vol: 0.5, wave: 'triangle' }],
  whoosh: [{ len: 0.45, vol: 0.22, soft: 0.15, band: [500, 2200] }],
  thud: [
    { hz: 150, to: 70, len: 0.2, vol: 0.6 },
    { len: 0.09, vol: 0.12, band: [500] },
  ],
  munch: [0, 0.17, 0.34].flatMap((at) => [
    { at, len: 0.08, vol: 0.32, band: [1500, 700] as [number, number], q: 1.5 },
    { at, hz: 200, to: 140, len: 0.07, vol: 0.2 },
  ]),
  brush: [{ len: 0.2, vol: 0.14, soft: 0.07, band: [3000, 4200] }],
  cat: [voice(0, 480, 760, 0.16, [900, 1900]), voice(0.13, 760, 430, 0.42, [1900, 800])],
  dog: [voice(0, 330, 190, 0.15, [700, 450], 0.9), voice(0.24, 350, 190, 0.17, [750, 450], 0.9)],
  rabbit: [
    { hz: 900, to: 1250, len: 0.09, vol: 0.2, soft: 0.02 },
    { at: 0.13, hz: 1000, to: 1400, len: 0.1, vol: 0.2, soft: 0.02 },
  ],
  guinea: [0, 0.2, 0.38].map((at) => ({ at, hz: 900, to: 1900, len: 0.17, vol: 0.18, soft: 0.04 })),
  hamster: [0, 0.08, 0.16, 0.24].map((at) => ({ at, hz: 1900, to: 2300, len: 0.06, vol: 0.13 })),
  pony: [0, 0.12, 0.24, 0.36, 0.48].map((at, i) =>
    voice(at, 760 - i * 70, 620 - i * 70, 0.15, [1500, 1000], 0.5 - i * 0.05),
  ),
  reindeer: [
    voice(0, 300, 240, 0.2, [700, 450], 0.7),
    voice(0.26, 280, 210, 0.26, [650, 400], 0.7),
  ],
  capybara: [0, 0.16, 0.32].map((at) => ({
    at,
    hz: 620,
    to: 980,
    len: 0.13,
    vol: 0.16,
    soft: 0.03,
  })),
  roundcat: [voice(0, 360, 560, 0.2, [800, 1500]), voice(0.18, 560, 330, 0.5, [1500, 650])],
  llama: [voice(0, 420, 380, 0.32, [900, 700], 0.7), voice(0.3, 380, 300, 0.34, [700, 500], 0.6)],
} satisfies Record<string, Tone[]>;

export type SoundId = keyof typeof SOUNDS;
