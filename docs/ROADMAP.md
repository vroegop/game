# Roadmap

Direction chosen on 2026-12-29: a gathering, crafting and base-building game in the spirit of RuneScape and
Valheim. The game design lives in its own document; this file is about building it.

1. **Foundation (done).** Pipeline, screens, touch, saves, sound, tests, CI, Android shell.
2. **First playable (done).** The approved "Home and Wildlands" prototype on the foundation: thumb stick, gathering,
   storage, building with a ghost, rooms with roofs, helpers, smelting and forging up to iron, goals, day and
   night, the Wildlands with waves, boosts and a captain, time that goes on while the game is closed.
3. **The larger game.** The changes Randy asked for, in the build order of the design document: quest list (done), a new
   opening with the river (done), storage per material (done), a house of your own before one for a helper (done), energy and sleep (done), comfort from furniture (done), a
   much larger island with a map (done), fishing in the river and cooking (done), and a dock
   with a raft, sea fishing and four islets (done). One large world: a sailboat to the Golden Coast,
   Frostfell and Blossom Isle, and one map that grows (done). Metals and woods, one for every ten levels: up to starmetal and starwood (done). Jewelry of gold is still an idea. Next: foes of their own
   on the far islands, and a larger ship.
   - The five landmarks are ruins that the player repairs in four steps, and each gives something back (done).
   - Fishing is a test of timing with ten kinds of fish, a rod that takes string, and a fish book (done). It grows up to level 50
     with bait, better rods, fish that fight, fish of the night and of one island, a fish pot and five legends (done).
   - Lantern Cove, a trading village on the far side of the home isle, that grows with every trade (done).
   - Mornings bring surprises: storms that leave a wreck with crates and a chest, a trader with swaps and plans for
     furniture, and maps to buried treasure (done). Ideas for later: a caravan of visitors, a whale, a shooting star.
   - The Great Fire of Homestead Isle: six steps, three neighbours with a home of their own, and a board with requests
     (done). Each far island has a Great Fire of its own, with two neighbours and a page in the book of fires, and
     something happens when all four burn (done). Every skill has five feats with a cape and a banner for
     who masters it, and one collection book has 231 things to find, a cabinet and a statue (done). Next in the plan: slower levels, a fifth island.
   - Fields: six crops to till, sow, water and harvest by hand, a hoe in five metals, flour from the repaired mill, and six
     meals that each do something of their own (done). A Deep Mine with precious stones for jewelry (done). Next in the plan: animals that eat what grows, machines
     that do the work, and wild animals.
   - A pinch, the wheel or a button looks from above, with signs for home, helpers, landmarks and the quest (done).
   - saves stay under a few KB because only changes are saved. Beyond 1 MB, put a database behind `KeyValueStorage`.
4. **On real phones.** Test on 3 phones, including a cheap one: frame rate, heat, vibration, sound. Recorded music
   and sound effects.
5. **Release.** Final name and app ID, store page, crash reporting, cloud saves, closed test on the Play Store,
   then monetization.
