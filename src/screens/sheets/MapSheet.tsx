import { type CSSProperties, useEffect, useRef } from 'react';
import { useLive } from '../../app/live';
import { useGame } from '../../app/store';
import { LANDMARK_IDS, LANDMARKS, questInfo, REGION_IDS, REGIONS } from '../../core/data';
import { placeOf } from '../../core/home/guide';
import { PLAYER } from '../../core/home/home';
import { CAMP } from '../../core/home/island';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import type { Vec2 } from '../../core/math';
import { drawChart, headingOnChart, onChart } from '../../render/chart';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { Sheet } from '../../ui/Sheet';
import type { SheetProps } from './SheetLayer';

/** Sharp enough on a phone, and quick to draw. */
const PIXELS = 1080;

const at = (p: Vec2): CSSProperties => {
  const { left, top } = onChart(p);
  return { left: `${left * 100}%`, top: `${top * 100}%` };
};

/** The world as far as the player has seen it. */
export function MapSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { found, regions } = useLive((g) => g.home.explorer);
  useEffect(() => {
    if (canvas.current) drawChart(canvas.current, home);
  }, [home]);

  const { hero, helpers, guide, pieces } = home;
  const bed = pieces.bedOf(PLAYER);
  const { pinned } = player.quests;
  const target = guide.landmark();
  // The next landmark already has a sign of its own.
  const goal = target && target.type !== 'place' ? placeOf(target) : null;
  return (
    <Sheet title="Homestead Isle" leaving={leaving} onClose={onClose}>
      <div className="map">
        <canvas ref={canvas} width={PIXELS} height={PIXELS} aria-label="Map of the island" role="img" />
        {REGION_IDS.filter((id) => regions.includes(id)).map((id) => {
          const [x, z] = REGIONS[id].label;
          return (
            <span key={id} className="map__region" style={at({ x, z })}>
              {REGIONS[id].name}
            </span>
          );
        })}
        {LANDMARK_IDS.map((id) => {
          const isFound = found.includes(id);
          const next = target?.type === 'place' && target.id === id;
          return (
            <span
              key={id}
              className={`map__sign ${isFound ? '' : 'map__sign--unknown'} ${next ? 'map__sign--goal' : ''}`}
              style={at(LANDMARK_SPOTS[id])}
            >
              {isFound ? <Picture id={id} label={LANDMARKS[id].name} /> : <b>?</b>}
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
          ? `${found.length} of ${LANDMARK_IDS.length} landmarks found. The map fills in where you walk.`
          : 'You found every landmark on this island.'}
      </p>
    </Sheet>
  );
}
