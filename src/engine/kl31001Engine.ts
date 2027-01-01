// Authentic K&H KL-31001 Digital Logic Lab Trainer Engine
// Simulates real 840-point breadboard, DIP-14/16 74LS ICs, split power rails,
// 16 Logic Indicators (L15..L0), 4 BCD 7-Segment Displays, SW0..SW3 + DIP1/DIP2,
// Pulser A/B, Clock Generator, Thumbwheel BCD, Fixed/Adjustable Power, Speaker & Logic Probe.

export type KlIcType = '74LS00' | '74LS02' | '74LS04' | '74LS08' | '74LS32' | '74LS86' | '74LS76' | '74LS48';

export type KlLogicLevel = 0 | 1 | null; // null = Floating / Hi-Z

export interface KlBreadboardIc {
  id: string;
  label: string; // e.g. 'U1'
  type: KlIcType;
  startCol: number; // 1-based column (leftmost pin on breadboard)
}

export interface KlWire {
  id: string;
  from: string; // socket ID or breadboard hole ID
  to: string;
  color: string;
}

export interface KlIcSpec {
  type: KlIcType;
  name: string;
  shortDescEn: string;
  shortDescAr: string;
  pinCount: 14 | 16;
  /** Top row pin labels (left→right, visually top edge facing right-to-left pin numbers 14..8 or 16..9) */
  topLabels: string[];
  /** Bottom row pin labels (left→right, visually pin numbers 1..7 or 1..8) */
  bottomLabels: string[];
  /** Color tint accent on IC badge */
  badgeColor: string;
}

export const KL_IC_SPECS: Record<KlIcType, KlIcSpec> = {
  '74LS00': {
    type: '74LS00',
    name: 'Quad 2-Input NAND',
    shortDescEn: '4× NAND gates',
    shortDescAr: '4 بوابات NAND',
    pinCount: 14,
    topLabels: ['VCC', '4B', '4A', '4Y', '3B', '3A', '3Y'],
    bottomLabels: ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND'],
    badgeColor: '#f59e0b',
  },
  '74LS02': {
    type: '74LS02',
    name: 'Quad 2-Input NOR',
    shortDescEn: '4× NOR gates',
    shortDescAr: '4 بوابات NOR',
    pinCount: 14,
    topLabels: ['VCC', '4Y', '4B', '4A', '3Y', '3B', '3A'],
    bottomLabels: ['1Y', '1A', '1B', '2Y', '2A', '2B', 'GND'],
    badgeColor: '#ec4899',
  },
  '74LS04': {
    type: '74LS04',
    name: 'Hex Inverter (NOT)',
    shortDescEn: '6× NOT gates',
    shortDescAr: '6 بوابات NOT',
    pinCount: 14,
    topLabels: ['VCC', '6A', '6Y', '5A', '5Y', '4A', '4Y'],
    bottomLabels: ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND'],
    badgeColor: '#a855f7',
  },
  '74LS08': {
    type: '74LS08',
    name: 'Quad 2-Input AND',
    shortDescEn: '4× AND gates',
    shortDescAr: '4 بوابات AND',
    pinCount: 14,
    topLabels: ['VCC', '4B', '4A', '4Y', '3B', '3A', '3Y'],
    bottomLabels: ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND'],
    badgeColor: '#10b981',
  },
  '74LS32': {
    type: '74LS32',
    name: 'Quad 2-Input OR',
    shortDescEn: '4× OR gates',
    shortDescAr: '4 بوابات OR',
    pinCount: 14,
    topLabels: ['VCC', '4B', '4A', '4Y', '3B', '3A', '3Y'],
    bottomLabels: ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND'],
    badgeColor: '#06b6d4',
  },
  '74LS86': {
    type: '74LS86',
    name: 'Quad 2-Input XOR',
    shortDescEn: '4× XOR gates',
    shortDescAr: '4 بوابات XOR',
    pinCount: 14,
    topLabels: ['VCC', '4B', '4A', '4Y', '3B', '3A', '3Y'],
    bottomLabels: ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND'],
    badgeColor: '#3b82f6',
  },
  '74LS76': {
    type: '74LS76',
    name: 'Dual JK Flip-Flop',
    shortDescEn: '2× JK Flip-Flops',
    shortDescAr: 'قلابا JK مزدوجان',
    pinCount: 16,
    topLabels: ['1Q', '1Q̄', 'GND', '2K', '2Q', '2Q̄', '2J', '2C'],
    bottomLabels: ['1C', '1PR', '1CLR', '1J', 'VCC', '2PR', '2CLR', '1K'],
    badgeColor: '#ef4444',
  },
  '74LS48': {
    type: '74LS48',
    name: 'BCD to 7-Seg Decoder',
    shortDescEn: 'BCD → 7-Segment',
    shortDescAr: 'فاك تشفير 7-Segment',
    pinCount: 16,
    topLabels: ['VCC', 'f', 'g', 'a', 'b', 'c', 'd', 'e'],
    bottomLabels: ['B', 'C', 'LT', 'BI', 'RBI', 'D', 'A', 'GND'],
    badgeColor: '#f97316',
  },
};

