# QA Report — Iraqi Supermarket Simulator 3D

> **Round 3 addendum (Kenney CC0 models + laptop-safe first run):** `npm test` → 11/11; dev E2E → **127/127** (new checks: model pack ready 30 food/car + 10 chars; cars & products use Kenney meshes with palette textures; customer avatar is a rigged GLB with AnimationMixer + basket); build → 800.93 kB (210.71 kB gzip), `dist/` 4.3 MB (models.bin 936 KB + 10 character GLBs 2.4 MB); prod smoke → **12/12** locally and on GitHub Pages (incl. model pack loaded, boot loader removed). GPU detection on headless SwiftShader auto-selected the light profile (quality low, shadows off, fpsCap 30) — the same branch an Intel Iris/UHD laptop takes. Visual checks: product models sit correctly on shelf boards; parked cars grounded and aligned; characters show faces, idle/walk clips, trolley push pose; night lighting unchanged (dusk/night shots re-verified earlier). Not verified: FPS on real Intel Iris Plus hardware, audio.
> Round 2 notes kept below. `npm test` → 11/11; dev E2E → **125/125** checks (0 page errors, 0 console errors); production build → 184.67 kB gzip JS; prod smoke 11/11; live GitHub Pages smoke 11/11.
> New E2E checks in Round 2: 40 instanced bins behind one interactable + 2 moving cars + 4 parked-car colliders; backroom door prompt/open/pass-through/close/blocked cycle (player walks to z < −12.3 through the door); animated avatar (core + arms + accessory), family shopper with trolley; best-seller units tracked per product after checkout; worker/cashier NPCs appear with their upgrades; FPS cap 30 stored; adaptive resolution off→scale 1→on.
> **Performance after the merge pass (measured, same machine/screenshots):** medium quality 1280×720 at spawn: **76–118 draw calls, 3.4–7.9k triangles** (was **317 calls / 3.5k tris** in Round 1); low quality 1024×576 in gameplay QA views: **43–88 calls, ~6k triangles**; memory after 3× new game: geometries **88** (was 140), textures **27** (was 61), scene children **92** (was 156) — flat. 40 bins dropped from 80 draw calls to 2; shelf frames ~10 → 3 meshes each; 4 parked + 2 moving cars = 6 meshes; customers 3–6 meshes each from shared vertex-coloured geometry.
> Night-lighting pass (after `scripts/night-shot.mjs` at 19:00 / 21:30, graded by vision 6/10 → 9/10 inside, 8/10 outside): hemisphere `0.08 + 0.96·day`, street lamps `night·26` (dist 22, decay 2), interior lamps `3 + night·32` (dist 15, decay 1.7, first 2 ordered diagonally), warm emissive windows (`0.12 + night·1.0`), canvas signs get `emissiveMap = map` at `night·0.5` (no extra draw calls), speed-limit sign turned to face the road. Dusk/night shots: `qa-shots/30..33-*.png`.
> Not verified automatically: real-GPU FPS (headless SwiftShader measured 4–5 fps before the adaptive guard dropped render scale to 0.6), pointer-lock feel, audio audition.

All results below come from commands executed in this session. Headless browser = Chrome (playwright-core, `--use-angle=swiftshader`) at 1024×576, quality set to *Low* for the dev run (software WebGL renders ~3 FPS at higher presets).

## 1. Summary

| Check | Command | Result |
|---|---|---|
| Production build | `npm run build` | ✅ exit 0 — `dist/assets/index-*.js` 678.78 kB (gzip **176.17 kB**), CSS 15.82 kB (gzip 4.11 kB) |
| Logic unit tests | `npm test` | ✅ **10 / 10** pass |
| Browser E2E (dev server :5173) | `npm run qa` | ✅ **106 / 106** checks pass, 0 page errors, 0 console errors |
| Production smoke (:4173) | `node scripts/prod-smoke.mjs` | ✅ **11 / 11** checks pass, 0 failed requests, 0 console errors |
| Memory plateau (3× new game) | inside prod-smoke | ✅ geometries 140 → 140 → 140, textures 61 → 61 → 61, scene children 156 → 156 → 156 |

