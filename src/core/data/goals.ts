/** What the player is asked to do, in order. `of` is how often; for waves it is the wave to beat. */
export const GOALS = [
  { id: 'flint', icon: 'flint', text: 'Find flint by the river' },
  { id: 'tree', icon: 'tree', text: 'Fell a tree with the flint' },
  { id: 'pick', icon: 'pick1', text: 'Make a pickaxe' },
  { id: 'stone', icon: 'stone', text: 'Break a grey rock' },
  { id: 'chest', icon: 'chest', text: 'Build a chest' },
  { id: 'room', icon: 'house', text: 'Build walls and a doorway' },
  { id: 'bed', icon: 'bed', text: 'Put your bed inside' },
  { id: 'sleep', icon: 'bed', text: 'Sleep in your bed' },
  { id: 'gate', icon: 'gate', text: 'Repair the old gate' },
  { id: 'wave', of: 2, icon: 'sabre', text: 'Beat wave 2 in the Wildlands' },
  { id: 'helper', icon: 'house', text: "Build a helper's house" },
  { id: 'furnace', icon: 'furnace', text: 'Build a furnace' },
  { id: 'bar', of: 3, icon: 'bar', text: 'Smelt three copper bars' },
  { id: 'anvil', icon: 'anvil', text: 'Build an anvil' },
  { id: 'forge', icon: 'hammer', text: 'Forge something from copper' },
  { id: 'plant', icon: 'seed', text: 'Plant a seed' },
  { id: 'wave', of: 5, icon: 'gem', text: 'Beat the bone captain at wave 5' },
  { id: 'iron', icon: 'iron', text: 'Mine iron with a copper pickaxe' },
  { id: 'armor', icon: 'armor3', text: 'Forge iron armour' },
  { id: 'wave', of: 10, icon: 'sword2', text: 'Beat wave 10' },
] as const satisfies readonly { id: string; of?: number; icon: string; text: string }[];

export type GoalId = (typeof GOALS)[number]['id'];
export type GoalIcon = (typeof GOALS)[number]['icon'];