export const KL_BB_COLS = 36;
export const KL_TOP_ROWS = ['A', 'B', 'C', 'D', 'E'] as const;
export const KL_BOT_ROWS = ['F', 'G', 'H', 'I', 'J'] as const;

export const KL_WIRE_COLORS = [
  '#16a34a', // green
  '#2563eb', // blue
  '#ea580c', // orange
  '#dc2626', // red
  '#7c3aed', // purple
  '#1e293b', // black
  '#eab308', // yellow
  '#0891b2', // cyan
];

export interface KlHardwareState {
  powered: boolean;
  /** SW0..SW3 toggle switches */
  sw: [boolean, boolean, boolean, boolean];
  /** DIP1 8 switches (index 0..7 → labels 1..8) */
  dip1: boolean[];
  /** DIP2 8 switches (index 0..7 → labels 1..8) */
  dip2: boolean[];
  pulserA: boolean;
  pulserB: boolean;
  thumbTens: number; // 0..9
  thumbOnes: number; // 0..9
  clockRange: '10' | '100' | '1K' | '10K' | '100K' | '1M';
  clockFine: number; // 0.1..1
  clockLevel: 0 | 1;
  clockRunning: boolean;
  adjVoltage: number; // 1.5..15
  probeFamily: 'TTL' | 'CMOS';
  probeMode: 'PULSE' | 'MEM';
  ics: KlBreadboardIc[];
  wires: KlWire[];
  /** Flip-flop internal memory keyed by icId */
  ffMem: Record<string, { q1: 0 | 1; q2: 0 | 1; prevClk1: KlLogicLevel; prevClk2: KlLogicLevel }>;
  probeMemTriggered: boolean;
}

export interface KlHardwareEval {
  socketValues: Record<string, KlLogicLevel>;
  leds: KlLogicLevel[]; // index 0..15 for L0..L15
  displays: (number | null)[]; // 4 displays, left→right (DISP3..DISP0)
  probeState: 'HI' | 'LO' | 'FLOAT';
  probePulse: boolean;
  speakerActive: boolean;
  nextFfMem: KlHardwareState['ffMem'];
  poweredIcIds: Set<string>;
}

export function bbHoleId(row: string, col: number): string {
  return `BB_${row}_${col}`;
}

export function railHoleId(band: 'TP' | 'TM' | 'BP' | 'BM', col: number): string {
  return `RAIL_${band}_${col}`;
}

/**
 * Union-Find netlist builder so every connected 5-hole vertical strip,
 * horizontal power rail, and user jumper wire shares the exact same electrical node.
 */
