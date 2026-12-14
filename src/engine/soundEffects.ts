export type BuzzerToneMode = 'continuous' | 'pulsed' | 'muted';

export interface StudioAudioPrefs {
  enabled: boolean;
  volume: number; // 0..1
  buzzerContinuousMode: boolean;
}

export interface ActiveBuzzerInput {
  id: string;
  freqHz: number;
  mode: BuzzerToneMode;
}

interface ActiveBuzzerNode {
  primaryOsc: OscillatorNode;
  overtoneOsc: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  mode: BuzzerToneMode;
  freqHz: number;
}

const AUDIO_PREFS_STORAGE_KEY = 'circuitforge_audio_prefs_v1';

const DEFAULT_AUDIO_PREFS: StudioAudioPrefs = {
  enabled: true,
  volume: 0.7,
  buzzerContinuousMode: true,
};

function loadSavedAudioPrefs(): StudioAudioPrefs {
  if (typeof window === 'undefined') return DEFAULT_AUDIO_PREFS;
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_PREFS;
    const parsed = JSON.parse(raw) as Partial<StudioAudioPrefs>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_AUDIO_PREFS.enabled,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : DEFAULT_AUDIO_PREFS.volume,
      buzzerContinuousMode:
        typeof parsed.buzzerContinuousMode === 'boolean'
          ? parsed.buzzerContinuousMode
          : DEFAULT_AUDIO_PREFS.buzzerContinuousMode,
    };
  } catch {
    return DEFAULT_AUDIO_PREFS;
  }
}

function saveAudioPrefs(prefs: StudioAudioPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota / privacy errors
  }
}

class CircuitSoundEngine {
  private prefs: StudioAudioPrefs = loadSavedAudioPrefs();
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private activeBuzzers = new Map<string, ActiveBuzzerNode>();
  private pulseTimer: number | null = null;
  private pulsePhaseOn = true;
  private lastShortWarningAtMs = 0;
  private listeners = new Set<(prefs: StudioAudioPrefs) => void>();

  subscribe(listener: (prefs: StudioAudioPrefs) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getPrefs(): StudioAudioPrefs {
    return { ...this.prefs };
  }

  setPrefs(patch: Partial<StudioAudioPrefs>): StudioAudioPrefs {
    this.prefs = {
      ...this.prefs,
      ...patch,
      volume:
        patch.volume !== undefined
          ? Math.max(0, Math.min(1, patch.volume))
          : this.prefs.volume,
    };
    saveAudioPrefs(this.prefs);

    if (this.ctx && this.masterGain) {
      const target = this.prefs.enabled ? this.prefs.volume : 0;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
    if (!this.prefs.enabled) {
      this.stopAllBuzzers();
    }
    const snapshot = this.getPrefs();
    this.listeners.forEach((cb) => cb(snapshot));
    return snapshot;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.prefs.enabled ? this.prefs.volume : 0;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playFilteredNoise(
    ctx: AudioContext,
    startTime: number,
    durationSec: number,
    centerHz: number,
    q: number,
    gainLevel: number
  ): void {
    if (!this.masterGain) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerHz, startTime);
    filter.Q.setValueAtTime(q, startTime);

    const g = ctx.createGain();
    g.gain.setValueAtTime(gainLevel, startTime);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);

    src.start(startTime);
    src.stop(startTime + durationSec + 0.005);
  }

  /**
   * Subtle metallic spring-clip click for starting or removing a jumper wire.
   */
  playWireClick(): void {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.022);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);

