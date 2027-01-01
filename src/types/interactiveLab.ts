export type LedColorId = 'red' | 'green' | 'blue' | 'yellow';

export interface LedSpec {
  id: LedColorId;
  nameAr: string;
  nameEn: string;
  forwardVoltage: number;
  hex: string;
  glowHex: string;
}

export const LED_SPECS: Record<LedColorId, LedSpec> = {
  red: {
    id: 'red',
    nameAr: 'أحمر',
    nameEn: 'Red',
    forwardVoltage: 2.0,
    hex: '#ef4444',
    glowHex: '#ff6b6b',
  },
  green: {
    id: 'green',
    nameAr: 'أخضر',
    nameEn: 'Green',
    forwardVoltage: 2.2,
    hex: '#22c55e',
    glowHex: '#4ade80',
  },
  yellow: {
    id: 'yellow',
    nameAr: 'أصفر',
    nameEn: 'Yellow',
    forwardVoltage: 2.1,
    hex: '#eab308',
    glowHex: '#fde047',
  },
  blue: {
    id: 'blue',
    nameAr: 'أزرق',
    nameEn: 'Blue',
    forwardVoltage: 3.0,
    hex: '#3b82f6',
    glowHex: '#60a5fa',
  },
};

export const LED_ORDER: LedColorId[] = ['red', 'green', 'yellow', 'blue'];

export type LessonPartId = 'battery' | 'switch' | 'potentiometer' | 'led';
export type LabCameraPreset = 'iso' | 'top' | 'front';
export type LessonTabId = 'overview' | 'circuit' | 'parts' | 'math';

export interface TrackLessonMeta {
  id: 'basics' | 'resistors' | 'led' | 'capacitors' | 'motors';
  index: number;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  available: boolean;
}

export const LESSONS_TRACK: TrackLessonMeta[] = [
  {
    id: 'basics',
    index: 1,
    titleAr: 'الأساسيات',
    titleEn: 'Basics',
    subtitleAr: 'الجهد والتيار والدائرة المغلقة',
    available: false,
  },
  {
    id: 'resistors',
    index: 2,
    titleAr: 'المقاومات',
    titleEn: 'Resistors',
    subtitleAr: 'قانون أوم والحد من التيار',
    available: false,
  },
  {
    id: 'led',
    index: 3,
    titleAr: 'LED',
    titleEn: 'LED',
    subtitleAr: 'مفتاح ومقاومة متغيرة وحركة تيار',
    available: true,
  },
  {
    id: 'capacitors',
    index: 4,
    titleAr: 'المكثفات',
    titleEn: 'Capacitors',
    subtitleAr: 'الشحن والتفريغ وتنعيم الجهد',
    available: false,
  },
  {
    id: 'motors',
    index: 5,
    titleAr: 'المحركات',
    titleEn: 'Motors',
    subtitleAr: 'السرعة RPM وعكس الاتجاه',
    available: false,
  },
];

export interface LedCircuitState {
  switchClosed: boolean;
  supplyVoltage: number; // 3..12 V
  resistanceOhms: number; // 50..2000 Ω
  ledColor: LedColorId;
  showCurrent: boolean;
  showLabels: boolean;
}

export interface LedCircuitMetrics {
  forwardVoltage: number;
  resistorVoltage: number;
  currentMa: number;
  ledPowerMw: number;
  resistorPowerMw: number;
  brightness: number; // 0..1 visual brightness
  status: 'open' | 'low-voltage' | 'dim' | 'optimal' | 'high' | 'danger';
  statusAr: string;
}

export function calculateLedCircuit(state: LedCircuitState): LedCircuitMetrics {
  const spec = LED_SPECS[state.ledColor];
  const vf = spec.forwardVoltage;
  const r = Math.max(10, state.resistanceOhms);

  if (!state.switchClosed) {
    return {
      forwardVoltage: vf,
      resistorVoltage: 0,
      currentMa: 0,
      ledPowerMw: 0,
      resistorPowerMw: 0,
      brightness: 0,
      status: 'open',
      statusAr: 'المفتاح مفتوح — الدائرة مقطوعة',
    };
  }

  if (state.supplyVoltage <= vf) {
    return {
      forwardVoltage: vf,
      resistorVoltage: 0,
      currentMa: 0,
      ledPowerMw: 0,
      resistorPowerMw: 0,
      brightness: 0,
      status: 'low-voltage',
      statusAr: `الجهد أقل من جهد تشغيل LED (${vf.toFixed(1)}V)`,
    };
  }

  const vr = state.supplyVoltage - vf;
  const currentA = vr / r;
  const currentMa = currentA * 1000;
  const ledPowerMw = vf * currentMa;
  const resistorPowerMw = vr * currentMa;
  const brightness = Math.min(1, Math.pow(Math.min(currentMa, 30) / 20, 0.72));

  let status: LedCircuitMetrics['status'] = 'optimal';
  let statusAr = 'تيار مثالي وآمن لإضاءة واضحة';

  if (currentMa < 2.5) {
    status = 'dim';
    statusAr = 'إضاءة خافتة — قلّل المقاومة أو ارفع الجهد';
  } else if (currentMa > 30) {
    status = 'danger';
    statusAr = 'تحذير: تيار مرتفع جداً قد يتلف LED!';
  } else if (currentMa > 22) {
    status = 'high';
    statusAr = 'تيار مرتفع — يُفضّل زيادة المقاومة';
  }

  return {
    forwardVoltage: vf,
    resistorVoltage: vr,
    currentMa,
    ledPowerMw,
    resistorPowerMw,
    brightness,
    status,
    statusAr,
  };
}

