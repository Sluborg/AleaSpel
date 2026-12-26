import Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import type { CanGoBack } from '../services/Back';
import { SaveService } from '../services/SaveService';
import { artImage } from './art';
import { createButton } from './Button';
import { confetti } from './effects';
import { iconText } from './IconText';
import { openPanel, PANEL_DEPTH, panelText } from './Panel';
import { settleTaps } from './tap';
import theme from './theme.json';

const MID = GAME_WIDTH / 2;
const SOFT = theme.secondaryKey; // quieter plum for the small lines

const line = (scene: Phaser.Scene, y: number, s: string, size: number, color?: string) =>
  iconText(scene, MID, y, s, { size, color, maxWidth: GAME_WIDTH - 110 });

// Wrapped at `max`, but with lines about as long as each other: no word alone on the last one.
function evenLines(t: Phaser.GameObjects.Text, max: number): Phaser.GameObjects.Text {
  const lines = (w: number) => t.setWordWrapWidth(w).getWrappedText().length;
  const n = lines(max);
  let w = max;
  while (w > 320 && lines(w - 20) === n && t.width <= w - 20) w -= 20;
  t.setWordWrapWidth(w);
  return t;
}

// Every game starts with the same card: name, how to play, her record, Kör!
export function introCard(
  scene: Phaser.Scene,
  card: { title: string; how: string; note?: string; status: string; go: () => void },
): void {
  // ✕ (or the phone's back button) leaves the game: she may have picked the wrong one.
  const fit = (t: Phaser.GameObjects.Text) => t.setScale(Math.min(1, (GAME_WIDTH - 120) / t.width));
  const titled = (t: Phaser.GameObjects.Text) => t.setScale(Math.min(1, 380 / t.width));
  const how = fit(evenLines(panelText(scene, MID, 0, card.how, 32).setLineSpacing(10), 620));
  const note = card.note ? 46 : 0;
  // As tall as what it says, around the middle of the screen.
  const tall = how.displayHeight + 412 + note;
  const top = 620 - tall / 2;
  const end = top + 142 + how.displayHeight;
  const panel = openPanel(scene, '', {
    top,
    bottom: top + tall,
    outside: false,
    onClose: () => (scene as Phaser.Scene & Partial<CanGoBack>).goBack?.(),
  });
  panel.add(
    titled(panelText(scene, MID, top + 80, card.title, 54)),
    how.setY(top + 142 + how.displayHeight / 2),
    fit(panelText(scene, MID, end + 46, card.note ?? '', 28, theme.berry)),
    line(scene, end + 60 + note, card.status, 32, SOFT),
    createButton(scene, MID, end + 175 + note, 'Kör!', () => {
      panel.close();
      settleTaps(); // a quick second tap is not the game's first
      card.go();
    }),
  );
}

export interface Result {
  title: string;
  stars: number;
  max: number;
  reward?: string; // what the stars gave, or who is next (Tävlingsdag)
  badge?: string; // good news on a green pill
  status?: string;
  note?: string;
  again?: () => void; // no button when she cannot play the same round again (Tävlingsdag)
  done: () => void;
  doneLabel?: string;
}

// On the start card. A record of 0 is one too: she has been here.
export const recordText = (best?: number) =>
  best === undefined ? 'Första gången!' : `Rekord ${best} ⭐`;
export const PRACTISED = 'Välj Tävla för att vinna 🏅';

// The lines about medals and level after a game that counts.
export function wonText(
  earned: number,
  level: Pick<Result, 'badge' | 'status' | 'note'>,
  full: boolean, // more stars would not give more
): Pick<Result, 'reward' | 'badge' | 'status' | 'note'> {
  const has = `Du har ${SaveService.get().medals} 🏅`;
  return {
    reward: earned ? `+${earned} 🏅` : 'Snart går det!',
    badge: level.badge,
    status: [level.status, has].filter(Boolean).join('   ·   '),
    note: level.note ?? (full ? '' : 'Fler ⭐ ger fler 🏅!'),
  };
}

// The golden star as a flat shape in the colour of the lines. (A tint fill leaves a white rim.)
function unlitStar(scene: Phaser.Scene): string {
  const key = '__star_unlit';
  if (scene.textures.exists(key)) return key;
  const star = scene.textures.get('icon_star').getSourceImage() as HTMLImageElement;
  const texture = scene.textures.createCanvas(key, star.width, star.height);
  if (!texture) return 'icon_star';
  const { context } = texture;
  context.drawImage(star, 0, 0);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = theme.line;
  context.fillRect(0, 0, star.width, star.height);
  texture.refresh();
  return key;
}

// ... and ends with the same card: up to three big stars, the score, Igen to the left and Klar to
// the right.
export function resultCard(scene: Phaser.Scene, r: Result): void {
  const panel = openPanel(scene, '', { top: 240, bottom: 1020, closable: false });
  settleTaps(800); // the last taps of the game do not press Igen before she sees how it went
  const share = r.stars / Math.max(1, r.max);
  const lit = share >= 0.8 ? 3 : share >= 0.45 ? 2 : share > 0 ? 1 : 0;
  [-1, 0, 1].forEach((i) => {
    const on = i + 1 < lit;
    const size = i === 0 ? 74 : 60;
    const at = [MID + i * 150, i === 0 ? 452 : 470] as const;
    const star = on
      ? artImage(scene, ...at, 'icon_star', size * 2.1, size * 2.1)
      : artImage(scene, ...at, unlitStar(scene), size * 1.9, size * 1.9);
    star.setAngle(i * 10);
    const full = star.scale;
    panel.add(star);
    // Gone until its turn comes, or it would blink.
    if (on)
      scene.tweens.add({
        targets: star.setScale(0),
        scale: full,
        duration: 350,
        delay: 200 + (i + 1) * 180,
        ease: 'Back.out',
      });
  });
  panel.add(
    line(scene, 330, r.title, 56),
    line(scene, 592, `${r.stars} av ${r.max} ⭐`, 60, theme.berry),
    line(scene, r.badge ? 668 : 676, r.reward ?? '', 42),
    r.reward
      ? line(scene, r.badge ? 800 : 742, r.status ?? '', 30, SOFT)
      : line(scene, 700, r.status ?? '', 34, SOFT),
    line(scene, 794, r.badge ? '' : (r.note ?? ''), 28, SOFT),
  );
  if (r.badge) {
    const badge = iconText(scene, MID, 738, r.badge, {
      size: 32,
      pill: true,
      fill: theme.mint,
      color: theme.white,
    });
    panel.add(badge);
    scene.tweens.add({
      targets: badge.setScale(0),
      scale: 1,
      duration: 350,
      delay: 950, // after the stars
      ease: 'Back.out',
    });
  }
  if (lit >= 2) confetti(scene, PANEL_DEPTH + 5);
  const { again } = r;
  if (again)
    panel.add(
      createButton(scene, MID - 155, 905, 'Igen', again, { width: 290 }),
      createButton(scene, MID + 155, 905, r.doneLabel ?? 'Klar', r.done, {
        width: 290,
        tone: 'light',
      }),
    );
  else panel.add(createButton(scene, MID, 905, r.doneLabel ?? 'Klar', r.done));
}
