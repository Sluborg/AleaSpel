# Tests

What must pass before a task is `Review`. Lead owns this file.

## Every change (CI runs these on each PR)

| Order | Check           | Command                | Exists today |
| ----- | --------------- | ---------------------- | ------------ |
| 10    | Lint            | `npm run lint`         | Yes          |
| 20    | Format          | `npm run format:check` | Yes          |
| 30    | Types           | `npm run typecheck`    | Yes          |
| 40    | Art rules       | `npm run validate:art` | Yes          |
| 50    | Build           | `npm run build`        | Yes          |
| 60    | Unit tests      | `npm test`             | No, T-100    |
| 70    | Smoke (browser) | `npm run test:smoke`   | No, T-120    |

## By kind of change

| Change                   | Also required                                                                                        |
| ------------------------ | ---------------------------------------------------------------------------------------------------- |
| Save schema (`SaveData`) | New fixture in `tests/fixtures/saves/v<N>.json`; migration test from every older fixture; round trip |
| A scene or UI            | Screenshot at 412x915 (portrait phone) in the PR; touch targets ≥ `MIN_TOUCH` (110 design units)     |
| Data rows (items, moves) | `validate:art` for art; the row shows up in its screen (screenshot)                                  |
| Character or animation   | Rörelselabbet screenshot or short clip of each changed move; wardrobe items still line up            |
| Assets or loading        | Download size and time to main menu before and after (see budgets)                                   |
| Swedish text             | Short, words a 9-year-old knows (see `research/playtest-2026-10-01.md`, word list)                   |

## Save safety

- Fixtures: one save per old schema version plus an anonymised copy of Alea's real save
  (Stefan exports it: Chrome on the phone, `localStorage['aleaspel.save']`).
- A migration may add, rename or reshape fields. It may never drop what the player made or won
  (gymnasts, looks, furniture, pets, medals, owned items, trophies, records).
- Before migrating, the old save is copied to `aleaspel.save.backup.v<N>` (T-110).

## Phone check (Lead, before a release PR to `main`)

1. Install or refresh the PWA on an Android phone (Stefan's Pixel), check the release name.
2. Play: Mitt lag, Garderob, Mina hus (drag, store, place), Trädgården, Klubbstugan, Mitt gym,
   one game per apparatus, one warm-up game, Lagets djur, Butiken, Daglig present.
3. Close and reopen: everything is where it was.

## Performance budgets (targets; T-130 measures the baseline first)

| Measure                             | Target                           |
| ----------------------------------- | -------------------------------- |
| Download before the main menu shows | ≤ 5 MB                           |
| Time to main menu, mid phone, 4G    | ≤ 4 s first visit, ≤ 1.5 s later |
| Scene switch                        | ≤ 1 s                            |
| Frame rate in rooms and games       | 60 fps target, never under 30    |
| GPU texture memory in any one scene | ≤ 150 MB                         |
