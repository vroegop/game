import { useFrame, useThree } from '@react-three/fiber';
import { use, useLayoutEffect, useMemo, useRef } from 'react';
import type { PerspectiveCamera } from 'three';
import { live } from '../app/live';
import type { WorldId } from '../app/screens';
import { useGame } from '../app/store';
import { FixedStep } from '../core/loop';
import { frame, shaderTime } from './engine/frame';
import { loadModels } from './engine/models';
import { worlds, type World } from './worlds';

/** Longer frames than this are a hiccup: the game waits instead of jumping. */
const LONGEST_FRAME = 0.1;

/** Opens a world, and runs the one loop of the game: controls, simulation, views, interface. */
export function WorldRunner({ id }: { id: WorldId }) {
  const models = use(loadModels());
  const game = useGame((s) => s.game);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const steps = useMemo(() => new FixedStep(), []);
  const world = useRef<World | null>(null);

  useLayoutEffect(() => {
    const opened = worlds[id]({ gl, scene, camera, models, game });
    world.current = opened;
    return () => {
      world.current = null;
      for (const view of opened.views) view.dispose?.();
      opened.stage.dispose();
    };
  }, [id, gl, scene, camera, models, game]);

  useFrame(({ gl }, delta) => {
    const open = world.current;
    if (!open) return;
    const real = Math.min(delta, LONGEST_FRAME);
    open.steer();
    frame.delta = real * game.timeScale(real);
    frame.time += frame.delta;
    shaderTime.value = frame.time;
    frame.alpha = steps.advance(frame.delta, (dt) => game.step(dt));
    open.stage.animate();
    for (const view of open.views) view.update?.();
    open.stage.finish(gl.domElement.height);
    live.flush();
  });
  return null;
}
