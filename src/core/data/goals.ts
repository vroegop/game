/** What the player is asked to do, in order. `of` is how often; for waves it is the wave to beat. */
export const GOALS = [
  { id: 'axe', icon: 'axe1', text: 'Find a stick and some flint' },
  { id: 'tree', of: 2, icon: 'tree', text: 'Fell two trees' },
  { id: 'chest', icon: 'chest', text: 'Build a chest' },
  { id: 'pick', icon: 'pick1', text: 'Make a pickaxe the same way' },
  { id: 'stone', icon: 'stone', text: 'Break a grey rock' },
  { id: 'gate', icon: 'gate', text: 'Repair the old gate' },
  { id: 'wave', of: 2, icon: 'sabre', text: 'Beat wave 2 in the Wildlands' },
  { id: 'furnace', icon: 'furnace', text: 'Build a furnace' },
  { id: 'bar', of: 3, icon: 'bar', text: 'Smelt three copper bars' },
  { id: 'anvil', icon: 'anvil', text: 'Build an anvil' },
  { id: 'forge', icon: 'hammer', text: 'Forge something from copper' },
  { id: 'room', icon: 'house', text: 'Close a room with walls and a doorway' },
  { id: 'helper', icon: 'bed', text: 'Put a bed in your house' },
  { id: 'plant', icon: 'seed', text: 'Plant a seed' },
  { id: 'wave', of: 5, icon: 'gem', text: 'Beat the bone captain at wave 5' },
  { id: 'iron', icon: 'iron', text: 'Mine iron with a copper pickaxe' },
  { id: 'armor', icon: 'armor3', text: 'Forge iron armour' },
  { id: 'wave', of: 10, icon: 'sword2', text: 'Beat wave 10' },
] as const satisfies readonly { id: string; of?: number; icon: string; text: string }[];

export type GoalId = (typeof GOALS)[number]['id'];
export type GoalIcon = (typeof GOALS)[number]['icon'];
