// Synthesised sound effects and music using the Web Audio API, plus an optional
// loopable background track at public/audio/background-music.mp3.

export type SoundName =
  | 'welcome'
  | 'select'
  | 'click'
  | 'warn'
  | 'tick'
  | 'tickUrgent'
  | 'timeup'
  | 'correct'
  | 'wrong'
  | 'score'
  | 'round'
  | 'reveal'
  | 'winner'
  | 'loser'
  | 'go';

export type MusicName = 'background' | 'champion';

/** Optional background track. If the file is missing, the intro theme falls back to synthesis. */
export const BACKGROUND_MUSIC_URL = '/audio/background-music.mp3';
const BACKGROUND_MUSIC_LEVEL = 0.55;
const SYNTH_MUSIC_LEVEL = 0.95;

type Ctx = AudioContext;
type Source = OscillatorNode | AudioBufferSourceNode;

/** Midi note number to frequency in Hz (A4 = 69 = 440 Hz). */
const hz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

interface TuneDef {
  /** Seconds per beat (4 beats per bar). */
  beat: number;
  /** One entry per bar: bass note and chord notes (midi numbers). */
  bars: { bass: number; chord: number[] }[];
  /** One row of eight eighth-note melody midi numbers per bar (null = rest). */
  melody: (number | null)[][];
  drums: boolean;
}

const INTRO_TUNE: TuneDef = {
  beat: 60 / 140,
  bars: [
    { bass: 48, chord: [60, 64, 67] },
    { bass: 45, chord: [57, 60, 64] },
    { bass: 41, chord: [57, 60, 65] },
    { bass: 43, chord: [59, 62, 67] },
    { bass: 48, chord: [60, 64, 67] },
    { bass: 45, chord: [57, 60, 64] },
    { bass: 41, chord: [57, 60, 65] },
    { bass: 48, chord: [60, 64, 67] },
  ],
  melody: [
    [72, 76, 79, 84, 88, 84, 79, 76],
    [81, 84, 88, 84, 81, 76, 72, 76],
    [77, 81, 84, 89, 84, 81, 77, 81],
    [79, 83, 86, 91, 86, 83, 79, 74],
    [72, 76, 79, 84, 88, 91, 88, 84],
    [81, 84, 88, 93, 88, 84, 81, 84],
    [77, 81, 84, 89, 84, 81, 77, 81],
    [79, 83, 86, 88, 86, 83, 79, 72],
  ],
  drums: true,
};

const CHAMPION_TUNE: TuneDef = {
  beat: 0.48,
  bars: [
    { bass: 41, chord: [57, 60, 65] },
    { bass: 48, chord: [60, 64, 67] },
    { bass: 43, chord: [59, 62, 67] },
    { bass: 48, chord: [60, 64, 67, 72] },
  ],
  melody: [
    [77, 81, 84, 81, 77, 81, 84, 89],
    [76, 79, 84, 79, 76, 79, 84, 88],
    [74, 79, 83, 79, 74, 79, 86, 83],
    [72, 76, 79, 84, 88, 84, 79, 72],
  ],
  drums: false,
};

class SoundEngine {
  private ctx: Ctx | null = null;
  private enabled = true;
  private musicEnabled = true;
  private volume = 0.6;
  private musicStop: (() => void) | null = null;
  private musicPlaying: MusicName | null = null;
  private requestedMusic: MusicName | null = null;
  private musicGain: GainNode | null = null;
  private musicGainScale = SYNTH_MUSIC_LEVEL;
  private musicToken = 0;
  private retrying = false;
  private backgroundBuffer: AudioBuffer | null = null;
  private backgroundLoad: Promise<AudioBuffer | null> | null = null;
  private backgroundData: ArrayBuffer | null = null;
  private backgroundPrefetch: Promise<ArrayBuffer | null> | null = null;

