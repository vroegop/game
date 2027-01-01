import type { QuarryId } from '../../core/data';
import type { Prey } from '../../core/home/prey';
import { angleDelta, clamp, distance, lerp } from '../../core/math';
import type { Body } from '../../core/sim/body';
import type { HerdMesh } from '../engine/animals';
import { frame } from '../engine/frame';
import { isHidden, sight } from '../engine/sight';
import type { Stage } from '../engine/stage';

/** Paces between the hero and animals that are drawn, from close by and from high above. */
const DRAWN = 48;
const DRAWN_ABOVE = 90;
/** From here on shadows are too small to see. */
const NO_SHADOWS = 0.5;

export const drawnFrom = (stage: Stage) =>
  stage.overview ? DRAWN_ABOVE : stage.eyes > 0 ? DRAWN_ON_HUNT : DRAWN;

/** On a hunt there is more in the picture. */
export const DRAWN_ON_HUNT = 64;
/** So close to a hunter an animal shows every corner. */
const SHARP = 9;
/** Where an arrow meets each of them, and how high the signs above them hang. */
export const TALL: Record<QuarryId, { chest: number; above: number }> = {
  deer: { chest: 1.12, above: 2.5 },
  stag: { chest: 1.12, above: 2.5 },
  cow: { chest: 1.1, above: 2.35 },
  sheep: { chest: 0.72, above: 1.75 },
  hen: { chest: 0.34, above: 1.05 },
};
/** Right in front of a hunter nobody has corners. */
export function sharpen(stage: Stage, shape: HerdMesh, i: number, { body, stands }: Prey): void {
  const away = distance(body.position, stage.game.home.hero.position);
  shape.sharpen(i, stage.eyes > 0.5 && stands && away < SHARP);
}
/** How far over to its side one lies that an arrow hit, from 0 to 1. It falls fast, and bounces a little. */
export function tipped({ fallen }: Prey): number {
  if (fallen === null) return 0;
  const k = Math.min(1, fallen / TIPS);
  return k * k * (1 - 0.14 * Math.sin(clamp((fallen - TIPS) / 0.22, 0, 1) * Math.PI));
}
const TIPS = 0.34;

/** Puts an animal where its body is, between two steps. */
export function follow(shape: HerdMesh, i: number, { position, previous, yaw }: Body, isThere = true): void {
  const root = shape.root(i);
  root.position.x = lerp(previous.x, position.x, frame.alpha);
  root.position.z = lerp(previous.z, position.z, frame.alpha);
  root.rotation.y = previous.yaw + angleDelta(previous.yaw, yaw) * frame.alpha;
  // Bones without any size leave nothing to draw.
  root.visible = isThere && !isHidden(position);
  root.children[0]!.scale.setScalar(root.visible ? 1 : 0);
}

/** Keeps the bounds of a mesh around everybody in it, and only draws it when somebody is in the picture. */
export function enclose(stage: Stage, shape: HerdMesh, bodies: readonly Body[], near: boolean): void {
  const { mesh } = shape;
  let [x, z, reach] = [0, 0, 0];
  for (const { position } of bodies) {
    x += position.x / bodies.length;
    z += position.z / bodies.length;
  }
  for (const { position } of bodies) reach = Math.max(reach, distance(position, { x, z }));
  const sphere = mesh.boundingSphere!;
  sphere.center.set(x, stage.heightAt(x, z) + 1, z);
  sphere.radius = reach + 3;
  mesh.visible = near && bodies.length > 0 && stage.sees({ x, y: 1, z }, reach + 5);
  shape.isFar = stage.overview > NO_SHADOWS;
  mesh.castShadow = stage.overview < NO_SHADOWS && !sight.light;
}
