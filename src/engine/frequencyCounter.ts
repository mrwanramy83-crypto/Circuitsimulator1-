import { COMPONENT_CATALOG } from '../data/components';
import {
  BreadboardComponent,
  FreqCounterEvalState,
  FreqCounterSignalState,
  FreqCounterTracker,
  FunctionGenConfig,
  SimulationSnapshot,
  TrackCut,
  Wire,
} from '../types/circuit';
import { getConnectedBoardHoles } from './breadboard';

export function formatFrequencyDisplay(hz: number): {
  formattedFreq: string;
  unitLabel: 'Hz' | 'kHz' | 'MHz';
} {
  const safeHz = Math.max(0, Number.isFinite(hz) ? hz : 0);
  if (safeHz >= 1_000_000) {
    const mhz = safeHz / 1_000_000;
    return {
      formattedFreq: `${mhz >= 100 ? mhz.toFixed(1) : mhz >= 10 ? mhz.toFixed(2) : mhz.toFixed(3)} MHz`,
      unitLabel: 'MHz',
    };
  }
  if (safeHz >= 1_000) {
    const khz = safeHz / 1_000;
    return {
      formattedFreq: `${khz >= 100 ? khz.toFixed(1) : khz >= 10 ? khz.toFixed(2) : khz.toFixed(3)} kHz`,
      unitLabel: 'kHz',
    };
  }
  return {
    formattedFreq: `${safeHz >= 100 ? safeHz.toFixed(1) : safeHz.toFixed(2)} Hz`,
    unitLabel: 'Hz',
  };
}

export function formatPeriodDisplay(periodMs: number | null): string {
  if (periodMs === null || !Number.isFinite(periodMs) || periodMs <= 0) return '---';
  if (periodMs < 0.001) return `${(periodMs * 1_000_000).toFixed(1)} ns`;
  if (periodMs < 1) return `${(periodMs * 1_000).toFixed(2)} µs`;
  if (periodMs < 1000) return `${periodMs.toFixed(2)} ms`;
  return `${(periodMs / 1000).toFixed(3)} s`;
}

function createDefaultFreqTracker(simTimeMs: number, resetNonce?: number): FreqCounterTracker {
  return {
    lastVoltage: null,
    lastHigh: false,
    lastSampleTimeMs: simTimeMs,
    risingEdgesMs: [],
    highAccumMs: 0,
    totalAccumMs: 0,
    edgeCount: 0,
    lastResetNonce: resetNonce,
  };
}

function collectSameNetHoles(
  startHole: string,
  wires: Wire[],
  snapshot: SimulationSnapshot,
  protoConfig?: Parameters<typeof getConnectedBoardHoles>[1],
  trackCuts: TrackCut[] = []
): Set<string> {
  const targetNet = snapshot.holes[startHole]?.netId;
  const visited = new Set<string>();
  const queue: string[] = [];

  for (const h of getConnectedBoardHoles(startHole, protoConfig, trackCuts)) {
    if (!visited.has(h)) {
      visited.add(h);
      queue.push(h);
    }
  }

  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const w of wires) {
      const other = w.fromHole === cur ? w.toHole : w.toHole === cur ? w.fromHole : null;
      if (!other || visited.has(other)) continue;
      for (const h of getConnectedBoardHoles(other, protoConfig, trackCuts)) {
        if (!visited.has(h)) {
          visited.add(h);
          queue.push(h);
        }
      }
    }
  }

  if (targetNet) {
    for (const [hid, st] of Object.entries(snapshot.holes)) {
      if (st.netId === targetNet) visited.add(hid);
    }
  }

  return visited;
}

/**
 * Inspects high-frequency / sub-frame hardware sources (Crystal MHz, high-rate NE555/LM556,
 * Function Generator > 12 Hz, or MCU hardware PWM carriers) connected directly to the probed net.
 */
