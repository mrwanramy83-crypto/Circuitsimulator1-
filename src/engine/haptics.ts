export type HapticIntensity = 'subtle' | 'normal' | 'strong';

export interface StudioHapticPrefs {
  enabled: boolean;
  intensity: HapticIntensity;
}

const HAPTICS_PREFS_STORAGE_KEY = 'circuitforge_haptics_prefs_v1';

const DEFAULT_HAPTIC_PREFS: StudioHapticPrefs = {
  enabled: true,
  intensity: 'normal',
};

const INTENSITY_SCALE: Record<HapticIntensity, number> = {
  subtle: 0.6,
  normal: 1.0,
  strong: 1.45,
};

function loadSavedHapticPrefs(): StudioHapticPrefs {
  if (typeof window === 'undefined') return DEFAULT_HAPTIC_PREFS;
  try {
    const raw = window.localStorage.getItem(HAPTICS_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_HAPTIC_PREFS;
    const parsed = JSON.parse(raw) as Partial<StudioHapticPrefs>;
    const intensity: HapticIntensity =
      parsed.intensity === 'subtle' || parsed.intensity === 'normal' || parsed.intensity === 'strong'
        ? parsed.intensity
        : DEFAULT_HAPTIC_PREFS.intensity;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_HAPTIC_PREFS.enabled,
      intensity,
    };
  } catch {
    return DEFAULT_HAPTIC_PREFS;
  }
}

function saveHapticPrefs(prefs: StudioHapticPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HAPTICS_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export function isTouchOrPenPointer(pointerType?: string | null): boolean {
  return pointerType === 'touch' || pointerType === 'pen';
}

class CircuitHapticEngine {
  private prefs: StudioHapticPrefs = loadSavedHapticPrefs();
  private lastHoleSnapAt = 0;
  private lastHoleSnapId: string | null = null;

  isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  getPrefs(): StudioHapticPrefs {
    return { ...this.prefs };
  }

  setPrefs(patch: Partial<StudioHapticPrefs>): StudioHapticPrefs {
    this.prefs = {
      ...this.prefs,
      ...patch,
    };
    saveHapticPrefs(this.prefs);
    return this.getPrefs();
  }

  private scalePattern(pattern: number | number[]): number | number[] {
    const scale = INTENSITY_SCALE[this.prefs.intensity];
    if (typeof pattern === 'number') {
      return Math.max(4, Math.round(pattern * scale));
    }
    return pattern.map((ms, idx) =>
      idx % 2 === 0 ? Math.max(4, Math.round(ms * scale)) : Math.max(8, Math.round(ms))
    );
  }

  trigger(pattern: number | number[]): boolean {
    if (!this.prefs.enabled || !this.isSupported()) return false;
    try {
      return navigator.vibrate(this.scalePattern(pattern));
    } catch {
      return false;
    }
  }

  /**
   * Seated double-pulse when snapping a component into breadboard holes.
   * Multi-pin ICs & MCUs receive a slightly fuller confirmation pulse.
   */
  vibrateComponentPlace(isMultiPin = false): boolean {
    return this.trigger(isMultiPin ? [16, 20, 28] : [14, 18, 22]);
  }

  /**
   * Single tactile detent when moving an existing component onto new holes.
   */
  vibrateComponentMove(): boolean {
    return this.trigger(15);
  }

  /**
   * Light tick when tapping a breadboard hole to start routing a jumper wire.
   */
  vibrateWireStart(): boolean {
    return this.trigger(10);
  }

  /**
   * Dual confirmation pulse when completing a jumper wire or bus connection.
   */
  vibrateWireConnect(isBus = false): boolean {
    return this.trigger(isBus ? [14, 14, 14, 14, 22] : [12, 16, 20]);
  }

  /**
   * Throttled micro-tick while dragging across holes on a touch breadboard.
   */
  vibrateHoleSnap(holeId?: string | null): boolean {
    if (!this.prefs.enabled || !this.isSupported()) return false;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (holeId && holeId === this.lastHoleSnapId && now - this.lastHoleSnapAt < 180) {
      return false;
    }
    if (now - this.lastHoleSnapAt < 70) return false;
    this.lastHoleSnapAt = now;
    this.lastHoleSnapId = holeId ?? null;
    return this.trigger(6);
  }

  vibrateSwitchToggle(): boolean {
    return this.trigger(12);
  }

  vibrateButtonPress(pressed: boolean): boolean {
    return this.trigger(pressed ? 14 : 8);
  }

  vibrateShortCircuit(): boolean {
    return this.trigger([34, 28, 34]);
  }

  testPulse(): boolean {
    return this.trigger([14, 22, 24]);
  }
}

export const circuitHaptics = new CircuitHapticEngine();
