# SDD ledger — plan: docs/superpowers/plans/2026-12-19-iraqi-supermarket-simulator.md

User explicitly opted out of clarifying questions ("لا تسألني أسئلة") and asked for a plan before work + superpowers process; the plan and design docs were written first, then executed inline (native execution) with TDD-style verification via headless browser checks and unit tests.

## Executed tasks

- Task 1 (scaffold + engine + UI shell + fonts): complete — Vite 8 + three 0.187, Cairo woff2 bundled in `public/assets/fonts`, Arabic RTL menu/settings built. Verified: `npm run build` exit 0; headless menu mode + zero `__errs`.
- Task 2 (world + procedural assets): complete — store 18×12, backroom 8×6, annex 4.4×10 (gated), exterior facade/sidewalk/road/props, 40 labelled storage bins, shelves/fridges, counter+register, suppliers PC, delivery pallets, door, day lighting, quality presets. Verified by screenshots + draw-call/triangle stats.
- Task 3 (player + interaction): complete — pointer-lock FPS controller (WASD/Shift/mouse), circle-vs-AABB sliding collision, raycast interaction with per-item max distance, hold-E repeat, door toggle with collider. Verified in QA (movement, wall stop, door open/close).
- Task 4 (40 products + inventory + shelves): complete — 40 products / 5 categories, 9 procedural shapes, InstancedMesh renderer (1 call per stocked product), slot state 4 units/slot. Verified by unit tests + instanced count check.
- Task 5 (carry + bins + delivery + shelf visuals): complete — carry cap 8, bin pick, hold-E place, take-from-shelf with empty hands, delivery box unpack. Verified in QA.
- Task 6 (economy + day cycle + HUD + toasts): complete — cash-basis revenue/expenses, rent 15k + electricity 6k + salaries, 20% debt repayment, 08:00→22:00 clock (1.5 game min/s), lighting by hour, daily report. Verified by unit tests + QA.
- Task 7 (suppliers): complete — 4 suppliers with wholesale discount, cart, order, pay-or-borrow (debt cap 300k), one box per supplier, unpack to storage. Verified by unit tests + QA (cart 6,500 → boxes → storage).
- Task 8 (customers): complete — 29-node path graph, FSM enter→toShelf→browse→toQueue→queue→checkout→leave, patience 55s (+20% decor), price complaints above 1.2× fair, out-of-stock warning, queue of 4, door-aware waiting. Verified in QA + probe (state transitions logged).
- Task 9 (cashier): complete — manual scan overlay (E scans, Enter pays), auto cashier upgrade (0.45s / 0.22s per line), sale recorded to economy. Verified in QA (balance +250 exact, auto +250 exact).
- Task 10 (upgrades): complete — 11 upgrades all with real effects (shelves, unlock categories, fridges, decor, storage cap, annex expansion, worker auto-restock, auto cashier, fast checkout). Verified in QA (built shelves, cap 120, worker moved stock, conservation check).
- Task 11 (audio + settings): complete — 13 synthesized SFX + ambient loop (Web Audio, no files), quality Low/Medium/High, shadows toggle, sensitivity, volume, mute, persisted. Verified in QA (quality high + shadows off applied to renderer).
- Task 12 (save/load, reports, tests, build, docs): complete — versioned LocalStorage save (autosave 30s, pause, day end, beforeunload), Continue after full reload verified for balance/day/upgrades/storage/shelf slots/cap, reports panel, README, ASSET_CREDITS, QA report. `npm run build` OK (175.99 KB gzip JS), prod smoke 11/11.

## Rulings

- Ruling: all 3D models, textures and sounds are generated procedurally in code instead of downloading Kenney/Poly Pizza/ambientCG/Freesound packs — guarantees offline play, no license ambiguity, tiny bundle; the spec allows a self-made professional fallback when no asset fits. Cost if wrong: art style is stylized low-poly rather than photoreal.
- Ruling: supplier orders arrive immediately as boxes in the receiving area instead of "next morning" — makes the loop responsive and testable within one day. Cost if wrong: less day-to-day planning pressure.
- Ruling: any product may be placed in any empty shelf slot (category is soft guidance; customers prefer matching-category shelves). Cost if wrong: shelves can look disorganised, but organizing is still rewarded.
- Ruling: delivery = one box per supplier (up to 6 pending boxes, then stacked) instead of one box per product line — keeps the receiving area bounded with 40 products.
- Ruling: customers may set a price markup up to +50% in the inventory screen; >+20% over fair price triggers complaints and refusals. Cost if wrong: players who raise prices see fewer sales (intended).
- Ruling: pointer lock failure falls back to unlocked mouse-look (`input.fallbackLook`) so the game stays playable in environments where pointer lock is denied (headless QA, some embeds). Cost if wrong: unlocked play rotates the camera with raw mouse movement.
- Ruling: Worker restocks 1 slot per 1.8s tick (top-up partial slots first, then empty slots by category). Cost if wrong: fast restocking trivialises shelf work late-game.
- Ruling: simulation catch-up allows up to 14 fixed steps (0.24s) per rendered frame so slow machines (headless software WebGL ~3 FPS) do not run in extreme slow motion; the normal 60 FPS path is unaffected. Cost if wrong: a 0.24s stall is simulated at once after a hitch.
- Ruling: `PCFSoftShadowMap` replaced with `PCFShadowMap` because three 0.187 removed the former (console warning). Cost: slightly harder shadow edges.
- Ruling: save schema stores zero-stripped storage map; restore drops invalid pids/negative counts rather than rejecting the whole save. Cost if wrong: none observed.
- Ruling: `ConsumeRepeat` delivers a press even if the key was released before the next frame — fixes dropped interactions at low frame rates. Cost: none.
- Ruling: initial stock = 6 units of each of the 22 unlocked products, free of charge (opening stock). Cost if wrong: first day requires less supplier ordering.
- Ruling: annex expansion is pre-built hidden geometry toggled by `store_expand` (colliders enabled/disabled) rather than rebuilding walls. Cost if wrong: right wall mesh swap only tested in code path (not exercised in the automated run — the upgrade was not bought in QA).

## Known gaps (see docs/QA_REPORT.md)

- Real-GPU 60 FPS and audio listening were not measured (headless software WebGL ~3 FPS is not a benchmark; the 1024×576 low-quality probe measured ~3 fps in SwiftShader).
- Pointer-lock mouse look, audio audition and real player input feel = manual verification items.
- Day lighting evaluated at 08:00 (day), 19:40 (evening, interior lights on) and 22:00 closing only.
- Draw calls at default medium quality (~317) exceed the 100-call aspiration; the bulk is static world geometry (40 labelled bins = 80 calls, shelf frames, walls). Triangles are low (~3.5k). Further gain would need atlas-merging bins/shelf frames.
