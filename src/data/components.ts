import {
  BreadboardComponent,
  ComponentCatalogItem,
  ComponentType,
  PinDefinition,
  ProtoBoardConfig,
  ProtoBoardVariant,
  ResistorBandMode,
} from '../types/circuit';
import { EXTENDED_CATALOG } from './icCatalog';
import { KIT_ECOSYSTEM_CATALOG } from './kitCatalog';

const makePins = (defs: Array<[string, PinDefinition['role']]>): PinDefinition[] =>
  defs.map(([name, role], index) => ({ index, name, role }));

const BASE_CATALOG: Partial<Record<ComponentType, ComponentCatalogItem>> = {
  // === POWER & VOLTAGE REGULATORS ===
  BATTERY_9V: {
    type: 'BATTERY_9V',
    name: '9V Battery',
    shortName: '9V Bat',
    category: 'power',
    placement: 'breadboard',
    description: '9.0V DC source with snap switch (+ / - pins)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['+9V', 'POWER_POS'], ['-GND', 'POWER_NEG']]),
  },
  DC_POWER_SUPPLY: {
    type: 'DC_POWER_SUPPLY',
    name: 'Bench DC Power Supply',
    shortName: 'DC PSU',
    category: 'power',
    placement: 'workspace',
    widthPx: 146,
    heightPx: 92,
    description: 'Adjustable DC supply (0–24V) with current limit protection',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['V+', 'POWER_POS'], ['GND', 'POWER_NEG']]),
  },
  BATTERY_INDICATOR: {
    type: 'BATTERY_INDICATOR',
    name: 'Battery Voltage Indicator',
    shortName: 'Volt Ind',
    category: 'power',
    placement: 'breadboard',
    description: 'Digital voltmeter module with live voltage readout, battery level bar & low-power warning LED',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['V+', 'POWER_POS'], ['GND', 'POWER_NEG']]),
  },
  REGULATOR_7805: {
    type: 'REGULATOR_7805',
    name: 'LM7805 (+5V Regulator)',
    shortName: '7805 5V',
    category: 'power',
    placement: 'breadboard',
    description: 'Linear +5V voltage regulator (Pin 1: IN, 2: GND, 3: OUT)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['IN', 'IN'], ['GND', 'GND'], ['OUT', 'OUT']]),
  },
  REGULATOR_7809: {
    type: 'REGULATOR_7809',
    name: 'LM7809 (+9V Regulator)',
    shortName: '7809 9V',
    category: 'power',
    placement: 'breadboard',
    description: 'Linear +9V voltage regulator (Pin 1: IN, 2: GND, 3: OUT)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['IN', 'IN'], ['GND', 'GND'], ['OUT', 'OUT']]),
  },
  REGULATOR_7812: {
    type: 'REGULATOR_7812',
    name: 'LM7812 (+12V Regulator)',
    shortName: '7812 12V',
    category: 'power',
    placement: 'breadboard',
    description: 'Linear +12V voltage regulator (Pin 1: IN, 2: GND, 3: OUT)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['IN', 'IN'], ['GND', 'GND'], ['OUT', 'OUT']]),
  },
  REGULATOR_7905: {
    type: 'REGULATOR_7905',
    name: 'LM7905 (-5V Regulator)',
    shortName: '7905 -5V',
    category: 'power',
    placement: 'breadboard',
    description: 'Negative -5V voltage regulator (Pin 1: GND, 2: IN, 3: OUT)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['GND', 'GND'], ['IN', 'IN'], ['OUT', 'OUT']]),
  },
  REGULATOR_LM317: {
    type: 'REGULATOR_LM317',
    name: 'LM317 Adj Regulator',
    shortName: 'LM317',
    category: 'power',
    placement: 'breadboard',
    description: 'Adjustable 1.25V–20V regulator (Pin 1: ADJ, 2: OUT, 3: IN)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['ADJ', 'IN'], ['OUT', 'OUT'], ['IN', 'IN']]),
  },

  // === RESISTORS & POTENTIOMETERS & SENSORS ===
  RESISTOR: {
    type: 'RESISTOR',
    name: 'Fixed Resistor',
    shortName: 'Resistor',
    category: 'resistor',
    placement: 'breadboard',
    description: '1Ω–10MΩ resistor with 4-band / 5-band EIA color codes & wattage check',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Lead A', 'IO'], ['Lead B', 'IO']]),
  },
  POTENTIOMETER: {
    type: 'POTENTIOMETER',
    name: 'Potentiometer / Trimpot',
    shortName: 'Pot',
    category: 'resistor',
    placement: 'breadboard',
    description: 'Rotary (Linear/Log), Slide, or Trimmer potentiometer (0%–100% wiper)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['1: CCW', 'IO'], ['2: Wiper', 'OUT'], ['3: CW', 'IO']]),
  },
  LDR: {
    type: 'LDR',
    name: 'Photoresistor (LDR)',
    shortName: 'LDR',
    category: 'resistor',
    placement: 'breadboard',
    description: 'Light-dependent resistor with real-time Lux slider',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Lead A', 'IO'], ['Lead B', 'IO']]),
  },
  THERMISTOR: {
    type: 'THERMISTOR',
    name: 'NTC Thermistor',
    shortName: 'NTC 10k',
    category: 'resistor',
    placement: 'breadboard',
    description: 'Temperature-sensitive resistor (-10°C to 100°C slider)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Lead A', 'IO'], ['Lead B', 'IO']]),
  },

  // === CAPACITORS & INDUCTORS ===
  CAP_CERAMIC: {
    type: 'CAP_CERAMIC',
    name: 'Ceramic Disc Capacitor',
    shortName: 'Ceramic Cap',
    category: 'cap_ind',
    placement: 'breadboard',
    description: 'Non-polarized ceramic capacitor (10pF–100nF)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Lead A', 'IO'], ['Lead B', 'IO']]),
  },
  CAP_ELECTROLYTIC: {
    type: 'CAP_ELECTROLYTIC',
    name: 'Electrolytic Capacitor',
    shortName: 'Elec Cap',
    category: 'cap_ind',
    placement: 'breadboard',
    description: 'Polarized µF capacitor (1µF–1000µF) with reverse-polarity alert',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['+ Anode', 'ANODE'], ['- Cathode', 'CATHODE']]),
  },
  CAP_VARIABLE: {
    type: 'CAP_VARIABLE',
    name: 'Variable Trimmer Cap',
    shortName: 'Var Cap',
    category: 'cap_ind',
    placement: 'breadboard',
    description: 'Adjustable tuning capacitor (5pF–500pF)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Lead A', 'IO'], ['Lead B', 'IO']]),
  },
  INDUCTOR: {
    type: 'INDUCTOR',
    name: 'Inductor / Choke',
    shortName: 'Inductor',
    category: 'cap_ind',
    placement: 'breadboard',
    description: 'Coil inductor / choke (µH–mH range)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Lead A', 'IO'], ['Lead B', 'IO']]),
  },

  // === DIODES & LEDS & DISPLAYS ===
  DIODE_RECTIFIER: {
    type: 'DIODE_RECTIFIER',
    name: 'Rectifier Diode (1N4148/4007)',
    shortName: 'Diode',
    category: 'diode_led',
    placement: 'breadboard',
    description: 'Silicon signal/rectifier diode (0.7V drop, blocks reverse)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Anode (+)', 'ANODE'], ['Cathode (-)', 'CATHODE']]),
  },
  DIODE_ZENER: {
    type: 'DIODE_ZENER',
    name: 'Zener Diode',
    shortName: 'Zener',
    category: 'diode_led',
    placement: 'breadboard',
    description: 'Voltage-clamping Zener diode (3.3V–6.8V)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Anode (+)', 'ANODE'], ['Cathode (-)', 'CATHODE']]),
  },
  DIODE_SCHOTTKY: {
    type: 'DIODE_SCHOTTKY',
    name: 'Schottky Diode',
    shortName: 'Schottky',
    category: 'diode_led',
    placement: 'breadboard',
    description: 'Low forward-drop Schottky barrier diode (~0.25V)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Anode (+)', 'ANODE'], ['Cathode (-)', 'CATHODE']]),
  },
  LED: {
    type: 'LED',
    name: 'LED Diode',
    shortName: 'LED',
    category: 'diode_led',
    placement: 'breadboard',
    description: '5mm LED (Red, Green, Yellow, Blue) with burn-out protection check',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Anode (+)', 'ANODE'], ['Cathode (-)', 'CATHODE']]),
  },
  LED_RGB: {
    type: 'LED_RGB',
    name: 'RGB LED (4-Pin)',
    shortName: 'RGB LED',
    category: 'diode_led',
    placement: 'breadboard',
    description: '4-pin RGB LED (Red, COM, Green, Blue; Common Cathode or Anode)',
    pinCount: 4,
    isDipIc: false,
    pins: makePins([['Red', 'IO'], ['COM', 'IO'], ['Green', 'IO'], ['Blue', 'IO']]),
  },
  SEVEN_SEG: {
    type: 'SEVEN_SEG',
    name: '7-Segment Display',
    shortName: '7-Seg',
    category: 'diode_led',
    placement: 'dip',
    description: '10-pin 7-Segment Display (Common Cathode or Common Anode)',
    pinCount: 10,
    isDipIc: true,
    pins: makePins([
      ['1: e', 'IN'], ['2: d', 'IN'], ['3: COM', 'IO'], ['4: c', 'IN'], ['5: dp', 'IN'],
      ['6: b', 'IN'], ['7: a', 'IN'], ['8: COM', 'IO'], ['9: f', 'IN'], ['10: g', 'IN'],
    ]),
  },

  // === SWITCHES & BUTTONS ===
  PUSH_BUTTON: {
    type: 'PUSH_BUTTON',
    name: 'Tactile Push Button',
    shortName: 'Button',
    category: 'switch',
    placement: 'breadboard',
    description: 'SPST Momentary NO/NC button with optional switch bounce simulation',
    pinCount: 4,
    isDipIc: false,
    pins: makePins([['1A', 'IO'], ['2A', 'IO'], ['1B', 'IO'], ['2B', 'IO']]),
  },
  SLIDE_SWITCH: {
    type: 'SLIDE_SWITCH',
    name: 'Slide Switch (SPDT/DPDT)',
    shortName: 'Slide Sw',
    category: 'switch',
    placement: 'breadboard',
    description: 'SPDT (3-pin) or DPDT (6-pin) slide switch',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['Left', 'IO'], ['COM', 'IO'], ['Right', 'IO']]),
  },
  TOGGLE_SWITCH: {
    type: 'TOGGLE_SWITCH',
    name: 'Toggle Switch (SPDT)',
    shortName: 'Toggle',
    category: 'switch',
    placement: 'breadboard',
    description: 'Metallic bat-handle SPDT toggle switch',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['Throw A', 'IO'], ['COM', 'IO'], ['Throw B', 'IO']]),
  },
  ROCKER_SWITCH: {
    type: 'ROCKER_SWITCH',
    name: 'Rocker Switch (SPST)',
    shortName: 'Rocker',
    category: 'switch',
    placement: 'breadboard',
    description: 'Latching SPST I/O panel rocker switch',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Pin 1', 'IO'], ['Pin 2', 'IO']]),
  },
  DIP_SWITCH_4: {
    type: 'DIP_SWITCH_4',
    name: '4-Way DIP Switch',
    shortName: 'DIP-4',
    category: 'switch',
    placement: 'dip',
    description: '4-channel DIP switch bank straddling center trench',
    pinCount: 8,
    isDipIc: true,
    pins: makePins([
      ['1A', 'IO'], ['2A', 'IO'], ['3A', 'IO'], ['4A', 'IO'],
      ['4B', 'IO'], ['3B', 'IO'], ['2B', 'IO'], ['1B', 'IO'],
    ]),
  },
  DIP_SWITCH_8: {
    type: 'DIP_SWITCH_8',
    name: '8-Way DIP Switch',
    shortName: 'DIP-8',
    category: 'switch',
    placement: 'dip',
    description: '8-channel DIP switch bank straddling center trench',
    pinCount: 16,
    isDipIc: true,
    pins: makePins([
      ['1A', 'IO'], ['2A', 'IO'], ['3A', 'IO'], ['4A', 'IO'],
      ['5A', 'IO'], ['6A', 'IO'], ['7A', 'IO'], ['8A', 'IO'],
      ['8B', 'IO'], ['7B', 'IO'], ['6B', 'IO'], ['5B', 'IO'],
      ['4B', 'IO'], ['3B', 'IO'], ['2B', 'IO'], ['1B', 'IO'],
    ]),
  },
  ROTARY_SWITCH: {
    type: 'ROTARY_SWITCH',
    name: 'Rotary Selector (1P4T)',
    shortName: 'Rotary',
    category: 'switch',
    placement: 'breadboard',
    description: '4-position rotary selector switch (COM -> Pos 1..4)',
    pinCount: 5,
    isDipIc: false,
    pins: makePins([['COM', 'IO'], ['Pos 1', 'IO'], ['Pos 2', 'IO'], ['Pos 3', 'IO'], ['Pos 4', 'IO']]),
  },

  // === TEST INSTRUMENTS & PROBES ===
  SCOPE_CH1: {
    type: 'SCOPE_CH1',
    name: 'Scope Probe CH1',
    shortName: 'Scope CH1',
    category: 'instrument',
    placement: 'probe',
    description: 'Oscilloscope Channel 1 probe (Amber trace)',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['CH1', 'PROBE']]),
  },
  SCOPE_CH2: {
    type: 'SCOPE_CH2',
    name: 'Scope Probe CH2',
    shortName: 'Scope CH2',
    category: 'instrument',
    placement: 'probe',
    description: 'Oscilloscope Channel 2 probe (Cyan trace)',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['CH2', 'PROBE']]),
  },
  LOGIC_CH0: {
    type: 'LOGIC_CH0',
    name: 'Logic Probe D0',
    shortName: 'Logic D0',
    category: 'instrument',
    placement: 'probe',
    description: 'Logic Analyzer Channel 0 digital probe',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['D0', 'PROBE']]),
  },
  LOGIC_CH1: {
    type: 'LOGIC_CH1',
    name: 'Logic Probe D1',
    shortName: 'Logic D1',
    category: 'instrument',
    placement: 'probe',
    description: 'Logic Analyzer Channel 1 digital probe',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['D1', 'PROBE']]),
  },
  LOGIC_CH2: {
    type: 'LOGIC_CH2',
    name: 'Logic Probe D2',
    shortName: 'Logic D2',
    category: 'instrument',
    placement: 'probe',
    description: 'Logic Analyzer Channel 2 digital probe',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['D2', 'PROBE']]),
  },
  LOGIC_CH3: {
    type: 'LOGIC_CH3',
    name: 'Logic Probe D3',
    shortName: 'Logic D3',
    category: 'instrument',
    placement: 'probe',
    description: 'Logic Analyzer Channel 3 digital probe',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['D3', 'PROBE']]),
  },
  DMM_POS: {
    type: 'DMM_POS',
    name: 'Multimeter Red (+)',
    shortName: 'DMM +',
    category: 'instrument',
    placement: 'probe',
    description: 'Digital Multimeter positive test lead (V / mA / Continuity)',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['VΩ+', 'PROBE']]),
  },
  DMM_NEG: {
    type: 'DMM_NEG',
    name: 'Multimeter Black (-)',
    shortName: 'DMM -',
    category: 'instrument',
    placement: 'probe',
    description: 'Digital Multimeter COM negative test lead',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['COM-', 'PROBE']]),
  },
  FREQ_COUNTER: {
    type: 'FREQ_COUNTER',
    name: 'Digital Frequency Counter Probe',
    shortName: 'Freq Counter',
    category: 'instrument',
    placement: 'probe',
    description: 'Digital frequency meter probe measuring clock & signal Hz/kHz/MHz, period, duty cycle & edge count',
    pinCount: 1,
    isDipIc: false,
    pins: makePins([['FREQ IN', 'PROBE']]),
  },
  // === PROTEUS DISCRETE SEMICONDUCTORS, TIMING, PROTECTION & CONNECTORS ===
  TRANSISTOR_NPN: {
    type: 'TRANSISTOR_NPN',
    name: 'NPN Transistor (2N2222 / BC547)',
    shortName: '2N2222 NPN',
    category: 'analog_drv',
    placement: 'breadboard',
    description: 'TO-92 silicon NPN BJT switch & amplifier (1: Emitter, 2: Base, 3: Collector)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['E (Emitter)', 'IO'], ['B (Base)', 'IN'], ['C (Collector)', 'IO']]),
  },
  TRANSISTOR_PNP: {
    type: 'TRANSISTOR_PNP',
    name: 'PNP Transistor (2N3906 / BC557)',
    shortName: '2N3906 PNP',
    category: 'analog_drv',
    placement: 'breadboard',
    description: 'TO-92 silicon PNP BJT high-side switch (1: Emitter, 2: Base, 3: Collector)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['E (Emitter)', 'IO'], ['B (Base)', 'IN'], ['C (Collector)', 'IO']]),
  },
  MOSFET_N: {
    type: 'MOSFET_N',
    name: 'N-Channel MOSFET (IRF540N)',
    shortName: 'IRF540N FET',
    category: 'analog_drv',
    placement: 'breadboard',
    description: 'TO-220 power N-MOSFET low-resistance switch (1: Gate, 2: Drain, 3: Source)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['G (Gate)', 'IN'], ['D (Drain)', 'IO'], ['S (Source)', 'IO']]),
  },
  SCR_TRIAC: {
    type: 'SCR_TRIAC',
    name: 'Power TRIAC (BT136)',
    shortName: 'BT136 TRIAC',
    category: 'analog_drv',
    placement: 'breadboard',
    description: 'TO-220 bidirectional AC/DC thyristor switch (1: MT1, 2: MT2, 3: Gate)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['MT1', 'IO'], ['MT2', 'IO'], ['Gate', 'IN']]),
  },
  BRIDGE_RECTIFIER: {
    type: 'BRIDGE_RECTIFIER',
    name: 'Bridge Rectifier (DB107 DIP-4)',
    shortName: 'DB107 Bridge',
    category: 'power',
    placement: 'dip',
    description: '4-pin DIP full-wave diode bridge rectifier (AC~, +, AC~, -)',
    pinCount: 4,
    isDipIc: true,
    pins: makePins([['AC~ 1', 'IN'], ['+ DC Out', 'OUT'], ['AC~ 2', 'IN'], ['- DC Out', 'GND']]),
  },
  FUSE_GLASS: {
    type: 'FUSE_GLASS',
    name: 'Resettable Glass Fuse (5×20mm)',
    shortName: 'Fuse',
    category: 'power',
    placement: 'breadboard',
    description: 'Overcurrent protection cartridge fuse with configurable mA trip rating & visual break',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['Term A', 'IO'], ['Term B', 'IO']]),
  },
  CRYSTAL_16MHZ: {
    type: 'CRYSTAL_16MHZ',
    name: 'Quartz Crystal (HC-49S 16MHz)',
    shortName: '16MHz XTAL',
    category: 'cap_ind',
    placement: 'breadboard',
    description: 'Precision HC-49S quartz crystal oscillator resonator (4–20 MHz)',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['XTAL1', 'IO'], ['XTAL2', 'IO']]),
  },
  SCREW_TERMINAL_2P: {
    type: 'SCREW_TERMINAL_2P',
    name: 'Screw Terminal Block (2-Pin 5.08mm)',
    shortName: '2P Term',
    category: 'power',
    placement: 'breadboard',
    description: 'Green PCB 5.08mm 2-pole screw terminal block for external wire hookups',
    pinCount: 2,
    isDipIc: false,
    pins: makePins([['T1 (+)', 'IO'], ['T2 (-)', 'IO']]),
  },

  // === PROTEUS ANALOG, INTERFACE, MCU & BARGRAPH DISPLAYS ===
  IC_TL072: {
    type: 'IC_TL072',
    name: 'TL072 Dual Low-Noise JFET Op-Amp',
    shortName: 'TL072',
    category: 'analog_drv',
    placement: 'dip',
    description: '8-pin DIP dual JFET-input operational amplifier (Proteus analog favorite)',
    pinCount: 8,
    isDipIc: true,
    pins: makePins([
      ['1OUT', 'OUT'], ['1IN-', 'IN'], ['1IN+', 'IN'], ['VCC-', 'GND'],
      ['2IN+', 'IN'], ['2IN-', 'IN'], ['2OUT', 'OUT'], ['VCC+', 'VCC'],
    ]),
  },
  IC_LM386: {
    type: 'IC_LM386',
    name: 'LM386 Audio Power Amplifier',
    shortName: 'LM386',
    category: 'analog_drv',
    placement: 'dip',
    description: '8-pin DIP low-voltage audio power amplifier (20x–200x gain)',
    pinCount: 8,
    isDipIc: true,
    pins: makePins([
      ['GAIN1', 'IO'], ['IN-', 'IN'], ['IN+', 'IN'], ['GND', 'GND'],
      ['VOUT', 'OUT'], ['VS', 'VCC'], ['BYPASS', 'IO'], ['GAIN8', 'IO'],
    ]),
  },
  IC_MAX232: {
    type: 'IC_MAX232',
    name: 'MAX232 RS-232 Transceiver',
    shortName: 'MAX232',
    category: 'analog_drv',
    placement: 'dip',
    description: '16-pin DIP dual RS-232 to TTL/CMOS serial level converter',
    pinCount: 16,
    isDipIc: true,
    pins: makePins([
      ['C1+', 'IO'], ['V+', 'OUT'], ['C1-', 'IO'], ['C2+', 'IO'],
      ['C2-', 'IO'], ['V-', 'OUT'], ['T2OUT', 'OUT'], ['R2IN', 'IN'],
      ['R2OUT', 'OUT'], ['T2IN', 'IN'], ['T1IN', 'IN'], ['R1OUT', 'OUT'],
      ['R1IN', 'IN'], ['T1OUT', 'OUT'], ['GND', 'GND'], ['VCC', 'VCC'],
    ]),
  },
  IC_PCF8574: {
    type: 'IC_PCF8574',
    name: 'PCF8574 I2C 8-Bit I/O Expander',
    shortName: 'PCF8574',
    category: 'mcu',
    placement: 'dip',
    description: '16-pin DIP I2C-bus remote 8-bit GPIO expander (P0..P7 + INT + SCL/SDA)',
    pinCount: 16,
    isDipIc: true,
    pins: makePins([
      ['A0', 'IN'], ['A1', 'IN'], ['A2', 'IN'], ['P0', 'IO'],
      ['P1', 'IO'], ['P2', 'IO'], ['P3', 'IO'], ['VSS', 'GND'],
      ['P4', 'IO'], ['P5', 'IO'], ['P6', 'IO'], ['P7', 'IO'],
      ['INT', 'OUT'], ['SCL', 'IN'], ['SDA', 'IO'], ['VDD', 'VCC'],
    ]),
  },
  IC_ATTINY85: {
    type: 'IC_ATTINY85',
    name: 'ATtiny85 8-Bit AVR Microcontroller',
    shortName: 'ATtiny85',
    category: 'mcu',
    placement: 'dip',
    description: '8-pin DIP programmable AVR MCU (PB0..PB5, Reset, VCC/GND)',
    pinCount: 8,
    isDipIc: true,
    pins: makePins([
      ['PB5/RST', 'IN'], ['PB3', 'IO'], ['PB4', 'IO'], ['GND', 'GND'],
      ['PB0/MOSI', 'OUT'], ['PB1/MISO', 'OUT'], ['PB2/SCK', 'IO'], ['VCC', 'VCC'],
    ]),
  },
  BARGRAPH_10SEG: {
    type: 'BARGRAPH_10SEG',
    name: '10-Segment LED Bar Graph',
    shortName: '10-Bar LED',
    category: 'diode_led',
    placement: 'dip',
    description: '20-pin DIP 10-element LED VU/level meter (Anodes L1..L10 left, Cathodes K1..K10 right)',
    pinCount: 20,
    isDipIc: true,
    pins: makePins([
      ['A1', 'ANODE'], ['A2', 'ANODE'], ['A3', 'ANODE'], ['A4', 'ANODE'], ['A5', 'ANODE'],
      ['A6', 'ANODE'], ['A7', 'ANODE'], ['A8', 'ANODE'], ['A9', 'ANODE'], ['A10', 'ANODE'],
      ['K10', 'CATHODE'], ['K9', 'CATHODE'], ['K8', 'CATHODE'], ['K7', 'CATHODE'], ['K6', 'CATHODE'],
      ['K5', 'CATHODE'], ['K4', 'CATHODE'], ['K3', 'CATHODE'], ['K2', 'CATHODE'], ['K1', 'CATHODE'],
    ]),
  },
  SENSOR_ACS712: {
    type: 'SENSOR_ACS712',
    name: 'ACS712 Hall Current Sensor (±5A/20A)',
    shortName: 'ACS712',
    category: 'sensor',
    placement: 'breadboard',
    description: 'Hall-effect linear current sensor module (VCC, OUT 2.5V+185mV/A, GND)',
    pinCount: 3,
    isDipIc: false,
    pins: makePins([['VCC', 'VCC'], ['OUT', 'OUT'], ['GND', 'GND']]),
  },
  CUSTOM_IC: {
    type: 'CUSTOM_IC',
    name: 'Custom IC',
    shortName: 'CUSTOM',
    category: 'logic74',
    placement: 'dip',
    description: 'User-defined DIP or SMD IC (4–40 pins) with customizable pin names',
    pinCount: 8,
    isDipIc: true,
    pins: makePins([
      ['P1', 'IO'], ['P2', 'IO'], ['P3', 'IO'], ['P4', 'GND'],
      ['P5', 'IO'], ['P6', 'IO'], ['P7', 'IO'], ['P8', 'VCC'],
    ]),
  },
};

