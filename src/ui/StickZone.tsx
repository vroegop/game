import { useRef } from 'react';
import { useStick, type Zoom } from '../platform/useStick';

/** The part of the screen where the thumb walks. The stick appears where the thumb lands. */
interface Props {
  enabled: boolean;
  half?: boolean;
  /** Must stay the same object, or the stick lets go. */
  zoom?: Zoom;
}
export function StickZone({ enabled, half = false, zoom }: Props) {
  const zone = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  useStick(zone, stick, enabled, zoom);
  return (
    <>
      <div ref={zone} className={`zone ${half ? 'zone--left' : ''}`} hidden={!enabled} data-testid="stick" />
      <div ref={stick} className="stick">
        <i />
      </div>
    </>
  );
}
