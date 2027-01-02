/**
 * All sound is made here, because KayKit has none: short effects by name, a quiet melody that never
 * repeats exactly, and birds or crickets. To use a recording instead, play it from the same cue name;
 * no caller has to change.
 */
import { Music, type Mood } from './music';
import { Synth } from './synth';

const pick = (min: number, max: number) => min + Math.random() * (max - min);

/** Metal that rings: its overtones are no whole steps, and the high ones end first. */
function bell(s: Synth, f: number, loud = 1): void {
  const tones = [
    [0.5, 0.11, 2.2],
    [1, 0.2, 1.8],
    [1.19, 0.08, 1.3],
    [1.5, 0.05, 1],
    [2, 0.1, 0.9],
    [2.74, 0.06, 0.5],
    [4.1, 0.035, 0.25],
  ] as const;
  for (const [by, gain, long] of tones) s.tone(f * by, long, { gain: gain * loud });
}
/** `j` is a small random pitch, so a repeated sound does not feel like a machine. */
const CUES = {
  tap: (s) => s.tone(440, 0.07, { type: 'triangle', gain: 0.28, to: 660 }),
  back: (s) => s.tone(520, 0.08, { type: 'triangle', gain: 0.22, to: 320 }),
  toggle: (s) => {
    s.tone(500, 0.05, { type: 'triangle', gain: 0.2 });
    s.tone(750, 0.07, { type: 'triangle', gain: 0.2, delay: 0.05 });
  },
  open: (s) => {
    s.tone(330, 0.1, { type: 'triangle', gain: 0.18, to: 495 });
    s.tone(495, 0.12, { gain: 0.12, to: 660, delay: 0.05 });
  },
  no: (s) => {
    s.tone(230, 0.1, { type: 'triangle', gain: 0.24, to: 190 });
    s.tone(190, 0.14, { type: 'triangle', gain: 0.24, to: 150, delay: 0.09 });
  },

  chop: (s, j) => {
    s.noise(0.09, 900 * j, { q: 1.2, gain: 0.8 });
    s.tone(170 * j, 0.12, { type: 'triangle', gain: 0.6, to: 80 });
  },
  rock: (s, j) => {
    s.tone(1500 * j, 0.09, { type: 'square', gain: 0.05, to: 1100 });
    s.noise(0.1, 3000 * j, { q: 2, gain: 0.5 });
    s.tone(230 * j, 0.08, { type: 'triangle', gain: 0.3, to: 120 });
  },
  creak: (s) => {
    s.tone(150, 0.6, { type: 'sawtooth', gain: 0.05, to: 72 });
    s.noise(0.45, 600, { q: 4, gain: 0.15 });
  },
  /** Wood that is about to give way. */
  groan: (s, j) => {
    s.tone(118 * j, 0.5, { type: 'sawtooth', gain: 0.06, to: 84, attack: 0.05 });
    s.tone(96 * j, 0.6, { type: 'sawtooth', gain: 0.06, to: 132, delay: 0.34, attack: 0.05 });
    for (let i = 0; i < 4; i++) s.noise(0.05, 900 + i * 160, { q: 5, gain: 0.3, delay: 0.1 + i * 0.16 });
  },
  /** A crack runs through a stone. */
  split: (s, j) => {
    for (let i = 0; i < 5; i++)
      s.noise(0.045, (2600 - i * 330) * j, { q: 3, gain: 0.5 - i * 0.05, delay: i * 0.055 + i * i * 0.006 });
    s.tone(310 * j, 0.16, { type: 'triangle', gain: 0.3, to: 120, delay: 0.26 });
  },
  /** Light on a crystal. */
  glint: (s, j) => {
    s.tone(1976 * j, 0.5, { gain: 0.1 });
    s.tone(2637 * j, 0.7, { gain: 0.09, delay: 0.09 });
    s.tone(3520 * j, 0.5, { gain: 0.04, delay: 0.17 });
  },
  fuse: (s) => {
    for (let i = 0; i < 17; i++)
      s.noise(0.13, pick(4200, 6500), { q: 0.9, gain: 0.14 + i * 0.012, delay: i * 0.1 });
  },
  boom: (s) => {
    s.noise(1.1, 260, { q: 0.5, gain: 1, type: 'lowpass' });
    s.tone(74, 0.8, { gain: 0.95, to: 30 });
    for (let i = 0; i < 6; i++) s.noise(0.12, pick(500, 1500), { gain: 0.4, delay: 0.12 + i * 0.07 });
  },
  buzz: (s, j) => {
    for (let i = 0; i < 4; i++)
      s.tone(205 * j + i * 9, 0.34, {
        type: 'sawtooth',
        gain: 0.05,
        to: 240 - i * 14,
        delay: i * 0.22,
        attack: 0.06,
      });
  },
  /** Blows on very old, hard wood. */
  hew: (s, j) => {
    s.noise(0.1, 620 * j, { q: 1.4, gain: 0.8 });
    s.tone(118 * j, 0.24, { type: 'triangle', gain: 0.7, to: 58 });
    s.tone(354 * j, 0.14, { gain: 0.12 });
  },
  crash: (s) => {
    s.noise(0.7, 380, { q: 0.6, gain: 1, type: 'lowpass' });
    s.tone(90, 0.45, { gain: 0.8, to: 38 });
    s.noise(0.3, 1800, { q: 0.8, gain: 0.3, delay: 0.05 });
  },
  crumble: (s) => {
    for (let i = 0; i < 5; i++) s.noise(0.12, pick(500, 1600), { gain: 0.5, delay: i * 0.05 });
    s.tone(110, 0.3, { gain: 0.6, to: 45 });
  },
  /** One load comes loose from a vein, and there is more in it. */
  crack: (s, j) => {
    for (let i = 0; i < 3; i++) s.noise(0.09, pick(700, 1900), { gain: 0.42, delay: i * 0.04 });
    s.tone(150, 0.16, { gain: 0.45, to: 70 });
    s.tone(1320 * j, 0.12, { type: 'triangle', gain: 0.1, delay: 0.05 });
  },
  /** Something comes out of the ground. */
  pluck: (s, j) => {
    s.tone(240 * j, 0.09, { type: 'triangle', gain: 0.4, to: 620 });
    s.noise(0.08, 2600 * j, { q: 0.8, gain: 0.25 });
  },
  /** Water from a can. */
  sprinkle: (s, j) => {
    for (let i = 0; i < 4; i++) s.noise(0.09, (2400 + i * 350) * j, { q: 1.2, gain: 0.2, delay: i * 0.07 });
  },
  snap: (s, j) => s.tone(880 * j, 0.035, { type: 'triangle', gain: 0.1 }),
  build: (s, j) => {
    s.tone(190 * j, 0.1, { type: 'triangle', gain: 0.5, to: 120 });
    s.noise(0.06, 1400, { gain: 0.4 });
    s.tone(520, 0.16, { gain: 0.15, to: 780, delay: 0.07 });
  },
  thud: (s, j) => {
    s.tone(130 * j, 0.14, { gain: 0.6, to: 60 });
    s.noise(0.08, 500, { gain: 0.4 });
  },
  /** A heavy cask that rolls away over stones. */
  roll: (s, j) => {
    s.tone(96 * j, 0.2, { gain: 0.6, to: 52 });
    s.noise(1, 190 * j, { q: 0.8, gain: 0.6, type: 'lowpass' });
    for (let i = 0; i < 7; i++)
      s.noise(0.05, pick(420, 620), { q: 2, gain: 0.34 - i * 0.04, delay: 0.06 + i * (0.08 + i * 0.012) });
  },
  /** One turn of a cask that somebody pushes. */
  trundle: (s, j) => {
    s.noise(0.22, 210 * j, { q: 0.8, gain: 0.3, type: 'lowpass' });
    s.noise(0.05, 480 * j, { q: 2, gain: 0.13, delay: 0.08 });
  },
  /** Wood against stone. */
  knock: (s, j) => {
    s.tone(165 * j, 0.13, { type: 'triangle', gain: 0.6, to: 82 });
    s.noise(0.07, 760 * j, { q: 1.6, gain: 0.5 });
  },
  /** Staves, hoops and all. */
  burst: (s, j) => {
    s.tone(120 * j, 0.28, { type: 'triangle', gain: 0.7, to: 46 });
    for (let i = 0; i < 6; i++)
      s.noise(0.08, pick(600, 1900), { q: 1.3, gain: 0.5 - i * 0.05, delay: i * 0.045 });
    s.tone(1420 * j, 0.3, { type: 'triangle', gain: 0.05, to: 1180, delay: 0.16 });
  },
  /** A stone plate goes down, and something locks under it. */
  plate: (s) => {
    s.noise(0.3, 260, { q: 0.8, gain: 0.7, type: 'lowpass' });
    s.tone(74, 0.3, { gain: 0.6, to: 48 });
    s.tone(1240, 0.24, { type: 'triangle', gain: 0.1, delay: 0.2 });
    s.noise(0.05, 2400, { gain: 0.3, delay: 0.2 });
  },
  /** A light jumps to the hand, and into a flower. */
  lightTaken: (s, j) => {
    [587, 880, 1175].forEach((f, i) =>
      s.tone(f * j, 0.4, { type: 'triangle', gain: 0.14, to: f * j * 1.06, delay: i * 0.05 }),
    );
    s.noise(0.3, 5200, { q: 1.4, gain: 0.07 });
  },
  lightGiven: (s, j) => {
    [1175, 880, 1319].forEach((f, i) =>
      s.tone(f * j, 0.55, { type: 'triangle', gain: 0.13, delay: i * 0.07 }),
    );
    s.tone(294 * j, 0.7, { gain: 0.16 });
  },
  lightGone: (s, j) => {
    s.tone(660 * j, 0.5, { type: 'triangle', gain: 0.1, to: 260 });
  },
  /** Roots that move. */
  rootsMove: (s, j) => {
    for (let i = 0; i < 4; i++)
      s.tone((130 + i * 16) * j, 0.11, { type: 'sawtooth', gain: 0.07, to: 96 * j, delay: 0.08 + i * 0.1 });
    s.noise(0.5, 340, { q: 0.9, gain: 0.3, type: 'lowpass', delay: 0.08 });
  },
  /** One bell for every sign of the chapel. */
  bellSun: (s) => bell(s, 523),
  bellMoon: (s) => bell(s, 392),
  bellStar: (s) => bell(s, 659),
  bellDrop: (s) => bell(s, 587),
  /** A bell that somebody stops with a hand. */
  bellWrong: (s) => {
    for (const f of [233, 247, 349]) s.tone(f, 0.32, { type: 'triangle', gain: 0.17, to: f * 0.94 });
    s.noise(0.06, 1400, { q: 1.4, gain: 0.3 });
  },
  /** Deep, and then the water runs. */
  bellTide: (s) => {
    bell(s, 294);
    s.noise(1.5, 520, { q: 0.7, gain: 0.42, type: 'lowpass', delay: 0.15 });
    for (let i = 0; i < 7; i++)
      s.tone(pick(300, 560), 0.12, { gain: 0.07, to: pick(620, 900), delay: 0.25 + i * 0.13 });
  },
  /** The whole hall hears it. */
  bellAlarm: (s) => {
    bell(s, 196, 1.5);
    s.tone(98, 1.8, { gain: 0.4 });
    s.noise(0.08, 2600, { gain: 0.4 });
  },
  /** Gold that turns on a stone, and glass that sings. */
  lensTurns: (s, j) => {
    for (let i = 0; i < 4; i++) s.noise(0.04, 2100 * j, { q: 2.5, gain: 0.3, delay: i * 0.055 });
    s.tone(880 * j, 0.45, { gain: 0.1, to: 1175 * j, delay: 0.05 });
    s.tone(1760 * j, 0.35, { gain: 0.04, to: 2350 * j, delay: 0.1 });
  },
  lensSwings: (s, j) => {
    s.noise(0.5, 420 * j, { q: 0.8, gain: 0.5, type: 'lowpass' });
    for (let i = 0; i < 7; i++) s.noise(0.04, 1700 * j, { q: 2.5, gain: 0.28, delay: i * 0.06 });
    s.tone(440 * j, 0.9, { type: 'triangle', gain: 0.16, to: 880 * j });
    s.tone(1320 * j, 0.7, { gain: 0.06, to: 1760 * j, delay: 0.1 });
  },
  lockLit: (s) => {
    [784, 1175, 1568, 2349].forEach((f, i) => s.tone(f, 0.7, { gain: 0.11 - i * 0.02, delay: i * 0.06 }));
  },
  /** It runs down, and drips. */
  amberMelts: (s, j) => {
    s.noise(0.9, 900 * j, { q: 0.7, gain: 0.3, type: 'lowpass' });
    s.noise(0.7, 4800, { q: 0.9, gain: 0.1 });
    for (let i = 0; i < 6; i++)
      s.tone(pick(240, 420), 0.12, { gain: 0.16, to: pick(130, 200), delay: 0.12 + i * 0.1 });
  },
  amberGrows: (s, j) => {
    for (let i = 0; i < 6; i++)
      s.tone((520 + i * 130) * j, 0.1, { type: 'triangle', gain: 0.12, delay: i * 0.05 });
    s.noise(0.3, 2600, { q: 1.2, gain: 0.2, delay: 0.2 });
  },
  burns: (s, j) => {
    s.noise(0.28, 3300 * j, { q: 0.9, gain: 0.22 });
    s.noise(0.2, 620, { q: 0.7, gain: 0.22, type: 'lowpass' });
  },
  /** A warm chord above a fire. */
  campfire: (s) => {
    for (let i = 0; i < 8; i++)
      s.noise(0.05, pick(900, 2600), { q: 1.5, gain: 0.22, delay: i * pick(0.1, 0.16) });
    [262, 330, 392, 523].forEach((f, i) =>
      s.tone(f, 1.3, { type: 'triangle', gain: 0.13, delay: 0.1 + i * 0.13 }),
    );
  },
  drum: (s, j) => {
    s.tone(104 * j, 0.22, { gain: 0.6, to: 54 });
    s.noise(0.06, 420 * j, { q: 1.2, gain: 0.3 });
  },
  /** Somebody who was never there. */
  ghosts: (s, j) => {
    [740, 622, 880].forEach((f, i) => s.tone(f * j, 0.5, { gain: 0.1, to: f * j * 0.6, delay: i * 0.06 }));
    s.noise(0.5, 3200, { q: 1, gain: 0.1 });
  },
  solved: (s) => {
    [392, 523, 659, 784, 1047].forEach((f, i) => {
      s.tone(f, 0.5, { type: 'triangle', gain: 0.16, delay: 0.25 + i * 0.09 });
      s.tone(f * 2, 0.35, { gain: 0.05, delay: 0.25 + i * 0.09 });
    });
    s.noise(0.8, 240, { q: 0.6, gain: 0.4, type: 'lowpass', delay: 0.55 });
  },
  forge: (s) => {
    s.tone(1900, 0.35, { type: 'triangle', gain: 0.16, to: 1700 });
    s.tone(2600, 0.5, { gain: 0.08 });
    s.noise(0.05, 4000, { gain: 0.4 });
  },
  /** On gold: the anvil sings. */
  ring: (s, j) => {
    s.noise(0.05, 4200, { gain: 0.5 });
    s.tone(1318 * j, 0.9, { type: 'triangle', gain: 0.16 });
    s.tone(1976 * j, 1.1, { gain: 0.1 });
    s.tone(3322 * j, 0.7, { gain: 0.05 });
    s.tone(160, 0.12, { type: 'triangle', gain: 0.4, to: 90 });
  },
  /** On metal that is too cold or still dark. */
  clank: (s, j) => {
    s.tone(720 * j, 0.12, { type: 'square', gain: 0.05, to: 560 });
    s.noise(0.07, 2200, { q: 1.4, gain: 0.45 });
    s.tone(140, 0.1, { type: 'triangle', gain: 0.35, to: 80 });
  },
  fire: (s) => {
    s.noise(0.35, 700, { q: 0.6, gain: 0.3 });
    s.noise(0.2, 2400, { gain: 0.12, delay: 0.05 });
  },

  plop: (s, j) => {
    s.tone(420 * j, 0.12, { gain: 0.3, to: 180 });
    s.noise(0.12, 1500, { gain: 0.12 });
  },
  splash: (s, j) => {
    s.noise(0.32, 1700 * j, { q: 0.7, gain: 0.45 });
    s.tone(300 * j, 0.16, { gain: 0.3, to: 620 });
  },
  thunder: (s, j) => {
    s.noise(0.25, 900 * j, { q: 0.5, gain: 0.5, type: 'lowpass' });
    for (const [length, frequency, delay, gain] of [
      [1.1, 240, 0.05, 1],
      [1.8, 130, 0.35, 1],
      [2.6, 90, 0.9, 0.8],
    ] as const)
      s.noise(length, frequency * j, { q: 0.6, gain, type: 'lowpass', delay });
    s.tone(62 * j, 1.4, { gain: 0.4, to: 32 });
  },
  rumble: (s, j) => {
    s.noise(2.4, 130 * j, { q: 0.6, gain: 0.7, type: 'lowpass' });
    s.noise(1.8, 85, { q: 0.6, gain: 0.6, type: 'lowpass', delay: 0.6 });
  },
  dig: (s, j) => {
    s.noise(0.16, 1300 * j, { q: 0.8, gain: 0.5 });
    s.noise(0.22, 480, { q: 0.7, gain: 0.5, delay: 0.14 });
  },
  chest: (s) => {
    s.tone(140, 0.4, { type: 'sawtooth', gain: 0.05, to: 320 });
    s.noise(0.1, 900, { gain: 0.4 });
    [784, 988, 1175, 1568].forEach((f, i) => s.tone(f, 0.4, { gain: 0.14, delay: 0.22 + i * 0.07 }));
  },
  bell: (s) => {
    for (const delay of [0, 0.28]) {
      s.tone(1320, 0.9, { gain: 0.13, delay });
      s.tone(1980, 0.5, { gain: 0.05, delay });
    }
  },
  eat: (s) => {
    for (const delay of [0, 0.16, 0.32]) s.noise(0.07, 900, { q: 1.4, gain: 0.4, delay });
    s.tone(523, 0.3, { type: 'triangle', gain: 0.16, to: 784, delay: 0.45 });
  },
  leap: (s) => {
    s.noise(0.3, 700, { q: 0.7, gain: 0.22 });
    s.tone(180, 0.28, { type: 'triangle', gain: 0.2, to: 420 });
  },
  magic: (s, j) => {
    for (const [i, f] of [622, 784, 1109].entries())
      s.tone(f * j, 0.4, { gain: 0.1, to: f * j * 0.7, delay: i * 0.05 });
    s.noise(0.35, 3200, { q: 1.5, gain: 0.12 });
  },
  part: (s) => {
    s.tone(784, 0.14, { type: 'triangle', gain: 0.22 });
    s.tone(1175, 0.18, { type: 'triangle', gain: 0.2, delay: 0.07 });
    s.tone(1568, 0.36, { gain: 0.14, delay: 0.14 });
  },
  swing: (s) => s.noise(0.14, 1100, { q: 0.7, gain: 0.16 }),
  hit: (s) => {
    s.noise(0.1, 700, { q: 0.8, gain: 0.8 });
    s.tone(120, 0.14, { gain: 0.6, to: 60 });
  },
  bones: (s, j) => {
    for (let i = 0; i < 4; i++)
      s.tone(pick(500, 900) * j, 0.05, { type: 'square', gain: 0.05, to: 300, delay: i * 0.045 });
    s.noise(0.15, 1400, { gain: 0.3 });
  },
  hurt: (s) => {
    s.tone(260, 0.25, { type: 'sawtooth', gain: 0.12, to: 90 });
    s.noise(0.12, 400, { gain: 0.4 });
  },
  warn: (s) => s.tone(620, 0.12, { type: 'square', gain: 0.035, to: 560 }),
  moo: (s, j) => {
    s.tone(118 * j, 0.85, { type: 'sawtooth', gain: 0.045, to: 98 * j, attack: 0.16 });
    s.tone(165 * j, 0.85, { type: 'triangle', gain: 0.15, to: 124 * j, attack: 0.16 });
    s.tone(236 * j, 0.5, { gain: 0.05, to: 330 * j, attack: 0.1 });
  },
  baa: (s, j) => {
    // The voice of a sheep trembles.
    for (let i = 0; i < 6; i++)
      s.tone((i % 2 ? 392 : 438) * j, 0.11, {
        type: 'sawtooth',
        gain: 0.05 - i * 0.005,
        to: (i % 2 ? 430 : 400) * j,
        attack: 0.02,
        delay: i * 0.085,
      });
    s.tone(415 * j, 0.55, { type: 'triangle', gain: 0.08, to: 372 * j, attack: 0.04 });
  },
  cluck: (s, j) => {
    for (const [at, pitch] of [
      [0, 620],
      [0.13, 590],
      [0.26, 760],
    ] as const)
      s.tone(pitch * j, at > 0.2 ? 0.16 : 0.07, {
        type: 'triangle',
        gain: 0.1,
        to: pitch * (at > 0.2 ? 1.35 : 0.72) * j,
        attack: 0.008,
        delay: at,
      });
  },
  /** A hen that is startled, with its wings. */
  flap: (s, j) => {
    for (let i = 0; i < 5; i++) s.noise(0.05, (900 + i * 70) * j, { q: 1.1, gain: 0.3, delay: i * 0.062 });
    for (const [at, pitch] of [
      [0.02, 820],
      [0.14, 980],
      [0.25, 760],
    ] as const)
      s.tone(pitch * j, 0.1, { type: 'triangle', gain: 0.1, to: pitch * 1.25 * j, attack: 0.008, delay: at });
  },
  /** A rope through the air. */
  lasso: (s, j) => {
    for (let i = 0; i < 3; i++)
      s.noise(0.16, (620 + i * 190) * j, { q: 1.5, gain: 0.34 - i * 0.05, delay: i * 0.13 });
  },
  /** Milk in a bucket. */
  squirt: (s, j) => {
    for (let i = 0; i < 3; i++) s.noise(0.13, (1700 + i * 260) * j, { q: 2.2, gain: 0.26, delay: i * 0.24 });
  },
  /** A foot in the grass. */
  step: (s, j) => {
    s.noise(0.11, 1900 * j, { q: 0.6, gain: 0.42 });
    s.tone(88 * j, 0.08, { gain: 0.5, to: 52 });
    s.noise(0.09, 3400 * j, { q: 0.8, gain: 0.16, delay: 0.05 });
  },
  /** A dry twig below a foot. */
  twig: (s, j) => {
    s.noise(0.05, 3200 * j, { q: 1.6, gain: 1 });
    s.tone(1250 * j, 0.05, { type: 'square', gain: 0.07, to: 420 });
    s.noise(0.09, 1500 * j, { q: 1.2, gain: 0.5, delay: 0.045 });
  },
  /** Somebody goes into a bush, or something does. */
  rustle: (s, j) => {
    for (const [i, gain] of [0.2, 0.3, 0.16, 0.1].entries())
      s.noise(0.15, (3600 + i * 500) * j, { q: 0.7, gain, delay: i * 0.085 });
  },
  hoof: (s, j) => {
    for (const [i, delay] of [0, 0.16, 0.42, 0.57].entries()) {
      s.noise(0.07, 620 * j, { q: 0.9, gain: 0.34, delay });
      s.tone((i % 2 ? 128 : 150) * j, 0.11, { gain: 0.5, to: 62, delay });
    }
  },
  gallop: (s, j) => {
    for (let i = 0; i < 9; i++) {
      const delay = i * 0.115 + (i % 3) * 0.02;
      s.tone((120 + (i % 3) * 18) * j, 0.1, { gain: 0.55 - i * 0.045, to: 55, delay });
      s.noise(0.07, 540 * j, { gain: 0.36 - i * 0.03, delay });
    }
  },
  snort: (s, j) => {
    s.noise(0.2, 820 * j, { q: 1.3, gain: 0.55 });
    s.noise(0.26, 560 * j, { q: 1.6, gain: 0.45, delay: 0.17 });
  },
  /** A deer that saw somebody barks once, and everybody runs. */
  bark: (s, j) => {
    s.tone(430 * j, 0.2, { type: 'sawtooth', gain: 0.13, to: 250 * j, attack: 0.012 });
    s.noise(0.18, 1000 * j, { q: 1.2, gain: 0.5 });
  },
  /** The string of a bow, pulled and let go. */
  pull: (s) => {
    s.tone(92, 0.5, { type: 'sawtooth', gain: 0.03, to: 168, attack: 0.08 });
    s.noise(0.42, 900, { q: 5, gain: 0.1 });
  },
  loose: (s, j) => {
    s.tone(210 * j, 0.22, { type: 'triangle', gain: 0.4, to: 96 });
    s.noise(0.24, 2600 * j, { q: 0.9, gain: 0.34, delay: 0.02 });
  },
  /** One beat: somebody looks up. */
  notice: (s) => {
    s.tone(74, 0.2, { gain: 0.8, to: 46 });
    s.tone(587, 0.34, { type: 'triangle', gain: 0.1, to: 554, delay: 0.02, attack: 0.02 });
  },
  hunt: (s) => {
    for (const [f, delay] of [
      [196, 0],
      [294, 0.2],
      [392, 0.42],
    ] as const) {
      s.tone(f, 0.62, { type: 'triangle', gain: 0.17, delay, attack: 0.05 });
      s.tone(f * 2, 0.5, { gain: 0.05, delay, attack: 0.05 });
    }
  },
  spirit: (s) =>
    [659, 988, 1319, 1976, 1568].forEach((f, i) => {
      s.tone(f, 1.5, { gain: 0.11, delay: i * 0.19, attack: 0.05 });
      s.tone(f * 1.005, 1.3, { type: 'triangle', gain: 0.05, delay: i * 0.19, attack: 0.05 });
    }),
  horn: (s) => {
    s.tone(147, 1.1, { type: 'sawtooth', gain: 0.08, to: 139, attack: 0.12 });
    s.tone(220, 1.1, { type: 'triangle', gain: 0.2, to: 208, attack: 0.12 });
  },
  roar: (s) => {
    s.tone(95, 1.1, { type: 'sawtooth', gain: 0.22, to: 48, attack: 0.08 });
    s.noise(1, 240, { q: 0.8, gain: 0.9, type: 'lowpass' });
  },

  perfect: (s) => {
    s.tone(880, 0.13, { type: 'triangle', gain: 0.25 });
    s.tone(1320, 0.22, { type: 'triangle', gain: 0.22, delay: 0.05 });
  },
  gem: (s) => {
    s.tone(1175, 0.12, { gain: 0.18 });
    s.tone(1760, 0.25, { gain: 0.16, delay: 0.06 });
  },
  coin: (s) => {
    s.tone(1568, 0.07, { type: 'triangle', gain: 0.2 });
    s.tone(2093, 0.28, { type: 'triangle', gain: 0.16, delay: 0.06 });
    s.tone(1760, 0.2, { type: 'triangle', gain: 0.1, delay: 0.13 });
  },
  level: (s) =>
    [523, 659, 784, 1047].forEach((f, i) =>
      s.tone(f, 0.32, { type: 'triangle', gain: 0.22, delay: i * 0.08 }),
    ),
  lullaby: (s) =>
    [659, 523, 440, 330].forEach((f, i) => s.tone(f, 1.1, { gain: 0.14, delay: i * 0.42, attack: 0.05 })),
  morning: (s) =>
    [523, 659, 784, 1047, 784].forEach((f, i) =>
      s.tone(f, 0.45, { type: 'triangle', gain: 0.16, delay: i * 0.16, attack: 0.02 }),
    ),
  fanfare: (s) => {
    [392, 523, 659, 784].forEach((f, i) => s.tone(f, 0.22, { type: 'triangle', gain: 0.2, delay: i * 0.12 }));
    for (const f of [1047, 784, 659]) s.tone(f, 0.9, { type: 'triangle', gain: 0.2, delay: 0.52 });
  },
  portal: (s) => {
    s.tone(196, 1.2, { gain: 0.3, to: 784, attack: 0.2 });
    s.tone(294, 1.2, { type: 'triangle', gain: 0.1, to: 1175, delay: 0.08, attack: 0.2 });
  },
} satisfies Record<string, (synth: Synth, j: number) => void>;
export type SoundCue = keyof typeof CUES;

