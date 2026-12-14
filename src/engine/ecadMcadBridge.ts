import { COMPONENT_CATALOG } from '../data/components';
import { CircuitProject, SimulationSnapshot } from '../types/circuit';
import {
  FilamentMaterial,
  McadCutoutSpec,
  McadCutoutType,
  McadDesignSpec,
  McadLidType,
  McadPresetId,
  McadVentPattern,
} from '../types/mcad';
import { measureCircuitEnvelope } from './mcadFitChecker';
import { MCAD_PRESETS } from '../components/three/mcad3D';

export interface EcadDetectedPort {
  cutoutType: McadCutoutType;
  label: string;
  recommendedFace: McadCutoutSpec['face'];
  widthMm: number;
  heightMm: number;
  reasonEn: string;
  reasonAr: string;
}

export interface EcadMountingHole {
  id: string;
  xMm: number;
  zMm: number;
  diameterMm: number;
}

export interface EcadToMcadHandoff {
  timestamp: number;
  componentCount: number;
  wireCount: number;
  boardLengthMm: number;
  boardWidthMm: number;
  tallestPartMm: number;
  tallestPartName: string;
  powerBudgetW: number;
  thermalRisk: 'low' | 'moderate' | 'high';
  recommendedPreset: McadPresetId;
  mountingHoles: EcadMountingHole[];
  detectedPorts: EcadDetectedPort[];
  ecadNotesEn: string;
  ecadNotesAr: string;
}

export interface McadAiSynthesisResult {
  nextSpec: McadDesignSpec;
  rationaleEn: string;
  rationaleAr: string;
}

/**
 * ECAD AI Analyzer: Inspects electrical components, board footprint, thermal dissipation,
 * and external interface ports to produce a structured engineering handoff for MCAD AI.
 */