class UnionFind {
  parent = new Map<string, string>();
  find(x: string): string {
    let p = this.parent.get(x);
    if (!p) {
      this.parent.set(x, x);
      return x;
    }
    while (p !== (this.parent.get(p) ?? p)) {
      p = this.parent.get(p) ?? p;
    }
    let cur = x;
    while (cur !== p) {
      const next = this.parent.get(cur) ?? p;
      this.parent.set(cur, p);
      cur = next;
    }
    return p;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

function icPinHole(ic: KlBreadboardIc, side: 'top' | 'bottom', offset: number): string {
  const row = side === 'top' ? 'E' : 'F';
  return bbHoleId(row, ic.startCol + offset);
}

function bit(v: KlLogicLevel): 0 | 1 {
  return v === 1 ? 1 : 0;
}

export function evaluateKlHardware(
  state: KlHardwareState,
  advanceClockEdges: boolean
): KlHardwareEval {
  const uf = new UnionFind();

  // Internal 5-hole vertical strips on breadboard (top A..E, bottom F..J)
  for (let c = 1; c <= KL_BB_COLS; c++) {
    for (let i = 1; i < KL_TOP_ROWS.length; i++) {
      uf.union(bbHoleId(KL_TOP_ROWS[0], c), bbHoleId(KL_TOP_ROWS[i], c));
    }
    for (let i = 1; i < KL_BOT_ROWS.length; i++) {
      uf.union(bbHoleId(KL_BOT_ROWS[0], c), bbHoleId(KL_BOT_ROWS[i], c));
    }
    // Horizontal power rail continuity (top + / -, bottom + / -)
    if (c > 1) {
      uf.union(railHoleId('TP', 1), railHoleId('TP', c));
      uf.union(railHoleId('TM', 1), railHoleId('TM', c));
      uf.union(railHoleId('BP', 1), railHoleId('BP', c));
      uf.union(railHoleId('BM', 1), railHoleId('BM', c));
    }
  }

  // Common GND bar inside fixed power panel
  uf.union('PWR_GND', 'PWR_GND2');
  uf.union('PWR_GND', 'PWR_GND3');

  // All user patch cords & jumper wires
  for (const w of state.wires) {
    uf.union(w.from, w.to);
  }

  // Driven node values
  const nodeVal = new Map<string, KlLogicLevel>();
  const drive = (id: string, val: KlLogicLevel) => {
    if (val === null) return;
    nodeVal.set(uf.find(id), val);
  };
  const read = (id: string): KlLogicLevel => {
    const v = nodeVal.get(uf.find(id));
    return v === undefined ? null : v;
  };

  if (state.powered) {
    drive('PWR_5V', 1);
    drive('PWR_12V', 1);
    drive('PWR_ADJ', 1);
    drive('PWR_GND', 0);
    drive('FREQ_GND', 0);
    drive('CLK_GND', 0);
    drive('ADJ_GND', 0);

    // Clock & Standard frequencies
    drive('CLK_TTL', state.clockLevel);
    drive('CLK_CMOS', state.clockLevel);
    drive('FREQ_1HZ_TTL', state.clockLevel);
    drive('FREQ_1HZ_CMOS', state.clockLevel);
    drive('FREQ_1MHZ_TTL', state.clockLevel);
    drive('FREQ_1MHZ_CMOS', state.clockLevel);
    drive('FREQ_50HZ_TTL', state.clockLevel);
    drive('FREQ_50HZ_CMOS', state.clockLevel);

    // Data switches SW0..SW3 (TTL & CMOS sockets)
    for (let i = 0; i < 4; i++) {
      const v: 0 | 1 = state.sw[i] ? 1 : 0;
      drive(`SW${i}_TTL`, v);
      drive(`SW${i}_CMOS`, v);
    }

    // DIP switches (DIP1 = indices 0..7 mapped right→left to labels 0..7 or 1..8)
    for (let i = 0; i < 8; i++) {
      drive(`DIP1_${i}`, state.dip1[i] ? 1 : 0);
      drive(`DIP2_${i}`, state.dip2[i] ? 1 : 0);
    }

    // Pulser switches
    drive('PUL_A_TTL', state.pulserA ? 1 : 0);
    drive('PUL_AN_TTL', state.pulserA ? 0 : 1);
    drive('PUL_B_TTL', state.pulserB ? 1 : 0);
    drive('PUL_BN_TTL', state.pulserB ? 0 : 1);

    // Thumbwheel BCD switches
    for (let b = 0; b < 4; b++) {
      drive(`THMB_X10_${b}`, ((state.thumbTens >> b) & 1) as 0 | 1);
      drive(`THMB_X1_${b}`, ((state.thumbOnes >> b) & 1) as 0 | 1);
    }
  }

  const nextFfMem: KlHardwareState['ffMem'] = { ...state.ffMem };
  const poweredIcIds = new Set<string>();

  // Multi-pass IC evaluation for cascaded gates (e.g. U1 → U2 → U3)
  const passes = 4;
  for (let pass = 0; pass < passes; pass++) {
    for (const ic of state.ics) {
      const spec = KL_IC_SPECS[ic.type];
      const topPin = (label: string) => {
        const idx = spec.topLabels.indexOf(label);
        return idx >= 0 ? icPinHole(ic, 'top', idx) : null;
      };
      const botPin = (label: string) => {
        const idx = spec.bottomLabels.indexOf(label);
        return idx >= 0 ? icPinHole(ic, 'bottom', idx) : null;
      };
      const getPin = (label: string): KlLogicLevel => {
        const h = topPin(label) ?? botPin(label);
        return h ? read(h) : null;
      };
      const setPin = (label: string, val: 0 | 1) => {
        const h = topPin(label) ?? botPin(label);
        if (h) drive(h, val);
      };

      const vcc = getPin('VCC');
      const gnd = getPin('GND');
      const icPowered = state.powered && vcc === 1 && gnd === 0;
      if (!icPowered) continue;
      poweredIcIds.add(ic.id);

      switch (ic.type) {
        case '74LS00': {
          for (const g of [1, 2, 3, 4]) {
            const a = bit(getPin(`${g}A`));
            const b = bit(getPin(`${g}B`));
            setPin(`${g}Y`, (a & b) ? 0 : 1);
          }
          break;
        }
        case '74LS02': {
          for (const g of [1, 2, 3, 4]) {
            const a = bit(getPin(`${g}A`));
            const b = bit(getPin(`${g}B`));
            setPin(`${g}Y`, (a | b) ? 0 : 1);
          }
          break;
        }
        case '74LS04': {
          for (const g of [1, 2, 3, 4, 5, 6]) {
            const a = bit(getPin(`${g}A`));
            setPin(`${g}Y`, a === 1 ? 0 : 1);
          }
          break;
        }
        case '74LS08': {
          for (const g of [1, 2, 3, 4]) {
            const a = bit(getPin(`${g}A`));
            const b = bit(getPin(`${g}B`));
            setPin(`${g}Y`, (a & b) ? 1 : 0);
          }
          break;
        }
        case '74LS32': {
          for (const g of [1, 2, 3, 4]) {
            const a = bit(getPin(`${g}A`));
            const b = bit(getPin(`${g}B`));
            setPin(`${g}Y`, (a | b) ? 1 : 0);
          }
          break;
        }
        case '74LS86': {
          for (const g of [1, 2, 3, 4]) {
            const a = bit(getPin(`${g}A`));
            const b = bit(getPin(`${g}B`));
            setPin(`${g}Y`, (a ^ b) ? 1 : 0);
          }
          break;
        }
        case '74LS76': {
          const prev = nextFfMem[ic.id] ?? { q1: 0, q2: 0, prevClk1: 0, prevClk2: 0 };
          let { q1, q2, prevClk1, prevClk2 } = prev;
          const c1 = getPin('1C') ?? 0;
          const c2 = getPin('2C') ?? 0;
          if (pass === 0 && advanceClockEdges) {
            if (prevClk1 === 1 && c1 === 0) {
              const j = bit(getPin('1J'));
              const k = bit(getPin('1K'));
              if (j === 1 && k === 0) q1 = 1;
              else if (j === 0 && k === 1) q1 = 0;
              else if (j === 1 && k === 1) q1 = q1 === 1 ? 0 : 1;
            }
            if (prevClk2 === 1 && c2 === 0) {
              const j = bit(getPin('2J'));
              const k = bit(getPin('2K'));
              if (j === 1 && k === 0) q2 = 1;
              else if (j === 0 && k === 1) q2 = 0;
              else if (j === 1 && k === 1) q2 = q2 === 1 ? 0 : 1;
            }
            prevClk1 = c1;
            prevClk2 = c2;
          }
          nextFfMem[ic.id] = { q1, q2, prevClk1, prevClk2 };
          setPin('1Q', q1);
          setPin('1Q̄', q1 === 1 ? 0 : 1);
          setPin('2Q', q2);
          setPin('2Q̄', q2 === 1 ? 0 : 1);
          break;
        }
        case '74LS48': {
          const val =
            bit(getPin('A')) |
            (bit(getPin('B')) << 1) |
            (bit(getPin('C')) << 2) |
            (bit(getPin('D')) << 3);
          const map = SEVEN_SEG_MAP[val] ?? [0, 0, 0, 0, 0, 0, 0];
          (['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const).forEach((seg, idx) => {
            setPin(seg, (map[idx] ? 1 : 0) as 0 | 1);
          });
          break;
        }
      }
    }
  }

  // Gather socket readings for UI rendering
  const socketValues: Record<string, KlLogicLevel> = {};
  for (const [k] of uf.parent) {
    socketValues[k] = read(k);
  }
  const leds: KlLogicLevel[] = Array.from({ length: 16 }, (_, i) => read(`L${i}`));

  // 4 digital displays (DISP0..3), each has BCD inputs D, C, B, A
  const displays: (number | null)[] = [0, 1, 2, 3].map((dIdx) => {
    const bits = [read(`DISP${dIdx}_A`), read(`DISP${dIdx}_B`), read(`DISP${dIdx}_C`), read(`DISP${dIdx}_D`)];
    if (bits.every((b) => b === null)) return null;
    return bit(bits[0]) | (bit(bits[1]) << 1) | (bit(bits[2]) << 2) | (bit(bits[3]) << 3);
  });

  const probeVal = read('PROBE_IN');
  const probeState: 'HI' | 'LO' | 'FLOAT' =
    probeVal === 1 ? 'HI' : probeVal === 0 ? 'LO' : 'FLOAT';

  const spkP = read('SPK_P');
  const spkN = read('SPK_N');
  const speakerActive = Boolean(state.powered && spkP === 1 && (spkN === 0 || spkN === null));

  return {
    socketValues,
    leds,
    displays,
    probeState,
    probePulse: probeVal === 1 && state.clockRunning,
    speakerActive,
    nextFfMem,
    poweredIcIds,
  };
}

export const SEVEN_SEG_MAP: Record<number, number[]> = {
  0: [1, 1, 1, 1, 1, 1, 0],
  1: [0, 1, 1, 0, 0, 0, 0],
  2: [1, 1, 0, 1, 1, 0, 1],
  3: [1, 1, 1, 1, 0, 0, 1],
  4: [0, 1, 1, 0, 0, 1, 1],
  5: [1, 0, 1, 1, 0, 1, 1],
  6: [1, 0, 1, 1, 1, 1, 1],
  7: [1, 1, 1, 0, 0, 0, 0],
  8: [1, 1, 1, 1, 1, 1, 1],
  9: [1, 1, 1, 1, 0, 1, 1],
  10: [1, 1, 1, 0, 1, 1, 1],
  11: [0, 0, 1, 1, 1, 1, 1],
  12: [1, 0, 0, 1, 1, 1, 0],
  13: [0, 1, 1, 1, 1, 0, 1],
  14: [1, 0, 0, 1, 1, 1, 1],
  15: [1, 0, 0, 0, 1, 1, 1],
};

export interface KlPresetCircuit {
  id: string;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
  ics: KlBreadboardIc[];
  wires: Array<{ from: string; to: string; color: string }>;
}

/**
 * Default & preset breadboard circuits matching the user's exact reference screenshot:
 * U1: 74LS00 (NAND), U2: 74LS08 (AND), U3: 74LS86 (XOR) with red +5V, black GND,
 * SW0/SW1 jumper wires, green outputs to Logic Indicators L4/L3/L2, and purple wire to Logic Probe!
 */
export const KL_PRESETS: KlPresetCircuit[] = [
  {
    id: 'ref_combo',
    labelEn: 'Half-Adder Logic Lab (74LS00 + 74LS08 + 74LS86)',
    labelAr: 'معمل الجامع النصفي (74LS00 + 74LS08 + 74LS86)',
    descEn: 'SW0 & SW1 drive XOR (Sum → L4) & AND (Carry → L3), NAND indicator → L2 & Logic Probe',
    descAr: 'SW0 و SW1 يشغلان XOR (الجمع ← L4) و AND (الحمل ← L3)، ومؤشر NAND ← L2 والمجس المنطقي',
    ics: [
      { id: 'u1', label: 'U1', type: '74LS00', startCol: 5 },
      { id: 'u2', label: 'U2', type: '74LS08', startCol: 15 },
      { id: 'u3', label: 'U3', type: '74LS86', startCol: 25 },
    ],
    wires: [
      // Power supply → Top & Bottom rails
      { from: 'PWR_5V', to: railHoleId('TP', 34), color: '#dc2626' },
      { from: 'PWR_GND', to: railHoleId('BM', 34), color: '#1e293b' },
      { from: railHoleId('TP', 2), to: railHoleId('BP', 2), color: '#dc2626' },
      { from: railHoleId('TM', 2), to: railHoleId('BM', 2), color: '#1e293b' },
      // IC VCC & GND
      { from: bbHoleId('A', 5), to: railHoleId('TP', 5), color: '#dc2626' },
      { from: bbHoleId('J', 11), to: railHoleId('BM', 11), color: '#1e293b' },
      { from: bbHoleId('A', 15), to: railHoleId('TP', 15), color: '#dc2626' },
      { from: bbHoleId('J', 21), to: railHoleId('BM', 21), color: '#1e293b' },
      { from: bbHoleId('A', 25), to: railHoleId('TP', 25), color: '#dc2626' },
      { from: bbHoleId('J', 31), to: railHoleId('BM', 31), color: '#1e293b' },
      // Inputs SW0 & SW1 → Gate 1 inputs across U1, U2, U3
      { from: 'SW0_TTL', to: bbHoleId('H', 5), color: '#2563eb' },
      { from: 'SW1_TTL', to: bbHoleId('I', 6), color: '#ea580c' },
      { from: bbHoleId('G', 5), to: bbHoleId('G', 15), color: '#2563eb' },
      { from: bbHoleId('H', 6), to: bbHoleId('H', 16), color: '#ea580c' },
      { from: bbHoleId('G', 15), to: bbHoleId('G', 25), color: '#2563eb' },
      { from: bbHoleId('H', 16), to: bbHoleId('H', 26), color: '#ea580c' },
      // Outputs → L4 (XOR Sum), L3 (AND Carry), L2 (NAND) + Logic Probe
      { from: bbHoleId('I', 27), to: 'L4', color: '#16a34a' },
      { from: bbHoleId('I', 17), to: 'L3', color: '#16a34a' },
      { from: bbHoleId('I', 7), to: 'L2', color: '#7c3aed' },
      { from: bbHoleId('H', 27), to: 'PROBE_IN', color: '#7c3aed' },
    ],
  },
  {
    id: 'half_adder',
    labelEn: 'Half Adder (74LS86 + 74LS08)',
    labelAr: 'جامع نصفي Half Adder',
    descEn: 'SW0 + SW1 → SUM on L0 (XOR) and CARRY on L1 (AND) + DISP0.',
    descAr: 'SW0 + SW1 ← SUM على L0 و CARRY على L1 وشاشة DISP0.',
    ics: [
      { id: 'u1', label: 'U1', type: '74LS86', startCol: 6 },
      { id: 'u2', label: 'U2', type: '74LS08', startCol: 19 },
    ],
    wires: [
      { from: 'PWR_5V', to: railHoleId('TP', 34), color: '#dc2626' },
      { from: 'PWR_GND', to: railHoleId('BM', 34), color: '#1e293b' },
      { from: bbHoleId('A', 6), to: railHoleId('TP', 6), color: '#dc2626' },
      { from: bbHoleId('J', 12), to: railHoleId('BM', 12), color: '#1e293b' },
      { from: bbHoleId('A', 19), to: railHoleId('TP', 19), color: '#dc2626' },
      { from: bbHoleId('J', 25), to: railHoleId('BM', 25), color: '#1e293b' },
      { from: 'SW0_TTL', to: bbHoleId('H', 6), color: '#2563eb' },
      { from: 'SW1_TTL', to: bbHoleId('I', 7), color: '#ea580c' },
      { from: bbHoleId('G', 6), to: bbHoleId('G', 19), color: '#2563eb' },
      { from: bbHoleId('H', 7), to: bbHoleId('H', 20), color: '#ea580c' },
      { from: bbHoleId('I', 8), to: 'L0', color: '#16a34a' },
      { from: bbHoleId('I', 21), to: 'L1', color: '#0891b2' },
      { from: bbHoleId('H', 8), to: 'DISP0_A', color: '#16a34a' },
      { from: bbHoleId('H', 21), to: 'DISP0_B', color: '#0891b2' },
      { from: bbHoleId('G', 8), to: 'PROBE_IN', color: '#7c3aed' },
    ],
  },
  {
    id: 'universal_gates',
    labelEn: 'NOR & NOT (74LS02 + 74LS04)',
    labelAr: 'بوابات NOR و NOT',
    descEn: 'Test 74LS02 NOR on L1 and 74LS04 Inverter on L0 with SW0 & SW1.',
    descAr: 'اختبر NOR على L1 و NOT على L0 عبر المفاتيح SW0 و SW1.',
    ics: [
      { id: 'u1', label: 'U1', type: '74LS02', startCol: 6 },
      { id: 'u2', label: 'U2', type: '74LS04', startCol: 19 },
    ],
    wires: [
      { from: 'PWR_5V', to: railHoleId('TP', 34), color: '#dc2626' },
      { from: 'PWR_GND', to: railHoleId('BM', 34), color: '#1e293b' },
      { from: bbHoleId('A', 6), to: railHoleId('TP', 6), color: '#dc2626' },
      { from: bbHoleId('J', 12), to: railHoleId('BM', 12), color: '#1e293b' },
      { from: bbHoleId('A', 19), to: railHoleId('TP', 19), color: '#dc2626' },
      { from: bbHoleId('J', 25), to: railHoleId('BM', 25), color: '#1e293b' },
      { from: 'SW0_TTL', to: bbHoleId('H', 7), color: '#2563eb' },
      { from: 'SW1_TTL', to: bbHoleId('I', 8), color: '#ea580c' },
      { from: bbHoleId('G', 7), to: bbHoleId('G', 19), color: '#2563eb' },
      { from: bbHoleId('I', 6), to: 'L1', color: '#16a34a' },
      { from: bbHoleId('I', 20), to: 'L0', color: '#7c3aed' },
      { from: bbHoleId('H', 20), to: 'PROBE_IN', color: '#7c3aed' },
    ],
  },
];

export function createInitialKlHardwareState(presetId = 'ref_combo'): KlHardwareState {
  const preset = KL_PRESETS.find((p) => p.id === presetId) ?? KL_PRESETS[0];
  return {
    powered: true,
    sw: presetId === 'ref_combo' ? [false, true, false, false] : [false, false, false, false],
    dip1: [false, false, false, false, true, true, true, false],
    dip2: [false, false, false, false, false, false, true, true],
    pulserA: false,
    pulserB: false,
    thumbTens: 3,
    thumbOnes: 8,
    clockRange: '1K',
    clockFine: 0.5,
    clockLevel: 0,
    clockRunning: false,
    adjVoltage: 5.0,
    probeFamily: 'TTL',
    probeMode: 'PULSE',
    ics: preset.ics.map((ic) => ({ ...ic })),
    wires: preset.wires.map((w, idx) => ({
      id: `w_${preset.id}_${idx}`,
      from: w.from,
      to: w.to,
      color: w.color,
    })),
    ffMem: {},
    probeMemTriggered: false,
  };
}

/** Generate live truth table across SW0..SW(n-1) for currently wired Logic Indicators. */
export function computeKlTruthTableFromBoard(state: KlHardwareState): {
  inLabels: string[];
  outLabels: string[];
  rows: Array<{ inBits: (0 | 1)[]; outBits: KlLogicLevel[]; isCurrent: boolean }>;
} {
  // Determine which SW0..SW3 sockets have wires attached
  const activeSwIndices = [0, 1, 2, 3].filter((idx) =>
    state.wires.some(
      (w) =>
        w.from === `SW${idx}_TTL` ||
        w.to === `SW${idx}_TTL` ||
        w.from === `SW${idx}_CMOS` ||
        w.to === `SW${idx}_CMOS`
    )
  );
  const usedSw = activeSwIndices.length > 0 ? activeSwIndices : [0, 1];

  // Determine which L15..L0 LEDs have wires attached
  const activeLeds = Array.from({ length: 16 }, (_, i) => 15 - i).filter((idx) =>
    state.wires.some((w) => w.from === `L${idx}` || w.to === `L${idx}`)
  );
  const usedLeds = activeLeds.slice(0, 6);
  if (usedLeds.length === 0) return { inLabels: [], outLabels: [], rows: [] };

  const rows: Array<{ inBits: (0 | 1)[]; outBits: KlLogicLevel[]; isCurrent: boolean }> = [];
  const total = 1 << usedSw.length;
  for (let mask = 0; mask < total; mask++) {
    const nextSw: [boolean, boolean, boolean, boolean] = [...state.sw] as [boolean, boolean, boolean, boolean];
    const inBits: (0 | 1)[] = [];
    let isCurrent = true;
    usedSw.forEach((swIdx, pos) => {
      const b = ((mask >> (usedSw.length - 1 - pos)) & 1) as 0 | 1;
      inBits.push(b);
      if ((nextSw[swIdx] ? 1 : 0) !== b) isCurrent = false;
      nextSw[swIdx] = b === 1;
    });
    const ev = evaluateKlHardware({ ...state, sw: nextSw, powered: true }, false);
    rows.push({
      inBits,
      outBits: usedLeds.map((li) => ev.leds[li]),
      isCurrent,
    });
  }

  return {
    inLabels: usedSw.map((i) => `SW${i}`),
    outLabels: usedLeds.map((i) => `L${i}`),
    rows,
  };
}