Artifacts: `qa-report.json` (dev E2E), `qa-prod-report.json` (prod), screenshots in `qa-shots/` (git-ignored).

## 2. What the browser E2E actually executed (real inputs, real loop)

Boot & menu
- Menu mode, canvas rendering, Continue disabled with no save, Cairo font loaded.

Movement / camera / collision
- Hold `W` 1.2 s → player advances (z 2.60 → < 2.10).
- Walk into the left wall for 2 s → stops at x ≈ −8.58 (wall face −8.90 + radius 0.32), no tunnelling.
- `Shift`+`W` covers > 2 m in 1 s.

Door
- Aim at door → prompt `إغلاق باب المتجر` appears in the 3D raycast **and** in the HUD.
- `E` closes (collider blocks customers/player, prompt flips to `فتح باب المتجر`); `E` reopens.

Storage → carry → shelf → back
- Aim storage bin `water` → prompt → `E` → carry `{water ×6}`, storage 6 → 0.
- Aim shelf slot → `E` ×4 → slot holds `{water ×4}`, carry 2; another `E` on the full slot is refused (count stays 4).
- Place remaining 2 in slot 1 → hands empty; instanced product visuals = 6.
- Empty-handed `E` on slot 1 → picks up 2 back (slot `null`), re-place works.
- Aim cola bin → `E` → aim occupied water slot → prompt `الخانة تحتوي ماء…` and `E` does **not** overwrite (slot0 unchanged, carry keeps cola); place cola in empty slot 2 ✓.

Suppliers
- `B` opens panel (mode `panel`); `+10 water`, `+10 bread` ×2 → cart total 6,500 (= 10×150 + 20×250 wholesale) ✓.
- `place-order` → balance 500,000 → 493,500; 2 delivery boxes spawned (one per supplier); `Q` returns to `playing`.
- Walk to each box, `E` → storage water 10, bread 26 (6 seeded + 20), boxes cleared.

Customers & manual checkout
- Spawn customer (list: water, budget 50 000, speed 4.5) → walked from the pavement through the door, browsed `g_drinks`, took 1 water, queued, arrived at Q0 (`frontCustomer()` true).
- Behind the counter, aim at the register → prompt `بدء المحاسبة — زبون اختبار (1 منتج)` → `E` opens the cashier overlay (session total 250).
- `E` scans the line (scanIdx 0 → 1); `Enter` pays: balance 493,500 → **493,750**, today.revenue 250, items 1, sales 1, session finished, customer leaves and despawns. `Q` returns to playing.

Upgrades (all 11 bought and verified)
- `extra_shelves` → shelf `g_extra` built + interactable registered.
- `unlock_cleaning` → shelf `g_cleaning`; `unlock_sweets` → `g_sweets`; `unlock_household` → `w_household`.
- `fridges` → `f3`, `f4`; `storage_expand` → storage cap 60 → 120; `decor` → `decorOn` + decor group visible.
- `fast_checkout` → `cashier.scanInterval()` 0.45 → 0.22.
- `store_expand` → annex visible, right wall mesh hidden, annex colliders enabled, wall passage free, shelves `a1`,`a2` built; player held `W` from x 7.8 and walked to **x = 12.98** inside the annex; placed cola on `a1` slot 12.
- Balance deductions matched exactly (`balSet − cost`).

Worker (hired)
- `give('chips', 8)` → within seconds shelf units rose (6 → 9) and `shelf + storage` total stayed conserved (+8).

Day end
- `ESC` pauses → `close-day` → confirm → mode `report`; breakdown rent 15,000 + electricity 6,000 + salaries 12,000 (worker) applied; `rep.balance === balBeforeClose − 33,000`; `net === revenue − expenses`; history length 1.
- `next-day` → day 2, 08:00, phase open, door open.

