import { openTrophies } from '../ui/trophyShelf';
import Phaser from 'phaser';
import { COLORS, GAME_HEIGHT, GAME_WIDTH, view } from '../config';
import { backdrop, followShadow, iconOrEmoji } from '../ui/art';
import { FEET } from '../data/wardrobe';
import { GymnastView } from '../ui/GymnastView';
import {
  PLACEMENT_ICONS,
  PLACEMENT_MEDALS,
  RIVAL_TEAMS,
  TEAM_NAME,
  type RivalTeam,
} from '../data/competition';
import { APPARATUS_GAMES, gamePicture } from '../data/minigames';
import { localDate, SaveService } from '../services/SaveService';
import { createButton } from '../ui/Button';
import { confetti } from '../ui/effects';
import { iconText, type IconText } from '../ui/IconText';
import { tileShape } from '../ui/Panel';
import theme from '../ui/theme.json';
import { TeamDays, type TeamDay } from '../services/TeamDay';
import { BaseScene } from './BaseScene';
import { Sound } from '../services/Sound';
import { onResize } from '../ui/fit';

const ROW_Y = 330;
const ROW_H = 96;

// Tävlingsdag: every gymnast in the team performs one routine (apparatus rotate), the stars are
// added up and compared with three rival clubs. Placement gives medals. State lives in
// services/TeamDay.ts while the routines run in the minigame scenes.
export class TeamCompetitionScene extends BaseScene {
  constructor() {
    super('TeamCompetition');
  }