/** A pentatonic scale: whatever is played after each other sounds good. */
const SCALE = [0, 2, 4, 7, 9];

export class AudioEngine {
  private synth: Synth | null = null;
  private music: Music | null = null;
  private levels = { sound: 1, music: 1 };
  private hushed = false;
  private mood: Mood = 'home';
  private readonly lastPlayed = new Map<SoundCue, number>();
  private streak = { length: 0, at: -1 };

  /** Browsers only start audio inside a user gesture. Safe to call on every tap. */
  unlock(): void {
    if (!this.synth) {
      this.synth = new Synth();
      this.music = new Music(this.synth);
      this.music.play(this.mood);
      this.mix();
    }
    this.synth.resume();
  }
  suspend(): void {
    this.synth?.suspend();
  }
  resume(): void {
    this.synth?.resume();
  }
  /** 0 is silent, and 1 as loud as it was made to be. */
  setLevels(levels: { sound: number; music: number }): void {
    this.levels = levels;
    this.mix();
  }
  /** The music steps back for somebody who has to listen. */
  hush(on: boolean): void {
    this.hushed = on;
    this.mix();
  }
  private mix(): void {
    const { sound, music } = this.levels;
    this.synth?.setLevels({ sound, music: music * (this.hushed ? 0.3 : 1) });
  }

