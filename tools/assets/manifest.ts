/**
 * Every KayKit asset the game ships. Nothing else from the collection reaches the build.
 * Paths are relative to .assets-src/. Run `npm run assets:build` after a change.
 */
const ANIMATIONS = 'KayKit Character Animations 1.1/Animations/gltf';
const FOREST = 'KayKit Forest Nature Pack 1.0/Assets/gltf';
const ADVENTURERS = 'KayKit Adventurers 2.0';
const SERIES_5 = 'KayKit Mystery Monthly Series 5 (1.1)';

/** Skinned characters. One file each, merged to one draw call per material. */
export const characters = {
  mage: `${ADVENTURERS}/Characters/gltf/Mage.glb`,
} satisfies Record<string, string>;

/**
 * Animation clips, shared by all characters on the same rig (medium or large).
 * clip name in the game -> [source file, clip name in that file]
 */
export const rigs = {
  medium: {
    dir: `${ANIMATIONS}/Rig_Medium`,
    clips: {
      idle: ['Rig_Medium_General.glb', 'Idle_A'],
      run: ['Rig_Medium_MovementBasic.glb', 'Running_A'],
      cast: ['Rig_Medium_CombatRanged.glb', 'Ranged_Magic_Raise'],
      cheer: ['Rig_Medium_Simulation.glb', 'Cheering'],
      wave: ['Rig_Medium_Simulation.glb', 'Waving'],
      jump: ['Rig_Medium_MovementBasic.glb', 'Jump_Full_Short'],
    },
  },
} satisfies Record<string, { dir: string; clips: Record<string, [file: string, clip: string]> }>;

/** Static models, grouped by what loads together. A kit shares its textures, so it costs one upload. */
export const kits = {
  camp: {
    staff: `${ADVENTURERS}/Assets/gltf/staff.gltf`,
    island: `${FOREST}/Color2/Hill_12x12x4_Color2.gltf`,
    pine: `${FOREST}/Color4/Tree_5_C_Color4.gltf`,
    pineGreen: `${FOREST}/Color2/Tree_5_B_Color2.gltf`,
    treeAutumn: `${FOREST}/Color6/Tree_1_B_Color6.gltf`,
    bush: `${FOREST}/Color2/Bush_1_A_Color2.gltf`,
    grass: `${FOREST}/Color2/Grass_1_C_Color2.gltf`,
    rockLarge: `${FOREST}/Color1/Rock_6_F_Color1.gltf`,
    rockSmall: `${FOREST}/Color1/Rock_5_G_Color1.gltf`,
    campfireBase: `${SERIES_5}/8 - February 2025 - Caveman/assets/gltf/Campfire_Base.gltf`,
    campfireLogs: `${SERIES_5}/8 - February 2025 - Caveman/assets/gltf/Campfire_Logs.gltf`,
    tent: `${SERIES_5}/11 - May 2025 - Hiker/assets/gltf/Tent.gltf`,
  },
} satisfies Record<string, Record<string, string>>;
