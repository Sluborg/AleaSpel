import theme from './ui/theme.json';
// Design resolution (portrait). Phaser Scale.FIT scales this to the screen.
export const GAME_WIDTH = 720;
export const GAME_HEIGHT = 1280;

// Tall phones: the canvas grows taller than the design so the game fills the screen with no bands.
// The 720x1280 design area stays centred and every camera scrolls up by `view.bleed`, so design
// coordinates never change. Backgrounds and full-screen overlays are drawn BLEED units past the
// top and bottom edges, enough for any phone, so a resize only moves the camera.
export const BLEED = 640;
export const view = { bleed: 0 };
export function measureBleed(): number {
  const { innerWidth: w, innerHeight: h } = window;
  if (!w || !h) return 0;
  const height = Math.max(GAME_HEIGHT, Math.round((GAME_WIDTH * h) / w));
  return Math.min(BLEED, Math.floor((height - GAME_HEIGHT) / 2));
}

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
