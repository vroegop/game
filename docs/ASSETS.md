# KayKit collection v8: what is in it

Read from the files in "The Complete KayKit Collection v8.zip" on 2026-12-29. The tables below come from
`npm run assets:inventory`.

- **License:** CC0, stated in the zip for the whole collection. Commercial use is fine and credit is optional.
- **Formats:** every model as glTF, FBX and OBJ, some with Blender sources. The pipeline uses glTF only.
- **Look:** low-poly with soft gradients. Each pack shares one small texture, so packs mix well.
- **Rigs:** 53 characters on the medium skeleton and 9 on the large one, plus 2 mannequins.
- **Animations:** 131 for the medium rig and 28 for the large one. They are separate files that fit every character.

![All characters](images/characters.webp)

## Good to know

- **Gear can be swapped.** Medium characters have separate head, body, arm and leg meshes, and often a hat, helmet
  or cape. Parts of different characters fit together, also while animated.
- **Leaves come in 8 colors** in the forest pack, from one texture.
- **Missing:** sound, icons, a furnace, coal, an iron ore block, seedlings, animated animals, and timber walls and
  roofs at character scale. Tree stumps exist only at the tiny scale of the hexagon pack.
- The large rig has no tool animations (chopping, mining).
- `OrcRaider.glb` has no texture inside. It must be assigned in the pipeline before use.

![Parts of different characters combined](images/mixed-armor.webp)

## Inventory

| Pack                                  | Static models | Median triangles |
| ------------------------------------- | ------------: | ---------------: |
| KayKit Adventurers 2.0                |            58 |              284 |
| KayKit Block Bits 1.0                 |            58 |              848 |
| KayKit Board Game Bits 1.0            |           243 |              172 |
| KayKit Character Animations 1.1       |             0 |                  |
| KayKit City Builder Bits 1.0          |            73 |              368 |
| KayKit Dungeon Pack 1.1               |           283 |              268 |
| KayKit Fantasy Weapons Bits 1.0       |            48 |              664 |
| KayKit Forest Nature Pack 1.0         |          1588 |              196 |
| KayKit Furniture Bits 1.0             |            74 |              240 |
| KayKit Halloween Bits 1.0             |           102 |              260 |
| KayKit Holiday Bits 1.0               |           138 |              678 |
| KayKit Medieval Hexagon Pack 1.0.1    |           404 |              364 |
| KayKit Mixed Bag 1                    |            59 |              873 |
| KayKit Mixed Bag 2                    |            50 |              784 |
| KayKit Mystery Monthly Series 4 (1.1) |            58 |              571 |
| KayKit Mystery Monthly Series 5 (1.1) |            46 |              652 |
| KayKit Mystery Monthly Series 6 (1.1) |            36 |              950 |
| KayKit Platformer Pack 1.0            |           525 |              288 |
| KayKit Prototype Bits 1.1             |            85 |               98 |
| KayKit RPG Tools Bits 1.0             |            69 |              381 |
| KayKit Resource Bits 1.0              |           132 |              640 |
| KayKit Restaurant Bits 1.0            |           225 |              264 |
| KayKit Skeletons 1.1                  |            19 |              534 |
| KayKit Space Base Bits 1.0            |            69 |              486 |

64 skinned characters

