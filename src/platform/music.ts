import type { Synth } from './synth';

export type Mood = 'home' | 'dungeon';
interface Tune {
  /** Seconds per step, eight steps to a chord. */
  beat: number;
  chords: number[][];
  /** Notes for the melody, in half tones above A3. */
  scale: number[];
  density: number;
  voice: OscillatorType;
}
const TUNES: Record<Mood, Tune> = {
  home: {
    beat: 0.42,
    chords: [
      [0, 7, 12, 16],
      [5, 9, 12, 17],
      [-3, 4, 9, 12],
      [-5, 2, 7, 11],
    ],
    scale: [12, 14, 16, 19, 21, 24, 26, 28],
    density: 0.5,
    voice: 'triangle',
  },
  dungeon: {
    beat: 0.34,
    chords: [
      [-12, 0, 3, 7],
      [-12, 0, 3, 7],
      [-16, -4, 0, 8],
      [-14, -2, 2, 5],
    ],
    scale: [12, 15, 17, 19, 22, 24],
    density: 0.36,
    voice: 'sine',
  },
};
const hertz = (note: number) => 220 * 2 ** (note / 12);
/** Seconds of music that are written ahead. */
const AHEAD = 0.25;

/** Plays chords from a fixed row, with a melody that wanders over the scale. */
export class Music {
  heat = 0;
  private readonly synth: Synth;
  private mood: Mood = 'home';
  private step = 0;
  private nextAt = 0;
  private note = 3;

  constructor(synth: Synth) {
    this.synth = synth;
  }
  play(mood: Mood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    this.step = 0;
    this.nextAt = 0;
  }
  update(night: boolean): void {
    const { synth } = this;
    if (!synth.running) return;
    // After a pause, go on from now.
    if (this.nextAt < synth.time - 1) this.nextAt = synth.time + 0.1;
    while (this.nextAt < synth.time + AHEAD) {
      this.write(Math.max(0, this.nextAt - synth.time), night);
      this.nextAt += TUNES[this.mood].beat;
      this.step += 1;
    }
  }

  private write(delay: number, night: boolean): void {
    const { synth, mood, heat } = this;
    const { beat, chords, scale, density, voice } = TUNES[mood];
    const bus = 'music';
    const inBar = this.step % 8;
    const chord = chords[Math.floor(this.step / 8) % chords.length]!;
    if (inBar === 0)
      chord.forEach((note, i) =>
        synth.tone(hertz(note), beat * 9, {
          gain: 0.1 - i * 0.012,
          delay: delay + i * 0.03,
          attack: 0.5,
          bus,
        }),
      );
    if (inBar % 4 === 0)
      synth.tone(hertz(chord[0]! - 12), beat * 3, { type: 'triangle', gain: 0.17, delay, attack: 0.02, bus });
    if (Math.random() < density * (inBar % 2 ? 0.6 : 1) * (night ? 0.7 : 1)) {
      const leap = [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]!;
      this.note = Math.min(scale.length - 1, Math.max(0, this.note + leap));
      const note = scale[this.note]!;
      synth.tone(hertz(note), 0.7, { type: voice, gain: 0.12, delay, attack: 0.006, bus });
      synth.tone(hertz(note + 12), 0.35, { gain: 0.035, delay, bus });
    }
    if (mood === 'dungeon') {
      if (inBar === 0 || (inBar === 5 && heat > 0.3))
        synth.tone(82, 0.3, { gain: 0.34 + heat * 0.2, to: 40, delay, bus });
      if (heat > 0.55 && inBar % 2)
        synth.tone(190, 0.08, { type: 'triangle', gain: 0.12, to: 110, delay, bus });
    } else if (Math.random() < 0.05) this.animal(delay, night);
  }
  /** Birds by day, crickets at night. */
  private animal(delay: number, night: boolean): void {
    const { synth } = this;
    if (night) {
      for (let i = 0; i < 5; i++)
        synth.tone(4200, 0.03, { gain: 0.022, delay: delay + i * 0.055, bus: 'music' });
      return;
    }
    const pitch = 1900 + Math.random() * 1000;
    for (let i = 0; i < 3; i++) {
      const from = pitch * (0.9 + Math.random() * 0.3);
      const to = pitch * (1 + Math.random() * 0.4);
      synth.tone(from, 0.09, { gain: 0.03, to, delay: delay + i * 0.12, bus: 'music' });
    }
  }
}
