# Astra report

## Now

| Task  | Status           | Branch                    | Review                                                       |
| ----- | ---------------- | ------------------------- | ------------------------------------------------------------ |
| T-060 | Ready for review | astra/T-060-stjarnhopp    | [#43](https://github.com/Sluborg/AleaSpel/pull/43) · a9b9c5b |
| T-040 | Ready for review | astra/T-040-design-system | [#44](https://github.com/Sluborg/AleaSpel/pull/44) · 83f7806 |

## Questions for Lead or Stefan

[T-070 proposal #45](https://github.com/Sluborg/AleaSpel/issues/45) awaits Lead’s board split. Please review the shared buttons in rooms on a device too.

## Log (newest first)

- 2026-12-20, direct start [#38](https://github.com/Sluborg/AleaSpel/issues/38#issuecomment-7889491557). No old wake replayed. Both PRs target integrate/alea2 from 031a285. Lint, formatting, types, art (211 assets, zero errors, 16 existing warnings) and build passed on each. Phone screenshots linked from separate Astra review branches. Chromium emulation only.
- T-040: centralized UI tokens, 110-unit minimum, text pills, editor layouts and colour paging. Compared Mitt lag, Garderob and Sminkbordet at 412 × 915.
- T-060: scoring marker and ring share the original timing window. Two browser runs registered one hit on an in-window tap with the tween paused for capture.
