export type DriveMode = 'auto' | 'manual';
export type ManualCommand = 'stop' | 'forward' | 'backward' | 'left' | 'right';
export type CarCameraMode = 'iso' | 'follow' | 'top' | 'fpv' | 'orbit';

export type RobotStatePhase =
  | 'idle'
  | 'driving'
  | 'stopping'
  | 'scan_right'
  | 'scan_left'
  | 'backing'
  | 'turning_right'
  | 'turning_left'
  | 'manual';

export interface ObstacleDef {
  id: string;
  x: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  labelAr: string;
  labelEn: string;
}

export interface ObstacleMapItem {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  label?: string;
}

export interface RobotTelemetry {
  x: number;
  z: number;
  headingRad: number;
  speedCms: number;
  distanceCm: number;
  servoAngleDeg: number; // 0 = full right, 90 = center, 180 = full left
  phase: RobotStatePhase;
  rightScanCm: number | null;
  leftScanCm: number | null;
  hitX: number | null;
  hitZ: number | null;
  avoidedCount: number;
  collided: boolean;
}

export interface PinMapEntry {
  moduleAr: string;
  moduleEn: string;
  pinLabel: string;
  esp32Pin: string;
  noteAr: string;
  noteEn: string;
  warning?: boolean;
}

export interface CarBomEntry {
  id: string;
  nameAr: string;
  nameEn: string;
  qty: string;
  specAr: string;
  specEn: string;
  critical?: boolean;
}

export interface CarProgramConfig {
  stopDistanceCm: number;
  scanRightDeg: number;
  scanLeftDeg: number;
  reverseMs: number;
  turnMs: number;
  autoAvoidEnabled: boolean;
}

export type CarTestId =
  | 'ultrasonic_sweep'
  | 'drive_forward'
  | 'drive_reverse'
  | 'obstacle_stop'
  | 'safety_divider';

export type CarTestStatus = 'pending' | 'running' | 'passed' | 'warning';

export interface CarObstacleLogEntry {
  id: number;
  timeLabel: string;
  distanceCm: number;
  actionAr: string;
  actionEn: string;
  severity: 'warn' | 'danger' | 'ok';
}

export const DEFAULT_CAR_PROGRAM_CONFIG: CarProgramConfig = {
  stopDistanceCm: 32,
  scanRightDeg: 25,
  scanLeftDeg: 155,
  reverseMs: 480,
  turnMs: 520,
  autoAvoidEnabled: true,
};

export const ARENA_HALF_SIZE = 8.0; // Matches ImaginedArena 16x16 workbench mat
export const CAR_LAB_HALF_SIZE = 6.2; // Inner cardboard obstacle zone
export const CM_PER_UNIT = 20; // 1 scene unit ≈ 20 cm
export const MAX_SENSOR_CM = 140;

export const ARENA_OBSTACLES: ObstacleDef[] = [
  { id: 'box1', x: 0.1, z: -2.8, w: 1.5, h: 1.15, d: 1.15, color: '#C89B6E', labelAr: 'صندوق A', labelEn: 'Box A' },
  { id: 'box2', x: 3.1, z: -0.6, w: 1.25, h: 1.35, d: 1.4, color: '#B5835A', labelAr: 'صندوق B', labelEn: 'Box B' },
  { id: 'box3', x: -3.0, z: -1.4, w: 1.35, h: 1.0, d: 1.35, color: '#D4A373', labelAr: 'صندوق C', labelEn: 'Box C' },
  { id: 'box4', x: -1.6, z: 3.0, w: 1.8, h: 1.1, d: 1.05, color: '#BC8A5F', labelAr: 'صندوق D', labelEn: 'Box D' },
  { id: 'box5', x: 2.8, z: 2.9, w: 1.2, h: 1.25, d: 1.2, color: '#C89B6E', labelAr: 'صندوق E', labelEn: 'Box E' },
];

