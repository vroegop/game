import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useLive } from '../../app/live';
import { dungeonPicture, FIRE_PICTURES, landmarkPicture } from '../../app/names';
import { aboutSign, stillNeeded } from '../../app/signs';
import { useGame } from '../../app/store';
import {
  dungeonAt,
  dungeonInfo,
  ELDERS,
  isIslet,
  isleInfo,
  isletInfo,
  LANDMARK_IDS,
  LANDMARKS,
  livestockInfo,
  OUTER_IDS,
  questInfo,
  REGIONS,
  REPAIRS,
  VILLAGE,
  waystoneAt,
  WAYSTONES,
  type LandmarkId,
} from '../../core/data';
import type { Explorer } from '../../core/home/explore';
import type { GreatFires } from '../../core/home/greatFire';
import { placeOf } from '../../core/home/guide';
import { CAMP } from '../../core/home/island';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import { SQUARE } from '../../core/home/villageLayout';
import { distance, type Vec2 } from '../../core/math';
import {
  type ChartView,
  drawChart,
  drawFog,
  fogOver,
  headingOnChart,
  regionLabels,
  fromFrame,
  toFrame,
  wholeView,
} from '../../render/chart';
import { calm } from '../../render/engine/frame';
import { Button } from '../../ui/Button';
import { Cost } from '../../ui/Cost';
import { Difficulty } from '../../ui/Difficulty';
import { Icon } from '../../ui/Icon';
import { Picture } from '../../ui/Picture';
import { useClock } from '../../ui/hooks';
import { shortTime } from '../../ui/time';
import { Sheet } from '../../ui/Sheet';
import { useNextStep } from '../home/NextStep';
import { MapMover } from './mapMover';
import { MapPlace, QuickMovesPanel } from './QuickMoves';
import type { SheetProps } from './SheetLayer';

/** Sharp enough on a phone, and quick to draw. */
const PIXELS = 1320;
/** Fog is soft, so it needs fewer. */
const FOG_PIXELS = 800;
/** The fog waits until the map is up, and then clears. */
const FOG_WAIT = 320;
const FOG_CLEARS = 1100;
/** How clear every square of a map was when the player last looked at it. */
const looked = new WeakMap<Explorer, Float32Array>();

/** Signs of places beyond the map stay on its edge, in halves of the map from its middle. As in CSS. */
const EDGE = 0.91;

/** The name of a region moves down when the sign of the village would cover it. */
const besideVillage = (at: Vec2): Vec2 =>
  distance(at, SQUARE) < 30 ? { x: SQUARE.x + 30, z: SQUARE.z + 30 } : at;

/** A name that would lie under the sign of a Great Fire stands above it. */
const isUnderFire = (at: Vec2, fires: GreatFires) =>
  fires.list.some((fire) => fire.isFound && fire.id !== 'home' && distance(at, fire) < 24);

