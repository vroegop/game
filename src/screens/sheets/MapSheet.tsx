import { type CSSProperties, useEffect, useRef } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import {
  ISLET_IDS,
  isletInfo,
  LANDMARK_IDS,
  LANDMARKS,
  questInfo,
  REGION_IDS,
  REGIONS,
} from '../../core/data';
import type { Explorer } from '../../core/home/explore';
import { placeOf } from '../../core/home/guide';
import { PLAYER } from '../../core/home/home';
import { CAMP } from '../../core/home/island';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import type { Vec2 } from '../../core/math';
import { chartView, type ChartView, drawChart, drawFog, headingOnChart, onChart } from '../../render/chart';
import { calm } from '../../render/engine/frame';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** Sharp enough on a phone, and quick to draw. */
const PIXELS = 1080;
/** Fog is soft, so it needs fewer. */
const FOG_PIXELS = 540;
/** The fog waits until the map is up, and then clears. */
const FOG_WAIT = 320;
const FOG_CLEARS = 1100;
/** How clear every square of a map was when the player last looked at it. */
const looked = new WeakMap<Explorer, Float32Array>();

/** The world as far as the player has seen it. */
export function MapSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { found, regions } = useLive((g) => g.home.explorer);
  const world = useLive((g) => `${g.home.plants.version} ${g.home.pieces.version} ${g.home.dock.open}`);
  useEffect(() => {
    if (canvas.current) drawChart(canvas.current, home);
  }, [home, world]);
  const view = chartView(home);
  const fog = useFog(home.explorer, view);

  const at = (p: Vec2): CSSProperties => {
    const { left, top } = onChart(p, view);
    return { left: `${left * 100}%`, top: `${top * 100}%` };
  };
  const { repairs } = home;
  const { hero, helpers, guide, pieces, raft, plants } = home;
  const bed = pieces.bedOf(PLAYER);
  const { pinned } = player.quests;
  const target = guide.landmark();
  // The next landmark already has a sign of its own.
  const goal = target && target.type !== 'place' ? placeOf(target) : null;
  return (
    <Sheet title={raft.built ? 'The sea around you' : 'Homestead Isle'} leaving={leaving} onClose={onClose}>
      <div className={`map ${raft.built ? 'map--wide' : ''}`}>
        <canvas ref={canvas} width={PIXELS} height={PIXELS} aria-label="Map of the island" role="img" />
        <canvas ref={fog} className="map__fog" width={FOG_PIXELS} height={FOG_PIXELS} aria-hidden />
        {REGION_IDS.filter((id) => regions.includes(id)).map((id) => {
          const [x, z] = REGIONS[id].label;
          return (
            <span key={id} className="map__region" style={at({ x, z })}>
              {REGIONS[id].name}
            </span>
          );
        })}
        {raft.built &&
          ISLET_IDS.map((id) => {
            const { name, at: middle, radius } = isletInfo(id);
            const [x, z] = middle;
            const isKnown = plants.islets[id].known;
            // A name stands above its islet: up on the map is -x and -z.
            const above = radius * 0.95;
            return isKnown ? (
              <span key={id} className="map__region" style={at({ x: x - above, z: z - above })}>
                {name}
              </span>
            ) : (
              <span key={id} className="map__sign map__sign--unknown" style={at({ x, z })}>
                <b>?</b>
              </span>
            );
          })}
        {raft.built && !raft.aboard && (
          <span className="map__sign" style={at(raft.body.position)}>
            <Picture id="raft" label="Your raft" />
          </span>
        )}
        {LANDMARK_IDS.map((id) => {
          const isFound = found.includes(id);
          const next = target?.type === 'place' && target.id === id;
          return (
            <span
              key={id}
              className={`map__sign ${isFound ? '' : 'map__sign--unknown'} ${isFound && !repairs.isDone(id) ? 'map__sign--ruin' : ''} ${next ? 'map__sign--goal' : ''}`}
              style={at(LANDMARK_SPOTS[id])}
            >
              {isFound ? <Picture id={id} label={LANDMARKS[id].name} /> : <b>?</b>}
              {isFound && !repairs.isDone(id) && (
                <i className="map__broken">
                  <Picture id="hammer" label="To be repaired" />
                </i>
              )}
            </span>
          );
        })}
        <span className="map__sign" style={at(bed ?? CAMP)}>
          <Picture id={bed ? 'house' : 'bed'} label={bed ? 'Your house' : 'Your camp'} />
        </span>
        {helpers.map((helper) => (
          <i key={helper.name} className="map__helper" style={at(helper.body.position)} title={helper.name} />
        ))}
        {goal && (
          <span className="map__sign map__sign--goal" style={at(goal)}>
            <Picture id={questInfo(pinned).icon} label="Your quest" />
          </span>
        )}
        <span
          className="map__hero"
          style={{ ...at(hero.position), rotate: `${headingOnChart(hero.heading)}rad` }}
        >
          <Icon name="here" />
        </span>
      </div>
      <p className="note map__note">
        {found.length < LANDMARK_IDS.length
          ? `${found.length} of ${LANDMARK_IDS.length} landmarks found. Walk to see more.`
          : repairs.done < LANDMARK_IDS.length
            ? `${repairs.done} of ${LANDMARK_IDS.length} landmarks repaired. A hammer marks a ruin.`
            : 'You brought every landmark back to life.'}
      </p>
    </Sheet>
  );
}

/** Fog that clears before the player's eyes from what was explored since the last look. */
function useFog(explorer: Explorer, view: ChartView) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const version = useLive((g) => g.home.explorer.version);
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const before = looked.get(explorer) ?? new Float32Array(explorer.seen.length);
    const now = before.slice();
    looked.set(explorer, now);
    const start = performance.now() + FOG_WAIT;
    let frame = 0;
    const draw = (time: number) => {
      const k = calm ? 1 : Math.max(0, Math.min(1, (time - start) / FOG_CLEARS));
      for (let i = 0; i < now.length; i++) now[i] = before[i]! + (explorer.seen[i]! - before[i]!) * k;
      drawFog(element, now, view);
      if (k < 1) frame = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [explorer, version, view]);
  return canvas;
}
