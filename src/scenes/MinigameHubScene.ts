import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '../config';
import { gamePicture, MINIGAMES, type MinigameDef } from '../data/minigames';
import { levelOf } from '../services/Difficulty';
import { SaveService } from '../services/SaveService';
import { backdrop, iconOrEmoji } from '../ui/art';
import { createButton } from '../ui/Button';
import { iconText } from '../ui/IconText';
import { bottomSheet, tileShape } from '../ui/Panel';
import { ScrollList } from '../ui/ScrollList';
import { onTap } from '../ui/tap';
import theme from '../ui/theme.json';
import { BaseScene } from './BaseScene';

const LIST_TOP = 150;
const LIST_BOTTOM = GAME_HEIGHT - 150;
const CARD_H = 128;
const GAP = 20;

// Tävlingar: the gymnastics events, then the Uppvärmning quick games, one card per data row
// with the active gymnast's record. Tävlingsdag stays at the bottom.
export class MinigameHubScene extends BaseScene {
  constructor() {
    super('MinigameHub');
  }

  create(): void {
    if (!backdrop(this, 'bg_gym_hall')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle('Tävlingar', 330, 340);
    this.addBackButton();
    this.addMedals();
    const gymnast = SaveService.activeGymnast();

    const list = new ScrollList(this, LIST_TOP, LIST_BOTTOM);
    const sections: [string, MinigameDef[]][] = [
      ['Redskap', MINIGAMES.filter((g) => (g.kind ?? 'apparatus') === 'apparatus')],
      ['Uppvärmning', MINIGAMES.filter((g) => g.kind === 'warmup')],
    ];
    let y = 10;
    for (const [label, games] of sections) {
      if (!games.length) continue;
      const heading = iconText(this, 40, y + 28, label, { size: 30, pill: true, originX: 0 });
      list.content.add(heading);
      if (y === 10)
        list.content.add(
          iconText(this, GAME_WIDTH - 40, y + 28, `${gymnast.name} tävlar`, {
            size: 30,
            pill: true,
            originX: 1,
            maxWidth: 400,
          }),
        );
      y += 76;
      for (const game of games) {
        const best = gymnast.bests[game.id];
        const info = `Nivå ${levelOf(gymnast, game.id)}  ·  ${best ? `Rekord ${best} ⭐` : 'Nytt spel'}`;
        list.content.add(this.card(game, y + CARD_H / 2, info));
        y += CARD_H + GAP;
      }
      y += 10;
    }
    list.setContentHeight(y);
    this.add.existing(bottomSheet(this, LIST_BOTTOM)).setDepth(9);

    createButton(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT - 75,
      'Tävlingsdag',
      () => this.scene.start('TeamCompetition', { fresh: true }),
      { icon: 'trophy_gold' },
    ).setDepth(10);
  }

  private card(game: MinigameDef, y: number, info: string) {
    const start = () =>
      this.scene.start(game.scene, { gymnastId: SaveService.activeGymnast().id, gameId: game.id });
    // The whole card starts the game, not only its button.
    const hit = this.add
      .zone(GAME_WIDTH / 2, 0, GAME_WIDTH - 80, CARD_H)
      .setInteractive({ useHandCursor: true });
    onTap(hit, start);
    return this.add.container(0, y, [
      tileShape(this, GAME_WIDTH / 2, 0, GAME_WIDTH - 80, CARD_H, { radius: 36, shadow: true }),
      hit,
      iconOrEmoji(this, 112, 0, gamePicture(game), game.icon, 92),
      iconText(this, 174, -23, game.name, { size: 34, originX: 0, maxWidth: 330 }),
      iconText(this, 174, 27, info, { size: 26, originX: 0, color: theme.secondaryKey }),
      createButton(this, GAME_WIDTH - 130, 0, 'Spela', start, { width: 140 }),
    ]);
  }
}
