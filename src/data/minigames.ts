// Minigames and moves as data. A move is a pattern (see gestureShapes.ts) the player draws
// while the gymnast is in the air; the score depends on how accurately it was drawn.
export interface MoveDef {
  id: string;
  name: string; // Swedish
  shape: string; // shape id from gestureShapes.ts
  difficulty: 1 | 2 | 3; // stars at stake
  // No 'twist': a turn around the long axis cannot be shown on a flat 2D figure.
  pose: 'tuck' | 'pike' | 'straddle' | 'flip' | 'straight' | 'sit' | 'skip';
  // Not a jump: what she does standing on the beam (data/moves.ts).
  stand?: 'balance' | 'arabesque' | 'leg_lift' | 'squat';
  // flip: how she turns (data/moves.ts). Without it a somersault, curled up in the air.
  turn?: 'salto_back' | 'cartwheel' | 'round_off' | 'handspring' | 'roll';
}

export const MOVES: MoveDef[] = [
  { id: 'straight_jump', name: 'Rakt hopp', shape: 'triangle', difficulty: 1, pose: 'straight' },
  { id: 'tuck', name: 'Grupperat hopp', shape: 'circle', difficulty: 1, pose: 'tuck' },
  { id: 'seat_drop', name: 'Sittstuds', shape: 'u', difficulty: 1, pose: 'sit' },
  { id: 'back_drop', name: 'Ryggstuds', shape: 'wave', difficulty: 2, pose: 'straight' },
  { id: 'pike', name: 'Pikhopp', shape: 'v', difficulty: 2, pose: 'pike' },
  { id: 'straddle', name: 'Grenhopp', shape: 'zigzag', difficulty: 2, pose: 'straddle' },
  { id: 'split_jump', name: 'Spagathopp', shape: 's', difficulty: 2, pose: 'straddle' },
  { id: 'front_flip', name: 'Frivolt', shape: 'heart', difficulty: 3, pose: 'flip' },
  { id: 'star_jump', name: 'Stjärnhopp', shape: 'star', difficulty: 3, pose: 'straddle' },
  {
    id: 'back_flip',
    name: 'Bakåtvolt',
    shape: 'infinity',
    difficulty: 3,
    pose: 'flip',
    turn: 'salto_back',
  },
  // Beam
  {
    id: 'balance',
    name: 'Balans',
    shape: 'peak',
    difficulty: 1,
    pose: 'straight',
    stand: 'balance',
  },
  { id: 'squat', name: 'Knäböj', shape: 'house', difficulty: 1, pose: 'tuck', stand: 'squat' },
  { id: 'leap', name: 'Språng', shape: 'm', difficulty: 2, pose: 'straddle' },
  {
    id: 'arabesque',
    name: 'Arabesk',
    shape: 'v',
    difficulty: 2,
    pose: 'straight',
    stand: 'arabesque',
  },
  {
    id: 'leg_lift',
    name: 'Benlyft',
    shape: 's',
    difficulty: 2,
    pose: 'straight',
    stand: 'leg_lift',
  },
  { id: 'beam_jump', name: 'Saxhopp', shape: 'zigzag', difficulty: 2, pose: 'straddle' },
  {
    id: 'cartwheel',
    name: 'Hjul',
    shape: 'circle',
    difficulty: 2,
    pose: 'flip',
    turn: 'cartwheel',
  },
  { id: 'beam_flip', name: 'Volt på bommen', shape: 'heart', difficulty: 3, pose: 'flip' },
  { id: 'dismount', name: 'Avhopp', shape: 'star', difficulty: 3, pose: 'flip' },
  // Bars
  { id: 'swing', name: 'Sväng', shape: 'circle', difficulty: 1, pose: 'straight' },
  { id: 'hip_circle', name: 'Bukomsväng', shape: 'u', difficulty: 1, pose: 'tuck' },
  { id: 'kip', name: 'Kipp', shape: 'v', difficulty: 2, pose: 'pike' },
  { id: 'handstand', name: 'Handstående', shape: 'l', difficulty: 2, pose: 'straight' },
  { id: 'knee_lift', name: 'Knälyft', shape: 's', difficulty: 2, pose: 'tuck' },
  { id: 'release', name: 'Släpp och fång', shape: 'zigzag', difficulty: 3, pose: 'straddle' },
  { id: 'giant', name: 'Jättesväng', shape: 'heart', difficulty: 3, pose: 'flip' },
  { id: 'flyaway', name: 'Flygande avhopp', shape: 'infinity', difficulty: 3, pose: 'flip' },
  { id: 'bar_dismount', name: 'Avhopp', shape: 'star', difficulty: 3, pose: 'flip' },
  // Floor
  {
    id: 'floor_roll',
    name: 'Kullerbytta',
    shape: 'circle',
    difficulty: 1,
    pose: 'flip',
    turn: 'roll',
  },
  { id: 'floor_jump', name: 'Ljushopp', shape: 'peak', difficulty: 1, pose: 'straight' },
  { id: 'floor_tuck', name: 'Grupperat hopp', shape: 'u', difficulty: 1, pose: 'tuck' },
  { id: 'floor_straddle', name: 'Grenhopp', shape: 'v', difficulty: 1, pose: 'straddle' },
  { id: 'floor_skip', name: 'Skutt', shape: 'wave', difficulty: 1, pose: 'skip' },
  { id: 'floor_pike', name: 'Pikhopp', shape: 'triangle', difficulty: 1, pose: 'pike' },
  {
    id: 'floor_cartwheel',
    name: 'Hjulning',
    shape: 'diamond',
    difficulty: 2,
    pose: 'flip',
    turn: 'cartwheel',
  },
  {
    id: 'floor_round_off',
    name: 'Rondat',
    shape: 'zigzag',
    difficulty: 2,
    pose: 'flip',
    turn: 'round_off',
  },
  { id: 'floor_split', name: 'Spagathopp', shape: 'house', difficulty: 2, pose: 'straddle' },
  {
    id: 'floor_handspring',
    name: 'Handvolt',
    shape: 's',
    difficulty: 2,
    pose: 'flip',
    turn: 'handspring',
  },
  { id: 'floor_flip', name: 'Frivolt', shape: 'heart', difficulty: 3, pose: 'flip' },
  { id: 'floor_star', name: 'Stjärnhopp', shape: 'star', difficulty: 3, pose: 'straddle' },
  {
    id: 'floor_back_flip',
    name: 'Bakåtvolt',
    shape: 'infinity',
    difficulty: 3,
    pose: 'flip',
    turn: 'salto_back',
  },
  // Vault
  { id: 'frog', name: 'Katthopp', shape: 'square', difficulty: 1, pose: 'tuck' },
  {
    id: 'round_off',
    name: 'Rondat',
    shape: 'diamond',
    difficulty: 2,
    pose: 'flip',
    turn: 'round_off',
  },
  { id: 'straight_vault', name: 'Rakt hopp', shape: 'triangle', difficulty: 1, pose: 'straight' },
  { id: 'pike_vault', name: 'Pikhopp', shape: 'v', difficulty: 2, pose: 'pike' },
  { id: 'straddle_vault', name: 'Grenhopp', shape: 'zigzag', difficulty: 2, pose: 'straddle' },
  { id: 'tuck_vault', name: 'Grupperat hopp', shape: 's', difficulty: 2, pose: 'tuck' },
  {
    id: 'handspring',
    name: 'Överslag',
    shape: 'circle',
    difficulty: 2,
    pose: 'flip',
    turn: 'handspring',
  },
  { id: 'vault_flip', name: 'Frivolt', shape: 'heart', difficulty: 3, pose: 'flip' },
  { id: 'vault_star', name: 'Stjärnhopp', shape: 'star', difficulty: 3, pose: 'straddle' },
  {
    id: 'back_flip_vault',
    name: 'Bakåtvolt',
    shape: 'm',
    difficulty: 3,
    pose: 'flip',
    turn: 'salto_back',
  },
];

