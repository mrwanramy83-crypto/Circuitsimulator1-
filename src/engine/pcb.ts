import { COMPONENT_CATALOG } from '../data/components';
import { getBoardCount, getInternalNetId } from './breadboard';
import {
  BreadboardComponent,
  CircuitProject,
  ComponentType,
  PcbDesign,
  PcbFootprintPlacement,
  PcbLayer,
  PcbMountHole,
  PcbSolderMaskColor,
  PcbTrace,
  PcbVia,
} from '../types/circuit';

export interface PcbPadDef {
  pinIdx: number;
  name: string;
  dxMm: number;
  dyMm: number;
  padW: number;
  padH: number;
  drillMm: number;
  shape: 'circle' | 'rect' | 'oval';
}

export interface PcbFootprintSpec {
  packageName: string;
  widthMm: number;
  heightMm: number;
  pads: PcbPadDef[];
}

export interface PcbWorldPad extends PcbPadDef {
  componentId: string;
  refDes: string;
  xMm: number;
  yMm: number;
  netId: string;
  netName: string;
  isPower: boolean;
}

export interface PcbNetInfo {
  netId: string;
  name: string;
  isPower: boolean;
  isGnd: boolean;
  pads: PcbWorldPad[];
}

export interface PcbRatsnestWire {
  netId: string;
  netName: string;
  isPower: boolean;
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
}

export interface PcbDrcFix {
  kind: 'auto_route' | 'nudge_inbounds' | 'flip_trace_layer' | 'widen_trace';
  label: string;
  componentId?: string;
  traceId?: string;
  targetWidthMm?: number;
}

export interface PcbDrcIssue {
  id: string;
  severity: 'error' | 'warning';
  title: string;
  detail: string;
  hint?: string;
  xMm?: number;
  yMm?: number;
  fix?: PcbDrcFix;
}

export const PCB_MASK_PALETTE: Record<
  PcbSolderMaskColor,
  { label: string; maskHex: string; traceFHex: string; traceBHex: string; silkHex: string }
> = {
  green: {
    label: 'Classic Green',
    maskHex: '#0F5132',
    traceFHex: '#1D8F56',
    traceBHex: '#0B3A23',
    silkHex: '#F8FAFC',
  },
  black: {
    label: 'Matte Black',
    maskHex: '#181B20',
    traceFHex: '#333942',
    traceBHex: '#252930',
    silkHex: '#F8FAFC',
  },
  blue: {
    label: 'Cobalt Blue',
    maskHex: '#103B78',
    traceFHex: '#1E63BA',
    traceBHex: '#0A2754',
    silkHex: '#F8FAFC',
  },
  red: {
    label: 'Crimson Red',
    maskHex: '#7F1D1D',
    traceFHex: '#B91C1C',
    traceBHex: '#591111',
    silkHex: '#F8FAFC',
  },
  purple: {
    label: 'Royal Purple',
    maskHex: '#4C1D95',
    traceFHex: '#6D28D9',
    traceBHex: '#321166',
    silkHex: '#F8FAFC',
  },
  white: {
    label: 'Crisp White',
    maskHex: '#E2E8F0',
    traceFHex: '#CBD5E1',
    traceBHex: '#94A3B8',
    silkHex: '#0F172A',
  },
};