export const COMPONENT_CATALOG: Record<ComponentType, ComponentCatalogItem> = {
  ...EXTENDED_CATALOG,
  ...KIT_ECOSYSTEM_CATALOG,
  ...BASE_CATALOG,
} as Record<ComponentType, ComponentCatalogItem>;

export interface ProtoBoardCatalogPreset {
  variant: ProtoBoardVariant;
  name: string;
  shortName: string;
  description: string;
  defaultConfig: ProtoBoardConfig;
}

export const PROTOBOARD_VARIANTS: ProtoBoardCatalogPreset[] = [
  {
    variant: 'breadboard',
    name: 'Solderless Breadboard (830)',
    shortName: 'Breadboard',
    description: 'ABS 830-tie-point solderless board with 5-hole terminal strips & dual +/- power rails',
    defaultConfig: {
      variant: 'breadboard',
      size: '7x9',
      cols: 10,
      rows: 30,
      substrateColor: 'white',
      padPlating: 'tin',
      silkscreenLabel: 'PROTOLAB-830',
    },
  },
  {
    variant: 'perma_830',
    name: 'Full-Size Perma-Proto (830 Tie-Points)',
    shortName: 'Perma 830',
    description: '60 rows × 10 cols double-sided FR-4 PCB with DIP center trench, dual +/- rails & mounting holes',
    defaultConfig: {
      variant: 'perma_830',
      size: '10x15',
      cols: 10,
      rows: 60,
      substrateColor: 'black',
      padPlating: 'gold',
      silkscreenLabel: 'PERMA-830 ENIG',
    },
  },
  {
    variant: 'perma_400',
    name: 'Half-Size Perma-Proto (400 Tie-Points)',
    shortName: 'Perma 400',
    description: '30 rows × 10 cols half-size permanent breadboard PCB with outer +/- power rails',
    defaultConfig: {
      variant: 'perma_400',
      size: '7x9',
      cols: 10,
      rows: 30,
      substrateColor: 'black',
      padPlating: 'gold',
      silkscreenLabel: 'PERMA-400',
    },
  },
  {
    variant: 'perma_170',
    name: 'Quarter-Size Perma-Proto (170 Tie-Points)',
    shortName: 'Perma 170',
    description: 'Compact 17 rows × 10 cols permanent PCB without power rails for sub-circuits',
    defaultConfig: {
      variant: 'perma_170',
      size: '5x7',
      cols: 10,
      rows: 17,
      substrateColor: 'blue',
      padPlating: 'gold',
      silkscreenLabel: 'PERMA-170',
    },
  },
  {
    variant: 'perma_mint',
    name: 'Mint-Tin Enclosure Perma-Proto',
    shortName: 'Mint-Tin',
    description: 'Rounded-edge enclosure-fit PCB with side mounting slots for standard tins',
    defaultConfig: {
      variant: 'perma_mint',
      size: '5x7',
      cols: 10,
      rows: 26,
      substrateColor: 'fr4-green',
      padPlating: 'gold',
      silkscreenLabel: 'MINT-TIN PROTO',
    },
  },
  {
    variant: 'busboard_3hole',
    name: '3-Hole BusBoard Protoboard',
    shortName: '3-Hole Bus',
    description: 'Pad-per-row matrix grouping adjacent columns into 3-hole connected solder strips',
    defaultConfig: {
      variant: 'busboard_3hole',
      size: '7x9',
      cols: 24,
      rows: 30,
      substrateColor: 'blue',
      padPlating: 'tin',
      silkscreenLabel: 'BUSBOARD-3H',
    },
  },
  {
    variant: 'busboard_2hole',
    name: '2-Hole BusBoard Protoboard',
    shortName: '2-Hole Bus',
    description: '2-hole paired pad strips ideal for dense SMD-to-DIP and resistor-pair wiring',
    defaultConfig: {
      variant: 'busboard_2hole',
      size: '7x9',
      cols: 24,
      rows: 30,
      substrateColor: 'red',
      padPlating: 'tin',
      silkscreenLabel: 'BUSBOARD-2H',
    },
  },
  {
    variant: 'phenolic_breadboard',
    name: 'Phenolic Breadboard Combo 9×15 cm (5-Hole + Isolated)',
    shortName: 'Phenolic 9×15 Combo',
    description: 'Classic amber phenolic 32×48 board with white 5×5 top grid, 5-hole vertical copper strips, alternating isolated pad rows & edge fingers',
    defaultConfig: {
      variant: 'phenolic_breadboard',
      size: '9x15',
      cols: 32,
      rows: 48,
      substrateColor: 'phenolic-brown',
      padPlating: 'copper',
      silkscreenLabel: '09cm*15cm-5',
    },
  },
  {
    variant: 'phenolic_perf',
    name: 'Single-Sided Phenolic Perfboard (Isolated Pads)',
    shortName: 'Phenolic Isolated',
    description: 'Amber-brown phenolic substrate with isolated round copper pads on bottom & 5×5 silkscreen coordinate grid',
    defaultConfig: {
      variant: 'phenolic_perf',
      size: '9x15',
      cols: 32,
      rows: 48,
      substrateColor: 'phenolic-brown',
      padPlating: 'copper',
      silkscreenLabel: '09cm*15cm',
    },
  },
  {
    variant: 'phenolic_tripad',
    name: 'Phenolic TriPad Board (3-Hole Strips)',
    shortName: 'Phenolic 3-Hole',
    description: 'Amber phenolic copper board grouped into 3-hole connected solder islands without needing track cuts',
    defaultConfig: {
      variant: 'phenolic_tripad',
      size: '7x9',
      cols: 24,
      rows: 30,
      substrateColor: 'phenolic-brown',
      padPlating: 'copper',
      silkscreenLabel: 'TRIPAD-3H',
    },
  },
  {
    variant: 'fr4_proto',
    name: 'Double-Sided Fiberglass Protoboard (FR-4)',
    shortName: 'FR-4 Double',
    description: 'Matte fiberglass PCB with plated through-holes (PTH) on top & bottom and coordinate silkscreen',
    defaultConfig: {
      variant: 'fr4_proto',
      size: '7x9',
      cols: 24,
      rows: 30,
      substrateColor: 'fr4-green',
      padPlating: 'tin',
      silkscreenLabel: 'FR-4 PTH',
    },
  },
  {
    variant: 'stripboard',
    name: 'Stripboard (Veroboard)',
    shortName: 'Veroboard',
    description: 'Continuous horizontal copper tracks on bottom side; use Track Cutter tool to break traces',
    defaultConfig: {
      variant: 'stripboard',
      size: '7x9',
      cols: 24,
      rows: 30,
      substrateColor: 'phenolic-brown',
      padPlating: 'copper',
      silkscreenLabel: 'VERO-STRIP',
    },
  },
  {
    variant: 'perma_proto',
    name: 'Solderable Breadboard (Perma-Proto 30)',
    shortName: 'Perma-Proto',
    description: 'Gold-plated FR-4 PCB replicating standard breadboard 5-hole strips & +/- power rails',
    defaultConfig: {
      variant: 'perma_proto',
      size: '7x9',
      cols: 10,
      rows: 30,
      substrateColor: 'black',
      padPlating: 'gold',
      silkscreenLabel: 'PERMA-PROTO',
    },
  },
];