export function analyzeCircuitForMcad(
  project: CircuitProject,
  snapshot?: SimulationSnapshot
): EcadToMcadHandoff {
  const env = measureCircuitEnvelope(project);
  const comps = project.components;

  const hasMotors = comps.some((c) =>
    ['TT_GEAR_MOTOR', 'DC_MOTOR', 'STEPPER_NEMA17', 'STEPPER_28BYJ48', 'L298N', 'L293D'].includes(c.type)
  );
  const hasHcsr04 = comps.some((c) => c.type === 'SENSOR_HCSR04');
  const hasWeather = comps.some((c) =>
    ['SENSOR_DHT11', 'SENSOR_DHT22', 'SENSOR_RAIN', 'SENSOR_SOIL_MOISTURE', 'LDR'].includes(c.type)
  );
  const hasMcu = comps.some((c) => COMPONENT_CATALOG[c.type]?.category === 'mcu');
  const hasDisplay = comps.some((c) =>
    ['SEVEN_SEG', 'BARGRAPH_10SEG', 'OLED_DISPLAY', 'LCD_16X2', 'LCD_20X4_I2C'].includes(c.type)
  );
  const hasPowerControl = comps.some((c) =>
    ['BATTERY_9V', 'HOLDER_18650_2X', 'SLIDE_SWITCH', 'ROCKER_SWITCH', 'TOGGLE_SWITCH', 'SCREW_TERMINAL_2P'].includes(c.type)
  );
  const hasPowerStage = comps.some((c) =>
    ['REGULATOR_7805', 'REGULATOR_7812', 'L298N', 'MOSFET_N', 'SCR_TRIAC', 'COOLING_FAN'].includes(c.type)
  );

  // Estimate thermal & power budget from simulation snapshot + component load
  const activeActs = snapshot ? Object.values(snapshot.actuators) : [];
  const resCurrentMa = snapshot
    ? Object.values(snapshot.resistors).reduce((acc, r) => acc + Math.abs(r.currentMa ?? 0), 0)
    : 0;
  const partCurrentMa = snapshot?.proteusPartStates
    ? Object.values(snapshot.proteusPartStates).reduce((acc, p) => acc + Math.abs(p.currentMa ?? 0), 0)
    : 0;
  const actCurrentMa = activeActs.reduce(
    (acc, a) => acc + (a.motorRpm ? 240 : 0) + (a.fanRpm ? 180 : 0) + (a.pumpFlowLpm ? 320 : 0),
    0
  );
  const simCurrentMa = resCurrentMa + partCurrentMa + actCurrentMa;
  const baseLoadW =
    comps.length * 0.08 +
    (hasMotors ? 3.2 : 0) +
    (hasPowerStage ? 1.4 : 0) +
    (hasDisplay ? 0.35 : 0);
  const simPowerW = (simCurrentMa / 1000) * 5.0;
  const powerBudgetW = Number(Math.max(baseLoadW, simPowerW, 0.25).toFixed(2));
  const thermalRisk: EcadToMcadHandoff['thermalRisk'] =
    powerBudgetW >= 3.5 || hasPowerStage ? 'high' : powerBudgetW >= 1.4 || hasMotors ? 'moderate' : 'low';

  const detectedPorts: EcadDetectedPort[] = [];
  if (hasMcu) {
    detectedPorts.push({
      cutoutType: 'usb_b',
      label: 'USB / UART Port',
      recommendedFace: 'back',
      widthMm: 14,
      heightMm: 11.5,
      reasonEn: 'MCU requires external USB programming & serial cable clearance.',
      reasonAr: 'المتحكم يتطلب فتحة خلفية لكابل USB والبرمجة.',
    });
  }
  if (hasHcsr04) {
    detectedPorts.push({
      cutoutType: 'ultrasonic_hcsr04',
      label: 'HC-SR04 Ultrasonic Eyes',
      recommendedFace: 'front',
      widthMm: 44,
      heightMm: 17.5,
      reasonEn: 'Ultrasonic transducers need unobstructed front acoustic apertures.',
      reasonAr: 'حساس الموجات فوق الصوتية يحتاج فتحة أمامية مزدوجة غير محجوبة.',
    });
  }
  if (hasDisplay) {
    detectedPorts.push({
      cutoutType: 'display_window',
      label: 'OLED / LCD Bezel',
      recommendedFace: 'top',
      widthMm: 48,
      heightMm: 26,
      reasonEn: 'Top acrylic window required for visual telemetry readout.',
      reasonAr: 'نافذة علوية شفافة لقراءة الشاشة أو مؤشرات LED.',
    });
  }
  if (hasMotors) {
    detectedPorts.push({
      cutoutType: 'motor_shaft',
      label: 'Motor Axle Slot',
      recommendedFace: 'left',
      widthMm: 15,
      heightMm: 15,
      reasonEn: 'Side shaft pass-through required for drive motor assembly.',
      reasonAr: 'فتحة جانبية لمحور المحرك ونقل الحركة.',
    });
  }
  if (hasPowerControl) {
    detectedPorts.push({
      cutoutType: 'power_switch',
      label: 'Main Power / Switch',
      recommendedFace: 'right',
      widthMm: 16,
      heightMm: 11,
      reasonEn: 'Right wall switch opening for safe battery power disconnect.',
      reasonAr: 'فتحة جانبية لمفتاح التشغيل أو موصل البطارية.',
    });
  }
  if (thermalRisk !== 'low') {
    detectedPorts.push({
      cutoutType: 'vent_louvers',
      label: 'Thermal Exhaust Louvers',
      recommendedFace: 'left',
      widthMm: 32,
      heightMm: 12,
      reasonEn: `${powerBudgetW}W load detected — passive side airflow louvers recommended.`,
      reasonAr: `حمل حراري (${powerBudgetW} وات) — يُنصح بفتحات تهوية جانبية لتشتيت الحرارة.`,
    });
  }

  let recommendedPreset: McadPresetId = 'snap_box';
  if (hasMotors && hasHcsr04) recommendedPreset = 'rover_4wd';
  else if (hasMotors) recommendedPreset = 'rover_4wd';
  else if (hasWeather) recommendedPreset = 'weather_station';

  const hx = Number((env.boardLengthMm * 0.42).toFixed(1));
  const hz = Number((env.boardWidthMm * 0.38).toFixed(1));
  const mountingHoles: EcadMountingHole[] = [
    { id: 'MH1', xMm: -hx, zMm: -hz, diameterMm: 3.2 },
    { id: 'MH2', xMm: hx, zMm: -hz, diameterMm: 3.2 },
    { id: 'MH3', xMm: -hx, zMm: hz, diameterMm: 3.2 },
    { id: 'MH4', xMm: hx, zMm: hz, diameterMm: 3.2 },
  ];

  const ecadNotesEn = `ECAD AI scanned ${comps.length} parts & ${project.wires.length} nets: PCB envelope ${env.boardLengthMm}×${env.boardWidthMm}mm, tallest component ${env.tallestPartName} (${env.tallestPartMm}mm), ${powerBudgetW}W thermal load (${thermalRisk}), ${detectedPorts.length} external ports.`;
  const ecadNotesAr = `حلّل ECAD AI عدد ${comps.length} عنصر و${project.wires.length} توصيلة: مساحة البوردة ${env.boardLengthMm}×${env.boardWidthMm} مم، أعلى قطعة ${env.tallestPartName} (${env.tallestPartMm} مم)، الحمل الحراري ${powerBudgetW}W (${thermalRisk})، مع ${detectedPorts.length} منافذ خارجية.`;

  return {
    timestamp: Date.now(),
    componentCount: comps.length,
    wireCount: project.wires.length,
    boardLengthMm: env.boardLengthMm,
    boardWidthMm: env.boardWidthMm,
    tallestPartMm: env.tallestPartMm,
    tallestPartName: env.tallestPartName,
    powerBudgetW,
    thermalRisk,
    recommendedPreset,
    mountingHoles,
    detectedPorts,
    ecadNotesEn,
    ecadNotesAr,
  };
}

