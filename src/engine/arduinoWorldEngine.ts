import { CircuitProject, SimulationSnapshot } from '../types/circuit';

export type ArenaScenarioType =
  | 'line_follower'
  | 'obstacle_rover'
  | 'rfid_door'
  | 'smart_greenhouse'
  | 'cnc_plotter'
  | 'robotic_arm'
  | 'traffic_light';

export type ArenaTrackPreset = 'oval' | 'figure8' | 'slalom' | 'maze';

export interface ArenaObstacle {
  id: string;
  label: string;
  x: number; // meters
  z: number;
  w: number;
  h: number;
  d: number;
  color: string;
  moving?: boolean;
  baseX?: number;
  baseZ?: number;
  phase?: number;
}

export interface ArenaGoalZone {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
  reached: boolean;
}

export interface ArenaChecklistItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ProjectTestCase {
  id: string;
  category: 'power' | 'mcu' | 'actuator' | 'sensor' | 'mission';
  name: string;
  nameAr: string;
  status: 'pass' | 'fail' | 'warn';
  expected: string;
  observed: string;
  hint: string;
}

export interface ProjectVerificationReport {
  scorePct: number;
  passedCount: number;
  totalCount: number;
  tests: ProjectTestCase[];
  summaryText: string;
}

export interface ArenaWorldState {
  scenario: ArenaScenarioType;
  title: string;
  subtitle: string;
  simTimeSec: number;
  // Rover kinematics (meters & radians)
  botX: number;
  botZ: number;
  botHeadingRad: number;
  botSpeedMps: number;
  measuredDistanceCm: number;
  irLineMask: number;
  // Drive mode (Auto Firmware vs Manual WASD/D-Pad override)
  manualOverride: boolean;
  manualThrottle: number; // -1..1
  manualSteer: number; // -1..1
  // Environmental state
  ambientTempC: number;
  soilMoisturePct: number;
  ambientLux: number;
  gasLevelPct: number;
  flameActive: boolean;
  pirMotionActive: boolean;
  rfidCardNear: boolean;
  doorOpenRatio: number; // 0..1
  // CNC / Robotic Arm
  cncXMm: number;
  cncYMm: number;
  armAnglesDeg: [number, number, number, number];
  gripperClosed: boolean;
  blockPicked: boolean;
  // Track, Obstacles & Goal Zones
  trackStyle: ArenaTrackPreset;
  nightMode: boolean;
  obstacles: ArenaObstacle[];
  goalZones: ArenaGoalZone[];
  trailPoints: Array<{ x: number; z: number }>;
  checklist: ArenaChecklistItem[];
}

function buildPresetObstaclesAndGoals(track: ArenaTrackPreset): {
  obstacles: ArenaObstacle[];
  goalZones: ArenaGoalZone[];
} {
  if (track === 'figure8') {
    return {
      obstacles: [
        { id: 'obs_f1', label: 'Gate North', x: 0, z: -2.2, w: 0.7, h: 0.55, d: 0.45, color: '#D97706' },
        { id: 'obs_f2', label: 'Patrol Bot', x: 1.8, z: 0.1, w: 0.5, h: 0.5, d: 0.5, color: '#0EA5E9', moving: true, baseX: 1.8, baseZ: 0.1, phase: 0 },
        { id: 'obs_f3', label: 'Gate South', x: -1.9, z: 1.9, w: 0.65, h: 0.6, d: 0.45, color: '#DC2626' },
      ],
      goalZones: [{ id: 'goal_1', label: 'Checkpoint A', x: -2.4, z: 0, radius: 0.55, reached: false }],
    };
  }
  if (track === 'slalom') {
    return {
      obstacles: [
        { id: 'obs_s1', label: 'Cone 1', x: -1.6, z: -0.4, w: 0.42, h: 0.72, d: 0.42, color: '#F97316' },
        { id: 'obs_s2', label: 'Cone 2', x: 0.0, z: 0.6, w: 0.42, h: 0.72, d: 0.42, color: '#F97316' },
        { id: 'obs_s3', label: 'Cone 3', x: 1.5, z: -0.5, w: 0.42, h: 0.72, d: 0.42, color: '#F97316' },
        { id: 'obs_s4', label: 'Sweeper', x: 2.3, z: 0.9, w: 0.48, h: 0.55, d: 0.48, color: '#0EA5E9', moving: true, baseX: 2.3, baseZ: 0.9, phase: 1.2 },
      ],
      goalZones: [{ id: 'goal_1', label: 'Finish Gate', x: 3.1, z: 0, radius: 0.58, reached: false }],
    };
  }
  if (track === 'maze') {
    return {
      obstacles: [
        { id: 'obs_m1', label: 'Wall W1', x: -1.4, z: -0.8, w: 0.35, h: 0.7, d: 2.8, color: '#64748B' },
        { id: 'obs_m2', label: 'Wall W2', x: 0.3, z: 0.8, w: 0.35, h: 0.7, d: 2.8, color: '#64748B' },
        { id: 'obs_m3', label: 'Wall W3', x: 2.0, z: -0.6, w: 0.35, h: 0.7, d: 2.6, color: '#64748B' },
        { id: 'obs_m4', label: 'Barrier', x: 1.15, z: -1.8, w: 1.2, h: 0.55, d: 0.35, color: '#DC2626' },
      ],
      goalZones: [{ id: 'goal_1', label: 'Maze Exit', x: 2.95, z: 2.1, radius: 0.58, reached: false }],
    };
  }
  // 'oval' default
  return {
    obstacles: [
      { id: 'obs_1', label: 'Crate A', x: 2.2, z: 0.2, w: 0.55, h: 0.55, d: 0.55, color: '#D97706' },
      { id: 'obs_2', label: 'Pillar B', x: -1.8, z: 1.5, w: 0.45, h: 0.9, d: 0.45, color: '#0284C7' },
      { id: 'obs_3', label: 'Barrier C', x: 0.4, z: -2.1, w: 0.9, h: 0.45, d: 0.35, color: '#DC2626' },
    ],
    goalZones: [{ id: 'goal_1', label: 'Target Zone', x: 0, z: 2.35, radius: 0.55, reached: false }],
  };
}