| Character              | Pack                           | Rig    | Triangles |
| ---------------------- | ------------------------------ | ------ | --------: |
| Barbarian              | Adventurers 2.0                | medium |      7123 |
| Barbarian_Large        | Adventurers 2.0                | large  |     11677 |
| Druid                  | Adventurers 2.0                | medium |      7784 |
| Engineer               | Adventurers 2.0                | medium |      7500 |
| Knight                 | Adventurers 2.0                | medium |      5800 |
| Mage                   | Adventurers 2.0                | medium |      6668 |
| Ranger                 | Adventurers 2.0                | medium |      8900 |
| Rogue                  | Adventurers 2.0                | medium |      7562 |
| Rogue_Hooded           | Adventurers 2.0                | medium |      7185 |
| Mannequin_Large        | Character Animations 1.1       | large  |      9148 |
| Mannequin_Medium       | Character Animations 1.1       | medium |      6916 |
| OrcRaider              | Mystery Monthly Series 4 (1.1) | medium |      5849 |
| Paladin                | Mystery Monthly Series 4 (1.1) | medium |      5152 |
| Paladin_with_Helmet    | Mystery Monthly Series 4 (1.1) | medium |      5658 |
| Clown                  | Mystery Monthly Series 4 (1.1) | medium |      5190 |
| Robot_One              | Mystery Monthly Series 4 (1.1) | medium |      5718 |
| Robot_Two              | Mystery Monthly Series 4 (1.1) | medium |      5282 |
| Driver                 | Mystery Monthly Series 4 (1.1) | medium |      3568 |
| Monster                | Mystery Monthly Series 4 (1.1) | medium |      3776 |
| MonsterCostume         | Mystery Monthly Series 4 (1.1) | medium |      4245 |
| Werewolf_Man           | Mystery Monthly Series 4 (1.1) | medium |      3408 |
| Werewolf_Wolf          | Mystery Monthly Series 4 (1.1) | medium |      3684 |
| Animatronic_Creepy     | Mystery Monthly Series 4 (1.1) | medium |      4574 |
| Animatronic_Normal     | Mystery Monthly Series 4 (1.1) | medium |      3834 |
| ActionFigure           | Mystery Monthly Series 4 (1.1) | medium |      5416 |
| SpaceRanger            | Mystery Monthly Series 4 (1.1) | medium |      4292 |
| SpaceRanger_FlightMode | Mystery Monthly Series 4 (1.1) | medium |      6554 |
| Ninja                  | Mystery Monthly Series 4 (1.1) | medium |      5403 |
| Survivalist            | Mystery Monthly Series 4 (1.1) | medium |      5106 |
| CombatMech             | Mystery Monthly Series 5 (1.1) | medium |      7688 |
| Protagonist_A          | Mystery Monthly Series 5 (1.1) | medium |      8750 |
| Protagonist_B          | Mystery Monthly Series 5 (1.1) | medium |      7842 |
| Hiker                  | Mystery Monthly Series 5 (1.1) | medium |     10407 |
| Tiefling               | Mystery Monthly Series 5 (1.1) | medium |      9040 |
| Superhero              | Mystery Monthly Series 5 (1.1) | medium |      4538 |
| BlackKnight            | Mystery Monthly Series 5 (1.1) | large  |      8696 |
| Vampire                | Mystery Monthly Series 5 (1.1) | medium |      6004 |
| Witch                  | Mystery Monthly Series 5 (1.1) | medium |      6210 |
| Helper_A               | Mystery Monthly Series 5 (1.1) | medium |      5396 |
| Helper_B               | Mystery Monthly Series 5 (1.1) | medium |      5174 |
| FrostGolem             | Mystery Monthly Series 5 (1.1) | large  |      9214 |
| Caveman                | Mystery Monthly Series 5 (1.1) | medium |      4414 |
| Clanker                | Mystery Monthly Series 5 (1.1) | large  |     17050 |
| Lorekeeper             | Mystery Monthly Series 6 (1.1) | medium |     10738 |
| Marksman               | Mystery Monthly Series 6 (1.1) | medium |      7655 |
| MagicalGirl            | Mystery Monthly Series 6 (1.1) | medium |      8548 |
| Farmer_A               | Mystery Monthly Series 6 (1.1) | medium |      5758 |
| Farmer_B               | Mystery Monthly Series 6 (1.1) | medium |      6874 |
| OrcBrute               | Mystery Monthly Series 6 (1.1) | large  |     12314 |
| Cleric                 | Mystery Monthly Series 6 (1.1) | medium |      8217 |
| Monstrosity            | Mystery Monthly Series 6 (1.1) | large  |     10898 |
| PlantWarrior           | Mystery Monthly Series 6 (1.1) | medium |      6138 |
| ToySoldier             | Mystery Monthly Series 6 (1.1) | medium |      7850 |
| 4GTN                   | Mystery Monthly Series 6 (1.1) | large  |     15476 |
| 4GTN_Forgotten         | Mystery Monthly Series 6 (1.1) | large  |     19488 |
| Hoarder                | Mystery Monthly Series 6 (1.1) | medium |     20450 |
| AvianSwordsman         | Mystery Monthly Series 6 (1.1) | medium |      6394 |
| Dummy                  | Prototype Bits 1.1             | medium |      3760 |
| Necromancer            | Skeletons 1.1                  | medium |      6032 |
| Skeleton_Golem         | Skeletons 1.1                  | large  |      5822 |
| Skeleton_Mage          | Skeletons 1.1                  | medium |      4588 |
| Skeleton_Minion        | Skeletons 1.1                  | medium |      5288 |
| Skeleton_Rogue         | Skeletons 1.1                  | medium |      5278 |
| Skeleton_Warrior       | Skeletons 1.1                  | medium |      5934 |

