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
  private storm: ReturnType<Synth['startStorm']> | null = null;
  /** Where effects go while they are placed. */
  private place: AudioNode | null = null;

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
  /** 1 is as loud as everything was made to be. */
  setLevels({ sound, music }: { sound: number; music: number }): void {
    this.sound.gain.setTargetAtTime(0.5 * sound, this.time, 0.04);
    this.music.gain.setTargetAtTime(0.32 * music, this.time, 0.3);
  }

  /** Plays what `make` makes from a side, -1 to 1, and as loud as something at that distance, 0 to 1. */
  from(side: number, loud: number, make: () => void): void {
    if (!this.running) return;
    const { context } = this;
    const pan = context.createStereoPanner();
    const volume = context.createGain();
    pan.pan.value = side;
    volume.gain.value = loud;
    volume.connect(pan).connect(this.sound);
    this.place = volume;
    make();
    this.place = null;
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
    oscillator.connect(volume).connect(bus === 'sound' ? (this.place ?? this.sound) : this.music);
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
    source
      .connect(filter)
      .connect(volume)
      .connect(this.place ?? this.sound);
    source.start(start, Math.random() * 0.4);
    source.stop(start + length + 0.02);
  }

  /** Rain and wind that go on. `power` is how hard, 0 to 1, and a roof keeps out the high tones. */
  weather(power: number, indoors: boolean): void {
    if (!this.running || (!this.storm && !power)) return;
    this.storm ??= this.startStorm();
    const { rain, wind, roof } = this.storm;
    const glide = (param: AudioParam, to: number) => param.setTargetAtTime(to, this.time, 0.5);
    // Wind comes before the rain.
    glide(rain.gain, 0.34 * Math.max(0, power - 0.25));
    glide(wind.gain, 0.5 * power);
    glide(roof.frequency, indoors ? 620 : 7000);
  }
  private startStorm() {
    const { context } = this;
    const loop = (type: BiquadFilterType, frequency: number, q: number, rate: number) => {
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const volume = context.createGain();
      source.buffer = this.hiss;
      source.loop = true;
      source.playbackRate.value = rate;
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = q;
      volume.gain.value = 0;
      source.connect(filter).connect(volume);
      source.start();
      return { volume, filter };
    };
    const roof = context.createBiquadFilter();
    roof.type = 'lowpass';
    roof.connect(this.sound);
    const { volume: rain } = loop('highpass', 1800, 0.4, 1);
    const { volume: wind, filter: howl } = loop('bandpass', 420, 2.2, 0.5);
    rain.connect(roof);
    wind.connect(roof);
    // Two slow waves make the wind rise and fall without a pattern.
    for (const [speed, depth] of [
      [0.13, 170],
      [0.31, 90],
    ] as const) {
      const wave = context.createOscillator();
      const amount = context.createGain();
      wave.frequency.value = speed;
      amount.gain.value = depth;
      wave.connect(amount).connect(howl.frequency);
      wave.start();
    }
    return { rain, wind, roof };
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
