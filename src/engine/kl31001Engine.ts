export type KlIcModelId =
  // 74LS Logic Gates
  | '74LS00'
  | '74LS02'
  | '74LS04'
  | '74LS08'
  | '74LS10'
  | '74LS20'
  | '74LS27'
  | '74LS32'
  | '74LS86'
  | '74LS266'
  // 74LS Flip-Flops & Latches
  | '74LS74'
  | '74LS75'
  | '74LS76'
  | '74LS373'
  | '74LS573'
  // 74LS Counters & Shift Registers
  | '74LS90'
  | '74LS93'
  | '74LS161'
  | '74LS192'
  | '74LS193'
  | '74LS164'
  | '74LS165'
  | '74HC595'
  // 74LS Arithmetic, Decoders, Encoders & Muxes
  | '74LS83'
  | '74LS283'
  | '74LS85'
  | '74LS47'
  | '74LS48'
  | '74LS138'
  | '74LS139'
  | '74LS147'
  | '74LS148'
  | '74LS151'
  | '74LS157'
  // 4000 Series CMOS
  | 'CD4001'
  | 'CD4011'
  | 'CD4013'
  | 'CD4017'
  | 'CD4026'
  | 'CD4069'
  | 'CD4081'
  // Timers, Op-Amps & Comparators
  | 'NE555'
  | 'LM556'
  | 'LM741'
  | 'LM358'
  | 'TL072'
  | 'LM386'
  | 'LM393'
  | 'LM339'
  // Drivers, Opto, Interface, MCU & DIP Displays
  | 'ULN2003A'
  | 'L293D'
  | 'TB6612FNG'
  | 'PC817'
  | 'DB107'
  | 'MAX232'
  | 'PCF8574'
  | 'ATtiny85'
  | '7SEG-DIP'
  | '10SEG-BAR';

export type KlPinDirection = 'IN' | 'OUT' | 'VCC' | 'GND' | 'NC';

export type KlIcCategory =
  | 'gates'
  | 'flipflop'
  | 'counter'
  | 'msi'
  | 'cmos'
  | 'analog'
  | 'driver';

export interface KlIcPinDef {
  pin: number; // 1..pins
  label: string;
  dir: KlPinDirection;
}

export interface KlIcCatalogEntry {
  id: KlIcModelId;
  name: string;
  nameAr: string;
  pins: 4 | 8 | 10 | 14 | 16 | 20;
  category: KlIcCategory;
  pinout: KlIcPinDef[];
}

export interface KlPlacedIc {
  id: string; // e.g. 'U1'
  model: KlIcModelId;
  startCol: number; // 1..36 (pin 1 sits at F{startCol})
}

export interface KlWire {
  id: string;
  from: string; // node ID: 'BB:A5', 'BB:TP+3', 'SK:SW0_TTL', 'SK:L3', etc.
  to: string;
  color: string;
}

export type ClockRangeHz = 10 | 100 | 1000 | 10000 | 100000 | 1000000;

export interface KlControlsState {
  sw: [boolean, boolean, boolean, boolean]; // SW0..SW3
  dip1: boolean[]; // 8-bit DIP1 switches (bits 0..7)
  dip2: boolean[]; // 8-bit DIP2 switches (bits 0..7)
  thumbTens: number; // 0..9
  thumbOnes: number; // 0..9
  swaPressed: boolean;
  swbPressed: boolean;
  clockRangeHz: ClockRangeHz;
  clockFreqMul: number; // 0.1..1.0
  adjustVoltage: number; // 1.5..15.0 V
  probeFamily: 'TTL' | 'CMOS';
  probeMode: 'MEM' | 'PULSE';
  speakerEnabled: boolean;
}

export interface KlCircuitState {
  ics: KlPlacedIc[];
  wires: KlWire[];
  controls: KlControlsState;
}

export interface KlIcRuntimeMem {
  prevClkA?: boolean;
  prevClkB?: boolean;
  prevTrigA?: boolean;
  prevTrigB?: boolean;
  ffState?: [number, number];
  count?: number;
  shiftBits?: number;
  latchBits?: number;
  monoEndMsA?: number;
  monoEndMsB?: number;
}

export interface KlProbeResult {
  voltage: number | null;
  logic: 'HIGH' | 'LOW' | 'FLOAT' | 'PULSE' | 'CONFLICT';
  label: string;
}

export type KlDipDisplayVisual =
  | { kind: '7seg'; segments: boolean[]; dp: boolean }
  | { kind: 'bargraph'; bars: boolean[] };

export interface KlEvalResult {
  nodeVoltage: Record<string, number | null>;
  nodeLogic: Record<string, 'HIGH' | 'LOW' | 'FLOAT' | 'CONFLICT'>;
  ledStates: boolean[]; // index 0..15 => L0..L15
  digits: Array<number | null>; // [DIG0, DIG1, DIG2, DIG3] (units..thousands)
  probe: {
    hi: boolean;
    lo: boolean;
    pulse: boolean;
    voltage: number | null;
  };
  speakerFreqHz: number;
  icPowered: Record<string, { vccOk: boolean; gndOk: boolean; vccV: number | null }>;
  dipDisplayState: Record<string, KlDipDisplayVisual>;
  shortCircuit: boolean;
  nextIcMemory: Record<string, KlIcRuntimeMem>;
  nextProbeMemLatched: boolean;
}

export const KL_BB_COLS = 36;
export const KL_RAIL_GROUPS = 6; // 6 segments * 5 holes = 30 holes per rail row
export const KL_RAIL_HOLES = KL_RAIL_GROUPS * 5;

const KL_SEVEN_SEG_FONT: Record<number, [boolean, boolean, boolean, boolean, boolean, boolean, boolean]> = {
  0: [true, true, true, true, true, true, false],
  1: [false, true, true, false, false, false, false],
  2: [true, true, false, true, true, false, true],
  3: [true, true, true, true, false, false, true],
  4: [false, true, true, false, false, true, true],
  5: [true, false, true, true, false, true, true],
  6: [false, false, true, true, true, true, true],
  7: [true, true, true, false, false, false, false],
  8: [true, true, true, true, true, true, true],
  9: [true, true, true, false, false, true, true],
  10: [false, false, false, true, true, false, true],
  11: [false, false, true, true, false, false, true],
  12: [false, true, false, false, false, true, true],
  13: [true, false, false, true, false, true, true],
  14: [false, false, false, true, true, true, true],
  15: [false, false, false, false, false, false, false],
};

export const KL_IC_CATEGORY_LABELS: Array<{ id: KlIcCategory | 'all'; name: string; nameAr: string }> = [
  { id: 'all', name: 'All ICs', nameAr: 'جميع الشرائح' },
  { id: 'gates', name: '74LS Logic Gates', nameAr: 'بوابات 74LS' },
  { id: 'flipflop', name: 'Flip-Flops & Latches', nameAr: 'القلابات والماسكات' },
  { id: 'counter', name: 'Counters & Shift Regs', nameAr: 'العدادات ومسجلات الإزاحة' },
  { id: 'msi', name: 'Adders, Decoders & Mux', nameAr: 'الجامع ومفككات التشفير' },
  { id: 'cmos', name: '4000 Series CMOS', nameAr: 'سلسلة CMOS 4000' },
  { id: 'analog', name: 'Timers, Op-Amps & Comp', nameAr: 'المؤقتات ومكبرات العمليات' },
  { id: 'driver', name: 'Drivers, Interface & DIPs', nameAr: 'المشغلات والواجهات والشاشات' },
];

