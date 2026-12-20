import theme from './ui/theme.json';
// Design resolution (portrait). Phaser Scale.FIT scales this to the screen.
export const GAME_WIDTH = 720;
export const GAME_HEIGHT = 1280;

// At FIT on a 360px-wide phone the scale is 0.5, so 110 units ≈ 55 CSS px (>= 48px rule).
export const MIN_TOUCH = theme.touch;

export const COLORS = {
  background: parseInt(theme.night.slice(1), 16),
  primary: parseInt(theme.accent.slice(1), 16),
  primaryDark: parseInt(theme.pressed.slice(1), 16),
  text: theme.white,
  textMuted: theme.muted,
  wall: parseInt(theme.wall.slice(1), 16),
  floor: parseInt(theme.floor.slice(1), 16),
  skirting: parseInt(theme.skirting.slice(1), 16),
};

export const FONT = theme.font;
