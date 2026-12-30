import type { Vec2 } from '../../core/math';

/** How high things stand. Walls carry a roof. */
const HEIGHTS = { wall: 4.4, thing: 1.5, tree: 4.5, rock: 1.2, hero: 1.9 } as const;
/** Something that could hide the campfire on the title screen, or stand nicely behind it. */
export interface Screen extends Vec2 {
  what: keyof typeof HEIGHTS;
}
export interface TitleView {
  yaw: number;
  tilt: number;
}

/** From here the river runs behind the fire, and nothing that grows on the island is in the way. */
const FAVORITE = 2.7;
const TURNS = [0, 0.3, -0.3, 0.6, -0.6, 0.9, -0.9, 1.3, -1.3, 1.8, -1.8, 2.4, -2.4, 3.1];
/** Low like someone who sits there, and higher when there is a house on every side. */
const TILTS = [0.33, 0.5, 0.7];
/** Half of what the picture shows around the fire, and room for the camera to sway and for wide things. */
const HALF = 3.4;
const ROOM = 1.4;
export const TITLE_FAR = 30;

/** Half the angle that the lens shows up and down, and to each side with some room. */
const LENS = { up: 0.22, side: 0.15 };
/** What a tree in the picture costs, so the camera does not look at a whole forest. */
const PER_TREE = 0.035;
/** What it is worth to have the player's own walls behind the fire. */
const HOME = 2.5;

/** The same place seen from the camera: how far in front of the fire, and how far to the side. */
function seen(thing: Vec2, at: Vec2, yaw: number) {
  const [dx, dz] = [thing.x - at.x, thing.z - at.z];
  return {
    toward: dx * Math.sin(yaw) + dz * Math.cos(yaw),
    aside: Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)),
  };
}

function costOf(things: readonly Screen[], at: Vec2, { yaw, tilt }: TitleView): number {
  const flat = TITLE_FAR * Math.cos(tilt);
  // The land ends at the top of the picture.
  const reach = (TITLE_FAR * Math.sin(tilt)) / Math.tan(tilt - LENS.up) - flat;
  let hidden = 0;
  let trees = 0;
  let isHomely = false;
  for (const { x, z, what } of things) {
    const { toward, aside } = seen({ x, z }, at, yaw);
    if (toward < 0.5) {
      if (-toward > reach || aside > (flat - toward) * LENS.side) continue;
      if (what === 'tree') trees++;
      if (what === 'wall' && toward > -12 && toward < -3 && aside < HALF) isHomely = true;
      continue;
    }
    if (toward > flat + 2) continue;
    // The hero is slim, but may not stand right in front of the fire.
    const room = what === 'hero' ? 1.2 : HALF * Math.max(0, 1 - toward / flat) + ROOM;
    if (aside < room) hidden += Math.max(0, HEIGHTS[what] - toward * Math.tan(tilt));
  }
  return hidden + trees * PER_TREE - (isHomely ? HOME : 0);
}

/** Where the camera of the title screen stands, so that what the player built does not hide the fire. */
export function titleView(at: Vec2, things: readonly Screen[]): TitleView {
  let best: TitleView = { yaw: FAVORITE, tilt: TILTS[0]! };
  let lowest = Infinity;
  for (const tilt of TILTS)
    for (const turn of TURNS) {
      const view = { yaw: FAVORITE + turn, tilt };
      const cost = costOf(things, at, view) + Math.abs(turn) * 0.3 + (tilt - TILTS[0]!) * 4;
      if (cost >= lowest) continue;
      lowest = cost;
      best = view;
    }
  return best;
}
