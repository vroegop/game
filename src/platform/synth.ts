export interface ToneOptions {
  type?: OscillatorType;
  gain?: number;
  /** Glides to this frequency. */
  to?: number;
  delay?: number;
  attack?: number;
  bus?: 'sound' | 'music';
}
interface NoiseOptions {
  q?: number;
  gain?: number;
  type?: BiquadFilterType;
  delay?: number;
}

/** Two instruments, a tone and a noise, on two buses. */
export class Synth {
  private readonly context = new AudioContext({ latencyHint: 'interactive' });
  private readonly sound: GainNode;
  private readonly music: GainNode;
  private readonly hiss: AudioBuffer;

  constructor() {
    const { context } = this;
    const limiter = context.createDynamicsCompressor();
    limiter.connect(context.destination);
    this.sound = context.createGain();
    this.music = context.createGain();
    this.sound.connect(limiter);
    this.music.connect(limiter);
    this.addEcho(limiter);
    this.hiss = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = this.hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  get time(): number {
    return this.context.currentTime;
  }
  get running(): boolean {
    return this.context.state === 'running';
  }
  resume(): void {
    if (!this.running) this.context.resume().catch(() => undefined);
  }
  suspend(): void {
    this.context.suspend().catch(() => undefined);
  }
  setLevels({ sound, music }: { sound: boolean; music: boolean }): void {
    this.sound.gain.setTargetAtTime(sound ? 0.5 : 0, this.time, 0.04);
    this.music.gain.setTargetAtTime(music ? 0.32 : 0, this.time, 0.3);
  }

  tone(frequency: number, length: number, options: ToneOptions = {}): void {
    if (!this.running) return;
    const { type = 'sine', gain = 0.3, to, delay = 0, attack = 0.004, bus = 'sound' } = options;
    const start = this.time + delay;
    const end = start + length;
    const oscillator = this.context.createOscillator();
    const volume = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (to) oscillator.frequency.exponentialRampToValueAtTime(to, end);
    volume.gain.setValueAtTime(0.0001, start);
    volume.gain.exponentialRampToValueAtTime(gain, start + attack);
    volume.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(volume).connect(this[bus]);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
  noise(length: number, frequency: number, options: NoiseOptions = {}): void {
    if (!this.running) return;
    const { q = 1, gain = 0.4, type = 'bandpass', delay = 0 } = options;
    const start = this.time + delay;
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const volume = this.context.createGain();
    source.buffer = this.hiss;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    volume.gain.setValueAtTime(gain, start);
    volume.gain.exponentialRampToValueAtTime(0.001, start + length);
    source.connect(filter).connect(volume).connect(this.sound);
    source.start(start, Math.random() * 0.4);
    source.stop(start + length + 0.02);
  }

  /** A little echo gives the music some room. */
  private addEcho(out: AudioNode): void {
    const { context, music } = this;
    const echo = context.createDelay(1);
    const again = context.createGain();
    const soft = context.createBiquadFilter();
    const wet = context.createGain();
    echo.delayTime.value = 0.36;
    again.gain.value = 0.34;
    wet.gain.value = 0.4;
    soft.type = 'lowpass';
    soft.frequency.value = 2400;
    music.connect(echo);
    echo.connect(soft).connect(again).connect(echo);
    soft.connect(wet).connect(out);
  }
}
