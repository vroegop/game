import { useEffect, useRef } from 'react';
import { controls } from '../../app/controls';
import { useLive } from '../../app/live';
import { overlay } from '../../app/overlay';
import { aboutSign } from '../../app/signs';
import { useGame } from '../../app/store';
import { TAP_HEIGHT, total } from '../../core/data';
import { audio } from '../../platform/audio';
import { haptic } from '../../platform/haptics';
import { useGestures } from '../../platform/useGestures';
import type { Zoom } from '../../platform/useStick';
import { useLinger } from '../../ui/hooks';
import { Feed } from '../../ui/Messages';
import { StickZone } from '../../ui/StickZone';
import { Bag } from './Bag';
import { BuilderPanel } from './BuilderPanel';
import { Dock } from './Dock';
import { Helm } from './Helm';
import { HelpersButton } from './HelpersButton';
import { HuntButton, HuntHud } from './HuntHud';
import { MapButton } from './MapButton';
import { WindDial } from './WindDial';
import { MiniMap } from './MiniMap';
import { PenPanel, PenSign } from './PenPanel';
import { Quest } from './Quest';
import { Sun } from './Sun';
import { Scene } from './Scene';
import { RestNote } from './RestNote';
import { canAsk } from './SignCard';
import { Signs } from './Signs';
import { WorkSwitch } from './WorkSwitch';
import { ZoomButton } from './ZoomButton';

const zoom: Zoom = {
  isOut: () => useGame.getState().overview,
  set: (overview) => {
    if (overview !== useGame.getState().overview) useGame.setState({ overview });
  },
};

/** A tap on a sign tells why it is there, and one on a tree or rock works on it. */
function tapWorld(x: number, y: number): void {
  const { ground } = controls;
  const { game, sign: shown } = useGame.getState();
  const sign = canAsk(game) ? overlay.under(x, y).find((name) => aboutSign(name, game)) : undefined;
  if (sign || shown) useGame.setState({ sign: sign && sign !== shown ? sign : null });
  if (sign) {
    audio.play('open');
    return haptic('light');
  }
  if (ground) game.home.tapAt(ground.under(x, y), ground.under(x, y, TAP_HEIGHT));
}

/** With the string pulled the hunter stands still, and every finger aims. */
const aims = () => useGame.getState().game.home.stalk.drawn !== null;

/** While a ring closes around a hen, a touch anywhere grabs it, also with the other thumb. */
function grab(): boolean {
  const { catching } = useGame.getState().game.home;
  if (!catching.ring) return false;
  catching.grab();
  return true;
}

/** The camera first swoops down to the hero. */
const WELCOME_MS = 900;

export function HomeScreen() {
  const building = useLive((g) => g.home.builder.active);
  const planning = useLive((g) => g.home.isPlanning);
  const sheet = useGame((s) => s.sheet);
  const resting = useLive((g) => g.home.night.now !== null);
  const scene = useGame((s) => s.scene !== null);
  const busy = planning || resting || scene || sheet !== null;
  const hunting = useLive((g) => g.home.stalk.active);
  const away = busy || hunting;
  useWelcome();
  return (
    <>
      <StickZone
        enabled={!busy}
        half={hunting}
        sneaks={hunting}
        {...(hunting && { looks: aims })}
        {...(!hunting && { zoom, onTap: tapWorld, onTouch: grab })}
      />
      {hunting && !busy && <LookZone />}
      {building && <GhostZone />}
      <Signs hidden={away} />
      <div className={`home ${away ? 'home--away' : ''}`} inert={away}>
        <Quest />
        <Sun />
        <MapButton />
        <WorkSwitch />
        <HelpersButton />
        <Bag />
        {!hunting && <Feed />}
        <WindDial />
        <MiniMap />
        <Helm />
        <ZoomButton />
        <HuntButton />
        <Dock />
      </div>
      <HuntHud hidden={busy} />
      <BuilderPanel />
      <PenPanel />
      <RestNote />
      <Scene />
      {!away && <Coach />}
      {!busy && <FishingCoach />}
      {!away && <CatchCoach />}
      {!busy && <PenRoom />}
      {!busy && <HelmCoach />}
    </>
  );
}