export const ESP32_CAR_PINOUT: PinMapEntry[] = [
  {
    moduleAr: 'L9110S (المحركات اليسرى)',
    moduleEn: 'L9110S (Left Motors)',
    pinLabel: 'A-1A / A-1B',
    esp32Pin: 'GPIO 25 / 26',
    noteAr: 'اتجاه وسرعة PWM',
    noteEn: 'Direction & PWM speed',
  },
  {
    moduleAr: 'L9110S (المحركات اليمنى)',
    moduleEn: 'L9110S (Right Motors)',
    pinLabel: 'B-1A / B-1B',
    esp32Pin: 'GPIO 27 / 14',
    noteAr: 'اتجاه وسرعة PWM',
    noteEn: 'Direction & PWM speed',
  },
  {
    moduleAr: 'L9110S (التغذية)',
    moduleEn: 'L9110S (Power)',
    pinLabel: 'VCC / GND',
    esp32Pin: '7.4V / GND',
    noteAr: 'من بطاريتي 18650 مع أرضي مشترك',
    noteEn: 'From dual 18650 pack with common GND',
    warning: true,
  },
  {
    moduleAr: 'HC-SR04 (الموجات)',
    moduleEn: 'HC-SR04 (Ultrasonic)',
    pinLabel: 'TRIG',
    esp32Pin: 'GPIO 5',
    noteAr: 'نبضة إرسال 10µs',
    noteEn: '10µs trigger pulse',
  },
  {
    moduleAr: 'HC-SR04 (الموجات)',
    moduleEn: 'HC-SR04 (Ultrasonic)',
    pinLabel: 'ECHO',
    esp32Pin: 'GPIO 18',
    noteAr: 'عبر مقسم جهد 1kΩ + 2kΩ (5V ← 3.3V)',
    noteEn: 'Via 1kΩ + 2kΩ voltage divider (5V → 3.3V)',
    warning: true,
  },
  {
    moduleAr: 'SG90 (السيرفو)',
    moduleEn: 'SG90 (Servo)',
    pinLabel: 'SIG / 5V / GND',
    esp32Pin: 'GPIO 13',
    noteAr: 'تغذية 5V مستقلة عن منفذ 3.3V',
    noteEn: '5V buck supply separate from 3.3V pin',
  },
];

export const ESP32_CAR_BOM: CarBomEntry[] = [
  {
    id: 'esp32',
    nameAr: 'لوحة ESP32 DevKit V1',
    nameEn: 'ESP32 DevKit V1 Board',
    qty: '1×',
    specAr: 'منطق 3.3V · Wi-Fi / BLE',
    specEn: '3.3V logic · Wi-Fi / BLE',
  },
  {
    id: 'l9110s',
    nameAr: 'درايفر محركات L9110S',
    nameEn: 'L9110S Dual Motor Driver',
    qty: '1×',
    specAr: 'قناتان PWM حتى 800mA لكل قناة',
    specEn: 'Dual H-Bridge PWM driver',
  },
  {
    id: 'tt_motors',
    nameAr: 'محركات TT مع عجلات مطاطية',
    nameEn: 'TT Gearmotors + Rubber Wheels',
    qty: '4×',
    specAr: '3–6V · نسبة تروس 1:48',
    specEn: '3–6V · 1:48 gearbox ratio',
  },
  {
    id: 'hcsr04',
    nameAr: 'حساس مسافة HC-SR04',
    nameEn: 'HC-SR04 Ultrasonic Sensor',
    qty: '1×',
    specAr: 'مدى 2–400cm · تغذية 5V',
    specEn: '2–400cm range · 5V supply',
  },
  {
    id: 'sg90',
    nameAr: 'محرك سيرفو SG90 (9g)',
    nameEn: 'SG90 Micro Servo (9g)',
    qty: '1×',
    specAr: 'زاوية مسح 0°–180° لتثبيت الحساس',
    specEn: '0°–180° pan turret mount',
  },
  {
    id: 'battery',
    nameAr: 'بطاريتا 18650 Li-Ion + حامل',
    nameEn: 'Dual 18650 Li-Ion Cells + Holder',
    qty: '2×',
    specAr: '7.4V–8.4V · يوصى ببطاريات محمية BMS',
    specEn: '7.4V–8.4V · Use BMS-protected cells',
    critical: true,
  },
  {
    id: 'buck',
    nameAr: 'منظم جهد 5V Buck Converter',
    nameEn: '5V Buck Step-Down Converter',
    qty: '1×',
    specAr: 'يخفض 7.4V إلى 5V ثابتة لـ ESP32 والسيرفو',
    specEn: 'Steps 7.4V down to 5V for ESP32 & Servo',
    critical: true,
  },
  {
    id: 'divider',
    nameAr: 'مقاومات مقسم جهد (1kΩ + 2kΩ)',
    nameEn: 'Voltage Divider Resistors (1kΩ + 2kΩ)',
    qty: '1×',
    specAr: 'إلزامية لحماية طرف ECHO (5V ← 3.3V)',
    specEn: 'Required to protect ECHO GPIO (5V → 3.3V)',
    critical: true,
  },
  {
    id: 'chassis',
    nameAr: 'هيكل أكريليك مزدوج الطبقات',
    nameEn: 'Double-Deck Acrylic 4WD Chassis',
    qty: '1×',
    specAr: 'مع قوائم نحاسية ومسامير تثبيت',
    specEn: 'With brass standoffs & fasteners',
  },
  {
    id: 'switch_wires',
    nameAr: 'مفتاح طاقة + أسلاك Jumper ملونة',
    nameEn: 'Slide Power Switch + Jumper Harness',
    qty: '1×',
    specAr: 'Male-Female / Female-Female',
    specEn: 'Color-coded signal & power wires',
  },
];

