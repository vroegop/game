# Working on this repository

Mobile-first 3D game with KayKit assets. Web first, then Android through Capacitor. Portrait, touch.
README.md has the commands. Run `npm run check` before every commit, and `npm run e2e` after a change to
rendering, UI or startup.

**Merging:** two branches that pass apart can fail together. So merge `main` into your branch, push, wait until every
run on that commit is green, and merge only if `main` has not moved in the meantime. Otherwise do it again.

## Rules

- **Logic stays in `src/core`.** Plain state, commands in, events out. No React, Three.js, DOM, `Date.now`
  or `Math.random`. ESLint and `tsconfig.core.json` enforce this. Put tests next to the code.
- **Balance is data.** Costs, times and names live in `src/core/data`, never in a rule, view or component.
- **The simulation reports with events** (`core/gameEvents.ts`). Sound, vibration and messages for an event go in
  `app/feedback.ts`, its particles and movement in a view. Commands are methods, such as `home.accept()`.
- **Rendering reads the simulation and never changes it.** Interpolate between fixed steps, as `Figure` does.
- **Randomness and waiting** in the core use the given `Rng` and `Timers`, so tests can replay everything.
- **The simulation is flat, and hills are only drawn** (`core/home/relief.ts`). Every height that a view gives to a flock, an assortment,
  particles, `halo`, `sees` or `toScreen` counts from the ground. Put objects in the world with `stage.stand(object)`, `stage.lay` when
  they lie flat, and `stage.drape` for wide flat meshes. `stage.root.add` is only for the sea, the sky and what stands in water.
- **No React state per frame.** Components read the game with `useLive`, which runs again only after an event.
  Signs that follow something in the world register with `overlay.ref(name)` and a view moves them.
- **Never commit KayKit source files.** Use the asset pipeline. Do not edit `src/assets/generated.ts` by hand.
- **Save format changes** need a higher `SAVE_VERSION` and a migration. Never edit a shipped migration.
- **All buttons use `ui/Button`**, so every tap has sound, vibration and movement. Touch targets are at least 44 px
  at the size of the design.
- **The interface is drawn for a page of 430 by 830 px** and shrinks on smaller ones (`app/scale.ts`). Write plain px, divide
  `vw`, `vh` and `env()` by `--ui-scale`, and divide points of the page by `ui.scale` before placing something there.
- **Colors come from** `styles/tokens.css` (UI) and `render/palette.ts` (3D). Do not add loose hex values.
- Things that repeat use `stage.flock`: one draw call, and only copies in view are drawn. Many kinds with a few copies
  each, such as furniture, use `stage.assortment`: one draw call per material. Things that never move
  apart are baked into one mesh (`bake`). Avoid allocating objects in `update`.
- **Look for a KayKit model first.** Name it in `painted` in `tools/assets/manifest.ts` and it shares the material of
  everything made in code, so it costs no draw call. `dye` in `engine/paint.ts` gives it other colors.
- **What is made in code looks like KayKit** (`render/craft/block.ts`): smooth, with worn edges on boxes and thick cylinders and
  a lighter top. `faceted(...)` is for cut stone, crystal and shingles, `shapes.lump` for stones, `worn: 0` for edges that
  nobody sees, `fade: 0` for what glows. Leaves and petals are in `craft/leaves.ts`. Judge a model with
  `npm run assets:craft -- "<name>" out.png`, which also counts triangles, and run it one at a time.
- **Pictures of items** come from `npm run assets:pictures`, never from loose image files.

## Budgets

For a mid-range Android phone at 60 fps: under 80 draw calls, under 150k triangles including the shadow pass,
one shadow-casting light, and at most one point light. Check with `?debug`. A small home
uses about 45 to 65 calls and 100k to 130k triangles, and one with four houses, twelve fields and three neighbours 85 calls and 160k. With `sight.light` that is 78 and 137k,
and 62 and 111k indoors. A crowd in wave 14
has about 65 calls and 130k triangles, so there is room for what the hero gets. Everything that foes hold or shoot is `painted` and shares one
assortment (`FoesView.things`), and their eyes are part of the body (`shareGlow` in `models.ts`).

The world is far larger than what is in view, so nothing may be made for all of it at once. `Land` makes squares of land around
the camera, `decor` grows its grass in chunks, and `Wear` paints the ground in a window that follows. `stage.ground` is the part of
the world in the last picture. In the core, look for plants with `near`: there are about 18,000.

Looking from above shows about eight times as much ground. It stays within the budget because of three flags on
`stage.flock`: `small` things thin out, `many` copies get a coarse shape, and low things lose their shadow. Give
new things that repeat the flag that fits. An `assortment` with `farCells` shows a coarse shape of everything in it from above, as the village does.

## Add something

- **A thing to build:** `core/data/building.ts`, its card on a page in `core/data/buildMenu.ts`, then its model in `render/craft/pieces.ts`, then the pictures.
  With a `comfort` number it is furniture. A page holds eight cards at most, so a full one is split.
- **Where something may be built:** `core/home/camps.ts` for campfires, `problemOnSite` in `core/home/home.ts` for the ground.
  Build mode colors the ground with the same rules (`Builder.footing`).
- **Something that a skill opens:** put the level on the thing itself (`needs` on a piece, `level` on a tier, meal or boost).
  `core/data/unlocks.ts` collects them for the skill list and the messages.
- **A style for houses:** `STYLES` and three pieces with a `role` and `style` in `core/data/building.ts`, their look in
  `render/craft/styles.ts`, colors in `palette.styles`. Compare parts of a house by `roleOf`, never by id.
- **A material:** `core/data/goods.ts`, then how it lies on the ground in `render/craft/goods.ts`, then the pictures.
- **A tier of metal:** `TIERS`, `SMELT`, `HOLD`, `NAILS` and `FORGE` in `core/data/crafting.ts`, XP for its bar in `skills.ts`, its bar in
  `goods.ts`, a quest with the deed `forge:<metal>`, tints in `palette.ts`, tools in `render/craft/tools.ts`, then the pictures. Its ore is in
  `ROCKS` in `gathering.ts`. A tier opens every ten levels, and its handles take the wood of the same level.
- **Something to wear or to work with:** `core/data/items.ts`. Armour is a line in `ARMOUR` per slot, jewelry one in `JEWELS`, with a `perk` that
  is read with `player.perk()` where the work happens. Leave out `forge` for what is found or won, and give it with `items.receive`. A new stat, such
  as for bows or magic, is one line in `Stats`. How it looks is `render/craft/outfit.ts` on the hero and `craft/gear.ts` on its picture.
- **A weapon:** `WEAPONS` in `core/data/wildlands.ts` with its skill and what it beats, a slot in `items.ts`, how it works in `core/wild/wild.ts`,
  and how it is held in `render/wild/fighterView.ts`. Its button in a fight comes by itself (`trip.weapons`).
- **A bow, or armour that is not metal:** `BOW` in `core/data/crafting.ts`, `LEATHER` and `STUDS` in `items.ts`. A suit is a make and a tier (`SuitId`),
  and colors are in `palette.bows` and `palette.leather`. What every shot uses up is made like nails (`ARROWS`, `home.makeArrows`).
