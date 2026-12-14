export type LogicLevel = 'HIGH' | 'LOW' | 'FLOATING' | 'CONFLICT';

export type ComponentType =
  // Power Supplies & Regulators
  | 'BATTERY_9V'
  | 'DC_POWER_SUPPLY'
  | 'REGULATOR_7805'
  | 'REGULATOR_7812'
  | 'REGULATOR_7809'
  | 'REGULATOR_7905'
  | 'REGULATOR_LM317'
  | 'HOLDER_18650_2X'
  | 'BATTERY_INDICATOR'
  // Proteus Discrete Semiconductors, Protection, Timing & Connectors
  | 'TRANSISTOR_NPN'
  | 'TRANSISTOR_PNP'
  | 'MOSFET_N'
  | 'BRIDGE_RECTIFIER'
  | 'SCR_TRIAC'
  | 'FUSE_GLASS'
  | 'CRYSTAL_16MHZ'
  | 'SCREW_TERMINAL_2P'
  // Proteus Analog, Interface, MCU & Display Modules
  | 'IC_TL072'
  | 'IC_LM386'
  | 'IC_MAX232'
  | 'IC_PCF8574'
  | 'IC_ATTINY85'
  | 'BARGRAPH_10SEG'
  | 'SENSOR_ACS712'
  // Resistors & Sensors
  | 'RESISTOR'
  | 'POTENTIOMETER'
  | 'LDR'
  | 'THERMISTOR'
  // SMD Passives & Packages
  | 'RESISTOR_SMD_0805'
  | 'CAP_SMD_0805'
  | 'LED_SMD_0603'
  | 'TRANSISTOR_SOT23'
  | 'IC_SOIC8'
  | 'IC_SOIC16'
  // Capacitors & Inductors
  | 'CAP_CERAMIC'
  | 'CAP_ELECTROLYTIC'
  | 'CAP_VARIABLE'
  | 'INDUCTOR'
  // Diodes, LEDs & Displays
  | 'DIODE_RECTIFIER'
  | 'DIODE_ZENER'
  | 'DIODE_SCHOTTKY'
  | 'LED'
  | 'LED_RGB'
  | 'SEVEN_SEG'
  | 'LCD_16X2'
  | 'LCD_20X4_I2C'
  | 'OLED_DISPLAY'
  | 'MAX7219_MATRIX'
  | 'NEOPIXEL_STRIP'
  // Switches & Buttons
  | 'PUSH_BUTTON'
  | 'SLIDE_SWITCH'
  | 'TOGGLE_SWITCH'
  | 'ROCKER_SWITCH'
  | 'DIP_SWITCH_4'
  | 'DIP_SWITCH_8'
  | 'ROTARY_SWITCH'
  | 'LIMIT_SWITCH'
  // 74LS Logic Family
  | 'IC_74LS00'
  | 'IC_74LS02'
  | 'IC_74LS04'
  | 'IC_74LS08'
  | 'IC_74LS10'
  | 'IC_74LS20'
  | 'IC_74LS27'
  | 'IC_74LS32'
  | 'IC_74LS86'
  | 'IC_74LS266'
  | 'IC_74LS74'
  | 'IC_74LS76'
  | 'IC_74LS75'
  | 'IC_74LS373'
  | 'IC_74LS573'
  | 'IC_74LS90'
  | 'IC_74LS93'
  | 'IC_74LS161'
  | 'IC_74LS192'
  | 'IC_74LS193'
  | 'IC_74LS164'
  | 'IC_74LS165'
  | 'IC_74LS595'
  | 'IC_74LS83'
  | 'IC_74LS283'
  | 'IC_74LS85'
  | 'IC_74LS47'
  | 'IC_74LS48'
  | 'IC_74LS138'
  | 'IC_74LS147'
  | 'IC_74LS148'
  | 'IC_74LS151'
  | 'IC_74LS157'
  // 4000 CMOS Logic Family
  | 'CD4001'
  | 'CD4011'
  | 'CD4013'
  | 'CD4017'
  | 'CD4026'
  | 'CD4069'
  | 'CD4081'
  // Timers, Op-Amps, Comparators & Drivers
  | 'NE555'
  | 'LM556'
  | 'LM741'
  | 'LM358'
  | 'LM393'
  | 'LM339'
  | 'ULN2003A'
  | 'L293D'
  | 'L298N'
  | 'TB6612FNG'
  | 'DRIVER_A4988'
  | 'DRIVER_DRV8825'
  | 'OPTO_PC817'
  // Microcontrollers & SBCs
  | 'ARDUINO_UNO'
  | 'ARDUINO_NANO'
  | 'ARDUINO_MEGA'
  | 'ARDUINO_LEONARDO'
  | 'ARDUINO_PRO_MINI'
  | 'ESP32'
  | 'ESP8266'
  | 'RPI_PICO'
  | 'RPI_GPIO'
  // Stackable Arduino Shields
  | 'SHIELD_L293D'
  | 'SHIELD_SENSOR_V5'
  | 'SHIELD_LCD_KEYPAD'
  | 'SHIELD_CNC_V3'
  | 'SHIELD_WIFI_ETH'
  | 'SHIELD_PROTO'
  // Kit A: Smart Robot Car & Robotics Mechanics/Sensors
  | 'CHASSIS_2WD'
  | 'CHASSIS_4WD'
  | 'TT_GEAR_MOTOR'
  | 'ROBOT_WHEEL'
  | 'ENCODER_DISC'
  | 'CASTER_WHEEL'
  | 'PAN_TILT_BRACKET'
  | 'ROBOT_ARM_4DOF'
  | 'IR_LINE_1CH'
  | 'IR_LINE_3CH'
  | 'IR_LINE_5CH'
  | 'MG996R_SERVO'
  // Kit B: Smart Home & IoT Automation
  | 'RELAY_1CH'
  | 'RELAY_2CH'
  | 'RELAY_4CH'
  | 'RELAY_8CH'
  | 'SOLENOID_LOCK'
  | 'WATER_PUMP'
  | 'COOLING_FAN'
  | 'SENSOR_DHT22'
  | 'SENSOR_MQ135'
  | 'SENSOR_RAIN'
  | 'SENSOR_SOIL_MOISTURE'
  | 'RFID_RC522'
  | 'BT_HC05'
  | 'WIFI_ESP01'
  // Kit C: CNC & Precision Motion
  | 'STEPPER_NEMA17'
  | 'LINEAR_RAIL'
  | 'TIMING_BELT_PULLEY'
  | 'ROTARY_ENCODER_KY040'
  // Kit D: Weather Station & Logger
  | 'SENSOR_BMP280'
  | 'SENSOR_BH1750'
  | 'SENSOR_DS18B20'
  | 'RTC_DS3231'
  | 'MICROSD_SPI'
  | 'SOLAR_CHARGER'
  // Kit E: Audio & 37-in-1 Sensors
  | 'DFPLAYER_MINI'
  | 'SPEAKER_3W'
  | 'SENSOR_FLAME'
  | 'SENSOR_SOUND'
  | 'SENSOR_TOUCH_TTP223'
  | 'SENSOR_HALL'
  | 'SENSOR_TILT'
  | 'IR_RECEIVER_TX'
  | 'LASER_DIODE'
  // Interactive Legacy Sensors
  | 'SENSOR_HCSR04'
  | 'SENSOR_DHT11'
  | 'SENSOR_LM35'
  | 'SENSOR_PIR'
  | 'SENSOR_IR'
  | 'SENSOR_GAS'
  | 'SENSOR_JOYSTICK'
  | 'KEYPAD_4X4'
  // Actuators
  | 'DC_MOTOR'
  | 'SERVO_MOTOR'
  | 'STEPPER_28BYJ48'
  | 'PIEZO_BUZZER'
  | 'RELAY_MODULE'
  // Instruments / Probes
  | 'SCOPE_CH1'
  | 'SCOPE_CH2'
  | 'LOGIC_CH0'
  | 'LOGIC_CH1'
  | 'LOGIC_CH2'
  | 'LOGIC_CH3'
  | 'DMM_POS'
  | 'DMM_NEG'
  | 'FREQ_COUNTER'
  // User-defined Custom IC
  | 'CUSTOM_IC';