export const PROGRAM_FLOW_STEPS: Array<{
  id: 'drive' | 'detect' | 'stop' | 'scan_r' | 'scan_l' | 'turn';
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'drive', labelAr: 'تقدّم للأمام', labelEn: 'Drive Forward' },
  { id: 'detect', labelAr: 'كشف حاجز', labelEn: 'Detect Obstacle' },
  { id: 'stop', labelAr: 'توقّف', labelEn: 'Stop Motors' },
  { id: 'scan_r', labelAr: 'فحص اليمين', labelEn: 'Scan Right' },
  { id: 'scan_l', labelAr: 'فحص اليسار', labelEn: 'Scan Left' },
  { id: 'turn', labelAr: 'تغيير الاتجاه', labelEn: 'Turn & Clear' },
];

export function mapPhaseToFlowStep(
  phase: RobotStatePhase,
  distanceCm: number,
  stopThresholdCm = 32
): 'drive' | 'detect' | 'stop' | 'scan_r' | 'scan_l' | 'turn' | null {
  switch (phase) {
    case 'driving':
      return distanceCm < stopThresholdCm + 15 ? 'detect' : 'drive';
    case 'stopping':
      return 'stop';
    case 'scan_right':
      return 'scan_r';
    case 'scan_left':
      return 'scan_l';
    case 'backing':
    case 'turning_right':
    case 'turning_left':
      return 'turn';
    default:
      return null;
  }
}

export const PHASE_LABEL_AR: Record<RobotStatePhase, string> = {
  idle: 'متوقفة',
  driving: 'تتقدّم للأمام',
  stopping: 'حاجز قريب — توقّف',
  scan_right: 'تفحص جهة اليمين...',
  scan_left: 'تفحص جهة اليسار...',
  backing: 'ترجع للخلف لتوسعة المساحة',
  turning_right: 'تنعطف يميناً',
  turning_left: 'تنعطف يساراً',
  manual: 'تحكم يدوي',
};

export const PHASE_LABEL_EN: Record<RobotStatePhase, string> = {
  idle: 'Idle',
  driving: 'Driving Forward',
  stopping: 'Obstacle — Stopping',
  scan_right: 'Scanning Right...',
  scan_left: 'Scanning Left...',
  backing: 'Reversing',
  turning_right: 'Turning Right',
  turning_left: 'Turning Left',
  manual: 'Manual Control',
};

/** Generate live Arduino / ESP32 C++ code synchronized with the Arena's car configuration. */
export function generateEsp32CarCode(cfg: CarProgramConfig, speedPct: number): string {
  const safeSpeed = Number.isFinite(speedPct) ? Math.max(35, Math.min(100, Math.round(speedPct))) : 75;
  const pwm = Math.round((safeSpeed / 100) * 255);
  return `// ESP32 4WD Obstacle-Avoiding Robot Car (Maro Lab Arena)
#include <ESP32Servo.h>

#define L_IN1 25
#define L_IN2 26
#define R_IN1 27
#define R_IN2 14
#define TRIG_PIN 5
#define ECHO_PIN 18   // 5V -> 3.3V divider (1k + 2k)!
#define SERVO_PIN 13

const int STOP_DIST_CM   = ${cfg.stopDistanceCm};
const int SCAN_RIGHT_DEG = ${cfg.scanRightDeg};
const int SCAN_LEFT_DEG  = ${cfg.scanLeftDeg};
const int DRIVE_PWM      = ${pwm}; // ${safeSpeed}%
const int REVERSE_MS     = ${cfg.reverseMs};
const int TURN_MS        = ${cfg.turnMs};
const bool AUTO_AVOID    = ${cfg.autoAvoidEnabled ? 'true' : 'false'};

Servo turret;

float readDistanceCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);
  long us = pulseIn(ECHO_PIN, HIGH, 25000);
  return us == 0 ? 140.0f : (us * 0.034f) / 2.0f;
}

void drive(int lPwm, int rPwm) {
  analogWrite(L_IN1, max(0, lPwm));
  analogWrite(L_IN2, max(0, -lPwm));
  analogWrite(R_IN1, max(0, rPwm));
  analogWrite(R_IN2, max(0, -rPwm));
}

int scanAngle(int deg) {
  turret.write(deg);
  delay(450);
  return (int)readDistanceCm();
}

void setup() {
  Serial.begin(115200);
  pinMode(L_IN1, OUTPUT); pinMode(L_IN2, OUTPUT);
  pinMode(R_IN1, OUTPUT); pinMode(R_IN2, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  turret.attach(SERVO_PIN);
  turret.write(90);
}

void loop() {
  float dist = readDistanceCm();
  if (!AUTO_AVOID) {
    drive(DRIVE_PWM, DRIVE_PWM);
    delay(60);
    return;
  }

  if (dist < STOP_DIST_CM) {
    drive(0, 0);
    delay(320);
    int rightCm = scanAngle(SCAN_RIGHT_DEG);
    int leftCm  = scanAngle(SCAN_LEFT_DEG);
    turret.write(90);

    if (max(rightCm, leftCm) < STOP_DIST_CM) {
      drive(-DRIVE_PWM * 0.65, -DRIVE_PWM * 0.65);
      delay(REVERSE_MS);
    }

    if (rightCm >= leftCm) {
      drive(DRIVE_PWM, -DRIVE_PWM);
    } else {
      drive(-DRIVE_PWM, DRIVE_PWM);
    }
    delay(TURN_MS);
  } else {
    drive(DRIVE_PWM, DRIVE_PWM);
  }
  delay(40);
}`;
}

