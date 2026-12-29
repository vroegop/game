# Roadmap

Direction chosen on 2026-12-29: a gathering, crafting and base-building game in the spirit of RuneScape and
Valheim. The game design lives in its own document; this file is about building it.

1. **Foundation (done).** Pipeline, screens, touch, saves, sound cues, tests, CI, Android shell, demo scene.
2. **First playable: one island.** Walk, chop, mine, carry, and craft one better tool. Goal: find out if
   chopping one tree feels good enough to do it a hundred times. Needs:
   - materials, recipes and skills as data tables, checked by tests
   - a world format that saves only the changes to a generated island (felled trees, removed rocks, buildings)
   - storage for saves beyond 1 MB, behind the existing `KeyValueStorage` interface
   - characters built from parts, so armor shows (proven, see ASSETS.md)
3. **Building and growth.** Grid building, regrowing trees, smelting and smithing, timers that continue while
   the game is closed. Test on 3 real phones, including a cheap one.
4. **More to do.** Combat, further islands, more skills. Real music and sound effects.
5. **Release.** Final name and app ID, store page, crash reporting, cloud saves, closed test on the Play Store,
   then monetization.