/** The world as far as the player has seen it: one map, that grows with what they explore. */
export function MapSheet({ leaving, onClose }: SheetProps) {
  const { home, player } = useGame((s) => s.game);
  const map = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const { explorer } = home;
  const { found } = explorer;
  const version = useLive((g) => g.home.explorer.version);
  /** Where the player may want to go quickly. */
  const [chosen, setChosen] = useState<string | null>(null);
  const places = useLive((g) => g.home.quickMoves.list);
  /** The sign that the player tapped, by the name that it has in the world. */
  const [asked, setAsked] = useState<{ key: string; sign: string } | null>(null);
  /** Every sign on the map is a button. `key` is the same as for a quick move, when there is one. */
  const placeAt = (key: string, sign: string) => ({
    chosen: asked ? asked.key === key : chosen === key,
    onChoose: () => {
      setAsked({ key, sign });
      setChosen(places.some((one) => one.key === key) ? key : null);
    },
  });
  const whole = useMemo(() => ({ version, view: wholeView(explorer) }), [explorer, version]).view;
  const labels = useMemo(() => ({ version, list: regionLabels(explorer) }), [explorer, version]).list;
  // It starts with the whole map, and looks closer around the place where the player opened it.
  const [mover] = useState(() => new MapMover(whole, { ...home.hero.position }));
  const [look, setLook] = useState(mover.look);
  const view = useMemo(() => fromFrame(look.drawn), [look.drawn]);
  useLayoutEffect(() => mover.start(map.current!, paper.current!, setLook), [mover]);
  useEffect(() => mover.grow(whole), [mover, whole]);
  const world = useLive((g) => `${g.home.plants.version} ${g.home.pieces.version} ${g.home.dock.open}`);
  useLayoutEffect(() => {
    if (canvas.current) drawChart(canvas.current, home, view);
  }, [home, world, view]);
  const fog = useFog(explorer, view);
  useLayoutEffect(() => mover.drew(look.drawn), [mover, look.drawn]);
  const choose = (key: string) => {
    setChosen(key);
    setAsked(null);
    const place = places.find((one) => one.key === key);
    if (place) mover.show(place);
  };

  /** Where a sign belongs. CSS puts it there on whatever part of the map shows. */
  const at = (p: Vec2): CSSProperties => {
    const { x, y } = toFrame({ ...p, half: 0 });
    return { '--x': x.toFixed(2), '--y': y.toFixed(2) } as CSSProperties;
  };
  /** Shows the way to a place that lies beyond the whole map. */
  const towards = (p: Vec2): CSSProperties => {
    const [{ x, y }, middle] = [toFrame({ ...p, half: 0 }), toFrame(whole)];
    const [dx, dy] = [x - middle.x, y - middle.y];
    const k = Math.max(1, Math.max(Math.abs(dx), Math.abs(dy)) / (middle.half * EDGE));
    const [u, v] = [middle.x + dx / k, middle.y + dy / k];
    return { '--x': u.toFixed(2), '--y': v.toFixed(2) } as CSSProperties;
  };
  const { repairs } = home;
  const { hero, helpers, guide, pieces, boat, plants, strangers } = home;
  const { surprises, greatFires, folk, village, dungeons } = home;
  const known = useLive(() => dungeons.known);
  const lookInto = useGame((s) => s.lookInto);
  const elders = useLive(() => home.elders.found);
  const bones = useLive(() => home.bones.list.filter(({ found, isOut }) => found && !isOut));
  const { at: treasure } = surprises.treasure;
  const beds = pieces.ownBeds;
  const outdoors = helpers.filter(({ body }) => !body.hidden);
  const { pinned } = player.quests;
  const target = guide.landmark();
  // The next landmark, the village and a dungeon already have a sign of their own.
  const isShown =
    (target?.type === 'dungeon' && known.includes(target.id)) ||
    (target?.type === 'elder' && elders.some(({ id }) => id === target.id)) ||
    (target?.type === 'bones' && bones.some(({ id }) => id === target.id));
  const goal =
    target && target.type !== 'place' && target.type !== 'trader' && !isShown ? placeOf(target) : null;
  return (
    <Sheet title="Your world" leaving={leaving} onClose={onClose}>
      <div
        ref={map}
        className={`map ${look.isWide ? 'map--wide' : ''} ${look.isCloser ? 'map--closer' : ''}`}
        onPointerDown={(e) => mover.down(e.nativeEvent)}
        onPointerMove={(e) => mover.move(e.nativeEvent)}
        onPointerUp={(e) => mover.up(e.nativeEvent)}
        onPointerCancel={(e) => mover.up(e.nativeEvent)}
        onClickCapture={(e) => mover.click(e.nativeEvent)}
      >
        <div ref={paper} className="map__paper">
          <canvas ref={canvas} width={PIXELS} height={PIXELS} aria-label="Map of the world" role="img" />
          <canvas ref={fog} className="map__fog" width={FOG_PIXELS} height={FOG_PIXELS} aria-hidden />
        </div>
        {labels.map(([id, middle]) => (
          <span
            key={id}
            className={`map__region ${isUnderFire(middle, greatFires) ? 'map__region--above' : ''}`}
            style={at(village.known ? besideVillage(middle) : middle)}
          >
            {REGIONS[id].name}
          </span>
        ))}
        {OUTER_IDS.map((id) => {
          const { known } = plants.outer[id];
          if (isIslet(id) && known) {
            const { name, at: middle, radius } = isletInfo(id);
            // A name stands above its islet: up on the map is -x and -z.
            const above = radius * 0.95;
            return (
              <span
                key={id}
                className="map__region"
                style={at({ x: middle[0] - above, z: middle[1] - above })}
              >
                {name}
              </span>
            );
          }
          // Land that the boat can reach, and that nobody has set foot on.
          if (known || !boat.reaches(id)) return null;
          const [x, z] = (isIslet(id) ? isletInfo(id) : isleInfo(id)).at;
          return (
            <MapPlace
              {...placeAt(id, 'unknown-land')}
              key={id}
              className="map__sign--unknown map__sign--sea"
              style={towards({ x, z })}
            >
              <b aria-label="Land in the mist">?</b>
            </MapPlace>
          );
        })}
        {LANDMARK_IDS.map((id) => {
          const isFound = found.includes(id);
          const next = target?.type === 'place' && target.id === id;
          return (
            <MapPlace
              {...placeAt(id, next ? 'edge' : isFound ? id : 'unknown')}
              key={id}
              className={`${isFound ? '' : 'map__sign--unknown'} ${isFound && !repairs.isDone(id) ? 'map__sign--ruin' : ''} ${next ? 'map__sign--goal map__at--edge' : ''}`}
              style={towards(LANDMARK_SPOTS[id])}
            >
              {isFound ? (
                <Picture id={landmarkPicture(id)} label={LANDMARKS[id].name} />
              ) : (
                <b aria-label="Something old">?</b>
              )}
              {isFound && !repairs.isDone(id) && (
                <i className="map__broken">
                  <Picture id="hammer" label="To be repaired" />
                </i>
              )}
            </MapPlace>
          );
        })}
        {beds.map((bed) => (
          <MapPlace {...placeAt(`home:${bed.key}`, 'house')} key={bed.key} style={towards(bed)}>
            <Picture id="house" label="Your house" />
          </MapPlace>
        ))}
        {!beds.length && (
          <MapPlace {...placeAt('home', 'camp')} style={towards(CAMP)}>
            <Picture id="bed" label="Your camp" />
          </MapPlace>
        )}
        {elders.map(({ id, x, z }) => (
          <MapPlace
            {...placeAt(`elder-${id}`, `elder-${id}`)}
            key={`elder-${id}`}
            className={`map__sign--herd ${target?.type === 'elder' && target.id === id ? 'map__sign--goal map__at--edge' : ''}`}
            style={towards({ x, z })}
          >
            <Picture id={`elder-${id}`} label={ELDERS[id].name} />
          </MapPlace>
        ))}
        {bones.map(({ id, x, z }) => (
          <MapPlace
            {...placeAt(`bone-${id}`, `bone-${id}`)}
            key={`bone-${id}`}
            className={`map__sign--herd ${target?.type === 'bones' && target.id === id ? 'map__sign--goal map__at--edge' : ''}`}
            style={towards({ x, z })}
          >
            <Picture id="bone-skull" label="Old bones" />
          </MapPlace>
        ))}
        {explorer.stones.map((id) => (
          <MapPlace
            {...placeAt(id, 'stone')}
            key={id}
            className="map__sign--stone"
            style={at(waystoneAt(id))}
          >
            <Picture id="waystone" label={WAYSTONES[id].name} />
          </MapPlace>
        ))}
        {home.herds.onMap.map(({ at: meadow, cows }) => (
          <MapPlace
            {...placeAt(`cow${cows[0]!.number}`, 'cow')}
            key={cows[0]!.number}
            className="map__sign--herd"
            style={towards(meadow)}
          >
            <Picture id="cow" label="Cows" />
          </MapPlace>
        ))}
        {(['hen', 'sheep'] as const).flatMap((who) =>
          home.catching.placesOf(who).map((place, i) => (
            <MapPlace
              {...placeAt(`${who}${i}`, who)}
              key={`${who}${i}`}
              className="map__sign--herd"
              style={towards(place)}
            >
              <Picture id={who} label={`Wild ${livestockInfo(who).herd.toLowerCase()}`} />
            </MapPlace>
          )),
        )}
        {outdoors.map((helper) => (
          <i key={helper.name} className="map__helper" style={at(helper.body.position)} title={helper.name} />
        ))}
        {greatFires.list
          .filter((fire) => fire.isFound && !(target?.type === 'greatfire' && target.fire === fire.id))
          .map(({ id, x, z, isLit, info }) => (
            <MapPlace
              {...placeAt(`fire-${id}`, `fire-${id}`)}
              key={id}
              className={isLit ? 'map__sign--lit' : 'map__sign--ruin'}
              style={towards({ x, z })}
            >
              <Picture id={FIRE_PICTURES[id]} label={info.name} />
            </MapPlace>
          ))}
        {known.map((id) => (
          <Button
            key={id}
            look="plain"
            className={`map__place map__sign map__sign--dungeon ${target?.type === 'dungeon' && target.id === id ? 'map__sign--goal map__at--edge' : ''}`}
            style={towards(dungeonAt(id))}
            aria-label={`${dungeonInfo(id).name}, difficulty ${dungeonInfo(id).difficulty}`}
            onClick={() => lookInto(id)}
          >
            <Picture id={dungeonPicture(id)} />
            <Difficulty level={dungeonInfo(id).difficulty} won={player.hunts.isWon(id)} />
          </Button>
        ))}
        {folk.living.map((neighbor) => (
          <i
            key={neighbor.id}
            className="map__helper"
            style={at(neighbor.body.position)}
            title={neighbor.name}
          />
        ))}
        {[...strangers.list, ...folk.campers].map(({ id, name, fire }) =>
          explorer.knows(fire) && !(target?.type === 'person' && target.id === id) ? (
            <MapPlace {...placeAt(id, `stranger-${id}`)} key={id} style={towards(fire)}>
              <Picture id={id} label={name} />
            </MapPlace>
          ) : null,
        )}
        {surprises.wreck && surprises.hasSalvage && target?.type !== 'wreck' && (
          <MapPlace {...placeAt('storm', 'wreck')} style={towards(surprises.wreck)}>
            <Picture id="flotsam" label="The wreck on the beach" />
          </MapPlace>
        )}
        {village.known && (
          <MapPlace
            {...placeAt('village', 'village')}
            className={target?.type === 'trader' ? 'map__sign--goal map__at--edge' : ''}
            style={towards(SQUARE)}
          >
            <Picture id="village" label={VILLAGE.name} />
          </MapPlace>
        )}
        {treasure && (
          <Button
            look="plain"
            className={`map__place map__cross ${target?.type === 'treasure' ? 'map__cross--goal map__at--edge' : ''}`}
            style={towards(treasure)}
            aria-label="Buried treasure"
            onClick={placeAt('treasure', 'treasure').onChoose}
          >
            <Icon name="close" />
          </Button>
        )}
        {goal && target?.type !== 'treasure' && (
          <MapPlace
            {...placeAt('goal', 'edge')}
            className="map__sign--goal map__at--edge"
            style={towards(goal)}
          >
            <Picture id={questInfo(pinned).icon} label="Your quest" />
          </MapPlace>
        )}
        {boat.id && (
          <MapPlace
            {...placeAt('boat', 'boat')}
            className="map__sign--boat map__at--edge"
            style={towards(boat.body.position)}
          >
            <Picture id={boat.id} label="Your boat" />
          </MapPlace>
        )}
        <span
          className="map__hero"
          style={{ ...at(hero.position), rotate: `${headingOnChart(hero.heading)}rad` }}
        >
          <Icon name="here" />
        </span>
        {look.isAway && (
          <Button
            look="plum"
            className="map__tool map__back"
            aria-label="Back to where you are"
            onClick={() => mover.toPlayer()}
          >
            <Icon name="here" />
          </Button>
        )}
        <Button
          look="plum"
          className="map__tool map__look"
          onClick={() => (look.isCloser ? mover.toWhole() : mover.toPlayer())}
        >
          <Icon name={look.isCloser ? 'further' : 'closer'} />
          {look.isCloser ? 'Whole map' : 'Look closer'}
        </Button>
      </div>
      {asked && <SignNote key={asked.key} sign={asked.sign} />}
      <QuickMovesPanel chosen={chosen} onChoose={choose} />
      <p className="note map__note">
        {treasure
          ? 'The red cross marks a buried treasure. Go there and dig.'
          : look.isCloser
            ? 'A cut stone shows where to mine, in the color of what you find there.'
            : found.length < LANDMARK_IDS.length
              ? `${found.length} of ${LANDMARK_IDS.length} landmarks found. The map grows as you explore.`
              : repairs.done < LANDMARK_IDS.length
                ? `${repairs.done} of ${LANDMARK_IDS.length} landmarks repaired. A hammer marks a ruin.`
                : 'You brought every landmark back to life.'}
      </p>
      <h3 className="rest__title">What landmarks give you</h3>
      <ul className="gifts">
        {LANDMARK_IDS.filter((id) => found.includes(id)).map((id) => (
          <Gift key={id} id={id} />
        ))}
        {found.length < LANDMARK_IDS.length && (
          <li className="gift">
            <b className="gift__unknown">?</b>
            <span>
              <b>{LANDMARK_IDS.length - found.length} still to find</b>
              <small>Every one of them has a reward</small>
            </span>
          </li>
        )}
      </ul>
    </Sheet>
  );
}

