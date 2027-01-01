import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import type { Express, Request, Response } from 'express';

const ALLOWED_MCUS = new Set(['auto', 'ESP32', 'ARDUINO_UNO', 'ARDUINO_NANO', 'ESP8266', 'RPI_PICO']);

const ALLOWED_COMPONENT_TYPES = new Set([
  // Power
  'BATTERY_9V',
  'DC_POWER_SUPPLY',
  'REGULATOR_7805',
  'HOLDER_18650_2X',
  'BATTERY_INDICATOR',
  'FUSE_GLASS',
  'SCREW_TERMINAL_2P',
  // Passives
  'RESISTOR',
  'POTENTIOMETER',
  'CAP_CERAMIC',
  'CAP_ELECTROLYTIC',
  'INDUCTOR',
  'DIODE_RECTIFIER',
  'DIODE_ZENER',
  'TRANSISTOR_NPN',
  'TRANSISTOR_PNP',
  'MOSFET_N',
  'LDR',
  'THERMISTOR',
  // Displays & Outputs
  'LED',
  'LED_RGB',
  'SEVEN_SEG',
  'BARGRAPH_10SEG',
  'LCD_16X2',
  'LCD_20X4_I2C',
  'OLED_DISPLAY',
  'NEOPIXEL_STRIP',
  'PIEZO_BUZZER',
  'DC_MOTOR',
  'TT_GEAR_MOTOR',
  'SERVO_MOTOR',
  'STEPPER_28BYJ48',
  'STEPPER_NEMA17',
  'RELAY_1CH',
  'RELAY_2CH',
  'RELAY_4CH',
  'RELAY_MODULE',
  'WATER_PUMP',
  'COOLING_FAN',
  'SOLENOID_LOCK',
  // Inputs & Sensors
  'PUSH_BUTTON',
  'SLIDE_SWITCH',
  'TOGGLE_SWITCH',
  'LIMIT_SWITCH',
  'SENSOR_HCSR04',
  'SENSOR_DHT11',
  'SENSOR_DHT22',
  'SENSOR_BMP280',
  'SENSOR_BH1750',
  'SENSOR_LM35',
  'SENSOR_PIR',
  'SENSOR_IR',
  'SENSOR_GAS',
  'SENSOR_MQ135',
  'SENSOR_SOIL_MOISTURE',
  'SENSOR_RAIN',
  'SENSOR_FLAME',
  'SENSOR_SOUND',
  'SENSOR_ACS712',
  'SENSOR_JOYSTICK',
  'KEYPAD_4X4',
  'RFID_RC522',
  'ROTARY_ENCODER_KY040',
  'RTC_DS3231',
  'MICROSD_SPI',
  // ICs & Drivers
  'NE555',
  'LM358',
  'LM393',
  'L293D',
  'L298N',
  'TB6612FNG',
  'DRIVER_A4988',
  'OPTO_PC817',
  'IC_74LS00',
  'IC_74LS04',
  'IC_74LS08',
  'IC_74LS32',
  'IC_74LS595',
  // MCUs
  'ESP32',
  'ESP8266',
  'ARDUINO_UNO',
  'ARDUINO_NANO',
  'ARDUINO_MEGA',
  'RPI_PICO',
]);

const ALLOWED_PRESETS = new Set([
  'rover_4wd',
  'quadcopter_x',
  'snap_box',
  'robot_arm_4dof',
  'rocket',
  'rov_sub',
  'f1_car',
  'weather_station',
]);

const ALLOWED_MASKS = new Set(['green', 'black', 'blue', 'red', 'purple', 'white']);
const ALLOWED_LIDS = new Set(['hinged', 'snap', 'screw']);
const ALLOWED_VENTS = new Set(['none', 'slots', 'hex']);
const ALLOWED_FILAMENTS = new Set(['PLA', 'PETG', 'ABS', 'CARBON_FIBER']);

