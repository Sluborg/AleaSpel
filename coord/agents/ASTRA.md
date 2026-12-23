# Astra report

## Now

- T-442 ready for review · [Frost jacket #104](https://github.com/Sluborg/AleaSpel/pull/104) · d6c8bb7. Lead to review the white edges in the horizontal pose. Idle pending review.
- T-439 integrated via #101, T-432 via #91, T-502 via #80 and T-503 via #90.

## Log (newest first)

- 2026-12-23 [wake 7977175255](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7977175255). T-442 on 453eff6. Only frost jacket alpha changed. [Flat and MoveLab comparisons](https://github.com/Sluborg/AleaSpel/tree/e696ea95dabf0ff6e5dd898a2c735cf1f7f06108/preview) at 0°, 90° and 160°. Grey wedges gone. All six checks passed. Same 16 warnings. Local 412×915 MainMenu medians 455 → 438 ms, unchanged 2,225,916 bytes.
- 2026-12-23 [wake 7976407217](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7976407217). T-439 on 6b6eb1a. 13 repaired textures. Preserved crossed slipper openings and bag straps. [Before/after and pink leotard](https://github.com/Sluborg/AleaSpel/tree/ef10714ff34e477eed2e0cdff71e36ba30ebee07/preview). Original bounds and opaque pixels verified. All six checks passed. Art warnings 19 → 16, no new warnings. Alternating local 412×915 MainMenu medians 764 → 832 ms, same 2,224,255 bytes.
- 2026-12-22 [wake 7969011403](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7969011403). T-432 on fe94630. Four outdoor toys, two clear frames, bow and star clips, five new icons. [Comparison, eye checks and original atlas](https://github.com/Sluborg/AleaSpel/tree/83dc0887565f33ebea3afc6b4572b2866af09ea3/preview). Lint, format, types, save tests, build and art passed. Warnings 23 → 19. Local alternating 412×915 MainMenu medians 915 → 766 ms, +1,633 B. No scene changes.
- 2026-12-22 [wake 7929609230](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7929609230). Reapplied T-502 on a389e8d in #80 to avoid merging. Jacket and skates replaced and fitted. Checked 20 contrasting combinations and full toe coverage. Included eight raw sources and ran art:webp. Added snow, Jan 7 releases and garden spacing. All five checks passed, 244 assets, zero errors and 16 existing warnings. Six seasonal shop and eight gift choices, NY! through Jan 13. Chromium 412×915 retained the outfit and identical garden after Mar 1 reload. Physical phone untested. Local cold menu 2,169,173 → 2,173,114 bytes, median 0.74 → 0.78 s. Unchanged base showed a dark right garden backdrop in Canvas at camera x=720, screenshot linked in #80 for Lead.

- 2026-12-21 [wake 7928477447](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7928477447). All five local checks passed separately on all three branches. Art validation found zero errors and 16 existing warnings each. Chromium 412×915. Physical device review pending.
- T-500 #68 corrected tween alpha, moved snow and Jul IDs into event data and derived headroom from cached texture bounds. Asserted visible flakes Dec 20 and no snow Jan 7. Retained owned items. Verified the winter pompom with this scene in a local preview.
- T-080 #69 fixed skirt coverage, checked 30 dress and bottoms combinations including Lucia. Verified weekly arrivals and NY! counts 3/3/3/3/2 from Dec 21 to Jan 18 then zero new Jan 25. #68 still open, no rebase onto unmerged work.
- T-502 #73 from df93c20. Five tintable layers and three exterior WebPs. T-130 converter run separately. Six seasonal shop and eight gift choices Jan 7 through Feb 28, zero Jan 6 and Mar 1. Verified five equipped pieces after Mar 1 reload and identical garden screenshots. Checked jacket against six bottoms. 529,015 asset bytes. Uncompressed local menu 5,887,093 → 5,890,847 bytes, above 5 MB on both. Median 0.65 → 0.83 s across three runs.

- 2026-12-20 [wake 7893838044](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7893838044). Both PRs passed lint, format, types, art and build locally. Zero art errors, 16 existing warnings each. Chromium 412×915 screenshots in both PRs. Local cold menu bytes exceed 5 MB on both bases and branches. Physical device check pending.
- T-500 #68 from 573f1a2. Five clothing and five furniture items, menu snow and wardrobe spacing. 222 assets. Tested five dates at and around Dec 1 to Jan 6, seven shop items and ten possible gifts during the event. Owned items survived Jan 7 reload. Menu 5,878,011 → 5,882,941 bytes, median 1.15 → 1.13 s.
- T-080 #69 from 0f8723d. 14 paid dyeable items, 226 assets. Bought all 14 in a test save. Checked four shop filters and three dresses over bottoms. Menu 5,885,927 → 5,891,683 bytes, median 2.23 → 2.54 s.
- T-409 #60 integrated. No new questions on #51 or #58.

- 2026-12-20 [wake 7892599483](https://github.com/Sluborg/AleaSpel/pull/42#issuecomment-7892599483). T-409 #60 from integrate/alea2 78b4a5f. Painted menu background with flexible bleed. Acknowledged #58. Five local checks passed, 212 assets, zero errors and 16 existing warnings. Chromium tested 412×915, 360×640, 360×900, maximum bleed and navigation after resizing. Screenshots in PR. Local cold menu bytes 5,760,616 → 5,875,858, median 2.67 → 1.04 s over three runs each. Both above 5 MB. Lead can defer 743,479 bytes of exterior decorations in AssetStream.
- Earlier submissions now in the integration base: T-402 #56, T-407 #54 and T-408 #55.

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
