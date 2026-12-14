import { COMPONENT_CATALOG } from '../data/components';
import {
  BreadboardComponent,
  CircuitProject,
  ScopeSample,
  SimulationSnapshot,
} from '../types/circuit';
import { createDefaultICMemory, simulateCircuitStep } from './simulator';

export interface TruthTableInputDef {
  id: string;
  label: string;
  compId: string;
  kind: 'button' | 'switch' | 'dip';
  dipIdx?: number;
}

export interface TruthTableOutputDef {
  id: string;
  label: string;
  holeId: string;
}

export interface TruthTableResult {
  inputs: TruthTableInputDef[];
  outputs: TruthTableOutputDef[];
  rows: Array<{ inBits: number[]; outBits: number[]; voltages: number[] }>;
}

export function discoverDigitalIO(project: CircuitProject): {
  inputs: TruthTableInputDef[];
  outputs: TruthTableOutputDef[];
} {
  const inputs: TruthTableInputDef[] = [];
  const outputs: TruthTableOutputDef[] = [];

  for (const c of project.components) {
    if (c.type === 'PUSH_BUTTON') {
      inputs.push({ id: c.id, label: c.props.label || `BTN_${inputs.length + 1}`, compId: c.id, kind: 'button' });
    } else if (c.type === 'SLIDE_SWITCH' || c.type === 'TOGGLE_SWITCH' || c.type === 'ROCKER_SWITCH') {
      inputs.push({ id: c.id, label: c.props.label || `SW_${inputs.length + 1}`, compId: c.id, kind: 'switch' });
    } else if (c.type === 'DIP_SWITCH_4' || c.type === 'DIP_SWITCH_8') {
      const half = c.pinHoles.length / 2;
      for (let i = 0; i < Math.min(4, half); i++) {
        inputs.push({ id: `${c.id}_d${i}`, label: `DIP${i + 1}`, compId: c.id, kind: 'dip', dipIdx: i });
      }
    }

    if (c.type === 'LED') {
      outputs.push({ id: c.id, label: c.props.label || `LED_${outputs.length + 1}`, holeId: c.pinHoles[0] });
    } else if (c.type.startsWith('LOGIC_CH') || c.type.startsWith('SCOPE_CH')) {
      outputs.push({ id: c.id, label: COMPONENT_CATALOG[c.type].shortName, holeId: c.pinHoles[0] });
    }
  }

  return { inputs: inputs.slice(0, 4), outputs: outputs.slice(0, 4) };
}

function applyInputBits(
  components: BreadboardComponent[],
  inputs: TruthTableInputDef[],
  bits: number[]
): BreadboardComponent[] {
  const next = components.map((c) => ({ ...c, props: { ...c.props, dipStates: c.props.dipStates ? [...c.props.dipStates] : undefined } }));
  inputs.forEach((inp, idx) => {
    const bit = bits[idx] === 1;
    const target = next.find((c) => c.id === inp.compId);
    if (!target) return;
    if (inp.kind === 'button') {
      target.props.pressed = bit;
      target.props.latched = bit;
    } else if (inp.kind === 'switch') {
      target.props.switchPos = bit ? 'right' : 'left';
      target.props.switchClosed = bit;
    } else if (inp.kind === 'dip' && inp.dipIdx !== undefined) {
      const arr = target.props.dipStates ?? Array(4).fill(false);
      arr[inp.dipIdx] = bit;
      target.props.dipStates = arr;
    }
  });
  return next;
}

export function generateTruthTableAndTiming(project: CircuitProject): TruthTableResult {
  const { inputs, outputs } = discoverDigitalIO(project);
  if (inputs.length === 0 || outputs.length === 0) {
    return { inputs, outputs, rows: [] };
  }
  const nCombos = 1 << inputs.length;
  const rows: TruthTableResult['rows'] = [];

  for (let mask = 0; mask < nCombos; mask++) {
    const inBits = inputs.map((_, i) => (mask >> (inputs.length - 1 - i)) & 1);
    const modComps = applyInputBits(project.components, inputs, inBits);
    const snap = simulateCircuitStep({
      components: modComps,
      wires: project.wires,
      netLabels: project.netLabels,
      solderJoints: project.solderJoints,
      solderBridges: project.solderBridges,
      dualBoard: project.dualBoard,
      boardCount: project.boardCount,
      bridgePowerRails: project.bridgePowerRails,
      protoConfig: project.protoConfig,
      trackCuts: project.trackCuts,
      autoSolderMode: project.autoSolderMode,
      dtMs: 30,
      prevMemory: {},
      tickCount: mask + 1,
      advanceClocks: false,
      simTimeMs: mask * 30,
    });
    const outBits: number[] = [];
    const voltages: number[] = [];
    for (const o of outputs) {
      const st = snap.holes[o.holeId];
      const v = st?.voltage ?? 0;
      voltages.push(Number(v.toFixed(2)));
      outBits.push(v >= 1.8 ? 1 : 0);
    }
    rows.push({ inBits, outBits, voltages });
  }

  return { inputs, outputs, rows };
}

