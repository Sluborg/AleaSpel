import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { createButton } from './Button';
import { openPanel, panelText } from './Panel';

const MID = GAME_WIDTH / 2;

// A question before something goes away: what happens, the word for it, and the way out as the main
// button.
export function ask(
  scene: Phaser.Scene,
  title: string,
  text: string,
  yes: string,
  run: () => void,
  no = 'Nej',
): void {
  const words = panelText(scene, MID, 0, text, 32);
  const top = 640 - (words.height + 350) / 2;
  const buttons = top + words.height + 255;
  const panel = openPanel(scene, title, { top, bottom: top + words.height + 350 });
  panel.add(
    words.setY(top + 160 + words.height / 2),
    createButton(
      scene,
      MID - 155,
      buttons,
      yes,
      () => {
        panel.close();
        run();
      },
      { width: 290, tone: 'light' },
    ),
    createButton(scene, MID + 155, buttons, no, () => panel.close(), { width: 290 }),
  );
}