- **A spell:** `SPELLS` in `core/data/wildlands.ts` with its level, what it does when it lands in `burst` in `core/wild/wild.ts`, its shape in
  `render/craft/spells.ts` with colors in `palette.spells`, and its picture in `assets/pictures.ts`. Runes are `RUNES` in `crafting.ts`.
- **A staff or cloth armour:** `STAFF` in `core/data/crafting.ts`, `CLOTH` in `items.ts`, colors in `palette.staffs` and `palette.cloth`.
- **A boost of a trip:** `BOOSTS` in `core/data/wildlands.ts`, with `with` when it suits one weapon, its numbers in `BOOST_POWER`, what it does in
  `core/wild/wild.ts` and its picture in `app/unlocks.ts`.
- **Clothes from another character:** `wardrobes` in `tools/assets/manifest.ts`. `wardrobe.ts` there cuts any medium KayKit character into the five parts.
- **Something for coins:** `COIN_WARES` in `core/data/surprises.ts` and `coinWares` in `core/rules/loot.ts`.
- **A wood:** `TIMBER` and `TREE_KINDS` in `core/data/gathering.ts`, a good with the same id, a style for houses, a tree for `Seeds`, the
  tree itself in `render/craft/trees.ts` or a KayKit tree in other colors, then the pictures. Trees in the layout may only change their kind.
- **Something that burns:** `FUEL` in `core/data/campfire.ts`, with how much plain wood it counts for. The menu at the fire shows it by itself.
- **A fish:** `core/data/fishing.ts`, its colors in `palette.fishes`, its shape in `render/craft/fish.ts`, then the pictures.
  Rarity decides how hard it is, how much food it gives and where it is likely. `isle`, `when` and `bait` narrow it down.
- **A bait:** `BAITS` in `core/data/fishing.ts` with the good that it uses up, and fish that like it.
- **A legend:** a fish with the rarity `legend`, a piece with `caught` in `building.ts`, and one more in the quest `legends`.
- **A crop:** `core/data/farming.ts` with a place for its first seeds (`FIRST_WILD`) and islands where it grows wild (`WILD`), a good with the same id and one for its seeds (`SEEDS`), its worth in `surprises.ts`, a young and a ripe plant and
  the good itself in `render/craft/farm.ts`, with plants on the rows of `craft/field.ts`, then the pictures. The level opens it, and the field menu shows it by itself.
- **A meal from the fields:** `core/data/food.ts`. Give it a `perk` instead of the most speed, which is for fish. Read a
  perk with `energy.perk()` where the work happens.
- **A ship or an upgrade of it:** `BOATS` in `core/data/sailing.ts`, its look per level in `render/craft/ships.ts` with sails
  that turn (`craft/sails.ts`), its hull in `render/home/hullWater.ts`, then the pictures. The harbor is `HARBOR` there, its stones are in `core/home/sea.ts`.
- **Land:** outlines (`HOME_LOBES`, `lobes`) and lakes in `core/data/sailing.ts`, which `Landmass` in `core/home/coast.ts` melts
  together. Trees of new land come at the end of the layout (`newLand`), because saves count them by number.
- **A mining site:** which kinds a region holds and how far apart is `sites` in `core/data/regions.ts`, and how a site is laid out is
  `SITE` in `gathering.ts`. `Surveyor` in `core/home/sites.ts` lays them out after the trees, and clears those that stand in the way.
  Saves count rocks by number, so any change to this needs a migration that forgets what was mined (`largeVeins`).
- **Another herd:** a line at the end of `HERDS` in `core/data/animals.ts`, because saves count cows in that order. What a cow gives and takes is `COW` there.
- **Another animal:** the pack of Quaternius (Ultimate Animated Animals, CC0) is not in the repository. Describe the animal in `tools/animals/animals.ts` and
  run `npm run assets:animals -- <folder with the glTF files>`. The file holds parts instead of colors, and `palette.cows` has a color for each part, so one
  shape has many coats. `HerdMesh` in `engine/animals.ts` draws a whole herd in one draw call.
- **A look for a deposit:** `GROWTH` in `render/craft/formation.ts` with colors in `palette.veins`. `craft/solid.ts` cuts it into as many
  pieces as `VEIN` has loads, which a test checks. `SitesView` draws a whole deposit as one shape, and its pieces from the first blow on. The
  hole in the ground is `hollowAt` in `render/home/hollows.ts`, and `depositFeet` in `relief.ts` keeps the land level there. Round stones of
  water are in `craft/pebbles.ts`. What has worn edges needs a shape with sharp ones from above (`setCoarse`, `roundStone`).
- **Something that miners left:** `render/craft/mining.ts`, in `PROP_IDS`, with its size in `SITE.propSize`.
- **Which trees grow where:** `HABITATS` in `gathering.ts`. Only the kind of a tree may change, never its place or number.
- **Hills:** `core/data/relief.ts`, with how high they get in each region (`HILLS`). Something that has to stand level where it always was
  goes in `PLACES` in `core/home/relief.ts`. What the player builds makes the ground level by itself.
- **A region:** `core/data/regions.ts` with `far` for how much grows there, colors in `palette.regions` and `palette.chart.regions`,
  and shares of grass and flowers in `render/home/decor.ts`.
- **An old stone:** one line in `WAYSTONES` in `core/data/regions.ts`.
- **A place for quick moves:** an entry in `QuickMoves.list` in `core/home/quickMoves.ts`, its picture in
  `screens/sheets/QuickMoves.tsx` and its sign as a `MapPlace` on the map. The price is `QUICK_MOVE` in `core/data/quickMoves.ts`.
- **Something that a helper builds:** `SiteId` in `core/data/builds.ts`, `crew.begin(id)` when its material is there, and what
  happens in `Crew.finish`. Times are `BUILD_TIMES`. The sign, the helper, saving and time away come with it.
- **A landmark:** `core/data/regions.ts`, its repair and reward in `core/data/repairs.ts`, a quest with `found:` and `mend:`
  deeds, and how it looks after every step in `render/craft/ruins.ts`.
- **A helper to find:** `core/data/helpers.ts` with a camp and what they say, a quest, and how they look in
  `render/home/helpersView.ts`.
- **A neighbour:** `core/data/folk.ts` with a camp, wishes, a gift, requests and thanks, at the end of `FOLK_IDS` because the
  order numbers their beds. Then `met:` and `home:` quests, a look in `LOOKS_OF`, a move in `core/home/folk.ts`, what they
  give in `craft`, a portrait and where they camp in `app/feedback.ts`. A request alone is one line in their `favors`.
- **A step of the Great Fire:** `core/data/greatFire.ts`, a quest with the deed `fire`, and how it looks in
  `render/craft/greatFire.ts`.
- **Something for a morning:** `SurpriseId` in `core/data/surprises.ts`, what it does in `core/home/surprises.ts`, its
  picture in `render/home/newsView.ts` and its words in `app/feedback.ts`. What the trader swaps, asks and says, and what
  lies in crates and chests, are lists in the same data file.
- **Something in the village:** a line in `core/home/villageLayout.ts` (paces to the right of the square and towards the camera),
  its look in `render/craft/village.ts` and `LOOKS` in `render/home/villageView.ts`. Use the hexagon kit or `block`, so it costs no draw
  call. A villager is `VILLAGER_IDS`, a day of stops in the layout and a look in the view. `village.test.ts` checks that all can be reached.
