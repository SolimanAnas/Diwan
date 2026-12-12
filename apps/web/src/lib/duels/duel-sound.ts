/**
 * Tactile, strictly non-musical foley for the duel room (parchment, wood, quill, wax seal,
 * leather, hourglass sand), plus two spoken cues. Real clips from `/sounds/duel/` are used when the manifest lists
 * them; otherwise each cue is synthesised from filtered noise bursts only. There are no
 * oscillators anywhere in this file: nothing here can produce a pitched tone.
 */

export type DuelSoundEvent =
  | 'matchStart'
  | 'turnReady'
  | 'micStop'
  | 'verseVerified'
  | 'versePending'
  | 'opponentVerse'
  | 'mistake'
  | 'countdownWarning'
  | 'countdownTick'
  | 'timeExpired'
  | 'win'
  | 'lose';

const MUTE_KEY = 'diwan_duel_sound_muted';
const BASE = '/sounds/duel';
const MASTER_GAIN = 0.65;

/** Target length in ms (also how long `whenIdle` waits for a synthesised cue). */
const DURATION: Record<DuelSoundEvent, number> = {
  matchStart: 450,
  turnReady: 100,
  micStop: 140,
  verseVerified: 240,
  versePending: 220,
  opponentVerse: 180,
  mistake: 200,
  countdownWarning: 0,
  countdownTick: 75,
  timeExpired: 240,
  win: 650,
  lose: 480,
};

const HAPTIC: Record<DuelSoundEvent, number[]> = {
  matchStart: [20, 40, 25],
  turnReady: [15],
  micStop: [10],
  verseVerified: [25],
  versePending: [12, 30, 12],
  opponentVerse: [12],
  mistake: [35, 35, 35],
  countdownWarning: [],
  countdownTick: [8],
  timeExpired: [50, 30, 50],
  win: [25, 45, 25, 45, 50],
  lose: [60],
};

const COOLDOWN: Partial<Record<DuelSoundEvent, number>> = { countdownTick: 700 };
const DEFAULT_COOLDOWN = 120;

interface Hit {
  /** Start, seconds from the cue's start. */
  at: number;
  dur: number;
  filter: BiquadFilterType;
  f0: number;
  /** Optional end frequency of an exponential sweep. */
  f1?: number;
  /** Kept low (<= 2.5): a high Q on noise starts to sound pitched. */
  q: number;
  gain: number;
  attack?: number;
  color?: 'white' | 'pink';
}