export function getCatalogForComponent(comp: BreadboardComponent): ComponentCatalogItem {
  const base = COMPONENT_CATALOG[comp.type];
  if (comp.type === 'CUSTOM_IC' && comp.props.customIcSpec) {
    const spec = comp.props.customIcSpec;
    const pins: PinDefinition[] = spec.pins.map((p, idx) => {
      const upper = (p.name || `P${idx + 1}`).toUpperCase();
      const roleMap: Record<string, PinDefinition['role']> = {
        power: 'VCC',
        ground: 'GND',
        input: 'IN',
        output: 'OUT',
        io: 'IO',
        analog: 'IO',
        nc: 'IO',
      };
      let role: PinDefinition['role'] = roleMap[p.role] ?? 'IO';
      if (upper === 'VCC' || upper === 'VDD' || upper === '+5V') role = 'VCC';
      if (upper === 'GND' || upper === 'VSS') role = 'GND';
      return { index: idx, name: p.name || `P${idx + 1}`, role };
    });
    return {
      ...base,
      name: spec.title || 'Custom IC',
      shortName: spec.title || 'CUSTOM',
      pinCount: Math.max(4, spec.pinCount),
      isDipIc: true,
      pins,
    };
  }
  return base;
}

export const WIRE_COLORS = [
  { name: 'Red', hex: '#EF4444' },
  { name: 'Black', hex: '#334155' },
  { name: 'Yellow', hex: '#EAB308' },
  { name: 'Green', hex: '#22C55E' },
  { name: 'Blue', hex: '#3B82F6' },
  { name: 'Orange', hex: '#F97316' },
  { name: 'Purple', hex: '#8B5CF6' },
  { name: 'White', hex: '#E2E8F0' },
  { name: 'Brown', hex: '#92400E' },
  { name: 'Gray', hex: '#94A3B8' },
];