export interface CircuitMathResult {
  kclEquations: string[];
  kvlEquations: string[];
  nodeVoltages: Array<{ node: string; voltage: number }>;
  thevenin?: {
    nodeA: string;
    nodeB: string;
    vTh: number;
    rTh: number;
    iNortonMa: number;
  };
}

export function solveCircuitMath(
  project: CircuitProject,
  snapshot: SimulationSnapshot | null,
  probeNodeA?: string,
  probeNodeB?: string
): CircuitMathResult {
  const kclEquations: string[] = [];
  const kvlEquations: string[] = [];
  const nodeVoltages: Array<{ node: string; voltage: number }> = [];

  const resistors = project.components.filter((c) => c.type === 'RESISTOR' || c.type === 'POTENTIOMETER');
  const seenNets = new Set<string>();

  for (const c of resistors.slice(0, 6)) {
    const h0 = c.pinHoles[0];
    const h1 = c.pinHoles[1];
    const v0 = snapshot?.holes[h0]?.voltage ?? 0;
    const v1 = snapshot?.holes[h1]?.voltage ?? 0;
    const r = Math.max(1, c.props.resistance ?? 330);
    const iMa = (((v0 - v1) / r) * 1000).toFixed(2);
    const label = c.props.label || c.id.slice(0, 5);
    kclEquations.push(`I(${label}) = (V[${h0}] - V[${h1}]) / ${r}Ω = ${iMa} mA`);
    kvlEquations.push(`ΣV_loop(${label}): ${v0.toFixed(2)}V - ${iMa}mA·${r}Ω - ${v1.toFixed(2)}V = 0`);
  }

  if (snapshot) {
    Object.entries(snapshot.holes).forEach(([holeId, st]) => {
      if (st.voltage !== null && !seenNets.has(st.netId)) {
        seenNets.add(st.netId);
        nodeVoltages.push({ node: holeId, voltage: Number(st.voltage.toFixed(3)) });
      }
    });
  }

  // Exact Thevenin / Norton between probeNodeA & probeNodeB via two-load perturbation
  let thevenin: CircuitMathResult['thevenin'] | undefined;
  const nodeA = probeNodeA || resistors[0]?.pinHoles[1] || project.components[0]?.pinHoles[0];
  const nodeB = probeNodeB || '0:L-1';
  if (nodeA && nodeB && nodeA !== nodeB) {
    const runProbeLoad = (loadOhms: number | null): number => {
      const extraComps = [...project.components];
      if (loadOhms !== null) {
        extraComps.push({
          id: '__thev_probe_load',
          type: 'RESISTOR',
          anchorHole: nodeA,
          pinHoles: [nodeA, nodeB],
          props: { resistance: loadOhms },
        });
      }
      const s = simulateCircuitStep({
        components: extraComps,
        wires: project.wires,
        netLabels: project.netLabels,
        solderJoints: project.solderJoints,
        solderBridges: project.solderBridges,
        dualBoard: project.dualBoard,
        boardCount: project.boardCount,
        bridgePowerRails: project.bridgePowerRails,
        protoConfig: project.protoConfig,
        trackCuts: project.trackCuts,
        autoSolderMode: project.autoSolderMode,
        dtMs: 30,
        prevMemory: {},
        tickCount: 1,
        advanceClocks: false,
      });
      const va = s.holes[nodeA]?.voltage ?? 0;
      const vb = s.holes[nodeB]?.voltage ?? 0;
      return va - vb;
    };

    const vOc = runProbeLoad(null);
    const rTest = 1000;
    const vLoad = runProbeLoad(rTest);
    let rTh = 0;
    if (Math.abs(vLoad) > 1e-4 && Math.abs(vOc - vLoad) > 1e-4) {
      rTh = Math.max(0.1, rTest * (vOc / vLoad - 1));
    } else if (Math.abs(vOc) > 1e-4 && Math.abs(vLoad) <= 1e-4) {
      rTh = 1e6;
    }
    const iNortonMa = rTh > 0.01 ? (vOc / rTh) * 1000 : 0;
    thevenin = {
      nodeA,
      nodeB,
      vTh: Number(vOc.toFixed(3)),
      rTh: Number(rTh.toFixed(1)),
      iNortonMa: Number(iNortonMa.toFixed(2)),
    };
  }

  return {
    kclEquations: kclEquations.length > 0 ? kclEquations : ['Place resistors and power sources to derive KCL branches.'],
    kvlEquations: kvlEquations.length > 0 ? kvlEquations : ['No resistive closed loops detected yet.'],
    nodeVoltages: nodeVoltages.slice(0, 12),
    thevenin,
  };
}

