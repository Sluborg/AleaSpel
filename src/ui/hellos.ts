import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config';
import { HELLOS } from '../data/hellos';
import { Cloud, cloudWords, type Friend } from '../services/Cloud';
import { Sound } from '../services/Sound';
import { artImage } from './art';
import { openPanel, panelText, PICTURE_BG, tileShape } from './Panel';
import { onTap } from './tap';
import { toast } from './toast';

export const helloArt = (id: string) => HELLOS.find((h) => h.id === id)?.art;
export const friendName = (f: Friend | undefined) => f?.gymnast?.name ?? f?.code ?? 'En vän';

// She picks a picture for a friend.
export function openHellos(scene: Phaser.Scene, friend: Friend): void {
  const panel = openPanel(scene, 'Hälsa', { top: 300, bottom: 970 });
  panel.add(
    panelText(scene, GAME_WIDTH / 2, 440, `Vad vill du skicka till ${friendName(friend)}?`, 30),
  );
  let busy = false;
  HELLOS.forEach(({ id, art }, i) => {
    const x = GAME_WIDTH / 2 + ((i % 4) - 1.5) * 156;
    // The last row has two, in the middle.
    const at = i < 8 ? x : GAME_WIDTH / 2 + (i - 8.5) * 156;
    const y = 555 + Math.floor(i / 4) * 156;
    const tile = scene.add.container(at, y, [
      tileShape(scene, 0, 0, 142, 142),
      tileShape(scene, 0, 0, 124, 124, { radius: 20, fill: PICTURE_BG }),
      artImage(scene, 0, 0, art, 96, 96),
    ]);
    tile.setSize(142, 142).setInteractive({ useHandCursor: true });
    onTap(tile, () => {
      if (busy) return;
      busy = true;
      Cloud.hello(friend.id, id).then(
        () => {
          if (!tile.scene) return;
          panel.close();
          Sound.play('sparkle');
          toast(scene, `Skickat till ${friendName(friend)}!`, 1170);
        },
        (err: unknown) => {
          busy = false;
          if (tile.scene) toast(scene, cloudWords(err));
        },
      );
    });
    panel.add(tile);
  });
}
