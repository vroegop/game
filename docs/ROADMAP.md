# Roadmap

Direction chosen on 2026-12-29: a gathering, crafting and base-building game in the spirit of RuneScape and
Valheim. The game design lives in its own document; this file is about building it.

1. **Foundation (done).** Pipeline, screens, touch, saves, sound cues, tests, CI, Android shell, demo scene.
2. **First playable: the home island.** Walk with one thumb, gather by standing still, build with what you
   carry. Goal: find out if gathering feels good enough to do it a hundred times. Needs:
   - a floating thumb stick, which replaces tap to move, on top of `core/input`
   - a camera that follows the player from above
   - materials, recipes and all balance numbers as data tables, checked by tests
   - backpack and storage under one shared limit, spending from the backpack first
   - a world format that saves only the changes to the island: felled and planted trees, buildings, partly
     paid buildings
   - storage for saves beyond 1 MB, behind the existing `KeyValueStorage` interface
3. **Growth.** Seeds and regrowing trees, stone axe to metal tools, smelting and smithing, helpers, and timers
   that continue while the game is closed. Characters built from parts, so armor shows (proven, see ASSETS.md).
   Test on 3 real phones, including a cheap one.
4. **The Wildlands.** A second world for combat only: camera behind the player, a strike button, and waves that
   grow until the player retreats or falls. It is rebuilt for each run and saves only rewards and the best wave.
   Real music and sound effects.
5. **Release.** Final name and app ID, store page, crash reporting, cloud saves, closed test on the Play Store,
   then monetization.
