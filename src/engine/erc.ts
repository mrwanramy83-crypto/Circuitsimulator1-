import { getCatalogForComponent } from '../data/components';
import {
  BreadboardComponent,
  NetLabel,
  ProtoBoardConfig,
  SimulationSnapshot,
  SolderBridge,
  TrackCut,
  Wire,
} from '../types/circuit';
import { getInternalNetId } from './breadboard';

export interface ErcIssue {
  id: string;
  severity: 'error' | 'warning' | 'info';
  rule: 'SHORT_CIRCUIT' | 'FLOATING_INPUT' | 'MISSING_PULLUP' | 'MISSING_DECOUPLING' | 'DAMAGED_PART';
  title: string;
  detail: string;
  componentId?: string;
}

export function runElectricalRulesCheck(params: {
  components: BreadboardComponent[];
  wires: Wire[];
  netLabels?: NetLabel[];
  solderBridges?: SolderBridge[];
  snapshot: SimulationSnapshot;
  protoConfig?: ProtoBoardConfig;
  trackCuts?: TrackCut[];
}): ErcIssue[] {
  const {
    components,
    wires,
    netLabels = [],
    solderBridges = [],
    snapshot,
    protoConfig,
    trackCuts = [],
  } = params;

  const issues: ErcIssue[] = [];

  // 1. Short circuit
  if (snapshot.shortCircuit) {
    issues.push({
      id: 'erc-short-circuit',
      severity: 'error',
      rule: 'SHORT_CIRCUIT',
      title: 'Direct +V to GND Short Circuit',
      detail: 'A positive power net is directly bridged to ground (0V). Check power rail jumpers and solder bridges.',
    });
  }

  // 2. Burned-out / Overstressed components
  for (const al of snapshot.alerts) {
    if (al.id.startsWith('led-burn-') || al.id.startsWith('res-pwr-') || al.id.startsWith('cap-pol-') || al.id.startsWith('mcu-ov-')) {
      issues.push({
        id: `erc-${al.id}`,
        severity: 'error',
        rule: 'DAMAGED_PART',
        title: al.title,
        detail: al.detail,
        componentId: al.componentId,
      });
    }
  }

  // Build union map of wired nets to check pin connectivity and decoupling caps
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    if (!parent.has(k)) parent.set(k, k);
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = k;
    while (c !== r) {
      const n = parent.get(c)!;
      parent.set(c, r);
      c = n;
    }
    return r;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };
  const netOf = (h: string) => find(getInternalNetId(h, protoConfig, trackCuts));

  wires.forEach((w) => union(getInternalNetId(w.fromHole, protoConfig, trackCuts), getInternalNetId(w.toHole, protoConfig, trackCuts)));
  solderBridges.forEach((sb) => union(getInternalNetId(sb.fromHole, protoConfig, trackCuts), getInternalNetId(sb.toHole, protoConfig, trackCuts)));
  const labelMap = new Map<string, string[]>();
  netLabels.forEach((nl) => {
    const k = nl.name.trim().toUpperCase();
    if (!k) return;
    const arr = labelMap.get(k) ?? [];
    arr.push(nl.holeId);
    labelMap.set(k, arr);
  });
  labelMap.forEach((arr) => {
    for (let i = 1; i < arr.length; i++) {
      union(getInternalNetId(arr[0], protoConfig, trackCuts), getInternalNetId(arr[i], protoConfig, trackCuts));
    }
  });

  // 3. Decoupling capacitor check for Digital/Timer ICs
  const ics = components.filter((c) => {
    const cat = getCatalogForComponent(c);
    return cat.isDipIc && c.type !== 'SEVEN_SEG' && c.type !== 'DIP_SWITCH_4' && c.type !== 'DIP_SWITCH_8' && c.type !== 'CUSTOM_IC';
  });

  const decouplingCaps = components.filter(
    (c) => (c.type === 'CAP_CERAMIC' || c.type === 'CAP_ELECTROLYTIC') && c.pinHoles.length >= 2 && (c.props.capacitanceF ?? 100e-9) <= 10e-6
  );

  for (const ic of ics) {
    const cat = getCatalogForComponent(ic);
    const vccIdx = cat.pins.findIndex((p) => p.role === 'VCC');
    const gndIdx = cat.pins.findIndex((p) => p.role === 'GND');
    if (vccIdx >= 0 && gndIdx >= 0 && ic.pinHoles[vccIdx] && ic.pinHoles[gndIdx]) {
      const vccNet = netOf(ic.pinHoles[vccIdx]);
      const gndNet = netOf(ic.pinHoles[gndIdx]);
      const hasDecoupling = decouplingCaps.some((cap) => {
        const a = netOf(cap.pinHoles[0]);
        const b = netOf(cap.pinHoles[1]);
        return (a === vccNet && b === gndNet) || (a === gndNet && b === vccNet);
      });
      if (!hasDecoupling) {
        issues.push({
          id: `erc-decoup-${ic.id}`,
          severity: 'info',
          rule: 'MISSING_DECOUPLING',
          title: `Missing 100nF Decoupling Cap (${cat.shortName})`,
          detail: `Best practice: add a 100nF ceramic capacitor close to VCC (${cat.pins[vccIdx].name}) and GND (${cat.pins[gndIdx].name}).`,
          componentId: ic.id,
        });
      }
    }

    // 4. Floating IC logic inputs check
    const floatingPins: string[] = [];
    cat.pins.forEach((pin, idx) => {
      if (pin.role !== 'IN') return;
      const hole = ic.pinHoles[idx];
      if (!hole) return;
      const state = snapshot.holes[hole];
      if (state && state.logic === 'FLOATING') {
        floatingPins.push(pin.name);
      }
    });
    if (floatingPins.length > 0) {
      issues.push({
        id: `erc-float-${ic.id}`,
        severity: 'warning',
        rule: 'FLOATING_INPUT',
        title: `${cat.shortName}: ${floatingPins.length} Floating Input(s)`,
        detail: `Pin(s) ${floatingPins.slice(0, 4).join(', ')} are left floating; tie unused logic inputs HIGH or LOW.`,
        componentId: ic.id,
      });
    }
  }

  // 5. Missing pull-up / pull-down resistor on switches/buttons
  const passiveNets = new Set<string>();
  components.forEach((c) => {
    if (c.type === 'RESISTOR' && c.pinHoles.length >= 2) {
      passiveNets.add(netOf(c.pinHoles[0]));
      passiveNets.add(netOf(c.pinHoles[1]));
    }
  });

  for (const c of components) {
    if (c.type === 'PUSH_BUTTON' && c.pinHoles.length >= 2) {
      const n0 = netOf(c.pinHoles[0]);
      const n1 = netOf(c.pinHoles[1]);
      const st0 = snapshot.holes[c.pinHoles[0]];
      const st1 = snapshot.holes[c.pinHoles[1]];
      if ((st0?.logic === 'FLOATING' || st1?.logic === 'FLOATING') && !passiveNets.has(n0) && !passiveNets.has(n1)) {
        issues.push({
          id: `erc-pullup-${c.id}`,
          severity: 'warning',
          rule: 'MISSING_PULLUP',
          title: 'Push Button Missing Pull-Up / Pull-Down',
          detail: 'Button output is floating when released. Add a 10kΩ pull-down to GND or pull-up to VCC.',
          componentId: c.id,
        });
      }
    }
  }

  return issues;
}