export function applyTrackPreset(world: ArenaWorldState, trackStyle: ArenaTrackPreset): ArenaWorldState {
  const { obstacles, goalZones } = buildPresetObstaclesAndGoals(trackStyle);
  const startX = trackStyle === 'maze' ? -2.7 : trackStyle === 'slalom' ? -2.8 : world.scenario === 'line_follower' ? 1.8 : 0;
  const startZ = trackStyle === 'maze' ? -2.1 : 0;
  const startHeading = world.scenario === 'line_follower' && trackStyle === 'oval' ? Math.PI / 2 : 0;
  return {
    ...world,
    trackStyle,
    botX: startX,
    botZ: startZ,
    botHeadingRad: startHeading,
    botSpeedMps: 0,
    obstacles,
    goalZones,
    trailPoints: [{ x: startX, z: startZ }],
  };
}

export function addArenaObstacle(
  world: ArenaWorldState,
  x: number,
  z: number,
  moving = false
): ArenaWorldState {
  const idx = world.obstacles.length + 1;
  const clampedX = Math.max(-4.4, Math.min(4.4, Number(x.toFixed(2))));
  const clampedZ = Math.max(-4.4, Math.min(4.4, Number(z.toFixed(2))));
  const obs: ArenaObstacle = {
    id: `obs_${Date.now()}_${idx}`,
    label: moving ? `Mover ${idx}` : `Crate ${idx}`,
    x: clampedX,
    z: clampedZ,
    w: moving ? 0.5 : 0.58,
    h: moving ? 0.55 : 0.62,
    d: moving ? 0.5 : 0.58,
    color: moving ? '#0EA5E9' : '#F59E0B',
    moving,
    baseX: clampedX,
    baseZ: clampedZ,
    phase: idx * 0.9,
  };
  return { ...world, obstacles: [...world.obstacles, obs] };
}

export function addArenaGoalZone(
  world: ArenaWorldState,
  x: number,
  z: number,
  label?: string
): ArenaWorldState {
  const idx = world.goalZones.length + 1;
  const clampedX = Math.max(-4.2, Math.min(4.2, Number(x.toFixed(2))));
  const clampedZ = Math.max(-4.2, Math.min(4.2, Number(z.toFixed(2))));
  const goal: ArenaGoalZone = {
    id: `goal_${Date.now()}_${idx}`,
    label: label ?? `Target ${idx}`,
    x: clampedX,
    z: clampedZ,
    radius: 0.55,
    reached: false,
  };
  return { ...world, goalZones: [...world.goalZones, goal] };
}

export function removeArenaEntity(world: ArenaWorldState, id: string): ArenaWorldState {
  return {
    ...world,
    obstacles: world.obstacles.filter((o) => o.id !== id),
    goalZones: world.goalZones.filter((g) => g.id !== id),
  };
}