- **A step of the village:** `VILLAGE_STEPS` in `core/data/village.ts` and what stands there in `LATER` in the layout.
- **Furniture from the trader:** a piece with `plan: true`. It can be built once the player has the plan.
- **A kind of skeleton:** `FOES`, `MIX` and `FOE_TIPS` in `core/data/wildlands.ts`, how it strikes in `core/wild/ranks.ts`, its look in `LOOKS` in
  `render/wild/foesView.ts`. Its `style` says what hits it twice as hard (`WEAK_TO`). Every blow, arrow and spell shows its red first.
- **A captain:** `core/data/captains.ts` for its `style` (which says what it fears), numbers, words, part and piece, how it fights in `core/wild/captain.ts`,
  its look in `render/wild/foesView.ts`, and its trophy (`wonFrom`) in `building.ts` and `render/craft/rare.ts`.
- **Something better than an older piece:** `betterThan` in `building.ts`. It is placed over the old one, and `worksAs`
  and `pieces.nearest` treat it as that piece.
- **A quest:** `core/data/quests.ts` and its place in `QUEST_PATH`, where the arrow leads in `core/home/guide.ts`, and with more than
  one thing to do, its checklist in `core/home/todo.ts`.
- **A chapter of the first hours:** `core/data/chapters.ts`. Its quests start `QUEST_PATH`, and `aside` lists what may be followed instead. News that
  nobody asked for checks `quests.calm`, and a new button waits for its chapter in `BUTTONS_FROM`.
- **A scene that the camera tells:** `SCENES` in `app/scenes.ts`: shots with a place, a pose and at most one short line. `playScene(id)` starts it,
  `HomeCamera.tell` follows it, and a tap ends it. The hero and the day wait meanwhile.
- **Something to leave out on a slow phone:** ask `sight.light` in `render/engine/sight.ts`. Whether a person is hidden is `isHidden`. A mesh with a shadow
  needs a right bounding sphere, or it is left out too early.
- **A view:** a class with `update()` and maybe `dispose()`, added to its world in `render/worlds.ts`. Listen with
  `stage.on`, animate with `stage.tween`. The stage cleans both up.
- **A screen or world:** `app/screens.ts` and `screens/ScreenLayer.tsx`. Screens that share a `world` glide between
  camera poses. A new world goes in `render/worlds.ts` and gets a wipe with loading for free.
- **A menu for something to stand at:** `QuickMenu` in `core/home/home.ts` with an offer that has `menu`, and its cards in
  `screens/home/StationMenu.tsx`. `ui/QuickMenu` has the touch rules: a tap picks, a swipe along the cards scrolls, and
  every other drag walks. `Panel` there gives it the close button, and shows what the action button would do (`home.beside`) above it.
  Its picture for when it is put away goes in `Reopen.tsx`. Use a sheet only for what needs reading or cannot be undone.
- **Something with a queue** (a furnace, the mill, later perhaps a kitchen or a loom): its jobs and `STATIONS` entry in
  `core/data/works.ts`, where it stands in `Works.list`, and its `id` in `menus` in `StationMenu.tsx`. Waiting, gems, taking
  back, upgrades, saving and time away come with it.
- **An upgrade of the anvil:** `ANVIL` in `core/data/works.ts`, and its look per level in `betterAnvil` in `render/craft/rare.ts`.
- **A sign on the map:** in `MapSheet.tsx`, with `style={at(place)}`, or `towards(place)` when it may lie beyond the map. The class
  `map__at--edge` keeps it on the edge while the map is dragged, for the few that show the way.
- **A sheet:** `screens/sheets/SheetLayer.tsx`. The Android back button closes it without extra work.

## Art direction

Toy diorama at dusk. A narrow 32° lens, warm key light, cool rim light, violet shadows, one glowing warm
focus per scene. Chunky cream and gold UI on dark plum, Lilita One for display and Nunito for text. Motion
overshoots a little and settles fast.

## Decisions