/**
 * MCAD AI Mechanical Synthesizer: Consumes ECAD AI handoff metrics and generates
 * optimal cavity clearances, M3 standoff height, lid fastening, cooling vents, and aligned ports.
 */
export function synthesizeMcadFromEcad(
  handoff: EcadToMcadHandoff,
  currentSpec: McadDesignSpec
): McadAiSynthesisResult {
  const preset = handoff.recommendedPreset;
  const presetMeta = MCAD_PRESETS[preset];
  const cavityLengthMm = Math.max(110, Math.round(handoff.boardLengthMm + 18));
  const cavityWidthMm = Math.max(84, Math.round(handoff.boardWidthMm + 16));
  const standoffHeightMm = handoff.componentCount > 4 ? 6.5 : 5.5;
  const cavityHeightMm = Math.max(40, Math.round(handoff.tallestPartMm + standoffHeightMm + 14));
  const wallThicknessMm = handoff.thermalRisk === 'high' ? 2.6 : 2.4;
  const filamentMaterial: FilamentMaterial =
    handoff.thermalRisk === 'high' ? 'PETG' : preset === 'rover_4wd' ? 'PETG' : 'PLA';
  const lidType: McadLidType = handoff.thermalRisk === 'high' || preset === 'rover_4wd' ? 'screw' : 'hinged';
  const ventPattern: McadVentPattern =
    handoff.thermalRisk === 'high' ? 'hex' : handoff.thermalRisk === 'moderate' ? 'slots' : 'none';

  // Evenly distribute cutouts that share the same face along offsetU
  const byFaceCount: Record<string, number> = {};
  const byFaceIdx: Record<string, number> = {};
  handoff.detectedPorts.forEach((p) => {
    byFaceCount[p.recommendedFace] = (byFaceCount[p.recommendedFace] ?? 0) + 1;
  });

  const cutouts: McadCutoutSpec[] = handoff.detectedPorts.map((p, idx) => {
    const face = p.recommendedFace;
    const total = byFaceCount[face] ?? 1;
    const curIdx = byFaceIdx[face] ?? 0;
    byFaceIdx[face] = curIdx + 1;
    const offsetU = total > 1 ? Number((((curIdx / (total - 1)) - 0.5) * 0.9).toFixed(2)) : 0;
    return {
      id: `ecad_cut_${idx}_${p.cutoutType}`,
      type: p.cutoutType,
      label: p.label,
      face,
      offsetU,
      offsetV: 0,
      widthMm: p.widthMm,
      heightMm: p.heightMm,
    };
  });

  const nextSpec: McadDesignSpec = {
    ...currentSpec,
    presetId: preset,
    name: presetMeta.name,
    nameAr: presetMeta.nameAr,
    cavityLengthMm,
    cavityWidthMm,
    cavityHeightMm,
    wallThicknessMm,
    cornerRadiusMm: currentSpec.cornerRadiusMm ?? 5.5,
    standoffHeightMm,
    lidType,
    ventPattern,
    filamentMaterial,
    cutouts,
    showCircuitInside: true,
    layerVisibility: currentSpec.layerVisibility ?? {
      base: true,
      lid: true,
      standoffs: true,
      cutouts: true,
      pcb: true,
    },
  };

  const rationaleEn = `MCAD AI built "${presetMeta.name}" (${cavityLengthMm}×${cavityWidthMm}×${cavityHeightMm}mm) in ${filamentMaterial}, ${standoffHeightMm}mm M3 standoffs, ${lidType} lid, ${ventPattern} venting, and ${cutouts.length} ECAD-aligned port openings.`;
  const rationaleAr = `صمّم MCAD AI هيكل "${presetMeta.nameAr}" بأبعاد ${cavityLengthMm}×${cavityWidthMm}×${cavityHeightMm} مم بمادة ${filamentMaterial}، قواعد M3 بارتفاع ${standoffHeightMm} مم، غطاء (${lidType})، تهوية (${ventPattern})، و${cutouts.length} فتحات متوافقة مع ECAD.`;

  return { nextSpec, rationaleEn, rationaleAr };
}