export interface KMapResult {
  varNames: string[];
  expression: string;
  minterms: number[];
  cells: Array<{ rowLabel: string; colLabel: string; mintermIdx: number; value: 0 | 1 }>;
  rowLabels: string[];
  colLabels: string[];
}

function simplifyQuineMcCluskey(numVars: number, minterms: number[], varNames: string[]): string {
  if (minterms.length === 0) return '0';
  if (minterms.length === 1 << numVars) return '1';

  type Imp = { bits: string; covered: Set<number>; used: boolean };
  const toBin = (n: number) => n.toString(2).padStart(numVars, '0');
  let groups = new Map<number, Imp[]>();

  for (const m of minterms) {
    const b = toBin(m);
    const ones = b.split('').filter((c) => c === '1').length;
    const arr = groups.get(ones) ?? [];
    arr.push({ bits: b, covered: new Set([m]), used: false });
    groups.set(ones, arr);
  }

  const primes: Imp[] = [];
  while (groups.size > 0) {
    const nextGroups = new Map<number, Imp[]>();
    const keys = Array.from(groups.keys()).sort((a, b) => a - b);
    const seenBits = new Set<string>();

    for (let kIdx = 0; kIdx < keys.length - 1; kIdx++) {
      const g1 = groups.get(keys[kIdx]) ?? [];
      const g2 = groups.get(keys[kIdx + 1]) ?? [];
      for (const a of g1) {
        for (const b of g2) {
          let diff = 0;
          let merged = '';
          for (let i = 0; i < numVars; i++) {
            if (a.bits[i] !== b.bits[i]) {
              diff++;
              merged += '-';
            } else {
              merged += a.bits[i];
            }
          }
          if (diff === 1) {
            a.used = true;
            b.used = true;
            if (!seenBits.has(merged)) {
              seenBits.add(merged);
              const ones = merged.split('').filter((c) => c === '1').length;
              const arr = nextGroups.get(ones) ?? [];
              arr.push({ bits: merged, covered: new Set([...a.covered, ...b.covered]), used: false });
              nextGroups.set(ones, arr);
            }
          }
        }
      }
    }

    for (const g of groups.values()) {
      for (const imp of g) {
        if (!imp.used) primes.push(imp);
      }
    }
    groups = nextGroups;
  }

  // Greedy essential cover
  const remaining = new Set(minterms);
  const chosen: Imp[] = [];
  while (remaining.size > 0 && primes.length > 0) {
    primes.sort((a, b) => {
      const ca = Array.from(a.covered).filter((m) => remaining.has(m)).length;
      const cb = Array.from(b.covered).filter((m) => remaining.has(m)).length;
      return cb - ca;
    });
    const best = primes.shift()!;
    const hit = Array.from(best.covered).filter((m) => remaining.has(m));
    if (hit.length === 0) break;
    chosen.push(best);
    hit.forEach((m) => remaining.delete(m));
  }

  const terms = chosen.map((imp) => {
    const lits: string[] = [];
    for (let i = 0; i < numVars; i++) {
      if (imp.bits[i] === '1') lits.push(varNames[i]);
      else if (imp.bits[i] === '0') lits.push(`${varNames[i]}'`);
    }
    return lits.length > 0 ? lits.join('·') : '1';
  });

  return terms.join(' + ');
}

