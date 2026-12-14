import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const SYSTEM_INSTRUCTION = `You are an embedded hardware engineer generating circuits for ProtoLab 3D, a breadboard, protoboard, & Arduino ecosystem simulator.
Return ONLY valid JSON matching the schema. Every component and wire must be electrically sound (include current-limiting resistors for LEDs, never short VCC directly to GND, tie reset/control pins properly).

Valid component types:
- Power: BATTERY_9V (pins: +9V, -GND), DC_POWER_SUPPLY (workspace module, use "ws:418,66"), REGULATOR_7805 (3-pin SIL: IN, GND, OUT), HOLDER_18650_2X, BATTERY_INDICATOR, BRIDGE_RECTIFIER (4-pin DIP: AC1, +, AC2, -), FUSE_GLASS (2-pin, span 3), SCREW_TERMINAL_2P (2-pin, span 1)
- Passives & Discrete: RESISTOR (2-pin, vertical span default 3, set resistance in Ohms), POTENTIOMETER (3-pin SIL), CAP_CERAMIC (2-pin, span 1), CAP_ELECTROLYTIC (2-pin, span 1, pin0=+, pin1=-), DIODE_RECTIFIER (2-pin, span 3), CRYSTAL_16MHZ (2-pin, span 1), TRANSISTOR_NPN (3-pin SIL: E, B, C), TRANSISTOR_PNP (3-pin SIL: E, B, C), MOSFET_N (3-pin SIL: G, D, S), SCR_TRIAC (3-pin SIL: MT1, MT2, Gate), LDR, THERMISTOR
- Output: LED (2-pin, span 1, pin0=Anode+, pin1=Cathode-, set ledColor: "red"|"green"|"yellow"|"blue"), BARGRAPH_10SEG (20-pin DIP), PIEZO_BUZZER (2-pin, span 1), SEVEN_SEG (10-pin DIP), LCD_16X2, OLED_DISPLAY, NEOPIXEL_STRIP, DC_MOTOR, TT_GEAR_MOTOR, SERVO_MOTOR, MG996R_SERVO, STEPPER_NEMA17, STEPPER_28BYJ48, RELAY_MODULE, WATER_PUMP, COOLING_FAN, SOLENOID_LOCK
- Input & Sensors: PUSH_BUTTON (4-pin straddling trench E/F), SLIDE_SWITCH (3-pin SIL), SENSOR_HCSR04, SENSOR_DHT11, SENSOR_DHT22, SENSOR_LM35, SENSOR_ACS712 (3-pin SIL: VCC, OUT, GND), SENSOR_PIR, SENSOR_IR, SENSOR_GAS, SENSOR_MQ135, SENSOR_SOIL_MOISTURE, SENSOR_RAIN, SENSOR_FLAME, RFID_RC522, IR_LINE_3CH, LIMIT_SWITCH
- ICs (straddle center trench E & F on breadboard/perma_proto, or leftCol & leftCol+3 on perfboard):
  NE555, IC_TL072, IC_LM386, IC_MAX232, IC_PCF8574, IC_ATTINY85, IC_74LS00, IC_74LS02, IC_74LS04, IC_74LS08, IC_74LS32, IC_74LS76, IC_74LS48, L298N, L293D, TB6612FNG, DRIVER_A4988
- MCUs & Shields: ARDUINO_UNO, ARDUINO_NANO, ARDUINO_MEGA, ARDUINO_LEONARDO, ESP32, RPI_PICO, SHIELD_L293D, SHIELD_CNC_V3, SHIELD_LCD_KEYPAD

Hole IDs:
- On breadboard / perma_proto / perma_830 / perma_400 (cols A-E and F-J, plus rails L+, L-, R+, R- for rows 1..N):
  Format: "0:C5", "0:E10", "0:L+1", "0:L-1", "0:R+10", "0:R-10".
- On phenolic_perf / fr4_proto / stripboard / busboard_3hole / busboard_2hole:
  Columns are A, B, C... up to the board width; connect wires directly to component pin holes.
- Workspace modules use "ws:418,66" for anchorHole and "mod:<id>:<pinIndex>" only when referencing existing placed modules.

Use clear wire colors: "#EF4444" for VCC/+5V/+9V, "#334155" for GND, "#F59E0B" or "#22C55E" or "#3B82F6" for signals.`;

interface AiCircuitBody {
  prompt?: unknown;
  protoConfig?: {
    variant?: string;
    cols?: number;
    rows?: number;
  };
  existingHoles?: unknown;
}

interface AiVisionBody {
  imageBase64?: unknown;
  mimeType?: unknown;
  mode?: unknown;
  activeCircuitSummary?: unknown;
}

interface AiArenaBody {
  prompt?: unknown;
  currentArchetype?: unknown;
  projectSummary?: unknown;
  failedTests?: unknown;
  lang?: unknown;
}

interface CollabParticipant {
  clientId: string;
  name: string;
  color: string;
  cursor?: { x: number; y: number; z: number; holeId?: string | null };
  lastSeen: number;
}

interface CollabRoomState {
  roomId: string;
  projectJson: unknown | null;
  participants: Map<WebSocket, CollabParticipant>;
  chat: Array<{ id: string; sender: string; color: string; text: string; ts: number }>;
  annotations: Array<{ id: string; holeId: string; author: string; text: string; color: string }>;
}

function getGeminiClient(apiVersion?: string) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const embeddingVectorCache = new Map<string, number[]>();

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 1e-8 ? dot / denom : 0;
}

