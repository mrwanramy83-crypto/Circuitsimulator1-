import { ComponentType, LedColor, PcbSolderMaskColor } from './circuit';

export type EnclosureFilamentMaterial = 'PLA' | 'PETG' | 'ABS' | 'CARBON_FIBER';
export type EnclosureLidType = 'snap' | 'screw' | 'hinged';
export type EnclosureVentPattern = 'none' | 'slots' | 'hex';
export type EnclosurePresetId =
  | 'snap_box'
  | 'rover_4wd'
  | 'quadcopter_x'
  | 'robot_arm_4dof'
  | 'rocket'
  | 'rov_sub'
  | 'f1_car'
  | 'weather_station';

export interface EnclosureCutoutSpec {
  id: string;
  type: string;
  label: string;
  face: 'front' | 'back' | 'left' | 'right' | 'top';
  offsetU: number;
  offsetV: number;
}

export type BuilderStageId = 'prototype' | 'breadboard' | 'simulate' | 'bom' | 'pcb' | 'flash';

export type TargetMcuChoice = 'auto' | 'ESP32' | 'ARDUINO_UNO' | 'ARDUINO_NANO' | 'ESP8266' | 'RPI_PICO';

export type FlashBoardTarget =
  | 'esp32'
  | 'esp32c3'
  | 'esp32s3'
  | 'esp8266'
  | 'arduino_uno'
  | 'arduino_nano'
  | 'rpi_pico';

export interface BlueprintPartSpec {
  /** Stable short reference used by wires inside this blueprint (e.g. "mcu", "oled", "r1", "led1") */
  refId: string;
  /** Designator prefix or label (e.g. "U1", "R1", "D1") */
  label: string;
  /** Must match a valid simulator ComponentType */
  type: ComponentType;
  /** Breadboard anchor ("0:C10", "0:E8") or workspace coordinates ("ws:418,44") */
  anchorHole: string;
  /** Human-readable role in this device */
  purpose: string;
  purposeAr?: string;
  resistance?: number;
  capacitanceF?: number;
  ledColor?: LedColor;
  supplyVoltage?: number;
  frequencyHz?: number;
  orientation?: 'vertical' | 'horizontal';
  span?: number;
  lcdText?: string;
  /** Optional sensor defaults for immediate simulation preview */
  tempC?: number;
  humidityPct?: number;
  distanceCm?: number;
  gasLevelPct?: number;
  soilMoisturePct?: number;
  /** Optional override for real-world part number when AI recommends a specific variant */
  suggestedMpn?: string;
  suggestedLcsc?: string;
}

export interface BlueprintWireSpec {
  /** Either "<refId>:<pinIndexOrName>" or a raw breadboard hole like "0:L+1" */
  from: string;
  /** Either "<refId>:<pinIndexOrName>" or a raw breadboard hole like "0:L-1" */
  to: string;
  /** Hex wire color (#EF4444 power, #334155 GND, etc.) */
  color: string;
  /** Short signal label (e.g. "3V3", "GND", "I2C SDA", "GPIO2") */
  label: string;
  /** Phase grouping for guided breadboard assembly */
  phase: 'power' | 'bus' | 'signal';
}

export interface BlueprintPcbSpec {
  widthMm: number;
  heightMm: number;
  layers: 2 | 4;
  solderMask: PcbSolderMaskColor;
  notes: string;
  notesAr?: string;
}

export interface BlueprintEnclosureSpec {
  presetId: EnclosurePresetId;
  name: string;
  nameAr: string;
  cavityLengthMm: number;
  cavityWidthMm: number;
  cavityHeightMm: number;
  wallThicknessMm: number;
  lidType: EnclosureLidType;
  ventPattern: EnclosureVentPattern;
  filamentMaterial: EnclosureFilamentMaterial;
  filamentColor: string;
  cutouts: EnclosureCutoutSpec[];
  notes: string;
  notesAr?: string;
}

export interface BlueprintTestCheck {
  id: string;
  title: string;
  titleAr?: string;
  expected: string;
  expectedAr?: string;
}

export interface BlueprintBuildStepNote {
  phase: string;
  title: string;
  titleAr?: string;
  instruction: string;
  instructionAr?: string;
  whyItMatters: string;
  whyItMattersAr?: string;
}

export interface HardwareBlueprint {
  id: string;
  source: 'ai' | 'curated' | 'studio';
  prompt: string;
  name: string;
  nameAr: string;
  tagline: string;
  taglineAr: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedBuildMinutes: number;
  logicVoltageV: 3.3 | 5;
  estimatedCurrentMa: number;
  architectureSummary: string;
  architectureSummaryAr: string;
  keyHighlights: string[];
  keyHighlightsAr: string[];
  primaryMcu: ComponentType;
  flashTarget: FlashBoardTarget;
  firmwareLanguage: 'cpp' | 'micropython';
  firmwareCode: string;
  firmwareNotes: string;
  firmwareNotesAr: string;
  parts: BlueprintPartSpec[];
  wires: BlueprintWireSpec[];
  customStepNotes?: BlueprintBuildStepNote[];
  pcb: BlueprintPcbSpec;
  enclosure: BlueprintEnclosureSpec;
  testPlan: BlueprintTestCheck[];
  createdAt: number;
}