function detectHardwareCarrierFrequency(
  probedHole: string,
  netHoles: Set<string>,
  components: BreadboardComponent[],
  snapshot: SimulationSnapshot,
  functionGen?: FunctionGenConfig
): { frequencyHz: number; dutyCyclePct: number | null } | null {
  if (functionGen?.enabled && functionGen.targetHole && netHoles.has(functionGen.targetHole)) {
    if (functionGen.frequencyHz > 12) {
      return {
        frequencyHz: functionGen.frequencyHz,
        dutyCyclePct: 50,
      };
    }
  }

  for (const comp of components) {
    if (comp.type === 'CRYSTAL_16MHZ' && comp.pinHoles.some((h) => netHoles.has(h))) {
      const pState = snapshot.proteusPartStates?.[comp.id];
      if (pState?.active) {
        const mhz = comp.props.crystalFreqMhz ?? 16;
        return {
          frequencyHz: mhz * 1_000_000,
          dutyCyclePct: 50,
        };
      }
    }

    if (
      (comp.type === 'NE555' || comp.type === 'LM556' || comp.type === 'IC_SOIC8') &&
      comp.pinHoles.length >= 8
    ) {
      const isDual = comp.type === 'LM556';
      const outPin = isDual ? comp.pinHoles[4] : comp.pinHoles[2];
      const outPin2 = isDual ? comp.pinHoles[8] : undefined;
      if ((outPin && netHoles.has(outPin)) || (outPin2 && netHoles.has(outPin2))) {
        const diag = snapshot.icDiagnostics.find((d) => d.componentId === comp.id);
        const powered = !diag || (!diag.missingVcc && !diag.missingGnd);
        const mode = comp.props.timerMode ?? 'astable';
        const hz = comp.props.frequencyHz ?? 1.5;
        if (powered && (mode === 'astable' || mode === 'pwm') && hz > 12) {
          return {
            frequencyHz: hz,
            dutyCyclePct: mode === 'pwm' ? comp.props.pwmDutyPct ?? 50 : 50,
          };
        }
      }
    }

    const cat = COMPONENT_CATALOG[comp.type];
    if (cat?.category === 'mcu') {
      const mem = snapshot.icMemory[comp.id];
      if (mem?.mcuPinsOut) {
        for (let idx = 0; idx < comp.pinHoles.length; idx++) {
          if (!netHoles.has(comp.pinHoles[idx])) continue;
          const pinDef = cat.pins[idx];
          if (!pinDef) continue;
          const pinState = mem.mcuPinsOut[pinDef.name];
          if (pinState && pinState.pwm > 0 && pinState.pwm < 255) {
            const isFastPwm = pinDef.name === 'D5' || pinDef.name === 'D6';
            return {
              frequencyHz: isFastPwm ? 980 : 490,
              dutyCyclePct: Math.round((pinState.pwm / 255) * 100),
            };
          }
        }
      }
    }

    // Active buzzer driven on continuous tone
    if (comp.type === 'PIEZO_BUZZER' && comp.pinHoles.some((h) => netHoles.has(h))) {
      const act = snapshot.actuators[comp.id];
      if (act?.buzzerFreqHz && act.buzzerFreqHz > 12) {
        return {
          frequencyHz: act.buzzerFreqHz,
          dutyCyclePct: 50,
        };
      }
    }
  }

  // Also allow AC / ripple detection on function generator label even if targetHole differs by strip
  const holeState = snapshot.holes[probedHole];
  if (
    functionGen?.enabled &&
    functionGen.frequencyHz > 12 &&
    holeState?.drivenBy?.startsWith('FuncGen')
  ) {
    return { frequencyHz: functionGen.frequencyHz, dutyCyclePct: 50 };
  }

  return null;
}

