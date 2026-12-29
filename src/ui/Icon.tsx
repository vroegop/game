const paths = {
  spark: 'M12 1c1 7 4 10 11 11-7 1-10 4-11 11-1-7-4-10-11-11 7-1 10-4 11-11z',
  gear: 'M10.2 1.5h3.6l.6 2.9 1.6.7 2.5-1.7 2.5 2.6-1.6 2.5.6 1.5 3 .6v3.6l-3 .6-.6 1.6 1.6 2.4-2.5 2.6-2.5-1.7-1.6.7-.6 2.9h-3.6l-.6-2.9-1.6-.7-2.4 1.7L3 18.8l1.6-2.4-.6-1.6-3-.6v-3.6l3-.6.6-1.5L3 6l2.6-2.6L8 5.1l1.6-.7zM12 8.4a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z',
  close: 'M5.3 2.6 12 9.3l6.7-6.7 2.7 2.7L14.7 12l6.7 6.7-2.7 2.7L12 14.7l-6.7 6.7-2.7-2.7L9.3 12 2.6 5.3z',
  back: 'M14.6 3 17.4 5.8 11.2 12l6.2 6.2-2.8 2.8L5.6 12z',
  jump: 'M12 2 20.5 10.5h-5V16h-7v-5.5h-5zM5 18.5h14V22H5z',
  cheer: 'M12 2.2l2.7 6 6.5.7-4.9 4.3 1.4 6.4L12 16.3l-5.7 3.3 1.4-6.4-4.9-4.3 6.5-.7z',
  wave: 'M7 11V5.2a1.6 1.6 0 0 1 3.1 0V10h.6V3.2a1.6 1.6 0 0 1 3.2 0V10h.6V4.8a1.6 1.6 0 0 1 3.1 0v7.4l.9-1.6a1.6 1.6 0 0 1 2.8 1.6l-3.2 7A6.4 6.4 0 0 1 12.300 22.800 6 6 0 0 1 7 17z',
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path d={paths[name]} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}