/** Tells a returning player once what happened in the meantime. */
function useWelcome(): void {
  const away = useGame((s) => s.away);
  const openSheet = useGame((s) => s.openSheet);
  useEffect(() => {
    if (!away) return;
    const { brought, bars, flour, cloth, trees, crops, built, mine, animals } = away;
    if (
      total(brought) +
        total(animals) +
        bars +
        flour +
        cloth +
        trees +
        crops +
        built.length +
        (mine?.pieces ?? 0) ===
      0
    )
      return;
    const timer = window.setTimeout(() => openSheet('away'), WELCOME_MS);
    return () => window.clearTimeout(timer);
  }, [away, openSheet]);
}

/** On a hunt the other thumb looks around. */
function LookZone() {
  const zone = useRef<HTMLDivElement>(null);
  useGestures(zone, true, (g) => {
    if (g.type !== 'drag') return;
    controls.look.x += g.dx;
    controls.look.y += g.dy;
  });
  return <div ref={zone} className="zone zone--right" data-testid="look" />;
}

/** In build mode the whole screen moves the see-through piece. */
function GhostZone() {
  const zone = useRef<HTMLDivElement>(null);
  const builder = useGame((s) => s.game.home.builder);
  useGestures(zone, true, (g) => {
    const { ground } = controls;
    if (!ground) return;
    if (g.type === 'tap') builder.tap(ground.under(g.x, g.y));
    if (g.type !== 'drag') return;
    const { x, z } = ground.drag(g.dx, g.dy);
    builder.drag(x, z);
  });
  return <div ref={zone} className="zone" data-testid="ghost" />;
}

/** Shows a new player how to walk, until they do. */
function Coach() {
  const returning = useGame((s) => s.returning);
  const trips = useGame((s) => s.trips);
  const walked = useLive((g) => g.home.hasWalked);
  const waiting = !returning && trips === 0 && !walked;
  const { shown, leaving } = useLinger(waiting ? true : null, 400);
  if (!shown) return null;
  return (
    <div className={`coach ${leaving ? 'leaving' : ''}`}>
      <p>Drag to walk</p>
      <div className="coach__hand" />
    </div>
  );
}

/** How to sail, until the first sail is set. */
function HelmCoach() {
  const waiting = useLive(({ home: { boat, fishing } }) => boat.aboard && !boat.hasSailed && !fishing.phase);
  const { shown, leaving } = useLinger(waiting ? true : null, 400);
  if (!shown) return null;
  return (
    <div className={`coach coach--sea ${leaving ? 'leaving' : ''}`}>
      <p>Up for sail, sideways to steer</p>
    </div>
  );
}

/** Explains what the player does with a wild animal, until the first of its kind lives at home. */
function CatchCoach() {
  const text = useLive(({ home: { catching, pens }, player: { quests } }) => {
    if (pens.inside) return null;
    if (catching.ring && !quests.did('catchhen')) return 'Tap when the ring is on the gold';
    if (catching.isHerding && !quests.did('catchsheep')) return 'Stay behind them, and not too close';
    return null;
  });
  const { shown, leaving } = useLinger(text, 400);
  if (!shown) return null;
  return (
    <div className={`coach coach--high ${leaving ? 'leaving' : ''}`}>
      <p>{shown}</p>
    </div>
  );
}

/** How many fit in the pen that the hero stands in, close to the thumb. Its menu says the same. */
function PenRoom() {
  const inside = useLive(({ home }) => (home.livestock.open ? null : home.pens.inside));
  return inside && <PenSign key={inside.key} barn={inside} />;
}

/** Explains the ring until the first fish. */
function FishingCoach() {
  const waiting = useLive(({ home, player }) => home.fishing.phase === 'ring' && !player.quests.did('fish'));
  const atSea = useLive(({ home }) => home.boat.aboard);
  const { shown, leaving } = useLinger(waiting ? true : null, 400);
  if (!shown) return null;
  return (
    <div className={`coach ${atSea ? 'coach--sea' : ''} ${leaving ? 'leaving' : ''}`}>
      <p>Pull when the ring is on the gold</p>
    </div>
  );
}
