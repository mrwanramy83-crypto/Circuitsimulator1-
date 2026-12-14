import { COMPONENT_CATALOG, getCatalogForComponent, getEffectiveLedVisual } from '../data/components';
import {
  ActuatorEvalState,
  BreadboardComponent,
  CapacitorEvalState,
  ComponentType,
  FunctionGenConfig,
  HoleElectricalState,
  ICInternalMemory,
  IcDiagnostic,
  LedEvalState,
  LogicLevel,
  NetLabel,
  ProtoBoardConfig,
  RealWorldPhysicsConfig,
  ResistorEvalState,
  RgbLedEvalState,
  SerialLogEntry,
  SevenSegEvalState,
  SimulationAlert,
  SimulationSnapshot,
  SolderBridge,
  SolderJoint,
  TrackCut,
  Wire,
} from '../types/circuit';
import { getAllHoles, getInternalNetId as baseGetInternalNetId } from './breadboard';
import { evaluateDigitalOrAnalogIc, SEVEN_SEG_FONT } from './icCatalogSim';
import { evaluateMcuComponent } from './mcuEngine';

interface NetDriver {
  voltage: number;
  strong: boolean;
  source: string;
  resistorOhms?: number;
}

interface ConductiveBranch {
  netA: string;
  netB: string;
  conductance: number; // 1 / Ohms
  offsetV?: number; // e.g., Backward-Euler cap voltage or diode drop
}

const DIGIT_PATTERNS: Array<[string, [boolean, boolean, boolean, boolean, boolean, boolean, boolean]]> = [
  ['0', [true, true, true, true, true, true, false]],
  ['1', [false, true, true, false, false, false, false]],
  ['2', [true, true, false, true, true, false, true]],
  ['3', [true, true, true, true, false, false, true]],
  ['4', [false, true, true, false, false, true, true]],
  ['5', [true, false, true, true, false, true, true]],
  ['6', [false, false, true, true, true, true, true]],
  ['6', [true, false, true, true, true, true, true]],
  ['7', [true, true, true, false, false, false, false]],
  ['8', [true, true, true, true, true, true, true]],
  ['9', [true, true, true, false, false, true, true]],
  ['9', [true, true, true, true, false, true, true]],
];

class UnionFind {
  parent: Map<string, string> = new Map();