export const KL_IC_CATALOG: Record<KlIcModelId, KlIcCatalogEntry> = {
  // === 74LS LOGIC GATES ===
  '74LS00': {
    id: '74LS00',
    name: 'Quad 2-Input NAND',
    nameAr: 'بوابة NAND رباعية',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2A', dir: 'IN' },
      { pin: 5, label: '2B', dir: 'IN' },
      { pin: 6, label: '2Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3Y', dir: 'OUT' },
      { pin: 9, label: '3A', dir: 'IN' },
      { pin: 10, label: '3B', dir: 'IN' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS02': {
    id: '74LS02',
    name: 'Quad 2-Input NOR',
    nameAr: 'بوابة NOR رباعية',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1Y', dir: 'OUT' },
      { pin: 2, label: '1A', dir: 'IN' },
      { pin: 3, label: '1B', dir: 'IN' },
      { pin: 4, label: '2Y', dir: 'OUT' },
      { pin: 5, label: '2A', dir: 'IN' },
      { pin: 6, label: '2B', dir: 'IN' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3A', dir: 'IN' },
      { pin: 9, label: '3B', dir: 'IN' },
      { pin: 10, label: '3Y', dir: 'OUT' },
      { pin: 11, label: '4A', dir: 'IN' },
      { pin: 12, label: '4B', dir: 'IN' },
      { pin: 13, label: '4Y', dir: 'OUT' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS04': {
    id: '74LS04',
    name: 'Hex Inverter (NOT)',
    nameAr: 'عاكس سداسي NOT',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1Y', dir: 'OUT' },
      { pin: 3, label: '2A', dir: 'IN' },
      { pin: 4, label: '2Y', dir: 'OUT' },
      { pin: 5, label: '3A', dir: 'IN' },
      { pin: 6, label: '3Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '4Y', dir: 'OUT' },
      { pin: 9, label: '4A', dir: 'IN' },
      { pin: 10, label: '5Y', dir: 'OUT' },
      { pin: 11, label: '5A', dir: 'IN' },
      { pin: 12, label: '6Y', dir: 'OUT' },
      { pin: 13, label: '6A', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS08': {
    id: '74LS08',
    name: 'Quad 2-Input AND',
    nameAr: 'بوابة AND رباعية',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2A', dir: 'IN' },
      { pin: 5, label: '2B', dir: 'IN' },
      { pin: 6, label: '2Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3Y', dir: 'OUT' },
      { pin: 9, label: '3A', dir: 'IN' },
      { pin: 10, label: '3B', dir: 'IN' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS10': {
    id: '74LS10',
    name: 'Triple 3-Input NAND',
    nameAr: 'بوابة NAND ثلاثية 3 مداخل',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '2A', dir: 'IN' },
      { pin: 4, label: '2B', dir: 'IN' },
      { pin: 5, label: '2C', dir: 'IN' },
      { pin: 6, label: '2Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3Y', dir: 'OUT' },
      { pin: 9, label: '3A', dir: 'IN' },
      { pin: 10, label: '3B', dir: 'IN' },
      { pin: 11, label: '3C', dir: 'IN' },
      { pin: 12, label: '1Y', dir: 'OUT' },
      { pin: 13, label: '1C', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS20': {
    id: '74LS20',
    name: 'Dual 4-Input NAND',
    nameAr: 'بوابة NAND مزدوجة 4 مداخل',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: 'NC', dir: 'NC' },
      { pin: 4, label: '1C', dir: 'IN' },
      { pin: 5, label: '1D', dir: 'IN' },
      { pin: 6, label: '1Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '2Y', dir: 'OUT' },
      { pin: 9, label: '2A', dir: 'IN' },
      { pin: 10, label: '2B', dir: 'IN' },
      { pin: 11, label: 'NC', dir: 'NC' },
      { pin: 12, label: '2C', dir: 'IN' },
      { pin: 13, label: '2D', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS27': {
    id: '74LS27',
    name: 'Triple 3-Input NOR',
    nameAr: 'بوابة NOR ثلاثية 3 مداخل',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '2A', dir: 'IN' },
      { pin: 4, label: '2B', dir: 'IN' },
      { pin: 5, label: '2C', dir: 'IN' },
      { pin: 6, label: '2Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3Y', dir: 'OUT' },
      { pin: 9, label: '3A', dir: 'IN' },
      { pin: 10, label: '3B', dir: 'IN' },
      { pin: 11, label: '3C', dir: 'IN' },
      { pin: 12, label: '1Y', dir: 'OUT' },
      { pin: 13, label: '1C', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS32': {
    id: '74LS32',
    name: 'Quad 2-Input OR',
    nameAr: 'بوابة OR رباعية',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2A', dir: 'IN' },
      { pin: 5, label: '2B', dir: 'IN' },
      { pin: 6, label: '2Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3Y', dir: 'OUT' },
      { pin: 9, label: '3A', dir: 'IN' },
      { pin: 10, label: '3B', dir: 'IN' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS86': {
    id: '74LS86',
    name: 'Quad 2-Input XOR',
    nameAr: 'بوابة XOR رباعية',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2A', dir: 'IN' },
      { pin: 5, label: '2B', dir: 'IN' },
      { pin: 6, label: '2Y', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3Y', dir: 'OUT' },
      { pin: 9, label: '3A', dir: 'IN' },
      { pin: 10, label: '3B', dir: 'IN' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS266': {
    id: '74LS266',
    name: 'Quad 2-Input XNOR',
    nameAr: 'بوابة XNOR رباعية',
    pins: 14,
    category: 'gates',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2Y', dir: 'OUT' },
      { pin: 5, label: '2A', dir: 'IN' },
      { pin: 6, label: '2B', dir: 'IN' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '3A', dir: 'IN' },
      { pin: 9, label: '3B', dir: 'IN' },
      { pin: 10, label: '3Y', dir: 'OUT' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },

  // === 74LS FLIP-FLOPS & LATCHES ===
  '74LS74': {
    id: '74LS74',
    name: 'Dual D Flip-Flop',
    nameAr: 'قلاب D مزدوج',
    pins: 14,
    category: 'flipflop',
    pinout: [
      { pin: 1, label: '1CLR', dir: 'IN' },
      { pin: 2, label: '1D', dir: 'IN' },
      { pin: 3, label: '1CLK', dir: 'IN' },
      { pin: 4, label: '1PRE', dir: 'IN' },
      { pin: 5, label: '1Q', dir: 'OUT' },
      { pin: 6, label: '1Q̄', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '2Q̄', dir: 'OUT' },
      { pin: 9, label: '2Q', dir: 'OUT' },
      { pin: 10, label: '2PRE', dir: 'IN' },
      { pin: 11, label: '2CLK', dir: 'IN' },
      { pin: 12, label: '2D', dir: 'IN' },
      { pin: 13, label: '2CLR', dir: 'IN' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS75': {
    id: '74LS75',
    name: '4-Bit Transparent Latch',
    nameAr: 'ماسك بيانات 4 بت',
    pins: 16,
    category: 'flipflop',
    pinout: [
      { pin: 1, label: '1Q̄', dir: 'OUT' },
      { pin: 2, label: '1D', dir: 'IN' },
      { pin: 3, label: '2D', dir: 'IN' },
      { pin: 4, label: 'E1-2', dir: 'IN' },
      { pin: 5, label: 'VCC', dir: 'VCC' },
      { pin: 6, label: '3D', dir: 'IN' },
      { pin: 7, label: '4D', dir: 'IN' },
      { pin: 8, label: '4Q̄', dir: 'OUT' },
      { pin: 9, label: '4Q', dir: 'OUT' },
      { pin: 10, label: '3Q', dir: 'OUT' },
      { pin: 11, label: '3Q̄', dir: 'OUT' },
      { pin: 12, label: 'GND', dir: 'GND' },
      { pin: 13, label: 'E3-4', dir: 'IN' },
      { pin: 14, label: '2Q̄', dir: 'OUT' },
      { pin: 15, label: '2Q', dir: 'OUT' },
      { pin: 16, label: '1Q', dir: 'OUT' },
    ],
  },
  '74LS76': {
    id: '74LS76',
    name: 'Dual JK Flip-Flop',
    nameAr: 'قلاب JK مزدوج',
    pins: 16,
    category: 'flipflop',
    pinout: [
      { pin: 1, label: '1CLK', dir: 'IN' },
      { pin: 2, label: '1PRE', dir: 'IN' },
      { pin: 3, label: '1CLR', dir: 'IN' },
      { pin: 4, label: '1J', dir: 'IN' },
      { pin: 5, label: 'VCC', dir: 'VCC' },
      { pin: 6, label: '2CLK', dir: 'IN' },
      { pin: 7, label: '2PRE', dir: 'IN' },
      { pin: 8, label: '2CLR', dir: 'IN' },
      { pin: 9, label: '2J', dir: 'IN' },
      { pin: 10, label: '2Q̄', dir: 'OUT' },
      { pin: 11, label: '2Q', dir: 'OUT' },
      { pin: 12, label: '2K', dir: 'IN' },
      { pin: 13, label: 'GND', dir: 'GND' },
      { pin: 14, label: '1Q̄', dir: 'OUT' },
      { pin: 15, label: '1Q', dir: 'OUT' },
      { pin: 16, label: '1K', dir: 'IN' },
    ],
  },
  '74LS373': {
    id: '74LS373',
    name: 'Octal Transparent Latch',
    nameAr: 'ماسك بيانات ثماني 373',
    pins: 20,
    category: 'flipflop',
    pinout: [
      { pin: 1, label: 'OĒ', dir: 'IN' },
      { pin: 2, label: 'Q0', dir: 'OUT' },
      { pin: 3, label: 'D0', dir: 'IN' },
      { pin: 4, label: 'D1', dir: 'IN' },
      { pin: 5, label: 'Q1', dir: 'OUT' },
      { pin: 6, label: 'Q2', dir: 'OUT' },
      { pin: 7, label: 'D2', dir: 'IN' },
      { pin: 8, label: 'D3', dir: 'IN' },
      { pin: 9, label: 'Q3', dir: 'OUT' },
      { pin: 10, label: 'GND', dir: 'GND' },
      { pin: 11, label: 'LE', dir: 'IN' },
      { pin: 12, label: 'Q4', dir: 'OUT' },
      { pin: 13, label: 'D4', dir: 'IN' },
      { pin: 14, label: 'D5', dir: 'IN' },
      { pin: 15, label: 'Q5', dir: 'OUT' },
      { pin: 16, label: 'Q6', dir: 'OUT' },
      { pin: 17, label: 'D6', dir: 'IN' },
      { pin: 18, label: 'D7', dir: 'IN' },
      { pin: 19, label: 'Q7', dir: 'OUT' },
      { pin: 20, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS573': {
    id: '74LS573',
    name: 'Octal Flow-Through Latch',
    nameAr: 'ماسك بيانات ثماني 573',
    pins: 20,
    category: 'flipflop',
    pinout: [
      { pin: 1, label: 'OĒ', dir: 'IN' },
      { pin: 2, label: 'D0', dir: 'IN' },
      { pin: 3, label: 'D1', dir: 'IN' },
      { pin: 4, label: 'D2', dir: 'IN' },
      { pin: 5, label: 'D3', dir: 'IN' },
      { pin: 6, label: 'D4', dir: 'IN' },
      { pin: 7, label: 'D5', dir: 'IN' },
      { pin: 8, label: 'D6', dir: 'IN' },
      { pin: 9, label: 'D7', dir: 'IN' },
      { pin: 10, label: 'GND', dir: 'GND' },
      { pin: 11, label: 'LE', dir: 'IN' },
      { pin: 12, label: 'Q7', dir: 'OUT' },
      { pin: 13, label: 'Q6', dir: 'OUT' },
      { pin: 14, label: 'Q5', dir: 'OUT' },
      { pin: 15, label: 'Q4', dir: 'OUT' },
      { pin: 16, label: 'Q3', dir: 'OUT' },
      { pin: 17, label: 'Q2', dir: 'OUT' },
      { pin: 18, label: 'Q1', dir: 'OUT' },
      { pin: 19, label: 'Q0', dir: 'OUT' },
      { pin: 20, label: 'VCC', dir: 'VCC' },
    ],
  },

  // === 74LS COUNTERS & SHIFT REGISTERS ===
  '74LS90': {
    id: '74LS90',
    name: 'BCD Decade Counter',
    nameAr: 'عداد عشري BCD',
    pins: 14,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'CKB', dir: 'IN' },
      { pin: 2, label: 'R01', dir: 'IN' },
      { pin: 3, label: 'R02', dir: 'IN' },
      { pin: 4, label: 'NC', dir: 'NC' },
      { pin: 5, label: 'VCC', dir: 'VCC' },
      { pin: 6, label: 'R91', dir: 'IN' },
      { pin: 7, label: 'R92', dir: 'IN' },
      { pin: 8, label: 'QC', dir: 'OUT' },
      { pin: 9, label: 'QB', dir: 'OUT' },
      { pin: 10, label: 'GND', dir: 'GND' },
      { pin: 11, label: 'QD', dir: 'OUT' },
      { pin: 12, label: 'QA', dir: 'OUT' },
      { pin: 13, label: 'NC', dir: 'NC' },
      { pin: 14, label: 'CKA', dir: 'IN' },
    ],
  },
  '74LS93': {
    id: '74LS93',
    name: '4-Bit Binary Counter',
    nameAr: 'عداد ثنائي 4 بت',
    pins: 14,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'CKB', dir: 'IN' },
      { pin: 2, label: 'R01', dir: 'IN' },
      { pin: 3, label: 'R02', dir: 'IN' },
      { pin: 4, label: 'NC', dir: 'NC' },
      { pin: 5, label: 'VCC', dir: 'VCC' },
      { pin: 6, label: 'NC', dir: 'NC' },
      { pin: 7, label: 'NC', dir: 'NC' },
      { pin: 8, label: 'QC', dir: 'OUT' },
      { pin: 9, label: 'QB', dir: 'OUT' },
      { pin: 10, label: 'GND', dir: 'GND' },
      { pin: 11, label: 'QD', dir: 'OUT' },
      { pin: 12, label: 'QA', dir: 'OUT' },
      { pin: 13, label: 'NC', dir: 'NC' },
      { pin: 14, label: 'CKA', dir: 'IN' },
    ],
  },
  '74LS161': {
    id: '74LS161',
    name: 'Sync 4-Bit Binary Counter',
    nameAr: 'عداد ثنائي متزامن 4 بت',
    pins: 16,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'CLR̄', dir: 'IN' },
      { pin: 2, label: 'CLK', dir: 'IN' },
      { pin: 3, label: 'A', dir: 'IN' },
      { pin: 4, label: 'B', dir: 'IN' },
      { pin: 5, label: 'C', dir: 'IN' },
      { pin: 6, label: 'D', dir: 'IN' },
      { pin: 7, label: 'ENP', dir: 'IN' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'LOAD̄', dir: 'IN' },
      { pin: 10, label: 'ENT', dir: 'IN' },
      { pin: 11, label: 'QD', dir: 'OUT' },
      { pin: 12, label: 'QC', dir: 'OUT' },
      { pin: 13, label: 'QB', dir: 'OUT' },
      { pin: 14, label: 'QA', dir: 'OUT' },
      { pin: 15, label: 'RCO', dir: 'OUT' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS192': {
    id: '74LS192',
    name: 'Up/Down BCD Counter',
    nameAr: 'عداد تصاعدي/تنازلي BCD',
    pins: 16,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'B', dir: 'IN' },
      { pin: 2, label: 'QB', dir: 'OUT' },
      { pin: 3, label: 'QA', dir: 'OUT' },
      { pin: 4, label: 'DN', dir: 'IN' },
      { pin: 5, label: 'UP', dir: 'IN' },
      { pin: 6, label: 'QC', dir: 'OUT' },
      { pin: 7, label: 'QD', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'D', dir: 'IN' },
      { pin: 10, label: 'C', dir: 'IN' },
      { pin: 11, label: 'LOAD̄', dir: 'IN' },
      { pin: 12, label: 'CŌ', dir: 'OUT' },
      { pin: 13, label: 'BŌ', dir: 'OUT' },
      { pin: 14, label: 'CLR', dir: 'IN' },
      { pin: 15, label: 'A', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS193': {
    id: '74LS193',
    name: 'Up/Down 4-Bit Binary Counter',
    nameAr: 'عداد ثنائي تصاعدي/تنازلي',
    pins: 16,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'B', dir: 'IN' },
      { pin: 2, label: 'QB', dir: 'OUT' },
      { pin: 3, label: 'QA', dir: 'OUT' },
      { pin: 4, label: 'DN', dir: 'IN' },
      { pin: 5, label: 'UP', dir: 'IN' },
      { pin: 6, label: 'QC', dir: 'OUT' },
      { pin: 7, label: 'QD', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'D', dir: 'IN' },
      { pin: 10, label: 'C', dir: 'IN' },
      { pin: 11, label: 'LOAD̄', dir: 'IN' },
      { pin: 12, label: 'CŌ', dir: 'OUT' },
      { pin: 13, label: 'BŌ', dir: 'OUT' },
      { pin: 14, label: 'CLR', dir: 'IN' },
      { pin: 15, label: 'A', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS164': {
    id: '74LS164',
    name: '8-Bit SIPO Shift Register',
    nameAr: 'مسجل إزاحة SIPO 8 بت',
    pins: 14,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'A', dir: 'IN' },
      { pin: 2, label: 'B', dir: 'IN' },
      { pin: 3, label: 'QA', dir: 'OUT' },
      { pin: 4, label: 'QB', dir: 'OUT' },
      { pin: 5, label: 'QC', dir: 'OUT' },
      { pin: 6, label: 'QD', dir: 'OUT' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: 'CLK', dir: 'IN' },
      { pin: 9, label: 'CLR̄', dir: 'IN' },
      { pin: 10, label: 'QE', dir: 'OUT' },
      { pin: 11, label: 'QF', dir: 'OUT' },
      { pin: 12, label: 'QG', dir: 'OUT' },
      { pin: 13, label: 'QH', dir: 'OUT' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS165': {
    id: '74LS165',
    name: '8-Bit PISO Shift Register',
    nameAr: 'مسجل إزاحة PISO 8 بت',
    pins: 16,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'SH/LD', dir: 'IN' },
      { pin: 2, label: 'CLK', dir: 'IN' },
      { pin: 3, label: 'E', dir: 'IN' },
      { pin: 4, label: 'F', dir: 'IN' },
      { pin: 5, label: 'G', dir: 'IN' },
      { pin: 6, label: 'H', dir: 'IN' },
      { pin: 7, label: 'QH̄', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'QH', dir: 'OUT' },
      { pin: 10, label: 'SER', dir: 'IN' },
      { pin: 11, label: 'A', dir: 'IN' },
      { pin: 12, label: 'B', dir: 'IN' },
      { pin: 13, label: 'C', dir: 'IN' },
      { pin: 14, label: 'D', dir: 'IN' },
      { pin: 15, label: 'INH', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74HC595': {
    id: '74HC595',
    name: '8-Bit Shift Register w/ Latch',
    nameAr: 'مسجل إزاحة 8 بت مع ماسك',
    pins: 16,
    category: 'counter',
    pinout: [
      { pin: 1, label: 'QB', dir: 'OUT' },
      { pin: 2, label: 'QC', dir: 'OUT' },
      { pin: 3, label: 'QD', dir: 'OUT' },
      { pin: 4, label: 'QE', dir: 'OUT' },
      { pin: 5, label: 'QF', dir: 'OUT' },
      { pin: 6, label: 'QG', dir: 'OUT' },
      { pin: 7, label: 'QH', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: "QH'", dir: 'OUT' },
      { pin: 10, label: 'SRCLR', dir: 'IN' },
      { pin: 11, label: 'SRCLK', dir: 'IN' },
      { pin: 12, label: 'RCLK', dir: 'IN' },
      { pin: 13, label: 'OĒ', dir: 'IN' },
      { pin: 14, label: 'SER', dir: 'IN' },
      { pin: 15, label: 'QA', dir: 'OUT' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },

  // === 74LS ARITHMETIC, DECODERS, ENCODERS & MUXES ===
  '74LS83': {
    id: '74LS83',
    name: '4-Bit Binary Full Adder (83)',
    nameAr: 'جامع ثنائي 4 بت 74LS83',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'A4', dir: 'IN' },
      { pin: 2, label: 'S3', dir: 'OUT' },
      { pin: 3, label: 'A3', dir: 'IN' },
      { pin: 4, label: 'B3', dir: 'IN' },
      { pin: 5, label: 'VCC', dir: 'VCC' },
      { pin: 6, label: 'S2', dir: 'OUT' },
      { pin: 7, label: 'B2', dir: 'IN' },
      { pin: 8, label: 'A2', dir: 'IN' },
      { pin: 9, label: 'S1', dir: 'OUT' },
      { pin: 10, label: 'A1', dir: 'IN' },
      { pin: 11, label: 'B1', dir: 'IN' },
      { pin: 12, label: 'GND', dir: 'GND' },
      { pin: 13, label: 'C0', dir: 'IN' },
      { pin: 14, label: 'C4', dir: 'OUT' },
      { pin: 15, label: 'S4', dir: 'OUT' },
      { pin: 16, label: 'B4', dir: 'IN' },
    ],
  },
  '74LS283': {
    id: '74LS283',
    name: '4-Bit Binary Full Adder (283)',
    nameAr: 'جامع ثنائي 4 بت 74LS283',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'S2', dir: 'OUT' },
      { pin: 2, label: 'B2', dir: 'IN' },
      { pin: 3, label: 'A2', dir: 'IN' },
      { pin: 4, label: 'S1', dir: 'OUT' },
      { pin: 5, label: 'A1', dir: 'IN' },
      { pin: 6, label: 'B1', dir: 'IN' },
      { pin: 7, label: 'C0', dir: 'IN' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'C4', dir: 'OUT' },
      { pin: 10, label: 'S4', dir: 'OUT' },
      { pin: 11, label: 'B4', dir: 'IN' },
      { pin: 12, label: 'A4', dir: 'IN' },
      { pin: 13, label: 'S3', dir: 'OUT' },
      { pin: 14, label: 'A3', dir: 'IN' },
      { pin: 15, label: 'B3', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS85': {
    id: '74LS85',
    name: '4-Bit Magnitude Comparator',
    nameAr: 'مقارن رقمي 4 بت',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'B3', dir: 'IN' },
      { pin: 2, label: 'A<Bi', dir: 'IN' },
      { pin: 3, label: 'A=Bi', dir: 'IN' },
      { pin: 4, label: 'A>Bi', dir: 'IN' },
      { pin: 5, label: 'A>B', dir: 'OUT' },
      { pin: 6, label: 'A=B', dir: 'OUT' },
      { pin: 7, label: 'A<B', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'B0', dir: 'IN' },
      { pin: 10, label: 'A0', dir: 'IN' },
      { pin: 11, label: 'B1', dir: 'IN' },
      { pin: 12, label: 'A1', dir: 'IN' },
      { pin: 13, label: 'A2', dir: 'IN' },
      { pin: 14, label: 'B2', dir: 'IN' },
      { pin: 15, label: 'A3', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS47': {
    id: '74LS47',
    name: 'BCD to 7-Seg Decoder (CA)',
    nameAr: 'مفكك شاشة 7 قطع (أنود مشترك)',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'B', dir: 'IN' },
      { pin: 2, label: 'C', dir: 'IN' },
      { pin: 3, label: 'LT̄', dir: 'IN' },
      { pin: 4, label: 'BI', dir: 'IN' },
      { pin: 5, label: 'RBĪ', dir: 'IN' },
      { pin: 6, label: 'D', dir: 'IN' },
      { pin: 7, label: 'A', dir: 'IN' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'e', dir: 'OUT' },
      { pin: 10, label: 'd', dir: 'OUT' },
      { pin: 11, label: 'c', dir: 'OUT' },
      { pin: 12, label: 'b', dir: 'OUT' },
      { pin: 13, label: 'a', dir: 'OUT' },
      { pin: 14, label: 'g', dir: 'OUT' },
      { pin: 15, label: 'f', dir: 'OUT' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS48': {
    id: '74LS48',
    name: 'BCD to 7-Seg Decoder (CC)',
    nameAr: 'مفكك شاشة 7 قطع (كاثود مشترك)',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'B', dir: 'IN' },
      { pin: 2, label: 'C', dir: 'IN' },
      { pin: 3, label: 'LT̄', dir: 'IN' },
      { pin: 4, label: 'BI', dir: 'IN' },
      { pin: 5, label: 'RBĪ', dir: 'IN' },
      { pin: 6, label: 'D', dir: 'IN' },
      { pin: 7, label: 'A', dir: 'IN' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'e', dir: 'OUT' },
      { pin: 10, label: 'd', dir: 'OUT' },
      { pin: 11, label: 'c', dir: 'OUT' },
      { pin: 12, label: 'b', dir: 'OUT' },
      { pin: 13, label: 'a', dir: 'OUT' },
      { pin: 14, label: 'g', dir: 'OUT' },
      { pin: 15, label: 'f', dir: 'OUT' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS138': {
    id: '74LS138',
    name: '3-to-8 Line Decoder',
    nameAr: 'مفكك تشفير 3 إلى 8',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'A', dir: 'IN' },
      { pin: 2, label: 'B', dir: 'IN' },
      { pin: 3, label: 'C', dir: 'IN' },
      { pin: 4, label: 'G2A', dir: 'IN' },
      { pin: 5, label: 'G2B', dir: 'IN' },
      { pin: 6, label: 'G1', dir: 'IN' },
      { pin: 7, label: 'Y7', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'Y6', dir: 'OUT' },
      { pin: 10, label: 'Y5', dir: 'OUT' },
      { pin: 11, label: 'Y4', dir: 'OUT' },
      { pin: 12, label: 'Y3', dir: 'OUT' },
      { pin: 13, label: 'Y2', dir: 'OUT' },
      { pin: 14, label: 'Y1', dir: 'OUT' },
      { pin: 15, label: 'Y0', dir: 'OUT' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS139': {
    id: '74LS139',
    name: 'Dual 2-to-4 Line Decoder',
    nameAr: 'مفكك تشفير مزدوج 2 إلى 4',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: '1Ḡ', dir: 'IN' },
      { pin: 2, label: '1A', dir: 'IN' },
      { pin: 3, label: '1B', dir: 'IN' },
      { pin: 4, label: '1Y0', dir: 'OUT' },
      { pin: 5, label: '1Y1', dir: 'OUT' },
      { pin: 6, label: '1Y2', dir: 'OUT' },
      { pin: 7, label: '1Y3', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: '2Y3', dir: 'OUT' },
      { pin: 10, label: '2Y2', dir: 'OUT' },
      { pin: 11, label: '2Y1', dir: 'OUT' },
      { pin: 12, label: '2Y0', dir: 'OUT' },
      { pin: 13, label: '2B', dir: 'IN' },
      { pin: 14, label: '2A', dir: 'IN' },
      { pin: 15, label: '2Ḡ', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS147': {
    id: '74LS147',
    name: '10-to-4 Priority Encoder',
    nameAr: 'مشفر أولوية 10 إلى 4',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'I4', dir: 'IN' },
      { pin: 2, label: 'I5', dir: 'IN' },
      { pin: 3, label: 'I6', dir: 'IN' },
      { pin: 4, label: 'I7', dir: 'IN' },
      { pin: 5, label: 'I8', dir: 'IN' },
      { pin: 6, label: 'A2', dir: 'OUT' },
      { pin: 7, label: 'A1', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'A0', dir: 'OUT' },
      { pin: 10, label: 'I9', dir: 'IN' },
      { pin: 11, label: 'I1', dir: 'IN' },
      { pin: 12, label: 'I2', dir: 'IN' },
      { pin: 13, label: 'I3', dir: 'IN' },
      { pin: 14, label: 'A3', dir: 'OUT' },
      { pin: 15, label: 'NC', dir: 'NC' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS148': {
    id: '74LS148',
    name: '8-to-3 Priority Encoder',
    nameAr: 'مشفر أولوية 8 إلى 3',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'I4', dir: 'IN' },
      { pin: 2, label: 'I5', dir: 'IN' },
      { pin: 3, label: 'I6', dir: 'IN' },
      { pin: 4, label: 'I7', dir: 'IN' },
      { pin: 5, label: 'EI', dir: 'IN' },
      { pin: 6, label: 'A2', dir: 'OUT' },
      { pin: 7, label: 'A1', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'A0', dir: 'OUT' },
      { pin: 10, label: 'I0', dir: 'IN' },
      { pin: 11, label: 'I1', dir: 'IN' },
      { pin: 12, label: 'I2', dir: 'IN' },
      { pin: 13, label: 'I3', dir: 'IN' },
      { pin: 14, label: 'GS', dir: 'OUT' },
      { pin: 15, label: 'EO', dir: 'OUT' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS151': {
    id: '74LS151',
    name: '8-to-1 Multiplexer',
    nameAr: 'ناخب بيانات 8 إلى 1',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'D3', dir: 'IN' },
      { pin: 2, label: 'D2', dir: 'IN' },
      { pin: 3, label: 'D1', dir: 'IN' },
      { pin: 4, label: 'D0', dir: 'IN' },
      { pin: 5, label: 'Y', dir: 'OUT' },
      { pin: 6, label: 'W', dir: 'OUT' },
      { pin: 7, label: 'Ḡ', dir: 'IN' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'C', dir: 'IN' },
      { pin: 10, label: 'B', dir: 'IN' },
      { pin: 11, label: 'A', dir: 'IN' },
      { pin: 12, label: 'D7', dir: 'IN' },
      { pin: 13, label: 'D6', dir: 'IN' },
      { pin: 14, label: 'D5', dir: 'IN' },
      { pin: 15, label: 'D4', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  '74LS157': {
    id: '74LS157',
    name: 'Quad 2-to-1 Multiplexer',
    nameAr: 'ناخب رباعي 2 إلى 1',
    pins: 16,
    category: 'msi',
    pinout: [
      { pin: 1, label: 'SEL', dir: 'IN' },
      { pin: 2, label: '1A', dir: 'IN' },
      { pin: 3, label: '1B', dir: 'IN' },
      { pin: 4, label: '1Y', dir: 'OUT' },
      { pin: 5, label: '2A', dir: 'IN' },
      { pin: 6, label: '2B', dir: 'IN' },
      { pin: 7, label: '2Y', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: '3Y', dir: 'OUT' },
      { pin: 10, label: '3B', dir: 'IN' },
      { pin: 11, label: '3A', dir: 'IN' },
      { pin: 12, label: '4Y', dir: 'OUT' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: '4A', dir: 'IN' },
      { pin: 15, label: 'Ḡ', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },

  // === 4000 SERIES CMOS ===
  CD4001: {
    id: 'CD4001',
    name: 'CMOS Quad 2-Input NOR',
    nameAr: 'بوابة NOR رباعية CMOS',
    pins: 14,
    category: 'cmos',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2Y', dir: 'OUT' },
      { pin: 5, label: '2A', dir: 'IN' },
      { pin: 6, label: '2B', dir: 'IN' },
      { pin: 7, label: 'VSS', dir: 'GND' },
      { pin: 8, label: '3A', dir: 'IN' },
      { pin: 9, label: '3B', dir: 'IN' },
      { pin: 10, label: '3Y', dir: 'OUT' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VDD', dir: 'VCC' },
    ],
  },
  CD4011: {
    id: 'CD4011',
    name: 'CMOS Quad 2-Input NAND',
    nameAr: 'بوابة NAND رباعية CMOS',
    pins: 14,
    category: 'cmos',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2Y', dir: 'OUT' },
      { pin: 5, label: '2A', dir: 'IN' },
      { pin: 6, label: '2B', dir: 'IN' },
      { pin: 7, label: 'VSS', dir: 'GND' },
      { pin: 8, label: '3A', dir: 'IN' },
      { pin: 9, label: '3B', dir: 'IN' },
      { pin: 10, label: '3Y', dir: 'OUT' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VDD', dir: 'VCC' },
    ],
  },
  CD4013: {
    id: 'CD4013',
    name: 'CMOS Dual D Flip-Flop',
    nameAr: 'قلاب D مزدوج CMOS',
    pins: 14,
    category: 'cmos',
    pinout: [
      { pin: 1, label: '1Q', dir: 'OUT' },
      { pin: 2, label: '1Q̄', dir: 'OUT' },
      { pin: 3, label: '1CLK', dir: 'IN' },
      { pin: 4, label: '1RST', dir: 'IN' },
      { pin: 5, label: '1D', dir: 'IN' },
      { pin: 6, label: '1SET', dir: 'IN' },
      { pin: 7, label: 'VSS', dir: 'GND' },
      { pin: 8, label: '2SET', dir: 'IN' },
      { pin: 9, label: '2D', dir: 'IN' },
      { pin: 10, label: '2RST', dir: 'IN' },
      { pin: 11, label: '2CLK', dir: 'IN' },
      { pin: 12, label: '2Q̄', dir: 'OUT' },
      { pin: 13, label: '2Q', dir: 'OUT' },
      { pin: 14, label: 'VDD', dir: 'VCC' },
    ],
  },
  CD4017: {
    id: 'CD4017',
    name: 'Decade Johnson Counter',
    nameAr: 'عداد تسلسلي 10 مخارج',
    pins: 16,
    category: 'cmos',
    pinout: [
      { pin: 1, label: 'Q5', dir: 'OUT' },
      { pin: 2, label: 'Q1', dir: 'OUT' },
      { pin: 3, label: 'Q0', dir: 'OUT' },
      { pin: 4, label: 'Q2', dir: 'OUT' },
      { pin: 5, label: 'Q6', dir: 'OUT' },
      { pin: 6, label: 'Q7', dir: 'OUT' },
      { pin: 7, label: 'Q3', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'Q8', dir: 'OUT' },
      { pin: 10, label: 'Q4', dir: 'OUT' },
      { pin: 11, label: 'Q9', dir: 'OUT' },
      { pin: 12, label: 'CO', dir: 'OUT' },
      { pin: 13, label: 'EN', dir: 'IN' },
      { pin: 14, label: 'CLK', dir: 'IN' },
      { pin: 15, label: 'RST', dir: 'IN' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  CD4026: {
    id: 'CD4026',
    name: 'CMOS Counter + 7-Seg Out',
    nameAr: 'عداد عشري بمخارج شاشة 7 قطع',
    pins: 16,
    category: 'cmos',
    pinout: [
      { pin: 1, label: 'CLK', dir: 'IN' },
      { pin: 2, label: 'INH', dir: 'IN' },
      { pin: 3, label: 'DEI', dir: 'IN' },
      { pin: 4, label: 'DEO', dir: 'OUT' },
      { pin: 5, label: 'CO', dir: 'OUT' },
      { pin: 6, label: 'f', dir: 'OUT' },
      { pin: 7, label: 'g', dir: 'OUT' },
      { pin: 8, label: 'VSS', dir: 'GND' },
      { pin: 9, label: 'd', dir: 'OUT' },
      { pin: 10, label: 'a', dir: 'OUT' },
      { pin: 11, label: 'e', dir: 'OUT' },
      { pin: 12, label: 'b', dir: 'OUT' },
      { pin: 13, label: 'c', dir: 'OUT' },
      { pin: 14, label: 'UCS', dir: 'OUT' },
      { pin: 15, label: 'RST', dir: 'IN' },
      { pin: 16, label: 'VDD', dir: 'VCC' },
    ],
  },
  CD4069: {
    id: 'CD4069',
    name: 'CMOS Hex Inverter',
    nameAr: 'عاكس سداسي CMOS',
    pins: 14,
    category: 'cmos',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1Y', dir: 'OUT' },
      { pin: 3, label: '2A', dir: 'IN' },
      { pin: 4, label: '2Y', dir: 'OUT' },
      { pin: 5, label: '3A', dir: 'IN' },
      { pin: 6, label: '3Y', dir: 'OUT' },
      { pin: 7, label: 'VSS', dir: 'GND' },
      { pin: 8, label: '4Y', dir: 'OUT' },
      { pin: 9, label: '4A', dir: 'IN' },
      { pin: 10, label: '5Y', dir: 'OUT' },
      { pin: 11, label: '5A', dir: 'IN' },
      { pin: 12, label: '6Y', dir: 'OUT' },
      { pin: 13, label: '6A', dir: 'IN' },
      { pin: 14, label: 'VDD', dir: 'VCC' },
    ],
  },
  CD4081: {
    id: 'CD4081',
    name: 'CMOS Quad 2-Input AND',
    nameAr: 'بوابة AND رباعية CMOS',
    pins: 14,
    category: 'cmos',
    pinout: [
      { pin: 1, label: '1A', dir: 'IN' },
      { pin: 2, label: '1B', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: '2Y', dir: 'OUT' },
      { pin: 5, label: '2A', dir: 'IN' },
      { pin: 6, label: '2B', dir: 'IN' },
      { pin: 7, label: 'VSS', dir: 'GND' },
      { pin: 8, label: '3A', dir: 'IN' },
      { pin: 9, label: '3B', dir: 'IN' },
      { pin: 10, label: '3Y', dir: 'OUT' },
      { pin: 11, label: '4Y', dir: 'OUT' },
      { pin: 12, label: '4A', dir: 'IN' },
      { pin: 13, label: '4B', dir: 'IN' },
      { pin: 14, label: 'VDD', dir: 'VCC' },
    ],
  },

  // === TIMERS, OP-AMPS & COMPARATORS ===
  NE555: {
    id: 'NE555',
    name: 'NE555 Precision Timer',
    nameAr: 'مؤقت NE555 الدقيق',
    pins: 8,
    category: 'analog',
    pinout: [
      { pin: 1, label: 'GND', dir: 'GND' },
      { pin: 2, label: 'TRG', dir: 'IN' },
      { pin: 3, label: 'OUT', dir: 'OUT' },
      { pin: 4, label: 'RST', dir: 'IN' },
      { pin: 5, label: 'CTL', dir: 'IN' },
      { pin: 6, label: 'THR', dir: 'IN' },
      { pin: 7, label: 'DIS', dir: 'OUT' },
      { pin: 8, label: 'VCC', dir: 'VCC' },
    ],
  },
  LM556: {
    id: 'LM556',
    name: 'LM556 Dual 555 Timer',
    nameAr: 'مؤقت مزدوج LM556',
    pins: 14,
    category: 'analog',
    pinout: [
      { pin: 1, label: '1DIS', dir: 'OUT' },
      { pin: 2, label: '1THR', dir: 'IN' },
      { pin: 3, label: '1CTL', dir: 'IN' },
      { pin: 4, label: '1RST', dir: 'IN' },
      { pin: 5, label: '1OUT', dir: 'OUT' },
      { pin: 6, label: '1TRG', dir: 'IN' },
      { pin: 7, label: 'GND', dir: 'GND' },
      { pin: 8, label: '2TRG', dir: 'IN' },
      { pin: 9, label: '2OUT', dir: 'OUT' },
      { pin: 10, label: '2RST', dir: 'IN' },
      { pin: 11, label: '2CTL', dir: 'IN' },
      { pin: 12, label: '2THR', dir: 'IN' },
      { pin: 13, label: '2DIS', dir: 'OUT' },
      { pin: 14, label: 'VCC', dir: 'VCC' },
    ],
  },
  LM741: {
    id: 'LM741',
    name: 'LM741 Op-Amp',
    nameAr: 'مكبر عمليات LM741',
    pins: 8,
    category: 'analog',
    pinout: [
      { pin: 1, label: 'NL1', dir: 'NC' },
      { pin: 2, label: 'IN-', dir: 'IN' },
      { pin: 3, label: 'IN+', dir: 'IN' },
      { pin: 4, label: 'V-', dir: 'GND' },
      { pin: 5, label: 'NL2', dir: 'NC' },
      { pin: 6, label: 'OUT', dir: 'OUT' },
      { pin: 7, label: 'V+', dir: 'VCC' },
      { pin: 8, label: 'NC', dir: 'NC' },
    ],
  },
  LM358: {
    id: 'LM358',
    name: 'LM358 Dual Op-Amp',
    nameAr: 'مكبر عمليات مزدوج LM358',
    pins: 8,
    category: 'analog',
    pinout: [
      { pin: 1, label: '1OUT', dir: 'OUT' },
      { pin: 2, label: '1IN-', dir: 'IN' },
      { pin: 3, label: '1IN+', dir: 'IN' },
      { pin: 4, label: 'GND', dir: 'GND' },
      { pin: 5, label: '2IN+', dir: 'IN' },
      { pin: 6, label: '2IN-', dir: 'IN' },
      { pin: 7, label: '2OUT', dir: 'OUT' },
      { pin: 8, label: 'VCC', dir: 'VCC' },
    ],
  },
  TL072: {
    id: 'TL072',
    name: 'TL072 Dual JFET Op-Amp',
    nameAr: 'مكبر عمليات مزدوج TL072',
    pins: 8,
    category: 'analog',
    pinout: [
      { pin: 1, label: '1OUT', dir: 'OUT' },
      { pin: 2, label: '1IN-', dir: 'IN' },
      { pin: 3, label: '1IN+', dir: 'IN' },
      { pin: 4, label: 'V-', dir: 'GND' },
      { pin: 5, label: '2IN+', dir: 'IN' },
      { pin: 6, label: '2IN-', dir: 'IN' },
      { pin: 7, label: '2OUT', dir: 'OUT' },
      { pin: 8, label: 'V+', dir: 'VCC' },
    ],
  },
  LM386: {
    id: 'LM386',
    name: 'LM386 Audio Power Amp',
    nameAr: 'مكبر صوت LM386',
    pins: 8,
    category: 'analog',
    pinout: [
      { pin: 1, label: 'G1', dir: 'NC' },
      { pin: 2, label: 'IN-', dir: 'IN' },
      { pin: 3, label: 'IN+', dir: 'IN' },
      { pin: 4, label: 'GND', dir: 'GND' },
      { pin: 5, label: 'OUT', dir: 'OUT' },
      { pin: 6, label: 'VS', dir: 'VCC' },
      { pin: 7, label: 'BYP', dir: 'NC' },
      { pin: 8, label: 'G8', dir: 'NC' },
    ],
  },
  LM393: {
    id: 'LM393',
    name: 'LM393 Dual Comparator',
    nameAr: 'مقارن جهد مزدوج LM393',
    pins: 8,
    category: 'analog',
    pinout: [
      { pin: 1, label: '1OUT', dir: 'OUT' },
      { pin: 2, label: '1IN-', dir: 'IN' },
      { pin: 3, label: '1IN+', dir: 'IN' },
      { pin: 4, label: 'GND', dir: 'GND' },
      { pin: 5, label: '2IN+', dir: 'IN' },
      { pin: 6, label: '2IN-', dir: 'IN' },
      { pin: 7, label: '2OUT', dir: 'OUT' },
      { pin: 8, label: 'VCC', dir: 'VCC' },
    ],
  },
  LM339: {
    id: 'LM339',
    name: 'LM339 Quad Comparator',
    nameAr: 'مقارن جهد رباعي LM339',
    pins: 14,
    category: 'analog',
    pinout: [
      { pin: 1, label: '2OUT', dir: 'OUT' },
      { pin: 2, label: '1OUT', dir: 'OUT' },
      { pin: 3, label: 'VCC', dir: 'VCC' },
      { pin: 4, label: '1IN-', dir: 'IN' },
      { pin: 5, label: '1IN+', dir: 'IN' },
      { pin: 6, label: '2IN-', dir: 'IN' },
      { pin: 7, label: '2IN+', dir: 'IN' },
      { pin: 8, label: '3IN-', dir: 'IN' },
      { pin: 9, label: '3IN+', dir: 'IN' },
      { pin: 10, label: '4IN-', dir: 'IN' },
      { pin: 11, label: '4IN+', dir: 'IN' },
      { pin: 12, label: 'GND', dir: 'GND' },
      { pin: 13, label: '4OUT', dir: 'OUT' },
      { pin: 14, label: '3OUT', dir: 'OUT' },
    ],
  },

  // === DRIVERS, OPTO, INTERFACE, MCU & DIP DISPLAYS ===
  ULN2003A: {
    id: 'ULN2003A',
    name: 'ULN2003A 7-Ch Darlington Driver',
    nameAr: 'مشغل دارلينجتون 7 قنوات ULN2003A',
    pins: 16,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'IN1', dir: 'IN' },
      { pin: 2, label: 'IN2', dir: 'IN' },
      { pin: 3, label: 'IN3', dir: 'IN' },
      { pin: 4, label: 'IN4', dir: 'IN' },
      { pin: 5, label: 'IN5', dir: 'IN' },
      { pin: 6, label: 'IN6', dir: 'IN' },
      { pin: 7, label: 'IN7', dir: 'IN' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'COM', dir: 'VCC' },
      { pin: 10, label: 'O7', dir: 'OUT' },
      { pin: 11, label: 'O6', dir: 'OUT' },
      { pin: 12, label: 'O5', dir: 'OUT' },
      { pin: 13, label: 'O4', dir: 'OUT' },
      { pin: 14, label: 'O3', dir: 'OUT' },
      { pin: 15, label: 'O2', dir: 'OUT' },
      { pin: 16, label: 'O1', dir: 'OUT' },
    ],
  },
  L293D: {
    id: 'L293D',
    name: 'L293D Quad H-Bridge Driver',
    nameAr: 'مشغل محركات جسر H رباعي L293D',
    pins: 16,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'EN12', dir: 'IN' },
      { pin: 2, label: '1A', dir: 'IN' },
      { pin: 3, label: '1Y', dir: 'OUT' },
      { pin: 4, label: 'GND', dir: 'GND' },
      { pin: 5, label: 'GND', dir: 'GND' },
      { pin: 6, label: '2Y', dir: 'OUT' },
      { pin: 7, label: '2A', dir: 'IN' },
      { pin: 8, label: 'VCC2', dir: 'IN' },
      { pin: 9, label: 'EN34', dir: 'IN' },
      { pin: 10, label: '3A', dir: 'IN' },
      { pin: 11, label: '3Y', dir: 'OUT' },
      { pin: 12, label: 'GND', dir: 'GND' },
      { pin: 13, label: 'GND', dir: 'GND' },
      { pin: 14, label: '4Y', dir: 'OUT' },
      { pin: 15, label: '4A', dir: 'IN' },
      { pin: 16, label: 'VCC1', dir: 'VCC' },
    ],
  },
  TB6612FNG: {
    id: 'TB6612FNG',
    name: 'TB6612FNG Dual Motor Driver',
    nameAr: 'مشغل محركات مزدوج TB6612FNG',
    pins: 16,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'VM', dir: 'IN' },
      { pin: 2, label: 'VCC', dir: 'VCC' },
      { pin: 3, label: 'GND', dir: 'GND' },
      { pin: 4, label: 'AO1', dir: 'OUT' },
      { pin: 5, label: 'AO2', dir: 'OUT' },
      { pin: 6, label: 'BO2', dir: 'OUT' },
      { pin: 7, label: 'BO1', dir: 'OUT' },
      { pin: 8, label: 'GND', dir: 'GND' },
      { pin: 9, label: 'PWMA', dir: 'IN' },
      { pin: 10, label: 'AIN2', dir: 'IN' },
      { pin: 11, label: 'AIN1', dir: 'IN' },
      { pin: 12, label: 'STBY', dir: 'IN' },
      { pin: 13, label: 'BIN1', dir: 'IN' },
      { pin: 14, label: 'BIN2', dir: 'IN' },
      { pin: 15, label: 'PWMB', dir: 'IN' },
      { pin: 16, label: 'GND', dir: 'GND' },
    ],
  },
  PC817: {
    id: 'PC817',
    name: 'PC817 / 4N25 Optocoupler',
    nameAr: 'عازل ضوئي PC817',
    pins: 4,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'A+', dir: 'IN' },
      { pin: 2, label: 'K-', dir: 'IN' },
      { pin: 3, label: 'EMIT', dir: 'OUT' },
      { pin: 4, label: 'COLL', dir: 'IN' },
    ],
  },
  DB107: {
    id: 'DB107',
    name: 'DB107 DIP-4 Bridge Rectifier',
    nameAr: 'قنطرة توحيد DB107',
    pins: 4,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'AC1', dir: 'IN' },
      { pin: 2, label: '+DC', dir: 'OUT' },
      { pin: 3, label: 'AC2', dir: 'IN' },
      { pin: 4, label: '-DC', dir: 'GND' },
    ],
  },
  MAX232: {
    id: 'MAX232',
    name: 'MAX232 RS-232 Transceiver',
    nameAr: 'محول تسلسلي RS-232 MAX232',
    pins: 16,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'C1+', dir: 'NC' },
      { pin: 2, label: 'V+', dir: 'OUT' },
      { pin: 3, label: 'C1-', dir: 'NC' },
      { pin: 4, label: 'C2+', dir: 'NC' },
      { pin: 5, label: 'C2-', dir: 'NC' },
      { pin: 6, label: 'V-', dir: 'OUT' },
      { pin: 7, label: 'T2O', dir: 'OUT' },
      { pin: 8, label: 'R2I', dir: 'IN' },
      { pin: 9, label: 'R2O', dir: 'OUT' },
      { pin: 10, label: 'T2I', dir: 'IN' },
      { pin: 11, label: 'T1I', dir: 'IN' },
      { pin: 12, label: 'R1O', dir: 'OUT' },
      { pin: 13, label: 'R1I', dir: 'IN' },
      { pin: 14, label: 'T1O', dir: 'OUT' },
      { pin: 15, label: 'GND', dir: 'GND' },
      { pin: 16, label: 'VCC', dir: 'VCC' },
    ],
  },
  PCF8574: {
    id: 'PCF8574',
    name: 'PCF8574 I2C 8-Bit I/O Expander',
    nameAr: 'موسع منافذ I2C PCF8574',
    pins: 16,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'A0', dir: 'IN' },
      { pin: 2, label: 'A1', dir: 'IN' },
      { pin: 3, label: 'A2', dir: 'IN' },
      { pin: 4, label: 'P0', dir: 'OUT' },
      { pin: 5, label: 'P1', dir: 'OUT' },
      { pin: 6, label: 'P2', dir: 'OUT' },
      { pin: 7, label: 'P3', dir: 'OUT' },
      { pin: 8, label: 'VSS', dir: 'GND' },
      { pin: 9, label: 'P4', dir: 'OUT' },
      { pin: 10, label: 'P5', dir: 'OUT' },
      { pin: 11, label: 'P6', dir: 'OUT' },
      { pin: 12, label: 'P7', dir: 'OUT' },
      { pin: 13, label: 'INT', dir: 'OUT' },
      { pin: 14, label: 'SCL', dir: 'IN' },
      { pin: 15, label: 'SDA', dir: 'IN' },
      { pin: 16, label: 'VDD', dir: 'VCC' },
    ],
  },
  ATtiny85: {
    id: 'ATtiny85',
    name: 'ATtiny85 8-Bit AVR MCU',
    nameAr: 'متحكم دقيق ATtiny85',
    pins: 8,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'RST', dir: 'IN' },
      { pin: 2, label: 'PB3', dir: 'IN' },
      { pin: 3, label: 'PB4', dir: 'IN' },
      { pin: 4, label: 'GND', dir: 'GND' },
      { pin: 5, label: 'PB0', dir: 'OUT' },
      { pin: 6, label: 'PB1', dir: 'OUT' },
      { pin: 7, label: 'PB2', dir: 'OUT' },
      { pin: 8, label: 'VCC', dir: 'VCC' },
    ],
  },
  '7SEG-DIP': {
    id: '7SEG-DIP',
    name: '7-Segment DIP LED Display',
    nameAr: 'شاشة 7 قطع DIP على البوردة',
    pins: 10,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'e', dir: 'IN' },
      { pin: 2, label: 'd', dir: 'IN' },
      { pin: 3, label: 'COM', dir: 'GND' },
      { pin: 4, label: 'c', dir: 'IN' },
      { pin: 5, label: 'dp', dir: 'IN' },
      { pin: 6, label: 'b', dir: 'IN' },
      { pin: 7, label: 'a', dir: 'IN' },
      { pin: 8, label: 'COM', dir: 'GND' },
      { pin: 9, label: 'f', dir: 'IN' },
      { pin: 10, label: 'g', dir: 'IN' },
    ],
  },
  '10SEG-BAR': {
    id: '10SEG-BAR',
    name: '10-Segment LED Bar Graph',
    nameAr: 'شريط إضاءة LED 10 مستويات',
    pins: 20,
    category: 'driver',
    pinout: [
      { pin: 1, label: 'A1', dir: 'IN' },
      { pin: 2, label: 'A2', dir: 'IN' },
      { pin: 3, label: 'A3', dir: 'IN' },
      { pin: 4, label: 'A4', dir: 'IN' },
      { pin: 5, label: 'A5', dir: 'IN' },
      { pin: 6, label: 'A6', dir: 'IN' },
      { pin: 7, label: 'A7', dir: 'IN' },
      { pin: 8, label: 'A8', dir: 'IN' },
      { pin: 9, label: 'A9', dir: 'IN' },
      { pin: 10, label: 'A10', dir: 'IN' },
      { pin: 11, label: 'K10', dir: 'GND' },
      { pin: 12, label: 'K9', dir: 'GND' },
      { pin: 13, label: 'K8', dir: 'GND' },
      { pin: 14, label: 'K7', dir: 'GND' },
      { pin: 15, label: 'K6', dir: 'GND' },
      { pin: 16, label: 'K5', dir: 'GND' },
      { pin: 17, label: 'K4', dir: 'GND' },
      { pin: 18, label: 'K3', dir: 'GND' },
      { pin: 19, label: 'K2', dir: 'GND' },
      { pin: 20, label: 'K1', dir: 'GND' },
    ],
  },
};

