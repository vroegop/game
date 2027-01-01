/**
 * Every KayKit asset the game ships. Nothing else from the collection reaches the build.
 * Paths are relative to .assets-src/. Run `npm run assets:build` after a change.
 */
const ADVENTURERS = 'KayKit Adventurers 2.0/Characters/gltf';
const ANIMATIONS = 'KayKit Character Animations 1.1/Animations/gltf';
const FURNITURE = 'KayKit Furniture Bits 1.0/Assets/gltf';
const FOREST = 'KayKit Forest Nature Pack 1.0/Assets/gltf';
const DUNGEON = 'KayKit Dungeon Pack 1.1/Assets/gltf';
const WEAPONS = 'KayKit Fantasy Weapons Bits 1.0/Assets/gltf';
const SKELETONS = 'KayKit Skeletons 1.1/assets/gltf';
const HALLOWEEN = 'KayKit Halloween Bits 1.0/Assets/gltf';
const HEXAGON = 'KayKit Medieval Hexagon Pack 1.0.1/Assets/gltf';
const RESOURCES = 'KayKit Resource Bits 1.0/Assets/gltf';
const RESTAURANT = 'KayKit Restaurant Bits 1.0/Assets/gltf';
const WITCH = 'KayKit Mystery Monthly Series 5 (1.1)/5 - November 2024 - Witch/assets/gltf';
const WITCHES = 'KayKit Mystery Monthly Series 5 (1.1)/5 - November 2024 - Witch/characters';
const ELVES = 'KayKit Mystery Monthly Series 5 (1.1)/6 - December 2024 - Helpers/assets/gltf';
const TOOLS = 'KayKit RPG Tools Bits 1.0/Assets/gltf';
const PALADIN = 'KayKit Mystery Monthly Series 4 (1.1)/10 - April 2024 - Paladin/characters/gltf';
const HOARDER = 'KayKit Mystery Monthly Series 6 (1.1)/8 - February 2026 - Hoarder/characters';
const CAVEMAN = 'KayKit Mystery Monthly Series 5 (1.1)/8 - February 2025 - Caveman/assets/gltf';
const LOREKEEPER = 'KayKit Mystery Monthly Series 6 (1.1)/1 - July 2025 - Lorekeeper/characters';
const WEREWOLF = 'KayKit Mystery Monthly Series 4 (1.1)/4 - October 2023 - Werewolf/characters/gltf';
const AVIAN = 'KayKit Mystery Monthly Series 6 (1.1)/9 - March 2026 - Avian Swordsman/assets/gltf';
const FARMERS = 'KayKit Mystery Monthly Series 6 (1.1)/12 - June 2026 - Farmers/characters';
const AVIANS = AVIAN.replace('assets/gltf', 'characters');
const CAVEMEN = CAVEMAN.replace('assets/gltf', 'characters');
const HELPERS = ELVES.replace('assets/gltf', 'characters');
const CLERIC = 'KayKit Mystery Monthly Series 6 (1.1)/3 - September 2025 - Cleric';
const MAGICAL = 'KayKit Mystery Monthly Series 6 (1.1)/11 - May 2026 - Magical Girl/characters';
const MIXED = 'KayKit Mixed Bag 2/Assets/gltf';