export interface PartInfoItem {
  id: LessonPartId;
  nameAr: string;
  symbol: string;
  roleAr: string;
  tipAr: string;
}

export const LESSON_PARTS_INFO: PartInfoItem[] = [
  {
    id: 'battery',
    nameAr: 'مصدر الجهد المستمر',
    symbol: 'Vs',
    roleAr: 'يولّد فرق الجهد الكهربائي الذي يدفع الشحنات عبر الدائرة المغلقة.',
    tipAr: 'الطرف الأحمر موجب (+) والطرف الأزرق/الأسود سالب (−).',
  },
  {
    id: 'switch',
    nameAr: 'المفتاح الكهربائي',
    symbol: 'SW',
    roleAr: 'يفتح الدائرة لقطع التيار أو يغلقها للسماح بمروره. يمكنك النقر عليه مباشرةً في المشهد 3D.',
    tipAr: 'مفتاح مفتوح = مقاومة لانهائية = تيار 0 mA.',
  },
  {
    id: 'potentiometer',
    nameAr: 'المقاومة المتغيرة',
    symbol: 'RV',
    roleAr: 'تتحكم في شدة التيار المار عبر LED كلما غيّرت زاوية القرص.',
    tipAr: 'زيادة المقاومة تُقلل التيار وتُخفّت الإضاءة وتحمي الثنائي.',
  },
  {
    id: 'led',
    nameAr: 'ثنائي باعث للضوء LED',
    symbol: 'D1',
    roleAr: 'يحوّل الطاقة الكهربائية إلى ضوء عند مرور تيار من الأنود (+) إلى الكاثود (−).',
    tipAr: 'التيار الآمن لمعظم مصابيح LED 5mm يتراوح بين 5 و20 mA.',
  },
];

export interface SavedInteractiveLabData {
  completedLessons: string[];
  circuit: LedCircuitState;
}

const STORAGE_KEY = 'cf_interactive_lab_v1';

export const DEFAULT_LED_CIRCUIT_STATE: LedCircuitState = {
  switchClosed: true,
  supplyVoltage: 5.0,
  resistanceOhms: 330,
  ledColor: 'red',
  showCurrent: true,
  showLabels: true,
};

export function loadInteractiveLabData(): SavedInteractiveLabData {
  if (typeof window === 'undefined') {
    return { completedLessons: [], circuit: { ...DEFAULT_LED_CIRCUIT_STATE } };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { completedLessons: [], circuit: { ...DEFAULT_LED_CIRCUIT_STATE } };
    const parsed = JSON.parse(raw) as Partial<SavedInteractiveLabData>;
    const color =
      parsed.circuit?.ledColor && parsed.circuit.ledColor in LED_SPECS
        ? parsed.circuit.ledColor
        : DEFAULT_LED_CIRCUIT_STATE.ledColor;
    return {
      completedLessons: Array.isArray(parsed.completedLessons)
        ? parsed.completedLessons.filter((x): x is string => typeof x === 'string')
        : [],
      circuit: {
        switchClosed:
          typeof parsed.circuit?.switchClosed === 'boolean'
            ? parsed.circuit.switchClosed
            : DEFAULT_LED_CIRCUIT_STATE.switchClosed,
        supplyVoltage: Math.min(
          12,
          Math.max(3, Number(parsed.circuit?.supplyVoltage ?? DEFAULT_LED_CIRCUIT_STATE.supplyVoltage))
        ),
        resistanceOhms: Math.min(
          2000,
          Math.max(50, Number(parsed.circuit?.resistanceOhms ?? DEFAULT_LED_CIRCUIT_STATE.resistanceOhms))
        ),
        ledColor: color,
        showCurrent:
          typeof parsed.circuit?.showCurrent === 'boolean'
            ? parsed.circuit.showCurrent
            : true,
        showLabels:
          typeof parsed.circuit?.showLabels === 'boolean'
            ? parsed.circuit.showLabels
            : true,
      },
    };
  } catch {
    return { completedLessons: [], circuit: { ...DEFAULT_LED_CIRCUIT_STATE } };
  }
}

export function saveInteractiveLabData(data: SavedInteractiveLabData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}