export function getIcPinHole(ic: KlPlacedIc, pinNumber: number): string {
  const cat = KL_IC_CATALOG[ic.model];
  const half = cat.pins / 2;
  if (pinNumber <= half) {
    // Bottom side left-to-right: pin 1..half at F{startCol .. startCol+half-1}
    return `BB:F${ic.startCol + (pinNumber - 1)}`;
  }
  // Top side right-to-left: pin half+1..pins at E{startCol+half-1 .. startCol}
  const offsetFromRight = pinNumber - (half + 1);
  return `BB:E${ic.startCol + (half - 1 - offsetFromRight)}`;
}

/**
 * Compute electrical connectivity strip key for any breadboard hole or trainer socket.
 */
export function getKlStripKey(nodeId: string): string {
  if (nodeId.startsWith('SK:')) return nodeId;
  if (!nodeId.startsWith('BB:')) return nodeId;
  const part = nodeId.slice(3);

  // Power rails: TP+1..30, TP-1..30, BP+1..30, BP-1..30 (5-hole segments)
  const railMatch = /^(TP|BP)([+-])(\d+)$/.exec(part);
  if (railMatch) {
    const [, side, sign, numStr] = railMatch;
    const idx = Math.max(0, Number(numStr) - 1);
    const group = Math.floor(idx / 5);
    return `RAIL:${side}${sign}:G${group}`;
  }

  // Terminal holes A..J + col 1..36
  const holeMatch = /^([A-J])(\d+)$/.exec(part);
  if (holeMatch) {
    const [, row, col] = holeMatch;
    const bank = row <= 'E' ? 'TOP' : 'BOT';
    return `STRIP:${bank}:${col}`;
  }

  return nodeId;
}

