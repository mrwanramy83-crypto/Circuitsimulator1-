export type BoardId = 'uno' | 'nano' | 'mega' | 'esp32' | 'nodemcu' | 'pico';
export type LabCameraView = 'iso' | 'top' | 'bottom' | 'front';
export type VirtualLabMode = 'explore' | 'mission' | 'code';

export interface BoardMeta {
  id: BoardId;
  name: string;
  subtitleAr: string;
  voltage: string;
  available: boolean;
}

export const BOARD_CATALOG: BoardMeta[] = [
  { id: 'uno', name: 'Uno R3', subtitleAr: 'لوحة التعلم القياسية', voltage: '5V', available: true },
  { id: 'nano', name: 'Nano', subtitleAr: 'مدمجة لمشاريع الجيب', voltage: '5V', available: false },
  { id: 'mega', name: 'Mega 2560', subtitleAr: 'منافذ كثيرة للمشاريع الكبيرة', voltage: '5V', available: false },
  { id: 'esp32', name: 'ESP32 DevKit', subtitleAr: 'Wi-Fi وBluetooth مدمج', voltage: '3.3V', available: false },
  { id: 'nodemcu', name: 'NodeMCU', subtitleAr: 'ESP8266 لإنترنت الأشياء', voltage: '3.3V', available: false },
  { id: 'pico', name: 'Raspberry Pi Pico', subtitleAr: 'معالج RP2040 ثنائي النواة', voltage: '3.3V', available: false },
];

export type UnoInspectPartId =
  | 'pcb'
  | 'atmega'
  | 'usb'
  | 'dc_jack'
  | 'crystal'
  | 'reset_btn'
  | 'headers_digital'
  | 'headers_analog'
  | 'headers_power';

export interface AssemblyStepSpec {
  step: number;
  partId: UnoInspectPartId;
  titleAr: string;
  descAr: string;
}

export const UNO_ASSEMBLY_STEPS: AssemblyStepSpec[] = [
  {
    step: 1,
    partId: 'pcb',
    titleAr: 'اللوحة المطبوعة (PCB)',
    descAr: 'القاعدة الزرقاء المخضرة التي تحمل المسارات النحاسية وتربط جميع المكونات كهربائياً.',
  },
  {
    step: 2,
    partId: 'atmega',
    titleAr: 'المتحكم ATmega328P',
    descAr: 'العقل المدبّر للوحة: ينفّذ كود Arduino ويقرأ المداخل ويشغّل المخارج.',
  },
  {
    step: 3,
    partId: 'usb',
    titleAr: 'منفذ USB-B',
    descAr: 'يستخدم لرفع الكود من الحاسوب وتغذية اللوحة بجهد 5V عبر الكابل.',
  },
  {
    step: 4,
    partId: 'dc_jack',
    titleAr: 'مقبس الطاقة DC',
    descAr: 'مدخل طاقة خارجية (7–12V) لتشغيل المشاريع دون الحاجة للحاسوب.',
  },
  {
    step: 5,
    partId: 'crystal',
    titleAr: 'مذبذب الكريستال 16MHz',
    descAr: 'يوفر نبضات الساعة الدقيقة لتشغيل المعالج بسرعة 16 مليون دورة في الثانية.',
  },
  {
    step: 6,
    partId: 'reset_btn',
    titleAr: 'زر إعادة التشغيل Reset',
    descAr: 'يعيد تشغيل البرنامج من بدايته عند الضغط عليه.',
  },
  {
    step: 7,
    partId: 'headers_digital',
    titleAr: 'منافذ الإدخال/الإخراج الرقمية (0–13)',
    descAr: 'تقرأ وتُخرج إشارات رقمية (HIGH/LOW) وموجات PWM على المنافذ المميزة (~).',
  },
  {
    step: 8,
    partId: 'headers_analog',
    titleAr: 'المنافذ التناظرية (A0–A5)',
    descAr: 'تقيس الجهد من 0 إلى 5V وتحوّله إلى رقم بين 0 و1023 لقراءة الحساسات والمقابض.',
  },
  {
    step: 9,
    partId: 'headers_power',
    titleAr: 'منافذ الطاقة (5V / 3.3V / GND)',
    descAr: 'تغذي الحساسات والمحركات الصغيرة بالطاقة والطرف الأرضي المشترك.',
  },
];