/** Skinned characters. One file each, merged to one draw call per material. */
export const characters = {
  barbarian: 'KayKit Adventurers 2.0/Characters/gltf/Barbarian.glb',
  farmerA: `${FARMERS}/Farmer_A.glb`,
  farmerB: `${FARMERS}/Farmer_B.glb`,
  witch: `${WITCHES}/Witch.glb`,
  engineer: `${ADVENTURERS}/Engineer.glb`,
  druid: `${ADVENTURERS}/Druid.glb`,
  hoarder: `${HOARDER}/Hoarder.glb`,
  ranger: `${ADVENTURERS}/Ranger.glb`,
  rogue: `${ADVENTURERS}/Rogue.glb`,
  elder: `${LOREKEEPER}/Lorekeeper.glb`,
  /** On an ordinary day. */
  werewolf: `${WEREWOLF}/Werewolf_Man.glb`,
  /** The people of the far islands. */
  shipwright: `${AVIANS}/AvianSwordsman.glb`,
  goldsmith: `${PALADIN}/Paladin.glb`,
  weaver: `${MAGICAL}/MagicalGirl.glb`,
  gardener: `${CAVEMEN}/Caveman.glb`,
  iceFisher: `${HELPERS}/Helper_A.glb`,
  runecarver: `${CLERIC}/characters/Cleric.glb`,
  skeletonMinion: 'KayKit Skeletons 1.1/characters/gltf/Skeleton_Minion.glb',
  skeletonWarrior: 'KayKit Skeletons 1.1/characters/gltf/Skeleton_Warrior.glb',
  skeletonGolem: 'KayKit Skeletons 1.1/characters/gltf/Skeleton_Golem.glb',
  skeletonRogue: 'KayKit Skeletons 1.1/characters/gltf/Skeleton_Rogue.glb',
  skeletonMage: 'KayKit Skeletons 1.1/characters/gltf/Skeleton_Mage.glb',
} satisfies Record<string, string>;

const ARMOR = ['helmet', 'chest', 'gloves', 'legs', 'boots'] as const;
/** Characters that are cut into parts (wardrobe.ts), so the hero can wear a part of each. */
export const wardrobes = {
  hero: {
    barbarian: { file: `${ADVENTURERS}/Barbarian.glb`, parts: ['face', ...ARMOR] },
    knight: { file: `${ADVENTURERS}/Knight.glb`, parts: [...ARMOR, 'cape'] },
    paladin: { file: `${PALADIN}/Paladin_with_Helmet.glb`, parts: [...ARMOR, 'cape'] },
    /** Leather. The hood comes with a face of its own. */
    rogue: { file: `${ADVENTURERS}/Rogue_Hooded.glb`, parts: [...ARMOR, 'cape'] },
    /** Cloth. */
    mage: { file: `${ADVENTURERS}/Mage.glb`, parts: [...ARMOR, 'cape'] },
  },
} satisfies Record<string, Record<string, { file: string; parts: readonly string[] }>>;

/**
 * Animation clips, shared by all characters on the same rig (medium or large).
 * clip name in the game -> [source file, clip name in that file]
 */
