import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, view } from '../../config';
import { medalsFor, MINIGAMES, type MinigameDef } from '../../data/minigames';
import { SaveService, type Gymnast } from '../../services/SaveService';
import { FEET } from '../../data/wardrobe';
import { backdrop, followShadow } from '../../ui/art';
import { scorePop } from '../../ui/effects';
import { iconText, type IconText } from '../../ui/IconText';
import { introCard, PRACTISED, recordText, resultCard, wonText } from '../../ui/gameCards';
import { cardShape } from '../../ui/Panel';
import { GymnastView } from '../../ui/GymnastView';
import { onResize } from '../../ui/fit';
import { adjustLevel, levelNews, levelOf } from '../../services/Difficulty';
import { BaseScene } from '../BaseScene';
import { Sound } from '../../services/Sound';

export const PLAY_TOP = 250; // the round's play area, between the header and the gymnast
export const PLAY_BOTTOM = 1030;

const POP_Y = 955; // low on the card, where no game has anything
const STAR_TEXT = ['Nästan!', 'Bra!', 'Jättebra!', 'Perfekt!'];
// Whole-body move per star count (data/moves.ts).
const REACTION = ['wobble', 'happy', 'arms_up', 'victory'];

// Base for the quick warm-up games (Uppvärmning): an intro card, N rounds worth 0-3 stars each,
// medals (1 per star) and a personal best like the apparatus games. A subclass builds each round
// into `this.round` (cleared between rounds) and calls `roundDone(stars)` when it is over.
export abstract class QuickGameScene extends BaseScene {
  protected def!: MinigameDef;
  protected gymnast!: Gymnast;
  protected roundNo = 0;
  protected level = 1; // this gymnast's level in this game (1-5)
  protected layer!: Phaser.GameObjects.Container;
  private total = 0;
  private practice = false;
  private returnTo = 'Gym';
  private progress!: IconText;
  private score!: IconText;
  private view!: GymnastView;
  private finished = false;

  // Build round `roundNo` (1-based) into `this.layer` and call roundDone when it is over.
  protected abstract playRound(roundNo: number): void;

  create(data: {
    gymnastId?: string;
    gameId?: string;
    practice?: boolean;
    returnTo?: string;
  }): void {
    const id = data.gameId ?? this.defaultGameId();
    this.def = MINIGAMES.find((g) => g.id === id) ?? MINIGAMES[0];
    const gymnasts = SaveService.get().gymnasts;
    this.gymnast = gymnasts.find((g) => g.id === data.gymnastId) ?? SaveService.activeGymnast();
    this.practice = data.practice ?? false;
    this.returnTo = data.returnTo ?? 'Gym';
    this.level = levelOf(this.gymnast, this.def.id);
    this.roundNo = 0;
    this.total = 0;
    this.finished = false;

    if (!backdrop(this, 'bg_gym_hall')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle(this.def.name);
    this.addBackButton(this.returnTo);
    this.progress = iconText(this, GAME_WIDTH - 30, 178, '', { size: 32, pill: true, originX: 1 });
    this.score = iconText(this, 30, 178, '', { size: 32, pill: true, originX: 0 });
    // Taller and further down where the phone has room for it, also when that changes.
    const more = () => Math.min(view.bleed, 90);
    const height = 226 + more();
    const feet = () => GAME_HEIGHT - 24 + more();
    this.view = new GymnastView(this, 110, 0, height, this.gymnast, 'traning');
    const stand = () =>
      this.view.setScale((226 + more()) / height).setY(feet() - (226 + more()) * FEET);
    stand();
    onResize(this, stand, undefined, true);
    // In front of the round's card, so a jump for joy is seen whole.
    this.view.setDepth(20);
    followShadow(this, this.view, height * FEET, 100, feet);
    void this.view.prepareRig();
    void this.view.play('idle');
    this.layer = this.add.container(0, 0);
    this.showIntro();
  }

  // The scene's game when it is started without a game id (one scene can serve several rows).
  protected defaultGameId(): string {
    return MINIGAMES.find((g) => g.scene === this.scene.key)?.id ?? '';
  }

  private showIntro(): void {
    const best = this.gymnast.bests[this.def.id];
    introCard(this, {
      title: this.def.name,
      how: this.def.intro ?? '',
      status: [
        this.practice && 'Träning',
        `Nivå ${this.level}`,
        // Practice keeps no record: it is not the first time again and again.
        !(this.practice && best === undefined) && recordText(best),
      ]
        .filter(Boolean)
        .join('   ·   '),
      go: () => this.nextRound(),
    });
  }

  private nextRound(): void {
    if (this.roundNo >= this.def.rounds) return this.finish();
    this.roundNo++;
    this.progress.setText(`${this.roundNo} / ${this.def.rounds}`);
    this.score.setText(`⭐ ${this.total}`);
    this.layer.removeAll(true);
    this.layer.add(cardShape(this, PLAY_TOP - 20, PLAY_BOTTOM));
    this.playRound(this.roundNo);
  }

  // Called by the subclass once per round.
  protected roundDone(stars: number, popY = POP_Y): void {
    const got = Phaser.Math.Clamp(Math.round(stars), 0, 3);
    this.total += got;
    this.score.setText(`⭐ ${this.total}`);
    Sound.play((['almost', 'star1', 'star2', 'star3'] as const)[got]);
    scorePop(this, `${'⭐'.repeat(got)} ${STAR_TEXT[got]}`.trim(), popY);
    // The gymnast reacts with a whole-body move (bigger for more stars), then breathes again.
    void this.view.play(REACTION[got]).then(() => {
      if (!this.finished) void this.view.play('idle');
    });
    this.time.delayedCall(1300, () => this.nextRound());
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    this.layer.removeAll(true);
    const max = this.def.rounds * 3;
    const earned = this.practice ? 0 : medalsFor(this.def, this.total, this.level);
    const prev = this.gymnast.bests[this.def.id] ?? 0;
    // A first few stars without a medal are no record yet.
    const record = earned > 0 && this.total > prev;
    let level = levelNews(this.level, this.level);
    if (!this.practice) {
      SaveService.update((d) => {
        d.medals += earned;
        this.gymnast.bests[this.def.id] = Math.max(prev, this.total);
        const after = adjustLevel(this.gymnast, this.def.id, this.total, max);
        level = levelNews(this.level, after, record);
      });
    }
    Sound.play(record ? 'win' : 'done');
    void this.view.play(record ? 'victory' : 'bow');
    resultCard(this, {
      title: record ? '🎉 Nytt rekord!' : this.total ? 'Bra jobbat!' : 'Bra kämpat!',
      stars: this.total,
      max,
      ...(this.practice
        ? { status: PRACTISED }
        : wonText(earned, level, earned >= medalsFor(this.def, max, this.level))),
      again: () =>
        this.scene.restart({
          gymnastId: this.gymnast.id,
          gameId: this.def.id,
          practice: this.practice,
          returnTo: this.returnTo,
        }),
      done: () => this.scene.start(this.returnTo),
    });
  }
}
