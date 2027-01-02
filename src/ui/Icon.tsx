import type { ReactNode } from 'react';

const line = (d: string) => (
  <path
    d={d}
    fill="none"
    stroke="currentColor"
    strokeWidth="3.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
);

const icons = {
  check: line('M5 12.8 10 18 19.500 7'),
  close: line('M6.500 6.500 17.500 17.500M17.500 6.500 6.500 17.500'),
  up: line('M12 20V5M5.500 11 12 4.500 18.500 11'),
  down: line('M12 4v15M5.500 13 12 19.500 18.500 13'),
  more: line('M5.500 9 12 15.500 18.500 9'),
  turn: line('M19 12a7 7 0 1 1-2.300-5.200M17.600 2.800V7.200H13.200'),
  move: line(
    'M12 4v16M4 12h16M9.500 6.200 12 3.700l2.500 2.500M9.500 17.800 12 20.300l2.500-2.500M6.200 9.500 3.700 12l2.500 2.500M17.800 9.500 20.300 12l-2.500 2.500',
  ),
  copy: (
    <>
      <path
        d="M15.500 5.500V5A2.500 2.500 0 0 0 13 2.500H5A2.500 2.500 0 0 0 2.500 5v8A2.500 2.500 0 0 0 5 15.500h.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.800"
        strokeLinecap="round"
      />
      <rect x="8.500" y="8.500" width="13" height="13" rx="3" fill="currentColor" />
    </>
  ),
  grid: (
    <path
      d="M5.500 3H9a2 2 0 0 1 2 2v3.500a2.500 2.500 0 0 1-2.500 2.500H5a2 2 0 0 1-2-2V5.500A2.500 2.500 0 0 1 5.500 3zM15 3h3.500A2.500 2.500 0 0 1 21 5.500V9a2 2 0 0 1-2 2h-3.500A2.500 2.500 0 0 1 13 8.500V5a2 2 0 0 1 2-2zM5 13h3.500a2.500 2.500 0 0 1 2.500 2.500V19a2 2 0 0 1-2 2H5.500A2.500 2.500 0 0 1 3 18.500V15a2 2 0 0 1 2-2zM15.500 13H19a2 2 0 0 1 2 2v3.500a2.500 2.500 0 0 1-2.500 2.500H15a2 2 0 0 1-2-2v-3.500a2.500 2.500 0 0 1 2.500-2.500z"
      fill="currentColor"
    />
  ),
  trash: (
    <>
      <path
        d="M9 4.500h6l.8 1.800H20v2.700H4V6.300h4.200zM5.500 10.500h13l-1 9.200a1.800 1.800 0 0 1-1.800 1.600H8.300a1.800 1.800 0 0 1-1.800-1.600z"
        fill="currentColor"
      />
    </>
  ),
  skull: (
    <path
      fillRule="evenodd"
      d="M12 2.500c5.200 0 9 3.500 9 8.400 0 2.700-1.200 4.800-3.200 6.100v2.500a2 2 0 0 1-2 2H8.200a2 2 0 0 1-2-2V17C4.200 15.700 3 13.600 3 10.900c0-4.900 3.800-8.400 9-8.400zM8.400 9.200a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600zm7.200 0a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600zM12 14l-1.500 2.700h3z"
      fill="currentColor"
    />
  ),
  puzzle: (
    <path
      d="M4.500 8.500h4.200a2.900 2.900 0 1 1 5.600 0h4.200v4.200a2.900 2.900 0 1 1 0 5.600v3.200h-14v-3.700a2.600 2.600 0 1 0 0-5z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.200"
      strokeLinejoin="round"
    />
  ),
  back: line('M14.500 5 8 12l6.500 7'),
  forward: line('M9.500 5 16 12l-6.500 7'),
  star: (
    <path
      d="M12 2.600 14.900 8.700 21.500 9.600 16.700 14.200 17.900 20.800 12 17.600 6.100 20.800 7.300 14.200 2.500 9.600 9.100 8.700z"
      fill="currentColor"
      stroke="currentColor"
      strokeWidth="1.600"
      strokeLinejoin="round"
    />
  ),
  further: line('M14 4h6v6M20 4l-6.500 6.500M10 20H4v-6M4 20l6.500-6.500'),
  closer: line('M20 10h-6V4M14 10l6.500-6.500M4 14h6v6M10 14l-6.500 6.500'),
  lock: (
    <>
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="2.800" />
      <rect x="4.500" y="10.500" width="15" height="11" rx="3" fill="currentColor" />
    </>
  ),
  heart: (
    <>
      <path
        d="M12 21C5 15.500 2.500 12 2.500 8.300 2.500 5.300 4.700 3.500 7 3.500c2 0 3.700 1 5 3 1.300-2 3-3 5-3 2.300 0 4.500 1.800 4.500 4.800C21.500 12 19 15.500 12 21z"
        fill="currentColor"
      />
      <path
        d="M6.300 6.300c-1 .3-1.500 1.100-1.500 2.100"
        fill="none"
        stroke="var(--white)"
        strokeOpacity=".7"
        strokeWidth="1.600"
        strokeLinecap="round"
      />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="5.200" fill="currentColor" />
      <path
        d="M12 1.800v2.400M12 19.800v2.400M1.800 12h2.400M19.800 12h2.400M4.800 4.800l1.700 1.700M17.500 17.500l1.700 1.700M4.800 19.200l1.700-1.700M17.500 6.500l1.700-1.700"
        stroke="currentColor"
        strokeWidth="2.600"
        strokeLinecap="round"
      />
    </>
  ),
  moon: (
    <path
      d="M9.500 2.800a7.800 7.800 0 0 0 11.700 11.300A9.600 9.600 0 1 1 9.500 2.800z"
      fill="currentColor"
    />
  ),
  storm: (
    <>
      <path
        d="M7 14.500a4.300 4.300 0 0 1-.5-8.500 6 6 0 0 1 11.300 1.300 3.700 3.700 0 0 1-.6 7.200z"
        fill="currentColor"
      />
      <path d="M13 12.500 9.500 17.800h3L11 22.500l5-6.200h-3l1.800-3.800z" fill="var(--gold)" />
    </>
  ),
  arrow: (
    <>
      <path d="M4 4.500 21 12 4 19.500 8 12z" fill="currentColor" />
    </>
  ),
  map: (
    <>
      <path
        d="M3 6.300 8.800 4v13.800L3 20.100zM10.200 4l3.600 2.300v13.800l-3.600-2.300zM15.200 6.300 21 4v13.800l-5.800 2.300z"
        fill="currentColor"
      />
    </>
  ),
  here: (
    <path
      d="M12 2.500 20 20.500 12 16.500 4 20.500z"
      fill="var(--gold)"
      stroke="var(--ink-deep)"
      strokeWidth="2.600"
      strokeLinejoin="round"
    />
  ),
  helpers: (
    <>
      <circle cx="9" cy="7.600" r="3.900" fill="currentColor" />
      <path d="M1.800 20c0-4.600 3-7 7.200-7s7.200 2.400 7.200 7z" fill="currentColor" />
      <path
        d="M15 4.200a3.600 3.600 0 0 1 0 6.800M18 13.600c2.600.9 4.200 3 4.200 6.400"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.400"
        strokeLinecap="round"
      />
    </>
  ),
  axe: (
    <>
      <path d="M5.500 21 14.500 3.500" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path
        d="M14.800 5.200c2.600.6 4.600.2 6.700-1.700 1.700 4.700.3 9.800-4.200 12.700-.3-2.800-1.700-4.400-4.700-5.900z"
        fill="currentColor"
      />
    </>
  ),
  bag: (
    <>
      <path
        d="M8.500 6.500V6a3.500 3.500 0 0 1 7 0v.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.200"
      />
      <path
        d="M5 11c0-3 2-5 5-5h4c3 0 5 2 5 5v7.500a2.500 2.500 0 0 1-2.500 2.500h-9A2.500 2.500 0 0 1 5 18.500z"
        fill="currentColor"
      />
      <path
        d="M5.500 11.300h13M8.800 20.500v-4.300a1.200 1.200 0 0 1 1.200-1.200h4a1.200 1.200 0 0 1 1.200 1.200v4.300"
        fill="none"
        stroke="var(--ink-deep)"
        strokeWidth="1.600"
      />
      <path
        d="M2.700 14v4.300M21.300 14v4.300"
        stroke="currentColor"
        strokeWidth="2.200"
        strokeLinecap="round"
      />
    </>
  ),
  ear: (
    <path
      d="M7 10.500a5.300 5.300 0 0 1 10.600 0c0 3.700-3.600 4.300-3.900 7.400-.2 2-1.500 3.100-3 3.100-1.600 0-2.800-1.100-2.900-2.700M10.200 11a2.200 2.200 0 0 1 4.300.3c0 1.700-1.700 2-2.300 3.400"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.600"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  eye: (
    <>
      <path
        d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.600"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3.500" fill="currentColor" />
    </>
  ),
  hoof: (
    <path
      d="M11 3.500c-3.500 1-5.800 5-5.800 9.500 0 3 1 5.700 2.400 7.300.6.700 1.700.5 2-.4zM13 3.500c3.500 1 5.800 5 5.800 9.500 0 3-1 5.700-2.400 7.300-.6.700-1.700.5-2-.4z"
      fill="currentColor"
    />
  ),
  /** Heads from the front, for who calls in the meadow. */
  cow: (
    <path
      d="M4.200 4.300c-.700 2.300.100 4 2 4.700-1.700-.300-3.200.200-4.200 1.500.700 1.600 2.200 2.300 4.100 2 .300 1.700.800 3 1.500 4.100-.500 2.700 1.200 4.400 4.400 4.400s4.900-1.700 4.400-4.400c.700-1.100 1.200-2.400 1.500-4.100 1.900.300 3.400-.400 4.100-2-1-1.300-2.500-1.800-4.200-1.500 1.900-.700 2.700-2.400 2-4.700-.800 1.700-2.200 2.500-4.300 2.600a9 9 0 0 0-7 0c-2.100-.100-3.500-.900-4.300-2.600zM9.300 10.500a1.100 1.100 0 1 1 0 2.200 1.100 1.100 0 0 1 0-2.200zm5.400 0a1.100 1.100 0 1 1 0 2.200 1.100 1.100 0 0 1 0-2.200zM10 17.200a.9.9 0 1 1 0 1.800.9.9 0 0 1 0-1.800zm4 0a.9.9 0 1 1 0 1.800.9.9 0 0 1 0-1.800z"
      fill="currentColor"
      fillRule="evenodd"
    />
  ),
  sheep: (
    <path
      d="M12 2.800c-1.500 0-2.700.800-3.300 2-1.800-.300-3.500 1-3.600 2.900 0 .500.100 1 .300 1.400L2.300 10c-.300 1.800 1 3.200 3.400 3 .500 4.700 2.800 8.200 6.300 8.200s5.800-3.500 6.300-8.200c2.400.200 3.700-1.200 3.400-3l-3.100-.900c.200-.400.300-.900.300-1.400-.1-1.900-1.800-3.200-3.600-2.900-.6-1.200-1.800-2-3.300-2zM9.400 12a1.100 1.100 0 1 1 0 2.200 1.100 1.100 0 0 1 0-2.200zm5.200 0a1.100 1.100 0 1 1 0 2.200 1.100 1.100 0 0 1 0-2.200zm-3.900 5.200h2.600L12 18.700z"
      fill="currentColor"
      fillRule="evenodd"
    />
  ),
  hen: (
    <path
      d="M9 3.200c1.200-.9 2.300-.5 2.800.5.900-.9 2.300-.7 2.800.4.900-.3 1.900.300 1.900 1.400l-.3 1c1 .900 1.600 2.100 1.700 3.500l3.300 1.400c.500.200.500.800 0 1l-3.200 1.300c.700 1 .600 2.300-.300 3l-.500 4.100c-.100.600-.500 1-1.100 1H5.200c-.800 0-1.300-.7-1.100-1.400 1.300-3.700.500-6.300.900-9.300.3-2.400 1.800-4.300 4-5.200zM13.700 8.300a1.200 1.200 0 1 1 0 2.400 1.200 1.200 0 0 1 0-2.400z"
      fill="currentColor"
      fillRule="evenodd"
    />
  ),
  feather: (
    <path
      d="M20.800 3.200c-6.300-.5-11.700 2.300-13.300 7.300-.5 1.700-.5 3.300-.1 4.700l8.200-8.200.9.900L3.600 19.700a1 1 0 0 0 1.400 1.400l3.900-3.900c4.700 1.300 9.700-2 11.300-7.700.5-2 .7-4.100.6-6.300z"
      fill="currentColor"
    />
  ),
  breath: line(
    'M4 8.500h9.500a2.800 2.800 0 1 0-2.700-3.600M4 13h14a2.800 2.800 0 1 1-2.700 3.600M4 17.500h6.500',
  ),
  leaf: (
    <>
      <path
        d="M20.500 3.500c-9-.5-15.500 3-15.500 10 0 1.700.5 3 1.300 4 1.100.9 2.500 1.300 4.200 1.300 7 0 10.500-6.300 10-15.300z"
        fill="currentColor"
      />
      <path
        d="M4 21.500C7 16 10.500 12 15 9"
        fill="none"
        stroke="var(--ink-deep)"
        strokeWidth="1.800"
        strokeLinecap="round"
      />
    </>
  ),
  wave: line(
    'M3 9c2-2.500 4-2.500 6 0s4 2.500 6 0 4-2.500 6 0M3 15.500c2-2.500 4-2.500 6 0s4 2.500 6 0 4-2.500 6 0',
  ),
  help: line('M8.300 8.800a3.800 3.800 0 1 1 5.700 3.400c-1.300.8-2 1.500-2 3M12 19.300v.1'),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof icons;

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 24 24" aria-hidden>
      {icons[name]}
    </svg>
  );
}
