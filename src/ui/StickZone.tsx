import { useRef } from 'react';
import { useStick, type Zoom } from '../platform/useStick';

/** The part of the screen where the thumb walks. The stick appears where the thumb lands. */
interface Props {
  enabled: boolean;
  half?: boolean;
  /** Shows how far the thumb may go for the hero to sneak. */
  sneaks?: boolean;
  /** Must stay the same object, or the stick lets go. */
  zoom?: Zoom;
  /** Must stay the same function too. */
  onTap?: (x: number, y: number) => void;
  /** Runs for every finger that lands. True when it was for something else than walking or zooming. */
  onTouch?: () => boolean;
  /** While this says so, the finger turns the view instead of walking, and no stick shows. */
  looks?: () => boolean;
}
export function StickZone({ enabled, half = false, sneaks = false, zoom, onTap, onTouch, looks }: Props) {
  const zone = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  useStick(zone, stick, enabled, zoom, onTap, onTouch, looks);
  return (
    <>
      <div ref={zone} className={`zone ${half ? 'zone--left' : ''}`} hidden={!enabled} data-testid="stick" />
      <div ref={stick} className={`stick ${sneaks ? 'stick--sneaks' : ''}`}>
        <i />
      </div>
    </>
  );
}
