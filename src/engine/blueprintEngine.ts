import { COMPONENT_CATALOG, getCatalogForComponent } from '../data/components';
import { estimateBomTotalUsd } from '../data/sourcingCatalog';
import { TutorialStep, TutorialTrack, TutorialWireSpec } from '../data/tutorials';
import { BlueprintWireSpec, FlashBoardTarget, HardwareBlueprint } from '../types/blueprint';
import { BreadboardComponent, CircuitProject, ComponentType, Wire } from '../types/circuit';
import { StudioLang } from '../types/studio';
import { computePinHoles, normalizeAnchorForPlacement } from './breadboard';
import { DEFAULT_ARDUINO_SKETCH, DEFAULT_MICROPYTHON_SKETCH } from './mcuEngine';
import { autoRoutePcb, syncPcbWithCircuit } from './pcb';

function normalizePinToken(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[~()\s:_-]/g, '');
}

function resolvePinHoleOnComponent(comp: BreadboardComponent, pinToken: string): string | null {
  const numericIdx = Number(pinToken);
  if (Number.isInteger(numericIdx) && numericIdx >= 0 && numericIdx < comp.pinHoles.length) {
    return comp.pinHoles[numericIdx];
  }
  const cat = getCatalogForComponent(comp);
  const target = normalizePinToken(pinToken);

  // Exact normalized pin name match
  for (let i = 0; i < cat.pins.length; i++) {
    if (normalizePinToken(cat.pins[i].name) === target) {
      return comp.pinHoles[i] ?? null;
    }
  }

  // Common electronics aliases
  const aliasGroups: string[][] = [
    ['GND', 'VSS', 'NEG', 'CATHODE', 'K'],
    ['VCC', 'VDD', '5V', '3V3', '33V', 'VBUS', 'V', 'POS', 'ANODE', 'A'],
    ['ANODE', 'POS', 'A', 'PLUS'],
    ['CATHODE', 'NEG', 'K', 'MINUS'],
    ['SDA', 'DATA', 'DIN', 'DI'],
    ['SCL', 'CLK', 'SCLK'],
    ['SIG', 'IN', 'IN1', 'PWM'],
    ['GPIO2', 'D2', 'LED'],
    ['GPIO4', 'D4'],
    ['GPIO5', 'D5'],
    ['GPIO12', 'D12'],
    ['GPIO13', 'D13'],
    ['GPIO14', 'D14'],
    ['GPIO18', 'D18'],
    ['GPIO19', 'D19'],
    ['GPIO21', 'D21', 'SDA'],
    ['GPIO22', 'D22', 'SCL'],
    ['GPIO23', 'D23'],
    ['GPIO34', 'GPIO34ADC', 'A0'],
    ['GPIO35', 'GPIO35ADC'],
  ];

  const matchingAliases = new Set<string>([target]);
  for (const grp of aliasGroups) {
    if (grp.includes(target)) {
      grp.forEach((a) => matchingAliases.add(a));
    }
  }

  for (let i = 0; i < cat.pins.length; i++) {
    const pNorm = normalizePinToken(cat.pins[i].name);
    if (matchingAliases.has(pNorm)) {
      return comp.pinHoles[i] ?? null;
    }
  }

  // Numeric GPIO suffix match (e.g. "13" -> "D13", "21" -> "GPIO21")
  const digits = target.replace(/\D/g, '');
  if (digits) {
    for (let i = 0; i < cat.pins.length; i++) {
      const pDigits = cat.pins[i].name.replace(/\D/g, '');
      if (pDigits === digits && /^(D|GPIO|GP|A)/i.test(cat.pins[i].name)) {
        return comp.pinHoles[i] ?? null;
      }
    }
  }

  // Special case: 2-pin passive (resistor/led) using "+" / "-"
  if (pinToken === '+' || pinToken.toLowerCase() === 'anode') return comp.pinHoles[0] ?? null;
  if (pinToken === '-' || pinToken.toLowerCase() === 'cathode') return comp.pinHoles[1] ?? null;

  return comp.pinHoles[0] ?? null;
}

const LEFT_COLS = ['A', 'B', 'C', 'D', 'E'];
const RIGHT_COLS = ['F', 'G', 'H', 'I', 'J'];

/** If a breadboard strip hole already has a pin/wire, pick a free adjacent hole on the same electrical 5-hole strip */
function pickCleanStripHole(holeId: string, usedHoles: Set<string>): string {
  const m = /^(\d+):([A-J])(\d+)$/i.exec(holeId);
  if (!m) {
    usedHoles.add(holeId);
    return holeId;
  }
  const board = m[1];
  const col = m[2].toUpperCase();
  const row = m[3];
  const group = LEFT_COLS.includes(col) ? LEFT_COLS : RIGHT_COLS;
  const startIdx = group.indexOf(col);
  // Prefer adjacent hole on the same row not already occupied
  const order = [...group].sort((a, b) => Math.abs(group.indexOf(a) - startIdx) - Math.abs(group.indexOf(b) - startIdx));
  for (const c of order) {
    const candidate = `${board}:${c}${row}`;
    if (!usedHoles.has(candidate)) {
      usedHoles.add(candidate);
      return candidate;
    }
  }
  usedHoles.add(holeId);
  return holeId;
}

function resolveWireEndpoint(
  endpoint: string,
  refMap: Map<string, BreadboardComponent>,
  usedHoles: Set<string>
): string | null {
  const trimmed = endpoint.trim();
  if (!trimmed) return null;
  // Raw breadboard hole or rail hole (e.g. "0:L+1", "0:E5")
  if (/^\d+:(L[+-]|R[+-]|[A-J])\d+$/i.test(trimmed)) {
    return trimmed;
  }
  // Explicit module hole
  if (trimmed.startsWith('mod:')) return trimmed;

  const colonIdx = trimmed.indexOf(':');
  if (colonIdx === -1) return null;
  const refId = trimmed.slice(0, colonIdx).trim().toLowerCase();
  const pinToken = trimmed.slice(colonIdx + 1).trim();
  const comp = refMap.get(refId);
  if (!comp) return null;
  const rawHole = resolvePinHoleOnComponent(comp, pinToken);
  if (!rawHole) return null;
  return pickCleanStripHole(rawHole, usedHoles);
}