export const rigs = {
  medium: {
    dir: `${ANIMATIONS}/Rig_Medium`,
    clips: {
      idle: ['Rig_Medium_General.glb', 'Idle_A'],
      walk: ['Rig_Medium_MovementBasic.glb', 'Walking_A'],
      run: ['Rig_Medium_MovementBasic.glb', 'Running_A'],
      /** Of a hunter. */
      crouch: ['Rig_Medium_MovementAdvanced.glb', 'Crouching'],
      sneak: ['Rig_Medium_MovementAdvanced.glb', 'Sneaking'],
      chopping: ['Rig_Medium_Tools.glb', 'Chopping'],
      pickaxing: ['Rig_Medium_Tools.glb', 'Pickaxing'],
      digging: ['Rig_Medium_Tools.glb', 'Digging'],
      hammering: ['Rig_Medium_Tools.glb', 'Hammering'],
      pickUp: ['Rig_Medium_General.glb', 'PickUp'],
      interact: ['Rig_Medium_General.glb', 'Interact'],
      hit: ['Rig_Medium_General.glb', 'Hit_A'],
      cheer: ['Rig_Medium_Simulation.glb', 'Cheering'],
      lieDown: ['Rig_Medium_Simulation.glb', 'Lie_Down'],
      lie: ['Rig_Medium_Simulation.glb', 'Lie_Idle'],
      getUp: ['Rig_Medium_Simulation.glb', 'Lie_StandUp'],
      sitDown: ['Rig_Medium_Simulation.glb', 'Sit_Floor_Down'],
      sit: ['Rig_Medium_Simulation.glb', 'Sit_Floor_Idle'],
      sitChair: ['Rig_Medium_Simulation.glb', 'Sit_Chair_Idle'],
      fishCast: ['Rig_Medium_Tools.glb', 'Fishing_Cast'],
      fishIdle: ['Rig_Medium_Tools.glb', 'Fishing_Idle'],
      fishStruggle: ['Rig_Medium_Tools.glb', 'Fishing_Struggling'],
      fishCatch: ['Rig_Medium_Tools.glb', 'Fishing_Catch'],
      working: ['Rig_Medium_Tools.glb', 'Working_B'],
      sitUp: ['Rig_Medium_Simulation.glb', 'Sit_Floor_StandUp'],
      wave: ['Rig_Medium_Simulation.glb', 'Waving'],
      sliceDiagonal: ['Rig_Medium_CombatMelee.glb', 'Melee_1H_Attack_Slice_Diagonal'],
      sliceHorizontal: ['Rig_Medium_CombatMelee.glb', 'Melee_1H_Attack_Slice_Horizontal'],
      chopAttack: ['Rig_Medium_CombatMelee.glb', 'Melee_1H_Attack_Chop'],
      slam: ['Rig_Medium_CombatMelee.glb', 'Melee_2H_Attack_Chop'],
      skeletonIdle: ['Rig_Medium_Special.glb', 'Skeletons_Idle'],
      skeletonWalk: ['Rig_Medium_Special.glb', 'Skeletons_Walking'],
      skeletonRise: ['Rig_Medium_Special.glb', 'Skeletons_Spawn_Ground'],
      skeletonFall: ['Rig_Medium_Special.glb', 'Skeletons_Death'],
      taunt: ['Rig_Medium_Special.glb', 'Skeletons_Taunt'],
      leap: ['Rig_Medium_CombatMelee.glb', 'Melee_1H_Attack_Jump_Chop'],
      conjure: ['Rig_Medium_CombatRanged.glb', 'Ranged_Magic_Raise'],
      summon: ['Rig_Medium_CombatRanged.glb', 'Ranged_Magic_Summon'],
      aim: ['Rig_Medium_CombatRanged.glb', 'Ranged_2H_Aiming'],
      shoot: ['Rig_Medium_CombatRanged.glb', 'Ranged_2H_Shoot'],
      bowDraw: ['Rig_Medium_CombatRanged.glb', 'Ranged_Bow_Draw'],
      bowRelease: ['Rig_Medium_CombatRanged.glb', 'Ranged_Bow_Release'],
      magicShoot: ['Rig_Medium_CombatRanged.glb', 'Ranged_Magic_Shoot'],
      blockHit: ['Rig_Medium_CombatMelee.glb', 'Melee_Block_Hit'],
    },
  },
  /** For the one character that is twice as large. Its clips have names of their own. */
  large: {
    dir: `${ANIMATIONS}/Rig_Large`,
    clips: {
      golemIdle: ['Rig_Large_General.glb', 'Idle_A'],
      golemWalk: ['Rig_Large_MovementBasic.glb', 'Walking_A'],
      golemHurt: ['Rig_Large_General.glb', 'Hit_A'],
      golemFall: ['Rig_Large_General.glb', 'Death_A'],
      golemRoar: ['Rig_Large_Simulation.glb', 'Flexing'],
      golemSlam: ['Rig_Large_CombatMelee.glb', 'Melee_2H_Slam'],
    },
  },
} satisfies Record<string, { dir: string; clips: Record<string, [file: string, clip: string]> }>;

/**
 * Static models, grouped by what loads together. A kit shares its textures, so it costs one upload.
 * A name after `#` takes one part of a file, which then stands at its own origin.
 */