    this.playFilteredNoise(ctx, now, 0.015, 2900, 2.2, 0.05);
  }

  /**
   * Distinct resonant pop sound when completing a jumper wire or bus connection.
   */
  playWirePop(): void {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    // Bubble-pop pitch sweep (upward snap then rounded release)
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'sine';
    popOsc.frequency.setValueAtTime(185, now);
    popOsc.frequency.exponentialRampToValueAtTime(640, now + 0.014);
    popOsc.frequency.exponentialRampToValueAtTime(290, now + 0.048);

    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.16, now + 0.005);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    popOsc.connect(popGain);
    popGain.connect(this.masterGain);
    popOsc.start(now);
    popOsc.stop(now + 0.056);

    // Subtle crisp transient snap over the pop
    this.playFilteredNoise(ctx, now, 0.013, 1850, 1.9, 0.045);
  }

  /**
   * Audible two-tone warning alert when a short circuit (+V to GND) is detected.
   */
  playShortCircuitWarning(): void {
    if (!this.prefs.enabled) return;
    const nowMs = Date.now();
    if (nowMs - this.lastShortWarningAtMs < 2400) return;
    this.lastShortWarningAtMs = nowMs;

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const tones: Array<{ offset: number; duration: number; freq: number }> = [
      { offset: 0, duration: 0.11, freq: 880 },
      { offset: 0.145, duration: 0.15, freq: 620 },
    ];

    for (const t of tones) {
      const start = now + t.offset;
      const end = start + t.duration;

      const oscMain = ctx.createOscillator();
      oscMain.type = 'sawtooth';
      oscMain.frequency.setValueAtTime(t.freq, start);

      const oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.setValueAtTime(t.freq * 0.5, start);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2150, start);
      filter.Q.setValueAtTime(1.5, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.115, start + 0.01);
      env.gain.setValueAtTime(0.105, end - 0.025);
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      oscMain.connect(filter);
      oscSub.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      oscMain.start(start);
      oscSub.start(start);
      oscMain.stop(end + 0.01);
      oscSub.stop(end + 0.01);
    }
  }

  /**
   * Clean multimeter continuity beep routed through master volume/mute settings.
   */
  playContinuityBeep(): void {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2250, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /**
   * Subtle seated snap when placing or moving a component into breadboard holes.
   */
  playComponentSnap(): void {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;

    // Warm breadboard plastic/socket thud
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(250, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(92, now + 0.038);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.11, now + 0.003);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.042);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.046);

    // Multi-pin high click
    const pinOsc = ctx.createOscillator();
    const pinGain = ctx.createGain();
    pinOsc.type = 'sine';
    pinOsc.frequency.setValueAtTime(1760, now);
    pinOsc.frequency.exponentialRampToValueAtTime(690, now + 0.018);

    pinGain.gain.setValueAtTime(0.001, now);
    pinGain.gain.linearRampToValueAtTime(0.05, now + 0.0015);
    pinGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

    pinOsc.connect(pinGain);
    pinGain.connect(this.masterGain);
    pinOsc.start(now);
    pinOsc.stop(now + 0.025);

    this.playFilteredNoise(ctx, now, 0.016, 2200, 1.8, 0.05);
  }

  /**
   * Mechanical detent snap for slide, toggle, rocker, rotary, or DIP switches.
   */
  playSwitchToggle(toActiveOrRight = true): void {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const startHz = toActiveOrRight ? 1480 : 1180;
    const endHz = toActiveOrRight ? 640 : 490;

    // Sharp mechanical snap transient
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(startHz, now);
    clickOsc.frequency.exponentialRampToValueAtTime(endHz, now + 0.018);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, now);

    clickGain.gain.setValueAtTime(0.001, now);
    clickGain.gain.linearRampToValueAtTime(0.065, now + 0.0015);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    clickOsc.connect(filter);
    filter.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.026);

    // Tactile housing resonance
    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(toActiveOrRight ? 340 : 280, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(140, now + 0.024);

    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.08, now + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.026);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(this.masterGain);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.03);

    this.playFilteredNoise(ctx, now, 0.012, 3400, 2.5, 0.06);
  }

  /**
   * Tactile microswitch dome click for pressing or releasing push buttons / keypad keys.
   */
  playPushButtonClick(pressed: boolean): void {
    if (!this.prefs.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pressed ? 1720 : 1020, now);
    osc.frequency.exponentialRampToValueAtTime(pressed ? 760 : 510, now + 0.016);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(pressed ? 0.095 : 0.06, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (pressed ? 0.02 : 0.016));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.024);

    this.playFilteredNoise(ctx, now, 0.01, pressed ? 3800 : 2600, 2.6, pressed ? 0.06 : 0.035);
  }

  private ensurePulseTimer(hasPulsed: boolean): void {
    if (!hasPulsed) {
      if (this.pulseTimer !== null && typeof window !== 'undefined') {
        window.clearInterval(this.pulseTimer);
        this.pulseTimer = null;
      }
      this.pulsePhaseOn = true;
      return;
    }

    if (this.pulseTimer === null && typeof window !== 'undefined') {
      this.pulsePhaseOn = true;
      this.pulseTimer = window.setInterval(() => {
        this.pulsePhaseOn = !this.pulsePhaseOn;
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        this.activeBuzzers.forEach((node) => {
          if (node.mode === 'pulsed') {
            const target = this.pulsePhaseOn && node.freqHz > 0 ? 0.045 : 0;
            node.gain.gain.setTargetAtTime(target, now, 0.012);
          }
        });
      }, 240);
    }
  }

  /**
   * Keeps active PIEZO_BUZZER oscillators synchronized with live simulation voltages.
   */
  syncActiveBuzzers(entries: ActiveBuzzerInput[]): void {
    if (!this.prefs.enabled) {
      this.stopAllBuzzers();
      return;
    }

    const activeMap = new Map<string, ActiveBuzzerInput>();
    for (const e of entries) {
      if (e.freqHz > 0 && e.mode !== 'muted') {
        activeMap.set(e.id, e);
      }
    }

    if (activeMap.size === 0) {
      this.stopAllBuzzers();
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Remove buzzers that are no longer active
    for (const [id, node] of Array.from(this.activeBuzzers.entries())) {
      if (!activeMap.has(id)) {
        this.teardownBuzzerNode(node, now);
        this.activeBuzzers.delete(id);
      }
    }

    let anyPulsed = false;

    activeMap.forEach((entry, id) => {
      if (entry.mode === 'pulsed') anyPulsed = true;
      const existing = this.activeBuzzers.get(id);
      const targetGain =
        entry.mode === 'continuous' || this.pulsePhaseOn ? 0.045 : 0;

      if (existing) {
        existing.mode = entry.mode;
        existing.freqHz = entry.freqHz;
        existing.primaryOsc.frequency.setTargetAtTime(entry.freqHz, now, 0.015);
        existing.overtoneOsc.frequency.setTargetAtTime(entry.freqHz * 2, now, 0.015);
        existing.gain.gain.setTargetAtTime(targetGain, now, 0.015);
      } else {
        const primaryOsc = ctx.createOscillator();
        primaryOsc.type = 'triangle';
        primaryOsc.frequency.setValueAtTime(entry.freqHz, now);

        const overtoneOsc = ctx.createOscillator();
        overtoneOsc.type = 'square';
        overtoneOsc.frequency.setValueAtTime(entry.freqHz * 2, now);

        const overtoneGain = ctx.createGain();
        overtoneGain.gain.value = 0.22;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(3200, now);
        filter.Q.setValueAtTime(1.4, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.setTargetAtTime(targetGain, now, 0.015);

        primaryOsc.connect(filter);
        overtoneOsc.connect(overtoneGain);
        overtoneGain.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain!);

        primaryOsc.start(now);
        overtoneOsc.start(now);

        this.activeBuzzers.set(id, {
          primaryOsc,
          overtoneOsc,
          filter,
          gain,
          mode: entry.mode,
          freqHz: entry.freqHz,
        });
      }
    });

    this.ensurePulseTimer(anyPulsed);
  }

  private teardownBuzzerNode(node: ActiveBuzzerNode, now: number): void {
    try {
      node.gain.gain.cancelScheduledValues(now);
      node.gain.gain.setTargetAtTime(0.0001, now, 0.012);
      const stopAt = now + 0.06;
      node.primaryOsc.stop(stopAt);
      node.overtoneOsc.stop(stopAt);
      window.setTimeout(() => {
        try {
          node.primaryOsc.disconnect();
          node.overtoneOsc.disconnect();
          node.filter.disconnect();
          node.gain.disconnect();
        } catch {
          // Ignore already disconnected nodes
        }
      }, 90);
    } catch {
      // Ignore oscillator cleanup errors
    }
  }

  stopAllBuzzers(): void {
    this.ensurePulseTimer(false);
    if (this.activeBuzzers.size === 0) return;
    const now = this.ctx?.currentTime ?? 0;
    this.activeBuzzers.forEach((node) => {
      this.teardownBuzzerNode(node, now);
    });
    this.activeBuzzers.clear();
  }
}

export const circuitAudio = new CircuitSoundEngine();
