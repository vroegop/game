import { type Camera, type Frustum, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { distance, type Vec2 } from '../../core/math';

/** The middle of what throws a shadow is not higher than this. */
const HIGH = 5;
/** Things in front of the middle of the picture are closer to the camera, and need more room beside it. */
const CLOSER = 0.7;

/** The only part of the world that shows. */
export interface Spot extends Vec2 {
  /** How high its ground is. */
  y: number;
  r: number;
}

/**
 * What nobody can see is not drawn: people and things under a closed roof, and shadows that fall outside the picture.
 * On a slow phone, `spot` also leaves out everything around the room that the hero is in.
 */
export const sight = {
  /** Set while the phone is too slow for the whole picture. */
  light: false,
  /** Set once the rest of the world is dark. */
  spot: null as Spot | null,
  /** Whether a place is under a closed roof. The view with the roofs sets it. */
  underRoof: null as ((at: Vec2) => boolean) | null,
  /** Looks at what may show in the picture. Null when that is all that the camera sees. */
  lens: null as Camera | null,
  /** Looks at everything whose shadow may show. */
  shadows: null as Camera | null,
};
/** Whether somebody at a place cannot be seen, wherever the camera is. */
export const isHidden = (at: Vec2): boolean =>
  !!sight.underRoof?.(at) || (!!sight.spot && distance(at, sight.spot) > sight.spot.r);

const crop = new Matrix4();
const at = new Vector3();
const look = new Vector3();
const spotLens = new PerspectiveCamera();
const shadowLens = new PerspectiveCamera();
const lens = new Matrix4();

/** A part of the page, as wide and high as these parts of it, with its middle at x and y between -1 and 1. */
function cropped(to: PerspectiveCamera, from: Camera, x: number, y: number, wide: number, high: number) {
  crop.set(1 / wide, 0, 0, -x / wide, 0, 1 / high, 0, -y / high, 0, 0, 1, 0, 0, 0, 0, 1);
  to.projectionMatrix.multiplyMatrices(crop, from.projectionMatrix);
  to.matrixWorldInverse.copy(from.matrixWorldInverse);
  return to;
}

/** Call when the camera is in place. `sun` points from the ground to the light. */
export function updateSight(camera: PerspectiveCamera, sun: Vector3): void {
  const { spot } = sight;
  const { elements } = camera.projectionMatrix;
  const [flat, steep] = [elements[0], elements[5]];
  sight.lens = null;
  if (spot) {
    const far = at.set(spot.x, spot.y, spot.z).distanceTo(camera.position);
    at.project(camera);
    sight.lens = cropped(spotLens, camera, at.x, at.y, (spot.r * flat) / far, (spot.r * steep) / far);
  }
  // A shadow lies as far from the thing as the sun is low.
  camera.getWorldDirection(look);
  const far = camera.position.y / Math.max(0.1, -look.y);
  const long = (HIGH * Math.hypot(sun.x, sun.z)) / Math.max(0.2, sun.y);
  const room = long / (far * CLOSER);
  sight.shadows = cropped(shadowLens, sight.lens ?? camera, 0, 0, 1 + room * flat, 1 + room * steep);
}
/** What one of the two sees. */
export const frustumOf = (seen: Camera, into: Frustum): Frustum =>
  into.setFromProjectionMatrix(lens.multiplyMatrices(seen.projectionMatrix, seen.matrixWorldInverse));
