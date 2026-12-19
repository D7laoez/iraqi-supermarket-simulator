# Iraqi Supermarket Simulator 3D — Design (approved by omission: user said "don't ask, start")

## Intent
A first-person 3D supermarket management game in the browser, fully Arabic RTL, offline after install, running on Chrome/Edge. The player starts with a small shop in an Iraqi city (500,000 IQD), restocks shelves from the backroom, serves customers at the register, orders stock from suppliers, grows the store with upgrades, and plays day by day.

## Goals
- Playable loop: carry products from storage bins → place on category shelves → customers shop → cashier scan/pay → revenue → suppliers → upgrades.
- 40 products, 5 categories (drinks, food, cleaning, sweets, household; last three unlocked by upgrades).
- Day cycle 08:00→22:00 with lighting change, daily report, rent/electricity/salaries.
- Local-only assets: procedural geometry, canvas textures, Web Audio synthesized sounds + locally bundled Cairo font.
- Save/continue/new game + settings (quality, shadows, sensitivity, volume).

## Non-goals
- No multiplayer, no backend accounts, no paid services, no external asset URLs at runtime.
- No realistic character rigs / GLTF pipeline (procedural stylized avatars instead).

## Approaches considered
1. **Procedural assets + Vite + three** (chosen): zero download risk, tiny bundle, full control, guaranteed offline, matches "create a professional fallback yourself".
2. Kenney GLB kits + ambientCG PBR: prettier models but large downloads, unknown kit contents, extra GLTF pipeline; rejected for time and offline-robustness.
3. Single-file HTML: simplest but violates the required `src/` module layout and Vite build; rejected.

## Architecture
- `Game` (src/core/Game.js) orchestrates: Engine, Input, World, Player, Interaction, systems, UI, Audio, Save.
- Single state source: `Inventory` (storage + shelf slots), `Economy`, `Upgrades`, `DayCycle`, `Suppliers`, `CustomerManager`, `Cashier`, `Carry` (player hands). Modules emit/consume via EventBus; UI reads snapshots on `state:changed` ticks (throttled).
- World is built once; upgrade-sensitive parts (extra shelves, fridges, decor, storage extension) are separate groups toggled/created by `world.applyUpgrades()`.
- Simulation fixed step 1/60 s; render per rAF; `dt` clamped.

## Key gameplay rulings
- Carry capacity 8 units; one product id in hand at a time; holding E repeats take/place.
- Shelf unit = grid of slots (rows × cols), 4 units per slot; category-tagged but any product may be placed in empty slots (organizing by category is rewarded by customer routing speed, not enforced).
- Customers pick from shelves of their desired category; if empty they check other shelves with that product, else leave.
- Register: player-initiated checkout overlay; cashier upgrade makes it automatic.
- Supplier orders paid immediately; if balance is short, the shortfall becomes supplier debt (limit 300,000 IQD, 20%/day auto-repay from balance) — simple, no interest.
- Autosave to localStorage key `iraqi_supermarket_save_v1`, 30 s interval + day end + before unload.

## What is left to the builder
Balance numbers, colors, layout coordinates, exact UI copy, shelf grid sizes.