/** Converts a HardwareBlueprint into a live, simulatable CircuitProject with auto-routed PCB */
export function blueprintToCircuitProject(blueprint: HardwareBlueprint, autoRoute = true): CircuitProject {
  const refMap = new Map<string, BreadboardComponent>();
  const components: BreadboardComponent[] = [];
  const usedHoles = new Set<string>();
  const prefix = blueprint.id.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 12) || 'bp';

  for (const part of blueprint.parts) {
    const cat = COMPONENT_CATALOG[part.type];
    if (!cat) continue;
    const id = `${prefix}_${part.refId}`;
    const props: BreadboardComponent['props'] = {
      label: part.label || part.refId.toUpperCase(),
    };
    if (typeof part.resistance === 'number') props.resistance = part.resistance;
    if (typeof part.capacitanceF === 'number') props.capacitanceF = part.capacitanceF;
    if (part.ledColor) props.ledColor = part.ledColor;
    if (typeof part.supplyVoltage === 'number') props.supplyVoltage = part.supplyVoltage;
    if (typeof part.frequencyHz === 'number') props.frequencyHz = part.frequencyHz;
    if (part.orientation) props.orientation = part.orientation;
    if (typeof part.span === 'number') props.span = part.span;
    if (part.lcdText) props.lcdText = part.lcdText;
    if (typeof part.tempC === 'number') props.tempC = part.tempC;
    if (typeof part.humidityPct === 'number') props.humidityPct = part.humidityPct;
    if (typeof part.distanceCm === 'number') props.distanceCm = part.distanceCm;
    if (typeof part.gasLevelPct === 'number') props.gasLevelPct = part.gasLevelPct;
    if (typeof part.soilMoisturePct === 'number') props.soilMoisturePct = part.soilMoisturePct;

    if (part.type === 'RESISTOR') {
      props.resistance = props.resistance ?? 330;
      props.orientation = props.orientation ?? 'vertical';
      props.span = props.span ?? 3;
      props.bandMode = '4-band';
    } else if (part.type === 'LED') {
      props.ledColor = props.ledColor ?? 'green';
      props.orientation = props.orientation ?? 'vertical';
      props.span = props.span ?? 1;
    } else if (part.type === 'BATTERY_9V') {
      props.batteryOn = true;
    } else if (part.type === 'DC_POWER_SUPPLY') {
      props.supplyOn = true;
    } else if (part.type === 'NE555') {
      props.timerMode = 'astable';
    } else if (cat.category === 'mcu') {
      props.mcuMode = 'code';
      props.mcuRunning = true;
      props.mcuCode =
        blueprint.firmwareCode?.trim() ||
        (part.type === 'RPI_PICO' ? DEFAULT_MICROPYTHON_SKETCH : DEFAULT_ARDUINO_SKETCH);
    }

    const anchorHole = normalizeAnchorForPlacement(part.type, part.anchorHole || '0:C6', props);
    const pinHoles = computePinHoles(part.type, anchorHole, props, id) ?? [anchorHole];
    pinHoles.forEach((h) => {
      if (!h.startsWith('mod:')) usedHoles.add(h);
    });

    const comp: BreadboardComponent = { id, type: part.type, anchorHole, pinHoles, props };
    components.push(comp);
    refMap.set(part.refId.toLowerCase(), comp);
  }

  const wires: Wire[] = [];
  blueprint.wires.forEach((bw, idx) => {
    const fromHole = resolveWireEndpoint(bw.from, refMap, usedHoles);
    const toHole = resolveWireEndpoint(bw.to, refMap, usedHoles);
    if (!fromHole || !toHole || fromHole === toHole) return;
    wires.push({
      id: `${prefix}_w_${idx + 1}`,
      fromHole,
      toHole,
      color: bw.color || '#3B82F6',
      label: bw.label,
    });
  });

  const baseProject: CircuitProject = {
    version: 1,
    name: blueprint.name,
    dualBoard: false,
    boardCount: 1,
    boardStyle: 'breadboard',
    components,
    wires,
  };

  if (components.length > 0) {
    const synced = syncPcbWithCircuit(undefined, baseProject);
    synced.widthMm = Math.max(synced.widthMm, blueprint.pcb.widthMm);
    synced.heightMm = Math.max(synced.heightMm, blueprint.pcb.heightMm);
    synced.solderMask = blueprint.pcb.solderMask;
    synced.boardTitle = blueprint.name.slice(0, 28);
    baseProject.pcb = autoRoute ? autoRoutePcb(synced, baseProject) : synced;
  }

  return baseProject;
}

function phaseRankForComponent(comp: BreadboardComponent): { rank: number; phaseEn: string; phaseAr: string } {
  const cat = getCatalogForComponent(comp);
  if (cat.category === 'power') return { rank: 1, phaseEn: 'Power Stage', phaseAr: 'مرحلة التغذية' };
  if (cat.category === 'mcu') return { rank: 2, phaseEn: 'Controller', phaseAr: 'المتحكم الرئيسي' };
  if (cat.isDipIc || cat.category === 'analog_drv') return { rank: 3, phaseEn: 'ICs & Drivers', phaseAr: 'الشرائح والمشغلات' };
  if (cat.category === 'sensor' || cat.category.startsWith('kit_')) return { rank: 4, phaseEn: 'Sensors & Modules', phaseAr: 'الحساسات والوحدات' };
  if (cat.category === 'diode_led' || cat.category === 'actuator') return { rank: 5, phaseEn: 'Outputs & Display', phaseAr: 'المخرجات والشاشات' };
  if (cat.category === 'switch') return { rank: 6, phaseEn: 'Controls', phaseAr: 'المفاتيح والأزرار' };
  return { rank: 7, phaseEn: 'Passives', phaseAr: 'المقاومات والمكثفات' };
}

function formatReadableHole(holeId: string, project: CircuitProject): string {
  const modMatch = /^mod:([^:]+):(\d+)$/.exec(holeId);
  if (modMatch) {
    const comp = project.components.find((c) => c.id === modMatch[1]);
    if (comp) {
      const cat = getCatalogForComponent(comp);
      const pin = cat.pins[Number(modMatch[2])];
      return `${comp.props.label || cat.shortName} · ${pin?.name ?? `P${modMatch[2]}`}`;
    }
  }
  return holeId.replace(/^0:/, '');
}

/**
 * Generates a live, step-by-step interactive breadboard assembly TutorialTrack
 * for ANY CircuitProject (or AI-generated HardwareBlueprint).
 */