export function analyzeProjectForArena(project: CircuitProject): ArenaWorldState {
  const types = new Set(project.components.map((c) => c.type));
  const codeText = project.components
    .map((c) => c.props.mcuCode ?? '')
    .join('\n')
    .toLowerCase();

  let scenario: ArenaScenarioType = 'obstacle_rover';
  let title = 'Obstacle-Avoiding Rover Arena';
  let subtitle = 'HC-SR04 Ultrasonic + Dual Motor Drive Digital Twin';

  if (
    types.has('IR_LINE_1CH') ||
    types.has('IR_LINE_3CH') ||
    types.has('IR_LINE_5CH') ||
    codeText.includes('line')
  ) {
    scenario = 'line_follower';
    title = 'Autonomous Line-Follower Track';
    subtitle = '5-Channel IR Array Sampling High-Contrast Electrical Tape Loop';
  } else if (types.has('RFID_RC522') || types.has('SOLENOID_LOCK') || codeText.includes('rfid')) {
    scenario = 'rfid_door';
    title = 'RFID Smart Access Doorway';
    subtitle = 'RC522 Reader + Solenoid Deadbolt + Buzzer Security Check';
  } else if (
    types.has('SENSOR_SOIL_MOISTURE') ||
    types.has('WATER_PUMP') ||
    types.has('SENSOR_DHT22') ||
    types.has('SENSOR_DHT11') ||
    types.has('COOLING_FAN') ||
    types.has('SENSOR_GAS') ||
    types.has('SENSOR_MQ135')
  ) {
    scenario = 'smart_greenhouse';
    title = 'Automated Environmental & Climate Twin';
    subtitle = 'Soil Hydration, Gas Hazard, Cooling Fan & Climate Actuator Chamber';
  } else if (types.has('STEPPER_NEMA17') || types.has('SHIELD_CNC_V3') || types.has('LINEAR_RAIL')) {
    scenario = 'cnc_plotter';
    title = '2-Axis CNC Gantry Plotter';
    subtitle = 'NEMA 17 Stepper Lead-Screw + Limit Switch Homing Bed';
  } else if (types.has('ROBOT_ARM_4DOF') || (types.has('MG996R_SERVO') && types.has('SENSOR_JOYSTICK'))) {
    scenario = 'robotic_arm';
    title = '4-DOF Pick-and-Place Arm Station';
    subtitle = 'Servo Kinematics + Payload Sorting Pad';
  } else if (
    (types.has('NE555') || types.has('IC_74LS90') || types.has('IC_74LS48')) &&
    project.components.filter((c) => c.type === 'LED').length >= 2
  ) {
    scenario = 'traffic_light';
    title = 'Urban Intersection Digital Twin';
    subtitle = 'Circuit LED Signals Synchronized to 3D Traffic Mast';
  }

  const preset = buildPresetObstaclesAndGoals('oval');
  const startX = scenario === 'line_follower' ? 1.8 : 0;
  const startZ = 0;

  return {
    scenario,
    title,
    subtitle,
    simTimeSec: 0,
    botX: startX,
    botZ: startZ,
    botHeadingRad: scenario === 'line_follower' ? Math.PI / 2 : 0,
    botSpeedMps: 0,
    measuredDistanceCm: 145,
    irLineMask: 0b00100,
    manualOverride: false,
    manualThrottle: 0,
    manualSteer: 0,
    ambientTempC: 27,
    soilMoisturePct: 38,
    ambientLux: 520,
    gasLevelPct: 12,
    flameActive: false,
    pirMotionActive: false,
    rfidCardNear: false,
    doorOpenRatio: 0,
    cncXMm: 0,
    cncYMm: 0,
    armAnglesDeg: [90, 65, 110, 45],
    gripperClosed: false,
    blockPicked: false,
    trackStyle: 'oval',
    nightMode: false,
    obstacles: preset.obstacles,
    goalZones: preset.goalZones,
    trailPoints: [{ x: startX, z: startZ }],
    checklist: buildChecklist(scenario, project, null, 145, 38, 0, false),
  };
}

function buildChecklist(
  scenario: ArenaScenarioType,
  project: CircuitProject,
  snap: SimulationSnapshot | null,
  distCm: number,
  soilPct: number,
  doorOpen: number,
  flame: boolean
): ArenaChecklistItem[] {
  const hasPower = Boolean(snap && !snap.shortCircuit && (snap.rail5VActive || Object.keys(snap.actuators).length > 0));
  if (scenario === 'line_follower' || scenario === 'obstacle_rover') {
    const motors = Object.values(snap?.actuators ?? {}).filter((a) => (a.motorRpm ?? 0) > 0).length;
    return [
      { id: 'pwr', label: 'Logic & Motor Supply Regulated', passed: hasPower, detail: hasPower ? '5V Rail Active' : 'Check Battery/Switch' },
      { id: 'drv', label: 'Drive Motors Responding', passed: motors > 0, detail: motors > 0 ? `${motors} Drive Channel(s) Active` : 'Wire L298N / Motors' },
      { id: 'obs', label: 'Sensor Feedback Loop Valid', passed: distCm < 350, detail: `Range: ${distCm.toFixed(0)} cm` },
    ];
  }
  if (scenario === 'rfid_door') {
    return [
      { id: 'pwr', label: 'RC522 & Lock Powered', passed: hasPower, detail: '3.3V/5V Ready' },
      { id: 'unlock', label: 'Solenoid Unlocks on Valid UID', passed: doorOpen > 0.5, detail: doorOpen > 0.5 ? 'Door Open' : 'Swipe RFID Card' },
    ];
  }
  if (scenario === 'smart_greenhouse') {
    return [
      { id: 'pwr', label: 'Climate Controller Active', passed: hasPower, detail: 'Sensor Loop Online' },
      { id: 'soil', label: 'Irrigation Pump Auto-Hydrates Soil', passed: soilPct >= 45 && !flame, detail: `Moisture ${soilPct.toFixed(0)}%` },
    ];
  }
  const lit = Object.values(snap?.leds ?? {}).filter((l) => l.lit).length;
  return [
    { id: 'pwr', label: 'Circuit Energized Safely', passed: hasPower, detail: 'No Short Circuits' },
    { id: 'io', label: 'Actuator / Signal Output Active', passed: lit > 0 || Object.keys(snap?.actuators ?? {}).length > 0, detail: `${lit} LED(s) Active` },
  ];
}

