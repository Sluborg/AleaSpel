import Phaser from 'phaser';
import { COLORS, GAME_WIDTH } from '../config';
import { backdrop, iconOrEmoji } from '../ui/art';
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
import { iconText } from '../ui/IconText';
import { tileShape } from '../ui/Panel';
import theme from '../ui/theme.json';
import { BaseScene } from './BaseScene';
import { Sound } from '../services/Sound';

// One gymnast's routine in the team competition.
export interface TeamResult {
  gymnastId: string;
  gameId: string;
  stars: number;
  max: number;
}

interface TeamDay {
  results: TeamResult[];
  finished: boolean;
}

// The day under way is kept on the phone, beside the save: the phone may throw the app out between two
// routines. It is worth nothing in itself, so it needs no place in the save format.
const REGISTRY_KEY = 'teamDay';
const DAY_KEY = 'aleaspel.teamday';
function storedDay(): TeamDay | undefined {
  try {
    const day = JSON.parse(localStorage.getItem(DAY_KEY) ?? 'null') as TeamDay | null;
    return Array.isArray(day?.results) ? day : undefined;
  } catch {
    return undefined;
  }
}
const ROW_Y = 330;
const ROW_H = 96;

// Tävlingsdag: every gymnast in the team performs one routine (apparatus rotate), the stars are
// added up and compared with three rival clubs. Placement gives medals. State lives in the
// Phaser registry (and storedDay) while the routines run in the minigame scenes.
export class TeamCompetitionScene extends BaseScene {
  constructor() {
    super('TeamCompetition');
  }

  create(data: { fresh?: boolean; result?: TeamResult }): void {
    if (!backdrop(this, 'bg_gym_hall')) this.cameras.main.setBackgroundColor(COLORS.wall);
    this.addTitle('Tävlingsdag');
    this.addBackButton('Gym');

    let day = (this.registry.get(REGISTRY_KEY) as TeamDay | undefined) ?? storedDay();
    // A day she left halfway goes on where it was; a finished one starts over.
    if (data.fresh || !day || (day.finished && !data.result))
      day = { results: [], finished: false };
    if (data.result && !day.finished) {
      day.results = day.results.filter((r) => r.gymnastId !== data.result!.gymnastId);
      day.results.push(data.result);
    }
    this.keep(day);

    const gymnasts = SaveService.get().gymnasts;
    const lineup = gymnasts.map((g, i) => ({
      gymnast: g,
      game: APPARATUS_GAMES[i % APPARATUS_GAMES.length],
    }));
    const next = lineup.find((l) => !day.results.some((r) => r.gymnastId === l.gymnast.id));

    if (!next && !day.finished) {
      day.finished = true;
      this.keep(day);
      this.showResults(day);
      return;
    }
    if (day.finished) {
      this.showResults(day, true);
      return;
    }

    iconText(
      this,
      GAME_WIDTH / 2,
      190,
      `Du möter ${RIVAL_TEAMS.length} lag!\nAlla i laget tävlar en gång`,
      { size: 30, pill: true },
    );

    lineup.forEach((l, i) => {
      const y = ROW_Y + i * ROW_H;
      const done = day.results.find((r) => r.gymnastId === l.gymnast.id);
      const current = l === next;
      this.row(y, current);
      iconOrEmoji(this, 100, y, gamePicture(l.game), l.game.icon, 66);
      iconText(this, 152, y, `${l.gymnast.name}  ·  ${l.game.name}`, {
        size: 33,
        originX: 0,
        maxWidth: GAME_WIDTH - 152 - 170, // room for the result on the right
      });
      if (done || current)
        iconText(this, GAME_WIDTH - 66, y, done ? `${done.stars} ⭐` : 'Nu!', {
          size: 34,
          originX: 1,
          color: done ? theme.plum : theme.berry,
        });
    });

    this.rivals(ROW_Y + lineup.length * ROW_H + 30);

    if (next) {
      createButton(this, GAME_WIDTH / 2, 1170, 'Kör!', () =>
        this.scene.start(next.game.scene, {
          gymnastId: next.gymnast.id,
          team: true,
          returnTo: 'TeamCompetition',
        }),
      );
    }
  }

  private keep(day: TeamDay): void {
    this.registry.set(REGISTRY_KEY, day);
    try {
      localStorage.setItem(DAY_KEY, JSON.stringify(day));
    } catch {
      // No storage: the day lives as long as the app.
    }
  }

  private row(y: number, selected: boolean): void {
    tileShape(this, GAME_WIDTH / 2, y, GAME_WIDTH - 80, 84, { selected, shadow: true });
  }

  // The rival clubs as badges, so a small team still has something to look at. Skipped when a
  // big team's line-up leaves no room above the Kör! button.
  private rivals(top: number): void {
    if (top + 230 > 1090) return;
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
  }

  private badge(x: number, y: number, size: number, team?: RivalTeam) {
    return iconOrEmoji(this, x, y, `badge_${team?.id ?? 'team'}`, '', size);
  }

  // Standings: rivals draw a random share of the same maximum. Rewards are saved once.
  private showResults(day: TeamDay, replay = false): void {
    const ours = day.results.reduce((s, r) => s + r.stars, 0);
    const max = Math.max(
      1,
      day.results.reduce((s, r) => s + r.max, 0),
    );
    const rng = new Phaser.Math.RandomDataGenerator([day.results.map((r) => r.stars).join(',')]);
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
    if (!replay) {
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
    }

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

    rows.forEach((r, i) => {
      const y = 340 + i * 104;
      const mine = !r.team;
      this.row(y, mine);
      if (PLACEMENT_ICONS[i]) iconText(this, 92, y, PLACEMENT_ICONS[i], { size: 48 });
      else iconText(this, 92, y, String(i + 1), { size: 38, color: theme.secondaryKey });
      this.badge(168, y, 62, r.team);
      iconText(this, 214, y, r.name, { size: 34, originX: 0 });
      iconText(this, GAME_WIDTH - 66, y, `${r.score} ⭐`, { size: 34, originX: 1 });
    });
    if (place < 3 && !replay) confetti(this, 5);

    const save = SaveService.get();
    iconText(
      this,
      GAME_WIDTH / 2,
      860,
      `+${reward} 🏅 till laget\n` +
        (place < 3 ? 'Ny pokal i Prisskåpet i Lagrummet!' : `Ni har ${save.medals} 🏅`),
      { size: 32, pill: true, maxWidth: GAME_WIDTH - 60 },
    );

    const opts = { width: 290 };
    createButton(
      this,
      GAME_WIDTH / 2 - 155,
      1170,
      'Igen',
      () => this.scene.restart({ fresh: true }),
      opts,
    );
    createButton(this, GAME_WIDTH / 2 + 155, 1170, 'Klar', () => this.scene.start('Gym'), {
      ...opts,
      tone: 'light',
    });
  }
}
