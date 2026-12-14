import { COMPONENT_CATALOG } from '../data/components';
import { getBoardCount, resolveBoardConfig } from './breadboard';
import { CircuitProject, ComponentType } from '../types/circuit';
import { McadCutoutSpec, McadCutoutType, McadDesignSpec, McadFitIssue, McadFitReport } from '../types/mcad';

const CUTOUT_DEFS: Record<McadCutoutType, Omit<McadCutoutSpec, 'id'>> = {
  usb_b: { type: 'usb_b', label: 'Arduino USB-B / Power Jack', face: 'back' },
  ultrasonic_hcsr04: { type: 'ultrasonic_hcsr04', label: 'HC-SR04 Twin Ultrasonic Eyes', face: 'front' },
  motor_shaft: { type: 'motor_shaft', label: 'TT / DC Motor Axle Pass-through', face: 'left' },
  display_window: { type: 'display_window', label: '7-Seg / OLED / LCD Top Bezel', face: 'top' },
  power_switch: { type: 'power_switch', label: 'Battery / Toggle Switch Access', face: 'right' },
  vent_louvers: { type: 'vent_louvers', label: 'Thermal Airflow Louvers', face: 'left' },
};

const COMPONENT_HEIGHT_MM: Partial<Record<ComponentType, number>> = {
  BATTERY_9V: 27,
  BATTERY_INDICATOR: 14,
  HOLDER_18650_2X: 22,
  DC_POWER_SUPPLY: 34,
  STEPPER_NEMA17: 42,
  SERVO_MOTOR: 32,
  MG996R_SERVO: 40,
  CAP_ELECTROLYTIC: 18,
  SEVEN_SEG: 15,
  BARGRAPH_10SEG: 12,
  LCD_16X2: 18,
  OLED_DISPLAY: 14,
  POTENTIOMETER: 20,
  ARDUINO_UNO: 17,
  ARDUINO_MEGA: 17,
  SENSOR_HCSR04: 20,
  RELAY_1CH: 19,
  WATER_PUMP: 34,
  SOLENOID_LOCK: 28,
  MOSFET_N: 18,
  SCR_TRIAC: 18,
  SCREW_TERMINAL_2P: 14,
  BRIDGE_RECTIFIER: 10,
  CRYSTAL_16MHZ: 13,
  FREQ_COUNTER: 24,
};

export function measureCircuitEnvelope(project: CircuitProject): {
  boardWidthMm: number;
  boardLengthMm: number;
  tallestPartMm: number;
  tallestPartName: string;
  requiredCutouts: McadCutoutType[];
} {
  const cfg = resolveBoardConfig(project.protoConfig, project.boardStyle);
  const count = getBoardCount(project.boardCount ?? project.dualBoard);
  // Standard 830-pt breadboard ~165mm x 55mm; multi-boards stack along width
  const singleLengthMm = Math.max(82, Math.round(cfg.rows * 2.54 + 14));
  const singleWidthMm = Math.max(54, Math.round(cfg.cols * 2.54 + 28));
  const totalWidthMm = singleWidthMm * count + (count > 1 ? (count - 1) * 8 : 0);

  const hasMcu = project.components.some((c) => COMPONENT_CATALOG[c.type]?.category === 'mcu');
  const hasHcsr04 = project.components.some((c) => c.type === 'SENSOR_HCSR04');
  const hasMotors = project.components.some((c) =>
    ['TT_GEAR_MOTOR', 'DC_MOTOR', 'STEPPER_NEMA17', 'STEPPER_28BYJ48', 'ROBOT_WHEEL'].includes(c.type)
  );
  const hasDisplay = project.components.some((c) =>
    ['SEVEN_SEG', 'BARGRAPH_10SEG', 'OLED_DISPLAY', 'LCD_16X2', 'LCD_20X4_I2C'].includes(c.type)
  );
  const hasBatteryOrSwitch = project.components.some((c) =>
    ['BATTERY_9V', 'HOLDER_18650_2X', 'SLIDE_SWITCH', 'ROCKER_SWITCH', 'SCREW_TERMINAL_2P'].includes(c.type)
  );

  let boardLengthMm = singleLengthMm;
  let boardWidthMm = totalWidthMm;
  if (hasMcu) {
    boardLengthMm = Math.max(boardLengthMm, 165);
    boardWidthMm += 58; // workspace Arduino clearance beside breadboard
  }

  let tallestPartMm = project.wires.length > 0 ? 18 : 12; // Jumper wire arc height (~18mm)
  let tallestPartName = project.wires.length > 0 ? 'Jumper Wire Arcs' : 'Breadboard Header';

  for (const comp of project.components) {
    const h = COMPONENT_HEIGHT_MM[comp.type] ?? 14;
    if (h > tallestPartMm) {
      tallestPartMm = h;
      tallestPartName = COMPONENT_CATALOG[comp.type]?.shortName ?? comp.type;
    }
  }

  const requiredCutouts: McadCutoutType[] = [];
  if (hasMcu) requiredCutouts.push('usb_b');
  if (hasHcsr04) requiredCutouts.push('ultrasonic_hcsr04');
  if (hasMotors) requiredCutouts.push('motor_shaft');
  if (hasDisplay) requiredCutouts.push('display_window');
  if (hasBatteryOrSwitch) requiredCutouts.push('power_switch');

  return {
    boardWidthMm,
    boardLengthMm,
    tallestPartMm,
    tallestPartName,
    requiredCutouts,
  };
}

