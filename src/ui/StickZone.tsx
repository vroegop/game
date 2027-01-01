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
}
export function StickZone({ enabled, half = false, sneaks = false, zoom, onTap }: Props) {
  const zone = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  useStick(zone, stick, enabled, zoom, onTap);
  return (
    <>
      <div ref={zone} className={`zone ${half ? 'zone--left' : ''}`} hidden={!enabled} data-testid="stick" />
      <div ref={stick} className={`stick ${sneaks ? 'stick--sneaks' : ''}`}>
        <i />
      </div>
    </>
  );
}