  create(): void {
    if (!backdrop(this, 'bg_gym_hall')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle('Tävlingsdag');
    this.addBackButton('Gym');

    let day = TeamDays.get();
    // A day she left halfway goes on where it was; a finished one starts over.
    if (day.finished) day = { results: [], finished: false };

    const gymnasts = SaveService.get().gymnasts;
    // Only who is in the team now.
    day.results = day.results.filter((r) => gymnasts.some((g) => g.id === r.gymnastId));
    TeamDays.set(day);
    const lineup = gymnasts.map((g, i) => ({
      gymnast: g,
      // Another apparatus each day, so that all of them get their turn.
      game: APPARATUS_GAMES[(SaveService.get().team.days + i) % APPARATUS_GAMES.length],
    }));
    const next = lineup.find((l) => l.gymnast === TeamDays.next());

    if (!next) {
      day.finished = true;
      TeamDays.set(day);
      this.showResults(day);
      return;
    }

    iconText(
      this,
      GAME_WIDTH / 2,
      190,
      `Du möter ${RIVAL_TEAMS.length} lag!` + (gymnasts.length > 1 ? '\nAlla tävlar en gång!' : ''),
      { size: 30, pill: true },
    );

    const names: IconText[] = [];
    lineup.forEach((l, i) => {
      const y = ROW_Y + i * ROW_H;
      const done = day.results.find((r) => r.gymnastId === l.gymnast.id);
      const current = l === next;
      this.row(y, current);
      iconOrEmoji(this, 100, y, gamePicture(l.game), l.game.icon, 66);
      const name = iconText(this, 152, y, `${l.gymnast.name}  ·  ${l.game.name}`, {
        size: 33,
        originX: 0,
        maxWidth: GAME_WIDTH - 152 - 178, // room for the result on the right
      });
      names.push(name);
      if (done || current)
        iconText(this, GAME_WIDTH - 66, y, done ? `${done.stars} ⭐` : 'Nu!', {
          size: 34,
          originX: 1,
          color: done ? theme.plum : theme.berry,
        });
    });

    // One long name makes them all a little smaller: one size in one list. A very long one is
    // smaller than the others, which can still be read.
    const size = Math.max(0.75, Math.min(...names.map((n) => n.shrunk)));
    names.forEach((n) => n.setScale(Math.min(1, size / n.shrunk)));

    const end = this.rivals(ROW_Y + lineup.length * ROW_H + 30);
    const low = Math.min(view.bleed, 90);
    onResize(this, () => this.scene.restart());
    createButton(this, GAME_WIDTH / 2, 1170 + low, 'Kör!', () =>
      this.scene.start(next.game.scene, {
        gymnastId: next.gymnast.id,
        team: true,
        returnTo: 'TeamCompetition',
      }),
    );
    // Whose turn it is, waving beside the button, where a big team leaves room for her.
    const feet = GAME_HEIGHT - 50 + low;
    if (feet - 226 > end) {
      const who = new GymnastView(this, 72, feet - 226 * FEET, 226, next.gymnast, 'tavling');
      this.children.moveBelow(followShadow(this, who, 226 * FEET, 90), who);
      void who.play('wave').then(() => void (who.scene && who.play('idle')));
    }
  }

  private row(y: number, selected: boolean): void {
    tileShape(this, GAME_WIDTH / 2, y, GAME_WIDTH - 80, 84, { selected, shadow: true });
  }

  // The rival clubs as badges, so a small team still has something to look at. Skipped when a
  // big team's line-up leaves no room above the Kör! button. Returns where the last thing ends.
  private rivals(top: number): number {
    if (top + 230 > 1090) return top;
    iconText(this, GAME_WIDTH / 2, top, 'Dagens motståndare', { size: 28, pill: true });
    RIVAL_TEAMS.forEach((t, i) => {
      const x = GAME_WIDTH / 2 + (i - (RIVAL_TEAMS.length - 1) / 2) * 220;
      const y = top + 122;
      const badge = this.add.container(x, y, [
        this.badge(0, 0, 128, t),
        iconText(this, 0, 96, t.name, { size: 25, pill: true, maxWidth: 212 }),
      ]);
      this.tweens.add({
        targets: badge,
        y: y - 8,
        duration: 900 + i * 150,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
    });
    return top + 250;
  }

  private badge(x: number, y: number, size: number, team?: RivalTeam) {
    return iconOrEmoji(this, x, y, `badge_${team?.id ?? 'team'}`, '', size);
  }

  // Standings: rivals draw a random share of the same maximum. Rewards are saved once.
  private showResults(day: TeamDay): void {
    const ours = day.results.reduce((s, r) => s + r.stars, 0);
    const max = Math.max(
      1,
      day.results.reduce((s, r) => s + r.max, 0),
    );
    // A new day gives the rivals other scores, also when ours are the same.
    const luck = [SaveService.get().team.days, ...day.results.map((r) => r.stars)].join(',');
    const rng = new Phaser.Math.RandomDataGenerator([luck]);
    const rows: { name: string; score: number; team?: RivalTeam }[] = RIVAL_TEAMS.map((t) => ({
      name: t.name,
      score: Math.round(max * rng.realInRange(t.skill[0], t.skill[1])),
      team: t,
    }));
    rows.push({ name: TEAM_NAME, score: ours });
    rows.sort((a, b) => b.score - a.score || (a.team ? 1 : -1));
    const place = rows.findIndex((r) => !r.team);
    const reward = PLACEMENT_MEDALS[place] ?? 0;
    Sound.play(place < 3 ? 'win' : 'done');
    SaveService.update((d) => {
      d.medals += reward;
      d.team.days += 1;
      if (place === 0) d.team.wins += 1;
      if (place < 3) {
        d.team.podiums += 1;
        d.team.trophies.push({
          place: (place + 1) as 1 | 2 | 3,
          date: localDate(),
        });
      }
    });

    iconText(
      this,
      GAME_WIDTH / 2,
      205,
      `${PLACEMENT_ICONS[place] ?? ''} ${place + 1}:${place < 2 ? 'a' : 'e'} plats!`.trim(),
      {
        size: 54,
        pill: true,
        color: theme.berry,
      },
    );

    rows.forEach((r, n) => {
      const i = rows.findIndex((o) => o.score === r.score); // the same stars share a place
      const y = 340 + n * 104;
      const mine = !r.team;
      this.row(y, mine);
      if (PLACEMENT_ICONS[i]) iconText(this, 92, y, PLACEMENT_ICONS[i], { size: 48 });
      else iconText(this, 92, y, String(i + 1), { size: 38, color: theme.secondaryKey });
      this.badge(168, y, 62, r.team);
      iconText(this, 214, y, r.name, { size: 34, originX: 0 });
      iconText(this, GAME_WIDTH - 66, y, `${r.score} ⭐`, { size: 34, originX: 1 });
    });
    if (place < 3) confetti(this, 5);

    iconText(
      this,
      GAME_WIDTH / 2,
      860,
      `${place < 3 ? '' : 'Bra kämpat!\n'}+${reward} 🏅 ${place < 3 ? 'och en ny pokal!' : 'till laget'}\nNi har ${SaveService.get().medals} 🏅`,
      { size: 32, pill: true, maxWidth: GAME_WIDTH - 60 },
    );

    if (place < 3)
      createButton(this, GAME_WIDTH / 2, 1020, 'Visa pokaler', () => openTrophies(this), {
        width: 440,
        tone: 'light',
      });
    const opts = { width: 290 };
    createButton(this, GAME_WIDTH / 2 - 155, 1170, 'Igen', () => this.scene.restart(), opts);
    createButton(this, GAME_WIDTH / 2 + 155, 1170, 'Klar', () => this.scene.start('Gym'), {
      ...opts,
      tone: 'light',
    });
  }
}
