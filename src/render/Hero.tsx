import { createPortal, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { type Group, Mesh } from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CampSim } from '../core/camp/camp';
import { damp, lerp, lerpAngle } from '../core/math';
import { Animator } from './animator';
import { useCharacterModel, useRigClips, type Kit } from './assets';
import type { FrameClock } from './CampWorld';
import { Props } from './Props';

interface HeroProps {
  sim: CampSim;
  clock: RefObject<FrameClock>;
  kit: Kit<'camp'>;
}

/** Shows the simulated hero. It only reads the simulation and never changes it. */
export function Hero({ sim, clock, kit }: HeroProps) {
  const source = useCharacterModel('mage');
  const clips = useRigClips('medium');
  const group = useRef<Group>(null);
  const squash = useRef({ value: 0, velocity: 0 });

  const model = useMemo(() => {
    const copy = clone(source);
    copy.traverse((node) => {
      if (!(node instanceof Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      // Skinned bounds follow the rest pose, so culling would drop the hero at the screen edge.
      node.frustumCulled = false;
    });
    return copy;
  }, [source]);
  const hand = useMemo(() => model.getObjectByName('handslotr'), [model]);
  const animator = useMemo(() => new Animator(model, clips), [model, clips]);
  const staff = useMemo(() => [{ x: 0, z: 0 }], []);

  useEffect(() => {
    const kick = (v: number) => () => void (squash.current.velocity = v);
    const off = [
      sim.events.on('emote', ({ emote }) => animator.once(emote)),
      sim.events.on('sparks', kick(-7)),
      sim.events.on('impact', ({ emote }) => {
        if (emote === 'jump') kick(-8)();
      }),
    ];
    return () => {
      off.forEach((f) => f());
      animator.dispose();
    };
  }, [sim, animator]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const { state } = sim;
    if (!state.emote) animator.loop(state.speed > 0 ? 'run' : 'idle');
    animator.update(dt);

    const g = group.current;
    if (!g) return;
    const { previous, alpha } = clock.current;
    g.position.x = lerp(previous.x, state.position.x, alpha);
    g.position.z = lerp(previous.z, state.position.z, alpha);
    g.rotation.y = lerpAngle(previous.heading, state.heading, alpha);

    // A damped spring: each tap kicks the body, which squashes and bounces back.
    const s = squash.current;
    s.velocity += (-260 * s.value - 16 * s.velocity) * Math.min(dt, 1 / 30);
    s.value = damp(s.value + s.velocity * Math.min(dt, 1 / 30), 0, 0.5, dt);
    g.scale.set(1 - s.value * 0.5, 1 + s.value, 1 - s.value * 0.5);
  });

  return (
    <group ref={group}>
      <primitive object={model} />
      {hand && createPortal(<Props parts={kit.staff} placements={staff} />, hand)}
    </group>
  );
}