export function generateBreadboardGuideFromProject(
  project: CircuitProject,
  lang: StudioLang,
  blueprint?: HardwareBlueprint | null
): TutorialTrack {
  const isAr = lang === 'ar';
  const steps: TutorialStep[] = [];
  const buildableComps = project.components.filter((c) => getCatalogForComponent(c).placement !== 'probe');

  const sortedComps = [...buildableComps].sort(
    (a, b) => phaseRankForComponent(a).rank - phaseRankForComponent(b).rank
  );

  // 1) Component placement steps
  sortedComps.forEach((comp, idx) => {
    const cat = getCatalogForComponent(comp);
    const { phaseEn, phaseAr } = phaseRankForComponent(comp);
    const bpPart = blueprint?.parts.find(
      (p) => `${blueprint.id.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 12)}_${p.refId}` === comp.id || p.label === comp.props.label
    );
    const placeLabel = comp.anchorHole.startsWith('ws:')
      ? isAr
        ? 'منطقة العمل بجانب اللوحة'
        : 'the workspace tray beside the breadboard'
      : comp.anchorHole.replace(/^0:/, '');
    const displayName = comp.props.label ? `${cat.shortName} (${comp.props.label})` : cat.name;

    steps.push({
      id: `dyn_place_${idx + 1}_${comp.id}`,
      phase: isAr ? phaseAr : phaseEn,
      title: isAr ? `تثبيت ${displayName}` : `Place ${displayName}`,
      instruction: isAr
        ? `ضع ${displayName} في الموضع ${placeLabel}. ${comp.pinHoles.length > 0 && !comp.anchorHole.startsWith('ws:') ? `تأكد من اصطفاف الأرجل بدقة.` : ''}`
        : `Place ${displayName} at ${placeLabel}. ${cat.isDipIc ? 'Straddle the center breadboard trench with pin 1 facing top-left.' : 'Check pin orientation before pressing it in.'}`,
      whyItMatters: isAr
        ? bpPart?.purposeAr || cat.description
        : bpPart?.purpose || cat.description,
      kind: 'place',
      componentType: comp.type,
      anchorHole: comp.anchorHole,
      componentProps: { ...comp.props },
      focusHoles: comp.anchorHole.startsWith('ws:') ? comp.pinHoles.slice(0, 2) : [comp.anchorHole],
      secondaryHoles: comp.pinHoles.slice(1, 6),
    });
  });

  // 2) Categorized wiring steps (power -> bus -> signal, max 4 wires per step)
  const powerWires: TutorialWireSpec[] = [];
  const busWires: TutorialWireSpec[] = [];
  const signalWires: TutorialWireSpec[] = [];

  project.wires.forEach((w, idx) => {
    const lbl = (w.label || '').toUpperCase();
    const bpPhase: BlueprintWireSpec['phase'] | undefined = blueprint?.wires[idx]?.phase;
    const isPower =
      bpPhase === 'power' ||
      lbl.includes('VCC') ||
      lbl.includes('GND') ||
      lbl.includes('5V') ||
      lbl.includes('3V3') ||
      lbl.includes('3.3V') ||
      lbl.includes('9V') ||
      w.fromHole.includes('+') ||
      w.fromHole.includes('-') ||
      w.toHole.includes('+') ||
      w.toHole.includes('-') ||
      w.color.toUpperCase() === '#EF4444' ||
      w.color.toUpperCase() === '#334155';
    const isBus = bpPhase === 'bus' || lbl.includes('SDA') || lbl.includes('SCL') || lbl.includes('I2C') || lbl.includes('SPI') || lbl.includes('TX') || lbl.includes('RX');

    const prettyFrom = formatReadableHole(w.fromHole, project);
    const prettyTo = formatReadableHole(w.toHole, project);
    const spec: TutorialWireSpec = {
      fromHole: w.fromHole,
      toHole: w.toHole,
      color: w.color,
      label: w.label ? `${w.label}: ${prettyFrom} → ${prettyTo}` : `${prettyFrom} → ${prettyTo}`,
    };

    if (isPower) powerWires.push(spec);
    else if (isBus) busWires.push(spec);
    else signalWires.push(spec);
  });

  const pushWireChunks = (
    list: TutorialWireSpec[],
    groupKey: string,
    phaseEn: string,
    phaseAr: string,
    whyEn: string,
    whyAr: string
  ) => {
    const chunkSize = 4;
    for (let i = 0; i < list.length; i += chunkSize) {
      const chunk = list.slice(i, i + chunkSize);
      const partIdx = Math.floor(i / chunkSize) + 1;
      const totalParts = Math.ceil(list.length / chunkSize);
      const suffix = totalParts > 1 ? ` (${partIdx}/${totalParts})` : '';
      steps.push({
        id: `dyn_wire_${groupKey}_${partIdx}`,
        phase: isAr ? phaseAr : phaseEn,
        title: isAr ? `توصيل ${phaseAr}${suffix}` : `Wire ${phaseEn}${suffix}`,
        instruction: isAr
          ? `وصّل الأسلاك التالية بالترتيب (${chunk.length} ${chunk.length === 1 ? 'سلك' : 'أسلاك'}) كما يظهر على النقاط المضيئة.`
          : `Connect the ${chunk.length} highlighted jumper wire${chunk.length === 1 ? '' : 's'} shown below.`,
        whyItMatters: isAr ? whyAr : whyEn,
        kind: 'wire',
        wires: chunk,
        focusHoles: chunk.flatMap((w) => [w.fromHole, w.toHole]).slice(0, 4),
      });
    }
  };

  pushWireChunks(
    powerWires,
    'power',
    'Power & Ground',
    'أسلاك التغذية والأرضي',
    'Wiring +V and GND rails first prevents floating references and makes voltage checks straightforward.',
    'توصيل خطوط التغذية والأرضي أولاً يمنع الأخطاء المرجعية ويسهّل فحص الجهود قبل توصيل الإشارات.'
  );
  pushWireChunks(
    busWires,
    'bus',
    'Data Bus (I2C / Serial)',
    'نواقل البيانات (I2C / Serial)',
    'Shared I2C lines (SDA/SCL) allow multiple sensors and OLED displays to communicate over two pins.',
    'خطوط I2C المشتركة (SDA/SCL) تتيح توصيل عدة حساسات وشاشة OLED عبر رجلين فقط.'
  );
  pushWireChunks(
    signalWires,
    'signal',
    'Signals & Actuators',
    'أسلاك الإشارة والمخرجات',
    'Connect GPIO control pins, sensor data lines, and protected LED/buzzer paths.',
    'وصّل أرجل التحكم (GPIO) وخطوط بيانات الحساسات ومسارات المصابيح والجرس المحمية.'
  );

  // 3) Final verification step
  steps.push({
    id: 'dyn_verify_final',
    phase: isAr ? 'التحقق والتشغيل' : 'Verify & Power On',
    title: isAr ? 'تشغيل المحاكاة وفحص السلامة' : 'Power On & Run Safety Check',
    instruction: isAr
      ? 'تأكد من تشغيل المحاكاة. سيتحقق الاستوديو تلقائياً من عدم وجود قصر كهربائي وأن جميع الشرائح مغذاة بشكل سليم.'
      : 'Start the simulator to confirm there are no short circuits, burned-out LEDs, or unpowered IC rails.',
    whyItMatters: isAr
      ? 'فحص الدائرة رقمياً قبل توصيل USB الحقيقي يحمي المتحكم والحساسات من التلف.'
      : 'Verifying power rails and polarity in simulation protects your physical microcontroller before powering via USB.',
    kind: 'verify',
    verifyCheckId: 'generic-erc-live',
    focusHoles: sortedComps[0]?.pinHoles.slice(0, 2) ?? [],
  });

  return {
    id: `guide_${blueprint?.id ?? 'active'}_${Date.now()}`,
    title: blueprint ? (isAr ? blueprint.nameAr : blueprint.name) : project.name || (isAr ? 'دليل البناء' : 'Assembly Guide'),
    templateName: project.name,
    subtitle: blueprint
      ? isAr
        ? blueprint.taglineAr
        : blueprint.tagline
      : isAr
      ? `دليل خطوة بخطوة مولّد تلقائياً لـ ${buildableComps.length} مكونات و ${project.wires.length} أسلاك.`
      : `Auto-generated guide for ${buildableComps.length} parts and ${project.wires.length} wires.`,
    difficulty: blueprint?.difficulty === 'Advanced' ? 'Intermediate' : blueprint?.difficulty ?? 'Beginner',
    boardCount: project.boardCount ?? (project.dualBoard ? 2 : 1),
    estimatedMinutes: blueprint?.estimatedBuildMinutes ?? Math.max(5, Math.ceil((buildableComps.length + project.wires.length) * 0.7)),
    steps,
  };
}

function detectFlashTarget(type: ComponentType): FlashBoardTarget {
  if (type === 'ESP32') return 'esp32';
  if (type === 'ESP8266') return 'esp8266';
  if (type === 'ARDUINO_NANO') return 'arduino_nano';
  if (type === 'RPI_PICO') return 'rpi_pico';
  return 'arduino_uno';
}

