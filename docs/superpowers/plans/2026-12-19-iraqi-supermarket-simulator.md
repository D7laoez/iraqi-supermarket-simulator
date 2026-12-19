# Iraqi Supermarket Simulator 3D — Implementation Plan

> **For agentic workers:** execute task-by-task in order (checkbox steps). The spec is the user's full prompt (attached file `pasted_content_2026-12-19_05-24-16-260_74d10a.txt`). The user opted out of clarifying questions: execute directly, ledger every ruling.

**Goal:** Ship a complete, playable Arabic-RTL 3D supermarket simulator (first person, Three.js + Vite, ES modules) running fully offline from local assets.

**Architecture:** One `Game` orchestrator owns a single `state` object. Render/gameplay modules (`world`, `player`, `interaction`, `customers`, `cashier`) are pure Three.js/DOM-free where possible; systems (`economy`, `suppliers`, `inventory`/shelf state, `upgrades`, `save`, `audio`, `systems/dayCycle`) are plain data + events on a tiny EventBus. UI is DOM-only, written in Arabic with `dir="rtl"`. All 3D geometry and textures are procedural (canvas textures, shared geometries/materials); all sounds are Web Audio synthesized at runtime — no network at play time.

**Tech Stack:** Vite, three (latest), vanilla JavaScript ES Modules, HTML5/CSS3, Web Audio API, LocalStorage. Playwright-core (dev only) for headless QA using system Chrome.

**Spec:** `docs/superpowers/specs/2026-12-19-iraqi-supermarket-simulator-design.md`

## Global Constraints

- Start balance: `500000` IQD; all prices shown in د.ع.
- 40+ products; each with name, buyPrice, sellPrice, storage qty, shelf qty, visual, category, margin.
- Arabic RTL UI, free Arabic font loaded locally from `public/assets/fonts/`.
- No paid/online services; all assets local (`public/assets/...`); `docs/ASSET_CREDITS.md` lists every asset.
- Directory layout exactly as spec §13: `src/{core,world,player,interaction,products,customers,cashier,economy,suppliers,inventory,upgrades,save,audio,ui,systems}`.
- Controls: WASD move, mouse look, Shift run, E interact, ESC pause, Tab inventory, B suppliers, U upgrades, R reports; P place-mode not needed (context E).
- Quality presets Low/Medium/High + shadow toggle; `renderer.setPixelRatio` scaled; clamp `dt <= 0.05`.
- Save keys: money, stock, shelf slots, upgrades, store level, day, stats, settings — versioned schema, autosave.
- No TODO/stub bodies in deliverables; build must pass; headless smoke test must pass with zero console errors.

## Review Focus

- Interacting through a wall or from >2.2 m — raycast must use real meshes + distance cap, and the prompt must hide.
- Placing a product on a shelf of the wrong category when holding a different product — must not overwrite occupied slots.
- Customers walking into walls / frozen queue — waypoint graph + stuck timeout must recover.
- Checkout total mismatch vs. item sum — single source of truth in cashier session, economy receives the same total.
- Save round-trip after upgrades/expand — reloaded world must rebuild geometry (gates/shelves/fridges) and restore shelf slots.

---

### Task 1: Scaffold + Engine + UI shell

**Files:** `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/core/{Game,Engine,Input,EventBus,config}.js`, `src/ui/ui.css`, `src/ui/UIManager.js`, `src/audio/AudioManager.js`, fonts in `public/assets/fonts/`.
**Produces:** `new Game(root)`; `window.__game` debug facade; `EventBus` (`on/off/emit`); `Engine.setQuality(q)`, `Engine.setShadows(bool)`; main menu (new/continue/settings) → `state.mode` in `menu|playing|paused|panel`.
- [x] Scaffold, install `three` + `vite` + `playwright-core` (dev), download Cairo woff2.
- [x] Engine + loop (fixed sim step 1/60, render each rAF), resize, quality presets.
- [x] Menu/settings UI in Arabic RTL; boot hides loader without rAF dependency.
- [x] Verify: `npm run build` exit 0; headless page shows menu, `state.mode === 'menu'`, `__errs` empty.

### Task 2: Procedural assets + World