/**
 * Generates an AutoCAD-compatible 2D ASCII DXF file (in millimeters) with
 * BASE_OUTLINE, LID_OUTLINE, PORT_CUTOUTS, and MOUNT_HOLES layers.
 */
export function exportMcad2dDxf(spec: McadDesignSpec, handoff?: EcadToMcadHandoff): string {
  const L = spec.cavityLengthMm + spec.wallThicknessMm * 2;
  const W = spec.cavityWidthMm + spec.wallThicknessMm * 2;
  const hw = L / 2;
  const hd = W / 2;
  const lines: string[] = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$INSUNITS', '70', '4', // 4 = Millimeters
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  const pushRect = (layer: string, x0: number, y0: number, x1: number, y1: number) => {
    lines.push(
      '0', 'LWPOLYLINE',
      '8', layer,
      '90', '4',
      '70', '1',
      '10', x0.toFixed(3), '20', y0.toFixed(3),
      '10', x1.toFixed(3), '20', y0.toFixed(3),
      '10', x1.toFixed(3), '20', y1.toFixed(3),
      '10', x0.toFixed(3), '20', y1.toFixed(3)
    );
  };

  // Base outer & inner cavity footprints
  pushRect('BASE_OUTLINE', -hw, -hd, hw, hd);
  pushRect('BASE_OUTLINE', -spec.cavityLengthMm / 2, -spec.cavityWidthMm / 2, spec.cavityLengthMm / 2, spec.cavityWidthMm / 2);

  // Lid footprint offset next to base on X for laser cutting / CNC nesting
  const lidOffsetX = L + 24;
  pushRect('LID_OUTLINE', lidOffsetX - hw, -hd, lidOffsetX + hw, hd);

  // M3 Mounting Holes on Base
  const holes = handoff?.mountingHoles ?? [
    { id: 'MH1', xMm: -spec.cavityLengthMm * 0.42, zMm: -spec.cavityWidthMm * 0.38, diameterMm: 3.2 },
    { id: 'MH2', xMm: spec.cavityLengthMm * 0.42, zMm: -spec.cavityWidthMm * 0.38, diameterMm: 3.2 },
    { id: 'MH3', xMm: -spec.cavityLengthMm * 0.42, zMm: spec.cavityWidthMm * 0.38, diameterMm: 3.2 },
    { id: 'MH4', xMm: spec.cavityLengthMm * 0.42, zMm: spec.cavityWidthMm * 0.38, diameterMm: 3.2 },
  ];
  for (const h of holes) {
    lines.push(
      '0', 'CIRCLE',
      '8', 'MOUNT_HOLES',
      '10', h.xMm.toFixed(3),
      '20', h.zMm.toFixed(3),
      '40', (h.diameterMm / 2).toFixed(3)
    );
  }

  // Top-face cutouts projected on lid outline + side cutouts projected around base
  for (const cut of spec.cutouts) {
    const cw = cut.widthMm ?? 16;
    const ch = cut.heightMm ?? 12;
    const u = cut.offsetU ?? 0;
    if (cut.face === 'top') {
      const cx = lidOffsetX + u * (spec.cavityLengthMm * 0.35);
      const cy = (cut.offsetV ?? 0) * (spec.cavityWidthMm * 0.32);
      pushRect('PORT_CUTOUTS', cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2);
    } else if (cut.face === 'front' || cut.face === 'back') {
      const wallX = cut.face === 'front' ? hw : -hw;
      const cz = u * (spec.cavityWidthMm * 0.36);
      pushRect('PORT_CUTOUTS', wallX - 2, cz - cw / 2, wallX + 2, cz + cw / 2);
    } else {
      const wallZ = cut.face === 'left' ? hd : -hd;
      const cx = u * (spec.cavityLengthMm * 0.36);
      pushRect('PORT_CUTOUTS', cx - cw / 2, wallZ - 2, cx + cw / 2, wallZ + 2);
    }
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

export function downloadDxfFile(filename: string, dxfContent: string): void {
  const blob = new Blob([dxfContent], { type: 'application/dxf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
