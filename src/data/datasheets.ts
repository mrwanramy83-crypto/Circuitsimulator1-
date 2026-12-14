import { ComponentType } from '../types/circuit';

export interface IcInternalBlock {
  label: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  kind: 'logic' | 'flipflop' | 'comparator' | 'driver' | 'mcu';
}

export interface ComponentDatasheetInfo {
  title: string;
  packageName: string;
  supplyRange: string;
  maxCurrent: string;
  frequencyRating: string;
  summary: string;
  pinNotes: string[];
  internalBlocks?: IcInternalBlock[];
}

export const COMPONENT_DATASHEETS: Partial<Record<ComponentType, ComponentDatasheetInfo>> = {
  NE555: {
    title: 'NE555 Precision Timer',
    packageName: '8-Pin DIP (300 mil)',
    supplyRange: '4.5V – 16V DC',
    maxCurrent: '200 mA sink/source',
    frequencyRating: 'Up to 500 kHz',
    summary: 'Monostable, astable, or PWM oscillator using dual voltage comparators, an SR flip-flop, and a discharge transistor.',
    pinNotes: [
      '1: GND (0V reference)',
      '2: TRIG (triggers HIGH below 1/3 VCC)',
      '3: OUT (push-pull square output)',
      '4: RESET (active LOW; tie to VCC)',
      '5: CTRL (2/3 VCC threshold reference)',
      '6: THRES (resets LOW above 2/3 VCC)',
      '7: DISCH (open-collector discharge)',
      '8: VCC (+5V to +15V supply)',
    ],
    internalBlocks: [
      { label: 'Comp A (2/3 VCC)', xPct: 16, yPct: 14, wPct: 30, hPct: 22, kind: 'comparator' },
      { label: 'Comp B (1/3 VCC)', xPct: 16, yPct: 44, wPct: 30, hPct: 22, kind: 'comparator' },
      { label: 'SR Flip-Flop', xPct: 54, yPct: 22, wPct: 28, hPct: 34, kind: 'flipflop' },
      { label: 'Q1 Disch + Out Stg', xPct: 42, yPct: 68, wPct: 44, hPct: 20, kind: 'driver' },
    ],
  },
  IC_74LS00: {
    title: '74LS00 Quad 2-Input NAND',
    packageName: '14-Pin DIP',
    supplyRange: '4.75V – 5.25V TTL',
    maxCurrent: '8 mA sink (LOW)',
    frequencyRating: '33 MHz typical',
    summary: 'Four independent 2-input TTL NAND gates. Output is LOW only when both inputs are HIGH.',
    pinNotes: [
      '1,2 → 3 (Gate 1: !(1A & 1B))',
      '4,5 → 6 (Gate 2: !(2A & 2B))',
      '7: GND',
      '9,10 → 8 (Gate 3: !(3A & 3B))',
      '12,13 → 11 (Gate 4: !(4A & 4B))',
      '14: VCC (+5V)',
    ],
    internalBlocks: [
      { label: 'NAND 1 (1,2→3)', xPct: 10, yPct: 14, wPct: 36, hPct: 32, kind: 'logic' },
      { label: 'NAND 2 (4,5→6)', xPct: 10, yPct: 54, wPct: 36, hPct: 32, kind: 'logic' },
      { label: 'NAND 3 (9,10→8)', xPct: 54, yPct: 14, wPct: 36, hPct: 32, kind: 'logic' },
      { label: 'NAND 4 (12,13→11)', xPct: 54, yPct: 54, wPct: 36, hPct: 32, kind: 'logic' },
    ],
  },
  IC_74LS76: {
    title: '74LS76 Dual J-K Flip-Flop',
    packageName: '16-Pin DIP',
    supplyRange: '4.75V – 5.25V TTL',
    maxCurrent: '8 mA sink',
    frequencyRating: '45 MHz clock max',
    summary: 'Two independent negative-edge-triggered J-K flip-flops with active-LOW Preset & Clear.',
    pinNotes: [
      '1: 1CLK (falling edge), 2: 1PRE̅, 3: 1CLR̅',
      '4: 1J, 5: VCC (+5V), 6: 2CLK',
      '7: 2PRE̅, 8: 2CLR̅, 9: 2J, 10: 2Q̅',
      '11: 2Q, 12: 2K, 13: GND, 14: 1Q̅, 15: 1Q, 16: 1K',
    ],
    internalBlocks: [
      { label: 'FF1 Master-Slave J-K', xPct: 10, yPct: 14, wPct: 80, hPct: 33, kind: 'flipflop' },
      { label: 'FF2 Master-Slave J-K', xPct: 10, yPct: 53, wPct: 80, hPct: 33, kind: 'flipflop' },
    ],
  },
  IC_74LS48: {
    title: '74LS48 BCD-to-7-Segment Decoder',
    packageName: '16-Pin DIP',
    supplyRange: '4.75V – 5.25V TTL',
    maxCurrent: '6 mA active-HIGH',
    frequencyRating: '100ns prop delay',
    summary: 'Converts 4-bit BCD inputs (A,B,C,D) into active-HIGH 7-segment display outputs (a–g) with internal pull-ups.',
    pinNotes: [
      '1: B, 2: C, 3: LT̅ (Lamp Test), 4: BI/RBO̅',
      '5: RBI̅, 6: D (MSB), 7: A (LSB), 8: GND',
      '9–15: Segments e, d, c, b, a, g, f',
      '16: VCC (+5V)',
    ],
    internalBlocks: [
      { label: 'BCD Input Latch & Blank', xPct: 10, yPct: 14, wPct: 36, hPct: 72, kind: 'logic' },
      { label: '7-Seg PLA Matrix (a–g)', xPct: 52, yPct: 14, wPct: 38, hPct: 72, kind: 'driver' },
    ],
  },
  ARDUINO_UNO: {
    title: 'Arduino Uno R3 (ATmega328P)',
    packageName: 'R3 Shield Form Factor',
    supplyRange: '5V USB / 7–12V Barrel',
    maxCurrent: '40 mA max / I/O pin',
    frequencyRating: '16 MHz crystal',
    summary: '14 Digital I/O (6 PWM: D3,D5,D6,D9,D10,D11), 6 Analog inputs (A0–A5), I2C (A4/A5), SPI (D10–D13), UART (D0/D1).',
    pinNotes: [
      'PWM Pins: D3, D5, D6, D9, D10, D11 (~)',
      'I2C: A4 (SDA), A5 (SCL)',
      'SPI: D10 (SS), D11 (MOSI), D12 (MISO), D13 (SCK)',
      'Built-in LED: D13',
    ],
    internalBlocks: [
      { label: 'ATmega328P MCU 16MHz', xPct: 16, yPct: 24, wPct: 68, hPct: 52, kind: 'mcu' },
    ],
  },
  LED: {
    title: '5mm T-1¾ Light Emitting Diode',
    packageName: '5mm Radial Through-Hole',
    supplyRange: 'Vf: 1.8V (Red) – 3.2V (Blue)',
    maxCurrent: '20 mA continuous (use 220Ω–330Ω resistor)',
    frequencyRating: '> 10 MHz switching',
    summary: 'Longer lead is Anode (+), flat base edge marks Cathode (−). Always place a current-limiting resistor in series.',
    pinNotes: ['Pin 1: Anode (+) — connect toward higher voltage', 'Pin 2: Cathode (−) — flat rim edge'],
  },
  SEVEN_SEG: {
    title: '5161AS 7-Segment LED Display',
    packageName: '10-Pin DIP (0.56" digit)',
    supplyRange: 'Vf: 2.0V per segment',
    maxCurrent: '20 mA per segment',
    frequencyRating: 'Multiplex capable',
    summary: 'Common-Cathode (5161AS) or Common-Anode (5161BS) 7-segment display with decimal point.',
    pinNotes: ['Pins 3 & 8: Common (GND for Cathode / VCC for Anode)', '1:e, 2:d, 4:c, 5:dp, 6:b, 7:a, 9:f, 10:g'],
  },
  L298N: {
    title: 'L298N Dual H-Bridge Motor Driver',
    packageName: 'Multiwatt-15 Module',
    supplyRange: '5V–35V Motor / 5V Logic',
    maxCurrent: '2A per bridge continuous',
    frequencyRating: 'Up to 40 kHz PWM',
    summary: 'Drives 2 DC motors bidirectionally with ENA/ENB PWM speed control and onboard 5V regulator.',
    pinNotes: ['IN1/IN2 + ENA control Motor A', 'IN3/IN4 + ENB control Motor B', 'Keep GND common with Arduino'],
  },
};

export function getDatasheetForType(type: ComponentType): ComponentDatasheetInfo | null {
  return COMPONENT_DATASHEETS[type] ?? null;
}