const RECIPES: Record<DuelSoundEvent, Hit[]> = {
  // Parchment unrolling, then a firm knock on the desk.
  matchStart: [
    {
      at: 0,
      dur: 0.3,
      filter: 'bandpass',
      f0: 2600,
      f1: 3600,
      q: 0.6,
      gain: 0.34,
      attack: 0.09,
      color: 'pink',
    },
    { at: 0.29, dur: 0.14, filter: 'lowpass', f0: 520, q: 0.5, gain: 1 },
    { at: 0.29, dur: 0.04, filter: 'bandpass', f0: 1300, q: 1, gain: 0.5 },
  ],
  // A single tap of a wooden pen on an inkwell lid.
  turnReady: [
    { at: 0, dur: 0.045, filter: 'bandpass', f0: 2200, q: 1.2, gain: 0.6 },
    { at: 0, dur: 0.08, filter: 'lowpass', f0: 700, q: 0.5, gain: 0.55 },
  ],
  // Quill finishing a stroke.
  micStop: [
    {
      at: 0,
      dur: 0.13,
      filter: 'bandpass',
      f0: 4600,
      f1: 2600,
      q: 0.7,
      gain: 0.36,
      attack: 0.03,
      color: 'pink',
    },
  ],
  // Wax seal pressed, then a settling tap.
  verseVerified: [
    { at: 0, dur: 0.12, filter: 'lowpass', f0: 320, q: 0.5, gain: 1 },
    { at: 0.11, dur: 0.11, filter: 'lowpass', f0: 520, q: 0.5, gain: 0.7 },
    { at: 0.11, dur: 0.03, filter: 'bandpass', f0: 1500, q: 1, gain: 0.4 },
  ],
  // Parchment sliding across the desk.
  versePending: [
    {
      at: 0,
      dur: 0.21,
      filter: 'bandpass',
      f0: 2600,
      f1: 1500,
      q: 0.5,
      gain: 0.3,
      attack: 0.07,
      color: 'pink',
    },
    { at: 0.04, dur: 0.14, filter: 'highpass', f0: 6000, q: 0.5, gain: 0.07, attack: 0.05 },
  ],
  // One page turned.
  opponentVerse: [
    {
      at: 0,
      dur: 0.17,
      filter: 'highpass',
      f0: 1500,
      f1: 4200,
      q: 0.6,
      gain: 0.34,
      attack: 0.05,
      color: 'pink',
    },
    { at: 0.12, dur: 0.05, filter: 'bandpass', f0: 3200, q: 0.8, gain: 0.25 },
  ],
  // Dull, dry wooden thud.
  mistake: [
    { at: 0, dur: 0.19, filter: 'lowpass', f0: 260, q: 0.5, gain: 1 },
    { at: 0, dur: 0.05, filter: 'lowpass', f0: 900, q: 0.5, gain: 0.4 },
  ],
  // Spoken only; do not synthesize a warning if the recording is unavailable.
  countdownWarning: [],
  // A grain of sand, a dry wood tick.
  countdownTick: [
    { at: 0, dur: 0.03, filter: 'bandpass', f0: 3000, q: 0.9, gain: 0.26 },
    { at: 0, dur: 0.05, filter: 'lowpass', f0: 900, q: 0.5, gain: 0.2 },
  ],
  // Clasp snap and a hollow knock.
  timeExpired: [
    { at: 0, dur: 0.02, filter: 'highpass', f0: 3500, q: 0.6, gain: 0.7 },
    { at: 0.1, dur: 0.13, filter: 'bandpass', f0: 800, q: 1.5, gain: 0.8 },
  ],
  // Wax seal stamp and a brief, warm brass clink (noise, not a tone).
  win: [
    { at: 0, dur: 0.14, filter: 'lowpass', f0: 300, q: 0.5, gain: 1 },
    { at: 0, dur: 0.03, filter: 'bandpass', f0: 1400, q: 1, gain: 0.45 },
    { at: 0.22, dur: 0.4, filter: 'bandpass', f0: 6200, q: 2, gain: 0.17, attack: 0.002 },
    { at: 0.22, dur: 0.02, filter: 'highpass', f0: 4500, q: 0.6, gain: 0.3 },
  ],
  // A heavy leather-bound book closing.
  lose: [
    {
      at: 0,
      dur: 0.15,
      filter: 'bandpass',
      f0: 1200,
      q: 0.5,
      gain: 0.2,
      attack: 0.04,
      color: 'pink',
    },
    { at: 0.01, dur: 0.26, filter: 'lowpass', f0: 500, q: 0.5, gain: 0.9, attack: 0.02 },
    { at: 0.2, dur: 0.26, filter: 'lowpass', f0: 240, q: 0.5, gain: 0.85 },
  ],
};

type Manifest = Partial<Record<DuelSoundEvent, string[]>>;

function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

class DuelSoundManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buffers = new Map<DuelSoundEvent, AudioBuffer>();
  private preloading: Promise<void> | null = null;
  private noise = new Map<'white' | 'pink', AudioBuffer>();
  private active = new Set<AudioScheduledSourceNode>();
  private speaking: AudioBufferSourceNode | null = null;
  private waiters = new Set<() => void>();
  private lastPlayed = new Map<DuelSoundEvent, number>();
  private busyUntil = 0;
  private micActive = false;
  private muted = false;
  private listeners = new Set<() => void>();

  constructor() {
    try {
      this.muted = typeof window !== 'undefined' && window.localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.stopAll();
      });
    }
  }

  // ---- state for UI -------------------------------------------------------

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  isMuted = (): boolean => this.muted;

  setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      if (muted) window.localStorage.setItem(MUTE_KEY, '1');
      else window.localStorage.removeItem(MUTE_KEY);
    } catch {
      // Storage blocked: the choice lasts for this page only.
    }
    if (muted) this.stopAll();
    this.listeners.forEach((listener) => listener());
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  // ---- lifecycle ----------------------------------------------------------

  /** Create and resume the AudioContext. Call from a user gesture. Never throws. */
  unlock(): void {
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.master.gain.value = MASTER_GAIN;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    } catch {
      this.ctx = null;
    }
  }

  /** Fetch and decode any real clips listed in the manifest. Missing clips use the synthesiser. */
  preload(): Promise<void> {
    if (this.preloading) return this.preloading;
    this.preloading = (async () => {
      this.unlock();
      const ctx = this.ctx;
      if (!ctx) return;
      let manifest: Manifest = {};
      try {
        const response = await fetch(`${BASE}/manifest.json`, { cache: 'no-cache' });
        if (response.ok) manifest = ((await response.json()) as { files?: Manifest }).files ?? {};
      } catch {
        return;
      }
      await Promise.all(
        (Object.keys(manifest) as DuelSoundEvent[]).map(async (key) => {
          for (const ext of manifest[key] ?? []) {
            try {
              const response = await fetch(`${BASE}/${key}.${ext}`);
              if (!response.ok) continue;
              const data = await response.arrayBuffer();
              this.buffers.set(key, await ctx.decodeAudioData(data));
              return;
            } catch {
              // Unsupported codec or bad file: try the next format, then the synthesiser.
            }
          }
        }),
      );
    })().catch(() => undefined);
    return this.preloading;
  }

  setMicActive(isActive: boolean): void {
    this.micActive = isActive;
  }

  /** Give a player the microphone promptly, even in the middle of an announcement. */
  prepareForRecording(): Promise<void> {
    this.micActive = true;
    if (!this.speaking) return this.whenIdle();
    this.stopAll();
    return new Promise((resolve) => setTimeout(resolve, 130));
  }

  // ---- playback -----------------------------------------------------------

  /**
   * Play a cue. Audio is skipped while muted, while the microphone is open (unless `force`),
   * on the same cue repeating too fast, and when the tab is hidden. Haptics still fire
   * (`haptic: false` turns them off for one call).
   */
  play(event: DuelSoundEvent, options: { force?: boolean; haptic?: boolean } = {}): void {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const time = now();
    const last = this.lastPlayed.get(event) ?? -Infinity;
    if (time - last < (COOLDOWN[event] ?? DEFAULT_COOLDOWN)) return;
    this.lastPlayed.set(event, time);

    if (options.haptic !== false) this.vibrate(event);
    if (this.muted) return;
    if (this.micActive && !options.force) return;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || ctx.state !== 'running') return;

    try {
      const buffer = this.buffers.get(event);
      const spoken = event === 'matchStart' || event === 'countdownWarning';
      if (event === 'countdownWarning' && !buffer) return;
      // Preserve timer haptics, but keep ticks and another announcement out of the voice.
      if (this.speaking && (event === 'countdownTick' || spoken)) return;
      const length = buffer ? buffer.duration * 1000 : DURATION[event];
      this.busyUntil = Math.max(this.busyUntil, time + length);
      if (buffer) {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(master);
        this.track(source);
        source.start();
        if (spoken) {
          this.speaking = source;
          source.addEventListener('ended', () => {
            if (this.speaking === source) this.speaking = null;
          });
        }
      } else {
        this.synthesize(ctx, master, event);
      }
    } catch {
      // A cue is never worth an error.
    }
  }

  /** Play a cue and resolve once it has finished (plus `bufferMs`), for a mic-safe handoff. */
  playAndWait(event: DuelSoundEvent, bufferMs = 130): Promise<void> {
    this.play(event);
    return this.whenIdle(bufferMs);
  }

  /** Resolve when nothing is playing any more (plus `bufferMs`). Resolves at once if silent. */
  whenIdle(bufferMs = 130): Promise<void> {
    const wait = this.busyUntil - now();
    if (this.muted || wait <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        this.waiters.delete(done);
        resolve();
      };
      const timer = setTimeout(done, wait + bufferMs);
      this.waiters.add(done);
    });
  }

  /** Silence everything in flight and release pending waiters. */
  stopAll(): void {
    for (const source of this.active) {
      try {
        source.stop();
      } catch {
        // Already stopped.
      }
    }
    this.active.clear();
    this.speaking = null;
    this.busyUntil = 0;
    [...this.waiters].forEach((done) => done());
  }

  // ---- internals ----------------------------------------------------------

  private vibrate(event: DuelSoundEvent): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(HAPTIC[event]);
      }
    } catch {
      // Haptics are best effort.
    }
  }

  private track(source: AudioScheduledSourceNode): void {
    this.active.add(source);
    source.addEventListener('ended', () => this.active.delete(source));
  }

  private noiseBuffer(ctx: AudioContext, color: 'white' | 'pink'): AudioBuffer {
    const cached = this.noise.get(color);
    if (cached) return cached;
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    if (color === 'white') {
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    } else {
      // Paul Kellet's pink-noise filter.
      let b0 = 0,
        b1 = 0,
        b2 = 0,
        b3 = 0,
        b4 = 0,
        b5 = 0,
        b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
    this.noise.set(color, buffer);
    return buffer;
  }

  private synthesize(ctx: AudioContext, out: AudioNode, event: DuelSoundEvent): void {
    const start = ctx.currentTime + 0.005;
    for (const hit of RECIPES[event]) {
      const t0 = start + hit.at;
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuffer(ctx, hit.color ?? 'white');
      const filter = ctx.createBiquadFilter();
      filter.type = hit.filter;
      filter.Q.value = hit.q;
      filter.frequency.setValueAtTime(hit.f0, t0);
      if (hit.f1) filter.frequency.exponentialRampToValueAtTime(hit.f1, t0 + hit.dur);
      const gain = ctx.createGain();
      const attack = hit.attack ?? 0.002;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(hit.gain, t0 + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + hit.dur);
      source.connect(filter).connect(gain).connect(out);
      this.track(source);
      source.start(t0, Math.random() * 0.5);
      source.stop(t0 + hit.dur + 0.02);
    }
  }
}

export const duelSound = new DuelSoundManager();