  /** Something in the world: from the left or the right, -1 to 1, and softer when it is far, 0 to 1. */
  playFrom(cue: SoundCue, side: number, loud: number): void {
    this.synth?.from(side, loud, () => this.play(cue));
  }
  play(cue: SoundCue): void {
    const { synth } = this;
    if (!synth?.running) return;
    // Two of the same cue in one frame only add up to a louder click.
    if (synth.time - (this.lastPlayed.get(cue) ?? -1) < 0.03) return;
    this.lastPlayed.set(cue, synth.time);
    CUES[cue](synth, pick(0.93, 1.07));
  }
  /** Picking up many things in a row climbs a scale. */
  playPickup(): void {
    const { synth, streak } = this;
    if (!synth?.running) return;
    streak.length = synth.time - streak.at < 0.7 ? Math.min(streak.length + 1, 14) : 0;
    streak.at = synth.time;
    const step = SCALE[streak.length % SCALE.length]! / 12 + Math.floor(streak.length / SCALE.length);
    synth.tone(523 * 2 ** step, 0.12, { type: 'triangle', gain: 0.2 });
    synth.tone(1046 * 2 ** step, 0.08, { gain: 0.06 });
  }

  setMood(mood: Mood): void {
    this.mood = mood;
    this.music?.play(mood);
  }
  /** 0 is calm, 1 is a hard fight. */
  setHeat(heat: number): void {
    if (this.music) this.music.heat = heat;
  }
  /** How hard it storms, 0 to 1. Call often. */
  setStorm(power: number, indoors: boolean): void {
    this.synth?.weather(power, indoors);
  }
  /** Call often: it writes the music for the coming moment. */
  update(night: boolean): void {
    if (this.levels.music) this.music?.update(night);
  }
}

export const audio = new AudioEngine();