**Files:** `src/world/{textures.js,World.js,colliders.js}`, `src/products/{productVisuals.js}` later.
**Produces:** `World` with `colliders` (AABB list, `resolveCircle`), `interactables`, `shelves[]`, `storageBins[]`, `receivingArea`, `register`, `door`, outdoor, `updateLighting(hour)`, `applyUpgrades(upgrades)` (gates for expand/fridges/decor).
- [x] Canvas textures: floor tiles, wall paint, shelf metal/wood, asphalt, fridge glass, labels.
- [x] Store shell (18×12), backroom (8×6) with doorway, exterior facade + sign + sidewalk + road, ceiling lights, shelves by category, fridges, cashier desk + register, storage racks with 40 bins, receiving pallets, door with swing animation.
- [x] Lighting: hemisphere + directional sun (time-based) + interior point lights toggled by quality; shadows for High only.
- [x] Verify: headless `renderer.info.render.calls < 100` (or documented), camera spawn not inside collider.

### Task 3: Player + Interaction

**Files:** `src/player/Player.js`, `src/interaction/Interaction.js`.
**Produces:** `Player.update(dt, input)`; `Player.teleport(x,z)`; `Interaction.update()` sets `prompt` + dispatches `E` on nearest aimed interactable within 2.4 m; interactables have `{pos, radius, label(), action()}`.
- [x] Pointer-lock FPS controller, WASD + Shift, capsule-vs-AABB sliding collision, head bob, footsteps event.
- [x] Raycast from camera center against interactable hit-meshes; prompt text; E handler with 150 ms hold-repeat for place/take.
- [x] Door: E toggles open/close, blocks customers when closed, swing animation.
- [x] Verify: headless: teleport + simulated key input moves player; blocked by wall; prompt appears near door; E opens door.

### Task 4: Products + Inventory state + Shelves

**Files:** `src/data/products.js` (40 products), `src/products/ProductCatalog.js`, `src/inventory/Inventory.js`.
**Produces:** `PRODUCTS` array (`id,name,cat,buy,sell,color,shape`), `Inventory` with `storage[pid]`, `shelves[unitId][slot] = {pid,count}`; `shelfCapacity=4` per slot.
- [x] 40 products across `drinks, food, cleaning, sweets, household`; locked categories gated by upgrade.
- [x] Product mesh factory (9 shapes: bottle, can, box, bag, carton, jar, pouch, roll, pack) sharing geometries + label textures.
- [x] Inventory API: `addStorage`, `removeStorage`, `takeFromStorage(pid,n)`, `placeOnShelf(shelfId, slotIdx, pid)`, `takeFromShelf`, `totalShelf(pid)`, `soldFromShelf`.
- [x] Verify: unit test via node (`npm test` → `node --test`) for inventory invariants.

### Task 5: Carry + Storage bins + Receiving + Shelf visuals

**Files:** `src/systems/CarrySystem.js` (in interaction or player), `src/world/ShelfManager.js`? → `src/inventory/ShelfManager.js`.
**Produces:** `Carry` `{pid,count}` max 8; hold-E take from bin, place on aimed slot.
- [x] Shelf visual sync: per-slot stack meshes (max 4 shown, count label on HUD prompt); empty slot prompt.
- [x] Storage bins: 40 labeled boxes on racks in backroom, E picks up to capacity from storage.
- [x] Receiving: pending boxes appear on delivery; E unpacks into storage.
- [x] Verify: headless flow: take from bin → carry 6 → aim shelf → place → shelf count + storage count consistent.

### Task 6: Economy + DayCycle + HUD + Notifications

**Files:** `src/economy/Economy.js`, `src/systems/DayCycle.js`, `src/ui/Hud.js`.
**Produces:** `Economy` `{balance, debt, transact(amount,reason), daily stats, endDay()}`; `DayCycle` `{day, minutes, phase: 'open'|'closing'|'closed', speed}`; `hud.toast(msg,type)`.
- [x] Money, revenue, expenses, rent (15,000/day), electricity (5 grants? no: 6,000/day), salaries (worker 12,000, cashier 15,000), net profit computation, daily history.
- [x] Clock 08:00→22:00 (40 s per game hour), lighting interpolation, day-end report modal + next day.
- [x] HUD: balance, day/time, carry, prompt, crosshair, notifications, open/closed badge, FPS-lite? (optional).
- [x] Verify: node unit test for endDay net math; headless: day advances, report appears, balance changes.

### Task 7: Suppliers