export type LedColor = 'red' | 'green' | 'yellow' | 'blue';
export type Timer555Mode = 'astable' | 'monostable' | 'pwm';
export type ComponentOrientation = 'vertical' | 'horizontal';
export type ResistorBandMode = '4-band' | '5-band';
export type PotStyle = 'rotary-linear' | 'rotary-log' | 'slide' | 'trimpot';
export type CommonMode = 'cathode' | 'anode';

export interface McuRuleBlock {
  id: string;
  trigger: 'always' | 'blink' | 'if_high' | 'if_low' | 'pwm_sweep';
  inputPin?: string;
  targetPin: string;
  periodMs?: number;
  dutyPct?: number;
  serialMessage?: string;
}

export interface BreadboardComponent {
  id: string;
  type: ComponentType;
  /** Primary anchor: breadboard hole ("0:E5") OR workspace grid ("ws:420,120") */
  anchorHole: string;
  /** Explicit pin hole / terminal mappings */
  pinHoles: string[];
  props: {
    label?: string;
    // Bench DC Power Supply
    supplyVoltage?: number;
    currentLimitMa?: number;
    supplyOn?: boolean;
    // Resistors & Pots & Sensors
    resistance?: number;
    powerRatingW?: number;
    tolerancePct?: number;
    bandMode?: ResistorBandMode;
    potStyle?: PotStyle;
    wiperPos?: number;
    lux?: number;
    tempC?: number;
    // Capacitors & Inductors
    capacitanceF?: number;
    inductanceH?: number;
    // Diodes & LEDs & Displays
    diodeModel?: '1N4148' | '1N4007';
    zenerVoltage?: number;
    ledColor?: LedColor;
    ledCustomHex?: string;
    wavelengthNm?: number;
    forwardVoltageV?: number;
    commonType?: CommonMode;
    lcdText?: string;
    // Switches & Buttons
    pressed?: boolean;
    latched?: boolean;
    contactMode?: 'NO' | 'NC';
    bounceEnabled?: boolean;
    slideVariant?: 'SPDT' | 'DPDT';
    switchPos?: 'left' | 'right';
    switchClosed?: boolean;
    dipStates?: boolean[];
    rotaryPos?: number;
    activeKey?: string | null;
    // Power & Layout
    batteryOn?: boolean;
    lowVoltageThresholdV?: number;
    nominalVoltageV?: number;
    orientation?: ComponentOrientation;
    rotationDeg?: number;
    span?: number;
    // NE555 / LM556
    timerMode?: Timer555Mode;
    frequencyHz?: number;
    pwmDutyPct?: number;
    monostablePulseMs?: number;
    // Interactive Sensors & Kits
    distanceCm?: number;
    humidityPct?: number;
    pressureHpa?: number;
    soilMoisturePct?: number;
    rainLevelPct?: number;
    motionDetected?: boolean;
    irObstacle?: boolean;
    irLineMask?: number; // 5-bit line follower mask
    gasLevelPct?: number;
    flameDetected?: boolean;
    soundDb?: number;
    touchActive?: boolean;
    hallMagnet?: boolean;
    tiltActive?: boolean;
    rfidCardPresent?: boolean;
    rfidUid?: string;
    joyX?: number;
    joyY?: number;
    joyBtn?: boolean;
    encoderStep?: number;
    // Mechanical snap & shield stacking
    stackedOnId?: string;
    snappedToId?: string;
    snappedSlot?: string;
    clippedLeads?: boolean;
    buzzerToneMode?: 'continuous' | 'pulsed' | 'muted';
    // Proteus Discrete, Protection, Analog & Interface Properties
    fuseRatingMa?: number;
    fuseBlown?: boolean;
    transistorGainHfe?: number;
    mosfetVgsTh?: number;
    crystalFreqMhz?: number;
    measuredCurrentA?: number;
    bargraphColorMode?: 'multi' | 'green' | 'red' | 'cyan';
    opAmpGain?: number;
    // Digital Frequency Counter Probe
    freqTriggerV?: number;
    freqGateMode?: 'auto' | 'fast' | 'precise';
    freqResetNonce?: number;
    // Microcontroller Program
    mcuMode?: 'code' | 'blocks';
    mcuCode?: string;
    mcuBlocks?: McuRuleBlock[];
    mcuRunning?: boolean;
    // Schematic Sheet Layout
    schX?: number;
    schY?: number;
    schRot?: number;
    // User-Created Custom IC Specification
    customIcSpec?: {
      id: string;
      title: string;
      packageType: 'DIP' | 'SMD';
      pinCount: number;
      pins: Array<{ name: string; role: string }>;
    };
  };
}