export const RESISTOR_PRESETS = [100, 220, 330, 470, 1000, 2200, 4700, 10000, 47000, 100000];

const DIGIT_COLORS = [
  '#111827', // 0 Black
  '#78350F', // 1 Brown
  '#DC2626', // 2 Red
  '#EA580C', // 3 Orange
  '#EAB308', // 4 Yellow
  '#16A34A', // 5 Green
  '#2563EB', // 6 Blue
  '#7C3AED', // 7 Violet
  '#64748B', // 8 Gray
  '#F8FAFC', // 9 White
];

const MULT_COLORS: Record<number, string> = {
  '-2': '#CBD5E1',
  '-1': '#D4AF37',
  0: '#111827',
  1: '#78350F',
  2: '#DC2626',
  3: '#EA580C',
  4: '#EAB308',
  5: '#16A34A',
  6: '#2563EB',
  7: '#7C3AED',
};

export function getResistorColorBands(ohms: number, mode: ResistorBandMode = '4-band'): string[] {
  const clamped = Math.max(1, Math.min(10_000_000, ohms));
  if (mode === '5-band') {
    const exp = Math.floor(Math.log10(clamped));
    const sig = Math.round(clamped / Math.pow(10, exp - 2));
    const d1 = Math.floor(sig / 100) % 10;
    const d2 = Math.floor(sig / 10) % 10;
    const d3 = sig % 10;
    const mult = Math.max(-2, Math.min(7, exp - 2));
    return [
      DIGIT_COLORS[d1] ?? DIGIT_COLORS[1],
      DIGIT_COLORS[d2] ?? DIGIT_COLORS[0],
      DIGIT_COLORS[d3] ?? DIGIT_COLORS[0],
      MULT_COLORS[mult] ?? '#111827',
      '#78350F',
    ];
  }

  const exp = Math.floor(Math.log10(clamped));
  const sig = Math.round(clamped / Math.pow(10, exp - 1));
  const d1 = Math.floor(sig / 10) % 10;
  const d2 = sig % 10;
  const mult = Math.max(-2, Math.min(7, exp - 1));
  return [
    DIGIT_COLORS[d1] ?? DIGIT_COLORS[1],
    DIGIT_COLORS[d2] ?? DIGIT_COLORS[0],
    MULT_COLORS[mult] ?? '#111827',
    '#D4AF37',
  ];
}