**Files:** `src/suppliers/Suppliers.js`, `src/data/suppliers.js`, UI panel in `UIManager`.
**Produces:** `Suppliers.placeOrder(cart)` → deducts (or debt if insufficient and credit limit allows), schedules delivery next morning; `receiveDelivery()`.
- [x] 4 suppliers (drinks/food, cleaning/household, sweets, general) with wholesale discount vs buy price.
- [x] Panel: products with wholesale price, qty +/- , total, place order, debt display.
- [x] Delivery boxes spawn at receiving area; E unpacks into storage; debt auto-repaid 20%/day from balance.
- [x] Verify: headless: order 10 units → balance -cost → end day → box appears → unpack → storage +10.

### Task 8: Customers NPC

**Files:** `src/customers/{CustomerManager,Customer,paths.js}`.
**Produces:** `CustomerManager.update(dt)`, `queue[]`, `spawn(budget)`, `activeCount`.
- [x] Waypoint graph (door → aisle points → shelf points → queue → exit); A* not needed, small hand-built graph + straight segments.
- [x] FSM: enter → browse (pick 1–5 products from category shelves within budget) → queue → checkout (wait for cashier/player) → leave. Patience timer, angry reaction if waiting > 70 s or price > 1.35× base; leave empty-handed.
- [x] Customer avatar: capsule body, head, arms, walk bob, pricey speech bubble text.
- [x] Verify: headless: spawn customer with budget, force fast path, reaches queue; leaves after auto-cashier resolves.

### Task 9: Cashier

**Files:** `src/cashier/Cashier.js`.
**Produces:** `Cashier.startSession(customer)`, `scanNext()`, `finish()`; auto-cashier upgrade auto-processes queue every `checkoutSeconds`.
- [x] Register interactable opens checkout overlay: items list, scan (E/Space or button), running total, pay button.
- [x] Scans use `sellPrice` (from product def, editable? keep fixed), compute total, commit sale to Economy + stats, customer pays cash, change shown.
- [x] Auto-cashier: processes queue with timer; faster-checkout upgrade reduces scan interval.
- [x] Verify: headless: customer in queue → open register → scan all → pay → economy.revenue increased by exact total.

### Task 10: Upgrades

**Files:** `src/upgrades/Upgrades.js`, `src/data/upgrades.js`, UI panel.
**Produces:** `Upgrades.owned`, `buy(id)`, `has(id)`, effects: `storeLevel`, `extraShelves`, `fridges`, `decor`, `storageExpand`, `worker`, `cashier`, `fastCheckout`, `unlock:cleaning/sweets/household`.
- [x] 12 upgrades with cost, requirement, real effect hooks (World rebuild extra units/fridges/decor, worker auto-restock loop 6 s per unit, auto-cashier flag, unlocked categories).
- [x] Panel: cards with cost, owned/buy buttons, disabled with reason.
- [x] Verify: headless: buy shelf upgrade → new shelf exists + interactable; worker restocks shelf from storage over time.

### Task 11: Audio + Settings

**Files:** `src/audio/AudioManager.js` (complete), settings in `src/core/Settings.js`.
- [x] Synthesized sounds: door creak, footsteps, pickup/place, scan beep, cash register ka-ching, payment, ambient hum (low loop), UI click/alert, day chime.
- [x] Unlock AudioContext on first user gesture; volume slider; mute persists.
- [x] Settings: quality Low/Medium/High, shadows on/off, sensitivity, volume — persisted, applied live.
- [x] Verify: headless: `audio.init()` then `audio.play('scan')` no error; settings change updates `renderer` props.

### Task 12: Save/Load + Reports + Polish + Tests + Build + Docs

**Files:** `src/save/SaveSystem.js`, `src/ui/Reports.js` (or in UIManager), `tests/*.test.mjs`, `scripts/qa.mjs`, `README.md`, `docs/ASSET_CREDITS.md`.
- [x] Save version 1: money, storage, shelves, receiving, upgrades, day, clock, stats, history, settings, player pos, economy. Autosave every 30 s + at day end + on pause; Continue restores; New Game confirms wipe.
- [x] Reports screen: daily history table, totals, best day.
- [x] Fixes from QA; production build; README; ASSET_CREDITS; final report.
- [x] Verify: `npm test` pass; `npm run build` exit 0; headless production smoke (dist preview on 4173) no errors; save→reload→continue equality checked.

## Ledger

Progress and rulings are appended to `docs/superpowers/plans/ledger.md`.