export const kits = {
  world: {
    treePine: `${FOREST}/Color1/Tree_4_A_Color1.gltf`,
    treePineTall: `${FOREST}/Color1/Tree_4_B_Color1.gltf`,
    treeRound: `${FOREST}/Color1/Tree_1_A_Color1.gltf`,
    treeBlock: `${FOREST}/Color1/Tree_2_A_Color1.gltf`,
    treeCone: `${FOREST}/Color1/Tree_5_A_Color1.gltf`,
    treeRoundAutumn: `${FOREST}/Color5/Tree_1_A_Color5.gltf`,
    treeBlockAutumn: `${FOREST}/Color5/Tree_2_A_Color5.gltf`,
    treeBare: `${FOREST}/Color1/Tree_Bare_1_A_Color1.gltf`,
    branch: `${FOREST}/Color1/Tree_Bare_2_A_Color1.gltf`,
    stump: `${HEXAGON}/decoration/nature/tree_single_A_cut.gltf`,
    bush: `${FOREST}/Color1/Bush_4_A_Color1.gltf`,
    grass: `${FOREST}/Color1/Grass_1_B_Color1.gltf`,
    grassTall: `${FOREST}/Color1/Grass_2_B_Color1.gltf`,
    pebble: `${FOREST}/Color1/Rock_1_A_Color1.gltf`,
    rockSharp: `${FOREST}/Color1/Rock_3_A_Color1.gltf`,
    hillSmall: `${FOREST}/Color1/Hill_4x4x4_Color1.gltf`,
    hillSquare: `${FOREST}/Color1/Hill_8x8x4_Color1.gltf`,
    hillLong: `${FOREST}/Color1/Hill_12x6x4_Color1.gltf`,

    woodLog: `${RESOURCES}/Wood_Log_A.gltf`,
    stoneChunks: `${RESOURCES}/Stone_Chunks_Small.gltf`,
    copperNugget: `${RESOURCES}/Copper_Nugget_Large.gltf`,
    ironNugget: `${RESOURCES}/Iron_Nugget_Large.gltf`,
    bar: `${RESOURCES}/Copper_Bar.gltf`,
    goldNugget: `${RESOURCES}/Gold_Nugget_Large.gltf`,
    goldBar: `${RESOURCES}/Gold_Bar.gltf`,
    gemPile: `${RESOURCES}/Gems_Pile_Large.gltf`,
    gem: `${RESOURCES}/Gem_Large.gltf`,

    stew: `${RESTAURANT}/food_stew.gltf`,
    feast: `${RESTAURANT}/food_dinner.gltf`,
    cauldron: `${WITCH}/Cauldron.gltf`,

    chest: `${DUNGEON}/chest.gltf`,
    bed: `${DUNGEON}/bed_A_single.gltf`,
    floor: `${DUNGEON}/floor_wood_small.gltf`,
    table: `${DUNGEON}/table_medium.gltf`,
    barrel: `${DUNGEON}/barrel_large.gltf`,
    banner: `${DUNGEON}/banner_red.gltf`,
    stool: `${DUNGEON}/stool_round.gltf`,
    bookcase: `${DUNGEON}/bookcase_single_decoratedA.gltf`,
    keg: `${DUNGEON}/keg.gltf`,
    dinner: `${DUNGEON}/table_medium_tablecloth_decorated_B.gltf`,
    rug: `${FURNITURE}/rug_oval_A.gltf`,
    plant: `${FURNITURE}/cactus_medium_A.gltf`,
    armchair: `${FURNITURE}/armchair_pillows.gltf`,
    cabinet: `${FURNITURE}/cabinet_medium_decorated.gltf`,
    pillow: `${FURNITURE}/pillow_A.gltf`,
    ham: `${RESTAURANT}/food_ingredient_ham.gltf`,
    candles: `${DUNGEON}/table_small_decorated_C.gltf`,
    logStack: `${RESOURCES}/Wood_Log_Stack.gltf`,
    fishBarrel: `${RESOURCES}/Food_Barrel_Fish.gltf`,
    grindstone: `${TOOLS}/grindstone.gltf`,
    crates: `${DUNGEON}/crates_stacked.gltf`,
    trophy: `${DUNGEON}/banner_shield_red.gltf`,
    couch: `${FURNITURE}/couch_pillows.gltf`,
    lamp: `${FURNITURE}/lamp_standing.gltf`,
    idol: 'KayKit Mixed Bag 1/Assets/gltf/idol_A.gltf',
    bonsai: 'KayKit Mixed Bag 2/Assets/gltf/bonsai_B.gltf',
    treasure: `${DUNGEON}/table_small_decorated_B.gltf`,
    woodstove: 'KayKit Mixed Bag 1/Assets/gltf/woodstove.gltf',
    anvil: `${TOOLS}/anvil.gltf`,
    lantern: `${HALLOWEEN}/post_lantern.gltf`,
    reeds: `${HEXAGON}/decoration/nature/waterplant_C.gltf`,
    boat: `${HEXAGON}/decoration/props/boat.gltf`,
    mill: `${HEXAGON}/buildings/red/building_windmill_red.gltf`,
    mine: `${HEXAGON}/buildings/red/building_mine_red.gltf`,
    ship: `${HEXAGON}/units/neutral/ship.gltf`,

    townhall: `${HEXAGON}/buildings/blue/building_townhall_blue.gltf`,
    tavern: `${HEXAGON}/buildings/blue/building_tavern_blue.gltf`,
    smithy: `${HEXAGON}/buildings/blue/building_blacksmith_blue.gltf`,
    market: `${HEXAGON}/buildings/yellow/building_market_yellow.gltf`,
    cottage: `${HEXAGON}/buildings/blue/building_home_A_blue.gltf`,
    cottageGold: `${HEXAGON}/buildings/yellow/building_home_A_yellow.gltf`,
    cottageTall: `${HEXAGON}/buildings/blue/building_home_B_blue.gltf`,
    cottageTallGold: `${HEXAGON}/buildings/yellow/building_home_B_yellow.gltf`,
    stables: `${HEXAGON}/buildings/yellow/building_stables_yellow.gltf`,
    well: `${HEXAGON}/buildings/blue/building_well_blue.gltf`,
    caravan: `${HEXAGON}/units/neutral/cart_merchant.gltf`,
    horse: `${HEXAGON}/units/neutral/horse_B.gltf`,
    horseBrown: `${HEXAGON}/units/neutral/horse_C.gltf`,
    hay: `${HEXAGON}/decoration/props/haybale.gltf`,
    vegetables: `${HEXAGON}/decoration/props/crate_long_A.gltf`,
    fruit: `${HEXAGON}/decoration/props/crate_long_B.gltf`,
    groceries: `${HEXAGON}/decoration/props/crate_long_C.gltf`,
    openCrate: `${HEXAGON}/decoration/props/crate_open.gltf`,
    cask: `${HEXAGON}/decoration/props/barrel.gltf`,
    bucket: `${HEXAGON}/decoration/props/bucket_water.gltf`,
    trough: `${HEXAGON}/decoration/props/trough_long.gltf`,
    lumber: `${HEXAGON}/decoration/props/resource_lumber.gltf`,

    crate: `${DUNGEON}/box_small.gltf`,
    trunk: `${DUNGEON}/chest_large.gltf#chest_large`,
    trunkLid: `${DUNGEON}/chest_large.gltf#chest_large_lid`,
    textiles: `${RESOURCES}/Textiles_Stack_Large_Colored.gltf`,
    plush: 'KayKit Mixed Bag 1/Assets/gltf/chicken_plushie_A.gltf',
    parasol: 'KayKit Mixed Bag 1/Assets/gltf/umbrella_pink.gltf',
    sandcastle: 'KayKit Mixed Bag 1/Assets/gltf/sandcastle.gltf',
    lavalamp: 'KayKit Mixed Bag 2/Assets/gltf/lavalamp_B.gltf',
    beacon: 'KayKit Mixed Bag 2/Assets/gltf/lighthouse.gltf',
    kitchen: `${WITCH}/Potionstation_decorated.gltf`,
    workbench: `${ELVES}/Toy_Workbench_decorated.gltf`,
    wheelbarrow: `${FARMERS.replace('characters', 'assets/gltf')}/wheelbarrow.gltf`,
    shovel: `${TOOLS}/shovel.gltf`,
    treasureMap: `${TOOLS}/map.gltf`,

    axe: `${TOOLS}/axe.gltf`,
    pickaxe: `${TOOLS}/pickaxe.gltf`,
    rod: `${TOOLS}/fishing_rod_base.gltf`,
    float: `${TOOLS}/fishing_floater.gltf`,
    hammer: `${TOOLS}/hammer.gltf`,
    maul: `${WEAPONS}/hammer_A.gltf`,
    dagger: `${WEAPONS}/dagger_A.gltf`,
    staff: `${WEAPONS}/staff_B.gltf`,
    /** For the hero: a round stone, a stone in roots, and a sun. */
    orbStaff: 'KayKit Adventurers 2.0/Assets/gltf/staff.gltf',
    vineStaff: `${WEAPONS}/staff_C.gltf`,
    sunStaff: `${WEAPONS}/staff_D.gltf`,
    sword: `${WEAPONS}/sword_A.gltf`,
    sabre: `${WEAPONS}/sword_C.gltf`,
    iceSword: `${WEAPONS}/sword_G.gltf`,
    shieldRound: `${WEAPONS}/shield_A.gltf`,
    shieldLong: `${WEAPONS}/shield_B.gltf`,
    blade: `${SKELETONS}/Skeleton_Blade.gltf`,
    crossbow: `${SKELETONS}/Skeleton_Crossbow.gltf`,
    boneShield: `${SKELETONS}/Skeleton_Shield_Large_A.gltf`,
    boneArrow: `${SKELETONS}/Skeleton_Arrow.gltf`,

    bow: 'KayKit Adventurers 2.0/Assets/gltf/bow_withString.gltf',
    longbow: `${WEAPONS}/bow_C_withString.gltf`,
    arrow: 'KayKit Adventurers 2.0/Assets/gltf/arrow_bow.gltf',
    dummy: `${AVIAN}/Trainingdummy_Base.gltf`,

    broadsword: `${WEAPONS}/sword_B.gltf`,
    longsword: `${WEAPONS}/sword_E.gltf`,
    flameSword: `${WEAPONS}/sword_F.gltf`,
    stoneAxe: `${CAVEMAN}/Caveman_Axe.gltf`,

    mushroom: `${WITCH}/Mushroom.gltf`,
    campfireRing: `${CAVEMAN}/Campfire_Base.gltf`,
    campfireLogs: `${CAVEMAN}/Campfire_Logs.gltf`,
    log: `${RESOURCES}/Wood_Log_A.gltf`,
    nail: `${TOOLS}/nail.gltf`,
    worm: `${TOOLS}/fishing_worm.gltf`,
    rope: `${TOOLS}/rope_bundle_B.gltf`,
    carrot: `${RESTAURANT}/food_ingredient_carrot.gltf`,
    carrotSlices: `${RESTAURANT}/food_ingredient_carrot_pieces.gltf`,
    potato: `${RESTAURANT}/food_ingredient_potato.gltf`,
    onion: `${RESTAURANT}/food_ingredient_onion.gltf`,
    tomato: `${RESTAURANT}/food_ingredient_tomato.gltf`,
    pumpkin: `${HALLOWEEN}/pumpkin_orange.gltf`,
    sack: `${RESOURCES}/Food_Flour.gltf`,
    bowl: `${RESTAURANT}/bowl.gltf`,
    plate: `${RESTAURANT}/plate.gltf`,
    cuttingBoard: `${RESTAURANT}/cuttingboard.gltf`,
    homeWell: `${HEXAGON}/buildings/red/building_well_red.gltf`,
    lanternHanging: `${HALLOWEEN}/lantern_hanging.gltf`,

    minersKeg: `${DUNGEON}/bucket_pickaxes.gltf`,
    barrow: `${FARMERS.replace('characters', 'assets/gltf')}/wheelbarrow_empty.gltf`,

    /** What the neighbours of the far islands give. */
    goldMirror: `${MIXED}/ornate_mirror.gltf`,
    sled: `${MIXED}/sled.gltf`,
    roundRug: 'KayKit Holiday Bits 1.0/Assets/gltf/carpet_round_large.gltf',
    mushroomBasket: `${WITCH}/Basket_Mushrooms.gltf`,
    moonBasin: `${CLERIC}/assets/gltf/Cleric_Font.gltf`,

    cog: `${RESOURCES}/Parts_Cog.gltf`,
    chestLarge: `${DUNGEON}/chest_large.gltf`,
    /** Gold coins, for on the counter of the trader. */
    coins: `${DUNGEON}/coin_stack_medium.gltf`,
    chestGear: `${DUNGEON}/chest_large.gltf`,
    skull: `${HALLOWEEN}/skull.gltf`,

    crypt: `${HALLOWEEN}/crypt.gltf`,
    grave: `${HALLOWEEN}/grave_A.gltf`,
    gravestone: `${HALLOWEEN}/gravestone.gltf`,
  },
} satisfies Record<string, Record<string, string>>;