export function analyzeMcadFitToCircuit(
  spec: McadDesignSpec,
  project: CircuitProject
): McadFitReport {
  const env = measureCircuitEnvelope(project);
  const issues: McadFitIssue[] = [];
  let penalty = 0;

  // 1. Planar X/Z Dimensional Clearance (support rotated orientation too)
  const fitsNormal =
    spec.cavityLengthMm >= env.boardLengthMm + 6 && spec.cavityWidthMm >= env.boardWidthMm + 6;
  const fitsRotated =
    spec.cavityLengthMm >= env.boardWidthMm + 6 && spec.cavityWidthMm >= env.boardLengthMm + 6;

  if (!fitsNormal && !fitsRotated) {
    penalty += 38;
    issues.push({
      id: 'issue_footprint',
      severity: 'critical',
      code: 'dimensional_clearance',
      titleEn: 'Board Footprint Exceeds Cavity Bay',
      titleAr: 'أبعاد الدائرة تتجاوز تجويف الهيكل الداخلي',
      detailEn: `Circuit requires ${env.boardLengthMm + 6}×${env.boardWidthMm + 6}mm, while cavity is ${spec.cavityLengthMm}×${spec.cavityWidthMm}mm.`,
      detailAr: `تحتاج الدائرة إلى ${env.boardLengthMm + 6}×${env.boardWidthMm + 6} مم، بينما التجويف الحالي ${spec.cavityLengthMm}×${spec.cavityWidthMm} مم.`,
    });
  } else {
    issues.push({
      id: 'ok_footprint',
      severity: 'ok',
      code: 'mount_ready',
      titleEn: 'Planar Mounting Clearance OK',
      titleAr: 'خلوص التركيب الأفقي (الطول × العرض) سليم',
      detailEn: `${spec.cavityLengthMm}×${spec.cavityWidthMm}mm clears ${env.boardLengthMm}×${env.boardWidthMm}mm board footprint.`,
      detailAr: `المساحة ${spec.cavityLengthMm}×${spec.cavityWidthMm} مم تستوعب الدائرة بأمان.`,
    });
  }

  // 2. Vertical Z Height & Jumper Wire Clearance
  const requiredHeightMm = env.tallestPartMm + 10;
  if (spec.cavityHeightMm < requiredHeightMm) {
    const deficit = Math.round(requiredHeightMm - spec.cavityHeightMm);
    penalty += deficit > 12 ? 30 : 18;
    issues.push({
      id: 'issue_height',
      severity: deficit > 12 ? 'critical' : 'warning',
      code: 'height_clash',
      titleEn: `Vertical Clash with ${env.tallestPartName}`,
      titleAr: `تعارض ارتفاع مع (${env.tallestPartName})`,
      detailEn: `Need ≥${requiredHeightMm}mm internal height (+10mm wire arc margin); currently ${spec.cavityHeightMm}mm.`,
      detailAr: `يلزم ارتفاع داخلي لا يقل عن ${requiredHeightMm} مم لتجنب سحق الأسلاك والبطارية (الحالي ${spec.cavityHeightMm} مم).`,
    });
  } else {
    issues.push({
      id: 'ok_height',
      severity: 'ok',
      code: 'mount_ready',
      titleEn: 'Component & Wire Arc Clearance OK',
      titleAr: 'ارتفاع الغطاء مناسب للقطع والأسلاك',
      detailEn: `${spec.cavityHeightMm}mm accommodates ${env.tallestPartName} (${env.tallestPartMm}mm).`,
      detailAr: `الارتفاع ${spec.cavityHeightMm} مم يستوعب أعلى قطعة (${env.tallestPartMm} مم).`,
    });
  }

  // 3. External Port & Sensor Cutouts Alignment
  const activeCutoutTypes = new Set(spec.cutouts.map((c) => c.type));
  const missingCutouts = env.requiredCutouts.filter((req) => !activeCutoutTypes.has(req));

  for (const missing of missingCutouts) {
    penalty += 11;
    const def = CUTOUT_DEFS[missing];
    issues.push({
      id: `cutout_${missing}`,
      severity: 'warning',
      code: 'missing_cutout',
      titleEn: `Missing Cutout: ${def.label}`,
      titleAr: `فتحة مفقودة: ${def.label}`,
      detailEn: `Active circuit includes hardware requiring a ${def.face} panel opening.`,
      detailAr: `تحتوي الدائرة على قطعة تتطلب فتح منفذ خارجي في الواجهة (${def.face}).`,
    });
  }

  if (missingCutouts.length === 0 && env.requiredCutouts.length > 0) {
    issues.push({
      id: 'ok_cutouts',
      severity: 'ok',
      code: 'mount_ready',
      titleEn: 'All Port & Sensor Cutouts Aligned',
      titleAr: 'جميع فتحات المنافذ والحساسات متطابقة',
      detailEn: `${env.requiredCutouts.length} hardware openings aligned with chassis faces.`,
      detailAr: `جميع الفتحات المطلوبة (${env.requiredCutouts.length}) مدمجة في الغلاف.`,
    });
  }

  const compatibilityPct = Math.max(12, Math.min(100, Math.round(100 - penalty)));
  return {
    compatibilityPct,
    boardWidthMm: env.boardWidthMm,
    boardLengthMm: env.boardLengthMm,
    tallestPartMm: env.tallestPartMm,
    tallestPartName: env.tallestPartName,
    requiredCutouts: env.requiredCutouts,
    issues,
    canAutoFix: compatibilityPct < 100,
  };
}

export function autoAdjustMcadToCircuit(
  spec: McadDesignSpec,
  project: CircuitProject
): McadDesignSpec {
  const env = measureCircuitEnvelope(project);
  const existing = new Map(spec.cutouts.map((c) => [c.type, c]));

  for (const req of env.requiredCutouts) {
    if (!existing.has(req)) {
      const def = CUTOUT_DEFS[req];
      existing.set(req, {
        id: `auto_${req}`,
        type: req,
        label: def.label,
        face: def.face,
      });
    }
  }

  return {
    ...spec,
    cavityLengthMm: Math.max(spec.cavityLengthMm, env.boardLengthMm + 16),
    cavityWidthMm: Math.max(spec.cavityWidthMm, env.boardWidthMm + 14),
    cavityHeightMm: Math.max(spec.cavityHeightMm, env.tallestPartMm + 16),
    cutouts: Array.from(existing.values()),
  };
}