export const RESISTOR_BANDS: Record<number, [string, string, string, string]> = {
  220: ['#DC2626', '#DC2626', '#78350F', '#D4AF37'],
  330: ['#EA580C', '#EA580C', '#78350F', '#D4AF37'],
  1000: ['#78350F', '#111827', '#DC2626', '#D4AF37'],
  10000: ['#78350F', '#111827', '#EA580C', '#D4AF37'],
};

export function formatOhms(ohms: number): string {
  if (ohms >= 1_000_000) {
    const m = ohms / 1_000_000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}MΩ`;
  }
  if (ohms >= 1000) {
    const k = ohms / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}kΩ`;
  }
  return `${Math.round(ohms)}Ω`;
}

export function formatCapacitance(farads: number): string {
  if (farads >= 1e-6) {
    const uf = farads * 1e6;
    return `${uf >= 10 ? Math.round(uf) : uf.toFixed(1)}µF`;
  }
  if (farads >= 1e-9) {
    const nf = farads * 1e9;
    return `${nf >= 10 ? Math.round(nf) : nf.toFixed(1)}nF`;
  }
  return `${Math.round(farads * 1e12)}pF`;
}

export function formatInductance(henries: number): string {
  if (henries >= 1e-3) {
    const mh = henries * 1e3;
    return `${mh >= 10 ? Math.round(mh) : mh.toFixed(1)}mH`;
  }
  return `${Math.round(henries * 1e6)}µH`;
}

