import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Plane, Raycaster, Vector2, Vector3 } from 'three';
import { campLayout } from '../app/campLayout';
import { debugEnabled, debugInfo } from '../app/debug';
import { useGame } from '../app/store';
import type { Gesture } from '../core/input/gestures';
import { FixedStep } from '../core/loop';
import { Rng } from '../core/rng';
import { useGestures } from '../platform/useGestures';
import { spawnFloater } from '../ui/floaterBus';
import { useKit } from './assets';
import { CameraRig, orbit, type CameraPose } from './CameraRig';
import { Campfire } from './Campfire';
import { Hero } from './Hero';
import { palette } from './palette';
import { Particles, type ParticlesHandle } from './Particles';
import { Props, type Placement } from './Props';
import { Sky } from './Sky';
import { TapMarker } from './TapMarker';
import { glowTexture, starTexture } from './textures';

/** Render time between two simulation steps, for smooth motion on any refresh rate. */
export interface FrameClock {
  previous: { x: number; z: number; heading: number };
  alpha: number;
}

const POSES: Record<'title' | 'camp', CameraPose> = {
  title: { target: [0, 2.7, 0], yaw: -0.18, pitch: 0.2, width: 6.4, height: 11 },
  camp: { target: [0.1, 0.75, -0.3], yaw: 0, pitch: 0.46, width: 7.5, height: 9 },
};

const GROUND_Y = 0;
const ISLAND: Placement[] = [{ x: 0, y: GROUND_Y - 4, z: 0 }];
const PINES: Placement[] = [
  { x: -3.9, z: -4.4, turn: 0.4, scale: 0.86 },
  { x: -5, z: -2.2, turn: 2, scale: 0.6 },
  { x: 4.8, z: -4.7, turn: 1.2, scale: 0.8 },
];
const PINES_GREEN: Placement[] = [
  { x: -1.7, z: -5.1, turn: 1, scale: 0.72 },
  { x: 5.1, z: -1.4, turn: 3, scale: 0.55 },
];
const AUTUMN: Placement[] = [{ x: -3.2, z: -2.4, turn: 0.8, scale: 0.72 }];
const TENT: Placement[] = [{ ...campLayout.tent, turn: -0.5, scale: 1.05 }];
const ROCKS_LARGE: Placement[] = [
  { x: 0.7, z: -4.6, turn: 0.4, scale: 1.05 },
  { x: -5.1, z: 1.2, turn: 2.4, scale: 0.8 },
];
const ROCKS_SMALL: Placement[] = [
  { x: 3.6, z: 1.7, turn: 0.4, scale: 0.55 },
  { x: -3.3, z: 2.9, turn: 1.9, scale: 0.45 },
];

/** Small islands far behind, for depth. */
const FAR_ISLANDS: Placement[] = [
  { x: -11, y: -5.5, z: -22, turn: 0.6, scale: 0.5 },
  { x: 9.5, y: -1.5, z: -26, turn: 1.1, scale: 0.42 },
];
const FAR_PINES: Placement[] = [
  { x: -10.2, y: -3.55, z: -22, turn: 0, scale: 0.55 },
  { x: -12.2, y: -3.55, z: -21.6, turn: 1, scale: 0.4 },
  { x: 9.2, y: 0.15, z: -26, turn: 0.4, scale: 0.5 },
  { x: 10.6, y: 0.15, z: -25.4, turn: 2.2, scale: 0.36 },
];

function scatter(seed: number, count: number, minScale: number, maxScale: number): Placement[] {
  const rng = new Rng(seed);
  const placements: Placement[] = [];
  while (placements.length < count) {
    const x = rng.range(-5.6, 5.6);
    const z = rng.range(-5.4, 5.6);
    const clear =
      Math.hypot(x, z) > 2.4 &&
      Math.hypot(x - campLayout.tent.x, z - campLayout.tent.z) > 2 &&
      placements.every((p) => Math.hypot(p.x - x, p.z - z) > 0.5);
    if (clear) placements.push({ x, z, turn: rng.range(0, 6.28), scale: rng.range(minScale, maxScale) });
  }
  return placements;
}