export function runProjectVerificationSuite(
  project: CircuitProject,
  snapshot: SimulationSnapshot | null,
  world: ArenaWorldState
): ProjectVerificationReport {
  const tests: ProjectTestCase[] = [];
  const types = new Set(project.components.map((c) => c.type));

  // 1. Power & Short-Circuit Integrity
  const shortCircuit = Boolean(snapshot?.shortCircuit);
  const railActive = Boolean(snapshot?.rail5VActive);
  const missingSupplyIcs = (snapshot?.icDiagnostics ?? []).filter((d) => d.missingVcc || d.missingGnd);
  tests.push({
    id: 'test_power',
    category: 'power',
    name: 'Power Rail & Short-Circuit Safety',
    nameAr: 'سلامة التغذية وعدم وجود قصر كهربائي',
    status: shortCircuit ? 'fail' : railActive && missingSupplyIcs.length === 0 ? 'pass' : 'warn',
    expected: '5V/VCC Rail Active, 0 short circuits, all ICs powered',
    observed: shortCircuit
      ? 'SHORT CIRCUIT DETECTED!'
      : railActive
        ? missingSupplyIcs.length === 0
          ? '5V Rail OK · Clean GND'
          : `${missingSupplyIcs.length} IC(s) missing VCC/GND`
        : '5V Rail inactive / No live power source',
    hint: shortCircuit
      ? 'Check red/black wires for direct VCC-to-GND bridge.'
      : missingSupplyIcs.length > 0
        ? `Wire VCC & GND on: ${missingSupplyIcs.map((d) => d.type).join(', ')}`
        : 'Ensure 9V Battery / DC Supply / Arduino USB is energized and simulation is running.',
  });

  // 2. Microcontroller & Firmware Sketch Check
  const mcus = project.components.filter((c) =>
    ['ARDUINO_UNO', 'ARDUINO_NANO', 'ARDUINO_MEGA', 'ARDUINO_LEONARDO', 'ARDUINO_PRO_MINI', 'ESP32', 'ESP8266', 'RPI_PICO'].includes(c.type)
  );
  if (mcus.length > 0) {
    const mainMcu = mcus[0];
    const code = (mainMcu.props.mcuCode ?? '').trim();
    const mcuMem = snapshot?.icMemory?.[mainMcu.id];
    const outPins = Object.entries(mcuMem?.mcuPinsOut ?? {}).filter(([, p]) => p.mode === 'OUT');
    const hasFirmware = code.length > 15;
    tests.push({
      id: 'test_mcu',
      category: 'mcu',
      name: `${mainMcu.type} Sketch & Pin I/O Execution`,
      nameAr: `تشغيل كود ${mainMcu.type} والمخارج`,
      status: hasFirmware && outPins.length > 0 ? 'pass' : hasFirmware ? 'warn' : 'fail',
      expected: 'Valid setup()/loop() firmware driving >= 1 OUTPUT pin',
      observed: !hasFirmware
        ? 'No firmware code loaded'
        : `${code.split('\n').length} lines · ${outPins.length} active OUT pin(s)`,
      hint: !hasFirmware
        ? 'Open the Code / Firmware drawer and load or write an Arduino sketch.'
        : 'Verify pinMode(..., OUTPUT) and digitalWrite/analogWrite statements in loop().',
    });
  }

  // 3. Motor & Drive System Verification (when motors/drivers exist)
  const motors = project.components.filter((c) => c.type === 'TT_GEAR_MOTOR' || c.type === 'DC_MOTOR');
  const motorDrivers = project.components.filter((c) => ['L298N', 'L293D', 'TB6612FNG', 'SHIELD_L293D'].includes(c.type));
  if (motors.length > 0 || motorDrivers.length > 0) {
    const activeMotors = motors.filter((m) => Math.abs(snapshot?.actuators[m.id]?.motorRpm ?? 0) > 0);
    const moving = Math.abs(world.botSpeedMps) > 0.05;
    tests.push({
      id: 'test_motors',
      category: 'actuator',
      name: 'Locomotion & Motor Driver Response',
      nameAr: 'استجابة المحركات ودائرة القيادة',
      status: activeMotors.length > 0 || moving ? 'pass' : 'fail',
      expected: `${Math.max(1, motors.length)} motor channel(s) receiving PWM/direction drive`,
      observed:
        activeMotors.length > 0
          ? `${activeMotors.length}/${motors.length} motors spinning (${world.botSpeedMps} m/s)`
          : world.manualOverride
            ? `Manual test drive (${world.botSpeedMps} m/s) — Firmware motors 0 RPM`
            : '0 RPM — Motors idle',
      hint: 'Verify L298N/L293D IN1-IN4, ENA/ENB PWM pins, and motor GND common reference.',
    });
  }

  // 4. Sensor-Specific Verification
  if (types.has('SENSOR_HCSR04')) {
    const hcsr = project.components.find((c) => c.type === 'SENSOR_HCSR04');
    const wiredPins = (hcsr?.pinHoles ?? []).filter((h) => Boolean(h)).length;
    const dist = world.measuredDistanceCm;
    tests.push({
      id: 'test_ultrasonic',
      category: 'sensor',
      name: 'HC-SR04 Ultrasonic Obstacle Echo',
      nameAr: 'مستشعر المسافة فوق الصوتي HC-SR04',
      status: wiredPins >= 4 && dist < 395 ? 'pass' : wiredPins >= 3 ? 'warn' : 'fail',
      expected: '4 pins wired (VCC, TRIG, ECHO, GND) + live obstacle echo < 400 cm',
      observed: `${wiredPins}/4 pins mapped · Echo ${dist} cm`,
      hint: 'Place an obstacle in front of the rover and ensure TRIG/ECHO pins match your sketch.',
    });
  }

  if (types.has('IR_LINE_1CH') || types.has('IR_LINE_3CH') || types.has('IR_LINE_5CH')) {
    tests.push({
      id: 'test_ir_line',
      category: 'sensor',
      name: 'IR Line-Tracking Sensor Array',
      nameAr: 'مصفوفة تتبع الخط بالأشعة تحت الحمراء',
      status: world.irLineMask !== 0 ? 'pass' : 'warn',
      expected: 'Active IR mask tracking floor contrast line',
      observed: `IR Mask: 0b${world.irLineMask.toString(2).padStart(5, '0')}`,
      hint: 'Steer rover onto the black floor track or toggle Track Preset.',
    });
  }

  if (types.has('SERVO_MOTOR') || types.has('MG996R_SERVO') || types.has('ROBOT_ARM_4DOF')) {
    const servo = project.components.find((c) => c.type === 'SERVO_MOTOR' || c.type === 'MG996R_SERVO');
    const angle = servo ? snapshot?.actuators[servo.id]?.servoAngle : world.armAnglesDeg[0];
    tests.push({
      id: 'test_servo',
      category: 'actuator',
      name: 'Servo / Robotic Arm PWM Sweep',
      nameAr: 'تحكم السيرفو والذراع الروبوتي',
      status: angle !== undefined ? 'pass' : 'warn',
      expected: 'Valid 50Hz PWM servo position (0°–180°)',
      observed: angle !== undefined ? `Angle: ${Math.round(angle)}°` : 'No servo angle update yet',
      hint: 'Ensure Servo signal pin is driven by a PWM-capable Arduino pin (D3, D5, D6, D9, D10, D11).',
    });
  }

  if (
    types.has('SENSOR_SOIL_MOISTURE') ||
    types.has('WATER_PUMP') ||
    types.has('SENSOR_FLAME') ||
    types.has('SENSOR_GAS') ||
    types.has('SENSOR_MQ135') ||
    types.has('SENSOR_DHT11') ||
    types.has('SENSOR_DHT22')
  ) {
    const pumpOn = project.components.some((c) => c.type === 'WATER_PUMP' && (snapshot?.actuators[c.id]?.pumpFlowLpm ?? 0) > 0);
    const fanOn = project.components.some((c) => c.type === 'COOLING_FAN' && (snapshot?.actuators[c.id]?.fanRpm ?? 0) > 0);
    tests.push({
      id: 'test_env',
      category: 'sensor',
      name: 'Environmental Sensor & Hazard Loop',
      nameAr: 'استجابة مستشعرات البيئة والمضخة/المروحة',
      status: !world.flameActive && world.gasLevelPct < 60 && (pumpOn || fanOn || world.soilMoisturePct >= 30) ? 'pass' : 'warn',
      expected: 'Sensors read Temp/Soil/Gas cleanly and trigger pump/fan when stressed',
      observed: `Temp ${Math.round(world.ambientTempC)}°C · Soil ${Math.round(world.soilMoisturePct)}% · Gas ${Math.round(world.gasLevelPct)}%`,
      hint: 'Use Fire, Dry Soil, or Gas sliders in the bottom dock to stress-test your thresholds!',
    });
  }

  if (types.has('RFID_RC522') || types.has('SOLENOID_LOCK')) {
    tests.push({
      id: 'test_rfid',
      category: 'sensor',
      name: 'RFID Card Authentication & Lock',
      nameAr: 'قارئ RFID وقفل الباب الذكي',
      status: world.doorOpenRatio > 0.5 ? 'pass' : 'warn',
      expected: 'Solenoid unlocks when valid RFID tag is presented',
      observed: world.doorOpenRatio > 0.5 ? 'Unlocked (Door Open)' : 'Locked (Swipe RFID to test)',
      hint: 'Click "Swipe RFID" in the bottom trigger bar to present a tag to the RC522 reader.',
    });
  }

  // 5. LEDs / Displays / Buzzers Signal Output
  const leds = project.components.filter((c) => c.type === 'LED' || c.type === 'LED_RGB');
  if (leds.length > 0) {
    const burned = Object.values(snapshot?.leds ?? {}).filter((l) => l.burnedOut).length;
    const lit = Object.values(snapshot?.leds ?? {}).filter((l) => l.lit && !l.burnedOut).length;
    tests.push({
      id: 'test_leds',
      category: 'actuator',
      name: 'LED & Optical Indicator Safety',
      nameAr: 'فحص الليدات ومقاومات الحماية',
      status: burned > 0 ? 'fail' : lit > 0 ? 'pass' : 'warn',
      expected: 'LEDs protected by resistors and toggling cleanly',
      observed: burned > 0 ? `${burned} LED(s) BURNED OUT (Overcurrent!)` : `${lit}/${leds.length} LED(s) lit safely`,
      hint: burned > 0 ? 'Add a 220Ω–330Ω series resistor before the LED anode.' : 'Verify Arduino digitalWrite pin matches LED anode hole.',
    });
  }

  // 6. Mission Target Zone Verification
  if (world.goalZones.length > 0 && (world.scenario === 'obstacle_rover' || world.scenario === 'line_follower')) {
    const reached = world.goalZones.filter((g) => g.reached).length;
    tests.push({
      id: 'test_goal',
      category: 'mission',
      name: 'Target Waypoint Arrival',
      nameAr: 'الوصول إلى منطقة الهدف في الحلبة',
      status: reached > 0 ? 'pass' : 'warn',
      expected: 'Rover navigates around obstacles to reach a green Target Zone',
      observed: `${reached}/${world.goalZones.length} target zone(s) reached`,
      hint: 'Switch to Manual Drive (WASD) or tune firmware motor control to steer into the green Target Zone.',
    });
  }

  const passedCount = tests.filter((t) => t.status === 'pass').length;
  const totalCount = Math.max(1, tests.length);
  const scorePct = Math.round((passedCount / totalCount) * 100);
  const summaryText = `${passedCount}/${totalCount} checks passed (${scorePct}%) for ${project.name || 'Active Project'}.`;

  return { scorePct, passedCount, totalCount, tests, summaryText };
}