export interface SavedRobotCarData {
  driveMode: DriveMode;
  speedPct: number;
  bestAvoided: number;
  programConfig: CarProgramConfig;
  checkedBomIds: string[];
}

const STORAGE_KEY = 'cf_robot_car_lab_v1';

export function loadRobotCarData(): SavedRobotCarData {
  const fallback: SavedRobotCarData = {
    driveMode: 'auto',
    speedPct: 75,
    bestAvoided: 0,
    programConfig: { ...DEFAULT_CAR_PROGRAM_CONFIG },
    checkedBomIds: [],
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SavedRobotCarData>;
    const pc = parsed.programConfig;
    return {
      driveMode: parsed.driveMode === 'manual' ? 'manual' : 'auto',
      speedPct:
        typeof parsed.speedPct === 'number' && Number.isFinite(parsed.speedPct)
          ? Math.max(35, Math.min(100, Math.round(parsed.speedPct)))
          : 75,
      bestAvoided:
        typeof parsed.bestAvoided === 'number' && Number.isFinite(parsed.bestAvoided) && parsed.bestAvoided >= 0
          ? Math.round(parsed.bestAvoided)
          : 0,
      programConfig: {
        stopDistanceCm:
          typeof pc?.stopDistanceCm === 'number' && Number.isFinite(pc.stopDistanceCm)
            ? Math.max(15, Math.min(75, Math.round(pc.stopDistanceCm)))
            : DEFAULT_CAR_PROGRAM_CONFIG.stopDistanceCm,
        scanRightDeg:
          typeof pc?.scanRightDeg === 'number' && Number.isFinite(pc.scanRightDeg)
            ? Math.max(10, Math.min(60, Math.round(pc.scanRightDeg)))
            : DEFAULT_CAR_PROGRAM_CONFIG.scanRightDeg,
        scanLeftDeg:
          typeof pc?.scanLeftDeg === 'number' && Number.isFinite(pc.scanLeftDeg)
            ? Math.max(120, Math.min(170, Math.round(pc.scanLeftDeg)))
            : DEFAULT_CAR_PROGRAM_CONFIG.scanLeftDeg,
        reverseMs:
          typeof pc?.reverseMs === 'number' && Number.isFinite(pc.reverseMs)
            ? Math.max(200, Math.min(1200, Math.round(pc.reverseMs)))
            : DEFAULT_CAR_PROGRAM_CONFIG.reverseMs,
        turnMs:
          typeof pc?.turnMs === 'number' && Number.isFinite(pc.turnMs)
            ? Math.max(250, Math.min(1200, Math.round(pc.turnMs)))
            : DEFAULT_CAR_PROGRAM_CONFIG.turnMs,
        autoAvoidEnabled:
          typeof pc?.autoAvoidEnabled === 'boolean'
            ? pc.autoAvoidEnabled
            : DEFAULT_CAR_PROGRAM_CONFIG.autoAvoidEnabled,
      },
      checkedBomIds: Array.isArray(parsed.checkedBomIds) ? parsed.checkedBomIds : [],
    };
  } catch {
    return fallback;
  }
}

export function saveRobotCarData(data: SavedRobotCarData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}