export function CampWorld() {
  const sim = useGame((s) => s.sim);
  const screen = useGame((s) => s.screen.current);
  const kit = useKit('camp');
  const glow = useMemo(() => glowTexture(), []);
  const star = useMemo(() => starTexture(), []);
  const grass = useMemo(() => scatter(11, 34, 0.55, 1), []);
  const bushes = useMemo(() => scatter(5, 9, 2.6, 4.6), []);

  const clock = useRef<FrameClock>({
    previous: { ...sim.state.position, heading: sim.state.heading },
    alpha: 1,
  });
  const loop = useMemo(() => new FixedStep(60), []);
  useFrame((_, delta) => {
    clock.current.alpha = loop.advance(delta, (dt) => {
      Object.assign(clock.current.previous, sim.state.position, { heading: sim.state.heading });
      sim.step(dt);
    });
  }, -2);

  useCampInput(screen === 'camp');
  const particles = useCampEffects();

  return (
    <>
      <CameraRig pose={POSES[screen]} />
      <Sky star={star} />
      <fog attach="fog" args={[palette.fog, 22, 62]} />
      <hemisphereLight args={['#a9a4ff', '#9a5a5f', 2.3]} />
      <directionalLight
        position={[4.5, 6.5, 9]}
        color={palette.key}
        intensity={2.3}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.03}
        shadow-radius={5}
        shadow-camera-left={-7.5}
        shadow-camera-right={7.5}
        shadow-camera-top={8}
        shadow-camera-bottom={-7}
        shadow-camera-near={1}
        shadow-camera-far={26}
      />
      <directionalLight position={[-6, 5, -8]} color={palette.moon} intensity={1.6} />

      <Props parts={kit.island} placements={ISLAND} castShadow={false} />
      <Props parts={kit.pine} placements={PINES} />
      <Props parts={kit.pineGreen} placements={PINES_GREEN} />
      <Props parts={kit.treeAutumn} placements={AUTUMN} />
      <Props parts={kit.tent} placements={TENT} />
      <Props parts={kit.rockLarge} placements={ROCKS_LARGE} />
      <Props parts={kit.rockSmall} placements={ROCKS_SMALL} />
      <Props parts={kit.bush} placements={bushes} />
      <Props parts={kit.grass} placements={grass} castShadow={false} />
      <Props parts={kit.island} placements={FAR_ISLANDS} castShadow={false} receiveShadow={false} />
      <Props parts={kit.pine} placements={FAR_PINES} castShadow={false} receiveShadow={false} />

      <Campfire kit={kit} glow={glow} x={campLayout.fire.x} z={campLayout.fire.z} />
      <Hero sim={sim} clock={clock} kit={kit} />
      <TapMarker sim={sim} />
      <Particles ref={particles} map={star} />
      <HeroProbe />
    </>
  );
}

/** Taps become commands to the simulation; drags turn the camera. */
function useCampInput(enabled: boolean): void {
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);
  const sim = useGame((s) => s.sim);
  const tools = useMemo(
    () => ({
      ray: new Raycaster(),
      ground: new Plane(new Vector3(0, 1, 0), -GROUND_Y),
      ndc: new Vector2(),
      hit: new Vector3(),
      base: new Vector3(),
      top: new Vector3(),
    }),
    [],
  );

  useGestures(canvas, enabled, (gesture: Gesture) => {
    if (gesture.type === 'dragStart') orbit.dragging = true;
    if (gesture.type === 'dragEnd') orbit.dragging = false;
    if (gesture.type === 'drag') orbit.yaw -= gesture.dx * 0.004;
    if (gesture.type !== 'tap') return;

    const { ray, ground, ndc, hit, base, top } = tools;
    const rect = canvas.getBoundingClientRect();
    ndc.set(((gesture.x - rect.left) / rect.width) * 2 - 1, 1 - ((gesture.y - rect.top) / rect.height) * 2);
    ray.setFromCamera(ndc, camera);
    // A generous capsule around the hero. Exact mesh hits would be slow and hard to land with a thumb.
    const { x, z } = sim.state.position;
    base.set(x, 0.3, z);
    top.set(x, 2.1, z);
    if (ray.ray.distanceSqToSegment(base, top) < 0.85 ** 2) sim.tapHero();
    else if (ray.ray.intersectPlane(ground, hit)) sim.walkTo(hit);
  });
}

function useCampEffects() {
  const particles = useRef<ParticlesHandle>(null);
  const sim = useGame((s) => s.sim);
  const camera = useThree((s) => s.camera);
  const canvas = useThree((s) => s.gl.domElement);

  useEffect(() => {
    const point = new Vector3();
    const { events, state } = sim;
    const off = [
      events.on('sparks', ({ gained, combo }) => {
        const { x, z } = state.position;
        particles.current?.burst({
          x,
          y: 1.3,
          z,
          count: 7 + Math.min(combo, 10),
          color: palette.spark,
          speed: 2.6,
          lift: 2.4,
          size: 0.34,
        });
        point.set(x, 2.5, z).project(camera);
        const rect = canvas.getBoundingClientRect();
        spawnFloater({
          x: rect.left + ((point.x + 1) / 2) * rect.width,
          y: rect.top + ((1 - point.y) / 2) * rect.height,
          text: `+${gained}`,
          big: combo % 5 === 0,
        });
      }),
      events.on('impact', ({ emote, at }) => {
        if (emote === 'cast') {
          particles.current?.burst({
            x: at.x,
            y: 2.5,
            z: at.z,
            count: 26,
            color: palette.magic,
            speed: 3,
            lift: 2,
            size: 0.36,
            life: 1.1,
            gravity: 2.5,
          });
        } else {
          particles.current?.burst({
            x: at.x,
            y: emote === 'jump' ? 0.1 : 2.3,
            z: at.z,
            count: 12,
            color: palette.spark,
            speed: 2.2,
            lift: emote === 'jump' ? 0.6 : 1.6,
            size: 0.26,
          });
        }
      }),
    ];
    return () => off.forEach((f) => f());
  }, [sim, camera, canvas]);
  return particles;
}

/** Publishes the hero's screen position for end-to-end tests. Idle unless ?debug is set. */
function HeroProbe() {
  const sim = useGame((s) => s.sim);
  useFrame(({ camera, size }) => {
    if (!debugEnabled) return;
    const p = new Vector3(sim.state.position.x, 1.2, sim.state.position.z).project(camera);
    debugInfo.hero = { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height };
  });
  return null;
}