export function stepArenaPhysics(
  prev: ArenaWorldState,
  project: CircuitProject,
  snap: SimulationSnapshot | null,
  dtSec: number
): { nextWorld: ArenaWorldState; sensorPatches: Array<{ compId: string; props: Record<string, unknown> }> } {
  const simTimeSec = (prev.simTimeSec ?? 0) + dtSec;
  const updatedObstacles = prev.obstacles.map((o) => {
    if (!o.moving) return o;
    const bx = o.baseX ?? o.x;
    const bz = o.baseZ ?? o.z;
    const ph = o.phase ?? 0;
    return {
      ...o,
      x: Number((bx + Math.sin(simTimeSec * 1.35 + ph) * 1.15).toFixed(2)),
      z: Number((bz + Math.cos(simTimeSec * 0.9 + ph) * 0.65).toFixed(2)),
    };
  });

  const world: ArenaWorldState = {
    ...prev,
    simTimeSec,
    obstacles: updatedObstacles,
    goalZones: prev.goalZones.map((g) => ({ ...g })),
    trailPoints: prev.trailPoints ? [...prev.trailPoints] : [],
  };
  const sensorPatches: Array<{ compId: string; props: Record<string, unknown> }> = [];

  // Read motor actuators from simulation
  const motorActs = project.components
    .filter((c) => c.type === 'TT_GEAR_MOTOR' || c.type === 'DC_MOTOR')
    .map((c) => snap?.actuators[c.id])
    .filter(Boolean);

  const lDir = motorActs[0]?.motorDir ?? 0;
  const rDir = motorActs[1]?.motorDir ?? lDir;
  let speed = ((lDir + rDir) * 0.5) * 0.95;
  let omega = (rDir - lDir) * 1.4;

  // Manual Drive (WASD / On-Screen D-Pad) override
  if (world.manualOverride) {
    speed = world.manualThrottle * 1.45;
    omega = world.manualSteer * 2.25;
  }

  world.botSpeedMps = Number(speed.toFixed(2));
  if (Math.abs(speed) > 0.01 || Math.abs(omega) > 0.01) {
    world.botHeadingRad += omega * dtSec;
    const nx = Math.max(-4.1, Math.min(4.1, world.botX + Math.cos(world.botHeadingRad) * speed * dtSec));
    const nz = Math.max(-4.1, Math.min(4.1, world.botZ + Math.sin(world.botHeadingRad) * speed * dtSec));

    // Rigid obstacle collision response
    let blocked = false;
    for (const obs of world.obstacles) {
      const halfW = obs.w * 0.5 + 0.24;
      const halfD = obs.d * 0.5 + 0.24;
      if (Math.abs(nx - obs.x) < halfW && Math.abs(nz - obs.z) < halfD) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      world.botX = nx;
      world.botZ = nz;
      const lastTrail = world.trailPoints[world.trailPoints.length - 1];
      if (!lastTrail || Math.hypot(nx - lastTrail.x, nz - lastTrail.z) > 0.16) {
        world.trailPoints.push({ x: Number(nx.toFixed(2)), z: Number(nz.toFixed(2)) });
        if (world.trailPoints.length > 64) world.trailPoints.shift();
      }
    } else {
      world.botSpeedMps = 0;
    }
  }

  // Check Target Goal Zones arrival
  for (const g of world.goalZones) {
    if (!g.reached && Math.hypot(world.botX - g.x, world.botZ - g.z) <= g.radius + 0.26) {
      g.reached = true;
    }
  }

  // Line-Follower floor black-line sampling adapted per Track Preset
  if (world.scenario === 'line_follower') {
    let err = 0;
    if (world.trackStyle === 'figure8') {
      // Two lobes centered at (-1.4, 0) and (1.4, 0) radius 1.4
      const dLeft = Math.abs(Math.hypot(world.botX + 1.4, world.botZ) - 1.4);
      const dRight = Math.abs(Math.hypot(world.botX - 1.4, world.botZ) - 1.4);
      err = Math.min(dLeft, dRight) * (world.botZ >= 0 ? 1 : -1);
    } else if (world.trackStyle === 'slalom') {
      const targetZ = Math.sin(world.botX * 1.1) * 0.9;
      err = world.botZ - targetZ;
    } else {
      err = Math.hypot(world.botX, world.botZ) - 1.8;
    }
    world.irLineMask =
      err < -0.18 ? 0b10000 :
      err < -0.06 ? 0b01100 :
      err > 0.18 ? 0b00001 :
      err > 0.06 ? 0b00110 : 0b00100;
  }

  // Forward raycast against obstacles & arena walls -> HC-SR04 cm
  let minDistM = 3.8;
  const dx = Math.cos(world.botHeadingRad);
  const dz = Math.sin(world.botHeadingRad);
  // Check arena perimeter walls (+/- 4.3m)
  if (Math.abs(dx) > 0.001) {
    const tx = ((dx > 0 ? 4.3 : -4.3) - world.botX) / dx;
    if (tx > 0.1 && tx < minDistM) minDistM = tx;
  }
  if (Math.abs(dz) > 0.001) {
    const tz = ((dz > 0 ? 4.3 : -4.3) - world.botZ) / dz;
    if (tz > 0.1 && tz < minDistM) minDistM = tz;
  }
  for (const obs of world.obstacles) {
    const ox = obs.x - world.botX;
    const oz = obs.z - world.botZ;
    const proj = ox * dx + oz * dz;
    if (proj > 0.1 && proj < minDistM) {
      const perp = Math.abs(ox * dz - oz * dx);
      if (perp < Math.max(obs.w, obs.d) * 0.65 + 0.18) {
        minDistM = proj - Math.max(obs.w, obs.d) * 0.5;
      }
    }
  }
  world.measuredDistanceCm = Math.max(4, Math.min(400, Math.round(minDistM * 100)));

  // Environmental physics: pump hydrates soil, fan cools temp & disperses gas, flame heats temp
  const pumpActive = project.components.some((c) => c.type === 'WATER_PUMP' && (snap?.actuators[c.id]?.pumpFlowLpm ?? 0) > 0);
  const fanActive = project.components.some((c) => c.type === 'COOLING_FAN' && (snap?.actuators[c.id]?.fanRpm ?? 0) > 0);
  if (pumpActive) world.soilMoisturePct = Math.min(95, world.soilMoisturePct + 14 * dtSec);
  else world.soilMoisturePct = Math.max(10, world.soilMoisturePct - 1.1 * dtSec);

  if (world.flameActive) world.ambientTempC = Math.min(82, world.ambientTempC + 10 * dtSec);
  else if (fanActive) {
    world.ambientTempC = Math.max(20, world.ambientTempC - 6 * dtSec);
    world.gasLevelPct = Math.max(5, world.gasLevelPct - 12 * dtSec);
  } else {
    world.ambientTempC += (26 - world.ambientTempC) * 0.35 * dtSec;
  }

  // RFID Solenoid door animation
  const lockOpen = project.components.some((c) => c.type === 'SOLENOID_LOCK' && snap?.actuators[c.id]?.solenoidUnlocked);
  const targetDoor = lockOpen || world.rfidCardNear ? 1 : 0;
  world.doorOpenRatio += (targetDoor - world.doorOpenRatio) * Math.min(1, dtSec * 5);

  // Stepper & Servo kinematics
  const servo = project.components.find((c) => c.type === 'SERVO_MOTOR' || c.type === 'MG996R_SERVO');
  if (servo && snap?.actuators[servo.id]?.servoAngle !== undefined) {
    world.armAnglesDeg = [
      snap.actuators[servo.id].servoAngle ?? 90,
      world.armAnglesDeg[1],
      world.armAnglesDeg[2],
      world.armAnglesDeg[3],
    ];
  }
  const stepper = project.components.find((c) => c.type === 'STEPPER_NEMA17' || c.type === 'STEPPER_28BYJ48');
  if (stepper && snap?.actuators[stepper.id]?.stepperAngle !== undefined) {
    world.cncXMm = ((snap.actuators[stepper.id].stepperAngle ?? 0) / 360) * 120 - 60;
  }

  // Feed physical environment values back into circuit sensors!
  for (const c of project.components) {
    if (c.type === 'SENSOR_HCSR04' && c.props.distanceCm !== world.measuredDistanceCm) {
      sensorPatches.push({ compId: c.id, props: { distanceCm: world.measuredDistanceCm } });
    } else if (c.type === 'IR_LINE_5CH' || c.type === 'IR_LINE_3CH' || c.type === 'IR_LINE_1CH') {
      if (c.props.irLineMask !== world.irLineMask) {
        sensorPatches.push({ compId: c.id, props: { irLineMask: world.irLineMask } });
      }
    } else if (c.type === 'SENSOR_SOIL_MOISTURE') {
      sensorPatches.push({ compId: c.id, props: { soilMoisturePct: Math.round(world.soilMoisturePct) } });
    } else if (c.type === 'THERMISTOR' || c.type === 'SENSOR_LM35' || c.type === 'SENSOR_DHT11' || c.type === 'SENSOR_DHT22') {
      sensorPatches.push({ compId: c.id, props: { tempC: Math.round(world.ambientTempC) } });
    } else if (c.type === 'LDR') {
      const targetLux = world.nightMode ? 12 : 780;
      if (c.props.lux !== targetLux) sensorPatches.push({ compId: c.id, props: { lux: targetLux } });
    } else if (c.type === 'SENSOR_FLAME' && c.props.flameDetected !== world.flameActive) {
      sensorPatches.push({ compId: c.id, props: { flameDetected: world.flameActive } });
    } else if ((c.type === 'SENSOR_GAS' || c.type === 'SENSOR_MQ135') && c.props.gasLevelPct !== Math.round(world.gasLevelPct)) {
      sensorPatches.push({ compId: c.id, props: { gasLevelPct: Math.round(world.gasLevelPct) } });
    } else if (c.type === 'SENSOR_PIR' && c.props.motionDetected !== world.pirMotionActive) {
      sensorPatches.push({ compId: c.id, props: { motionDetected: world.pirMotionActive } });
    } else if (c.type === 'RFID_RC522' && c.props.rfidCardPresent !== world.rfidCardNear) {
      sensorPatches.push({ compId: c.id, props: { rfidCardPresent: world.rfidCardNear } });
    }
  }

  world.checklist = buildChecklist(
    world.scenario,
    project,
    snap,
    world.measuredDistanceCm,
    world.soilMoisturePct,
    world.doorOpenRatio,
    world.flameActive
  );

  return { nextWorld: world, sensorPatches };
}

