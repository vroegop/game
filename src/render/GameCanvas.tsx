import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { NeutralToneMapping, PCFShadowMap } from 'three';
import { debugEnabled, debugInfo } from '../app/debug';
import { screenDefs } from '../app/screens';
import { useGame } from '../app/store';
import { AdaptiveQuality } from '../core/quality';
import type { Quality } from '../core/save/schema';
import { WorldRunner } from './WorldRunner';
import { sight } from './engine/sight';

/** Above 2, phones spend a lot of fill rate on a difference nobody sees. */
const MAX_PIXEL_RATIO = 2;

export function GameCanvas() {
  const screen = useGame((s) => s.screen.current);
  const quality = useGame((s) => s.settings.quality);
  const id = screenDefs[screen].world;
  // A new trip is a new world, also when the last one was the Wildlands too.
  const key = `${id}-${useGame((s) => s.trips)}`;
  // Canvas applies its dpr on every render, so the live value has to be the prop itself.
  const [pixelRatio, setPixelRatio] = useState(() => Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  return (
    <Canvas
      className="game-canvas"
      shadows={quality === 'low' ? false : { type: PCFShadowMap }}
      dpr={pixelRatio}
      gl={{ antialias: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
    >
      <Suspense fallback={null}>
        <WorldRunner key={key} id={id} />
        <ReadySignal key={`${key}-ready`} />
      </Suspense>
      <Resolution quality={quality} onChange={setPixelRatio} />
      <Probe />
    </Canvas>
  );
}

/** Mounts when all assets of a world have loaded, then waits for the first frames to compile shaders. */
function ReadySignal() {
  const dispatch = useGame((s) => s.dispatchScreen);
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 3) dispatch({ type: 'ready' });
  });
  return null;
}

function Resolution({ quality, onChange }: { quality: Quality; onChange: (ratio: number) => void }) {
  const max = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  const adaptive = useMemo(() => new AdaptiveQuality({ min: Math.min(1, max), max }), [max]);
  useEffect(() => {
    onChange(quality === 'auto' ? adaptive.value : quality === 'high' ? max : adaptive.min);
    sight.light = quality === 'auto' ? adaptive.light : quality === 'low';
  }, [quality, adaptive, max, onChange]);
  useFrame((_, delta) => {
    if (quality !== 'auto') return;
    if (!adaptive.sample(delta)) return;
    onChange(adaptive.value);
    sight.light = adaptive.light;
  });
  return null;
}

/** Measures how smoothly the game runs, for ?debug and for the feedback of players. */
function Probe() {
  const window_ = useRef({ frames: 0, time: 0, worst: 0 });
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (debugEnabled) Object.assign(window, { __scene: scene });
  }, [scene]);
  useFrame(({ gl }, delta) => {
    const w = window_.current;
    w.frames += 1;
    w.time += delta;
    w.worst = Math.max(w.worst, delta);
    if (w.time < 0.5) return;
    debugInfo.fps = Math.round(w.frames / w.time);
    debugInfo.worstMs = Math.round(w.worst * 1000);
    debugInfo.drawCalls = gl.info.render.calls;
    debugInfo.triangles = gl.info.render.triangles;
    debugInfo.pixelRatio = gl.getPixelRatio();
    debugInfo.light = sight.light;
    window_.current = { frames: 0, time: 0, worst: 0 };
  });
  return null;
}
