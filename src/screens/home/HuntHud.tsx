import { type KeyboardEvent, useEffect, useRef } from 'react';
import { BOW_SAYS } from '../../app/circles';
import { controls } from '../../app/controls';
import { useLive } from '../../app/live';
import { toolPicture } from '../../app/names';
import { HEARS, overlay, WATCHERS } from '../../app/overlay';
import { useGame } from '../../app/store';
import { ALARM } from '../../core/data';
import type { Game } from '../../core/game';
import { Button } from '../../ui/Button';
import { motion, useGameEvent, useLinger } from '../../ui/hooks';
import { Icon } from '../../ui/Icon';
import { Feed } from '../../ui/Messages';
import { Gleam, Mark } from '../../ui/Mark';
import { Picture } from '../../ui/Picture';

const LEAVE_MS = 260;

/** Starts a hunt, far from home and with a bow. */
export function HuntButton() {
  const { home, player } = useGame((s) => s.game);
  const overview = useGame((s) => s.overview);
  const tier = useLive(() => player.gear.bow);
  const shown = useLive(() => player.gear.bow > 0 && !home.stalk.active && home.stalk.isWild());
  // Who never hunted sees what the button is for.
  const isNew = useLive(() => !player.quests.did('hunt'));
  if (!shown || overview) return null;
  return (
    <Button
      look="plum"
      cue={null}
      className={`hunt-button ${isNew ? 'hunt-button--new' : ''}`}
      onClick={() => home.stalk.start()}
    >
      <Picture id={toolPicture('bow', tier)} />
      Hunt
    </Button>
  );
}

/** Everything a hunter needs, and nothing else: ears, eyes, the wind and the bow. */
export function HuntHud({ hidden }: { hidden: boolean }) {
  const { stalk } = useGame((s) => s.game.home);
  const openSheet = useGame((s) => s.openSheet);
  const active = useLive(() => stalk.active);
  const { shown, leaving } = useLinger(active ? true : null, LEAVE_MS);
  if (!shown) return null;
  return (
    <>
      <div className={`signs ${hidden || leaving ? 'signs--hidden' : ''}`}>
        {Array.from({ length: HEARS }, (_, i) => (
          <div key={i} ref={overlay.ref(`heard-${i}`)} className="heard">
            <i className="heard__ring" />
            <i className="heard__ring heard__ring--late" />
            <span className="heard__what">
              <Icon name="hoof" />
              <Icon name="breath" />
              <Icon name="leaf" />
              <Icon name="star" />
              <Icon name="cow" />
              <Icon name="sheep" />
              <Icon name="hen" />
            </span>
            <span className="heard__way">
              <Icon name="arrow" />
            </span>
          </div>
        ))}
        {Array.from({ length: WATCHERS }, (_, i) => (
          <div key={i} ref={overlay.ref(`watcher-${i}`)} className="watcher">
            <span>
              <Icon name="eye" />
              <b>!</b>
            </span>
          </div>
        ))}
        <div ref={overlay.ref('shot-ring')} className="shot-ring">
          <svg viewBox="-110 -110 220 220" aria-hidden>
            <circle className="shot-ring__band" />
            <circle className="shot-ring__closing" />
          </svg>
        </div>
        <Mark name="shot-mark" />
        <Gleam />
      </div>
      <div className={`stalk ${hidden || leaving ? 'stalk--away' : ''}`} inert={hidden || leaving}>
        <HuntWind />
        <Senses />
        <div className="stalk__corner">
          <Button
            look="plain"
            cue="back"
            className="stalk__button"
            aria-label="Stop hunting"
            onClick={() => stalk.stop()}
          >
            <span className="round">
              <Icon name="close" />
            </span>
          </Button>
          <Button
            look="plain"
            cue="open"
            className="stalk__button"
            aria-label="How to hunt"
            onClick={() => openSheet('stalk')}
          >
            <span className="round">
              <Icon name="help" />
            </span>
          </Button>
        </div>
        <Feed />
        <DrawButton />
      </div>
      {!hidden && !leaving && <HuntCoach />}
    </>
  );
}