| Decision                                                 | Reason                                                                                                                                                                                                      |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript, React, React Three Fiber, Vite, Capacitor    | Randy knows React, and one codebase serves web and Android.                                                                                                                                                 |
| Worlds are plain Three.js views, not JSX                 | One loop in a fixed order, and no reconciler work while hundreds of things move. React keeps the canvas, loading and UI.                                                                                    |
| No drei                                                  | The few helpers needed are small, and owning them keeps the bundle and upgrades simple.                                                                                                                     |
| TypeScript 6, not 7                                      | typescript-eslint does not support 7 yet.                                                                                                                                                                   |
| Fixed 60 Hz simulation                                   | Same game on 60, 90 and 120 Hz screens, and tests need no timers.                                                                                                                                           |
| Own thumb stick and gesture recognizer                   | The stick appears where the thumb lands, and a tap is told from a drag. No library does both this small.                                                                                                    |
| Characters merged to one mesh                            | One draw call instead of 6 to 13, doubled by shadows. Swappable gear will need a merge per part.                                                                                                            |
| Shared animation file per rig                            | All 53 medium characters use the same skeleton, so a clip ships once.                                                                                                                                       |
| Tools turn half a circle in the hand                     | In every KayKit swing the +x side of the item hits, and KayKit's own axes have their edge at -x.                                                                                                            |
| Helpers find paths on a grid                             | Straight walking got them stuck in houses. A helper that is locked in anyway is set free.                                                                                                                   |
| Helpers have a list of duties, not one job               | They go on with the next thing when one is almost full, so they only stop when nothing is left, and then they say why.                                                                                      |
| Helpers find stone and ore by the water                  | They never change the world. They look for what washed up, and only for what the player has found before.                                                                                                   |
| Helpers are found, and move in after a promise           | A second house alone brings nobody. Fern camps under a column of smoke close to the start, and other helpers can ask for more later.                                                                        |
| Helpers build with the material for repairs              | Randy's rule: a repair takes a helper, and longer every time, from one minute to two hours. It goes on while the game is closed. Work with the button stays with the player.                                |
| The time counts from the material, not the arrival       | A helper far away walks out of view and comes into view there, so no walk is long and time away needs no path.                                                                                              |
| A helper who builds gathers nothing                      | That is the price of a repair, and what a second helper is good for: each builds in another place.                                                                                                          |
| A quest that waits for a helper makes room               | The next quest shows meanwhile, and the old one comes back unless the player chose another.                                                                                                                 |
| Fern comes before the lighthouse on the path             | Nothing can be rebuilt without a helper. Who is too early is led to Fern, and the material stays there.                                                                                                     |
| The Great Fire is not built by helpers                   | It waits for neighbours to move in already, and its first steps come before there is a helper.                                                                                                              |
| Energy is the time of day                                | The light shows how tired the player is without another bar, and only play at home uses it.                                                                                                                 |
| Quests only read counted deeds                           | Whatever the player does counts from the start, so quests can open in any order and nothing is done twice.                                                                                                  |
| The quest stays readable, with the next step under it    | Randy could not always see what to do without tapping. `Guide.next()` gives the step and the arrow together, so they never disagree.                                                                        |
| A tap on a quest opens it, and a button follows it       | Randy had to walk to the mill to find out what it takes. The checklist and next step show for every open quest, before the player chooses one.                                                              |
| Quests lead to landmarks and Fern before the gate        | Randy felt that the game ended after the first tools, with only waves left. Repairs and Fern were suggested almost last.                                                                                    |
| The arrow always shows until the first copper tool       | It hid after the first night, just when the player had to find out about furnaces. Later it shows for a moment with every step.                                                                             |
| Few messages until the first neighbour                   | Levels, new regions and tips covered the next step, 36 to 44 times in the ten minutes after the first copper tool. Levels are told together in the morning.                                                 |
| A new player is sent back to the fire to build           | Far from every fire build mode starts with a campfire, and that is no first house.                                                                                                                          |
| Everything to build is on pages without scrolling        | Randy found one long row overwhelming. Eight cards fit above the thumb, a test guards it, and a full page is split.                                                                                         |
| Build mode shows one piece and four quick places         | The world stays in view while building. The menu with everything opens over it and closes with the choice, as in The Sims, Satisfactory and Valheim.                                                        |
| Styles are swatches on one card, and one style stays on  | Fifteen cards for walls, doorways and floors became three. The style follows from what was built last, so nothing about it is saved.                                                                        |
| A page shows four closed things at most                  | They give something to work for, and more would hide what can be built now. The list of skills has all of them.                                                                                             |
| New things are marked until their page was seen          | Only what was earned counts as news. Homes from before start without any mark.                                                                                                                              |
| Furniture starts in the house until it has that kind     | That is where it gives comfort, and dragging it there every time was work without a choice.                                                                                                                 |
| The opening is three shots and two lines                 | The first words were "Find flint", and why came an hour later. Twelve seconds tell it, a tap skips it, and it never plays twice.                                                                            |
| The second morning shows the isle from above             | The best of the game was out of sight. Fires glow through the clouds, and right after it the map button has a reason.                                                                                       |
| The first hours are five chapters                        | After the first copper tool 18 quests opened at once. Now one chapter shows, with two other quests at most and the names of what comes. Who knows the game can open the whole list.                         |
| Whoever had all quests before keeps them                 | `quests.free` is set for saves with a copper tool. A new rule never takes something away.                                                                                                                   |
| Another quest shows while the carrots grow               | Waiting for minutes is no fun, and the harvest calls the player back.                                                                                                                                       |
| The hearth takes 20 stone, and rises with every load     | It took 40, which was the first wall in the game: up to ten minutes, after quests of one. The ashes smoke from halfway on.                                                                                  |
| The Great Fire asks for nothing between chapters         | It took stone for the bowl right after the hearth, long before that quest.                                                                                                                                  |
| The first days are two minutes longer                    | Players had to sleep in the middle of learning. It fades out from the fourth day on (`ENERGY.newcomer`).                                                                                                    |
| Books and skills show once they have begun               | A fish book with 26 empty places before the first rod only told what the player does not have.                                                                                                              |
| Build mode starts with four pieces                       | Only a house can be built at first, so only a house shows. The first bed brings useful things, the first night furniture and styles.                                                                        |
| Meals speed up work, and only comfort makes days longer  | If food gave time too, a few fish would beat a furnished house. A meal lasts until the player sleeps, so more comfort also makes every meal worth more.                                                     |
| Mornings bring surprises, a lucky one each real day      | It gives a reason to come back. There are no streaks: who stays away for a week gets the same good morning.                                                                                                 |
| Storms damage only the boat                              | Randy wants repairs. A damaged boat sails at half speed, and nothing on board is lost, so nobody is stranded. A better harbor makes it rare.                                                                |
| Campfires burn two wood a day and hold ten               | Randy's rule. A day is a night slept, not a real day. A cold fire stops sleeping, cooking and resting, and what was built stays.                                                                            |
| Only fires beside the player's bed need wood             | Fires in the wild burn by themselves, or every trip would end in the dark. A new home starts with wood for three nights, and older saves too.                                                               |
| The fire says how it is by its size                      | A sign comes with the last night, and in the evening the quest line leads to a cold fire before anything else.                                                                                              |
| A storm comes about once in ten nights                   | Randy felt that they came all the time. They count nights, the trader counts days, and storm fish bite more often on such an evening.                                                                       |
| The trader lives in a village, Lantern Cove              | Randy wants no lone trader. The stall is always open, with new goods on every real day or after enough play. A gift waits.                                                                                  |
| Nobody builds on the land of the village                 | Randy's rule. `VILLAGE.keeps` is 46 paces around it, and build mode says whose land it is.                                                                                                                  |
| The village grows with every trade                       | Trading gets a goal: a flower market, a caravan and a statue, with more swaps and better orders. It follows from the trades, so nothing is saved.                                                           |
| Villagers cannot be talked to                            | Neighbours have wishes and hearts, villagers only live there. They work by day, meet on the square in the evening and wave.                                                                                 |
| Villagers have chance of their own                       | Where children run would otherwise change every other random thing in the world.                                                                                                                            |
| The village is laid out as the camera sees it            | High houses stand at the back and low things in front, so the square is in view on a narrow page.                                                                                                           |
| Its many lights shine as one lamp over the square        | There is only one real light. Lamps, strings of lights and windows glow by themselves (`glowingPaint`, `glowingHouses`).                                                                                    |
| The trader asks for what the player has most of          | Every swap can be paid, and full storage gets a use. Gems only come in, because there is no shop yet.                                                                                                       |
| Furniture of the trader gives one comfort at most        | It is there to look nice. Who misses the trader misses no strength.                                                                                                                                         |
| A buried treasure waits until it is dug up               | One at a time, always within reach on foot or with the boat the player has.                                                                                                                                 |
| Being tired costs nothing before the first bed           | Nobody should be punished for something they cannot fix yet. The sun stays low and a sign asks for a bed.                                                                                                   |
| Only the first of each kind of furniture gives comfort   | A varied house looks better than a room full of stools, and new kinds stay worth finding.                                                                                                                   |
| Helpers sleep only while the player does                 | Days are short. If helpers stopped when the player is worn out, they would stand still on every voyage.                                                                                                     |
| Fishing is a ring that closes once in ten seconds        | Randy wants it like combat: a perfect pull catches, anything else misses. The float dips 0.7 s before, so it is hard but never random.                                                                      |
| Which fish bites is left to chance                       | Randy wants a surprise. The button shows every fish that may bite, with its chance, and rarer fish have a smaller one.                                                                                      |
| Only a late pull or a catch brings another fish          | Otherwise pulling early or casting again would skip the common ones for free.                                                                                                                               |
| Bait is gone with every fish that bites                  | It is a choice before every cast, and the chances on the button show at once what it does.                                                                                                                  |
| Big fish take several pulls, legends four                | A catch stays one perfect pull for small fish. The second miss loses a big one, so rods that help are worth having.                                                                                         |
| Legends show up in the chances only when all is right    | The fish book gives hints, and seeing one on the button is the reward for finding out. There is only one of each.                                                                                           |
| Better rods open with fishing, not with smithing         | Every few fishing levels have to change something at the water, up to level 50.                                                                                                                             |
| All kinds are the same food, rare ones give more         | Ten kinds of fish in the storage would make recipes and chests a mess. The fish book remembers the kinds.                                                                                                   |
| String lies at every landmark until one is found         | Whatever landmark comes first has it, and there is still only one in the game. It comes back if it is thrown away.                                                                                          |
| Sailing costs no energy                                  | A day starts at three minutes, and the way to a far island and back would take most of it.                                                                                                                  |
| The world is the same for everyone                       | It is made from fixed seeds, so a save lists only what the player changed, by number. The old middle (`heartLayout`) must never change: new land adds trees at the end of the list.                         |
| Islets keep their shape and get new contents             | A mined out islet has new rocks after a night, from the same seed plus a round number. The land never has to be rebuilt, and ore never runs out.                                                            |
| Hills are only drawn, the simulation stays flat          | No save, path or rule changes, and a hill can never trap anybody. Feet stand on the same triangles that are drawn.                                                                                          |
| Camps are level, and camps side by side equally high     | Walls, roofs and fields have to stand straight. A new camp levels its hill, and it is not saved: it follows from what stands there.                                                                         |
| Hills are round, with a bright and a dark side           | From this high, wide gentle slopes looked flat. The side towards the camera is darker at every hour, and no slope hides anybody.                                                                            |
| Ruins are KayKit models taken apart                      | KayKit has no broken versions of the landmarks. `loosePieces` splits a model, so a ruin costs no download.                                                                                                  |
| A house is placed as one plan                            | Eight pieces and three walks for wood were too much for a first house. The plan costs nothing, wood builds it part by part, and the parts are ordinary walls.                                               |
| Wear and shade are one picture under the whole world     | Paths, bare earth and darker grass cost no draw call, and `GroundView` paints them from what stands there, so nothing is saved.                                                                             |
| Halos cover what is behind them                          | Orange light that is only added to green grass turns yellow-green.                                                                                                                                          |
| A boat has its own piece of water                        | Shadow, foam and wake are one flat square with a shader, so it costs one draw call and no particles.                                                                                                        |
| The title camera walks around houses                     | The player's own roof hid the fire. It looks for a side with a house behind the fire, nothing in front and few trees.                                                                                       |
| Every other wall gets a window                           | Lit windows make the night cosy. They are one flock with one material, in every style of house.                                                                                                             |
| Building only around campfires                           | Randy wants no anvil in the middle of nowhere. A camp starts with a house and the player's bed, and grows with every item.                                                                                  |
| Camps follow from what stands there                      | A piece belongs to the nearest fire, so nothing about camps is saved. A new fire may not take pieces from another camp.                                                                                     |
| Fires at landmarks and far islands are camps too         | A campfire is a campfire. Players build their own anywhere else.                                                                                                                                            |
| Older homes keep working                                 | Pieces outside a camp stay and can be used. The first load gives a far house its own fire, and far helpers a chest.                                                                                         |
| The backpack has one limit for everything                | Randy wants chests to be a must, and carrying to be a skill. Every piece that is put away or used gives XP. Small things such as string and parts weigh nothing.                                            |
| Chests belong to their island, boats bring goods over    | Room on board means nothing if every chest opens the same storage. What the player can use is the backpack, the chests on this island and the boat on this shore.                                           |
| Going on board empties the backpack into the hold        | A voyage needs no menu for it. After it, one button empties the boat into the chest.                                                                                                                        |
| Every ship starts just above the best of the last one    | Randy's rule: a bit faster and larger, with one more upgrade. A test in `sailing.test.ts` guards it.                                                                                                        |
| No boat sails within 40 degrees of the wind              | Randy's rule. A bow that points too close to it is pushed aside, so the way there goes from side to side. Close to the shore the crew rows, so everybody can land.                                          |
| The thumb sets a rudder and a sail, as in Valheim        | Randy's wish. Both stay as they are, so a long voyage needs no thumb. The camera does not turn with the boat, so marks on the water show where the rudder leads.                                            |
| Boats are slower than walking at first                   | Randy felt that they raced over the water. Upgrades and wind make the difference, and only a brig is faster than the hero.                                                                                  |
| The hold opens like a chest, in two sides                | Valheim, Minecraft and Stardew Valley all do it this way: a tap brings a kind to the other side, one button brings everything. It needs no chest on the island.                                             |
| The wind follows from the day, and turns only at sea     | Nothing is saved, and every 30 seconds a voyage changes a little. The lines in the air start upwind and are one draw call (`craft/wind.ts`).                                                                |
| The small map comes 9 paces from the coast and goes at 6 | Two distances, so it never flickers along a beach. It is drawn again only after a while, and glides in between.                                                                                             |
| Goods without room stay on the ground                    | Randy wants to clear trees with a full backpack and walk past later. They are saved, up to 120 of them, and the player hears once per visit that there is no room.                                          |
| Every island is eight times as large                     | Randy wants more to explore, and room for what comes later. New land lies on the sides that no boat crosses, so voyages take as long as before.                                                             |
| New land is melted onto the old outlines                 | What players built, felled and mined stays where it was, down to the numbers in their saves. A test compares the old part.                                                                                  |
| Old stones instead of more landmarks                     | Far land needs a reason to go there and a way back. A stone shows the land around it, gives gems for the first move, and is a place to move to.                                                             |
| Quick moves stay on one island                           | Randy's rule: boats stay needed. Boats carry goods over the sea, and quick moves carry a full backpack home.                                                                                                |
| A quick move costs 5 gems, then twice as much each time  | Randy's rule, with half off every hour, also while the game is closed. The map shows the price before the tap, and when it drops.                                                                           |
| No building on islets                                    | They are renewed, and everything the player builds must stay.                                                                                                                                               |
| Far islands are permanent and can be built on            | They are places to settle, so nothing is renewed there.                                                                                                                                                     |
| A raft stays near coasts, a sailboat crosses the sea     | The far islands lie more than twice the reach of a raft away, so the world opens up in steps.                                                                                                               |
| The boat lies on top of every other sign of the map      | Randy could not find it.                                                                                                                                                                                    |
| One map that starts small and grows                      | Randy wants one world, not a map per island. Only the Wildlands are not on it: they are reached through the gate.                                                                                           |
| The game goes on where the player left it                | A voyage takes minutes, and closing the game should not undo it.                                                                                                                                            |
| Palms and the sailboat are made in code                  | KayKit has no palms, and the sails of its ship hide the captain. Snowy and pink trees are KayKit trees in other colors.                                                                                     |
| A finger drags the map only once it is closer            | On the whole map there is nothing to drag to, and a finger there scrolls the sheet. Two fingers zoom on both.                                                                                               |
| The map moves its last drawing while fingers do          | Drawing it takes too long for every frame. Signs read `--map-x`, `--map-y` and `--map-by` from CSS, and `MapMover` asks for a new drawing when it lies still.                                               |
| Clouds hang still over the world                         | They would jump with every new drawing of the map. Land that is not drawn yet is a cloud too, so dragging never shows what was not explored.                                                                |
| The small map at sea cannot be dragged                   | It lies where the thumb steers, and always shows the boat. The map button next to the day opens the large one.                                                                                              |
| The map is turned like the camera                        | Up on the map is up on the thumb stick.                                                                                                                                                                     |
| The map is drawn from the living world                   | What was felled, planted, mined and built shows at once, and nothing about the map is saved but the fog.                                                                                                    |
| Two heights for the camera, with nothing in between      | A pinch follows the fingers and settles close by or high up. Both can be tuned and kept within the budget, and a button does the same for one hand.                                                         |
| Pictures stand on a light plate, icons on dark glass     | Flint, iron and swords are too dark to read on plum.                                                                                                                                                        |
| Messages have one place                                  | Right of the column with the day and the map, below the backpack. They cover no button on a phone of 360 px.                                                                                                |
| The interface shrinks with the page                      | Phones as wide as each other call that 360 or 430 px, and a browser takes height. Randy's OnePlus 12R has 360 by 696, and the build panel hid half the view.                                                |
| Clouds hide unseen land from above                       | The view from above would give away what the fog on the map still hides.                                                                                                                                    |
| What skills open follows from the XP                     | Nothing is saved, so old saves have what they earned and levels can be tuned. What a save has used before is never closed.                                                                                  |
| Ore and stone lie in mining sites                        | Randy's rule. One large deposit at the foot of a hill or in bare earth, with small stones around it, so a site can be seen from far.                                                                        |
| Deposits lie in the ground                               | Randy's wish, with a sheet of four: slabs with ore in the seams, a pale band, rusty bedrock and a pit of crystals. Boulders on the grass always looked added to the world.                                  |
| A site holds thirty loads, and each is a real piece      | Randy wants to mine chunks off until it is empty. Every load has the work and goods of one small rock, so the pace stays the same.                                                                          |
| The piece that breaks is close to the hero               | It shakes loose with every blow. Slabs go first, and richer ore shows below them. A save only knows how many are left, so the rest goes by `rank`.                                                          |
| Rocks to mine are made in code                           | Randy saw that KayKit's rocks with colored bits did not fit. Large round-edged pieces in few colors do.                                                                                                     |
| The ground is really open under a deposit                | The picture of the ground (`Wear.open`) says where it is left away, so a hollow has sides and a floor. The sea leaves the land free for the same reason.                                                    |
| An empty deposit is filled up                            | Everybody can walk over it, and nobody has to stand over a hole.                                                                                                                                            |
| An empty vein gets a tenth back every night              | A site near home stays worth a visit, but going further always gives more. Stars and islets come back in their own ways.                                                                                    |
| What is left of a deposit shows in the ground            | The pieces are the count, so nothing else counts them.                                                                                                                                                      |
| Miners left lamps, barrows and ways into hills           | They tell a story and their light shows a site in the evening. They share the draw call of the rocks.                                                                                                       |
| Trees show what kind of place it is                      | Randy's rule. Willows by the river, oaks behind the beach, amber trees at the lakes. Around the camp all wood is plain, so a new player can fell every tree.                                                |
| Tools cost five bars and more, and bars more ore         | Randy's rule. A vein gives far more than a loose rock, so a tool is about one good trip. No price is above 20 bars, because that is what a first chest holds.                                               |
| Mining sites show only when the map is close             | On the map of the whole world they would cover everything else.                                                                                                                                             |
| Bronze between copper and iron                           | Randy wants copper, bronze, iron. Tin takes the place of iron in the old middle (`HEART_TURNS`), and iron is a reason to go to the outskirts.                                                               |
| A new wood and metal every ten levels                    | Randy's rule, as in RuneScape. Rocks and trees of a tier give more XP, so a tier takes a little longer than the last, not three times as long.                                                              |
| Metals and woods are named after our islands             | Randy's choice: froststeel, embersteel, starmetal, amberwood, blossom wood, frostpine and starwood, after familiar names first. Level 60 is the last tier.                                                  |
| Embersteel needs the lit Great Fire                      | It gives the goal of the whole isle a place in the tiers. The metal has no ore of its own, so star shards open at mining 50 already and mining has no gap.                                                  |
| Stars fall at night, one in a night                      | `CRATERS` in the Highlands. Stars come first in the list of rocks, so they keep their numbers. After the first one every night brings one back, never on a building.                                        |
| Metal is tinted by its grey                              | Faces, handles and ribbons keep their own color (`tint` with `metal` or `plate`), so every tier of one model reads as another metal.                                                                        |
| Gold is only for beautiful things                        | Randy's rule: gold is for jewelry. Steel took its place in every tool, and gold keeps furniture, houses and ships.                                                                                          |
| Mining, smelting, smithing and strength are apart        | Randy's rule. Each step of a metal asks for its own skill, so somebody can be a great smith who still needs a miner's levels.                                                                               |
| Strength asks half of what the other skills do           | It grows with felling, mining and every piece that is put away or used from the backpack, and every level also makes the backpack larger.                                                                   |
| Nails train smithing                                     | Tools are forged once, so they cannot fill ten levels. Nails are always of use, for houses, furniture and ships of better wood.                                                                             |
| Whoever used a metal before may go on with it            | A new rule never takes something away. Old saves get the levels that their best tools and bars ask for.                                                                                                     |
| Copper and bronze give more, iron works faster           | Randy's rule. Yields are averages (`TOOL_YIELD`), so a small bonus shows as one piece more now and then.                                                                                                    |
| Furnaces and chests open a small menu, not a sheet       | Randy wants no menu in the way of walking. It opens when the hero stands still, closes with the first step, and time of day waits meanwhile.                                                                |
| Every tap on a metal is one bar in the queue             | Randy wants to mix metals in one go. Nothing goes in by itself, also with one metal, so the furnace works the same from the first bar on.                                                                   |
| A tap on the queue takes the last bar back               | A wrong tap next to a moving thumb is easily made, so it costs nothing, not even for a bar that melts already.                                                                                              |
| One furnace and one anvil for each campfire              | Randy's rule, as with chests. More of them takes another camp, so upgrades matter. `ONE_FOR_EACH` in `camps.ts` has the list.                                                                               |
| A better anvil saves a bar now and then                  | Randy's rule. A fifth of the bars at most, so what is sold can never bring in more than its bars are worth. `works.saveBars` rolls for every bar.                                                           |
| Another furnace is late and expensive                    | Randy's rule. It shortens every wait, and then gems are worth little. First every upgrade of the first, then steel and ice crystal.                                                                         |
| A copper bar takes a minute, and every metal two more    | Randy's times. Meanwhile the quest line leads to the anvil and to what lies around, and every card shows how long its bar takes.                                                                            |
| A longer queue comes before a second one                 | Randy's rule. A long queue is more to come back to, and does not make waiting shorter.                                                                                                                      |
| Upgrades count for every furnace and anvil               | Nobody pays twice for the same thing, a new camp starts with good tools, and moving or taking one down loses nothing.                                                                                       |
| Paying for another furnace opens a place for good        | Older homes with two or more keep them where they are, and may build them again for the first price.                                                                                                        |
| The mill works through a queue too                       | Grinding was instant. Wheat now goes in with a tap and flour comes to the chest, with the same rules as bars.                                                                                               |
| Levels and meals speed work up by half at most           | At level 26 the hero worked twice as fast, before meals, and it looked wrong. Levels give a quarter and meals a fifth. What comes after that is more wood and ore.                                          |
| Automatic work can be switched off                       | Randy wants to stand still without hitting a tree. It is on by default. A tap or the button then works on one tree or rock, and nothing more, so the hero never starts alone.                               |
| Island materials come back in two ways                   | A seed grows into a tree of the island, and the sea leaves ore on the beach after a night there. That is a reason to live there.                                                                            |
| A style is a piece of its own, and replaces an old one   | The save needs no new field, and a house changes wall by wall. The roof follows most of the walls.                                                                                                          |
| Everything built shares one `assortment`                 | Walls, doorways and floors of all styles have the same painted material, so many houses cost one draw call.                                                                                                 |
| Captains take turns, and the player picks the first      | Each drops its own part, so a player hunts for what they want to build. The others still come at waves 10 and 15.                                                                                           |
| A choice after every captain, home or on                 | Going home keeps everything and falling costs half, so fighting on is a real risk. Before, the gate alone was easy to miss.                                                                                 |
| A trophy gives as much comfort as its rank               | Bronze, silver and gold come from waves 5, 10 and 15. The one on the wall changes by itself, so nothing is won twice.                                                                                       |
| Trophies cost nothing and hang on a wall                 | They are won, not built. They only hang on the sides that the camera sees.                                                                                                                                  |
| Parts of captains have no storage limit                  | They are rare and hard to win. Losing one to a full chest would only hurt.                                                                                                                                  |
| Parts can also be used up for one trip                   | There is a reason to hunt after everything is built.                                                                                                                                                        |
| Nothing on the main path needs a fight                   | The twin furnace, the clockwork chest and the spirit lantern make life easier, but no quest outside the Wildlands asks for them.                                                                            |
| The camera of a fight looks for the clearest side        | `wild/framing.ts` weighs who is hidden or off the page. With a test player the hero hid the target 3.5% of the time, before that 30%.                                                                       |
| The camera is high in a fight and low between waves      | From above the hero covers less and the red ground shows. Lower, the forest and the sky are in the picture.                                                                                                 |
| Halos only add light in the Wildlands                    | The camera is so close that a halo that covers would hide foes at the gate.                                                                                                                                 |
| The forest ends in a picture around the camera           | Rows of pines, mist and sky are one draw call (`HorizonView`), and the fog has the color of the mist, so nobody sees where the trees stop.                                                                  |
| Foes that climb up cannot be interrupted                 | A shockwave could leave one half in the ground, and the wave never ended.                                                                                                                                   |
| Magic beats melee, arrows beat magic, melee beats arrows | Randy's rule, with double damage. Shields also halve quick blows, so a perfect strike matters there.                                                                                                        |
| Arrows fly, and their line does not follow the hero      | Randy's rule: arrows and magic can be avoided. The red line stays where it was drawn, and one step aside is enough.                                                                                         |
| Two archers and two mages on the field at most           | A simulated player got stuck with more, because no safe place was left.                                                                                                                                     |
| All weapons come along on every trip                     | Randy's choice. The button beside Strike takes the other one, and armour is what the player chooses at home.                                                                                                |
| Every shot uses an arrow                                 | Randy's rule. They are made in batches, weigh nothing, half of them are found after a wave, and the sword never runs out.                                                                                   |
| Each weapon has its own skill                            | It makes blows harder. Combat grows with every weapon and gives hearts, so trying another one costs nothing.                                                                                                |
| A bow is slower and needs a clear line                   | A simulated player gets about as far with bow or sword, and is hit less with a bow in leather.                                                                                                              |
| Metal slows shooting, leather gives arrows more force    | Both suits stay worth having. New armour is only put on by itself when it is of the same make.                                                                                                              |
| Leather takes hides, and later studs of metal            | Randy's rule: a hide needs no other work, and seven make a suit. A needle of iron is for the studs, which make it stronger.                                                                                 |
| Three spells on one staff, chosen before each wave       | Randy's choice. Fire hurts everybody around, ice makes foes slow and lightning jumps on. The choice comes when it is calm, so no thumb has to do it in a fight.                                             |
| Every spell uses a rune                                  | Randy's rule, as with arrows. Runes are made of stone, so what lies around at home gets a use.                                                                                                              |
| Cotton comes from a field, and a loom makes cloth of it  | Randy's rule. It gives farming a part in fights, and the loom has a queue like the furnace and the mill.                                                                                                    |
| Cloth needs the needle from the first piece on           | Randy's rule. Leather needs no work, so cloth starts at iron and magic from the first wood.                                                                                                                 |
| The brim of a hat is smaller than in KayKit              | From above it hid the hero, the staff and the foe in front (`brim` in `models.ts`).                                                                                                                         |
| A staff is held up and out, whatever the hand does       | Otherwise the hat covers it and it goes through the cape. Only a spell follows the hand (`holdStaff`).                                                                                                      |
| Every captain fears another weapon                       | Randy's circle counts for them too. They have half as much health more, so that the right weapon helps but does not end it in a moment.                                                                     |
| The board at the gate says what everybody fears          | It also counts runes and arrows, so nobody finds out in the forest that something is missing.                                                                                                               |
| Some boosts only come with a bow or a staff              | One rewards changing weapons, which is what the three kinds of skeletons ask for.                                                                                                                           |
| A dummy at home teaches up to level five                 | Another weapon is no punishment, and nobody can level up without fighting.                                                                                                                                  |
| One goal for a whole isle: its Great Fire                | Randy felt the game end after the first buildings. Six steps change one big thing in the middle of the isle, and every metal and most skills have a part in it.                                             |
| A ruin shows its reward before the work                  | Randy could not tell that landmarks give anything. The sign, message, quest and list under the map read `gives`.                                                                                            |
| The lighthouse also makes days longer                    | A clearer map is worth nothing once the isle is explored, and every reward should last.                                                                                                                     |
| Neighbours come because of the fire                      | Each step shows new smoke somewhere, so rebuilding leads to exploring, then to a home, and back to the fire.                                                                                                |
| Neighbours wish for different homes                      | Stone walls or a place by the water make every house another small puzzle, and use pieces that skills opened.                                                                                               |
| Neighbours change nothing in the world                   | Randy's rule for helpers. They walk, work and sit by the fire, and bring something each morning.                                                                                                            |
| Requests wait and never run out                          | Nobody should feel late. New ones come in the morning for whoever has none, and ask only for what the player knows.                                                                                         |
| Hearts give furniture and gifts, no strength             | A friend is a goal of its own. Best friends take 15 requests each, which lasts for weeks.                                                                                                                   |
| Poppy's quests come before the lighthouse                | A new player sees the village as the goal right after the anvil, and not only more tools.                                                                                                                   |
| The Great Fire takes the first free place of three       | Older homes may stand where it belongs. The place is saved, so it never moves.                                                                                                                              |
| A new skill is offered right after what opens it         | Randy looked for armour at the anvil and never found farming. The hoe is one of the three quests after the first copper tool, and `starts` puts it on top at the anvil.                                     |
| The hero works a field by standing there                 | Randy wants to work the land by hand, and a tap for each of forty beds is no fun with a thumb. Till, sow, water, harvest, always the next bed.                                                              |
| Crop seeds are found, and managed like other goods       | Randy's rule. One seed gives 2 crops, a crop that is planted gives 3 seeds, and seeds have twice the room of their crop. The first ones are free.                                                           |
| Wild crops give seeds, most of them far away             | Randy wants a reason to explore islands. At home they come back only for someone who has nothing left of a crop, so nobody gets stuck.                                                                      |
| Ripe crops wait forever, and water only helps            | Nobody should feel late, and closing the game for a week costs nothing. Water halves the wait and gives a chance of a perfect crop.                                                                         |
| Every visit to a field starts with nothing picked        | Randy's rule. The hero sowed what was picked last time before the player could change it. Nothing is sown without a tap on this visit.                                                                      |
| A wrong tap on a crop can be put right for 5 seconds     | After that the player wants another crop in the other beds, and what was sown stays.                                                                                                                        |
| A menu that was closed stays away until the hero left    | Randy's wish. Walking a few steps along the fire brought it back. A small button opens it again without leaving.                                                                                            |
| A menu never covers the action button                    | Randy could not cook because the wood was in the way. What the button would do shows above every menu.                                                                                                      |
| Meals from the fields give a perk, not the most speed    | Fish stays the fastest food, so both skills are worth it. Food still never makes a day longer.                                                                                                              |
| Farming sets how many beds there are                     | A field that grows with the skill is something to look forward to, and it keeps the triangles within the budget.                                                                                            |
| Fields have no frame, and patches side by side are one   | Randy's wish. `craft/field.ts` makes one shape of all patches: ridges run on over a seam, and only the outside slopes into the grass. It costs half the triangles of the old beds.                          |
| A patch of field is free                                 | Without a frame there is nothing to pay for. Farming sets how many there are, and the card says how many are left.                                                                                          |
| The patch in build mode joins the field at once          | The field opens up to it (`plannedPatch`), so the player sees the new shape before placing it.                                                                                                              |
| Beds do not make a camp larger                           | Forty of them would push the border of a camp over the whole vale.                                                                                                                                          |
| Crops are part of the assortment of pieces               | They share its painted material, so a field of six crops costs no draw call.                                                                                                                                |
| Models made in code are smooth with worn edges           | Randy saw at once which flowers and mushrooms were not KayKit. Flat triangles stay only on cut stone, crystal and shingles, as KayKit does.                                                                 |
| Every fish has its own shape                             | One shape in 26 colors made the fish book a color chart. Length, fins, tail and marks follow the real fish, or its story.                                                                                   |
| Tools, armour and jewelry are items with copies          | Randy's rule: several of one kind, which can be kept and sold. A copy is only `{ id }` for now, so magic or a trim can be one more field later.                                                             |
| Five pieces of armour instead of one                     | Randy's rule. Head, chest and legs protect, hands hit harder and feet walk faster. A full suit of one metal hits 10% harder, so mixing is a choice.                                                         |
| Armour that was one thing became five pieces             | Nobody loses what they had: the save gets the whole suit of that metal, worn.                                                                                                                               |
| Jewelry helps outside fights only                        | Randy's rule. It gives gold a use, and one ring and one necklace make it a choice for the day.                                                                                                              |
| The hero is dressed in parts of KayKit characters        | `wardrobe-hero.glb` has them with colors in their corners, so any mix is one mesh with the shared material and one draw call.                                                                               |
| Better gear is put on at once, the rest goes in a bag    | The bag has 20 places and weighs nothing. Forging stops before it is paid when there is no room.                                                                                                            |
| A suit in the gear chest can go on an armour stand       | Randy's rule: the stand has to be taken down to wear it again. The last gear chest stays while suits belong in it.                                                                                          |
| Coins come from selling gear, and buy small things       | Randy's rule. They are apart from gold bars in name and picture. Juno pays 75% of the material and sells no metal, so forging is no way to get rich.                                                        |
| What was sold can be taken back for a while              | A tap sells at once, and a wrong one costs nothing.                                                                                                                                                         |
| The anvil shows one metal at a time                      | Seven metals of ten things would be a list without end. It opens where something new can be made.                                                                                                           |
| The hero on the gear page is drawn by the world          | `WardrobeView` uses the same canvas just before the picture of the world, and copies it. A second canvas costs too much memory on phones.                                                                   |
| Lambert instead of PBR materials                         | KayKit surfaces are matte, so it looks the same and costs less.                                                                                                                                             |
| Resolution adapts to frame time                          | Holds the frame rate on slow phones without a device list.                                                                                                                                                  |
| A slow phone gives up sharpness first, then things       | `AdaptiveQuality`: one step of sharpness, then `sight.light`, then the rest. It tries again after two calm minutes, and later after twice as long, so one slow moment does not count for the whole evening. |
| Indoors a slow phone shows only the room                 | Randy's idea. The world around fades to dark, as if a lamp stood in the room (`SpotView`), and only then it is left out. It never happens with Graphics on High.                                            |
| What nobody can see is never drawn, on any phone         | People out of the picture, furniture under a closed roof and shadows that fall outside the picture took a sixth of a large home (`engine/sight.ts`).                                                        |
| A forged item is paid for when it is done                | Bars went first, and opening build mode or closing the game lost the item. Whoever goes on with something else gets it at once.                                                                             |
| Bars and forging give more XP than ore needs             | Half of the wait for the furnace was for bars that only trained a level. The times stay as Randy set them.                                                                                                  |
| A gem skips more of a long wait                          | Ten seconds for the first minute, then one minute, then two (`GEM_SKIPS`). Before, a steel axe cost 360 gems to skip.                                                                                       |
| Feedback goes through the share menu of the phone        | There is no server, and no address in a public repository. Testers read everything that goes along, and Google's form can keep saying that nothing is collected.                                            |
| Capacitor Preferences for saves                          | Android may clear WebView storage. A large world will need a file or database behind `KeyValueStorage`.                                                                                                     |
| A release is signed in a job of its own                  | The repository is public and the build runs many packages. The job with the upload key runs none of them.                                                                                                   |
| Cows are the only model that is not from KayKit          | KayKit has no animals with bones, and Randy picked this pack. Smoothing, spots, udder and larger head are ours, to match KayKit.                                                                            |
| The menu of a cow opens only where the hero stopped      | Cows walk. One that comes by would otherwise disturb who chops a tree beside it.                                                                                                                            |
| A cow gives milk once a day, and one beef and one hide   | Randy's rule for beef and hide. A herd is complete again every morning, so nothing dies out and hides stay worth a trip.                                                                                    |
| An attack on a cow shows no blood                        | It falls over and is gone in a puff of dust. That fits the toy world.                                                                                                                                       |
| A hurt cow is well again after a quarter of a minute     | Who changes their mind has done no harm.                                                                                                                                                                    |
| Beef lets the player carry more for the day              | Fish stays the fastest food, and crops have their own perks. It also is a reason to eat before a long trip.                                                                                                 |
| Cows have chance of their own                            | As with villagers: where they walk would otherwise change every other random thing in the world.                                                                                                            |
| Synthesized sounds                                       | KayKit has no audio. Cues have names, so recordings can replace them without touching callers.                                                                                                              |
| Campfire Isles, `com.vroegop.campfireisles`              | Everything grows from a campfire, on islands. The app ID is in Google Play and can never change.                                                                                                            |
