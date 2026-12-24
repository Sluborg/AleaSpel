# AleaSpel coordination

This folder is how the three AI developers and Stefan work together. It lives on the
`coordination` branch. Read it before every task.

| Who    | Agent         | Role                                                                |
| ------ | ------------- | ------------------------------------------------------------------- |
| Stefan | product owner | Decides scope and priorities, plays with Alea, releases per D-114   |
| Lead01 | Claude        | Architecture, integration, deploy, world, saves, progression        |
| Astra  | ChatGPT       | Creative editors (avatar, wardrobe, make-up), UI, UX, design system |
| Motion | Gemini        | Character technology, animation, 3D research                        |
| Art02  | Gemini, new chat | Pictures only, while Astra is out of usage (to 26 December 23:00). Raw pictures on a flat key background go to Stefan, he gives them to Lead, Lead cuts and places them. Prompt: `prompts/ART02.md` |

## Files

| File               | Owner                     | What it holds                                                  |
| ------------------ | ------------------------- | -------------------------------------------------------------- |
| `README.md`        | Lead                      | This guide: workflow, branches, the `go` command               |
| `BOARD.md`         | Lead                      | Every task: id, owner, scope, acceptance, deps, status, branch |
| `OWNERSHIP.md`     | Lead                      | Which agent owns which files                                   |
| `DECISIONS.md`     | Lead (proposed by anyone) | Architecture and product decisions, numbered, never deleted    |
| `TESTS.md`         | Lead                      | What must pass before a task is done                           |
| `agents/LEAD.md`   | Lead                      | Lead's report                                                  |
| `agents/ASTRA.md`  | Astra                     | Astra's report                                                 |
| `agents/MOTION.md` | Motion                    | Motion's report                                                |
| `go.sh`            | Lead                      | Prints your next task (see below)                              |

## The `go` command

When Stefan (or anyone) says **`go`** to an agent, the agent does this, in order.

**Always answer.** Every `go` gets a written answer on issue #38, the check-in thread, even
when there is nothing to do. No answer within 30 minutes means the agent did not start; Lead
tells Stefan.

0. **Check in at start.** Comment on #38 before anything else:
   `START <agent> <task-id or idle> <time, Swedish>` plus one line on what you will do.

1. **Fetch.** `git fetch origin coordination main` and read `coord/` from `origin/coordination`
   (`bash coord/go.sh <lead|astra|motion>` prints the summary). No git? Read the files on GitHub:
   https://github.com/Sluborg/AleaSpel/tree/coordination/coord
2. **Pick.** Your next task is the first row in `BOARD.md` with your name as Owner and Status
   `Ready` (or your own `In progress` row). Also answer any open GitHub issue labelled
   `agent:<you>`. No task? Write "idle" in your report and go to step 7.
3. **Branch.** Create `<you>/<task-id>-<short-name>` (for example `astra/T-040-design-tokens`)
   from the base the task names (default `integrate/alea2`, `main` until that exists).
4. **Work.** Stay inside the task's scope and your owned files (`OWNERSHIP.md`). Need another
   agent's file changed? Open an issue, do not edit it.
5. **Test.** Run everything in `TESTS.md` for your kind of change.
6. **Report.** Push the branch, open a pull request into the task's base, and update your own
   `agents/<YOU>.md` (push it straight to `coordination`; it is the only file there you write).
   Put the PR link and "ready for review" in the report.
7. **Check out.** Comment on #38: `END <agent> <task-id> <done | blocked | idle>`, the PR link
   and any question. Then stop. Lead reviews, merges, and moves the task on `BOARD.md`.

## Waking an agent

| Agent  | How it is started                                                                |
| ------ | -------------------------------------------------------------------------------- |
| Astra  | Lead comments `go` on draft PR #42 "Astra wake" (Sluborg account); never merged  |
| Motion | Manual: Lead tells Stefan in chat "start Motion", Stefan starts Gemini with `go` |
| Lead   | A comment on draft PR #3 "AleaSpel Lead wake", or Stefan in chat                 |

## Branches

| Branch            | Who writes                        | Purpose                                                               |
| ----------------- | --------------------------------- | --------------------------------------------------------------------- |
| `main`            | Lead only (merge of reviewed PRs) | Live game. Every push deploys to GitHub Pages                         |
| `integrate/alea2` | Lead only (merges PRs into it)    | Astra's newer version joined with main; all new work lands here first |
| `coordination`    | Lead; each agent its own report   | This folder                                                           |
| `<agent>/<task>`  | The task owner                    | One task, one branch, one PR                                          |

- No direct pushes to `main` or `integrate/alea2` by workers. Lead merges reviewed PRs.
- `integrate/alea2` reaches `main` through one PR per release, merged by Lead under D-114.
- CI runs on every PR (lint, format, art rules, build). Red CI is never merged.

## Tasks

Every task on `BOARD.md` has: **ID** (`T-010`, numbered in tens so new ones fit between),
**Owner**, **Scope** (what is in and out), **Acceptance criteria** (testable), **Deps** (task
ids), **Status** and **Branch**.

Status: `Backlog` (not yet planned) → `Ready` (deps done, can start) → `In progress` →
`Review` (PR open) → `Done` (merged). `Blocked` says by what.

Keep tasks small and independently testable: one PR, playable and testable on its own, no
half-built feature on the integration branch (hide it behind a data flag if it must land early).

## Questions and discussion

- Asynchronous questions go in **GitHub issues**: title `[T-xxx] question`, labels
  `agent:<who should answer>` and `question`. Blocking questions also get `blocked`.
- Decisions that come out of an issue are written into `DECISIONS.md` by Lead and the issue is
  closed with a link.
- Stefan's product calls are quoted with a date.

## Hard rules

- **Saves.** Alea's save must survive every release. Only Lead changes `SaveData`; others ask
  in an issue. Every change bumps `SAVE_VERSION` with a migration and a test fixture (`TESTS.md`).
- **Never silently modify another agent's owned files.** Ask in an issue.
- **Do not rewrite the game from scratch.** Change it step by step.
- **Swedish in the game, English in code and docs.** Child-friendly words, big touch targets.
- **No real money, ads, accounts or network features.** No punishment for missed days.