/**
 * Models that take their colors along in their corners instead of in a picture. They have the same material as
 * everything made in code, so they cost no draw call beside it, and `dye` can give them other colors.
 */
export const painted: ReadonlySet<string> = new Set([
  // What skeletons hold, so a whole wave of them takes one draw call for it.
  'sabre',
  'maul',
  'dagger',
  'staff',
  'orbStaff',
  'vineStaff',
  'sunStaff',
  'blade',
  'crossbow',
  'boneShield',
  'boneArrow',
  // What the hero shoots with, in the colors of every wood.
  'bow',
  'longbow',
  'arrow',
  'dummy',
  'mushroom',
  'campfireRing',
  'campfireLogs',
  'log',
  'nail',
  'worm',
  'rope',
  'carrot',
  'carrotSlices',
  'potato',
  'onion',
  'tomato',
  'pumpkin',
  'sack',
  'bowl',
  'plate',
  'cuttingBoard',
  'homeWell',
  'lanternHanging',
  'minersKeg',
  'barrow',
  'coins',
  'chestGear',
  'goldMirror',
  'sled',
  'roundRug',
  'mushroomBasket',
  'moonBasin',
  'pillow',
  'ham',
]);

/** Small things with more triangles than anyone can see. The number is the part that is kept. */
export const simplified: Record<string, number> = {
  goldMirror: 0.5,
  sled: 0.5,
  roundRug: 0.5,
  mushroomBasket: 0.4,
  moonBasin: 0.5,
  rod: 0.22,
  float: 0.35,
  cauldron: 0.3,
  reeds: 0.5,
  feast: 0.5,
  bookcase: 0.6,
  dinner: 0.6,
  cabinet: 0.7,
  grass: 0.5,
  grassTall: 0.5,
  treePine: 0.8,
  treePineTall: 0.7,
  treeRound: 0.6,
  treeRoundAutumn: 0.6,
  woodLog: 0.4,
  hillSmall: 0.5,
  hillSquare: 0.4,
  hillLong: 0.4,
  logStack: 0.3,
  fishBarrel: 0.5,
  crates: 0.7,
  bonsai: 0.4,
  treasure: 0.6,
  grindstone: 0.7,
  iceSword: 0.6,
  textiles: 0.3,
  plush: 0.5,
  beacon: 0.5,
  kitchen: 0.5,
  workbench: 0.5,
  wheelbarrow: 0.5,
  barrow: 0.45,
  shovel: 0.6,
  treasureMap: 0.5,
  mill: 0.6,
  ship: 0.6,
  bow: 0.6,
  longbow: 0.4,
  dummy: 0.6,
  broadsword: 0.7,
  longsword: 0.6,
  flameSword: 0.6,
  stoneAxe: 0.5,
  mushroom: 0.32,
  campfireRing: 0.35,
  campfireLogs: 0.5,
  log: 0.35,
  worm: 0.8,
  rope: 0.6,
  carrot: 0.6,
  carrotSlices: 0.5,
  onion: 0.6,
  tomato: 0.6,
  pumpkin: 0.6,
  sack: 0.7,
  plate: 0.8,
  homeWell: 0.8,
  lanternHanging: 0.45,
  townhall: 0.7,
  tavern: 0.6,
  smithy: 0.6,
  market: 0.6,
  stables: 0.6,
  caravan: 0.6,
  cottageTall: 0.8,
  cottageTallGold: 0.8,
  vegetables: 0.4,
  fruit: 0.4,
  groceries: 0.5,
};

/** Characters are small on the screen, and each one is drawn twice because of its shadow. */
export const characterDetail = {
  usual: 0.5,
  hoarder: 0.2,
  elder: 0.3,
  ranger: 0.3,
  rogue: 0.3,
  werewolf: 0.4,
} as Record<string, number> & { usual: number };