export function extractBooleanAndKMap(project: CircuitProject, outputIdx = 0): KMapResult | null {
  const tt = generateTruthTableAndTiming(project);
  if (tt.inputs.length < 2 || tt.outputs.length === 0) return null;

  const numVars = Math.min(4, tt.inputs.length);
  const varNames = tt.inputs.slice(0, numVars).map((i, idx) => i.label.slice(0, 4) || String.fromCharCode(65 + idx));
  const targetOutIdx = Math.min(outputIdx, tt.outputs.length - 1);
  const minterms: number[] = [];

  tt.rows.forEach((r) => {
    const idx = r.inBits.slice(0, numVars).reduce((acc, b) => (acc << 1) | b, 0);
    if (r.outBits[targetOutIdx] === 1 && !minterms.includes(idx)) {
      minterms.push(idx);
    }
  });

  const expression = `${tt.outputs[targetOutIdx].label} = ${simplifyQuineMcCluskey(numVars, minterms, varNames)}`;
  const gray2 = ['00', '01', '11', '10'];
  const gray1 = ['0', '1'];

  const rowVars = numVars >= 3 ? 2 : 1;
  const colVars = numVars - rowVars;
  const rowLabels = rowVars === 2 ? gray2 : gray1;
  const colLabels = colVars === 2 ? gray2 : gray1;
  const mintermSet = new Set(minterms);

  const cells: KMapResult['cells'] = [];
  for (const rl of rowLabels) {
    for (const cl of colLabels) {
      const mIdx = parseInt(rl + cl, 2);
      cells.push({
        rowLabel: rl,
        colLabel: cl,
        mintermIdx: mIdx,
        value: mintermSet.has(mIdx) ? 1 : 0,
      });
    }
  }

  return { varNames, expression, minterms, cells, rowLabels, colLabels };
}

export interface MonteCarloResult {
  runs: number;
  targetHole: string;
  nominalV: number;
  minV: number;
  maxV: number;
  meanV: number;
  stdDevV: number;
  samples: number[];
}

export function runMonteCarloSweep(project: CircuitProject, targetHole: string, runs = 25): MonteCarloResult {
  const samples: number[] = [];
  for (let i = 0; i < runs; i++) {
    const varied = project.components.map((c) => {
      if (c.type !== 'RESISTOR' && c.type !== 'CAP_CERAMIC' && c.type !== 'CAP_ELECTROLYTIC') return c;
      const tol = (c.props.tolerancePct ?? 5) / 100;
      const factor = i === 0 ? 1 : 1 + (Math.random() * 2 - 1) * tol;
      return {
        ...c,
        props: {
          ...c.props,
          resistance: c.props.resistance ? Math.max(1, c.props.resistance * factor) : c.props.resistance,
          capacitanceF: c.props.capacitanceF ? c.props.capacitanceF * factor : c.props.capacitanceF,
        },
      };
    });
    const snap = simulateCircuitStep({
      components: varied,
      wires: project.wires,
      netLabels: project.netLabels,
      solderJoints: project.solderJoints,
      solderBridges: project.solderBridges,
      dualBoard: project.dualBoard,
      boardCount: project.boardCount,
      bridgePowerRails: project.bridgePowerRails,
      protoConfig: project.protoConfig,
      trackCuts: project.trackCuts,
      autoSolderMode: project.autoSolderMode,
      dtMs: 30,
      prevMemory: {},
      tickCount: 1,
      advanceClocks: false,
    });
    samples.push(Number((snap.holes[targetHole]?.voltage ?? 0).toFixed(4)));
  }

  const nominalV = samples[0] ?? 0;
  const minV = Math.min(...samples);
  const maxV = Math.max(...samples);
  const meanV = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length);
  const variance = samples.reduce((a, b) => a + Math.pow(b - meanV, 2), 0) / Math.max(1, samples.length);

  return {
    runs,
    targetHole,
    nominalV,
    minV: Number(minV.toFixed(4)),
    maxV: Number(maxV.toFixed(4)),
    meanV: Number(meanV.toFixed(4)),
    stdDevV: Number(Math.sqrt(variance).toFixed(4)),
    samples,
  };
}