/** How close the loudest step and the sharpest eyes are to giving the hero away. A view fills them. */
function Senses() {
  const { stalk } = useGame((s) => s.game.home);
  const watched = useLive(() => stalk.watcher !== null);
  const hidden = useLive(() => stalk.bush !== null);
  const byRiver = useLive(() => stalk.byRiver);
  const panel = useRef<HTMLDivElement>(null);
  useGameEvent('twigSnaps', () => motion.shake(panel.current));
  useGameEvent('huntNoticed', () => motion.shake(panel.current));
  return (
    <div ref={panel} className="senses-box">
      <div ref={overlay.ref('senses')} className={`senses ${watched ? '' : 'senses--calm'}`}>
        <div className="senses__row senses__row--heard" role="img" aria-label="How well you are heard">
          <Icon name="ear" />
          <span className="senses__bar">
            <i />
          </span>
        </div>
        <div className="senses__row senses__row--seen" role="img" aria-label="How well you are seen">
          <Icon name="eye" />
          <span className="senses__bar">
            <i />
          </span>
        </div>
      </div>
      <div className="senses__covers">
        {hidden && (
          <span>
            <Icon name="leaf" />
            Hidden
          </span>
        )}
        {byRiver && (
          <span>
            <Icon name="wave" />
            River covers you
          </span>
        )}
      </div>
    </div>
  );
}

/** Where the wind takes every sound, and where the closest animal is. */
function HuntWind() {
  return (
    <div ref={overlay.ref('hunt-wind')} className="hunt-wind" role="img" aria-label="Wind">
      <svg viewBox="0 0 66 66">
        <g data-part="flow">
          <g className="wind__flow">
            <path d="M25 41l8-7 8 7" />
            <path d="M25 31l8-7 8 7" />
          </g>
        </g>
        <g data-part="way">
          <circle className="hunt-wind__deer" cx="33" cy="6" r="5" />
        </g>
      </svg>
      <small>Wind</small>
    </div>
  );
}

/** Held to pull the string, and let go to shoot. */
function DrawButton() {
  const { home, player } = useGame((s) => s.game);
  const { stalk } = home;
  const tier = useLive(() => player.gear.bow);
  const arrows = useLive(() => player.stock.arrows);
  const hasFeathers = useLive(() => player.stock.nock === 'featherarrow');
  const ready = useLive(() => stalk.canDraw && player.stock.arrows > 0);
  const drawn = useLive(() => stalk.drawn !== null);
  /** Where the finger on the button was last. It brings the bow to another animal. */
  const last = useRef({ x: 0, y: 0 });
  // Whatever happens to the button, no string stays pulled without a finger on it.
  useEffect(() => () => stalk.lower(), [stalk]);
  const isShot = (e: KeyboardEvent) => e.key === ' ' || e.key === 'Enter';
  return (
    <div className={`draw ${ready ? 'draw--ready' : ''} ${drawn ? 'draw--drawn' : ''}`}>
      <Button
        look="cream"
        cue={null}
        aria-label="Hold to draw the bow, let go to shoot"
        aria-disabled={!ready && !drawn}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = { x: e.clientX, y: e.clientY };
          stalk.draw();
        }}
        onPointerMove={(e) => {
          if (stalk.drawn === null) return;
          const { clientX: x, clientY: y } = e;
          controls.look.x += x - last.current.x;
          controls.look.y += y - last.current.y;
          last.current = { x, y };
        }}
        onPointerUp={() => stalk.loose()}
        onPointerCancel={() => stalk.lower()}
        onKeyDown={(e) => isShot(e) && !e.repeat && stalk.draw()}
        onKeyUp={(e) => isShot(e) && stalk.loose()}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Picture id={toolPicture('bow', tier)} />
      </Button>
      <span className={`quiver ${arrows ? '' : 'quiver--empty'}`}>
        {hasFeathers && <Icon name="feather" />}
        {arrows}
      </span>
    </div>
  );
}

/** One short line for what matters now. Most of them go away with the first animal. */
function tipFor({ home: { stalk }, player }: Game): string | null {
  const learns = !(['deer', 'hunthen', 'huntsheep', 'cow'] as const).some((deed) => player.quests.did(deed));
  const { target, isClear, drawn, alarm, step, watcher, heard, seen } = stalk;
  if (drawn !== null && !target) return 'Drag to an animal close by';
  if (drawn !== null) return learns ? `Let go when ${BOW_SAYS()}` : null;
  if (alarm >= 1) return null;
  if (alarm >= ALARM.looks) return learns || alarm > 0.6 ? 'It looks up. Stand still!' : null;
  if (target && !isClear) return 'A tree is in the way';
  if (!learns) return null;
  if (target) return 'Hold the bow button';
  if (step.how === 'run') return 'Push lightly to sneak';
  if (!watcher) return 'Listen. Signs show where animals are';
  return Math.max(heard, seen) > 0.6 ? 'Too close. Come from behind' : 'Stay out of its light';
}
function HuntCoach() {
  const tip = useLive(tipFor);
  const { shown, leaving } = useLinger(tip, 300);
  if (!shown) return null;
  return (
    <div className={`coach coach--hunt ${leaving ? 'leaving' : ''}`}>
      <p>{shown}</p>
    </div>
  );
}