- **Rig_Large_CombatMelee** (15): Melee_1H_Slash, Melee_1H_Stab, Melee_2H_Attack, Melee_2H_Idle, Melee_2H_Slam, Melee_Block, Melee_Block_Attack, Melee_Block_Hit, Melee_Blocking, Melee_Dualwield_Slash, Melee_Dualwield_SlashCombo, Melee_Unarmed_Idle, Melee_Unarmed_Kick, Melee_Unarmed_Punch, Melee_Unarmed_Smash
- **Rig_Large_General** (5): Death_A, Death_A_Pose, Hit_A, Idle_A, Idle_B
- **Rig_Large_MovementAdvanced** (4): Dodge_Backwards, Dodge_Forward, Dodge_Left, Dodge_Right
- **Rig_Large_MovementBasic** (2): Running_A, Walking_A
- **Rig_Large_Simulation** (1): Flexing
- **Rig_Large_Special** (1): EXPERIMENTAL_Large_Transform
- **Rig_Medium_CombatMelee** (21): Melee_1H_Attack_Chop, Melee_1H_Attack_Jump_Chop, Melee_1H_Attack_Slice_Diagonal, Melee_1H_Attack_Slice_Horizontal, Melee_1H_Attack_Stab, Melee_2H_Attack_Chop, Melee_2H_Attack_Slice, Melee_2H_Attack_Spin, Melee_2H_Attack_Spinning, Melee_2H_Attack_Stab, Melee_2H_Idle, Melee_Block, Melee_Block_Attack, Melee_Block_Hit, Melee_Blocking, Melee_Dualwield_Attack_Chop, Melee_Dualwield_Attack_Slice, Melee_Dualwield_Attack_Stab, Melee_Unarmed_Attack_Kick, Melee_Unarmed_Attack_Punch_A, Melee_Unarmed_Idle
- **Rig_Medium_CombatRanged** (19): Ranged_1H_Aiming, Ranged_1H_Reload, Ranged_1H_Shoot, Ranged_1H_Shooting, Ranged_2H_Aiming, Ranged_2H_Reload, Ranged_2H_Shoot, Ranged_2H_Shooting, Ranged_Bow_Aiming_Idle, Ranged_Bow_Draw, Ranged_Bow_Draw_Up, Ranged_Bow_Idle, Ranged_Bow_Release, Ranged_Bow_Release_Up, Ranged_Magic_Raise, Ranged_Magic_Shoot, Ranged_Magic_Spellcasting, Ranged_Magic_Spellcasting_Long, Ranged_Magic_Summon
- **Rig_Medium_General** (14): Death_A, Death_A_Pose, Death_B, Death_B_Pose, Hit_A, Hit_B, Idle_A, Idle_B, Interact, PickUp, Spawn_Air, Spawn_Ground, Throw, Use_Item
- **Rig_Medium_MovementAdvanced** (12): Crawling, Crouching, Dodge_Backward, Dodge_Forward, Dodge_Left, Dodge_Right, Running_HoldingBow, Running_HoldingRifle, Running_Strafe_Left, Running_Strafe_Right, Sneaking, Walking_Backwards
- **Rig_Medium_MovementBasic** (10): Jump_Full_Long, Jump_Full_Short, Jump_Idle, Jump_Land, Jump_Start, Running_A, Running_B, Walking_A, Walking_B, Walking_C
- **Rig_Medium_Simulation** (13): Cheering, Lie_Down, Lie_Idle, Lie_StandUp, Push_Ups, Sit_Chair_Down, Sit_Chair_Idle, Sit_Chair_StandUp, Sit_Floor_Down, Sit_Floor_Idle, Sit_Floor_StandUp, Sit_Ups, Waving
- **Rig_Medium_Special** (14): EXPERIMENTAL_Medium_Transform, Skeletons_Awaken_Floor, Skeletons_Awaken_Floor_Long, Skeletons_Awaken_Standing, Skeletons_Death, Skeletons_Death_Pose, Skeletons_Death_Resurrect, Skeletons_Idle, Skeletons_Inactive_Floor_Pose, Skeletons_Inactive_Standing_Pose, Skeletons_Spawn_Ground, Skeletons_Taunt, Skeletons_Taunt_Longer, Skeletons_Walking
- **Rig_Medium_Tools** (28): Chop, Chopping, Dig, Digging, Fishing_Bite, Fishing_Cast, Fishing_Catch, Fishing_Idle, Fishing_Reeling, Fishing_Struggling, Fishing_Tug, Hammer, Hammering, Holding_A, Holding_B, Holding_C, Lockpick, Lockpicking, Pickaxe, Pickaxing, Saw, Sawing, Work_A, Work_B, Work_C, Working_A, Working_B, Working_C
