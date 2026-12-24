import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { SaveService } from '../services/SaveService';
import { openPanel, PANEL_DEPTH, panelText } from './Panel';
import { pin } from './pin';
import { ScrollList } from './ScrollList';
import { trophyView } from './trophy';

// All the team's cups, from any place that shows them.
export function openTrophies(scene: Phaser.Scene): void {
  // Best first (gold, silver, bronze), newest first within each.
  const trophies = [...SaveService.get().team.trophies].reverse().sort((a, b) => a.place - b.place);
  const panel = openPanel(scene, 'Pokaler', {
    bottom:
      trophies.length > 16 ? 1210 : 700 + Math.max(0, Math.ceil(trophies.length / 4) - 2) * 190,
  });
  if (!trophies.length) {
    panel.add(
      panelText(
        scene,
        GAME_WIDTH / 2,
        460,
        'Pokalerna i skåpet vann\nlaget för länge sedan.\n\nVinn er första egna\npå Tävlingsdag!',
        36,
      ),
    );
  }
  const perRow = 4;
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
    const x = 60 + cell * ((i % perRow) + 0.5);
    const y = top + Math.floor(i / perRow) * 190;
    const [, month, day] = t.date.split('-').map(Number);
    const cup = [
      trophyView(scene, x, y, 135, t.place),
      panelText(scene, x, y + 88, `${day}/${month}`, 26),
    ];
    if (list) list.content.add(cup.map((o) => pin(o)));
    else panel.add(...cup);
  });
  list?.setContentHeight(Math.ceil(trophies.length / perRow) * 190 + 20);
}
