# Roadmap

Direction chosen on 2026-12-29: a gathering, crafting and base-building game in the spirit of RuneScape and
Valheim. The game design lives in its own document; this file is about building it.

1. **Foundation (done).** Pipeline, screens, touch, saves, sound, tests, CI, Android shell.
2. **First playable (done).** The approved "Home and Wildlands" prototype on the foundation: thumb stick, gathering,
   storage, building with a ghost, rooms with roofs, helpers, smelting and forging up to iron, goals, day and
   night, the Wildlands with waves, boosts and a captain, time that goes on while the game is closed.
3. **The larger game.** The changes Randy asked for, in the build order of the design document: quest list (done), a new
   opening with the river (done), storage per material (done), a house of your own before one for a helper (done), energy and sleep (done), a
   much larger island, fishing in the river and cooking (done), and a dock with ships. Before the larger island:
   - `HOME_ISLAND` in `core/home/island.ts` is one round shape. A larger island needs another outline and regions.
   - the simulation looks through all plants every step. That is fine for hundreds, and needs a grid for thousands.
   - saves stay under a few KB because only changes are saved. Beyond 1 MB, put a database behind `KeyValueStorage`.
4. **On real phones.** Test on 3 phones, including a cheap one: frame rate, heat, vibration, sound. Recorded music
   and sound effects.
5. **Release.** Final name and app ID, store page, crash reporting, cloud saves, closed test on the Play Store,
   then monetization.