export interface MinigameDef {
  id: string;
  name: string; // Swedish
  icon: string;
  picture?: string; // art id, until it has an icon_game_<id> of its own
  scene: string; // Phaser scene key
  moves: string[]; // move ids in this game
  rounds: number;
  available: boolean; // false = "Kommer snart"
  kind?: 'apparatus' | 'warmup'; // warmup games are quick brain games, not in Tävlingsdag
  bonus?: { name: string; scene: string }; // another game on the same apparatus
  intro?: string; // warmup: how to play, shown before the first round
  variant?: string; // warmup: which challenge the OrderGame scene runs (numbers, letters, pairs)
}

export const MINIGAMES: MinigameDef[] = [
  {
    id: 'floor',
    name: 'Fristående',
    icon: '🎀',
    picture: 'equip_mat',
    scene: 'Floor',
    moves: [
      'floor_roll',
      'floor_jump',
      'floor_tuck',
      'floor_straddle',
      'floor_skip',
      'floor_pike',
      'floor_cartwheel',
      'floor_round_off',
      'floor_split',
      'floor_handspring',
      'floor_flip',
      'floor_star',
      'floor_back_flip',
    ],
    rounds: 5,
    available: true,
  },
  {
    id: 'trampoline',
    name: 'Studsmatta',
    icon: '🤸',
    scene: 'Trampoline',
    bonus: { name: 'Stjärnhopp', scene: 'Sky' },
    moves: [
      'straight_jump',
      'tuck',
      'seat_drop',
      'pike',
      'straddle',
      'split_jump',
      'back_drop',
      'front_flip',
      'star_jump',
      'back_flip',
    ],
    rounds: 5,
    available: true,
  },
  {
    id: 'beam',
    name: 'Bom',
    icon: '🪵',
    scene: 'Beam',
    moves: [
      'balance',
      'squat',
      'arabesque',
      'leap',
      'leg_lift',
      'beam_jump',
      'cartwheel',
      'beam_flip',
      'dismount',
    ],
    rounds: 5,
    available: true,
  },
  {
    id: 'bars',
    name: 'Barr',
    icon: '🎽',
    scene: 'Bars',
    moves: [
      'swing',
      'hip_circle',
      'kip',
      'handstand',
      'knee_lift',
      'release',
      'giant',
      'flyaway',
      'bar_dismount',
    ],
    rounds: 5,
    available: true,
  },
  {
    id: 'vault',
    name: 'Hopp',
    icon: '🏃',
    scene: 'Vault',
    moves: [
      'frog',
      'straight_vault',
      'round_off',
      'pike_vault',
      'straddle_vault',
      'tuck_vault',
      'handspring',
      'vault_flip',
      'vault_star',
      'back_flip_vault',
    ],
    rounds: 5,
    available: true,
  },
  // Uppvärmning: quick games on the QuickGameScene base.
  {
    id: 'numbers',
    name: 'Sifferhopp',
    icon: '🔢',
    scene: 'OrderGame',
    moves: [],
    rounds: 5,
    available: true,
    kind: 'warmup',
    variant: 'numbers',
    intro: 'Tryck på talen i ordning, 1, 2, 3 …\nSnabbt och utan fel ger flest stjärnor!',
  },
  {
    id: 'letters',
    name: 'Bokstavsjakt',
    icon: '🔤',
    scene: 'OrderGame',
    moves: [],
    rounds: 5,
    available: true,
    kind: 'warmup',
    variant: 'letters',
    intro: 'Tryck på bokstäverna i ordning:\nA, B, C …\nSnabbt och utan fel ger flest stjärnor!',
  },
  {
    id: 'timing',
    name: 'Pricka rätt',
    icon: '🎯',
    scene: 'TimingGame',
    moves: [],
    rounds: 5,
    available: true,
    kind: 'warmup',
    intro: 'Pilen åker fram och tillbaka.\nTryck STOPP när den är på det gröna!',
  },
  {
    id: 'colors',
    name: 'Färgminne',
    icon: '🌈',
    scene: 'ColorMemory',
    moves: [],
    rounds: 5,
    available: true,
    kind: 'warmup',
    intro:
      'Titta på färgerna som blinkar.\nTryck på samma färger i samma ordning!\nVarje runda kommer en färg till.',
  },
  {
    id: 'pairs',
    name: 'Para ihop',
    icon: '🃏',
    scene: 'OrderGame',
    moves: [],
    rounds: 5,
    available: true,
    kind: 'warmup',
    variant: 'pairs',
    intro: 'Vänd två kort i taget.\nHitta alla par som är lika!',
  },
];