  find(x: string): string {
    if (!this.parent.has(x)) {
      this.parent.set(x, x);
      return x;
    }
    let root = x;
    while (this.parent.get(root) !== root) {
      root = this.parent.get(root)!;
    }
    let cur = x;
    while (cur !== root) {
      const next = this.parent.get(cur)!;
      this.parent.set(cur, root);
      cur = next;
    }
    return root;
  }

  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

export function createDefaultICMemory(): ICInternalMemory {
  return {
    timerPhase: 0,
    timerPhase2: 0,
    timerOut: false,
    timerOut2: false,
    monoRemainingMs: 0,
    monoRemainingMs2: 0,
    prevTrigHigh: true,
    prevTrigHigh2: true,
    ff1Q: false,
    ff1PrevClk: false,
    ff2Q: false,
    ff2PrevClk: false,
    countVal: 0,
    prevClkA: false,
    prevClkB: false,
    latchBits: 0,
    shiftBits: 0,
    capVoltage: 0,
    bouncePhase: 0,
    mcuTimeMs: 0,
    mcuStepIdx: 0,
    mcuPinsOut: {},
    servoAngle: 90,
    stepperAngle: 0,
  };
}

export function computeDynamicResistance(comp: BreadboardComponent): number {
  if (comp.type === 'LDR') {
    const lux = Math.max(1, comp.props.lux ?? 300);
    return Math.round(500 * Math.pow(1000 / lux, 0.7));
  }
  if (comp.type === 'THERMISTOR') {
    const tC = comp.props.tempC ?? 25;
    const tK = tC + 273.15;
    return Math.round(10000 * Math.exp(3950 * (1 / tK - 1 / 298.15)));
  }
  return Math.max(1, comp.props.resistance ?? 330);
}

export function simulateCircuitStep(params: {
  components: BreadboardComponent[];
  wires: Wire[];
  netLabels?: NetLabel[];
  solderJoints?: SolderJoint[];
  solderBridges?: SolderBridge[];
  dualBoard: boolean;
  boardCount?: number;
  bridgePowerRails?: boolean;
  protoConfig?: ProtoBoardConfig;
  trackCuts?: TrackCut[];
  autoSolderMode?: boolean;
  functionGen?: FunctionGenConfig;
  realWorldPhysics?: RealWorldPhysicsConfig;
  dtMs: number;
  prevMemory: Record<string, ICInternalMemory>;
  tickCount: number;
  advanceClocks: boolean;
  simTimeMs?: number;
}): SimulationSnapshot {
  const {
    components,
    wires,
    netLabels = [],
    solderJoints = [],
    solderBridges = [],
    dualBoard,
    boardCount,
    bridgePowerRails,
    protoConfig,
    trackCuts = [],
    autoSolderMode = true,
    functionGen,
    realWorldPhysics,
    dtMs,
    prevMemory,
    tickCount,
    advanceClocks,
    simTimeMs = 0,
  } = params;
  const count = Math.max(1, Math.min(4, boardCount ?? (dualBoard ? 2 : 1)));
  const getInternalNetId = (holeId: string) => baseGetInternalNetId(holeId, protoConfig, trackCuts);
  const allHoles = getAllHoles(count, components, protoConfig);
  const dtSec = Math.max(0.005, dtMs / 1000);

  const isSolderableBoard = Boolean(protoConfig && protoConfig.variant !== 'breadboard');
  const enforceManualSolder = isSolderableBoard && autoSolderMode === false;
  const solderedHoleSet = new Set<string>(solderJoints.map((j) => j.holeId));
  const pinNetId = (holeId: string | undefined): string => {
    if (!holeId) return 'unconnected';
    if (enforceManualSolder && !holeId.startsWith('ws:') && !holeId.startsWith('mod:') && !solderedHoleSet.has(holeId)) {
      // Unsoldered pin on manual solder board stays electrically isolated from copper pad/strip
      return `unsoldered:${holeId}`;
    }
    return getInternalNetId(holeId);
  };

  const icMemory: Record<string, ICInternalMemory> = {};
  for (const comp of components) {
    icMemory[comp.id] = prevMemory[comp.id]
      ? { ...prevMemory[comp.id], mcuPinsOut: { ...(prevMemory[comp.id].mcuPinsOut ?? {}) } }
      : createDefaultICMemory();
  }

  // 1. Build 0-Ohm conductive nets
  const uf = new UnionFind();
  for (const h of allHoles) uf.find(getInternalNetId(h));
  for (const w of wires) {
    uf.union(pinNetId(w.fromHole), pinNetId(w.toHole));
  }

  // Stackable Arduino Shields pass-through (connect shield header pins to host Arduino pins)
  const compById = new Map(components.map((c) => [c.id, c]));
  for (const c of components) {
    if (c.props.stackedOnId) {
      const host = compById.get(c.props.stackedOnId);
      if (host) {
        const hostCat = getCatalogForComponent(host);
        const shieldCat = getCatalogForComponent(c);
        shieldCat.pins.forEach((sp, sIdx) => {
          const sHole = c.pinHoles[sIdx];
          if (!sHole) return;
          const hIdx = hostCat.pins.findIndex((hp) => hp.name.toUpperCase() === sp.name.toUpperCase());
          if (hIdx >= 0 && host.pinHoles[hIdx]) {
            uf.union(getInternalNetId(sHole), getInternalNetId(host.pinHoles[hIdx]));
          }
        });
      }
    }
  }

  // Connect pins/holes sharing the same Proteus Net Label (wireless named net)
  const holesByLabel = new Map<string, string[]>();
  for (const nl of netLabels) {
    const norm = nl.name.trim().toUpperCase();
    if (!norm) continue;
    const list = holesByLabel.get(norm) ?? [];
    list.push(nl.holeId);
    holesByLabel.set(norm, list);
  }
  holesByLabel.forEach((holes) => {
    for (let i = 1; i < holes.length; i++) {
      uf.union(getInternalNetId(holes[0]), getInternalNetId(holes[i]));
    }
  });

  // Molten solder bridges (good/overheated = solid 0-Ohm trace; cold = resistive 180-Ohm branch)
  for (const sb of solderBridges) {
    if (sb.quality !== 'cold') {
      uf.union(getInternalNetId(sb.fromHole), getInternalNetId(sb.toHole));
    }
  }

  // Linked power rails across merged/docked breadboards
  if (bridgePowerRails && count > 1) {
    for (let b = 0; b < count; b++) {
      uf.union(getInternalNetId(`${b}:L+1`), getInternalNetId(`${b}:R+1`));
      uf.union(getInternalNetId(`${b}:L-1`), getInternalNetId(`${b}:R-1`));
      if (b < count - 1) {
        uf.union(getInternalNetId(`${b}:R+1`), getInternalNetId(`${b + 1}:L+1`));
        uf.union(getInternalNetId(`${b}:R-1`), getInternalNetId(`${b + 1}:L-1`));
      }
    }
  }

  for (const c of components) {
    const mem = icMemory[c.id];
    if (c.type === 'PUSH_BUTTON' && c.pinHoles.length === 4) {
      uf.union(getInternalNetId(c.pinHoles[0]), getInternalNetId(c.pinHoles[2]));
      uf.union(getInternalNetId(c.pinHoles[1]), getInternalNetId(c.pinHoles[3]));
      const active = Boolean(c.props.pressed || c.props.latched);
      let closed = (c.props.contactMode ?? 'NO') === 'NO' ? active : !active;
      if ((c.props.bounceEnabled || (realWorldPhysics?.enabled && realWorldPhysics.switchBounce)) && active) {
        mem.bouncePhase = ((mem.bouncePhase ?? 0) + 1) % 6;
        if (mem.bouncePhase === 1 || mem.bouncePhase === 3) closed = !closed;
      }
      if (closed) {
        uf.union(pinNetId(c.pinHoles[0]), pinNetId(c.pinHoles[1]));
      }
    } else if (c.type === 'LIMIT_SWITCH' && c.pinHoles.length >= 2) {
      if (c.props.pressed) {
        uf.union(pinNetId(c.pinHoles[0]), pinNetId(c.pinHoles[1]));
      }
    } else if (c.type === 'SLIDE_SWITCH' || c.type === 'TOGGLE_SWITCH') {
      const pos = c.props.switchPos ?? 'left';
      if (c.type === 'SLIDE_SWITCH' && c.props.slideVariant === 'DPDT' && c.pinHoles.length >= 6) {
        if (pos === 'left') {
          uf.union(pinNetId(c.pinHoles[0]), pinNetId(c.pinHoles[1]));
          uf.union(pinNetId(c.pinHoles[3]), pinNetId(c.pinHoles[4]));
        } else {
          uf.union(pinNetId(c.pinHoles[1]), pinNetId(c.pinHoles[2]));
          uf.union(pinNetId(c.pinHoles[4]), pinNetId(c.pinHoles[5]));
        }
      } else if (c.pinHoles.length >= 3) {
        if (pos === 'left') uf.union(pinNetId(c.pinHoles[0]), pinNetId(c.pinHoles[1]));
        else uf.union(pinNetId(c.pinHoles[1]), pinNetId(c.pinHoles[2]));
      }
    } else if (c.type === 'ROCKER_SWITCH' && c.pinHoles.length >= 2) {
      if (c.props.switchClosed !== false) {
        uf.union(pinNetId(c.pinHoles[0]), pinNetId(c.pinHoles[1]));
      }
    } else if ((c.type === 'DIP_SWITCH_4' || c.type === 'DIP_SWITCH_8') && c.pinHoles.length >= 8) {
      const half = c.pinHoles.length / 2;
      const states = c.props.dipStates ?? Array(half).fill(false);
      for (let i = 0; i < half; i++) {
        if (states[i]) {
          uf.union(pinNetId(c.pinHoles[i]), pinNetId(c.pinHoles[c.pinHoles.length - 1 - i]));
        }
      }
    } else if (c.type === 'ROTARY_SWITCH' && c.pinHoles.length >= 5) {
      const pos = Math.max(0, Math.min(3, c.props.rotaryPos ?? 0));
      uf.union(pinNetId(c.pinHoles[0]), pinNetId(c.pinHoles[1 + pos]));
    } else if (c.type === 'SEVEN_SEG' && c.pinHoles.length === 10) {
      uf.union(pinNetId(c.pinHoles[2]), pinNetId(c.pinHoles[7]));
    } else if (c.type === 'RELAY_MODULE' && c.pinHoles.length === 6) {
      // Energize if prev state had IN HIGH & VCC/GND powered; default NC bridged
      const energized = mem.timerOut;
      if (energized) uf.union(pinNetId(c.pinHoles[4]), pinNetId(c.pinHoles[3]));
      else uf.union(pinNetId(c.pinHoles[4]), pinNetId(c.pinHoles[5]));
    }
  }

  const netOf = (holeId: string | undefined): string =>
    holeId ? uf.find(pinNetId(holeId)) : 'unconnected';

  // Advance timers
  if (advanceClocks) {
    for (const c of components) {
      if (c.type === 'NE555' || c.type === 'LM556') {
        const mem = icMemory[c.id];
        const freq = Math.max(0.25, Math.min(15, c.props.frequencyHz ?? 1.5));
        mem.timerPhase = (mem.timerPhase + dtSec * freq) % 1;
        mem.timerPhase2 = ((mem.timerPhase2 ?? 0) + dtSec * freq * 0.5) % 1;
        if (mem.monoRemainingMs > 0) mem.monoRemainingMs = Math.max(0, mem.monoRemainingMs - dtMs);
        if ((mem.monoRemainingMs2 ?? 0) > 0) mem.monoRemainingMs2 = Math.max(0, (mem.monoRemainingMs2 ?? 0) - dtMs);
      }
    }
  }

  const alerts: SimulationAlert[] = [];
  const icDiagnostics: IcDiagnostic[] = [];
  const serialLogs: SerialLogEntry[] = [];
  let shortCircuit = false;

  let netDrivers: Map<string, NetDriver[]> = new Map();
  let nodeVoltages: Map<string, number> = new Map();

  const addDriver = (net: string, driver: NetDriver) => {
    if (net === 'unconnected') return;
    let list = netDrivers.get(net);
    if (!list) {
      list = [];
      netDrivers.set(net, list);
    }
    list.push(driver);
  };

  const evaluateNetVoltage = (net: string): { voltage: number | null; strong: boolean; conflict: boolean; minRes?: number; source?: string } => {
    const drivers = netDrivers.get(net);
    if (drivers && drivers.length > 0) {
      const strongDrivers = drivers.filter((d) => d.strong);
      if (strongDrivers.length > 0) {
        const voltages = strongDrivers.map((d) => d.voltage);
        const minV = Math.min(...voltages);
        const maxV = Math.max(...voltages);
        if (maxV - minV >= 2.0) {
          return { voltage: 0, strong: true, conflict: true, source: strongDrivers[0].source };
        }
        const avg = voltages.reduce((a, b) => a + b, 0) / voltages.length;
        return { voltage: avg, strong: true, conflict: false, source: strongDrivers[0].source };
      }
      const minRes = Math.min(...drivers.map((d) => d.resistorOhms ?? 1000));
      const solved = nodeVoltages.get(net);
      if (solved !== undefined) {
        return { voltage: solved, strong: false, conflict: false, minRes, source: drivers[0].source };
      }
      const vAvg = drivers.reduce((a, d) => a + d.voltage, 0) / drivers.length;
      return { voltage: vAvg, strong: false, conflict: false, minRes, source: drivers[0].source };
    }
    const solved = nodeVoltages.get(net);
    if (solved !== undefined) {
      return { voltage: solved, strong: false, conflict: false, source: 'Analog Node' };
    }
    return { voltage: null, strong: false, conflict: false };
  };

  const readLogic = (holeId: string | undefined, defaultHigh = false): boolean => {
    if (!holeId) return defaultHigh;
    const res = evaluateNetVoltage(netOf(holeId));
    if (res.voltage === null) return defaultHigh;
    return res.voltage >= 1.8;
  };

  const readVoltage = (holeId: string | undefined): number | null => {
    if (!holeId) return null;
    return evaluateNetVoltage(netOf(holeId)).voltage;
  };

  const solveConductiveNetwork = (iterations: number) => {
    const branches: ConductiveBranch[] = [];
    const participatingNets = new Set<string>();

    for (const c of components) {
      if (c.type === 'RESISTOR' || c.type === 'LDR' || c.type === 'THERMISTOR' || c.type === 'INDUCTOR') {
        if (c.pinHoles.length < 2) continue;
        const nA = netOf(c.pinHoles[0]);
        const nB = netOf(c.pinHoles[1]);
        if (nA === nB) continue;
        const ohms = c.type === 'INDUCTOR' ? 1.5 : computeDynamicResistance(c);
        branches.push({ netA: nA, netB: nB, conductance: 1 / ohms });
        participatingNets.add(nA);
        participatingNets.add(nB);
      } else if (c.type === 'POTENTIOMETER' && c.pinHoles.length >= 3) {
        const n1 = netOf(c.pinHoles[0]);
        const nW = netOf(c.pinHoles[1]);
        const n3 = netOf(c.pinHoles[2]);
        const rTot = Math.max(100, c.props.resistance ?? 10000);
        const pos = Math.max(0, Math.min(100, c.props.wiperPos ?? 50)) / 100;
        const frac = c.props.potStyle === 'rotary-log' ? (Math.pow(10, pos) - 1) / 9 : pos;
        const r1 = Math.max(5, rTot * frac);
        const r2 = Math.max(5, rTot * (1 - frac));
        if (n1 !== nW) branches.push({ netA: n1, netB: nW, conductance: 1 / r1 });
        if (nW !== n3) branches.push({ netA: nW, netB: n3, conductance: 1 / r2 });
        participatingNets.add(n1);
        participatingNets.add(nW);
        participatingNets.add(n3);
      } else if (c.type === 'CAP_CERAMIC' || c.type === 'CAP_ELECTROLYTIC' || c.type === 'CAP_VARIABLE') {
        if (c.pinHoles.length < 2) continue;
        const nA = netOf(c.pinHoles[0]);
        const nB = netOf(c.pinHoles[1]);
        if (nA === nB) continue;
        const capF = Math.max(1e-12, c.props.capacitanceF ?? (c.type === 'CAP_ELECTROLYTIC' ? 100e-6 : 100e-9));
        const gCap = Math.min(0.2, capF / dtSec);
        if (gCap > 1e-9) {
          branches.push({ netA: nA, netB: nB, conductance: gCap, offsetV: icMemory[c.id].capVoltage ?? 0 });
          participatingNets.add(nA);
          participatingNets.add(nB);
        }
      }
    }

    for (const sb of solderBridges) {
      if (sb.quality !== 'cold') continue;
      const nA = netOf(sb.fromHole);
      const nB = netOf(sb.toHole);
      if (nA === nB) continue;
      branches.push({ netA: nA, netB: nB, conductance: 1 / 180 });
      participatingNets.add(nA);
      participatingNets.add(nB);
    }

    const fixedNets = new Set<string>();
    const nextNodeV = new Map<string, number>();

    for (const [net] of netDrivers.entries()) {
      const ev = evaluateNetVoltage(net);
      if (ev.strong && ev.voltage !== null) {
        fixedNets.add(net);
        nextNodeV.set(net, ev.voltage);
      }
    }
    for (const n of participatingNets) {
      if (!nextNodeV.has(n)) {
        nextNodeV.set(n, nodeVoltages.get(n) ?? 0);
      }
    }

    const adj = new Map<string, Array<{ other: string; g: number; offsetSigned: number }>>();
    for (const br of branches) {
      const off = br.offsetV ?? 0;
      if (!adj.has(br.netA)) adj.set(br.netA, []);
      if (!adj.has(br.netB)) adj.set(br.netB, []);
      adj.get(br.netA)!.push({ other: br.netB, g: br.conductance, offsetSigned: off });
      adj.get(br.netB)!.push({ other: br.netA, g: br.conductance, offsetSigned: -off });
    }

    const diodes = components.filter(
      (c) => c.type === 'DIODE_RECTIFIER' || c.type === 'DIODE_ZENER' || c.type === 'DIODE_SCHOTTKY'
    );

    for (let iter = 0; iter < iterations; iter++) {
      for (const net of participatingNets) {
        if (fixedNets.has(net)) continue;
        const edges = adj.get(net);
        if (!edges || edges.length === 0) continue;
        let sumG = 0;
        let sumGV = 0;
        for (const e of edges) {
          const vOther = nextNodeV.get(e.other);
          if (vOther === undefined) continue;
          sumG += e.g;
          sumGV += e.g * (vOther + e.offsetSigned);
        }
        if (sumG > 0) {
          nextNodeV.set(net, sumGV / sumG);
        }
      }

      for (const d of diodes) {
        if (d.pinHoles.length < 2) continue;
        const nA = netOf(d.pinHoles[0]);
        const nK = netOf(d.pinHoles[1]);
        const vA = nextNodeV.get(nA);
        const vK = nextNodeV.get(nK);
        if (vA === undefined && vK === undefined) continue;

        const vf = d.type === 'DIODE_SCHOTTKY' ? 0.25 : d.type === 'DIODE_RECTIFIER' && d.props.diodeModel === '1N4148' ? 0.65 : 0.7;
        const vz = d.type === 'DIODE_ZENER' ? d.props.zenerVoltage ?? 5.1 : 1000;

        const curA = vA ?? 0;
        const curK = vK ?? 0;

        if (curA - curK > vf) {
          if (!fixedNets.has(nK) && fixedNets.has(nA)) nextNodeV.set(nK, curA - vf);
          else if (!fixedNets.has(nA) && fixedNets.has(nK)) nextNodeV.set(nA, curK + vf);
          else if (!fixedNets.has(nK) && vA !== undefined) nextNodeV.set(nK, curA - vf);
        } else if (d.type === 'DIODE_ZENER' && curK - curA > vz) {
          if (!fixedNets.has(nK) && fixedNets.has(nA)) nextNodeV.set(nK, curA + vz);
          else if (!fixedNets.has(nA) && fixedNets.has(nK)) nextNodeV.set(nA, curK - vz);
          else if (!fixedNets.has(nK) && vA !== undefined) nextNodeV.set(nK, curA + vz);
        }
      }
    }

    nodeVoltages = nextNodeV;
    for (const [n, v] of nodeVoltages.entries()) {
      if (!fixedNets.has(n) && adj.has(n)) {
        const edges = adj.get(n)!;
        const minRes = edges.length > 0 ? Math.min(...edges.map((e) => 1 / Math.max(1e-9, e.g))) : 330;
        addDriver(n, { voltage: v, strong: false, source: 'Passive Net', resistorOhms: Math.round(minRes) });
      }
    }
  };

  // Iterative solver passes (9 passes ensure full 2-digit cascaded flip-flop + NAND reset + decoder settling)
  const PASSES = 9;
  const reportedDiag = new Set<string>();
  const stepEdgeLock = new Set<string>();

  for (let pass = 0; pass < PASSES; pass++) {
    netDrivers = new Map();

    // 1. Power Sources (9V Battery, 18650 Pack, Solar Charger, & Bench DC PSU) + Function Gen Injection
    const physicalSupplyNets = new Set<string>();
    const rippleOffset =
      realWorldPhysics?.enabled && realWorldPhysics.psuRipple
        ? Math.sin((simTimeMs / 1000) * 2 * Math.PI * 120) * 0.035
        : 0;
    const loadSag =
      realWorldPhysics?.enabled && realWorldPhysics.parasiticResistance
        ? Math.min(0.28, components.length * 0.012)
        : 0;

    for (const c of components) {
      if ((c.type === 'BATTERY_9V' || c.type === 'HOLDER_18650_2X' || c.type === 'SOLAR_CHARGER') && c.pinHoles.length >= 2) {
        physicalSupplyNets.add(netOf(c.pinHoles[0]));
        physicalSupplyNets.add(netOf(c.pinHoles[1]));
        if (c.props.batteryOn !== false) {
          const baseV = c.type === 'HOLDER_18650_2X' ? 7.4 : c.type === 'SOLAR_CHARGER' ? 5.0 : 9.0;
          addDriver(netOf(c.pinHoles[0]), { voltage: Math.max(0, baseV + rippleOffset - loadSag), strong: true, source: `${c.type} (+)` });
          addDriver(netOf(c.pinHoles[1]), { voltage: 0.0, strong: true, source: `${c.type} (-)` });
        }
      } else if (c.type === 'DC_POWER_SUPPLY' && c.pinHoles.length >= 2) {
        physicalSupplyNets.add(netOf(c.pinHoles[0]));
        physicalSupplyNets.add(netOf(c.pinHoles[1]));
        if (c.props.supplyOn !== false) {
          const v = c.props.supplyVoltage ?? 5.0;
          addDriver(netOf(c.pinHoles[0]), { voltage: Math.max(0, v + rippleOffset - loadSag * 0.4), strong: true, source: `PSU ${v.toFixed(1)}V` });
          addDriver(netOf(c.pinHoles[1]), { voltage: 0.0, strong: true, source: 'PSU GND' });
        }
      }
    }

    if (functionGen?.enabled && functionGen.targetHole) {
      const freq = Math.max(0.1, functionGen.frequencyHz);
      const phase = ((simTimeMs / 1000) * freq) % 1;
      let norm = 0;
      if (functionGen.waveform === 'sine') norm = Math.sin(phase * 2 * Math.PI);
      else if (functionGen.waveform === 'square') norm = phase < 0.5 ? 1 : -1;
      else if (functionGen.waveform === 'triangle') norm = phase < 0.5 ? phase * 4 - 1 : 3 - phase * 4;
      else norm = phase * 2 - 1;
      const vOut = functionGen.offsetV + (functionGen.amplitudeV * 0.5) * norm;
      addDriver(netOf(functionGen.targetHole), { voltage: vOut, strong: true, source: `FuncGen ${functionGen.waveform}` });
    }

    // Proteus Virtual Power/Ground Terminals for labeled VCC/+5V/GND nets without a separate physical battery
    holesByLabel.forEach((holes, norm) => {
      if (holes.length === 0) return;
      const net = netOf(holes[0]);
      if (physicalSupplyNets.has(net)) return;
      if (norm === 'GND' || norm === 'VSS' || norm === '0V') {
        addDriver(net, { voltage: 0.0, strong: true, source: `Proteus ${norm}` });
      } else if (norm === 'VCC' || norm === 'VDD' || norm === '+5V' || norm === '5V') {
        addDriver(net, { voltage: 5.0, strong: true, source: `Proteus ${norm}` });
      } else if (norm === '+3.3V' || norm === '3V3' || norm === '3.3V') {
        addDriver(net, { voltage: 3.3, strong: true, source: `Proteus ${norm}` });
      } else if (norm === '+9V' || norm === '9V') {
        addDriver(net, { voltage: 9.0, strong: true, source: `Proteus ${norm}` });
      } else if (norm === '+12V' || norm === '12V') {
        addDriver(net, { voltage: 12.0, strong: true, source: `Proteus ${norm}` });
      }
    });

    // 2. Linear Voltage Regulators (7805, 7809, 7812, 7905, LM317)
    for (const c of components) {
      if (c.pinHoles.length < 3) continue;
      if (c.type === 'REGULATOR_7805' || c.type === 'REGULATOR_7809' || c.type === 'REGULATOR_7812') {
        const vIn = readVoltage(c.pinHoles[0]);
        const vGnd = readVoltage(c.pinHoles[1]);
        const target = c.type === 'REGULATOR_7805' ? 5.0 : c.type === 'REGULATOR_7809' ? 9.0 : 12.0;
        if (vIn !== null && vIn >= target + 1.5 && vGnd !== null && Math.abs(vGnd) <= 0.6) {
          addDriver(netOf(c.pinHoles[2]), { voltage: target, strong: true, source: `${c.type.slice(-4)} +${target}V` });
        }
      } else if (c.type === 'REGULATOR_7905') {
        const vGnd = readVoltage(c.pinHoles[0]);
        const vIn = readVoltage(c.pinHoles[1]);
        if (vIn !== null && vIn <= -6.5 && vGnd !== null && Math.abs(vGnd) <= 0.6) {
          addDriver(netOf(c.pinHoles[2]), { voltage: -5.0, strong: true, source: '7905 -5V' });
        }
      } else if (c.type === 'REGULATOR_LM317') {
        const vAdj = readVoltage(c.pinHoles[0]) ?? 0;
        const vIn = readVoltage(c.pinHoles[2]);
        if (vIn !== null && vIn >= 3.0) {
          const outV = Math.min(vIn - 1.5, Math.max(1.25, vAdj + 1.25));
          addDriver(netOf(c.pinHoles[1]), { voltage: outV, strong: true, source: `LM317 ${outV.toFixed(2)}V` });
        }
      }
    }

    // Check short circuit
    shortCircuit = false;
    for (const [net] of netDrivers.entries()) {
      if (evaluateNetVoltage(net).conflict) shortCircuit = true;
    }
    if (shortCircuit) break;

    if (pass === 0) {
      solveConductiveNetwork(12);
    }

    // 3. Evaluate Microcontrollers
    for (const c of components) {
      const cat = COMPONENT_CATALOG[c.type];
      if (cat.category !== 'mcu') continue;
      const { overVoltagePins } = evaluateMcuComponent({
        comp: c,
        mem: icMemory[c.id],
        dtMs,
        advanceClocks: advanceClocks && pass === 0,
        simTimeMs,
        readPinVoltage: (idx) => readVoltage(c.pinHoles[idx]),
        drivePin: (idx, voltage, strong = true) =>
          addDriver(netOf(c.pinHoles[idx]), { voltage, strong, source: cat.shortName }),
        pushSerialLog: (entry) => serialLogs.push(entry),
      });
      if (pass === PASSES - 1 && overVoltagePins.length > 0) {
        alerts.push({
          id: `mcu-ov-${c.id}`,
          severity: 'error',
          title: `${cat.shortName}: 5V Over-Voltage on 3.3V Pin`,
          detail: `Pin(s) ${overVoltagePins.slice(0, 3).join(', ')} exceeded 3.6V limit.`,
          componentId: c.id,
        });
      }
    }

    // 4. Evaluate Sensors (producing analog/digital output voltages)
    for (const c of components) {
      if (c.type === 'SENSOR_HCSR04' && c.pinHoles.length >= 4) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[3]);
        if (vcc !== null && vcc >= 4.2 && gnd !== null && gnd <= 0.6) {
          const trig = readLogic(c.pinHoles[1], false);
          const distCm = c.props.distanceCm ?? 45;
          // Output proportional pulse or HIGH if triggered
          const vOut = trig ? 5.0 : Math.min(5.0, (distCm / 400) * 5.0);
          addDriver(netOf(c.pinHoles[2]), { voltage: trig ? 5.0 : vOut * 0.2, strong: true, source: `HC-SR04 (${distCm}cm)` });
        }
      } else if (c.type === 'SENSOR_DHT11' && c.pinHoles.length >= 3) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[2]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          const pulse = (tickCount % 6) < 3 ? 5.0 : 0.0;
          addDriver(netOf(c.pinHoles[1]), { voltage: pulse, strong: false, source: 'DHT11 Data', resistorOhms: 4700 });
        }
      } else if (c.type === 'SENSOR_LM35' && c.pinHoles.length >= 3) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[2]);
        if (vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6) {
          const tC = c.props.tempC ?? 25;
          const vOut = Math.max(0, Math.min(1.5, tC * 0.01));
          addDriver(netOf(c.pinHoles[1]), { voltage: vOut, strong: true, source: `LM35 (${tC}°C)` });
        }
      } else if (c.type === 'SENSOR_PIR' && c.pinHoles.length >= 3) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[2]);
        if (vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6) {
          addDriver(netOf(c.pinHoles[1]), { voltage: c.props.motionDetected ? 3.3 : 0.0, strong: true, source: 'PIR' });
        }
      } else if (c.type === 'SENSOR_IR' && c.pinHoles.length >= 3) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[1]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          // Active-LOW on obstacle
          addDriver(netOf(c.pinHoles[2]), { voltage: c.props.irObstacle ? 0.0 : 5.0, strong: true, source: 'IR Sensor' });
        }
      } else if (c.type === 'SENSOR_GAS' && c.pinHoles.length >= 4) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[1]);
        if (vcc !== null && vcc >= 4.2 && gnd !== null && gnd <= 0.6) {
          const gas = c.props.gasLevelPct ?? 20;
          addDriver(netOf(c.pinHoles[2]), { voltage: gas >= 50 ? 5.0 : 0.0, strong: true, source: 'MQ DO' });
          addDriver(netOf(c.pinHoles[3]), { voltage: (gas / 100) * 5.0, strong: true, source: `MQ AO (${gas}%)` });
        }
      } else if (c.type === 'SENSOR_JOYSTICK' && c.pinHoles.length >= 5) {
        const gnd = readVoltage(c.pinHoles[0]);
        const vcc = readVoltage(c.pinHoles[1]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          const x = ((c.props.joyX ?? 50) / 100) * vcc;
          const y = ((c.props.joyY ?? 50) / 100) * vcc;
          addDriver(netOf(c.pinHoles[2]), { voltage: x, strong: true, source: 'Joy VRx' });
          addDriver(netOf(c.pinHoles[3]), { voltage: y, strong: true, source: 'Joy VRy' });
          addDriver(netOf(c.pinHoles[4]), { voltage: c.props.joyBtn ? 0.0 : vcc, strong: false, source: 'Joy SW', resistorOhms: 10000 });
        }
      } else if (c.type === 'KEYPAD_4X4' && c.pinHoles.length === 8 && c.props.activeKey) {
        const keys = [
          ['1', '2', '3', 'A'],
          ['4', '5', '6', 'B'],
          ['7', '8', '9', 'C'],
          ['*', '0', '#', 'D'],
        ];
        keys.forEach((rowArr, rIdx) => {
          const cIdx = rowArr.indexOf(c.props.activeKey!);
          if (cIdx >= 0) {
            const vr = readVoltage(c.pinHoles[rIdx]);
            const vc = readVoltage(c.pinHoles[4 + cIdx]);
            if (vr !== null && vc === null) addDriver(netOf(c.pinHoles[4 + cIdx]), { voltage: vr, strong: true, source: 'Keypad' });
            else if (vc !== null && vr === null) addDriver(netOf(c.pinHoles[rIdx]), { voltage: vc, strong: true, source: 'Keypad' });
          }
        });
      } else if ((c.type === 'IR_LINE_1CH' || c.type === 'IR_LINE_3CH' || c.type === 'IR_LINE_5CH') && c.pinHoles.length >= 3) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[1]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          const mask = c.props.irLineMask ?? (c.props.irObstacle ? 0b00100 : 0);
          for (let i = 2; i < c.pinHoles.length; i++) {
            const active = ((mask >> (i - 2)) & 1) === 1;
            addDriver(netOf(c.pinHoles[i]), { voltage: active ? 5.0 : 0.0, strong: true, source: 'IR Line' });
          }
        }
      } else if ((c.type === 'SENSOR_DHT22' || c.type === 'SENSOR_DS18B20') && c.pinHoles.length >= 3) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[2]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          const pulse = tickCount % 4 < 2 ? 3.3 : 0.0;
          addDriver(netOf(c.pinHoles[1]), { voltage: pulse, strong: false, source: c.type, resistorOhms: 4700 });
        }
      } else if (c.type === 'SENSOR_SOIL_MOISTURE' && c.pinHoles.length >= 4) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[1]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          const pct = c.props.soilMoisturePct ?? 45;
          addDriver(netOf(c.pinHoles[2]), { voltage: pct < 35 ? 5.0 : 0.0, strong: true, source: 'Soil DO' });
          addDriver(netOf(c.pinHoles[3]), { voltage: (1 - pct / 100) * 4.8, strong: true, source: `Soil ${pct}%` });
        }
      } else if ((c.type === 'SENSOR_MQ135' || c.type === 'SENSOR_RAIN') && c.pinHoles.length >= 4) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[1]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          const level = c.type === 'SENSOR_RAIN' ? (c.props.rainLevelPct ?? 0) : (c.props.gasLevelPct ?? 20);
          addDriver(netOf(c.pinHoles[2]), { voltage: level >= 45 ? 5.0 : 0.0, strong: true, source: `${c.type} DO` });
          addDriver(netOf(c.pinHoles[3]), { voltage: (level / 100) * 5.0, strong: true, source: `${c.type} AO` });
        }
      } else if ((c.type === 'SENSOR_FLAME' || c.type === 'SENSOR_SOUND' || c.type === 'SENSOR_TOUCH_TTP223' || c.type === 'SENSOR_HALL' || c.type === 'SENSOR_TILT') && c.pinHoles.length >= 3) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[1]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6) {
          const trig = Boolean(
            c.props.flameDetected ||
            (c.props.soundDb ?? 40) > 70 ||
            c.props.touchActive ||
            c.props.hallMagnet ||
            c.props.tiltActive
          );
          addDriver(netOf(c.pinHoles[2]), { voltage: trig ? 5.0 : 0.0, strong: true, source: c.type });
        }
      } else if (c.type === 'RFID_RC522' && c.pinHoles.length >= 8) {
        const vcc = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[2]);
        if (vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6 && c.props.rfidCardPresent) {
          addDriver(netOf(c.pinHoles[6]), { voltage: 3.3, strong: true, source: `RFID ${c.props.rfidUid ?? 'A4:F1:09:2B'}` });
        }
      }
    }

    // 5. Evaluate All Digital & Analog DIP ICs + Optocoupler + L298N
    for (const c of components) {
      if (c.type === 'OPTO_PC817' && c.pinHoles.length === 4) {
        const va = readVoltage(c.pinHoles[0]);
        const vk = readVoltage(c.pinHoles[1]);
        if (va !== null && vk !== null && va - vk >= 1.1) {
          const vColl = readVoltage(c.pinHoles[3]);
          if (vColl !== null) addDriver(netOf(c.pinHoles[2]), { voltage: Math.max(0, vColl - 0.2), strong: true, source: 'PC817' });
        }
        continue;
      }
      if (c.type === 'L298N' && c.pinHoles.length === 13) {
        const v12 = readVoltage(c.pinHoles[0]);
        const gnd = readVoltage(c.pinHoles[1]);
        if (v12 !== null && v12 >= 6.0 && gnd !== null && gnd <= 0.6) {
          addDriver(netOf(c.pinHoles[2]), { voltage: 5.0, strong: true, source: 'L298N 5V' });
          if (readLogic(c.pinHoles[3], false)) {
            addDriver(netOf(c.pinHoles[9]), { voltage: readLogic(c.pinHoles[4], false) ? v12 : 0, strong: true, source: 'L298N OUT1' });
            addDriver(netOf(c.pinHoles[10]), { voltage: readLogic(c.pinHoles[5], false) ? v12 : 0, strong: true, source: 'L298N OUT2' });
          }
          if (readLogic(c.pinHoles[8], false)) {
            addDriver(netOf(c.pinHoles[11]), { voltage: readLogic(c.pinHoles[6], false) ? v12 : 0, strong: true, source: 'L298N OUT3' });
            addDriver(netOf(c.pinHoles[12]), { voltage: readLogic(c.pinHoles[7], false) ? v12 : 0, strong: true, source: 'L298N OUT4' });
          }
        }
        continue;
      }

      const cat = getCatalogForComponent(c);
      if (!cat.isDipIc || c.type === 'SEVEN_SEG' || c.type === 'DIP_SWITCH_4' || c.type === 'DIP_SWITCH_8' || c.type === 'CUSTOM_IC') continue;

      const vccPinIdx = cat.pins.findIndex((p) => p.role === 'VCC');
      const gndPinIdx = cat.pins.findIndex((p) => p.role === 'GND');
      const vccV = vccPinIdx >= 0 ? readVoltage(c.pinHoles[vccPinIdx]) : null;
      const gndV = gndPinIdx >= 0 ? readVoltage(c.pinHoles[gndPinIdx]) : null;

      const isCmosOrAnalog = cat.category === 'cmos4000' || cat.category === 'analog_drv';
      const maxV = isCmosOrAnalog ? 16 : 6.2;
      const minV = isCmosOrAnalog ? 3.0 : 4.2;

      const hasVcc = vccV !== null && vccV >= minV && vccV <= maxV;
      const hasGnd = gndV !== null && (c.type === 'LM741' ? gndV <= 0.8 : Math.abs(gndV) <= 0.8);

      if (!hasVcc || !hasGnd) {
        if (pass === PASSES - 1 && !reportedDiag.has(c.id)) {
          reportedDiag.add(c.id);
          const missingStr = !hasVcc && !hasGnd ? 'VCC & GND' : !hasVcc ? 'VCC (+V)' : 'GND (0V)';
          icDiagnostics.push({
            componentId: c.id,
            type: c.type,
            missingVcc: !hasVcc,
            missingGnd: !hasGnd,
            floatingInputs: [],
            overVoltage: vccV !== null && vccV > maxV,
            message: `${cat.shortName}: ${vccV !== null && vccV > maxV ? `Over-voltage (${vccV.toFixed(1)}V)` : `Missing ${missingStr}`}`,
          });
        }
        continue;
      }

      // Check sensitive floating inputs on final pass
      if (pass === PASSES - 1) {
        const sensitiveNames = ['CLK', '1CLK', '2CLK', 'CKA', 'SRCLK', 'RCLK', 'LE'];
        const floatingInputs: string[] = [];
        cat.pins.forEach((pin, idx) => {
          if (sensitiveNames.some((s) => pin.name.includes(s)) && readVoltage(c.pinHoles[idx]) === null) {
            floatingInputs.push(pin.name);
          }
        });
        if (floatingInputs.length > 0) {
          icDiagnostics.push({
            componentId: c.id,
            type: c.type,
            missingVcc: false,
            missingGnd: false,
            floatingInputs,
            message: `${cat.shortName}: Floating clock/latch pin (${floatingInputs[0]})`,
          });
        }
      }

      evaluateDigitalOrAnalogIc({
        comp: c,
        mem: icMemory[c.id],
        advanceClocks,
        pass,
        lastPass: PASSES - 1,
        stepEdgeLock,
        vccV: vccV!,
        gndV: gndV!,
        readLogic: (pinIdx, def = false) => readLogic(c.pinHoles[pinIdx], def),
        readVoltage: (pinIdx) => readVoltage(c.pinHoles[pinIdx]),
        drivePin: (pinIdx, voltage, strong = true, resistorOhms) =>
          addDriver(netOf(c.pinHoles[pinIdx]), { voltage, strong, source: cat.shortName, resistorOhms }),
      });
    }

    // 6. Gauss-Seidel Conductance Relaxation for Resistors, Pots, LDR, Thermistor, Inductors, Diodes & Capacitors
    solveConductiveNetwork(20);
  }

  // Update capacitor dynamic voltage memory & check reverse polarity
  const capacitors: Record<string, CapacitorEvalState> = {};
  for (const c of components) {
    if (c.type === 'CAP_CERAMIC' || c.type === 'CAP_ELECTROLYTIC' || c.type === 'CAP_VARIABLE') {
      const vA = readVoltage(c.pinHoles[0]);
      const vB = readVoltage(c.pinHoles[1]);
      if (vA !== null && vB !== null) {
        const dv = vA - vB;
        if (advanceClocks) icMemory[c.id].capVoltage = dv;
        const rev = c.type === 'CAP_ELECTROLYTIC' && dv < -0.5;
        capacitors[c.id] = { id: c.id, voltage: dv, reversePolarity: rev };
        if (rev) {
          alerts.push({
            id: `cap-pol-${c.id}`,
            severity: 'error',
            title: 'Reverse Polarity on Electrolytic Cap',
            detail: `Cathode (-) is ${Math.abs(dv).toFixed(1)}V higher than Anode (+).`,
            componentId: c.id,
          });
        }
      } else {
        capacitors[c.id] = { id: c.id, voltage: icMemory[c.id].capVoltage ?? 0, reversePolarity: false };
      }
    }
  }

  // Evaluate Resistor Current & Power Dissipation
  const resistors: Record<string, ResistorEvalState> = {};
  for (const c of components) {
    if (c.type === 'RESISTOR' || c.type === 'LDR' || c.type === 'THERMISTOR') {
      const ohms = computeDynamicResistance(c);
      const vA = readVoltage(c.pinHoles[0]);
      const vB = readVoltage(c.pinHoles[1]);
      const dv = vA !== null && vB !== null ? Math.abs(vA - vB) : 0;
      const currentMa = (dv / ohms) * 1000;
      const powerMw = ((dv * dv) / ohms) * 1000;
      const limitMw = (c.props.powerRatingW ?? 0.25) * 1000;
      const overPower = powerMw > limitMw;
      resistors[c.id] = { id: c.id, currentMa, powerMw, overPower, effectiveOhms: ohms };
      if (overPower) {
        alerts.push({
          id: `res-pwr-${c.id}`,
          severity: 'warning',
          title: `Resistor Overpower (> ${limitMw.toFixed(0)}mW)`,
          detail: `${ohms}Ω dissipating ${powerMw.toFixed(0)}mW (${currentMa.toFixed(1)}mA).`,
          componentId: c.id,
        });
      }
    }
  }

  // Populate hole electrical states
  const holes: Record<string, HoleElectricalState> = {};
  let rail5VActive = false;

  for (const h of allHoles) {
    const net = netOf(h);
    const ev = evaluateNetVoltage(net);
    let logic: LogicLevel = 'FLOATING';
    if (ev.conflict) logic = 'CONFLICT';
    else if (ev.voltage !== null) {
      logic = ev.voltage >= 2.0 ? 'HIGH' : 'LOW';
      if (ev.voltage >= 4.5 && ev.voltage <= 5.5 && h.includes('+')) rail5VActive = true;
    }
    holes[h] = { voltage: ev.voltage, logic, netId: net, drivenBy: ev.source };
  }

  // Evaluate Standard LEDs
  const leds: Record<string, LedEvalState> = {};
  for (const c of components) {
    if (c.type !== 'LED' || c.pinHoles.length < 2) continue;
    if (shortCircuit) {
      leds[c.id] = { id: c.id, lit: false, brightness: 0, burnedOut: false };
      continue;
    }
    const evA = evaluateNetVoltage(netOf(c.pinHoles[0]));
    const evK = evaluateNetVoltage(netOf(c.pinHoles[1]));
    const ledColor = c.props.ledColor ?? 'red';
    const vf = getEffectiveLedVisual(c.props).vf;

    if (evA.voltage !== null && evK.voltage !== null && evA.voltage - evK.voltage >= vf) {
      const hasResistor = !evA.strong || !evK.strong;
      if (!hasResistor) {
        leds[c.id] = { id: c.id, lit: true, brightness: 1, burnedOut: true, burnOutReason: 'No series resistor' };
        alerts.push({
          id: `led-burn-${c.id}`,
          severity: 'warning',
          title: 'LED Burn-Out Warning',
          detail: `${ledColor.toUpperCase()} LED has no series resistor (add 220Ω–1kΩ).`,
          componentId: c.id,
        });
      } else {
        const res = evA.minRes ?? evK.minRes ?? 330;
        const brightness = res <= 220 ? 1 : res <= 330 ? 0.92 : res <= 1000 ? 0.72 : 0.38;
        leds[c.id] = { id: c.id, lit: true, brightness, burnedOut: false };
      }
    } else {
      leds[c.id] = { id: c.id, lit: false, brightness: 0, burnedOut: false };
    }
  }

  // Evaluate RGB LEDs (0:R, 1:COM, 2:G, 3:B)
  const rgbLeds: Record<string, RgbLedEvalState> = {};
  for (const c of components) {
    if (c.type !== 'LED_RGB' || c.pinHoles.length < 4) continue;
    const isCA = c.props.commonType === 'anode';
    const evCom = evaluateNetVoltage(netOf(c.pinHoles[1]));
    const evR = evaluateNetVoltage(netOf(c.pinHoles[0]));
    const evG = evaluateNetVoltage(netOf(c.pinHoles[2]));
    const evB = evaluateNetVoltage(netOf(c.pinHoles[3]));

    const channelOn = (ev: typeof evR) => {
      if (evCom.voltage === null || ev.voltage === null) return { on: false, burn: false };
      const diff = isCA ? evCom.voltage - ev.voltage : ev.voltage - evCom.voltage;
      if (diff < 1.8) return { on: false, burn: false };
      return { on: true, burn: evCom.strong && ev.strong };
    };
    const r = channelOn(evR);
    const g = channelOn(evG);
    const b = channelOn(evB);
    const burnedOut = r.burn || g.burn || b.burn;
    rgbLeds[c.id] = { id: c.id, r: r.on ? 1 : 0, g: g.on ? 1 : 0, b: b.on ? 1 : 0, burnedOut };
    if (burnedOut) {
      alerts.push({
        id: `rgb-burn-${c.id}`,
        severity: 'warning',
        title: 'RGB LED Missing Resistor',
        detail: 'Add 220Ω–330Ω resistors on RGB pins to prevent burn-out.',
        componentId: c.id,
      });
    }
  }

  // Evaluate 7-Segment Displays (Common Cathode OR Common Anode)
  const sevenSegs: Record<string, SevenSegEvalState> = {};
  for (const c of components) {
    if (c.type !== 'SEVEN_SEG' || c.pinHoles.length < 10) continue;
    const isCA = c.props.commonType === 'anode';
    const comV = readVoltage(c.pinHoles[2]);
    const commonConnected = isCA ? comV !== null && comV >= 3.0 : comV !== null && comV <= 0.8;

    const isSegLit = (pinIndex: number) => {
      if (!commonConnected || shortCircuit) return false;
      const v = readVoltage(c.pinHoles[pinIndex]);
      if (v === null) return false;
      return isCA ? v <= 0.8 : v >= 2.0;
    };

    const segments = {
      a: isSegLit(6), b: isSegLit(5), c: isSegLit(3), d: isSegLit(1),
      e: isSegLit(0), f: isSegLit(8), g: isSegLit(9), dp: isSegLit(4),
    };

    let digit: string | null = null;
    for (const [label, pat] of DIGIT_PATTERNS) {
      if (
        segments.a === pat[0] && segments.b === pat[1] && segments.c === pat[2] &&
        segments.d === pat[3] && segments.e === pat[4] && segments.f === pat[5] && segments.g === pat[6]
      ) {
        digit = label;
        break;
      }
    }
    sevenSegs[c.id] = { id: c.id, segments, digit, commonConnected };
  }

  // Evaluate Actuators & Displays (Motor, Servo, Stepper, Buzzer, Relay, LCD, OLED, NeoPixel)
  const actuators: Record<string, ActuatorEvalState> = {};
  for (const c of components) {
    if (c.type === 'DC_MOTOR' && c.pinHoles.length >= 2) {
      const vp = readVoltage(c.pinHoles[0]) ?? 0;
      const vn = readVoltage(c.pinHoles[1]) ?? 0;
      const dv = vp - vn;
      const dir: -1 | 0 | 1 = dv > 1.0 ? 1 : dv < -1.0 ? -1 : 0;
      const rpm = Math.round(Math.min(12000, Math.abs(dv) * 650));
      actuators[c.id] = { id: c.id, motorDir: dir, motorRpm: dir === 0 ? 0 : rpm };
    } else if (c.type === 'SERVO_MOTOR' && c.pinHoles.length >= 3) {
      const vcc = readVoltage(c.pinHoles[1]);
      const gnd = readVoltage(c.pinHoles[2]);
      const sig = readVoltage(c.pinHoles[0]);
      if (vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6 && sig !== null) {
        const angle = Math.round(Math.max(0, Math.min(180, (sig / 5.0) * 180)));
        icMemory[c.id].servoAngle = angle;
        actuators[c.id] = { id: c.id, servoAngle: angle };
      } else {
        actuators[c.id] = { id: c.id, servoAngle: icMemory[c.id].servoAngle ?? 90 };
      }
    } else if (c.type === 'STEPPER_28BYJ48' && c.pinHoles.length >= 5) {
      const in1 = readLogic(c.pinHoles[1], false);
      const in2 = readLogic(c.pinHoles[2], false);
      const in3 = readLogic(c.pinHoles[3], false);
      const in4 = readLogic(c.pinHoles[4], false);
      const activeMask = (in1 ? 1 : 0) | (in2 ? 2 : 0) | (in3 ? 4 : 0) | (in4 ? 8 : 0);
      if (activeMask > 0 && advanceClocks) {
        icMemory[c.id].stepperAngle = ((icMemory[c.id].stepperAngle ?? 0) + 12) % 360;
      }
      actuators[c.id] = { id: c.id, stepperAngle: icMemory[c.id].stepperAngle ?? 0 };
    } else if (c.type === 'PIEZO_BUZZER' && c.pinHoles.length >= 2) {
      const vp = readVoltage(c.pinHoles[0]);
      const vn = readVoltage(c.pinHoles[1]);
      const dv = vp !== null && vn !== null ? Math.abs(vp - vn) : 0;
      actuators[c.id] = { id: c.id, buzzerFreqHz: dv >= 2.0 ? Math.round(440 + dv * 120) : 0 };
    } else if (c.type === 'RELAY_MODULE' && c.pinHoles.length >= 6) {
      const vcc = readVoltage(c.pinHoles[0]);
      const gnd = readVoltage(c.pinHoles[1]);
      const sig = readLogic(c.pinHoles[2], false);
      const energized = Boolean(vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6 && sig);
      icMemory[c.id].timerOut = energized;
      actuators[c.id] = { id: c.id, relayEnergized: energized };
    } else if (c.type === 'LCD_16X2' && c.pinHoles.length >= 10) {
      const vdd = readVoltage(c.pinHoles[1]);
      const vss = readVoltage(c.pinHoles[0]);
      const powered = Boolean(vdd !== null && vdd >= 4.0 && vss !== null && vss <= 0.6);
      const custom = c.props.lcdText ?? 'ProtoLab 16x2   |Ready +5.0V';
      const [l1, l2] = custom.split('|');
      actuators[c.id] = {
        id: c.id,
        lcdLines: powered ? [(l1 ?? '').slice(0, 16), (l2 ?? '').slice(0, 16)] : ['', ''],
      };
    } else if (c.type === 'OLED_DISPLAY' && c.pinHoles.length >= 4) {
      const vcc = readVoltage(c.pinHoles[1]);
      const gnd = readVoltage(c.pinHoles[0]);
      const powered = Boolean(vcc !== null && vcc >= 3.0 && gnd !== null && gnd <= 0.6);
      actuators[c.id] = {
        id: c.id,
        oledLines: powered ? ['SSD1306 128x64', 'I2C Addr: 0x3C', `VCC: ${vcc?.toFixed(2)}V`] : [],
      };
    } else if (c.type === 'NEOPIXEL_STRIP' && c.pinHoles.length >= 3) {
      const vcc = readVoltage(c.pinHoles[0]);
      const gnd = readVoltage(c.pinHoles[2]);
      const din = readVoltage(c.pinHoles[1]);
      const active = Boolean(vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6 && din !== null && din >= 2.0);
      const palette = ['#EF4444', '#F59E0B', '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899', '#F8FAFC'];
      actuators[c.id] = {
        id: c.id,
        neopixelColors: active ? palette.map((_, idx) => palette[(idx + Math.floor(tickCount / 4)) % palette.length]) : Array(8).fill('#1E293B'),
      };
    } else if (c.type === 'TT_GEAR_MOTOR' && c.pinHoles.length >= 2) {
      const vp = readVoltage(c.pinHoles[0]) ?? 0;
      const vn = readVoltage(c.pinHoles[1]) ?? 0;
      const dv = vp - vn;
      const dir: -1 | 0 | 1 = dv > 1.0 ? 1 : dv < -1.0 ? -1 : 0;
      actuators[c.id] = { id: c.id, motorDir: dir, motorRpm: dir === 0 ? 0 : Math.round(Math.min(260, Math.abs(dv) * 32)) };
    } else if (c.type === 'MG996R_SERVO' && c.pinHoles.length >= 3) {
      const vcc = readVoltage(c.pinHoles[1]);
      const gnd = readVoltage(c.pinHoles[2]);
      const sig = readVoltage(c.pinHoles[0]);
      const angle = vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6 && sig !== null ? Math.round(Math.max(0, Math.min(180, (sig / 5.0) * 180))) : 90;
      actuators[c.id] = { id: c.id, servoAngle: angle };
    } else if (c.type === 'STEPPER_NEMA17' && c.pinHoles.length >= 4) {
      const energized = c.pinHoles.some((h) => readLogic(h, false));
      if (energized && advanceClocks) icMemory[c.id].stepperAngle = ((icMemory[c.id].stepperAngle ?? 0) + 18) % 360;
      actuators[c.id] = { id: c.id, stepperAngle: icMemory[c.id].stepperAngle ?? 0, stepperPosMm: Math.round(((icMemory[c.id].stepperAngle ?? 0) / 360) * 40) };
    } else if (c.type === 'SOLENOID_LOCK' && c.pinHoles.length >= 2) {
      const dv = (readVoltage(c.pinHoles[0]) ?? 0) - (readVoltage(c.pinHoles[1]) ?? 0);
      actuators[c.id] = { id: c.id, solenoidUnlocked: Math.abs(dv) >= 4.2 };
    } else if (c.type === 'WATER_PUMP' && c.pinHoles.length >= 2) {
      const dv = Math.abs((readVoltage(c.pinHoles[0]) ?? 0) - (readVoltage(c.pinHoles[1]) ?? 0));
      actuators[c.id] = { id: c.id, pumpFlowLpm: dv >= 4.0 ? Number((dv * 0.45).toFixed(2)) : 0 };
    } else if (c.type === 'COOLING_FAN' && c.pinHoles.length >= 2) {
      const dv = Math.abs((readVoltage(c.pinHoles[0]) ?? 0) - (readVoltage(c.pinHoles[1]) ?? 0));
      actuators[c.id] = { id: c.id, fanRpm: dv >= 3.0 ? Math.round(dv * 380) : 0 };
    } else if ((c.type === 'RELAY_1CH' || c.type === 'RELAY_2CH' || c.type === 'RELAY_4CH' || c.type === 'RELAY_8CH') && c.pinHoles.length >= 3) {
      const vcc = readVoltage(c.pinHoles[0]);
      const gnd = readVoltage(c.pinHoles[1]);
      const ok = Boolean(vcc !== null && vcc >= 4.0 && gnd !== null && gnd <= 0.6);
      const chCount = c.type === 'RELAY_8CH' ? 8 : c.type === 'RELAY_4CH' ? 4 : c.type === 'RELAY_2CH' ? 2 : 1;
      const channels = Array.from({ length: chCount }, (_, i) => ok && readLogic(c.pinHoles[2 + i], false));
      actuators[c.id] = { id: c.id, relayEnergized: channels.some(Boolean), relayChannels: channels };
    } else if (c.type === 'SHIELD_LCD_KEYPAD') {
      actuators[c.id] = { id: c.id, lcdLines: ['Arduino Shield', c.props.lcdText ?? 'LCD 16x2 Ready'] };
    }
  }

  // Manual Soldering Mode warning when solderable board has unsoldered pins
  if (enforceManualSolder) {
    let unsolderedPins = 0;
    for (const c of components) {
      for (const h of c.pinHoles) {
        if (h && !h.startsWith('ws:') && !h.startsWith('mod:') && !solderedHoleSet.has(h)) {
          unsolderedPins++;
        }
      }
    }
    if (unsolderedPins > 0) {
      alerts.push({
        id: 'manual-solder-open',
        severity: 'warning',
        title: `Manual Solder Mode: ${unsolderedPins} Unsoldered Pin${unsolderedPins > 1 ? 's' : ''}`,
        detail: 'Switch to Solder Tool (S) to bond leads to pads, or enable Auto-Solder Mode.',
      });
    }
  }

  // Solder joint thermal quality diagnostics
  const coldJoints = [
    ...solderJoints.filter((j) => j.quality === 'cold').map((j) => j.holeId),
    ...solderBridges.filter((b) => b.quality === 'cold').map((b) => `${b.fromHole}↔${b.toHole}`),
  ];
  if (coldJoints.length > 0) {
    alerts.push({
      id: 'solder-cold',
      severity: 'warning',
      title: `Cold Solder Joint (${coldJoints.length})`,
      detail: `Poor wetting at ${coldJoints.slice(0, 2).join(', ')}. Reheat iron to 310–380°C for a clean bond.`,
    });
  }

  const burntJoints = [
    ...solderJoints.filter((j) => j.quality === 'overheated').map((j) => j.holeId),
    ...solderBridges.filter((b) => b.quality === 'overheated').map((b) => `${b.fromHole}↔${b.toHole}`),
  ];
  if (burntJoints.length > 0) {
    alerts.push({
      id: 'solder-overheat',
      severity: 'warning',
      title: `Overheated Solder Pad (${burntJoints.length})`,
      detail: `Scorched flux at ${burntJoints.slice(0, 2).join(', ')}. Lower iron below 390°C.`,
    });
  }

  if (shortCircuit) {
    alerts.unshift({
      id: 'short-circuit',
      severity: 'error',
      title: 'Short Circuit Detected',
      detail: '+V rail is directly shorted to GND. Power rails clamped to 0V.',
    });
  }

  for (const diag of icDiagnostics) {
    alerts.push({
      id: `ic-diag-${diag.componentId}`,
      severity: diag.missingVcc || diag.missingGnd || diag.overVoltage ? 'error' : 'warning',
      title: diag.missingVcc || diag.missingGnd ? 'Unpowered IC' : diag.overVoltage ? 'IC Over-Voltage' : 'Floating IC Input',
      detail: diag.message,
      componentId: diag.componentId,
    });
  }

  // Compute component thermal map (°C) for Thermal Heatmap overlay
  const componentTempsC: Record<string, number> = {};
  for (const c of components) {
    let temp = 25;
    if (shortCircuit && (c.type === 'BATTERY_9V' || c.type === 'DC_POWER_SUPPLY')) {
      temp = 98;
    } else if (resistors[c.id]) {
      const limitMw = (c.props.powerRatingW ?? 0.25) * 1000;
      temp = 25 + Math.min(130, (resistors[c.id].powerMw / Math.max(1, limitMw)) * 68);
    } else if (leds[c.id]) {
      temp = leds[c.id].burnedOut ? 115 : leds[c.id].lit ? 35 : 25;
    } else if (c.type.startsWith('REGULATOR_')) {
      const vIn = readVoltage(c.pinHoles[0]) ?? 0;
      const vOut = readVoltage(c.pinHoles[2]) ?? 0;
      if (vOut > 1) temp = 27 + Math.min(82, Math.max(0, vIn - vOut) * 6.5);
    } else if (c.type === 'L298N' || c.type === 'L293D' || c.type === 'SHIELD_L293D' || c.type === 'DRIVER_A4988') {
      const v = readVoltage(c.pinHoles[0]) ?? 0;
      temp = v > 4 ? 46 : 26;
    } else if (COMPONENT_CATALOG[c.type]?.isDipIc || COMPONENT_CATALOG[c.type]?.category === 'mcu') {
      const diag = icDiagnostics.find((d) => d.componentId === c.id);
      temp = diag?.overVoltage ? 96 : diag?.missingVcc ? 25 : 36;
    }
    componentTempsC[c.id] = Number(temp.toFixed(1));
  }

  return {
    holes,
    leds,
    rgbLeds,
    resistors,
    capacitors,
    actuators,
    sevenSegs,
    componentTempsC,
    icDiagnostics,
    alerts,
    serialLogs,
    shortCircuit,
    rail5VActive,
    icMemory,
    tickCount,
  };
}

export function describeComponentType(type: ComponentType): string {
  return COMPONENT_CATALOG[type]?.name ?? type;
}

export { SEVEN_SEG_FONT };
