export type McadPresetId =
  | 'rover_4wd'
  | 'quadcopter_x'
  | 'snap_box'
  | 'robot_arm_4dof'
  | 'rocket'
  | 'rov_sub'
  | 'f1_car'
  | 'weather_station';

export type FilamentMaterial = 'PLA' | 'PETG' | 'ABS' | 'CARBON_FIBER';
export type McadLidType = 'hinged' | 'snap' | 'screw';
export type McadVentPattern = 'none' | 'slots' | 'hex';

export interface McadLayerVisibility {
  base: boolean;
  lid: boolean;
  standoffs: boolean;
  cutouts: boolean;
  pcb: boolean;
}

export type McadCutoutType =
  | 'usb_b'
  | 'ultrasonic_hcsr04'
  | 'motor_shaft'
  | 'display_window'
  | 'power_switch'
  | 'vent_louvers';

export interface McadCutoutSpec {
  id: string;
  type: McadCutoutType;
  label: string;
  face: 'front' | 'back' | 'left' | 'right' | 'top';
  offsetU?: number; // -1..1 normalized position along face width
  offsetV?: number; // -1..1 normalized position along face height/depth
  widthMm?: number;
  heightMm?: number;
}

export interface McadDesignSpec {
  presetId: McadPresetId;
  name: string;
  nameAr: string;
  cavityLengthMm: number;
  cavityWidthMm: number;
  cavityHeightMm: number;
  wallThicknessMm: number;
  cornerRadiusMm?: number;
  standoffHeightMm?: number;
  lidType?: McadLidType;
  ventPattern?: McadVentPattern;
  layerVisibility?: McadLayerVisibility;
  filamentMaterial: FilamentMaterial;
  filamentColor: string;
  explodedFactor: number; // 0..1
  xrayMode: boolean;
  lidOpenDeg?: number; // 0..115 hinged lid preview angle
  clipAxis?: 'none' | 'x' | 'y' | 'z';
  clipOffsetPct?: number; // -100..100
  showCircuitInside?: boolean;
  cutouts: McadCutoutSpec[];
  customNotes?: string;
}

export interface McadFitIssue {
  id: string;
  severity: 'ok' | 'warning' | 'critical';
  code: 'dimensional_clearance' | 'height_clash' | 'missing_cutout' | 'mount_ready';
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
}

export interface McadFitReport {
  compatibilityPct: number;
  boardWidthMm: number;
  boardLengthMm: number;
  tallestPartMm: number;
  tallestPartName: string;
  requiredCutouts: McadCutoutType[];
  issues: McadFitIssue[];
  canAutoFix: boolean;
}
