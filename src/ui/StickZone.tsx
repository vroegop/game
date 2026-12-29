import { useRef } from 'react';
import { useStick } from '../platform/useStick';

/** The part of the screen where the thumb walks. The stick appears where the thumb lands. */
export function StickZone({ enabled, half = false }: { enabled: boolean; half?: boolean }) {
  const zone = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  useStick(zone, stick, enabled);
  return (
    <>
      <div ref={zone} className={`zone ${half ? 'zone--left' : ''}`} hidden={!enabled} data-testid="stick" />
      <div ref={stick} className="stick">
        <i />
      </div>
    </>
  );
}