const KNOWN_COMPONENT_TYPES = [
  'TRANSISTOR_NPN',
  'TRANSISTOR_PNP',
  'MOSFET_N',
  'SCR_TRIAC',
  'BRIDGE_RECTIFIER',
  'FUSE_GLASS',
  'CRYSTAL_16MHZ',
  'SCREW_TERMINAL_2P',
  'IC_TL072',
  'IC_LM386',
  'IC_MAX232',
  'IC_PCF8574',
  'IC_ATTINY85',
  'BARGRAPH_10SEG',
  'SENSOR_ACS712',
  'NE555',
  'LM741',
  'LM358',
  'LM393',
  'L298N',
  'L293D',
  'ARDUINO_UNO',
  'ESP32',
  'IC_74LS00',
  'IC_74LS02',
  'IC_74LS48',
  'IC_74LS76',
  'CD4026',
  'SEVEN_SEG',
  'SENSOR_HCSR04',
  'BATTERY_INDICATOR',
];

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.post('/api/ai-circuit', async (req, res) => {
    try {
      const body = (req.body ?? {}) as AiCircuitBody;
      const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
      if (!prompt) {
        res.status(400).json({ error: 'Please describe the circuit you want to generate.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured on the server.',
        });
        return;
      }

      const boardVariant = body.protoConfig?.variant ?? 'breadboard';
      const rows = Math.max(8, Math.min(60, Number(body.protoConfig?.rows ?? 30)));
      const cols = Math.max(6, Math.min(44, Number(body.protoConfig?.cols ?? 10)));
      const occupied = Array.isArray(body.existingHoles)
        ? body.existingHoles.filter((h): h is string => typeof h === 'string').slice(0, 60)
        : [];

      const userPrompt = [
        `Target board: variant=${boardVariant}, rows=${rows}, cols=${cols}.`,
        occupied.length > 0
          ? `Already occupied holes (avoid overlapping these rows if possible): ${occupied.join(', ')}.`
          : 'Board is currently empty; place cleanly starting near rows 1-24.',
        `User request: ${prompt}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Short 1-sentence description of the generated circuit.',
              },
              components: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    anchorHole: { type: Type.STRING },
                    resistance: { type: Type.NUMBER },
                    capacitanceF: { type: Type.NUMBER },
                    ledColor: { type: Type.STRING },
                    frequencyHz: { type: Type.NUMBER },
                    supplyVoltage: { type: Type.NUMBER },
                    orientation: { type: Type.STRING },
                    span: { type: Type.NUMBER },
                    label: { type: Type.STRING },
                  },
                  required: ['type', 'anchorHole'],
                },
              },
              wires: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fromHole: { type: Type.STRING },
                    toHole: { type: Type.STRING },
                    color: { type: Type.STRING },
                    label: { type: Type.STRING },
                  },
                  required: ['fromHole', 'toHole', 'color'],
                },
              },
            },
            required: ['summary', 'components', 'wires'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Empty response received from Gemini model.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        summary?: string;
        components?: unknown[];
        wires?: unknown[];
      };

      res.json({
        summary: typeof parsed.summary === 'string' ? parsed.summary : 'Circuit generated',
        components: Array.isArray(parsed.components) ? parsed.components : [],
        wires: Array.isArray(parsed.wires) ? parsed.wires : [],
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to generate circuit via Gemini API.';
      console.error('[/api/ai-circuit] error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai-vision', async (req, res) => {
    try {
      const body = (req.body ?? {}) as AiVisionBody;
      const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
      if (!imageBase64) {
        res.status(400).json({ error: 'Please upload or capture an image of your breadboard or perfboard.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
      const mimeType = typeof body.mimeType === 'string' && body.mimeType.startsWith('image/')
        ? body.mimeType
        : 'image/jpeg';
      const mode = body.mode === 'compare' ? 'compare' : 'reconstruct';
      const activeSummary = typeof body.activeCircuitSummary === 'string' ? body.activeCircuitSummary : '';

      const promptText =
        mode === 'compare'
          ? `Compare this physical breadboard/perfboard photo against the active digital circuit:\n${activeSummary}\nIdentify misplaced jumper wires, wrong hole coordinates, missing resistors, or reversed LEDs/ICs, plus reconstruct the detected parts.`
          : 'Inspect this physical breadboard or perfboard photo carefully. Detect placed ICs, resistors (read color bands), LEDs, capacitors, switches, and jumper wires on a 30-row standard breadboard grid (0:A1..0:J30, 0:L+1..0:R-30) and reconstruct the digital twin.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: { mimeType, data: cleanBase64 } },
            { text: promptText },
          ],
        },
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              confidencePct: { type: Type.NUMBER },
              findings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    severity: { type: Type.STRING },
                    issue: { type: Type.STRING },
                    holeRef: { type: Type.STRING },
                    suggestion: { type: Type.STRING },
                  },
                  required: ['severity', 'issue'],
                },
              },
              components: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING },
                    anchorHole: { type: Type.STRING },
                    resistance: { type: Type.NUMBER },
                    ledColor: { type: Type.STRING },
                    orientation: { type: Type.STRING },
                    span: { type: Type.NUMBER },
                    label: { type: Type.STRING },
                  },
                  required: ['type', 'anchorHole'],
                },
              },
              wires: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fromHole: { type: Type.STRING },
                    toHole: { type: Type.STRING },
                    color: { type: Type.STRING },
                    label: { type: Type.STRING },
                  },
                  required: ['fromHole', 'toHole', 'color'],
                },
              },
            },
            required: ['summary', 'findings', 'components', 'wires'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.status(502).json({ error: 'Empty response received from vision analyzer.' });
        return;
      }
      res.json(JSON.parse(rawText));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Vision analysis failed.';
      console.error('[/api/ai-vision] error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/ai-arena', async (req, res) => {
    const body = (req.body ?? {}) as AiArenaBody;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Describe the 3D environment modification or test failure to diagnose.' });
      return;
    }

    const lang = body.lang === 'ar' ? 'ar' : 'en';
    const projectSummary = typeof body.projectSummary === 'string' ? body.projectSummary : '';
    const failedTests = Array.isArray(body.failedTests) ? body.failedTests : [];

    const buildDeterministicArenaFallback = () => {
      const q = prompt.toLowerCase();
      let trackPreset: 'oval' | 'figure8' | 'slalom' | 'maze' | undefined;
      if (q.includes('maze') || q.includes('متاهة')) trackPreset = 'maze';
      else if (q.includes('figure') || q.includes('8')) trackPreset = 'figure8';
      else if (q.includes('slalom') || q.includes('متعرج')) trackPreset = 'slalom';
      else if (q.includes('oval') || q.includes('بيضاوي')) trackPreset = 'oval';

      const nightMode = q.includes('night') || q.includes('dark') || q.includes('ليل') || q.includes('ظلام') ? true : q.includes('day') || q.includes('نهار') ? false : undefined;
      const fireActive = q.includes('fire') || q.includes('flame') || q.includes('حريق') ? true : q.includes('extinguish') || q.includes('اطفاء') ? false : undefined;
      const addObstacles = q.includes('obstacle') || q.includes('crate') || q.includes('عائق') ? 2 : 0;
      const movingObstacles = q.includes('moving') || q.includes('patrol') || q.includes('متحرك');
      const addGoal = q.includes('goal') || q.includes('target') || q.includes('هدف');
      const gasLevelPct = q.includes('gas') || q.includes('smoke') || q.includes('غاز') ? 80 : undefined;
      const soilMoisturePct = q.includes('dry') || q.includes('drought') || q.includes('جفاف') ? 14 : undefined;

      const failedNames = failedTests
        .map((t: unknown) => {
          const obj = t as { name?: string; nameAr?: string; hint?: string };
          return lang === 'ar' ? `${obj.nameAr ?? obj.name ?? 'اختبار'}: ${obj.hint ?? ''}` : `${obj.name ?? 'Test'}: ${obj.hint ?? ''}`;
        })
        .filter(Boolean);

      const diagnosis =
        failedNames.length > 0
          ? lang === 'ar'
            ? `تم رصد ${failedNames.length} ملاحظات في المشروع: ${failedNames.join(' | ')}`
            : `Detected ${failedNames.length} project check(s) needing attention: ${failedNames.join(' | ')}`
          : lang === 'ar'
            ? 'الدائرة جاهزة للاختبار التفاعلي! يمكنك تجربة القيادة اليدوية (WASD) أو تحفيز المستشعرات للتحقق من الاستجابة.'
            : 'Circuit looks healthy! Try Manual Drive (WASD) or trigger hazard inputs to verify firmware closed-loop response.';

      const fixSteps =
        failedTests.length > 0
          ? failedTests.slice(0, 4).map((t: unknown) => {
              const obj = t as { hint?: string; name?: string };
              return obj.hint || `Inspect ${obj.name ?? 'component wiring'}`;
            })
          : [
              lang === 'ar' ? 'أضف منطقة هدف خضراء واختبر التفادي التلقائي للعوائق.' : 'Drop a green Target Zone and verify autonomous obstacle navigation.',
              lang === 'ar' ? 'فعل وضع القيادة اليدوية (WASD) لاختبار استجابة حساس المسافة.' : 'Use Manual Drive (WASD) to approach obstacles and test HC-SR04 echo distance.',
            ];

      return {
        summary:
          lang === 'ar'
            ? `تم تحديث بيئة الاختبار بنجاح (${trackPreset ?? String(body.currentArchetype ?? 'arena')}).`
            : `Updated interactive 3D test arena (${trackPreset ?? String(body.currentArchetype ?? 'arena')}).`,
        diagnosis,
        fixSteps,
        ...(trackPreset ? { trackPreset } : {}),
        ...(addObstacles > 0 ? { addObstacles } : {}),
        ...(movingObstacles ? { movingObstacles: true } : {}),
        ...(addGoal ? { addGoal: true } : {}),
        ...(nightMode !== undefined ? { nightMode, lux: nightMode ? 15 : 850 } : {}),
        ...(fireActive !== undefined ? { fireActive, tempC: fireActive ? 68 : 25 } : {}),
        ...(gasLevelPct !== undefined ? { gasLevelPct } : {}),
        ...(soilMoisturePct !== undefined ? { soilMoisturePct } : {}),
      };
    };

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.json(buildDeterministicArenaFallback());
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Language: ${lang}\nCurrent scenario: ${String(body.currentArchetype ?? 'robotics')}\nActive circuit summary: ${projectSummary || 'Arduino project'}\nFailing/Warning verification checks: ${JSON.stringify(failedTests)}\nUser request: ${prompt}`,
        config: {
          systemInstruction:
            'You are an Arduino Hardware-in-the-Loop (HIL) Verification Coach & 3D Arena Architect. Analyze the user circuit summary, failing verification tests, and request. Return structured JSON with concise diagnosis + numbered fixSteps (in the requested Language: ar or en) AND optional 3D arena parameters: trackPreset (oval|figure8|slalom|maze), addObstacles (0..5), movingObstacles (boolean), addGoal (boolean), nightMode (boolean), lux (10..1000), tempC (10..85), gasLevelPct (0..100), soilMoisturePct (10..95), fireActive (boolean), pirMotionActive (boolean), summary.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              diagnosis: { type: Type.STRING },
              fixSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              trackPreset: { type: Type.STRING },
              addObstacles: { type: Type.NUMBER },
              movingObstacles: { type: Type.BOOLEAN },
              addGoal: { type: Type.BOOLEAN },
              nightMode: { type: Type.BOOLEAN },
              lux: { type: Type.NUMBER },
              tempC: { type: Type.NUMBER },
              gasLevelPct: { type: Type.NUMBER },
              soilMoisturePct: { type: Type.NUMBER },
              fireActive: { type: Type.BOOLEAN },
              pirMotionActive: { type: Type.BOOLEAN },
            },
            required: ['summary', 'diagnosis', 'fixSteps'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.json(buildDeterministicArenaFallback());
        return;
      }
      res.json(JSON.parse(rawText));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to customize arena.';
      console.warn('[/api/ai-arena] fallback:', msg);
      res.json(buildDeterministicArenaFallback());
    }
  });

  app.post('/api/ai-mcad', async (req, res) => {
    const body = (req.body ?? {}) as {
      prompt?: string;
      circuitWidthMm?: number;
      circuitLengthMm?: number;
      tallestMm?: number;
      lang?: 'en' | 'ar';
    };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    if (!prompt) {
      res.status(400).json({ error: 'Please describe the 3D mechanical shell or chassis.' });
      return;
    }

    const fallbackFromPrompt = () => {
      const q = prompt.toLowerCase();
      let presetId = 'snap_box';
      let name = 'Custom Parametric Enclosure';
      let nameAr = 'صندوق إلكتروني مخصص';
      let filamentColor = '#06B6D4';
      if (q.includes('rocket') || q.includes('صاروخ')) {
        presetId = 'rocket';
        name = 'Aerospace Telemetry Rocket';
        nameAr = 'هيكل صاروخ قياس عن بعد';
        filamentColor = '#EF4444';
      } else if (q.includes('sub') || q.includes('rov') || q.includes('غواصة')) {
        presetId = 'rov_sub';
        name = 'Underwater ROV Submarine';
        nameAr = 'غواصة ROV استكشافية';
        filamentColor = '#F59E0B';
      } else if (q.includes('f1') || q.includes('car') || q.includes('سيارة') || q.includes('فورمولا')) {
        presetId = 'f1_car';
        name = 'F1 Telemetry Aero Chassis';
        nameAr = 'هيكل سيارة سباق F1';
        filamentColor = '#DC2626';
      } else if (q.includes('weather') || q.includes('solar') || q.includes('طقس') || q.includes('شمسي')) {
        presetId = 'weather_station';
        name = 'Solar Weather Station Mast';
        nameAr = 'محطة طقس شمسية';
        filamentColor = '#E2E8F0';
      } else if (q.includes('drone') || q.includes('quad') || q.includes('درون') || q.includes('مروحية')) {
        presetId = 'quadcopter_x';
        name = 'Quadcopter X-Frame';
        nameAr = 'إطار درون رباعي X-Frame';
        filamentColor = '#334155';
      } else if (q.includes('arm') || q.includes('ذراع')) {
        presetId = 'robot_arm_4dof';
        name = '4-DOF Robotic Arm';
        nameAr = 'ذراع روبوتية 4 محاور';
        filamentColor = '#10B981';
      } else if (q.includes('rover') || q.includes('robot') || q.includes('عربة') || q.includes('روبوت')) {
        presetId = 'rover_4wd';
        name = '4WD Autonomous Rover';
        nameAr = 'شاسيه روفر 4WD ذاتي القيادة';
        filamentColor = '#06B6D4';
      }

      const len = Math.max(115, Math.round((body.circuitLengthMm ?? 95) + 22));
      const wid = Math.max(90, Math.round((body.circuitWidthMm ?? 65) + 20));
      const hgt = Math.max(46, Math.round((body.tallestMm ?? 26) + 18));

      return {
        presetId,
        name,
        nameAr,
        cavityLengthMm: len,
        cavityWidthMm: wid,
        cavityHeightMm: hgt,
        wallThicknessMm: 2.4,
        filamentMaterial: presetId === 'quadcopter_x' ? 'CARBON_FIBER' : 'PETG',
        filamentColor,
        summary:
          body.lang === 'ar'
            ? `تم توليد هيكل "${nameAr}" بأبعاد داخلية ${len}×${wid}×${hgt} مم متوافقة مع الدائرة.`
            : `Synthesized "${name}" (${len}×${wid}×${hgt} mm internal bay) tailored for your active circuit.`,
      };
    };

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.json(fallbackFromPrompt());
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a parametric 3D printable MCAD enclosure/chassis JSON for: "${prompt}". Active circuit dims: L=${body.circuitLengthMm ?? 95}mm, W=${body.circuitWidthMm ?? 65}mm, H=${body.tallestMm ?? 26}mm. Language: ${body.lang === 'ar' ? 'Arabic' : 'English'}.`,
        config: {
          systemInstruction:
            'You are a mechanical CAD engineer. Pick the closest presetId from ["rover_4wd","quadcopter_x","snap_box","robot_arm_4dof","rocket","rov_sub","f1_car","weather_station"], set realistic internal cavityLengthMm (80..280), cavityWidthMm (60..220), cavityHeightMm (32..160), wallThicknessMm (1.6..4.0), filamentMaterial from ["PLA","PETG","ABS","CARBON_FIBER"], hex filamentColor, name, nameAr, and concise 1-sentence summary.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              presetId: { type: Type.STRING },
              name: { type: Type.STRING },
              nameAr: { type: Type.STRING },
              cavityLengthMm: { type: Type.NUMBER },
              cavityWidthMm: { type: Type.NUMBER },
              cavityHeightMm: { type: Type.NUMBER },
              wallThicknessMm: { type: Type.NUMBER },
              filamentMaterial: { type: Type.STRING },
              filamentColor: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
            required: ['presetId', 'name', 'nameAr', 'cavityLengthMm', 'cavityWidthMm', 'cavityHeightMm', 'summary'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.json(fallbackFromPrompt());
        return;
      }
      res.json(JSON.parse(rawText));
    } catch (err) {
      console.warn('[/api/ai-mcad] falling back to parametric engine:', err);
      res.json(fallbackFromPrompt());
    }
  });

  app.post('/api/ai-ecad-mcad', async (req, res) => {
    const body = (req.body ?? {}) as {
      ecadHandoff?: {
        boardLengthMm?: number;
        boardWidthMm?: number;
        tallestPartMm?: number;
        tallestPartName?: string;
        powerBudgetW?: number;
        thermalRisk?: 'low' | 'moderate' | 'high';
        recommendedPreset?: string;
        detectedPorts?: Array<{ cutoutType: string; label: string; recommendedFace: string }>;
        ecadNotesEn?: string;
        ecadNotesAr?: string;
      };
      userNotes?: string;
      lang?: 'en' | 'ar';
    };

    const handoff = body.ecadHandoff ?? {};
    const lang = body.lang === 'ar' ? 'ar' : 'en';
    const bLen = Math.max(70, Number(handoff.boardLengthMm ?? 120));
    const bWid = Math.max(50, Number(handoff.boardWidthMm ?? 80));
    const bTall = Math.max(12, Number(handoff.tallestPartMm ?? 22));
    const thermal = handoff.thermalRisk ?? 'low';
    const presetFallback = handoff.recommendedPreset || 'snap_box';

    const deterministicFallback = () => {
      const standoffHeightMm = 6.5;
      const cavityLengthMm = Math.max(110, Math.round(bLen + 18));
      const cavityWidthMm = Math.max(84, Math.round(bWid + 16));
      const cavityHeightMm = Math.max(40, Math.round(bTall + standoffHeightMm + 14));
      const filamentMaterial = thermal === 'high' || presetFallback === 'rover_4wd' ? 'PETG' : 'PLA';
      const lidType = thermal === 'high' || presetFallback === 'rover_4wd' ? 'screw' : 'hinged';
      const ventPattern = thermal === 'high' ? 'hex' : thermal === 'moderate' ? 'slots' : 'none';
      return {
        presetId: presetFallback,
        cavityLengthMm,
        cavityWidthMm,
        cavityHeightMm,
        wallThicknessMm: thermal === 'high' ? 2.6 : 2.4,
        cornerRadiusMm: 5.5,
        standoffHeightMm,
        lidType,
        ventPattern,
        filamentMaterial,
        filamentColor: presetFallback === 'rover_4wd' ? '#06B6D4' : '#0EA5E9',
        rationaleEn: `MCAD AI engineered ${cavityLengthMm}×${cavityWidthMm}×${cavityHeightMm}mm ${filamentMaterial} shell (${lidType} lid, ${ventPattern} vents, ${standoffHeightMm}mm M3 standoffs) from ECAD AI thermal & port spec.`,
        rationaleAr: `صمّم MCAD AI هيكلاً بأبعاد ${cavityLengthMm}×${cavityWidthMm}×${cavityHeightMm} مم بمادة ${filamentMaterial} (غطاء ${lidType} وتهوية ${ventPattern}) بناءً على مواصفات ECAD AI.`,
      };
    };

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.json(deterministicFallback());
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `ECAD AI Engineering Handoff Packet:`,
          `- Board Envelope: ${bLen}×${bWid} mm`,
          `- Tallest Part: ${handoff.tallestPartName ?? 'Header'} (${bTall} mm)`,
          `- Thermal Power Budget: ${handoff.powerBudgetW ?? 0.5} W (Risk: ${thermal})`,
          `- Recommended Preset: ${presetFallback}`,
          `- Detected External Ports: ${JSON.stringify(handoff.detectedPorts ?? [])}`,
          body.userNotes ? `- Engineer Note: ${body.userNotes}` : '',
          `Target Language: ${lang === 'ar' ? 'Arabic' : 'English'}`,
        ]
          .filter(Boolean)
          .join('\n'),
        config: {
          systemInstruction:
            'You are MCAD AI cooperating with ECAD AI. Given the ECAD electrical footprint, tallest component clearance, thermal dissipation, and external ports, choose optimal enclosure dimensions (>= board+14mm length/width, >= tallest+18mm height), wallThicknessMm (2.0..3.6), cornerRadiusMm (3..12), standoffHeightMm (4..10), lidType ("hinged"|"snap"|"screw"), ventPattern ("none"|"slots"|"hex"), filamentMaterial ("PLA"|"PETG"|"ABS"|"CARBON_FIBER"), filamentColor hex, presetId ("rover_4wd"|"quadcopter_x"|"snap_box"|"robot_arm_4dof"|"rocket"|"rov_sub"|"f1_car"|"weather_station"), and concise rationaleEn & rationaleAr.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              presetId: { type: Type.STRING },
              cavityLengthMm: { type: Type.NUMBER },
              cavityWidthMm: { type: Type.NUMBER },
              cavityHeightMm: { type: Type.NUMBER },
              wallThicknessMm: { type: Type.NUMBER },
              cornerRadiusMm: { type: Type.NUMBER },
              standoffHeightMm: { type: Type.NUMBER },
              lidType: { type: Type.STRING },
              ventPattern: { type: Type.STRING },
              filamentMaterial: { type: Type.STRING },
              filamentColor: { type: Type.STRING },
              rationaleEn: { type: Type.STRING },
              rationaleAr: { type: Type.STRING },
            },
            required: [
              'presetId',
              'cavityLengthMm',
              'cavityWidthMm',
              'cavityHeightMm',
              'lidType',
              'ventPattern',
              'filamentMaterial',
              'rationaleEn',
              'rationaleAr',
            ],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.json(deterministicFallback());
        return;
      }
      res.json(JSON.parse(rawText));
    } catch (err) {
      console.warn('[/api/ai-ecad-mcad] falling back:', err);
      res.json(deterministicFallback());
    }
  });

  app.post('/api/ai-tutor', async (req, res) => {
    const body = (req.body ?? {}) as {
      message?: string;
      lang?: 'en' | 'ar';
      provider?: string;
      modelName?: string;
      customEndpoint?: string;
      externalToken?: string;
      circuitSummary?: string;
      clarificationChosen?: boolean;
    };
    const message = typeof body.message === 'string' ? body.message.trim() : '';
    if (!message) {
      res.status(400).json({ error: 'Empty message' });
      return;
    }

    const lang = body.lang === 'ar' ? 'ar' : 'en';
    const provider = body.provider || 'gemini';

    const buildOfflineTutorReply = () => {
      const lower = message.toLowerCase();
      const wantsBuild =
        !body.clarificationChosen &&
        (lower.includes('build') ||
          lower.includes('design') ||
          lower.includes('robot') ||
          lower.includes('counter') ||
          lower.includes('صمم') ||
          lower.includes('ابني') ||
          lower.includes('دائرة') ||
          lower.includes('عداد') ||
          lower.includes('روبوت'));

      if (wantsBuild && message.split(/\s+/).length < 9) {
        return {
          reply:
            lang === 'ar'
              ? 'قبل بدء التوليد الهندسي التلقائي، لدي سؤال سريع لتحديد البنية الأنسب لمشروعك:'
              : 'Before I synthesize the hardware layout, I have a quick architectural question:',
          providerUsed: provider,
          agentQuestion: {
            titleEn: 'Agent Question',
            titleAr: 'لدى الوكيل سؤال',
            questionEn: 'Which hardware implementation architecture do you prefer for this circuit?',
            questionAr: 'ما البنية الهندسية التي تفضلها لبناء هذه الدائرة؟',
            options: [
              {
                id: 'opt_ttl',
                labelEn: 'Classic TTL / CMOS ICs (Recommended)',
                labelAr: 'دوائر منطقية كلاسيكية (74LS / CD4026 / NE555) (موصى به)',
                recommended: true,
                promptSuffix: ' using discrete 74LS/NE555 TTL ICs on breadboard',
              },
              {
                id: 'opt_mcu',
                labelEn: 'Arduino Uno R3 Programmable Firmware',
                labelAr: 'متحكم Arduino Uno R3 مع كود C++',
                promptSuffix: ' using Arduino Uno R3 and C++ firmware',
              },
              {
                id: 'opt_mcad',
                labelEn: 'Circuit + 3D Printable MCAD Chassis',
                labelAr: 'الدائرة مع تصميم هيكل MCAD للطباعة 3D',
                promptSuffix: ' including a 3D printable MCAD rover or enclosure chassis',
              },
            ],
          },
        };
      }

      if (lower.includes('sr') || lower.includes('latch') || lower.includes('74ls02') || lower.includes('ذاكرة')) {
        return {
          reply:
            lang === 'ar'
              ? 'في قلاب SR ببوابات NOR (74LS02)، يؤدي التوصيل المتقاطع بين المخرجين Q و Q̅ إلى حفظ البت (0 أو 1). عندما يكون S=1 و R=0 يصبح Q=1، وعند S=0 و R=1 يصبح Q=0.'
              : 'In a cross-coupled 74LS02 NOR SR Latch, S=1/R=0 sets Q HIGH, S=0/R=1 resets Q LOW, and S=0/R=0 holds the latched bit. Avoid S=1 & R=1 simultaneously.',
          providerUsed: 'offline',
        };
      }

      if (lower.includes('mcad') || lower.includes('stl') || lower.includes('هيكل') || lower.includes('طباعة')) {
        return {
          reply:
            lang === 'ar'
              ? 'يمكنك تصميم الهيكل في وضع "MCAD 3D & الطباعة" بشكل مستقل عن الدائرة، ثم استخدام "فحص ملاءمة التصميم للدائرة بالذكاء الاصطناعي" لضبط الأبعاد وفتحات USB والحساسات قبل الضغط على "تركيب الهيكل على الدائرة" أو تصدير .STL.'
              : 'Design your shell inside the isolated "MCAD 3D & Print" workspace, run the AI Fit-Checker to auto-align cavity height and USB/sensor cutouts, then click "Mount Chassis to Circuit" or export a slicer-ready .STL.',
          providerUsed: 'offline',
          suggestedMcadPrompt: message,
        };
      }

      return {
        reply:
          lang === 'ar'
            ? `تحليل الوكيل الهندسي (${body.circuitSummary || 'الدارة النشطة'}): تأكد من توصيل مصدر +5V منظم (مثل 7805 أو Arduino 5V) وتوحيد خط الأرضي GND عبر السكك. يمكنك تفعيل "Proteus ISIS" لفحص جهود الأرجل 0/1 أو فتح "معمل KL-31001" لاختبار جدول الحقيقة مباشرة.`
            : `Engineering Tutor (${body.circuitSummary || 'Active Workbench'}): Verify shared GND rails and +5V regulation before clocking ICs. Switch to Proteus ISIS for live 0/1 pin probes or KL-31001 Lab to capture a real-time Truth Table.`,
        providerUsed: 'offline',
      };
    };

    if (provider === 'offline') {
      res.json(buildOfflineTutorReply());
      return;
    }

    // Optional external OpenAI-compatible adapter (GitHub Models, Groq, OpenRouter, Ollama)
    if (provider !== 'gemini') {
      try {
        const endpointMap: Record<string, string> = {
          github_models: 'https://models.inference.ai.azure.com/chat/completions',
          groq: 'https://api.groq.com/openai/v1/chat/completions',
          openrouter: 'https://openrouter.ai/api/v1/chat/completions',
          ollama: body.customEndpoint || 'http://localhost:11434/v1/chat/completions',
        };
        const targetUrl = endpointMap[provider];
        if (targetUrl) {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (body.externalToken) headers.Authorization = `Bearer ${body.externalToken}`;
          const r = await fetch(targetUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify({
              model: body.modelName || (provider === 'ollama' ? 'llama3.1' : 'gpt-4o-mini'),
              messages: [
                {
                  role: 'system',
                  content: `You are CircuitForge 3D Tutor (${lang === 'ar' ? 'respond in Arabic' : 'respond in English'}). Context: ${body.circuitSummary || 'Breadboard lab'}. Be concise, accurate, and practical.`,
                },
                { role: 'user', content: message },
              ],
            }),
          });
          if (r.ok) {
            const j = (await r.json()) as { choices?: Array<{ message?: { content?: string } }> };
            const text = j.choices?.[0]?.message?.content;
            if (text) {
              res.json({ reply: text, providerUsed: provider });
              return;
            }
          }
        }
      } catch (extErr) {
        console.warn(`[/api/ai-tutor] external adapter (${provider}) unavailable:`, extErr);
      }
      res.json(buildOfflineTutorReply());
      return;
    }

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.json(buildOfflineTutorReply());
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Language: ${lang === 'ar' ? 'Arabic (العربية)' : 'English'}.`,
          `Active workspace context: ${body.circuitSummary || 'Empty workbench'}.`,
          `Clarification already answered: ${body.clarificationChosen ? 'yes' : 'no'}.`,
          `User message: ${message}`,
        ].join('\n'),
        config: {
          systemInstruction: `You are CircuitForge 3D Engineering Tutor & Co-Pilot.
1. Answer clearly in the requested language (Arabic or English).
2. If the user asks to design/build a vague new system and clarificationChosen=false, you MAY return an "agentQuestion" object ("لدى الوكيل سؤال" / "Agent Question") with 2-4 crisp implementation options so the user guides the build first.
3. If the user asks for an MCAD shell/enclosure/robot chassis, include "suggestedMcadPrompt".
4. Keep "reply" concise (2-4 helpful engineering sentences).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              suggestedMcadPrompt: { type: Type.STRING },
              agentQuestion: {
                type: Type.OBJECT,
                properties: {
                  titleEn: { type: Type.STRING },
                  titleAr: { type: Type.STRING },
                  questionEn: { type: Type.STRING },
                  questionAr: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        labelEn: { type: Type.STRING },
                        labelAr: { type: Type.STRING },
                        recommended: { type: Type.BOOLEAN },
                        promptSuffix: { type: Type.STRING },
                      },
                      required: ['id', 'labelEn', 'labelAr', 'promptSuffix'],
                    },
                  },
                },
                required: ['titleEn', 'titleAr', 'questionEn', 'questionAr', 'options'],
              },
            },
            required: ['reply'],
          },
        },
      });

      const rawText = response.text;
      if (!rawText) {
        res.json(buildOfflineTutorReply());
        return;
      }
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({ ...parsed, providerUsed: 'gemini' });
    } catch (err) {
      console.warn('[/api/ai-tutor] falling back:', err);
      res.json(buildOfflineTutorReply());
    }
  });

  // Grounded Google Search Datasheet & Proteus Component Finder (gemini-4-hydrogen + googleSearch)
  app.post('/api/ai-search-parts', async (req, res) => {
    const body = (req.body ?? {}) as { query?: string; lang?: 'en' | 'ar' };
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const lang = body.lang === 'ar' ? 'ar' : 'en';
    if (!query) {
      res.status(400).json({ error: 'Search query is required.' });
      return;
    }

    const extractSuggested = (text: string) => {
      const upper = `${query} ${text}`.toUpperCase();
      const matched = KNOWN_COMPONENT_TYPES.filter((t) => {
        const short = t.replace(/^IC_|^SENSOR_/, '');
        return upper.includes(t) || upper.includes(short);
      });
      if (upper.includes('2N2222') || upper.includes('BC547') || upper.includes('NPN')) matched.push('TRANSISTOR_NPN');
      if (upper.includes('2N3906') || upper.includes('BC557') || upper.includes('PNP')) matched.push('TRANSISTOR_PNP');
      if (upper.includes('IRF540') || upper.includes('MOSFET')) matched.push('MOSFET_N');
      if (upper.includes('DB107') || upper.includes('BRIDGE') || upper.includes('RECTIFIER')) matched.push('BRIDGE_RECTIFIER');
      if (upper.includes('BT136') || upper.includes('TRIAC')) matched.push('SCR_TRIAC');
      if (upper.includes('FUSE') || upper.includes('فيوز') || upper.includes('مصهر')) matched.push('FUSE_GLASS');
      if (upper.includes('CRYSTAL') || upper.includes('XTAL') || upper.includes('16MHZ')) matched.push('CRYSTAL_16MHZ');
      if (upper.includes('OPAMP') || upper.includes('OP-AMP') || upper.includes('TL072')) matched.push('IC_TL072');
      if (upper.includes('AUDIO') || upper.includes('LM386') || upper.includes('AMP')) matched.push('IC_LM386');
      if (upper.includes('RS232') || upper.includes('MAX232')) matched.push('IC_MAX232');
      if (upper.includes('I2C') || upper.includes('PCF8574') || upper.includes('EXPANDER')) matched.push('IC_PCF8574');
      if (upper.includes('ATTINY')) matched.push('IC_ATTINY85');
      if (upper.includes('BARGRAPH') || upper.includes('BAR GRAPH')) matched.push('BARGRAPH_10SEG');
      if (upper.includes('CURRENT') || upper.includes('ACS712') || upper.includes('تيار')) matched.push('SENSOR_ACS712');
      return Array.from(new Set(matched)).slice(0, 6);
    };

    try {
      const ai = getGeminiClient();
      if (!ai) {
        const suggestedTypes = extractSuggested('');
        res.json({
          answer:
            lang === 'ar'
              ? `نتيجة الفحص المحلي للمكون "${query}": راجع توزيع الأرجل (Pinout) وجهد التشغيل في المحاكي. المكونات المتوافقة المتاحة لدينا: ${suggestedTypes.join('، ') || 'RESISTOR, LED, TRANSISTOR_NPN, IC_TL072'}.`
              : `Local datasheet check for "${query}": verify pinout and supply voltage before powering rails. Matching simulator components: ${suggestedTypes.join(', ') || 'RESISTOR, LED, TRANSISTOR_NPN, IC_TL072'}.`,
          sources: [],
          suggestedTypes,
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents:
          lang === 'ar'
            ? `ابحث عن ورقة البيانات (Datasheet) وتوزيع الأرجل (Pinout) وجهد التشغيل والاستخدام في برامج المحاكاة مثل Proteus لهذا المكون أو الدائرة: "${query}". أجب باختصار واضح بالعربية مع ذكر أرقام الأرجل.`
            : `Look up real datasheet specs, pinout, operating voltage, and typical Proteus simulation usage for: "${query}". Provide a concise technical summary with pin numbers.`,
        config: {
          tools: [{ googleSearch: {} }],
        },
      });

      const answer = response.text || '';
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const sources: Array<{ title: string; uri: string }> = [];
      const seenUris = new Set<string>();
      for (const ch of rawChunks) {
        const uri = ch.web?.uri;
        if (uri && !seenUris.has(uri)) {
          seenUris.add(uri);
          sources.push({
            title: ch.web?.title || uri,
            uri,
          });
        }
      }

      res.json({
        answer,
        sources: sources.slice(0, 6),
        suggestedTypes: extractSuggested(answer),
      });
    } catch (err) {
      console.warn('[/api/ai-search-parts] fallback:', err);
      const suggestedTypes = extractSuggested('');
      res.json({
        answer:
          lang === 'ar'
            ? `تعذر الاتصال ببحث Google حالياً، إليك المكونات المطابقة في المكتبة لـ "${query}".`
            : `Live Google Search unavailable; matched local simulator components for "${query}".`,
        sources: [],
        suggestedTypes,
      });
    }
  });

  // Semantic Component Search using gemini-embedding-2 with in-memory vector cache + lexical fallback
  app.post('/api/semantic-search', async (req, res) => {
    const body = (req.body ?? {}) as {
      query?: string;
      items?: Array<{ id: string; text: string }>;
      topK?: number;
    };
    const query = typeof body.query === 'string' ? body.query.trim() : '';
    const items = Array.isArray(body.items) ? body.items.slice(0, 220) : [];
    const topK = Math.max(1, Math.min(40, Number(body.topK ?? 18)));

    if (!query || items.length === 0) {
      res.json({ matches: [], mode: 'empty' });
      return;
    }

    const lexicalFallback = () => {
      const synonyms: Record<string, string[]> = {
        ترانزستور: ['transistor', 'npn', 'pnp', 'mosfet', 'bjt', '2n2222', 'irf540'],
        مكبر: ['op-amp', 'amp', 'tl072', 'lm386', 'lm741', 'lm358', 'audio'],
        فيوز: ['fuse', 'protection', 'overcurrent'],
        مصهر: ['fuse', 'protection'],
        توحيد: ['bridge', 'rectifier', 'diode', 'db107'],
        قنطرة: ['bridge', 'rectifier', 'db107'],
        كريستال: ['crystal', '16mhz', 'xtal', 'oscillator'],
        تيار: ['current', 'acs712', 'hall', 'amp'],
        شاشة: ['display', 'lcd', 'oled', '7-seg', 'bargraph', 'seven'],
        مؤقت: ['timer', '555', 'ne555', 'lm556', 'clock'],
        مقاومة: ['resistor', 'potentiometer', 'ldr', 'thermistor'],
        محرك: ['motor', 'servo', 'stepper', 'l298n', 'l293d'],
      };
      const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
      const expanded = new Set<string>(tokens);
      for (const tok of tokens) {
        for (const [k, syns] of Object.entries(synonyms)) {
          if (tok.includes(k) || k.includes(tok)) {
            syns.forEach((s) => expanded.add(s));
          }
        }
      }
      const scored = items
        .map((it) => {
          const hay = `${it.id} ${it.text}`.toLowerCase();
          let score = 0;
          expanded.forEach((t) => {
            if (hay.includes(t)) score += tokWeight(it.id, t);
          });
          return { id: it.id, score };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);

      return scored;
    };

    function tokWeight(id: string, tok: string): number {
      return id.toLowerCase().includes(tok) ? 1.5 : 1.0;
    }

    try {
      const ai = getGeminiClient();
      if (!ai) {
        res.json({ matches: lexicalFallback(), mode: 'lexical' });
        return;
      }

      const embedOne = async (cacheKey: string, text: string): Promise<number[]> => {
        const cached = embeddingVectorCache.get(cacheKey);
        if (cached) return cached;
        const r = await ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: text,
        });
        const vec = r.embeddings?.[0]?.values ?? [];
        if (vec.length > 0 && embeddingVectorCache.size < 600) {
          embeddingVectorCache.set(cacheKey, vec);
        }
        return vec;
      };

      const queryVec = await embedOne(`q:${query.toLowerCase()}`, query);
      if (queryVec.length === 0) {
        res.json({ matches: lexicalFallback(), mode: 'lexical' });
        return;
      }

      // Batch embed any uncached catalog items in one embedContent call
      const uncached = items.filter((it) => !embeddingVectorCache.has(`item:${it.id}`));
      if (uncached.length > 0) {
        const batchSize = 50;
        for (let i = 0; i < uncached.length; i += batchSize) {
          const chunk = uncached.slice(i, i + batchSize);
          const batchRes = await ai.models.embedContent({
            model: 'gemini-embedding-2',
            contents: chunk.map((c) => c.text),
          });
          const embs = batchRes.embeddings ?? [];
          chunk.forEach((c, idx) => {
            const vals = embs[idx]?.values;
            if (vals && vals.length > 0) {
              embeddingVectorCache.set(`item:${c.id}`, vals);
            }
          });
        }
      }

      const scored = items
        .map((it) => {
          const vec = embeddingVectorCache.get(`item:${it.id}`);
          const score = vec ? cosineSimilarity(queryVec, vec) : 0;
          return { id: it.id, score: Number(score.toFixed(4)) };
        })
        .filter((m) => m.score > 0.25)
        .sort((a, b) => b.score - a.score)
        .slice(0, topK);

      res.json({ matches: scored, mode: 'gemini-embedding-2' });
    } catch (err) {
      console.warn('[/api/semantic-search] falling back to lexical:', err);
      res.json({ matches: lexicalFallback(), mode: 'lexical' });
    }
  });

  // Audio / Voice Prompt Transcription using gemini-3.5-transcribe
  app.post('/api/transcribe-audio', async (req, res) => {
    const body = (req.body ?? {}) as {
      audioBase64?: string;
      mimeType?: string;
      lang?: 'en' | 'ar';
    };
    const rawAudio = typeof body.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    if (!rawAudio) {
      res.status(400).json({ error: 'Audio payload is required.' });
      return;
    }
    const cleanBase64 = rawAudio.replace(/^data:audio\/[^;]+;base64,/, '').replace(/^data:[^;]+;base64,/, '');
    const mimeType = typeof body.mimeType === 'string' && body.mimeType.startsWith('audio/')
      ? body.mimeType.split(';')[0]
      : 'audio/webm';
    const langHint = body.lang === 'ar' ? 'Arabic or English engineering request' : 'English or Arabic engineering request';

    try {
      const aiBeta = getGeminiClient('v1beta');
      const aiDefault = getGeminiClient();
      if (!aiBeta || !aiDefault) {
        res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
        return;
      }

      const callTranscribe = async (client: GoogleGenAI) =>
        client.models.generateContent({
          model: 'gemini-3.5-transcribe',
          contents: {
            parts: [
              { inlineData: { mimeType, data: cleanBase64 } },
              { text: `Transcribe this spoken ${langHint} accurately as plain text without commentary.` },
            ],
          },
        });

      let response;
      try {
        response = await callTranscribe(aiBeta);
      } catch {
        response = await callTranscribe(aiDefault);
      }

      res.json({ text: (response.text ?? '').trim() });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Audio transcription failed.';
      console.error('[/api/transcribe-audio] error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  const httpServer = http.createServer(app);
  const hmrEnabled = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
  if (!hmrEnabled) {
    process.env.DISABLE_HMR = 'true';
  }

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrEnabled,
        ws: { server: httpServer },
        watch: hmrEnabled ? {} : null,
      },
      legacy: {
        skipWebSocketTokenCheck: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  // Real HTTP + WebSocket Server on same port 3000 for live multi-user co-editing
  const wss = new WebSocketServer({ noServer: true });
  const rooms = new Map<string, CollabRoomState>();

  const getOrCreateRoom = (roomId: string): CollabRoomState => {
    let r = rooms.get(roomId);
    if (!r) {
      r = {
        roomId,
        projectJson: null,
        participants: new Map(),
        chat: [],
        annotations: [],
      };
      rooms.set(roomId, r);
    }
    return r;
  };

  const broadcastRoom = (room: CollabRoomState, payload: unknown, exclude?: WebSocket) => {
    const data = JSON.stringify(payload);
    for (const [clientWs] of room.participants.entries()) {
      if (clientWs !== exclude && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(data);
      }
    }
  };

  const serializePresence = (room: CollabRoomState) =>
    Array.from(room.participants.values()).map((p) => ({
      clientId: p.clientId,
      name: p.name,
      color: p.color,
      cursor: p.cursor,
    }));

  httpServer.on('upgrade', (req, socket, head) => {
    const url = req.url ?? '';
    if (url.startsWith('/ws/collab')) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  wss.on('connection', (ws) => {
    let joinedRoomId: string | null = null;
    let clientId = `user_${Math.random().toString(36).slice(2, 7)}`;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw)) as {
          type: string;
          roomId?: string;
          clientId?: string;
          name?: string;
          color?: string;
          project?: unknown;
          cursor?: CollabParticipant['cursor'];
          text?: string;
          annotation?: CollabRoomState['annotations'][number];
          annotationId?: string;
        };

        if (msg.type === 'join' && msg.roomId) {
          joinedRoomId = String(msg.roomId).slice(0, 48);
          clientId = msg.clientId || clientId;
          const room = getOrCreateRoom(joinedRoomId);
          const participant: CollabParticipant = {
            clientId,
            name: (msg.name || 'Engineer').slice(0, 28),
            color: msg.color || '#06B6D4',
            lastSeen: Date.now(),
          };
          room.participants.set(ws, participant);
          if (!room.projectJson && msg.project) {
            room.projectJson = msg.project;
          }

          ws.send(
            JSON.stringify({
              type: 'room_state',
              roomId: room.roomId,
              project: room.projectJson,
              participants: serializePresence(room),
              chat: room.chat.slice(-40),
              annotations: room.annotations,
            })
          );
          broadcastRoom(room, { type: 'presence', participants: serializePresence(room) }, ws);
          return;
        }

        if (!joinedRoomId) return;
        const room = rooms.get(joinedRoomId);
        if (!room) return;

        if ((msg.type === 'circuit_update' || msg.type === 'project_sync') && msg.project) {
          room.projectJson = msg.project;
          broadcastRoom(room, { type: msg.type, clientId, project: msg.project }, ws);
        } else if (msg.type === 'cursor' && msg.cursor) {
          const p = room.participants.get(ws);
          if (p) {
            p.cursor = msg.cursor;
            p.lastSeen = Date.now();
            broadcastRoom(room, { type: 'presence', participants: serializePresence(room) }, ws);
          }
        } else if (msg.type === 'chat' && (msg.text || (msg as { chat?: CollabRoomState['chat'][number] }).chat)) {
          const p = room.participants.get(ws);
          const inboundChat = (msg as { chat?: CollabRoomState['chat'][number] }).chat;
          const entry = inboundChat ?? {
            id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            sender: p?.name ?? 'Engineer',
            color: p?.color ?? '#06B6D4',
            text: String(msg.text ?? '').slice(0, 400),
            ts: Date.now(),
          };
          room.chat.push(entry);
          if (room.chat.length > 80) room.chat.shift();
          broadcastRoom(room, { type: 'chat', clientId, chat: entry, entry }, ws);
        } else if ((msg.type === 'annotation_add' || msg.type === 'annotation') && msg.annotation) {
          room.annotations.push(msg.annotation);
          broadcastRoom(room, { type: msg.type, clientId, annotation: msg.annotation, annotations: room.annotations }, ws);
        } else if (msg.type === 'annotation_remove' && msg.annotationId) {
          room.annotations = room.annotations.filter((a) => a.id !== msg.annotationId);
          broadcastRoom(room, { type: 'annotations', annotations: room.annotations });
        }
      } catch {
        // Ignore malformed packet
      }
    });

    ws.on('close', () => {
      if (!joinedRoomId) return;
      const room = rooms.get(joinedRoomId);
      if (!room) return;
      room.participants.delete(ws);
      if (room.participants.size === 0) {
        rooms.delete(joinedRoomId);
      } else {
        broadcastRoom(room, { type: 'presence', participants: serializePresence(room) });
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ProtoLab server + WS listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