class UnionFind {
  private parent = new Map<string, string>();
  find(x: string): string {
    let cur = x;
    while (this.parent.has(cur) && this.parent.get(cur) !== cur) {
      cur = this.parent.get(cur)!;
    }
    let p = x;
    while (p !== cur) {
      const next = this.parent.get(p) ?? p;
      this.parent.set(p, cur);
      p = next;
    }
    return cur;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

export function getDefaultControls(): KlControlsState {
  return {
    sw: [false, false, false, false],
    dip1: [true, true, true, false, false, false, false, false],
    dip2: [false, false, false, false, false, false, false, false],
    thumbTens: 3,
    thumbOnes: 8,
    swaPressed: false,
    swbPressed: false,
    clockRangeHz: 10,
    clockFreqMul: 0.5,
    adjustVoltage: 5.0,
    probeFamily: 'TTL',
    probeMode: 'PULSE',
    speakerEnabled: true,
  };
}

export interface KlPresetDef {
  id: string;
  name: string;
  nameAr: string;
  subtitle: string;
  subtitleAr: string;
  state: KlCircuitState;
}

export const KL_PRESETS: KlPresetDef[] = [
  {
    id: 'half_adder_lab',
    name: 'Half-Adder Logic Lab (74LS00 + 74LS08 + 74LS86)',
    nameAr: 'معمل الجامع النصفي (74LS00 + 74LS08 + 74LS86)',
    subtitle: 'SW0 & SW1 drive XOR (Sum → L4) & AND (Carry → L3), NAND indicator → L2 & Logic Probe',
    subtitleAr: 'المفتاحان SW0 وSW1 يشغلان XOR (الجمع ← L4) وAND (الحمل ← L3) وNAND على L2 ومسبار المنطق',
    state: {
      controls: {
        ...getDefaultControls(),
        sw: [true, true, false, false],
      },
      ics: [
        { id: 'U1', model: '74LS00', startCol: 4 },
        { id: 'U2', model: '74LS08', startCol: 15 },
        { id: 'U3', model: '74LS86', startCol: 26 },
      ],
      wires: [
        // Bridge top +5V rail segments and bottom GND rail segments
        { id: 'w_r1', from: 'BB:TP+5', to: 'BB:TP+6', color: '#DC2626' },
        { id: 'w_r2', from: 'BB:TP+10', to: 'BB:TP+11', color: '#DC2626' },
        { id: 'w_r3', from: 'BB:TP+15', to: 'BB:TP+16', color: '#DC2626' },
        { id: 'w_r4', from: 'BB:TP+20', to: 'BB:TP+21', color: '#DC2626' },
        { id: 'w_r5', from: 'BB:TP+25', to: 'BB:TP+26', color: '#DC2626' },
        { id: 'w_g1', from: 'BB:BP-5', to: 'BB:BP-6', color: '#1E293B' },
        { id: 'w_g2', from: 'BB:BP-10', to: 'BB:BP-11', color: '#1E293B' },
        { id: 'w_g3', from: 'BB:BP-15', to: 'BB:BP-16', color: '#1E293B' },
        { id: 'w_g4', from: 'BB:BP-20', to: 'BB:BP-21', color: '#1E293B' },
        { id: 'w_g5', from: 'BB:BP-25', to: 'BB:BP-26', color: '#1E293B' },
        // Trainer +5V & GND to rails
        { id: 'w_p5', from: 'SK:PWR_P5V', to: 'BB:TP+29', color: '#DC2626' },
        { id: 'w_pgnd', from: 'SK:PWR_GND', to: 'BB:BP-1', color: '#1E293B' },
        // IC VCC (Pin 14 = E{startCol}) and GND (Pin 7 = F{startCol+6})
        { id: 'w_u1v', from: 'BB:A4', to: 'BB:TP+3', color: '#DC2626' },
        { id: 'w_u1g', from: 'BB:J10', to: 'BB:BP-8', color: '#1E293B' },
        { id: 'w_u2v', from: 'BB:A15', to: 'BB:TP+12', color: '#DC2626' },
        { id: 'w_u2g', from: 'BB:J21', to: 'BB:BP-17', color: '#1E293B' },
        { id: 'w_u3v', from: 'BB:A26', to: 'BB:TP+22', color: '#DC2626' },
        { id: 'w_u3g', from: 'BB:J32', to: 'BB:BP-27', color: '#1E293B' },
        // Inputs SW0 -> 1A (U1, U2, U3)
        { id: 'w_sw0', from: 'SK:SW0_TTL', to: 'BB:I4', color: '#2563EB' },
        { id: 'w_sw0_u2', from: 'BB:H4', to: 'BB:H15', color: '#2563EB' },
        { id: 'w_sw0_u3', from: 'BB:G15', to: 'BB:G26', color: '#2563EB' },
        // Inputs SW1 -> 1B (U1, U2, U3)
        { id: 'w_sw1', from: 'SK:SW1_TTL', to: 'BB:I5', color: '#EA580C' },
        { id: 'w_sw1_u2', from: 'BB:H5', to: 'BB:H16', color: '#EA580C' },
        { id: 'w_sw1_u3', from: 'BB:G16', to: 'BB:G27', color: '#EA580C' },
        // Outputs -> Logic Indicators L2 (NAND), L3 (AND Carry), L4 (XOR Sum) & Logic Probe
        { id: 'w_l2', from: 'BB:I6', to: 'SK:L2', color: '#16A34A' },
        { id: 'w_l3', from: 'BB:I17', to: 'SK:L3', color: '#16A34A' },
        { id: 'w_l4', from: 'BB:I28', to: 'SK:L4', color: '#9333EA' },
        { id: 'w_prb', from: 'BB:H28', to: 'SK:PROBE_IN', color: '#9333EA' },
      ],
    },
  },
  {
    id: 'bcd_counter_7seg',
    name: 'BCD Decade Counter 0–9 + 7-Seg (74LS90)',
    nameAr: 'عداد عشري 0–9 مع الشاشة (74LS90)',
    subtitle: '1Hz clock pulses 74LS90; binary count lights L3..L0 and drives Digital Display DIG0',
    subtitleAr: 'نبضة 1Hz تغذي العداد 74LS90 لتشغيل L3..L0 وشاشة DIG0 الرقمية',
    state: {
      controls: getDefaultControls(),
      ics: [{ id: 'U1', model: '74LS90', startCol: 10 }],
      wires: [
        // Power & GND for 74LS90 (Pin 5=VCC=F14, Pin 10=GND=E14)
        { id: 'w_c1', from: 'SK:PWR_P5V', to: 'BB:TP+12', color: '#DC2626' },
        { id: 'w_c2', from: 'BB:TP+13', to: 'BB:J14', color: '#DC2626' },
        { id: 'w_c3', from: 'SK:PWR_GND', to: 'BB:BP-12', color: '#1E293B' },
        { id: 'w_c4', from: 'BB:BP-13', to: 'BB:A14', color: '#1E293B' },
        // Ground Reset pins R01(F11), R02(F12), R91(F15), R92(F16)
        { id: 'w_r01', from: 'BB:I11', to: 'BB:BP-11', color: '#1E293B' },
        { id: 'w_r02', from: 'BB:I12', to: 'BB:BP-14', color: '#1E293B' },
        { id: 'w_r91', from: 'BB:I15', to: 'BB:BP-15', color: '#1E293B' },
        { id: 'w_r92', from: 'BB:I16', to: 'BB:BP-15', color: '#1E293B' },
        // Cascade QA (Pin 12 = E12) -> CKB (Pin 1 = F10)
        { id: 'w_cas', from: 'BB:D12', to: 'BB:G10', color: '#F59E0B' },
        // 1Hz Standard Clock -> CKA (Pin 14 = E10)
        { id: 'w_clk', from: 'SK:STD_1HZ_TTL', to: 'BB:B10', color: '#0284C7' },
        // QA, QB, QC, QD -> L0..L3 & DIG0
        { id: 'w_qa', from: 'BB:C12', to: 'SK:L0', color: '#16A34A' },
        { id: 'w_qb', from: 'BB:C15', to: 'SK:L1', color: '#16A34A' },
        { id: 'w_qc', from: 'BB:C16', to: 'SK:L2', color: '#16A34A' },
        { id: 'w_qd', from: 'BB:C13', to: 'SK:L3', color: '#16A34A' },
        { id: 'w_da', from: 'BB:A12', to: 'SK:DIG0_A', color: '#9333EA' },
        { id: 'w_db', from: 'BB:A15', to: 'SK:DIG0_B', color: '#9333EA' },
        { id: 'w_dc', from: 'BB:A16', to: 'SK:DIG0_C', color: '#9333EA' },
        { id: 'w_dd', from: 'BB:A13', to: 'SK:DIG0_D', color: '#9333EA' },
        { id: 'w_pr', from: 'BB:D10', to: 'SK:PROBE_IN', color: '#EA580C' },
      ],
    },
  },
  {
    id: 'ne555_74ls48_7seg',
    name: 'NE555 Timer → 74LS90 → 74LS48 → 7-Seg DIP',
    nameAr: 'مؤقت NE555 + عداد 74LS90 + 74LS48 + شاشة DIP',
    subtitle: 'NE555 generates pulses into 74LS90 BCD counter, decoded by 74LS48 onto on-board 7-Seg DIP',
    subtitleAr: 'المؤقت NE555 يغذي العداد 74LS90 ومفكك 74LS48 لتشغيل شاشة 7-Seg مباشرة على البوردة',
    state: {
      controls: getDefaultControls(),
      ics: [
        { id: 'U1', model: 'NE555', startCol: 3 },
        { id: 'U2', model: '74LS90', startCol: 10 },
        { id: 'U3', model: '74LS48', startCol: 19 },
        { id: 'U4', model: '7SEG-DIP', startCol: 29 },
      ],
      wires: [
        // Bridge +5V and GND rails
        { id: 'w5_r1', from: 'BB:TP+5', to: 'BB:TP+6', color: '#DC2626' },
        { id: 'w5_r2', from: 'BB:TP+10', to: 'BB:TP+11', color: '#DC2626' },
        { id: 'w5_r3', from: 'BB:TP+15', to: 'BB:TP+16', color: '#DC2626' },
        { id: 'w5_r4', from: 'BB:TP+20', to: 'BB:TP+21', color: '#DC2626' },
        { id: 'w5_g1', from: 'BB:BP-5', to: 'BB:BP-6', color: '#1E293B' },
        { id: 'w5_g2', from: 'BB:BP-10', to: 'BB:BP-11', color: '#1E293B' },
        { id: 'w5_g3', from: 'BB:BP-15', to: 'BB:BP-16', color: '#1E293B' },
        { id: 'w5_g4', from: 'BB:BP-20', to: 'BB:BP-21', color: '#1E293B' },
        { id: 'w5_g5', from: 'BB:BP-25', to: 'BB:BP-26', color: '#1E293B' },
        { id: 'w5_p5', from: 'SK:PWR_P5V', to: 'BB:TP+1', color: '#DC2626' },
        { id: 'w5_pg', from: 'SK:PWR_GND', to: 'BB:BP-1', color: '#1E293B' },
        // U1 NE555: Pin1 GND = F3, Pin8 VCC = E3, Pin4 RST = F6 -> +5V
        { id: 'w5_u1g', from: 'BB:J3', to: 'BB:BP-2', color: '#1E293B' },
        { id: 'w5_u1v', from: 'BB:A3', to: 'BB:TP+2', color: '#DC2626' },
        { id: 'w5_u1r', from: 'BB:I6', to: 'BB:TP+4', color: '#DC2626' },
        // U1 OUT (Pin 3 = F5) -> U2 CKA (Pin 14 = E10) & L0 & Probe
        { id: 'w5_clk', from: 'BB:H5', to: 'BB:B10', color: '#0284C7' },
        { id: 'w5_l0', from: 'BB:G5', to: 'SK:L0', color: '#16A34A' },
        { id: 'w5_prb', from: 'BB:I5', to: 'SK:PROBE_IN', color: '#EA580C' },
        // U2 74LS90: Pin5 VCC = F14, Pin10 GND = E14, R0/R9 -> GND, QA(E12)->CKB(F10)
        { id: 'w5_u2v', from: 'BB:J14', to: 'BB:TP+12', color: '#DC2626' },
        { id: 'w5_u2g', from: 'BB:A14', to: 'BB:BP-12', color: '#1E293B' },
        { id: 'w5_cas', from: 'BB:D12', to: 'BB:G10', color: '#F59E0B' },
        { id: 'w5_r01', from: 'BB:I11', to: 'BB:BP-9', color: '#1E293B' },
        { id: 'w5_r02', from: 'BB:I12', to: 'BB:BP-10', color: '#1E293B' },
        { id: 'w5_r91', from: 'BB:I15', to: 'BB:BP-13', color: '#1E293B' },
        { id: 'w5_r92', from: 'BB:I16', to: 'BB:BP-14', color: '#1E293B' },
        // U2 BCD QA(E12),QB(E15),QC(E16),QD(E13) -> U3 74LS48 A(F25),B(F19),C(F20),D(F24)
        { id: 'w5_u3v', from: 'BB:A19', to: 'BB:TP+16', color: '#DC2626' },
        { id: 'w5_u3g', from: 'BB:J26', to: 'BB:BP-22', color: '#1E293B' },
        { id: 'w5_ba', from: 'BB:C12', to: 'BB:H25', color: '#2563EB' },
        { id: 'w5_bb', from: 'BB:C15', to: 'BB:H19', color: '#2563EB' },
        { id: 'w5_bc', from: 'BB:C16', to: 'BB:H20', color: '#2563EB' },
        { id: 'w5_bd', from: 'BB:C13', to: 'BB:H24', color: '#2563EB' },
        // U3 74LS48 outputs a(E22),b(E23),c(E24),d(E25),e(E26),f(E20),g(E21) -> U4 7SEG-DIP (cols 29..33)
        // U4 pins: 1:e(F29), 2:d(F30), 3:COM(F31), 4:c(F32), 5:dp(F33), 6:b(E33), 7:a(E32), 8:COM(E31), 9:f(E30), 10:g(E29)
        { id: 'w5_com', from: 'BB:J31', to: 'BB:BP-25', color: '#1E293B' },
        { id: 'w5_sa', from: 'BB:B22', to: 'BB:B32', color: '#16A34A' },
        { id: 'w5_sb', from: 'BB:C23', to: 'BB:C33', color: '#16A34A' },
        { id: 'w5_sc', from: 'BB:D24', to: 'BB:G32', color: '#16A34A' },
        { id: 'w5_sd', from: 'BB:D25', to: 'BB:G30', color: '#16A34A' },
        { id: 'w5_se', from: 'BB:D26', to: 'BB:G29', color: '#16A34A' },
        { id: 'w5_sf', from: 'BB:A20', to: 'BB:A30', color: '#16A34A' },
        { id: 'w5_sg', from: 'BB:B21', to: 'BB:B29', color: '#16A34A' },
      ],
    },
  },
  {
    id: 'shift_595_bargraph',
    name: '74HC595 Shift Register + 10-Seg Bar Graph',
    nameAr: 'مسجل الإزاحة 74HC595 مع شريط LED 10 مستويات',
    subtitle: 'Toggle SW0 (Data) & press SWA (Shift/Latch Clock) to shift bits onto 10-Bar LED & L7..L0',
    subtitleAr: 'بدّل SW0 (البيانات) واضغط SWA (نبضة الإزاحة) لعرض البتات على شريط الإضاءة وL7..L0',
    state: {
      controls: {
        ...getDefaultControls(),
        sw: [true, false, false, false],
      },
      ics: [
        { id: 'U1', model: '74HC595', startCol: 6 },
        { id: 'U2', model: '10SEG-BAR', startCol: 18 },
      ],
      wires: [
        { id: 'w595_r1', from: 'BB:TP+5', to: 'BB:TP+6', color: '#DC2626' },
        { id: 'w595_g1', from: 'BB:BP-10', to: 'BB:BP-11', color: '#1E293B' },
        { id: 'w595_g2', from: 'BB:BP-15', to: 'BB:BP-16', color: '#1E293B' },
        { id: 'w595_g3', from: 'BB:BP-20', to: 'BB:BP-21', color: '#1E293B' },
        { id: 'w595_p5', from: 'SK:PWR_P5V', to: 'BB:TP+5', color: '#DC2626' },
        { id: 'w595_pg', from: 'SK:PWR_GND', to: 'BB:BP-10', color: '#1E293B' },
        // U1 74HC595 (col 6..13): VCC=E6, GND=F13, SRCLR(E12)->VCC, OE(E9)->GND
        { id: 'w595_v', from: 'BB:A6', to: 'BB:TP+6', color: '#DC2626' },
        { id: 'w595_g', from: 'BB:J13', to: 'BB:BP-11', color: '#1E293B' },
        { id: 'w595_clr', from: 'BB:B12', to: 'BB:TP+9', color: '#DC2626' },
        { id: 'w595_oe', from: 'BB:B9', to: 'BB:BP-11', color: '#1E293B' },
        // SER(E8) <- SW0, SRCLK(E11) & RCLK(E10) <- 1Hz Clock (or SWA)
        { id: 'w595_ser', from: 'SK:SW0_TTL', to: 'BB:C8', color: '#2563EB' },
        { id: 'w595_clk1', from: 'SK:STD_1HZ_TTL', to: 'BB:C11', color: '#0284C7' },
        { id: 'w595_clk2', from: 'BB:D11', to: 'BB:D10', color: '#0284C7' },
        // QA..QH -> U2 10SEG-BAR Anodes A1..A8 (F18..F25) + Cathodes K1..K8 (E18..E25) -> GND
        { id: 'w595_qa', from: 'BB:C7', to: 'BB:I18', color: '#16A34A' },
        { id: 'w595_qb', from: 'BB:I6', to: 'BB:I19', color: '#16A34A' },
        { id: 'w595_qc', from: 'BB:I7', to: 'BB:I20', color: '#16A34A' },
        { id: 'w595_qd', from: 'BB:I8', to: 'BB:I21', color: '#16A34A' },
        { id: 'w595_qe', from: 'BB:I9', to: 'BB:I22', color: '#16A34A' },
        { id: 'w595_qf', from: 'BB:I10', to: 'BB:I23', color: '#16A34A' },
        { id: 'w595_qg', from: 'BB:I11', to: 'BB:I24', color: '#16A34A' },
        { id: 'w595_qh', from: 'BB:I12', to: 'BB:I25', color: '#16A34A' },
        // Wire K1..K8 to GND
        { id: 'w595_k1', from: 'BB:A18', to: 'BB:BP-15', color: '#1E293B' },
        { id: 'w595_k2', from: 'BB:A19', to: 'BB:BP-16', color: '#1E293B' },
        { id: 'w595_k3', from: 'BB:A20', to: 'BB:BP-17', color: '#1E293B' },
        { id: 'w595_k4', from: 'BB:A21', to: 'BB:BP-18', color: '#1E293B' },
        { id: 'w595_k5', from: 'BB:A22', to: 'BB:BP-19', color: '#1E293B' },
        { id: 'w595_k6', from: 'BB:A23', to: 'BB:BP-20', color: '#1E293B' },
        { id: 'w595_k7', from: 'BB:A24', to: 'BB:BP-21', color: '#1E293B' },
        { id: 'w595_k8', from: 'BB:A25', to: 'BB:BP-22', color: '#1E293B' },
        // Mirror QA..QD on L0..L3
        { id: 'w595_l0', from: 'BB:G18', to: 'SK:L0', color: '#9333EA' },
        { id: 'w595_l1', from: 'BB:G19', to: 'SK:L1', color: '#9333EA' },
        { id: 'w595_l2', from: 'BB:G20', to: 'SK:L2', color: '#9333EA' },
        { id: 'w595_l3', from: 'BB:G21', to: 'SK:L3', color: '#9333EA' },
      ],
    },
  },
  {
    id: 'd_flipflop_pulser',
    name: 'D Flip-Flop Memory + Pulser SWA (74LS74)',
    nameAr: 'ذاكرة قلاب D مع النابض SWA (74LS74)',
    subtitle: 'Set D via SW0, press Pulser SWA to latch state onto Q (L1) & Q̄ (L0)',
    subtitleAr: 'اضبط D من SW0 واضغط نابض SWA لتخزين البت على Q (L1) وQ̄ (L0)',
    state: {
      controls: {
        ...getDefaultControls(),
        sw: [true, true, true, false],
      },
      ics: [{ id: 'U1', model: '74LS74', startCol: 14 }],
      wires: [
        { id: 'w_v', from: 'SK:PWR_P5V', to: 'BB:TP+14', color: '#DC2626' },
        { id: 'w_g', from: 'SK:PWR_GND', to: 'BB:BP-20', color: '#1E293B' },
        { id: 'w_icv', from: 'BB:A14', to: 'BB:TP+13', color: '#DC2626' },
        { id: 'w_icg', from: 'BB:J20', to: 'BB:BP-19', color: '#1E293B' },
        // Tie 1CLR (Pin1=F14) and 1PRE (Pin4=F17) HIGH (+5V)
        { id: 'w_clr', from: 'BB:H14', to: 'BB:TP+14', color: '#DC2626' },
        { id: 'w_pre', from: 'BB:H17', to: 'BB:TP+15', color: '#DC2626' },
        // 1D (Pin2=F15) <- SW0
        { id: 'w_d', from: 'SK:SW0_TTL', to: 'BB:I15', color: '#2563EB' },
        // 1CLK (Pin3=F16) <- SWA Pulser
        { id: 'w_clk', from: 'SK:SWA_TTL_P', to: 'BB:I16', color: '#EA580C' },
        // 1Q (Pin5=F18) -> L1, 1Qbar (Pin6=F19) -> L0
        { id: 'w_q', from: 'BB:I18', to: 'SK:L1', color: '#16A34A' },
        { id: 'w_qn', from: 'BB:I19', to: 'SK:L0', color: '#9333EA' },
        { id: 'w_pr', from: 'BB:H16', to: 'SK:PROBE_IN', color: '#EA580C' },
      ],
    },
  },
  {
    id: 'thumbwheel_display',
    name: 'Thumbwheel BCD → Dual 7-Segment & Binary LEDs',
    nameAr: 'المفاتيح الدوارة BCD إلى الشاشة والدايودات',
    subtitle: 'Rotate x10 / x1 Thumbwheels to drive DIG1/DIG0 directly + monitor 8-bit BCD on L7..L0',
    subtitleAr: 'حرّك عجلات x10 و x1 لتشغيل الشاشات DIG1/DIG0 ومراقبة البتات على L7..L0',
    state: {
      controls: getDefaultControls(),
      ics: [],
      wires: [
        // x1 -> DIG0 & L0..L3
        { id: 'w_t1_1', from: 'SK:TW1_1', to: 'SK:DIG0_A', color: '#16A34A' },
        { id: 'w_t1_2', from: 'SK:TW1_2', to: 'SK:DIG0_B', color: '#16A34A' },
        { id: 'w_t1_4', from: 'SK:TW1_4', to: 'SK:DIG0_C', color: '#16A34A' },
        { id: 'w_t1_8', from: 'SK:TW1_8', to: 'SK:DIG0_D', color: '#16A34A' },
        { id: 'w_l0', from: 'SK:DIG0_A', to: 'SK:L0', color: '#2563EB' },
        { id: 'w_l1', from: 'SK:DIG0_B', to: 'SK:L1', color: '#2563EB' },
        { id: 'w_l2', from: 'SK:DIG0_C', to: 'SK:L2', color: '#2563EB' },
        { id: 'w_l3', from: 'SK:DIG0_D', to: 'SK:L3', color: '#2563EB' },
        // x10 -> DIG1 & L4..L7
        { id: 'w_t10_1', from: 'SK:TW10_1', to: 'SK:DIG1_A', color: '#EA580C' },
        { id: 'w_t10_2', from: 'SK:TW10_2', to: 'SK:DIG1_B', color: '#EA580C' },
        { id: 'w_t10_4', from: 'SK:TW10_4', to: 'SK:DIG1_C', color: '#EA580C' },
        { id: 'w_t10_8', from: 'SK:TW10_8', to: 'SK:DIG1_D', color: '#EA580C' },
        { id: 'w_l4', from: 'SK:DIG1_A', to: 'SK:L4', color: '#9333EA' },
        { id: 'w_l5', from: 'SK:DIG1_B', to: 'SK:L5', color: '#9333EA' },
        { id: 'w_l6', from: 'SK:DIG1_C', to: 'SK:L6', color: '#9333EA' },
        { id: 'w_l7', from: 'SK:DIG1_D', to: 'SK:L7', color: '#9333EA' },
      ],
    },
  },
  {
    id: 'cd4017_chaser',
    name: '10-LED Sequencer + Clock Speaker (CD4017)',
    nameAr: 'متسلسل 10 أضواء + سماعة النبض (CD4017)',
    subtitle: 'Clock Generator drives CD4017 ring counter across L0..L7 and pulses Speaker',
    subtitleAr: 'مولد النبضات يقود العداد CD4017 عبر L0..L7 مع صوت السماعة',
    state: {
      controls: {
        ...getDefaultControls(),
        clockRangeHz: 10,
        clockFreqMul: 0.3,
      },
      ics: [{ id: 'U1', model: 'CD4017', startCol: 14 }],
      wires: [
        { id: 'w_v', from: 'SK:PWR_P5V', to: 'BB:TP+14', color: '#DC2626' },
        { id: 'w_g', from: 'SK:PWR_GND', to: 'BB:BP-22', color: '#1E293B' },
        // Pin16 VCC = E14, Pin8 GND = F21
        { id: 'w_icv', from: 'BB:A14', to: 'BB:TP+13', color: '#DC2626' },
        { id: 'w_icg', from: 'BB:J21', to: 'BB:BP-21', color: '#1E293B' },
        // Tie EN (Pin13=E17) & RST (Pin15=E15) LOW
        { id: 'w_en', from: 'BB:B17', to: 'BB:BP-17', color: '#1E293B' },
        { id: 'w_rst', from: 'BB:B15', to: 'BB:BP-15', color: '#1E293B' },
        { id: 'w_glink', from: 'BB:BP-17', to: 'BB:BP-21', color: '#1E293B' },
        { id: 'w_glink2', from: 'BB:BP-15', to: 'BB:BP-16', color: '#1E293B' },
        // CLK (Pin14=E16) <- Clock Generator TTL
        { id: 'w_clk', from: 'SK:CLK_TTL', to: 'BB:C16', color: '#0284C7' },
        { id: 'w_spk1', from: 'BB:B16', to: 'SK:SPK_POS', color: '#F59E0B' },
        { id: 'w_spk2', from: 'SK:PWR_GND', to: 'SK:SPK_NEG', color: '#1E293B' },
        // Outputs Q0..Q7 -> L0..L7
        { id: 'w_q0', from: 'BB:H16', to: 'SK:L0', color: '#16A34A' },
        { id: 'w_q1', from: 'BB:H15', to: 'SK:L1', color: '#16A34A' },
        { id: 'w_q2', from: 'BB:H17', to: 'SK:L2', color: '#16A34A' },
        { id: 'w_q3', from: 'BB:H20', to: 'SK:L3', color: '#16A34A' },
        { id: 'w_q4', from: 'BB:B19', to: 'SK:L4', color: '#2563EB' },
        { id: 'w_q5', from: 'BB:H14', to: 'SK:L5', color: '#2563EB' },
        { id: 'w_q6', from: 'BB:H18', to: 'SK:L6', color: '#2563EB' },
        { id: 'w_q7', from: 'BB:H19', to: 'SK:L7', color: '#2563EB' },
      ],
    },
  },
  {
    id: 'blank_bench',
    name: 'Blank Trainer Bench',
    nameAr: 'منصة تدريب فارغة',
    subtitle: 'Clean 840-pt breadboard with power rails ready for custom logic circuits',
    subtitleAr: 'بوردة تجارب فارغة جاهزة لبناء دوائرك المنطقية الخاصة',
    state: {
      controls: getDefaultControls(),
      ics: [],
      wires: [],
    },
  },
];

function boolToV(high: boolean, vcc = 5.0): number {
  return high ? vcc : 0;
}

export function evaluateKl31001Step(params: {
  circuit: KlCircuitState;
  simTimeMs: number;
  manualClkHigh: boolean;
  prevIcMemory: Record<string, KlIcRuntimeMem>;
  prevProbeMemLatched: boolean;
  prevProbeHigh?: boolean;
}): KlEvalResult {
  const { circuit, simTimeMs, manualClkHigh, prevIcMemory, prevProbeMemLatched, prevProbeHigh } = params;
  const { controls, ics, wires } = circuit;

  // Build union-find over breadboard strips/rails & wires
  const uf = new UnionFind();
  for (const w of wires) {
    uf.union(getKlStripKey(w.from), getKlStripKey(w.to));
  }

  // Compute source drivers on trainer sockets
  const cmosV = Math.max(3.3, Math.min(15, controls.adjustVoltage));
  const clkHz = Math.max(0.5, controls.clockRangeHz * controls.clockFreqMul);
  const clkPeriodMs = Math.max(20, 1000 / Math.min(clkHz, 50)); // capped visually for observable 2D pulsing
  const clkWaveHigh = ((simTimeMs % clkPeriodMs) < clkPeriodMs * 0.5) || manualClkHigh;
  const std1HzHigh = (simTimeMs % 1000) < 500;
  const std50HzHigh = (simTimeMs % 40) < 20;
  const std1MhzHigh = (simTimeMs % 30) < 15; // fast pulse visual indicator

  const socketDrivers = new Map<string, number>();

  // DC Power Supply sockets (including all 4 common GND jacks under +5V, -5V, +12V, -12V)
  socketDrivers.set('SK:PWR_P5V', 5.0);
  socketDrivers.set('SK:PWR_N5V', -5.0);
  socketDrivers.set('SK:PWR_P12V', 12.0);
  socketDrivers.set('SK:PWR_N12V', -12.0);
  socketDrivers.set('SK:PWR_GND', 0.0);
  socketDrivers.set('SK:PWR_GND_2', 0.0);
  socketDrivers.set('SK:PWR_GND_3', 0.0);
  socketDrivers.set('SK:PWR_GND_4', 0.0);
  socketDrivers.set('SK:ADJ_OUT', controls.adjustVoltage);
  socketDrivers.set('SK:ADJ_GND', 0.0);

  // Standard frequency & clock sockets (both TTL-side and CMOS-side GND jacks)
  socketDrivers.set('SK:STD_GND', 0.0);
  socketDrivers.set('SK:STD_GND_2', 0.0);
  socketDrivers.set('SK:STD_1HZ_TTL', boolToV(std1HzHigh, 5.0));
  socketDrivers.set('SK:STD_1HZ_CMOS', boolToV(std1HzHigh, cmosV));
  socketDrivers.set('SK:STD_50HZ_TTL', boolToV(std50HzHigh, 5.0));
  socketDrivers.set('SK:STD_50HZ_CMOS', boolToV(std50HzHigh, cmosV));
  socketDrivers.set('SK:STD_1MHZ_TTL', boolToV(std1MhzHigh, 5.0));
  socketDrivers.set('SK:STD_1MHZ_CMOS', boolToV(std1MhzHigh, cmosV));

  socketDrivers.set('SK:CLK_GND', 0.0);
  socketDrivers.set('SK:CLK_GND_2', 0.0);
  socketDrivers.set('SK:CLK_TTL', boolToV(clkWaveHigh, 5.0));
  socketDrivers.set('SK:CLK_CMOS', boolToV(clkWaveHigh, cmosV));

  // LIN 6Vrms
  socketDrivers.set('SK:LIN_A', std50HzHigh ? 6.0 : -6.0);
  socketDrivers.set('SK:LIN_B', 0.0);

  // SW0..SW3
  for (let i = 0; i < 4; i++) {
    const on = Boolean(controls.sw[i]);
    socketDrivers.set(`SK:SW${i}_TTL`, boolToV(on, 5.0));
    socketDrivers.set(`SK:SW${i}_CMOS`, boolToV(on, cmosV));
  }

  // Full Dual 8-Bit DIP1 (0..7) & DIP2 (0..7)
  for (let i = 0; i < 8; i++) {
    const d1 = Boolean(controls.dip1[i]);
    socketDrivers.set(`SK:DIP1_${i}`, boolToV(d1, 5.0));
    socketDrivers.set(`SK:DIP1_TTL_${i}`, boolToV(d1, 5.0));
    socketDrivers.set(`SK:DIP1_CMOS_${i}`, boolToV(d1, cmosV));

    const d2 = Boolean(controls.dip2[i]);
    socketDrivers.set(`SK:DIP2_${i}`, boolToV(d2, 5.0));
    socketDrivers.set(`SK:DIP2_TTL_${i}`, boolToV(d2, 5.0));
    socketDrivers.set(`SK:DIP2_CMOS_${i}`, boolToV(d2, cmosV));
  }

  // Pulser SWA & SWB
  socketDrivers.set('SK:SWA_TTL_P', boolToV(controls.swaPressed, 5.0));
  socketDrivers.set('SK:SWA_TTL_N', boolToV(!controls.swaPressed, 5.0));
  socketDrivers.set('SK:SWA_CMOS_P', boolToV(controls.swaPressed, cmosV));
  socketDrivers.set('SK:SWA_CMOS_N', boolToV(!controls.swaPressed, cmosV));

  socketDrivers.set('SK:SWB_TTL_P', boolToV(controls.swbPressed, 5.0));
  socketDrivers.set('SK:SWB_TTL_N', boolToV(!controls.swbPressed, 5.0));
  socketDrivers.set('SK:SWB_CMOS_P', boolToV(controls.swbPressed, cmosV));
  socketDrivers.set('SK:SWB_CMOS_N', boolToV(!controls.swbPressed, cmosV));

  // Thumbwheel BCD outputs (x10 and x1 COMMON jacks default to +5V)
  const twComVoltage = 5.0;
  const tens = Math.max(0, Math.min(9, controls.thumbTens));
  const ones = Math.max(0, Math.min(9, controls.thumbOnes));
  socketDrivers.set('SK:TW_COM', twComVoltage);
  socketDrivers.set('SK:TW1_COM', twComVoltage);
  [1, 2, 4, 8].forEach((weight) => {
    socketDrivers.set(`SK:TW10_${weight}`, (tens & weight) !== 0 ? twComVoltage : 0);
    socketDrivers.set(`SK:TW1_${weight}`, (ones & weight) !== 0 ? twComVoltage : 0);
  });

  // Track IC output drivers across iterative combinational relaxation
  const icDrivers = new Map<string, number>();
  const icPowered: KlEvalResult['icPowered'] = {};
  const nextIcMemory: Record<string, KlIcRuntimeMem> = {};

  const solveRoots = (onlyFinalSequential: boolean): Map<string, { v: number | null; conflict: boolean }> => {
    const rootDrivers = new Map<string, number[]>();
    const pushDriver = (nodeId: string, v: number) => {
      const root = uf.find(getKlStripKey(nodeId));
      const arr = rootDrivers.get(root);
      if (arr) arr.push(v);
      else rootDrivers.set(root, [v]);
    };

    for (const [k, v] of socketDrivers.entries()) pushDriver(k, v);
    if (onlyFinalSequential || icDrivers.size > 0) {
      for (const [k, v] of icDrivers.entries()) pushDriver(k, v);
    }

    const out = new Map<string, { v: number | null; conflict: boolean }>();
    for (const [root, vals] of rootDrivers.entries()) {
      const hasHigh = vals.some((v) => v >= 2.2);
      const hasLow = vals.some((v) => v <= 0.6);
      const conflict = hasHigh && hasLow;
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      out.set(root, { v: avg, conflict });
    }
    return out;
  };

  const readPinVoltage = (
    nodeId: string,
    roots: Map<string, { v: number | null; conflict: boolean }>
  ): number | null => {
    const r = roots.get(uf.find(getKlStripKey(nodeId)));
    return r ? r.v : null;
  };

  const readLogic = (
    nodeId: string,
    roots: Map<string, { v: number | null; conflict: boolean }>,
    defaultHigh = true // TTL floating input acts HIGH
  ): boolean => {
    const v = readPinVoltage(nodeId, roots);
    if (v === null) return defaultHigh;
    return v >= 1.5;
  };

  // Run 3 passes so cascaded combinational gates converge cleanly
  for (let pass = 0; pass < 3; pass++) {
    const roots = solveRoots(false);
    icDrivers.clear();
    const isFinalPass = pass === 2;

    for (const ic of ics) {
      const cat = KL_IC_CATALOG[ic.model];
      const pinHole = (p: number) => getIcPinHole(ic, p);
      const vccPins = cat.pinout.filter((p) => p.dir === 'VCC').map((p) => p.pin);
      const gndPins = cat.pinout.filter((p) => p.dir === 'GND').map((p) => p.pin);

      let vccV: number | null = null;
      let gndV: number | null = null;
      for (const vp of vccPins) {
        const val = readPinVoltage(pinHole(vp), roots);
        if (val !== null) {
          vccV = val;
          break;
        }
      }
      for (const gp of gndPins) {
        const val = readPinVoltage(pinHole(gp), roots);
        if (val !== null) {
          gndV = val;
          break;
        }
      }

      const isSelfPoweredPassiveDip =
        ic.model === 'PC817' ||
        ic.model === 'DB107' ||
        ic.model === '7SEG-DIP' ||
        ic.model === '10SEG-BAR';
      const allowsSplitSupply = ic.model === 'LM741' || ic.model === 'TL072';

      let vccOk = vccV !== null && vccV >= 2.5 && vccV <= 15.5;
      let gndOk = allowsSplitSupply
        ? gndV !== null && gndV <= 0.8 && gndV >= -15.5
        : gndV !== null && Math.abs(gndV) <= 0.8;

      if (ic.model === 'ULN2003A') {
        // ULN2003A only requires GND (pin 8); COM (pin 9) is optional freewheeling diode clamp
        vccOk = gndOk;
        if (vccV === null && gndOk) vccV = 5.0;
      } else if (isSelfPoweredPassiveDip) {
        vccOk = true;
        gndOk = true;
      }

      const powered = vccOk && gndOk;
      icPowered[ic.id] = { vccOk, gndOk, vccV };

      if (!powered) continue;

      const highV =
        cat.category === 'cmos' || cat.category === 'analog' || ic.model === 'L293D' || ic.model === 'TB6612FNG'
          ? Math.max(3.3, vccV ?? 5.0)
          : Math.min(5.0, vccV ?? 5.0);
      const lowV = allowsSplitSupply && gndV !== null ? gndV : 0;

      const inB = (p: number, def = true) => readLogic(pinHole(p), roots, def);
      const inV = (p: number) => readPinVoltage(pinHole(p), roots);
      const setOut = (p: number, high: boolean) => {
        icDrivers.set(getKlStripKey(pinHole(p)), high ? highV : lowV);
      };
      const setOutV = (p: number, v: number) => {
        icDrivers.set(getKlStripKey(pinHole(p)), v);
      };

      const mem = prevIcMemory[ic.id] ?? { ffState: [0, 0], count: 0, shiftBits: 0, latchBits: 0 };

      switch (ic.model) {
        // === 74LS LOGIC GATES ===
        case '74LS00':
          setOut(3, !(inB(1) && inB(2)));
          setOut(6, !(inB(4) && inB(5)));
          setOut(8, !(inB(9) && inB(10)));
          setOut(11, !(inB(12) && inB(13)));
          break;
        case '74LS02':
          setOut(1, !(inB(2) || inB(3)));
          setOut(4, !(inB(5) || inB(6)));
          setOut(10, !(inB(8) || inB(9)));
          setOut(13, !(inB(11) || inB(12)));
          break;
        case '74LS04':
        case 'CD4069':
          setOut(2, !inB(1));
          setOut(4, !inB(3));
          setOut(6, !inB(5));
          setOut(8, !inB(9));
          setOut(10, !inB(11));
          setOut(12, !inB(13));
          break;
        case '74LS08':
          setOut(3, inB(1) && inB(2));
          setOut(6, inB(4) && inB(5));
          setOut(8, inB(9) && inB(10));
          setOut(11, inB(12) && inB(13));
          break;
        case '74LS10':
          setOut(12, !(inB(1) && inB(2) && inB(13)));
          setOut(6, !(inB(3) && inB(4) && inB(5)));
          setOut(8, !(inB(9) && inB(10) && inB(11)));
          break;
        case '74LS20':
          setOut(6, !(inB(1) && inB(2) && inB(4) && inB(5)));
          setOut(8, !(inB(9) && inB(10) && inB(12) && inB(13)));
          break;
        case '74LS27':
          setOut(12, !(inB(1) || inB(2) || inB(13)));
          setOut(6, !(inB(3) || inB(4) || inB(5)));
          setOut(8, !(inB(9) || inB(10) || inB(11)));
          break;
        case '74LS32':
          setOut(3, inB(1) || inB(2));
          setOut(6, inB(4) || inB(5));
          setOut(8, inB(9) || inB(10));
          setOut(11, inB(12) || inB(13));
          break;
        case '74LS86':
          setOut(3, inB(1) !== inB(2));
          setOut(6, inB(4) !== inB(5));
          setOut(8, inB(9) !== inB(10));
          setOut(11, inB(12) !== inB(13));
          break;
        case '74LS266':
          setOut(3, inB(1) === inB(2));
          setOut(4, inB(5) === inB(6));
          setOut(10, inB(8) === inB(9));
          setOut(11, inB(12) === inB(13));
          break;

        // === 4000 SERIES CMOS GATES ===
        case 'CD4001':
          setOut(3, !(inB(1, false) || inB(2, false)));
          setOut(4, !(inB(5, false) || inB(6, false)));
          setOut(10, !(inB(8, false) || inB(9, false)));
          setOut(11, !(inB(12, false) || inB(13, false)));
          break;
        case 'CD4011':
          setOut(3, !(inB(1, false) && inB(2, false)));
          setOut(4, !(inB(5, false) && inB(6, false)));
          setOut(10, !(inB(8, false) && inB(9, false)));
          setOut(11, !(inB(12, false) && inB(13, false)));
          break;
        case 'CD4081':
          setOut(3, inB(1, false) && inB(2, false));
          setOut(4, inB(5, false) && inB(6, false));
          setOut(10, inB(8, false) && inB(9, false));
          setOut(11, inB(12, false) && inB(13, false));
          break;

        // === FLIP-FLOPS & LATCHES ===
        case '74LS74': {
          const ff = [...(mem.ffState ?? [0, 0])] as [number, number];
          const clr1 = inB(1, true);
          const d1 = inB(2, false);
          const clk1 = inB(3, false);
          const pre1 = inB(4, true);

          if (!pre1 && clr1) ff[0] = 1;
          else if (!clr1 && pre1) ff[0] = 0;
          else if (!pre1 && !clr1) ff[0] = 1;
          else if (isFinalPass && mem.prevClkA === false && clk1) ff[0] = d1 ? 1 : 0;

          const pre2 = inB(10, true);
          const clk2 = inB(11, false);
          const d2 = inB(12, false);
          const clr2 = inB(13, true);

          if (!pre2 && clr2) ff[1] = 1;
          else if (!clr2 && pre2) ff[1] = 0;
          else if (!pre2 && !clr2) ff[1] = 1;
          else if (isFinalPass && mem.prevClkB === false && clk2) ff[1] = d2 ? 1 : 0;

          setOut(5, ff[0] === 1);
          setOut(6, ff[0] === 0);
          setOut(9, ff[1] === 1);
          setOut(8, ff[1] === 0);

          if (isFinalPass) {
            nextIcMemory[ic.id] = { ffState: ff, prevClkA: clk1, prevClkB: clk2 };
          }
          break;
        }
        case 'CD4013': {
          const ff = [...(mem.ffState ?? [0, 0])] as [number, number];
          const clk1 = inB(3, false);
          const rst1 = inB(4, false);
          const d1 = inB(5, false);
          const set1 = inB(6, false);
          if (set1 && !rst1) ff[0] = 1;
          else if (rst1 && !set1) ff[0] = 0;
          else if (set1 && rst1) ff[0] = 1;
          else if (isFinalPass && mem.prevClkA === false && clk1) ff[0] = d1 ? 1 : 0;

          const set2 = inB(8, false);
          const d2 = inB(9, false);
          const rst2 = inB(10, false);
          const clk2 = inB(11, false);
          if (set2 && !rst2) ff[1] = 1;
          else if (rst2 && !set2) ff[1] = 0;
          else if (set2 && rst2) ff[1] = 1;
          else if (isFinalPass && mem.prevClkB === false && clk2) ff[1] = d2 ? 1 : 0;

          setOut(1, ff[0] === 1);
          setOut(2, ff[0] === 0);
          setOut(13, ff[1] === 1);
          setOut(12, ff[1] === 0);

          if (isFinalPass) {
            nextIcMemory[ic.id] = { ffState: ff, prevClkA: clk1, prevClkB: clk2 };
          }
          break;
        }
        case '74LS75': {
          let latch = mem.latchBits ?? 0;
          const e12 = inB(4, false);
          const e34 = inB(13, false);
          if (e12) {
            latch &= ~0b0011;
            if (inB(2, false)) latch |= 1;
            if (inB(3, false)) latch |= 2;
          }
          if (e34) {
            latch &= ~0b1100;
            if (inB(6, false)) latch |= 4;
            if (inB(7, false)) latch |= 8;
          }
          const q1 = (latch & 1) !== 0;
          const q2 = (latch & 2) !== 0;
          const q3 = (latch & 4) !== 0;
          const q4 = (latch & 8) !== 0;
          setOut(16, q1); setOut(1, !q1);
          setOut(15, q2); setOut(14, !q2);
          setOut(10, q3); setOut(11, !q3);
          setOut(9, q4); setOut(8, !q4);
          if (isFinalPass) {
            nextIcMemory[ic.id] = { latchBits: latch };
          }
          break;
        }
        case '74LS76': {
          const ff = [...(mem.ffState ?? [0, 0])] as [number, number];
          const clk1 = inB(1, true);
          const pre1 = inB(2, true);
          const clr1 = inB(3, true);
          const j1 = inB(4, true);
          const k1 = inB(16, true);
          if (!pre1 && clr1) ff[0] = 1;
          else if (!clr1 && pre1) ff[0] = 0;
          else if (isFinalPass && mem.prevClkA === true && !clk1) {
            if (j1 && !k1) ff[0] = 1;
            else if (!j1 && k1) ff[0] = 0;
            else if (j1 && k1) ff[0] = ff[0] === 1 ? 0 : 1;
          }

          const clk2 = inB(6, true);
          const pre2 = inB(7, true);
          const clr2 = inB(8, true);
          const j2 = inB(9, true);
          const k2 = inB(12, true);
          if (!pre2 && clr2) ff[1] = 1;
          else if (!clr2 && pre2) ff[1] = 0;
          else if (isFinalPass && mem.prevClkB === true && !clk2) {
            if (j2 && !k2) ff[1] = 1;
            else if (!j2 && k2) ff[1] = 0;
            else if (j2 && k2) ff[1] = ff[1] === 1 ? 0 : 1;
          }

          setOut(15, ff[0] === 1);
          setOut(14, ff[0] === 0);
          setOut(11, ff[1] === 1);
          setOut(10, ff[1] === 0);

          if (isFinalPass) {
            nextIcMemory[ic.id] = { ffState: ff, prevClkA: clk1, prevClkB: clk2 };
          }
          break;
        }
        case '74LS373':
        case '74LS573': {
          const oeLow = !inB(1, false);
          const le = inB(11, true);
          const dPins = ic.model === '74LS373' ? [3, 4, 7, 8, 13, 14, 17, 18] : [2, 3, 4, 5, 6, 7, 8, 9];
          const qPins = ic.model === '74LS373' ? [2, 5, 6, 9, 12, 15, 16, 19] : [19, 18, 17, 16, 15, 14, 13, 12];
          let latch = mem.latchBits ?? 0;
          if (le) {
            let v = 0;
            dPins.forEach((dp, i) => {
              if (inB(dp, false)) v |= 1 << i;
            });
            latch = v;
          }
          if (oeLow) {
            qPins.forEach((qp, i) => setOut(qp, ((latch >> i) & 1) !== 0));
          }
          if (isFinalPass) {
            nextIcMemory[ic.id] = { latchBits: latch };
          }
          break;
        }

        // === COUNTERS & SHIFT REGISTERS ===
        case '74LS90':
        case '74LS93': {
          const mod = ic.model === '74LS90' ? 10 : 16;
          let count = mem.count ?? 0;
          const r0 = inB(2, false) && inB(3, false);
          const r9 = ic.model === '74LS90' && inB(6, false) && inB(7, false);
          const cka = inB(14, true);
          if (r9) count = 9;
          else if (r0) count = 0;
          else if (isFinalPass && mem.prevClkA === true && !cka) {
            count = (count + 1) % mod;
          }
          setOut(12, (count & 1) !== 0); // QA
          setOut(9, (count & 2) !== 0); // QB
          setOut(8, (count & 4) !== 0); // QC
          setOut(11, (count & 8) !== 0); // QD
          if (isFinalPass) {
            nextIcMemory[ic.id] = { count, prevClkA: cka };
          }
          break;
        }
        case '74LS161': {
          let count = mem.count ?? 0;
          const clrN = inB(1, true);
          const clk = inB(2, false);
          const loadN = inB(9, true);
          const enp = inB(7, true);
          const ent = inB(10, true);
          if (!clrN) count = 0;
          else if (isFinalPass && mem.prevClkA === false && clk) {
            if (!loadN) {
              count =
                (inB(3, false) ? 1 : 0) |
                (inB(4, false) ? 2 : 0) |
                (inB(5, false) ? 4 : 0) |
                (inB(6, false) ? 8 : 0);
            } else if (enp && ent) {
              count = (count + 1) & 15;
            }
          }
          setOut(14, (count & 1) !== 0);
          setOut(13, (count & 2) !== 0);
          setOut(12, (count & 4) !== 0);
          setOut(11, (count & 8) !== 0);
          setOut(15, count === 15 && ent);
          if (isFinalPass) {
            nextIcMemory[ic.id] = { count, prevClkA: clk };
          }
          break;
        }
        case '74LS192':
        case '74LS193': {
          const mod = ic.model === '74LS192' ? 10 : 16;
          let count = mem.count ?? 0;
          const clr = inB(14, false);
          const loadN = inB(11, true);
          const up = inB(5, true);
          const down = inB(4, true);
          if (clr) count = 0;
          else if (!loadN) {
            count =
              (inB(15, false) ? 1 : 0) |
              (inB(1, false) ? 2 : 0) |
              (inB(10, false) ? 4 : 0) |
              (inB(9, false) ? 8 : 0);
          } else if (isFinalPass) {
            if (mem.prevClkA === false && up && down) count = (count + 1) % mod;
            if (mem.prevClkB === false && down && up) count = (count - 1 + mod) % mod;
          }
          setOut(3, (count & 1) !== 0); // QA
          setOut(2, (count & 2) !== 0); // QB
          setOut(6, (count & 4) !== 0); // QC
          setOut(7, (count & 8) !== 0); // QD
          setOut(12, !(count === mod - 1 && !up)); // CO'
          setOut(13, !(count === 0 && !down)); // BO'
          if (isFinalPass) {
            nextIcMemory[ic.id] = { count, prevClkA: up, prevClkB: down };
          }
          break;
        }
        case '74LS164': {
          let shift = mem.shiftBits ?? 0;
          const clrN = inB(9, true);
          const clk = inB(8, false);
          const ser = inB(1, false) && inB(2, true);
          if (!clrN) shift = 0;
          else if (isFinalPass && mem.prevClkA === false && clk) {
            shift = ((shift << 1) | (ser ? 1 : 0)) & 0xff;
          }
          const qPins = [3, 4, 5, 6, 10, 11, 12, 13];
          qPins.forEach((qp, i) => setOut(qp, ((shift >> i) & 1) !== 0));
          if (isFinalPass) {
            nextIcMemory[ic.id] = { shiftBits: shift, prevClkA: clk };
          }
          break;
        }
        case '74LS165': {
          let shift = mem.shiftBits ?? 0;
          const shLdN = inB(1, true);
          const clk = inB(2, false);
          const inh = inB(15, false);
          const ser = inB(10, false);
          if (!shLdN) {
            const parPins = [11, 12, 13, 14, 3, 4, 5, 6]; // A..H
            let v = 0;
            parPins.forEach((pp, i) => {
              if (inB(pp, false)) v |= 1 << i;
            });
            shift = v;
          } else if (isFinalPass && !inh && mem.prevClkA === false && clk) {
            shift = ((shift << 1) | (ser ? 1 : 0)) & 0xff;
          }
          const qh = (shift & 0x80) !== 0;
          setOut(9, qh);
          setOut(7, !qh);
          if (isFinalPass) {
            nextIcMemory[ic.id] = { shiftBits: shift, prevClkA: clk };
          }
          break;
        }
        case '74HC595': {
          let shift = mem.shiftBits ?? 0;
          let latch = mem.latchBits ?? 0;
          const srclrN = inB(10, true);
          const srclk = inB(11, false);
          const rclk = inB(12, false);
          const oeN = inB(13, false);
          const ser = inB(14, false);
          if (!srclrN) shift = 0;
          else if (isFinalPass && mem.prevClkA === false && srclk) {
            shift = ((shift << 1) | (ser ? 1 : 0)) & 0xff;
          }
          if (isFinalPass && mem.prevClkB === false && rclk) {
            latch = shift;
          }
          setOut(9, (shift & 0x80) !== 0); // QH'
          if (!oeN) {
            const qPins = [15, 1, 2, 3, 4, 5, 6, 7]; // QA..QH
            qPins.forEach((qp, i) => setOut(qp, ((latch >> i) & 1) !== 0));
          }
          if (isFinalPass) {
            nextIcMemory[ic.id] = { shiftBits: shift, latchBits: latch, prevClkA: srclk, prevClkB: rclk };
          }
          break;
        }
        case 'CD4017': {
          let count = mem.count ?? 0;
          const rst = inB(15, false);
          const enLow = !inB(13, false);
          const clk = inB(14, false);
          if (rst) count = 0;
          else if (isFinalPass && enLow && mem.prevClkA === false && clk) {
            count = (count + 1) % 10;
          }
          const qPins = [3, 2, 4, 7, 10, 1, 5, 6, 9, 11];
          qPins.forEach((p, idx) => setOut(p, idx === count));
          setOut(12, count < 5); // Carry Out
          if (isFinalPass) {
            nextIcMemory[ic.id] = { count, prevClkA: clk };
          }
          break;
        }
        case 'CD4026': {
          let count = mem.count ?? 0;
          const clk = inB(1, false);
          const inh = inB(2, false);
          const dei = inB(3, true);
          const rst = inB(15, false);
          if (rst) count = 0;
          else if (isFinalPass && !inh && mem.prevClkA === false && clk) {
            count = (count + 1) % 10;
          }
          const font = KL_SEVEN_SEG_FONT[count] ?? KL_SEVEN_SEG_FONT[0];
          // a=10, b=12, c=13, d=9, e=11, f=6, g=7
          const segPins = [10, 12, 13, 9, 11, 6, 7];
          segPins.forEach((sp, i) => setOut(sp, dei && font[i]));
          setOut(4, dei);
          setOut(5, count < 5);
          setOut(14, count !== 2);
          if (isFinalPass) {
            nextIcMemory[ic.id] = { count, prevClkA: clk };
          }
          break;
        }

        // === ARITHMETIC, DECODERS, ENCODERS & MUXES ===
        case '74LS83':
        case '74LS283': {
          const is83 = ic.model === '74LS83';
          const aPins = is83 ? [10, 8, 3, 1] : [5, 3, 14, 12];
          const bPins = is83 ? [11, 7, 4, 16] : [6, 2, 15, 11];
          const c0Pin = is83 ? 13 : 7;
          const sPins = is83 ? [9, 6, 2, 15] : [4, 1, 13, 10];
          const c4Pin = is83 ? 14 : 9;
          const a = aPins.reduce((acc, p, i) => acc + (inB(p, false) ? 1 << i : 0), 0);
          const b = bPins.reduce((acc, p, i) => acc + (inB(p, false) ? 1 << i : 0), 0);
          const cin = inB(c0Pin, false) ? 1 : 0;
          const sum = a + b + cin;
          sPins.forEach((sp, i) => setOut(sp, ((sum >> i) & 1) !== 0));
          setOut(c4Pin, sum >= 16);
          break;
        }
        case '74LS85': {
          const a =
            (inB(10, false) ? 1 : 0) |
            (inB(12, false) ? 2 : 0) |
            (inB(13, false) ? 4 : 0) |
            (inB(15, false) ? 8 : 0);
          const b =
            (inB(9, false) ? 1 : 0) |
            (inB(11, false) ? 2 : 0) |
            (inB(14, false) ? 4 : 0) |
            (inB(1, false) ? 8 : 0);
          const gtIn = inB(4, false);
          const eqIn = inB(3, true);
          const ltIn = inB(2, false);
          const gt = a > b || (a === b && gtIn && !eqIn && !ltIn);
          const eq = a === b && eqIn;
          const lt = a < b || (a === b && ltIn && !eqIn && !gtIn);
          setOut(5, gt);
          setOut(6, eq);
          setOut(7, lt);
          break;
        }
        case '74LS47':
        case '74LS48': {
          const activeLow = ic.model === '74LS47';
          const val =
            (inB(7, false) ? 1 : 0) +
            (inB(1, false) ? 2 : 0) +
            (inB(2, false) ? 4 : 0) +
            (inB(6, false) ? 8 : 0);
          const lt = inB(3, true);
          const bi = inB(4, true);
          const rbi = inB(5, true);
          let segs: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
          if (!bi) segs = [false, false, false, false, false, false, false];
          else if (!lt) segs = [true, true, true, true, true, true, true];
          else if (!rbi && val === 0) segs = [false, false, false, false, false, false, false];
          else segs = KL_SEVEN_SEG_FONT[val] ?? KL_SEVEN_SEG_FONT[15];
          const outPins = [13, 12, 11, 10, 9, 15, 14]; // a..g
          outPins.forEach((p, i) => setOut(p, activeLow ? !segs[i] : segs[i]));
          break;
        }
        case '74LS138': {
          const en = inB(6, true) && !inB(4, false) && !inB(5, false);
          const sel = (inB(1, false) ? 1 : 0) | (inB(2, false) ? 2 : 0) | (inB(3, false) ? 4 : 0);
          const yPins = [15, 14, 13, 12, 11, 10, 9, 7];
          yPins.forEach((p, idx) => {
            setOut(p, !(en && idx === sel));
          });
          break;
        }
        case '74LS139': {
          const en1 = !inB(1, false);
          const sel1 = (inB(2, false) ? 1 : 0) | (inB(3, false) ? 2 : 0);
          [4, 5, 6, 7].forEach((p, idx) => setOut(p, !(en1 && idx === sel1)));
          const en2 = !inB(15, false);
          const sel2 = (inB(14, false) ? 1 : 0) | (inB(13, false) ? 2 : 0);
          [12, 11, 10, 9].forEach((p, idx) => setOut(p, !(en2 && idx === sel2)));
          break;
        }
        case '74LS147': {
          const inPins = [11, 12, 13, 1, 2, 3, 4, 5, 10]; // I1..I9 active-LOW
          let highest = 0;
          inPins.forEach((ip, idx) => {
            if (!inB(ip, true)) highest = idx + 1;
          });
          setOut(9, (highest & 1) === 0);
          setOut(7, (highest & 2) === 0);
          setOut(6, (highest & 4) === 0);
          setOut(14, (highest & 8) === 0);
          break;
        }
        case '74LS148': {
          const eiLow = !inB(5, false);
          const inPins = [10, 11, 12, 13, 1, 2, 3, 4]; // I0..I7 active-LOW
          let highest = -1;
          if (eiLow) {
            inPins.forEach((ip, idx) => {
              if (!inB(ip, true)) highest = idx;
            });
          }
          if (!eiLow || highest < 0) {
            setOut(9, true); setOut(7, true); setOut(6, true);
            setOut(14, true);
            setOut(15, !eiLow);
          } else {
            setOut(9, (highest & 1) === 0);
            setOut(7, (highest & 2) === 0);
            setOut(6, (highest & 4) === 0);
            setOut(14, false);
            setOut(15, true);
          }
          break;
        }
        case '74LS151': {
          const gLow = !inB(7, false);
          const sel = (inB(11, false) ? 1 : 0) | (inB(10, false) ? 2 : 0) | (inB(9, false) ? 4 : 0);
          const dPins = [4, 3, 2, 1, 15, 14, 13, 12];
          const y = gLow ? inB(dPins[sel], false) : false;
          setOut(5, y);
          setOut(6, !y);
          break;
        }
        case '74LS157': {
          const sel = inB(1, false);
          const gLow = !inB(15, false);
          const muxes: Array<[number, number, number]> = [[2, 3, 4], [5, 6, 7], [11, 10, 9], [14, 13, 12]];
          for (const [ia, ib, iy] of muxes) {
            setOut(iy, gLow ? inB(sel ? ib : ia, false) : false);
          }
          break;
        }

        // === TIMERS, OP-AMPS & COMPARATORS ===
        case 'NE555': {
          const rst = inB(4, true);
          const trigV = inV(2);
          const thresV = inV(6);
          const trigHigh = inB(2, true);
          let monoEndA = mem.monoEndMsA ?? 0;
          let outHigh = false;
          if (!rst) {
            outHigh = false;
            monoEndA = 0;
          } else if (trigV !== null && thresV === null) {
            // External trigger pulse -> 1.2s monostable pulse
            if (isFinalPass && mem.prevTrigA === true && !trigHigh) {
              monoEndA = simTimeMs + 1200;
            }
            outHigh = simTimeMs < monoEndA || trigV < (vccV ?? 5) * 0.33;
          } else {
            // Astable ~1Hz visual square wave
            outHigh = (simTimeMs % 1000) < 520;
          }
          setOut(3, outHigh);
          if (!outHigh) setOutV(7, 0); // DISCH pulls LOW when output LOW
          if (isFinalPass) {
            nextIcMemory[ic.id] = { prevTrigA: trigHigh, monoEndMsA: monoEndA };
          }
          break;
        }
        case 'LM556': {
          const rst1 = inB(4, true);
          const trig1V = inV(6);
          const thres1V = inV(2);
          const trig1High = inB(6, true);
          let monoEndA = mem.monoEndMsA ?? 0;
          let out1 = false;
          if (rst1) {
            if (trig1V !== null && thres1V === null) {
              if (isFinalPass && mem.prevTrigA === true && !trig1High) monoEndA = simTimeMs + 1200;
              out1 = simTimeMs < monoEndA || trig1V < (vccV ?? 5) * 0.33;
            } else {
              out1 = (simTimeMs % 1000) < 500;
            }
          }
          setOut(5, out1);
          if (!out1) setOutV(1, 0);

          const rst2 = inB(10, true);
          const trig2V = inV(8);
          const thres2V = inV(12);
          const trig2High = inB(8, true);
          let monoEndB = mem.monoEndMsB ?? 0;
          let out2 = false;
          if (rst2) {
            if (trig2V !== null && thres2V === null) {
              if (isFinalPass && mem.prevTrigB === true && !trig2High) monoEndB = simTimeMs + 1200;
              out2 = simTimeMs < monoEndB || trig2V < (vccV ?? 5) * 0.33;
            } else {
              out2 = (simTimeMs % 500) < 250;
            }
          }
          setOut(9, out2);
          if (!out2) setOutV(13, 0);

          if (isFinalPass) {
            nextIcMemory[ic.id] = {
              prevTrigA: trig1High,
              prevTrigB: trig2High,
              monoEndMsA: monoEndA,
              monoEndMsB: monoEndB,
            };
          }
          break;
        }
        case 'LM741': {
          const vn = inV(2) ?? 0;
          const vp = inV(3) ?? 0;
          const diff = vp - vn;
          const vOut = diff >= 0.02 ? highV : diff <= -0.02 ? lowV : vp;
          setOutV(6, Math.max(lowV, Math.min(highV, vOut)));
          break;
        }
        case 'LM358':
        case 'TL072': {
          const evalCh = (pPin: number, nPin: number, oPin: number) => {
            const vp = inV(pPin);
            const vn = inV(nPin);
            if (vp === null && vn === null) return;
            const diff = (vp ?? 0) - (vn ?? 0);
            setOutV(oPin, diff >= 0 ? Math.max(lowV, highV - 0.8) : lowV);
          };
          evalCh(3, 2, 1);
          evalCh(5, 6, 7);
          break;
        }
        case 'LM386': {
          const vp = inV(3) ?? 0;
          const vn = inV(2) ?? 0;
          const rawOut = (vp - vn) * 20 + highV * 0.5;
          setOutV(5, Math.max(0, Math.min(highV, rawOut)));
          break;
        }
        case 'LM393': {
          const evalComp = (pPin: number, nPin: number, oPin: number) => {
            const vp = inV(pPin);
            const vn = inV(nPin);
            if (vp === null && vn === null) return;
            if ((vp ?? 0) < (vn ?? 0)) setOutV(oPin, 0);
          };
          evalComp(3, 2, 1);
          evalComp(5, 6, 7);
          break;
        }
        case 'LM339': {
          const pairs: Array<[number, number, number]> = [[5, 4, 2], [7, 6, 1], [9, 8, 14], [11, 10, 13]];
          for (const [pPin, nPin, oPin] of pairs) {
            const vp = inV(pPin);
            const vn = inV(nPin);
            if (vp === null && vn === null) continue;
            if ((vp ?? 0) < (vn ?? 0)) setOutV(oPin, 0);
          }
          break;
        }

        // === DRIVERS, OPTO, INTERFACE, MCU & DISPLAYS ===
        case 'ULN2003A': {
          for (let i = 0; i < 7; i++) {
            if (inB(i + 1, false)) {
              setOutV(16 - i, 0);
            }
          }
          break;
        }
        case 'L293D': {
          const vMotor = inV(8) ?? highV;
          if (inB(1, false)) {
            setOutV(3, inB(2, false) ? vMotor : 0);
            setOutV(6, inB(7, false) ? vMotor : 0);
          }
          if (inB(9, false)) {
            setOutV(11, inB(10, false) ? vMotor : 0);
            setOutV(14, inB(15, false) ? vMotor : 0);
          }
          break;
        }
        case 'TB6612FNG': {
          const vMotor = inV(1) ?? highV;
          const stby = inB(12, true);
          if (stby) {
            const pwmA = inB(9, true);
            const ain1 = inB(11, false);
            const ain2 = inB(10, false);
            if (pwmA && ain1 !== ain2) {
              setOutV(4, ain1 ? vMotor : 0);
              setOutV(5, ain2 ? vMotor : 0);
            } else {
              setOutV(4, 0);
              setOutV(5, 0);
            }
            const pwmB = inB(15, true);
            const bin1 = inB(13, false);
            const bin2 = inB(14, false);
            if (pwmB && bin1 !== bin2) {
              setOutV(7, bin1 ? vMotor : 0);
              setOutV(6, bin2 ? vMotor : 0);
            } else {
              setOutV(7, 0);
              setOutV(6, 0);
            }
          }
          break;
        }
        case 'PC817': {
          const va = inV(1);
          const vk = inV(2);
          const vColl = inV(4);
          if (va !== null && vk !== null && va - vk >= 1.1 && vColl !== null) {
            setOutV(3, vColl);
          }
          break;
        }
        case 'DB107': {
          const v1 = inV(1);
          const v3 = inV(3);
          const diff = v1 !== null && v3 !== null ? Math.abs(v1 - v3) : v1 !== null ? Math.abs(v1) : 0;
          const dc = diff > 1.4 ? Math.max(0, diff - 1.4) : 0;
          if (dc > 0) {
            setOutV(2, dc);
            setOutV(4, 0);
          }
          break;
        }
        case 'MAX232': {
          const t1 = inB(11, true);
          const t2 = inB(10, true);
          setOutV(2, 8.5);
          setOutV(6, -8.5);
          setOutV(14, t1 ? -8.5 : 8.5);
          setOutV(7, t2 ? -8.5 : 8.5);
          const r1 = inV(13);
          const r2 = inV(8);
          if (r1 !== null) setOut(12, r1 <= 0.8);
          if (r2 !== null) setOut(9, r2 <= 0.8);
          break;
        }
        case 'PCF8574': {
          const scl = inV(14);
          const sda = inV(15);
          const addr = (inB(1, false) ? 1 : 0) | (inB(2, false) ? 2 : 0) | (inB(3, false) ? 4 : 0);
          const pattern = (scl !== null || sda !== null) ? (Math.floor(simTimeMs / 600) + addr) & 0xff : addr;
          [4, 5, 6, 7, 9, 10, 11, 12].forEach((p, idx) => {
            setOut(p, ((pattern >> idx) & 1) !== 0);
          });
          setOut(13, (pattern & 1) === 0);
          break;
        }
        case 'ATtiny85': {
          const rst = inB(1, true);
          if (rst) {
            const tick = Math.floor(simTimeMs / 500);
            const in3 = inB(2, false);
            const in4 = inB(3, false);
            setOut(5, (tick & 1) === 0); // PB0 blink
            setOut(6, in3 !== in4);      // PB1 logic output
            setOut(7, (tick & 2) !== 0); // PB2 clock/2
          }
          break;
        }
        case '7SEG-DIP':
        case '10SEG-BAR':
          // Passive display modules; evaluated in finalRoots pass
          break;
      }
    }
  }

  const finalRoots = solveRoots(true);
  const nodeVoltage: Record<string, number | null> = {};
  const nodeLogic: Record<string, 'HIGH' | 'LOW' | 'FLOAT' | 'CONFLICT'> = {};
  let shortCircuit = false;

  const inspectNode = (nodeId: string) => {
    const info = finalRoots.get(uf.find(getKlStripKey(nodeId)));
    const v = info ? info.v : null;
    nodeVoltage[nodeId] = v;
    if (info?.conflict) {
      nodeLogic[nodeId] = 'CONFLICT';
      shortCircuit = true;
    } else if (v === null) {
      nodeLogic[nodeId] = 'FLOAT';
    } else {
      nodeLogic[nodeId] = v >= 2.0 ? 'HIGH' : 'LOW';
    }
  };

  // Populate all sockets & active breadboard nodes
  for (const sk of socketDrivers.keys()) inspectNode(sk);
  for (let i = 0; i < 16; i++) inspectNode(`SK:L${i}`);
  for (let d = 0; d < 4; d++) {
    for (const bit of ['A', 'B', 'C', 'D']) inspectNode(`SK:DIG${d}_${bit}`);
  }
  inspectNode('SK:PROBE_IN');
  inspectNode('SK:SPK_POS');
  inspectNode('SK:SPK_NEG');

  for (const w of wires) {
    inspectNode(w.from);
    inspectNode(w.to);
  }
  for (const ic of ics) {
    const pins = KL_IC_CATALOG[ic.model].pins;
    for (let p = 1; p <= pins; p++) {
      inspectNode(getIcPinHole(ic, p));
    }
  }

  // Evaluate visual states for on-board DIP displays (7SEG-DIP & 10SEG-BAR)
  const dipDisplayState: Record<string, KlDipDisplayVisual> = {};
  for (const ic of ics) {
    if (ic.model === '7SEG-DIP') {
      const vCom3 = nodeVoltage[getIcPinHole(ic, 3)] ?? null;
      const vCom8 = nodeVoltage[getIcPinHole(ic, 8)] ?? null;
      const comV = vCom3 ?? vCom8;
      const comConnected = comV !== null;
      const isCommonAnode = comV !== null && comV >= 2.4;
      // Pin order: a=7, b=6, c=4, d=2, e=1, f=9, g=10, dp=5
      const segPins = [7, 6, 4, 2, 1, 9, 10];
      const segLit = (pin: number) => {
        if (!comConnected) return false;
        const pv = nodeVoltage[getIcPinHole(ic, pin)] ?? null;
        if (pv === null) return false;
        return isCommonAnode ? comV! - pv >= 1.5 : pv - comV! >= 1.5;
      };
      dipDisplayState[ic.id] = {
        kind: '7seg',
        segments: segPins.map(segLit),
        dp: segLit(5),
      };
    } else if (ic.model === '10SEG-BAR') {
      const bars: boolean[] = [];
      for (let i = 0; i < 10; i++) {
        const va = nodeVoltage[getIcPinHole(ic, 1 + i)] ?? null;
        const vk = nodeVoltage[getIcPinHole(ic, 20 - i)] ?? null;
        bars.push(Boolean(va !== null && vk !== null && va - vk >= 1.5));
      }
      dipDisplayState[ic.id] = {
        kind: 'bargraph',
        bars,
      };
    }
  }

  // LEDs L0..L15
  const ledStates = Array.from({ length: 16 }, (_, i) => {
    const st = nodeLogic[`SK:L${i}`];
    return st === 'HIGH';
  });

  // 4 BCD Digital Displays (DIG0..DIG3)
  const digits = Array.from({ length: 4 }, (_, d) => {
    const va = nodeLogic[`SK:DIG${d}_A`];
    const vb = nodeLogic[`SK:DIG${d}_B`];
    const vc = nodeLogic[`SK:DIG${d}_C`];
    const vd = nodeLogic[`SK:DIG${d}_D`];
    const anyConnected =
      va !== 'FLOAT' || vb !== 'FLOAT' || vc !== 'FLOAT' || vd !== 'FLOAT';
    if (!anyConnected) return null;
    const val =
      (va === 'HIGH' ? 1 : 0) |
      (vb === 'HIGH' ? 2 : 0) |
      (vc === 'HIGH' ? 4 : 0) |
      (vd === 'HIGH' ? 8 : 0);
    return val;
  });

  // Logic Probe (respecting TTL vs CMOS thresholds & MEM vs PULSE)
  const probeV = nodeVoltage['SK:PROBE_IN'] ?? null;
  const hiThresh = controls.probeFamily === 'TTL' ? 2.0 : controls.adjustVoltage * 0.7;
  const loThresh = controls.probeFamily === 'TTL' ? 0.8 : controls.adjustVoltage * 0.3;
  const probeHi = probeV !== null && probeV >= hiThresh;
  const probeLo = probeV !== null && probeV <= loThresh;
  const edgePulse = prevProbeHigh !== undefined && probeHi !== prevProbeHigh;
  const nextProbeMemLatched =
    controls.probeMode === 'MEM' ? prevProbeMemLatched || edgePulse : edgePulse;

  // Speaker signal detection
  const spkPosV = nodeVoltage['SK:SPK_POS'] ?? null;
  const spkNegV = nodeVoltage['SK:SPK_NEG'] ?? 0;
  let speakerFreqHz = 0;
  if (controls.speakerEnabled && spkPosV !== null && Math.abs(spkPosV - (spkNegV ?? 0)) >= 2.0) {
    speakerFreqHz = Math.min(1200, Math.max(120, clkHz));
  }

  return {
    nodeVoltage,
    nodeLogic,
    ledStates,
    digits,
    probe: {
      hi: probeHi,
      lo: probeLo,
      pulse: controls.probeMode === 'MEM' ? nextProbeMemLatched : edgePulse,
      voltage: probeV,
    },
    speakerFreqHz,
    icPowered,
    dipDisplayState,
    shortCircuit,
    nextIcMemory,
    nextProbeMemLatched,
  };
}