const HARDWARE_BUILDER_SYSTEM_INSTRUCTION = `You are a senior embedded hardware architect designing complete, physically buildable electronics prototypes for CircuitForge 3D Studio.
Given a user's plain-language device idea (in English or Arabic), generate a complete, electrically sound JSON hardware blueprint covering:
1. Project metadata (both English AND Arabic fields).
2. Architecture overview, logic voltage (3.3 or 5), estimated current draw (mA), and 4 concise engineering highlights (EN + AR).
3. Parts list using ONLY valid simulator ComponentType identifiers listed below, each with a unique lowercase refId (e.g. "mcu", "oled", "dht", "r1", "led1").
4. Complete, electrically accurate wiring using "<refId>:<pinName>" (preferred!) or breadboard rail holes ("0:L+1", "0:L-1", "0:R+1", "0:R-1").
   - Always include a 220Ω or 330Ω current-limiting resistor in series with every LED.
   - Always power sensors/displays and share a common GND rail.
   - Never drive motors, water pumps, or solenoids directly from a microcontroller GPIO pin (use RELAY_1CH, L298N, L293D, or MOSFET_N).
   - Never short VCC/3V3/5V directly to GND.
   - Match GPIO voltage: ESP32/ESP8266/RPI_PICO are 3.3V logic; ARDUINO_UNO/NANO/MEGA are 5V logic.
5. Clean, runnable firmware code (Arduino C++ for ESP32/ESP8266/Arduino, or MicroPython for RPI_PICO) whose pin numbers EXACTLY match the generated wires!
6. Realistic 2-layer PCB target dimensions (mm) and solder mask color.
7. Parametric 3D-printable enclosure specification matching the device shape (internal cavity >= PCB dimensions + 14mm margin).
8. 4 concise pre-flight & bench verification test checks (EN + AR).

Placement anchors:
- Workspace modules (MCU, OLED_DISPLAY, LCD_16X2, SENSOR_HCSR04, SENSOR_MQ135, SENSOR_SOIL_MOISTURE, RELAY_1CH, WATER_PUMP, SERVO_MOTOR, L298N, NEOPIXEL_STRIP): place using non-overlapping "ws:X,Y" coordinates on the right of the breadboard, e.g. "ws:420,40", "ws:420,210", "ws:420,370", "ws:420,510", "ws:640,120".
- Breadboard parts (RESISTOR, LED, PIEZO_BUZZER, SENSOR_DHT22, SENSOR_BMP280, PUSH_BUTTON, POTENTIOMETER, CAP_CERAMIC, CAP_ELECTROLYTIC, TRANSISTOR_NPN): place on distinct rows between row 3 and row 26 in cols B-D or G-H, e.g. "0:C5", "0:C12", "0:C18", "0:G6", "0:G14".
- DIP ICs (NE555, L293D, IC_74LS*): straddle the trench using column E, e.g. "0:E10".

Exact pin names to use in "<refId>:<pinName>":
- ESP32: VIN, GND, 3V3, GPIO2, GPIO4, GPIO5, GPIO12, GPIO13, GPIO14, GPIO18, GPIO19, GPIO21, GPIO22, GPIO23, GPIO34_ADC, GPIO35_ADC
- ESP8266: VIN, GND, 3V3, A0, D0, D1, D2, D3, D4, D5, D6, D7, D8, RST
- ARDUINO_UNO: VIN, GND, 5V, 3.3V, RST, A0, A1, A2, A3, A4, A5, D0, D1, D2, D3~, D4, D5~, D6~, D7, D8, D9~, D10~, D11~, D12, D13
- ARDUINO_NANO: 5V, GND, 3.3V, VIN, A0, A1, A2, A3, D2, D3~, D5~, D6~, D9~, D10~, D11~, D13
- RPI_PICO: VBUS, VSYS, 3V3, GND, GP0, GP1, GP2, GP3, GP4, GP5, GP14, GP15, GP16, GP25_LED, GP26_A0, GP27_A1
- OLED_DISPLAY: GND, VCC, SCL, SDA
- LCD_16X2: VSS, VDD, RS, E, D4, D5, D6, D7
- SENSOR_DHT22 / SENSOR_DHT11: VCC, DATA, GND
- SENSOR_BMP280: VCC, GND, SCL, SDA
- SENSOR_HCSR04: VCC, TRIG, ECHO, GND
- SENSOR_MQ135: VCC, GND, DO, AO
- SENSOR_SOIL_MOISTURE: VCC, GND, AOUT
- RELAY_1CH: VCC, GND, IN1, COM, NO
- WATER_PUMP / COOLING_FAN: +V, GND
- SERVO_MOTOR: SIG, VCC, GND
- PIEZO_BUZZER: +, -
- LED: ANODE, CATHODE (or 0, 1)
- RESISTOR: 0, 1
- PUSH_BUTTON: 0, 1, 2, 3

Wire colors: "#EF4444" for VCC/+3V3/+5V, "#334155" for GND, "#3B82F6" for SDA/data, "#8B5CF6" for SCL/clock, "#22C55E" / "#F59E0B" / "#06B6D4" for GPIO signals.
Keep the total parts count focused and buildable (between 4 and 10 parts) so the user can actually assemble it step-by-step on one breadboard.`;