// Quick games (Uppvärmning) and the gymnastics events (Tävlingsdag, the apparatus in Gymmet).
export const WARMUP_GAMES = MINIGAMES.filter((g) => g.kind === 'warmup');
export const APPARATUS_GAMES = MINIGAMES.filter((g) => (g.kind ?? 'apparatus') === 'apparatus');

// Medals for an apparatus game: every game can give 15 stars, and a harder level pays more. A whole
// game pays 9 medals at the most on level 1 and 14 on level 5.
export const MEDALS_PER_STAR = [0.6, 0.72, 0.72, 0.8, 0.9];
// Warm-up games are quick and give many stars, so they pay less: 1 medal per 3 stars.
export const WARMUP_STARS_PER_MEDAL = 3;

export function medalsFor(def: MinigameDef, stars: number, level: number): number {
  return def.kind === 'warmup'
    ? Math.round(stars / WARMUP_STARS_PER_MEDAL)
    : Math.round(stars * MEDALS_PER_STAR[level - 1]);
}

export const gamePicture = (g: MinigameDef) => g.picture ?? `icon_game_${g.id}`;

export const moveById = (id: string) => MOVES.find((m) => m.id === id) ?? MOVES[0];

// The pictures on the memory cards (Para ihop): art the game already has, easy to tell apart.
export const PAIR_ART = [
  'icon_medal',
  'trophy_gold',
  'icon_heart',
  'icon_menu_gift',
  'icon_menu_pets',
  'icon_my_room',
  'icon_garden',
  'icon_pet_mouse',
  'icon_pet_ball',
  'icon_tab_clothes',
  'icon_tab_furniture',
  'food_apple',
];
