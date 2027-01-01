import type { FireId } from '../core/data';
import type { SoundCue } from '../platform/audio';

/** Where the camera is. `yaw` is added to how it always looks at home, and `out` is how far it shows the view from above. */
export interface Pose {
  /** Paces from the place that the shot is about. */
  x: number;
  z: number;
  yaw: number;
  tilt: number;
  far: number;
  up: number;
  fov: number;
  out: number;
}
/** Something in the world that a shot looks at. */
export type PlaceId = 'greatfire' | 'lighthouse' | 'camp' | 'hero' | FireId;
export interface Shot {
  at: PlaceId;
  seconds: number;
  /** One short line. A shot without one keeps the last. */
  text?: string;
  /** The camera glides from one to the other. Without a start it goes on from where it is. */
  from?: Pose;
  to: Pose;
  /** The part of the day while it lasts. Without it, it is the real one. */
  hour?: readonly [from: number, to: number];
  /** Lights in the distance, for what waits there. */
  lights?: boolean;
  sound?: SoundCue;
}

const FOV = 25;
/** What a player sees before the first step, and on the second morning. Each is told once, and a tap ends it. */
export const SCENES = {
  opening: [
    {
      at: 'greatfire',
      seconds: 4.6,
      text: 'The Great Fire went out, and everyone left.',
      from: { x: 0, z: 0, yaw: -2.5, tilt: 0.42, far: 30, up: 1, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: -2.2, tilt: 0.36, far: 24, up: 1.2, fov: FOV, out: 0 },
      hour: [0.8, 0.8],
      sound: 'lullaby',
    },
    {
      at: 'lighthouse',
      seconds: 3.2,
      from: { x: 0, z: 0, yaw: 0.35, tilt: 0.35, far: 48, up: 5.6, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: 0.1, tilt: 0.32, far: 43, up: 6, fov: FOV, out: 0 },
      hour: [0.79, 0.77],
    },
    {
      at: 'camp',
      seconds: 4.4,
      text: 'You kept one ember.',
      from: { x: 0, z: 0, yaw: 0.3, tilt: 0.5, far: 15, up: 0.8, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: 0, tilt: 0.66, far: 30, up: 0.6, fov: FOV, out: 0 },
      hour: [0.76, 0.61],
      sound: 'fire',
    },
  ],
  morning: [
    {
      at: 'hero',
      seconds: 3.4,
      text: 'A whole isle to bring back to life.',
      to: { x: 0, z: 0, yaw: 0, tilt: 1.05, far: 110, up: 0, fov: 42, out: 1 },
      lights: true,
      sound: 'morning',
    },
    {
      at: 'hero',
      seconds: 3.4,
      text: 'And somebody is still out there.',
      to: { x: 4, z: -20, yaw: 0, tilt: 0.98, far: 112, up: 0, fov: 42, out: 1 },
      lights: true,
    },
  ],
  /** The last of the four Great Fires burns. */
  fourfires: [
    {
      at: 'home',
      seconds: 3.6,
      text: 'You kept one ember.',
      from: { x: 0, z: 0, yaw: 0.5, tilt: 0.4, far: 40, up: 2.6, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: 0.25, tilt: 0.36, far: 34, up: 2.8, fov: FOV, out: 0 },
      hour: [0.84, 0.84],
      sound: 'lullaby',
    },
    {
      at: 'golden',
      seconds: 3,
      text: 'It was enough for the Golden Coast,',
      from: { x: 0, z: 0, yaw: -0.3, tilt: 0.42, far: 42, up: 2.6, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: -0.1, tilt: 0.38, far: 36, up: 2.8, fov: FOV, out: 0 },
      hour: [0.84, 0.84],
    },
    {
      at: 'blossom',
      seconds: 3,
      text: 'for Blossom Isle,',
      from: { x: 0, z: 0, yaw: 0.3, tilt: 0.42, far: 42, up: 2.8, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: 0.1, tilt: 0.38, far: 36, up: 3, fov: FOV, out: 0 },
      hour: [0.84, 0.84],
    },
    {
      at: 'frost',
      seconds: 3.4,
      text: 'and for cold Frostfell.',
      from: { x: 0, z: 0, yaw: -0.35, tilt: 0.42, far: 42, up: 2.4, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: -0.15, tilt: 0.37, far: 36, up: 2.6, fov: FOV, out: 0 },
      hour: [0.84, 0.84],
    },
    {
      at: 'hero',
      seconds: 4.4,
      text: 'On a clear night the four fires see each other again.',
      from: { x: 0, z: 0, yaw: 0, tilt: 0.5, far: 46, up: 2, fov: FOV, out: 0 },
      to: { x: 0, z: 0, yaw: 0, tilt: 1.02, far: 112, up: 0, fov: 42, out: 1 },
      hour: [0.84, 0.9],
      sound: 'fanfare',
    },
  ],
} as const satisfies Record<string, readonly Shot[]>;
export type SceneId = keyof typeof SCENES;
/** A shot ends in the dark for this long when the next one jumps to another place. */
export const FADE_SECONDS = 0.45;