export interface NetLabel {
  id: string;
  holeId: string;
  name: string;
  color?: string;
}

export type WireLayer = 'top' | 'bottom';
export type WireStyle = 'insulated' | 'bare-copper';
export type WireRoutingStyle = 'curved' | 'orthogonal';

export interface Wire {
  id: string;
  fromHole: string;
  toHole: string;
  color: string;
  label?: string;
  busId?: string;
  layer?: WireLayer;
  wireStyle?: WireStyle;
  routingStyle?: WireRoutingStyle;
  wireGaugeMm?: number;
  waypoints?: Array<{ x: number; y: number }>;
}

export type SolderQuality = 'good' | 'cold' | 'overheated';
export type SolderSubMode =
  | 'joint'
  | 'bridge'
  | 'desolder'
  | 'wick'
  | 'flux'
  | 'cutters'
  | 'track_cut'
  | 'paste_syringe'
  | 'tweezers'
  | 'hot_air';

export interface SolderJoint {
  id: string;
  holeId: string;
  quality: SolderQuality;
  tempC: number;
  fluxed?: boolean;
  clipped?: boolean;
  pasteApplied?: boolean;
}

export interface SolderBridge {
  id: string;
  fromHole: string;
  toHole: string;
  quality: SolderQuality;
  tempC: number;
}

