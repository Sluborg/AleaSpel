import type Phaser from 'phaser';
import { SaveService } from '../services/SaveService';
import { artImage } from './art';
import { createButton } from './Button';
import { iconText } from './IconText';
import { panelText } from './Panel';
import { pin } from './pin';
import theme from './theme.json';

// The rooms of Huset, as tabs between the back arrow and Lådan. They stand where other places have
// their title: the chosen tab says where she is.
const ROOMS = [
  { scene: 'Home', label: 'Mitt rum', icon: 'icon_my_room', x: 226 },
  { scene: 'Clubhouse', label: 'Lagrum', icon: 'icon_team_room', x: 410 },
];
const WIDTH = 176;
export const ROW_2 = 204; // buttons under the first row: the floor stays free

export function roomTabs(scene: Phaser.Scene, go: (key: string) => void): void {
  if (SaveService.visiting)
    pin(
      iconText(scene, 24, ROW_2, `Hos ${SaveService.host}`, {
        size: 38,
        pill: true,
        originX: 0,
        maxWidth: 470, // Fest stands to the right
      }),
    ).setDepth(39000);
  for (const { scene: key, label: name, icon, x } of ROOMS) {
    const label = key === 'Home' && SaveService.visiting ? 'Rum' : name; // at a friend's
    const here = key === scene.scene.key;
    const tone = here ? 'main' : 'light';
    // A space, so the button is not taken for the back arrow.
    const tab = createButton(scene, x, 79, ' ', () => here || go(key), { width: WIDTH, tone });
    tab.add([
      artImage(scene, 0, -19, icon, 54, 46),
      panelText(scene, 0, 27, label, 26, theme.buttons[tone].ink),
    ]);
    pin(tab).setDepth(39000);
  }
}