/** Why the sign that the player tapped is on the map. */
function SignNote({ sign }: { sign: string }) {
  const about = useLive((g) => aboutSign(sign, g));
  const quest = useLive((g) => g.player.quests.pinned);
  const step = useNextStep(quest);
  if (!about) return null;
  const { picture, name, why, goods } = about;
  const needs = stillNeeded(goods);
  return (
    <section className="map-sign" role="status">
      <Picture id={picture} />
      <div>
        <b>{name}</b>
        <p>{why || <>Your quest leads here. {step}</>}</p>
        {Object.keys(needs).length > 0 && <Cost goods={needs} />}
      </div>
    </section>
  );
}

/** A landmark with its reward, and how far the repair is. */
function Gift({ id }: { id: LandmarkId }) {
  const { repairs, crew } = useGame((s) => s.game.home);
  const step = useLive(() => repairs.stepOf(id));
  const build = useLive(() => crew.of(id));
  useClock();
  const progress = step ? `${step} of ${REPAIRS[id].steps.length}` : 'Repair';
  const { steps, gives } = REPAIRS[id];
  const isDone = step >= steps.length;
  return (
    <li
      className={`gift ${isDone ? 'gift--has' : ''}`}
      aria-label={`${LANDMARKS[id].name}, ${isDone ? 'repaired' : 'a ruin'}: ${gives}`}
    >
      <Picture id={id} />
      <span>
        <b>{LANDMARKS[id].name}</b>
        <small>{gives}</small>
      </span>
      {isDone ? (
        <Icon name="check" />
      ) : (
        <i>{build ? (build.by ? shortTime(crew.timeLeft(build)) : 'Waits') : progress}</i>
      )}
    </li>
  );
}

/** Fog that clears before the player's eyes from what was explored since the last look. */
function useFog(explorer: Explorer, view: ChartView) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const version = useLive((g) => g.home.explorer.version);
  const from = useMemo(() => fogOver(view), [view]);
  useLayoutEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const before = looked.get(explorer) ?? new Float32Array(explorer.seen.length);
    const now = before.slice();
    looked.set(explorer, now);
    const isNews = before.some((clear, i) => clear !== explorer.seen[i]);
    const start = performance.now() + FOG_WAIT;
    let frame = 0;
    const draw = (time: number) => {
      const k = calm ? 1 : Math.max(0, Math.min(1, (time - start) / FOG_CLEARS));
      for (let i = 0; i < now.length; i++) now[i] = before[i]! + (explorer.seen[i]! - before[i]!) * k;
      drawFog(element, now, view, from);
      if (k < 1 && isNews) frame = requestAnimationFrame(draw);
    };
    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [explorer, version, view, from]);
  return canvas;
}