Auto cashier (hired)
- Spawn customer (dish_soap) → hired cashier served the queue without player: balance 1,880,000 → **1,881,750** (+1,750 = dish soap price ×1).

Natural spawning
- Skip to 10:05 on day 2, `spawnEnabled = true` → a walk-in customer spawned within seconds.

Lighting
- Medium quality at ~19:40: sun intensity 0, store point lights 29 (night factor 1) → interior lit at night. Low quality lifts hemisphere light instead (no point lights).

Save → full page reload → Continue
- Reload returns to menu with Continue enabled.
- After Continue: balance, day 2, all 11 upgrades, storage map, `g_drinks` slot array (24 slots incl. partial counts), storage cap 120, rebuilt shelves (`g_extra`, `g_cleaning`) — all equal to the pre-reload snapshot; `__errs` empty.

Settings
- Quality `high` → renderer quality high + shadows on; shadows toggle → `renderer.shadowMap.enabled = false` and sun `castShadow = false`; closing settings returns to the pause menu; Resume returns to playing.

Clock-driven close
- `skipMinutes(+24h)` → 22:00 → `day:closing` → report mode, `lastReport.day === 2`.

## 3. Bug tracker (found during QA → fixed → re-verified)

| # | Symptom | Root cause | Fix | Verified by |
|---|---|---|---|---|
| 1 | Boot crash `mats.signMaterial is not a function` | `Shelf.build` called a World method on the materials object | Use `this.world.signMaterial(...)` | dev E2E + prod smoke boot checks |
| 2 | Press `E` on storage/shelf lost on slow frames | `consumeRepeat` required key still held; a keydown+keyup inside one frame vanished | Deliver the pending press even when already released | movement/shelf E tests |
| 3 | Customer pushed into the queue 3× and skipped checkout | `_finishBrowse` left `state = 'browse'` after `goToNode`, so browse timer fired every frame | `goToNode` sets `state = nextState`; `sendToQueue` guards duplicates | probe (state log) + QA walk-to-register & auto-cashier |
| 4 | Shelf slots empty after Continue | `Inventory.restore` ignored the saved `shelves` map | Restore through `shelfManager.restore` | continue test (g_drinks JSON equal) |
| 5 | Evening looked too dark at Low quality | Low quality has 0 point lights | Hemisphere light lifted at night when `pointLights === 0` | lighting test (medium) + evening screenshot |
| 6 | `PCFSoftShadowMap has been removed` warning (three 0.187) | API removed | Use `PCFShadowMap` | diag console scan |
| 7 | Stale "empty slot" prompts in headless QA | Test read prompt before a frame ran at ~3 FPS | QA waits for rendered frames (`settle`) between actions | 106/106 |
| 8 | Day-report screenshot appeared blank | Panel CSS fade-in had not progressed in the frozen headless compositor | Shorter animation + QA waits 0.9 s before shot | screenshot 17-day-report.png |

## 4. Performance measurements (headless SwiftShader — not a GPU benchmark)

| Scenario | Draw calls | Triangles |
|---|---|---|
| Menu attract camera | 334 (medium) | — |
| New game, default medium (1280×720 prod) | 317 | 3,462 |
| Playing, low quality (1024×576, final QA frame) | 46 | 4,608 |
| Memory after 3× newGame | geometries 140, textures 61, scene children 156 (flat) | — |

Bundle: **176.17 kB gzip JS + 4.11 kB gzip CSS**; fonts two woff2 files ≈ 65 kB total (loaded from `/assets/fonts/`).

## 5. Not verified automatically (manual items)

- Real-GPU frame rate (target 60 FPS) and pointer-lock mouse-look feel.
- Audio audition (all sounds are synthesized; only "no error thrown" is machine-checked).
- Physical play-through over multiple in-game days with natural customers (QA drives customers/scenario with seeded state at ~3 FPS).