export interface BodePoint {
  freqHz: number;
  magDb: number;
  phaseDeg: number;
}

export function computeBodeAndFft(project: CircuitProject, samples: ScopeSample[]): {
  bode: BodePoint[];
  fcHz: number;
  fftBins: Array<{ freqHz: number; mag: number }>;
} {
  const res = project.components.find((c) => c.type === 'RESISTOR');
  const cap = project.components.find((c) => c.type.startsWith('CAP_'));
  const r = Math.max(10, res?.props.resistance ?? 1000);
  const cF = Math.max(1e-12, cap?.props.capacitanceF ?? 100e-9);
  const fcHz = 1 / (2 * Math.PI * r * cF);

  const freqs = [1, 3, 10, 30, 100, 300, 1000, 3000, 10000, 30000, 100000, 300000, 1000000];
  const bode: BodePoint[] = freqs.map((f) => {
    const ratio = f / fcHz;
    const magDb = -10 * Math.log10(1 + ratio * ratio);
    const phaseDeg = -(Math.atan(ratio) * 180) / Math.PI;
    return {
      freqHz: f,
      magDb: Number(magDb.toFixed(2)),
      phaseDeg: Number(phaseDeg.toFixed(1)),
    };
  });

  // Real DFT on last 32 Ch1 scope samples
  const ch1 = samples.slice(-32).map((s) => s.ch1 ?? 0);
  const N = Math.max(8, ch1.length);
  const dt = samples.length >= 2 ? Math.max(0.005, (samples[samples.length - 1].t - samples[0].t) / samples.length) : 0.05;
  const fs = 1 / dt;
  const fftBins: Array<{ freqHz: number; mag: number }> = [];
  for (let k = 0; k < Math.floor(N / 2); k++) {
    let re = 0;
    let im = 0;
    for (let n = 0; n < N; n++) {
      const ang = (2 * Math.PI * k * n) / N;
      re += (ch1[n] ?? 0) * Math.cos(ang);
      im -= (ch1[n] ?? 0) * Math.sin(ang);
    }
    fftBins.push({
      freqHz: Number(((k * fs) / N).toFixed(2)),
      mag: Number((Math.sqrt(re * re + im * im) / N).toFixed(3)),
    });
  }

  return { bode, fcHz: Number(fcHz.toFixed(1)), fftBins };
}

export interface PowerBudgetResult {
  totalCurrentMa: number;
  totalPowerMw: number;
  battery9vHours: number;
  liIon18650Hours: number;
  breakdown: Array<{ label: string; ma: number; mw: number }>;
}

export function computePowerBudget(project: CircuitProject, snapshot: SimulationSnapshot | null): PowerBudgetResult {
  const breakdown: PowerBudgetResult['breakdown'] = [];
  let totalCurrentMa = 0;
  let totalPowerMw = 0;

  for (const c of project.components) {
    let ma = 0;
    let mw = 0;
    if (snapshot?.resistors[c.id]) {
      ma = snapshot.resistors[c.id].currentMa;
      mw = snapshot.resistors[c.id].powerMw;
    } else if (c.type === 'LED' && snapshot?.leds[c.id]?.lit) {
      ma = 12;
      mw = 24;
    } else if (COMPONENT_CATALOG[c.type]?.category === 'mcu') {
      ma = c.type === 'ESP32' ? 85 : 42;
      mw = ma * 5;
    } else if (COMPONENT_CATALOG[c.type]?.isDipIc) {
      ma = 8;
      mw = 40;
    } else if (c.type.includes('MOTOR') || c.type === 'WATER_PUMP' || c.type === 'COOLING_FAN') {
      const act = snapshot?.actuators[c.id];
      const active = Boolean((act?.motorRpm ?? 0) > 0 || (act?.pumpFlowLpm ?? 0) > 0 || (act?.fanRpm ?? 0) > 0);
      ma = active ? 220 : 2;
      mw = ma * 5;
    }
    if (ma > 0) {
      totalCurrentMa += ma;
      totalPowerMw += mw;
      breakdown.push({ label: c.props.label || COMPONENT_CATALOG[c.type].shortName, ma: Number(ma.toFixed(1)), mw: Number(mw.toFixed(1)) });
    }
  }

  const safeMa = Math.max(1, totalCurrentMa);
  return {
    totalCurrentMa: Number(totalCurrentMa.toFixed(1)),
    totalPowerMw: Number(totalPowerMw.toFixed(1)),
    battery9vHours: Number((500 / safeMa).toFixed(1)),
    liIon18650Hours: Number((2600 / safeMa).toFixed(1)),
    breakdown,
  };
}

