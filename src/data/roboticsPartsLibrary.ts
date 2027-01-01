import { RobotPartCategoryId } from '../engine/customRobotLibrary';

export interface RoboticsLibraryItem {
  id: string;
  name: string;
  nameAr: string;
  category: RobotPartCategoryId;
  spec: string;
  defaultY: number;
  tags: string[];
}

export const LIBRARY_CATEGORIES: Array<{
  id: RobotPartCategoryId;
  label: string;
  labelAr: string;
}> = [
  { id: 'kits', label: 'Kits', labelAr: 'أطقم جاهزة' },
  { id: 'frames', label: 'Frames', labelAr: 'قواعد وألواح' },
  { id: 'motors', label: 'Motors', labelAr: 'مواتير ومحركات' },
  { id: 'boards', label: 'Arduino & Boards', labelAr: 'أردوينو ومتحكمات' },
  { id: 'sensors', label: 'Sensors', labelAr: 'حساسات' },
  { id: 'fasteners', label: 'Bolts & Brackets', labelAr: 'مسامير ووصلات' },
];

export const ROBOTICS_PARTS_LIBRARY: RoboticsLibraryItem[] = [
  // === KITS ===
  {
    id: 'kit_rover_base',
    name: '4WD Rover Chassis Kit',
    nameAr: 'طقم شاسيه روفر 4WD كامل',
    category: 'kits',
    spec: 'Carbon deck + 4 TT motors + wheels + bumpers',
    defaultY: 0,
    tags: ['kit', 'rover', '4wd'],
  },
  {
    id: 'kit_arm_turret',
    name: '6-DOF Arm Base Kit',
    nameAr: 'طقم قاعدة ذراع آلية',
    category: 'kits',
    spec: 'Steel flange + bearing turret + servo yoke',
    defaultY: 0,
    tags: ['kit', 'arm', 'turret'],
  },
  {
    id: 'kit_quad_frame',
    name: '5" FPV Carbon Quad Kit',
    nameAr: 'طقم هيكل درون كربون',
    category: 'kits',
    spec: 'X-frame + 4 standoffs + motor pads',
    defaultY: 0.4,
    tags: ['kit', 'drone', 'carbon'],
  },

  // === FRAMES ===
  {
    id: 'frame_carbon_deck',
    name: 'Carbon Fiber Base Plate',
    nameAr: 'قاعدة ألياف كربون مثقبة',
    category: 'frames',
    spec: '3mm chamfered 2×2 twill carbon',
    defaultY: 0.35,
    tags: ['carbon', 'plate', 'deck'],
  },
  {
    id: 'frame_2020_rail',
    name: '2020 Aluminum Extrusion',
    nameAr: 'قضيب ألمنيوم 2020 CNC',
    category: 'frames',
    spec: '20×20mm T-slot anodized rail',
    defaultY: 0.12,
    tags: ['rail', 'aluminum', 'extrusion'],
  },
  {
    id: 'frame_cnc_link',
    name: 'CNC Lightened Arm Link',
    nameAr: 'ذراع ألمنيوم مثقبة CNC',
    category: 'frames',
    spec: '6061-T6 anodized green bracket',
    defaultY: 0.45,
    tags: ['link', 'arm', 'cnc'],
  },
  {
    id: 'frame_hex_plate',
    name: 'Octagonal Hexapod Deck',
    nameAr: 'لوح هيكسابود ثماني',
    category: 'frames',
    spec: 'Weight-relief punched top plate',
    defaultY: 0.55,
    tags: ['hexapod', 'carbon', 'plate'],
  },

  // === MOTORS & ACTUATORS ===
  {
    id: 'motor_servo_mg996r',
    name: 'MG996R Metal-Gear Servo',
    nameAr: 'سيرفو معدني MG996R',
    category: 'motors',
    spec: '11 kg·cm · aluminum heatsink · horn',
    defaultY: 0.45,
    tags: ['servo', 'mg996r'],
  },
  {
    id: 'motor_tt_gear',
    name: 'TT Yellow Gear Motor',
    nameAr: 'موتور تروس TT أصفر',
    category: 'motors',
    spec: '3–6V · 1:48 gearbox · steel shaft',
    defaultY: 0.25,
    tags: ['dc', 'tt', 'motor'],
  },
  {
    id: 'motor_nema17',
    name: 'NEMA 17 Stepper Motor',
    nameAr: 'موتور خطوي NEMA 17',
    category: 'motors',
    spec: '1.8° step · 42×42mm flange',
    defaultY: 0.35,
    tags: ['stepper', 'nema17', 'cnc'],
  },
  {
    id: 'motor_brushless',
    name: '2306 Brushless Motor',
    nameAr: 'موتور برشلس 2306',
    category: 'motors',
    spec: '2450KV · anodized bell + copper stator',
    defaultY: 0.22,
    tags: ['brushless', 'drone'],
  },
  {
    id: 'wheel_65mm',
    name: '65mm Ribbed Robot Wheel',
    nameAr: 'عجلة مطاطية 65مم',
    category: 'motors',
    spec: 'Vulcanized tread + CNC alloy rim',
    defaultY: 0.38,
    tags: ['wheel', 'tire'],
  },

  // === BOARDS & ARDUINO ===
  {
    id: 'board_arduino_uno',
    name: 'Arduino Uno R3',
    nameAr: 'لوحة Arduino Uno R3',
    category: 'boards',
    spec: 'ATmega328P · USB-B · 14 I/O pins',
    defaultY: 0.45,
    tags: ['arduino', 'uno', 'mcu'],
  },
  {
    id: 'board_esp32',
    name: 'ESP32 DevKit V1',
    nameAr: 'وحدة ESP32 واي فاي/بلوتوث',
    category: 'boards',
    spec: 'Dual-core 240MHz · Wi-Fi + BLE',
    defaultY: 0.45,
    tags: ['esp32', 'wifi', 'mcu'],
  },
  {
    id: 'board_pca9685',
    name: 'PCA9685 16-Ch PWM',
    nameAr: 'متحكم سيرفو 16 قناة',
    category: 'boards',
    spec: 'I2C 12-bit PWM servo driver',
    defaultY: 0.45,
    tags: ['servo', 'pwm', 'pca9685'],
  },
  {
    id: 'board_l298n',
    name: 'L298N Motor Driver',
    nameAr: 'درايفر محركات L298N',
    category: 'boards',
    spec: 'Dual H-Bridge + finned heatsink',
    defaultY: 0.48,
    tags: ['driver', 'l298n'],
  },
  {
    id: 'board_lipo_3s',
    name: '3S LiPo Battery Pack',
    nameAr: 'بطارية LiPo 3S',
    category: 'boards',
    spec: '11.1V 2200mAh · XT60 + strap',
    defaultY: 0.5,
    tags: ['battery', 'lipo', 'power'],
  },

  // === SENSORS ===
  {
    id: 'sensor_hcsr04',
    name: 'HC-SR04 Ultrasonic',
    nameAr: 'حساس مسافة HC-SR04',
    category: 'sensors',
    spec: '2–400cm sonar + machined bezel',
    defaultY: 0.55,
    tags: ['sonar', 'ultrasonic', 'distance'],
  },
  {
    id: 'sensor_camera',
    name: 'Optical Vision Camera',
    nameAr: 'وحدة كاميرا أمامية',
    category: 'sensors',
    spec: 'Aluminum housing + sapphire lens',
    defaultY: 0.52,
    tags: ['camera', 'vision'],
  },
  {
    id: 'sensor_lidar',
    name: '360° Spinning LiDAR',
    nameAr: 'رادار ليزري LiDAR 360°',
    category: 'sensors',
    spec: '12m SLAM optical scanner puck',
    defaultY: 0.6,
    tags: ['lidar', 'slam', 'sensor'],
  },

  // === FASTENERS & BRACKETS ===
  {
    id: 'bolt_m3',
    name: 'M3 Socket-Cap Bolt',
    nameAr: 'مسمار M3 ستانلس',
    category: 'fasteners',
    spec: 'Stainless hex socket screw',
    defaultY: 0.52,
    tags: ['bolt', 'm3', 'screw'],
  },
  {
    id: 'standoff_brass',
    name: 'Brass Hex Standoff',
    nameAr: 'فاصل نحاسي سداسي',
    category: 'fasteners',
    spec: 'M3×30mm hex spacer pillar',
    defaultY: 0.25,
    tags: ['standoff', 'brass', 'spacer'],
  },
  {
    id: 'bracket_l',
    name: 'Anodized L-Bracket',
    nameAr: 'زاوية تثبيت L ألمنيوم',
    category: 'fasteners',
    spec: '90° CNC corner mounting bracket',
    defaultY: 0.35,
    tags: ['bracket', 'mount', 'corner'],
  },
  {
    id: 'bearing_block',
    name: 'Pillow-Block Bearing',
    nameAr: 'محمل كرات قاعدة CNC',
    category: 'fasteners',
    spec: '8mm steel shaft flanged bearing',
    defaultY: 0.28,
    tags: ['bearing', 'joint'],
  },
];