class UnionFind {
  parent = new Map<string, string>();
  find(k: string): string {
    if (!this.parent.has(k)) this.parent.set(k, k);
    let r = k;
    while (this.parent.get(r) !== r) r = this.parent.get(r)!;
    let c = k;
    while (c !== r) {
      const n = this.parent.get(c)!;
      this.parent.set(c, r);
      c = n;
    }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

export function getComponentRefPrefix(type: ComponentType): string {
  if (type === 'RESISTOR' || type === 'POTENTIOMETER' || type === 'LDR' || type === 'THERMISTOR') return 'R';
  if (type.startsWith('CAP_')) return 'C';
  if (type === 'INDUCTOR') return 'L';
  if (type === 'LED' || type === 'LED_RGB' || type.startsWith('DIODE_')) return 'D';
  if (type.includes('SWITCH') || type === 'PUSH_BUTTON') return 'SW';
  if (type === 'BATTERY_9V' || type === 'DC_POWER_SUPPLY') return 'J';
  if (type === 'PIEZO_BUZZER') return 'BZ';
  if (type === 'RELAY_MODULE') return 'K';
  if (type === 'DC_MOTOR' || type === 'SERVO_MOTOR' || type === 'STEPPER_28BYJ48') return 'M';
  return 'U';
}

export function getPcbFootprintSpec(comp: BreadboardComponent): PcbFootprintSpec {
  const cat = COMPONENT_CATALOG[comp.type];
  const pins = cat.pins;
  const n = pins.length;

  // DIP Integrated Circuits & 7-Segment & DIP Switches (7.62mm row spacing, 2.54mm pitch)
  if (cat.isDipIc) {
    const half = Math.max(1, n / 2);
    const rowSpanMm = (half - 1) * 2.54;
    const widthMm = 9.8;
    const heightMm = Math.max(9.0, rowSpanMm + 4.2);
    const pads: PcbPadDef[] = [];
    for (let i = 0; i < half; i++) {
      pads.push({
        pinIdx: i,
        name: pins[i]?.name ?? `${i + 1}`,
        dxMm: -3.81,
        dyMm: -rowSpanMm / 2 + i * 2.54,
        padW: 1.7,
        padH: 1.7,
        drillMm: 0.9,
        shape: i === 0 ? 'rect' : 'oval',
      });
    }
    for (let i = 0; i < half; i++) {
      const pIdx = half + i;
      pads.push({
        pinIdx: pIdx,
        name: pins[pIdx]?.name ?? `${pIdx + 1}`,
        dxMm: 3.81,
        dyMm: rowSpanMm / 2 - i * 2.54,
        padW: 1.7,
        padH: 1.7,
        drillMm: 0.9,
        shape: 'oval',
      });
    }
    return {
      packageName: `DIP-${n}`,
      widthMm,
      heightMm,
      pads,
    };
  }

  // 2-pin Axial components (Resistors, Diodes, Inductors)
  if (
    comp.type === 'RESISTOR' ||
    comp.type === 'INDUCTOR' ||
    comp.type === 'DIODE_RECTIFIER' ||
    comp.type === 'DIODE_ZENER' ||
    comp.type === 'DIODE_SCHOTTKY'
  ) {
    return {
      packageName: 'AXIAL-400',
      widthMm: 13.0,
      heightMm: 4.8,
      pads: [
        {
          pinIdx: 0,
          name: pins[0]?.name ?? '1',
          dxMm: -5.08,
          dyMm: 0,
          padW: 1.9,
          padH: 1.9,
          drillMm: 0.9,
          shape: comp.type.startsWith('DIODE_') ? 'rect' : 'circle',
        },
        {
          pinIdx: 1,
          name: pins[1]?.name ?? '2',
          dxMm: 5.08,
          dyMm: 0,
          padW: 1.9,
          padH: 1.9,
          drillMm: 0.9,
          shape: 'circle',
        },
      ],
    };
  }

  // Radial 2-pin (LEDs, Capacitors, LDR, Thermistor, Buzzer)
  if (
    comp.type === 'LED' ||
    comp.type.startsWith('CAP_') ||
    comp.type === 'LDR' ||
    comp.type === 'THERMISTOR' ||
    comp.type === 'PIEZO_BUZZER' ||
    comp.type === 'ROCKER_SWITCH'
  ) {
    const pitch = comp.type === 'PIEZO_BUZZER' ? 7.62 : comp.type === 'CAP_ELECTROLYTIC' ? 5.08 : 2.54;
    const size = comp.type === 'PIEZO_BUZZER' ? 13 : comp.type === 'CAP_ELECTROLYTIC' ? 9.5 : 6.6;
    return {
      packageName: comp.type === 'LED' ? 'LED-5MM' : comp.type === 'PIEZO_BUZZER' ? 'BUZZER-12MM' : 'RADIAL-THT',
      widthMm: Math.max(size, pitch + 4.4),
      heightMm: size,
      pads: [
        {
          pinIdx: 0,
          name: pins[0]?.name ?? '1',
          dxMm: -pitch / 2,
          dyMm: 0,
          padW: 1.85,
          padH: 1.85,
          drillMm: 0.9,
          shape: 'rect',
        },
        {
          pinIdx: 1,
          name: pins[1]?.name ?? '2',
          dxMm: pitch / 2,
          dyMm: 0,
          padW: 1.85,
          padH: 1.85,
          drillMm: 0.9,
          shape: 'circle',
        },
      ],
    };
  }

  // Power terminals (9V Battery, DC Power Supply header)
  if (comp.type === 'BATTERY_9V' || comp.type === 'DC_POWER_SUPPLY') {
    return {
      packageName: 'TERM-2P-5.08',
      widthMm: 11.4,
      heightMm: 8.6,
      pads: [
        { pinIdx: 0, name: '+', dxMm: -2.54, dyMm: 0, padW: 2.3, padH: 2.3, drillMm: 1.2, shape: 'rect' },
        { pinIdx: 1, name: '-', dxMm: 2.54, dyMm: 0, padW: 2.3, padH: 2.3, drillMm: 1.2, shape: 'circle' },
      ],
    };
  }

  // Tactile 4-pin Push Button (6.5mm x 4.5mm)
  if (comp.type === 'PUSH_BUTTON') {
    return {
      packageName: 'SW-TACT-6x6',
      widthMm: 9.0,
      heightMm: 7.4,
      pads: [
        { pinIdx: 0, name: '1A', dxMm: -3.25, dyMm: -2.25, padW: 1.8, padH: 1.8, drillMm: 1.0, shape: 'rect' },
        { pinIdx: 1, name: '1B', dxMm: -3.25, dyMm: 2.25, padW: 1.8, padH: 1.8, drillMm: 1.0, shape: 'circle' },
        { pinIdx: 2, name: '2A', dxMm: 3.25, dyMm: -2.25, padW: 1.8, padH: 1.8, drillMm: 1.0, shape: 'circle' },
        { pinIdx: 3, name: '2B', dxMm: 3.25, dyMm: 2.25, padW: 1.8, padH: 1.8, drillMm: 1.0, shape: 'circle' },
      ],
    };
  }

  // 3-pin SIL (TO-220 Regulator, Potentiometer, Slide Switch SPDT, Toggle Switch, LM35)
  if (n === 3) {
    const isPot = comp.type === 'POTENTIOMETER';
    return {
      packageName: isPot ? 'POT-RV09' : comp.type.startsWith('REGULATOR_') ? 'TO-220-3' : 'HDR-1x3',
      widthMm: isPot ? 11.5 : 10.6,
      heightMm: isPot ? 11.5 : 6.4,
      pads: pins.map((p, idx) => ({
        pinIdx: idx,
        name: p.name,
        dxMm: (idx - 1) * 2.54,
        dyMm: isPot ? 3.2 : 0,
        padW: 1.85,
        padH: 1.85,
        drillMm: 1.0,
        shape: idx === 0 ? 'rect' : 'circle',
      })),
    };
  }

  // Generic single-row / dual-row header footprint for MCUs, Sensors, Actuators, RGB LEDs
  if (n <= 6) {
    const span = (n - 1) * 2.54;
    const isLargeModule = cat.category === 'sensor' || cat.category === 'actuator';
    return {
      packageName: `HDR-1x${n}`,
      widthMm: Math.max(isLargeModule ? 16 : 8, span + 4.4),
      heightMm: isLargeModule ? 12.0 : 5.4,
      pads: pins.map((p, idx) => ({
        pinIdx: idx,
        name: p.name,
        dxMm: -span / 2 + idx * 2.54,
        dyMm: isLargeModule ? 3.2 : 0,
        padW: 1.75,
        padH: 1.75,
        drillMm: 1.0,
        shape: idx === 0 ? 'rect' : 'circle',
      })),
    };
  }

  const topCount = Math.ceil(n / 2);
  const botCount = n - topCount;
  const maxRow = Math.max(topCount, botCount);
  const spanX = (maxRow - 1) * 2.54;
  const rowGapY = cat.category === 'mcu' ? 15.24 : 10.16;
  const pads: PcbPadDef[] = [];
  for (let i = 0; i < n; i++) {
    const isTop = i < topCount;
    const localIdx = isTop ? i : i - topCount;
    const countOnSide = isTop ? topCount : botCount;
    const sideSpan = (countOnSide - 1) * 2.54;
    pads.push({
      pinIdx: i,
      name: pins[i]?.name ?? `P${i + 1}`,
      dxMm: -sideSpan / 2 + localIdx * 2.54,
      dyMm: isTop ? -rowGapY / 2 : rowGapY / 2,
      padW: 1.7,
      padH: 1.7,
      drillMm: 1.0,
      shape: i === 0 ? 'rect' : 'circle',
    });
  }
  return {
    packageName: `MOD-${n}P`,
    widthMm: Math.max(16, spanX + 5.2),
    heightMm: rowGapY + 6.4,
    pads,
  };
}

export function extractCircuitPcbNets(project: CircuitProject): {
  netByHole: Map<string, string>;
  netNames: Map<string, string>;
  powerNets: Set<string>;
  gndNets: Set<string>;
  refDesByCompId: Map<string, string>;
} {
  const uf = new UnionFind();
  const boardCount = getBoardCount(project.boardCount ?? project.dualBoard);

  project.wires.forEach((w) => uf.union(getInternalNetId(w.fromHole), getInternalNetId(w.toHole)));
  (project.solderBridges ?? []).forEach((sb) => uf.union(getInternalNetId(sb.fromHole), getInternalNetId(sb.toHole)));

  // Union holes/pins connected via Proteus Net Labels
  const labelsByNorm = new Map<string, { displayName: string; holes: string[] }>();
  (project.netLabels ?? []).forEach((nl) => {
    const norm = nl.name.trim().toUpperCase();
    if (!norm) return;
    const entry = labelsByNorm.get(norm) ?? { displayName: nl.name.trim(), holes: [] };
    entry.holes.push(nl.holeId);
    labelsByNorm.set(norm, entry);
  });
  labelsByNorm.forEach(({ holes }) => {
    for (let i = 1; i < holes.length; i++) {
      uf.union(getInternalNetId(holes[0]), getInternalNetId(holes[i]));
    }
  });

  if (project.bridgePowerRails && boardCount > 1) {
    for (let b = 0; b < boardCount; b++) {
      uf.union(getInternalNetId(`${b}:L+1`), getInternalNetId(`${b}:R+1`));
      uf.union(getInternalNetId(`${b}:L-1`), getInternalNetId(`${b}:R-1`));
      if (b < boardCount - 1) {
        uf.union(getInternalNetId(`${b}:R+1`), getInternalNetId(`${b + 1}:L+1`));
        uf.union(getInternalNetId(`${b}:R-1`), getInternalNetId(`${b + 1}:L-1`));
      }
    }
  }

  const netByHole = new Map<string, string>();
  const powerNets = new Set<string>();
  const gndNets = new Set<string>();
  const netNames = new Map<string, string>();
  const refDesByCompId = new Map<string, string>();
  const refCounts: Record<string, number> = {};

  labelsByNorm.forEach(({ displayName, holes }, norm) => {
    if (holes.length === 0) return;
    const root = uf.find(getInternalNetId(holes[0]));
    if (!netNames.has(root)) netNames.set(root, displayName);
    if (norm === 'GND' || norm === 'VSS' || norm === '0V') {
      gndNets.add(root);
      powerNets.add(root);
    } else if (norm === 'VCC' || norm === 'VDD' || norm === '+5V' || norm === '+9V' || norm === '+12V' || norm === '+3.3V') {
      powerNets.add(root);
    }
  });

  const visibleComps = project.components.filter((c) => COMPONENT_CATALOG[c.type].placement !== 'probe');

  visibleComps.forEach((comp) => {
    const prefix = getComponentRefPrefix(comp.type);
    refCounts[prefix] = (refCounts[prefix] ?? 0) + 1;
    refDesByCompId.set(comp.id, `${prefix}${refCounts[prefix]}`);

    const cat = COMPONENT_CATALOG[comp.type];
    comp.pinHoles.forEach((hole, idx) => {
      if (!hole) return;
      const root = uf.find(getInternalNetId(hole));
      netByHole.set(hole, root);
      const pin = cat.pins[idx];
      if (pin) {
        if (pin.role === 'POWER_POS' || pin.role === 'VCC') {
          powerNets.add(root);
          if (!netNames.has(root)) netNames.set(root, pin.name === 'VCC' || pin.name === '5V' ? pin.name : 'VCC');
        } else if (pin.role === 'POWER_NEG' || pin.role === 'GND') {
          gndNets.add(root);
          powerNets.add(root);
          if (!netNames.has(root)) netNames.set(root, 'GND');
        }
      }
    });
  });

  let idx = 1;
  for (const root of new Set(netByHole.values())) {
    if (!netNames.has(root)) {
      netNames.set(root, `N${idx++}`);
    }
  }

  return { netByHole, netNames, powerNets, gndNets, refDesByCompId };
}

export function getFootprintWorldPads(
  placement: PcbFootprintPlacement,
  comp: BreadboardComponent,
  netInfo: ReturnType<typeof extractCircuitPcbNets>
): PcbWorldPad[] {
  const spec = getPcbFootprintSpec(comp);
  const rad = (placement.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  return spec.pads.map((pad) => {
    const rx = pad.dxMm * cos - pad.dyMm * sin;
    const ry = pad.dxMm * sin + pad.dyMm * cos;
    const hole = comp.pinHoles[pad.pinIdx] ?? '';
    const netId = hole ? netInfo.netByHole.get(hole) ?? `unconnected:${comp.id}:${pad.pinIdx}` : `unconnected:${comp.id}:${pad.pinIdx}`;
    return {
      ...pad,
      componentId: comp.id,
      refDes: placement.refDes,
      xMm: Math.round((placement.xMm + rx) * 100) / 100,
      yMm: Math.round((placement.yMm + ry) * 100) / 100,
      netId,
      netName: netInfo.netNames.get(netId) ?? 'NC',
      isPower: netInfo.powerNets.has(netId),
    };
  });
}

export function getAllWorldPads(pcb: PcbDesign, project: CircuitProject): {
  pads: PcbWorldPad[];
  nets: PcbNetInfo[];
  netInfo: ReturnType<typeof extractCircuitPcbNets>;
} {
  const netInfo = extractCircuitPcbNets(project);
  const compMap = new Map(project.components.map((c) => [c.id, c]));
  const pads: PcbWorldPad[] = [];

  for (const fp of pcb.footprints) {
    const comp = compMap.get(fp.componentId);
    if (!comp) continue;
    pads.push(...getFootprintWorldPads(fp, comp, netInfo));
  }

  const byNet = new Map<string, PcbWorldPad[]>();
  for (const p of pads) {
    if (p.netId.startsWith('unconnected:')) continue;
    const list = byNet.get(p.netId) ?? [];
    list.push(p);
    byNet.set(p.netId, list);
  }

  const nets: PcbNetInfo[] = [];
  byNet.forEach((netPads, netId) => {
    if (netPads.length < 2) return;
    nets.push({
      netId,
      name: netInfo.netNames.get(netId) ?? 'NET',
      isPower: netInfo.powerNets.has(netId),
      isGnd: netInfo.gndNets.has(netId),
      pads: netPads,
    });
  });

  return { pads, nets, netInfo };
}

export function snapMm(val: number, gridMm: number): number {
  return Math.round(val / gridMm) * gridMm;
}

export function syncPcbWithCircuit(existing: PcbDesign | undefined, project: CircuitProject): PcbDesign {
  const netInfo = extractCircuitPcbNets(project);
  const visibleComps = project.components.filter((c) => COMPONENT_CATALOG[c.type].placement !== 'probe');
  const prevMap = new Map((existing?.footprints ?? []).map((f) => [f.componentId, f]));

  const minWidth = existing?.widthMm ?? 100;
  const minHeight = existing?.heightMm ?? 75;

  // Keep already-placed footprints, place new ones into clean rows
  const footprints: PcbFootprintPlacement[] = [];
  const toPlace: BreadboardComponent[] = [];

  for (const comp of visibleComps) {
    const prev = prevMap.get(comp.id);
    const refDes = netInfo.refDesByCompId.get(comp.id) ?? 'U?';
    if (prev) {
      footprints.push({ ...prev, refDes });
    } else {
      toPlace.push(comp);
    }
  }

  let cursorX = 16;
  let cursorY = 18;
  let rowMaxH = 0;

  if (footprints.length > 0 && toPlace.length > 0) {
    const maxY = footprints.reduce((m, f) => Math.max(m, f.yMm), 14);
    cursorY = Math.min(minHeight - 16, snapMm(maxY + 18, 2.54));
  }

  let boardW = Math.max(80, minWidth);
  let boardH = Math.max(60, minHeight);

  for (const comp of toPlace) {
    const spec = getPcbFootprintSpec(comp);
    const refDes = netInfo.refDesByCompId.get(comp.id) ?? 'U?';
    const w = spec.widthMm;
    const h = spec.heightMm;

    if (cursorX + w / 2 + 10 > boardW) {
      cursorX = 16;
      cursorY += Math.max(16, rowMaxH + 8);
      rowMaxH = 0;
    }

    const xMm = snapMm(cursorX + w / 2, 2.54);
    const yMm = snapMm(cursorY + h / 2, 2.54);
    footprints.push({
      componentId: comp.id,
      refDes,
      xMm,
      yMm,
      rotationDeg: 0,
      side: 'top',
    });

    cursorX = xMm + w / 2 + 8;
    rowMaxH = Math.max(rowMaxH, h);
    boardW = Math.max(boardW, snapMm(cursorX + 12, 5));
    boardH = Math.max(boardH, snapMm(yMm + h / 2 + 14, 5));
  }

  boardW = Math.min(220, Math.max(85, boardW));
  boardH = Math.min(170, Math.max(65, boardH));

  const mountHoles: PcbMountHole[] =
    existing?.mountHoles && existing.mountHoles.length > 0
      ? existing.mountHoles
      : [
          { id: 'mh_1', xMm: 5, yMm: 5, drillMm: 3.2 },
          { id: 'mh_2', xMm: boardW - 5, yMm: 5, drillMm: 3.2 },
          { id: 'mh_3', xMm: 5, yMm: boardH - 5, drillMm: 3.2 },
          { id: 'mh_4', xMm: boardW - 5, yMm: boardH - 5, drillMm: 3.2 },
        ];

  return {
    widthMm: boardW,
    heightMm: boardH,
    solderMask: existing?.solderMask ?? 'green',
    finish: existing?.finish ?? 'enig',
    boardTitle: existing?.boardTitle ?? project.name,
    footprints,
    traces: existing?.traces ?? [],
    vias: existing?.vias ?? [],
    mountHoles,
  };
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return wx * wx + wy * wy;
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}

/** Computes remaining unrouted ratsnest MST airwires taking copper traces and vias into account */
export function computePcbRatsnest(pcb: PcbDesign, project: CircuitProject): PcbRatsnestWire[] {
  const { nets } = getAllWorldPads(pcb, project);
  const airwires: PcbRatsnestWire[] = [];

  for (const net of nets) {
    const nPads = net.pads.length;
    if (nPads < 2) continue;

    // Build connectivity across pads using traces & vias belonging to this net (or matching endpoints)
    const uf = new UnionFind();
    const netTraces = pcb.traces.filter((t) => t.netId === net.netId);
    const netVias = pcb.vias.filter((v) => v.netId === net.netId);

    const traceNode = (traceIdx: number, layer: PcbLayer) => `tr:${traceIdx}:${layer}`;
    const viaNode = (viaIdx: number, layer: PcbLayer) => `via:${viaIdx}:${layer}`;
    const padNode = (padIdx: number) => `pad:${padIdx}`;

    // Vias connect F.Cu <-> B.Cu at (xMm, yMm)
    netVias.forEach((_, vi) => {
      uf.union(viaNode(vi, 'F.Cu'), viaNode(vi, 'B.Cu'));
    });

    // Connect traces that touch each other on the same layer
    const touchThreshSq = 0.85 * 0.85;
    netTraces.forEach((trA, i) => {
      netVias.forEach((v, vi) => {
        for (let k = 0; k < trA.points.length - 1; k++) {
          const p1 = trA.points[k];
          const p2 = trA.points[k + 1];
          if (pointToSegmentDistSq(v.xMm, v.yMm, p1.xMm, p1.yMm, p2.xMm, p2.yMm) <= touchThreshSq) {
            uf.union(traceNode(i, trA.layer), viaNode(vi, trA.layer));
          }
        }
      });

      for (let j = i + 1; j < netTraces.length; j++) {
        const trB = netTraces[j];
        if (trA.layer !== trB.layer) continue;
        let connected = false;
        for (const ptA of trA.points) {
          for (let k = 0; k < trB.points.length - 1; k++) {
            if (
              pointToSegmentDistSq(
                ptA.xMm,
                ptA.yMm,
                trB.points[k].xMm,
                trB.points[k].yMm,
                trB.points[k + 1].xMm,
                trB.points[k + 1].yMm
              ) <= touchThreshSq
            ) {
              connected = true;
              break;
            }
          }
          if (connected) break;
        }
        if (connected) {
          uf.union(traceNode(i, trA.layer), traceNode(j, trB.layer));
        }
      }

      // Connect through-hole pads to traces on either layer
      net.pads.forEach((pad, pi) => {
        for (let k = 0; k < trA.points.length - 1; k++) {
          const p1 = trA.points[k];
          const p2 = trA.points[k + 1];
          if (pointToSegmentDistSq(pad.xMm, pad.yMm, p1.xMm, p1.yMm, p2.xMm, p2.yMm) <= 1.25 * 1.25) {
            uf.union(padNode(pi), traceNode(i, trA.layer));
          }
        }
      });
    });

    // Prim's MST over pad indices where edges between already-connected clusters have cost 0
    const visited = new Set<number>([0]);
    while (visited.size < nPads) {
      let bestU = -1;
      let bestV = -1;
      let bestDist = Infinity;

      for (const u of visited) {
        for (let v = 0; v < nPads; v++) {
          if (visited.has(v)) continue;
          const sameCluster = uf.find(padNode(u)) === uf.find(padNode(v));
          const d = sameCluster
            ? 0
            : Math.hypot(net.pads[u].xMm - net.pads[v].xMm, net.pads[u].yMm - net.pads[v].yMm);
          if (d < bestDist) {
            bestDist = d;
            bestU = u;
            bestV = v;
          }
        }
      }

      if (bestU === -1 || bestV === -1) break;
      visited.add(bestV);
      if (bestDist > 0.01) {
        airwires.push({
          netId: net.netId,
          netName: net.name,
          isPower: net.isPower,
          x1Mm: net.pads[bestU].xMm,
          y1Mm: net.pads[bestU].yMm,
          x2Mm: net.pads[bestV].xMm,
          y2Mm: net.pads[bestV].yMm,
        });
      }
    }
  }

  return airwires;
}

/** Orthogonal + 45-degree two-layer auto-router with automatic vias */
export function autoRoutePcb(pcb: PcbDesign, project: CircuitProject): PcbDesign {
  const airwires = computePcbRatsnest(pcb, project);
  if (airwires.length === 0) return pcb;

  const newTraces: PcbTrace[] = [...pcb.traces];
  const newVias: PcbVia[] = [...pcb.vias];

  // Deterministic lane offset per net index so parallel traces stay separated
  const netOrder = Array.from(new Set(airwires.map((a) => a.netId)));

  airwires.forEach((wire, idx) => {
    const netIdx = netOrder.indexOf(wire.netId);
    const widthMm = wire.isPower ? 0.75 : 0.35;
    const dx = wire.x2Mm - wire.x1Mm;
    const dy = wire.y2Mm - wire.y1Mm;
    const laneOffset = ((netIdx % 5) - 2) * 0.9;

    const sx = wire.x1Mm;
    const sy = wire.y1Mm;
    const ex = wire.x2Mm;
    const ey = wire.y2Mm;

    // Straight or near-straight direct 45° route
    if (Math.abs(dx) < 0.4 || Math.abs(dy) < 0.4 || Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.5) {
      newTraces.push({
        id: `tr_auto_${Date.now()}_${idx}`,
        netId: wire.netId,
        layer: idx % 2 === 0 ? 'F.Cu' : 'B.Cu',
        widthMm,
        points: [
          { xMm: sx, yMm: sy },
          { xMm: ex, yMm: ey },
        ],
      });
      return;
    }

    // Two-layer L/Z route with 45° chamfer + Via at layer transition
    const midX = Math.max(
      4,
      Math.min(pcb.widthMm - 4, Math.round(((sx + ex) / 2 + laneOffset) * 100) / 100)
    );
    const chamfer = Math.min(2.0, Math.abs(ex - midX) * 0.4, Math.abs(ey - sy) * 0.4);
    const viaX = midX;
    const viaY = Math.round((sy + (ey > sy ? chamfer : -chamfer)) * 100) / 100;

    // Top layer (F.Cu) horizontal leg -> Via
    newTraces.push({
      id: `tr_auto_f_${Date.now()}_${idx}`,
      netId: wire.netId,
      layer: 'F.Cu',
      widthMm,
      points: [
        { xMm: sx, yMm: sy },
        { xMm: viaX + (sx < viaX ? -chamfer : chamfer), yMm: sy },
        { xMm: viaX, yMm: viaY },
      ],
    });

    // Bottom layer (B.Cu) vertical/horizontal leg from Via -> Target Pad
    newTraces.push({
      id: `tr_auto_b_${Date.now()}_${idx}`,
      netId: wire.netId,
      layer: 'B.Cu',
      widthMm,
      points: [
        { xMm: viaX, yMm: viaY },
        { xMm: viaX, yMm: ey },
        { xMm: ex, yMm: ey },
      ],
    });

    newVias.push({
      id: `via_auto_${Date.now()}_${idx}`,
      netId: wire.netId,
      xMm: viaX,
      yMm: viaY,
      outerDiamMm: 1.1,
      drillMm: 0.5,
    });
  });

  return {
    ...pcb,
    traces: newTraces,
    vias: newVias,
  };
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  const ccw = (p1x: number, p1y: number, p2x: number, p2y: number, p3x: number, p3y: number) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy);
}

export function runPcbDrc(pcb: PcbDesign, project: CircuitProject): PcbDrcIssue[] {
  const issues: PcbDrcIssue[] = [];
  const { pads, netInfo } = getAllWorldPads(pcb, project);
  const airwires = computePcbRatsnest(pcb, project);

  if (airwires.length > 0) {
    issues.push({
      id: 'drc-unrouted',
      severity: 'warning',
      title: `${airwires.length} Unrouted Airwire${airwires.length > 1 ? 's' : ''}`,
      detail: 'Incomplete copper connections remain on the board.',
      hint: 'Run Auto-Route or draw traces manually to connect every ratsnest line.',
      xMm: airwires[0].x1Mm,
      yMm: airwires[0].y1Mm,
      fix: { kind: 'auto_route', label: 'Auto-Route' },
    });
  }

  // Check pad edge clearance (< 1.5mm from board edge)
  for (const pad of pads) {
    if (
      pad.xMm < 1.5 ||
      pad.yMm < 1.5 ||
      pad.xMm > pcb.widthMm - 1.5 ||
      pad.yMm > pcb.heightMm - 1.5
    ) {
      issues.push({
        id: `drc-edge-${pad.componentId}-${pad.pinIdx}`,
        severity: 'error',
        title: `Board Edge Clearance (${pad.refDes}.${pad.name})`,
        detail: `Pad at (${pad.xMm.toFixed(1)}, ${pad.yMm.toFixed(1)})mm is within 1.5mm of PCB edge.`,
        hint: 'Manufacturers require >= 1.5mm copper-to-edge margin before V-score or routing.',
        xMm: pad.xMm,
        yMm: pad.yMm,
        fix: {
          kind: 'nudge_inbounds',
          label: 'Move Inbounds',
          componentId: pad.componentId,
        },
      });
    }
  }

  // Check thin power traces (< 0.45mm width on VCC/GND/power nets)
  const powerNetIds = new Set<string>(netInfo.powerNets);
  for (const [netId, name] of netInfo.netNames.entries()) {
    if (/vcc|gnd|vdd|vss|5v|3v3|9v|12v|vin/i.test(name)) {
      powerNetIds.add(netId);
    }
  }
  for (const tr of pcb.traces) {
    if (powerNetIds.has(tr.netId) && tr.widthMm < 0.45 && tr.points.length >= 2) {
      issues.push({
        id: `drc-thin-pwr-${tr.id}`,
        severity: 'warning',
        title: `Thin Power Trace (${tr.widthMm.toFixed(2)}mm)`,
        detail: `Power net trace on ${tr.layer} may carry excess voltage drop or heat.`,
        hint: 'Use >= 0.75mm (~30mil) for power and ground rails (IPC-2221 1oz Cu).',
        xMm: tr.points[0].xMm,
        yMm: tr.points[0].yMm,
        fix: {
          kind: 'widen_trace',
          label: 'Widen 0.75mm',
          traceId: tr.id,
          targetWidthMm: 0.75,
        },
      });
    }
  }

  // Check same-layer crossing traces from different nets
  const checkedPairs = new Set<string>();
  for (let i = 0; i < pcb.traces.length; i++) {
    const tA = pcb.traces[i];
    for (let j = i + 1; j < pcb.traces.length; j++) {
      const tB = pcb.traces[j];
      if (tA.layer !== tB.layer || tA.netId === tB.netId) continue;
      let hitPt: { x: number; y: number } | null = null;
      for (let a = 0; a < tA.points.length - 1 && !hitPt; a++) {
        for (let b = 0; b < tB.points.length - 1; b++) {
          const p1 = tA.points[a];
          const p2 = tA.points[a + 1];
          const p3 = tB.points[b];
          const p4 = tB.points[b + 1];
          if (segmentsIntersect(p1.xMm, p1.yMm, p2.xMm, p2.yMm, p3.xMm, p3.yMm, p4.xMm, p4.yMm)) {
            hitPt = { x: (p1.xMm + p3.xMm) / 2, y: (p1.yMm + p3.yMm) / 2 };
            break;
          }
        }
      }
      if (hitPt) {
        const key = `${tA.id}:${tB.id}`;
        if (!checkedPairs.has(key)) {
          checkedPairs.add(key);
          const otherLayer = tB.layer === 'F.Cu' ? 'B.Cu' : 'F.Cu';
          issues.push({
            id: `drc-short-${i}-${j}`,
            severity: 'error',
            title: `Same-Layer Trace Short (${tA.layer})`,
            detail: `Crossing nets on ${tA.layer} at (${hitPt.x.toFixed(1)}, ${hitPt.y.toFixed(1)})mm.`,
            hint: `Move one trace to ${otherLayer} to eliminate the copper short.`,
            xMm: hitPt.x,
            yMm: hitPt.y,
            fix: {
              kind: 'flip_trace_layer',
              label: `Move to ${otherLayer}`,
              traceId: tB.id,
            },
          });
        }
      }
    }
  }

  return issues;
}

/** Generate valid RS-274X Gerber layer text */
export function generateGerberLayer(
  pcb: PcbDesign,
  project: CircuitProject,
  layer: 'F.Cu' | 'B.Cu' | 'F.SilkS'
): string {
  const { pads } = getAllWorldPads(pcb, project);
  const lines: string[] = [
    `G04 ProtoLab PCB Gerber Export - Layer ${layer}*`,
    '%FSLAX36Y36*%',
    '%MOMM*%',
    '%ADD10C,0.3500*%',
    '%ADD11C,0.7500*%',
    '%ADD12C,1.8000*%',
    '%ADD13R,1.8000X1.8000*%',
    '%ADD14C,1.1000*%',
    'G01*',
  ];

  const coord = (mm: number) => Math.round(mm * 1_000_000);

  if (layer === 'F.Cu' || layer === 'B.Cu') {
    for (const pad of pads) {
      lines.push(pad.shape === 'rect' ? 'D13*' : 'D12*');
      lines.push(`X${coord(pad.xMm)}Y${coord(pcb.heightMm - pad.yMm)}D03*`);
    }
    for (const via of pcb.vias) {
      lines.push('D14*');
      lines.push(`X${coord(via.xMm)}Y${coord(pcb.heightMm - via.yMm)}D03*`);
    }
    for (const tr of pcb.traces) {
      if (tr.layer !== layer || tr.points.length < 2) continue;
      lines.push(tr.widthMm >= 0.6 ? 'D11*' : 'D10*');
      tr.points.forEach((pt, idx) => {
        lines.push(`X${coord(pt.xMm)}Y${coord(pcb.heightMm - pt.yMm)}${idx === 0 ? 'D02' : 'D01'}*`);
      });
    }
  } else {
    // Board outline & component bounding boxes in silkscreen
    lines.push('D10*');
    lines.push(`X0Y0D02*`);
    lines.push(`X${coord(pcb.widthMm)}Y0D01*`);
    lines.push(`X${coord(pcb.widthMm)}Y${coord(pcb.heightMm)}D01*`);
    lines.push(`X0Y${coord(pcb.heightMm)}D01*`);
    lines.push(`X0Y0D01*`);
    const compMap = new Map(project.components.map((c) => [c.id, c]));
    for (const fp of pcb.footprints) {
      const comp = compMap.get(fp.componentId);
      if (!comp) continue;
      const spec = getPcbFootprintSpec(comp);
      const hw = spec.widthMm / 2;
      const hh = spec.heightMm / 2;
      const yBase = pcb.heightMm - fp.yMm;
      lines.push(`X${coord(fp.xMm - hw)}Y${coord(yBase - hh)}D02*`);
      lines.push(`X${coord(fp.xMm + hw)}Y${coord(yBase - hh)}D01*`);
      lines.push(`X${coord(fp.xMm + hw)}Y${coord(yBase + hh)}D01*`);
      lines.push(`X${coord(fp.xMm - hw)}Y${coord(yBase + hh)}D01*`);
      lines.push(`X${coord(fp.xMm - hw)}Y${coord(yBase - hh)}D01*`);
    }
  }

  lines.push('M02*');
  return lines.join('\n');
}

/** Generate valid Excellon NC Drill (.drl) file */
export function generateExcellonDrill(pcb: PcbDesign, project: CircuitProject): string {
  const { pads } = getAllWorldPads(pcb, project);
  const lines: string[] = [
    '; ProtoLab PCB Excellon Drill File',
    'M48',
    'METRIC,TZ',
    'T01C0.900',
    'T02C0.500',
    'T03C3.200',
    '%',
    'T01',
  ];

  for (const pad of pads) {
    lines.push(`X${pad.xMm.toFixed(3)}Y${(pcb.heightMm - pad.yMm).toFixed(3)}`);
  }
  lines.push('T02');
  for (const via of pcb.vias) {
    lines.push(`X${via.xMm.toFixed(3)}Y${(pcb.heightMm - via.yMm).toFixed(3)}`);
  }
  lines.push('T03');
  for (const mh of pcb.mountHoles) {
    lines.push(`X${mh.xMm.toFixed(3)}Y${(pcb.heightMm - mh.yMm).toFixed(3)}`);
  }
  lines.push('M30');
  return lines.join('\n');
}

/** Generate standalone high-resolution fabrication SVG */
export function generatePcbSvg(pcb: PcbDesign, project: CircuitProject): string {
  const palette = PCB_MASK_PALETTE[pcb.solderMask];
  const padColor = pcb.finish === 'enig' ? '#EAB308' : '#CBD5E1';
  const { pads } = getAllWorldPads(pcb, project);
  const compMap = new Map(project.components.map((c) => [c.id, c]));

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${pcb.widthMm} ${pcb.heightMm}" width="${pcb.widthMm * 10}" height="${pcb.heightMm * 10}">`,
    `<rect x="0" y="0" width="${pcb.widthMm}" height="${pcb.heightMm}" rx="2.5" fill="${palette.maskHex}" stroke="#FACC15" stroke-width="0.35"/>`,
  ];

  // Bottom copper first, then Top copper
  for (const layer of ['B.Cu', 'F.Cu'] as const) {
    const col = layer === 'F.Cu' ? palette.traceFHex : palette.traceBHex;
    for (const tr of pcb.traces) {
      if (tr.layer !== layer || tr.points.length < 2) continue;
      const pts = tr.points.map((p) => `${p.xMm},${p.yMm}`).join(' ');
      parts.push(
        `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${tr.widthMm}" stroke-linecap="round" stroke-linejoin="round" opacity="0.92"/>`
      );
    }
  }

  for (const fp of pcb.footprints) {
    const comp = compMap.get(fp.componentId);
    if (!comp) continue;
    const spec = getPcbFootprintSpec(comp);
    parts.push(
      `<g transform="translate(${fp.xMm},${fp.yMm}) rotate(${fp.rotationDeg})">` +
        `<rect x="${-spec.widthMm / 2}" y="${-spec.heightMm / 2}" width="${spec.widthMm}" height="${spec.heightMm}" fill="none" stroke="${palette.silkHex}" stroke-width="0.22" opacity="0.9"/>` +
        `<text x="0" y="${-spec.heightMm / 2 - 0.8}" text-anchor="middle" fill="${palette.silkHex}" font-size="2.2" font-family="monospace">${fp.refDes}</text>` +
      `</g>`
    );
  }

  for (const pad of pads) {
    if (pad.shape === 'rect') {
      parts.push(
        `<rect x="${pad.xMm - pad.padW / 2}" y="${pad.yMm - pad.padH / 2}" width="${pad.padW}" height="${pad.padH}" rx="0.25" fill="${padColor}"/>`
      );
    } else {
      parts.push(`<circle cx="${pad.xMm}" cy="${pad.yMm}" r="${pad.padW / 2}" fill="${padColor}"/>`);
    }
    parts.push(`<circle cx="${pad.xMm}" cy="${pad.yMm}" r="${pad.drillMm / 2}" fill="#0F172A"/>`);
  }

  for (const via of pcb.vias) {
    parts.push(`<circle cx="${via.xMm}" cy="${via.yMm}" r="${via.outerDiamMm / 2}" fill="${padColor}"/>`);
    parts.push(`<circle cx="${via.xMm}" cy="${via.yMm}" r="${via.drillMm / 2}" fill="#0F172A"/>`);
  }

  for (const mh of pcb.mountHoles) {
    parts.push(`<circle cx="${mh.xMm}" cy="${mh.yMm}" r="${(mh.drillMm + 1.4) / 2}" fill="${padColor}" opacity="0.85"/>`);
    parts.push(`<circle cx="${mh.xMm}" cy="${mh.yMm}" r="${mh.drillMm / 2}" fill="#0B0F17"/>`);
  }

  if (pcb.boardTitle) {
    parts.push(
      `<text x="6" y="${pcb.heightMm - 3}" fill="${palette.silkHex}" font-size="2.8" font-family="monospace" font-weight="bold">${pcb.boardTitle.replace(/[<>&]/g, '')}</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('\n');
}
