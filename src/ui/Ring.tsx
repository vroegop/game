import type { CSSProperties, ReactNode, Ref } from 'react';

interface Props {
  /** 0 to 1. Leave it out when a view in the 3D world sets `--part`. */
  part?: number;
  children: ReactNode;
  ref?: Ref<HTMLSpanElement>;
}

/** A round picture with a ring that fills up around it. */
export function Ring({ part, children, ref }: Props) {
  const style =
    part === undefined ? undefined : ({ '--part': Math.min(1, Math.max(0, part)) } as CSSProperties);
  return (
    <span className="round" ref={ref} style={style}>
      <svg className="ring" viewBox="0 0 48 48" aria-hidden>
        <circle cx="24" cy="24" r="21" />
        <circle className="ring__part" cx="24" cy="24" r="21" pathLength="1" />
      </svg>
      {children}
    </span>
  );
}