export interface TrackCut {
  id: string;
  board: number;
  row: number;
  colIdx: number;
}

export type PcbSolderMaskColor = 'green' | 'black' | 'blue' | 'red' | 'purple' | 'white';
export type PcbSurfaceFinish = 'enig' | 'hasl';
export type PcbLayer = 'F.Cu' | 'B.Cu';

export interface PcbFootprintPlacement {
  componentId: string;
  refDes: string;
  xMm: number;
  yMm: number;
  rotationDeg: number;
  side: 'top' | 'bottom';
}

export interface PcbTrace {
  id: string;
  netId: string;
  layer: PcbLayer;
  widthMm: number;
  points: Array<{ xMm: number; yMm: number }>;
}

export interface PcbVia {
  id: string;
  netId: string;
  xMm: number;
  yMm: number;
  outerDiamMm: number;
  drillMm: number;
}

export interface PcbMountHole {
  id: string;
  xMm: number;
  yMm: number;
  drillMm: number;
}

export interface PcbCopperPour {
  id: string;
  layer: PcbLayer;
  netName: string;
  clearanceMm: number;
  enabled: boolean;
}

export interface PcbDesign {
  widthMm: number;
  heightMm: number;
  solderMask: PcbSolderMaskColor;
  finish: PcbSurfaceFinish;
  boardTitle?: string;
  footprints: PcbFootprintPlacement[];
  traces: PcbTrace[];
  vias: PcbVia[];
  mountHoles: PcbMountHole[];
  copperPours?: PcbCopperPour[];
}

export type BoardStyle = 'breadboard' | 'solderboard';

export type ProtoBoardVariant =
  | 'breadboard'
  | 'phenolic_breadboard'
  | 'phenolic_perf'
  | 'phenolic_tripad'
  | 'fr4_proto'
  | 'stripboard'
  | 'perma_proto'
  | 'perma_830'
  | 'perma_400'
  | 'perma_170'
  | 'perma_mint'
  | 'busboard_3hole'
  | 'busboard_2hole';

export type ProtoBoardSize =
  | '2x8'
  | '3x7'
  | '4x6'
  | '5x7'
  | '6x8'
  | '7x9'
  | '8x12'
  | '9x15'
  | '10x15'
  | '12x18'
  | 'custom';
