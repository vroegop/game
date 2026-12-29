/**
 * Audio engine with two buses. The game asks for named cues and never touches Web Audio itself.
 * KayKit has no sound, so every cue is synthesized for now. To use a recording instead, load it
 * into a buffer and play it from the same cue name; no caller has to change.
 */
export type SoundCue = 'tap' | 'back' | 'toggle' | 'step' | 'spark' | 'cast' | 'cheer' | 'pop' | 'combo';

interface Tone {
  type: OscillatorType;
  /** Start and end frequency in Hz. */
  from: number;
  to: number;
  length: number;
  gain: number;
  delay?: number;
}

const tone = (
  type: OscillatorType,
  from: number,
  to: number,
  length: number,
  gain: number,
  delay = 0,
): Tone => ({ type, from, to, length, gain, delay });

const CUES: Record<SoundCue, Tone[]> = {
  tap: [tone('triangle', 420, 640, 0.07, 0.3)],
  back: [tone('triangle', 520, 320, 0.08, 0.25)],
  toggle: [tone('triangle', 500, 500, 0.04, 0.22), tone('triangle', 750, 750, 0.06, 0.22, 0.05)],
  step: [tone('sine', 190, 120, 0.09, 0.3)],
  spark: [tone('sine', 880, 1320, 0.12, 0.2), tone('triangle', 1760, 1760, 0.16, 0.06, 0.03)],
  cast: [
    tone('sine', 523, 523, 0.3, 0.14),
    tone('sine', 784, 784, 0.35, 0.12, 0.06),
    tone('sine', 1047, 1568, 0.5, 0.12, 0.12),
  ],
  cheer: [
    tone('triangle', 523, 523, 0.12, 0.2),
    tone('triangle', 659, 659, 0.12, 0.2, 0.1),
    tone('triangle', 784, 784, 0.28, 0.2, 0.2),
  ],
  pop: [tone('sine', 300, 700, 0.09, 0.3)],
  combo: [tone('triangle', 659, 659, 0.1, 0.2), tone('triangle', 988, 988, 0.3, 0.2, 0.08)],
};

export class AudioEngine {
  private context: AudioContext | null = null;
  private sound: GainNode | null = null;
  private music: GainNode | null = null;
  private volumes = { sound: 1, music: 1 };
  private lastPlayed = new Map<SoundCue, number>();

  /** Browsers only start audio inside a user gesture. Safe to call on every tap. */
  unlock(): void {
    if (!this.context) {
      const context = new AudioContext({ latencyHint: 'interactive' });
      const limiter = context.createDynamicsCompressor();
      limiter.connect(context.destination);
      this.sound = context.createGain();
      this.music = context.createGain();
      this.sound.connect(limiter);
      this.music.connect(limiter);
      this.context = context;
      this.applyVolumes(0);
      this.startCampfire(context, this.music);
    }
    if (this.context.state !== 'running') void this.context.resume();
  }

  suspend(): void {
    void this.context?.suspend();
  }

  resume(): void {
    void this.context?.resume();
  }

  setEnabled(options: { sound: boolean; music: boolean }): void {
    this.volumes = { sound: options.sound ? 1 : 0, music: options.music ? 1 : 0 };
    this.applyVolumes(0.05);
  }

  /** `pitch` shifts a cue, for example to climb with a combo. */
  play(cue: SoundCue, pitch = 1): void {
    const { context, sound } = this;
    if (!context || !sound || context.state !== 'running' || this.volumes.sound === 0) return;
    const now = context.currentTime;
    // Two of the same cue in one frame only add up to a louder click.
    if (now - (this.lastPlayed.get(cue) ?? -1) < 0.03) return;
    this.lastPlayed.set(cue, now);
    for (const t of CUES[cue]) {
      const start = now + (t.delay ?? 0);
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = t.type;
      osc.frequency.setValueAtTime(t.from * pitch, start);
      osc.frequency.exponentialRampToValueAtTime(t.to * pitch, start + t.length);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(t.gain, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + t.length);
      osc.connect(gain).connect(sound);
      osc.start(start);
      osc.stop(start + t.length + 0.02);
    }
  }

  private applyVolumes(fade: number): void {
    if (!this.context) return;
    const now = this.context.currentTime;
    this.sound?.gain.setTargetAtTime(this.volumes.sound * 0.7, now, fade || 0.001);
    this.music?.gain.setTargetAtTime(this.volumes.music * 0.5, now, fade || 0.001);
  }

  /** A looped campfire: low rumble plus random crackles. Placeholder for real music. */
  private startCampfire(context: AudioContext, bus: GainNode): void {
    const seconds = 6;
    const rate = context.sampleRate;
    const buffer = context.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    let low = 0;
    let crackle = 0;
    for (let i = 0; i < data.length; i++) {
      const noise = Math.random() * 2 - 1;
      low += (noise - low) * 0.02;
      if (Math.random() < 14 / rate) crackle = 0.2 + Math.random() * 0.5;
      crackle *= 0.996;
      data[i] = low * 0.7 + noise * crackle * 0.35;
    }
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(bus);
    source.start();
  }
}

export const audio = new AudioEngine();