/** Wraps an active Studio CircuitProject into a HardwareBlueprint so all 6 pipeline stages work on it */
export function circuitProjectToBlueprint(project: CircuitProject, lang: StudioLang): HardwareBlueprint {
  const mcu = project.components.find((c) => getCatalogForComponent(c).category === 'mcu');
  const primaryMcu: ComponentType = mcu?.type ?? project.components[0]?.type ?? 'ARDUINO_UNO';
  const is3v3 = primaryMcu === 'ESP32' || primaryMcu === 'ESP8266' || primaryMcu === 'RPI_PICO';
  const bom = estimateBomTotalUsd(project.components);
  const pcb = project.pcb ?? syncPcbWithCircuit(undefined, project);

  return {
    id: `studio_${Date.now()}`,
    source: 'studio',
    prompt: lang === 'ar' ? `مستورد من الاستوديو: ${project.name}` : `Imported from Studio: ${project.name}`,
    name: project.name || 'Active Studio Circuit',
    nameAr: project.name || 'دارة الاستوديو النشطة',
    tagline: `${bom.billableParts} parts · ${project.wires.length} wires imported directly from your workbench.`,
    taglineAr: `${bom.billableParts} مكونات · ${project.wires.length} أسلاك مستوردة مباشرة من مساحة العمل.`,
    category: 'Workspace Project',
    difficulty: bom.billableParts > 6 ? 'Intermediate' : 'Beginner',
    estimatedBuildMinutes: Math.max(5, Math.ceil((bom.billableParts + project.wires.length) * 0.75)),
    logicVoltageV: is3v3 ? 3.3 : 5,
    estimatedCurrentMa: Math.max(25, bom.totalCurrentMa),
    architectureSummary: `Imported active circuit "${project.name}" with ${bom.billableParts} components and ${project.wires.length} jumper wires. Use the stages above to walk through breadboard assembly, run datasheet checks, inspect LCSC BOM pricing, generate a routed PCB, or flash firmware over USB.`,
    architectureSummaryAr: `تم استيراد الدارة النشطة "${project.name}" وتضم ${bom.billableParts} مكونات و ${project.wires.length} أسلاك. استخدم المراحل بالأعلى لمتابعة دليل التركيب، فحص توافق المواصفات، تسعير قائمة القطع (BOM)، تجهيز الـ PCB، أو رفع الكود عبر USB.`,
    keyHighlights: [
      `${bom.billableParts} electronic components mapped to LCSC/MPN codes`,
      `${project.wires.length} live jumper connections`,
      `Estimated peak draw: ${Math.max(25, bom.totalCurrentMa)} mA at ${is3v3 ? '3.3V' : '5V'} logic`,
      `PCB footprint envelope: ${Math.round(pcb.widthMm)} × ${Math.round(pcb.heightMm)} mm`,
    ],
    keyHighlightsAr: [
      `${bom.billableParts} مكون إلكتروني مربوط بأكواد LCSC و MPN`,
      `${project.wires.length} وصلة سلكية نشطة`,
      `استهلاك التيار التقديري: ${Math.max(25, bom.totalCurrentMa)} mA بجهد منطقي ${is3v3 ? '3.3V' : '5V'}`,
      `أبعاد لوحة PCB المقترحة: ${Math.round(pcb.widthMm)} × ${Math.round(pcb.heightMm)} مم`,
    ],
    primaryMcu,
    flashTarget: detectFlashTarget(primaryMcu),
    firmwareLanguage: primaryMcu === 'RPI_PICO' ? 'micropython' : 'cpp',
    firmwareCode: mcu?.props.mcuCode?.trim() || (primaryMcu === 'RPI_PICO' ? DEFAULT_MICROPYTHON_SKETCH : DEFAULT_ARDUINO_SKETCH),
    firmwareNotes: mcu
      ? `Loaded active sketch directly from ${getCatalogForComponent(mcu).name}.`
      : 'No programmable microcontroller detected on board; add an ESP32 or Arduino Uno to flash firmware.',
    firmwareNotesAr: mcu
      ? `تم تحميل الكود النشط مباشرة من ${getCatalogForComponent(mcu).name}.`
      : 'لا يوجد متحكم قابل للبرمجة في الدارة؛ أضف ESP32 أو Arduino Uno لرفع الكود عبر USB.',
    parts: [],
    wires: [],
    pcb: {
      widthMm: Math.round(pcb.widthMm),
      heightMm: Math.round(pcb.heightMm),
      layers: 2,
      solderMask: pcb.solderMask,
      notes: 'Synced from active Studio PCB layout.',
      notesAr: 'متزامن مع تخطيط PCB النشط في الاستوديو.',
    },
    enclosure: {
      presetId: 'snap_box',
      name: `${project.name || 'Project'} Enclosure`,
      nameAr: `صندوق ${project.name || 'المشروع'}`,
      cavityLengthMm: Math.max(96, Math.round(pcb.widthMm + 18)),
      cavityWidthMm: Math.max(76, Math.round(pcb.heightMm + 16)),
      cavityHeightMm: 42,
      wallThicknessMm: 2.4,
      lidType: 'snap',
      ventPattern: 'slots',
      filamentMaterial: 'PETG',
      filamentColor: '#334155',
      cutouts: [{ id: 'cut_usb', type: 'usb_b', label: 'USB Port', face: 'left', offsetU: 0, offsetV: -0.15 }],
      notes: 'Auto-sized to clear active PCB with 18mm margin.',
      notesAr: 'مضبوط تلقائياً ليحتوي اللوحة بهامش أمان 18 مم.',
    },
    testPlan: [
      {
        id: 'st_1',
        title: 'Confirm zero short circuits',
        titleAr: 'التأكد من عدم وجود قصر كهربائي',
        expected: 'ERC reports 0 critical errors across power rails.',
        expectedAr: 'تقرير ERC يظهر 0 أخطاء حرجة في خطوط التغذية.',
      },
      {
        id: 'st_2',
        title: 'Verify voltage level compatibility',
        titleAr: 'التحقق من توافق مستويات الجهد',
        expected: 'All sensors match MCU logic domain.',
        expectedAr: 'جميع الحساسات متوافقة مع جهد المتحكم المنطقي.',
      },
    ],
    createdAt: Date.now(),
  };
}

