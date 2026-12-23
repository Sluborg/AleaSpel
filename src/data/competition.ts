// Tävlingsdag: the team competes against rival clubs. Rivals are data rows; their score is a
// random share of the same maximum the player's team can reach.
export interface RivalTeam {
  id: string; // its badge is badge_<id>
  name: string; // Swedish
  skill: [number, number]; // min and max share of the maximum score
}

export const RIVAL_TEAMS: RivalTeam[] = [
  { id: 'sun', name: 'Solstrålarna', skill: [0.35, 0.6] },
  { id: 'comet', name: 'Stjärnskotten', skill: [0.45, 0.75] },
  { id: 'bolt', name: 'Blixtarna', skill: [0.55, 0.85] },
];

export const TEAM_NAME = 'Mitt lag';

// Medals for placing 1st, 2nd, 3rd, 4th.
export const PLACEMENT_MEDALS = [12, 8, 5, 2];
// Signs drawn as our trophies (ui/IconText).
export const PLACEMENT_ICONS = ['🥇', '🥈', '🥉'];