export type ProtoSubstrateColor = 'phenolic-brown' | 'fr4-green' | 'blue' | 'black' | 'red' | 'white';
export type ProtoPadPlating = 'copper' | 'tin' | 'gold';

export interface ProtoBoardConfig {
  variant: ProtoBoardVariant;
  size: ProtoBoardSize;
  cols: number;
  rows: number;
  substrateColor: ProtoSubstrateColor;
  padPlating: ProtoPadPlating;
  silkscreenLabel?: string;
}

export interface FunctionGenConfig {
  enabled: boolean;
  targetHole: string;
  waveform: 'sine' | 'square' | 'triangle' | 'sawtooth';
  frequencyHz: number;
  amplitudeV: number;
  offsetV: number;
}

export interface RealWorldPhysicsConfig {
  enabled: boolean;
  switchBounce: boolean;
  psuRipple: boolean;
  parasiticResistance: boolean;
}

export interface CircuitProject {
  version: number;
  name: string;
  dualBoard: boolean;
  boardCount?: number;
  mergedBoards?: boolean;
  bridgePowerRails?: boolean;
  boardStyle?: BoardStyle;
  autoSolderMode?: boolean;
  protoConfig?: ProtoBoardConfig;
  trackCuts?: TrackCut[];
  components: BreadboardComponent[];
  wires: Wire[];
  netLabels?: NetLabel[];
  solderJoints?: SolderJoint[];
  solderBridges?: SolderBridge[];
  pcb?: PcbDesign;
  functionGen?: FunctionGenConfig;
  realWorldPhysics?: RealWorldPhysicsConfig;
}

export interface PinDefinition {
  index: number;
  name: string;
  role: 'VCC' | 'GND' | 'IN' | 'OUT' | 'IO' | 'POWER_POS' | 'POWER_NEG' | 'CATHODE' | 'ANODE' | 'PROBE';
}

export type ComponentCategory =
  | 'protoboard'
  | 'power'
  | 'resistor'
  | 'cap_ind'
  | 'diode_led'
  | 'switch'
  | 'logic74'
  | 'cmos4000'
  | 'analog_drv'
  | 'mcu'
  | 'shield'
  | 'kit_robotics'
  | 'kit_smarthome'
  | 'kit_cnc'
  | 'kit_weather'
  | 'sensor'
  | 'actuator'
  | 'instrument'
  | 'custom_modules';

export type PlacementKind = 'breadboard' | 'dip' | 'workspace' | 'probe' | 'smd';

export interface ComponentCatalogItem {
  type: ComponentType;
  name: string;
  shortName: string;
  category: ComponentCategory;
  placement: PlacementKind;
  description: string;
  pinCount: number;
  isDipIc: boolean;
  widthPx?: number;
  heightPx?: number;
  pins: PinDefinition[];
}

export interface HoleElectricalState {
  voltage: number | null;
  logic: LogicLevel;
  netId: string;
  drivenBy?: string;
}

export interface LedEvalState {
  id: string;
  lit: boolean;
  brightness: number;
  burnedOut: boolean;
  burnOutReason?: string;
}

export interface RgbLedEvalState {
  id: string;
  r: number;
  g: number;
  b: number;
  burnedOut: boolean;
}

export interface ResistorEvalState {
  id: string;
  currentMa: number;
  powerMw: number;
  overPower: boolean;
  effectiveOhms: number;
}

export interface CapacitorEvalState {
  id: string;
  voltage: number;
  reversePolarity: boolean;
}

export interface ActuatorEvalState {
  id: string;
  motorRpm?: number;
  motorDir?: -1 | 0 | 1;
  servoAngle?: number;
  stepperAngle?: number;
  stepperPosMm?: number;
  buzzerFreqHz?: number;
  relayEnergized?: boolean;
  relayChannels?: boolean[];
  solenoidUnlocked?: boolean;
  pumpFlowLpm?: number;
  fanRpm?: number;
  lcdLines?: [string, string];
  oledLines?: string[];
  matrixRows?: number[];
  neopixelColors?: string[];
  mp3Track?: number;
}

