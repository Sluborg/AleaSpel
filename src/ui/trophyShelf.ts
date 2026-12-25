import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { SaveService } from '../services/SaveService';
import { openPanel, PANEL_DEPTH, panelText } from './Panel';
import { pin } from './pin';
import { ScrollList } from './ScrollList';
import { trophyView } from './trophy';

const MONTHS = 'jan feb mars april maj juni juli aug sep okt nov dec'.split(' ');

// All the team's cups, from any place that shows them.
export function openTrophies(scene: Phaser.Scene): void {
  // Best first (gold, silver, bronze), newest first within each.
  const trophies = [...SaveService.get().team.trophies].reverse().sort((a, b) => a.place - b.place);
  const perRow = 4;
  const rows = Math.ceil(trophies.length / perRow);
  const panel = openPanel(scene, 'Pokaler', {
    // As tall as its rows; without cups it holds a text.
    bottom: trophies.length > 16 ? 1210 : trophies.length ? 335 + rows * 190 : 700,
  });
  if (!trophies.length) {
    panel.add(
      panelText(
        scene,
        GAME_WIDTH / 2,
        460,
        SaveService.visiting
          ? 'Här finns inga\npokaler än.'
          : 'Pokalerna här vann\nlaget för länge sedan.\n\nVinn er första egna\npå Tävlingsdag!',
        36,
      ),
    );
  }
  const cell = (GAME_WIDTH - 120) / perRow;
  // More than four rows scroll, like Låda.
  const list =
    trophies.length > 16
      ? new ScrollList(scene, 290, 1180, GAME_WIDTH - 42)
          .setScrollFactor(0)
          .setDepth(PANEL_DEPTH + 1)
      : undefined;
  if (list) panel.onDestroy(() => list.destroy());
  const top = list ? 90 : 380;
  trophies.forEach((t, i) => {
    // A row that is not full stands in the middle.
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, trophies.length - row * perRow);
    const x = GAME_WIDTH / 2 + cell * ((i % perRow) - (inRow - 1) / 2);
    const y = top + row * 190;
    const [, month, day] = t.date.split('-').map(Number);
    const cup = [
      trophyView(scene, x, y, 135, t.place),
      panelText(scene, x, y + 88, `${day} ${MONTHS[month - 1]}`, 26),
    ];
    if (list) list.content.add(cup.map((o) => pin(o)));
    else panel.add(...cup);
  });
  list?.setContentHeight(rows * 190 + 20);
}