export const LED_COLORS = {
  red: { body: '#EF4444', glow: '#FCA5A5', vf: 2.0, wavelengthNm: 635 },
  green: { body: '#22C55E', glow: '#86EFAC', vf: 2.1, wavelengthNm: 525 },
  yellow: { body: '#EAB308', glow: '#FDE047', vf: 2.1, wavelengthNm: 585 },
  blue: { body: '#3B82F6', glow: '#93C5FD', vf: 3.1, wavelengthNm: 465 },
} as const;

export function wavelengthToHex(nm: number): string {
  const w = Math.max(390, Math.min(700, nm));
  let r = 0;
  let g = 0;
  let b = 0;
  if (w >= 390 && w < 440) {
    r = -(w - 440) / (440 - 390);
    g = 0;
    b = 1;
  } else if (w >= 440 && w < 490) {
    r = 0;
    g = (w - 440) / (490 - 440);
    b = 1;
  } else if (w >= 490 && w < 510) {
    r = 0;
    g = 1;
    b = -(w - 510) / (510 - 490);
  } else if (w >= 510 && w < 580) {
    r = (w - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (w >= 580 && w < 645) {
    r = 1;
    g = -(w - 645) / (645 - 580);
    b = 0;
  } else {
    r = 1;
    g = 0;
    b = 0;
  }
  const toHex = (c: number) => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function getEffectiveLedVisual(props: BreadboardComponent['props'] = {}): {
  body: string;
  glow: string;
  vf: number;
} {
  const base = LED_COLORS[props.ledColor ?? 'red'];
  const customHex = props.ledCustomHex;
  const body = customHex && /^#[0-9A-Fa-f]{6}$/.test(customHex)
    ? customHex
    : typeof props.wavelengthNm === 'number'
    ? wavelengthToHex(props.wavelengthNm)
    : base.body;
  const vf = typeof props.forwardVoltageV === 'number' && props.forwardVoltageV > 0.5
    ? props.forwardVoltageV
    : base.vf;
  return { body, glow: customHex || props.wavelengthNm ? body : base.glow, vf };
}