export interface FindQuizTarget {
  id: UnoInspectPartId;
  promptAr: string;
  hintAr: string;
}

export const UNO_FIND_TARGETS: FindQuizTarget[] = [
  { id: 'usb', promptAr: 'أين منفذ USB-B لرفع الكود؟', hintAr: 'القطعة المعدنية الفضية الكبيرة على الحافة اليسرى.' },
  { id: 'atmega', promptAr: 'المس المتحكم الرئيسي ATmega328P', hintAr: 'الشريحة المستطيلة السوداء الطويلة في وسط اللوحة.' },
  { id: 'reset_btn', promptAr: 'أين زر إعادة التشغيل Reset؟', hintAr: 'الزر الصغير قرب منفذ USB.' },
  { id: 'dc_jack', promptAr: 'أين مقبس الطاقة الخارجي DC؟', hintAr: 'المقبس الأسود الأسطواني أسفل منفذ USB.' },
  { id: 'crystal', promptAr: 'المس مذبذب الكريستال 16MHz', hintAr: 'العلبة المعدنية البيضاوية الفضية قرب الشريحة.' },
  { id: 'headers_analog', promptAr: 'أين المنافذ التناظرية A0–A5؟', hintAr: 'صف المنافذ السفلي على اليمين.' },
  { id: 'headers_digital', promptAr: 'أين المنافذ الرقمية 0–13 (ومنها D9 PWM)؟', hintAr: 'صف المنافذ العلوي على طول الحافة الخلفية.' },
  { id: 'headers_power', promptAr: 'أين منافذ الطاقة 5V و GND؟', hintAr: 'صف المنافذ السفلي على اليسار.' },
];

export interface PinRequirement {
  from: string;
  to: string;
  color: string;
  labelAr: string;
  hintAr: string;
}

export interface PinDefinition {
  id: string;
  label: string;
  group: 'uno' | 'pot' | 'servo';
  role: '5v' | 'gnd' | 'analog' | 'pwm' | 'signal';
  color: string;
}

export interface MissionJsonEntry {
  id: string;
  number: number;
  titleAr: string;
  boardId: BoardId;
  levelAr: string;
  durationAr: string;
  descriptionAr: string;
  available: boolean;
  requiredWires: PinRequirement[];
  arduinoCode: string;
}

export interface UserWire {
  id: string;
  from: string;
  to: string;
  color: string;
  labelAr: string;
}

export interface SavedVirtualLabData {
  completedMissions: string[];
  findBestScore: number;
  soundEnabled: boolean;
  knobValue: number;
}

const STORAGE_KEY = 'cf_virtual_lab_v1';

export function loadVirtualLabData(): SavedVirtualLabData {
  if (typeof window === 'undefined') {
    return { completedMissions: [], findBestScore: 0, soundEnabled: true, knobValue: 512 };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { completedMissions: [], findBestScore: 0, soundEnabled: true, knobValue: 512 };
    }
    const parsed = JSON.parse(raw) as Partial<SavedVirtualLabData>;
    return {
      completedMissions: Array.isArray(parsed.completedMissions)
        ? parsed.completedMissions.filter((x): x is string => typeof x === 'string')
        : [],
      findBestScore: typeof parsed.findBestScore === 'number' ? parsed.findBestScore : 0,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      knobValue:
        typeof parsed.knobValue === 'number'
          ? Math.max(0, Math.min(1023, Math.round(parsed.knobValue)))
          : 512,
    };
  } catch {
    return { completedMissions: [], findBestScore: 0, soundEnabled: true, knobValue: 512 };
  }
}

export function saveVirtualLabData(data: SavedVirtualLabData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function normalizeWirePair(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}
