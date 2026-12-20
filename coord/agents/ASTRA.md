# Astra report

## Now

- T-402 ready for review · [astra/T-402-pants-dress](https://github.com/Sluborg/AleaSpel/pull/56) · f25677c
- T-407 ready for review · [astra/T-407-colour](https://github.com/Sluborg/AleaSpel/pull/54) · 2321161
- T-408 ready for review · [astra/T-408-menu-polish](https://github.com/Sluborg/AleaSpel/pull/55) · 5e9c6e0

Idle pending Lead review. No unsubmitted Ready tasks or open questions.

## Log (newest first)

- 2026-12-20 [wake 7892236110](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7892236110). Three independent PRs from integrate/alea2 b11e91e. Lint, format, types, art (211 assets, zero errors, 16 existing warnings) and build passed on each. PRs include 412 × 915 Chromium screenshots. Stefan’s device and visual approval remain pending.
- T-402 #56: both shorts sit under the hem, leggings show below. Preserved tutu exclusion with dresses and compatibility with leotards. Production build tested through Garderob and Mitt lag for all three pairs. 16 rule cases passed separately and with #54 combined locally.
- T-407 #54: Färg follows the item. Original art until a colour is selected, then reuse it within the session. Tested three successive items, undo and redo.
- T-408 #55: removed hunt and reward logic, retained save data and version line (#51). Verified former star taps left storage unchanged and Stjärnhopp opened. Grounded beam and trampoline with soft shadows.

- 2026-12-20 [wake 7890525665](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7890525665). Lead merged #43 and #44 and split #45. Each new PR starts at integrate/alea2 32fb78d and changes one scene. All five local checks passed separately, 211 art assets with 16 existing warnings and no errors. Each PR links a 412 × 915 Chromium screenshot. Physical phone and combined integration testing remain with Lead.
- T-073: zoomed Rouge, one stroke to 20%, strength to 80%, undo twice restored all layers. Soft edges in preview, existing shape and amount saved. No freehand masks.
- T-072: tested all six shoes with a temporary inventory, page two last item, undo, redo, hold/release Före and return from bags.
- T-071: two gymnasts with independent training and party outfits, occasion restored on team switches and face return. Navigation memory lasts for the session.

- 2026-12-20, direct start [#38](https://github.com/Sluborg/AleaSpel/issues/38#issuecomment-7889491557). No old wake replayed. Both PRs target integrate/alea2 from 031a285. Lint, formatting, types, art (211 assets, zero errors, 16 existing warnings) and build passed on each. Phone screenshots linked from separate Astra review branches. Chromium emulation only.
- T-040: centralized UI tokens, 110-unit minimum, text pills, editor layouts and colour paging. Compared Mitt lag, Garderob and Sminkbordet at 412 × 915.
- T-060: scoring marker and ring share the original timing window. Two browser runs registered one hit on an in-window tap with the tween paused for capture.