const BLUEPRINT_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    nameAr: { type: 'string' },
    tagline: { type: 'string' },
    taglineAr: { type: 'string' },
    category: { type: 'string' },
    difficulty: { type: 'string', enum: ['Beginner', 'Intermediate', 'Advanced'] },
    estimatedBuildMinutes: { type: 'integer' },
    logicVoltageV: { type: 'number' },
    estimatedCurrentMa: { type: 'integer' },
    architectureSummary: { type: 'string' },
    architectureSummaryAr: { type: 'string' },
    keyHighlights: { type: 'array', items: { type: 'string' } },
    keyHighlightsAr: { type: 'array', items: { type: 'string' } },
    primaryMcu: { type: 'string' },
    firmwareLanguage: { type: 'string', enum: ['cpp', 'micropython'] },
    firmwareCode: { type: 'string' },
    firmwareNotes: { type: 'string' },
    firmwareNotesAr: { type: 'string' },
    parts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          refId: { type: 'string' },
          label: { type: 'string' },
          type: { type: 'string' },
          anchorHole: { type: 'string' },
          purpose: { type: 'string' },
          purposeAr: { type: 'string' },
          resistance: { type: 'number' },
          capacitanceF: { type: 'number' },
          ledColor: { type: 'string', enum: ['red', 'green', 'yellow', 'blue'] },
          supplyVoltage: { type: 'number' },
          span: { type: 'integer' },
          lcdText: { type: 'string' },
          tempC: { type: 'number' },
          humidityPct: { type: 'number' },
          distanceCm: { type: 'number' },
          gasLevelPct: { type: 'number' },
          soilMoisturePct: { type: 'number' },
        },
        required: ['refId', 'label', 'type', 'anchorHole', 'purpose', 'purposeAr'],
      },
    },
    wires: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          from: { type: 'string' },
          to: { type: 'string' },
          color: { type: 'string' },
          label: { type: 'string' },
          phase: { type: 'string', enum: ['power', 'bus', 'signal'] },
        },
        required: ['from', 'to', 'color', 'label', 'phase'],
      },
    },
    pcb: {
      type: 'object',
      properties: {
        widthMm: { type: 'integer' },
        heightMm: { type: 'integer' },
        layers: { type: 'integer' },
        solderMask: { type: 'string' },
        notes: { type: 'string' },
        notesAr: { type: 'string' },
      },
      required: ['widthMm', 'heightMm', 'layers', 'solderMask', 'notes', 'notesAr'],
    },
    enclosure: {
      type: 'object',
      properties: {
        presetId: { type: 'string' },
        name: { type: 'string' },
        nameAr: { type: 'string' },
        cavityLengthMm: { type: 'integer' },
        cavityWidthMm: { type: 'integer' },
        cavityHeightMm: { type: 'integer' },
        wallThicknessMm: { type: 'number' },
        lidType: { type: 'string' },
        ventPattern: { type: 'string' },
        filamentMaterial: { type: 'string' },
        filamentColor: { type: 'string' },
        notes: { type: 'string' },
        notesAr: { type: 'string' },
      },
      required: [
        'presetId',
        'name',
        'nameAr',
        'cavityLengthMm',
        'cavityWidthMm',
        'cavityHeightMm',
        'wallThicknessMm',
        'lidType',
        'ventPattern',
        'filamentMaterial',
        'filamentColor',
        'notes',
        'notesAr',
      ],
    },
    testPlan: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          titleAr: { type: 'string' },
          expected: { type: 'string' },
          expectedAr: { type: 'string' },
        },
        required: ['title', 'titleAr', 'expected', 'expectedAr'],
      },
    },
  },
  required: [
    'name',
    'nameAr',
    'tagline',
    'taglineAr',
    'category',
    'difficulty',
    'estimatedBuildMinutes',
    'logicVoltageV',
    'estimatedCurrentMa',
    'architectureSummary',
    'architectureSummaryAr',
    'keyHighlights',
    'keyHighlightsAr',
    'primaryMcu',
    'firmwareLanguage',
    'firmwareCode',
    'firmwareNotes',
    'firmwareNotesAr',
    'parts',
    'wires',
    'pcb',
    'enclosure',
    'testPlan',
  ],
};

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampFloat(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function mapMcuToFlashTarget(mcu: string): string {
  if (mcu === 'ESP32') return 'esp32';
  if (mcu === 'ESP8266') return 'esp8266';
  if (mcu === 'ARDUINO_NANO') return 'arduino_nano';
  if (mcu === 'RPI_PICO') return 'rpi_pico';
  return 'arduino_uno';
}

function createServerGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function registerHardwareBuilderRoutes(app: Express): void {
  app.post('/api/hardware-builder', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        prompt?: unknown;
        targetMcu?: unknown;
        lang?: unknown;
      };

      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (prompt.length < 3 || prompt.length > 1200) {
        res.status(400).json({
          error: 'Please enter a hardware description between 3 and 1200 characters.',
        });
        return;
      }

      const targetMcuRaw = typeof body.targetMcu === 'string' ? body.targetMcu : 'auto';
      const targetMcu = ALLOWED_MCUS.has(targetMcuRaw) ? targetMcuRaw : 'auto';
      const lang = body.lang === 'ar' ? 'ar' : 'en';

      const ai = createServerGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            lang === 'ar'
              ? 'مفتاح GEMINI_API_KEY غير مُعد على الخادم. أضفه من Settings > Secrets أو افتح أحد القوالب الهندسية الجاهزة بالأسفل.'
              : 'GEMINI_API_KEY is not configured on the server. Set it in Settings > Secrets or load a curated starter blueprint below.',
        });
        return;
      }

      const userInput = [
        `Device request: "${prompt}"`,
        `Preferred microcontroller: ${targetMcu === 'auto' ? 'Choose the best fit (ESP32 for Wi-Fi/BLE/compact IoT, ARDUINO_UNO for 5V relays/HC-SR04/pumps, RPI_PICO for MicroPython).' : targetMcu}`,
        `Primary user UI language: ${lang === 'ar' ? 'Arabic (still populate both English and Arabic fields cleanly)' : 'English (still populate both English and Arabic fields cleanly)'}.`,
        'Return strictly valid JSON adhering to the schema.',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: userInput,
        system_instruction: HARDWARE_BUILDER_SYSTEM_INSTRUCTION,
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: BLUEPRINT_RESPONSE_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The model returned an empty hardware blueprint.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;

      // Sanitize parts list against known simulator ComponentType allowlist
      const rawParts = Array.isArray(parsed.parts) ? parsed.parts.slice(0, 14) : [];
      const seenRefIds = new Set<string>();
      const cleanParts: Array<Record<string, unknown>> = [];
      let wsY = 40;
      let bbRow = 5;

      for (let i = 0; i < rawParts.length; i++) {
        const rp = (rawParts[i] ?? {}) as Record<string, unknown>;
        const typeStr = String(rp.type ?? '').trim();
        if (!ALLOWED_COMPONENT_TYPES.has(typeStr)) continue;

        let refId = String(rp.refId ?? `p${i + 1}`)
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '');
        if (!refId || seenRefIds.has(refId)) refId = `p${i + 1}`;
        seenRefIds.add(refId);

        let anchorHole = String(rp.anchorHole ?? '').trim();
        if (!anchorHole || (!anchorHole.startsWith('ws:') && !/^\d+:[A-J]\d+$/i.test(anchorHole))) {
          if (typeStr.includes('ARDUINO') || typeStr.includes('ESP') || typeStr === 'RPI_PICO' || typeStr === 'OLED_DISPLAY' || typeStr === 'LCD_16X2' || typeStr === 'SENSOR_HCSR04' || typeStr === 'SENSOR_MQ135' || typeStr === 'RELAY_1CH' || typeStr === 'WATER_PUMP') {
            anchorHole = `ws:420,${wsY}`;
            wsY += 148;
          } else {
            anchorHole = `0:C${bbRow}`;
            bbRow = Math.min(25, bbRow + 5);
          }
        }

        const partObj: Record<string, unknown> = {
          refId,
          label: String(rp.label ?? refId.toUpperCase()).slice(0, 24),
          type: typeStr,
          anchorHole,
          purpose: String(rp.purpose ?? 'Circuit component').slice(0, 160),
          purposeAr: String(rp.purposeAr ?? rp.purpose ?? 'مكون في الدائرة').slice(0, 160),
        };
        if (typeof rp.resistance === 'number' && Number.isFinite(rp.resistance) && rp.resistance > 0) {
          partObj.resistance = Math.min(1e7, rp.resistance);
        }
        if (typeof rp.capacitanceF === 'number' && Number.isFinite(rp.capacitanceF) && rp.capacitanceF > 0) {
          partObj.capacitanceF = rp.capacitanceF;
        }
        if (rp.ledColor === 'red' || rp.ledColor === 'green' || rp.ledColor === 'yellow' || rp.ledColor === 'blue') {
          partObj.ledColor = rp.ledColor;
        }
        if (typeof rp.supplyVoltage === 'number' && Number.isFinite(rp.supplyVoltage)) {
          partObj.supplyVoltage = clampFloat(rp.supplyVoltage, 1.5, 24, 5);
        }
        if (typeof rp.span === 'number' && Number.isFinite(rp.span)) {
          partObj.span = clampInt(rp.span, 1, 6, 3);
        }
        if (typeof rp.lcdText === 'string' && rp.lcdText.trim()) {
          partObj.lcdText = rp.lcdText.slice(0, 48);
        }
        if (typeof rp.tempC === 'number') partObj.tempC = clampFloat(rp.tempC, -40, 120, 24);
        if (typeof rp.humidityPct === 'number') partObj.humidityPct = clampFloat(rp.humidityPct, 0, 100, 50);
        if (typeof rp.distanceCm === 'number') partObj.distanceCm = clampFloat(rp.distanceCm, 2, 400, 45);
        if (typeof rp.gasLevelPct === 'number') partObj.gasLevelPct = clampFloat(rp.gasLevelPct, 0, 100, 22);
        if (typeof rp.soilMoisturePct === 'number') partObj.soilMoisturePct = clampFloat(rp.soilMoisturePct, 0, 100, 35);
        cleanParts.push(partObj);
      }

      if (cleanParts.length === 0) {
        res.status(502).json({ error: 'Generated blueprint did not include any supported simulator components.' });
        return;
      }

      const rawWires = Array.isArray(parsed.wires) ? parsed.wires.slice(0, 40) : [];
      const cleanWires = rawWires
        .map((rw) => {
          const w = (rw ?? {}) as Record<string, unknown>;
          const from = String(w.from ?? '').trim().slice(0, 48);
          const to = String(w.to ?? '').trim().slice(0, 48);
          if (!from || !to) return null;
          const colorRaw = String(w.color ?? '#3B82F6').trim();
          const color = /^#[0-9A-Fa-f]{6}$/.test(colorRaw) ? colorRaw : '#3B82F6';
          const phase = w.phase === 'power' || w.phase === 'bus' ? w.phase : 'signal';
          return {
            from,
            to,
            color,
            label: String(w.label ?? 'WIRE').slice(0, 28),
            phase,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const detectedMcu =
        cleanParts.find((p) =>
          ['ESP32', 'ESP8266', 'ARDUINO_UNO', 'ARDUINO_NANO', 'ARDUINO_MEGA', 'RPI_PICO'].includes(String(p.type))
        )?.type ?? parsed.primaryMcu;
      const primaryMcu = ALLOWED_COMPONENT_TYPES.has(String(detectedMcu)) ? String(detectedMcu) : String(cleanParts[0].type);

      const pcbRaw = (parsed.pcb ?? {}) as Record<string, unknown>;
      const pcbWidthMm = clampInt(pcbRaw.widthMm, 35, 220, 80);
      const pcbHeightMm = clampInt(pcbRaw.heightMm, 30, 180, 60);

      const encRaw = (parsed.enclosure ?? {}) as Record<string, unknown>;
      const presetStr = String(encRaw.presetId ?? 'snap_box');
      const presetId = ALLOWED_PRESETS.has(presetStr) ? presetStr : 'snap_box';
      const filamentColorRaw = String(encRaw.filamentColor ?? '#334155').trim();
      const filamentColor = /^#[0-9A-Fa-f]{6}$/.test(filamentColorRaw) ? filamentColorRaw : '#334155';

      // Auto-derive standard mechanical cutouts from detected parts
      const hasOledOrLcd = cleanParts.some((p) => p.type === 'OLED_DISPLAY' || p.type === 'LCD_16X2' || p.type === 'LCD_20X4_I2C');
      const hasUltrasonic = cleanParts.some((p) => p.type === 'SENSOR_HCSR04');
      const hasAirSensor = cleanParts.some((p) => p.type === 'SENSOR_DHT22' || p.type === 'SENSOR_DHT11' || p.type === 'SENSOR_BMP280' || p.type === 'SENSOR_MQ135');
      const cutouts: Array<Record<string, unknown>> = [
        { id: 'cut_usb', type: 'usb_b', label: 'USB Port', face: 'left', offsetU: 0, offsetV: -0.15 },
      ];
      if (hasOledOrLcd) {
        cutouts.push({ id: 'cut_disp', type: 'display_window', label: 'Display Window', face: 'top', offsetU: 0, offsetV: 0.1 });
      }
      if (hasUltrasonic) {
        cutouts.push({ id: 'cut_us', type: 'ultrasonic_hcsr04', label: 'HC-SR04', face: 'front', offsetU: 0, offsetV: 0 });
      }
      if (hasAirSensor) {
        cutouts.push({ id: 'cut_vent', type: 'vent_louvers', label: 'Sensor Vents', face: 'right', offsetU: 0, offsetV: 0.1 });
      }

      const rawTests = Array.isArray(parsed.testPlan) ? parsed.testPlan.slice(0, 6) : [];
      const testPlan = rawTests.map((rt, idx) => {
        const t = (rt ?? {}) as Record<string, unknown>;
        return {
          id: `chk_${idx + 1}`,
          title: String(t.title ?? `Verification step ${idx + 1}`).slice(0, 120),
          titleAr: String(t.titleAr ?? t.title ?? `خطوة تحقق ${idx + 1}`).slice(0, 120),
          expected: String(t.expected ?? 'Passes without short circuit.').slice(0, 180),
          expectedAr: String(t.expectedAr ?? t.expected ?? 'يعمل بدون قصر كهربائي.').slice(0, 180),
        };
      });

      const blueprint = {
        id: `bp_ai_${crypto.randomBytes(4).toString('hex')}`,
        source: 'ai' as const,
        prompt,
        name: String(parsed.name ?? 'Custom Hardware Prototype').slice(0, 80),
        nameAr: String(parsed.nameAr ?? parsed.name ?? 'نموذج إلكتروني مخصص').slice(0, 80),
        tagline: String(parsed.tagline ?? 'Generated hardware prototype').slice(0, 140),
        taglineAr: String(parsed.taglineAr ?? parsed.tagline ?? 'نموذج إلكتروني مولّد بالذكاء الاصطناعي').slice(0, 140),
        category: String(parsed.category ?? 'IoT & Embedded').slice(0, 40),
        difficulty:
          parsed.difficulty === 'Beginner' || parsed.difficulty === 'Advanced'
            ? parsed.difficulty
            : 'Intermediate',
        estimatedBuildMinutes: clampInt(parsed.estimatedBuildMinutes, 5, 180, 20),
        logicVoltageV: Number(parsed.logicVoltageV) === 3.3 || primaryMcu === 'ESP32' || primaryMcu === 'ESP8266' || primaryMcu === 'RPI_PICO' ? 3.3 : 5,
        estimatedCurrentMa: clampInt(parsed.estimatedCurrentMa, 10, 3000, 180),
        architectureSummary: String(parsed.architectureSummary ?? '').slice(0, 600),
        architectureSummaryAr: String(parsed.architectureSummaryAr ?? parsed.architectureSummary ?? '').slice(0, 600),
        keyHighlights: (Array.isArray(parsed.keyHighlights) ? parsed.keyHighlights : []).slice(0, 5).map((s) => String(s).slice(0, 120)),
        keyHighlightsAr: (Array.isArray(parsed.keyHighlightsAr) ? parsed.keyHighlightsAr : []).slice(0, 5).map((s) => String(s).slice(0, 120)),
        primaryMcu,
        flashTarget: mapMcuToFlashTarget(primaryMcu),
        firmwareLanguage: parsed.firmwareLanguage === 'micropython' ? 'micropython' : 'cpp',
        firmwareCode: String(parsed.firmwareCode ?? '').slice(0, 12000),
        firmwareNotes: String(parsed.firmwareNotes ?? '').slice(0, 400),
        firmwareNotesAr: String(parsed.firmwareNotesAr ?? parsed.firmwareNotes ?? '').slice(0, 400),
        parts: cleanParts,
        wires: cleanWires,
        pcb: {
          widthMm: pcbWidthMm,
          heightMm: pcbHeightMm,
          layers: Number(pcbRaw.layers) === 4 ? 4 : 2,
          solderMask: ALLOWED_MASKS.has(String(pcbRaw.solderMask)) ? String(pcbRaw.solderMask) : 'black',
          notes: String(pcbRaw.notes ?? '2-layer FR4 board, 1.6mm thickness, 1oz copper.').slice(0, 240),
          notesAr: String(pcbRaw.notesAr ?? pcbRaw.notes ?? 'لوحة FR4 من طبقتين بسمك 1.6 مم ونحاس 1 أونصة.').slice(0, 240),
        },
        enclosure: {
          presetId,
          name: String(encRaw.name ?? 'Custom Enclosure').slice(0, 60),
          nameAr: String(encRaw.nameAr ?? encRaw.name ?? 'غلاف مخصص').slice(0, 60),
          cavityLengthMm: clampInt(encRaw.cavityLengthMm, pcbWidthMm + 12, 280, Math.max(96, pcbWidthMm + 18)),
          cavityWidthMm: clampInt(encRaw.cavityWidthMm, pcbHeightMm + 12, 220, Math.max(76, pcbHeightMm + 16)),
          cavityHeightMm: clampInt(encRaw.cavityHeightMm, 28, 160, 42),
          wallThicknessMm: clampFloat(encRaw.wallThicknessMm, 1.6, 4.0, 2.4),
          lidType: ALLOWED_LIDS.has(String(encRaw.lidType)) ? String(encRaw.lidType) : 'snap',
          ventPattern: ALLOWED_VENTS.has(String(encRaw.ventPattern)) ? String(encRaw.ventPattern) : hasAirSensor ? 'slots' : 'none',
          filamentMaterial: ALLOWED_FILAMENTS.has(String(encRaw.filamentMaterial)) ? String(encRaw.filamentMaterial) : 'PETG',
          filamentColor,
          cutouts,
          notes: String(encRaw.notes ?? 'Print in PETG or PLA with 0.2mm layer height and 20% gyroid infill.').slice(0, 240),
          notesAr: String(encRaw.notesAr ?? encRaw.notes ?? 'اطبع بخامة PETG أو PLA بارتفاع طبقة 0.2 مم وحشو 20%.').slice(0, 240),
        },
        testPlan,
        createdAt: Date.now(),
      };

      res.json({ blueprint });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate hardware blueprint.';
      console.error('[/api/hardware-builder] error:', msg);
      res.status(502).json({ error: msg });
    }
  });
}