export function applyNaturalLanguageArenaCommand(world: ArenaWorldState, prompt: string): ArenaWorldState {
  const p = prompt.toLowerCase();
  let next: ArenaWorldState = {
    ...world,
    obstacles: [...world.obstacles],
    goalZones: [...world.goalZones],
  };

  if (p.includes('maze') || p.includes('متاهة')) {
    next = applyTrackPreset(next, 'maze');
  } else if (p.includes('figure-8') || p.includes('figure 8') || p.includes('8')) {
    next = applyTrackPreset(next, 'figure8');
  } else if (p.includes('slalom') || p.includes('متعرج')) {
    next = applyTrackPreset(next, 'slalom');
  } else if (p.includes('oval') || p.includes('بيضاوي')) {
    next = applyTrackPreset(next, 'oval');
  }

  if (p.includes('night') || p.includes('dark') || p.includes('tunnel') || p.includes('ليل') || p.includes('ظلام')) {
    next.nightMode = true;
    next.ambientLux = 15;
  }
  if (p.includes('day') || p.includes('bright') || p.includes('sun') || p.includes('نهار') || p.includes('شمس')) {
    next.nightMode = false;
    next.ambientLux = 850;
  }
  if (p.includes('fire') || p.includes('flame') || p.includes('heat') || p.includes('حريق') || p.includes('نار')) {
    next.flameActive = true;
    next.ambientTempC = 68;
  }
  if (p.includes('extinguish') || p.includes('cool') || p.includes('اطفاء') || p.includes('تبريد')) {
    next.flameActive = false;
    next.ambientTempC = 24;
  }
  if (p.includes('gas') || p.includes('smoke') || p.includes('غاز') || p.includes('دخان')) {
    next.gasLevelPct = 78;
  }
  if (p.includes('dry') || p.includes('drought') || p.includes('جفاف')) {
    next.soilMoisturePct = 14;
  }
  if (p.includes('goal') || p.includes('target') || p.includes('هدف')) {
    next = addArenaGoalZone(next, (Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 4.5);
  }
  if (p.includes('moving') || p.includes('patrol') || p.includes('متحرك')) {
    next = addArenaObstacle(next, (Math.random() - 0.5) * 3.8, (Math.random() - 0.5) * 3.8, true);
  } else if (p.includes('obstacle') || p.includes('crate') || p.includes('wall') || p.includes('add') || p.includes('عائق') || p.includes('صندوق')) {
    next = addArenaObstacle(next, (Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 4.5, false);
  }
  return next;
}