export function evaluateFrequencyCounters(params: {
  components: BreadboardComponent[];
  wires: Wire[];
  snapshot: SimulationSnapshot;
  simTimeMs: number;
  advanceClocks: boolean;
  functionGen?: FunctionGenConfig;
  protoConfig?: Parameters<typeof getConnectedBoardHoles>[1];
  trackCuts?: TrackCut[];
}): Record<string, FreqCounterEvalState> {
  const {
    components,
    wires,
    snapshot,
    simTimeMs,
    advanceClocks,
    functionGen,
    protoConfig,
    trackCuts = [],
  } = params;

  const result: Record<string, FreqCounterEvalState> = {};

  for (const comp of components) {
    if (comp.type !== 'FREQ_COUNTER') continue;

    const holeId = comp.pinHoles[0] ?? comp.anchorHole;
    const holeState = holeId ? snapshot.holes[holeId] : undefined;
    const voltage = holeState?.voltage ?? null;
    const logic = holeState?.logic ?? 'FLOATING';
    const triggerV = comp.props.freqTriggerV ?? 2.0;
    const hysteresis = 0.18;
    const gateMode = comp.props.freqGateMode ?? 'auto';
    const maxWindowMs = gateMode === 'fast' ? 2500 : gateMode === 'precise' ? 8000 : 5000;
    const maxEdgesKept = gateMode === 'fast' ? 6 : gateMode === 'precise' ? 18 : 10;

    let mem = snapshot.icMemory[comp.id];
    if (!mem) {
      mem = {
        timerPhase: 0,
        timerOut: false,
        monoRemainingMs: 0,
        prevTrigHigh: false,
        ff1Q: false,
        ff1PrevClk: false,
        ff2Q: false,
        ff2PrevClk: false,
        countVal: 0,
        prevClkA: false,
        prevClkB: false,
        latchBits: 0,
        shiftBits: 0,
      };
      snapshot.icMemory[comp.id] = mem;
    }

    let tracker = mem.freqTracker
      ? {
          ...mem.freqTracker,
          risingEdgesMs: [...mem.freqTracker.risingEdgesMs],
        }
      : createDefaultFreqTracker(simTimeMs, comp.props.freqResetNonce);

    if (
      comp.props.freqResetNonce !== undefined &&
      tracker.lastResetNonce !== comp.props.freqResetNonce
    ) {
      tracker = createDefaultFreqTracker(simTimeMs, comp.props.freqResetNonce);
    }

    let pulseFlash = false;

    if (voltage !== null) {
      const isHighNow = tracker.lastHigh
        ? voltage >= triggerV - hysteresis
        : voltage >= triggerV + hysteresis;

      const dtSample = Math.max(0, simTimeMs - tracker.lastSampleTimeMs);
      if (advanceClocks && dtSample > 0) {
        tracker.totalAccumMs = Math.min(maxWindowMs, tracker.totalAccumMs * 0.96 + dtSample);
        tracker.highAccumMs = Math.min(
          tracker.totalAccumMs,
          tracker.highAccumMs * 0.96 + (isHighNow ? dtSample : 0)
        );
      }

      // Detect rising edge
      if (!tracker.lastHigh && isHighNow && tracker.lastVoltage !== null) {
        tracker.risingEdgesMs.push(simTimeMs);
        if (tracker.risingEdgesMs.length > maxEdgesKept) {
          tracker.risingEdgesMs = tracker.risingEdgesMs.slice(-maxEdgesKept);
        }
        tracker.edgeCount += 1;
        pulseFlash = true;
      }

      tracker.lastHigh = isHighNow;
    } else {
      tracker.lastHigh = false;
    }

    // Prune stale edges beyond timeout
    const pruneCutoff = simTimeMs - Math.max(maxWindowMs, 4500);
    tracker.risingEdgesMs = tracker.risingEdgesMs.filter((t) => t >= pruneCutoff);
    tracker.lastVoltage = voltage;
    tracker.lastSampleTimeMs = simTimeMs;
    mem.freqTracker = tracker;

    // 1. Live sub-Nyquist rising-edge frequency calculation
    let measuredHz = 0;
    let periodMs: number | null = null;
    let dutyCyclePct: number | null = null;

    if (tracker.risingEdgesMs.length >= 2) {
      const first = tracker.risingEdgesMs[0];
      const last = tracker.risingEdgesMs[tracker.risingEdgesMs.length - 1];
      const span = last - first;
      const intervals = tracker.risingEdgesMs.length - 1;
      const avgPeriodMs = span / intervals;
      const timeSinceLastEdge = simTimeMs - last;

      // Only stay locked if signal hasn't stalled for > 2.4x its expected period (and < 4.2s)
      const timeoutMs = Math.max(2400, avgPeriodMs * 2.6);
      if (avgPeriodMs > 0 && timeSinceLastEdge <= timeoutMs) {
        measuredHz = 1000 / avgPeriodMs;
        periodMs = avgPeriodMs;
        if (tracker.totalAccumMs > 20) {
          dutyCyclePct = Math.max(
            1,
            Math.min(99, Math.round((tracker.highAccumMs / tracker.totalAccumMs) * 100))
          );
        }
      }
    }

    // 2. Check high-frequency hardware source (>12 Hz clocks, crystals, PWM) if no sub-Nyquist lock
    if (measuredHz <= 0 && holeId && voltage !== null) {
      const netHoles = collectSameNetHoles(holeId, wires, snapshot, protoConfig, trackCuts);
      const hw = detectHardwareCarrierFrequency(
        holeId,
        netHoles,
        components,
        snapshot,
        functionGen
      );
      if (hw && hw.frequencyHz > 0) {
        measuredHz = hw.frequencyHz;
        periodMs = 1000 / hw.frequencyHz;
        dutyCyclePct = hw.dutyCyclePct;
        pulseFlash = (snapshot.tickCount % 4) < 2;
      }
    }

    let signalState: FreqCounterSignalState = 'FLOATING';
    if (voltage === null) {
      signalState = 'FLOATING';
      measuredHz = 0;
      periodMs = null;
      dutyCyclePct = null;
    } else if (measuredHz > 0.01) {
      signalState = 'OSCILLATING';
    } else if (voltage >= triggerV) {
      signalState = 'STATIC_HIGH';
      dutyCyclePct = 100;
    } else {
      signalState = 'STATIC_LOW';
      dutyCyclePct = 0;
    }

    const { formattedFreq, unitLabel } = formatFrequencyDisplay(measuredHz);
    result[comp.id] = {
      id: comp.id,
      holeId,
      voltage,
      logic,
      drivenBy: holeState?.drivenBy,
      triggerV,
      frequencyHz: Number(measuredHz.toFixed(3)),
      formattedFreq: signalState === 'FLOATING' ? '--- Hz' : formattedFreq,
      unitLabel,
      periodMs,
      dutyCyclePct,
      edgeCount: tracker.edgeCount,
      signalState,
      pulseFlash,
    };
  }

  return result;
}
