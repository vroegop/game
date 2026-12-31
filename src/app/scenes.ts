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
export type PlaceId = 'greatfire' | 'lighthouse' | 'camp' | 'hero';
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
} as const satisfies Record<string, readonly Shot[]>;
export type SceneId = keyof typeof SCENES;
/** A shot ends in the dark for this long when the next one jumps to another place. */
export const FADE_SECONDS = 0.45;
