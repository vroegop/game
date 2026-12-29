import { useFrame, useThree } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { MathUtils, type PerspectiveCamera, Vector3 } from 'three';
import { clamp, damp } from '../core/math';

export interface CameraPose {
  target: [x: number, y: number, z: number];
  /** Radians. Pitch 0 looks along the ground. */
  yaw: number;
  pitch: number;
  /** World units that must fit on screen. The camera moves back until both do. */
  width: number;
  height: number;
}

const FOV = 32;
const ORBIT_LIMIT = 0.45;

/** What the player adds to the pose by dragging. Shared with the gesture handler, outside React. */
export const orbit = { yaw: 0, dragging: false };

/**
 * Frames a pose on any screen shape. A narrow field of view gives the toy diorama look.
 * Pose changes glide, so moving between screens in one world feels like one place.
 */
export function CameraRig({ pose }: { pose: CameraPose }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const now = useRef<{ target: Vector3; yaw: number; pitch: number; distance: number } | null>(null);

  const vertical = MathUtils.degToRad(FOV);
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * (size.width / size.height));
  const distance = Math.max(
    pose.height / (2 * Math.tan(vertical / 2)),
    pose.width / (2 * Math.tan(horizontal / 2)),
  );

  useLayoutEffect(() => {
    camera.fov = FOV;
    camera.near = 1;
    camera.far = 120;
    camera.updateProjectionMatrix();
  }, [camera]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    now.current ??= {
      target: new Vector3(...pose.target),
      yaw: pose.yaw,
      pitch: pose.pitch,
      distance: distance * 1.25,
    };
    const c = now.current;
    const speed = 3.2;
    c.target.set(
      damp(c.target.x, pose.target[0], speed, dt),
      damp(c.target.y, pose.target[1], speed, dt),
      damp(c.target.z, pose.target[2], speed, dt),
    );
    if (!orbit.dragging) orbit.yaw = damp(orbit.yaw, 0, 2.5, dt);
    orbit.yaw = clamp(orbit.yaw, -ORBIT_LIMIT, ORBIT_LIMIT);
    c.yaw = damp(c.yaw, pose.yaw + orbit.yaw, orbit.dragging ? 14 : speed, dt);
    c.pitch = damp(c.pitch, pose.pitch, speed, dt);
    c.distance = damp(c.distance, distance, speed, dt);

    const yaw = c.yaw + Math.sin(clock.elapsedTime * 0.25) * 0.025;
    const flat = Math.cos(c.pitch) * c.distance;
    camera.position.set(
      c.target.x + Math.sin(yaw) * flat,
      c.target.y + Math.sin(c.pitch) * c.distance,
      c.target.z + Math.cos(yaw) * flat,
    );
    camera.lookAt(c.target);
  }, -1);

  return null;
}