  setEnabled(v: boolean): void {
    this.enabled = v;
  }
  setMusicEnabled(v: boolean): void {
    this.musicEnabled = v;
    if (!v) {
      this.haltMusic();
    } else if (this.requestedMusic && !this.musicPlaying) {
      this.playMusic(this.requestedMusic);
    }
  }
  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.musicGain && this.ctx) {
      try {
        this.musicGain.gain.setTargetAtTime(Math.max(0.0001, this.volume * this.musicGainScale), this.ctx.currentTime, 0.04);
      } catch {
        /* ignore */
      }
    }
    if (this.volume <= 0.001) {
      this.haltMusic();
    } else if (this.musicEnabled && this.requestedMusic && !this.musicPlaying) {
      this.playMusic(this.requestedMusic);
    }
  }
  isEnabled(): boolean {
    return this.enabled;
  }
  isMusicEnabled(): boolean {
    return this.musicEnabled;
  }
  /** True once the browser has allowed audio to play (after a tap or key press). */
  isReady(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || (window as any).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
      }
      const ctx = this.ctx;
      if (ctx.state === 'suspended') {
        void ctx
          .resume()
          .then(() => {
            if (ctx.state !== 'running') return;
            const name = this.requestedMusic;
            if (name && this.musicEnabled && this.volume > 0.001 && !this.musicPlaying) this.playMusic(name);
          })
          .catch(() => undefined);
      }
    } catch {
      /* audio unavailable */
    }
  }

  /** Fetch the music file early so playback starts immediately once audio is allowed. */
  preloadBackgroundMusic(): void {
    if (typeof fetch !== 'function' || this.backgroundData || this.backgroundPrefetch) return;
    this.backgroundPrefetch = fetch(BACKGROUND_MUSIC_URL)
      .then((res) => {
        const type = res.headers.get('content-type') || '';
        if (!res.ok || (!type.startsWith('audio/') && type !== 'application/octet-stream')) {
          throw new Error('Background music file not available');
        }
        return res.arrayBuffer();
      })
      .then((data) => {
        this.backgroundData = data;
        return data;
      })
      .catch(() => null)
      .finally(() => {
        this.backgroundPrefetch = null;
      });
  }

  private tone(ctx: Ctx, freq: number, start: number, duration: number, type: OscillatorType, gain: number, slideTo?: number, dest?: AudioNode | null): void {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(g).connect(dest ?? ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.03);
  }

  private makeNoise(ctx: Ctx): AudioBuffer {
    const len = Math.max(1, Math.floor(ctx.sampleRate * 0.35));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    return buf;
  }

  private scheduleTune(ctx: Ctx, master: AudioNode, t0: number, tune: TuneDef, nodes: Source[]): number {
    const { beat, bars, melody, drums } = tune;
    const barLen = beat * 4;
    const eighth = beat / 2;
    const noiseBuf = drums ? this.makeNoise(ctx) : null;
    const total = bars.length * barLen;

    const addOsc = (freq: number, start: number, duration: number, type: OscillatorType, gain: number, slideTo?: number) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + duration);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.02);
      g.gain.setValueAtTime(gain, Math.max(start + 0.02, start + duration - 0.06));
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(g).connect(master);
      osc.start(start);
      osc.stop(start + duration + 0.03);
      nodes.push(osc);
    };

    const addNoise = (start: number, duration: number, gain: number, highpassHz?: number) => {
      if (!noiseBuf) return;
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gain, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      if (highpassHz) {
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = highpassHz;
        src.connect(hp).connect(g).connect(master);
      } else {
        src.connect(g).connect(master);
      }
      src.start(start);
      src.stop(start + duration + 0.03);
      nodes.push(src);
    };

    bars.forEach((barDef, barIndex) => {
      const barStart = t0 + barIndex * barLen;

      // Chord pad (soft, whole bar)
      barDef.chord.forEach((note) => addOsc(hz(note), barStart, barLen * 0.94, 'triangle', 0.06));

      // Bass line (eighth-note pulse)
      const bassSteps = [0, 2, 3, 4, 6, 7];
      bassSteps.forEach((step) => {
        const note = step === 3 || step === 7 ? barDef.bass + 12 : barDef.bass;
        addOsc(hz(note), barStart + step * eighth, eighth * 0.85, 'square', 0.1);
      });

      // Melody (eight eighth notes per bar)
      const row = melody[barIndex] ?? [];
      row.forEach((note, step) => {
        if (note == null) return;
        const start = barStart + step * eighth;
        addOsc(hz(note), start, eighth * 0.95, 'triangle', 0.15);
        addOsc(hz(note), start, eighth * 0.65, 'sine', 0.06);
      });

      // Drums
      if (drums) {
        // Kick on beats 1 and 3
        [0, 2].forEach((b) => addOsc(115, barStart + b * beat, beat * 0.28, 'sine', 0.32, 42));
        // Snare-ish noise on beats 2 and 4
        [1, 3].forEach((b) => addNoise(barStart + b * beat, 0.14, 0.12));
        // Hi-hat on every eighth
        for (let step = 0; step < 8; step++) addNoise(barStart + step * eighth, 0.035, 0.035, 6000);
      }
    });

    return total;
  }

  private async loadBackgroundMusic(ctx: Ctx): Promise<AudioBuffer | null> {
    if (this.backgroundBuffer) return this.backgroundBuffer;
    if (typeof fetch !== 'function') return null;
    if (!this.backgroundLoad) {
      this.preloadBackgroundMusic();
      const dataPromise = this.backgroundPrefetch ?? Promise.resolve(this.backgroundData);
      this.backgroundLoad = dataPromise
        .then((data) => (data ? ctx.decodeAudioData(data.slice(0)) : null))
        .then((buffer) => {
          if (buffer) this.backgroundBuffer = buffer;
          return buffer;
        })
        .catch(() => null)
        .finally(() => {
          this.backgroundLoad = null;
        });
    }
    return this.backgroundLoad;
  }

  private startLoopingBuffer(ctx: Ctx, buffer: AudioBuffer, token: number, delay: number): void {
    const master = ctx.createGain();
    master.gain.value = Math.max(0.0001, this.volume * BACKGROUND_MUSIC_LEVEL);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(master).connect(ctx.destination);
    source.start(ctx.currentTime + 0.05 + Math.max(0, delay));
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
      try {
        source.disconnect();
        master.disconnect();
      } catch {
        /* ignore */
      }
      if (this.musicGain === master) this.musicGain = null;
      if (this.musicToken === token && this.musicPlaying === 'background') {
        this.musicPlaying = null;
        this.musicStop = null;
      }
    };
    this.musicPlaying = 'background';
    this.musicGain = master;
    this.musicGainScale = BACKGROUND_MUSIC_LEVEL;
    this.musicStop = () => {
      if (this.musicGain === master) this.musicGain = null;
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      } catch {
        /* ignore */
      }
      window.setTimeout(finish, 220);
    };
  }

  private startSynthMusic(ctx: Ctx, name: MusicName, token: number, delay: number, loop: boolean): void {
    try {
      const master = ctx.createGain();
      master.gain.value = Math.max(0.0001, this.volume * SYNTH_MUSIC_LEVEL);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 20;
      comp.ratio.value = 5;
      comp.attack.value = 0.003;
      comp.release.value = 0.25;
      master.connect(comp).connect(ctx.destination);
      const nodes: Source[] = [];
      const start = ctx.currentTime + 0.06 + Math.max(0, delay);
      const tune = name === 'background' ? INTRO_TUNE : CHAMPION_TUNE;
      let finished = false;
      let endTimer = 0;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(endTimer);
        try {
          nodes.forEach((n) => {
            try {
              n.stop();
            } catch {
              /* already stopped */
            }
          });
          master.disconnect();
          comp.disconnect();
        } catch {
          /* ignore */
        }
        if (this.musicGain === master) this.musicGain = null;
        if (this.musicToken === token && this.musicPlaying === name) {
          this.musicPlaying = null;
          this.musicStop = null;
          if (this.requestedMusic === name) this.requestedMusic = null;
        }
      };
      const scheduleChunk = (startAt: number) => {
        if (this.musicToken !== token || finished) return;
        const total = this.scheduleTune(ctx, master, startAt, tune, nodes);
        const nextAt = startAt + total;
        const waitMs = Math.max(0, (nextAt - ctx.currentTime) * 1000);
        if (loop) {
          // Loop the theme while the lobby or game intro card is still on screen.
          endTimer = window.setTimeout(() => scheduleChunk(nextAt + 0.04), Math.max(0, waitMs - 40));
        } else {
          endTimer = window.setTimeout(finish, Math.max(0, (nextAt - ctx.currentTime + 0.35) * 1000));
        }
      };
      scheduleChunk(start);
      this.musicPlaying = name;
      this.musicGain = master;
      this.musicGainScale = SYNTH_MUSIC_LEVEL;
      this.musicStop = () => {
        window.clearTimeout(endTimer);
        if (this.musicGain === master) this.musicGain = null;
        try {
          const now = ctx.currentTime;
          master.gain.cancelScheduledValues(now);
          master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now);
          master.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
        } catch {
          /* ignore */
        }
        window.setTimeout(finish, 220);
      };
    } catch {
      if (this.musicToken === token && this.musicPlaying === name) {
        this.musicPlaying = null;
        this.musicStop = null;
      }
    }
  }

  private async startBackgroundMusic(ctx: Ctx, token: number, delay: number): Promise<void> {
    this.musicPlaying = 'background';
    this.musicStop = () => {
      /* still loading */
    };
    let buffer: AudioBuffer | null = null;
    try {
      buffer = await this.loadBackgroundMusic(ctx);
    } catch {
      buffer = null;
    }
    if (token !== this.musicToken || !this.musicEnabled || this.volume <= 0.001 || this.requestedMusic !== 'background') return;
    if (buffer) {
      try {
        this.startLoopingBuffer(ctx, buffer, token, delay);
        return;
      } catch {
        /* fall back to the synthesised theme */
      }
    }
    this.startSynthMusic(ctx, 'background', token, delay, true);
  }

  /** Play looping background music on the lobby and intro screens, or the one-shot winner fanfare.
   *  `delay` (seconds) lets a fanfare start after an effect. */
  playMusic(name: MusicName, delay = 0): void {
    this.requestedMusic = name;
    if (!this.musicEnabled || this.volume <= 0.001) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') return;
    if (this.musicPlaying === name && this.musicStop) return;
    this.haltMusic();
    const token = ++this.musicToken;
    if (name === 'background') {
      void this.startBackgroundMusic(ctx, token, delay);
    } else {
      this.startSynthMusic(ctx, name, token, delay, false);
    }
  }

  private haltMusic(): void {
    this.musicToken++;
    this.musicGain = null;
    if (this.musicStop) {
      const stop = this.musicStop;
      this.musicStop = null;
      this.musicPlaying = null;
      stop();
    } else {
      this.musicPlaying = null;
    }
  }

  stopMusic(): void {
    this.requestedMusic = null;
    this.haltMusic();
  }

  isMusicPlaying(): boolean {
    return this.musicPlaying !== null;
  }

  play(name: SoundName): void {
    if (!this.enabled || this.volume <= 0.001) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx) return;
    if (ctx.state !== 'running') {
      if (!this.retrying) {
        this.retrying = true;
        void ctx
          .resume()
          .then(() => {
            this.retrying = false;
            if (this.enabled && ctx.state === 'running') this.play(name);
          })
          .catch(() => {
            this.retrying = false;
          });
      }
      return;
    }
    const t = ctx.currentTime + 0.01;
    const v = this.volume * 0.5;
    try {
      switch (name) {
        case 'welcome':
          [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.tone(ctx, f, t + i * 0.1, 0.28, 'triangle', v * 0.8));
          this.tone(ctx, 1318.5, t + 0.4, 0.5, 'sine', v * 0.5);
          break;
        case 'select':
          this.tone(ctx, 740, t, 0.09, 'triangle', v * 0.6);
          this.tone(ctx, 988, t + 0.06, 0.12, 'sine', v * 0.5);
          break;
        case 'click':
          this.tone(ctx, 560, t, 0.045, 'triangle', v * 0.4);
          break;
        case 'warn':
          [0, 0.16].forEach((d) => this.tone(ctx, 880, t + d, 0.09, 'sine', v * 0.5));
          break;
        case 'tick':
          this.tone(ctx, 1100, t, 0.05, 'square', v * 0.32);
          break;
        case 'tickUrgent':
          this.tone(ctx, 1480, t, 0.065, 'square', v * 0.48);
          this.tone(ctx, 740, t, 0.06, 'triangle', v * 0.35);
          break;
        case 'timeup':
          this.tone(ctx, 260, t, 0.28, 'sawtooth', v * 0.5, 150);
          this.tone(ctx, 200, t + 0.22, 0.4, 'square', v * 0.35, 110);
          break;
        case 'go':
          [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone(ctx, f, t + i * 0.055, 0.16, 'triangle', v * 0.7));
          break;
        case 'correct':
          [523.25, 659.25, 783.99].forEach((f, i) => this.tone(ctx, f, t + i * 0.07, 0.24, 'triangle', v * 0.85));
          this.tone(ctx, 1046.5, t + 0.2, 0.45, 'sine', v * 0.6);
          break;
        case 'wrong':
          this.tone(ctx, 311, t, 0.2, 'sawtooth', v * 0.42, 260);
          this.tone(ctx, 233, t + 0.18, 0.34, 'sawtooth', v * 0.42, 180);
          break;
        case 'score':
          this.tone(ctx, 988, t, 0.09, 'square', v * 0.45);
          this.tone(ctx, 1319, t + 0.08, 0.22, 'triangle', v * 0.6);
          break;
        case 'round':
          [392, 523.25, 659.25, 783.99].forEach((f, i) => this.tone(ctx, f, t + i * 0.08, 0.3, 'triangle', v * 0.8));
          this.tone(ctx, 1046.5, t + 0.34, 0.6, 'sine', v * 0.55);
          break;
        case 'reveal':
          this.tone(ctx, 330, t, 0.5, 'sine', v * 0.5, 660);
          this.tone(ctx, 660, t + 0.42, 0.45, 'triangle', v * 0.65, 990);
          break;
        case 'winner':
          [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => this.tone(ctx, f, t + i * 0.11, 0.3, 'triangle', v * 0.8));
          [523.25, 659.25, 783.99, 1046.5].forEach((f) => this.tone(ctx, f, t + 0.72, 1.1, 'sine', v * 0.35));
          break;
        case 'loser':
          // Playful 'wah-wah-wah-waaah' trombone: four falling notes with a slide.
          [
            [0, 349.23, 0.26, 392.0],
            [0.28, 329.63, 0.26, 349.23],
            [0.56, 293.66, 0.3, 311.13],
            [0.88, 233.08, 0.8, 185.0],
          ].forEach(([dt, f, dur, slide]) => this.tone(ctx, f, t + dt, dur, 'sawtooth', v * 0.32, slide));
          break;
      }
    } catch {
      /* never let audio break gameplay */
    }
  }
}

export const sound = new SoundEngine();