export interface SevenSegEvalState {
  id: string;
  segments: {
    a: boolean;
    b: boolean;
    c: boolean;
    d: boolean;
    e: boolean;
    f: boolean;
    g: boolean;
    dp: boolean;
  };
  digit: string | null;
  commonConnected: boolean;
}

export interface IcDiagnostic {
  componentId: string;
  type: ComponentType;
  missingVcc: boolean;
  missingGnd: boolean;
  floatingInputs: string[];
  overVoltage?: boolean;
  message: string;
}

export interface SimulationAlert {
  id: string;
  severity: 'error' | 'warning';
  title: string;
  detail: string;
  componentId?: string;
}

export interface ICInternalMemory {
  timerPhase: number;
  timerPhase2?: number;
  timerOut: boolean;
  timerOut2?: boolean;
  monoRemainingMs: number;
  monoRemainingMs2?: number;
  prevTrigHigh: boolean;
  prevTrigHigh2?: boolean;
  ff1Q: boolean;
  ff1PrevClk: boolean;
  ff2Q: boolean;
  ff2PrevClk: boolean;
  countVal: number;
  prevClkA: boolean;
  prevClkB: boolean;
  latchBits: number;
  shiftBits: number;
  capVoltage?: number;
  bouncePhase?: number;
  mcuTimeMs?: number;
  mcuStepIdx?: number;
  mcuPinsOut?: Record<string, { mode: 'IN' | 'OUT'; val: number; pwm: number }>;
  servoAngle?: number;
  stepperAngle?: number;
  stepperPosMm?: number;
  freqTracker?: FreqCounterTracker;
}

export type FreqCounterSignalState = 'OSCILLATING' | 'STATIC_HIGH' | 'STATIC_LOW' | 'FLOATING';

export interface FreqCounterTracker {
  lastVoltage: number | null;
  lastHigh: boolean;
  lastSampleTimeMs: number;
  risingEdgesMs: number[];
  highAccumMs: number;
  totalAccumMs: number;
  edgeCount: number;
  lastResetNonce?: number;
}

export interface FreqCounterEvalState {
  id: string;
  holeId: string;
  voltage: number | null;
  logic: LogicLevel;
  drivenBy?: string;
  triggerV: number;
  frequencyHz: number;
  formattedFreq: string;
  unitLabel: 'Hz' | 'kHz' | 'MHz';
  periodMs: number | null;
  dutyCyclePct: number | null;
  edgeCount: number;
  signalState: FreqCounterSignalState;
  pulseFlash: boolean;
}

export interface SerialLogEntry {
  t: number;
  boardName: string;
  message: string;
}

export interface SimulationSnapshot {
  holes: Record<string, HoleElectricalState>;
  leds: Record<string, LedEvalState>;
  rgbLeds: Record<string, RgbLedEvalState>;
  resistors: Record<string, ResistorEvalState>;
  capacitors: Record<string, CapacitorEvalState>;
  actuators: Record<string, ActuatorEvalState>;
  sevenSegs: Record<string, SevenSegEvalState>;
  componentTempsC?: Record<string, number>;
  freqCounters?: Record<string, FreqCounterEvalState>;
  proteusPartStates?: Record<
    string,
    {
      label: string;
      active: boolean;
      conducting?: boolean;
      currentMa?: number;
      voltageOut?: number;
      gain?: number;
      blown?: boolean;
      bars?: boolean[];
    }
  >;
  icDiagnostics: IcDiagnostic[];
  alerts: SimulationAlert[];
  serialLogs: SerialLogEntry[];
  shortCircuit: boolean;
  rail5VActive: boolean;
  icMemory: Record<string, ICInternalMemory>;
  tickCount: number;
}

export interface ScopeSample {
  t: number;
  ch1: number | null;
  ch2: number | null;
  ch3?: number | null;
  ch4?: number | null;
  logic0: number | null;
  logic1: number | null;
  logic2: number | null;
  logic3: number | null;
}

export type ToolMode = 'select' | 'wire' | 'bus' | 'net' | 'label' | 'probe' | 'solder' | 'track_cut' | 'place' | 'delete';
