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

## Round 2 — characters, street/cars/doors, CPU guard (same plan, user request "عالج الشخصيات … طرق وسيارات وبيبان حقيقة + لاتاثر على المعالج")

- Characters rebuilt (`src/customers/avatar.js`): vertex-coloured merged parts (core+head+hijab/dishdasha+face, 2 arms, 2 legs), walk/idle animation per part, shared geometry cache per variant; shopper types normal / family (trolley) / impatient (×0.6 patience, +26% speed) / kid (0.7 scale, small list); basket attached to the hand. Staff NPCs (`src/customers/StaffNpc.js`): worker patrols backroom↔aisle and props the service door, cashier stands behind the counter — shown when the upgrade is owned, purely visual (gameplay logic unchanged).
- Street & exterior (`src/world/World.js`): two-lane road with edge lines, dashed centre line, zebra crossing, 4.8 m parallel parking bays, 4 parked cars (vertex-coloured merged geometry, colliders) + 2 looping moving cars, kerbs, two street lamps, two utility poles with overhead wires, speed-limit 40 sign, striped awning, AC units with brackets, left neighbour fabric shop + right pharmacy with roller shutters/signs, fence in front of the annex yard, buildings across the road with shutters, signs and upper windows. Spawn moved back to the empty parking bay (0, 5.4) for an establishing view; backroom doorway narrowed to 1.2 m.
- Real doors: double-leaf tempered-glass entrance with aluminium frames, pull handles, kick plates, “ادخل” decal and an open/closed sign on each leaf (texture swaps on toggle, children of the leaves so they swing); interactive green backroom service door (hinge swing, collider, “افتح/إغلاق باب المخزن” prompt, saved state); fridge doors get frame bars, handles and a glass pane.
- CPU guard: FPS cap setting 30/60/unlimited (frames are skipped, not just throttled); adaptive resolution guard 0.6–1.0 reacting to sustained <46 fps; shadow map on-demand (autoUpdate=false, refreshed ~3×/s or when the world marks dirty); static geometry merged per material; 40 bins → 1 InstancedMesh + 1 atlas label mesh; shelf frames merged per material (3 meshes); customer/staff/car geometry shared with vertex colours; HUD DOM writes only on change; all CSS backdrop-filters removed; audio + ambient suspended when the tab is hidden; product-sales tracking added (top sellers in Reports).
- Ruling: staff NPCs are visual only (no extra collision/pathfinding cost); a worker passing the doorway auto-opens the backroom door and leaves it open. Cost if wrong: player may find the back door open after the worker passes.
- Ruling: the parked centre bay in front of the entrance is left empty so the zebra crossing is never blocked. Cost: one fewer parked car in front.
- Ruling: adaptive resolution is disabled automatically while the FPS cap is 30 (low FPS is by design there, not load). Cost: none.
- Verified: `npm test` 11/11; dev E2E 125 checks; prod smoke; live GitHub Pages redeployed.

## Round 3 — real CC0 models from the internet + laptop-safe first run (user: "البارحة كامت تعلك الحاسبة … حمل موديلات وطبقهن")

- Downloaded 4 CC0 Kenney kits via `scripts/fetch-assets.mjs` (kenney.nl download-link API → `.cache/kenney/`, git-ignored): Food Kit 2.0 (201 GLB), Car Kit 3.1 (51 GLB), Mini Characters 2.0 (rigged 7-bone characters with 30+ clips), Blocky Characters (kept unused). Licences copied to `public/assets/models/licenses/`.
- `scripts/build-models.mjs` (Node, no deps): parses GLB JSON/BIN, merges every primitive with node world transforms, strips TANGENT, normalises (food: max-dim=1, base y=0; cars: rotate +Z→+X, length 4.3 m, base y=0) and packs **30 models into one `models.bin` (936 KB)** + `models.json`. Copies 10 character GLBs (2.4 MB) + palette textures.
- `src/world/ModelLibrary.js`: loads pack + palette textures (NearestFilter, sRGB) into BufferGeometries (zero-copy views over one ArrayBuffer) and 10 characters via GLTFLoader (shared palette texture, normScale = 1.72 / nativeHeight). Boot overlay in `index.html` + async `src/main.js` (progress bar, 20 s timeout, procedural fallback on failure).
- Products: 34 of 40 products now map to Kenney food models (`model:` in `src/data/products.js`); `ProductRenderer` picks model geometry + shared palette material with `fit = SHAPE_HEIGHT[shape]` (instanced, still one draw call per product id); 6 products keep procedural shapes.
- Cars: 4 parked (hatchback-sports, sedan, suv, van) + 2 moving (taxi, delivery) Kenney models; colliders widened to ±2.1 m × z 3.62–5.88; old box-car geometry kept as fallback.
- Characters: `avatar.js` rewritten on Kenney Mini Characters — SkeletonUtils clone per instance, AnimationMixer with idle/walk/sprint clips (+holding clips), crossfade 0.18 s, arm-bone override (-1.22 rad) for the trolley push pose, basket mounted at the right side in group space (metres). Pool: 5 men, 4 women, 1 worker (cashier reuses male-b). Fallback box if pack missing. Customer.dispose stops the mixer.
- Laptop safety: `Game.detectGpu()` reads `WEBGL_debug_renderer_info`; first run on integrated/software GPU (Intel/Iris/UHD/HD Graphics/SwiftShader…) auto-selects light profile (quality low, shadows off, fpsCap 30, adaptive res) + one-time toast; settings key bumped to v2 so old saved presets are re-detected; GPU name shown in Settings; `frame()` returns immediately while `document.hidden`.
- Ruling: used Kenney Mini Characters (human rigs with faces) over the in-house vertex-coloured boxes — 2 draw calls per character, 10 shared GLBs; cost if wrong: more GPU skinning on old iGPUs, mitigated by low profile (no shadows, 30 fps cap, adaptive res 0.6–1.0).
- Ruling: Kenney food models for 34 products, procedural for 6 without a good match (tissue, garbage_bags, light_bulb, sponge, hangers, fan). Cost if wrong: style mix between modelled + procedural items on the same shelf.
- Verified: `npm test` 11/11; dev QA **127/127**; build 800.93 kB (210.71 kB gzip), dist 4.3 MB; prod smoke **12/12** locally and live; gh-pages redeployed.

## Known gaps (see docs/QA_REPORT.md)

- Real-GPU 60 FPS and audio listening were not measured (headless software WebGL ~3 FPS is not a benchmark; the 1024×576 low-quality probe measured ~3 fps in SwiftShader).
- Pointer-lock mouse look, audio audition and real player input feel = manual verification items.
- Day lighting evaluated at 08:00 (day), 19:40 (evening, interior lights on) and 22:00 closing only.
- Draw calls at default medium quality (~317) exceed the 100-call aspiration; the bulk is static world geometry (40 labelled bins = 80 calls, shelf frames, walls). Triangles are low (~3.5k). Further gain would need atlas-merging bins/shelf frames.