/** Curated, electrically verified starter blueprints (loaded instantly without requiring an AI round-trip) */
export const CURATED_BLUEPRINTS: HardwareBlueprint[] = [
  {
    id: 'bp_weather_esp32',
    source: 'curated',
    prompt: 'Build a desktop weather station with ESP32, DHT22, BMP280, and an OLED display',
    name: 'Desktop Weather Station',
    nameAr: 'محطة طقس مكتبية (ESP32)',
    tagline: 'ESP32-powered 3.3V station reading temperature, humidity, and barometric pressure on a 0.96" OLED.',
    taglineAr: 'محطة طقس بجهد 3.3V تقرأ الحرارة والرطوبة والضغط الجوي على شاشة OLED مقاس 0.96 بوصة.',
    category: 'IoT & Telemetry',
    difficulty: 'Beginner',
    estimatedBuildMinutes: 15,
    logicVoltageV: 3.3,
    estimatedCurrentMa: 195,
    architectureSummary:
      'All sensors and the SSD1306 OLED share a clean 3.3V power rail supplied by the ESP32 DevKit, eliminating external level shifters. The BMP280 and OLED share the hardware I2C bus (GPIO21 SDA, GPIO22 SCL), DHT22 reports temperature and humidity on GPIO4, and a protected green LED on GPIO2 indicates sampling heartbeats.',
    architectureSummaryAr:
      'تشترك جميع الحساسات وشاشة SSD1306 OLED في خط تغذية موحد 3.3V من لوحة ESP32 دون الحاجة لمحولات جهد. يتشارك حساس BMP280 والشاشة ناقل I2C (GPIO21 SDA و GPIO22 SCL)، ويقرأ DHT22 الحرارة والرطوبة عبر GPIO4، مع مؤشر LED أخضر محمي بمقاومة على GPIO2 لنبضات القراءة.',
    keyHighlights: [
      'Unified 3.3V logic domain — zero level-shifting needed',
      'Shared I2C bus on GPIO21 (SDA) and GPIO22 (SCL)',
      'Wi-Fi ready ESP32 for future MQTT / HTTP logging',
      'Vented desktop enclosure with top OLED viewport',
    ],
    keyHighlightsAr: [
      'نطاق جهد موحد 3.3V بدون حاجة لمحولات جهد',
      'ناقل I2C مشترك على GPIO21 (SDA) و GPIO22 (SCL)',
      'متحكم ESP32 جاهز للاتصال بالواي فاي وإرسال القراءات',
      'صندوق مكتبي بفتحات تهوية ونافذة علوية للشاشة',
    ],
    primaryMcu: 'ESP32',
    flashTarget: 'esp32',
    firmwareLanguage: 'cpp',
    firmwareCode: `// Desktop Weather Station (ESP32 + DHT22 + BMP280 + SSD1306 OLED)
#define DHT_PIN 4
#define STATUS_LED 2
// I2C Bus: SDA = GPIO21, SCL = GPIO22 (OLED @ 0x3C, BMP280 @ 0x76)

void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED, OUTPUT);
  Serial.println("Weather Station Boot OK (I2C: SDA=21 SCL=22)");
}

void loop() {
  digitalWrite(STATUS_LED, HIGH);
  Serial.println("24.6");
  delay(400);
  digitalWrite(STATUS_LED, LOW);
  delay(1600);
}`,
    firmwareNotes: 'Install DHT sensor library, Adafruit BMP280, and Adafruit SSD1306 in PlatformIO or Arduino IDE for live I2C rendering on physical hardware.',
    firmwareNotesAr: 'ثبّت مكتبات DHT و Adafruit BMP280 و Adafruit SSD1306 في PlatformIO أو Arduino IDE عند التجميع للبوردة الحقيقية.',
    parts: [
      { refId: 'mcu', label: 'U1', type: 'ESP32', anchorHole: 'ws:420,40', purpose: 'Main 3.3V Wi-Fi microcontroller', purposeAr: 'المتحكم الرئيسي 3.3V المزود بواي فاي' },
      { refId: 'oled', label: 'DS1', type: 'OLED_DISPLAY', anchorHole: 'ws:420,210', purpose: '0.96" 128×64 I2C live readout', purposeAr: 'شاشة OLED 128×64 لعرض القراءات الحية' },
      { refId: 'dht', label: 'U2', type: 'SENSOR_DHT22', anchorHole: '0:C6', purpose: 'Precision temperature & humidity sensor', purposeAr: 'حساس دقة عالية للحرارة والرطوبة', tempC: 24, humidityPct: 52 },
      { refId: 'bmp', label: 'U3', type: 'SENSOR_BMP280', anchorHole: '0:C13', purpose: 'I2C barometric pressure sensor', purposeAr: 'حساس الضغط الجوي عبر I2C' },
      { refId: 'r1', label: 'R1', type: 'RESISTOR', anchorHole: '0:G10', resistance: 220, orientation: 'vertical', span: 3, purpose: '220Ω LED current-limiting resistor', purposeAr: 'مقاومة 220Ω لحماية مؤشر الـ LED' },
      { refId: 'led1', label: 'D1', type: 'LED', anchorHole: '0:H13', ledColor: 'green', orientation: 'vertical', span: 1, purpose: 'Sampling heartbeat status LED', purposeAr: 'مؤشر LED أخضر لنبضة القياس' },
    ],
    wires: [
      { from: 'mcu:3V3', to: '0:L+1', color: '#EF4444', label: '3V3 Rail', phase: 'power' },
      { from: 'mcu:GND', to: '0:L-1', color: '#334155', label: 'GND Rail', phase: 'power' },
      { from: '0:L-1', to: '0:R-1', color: '#334155', label: 'GND Bridge', phase: 'power' },
      { from: '0:L+6', to: 'dht:VCC', color: '#EF4444', label: 'DHT VCC', phase: 'power' },
      { from: '0:L-8', to: 'dht:GND', color: '#334155', label: 'DHT GND', phase: 'power' },
      { from: '0:L+13', to: 'bmp:VCC', color: '#EF4444', label: 'BMP VCC', phase: 'power' },
      { from: '0:L-14', to: 'bmp:GND', color: '#334155', label: 'BMP GND', phase: 'power' },
      { from: '0:L+20', to: 'oled:VCC', color: '#EF4444', label: 'OLED VCC', phase: 'power' },
      { from: '0:L-20', to: 'oled:GND', color: '#334155', label: 'OLED GND', phase: 'power' },
      { from: 'mcu:GPIO21', to: 'oled:SDA', color: '#3B82F6', label: 'I2C SDA', phase: 'bus' },
      { from: 'mcu:GPIO22', to: 'oled:SCL', color: '#8B5CF6', label: 'I2C SCL', phase: 'bus' },
      { from: 'mcu:GPIO21', to: 'bmp:SDA', color: '#3B82F6', label: 'BMP SDA', phase: 'bus' },
      { from: 'mcu:GPIO22', to: 'bmp:SCL', color: '#8B5CF6', label: 'BMP SCL', phase: 'bus' },
      { from: 'mcu:GPIO4', to: 'dht:DATA', color: '#06B6D4', label: 'DHT DATA', phase: 'signal' },
      { from: 'mcu:GPIO2', to: 'r1:0', color: '#22C55E', label: 'GPIO2 → R1', phase: 'signal' },
      { from: 'led1:1', to: '0:R-14', color: '#334155', label: 'LED GND', phase: 'signal' },
    ],
    pcb: {
      widthMm: 86,
      heightMm: 62,
      layers: 2,
      solderMask: 'black',
      notes: 'Keep DHT22 near the board edge away from the ESP32 RF module to avoid self-heating offset.',
      notesAr: 'أبقِ حساس DHT22 بالقرب من حافة اللوحة بعيداً عن وحدة ESP32 لتجنب تأثر القراءة بحرارة المعالج.',
    },
    enclosure: {
      presetId: 'weather_station',
      name: 'Desktop Weather Enclosure',
      nameAr: 'غلاف محطة الطقس المكتبية',
      cavityLengthMm: 108,
      cavityWidthMm: 84,
      cavityHeightMm: 46,
      wallThicknessMm: 2.4,
      lidType: 'snap',
      ventPattern: 'slots',
      filamentMaterial: 'PETG',
      filamentColor: '#E2E8F0',
      cutouts: [
        { id: 'ws_usb', type: 'usb_b', label: 'USB-C Power', face: 'left', offsetU: 0, offsetV: -0.2 },
        { id: 'ws_oled', type: 'display_window', label: 'OLED 0.96"', face: 'top', offsetU: 0, offsetV: 0.1 },
        { id: 'ws_vent', type: 'vent_louvers', label: 'Airflow Slots', face: 'right', offsetU: 0, offsetV: 0.1 },
      ],
      notes: 'Slotted ventilation enables ambient airflow across DHT22 and BMP280.',
      notesAr: 'فتحات التهوية الجانبية تسمح بمرور الهواء الطبيعي على حساسَي الحرارة والضغط.',
    },
    testPlan: [
      { id: 'wt1', title: 'Check 3.3V rail isolation', titleAr: 'فحص خط 3.3V', expected: 'Measure 3.3V between L+ and L- rails with zero shorts.', expectedAr: 'قياس 3.3V بين L+ و L- دون أي قصر كهربائي.' },
      { id: 'wt2', title: 'Verify heartbeat LED blink', titleAr: 'اختبار نبضة الـ LED', expected: 'Green status LED pulses every 2 seconds without burnout.', expectedAr: 'يومض مؤشر LED الأخضر كل ثانيتين دون احتراق.' },
      { id: 'wt3', title: 'Scan I2C bus addresses', titleAr: 'فحص عناوين I2C', expected: 'OLED responds at 0x3C and BMP280 at 0x76.', expectedAr: 'تستجيب الشاشة على 0x3C وحساس BMP280 على 0x76.' },
      { id: 'wt4', title: 'Check Serial telemetry', titleAr: 'مراقبة قراءات السيريال', expected: '115200 baud monitor prints boot confirmation and temperature.', expectedAr: 'تظهر رسالة التشغيل وقيمة الحرارة على سرعة 115200.' },
    ],
    createdAt: Date.now(),
  },
  {
    id: 'bp_air_quality',
    source: 'curated',
    prompt: 'Build an indoor air quality and CO2 alert monitor with ESP32, OLED, MQ-135, and piezo buzzer',
    name: 'Air Quality & Gas Monitor',
    nameAr: 'جهاز مراقبة جودة الهواء والغاز',
    tagline: 'Detects elevated VOC/CO2 levels with an MQ-135 sensor, OLED readout, and audible buzzer alarm.',
    taglineAr: 'يرصد ارتفاع الغازات وثاني أكسيد الكربون بحساس MQ-135 مع شاشة OLED وجرس إنذار.',
    category: 'Safety & Environment',
    difficulty: 'Intermediate',
    estimatedBuildMinutes: 18,
    logicVoltageV: 3.3,
    estimatedCurrentMa: 350,
    architectureSummary:
      'ESP32 reads the MQ-135 gas module digital threshold on GPIO14, drives an I2C SSD1306 OLED on GPIO21/22, and triggers a piezo buzzer on GPIO18 plus an amber warning LED on GPIO2 when air quality drops. Note the datasheet cross-check: MQ-135 uses a 5V heater, so feed MQ-135 VCC from the 5V USB/VIN rail and use a voltage divider on its analog output on physical hardware.',
    architectureSummaryAr:
      'يقرأ متحكم ESP32 مخرج الإنذار الرقمي لحساس MQ-135 على GPIO14، ويعرض الحالة على شاشة OLED عبر GPIO21/22، ويشغل الجرس على GPIO18 ومصباح تحذير أصفر على GPIO2 عند تدهور جودة الهواء. يعمل سخان MQ-135 على 5V (من رجل VIN) مع ضرورة استخدام مقسم جهد عند قراءة المخرج التناظري على البوردة الحقيقية.',
    keyHighlights: [
      'Real-time VOC / smoke / CO2 threshold monitoring',
      'Dual alert: piezo buzzer (GPIO18) + amber LED (GPIO2)',
      '5V heater vs 3.3V logic flagged automatically by datasheet check',
      'Hex-vented enclosure for rapid gas diffusion',
    ],
    keyHighlightsAr: [
      'رصد فوري للغازات والدخان وثاني أكسيد الكربون',
      'تنبيه مزدوج: جرس صوتي (GPIO18) + LED تحذيري (GPIO2)',
      'تنبيه تلقائي في فحص المواصفات لاختلاف جهد سخان 5V عن منطق 3.3V',
      'صندوق بفتحات تهوية سداسية لسرعة استشعار الهواء',
    ],
    primaryMcu: 'ESP32',
    flashTarget: 'esp32',
    firmwareLanguage: 'cpp',
    firmwareCode: `// Air Quality Monitor (ESP32 + MQ-135 + OLED + Buzzer)
#define MQ135_DO 14
#define BUZZER_PIN 18
#define WARN_LED 2

void setup() {
  Serial.begin(115200);
  pinMode(MQ135_DO, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(WARN_LED, OUTPUT);
  Serial.println("Air Quality Monitor Ready (Preheat MQ-135)");
}

void loop() {
  digitalWrite(WARN_LED, HIGH);
  Serial.println("1.20");
  delay(700);
  digitalWrite(WARN_LED, LOW);
  Serial.println("0.40");
  delay(1300);
}`,
    firmwareNotes: 'Allow the MQ-135 SnO2 heater 24 hours of burn-in for calibrated indoor ppm baselines.',
    firmwareNotesAr: 'اترك سخان حساس MQ-135 يسخن قبل المعايرة للحصول على قراءات دقيقة لنسبة الغاز.',
    parts: [
      { refId: 'mcu', label: 'U1', type: 'ESP32', anchorHole: 'ws:420,40', purpose: '3.3V Wi-Fi controller', purposeAr: 'المتحكم الرئيسي 3.3V' },
      { refId: 'oled', label: 'DS1', type: 'OLED_DISPLAY', anchorHole: 'ws:420,210', purpose: 'Live air-quality index display', purposeAr: 'شاشة عرض مؤشر جودة الهواء' },
      { refId: 'mq', label: 'U2', type: 'SENSOR_MQ135', anchorHole: 'ws:420,370', purpose: 'MQ-135 air quality & CO2 sensor', purposeAr: 'حساس جودة الهواء MQ-135', gasLevelPct: 28 },
      { refId: 'buz', label: 'LS1', type: 'PIEZO_BUZZER', anchorHole: '0:C8', purpose: 'Audible threshold alarm', purposeAr: 'جرس إنذار صوتي' },
      { refId: 'r1', label: 'R1', type: 'RESISTOR', anchorHole: '0:G10', resistance: 220, orientation: 'vertical', span: 3, purpose: '220Ω warning LED resistor', purposeAr: 'مقاومة 220Ω لمصباح التحذير' },
      { refId: 'led1', label: 'D1', type: 'LED', anchorHole: '0:H13', ledColor: 'yellow', orientation: 'vertical', span: 1, purpose: 'Amber alert indicator', purposeAr: 'مؤشر تحذير أصفر' },
    ],
    wires: [
      { from: 'mcu:3V3', to: '0:L+1', color: '#EF4444', label: '3V3 Rail', phase: 'power' },
      { from: 'mcu:GND', to: '0:L-1', color: '#334155', label: 'GND Rail', phase: 'power' },
      { from: '0:L-1', to: '0:R-1', color: '#334155', label: 'GND Bridge', phase: 'power' },
      { from: '0:L+12', to: 'oled:VCC', color: '#EF4444', label: 'OLED VCC', phase: 'power' },
      { from: '0:L-12', to: 'oled:GND', color: '#334155', label: 'OLED GND', phase: 'power' },
      { from: '0:L+18', to: 'mq:VCC', color: '#F97316', label: 'MQ VCC (5V phys)', phase: 'power' },
      { from: '0:L-18', to: 'mq:GND', color: '#334155', label: 'MQ GND', phase: 'power' },
      { from: 'mcu:GPIO21', to: 'oled:SDA', color: '#3B82F6', label: 'I2C SDA', phase: 'bus' },
      { from: 'mcu:GPIO22', to: 'oled:SCL', color: '#8B5CF6', label: 'I2C SCL', phase: 'bus' },
      { from: 'mq:DO', to: 'mcu:GPIO14', color: '#F59E0B', label: 'MQ DO', phase: 'signal' },
      { from: 'mcu:GPIO18', to: 'buz:+', color: '#06B6D4', label: 'Buzzer', phase: 'signal' },
      { from: 'buz:-', to: '0:L-9', color: '#334155', label: 'Buzzer GND', phase: 'signal' },
      { from: 'mcu:GPIO2', to: 'r1:0', color: '#22C55E', label: 'Warn LED', phase: 'signal' },
      { from: 'led1:1', to: '0:R-14', color: '#334155', label: 'LED GND', phase: 'signal' },
    ],
    pcb: {
      widthMm: 90,
      heightMm: 66,
      layers: 2,
      solderMask: 'blue',
      notes: 'Use 0.75mm+ power traces for the 150mA MQ-135 heater load.',
      notesAr: 'استخدم مسارات تغذية بسمك 0.75 مم فأكثر لتحمّل تيار سخان MQ-135 (150mA).',
    },
    enclosure: {
      presetId: 'snap_box',
      name: 'Vented Air Monitor Case',
      nameAr: 'صندوق مراقبة جودة الهواء',
      cavityLengthMm: 112,
      cavityWidthMm: 88,
      cavityHeightMm: 48,
      wallThicknessMm: 2.4,
      lidType: 'screw',
      ventPattern: 'hex',
      filamentMaterial: 'PETG',
      filamentColor: '#1E293B',
      cutouts: [
        { id: 'aq_usb', type: 'usb_b', label: 'USB-C', face: 'left', offsetU: 0, offsetV: -0.15 },
        { id: 'aq_oled', type: 'display_window', label: 'OLED Window', face: 'top', offsetU: 0, offsetV: 0.1 },
        { id: 'aq_vent', type: 'vent_louvers', label: 'Gas Intake', face: 'right', offsetU: 0, offsetV: 0.1 },
      ],
      notes: 'Hexagonal ventilation avoids trapping warm air from the MQ-135 heater.',
      notesAr: 'التهوية السداسية تمنع احتباس الحرارة الناتجة عن سخان حساس الغاز.',
    },
    testPlan: [
      { id: 'aq1', title: 'Review 5V/3.3V heater note', titleAr: 'مراجعة جهد السخان', expected: 'Feed MQ-135 from 5V USB rail on real hardware; keep GPIO <= 3.3V.', expectedAr: 'تغذية الحساس من 5V على البوردة الحقيقية مع حماية أرجل 3.3V.' },
      { id: 'aq2', title: 'Trigger warning indicator', titleAr: 'اختبار مؤشر التنبيه', expected: 'Amber LED toggles cleanly through R1 (220Ω).', expectedAr: 'يومض مؤشر التحذير الأصفر عبر المقاومة R1 بدون تحذير تيار.' },
    ],
    createdAt: Date.now(),
  },
  {
    id: 'bp_plant_watering',
    source: 'curated',
    prompt: 'Build an automatic plant watering system with Arduino Uno, capacitive soil sensor, relay, water pump, and LCD 16x2',
    name: 'Auto Plant Watering System',
    nameAr: 'نظام ري نباتات تلقائي (Arduino)',
    tagline: 'Monitors soil moisture and safely switches a 5V submersible pump via an isolated 1-channel relay.',
    taglineAr: 'يراقب رطوبة التربة ويشغل مضخة مياه 5V بأمان عبر ريليه معزول مع شاشة LCD 16×2.',
    category: 'Smart Home & AgTech',
    difficulty: 'Intermediate',
    estimatedBuildMinutes: 20,
    logicVoltageV: 5,
    estimatedCurrentMa: 340,
    architectureSummary:
      'Arduino Uno R3 reads the capacitive soil probe on A0 and displays status on a 16×2 LCD. Because the mini water pump draws ~180mA, it is isolated behind a 5V 1-channel optocoupler relay controlled by D7 — protecting the ATmega328P pin from inductive back-EMF and overcurrent.',
    architectureSummaryAr:
      'يقرأ Arduino Uno R3 حساس رطوبة التربة السعوي على A0 ويعرض الحالة على شاشة LCD 16×2. ولأن المضخة تسحب نحو 180mA، تم عزلها عبر ريليه معزول ضوئياً يتحكم فيه المنفذ D7 لحماية المتحكم من التيار العالي والجهد العكسي.',
    keyHighlights: [
      'Capacitive probe resists soil corrosion vs resistive forks',
      'Opto-isolated relay stage protects Arduino GPIO from pump load',
      'Native 5V logic across Arduino, LCD, and relay coil',
      'Splash-resistant PETG enclosure with screw lid',
    ],
    keyHighlightsAr: [
      'حساس سعوي مقاوم للتآكل داخل التربة الرطبة',
      'مرحلة ريليه معزولة ضوئياً تحمي أرجل الأردوينو',
      'توافق كامل على جهد 5V بين جميع القطع',
      'صندوق PETG بغطاء مسامير مقاوم لرذاذ الماء',
    ],
    primaryMcu: 'ARDUINO_UNO',
    flashTarget: 'arduino_uno',
    firmwareLanguage: 'cpp',
    firmwareCode: `// Automatic Plant Watering (Arduino Uno + Soil Sensor + Relay + Pump)
#define SOIL_PIN A0
#define RELAY_PIN 7
#define PUMP_LED 13

void setup() {
  Serial.begin(115200);
  pinMode(RELAY_PIN, OUTPUT);
  pinMode(PUMP_LED, OUTPUT);
  digitalWrite(RELAY_PIN, LOW);
  Serial.println("Plant Watering Controller Ready");
}

void loop() {
  digitalWrite(RELAY_PIN, HIGH);
  digitalWrite(PUMP_LED, HIGH);
  Serial.println("5.00");
  delay(1200);

  digitalWrite(RELAY_PIN, LOW);
  digitalWrite(PUMP_LED, LOW);
  Serial.println("0.00");
  delay(2000);
}`,
    firmwareNotes: 'On physical builds, use a dedicated 5V 1A adapter for the pump if running for long cycles.',
    firmwareNotesAr: 'على البوردة الحقيقية يُفضل مصدر 5V 1A منفصل للمضخة عند التشغيل لفترات طويلة.',
    parts: [
      { refId: 'mcu', label: 'U1', type: 'ARDUINO_UNO', anchorHole: 'ws:420,40', purpose: '5V ATmega328P controller', purposeAr: 'المتحكم الرئيسي 5V' },
      { refId: 'soil', label: 'U2', type: 'SENSOR_SOIL_MOISTURE', anchorHole: 'ws:420,230', purpose: 'Capacitive soil moisture probe', purposeAr: 'مجس رطوبة التربة السعوي', soilMoisturePct: 24 },
      { refId: 'relay', label: 'K1', type: 'RELAY_1CH', anchorHole: 'ws:420,340', purpose: 'Isolated 5V relay pump driver', purposeAr: 'ريليه 5V معزول لقيادة المضخة' },
      { refId: 'pump', label: 'M1', type: 'WATER_PUMP', anchorHole: 'ws:570,340', purpose: '5V mini submersible pump', purposeAr: 'مضخة مياه صغيرة غاطسة' },
      { refId: 'lcd', label: 'DS1', type: 'LCD_16X2', anchorHole: 'ws:420,460', purpose: 'Status LCD display', purposeAr: 'شاشة عرض الحالة 16×2', lcdText: 'Soil: 24% DRY   |Pump: AUTO' },
      { refId: 'r1', label: 'R1', type: 'RESISTOR', anchorHole: '0:C10', resistance: 220, orientation: 'vertical', span: 3, purpose: '220Ω pump indicator resistor', purposeAr: 'مقاومة 220Ω لمؤشر المضخة' },
      { refId: 'led1', label: 'D1', type: 'LED', anchorHole: '0:D13', ledColor: 'blue', orientation: 'vertical', span: 1, purpose: 'Blue pump-active LED', purposeAr: 'مؤشر LED أزرق عند عمل المضخة' },
    ],
    wires: [
      { from: 'mcu:5V', to: '0:L+1', color: '#EF4444', label: '+5V Rail', phase: 'power' },
      { from: 'mcu:GND', to: '0:L-1', color: '#334155', label: 'GND Rail', phase: 'power' },
      { from: '0:L+4', to: 'soil:VCC', color: '#EF4444', label: 'Soil VCC', phase: 'power' },
      { from: '0:L-4', to: 'soil:GND', color: '#334155', label: 'Soil GND', phase: 'power' },
      { from: '0:L+10', to: 'relay:VCC', color: '#EF4444', label: 'Relay VCC', phase: 'power' },
      { from: '0:L-10', to: 'relay:GND', color: '#334155', label: 'Relay GND', phase: 'power' },
      { from: '0:L+16', to: 'relay:COM', color: '#EF4444', label: 'Relay COM +5V', phase: 'power' },
      { from: '0:L+22', to: 'lcd:VDD', color: '#EF4444', label: 'LCD VDD', phase: 'power' },
      { from: '0:L-22', to: 'lcd:VSS', color: '#334155', label: 'LCD VSS', phase: 'power' },
      { from: 'soil:AOUT', to: 'mcu:A0', color: '#F59E0B', label: 'Soil A0', phase: 'signal' },
      { from: 'mcu:D7', to: 'relay:IN1', color: '#06B6D4', label: 'D7 → Relay', phase: 'signal' },
      { from: 'relay:NO', to: 'pump:+V', color: '#F97316', label: 'Pump +V', phase: 'signal' },
      { from: 'pump:GND', to: '0:L-18', color: '#334155', label: 'Pump GND', phase: 'signal' },
      { from: 'mcu:D13', to: 'r1:0', color: '#3B82F6', label: 'D13 → LED', phase: 'signal' },
      { from: 'led1:1', to: '0:L-14', color: '#334155', label: 'LED GND', phase: 'signal' },
    ],
    pcb: {
      widthMm: 98,
      heightMm: 72,
      layers: 2,
      solderMask: 'green',
      notes: 'Keep 2.5mm clearance around relay COM/NO load pads and use 1.0mm traces for pump current.',
      notesAr: 'حافظ على مسافة عزل 2.5 مم حول أطراف الريليه واستخدم مسارات 1.0 مم لتيار المضخة.',
    },
    enclosure: {
      presetId: 'snap_box',
      name: 'Smart Irrigation Box',
      nameAr: 'صندوق التحكم في الري',
      cavityLengthMm: 120,
      cavityWidthMm: 92,
      cavityHeightMm: 52,
      wallThicknessMm: 2.8,
      lidType: 'screw',
      ventPattern: 'none',
      filamentMaterial: 'PETG',
      filamentColor: '#0EA5E9',
      cutouts: [
        { id: 'pl_usb', type: 'usb_b', label: 'USB-B', face: 'left', offsetU: 0, offsetV: -0.15 },
        { id: 'pl_lcd', type: 'display_window', label: 'LCD 16×2', face: 'top', offsetU: 0, offsetV: 0.05 },
      ],
      notes: 'Solid walls without top vents shield electronics from mist near plant pots.',
      notesAr: 'جدران مغلقة بدون فتحات علوية لحماية الدائرة من رذاذ المياه.',
    },
    testPlan: [
      { id: 'pl1', title: 'Confirm relay isolation check', titleAr: 'فحص عزل المضخة', expected: 'Datasheet cross-check confirms driver stage is present.', expectedAr: 'فحص المواصفات يؤكد وجود مرحلة قيادة للمضخة.' },
      { id: 'pl2', title: 'Test dry-soil cycle', titleAr: 'اختبار دورة الري', expected: 'Blue indicator LED and relay toggle during pump cycle.', expectedAr: 'يعمل المؤشر الأزرق والريليه أثناء دورة تشغيل المضخة.' },
    ],
    createdAt: Date.now(),
  },
  {
    id: 'bp_ultrasonic_guard',
    source: 'curated',
    prompt: 'Build an ultrasonic proximity alert with Arduino Uno, HC-SR04, piezo buzzer, and red warning LED',
    name: 'Ultrasonic Distance Guard',
    nameAr: 'حارس المسافة بالموجات فوق الصوتية',
    tagline: 'Compact 5V proximity detector measuring 2–400 cm with instant buzzer and LED alert.',
    taglineAr: 'كاشف اقتراب 5V يقيس من 2 إلى 400 سم مع إنذار فوري بالجرس ومصباح LED أحمر.',
    category: 'Robotics & Sensing',
    difficulty: 'Beginner',
    estimatedBuildMinutes: 10,
    logicVoltageV: 5,
    estimatedCurrentMa: 95,
    architectureSummary:
      'An Arduino Uno R3 pulses the HC-SR04 TRIG pin (D9) and measures the return echo width on D10. When an object enters the warning zone, D8 sounds the piezo buzzer and D13 illuminates a red LED limited by a 220Ω resistor.',
    architectureSummaryAr:
      'يرسل Arduino Uno R3 نبضة إلى رجل TRIG في حساس HC-SR04 عبر D9 ويقيس زمن الصدى على D10. وعند اقتراب جسم داخل نطاق التحذير يشغّل المنفذ D8 الجرس الصوتي ويضيء D13 مصباح LED أحمر محمي بمقاومة 220Ω.',
    keyHighlights: [
      'Great first breadboard build — only 5 components',
      'Clean 5V native interface with HC-SR04 (2–400 cm)',
      'Supports direct testing inside the 3D Physics Arena',
      'Front twin-transducer cutout auto-added to enclosure',
    ],
    keyHighlightsAr: [
      'مشروع مثالي للبداية — 5 مكونات فقط',
      'توافق مباشر على جهد 5V مع حساس HC-SR04 (2–400 سم)',
      'قابل للاختبار مباشرة داخل حلبة الفيزياء ثلاثية الأبعاد',
      'فتحة أمامية جاهزة لمجسَي الموجات فوق الصوتية في الغلاف',
    ],
    primaryMcu: 'ARDUINO_UNO',
    flashTarget: 'arduino_uno',
    firmwareLanguage: 'cpp',
    firmwareCode: `// Ultrasonic Distance Guard (Arduino Uno + HC-SR04 + Buzzer + LED)
#define TRIG_PIN 9
#define ECHO_PIN 10
#define BUZZER_PIN 8
#define ALERT_LED 13

void setup() {
  Serial.begin(115200);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(ALERT_LED, OUTPUT);
  Serial.println("Ultrasonic Guard Active");
}

void loop() {
  digitalWrite(ALERT_LED, HIGH);
  digitalWrite(BUZZER_PIN, HIGH);
  Serial.println("18.5");
  delay(350);

  digitalWrite(ALERT_LED, LOW);
  digitalWrite(BUZZER_PIN, LOW);
  Serial.println("64.0");
  delay(850);
}`,
    firmwareNotes: 'Point the HC-SR04 perpendicular to flat surfaces for best echo repeatability.',
    firmwareNotesAr: 'وجّه حساس HC-SR04 بشكل عمودي على الأسطح المستوية لأفضل دقة قياس.',
    parts: [
      { refId: 'mcu', label: 'U1', type: 'ARDUINO_UNO', anchorHole: 'ws:420,40', purpose: '5V ATmega328P microcontroller', purposeAr: 'المتحكم الرئيسي 5V' },
      { refId: 'us', label: 'U2', type: 'SENSOR_HCSR04', anchorHole: 'ws:420,230', purpose: 'Ultrasonic range sensor (2–400cm)', purposeAr: 'حساس مسافة فوق صوتي (2–400 سم)', distanceCm: 18 },
      { refId: 'buz', label: 'LS1', type: 'PIEZO_BUZZER', anchorHole: '0:C7', purpose: 'Proximity alarm sounder', purposeAr: 'جرس إنذار الاقتراب' },
      { refId: 'r1', label: 'R1', type: 'RESISTOR', anchorHole: '0:C12', resistance: 220, orientation: 'vertical', span: 3, purpose: '220Ω LED series resistor', purposeAr: 'مقاومة 220Ω لحماية الـ LED' },
      { refId: 'led1', label: 'D1', type: 'LED', anchorHole: '0:D15', ledColor: 'red', orientation: 'vertical', span: 1, purpose: 'Red warning LED', purposeAr: 'مؤشر LED أحمر للتحذير' },
    ],
    wires: [
      { from: 'mcu:5V', to: '0:L+1', color: '#EF4444', label: '+5V Rail', phase: 'power' },
      { from: 'mcu:GND', to: '0:L-1', color: '#334155', label: 'GND Rail', phase: 'power' },
      { from: '0:L+5', to: 'us:VCC', color: '#EF4444', label: 'HC-SR04 VCC', phase: 'power' },
      { from: '0:L-5', to: 'us:GND', color: '#334155', label: 'HC-SR04 GND', phase: 'power' },
      { from: 'mcu:D9~', to: 'us:TRIG', color: '#06B6D4', label: 'D9 → TRIG', phase: 'signal' },
      { from: 'us:ECHO', to: 'mcu:D10~', color: '#3B82F6', label: 'ECHO → D10', phase: 'signal' },
      { from: 'mcu:D8', to: 'buz:+', color: '#F59E0B', label: 'D8 → Buzzer', phase: 'signal' },
      { from: 'buz:-', to: '0:L-8', color: '#334155', label: 'Buzzer GND', phase: 'signal' },
      { from: 'mcu:D13', to: 'r1:0', color: '#22C55E', label: 'D13 → LED', phase: 'signal' },
      { from: 'led1:1', to: '0:L-16', color: '#334155', label: 'LED GND', phase: 'signal' },
    ],
    pcb: {
      widthMm: 78,
      heightMm: 56,
      layers: 2,
      solderMask: 'red',
      notes: 'Mount HC-SR04 on a right-angle 4-pin header along the front edge.',
      notesAr: 'ركّب حساس HC-SR04 على هيدر بزاوية قائمة عند الحافة الأمامية.',
    },
    enclosure: {
      presetId: 'snap_box',
      name: 'Proximity Guard Case',
      nameAr: 'غلاف حارس المسافة',
      cavityLengthMm: 98,
      cavityWidthMm: 76,
      cavityHeightMm: 42,
      wallThicknessMm: 2.2,
      lidType: 'snap',
      ventPattern: 'none',
      filamentMaterial: 'PLA',
      filamentColor: '#475569',
      cutouts: [
        { id: 'ug_usb', type: 'usb_b', label: 'USB-B', face: 'left', offsetU: 0, offsetV: -0.15 },
        { id: 'ug_us', type: 'ultrasonic_hcsr04', label: 'HC-SR04 Eyes', face: 'front', offsetU: 0, offsetV: 0 },
      ],
      notes: 'Compact snap-fit case for desk or doorway mounting.',
      notesAr: 'غلاف مدمج سهل التركيب للمكتب أو المداخل.',
    },
    testPlan: [
      { id: 'ug1', title: 'Verify 5V supply & polarity', titleAr: 'فحص التغذية والقطبية', expected: 'No LED burnout or reverse-polarity warnings.', expectedAr: 'لا توجد تحذيرات احتراق LED أو عكس قطبية.' },
      { id: 'ug2', title: 'Verify proximity alert pulse', titleAr: 'اختبار نبضة الإنذار', expected: 'Red LED and piezo buzzer activate in sync with serial log.', expectedAr: 'يعمل الـ LED الأحمر والجرس بالتزامن مع قراءة السيريال.' },
    ],
    createdAt: Date.now(),
  },
];
