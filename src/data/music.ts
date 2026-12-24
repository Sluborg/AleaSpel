// The game's music as notes: all tunes are original, written for AleaSpel. A new tune is a new row;
// services/Sound.ts renders it once into a loop.
//
// `chords`: one bar per entry, two chords share the bar when there is a space ("F G").
// `melody`: one string per bar, "note:beats" with 1 beat as default and "-" as a rest.
export type AreaId = 'meadow' | 'home' | 'gym' | 'jul';

export interface Tune {
  bpm: number;
  beats: number; // per bar
  swing?: number; // 0 = straight, 0.33 = triplet feel, for the off-beats
  lead: 'glock' | 'box' | 'marimba';
  shaker?: 'shaker' | 'sleigh';
  chords: string[];
  melody: string[];
}

const MEADOW_A = ['e5 g5 c6:1.5 b5:.5', 'a5 e5 c5:2', 'f5 a5 c6:1.5 a5:.5', 'g5:3 -'];
const MEADOW_END = ['e5 g5 c6:1.5 d6:.5', 'e6 c6 a5:2', 'f5 e5 d5 b4', 'c5:3 -'];

export const TUNES: Record<AreaId, Tune> = {
  meadow: {
    bpm: 104,
    beats: 4,
    swing: 0.2,
    lead: 'glock',
    shaker: 'shaker',
    chords: [
      ...['C', 'Am', 'F', 'G', 'C', 'Am', 'F G', 'C'],
      ...['F', 'C', 'Dm', 'G', 'F', 'C', 'Dm', 'G'],
      ...['C', 'Am', 'F', 'G', 'C', 'Am', 'F G', 'C'],
    ],
    melody: [
      ...MEADOW_A,
      ...MEADOW_END,
      ...['a5:1.5 a5:.5 a5 c6', 'g5:1.5 g5:.5 g5 e5', 'f5:1.5 f5:.5 f5 a5', 'g5 a5 b5 d6'],
      ...['c6:1.5 a5:.5 f5 a5', 'g5 e5 c5:2', 'd5 e5 f5 a5', 'g5:3 -'],
      ...MEADOW_A,
      ...MEADOW_END,
    ],
  },
  home: {
    bpm: 92,
    beats: 3,
    lead: 'box',
    chords: [
      ...['F', 'Dm', 'Bb', 'C', 'F', 'Dm', 'Bb', 'C'],
      ...['F', 'Am', 'Bb', 'F', 'Gm', 'C', 'F', 'F'],
    ],
    melody: [
      ...['a5 c6 a5', 'f5:2 a5', 'bb5 d6 bb5', 'g5:3', 'a5 c6 f6', 'd6:2 a5', 'bb5 a5 g5', 'c6:3'],
      ...['a5 c6 a5', 'e5:2 c5', 'd5 f5 bb5', 'a5:3', 'g5 bb5 d6', 'c6 bb5 g5', 'f5:2 a5', 'f5:3'],
    ],
  },
  gym: {
    bpm: 122,
    beats: 4,
    lead: 'marimba',
    shaker: 'shaker',
    chords: [
      ...['G', 'Em', 'C', 'D', 'G', 'Em', 'C D', 'G'],
      ...['C', 'G', 'Am', 'D', 'C', 'G', 'Am D', 'G'],
    ],
    melody: [
      ...['d5:.5 g5:.5 b5 a5:.5 g5:.5 b5', 'e5:.5 g5:.5 b5 a5:.5 g5:.5 e5'],
      ...['c5:.5 e5:.5 g5 e5:.5 g5:.5 c6', 'a5:1.5 f#5:.5 d5:2'],
      ...['d5:.5 g5:.5 b5 a5:.5 g5:.5 b5', 'e5:.5 g5:.5 b5 d6:.5 b5:.5 g5'],
      ...['c6 g5 a5 f#5', 'g5:2 -:2'],
      ...[
        'e5 e5:.5 g5:.5 c6 g5',
        'd5 d5:.5 g5:.5 b5 g5',
        'c5 c5:.5 e5:.5 a5 e5',
        'd5:.5 f#5:.5 a5 d6:2',
      ],
      ...['e5 e5:.5 g5:.5 c6 g5', 'd5 d5:.5 g5:.5 b5 d6', 'c6 a5 f#5 a5', 'g5:3 -'],
    ],
  },
  jul: {
    bpm: 108,
    beats: 4,
    swing: 0.33,
    lead: 'glock',
    shaker: 'sleigh',
    chords: [
      ...['D', 'Bm', 'G', 'A', 'D', 'G', 'Em A', 'D'],
      ...['G', 'D', 'Em', 'A', 'G', 'D', 'Em A', 'D'],
    ],
    melody: [
      ...['f#5 a5 a5:1.5 b5:.5', 'a5 f#5 d5:2', 'g5 b5 b5:1.5 d6:.5', 'c#6:3 -'],
      ...['d6 a5 f#5 a5', 'b5:1.5 a5:.5 g5:2', 'e5 g5 e5 c#5', 'd5:3 -'],
      ...['b5 b5:.5 c#6:.5 d6 b5', 'a5 a5:.5 b5:.5 a5 f#5', 'g5 g5:.5 a5:.5 b5 g5', 'a5:3 -'],
      ...['b5 d6 g6:2', 'f#6 d6 a5:2', 'g5 b5 a5 c#6', 'd6:3 -'],
    ],
  },
};

// Which tune a scene plays. Scenes that are missing here play the one for 'home'.
const SCENE_AREA: Record<string, AreaId> = {
  MainMenu: 'meadow',
  Garden: 'meadow',
  Sky: 'meadow',
  Gym: 'gym',
  MinigameHub: 'gym',
  TeamCompetition: 'gym',
  Trampoline: 'gym',
  Beam: 'gym',
  Bars: 'gym',
  Vault: 'gym',
  Floor: 'gym',
  OrderGame: 'gym',
  TimingGame: 'gym',
  ColorMemory: 'gym',
};

export const areaOf = (scene: string): AreaId => SCENE_AREA[scene] ?? 'home';