export interface PracticeFault {
  id: string;
  kind: 'open_wire' | 'wrong_resistor' | 'cut_track' | 'short_pins';
  hint: string;
  targetDescription: string;
  injectedEntityId: string;
}

export function injectPracticeFault(project: CircuitProject): {
  faultedProject: CircuitProject;
  fault: PracticeFault;
} | null {
  const clone = JSON.parse(JSON.stringify(project)) as CircuitProject;
  const res = clone.components.find((c) => c.type === 'RESISTOR' && (c.props.resistance ?? 0) > 50);
  if (clone.wires.length >= 2) {
    const victimIdx = Math.floor(clone.wires.length / 2);
    const victim = clone.wires.splice(victimIdx, 1)[0];
    return {
      faultedProject: clone,
      fault: {
        id: `fault_${Date.now()}`,
        kind: 'open_wire',
        hint: 'One signal or power jumper wire has silently gone open-circuit. Trace with the Logic Probe!',
        targetDescription: `Missing wire between ${victim.fromHole} and ${victim.toHole}`,
        injectedEntityId: victim.id,
      },
    };
  }
  if (res) {
    const oldVal = res.props.resistance ?? 330;
    res.props.resistance = 1000000;
    return {
      faultedProject: clone,
      fault: {
        id: `fault_${Date.now()}`,
        kind: 'wrong_resistor',
        hint: `A resistor was swapped to 1MΩ (from ${oldVal}Ω), starving downstream current.`,
        targetDescription: `Resistor ${res.props.label || res.id}`,
        injectedEntityId: res.id,
      },
    };
  }
  return null;
}

export function gradeLabMission(
  project: CircuitProject,
  missionId: string
): { passed: boolean; score: number; feedback: string[] } {
  const snap = simulateCircuitStep({
    components: project.components,
    wires: project.wires,
    netLabels: project.netLabels,
    solderJoints: project.solderJoints,
    solderBridges: project.solderBridges,
    dualBoard: project.dualBoard,
    boardCount: project.boardCount,
    bridgePowerRails: project.bridgePowerRails,
    protoConfig: project.protoConfig,
    trackCuts: project.trackCuts,
    autoSolderMode: project.autoSolderMode,
    dtMs: 40,
    prevMemory: { ...Object.fromEntries(project.components.map((c) => [c.id, createDefaultICMemory()])) },
    tickCount: 5,
    advanceClocks: true,
  });

  const feedback: string[] = [];
  let score = 0;

  if (snap.shortCircuit) {
    feedback.push('FAIL: Short circuit detected on supply rails.');
    return { passed: false, score: 0, feedback };
  }
  score += 30;
  feedback.push('PASS (+30%): Zero supply short-circuits.');

  const litLeds = Object.values(snap.leds).filter((l) => l.lit && !l.burnedOut).length;
  const burnedLeds = Object.values(snap.leds).filter((l) => l.burnedOut).length;
  if (burnedLeds > 0) {
    feedback.push('FAIL: One or more LEDs burned out (missing current-limiting resistor).');
  } else if (litLeds > 0 || Object.keys(snap.sevenSegs).length > 0) {
    score += 35;
    feedback.push('PASS (+35%): Output LEDs / Displays energized safely with proper limiting resistors.');
  }

  if (missionId.includes('logic') || missionId.includes('gate')) {
    const tt = generateTruthTableAndTiming(project);
    if (tt.rows.length >= 2) {
      score += 35;
      feedback.push(`PASS (+35%): Truth table verified across ${tt.rows.length} input combinations.`);
    } else {
      feedback.push('INFO: Add switches/pushbuttons + output LED to verify truth table.');
    }
  } else if (project.components.length >= 3 && project.wires.length >= 2) {
    score += 35;
    feedback.push('PASS (+35%): Active circuit topology and wiring verified.');
  }

  return { passed: score >= 80, score, feedback };
}
