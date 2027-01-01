import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import { registerHardwareBuilderRoutes } from './server/hardwareBuilderRoutes.ts';
import {
  buildJsonLd,
  GUIDE_SEO_LIST,
  PAGE_SEO_MAP,
  resolvePageSeo,
  SEO_DEFAULT_IMAGE,
  type SeoPageId,
} from './src/data/seoMeta.ts';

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

  const arenaWorldCache = new Map<string, unknown>();
  const ARENA_WORLD_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'] as const;

  app.post('/api/ai-arena-world', async (req, res) => {
    const body = (req.body ?? {}) as { prompt?: unknown; lang?: unknown };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const lang = body.lang === 'ar' ? 'ar' : 'en';
    if (!prompt) {
      res.status(400).json({ error: lang === 'ar' ? 'اكتب وصف بيئة الاختبار التي تتخيلها.' : 'Describe the 3D test environment you imagine.' });
      return;
    }

    const cacheKey = `${lang}:${prompt.toLowerCase().replace(/\s+/g, ' ')}`;
    if (arenaWorldCache.has(cacheKey)) {
      res.json(arenaWorldCache.get(cacheKey));
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          lang === 'ar'
            ? 'مفتاح Gemini API غير مفعّل على الخادم لتوليد بيئات التخيل بالذكاء الاصطناعي.'
            : 'GEMINI_API_KEY is not configured on the server for prompt-driven world generation.',
      });
      return;
    }

    const systemInstruction = `You are a 3D Robotics Simulation Environment Architect. Convert the user's imagination prompt (Arabic or English) into a richly detailed, playable, unique procedural 3D test arena JSON specification.
- Keep the center spawn area near (x:0, z:0, radius 2.2) clear of solid obstacles so the robot spawns cleanly.
- Populate 14 to 24 creative props placed around x in [-9.5, 9.5], z in [-9.5, 9.5].
- Use authentic physics: Mars gravity=3.71, Moon=1.62, Earth=9.81, Ice friction=0.2, Sand=0.55, Asphalt=0.92.
- Choose realistic atmospheric hex colors matching the prompt (skyTopColor, skyHorizonColor, fogColor, sunColor, groundColor, groundSecondaryColor).
- Respond with title and concise description in ${lang === 'ar' ? 'Arabic' : 'English'}.`;

    const responseFormat = {
          type: 'text' as const,
          mime_type: 'application/json' as const,
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              description: { type: 'string' },
              terrain: {
                type: 'string',
                enum: [
                  'flat_grid',
                  'dunes',
                  'rocky_craters',
                  'snow_alpine',
                  'cyber_city',
                  'industrial_floor',
                  'lunar',
                  'forest_hills',
                ],
              },
              terrainHeight: { type: 'number' },
              terrainFrequency: { type: 'number' },
              groundColor: { type: 'string' },
              groundSecondaryColor: { type: 'string' },
              skyTopColor: { type: 'string' },
              skyHorizonColor: { type: 'string' },
              fogColor: { type: 'string' },
              fogDensity: { type: 'number' },
              sunColor: { type: 'string' },
              sunIntensity: { type: 'number' },
              ambientIntensity: { type: 'number' },
              gravityMps2: { type: 'number' },
              friction: { type: 'number' },
              weather: { type: 'string', enum: ['none', 'dust', 'rain', 'snow', 'sparks'] },
              starsVisible: { type: 'boolean' },
              props: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    kind: {
                      type: 'string',
                      enum: [
                        'boulder',
                        'crater',
                        'tree_pine',
                        'building_neon',
                        'crate',
                        'ramp',
                        'arch_gate',
                        'pillar',
                        'shelf_rack',
                        'wall',
                        'moving_gate',
                        'water_pool',
                        'solar_panel',
                        'flag_post',
                      ],
                    },
                    x: { type: 'number' },
                    z: { type: 'number' },
                    scaleX: { type: 'number' },
                    scaleY: { type: 'number' },
                    scaleZ: { type: 'number' },
                    rotYDeg: { type: 'number' },
                    color: { type: 'string' },
                    accentColor: { type: 'string' },
                    moving: { type: 'boolean' },
                  },
                  required: ['kind', 'x', 'z', 'scaleX', 'scaleY', 'scaleZ', 'rotYDeg', 'color'],
                },
              },
            },
            required: [
              'title',
              'description',
              'terrain',
              'terrainHeight',
              'terrainFrequency',
              'groundColor',
              'groundSecondaryColor',
              'skyTopColor',
              'skyHorizonColor',
              'fogColor',
              'fogDensity',
              'sunColor',
              'sunIntensity',
              'ambientIntensity',
              'gravityMps2',
              'friction',
              'weather',
              'starsVisible',
              'props',
            ],
          },
        };

    let lastErr: unknown = null;
    for (const modelName of ARENA_WORLD_MODELS) {
      try {
        const interaction = await ai.interactions.create({
          model: modelName,
          store: false,
          system_instruction: systemInstruction,
          input: `Design a custom 3D robotics test world for: "${prompt}"`,
          response_format: responseFormat,
        });

        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          lastErr = new Error('Empty world specification returned by Gemini.');
          continue;
        }

        const cleanColor = (val: unknown, fallback: string): string => {
          if (typeof val !== 'string') return fallback;
          const s = val.trim().replace(/^['"`]+|['"`]+$/g, '').trim();
          const m = s.match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/i);
          return m ? m[0] : fallback;
        };
        const spec = JSON.parse(rawText);
        if (spec && typeof spec === 'object') {
          spec.groundColor = cleanColor(spec.groundColor, '#475569');
          spec.groundSecondaryColor = cleanColor(spec.groundSecondaryColor, '#334155');
          spec.skyTopColor = cleanColor(spec.skyTopColor, '#0f172a');
          spec.skyHorizonColor = cleanColor(spec.skyHorizonColor, '#334155');
          spec.fogColor = cleanColor(spec.fogColor, '#1e293b');
          spec.sunColor = cleanColor(spec.sunColor, '#ffffff');
          if (Array.isArray(spec.props)) {
            spec.props = spec.props.map((p: Record<string, unknown>) => ({
              ...p,
              color: cleanColor(p.color, '#64748b'),
              ...(p.accentColor !== undefined ? { accentColor: cleanColor(p.accentColor, '#38bdf8') } : {}),
            }));
          }
        }
        if (arenaWorldCache.size >= 40) {
          const oldest = arenaWorldCache.keys().next().value;
          if (oldest !== undefined) arenaWorldCache.delete(oldest);
        }
        arenaWorldCache.set(cacheKey, spec);
        res.json(spec);
        return;
      } catch (err: unknown) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isTransientOrQuota =
          /429|503|rate limit|quota|resource_exhausted|high demand|overloaded|not found|unavailable/i.test(msg);
        console.warn(`[/api/ai-arena-world] model ${modelName} failed (${isTransientOrQuota ? 'retrying next' : 'stopping'}):`, msg);
        if (!isTransientOrQuota) break;
      }
    }

    const msg = lastErr instanceof Error ? lastErr.message : 'World generation failed.';
    const isRateLimited = /429|rate limit|quota|resource_exhausted/i.test(msg);
    res.status(isRateLimited ? 429 : 502).json({
      error: isRateLimited
        ? lang === 'ar'
          ? 'تم تجاوز حد الطلبات اليومي للباقة المجانية مؤقتاً. يرجى المحاولة لاحقاً أو ترقية مفتاح API.'
          : 'Free-tier AI rate limit temporarily reached across available models. Please try again later or upgrade your API tier.'
        : msg,
    });
  });

  // === MCAD AI Part Designer: Prompt-to-3D & Multimodal Image-to-3D ===
  app.post('/api/ai-mcad-part', async (req, res) => {
    const body = (req.body ?? {}) as {
      prompt?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
      lang?: unknown;
    };
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    const rawMime = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : 'image/png';
    const imageMimeType = /^image\/(png|jpeg|jpg|webp|gif)$/i.test(rawMime) ? rawMime : 'image/png';
    const lang = body.lang === 'ar' ? 'ar' : 'en';

    if (!prompt && !imageBase64) {
      res.status(400).json({
        error:
          lang === 'ar'
            ? 'اكتب وصف القطعة أو ارفع صورة لها لتحويلها إلى نموذج ثلاثي الأبعاد.'
            : 'Provide a text description or upload an image of the mechanical part.',
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          lang === 'ar'
            ? 'مفتاح Gemini API غير مفعّل على الخادم لتصميم القطع بالذكاء الاصطناعي.'
            : 'GEMINI_API_KEY is not configured on the server for AI MCAD part generation.',
      });
      return;
    }

    const systemInstruction = `You are a Principal SOLIDWORKS Mechanical CAD Engineer.
Reconstruct the requested mechanical part (from text prompt and/or uploaded reference photo) as a clean, multi-part parametric 3D primitive assembly ready for Three.js CAD rendering & physics simulation.
Rules:
- Keep overall bounding size around 0.5 to 1.8 studio units (center near x=0, z=0, resting cleanly above y=0).
- Use 3 to 12 crisp mechanical primitives combining shapes: "box", "cylinder", "tube", "sphere", "plate", "ring", "gear".
- For "plate": size=[width, thickness, depth]. For "cylinder": size=[diameter, height, diameter]. For "tube"/"ring": size=[outerDiameter, height, innerDiameter]. For "gear": size=[outerDiameter, thickness, toothCount]. For "box": size=[width, height, depth].
- Match real industrial CAD colors (gunmetal #4f555e, brushed steel #a6adb8, anodized black #252a31, brass #c8a24a, etc.) and realistic metalness/roughness.
- Estimate realistic massKg (0.05 to 8.0) and pick material from ["gunmetal","machined_steel","anodized_black","anodized_silver","brass","carbon_fiber","petg_orange","petg_emerald"].
- Provide name and concise 1-sentence summary in ${lang === 'ar' ? 'Arabic' : 'English'}.`;

    const inputBlocks: Array<{ type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }> = [];
    if (imageBase64) {
      const cleaned = imageBase64.replace(/^data:[^;]+;base64,/, '');
      inputBlocks.push({
        type: 'image',
        mime_type: imageMimeType,
        data: cleaned,
      });
    }
    inputBlocks.push({
      type: 'text',
      text: prompt
        ? `Design this mechanical CAD part as parametric 3D primitives: "${prompt}".${imageBase64 ? ' Use the uploaded image as the exact structural reference.' : ''}`
        : 'Analyze the uploaded mechanical part image carefully and reconstruct its 3D silhouette, flanges, holes, cylinders, ribs, gears, and material as parametric 3D primitives.',
    });

    const responseFormat = {
      type: 'text' as const,
      mime_type: 'application/json' as const,
      schema: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          summary: { type: 'string' },
          massKg: { type: 'number' },
          material: {
            type: 'string',
            enum: [
              'gunmetal',
              'machined_steel',
              'anodized_black',
              'anodized_silver',
              'brass',
              'carbon_fiber',
              'petg_orange',
              'petg_emerald',
            ],
          },
          color: { type: 'string' },
          primitives: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                shape: {
                  type: 'string',
                  enum: ['box', 'cylinder', 'tube', 'sphere', 'plate', 'ring', 'gear'],
                },
                pos: { type: 'array', items: { type: 'number' } },
                rotDeg: { type: 'array', items: { type: 'number' } },
                size: { type: 'array', items: { type: 'number' } },
                color: { type: 'string' },
                metalness: { type: 'number' },
                roughness: { type: 'number' },
              },
              required: ['shape', 'pos', 'rotDeg', 'size', 'color', 'metalness', 'roughness'],
            },
          },
        },
        required: ['name', 'summary', 'massKg', 'material', 'color', 'primitives'],
      },
    };

    let lastErr: unknown = null;
    for (const modelName of ARENA_WORLD_MODELS) {
      try {
        const interaction = await ai.interactions.create({
          model: modelName,
          store: false,
          system_instruction: systemInstruction,
          input: imageBase64 ? inputBlocks : inputBlocks[0].type === 'text' ? inputBlocks[0].text : inputBlocks,
          response_format: responseFormat,
        });

        const rawText = interaction.output_text?.trim();
        if (!rawText) {
          lastErr = new Error('Empty CAD part JSON returned by Gemini.');
          continue;
        }
        const parsed = JSON.parse(rawText);
        const normHex = (val: unknown, fallback = '#565c66'): string => {
          if (typeof val !== 'string') return fallback;
          const clean = val.trim().replace(/^#/, '');
          return /^[0-9a-fA-F]{6}$/.test(clean) || /^[0-9a-fA-F]{3}$/.test(clean) ? `#${clean}` : fallback;
        };
        if (parsed && typeof parsed === 'object') {
          parsed.color = normHex(parsed.color);
          if (Array.isArray(parsed.primitives)) {
            parsed.primitives = parsed.primitives.map((pr: Record<string, unknown>) => ({
              ...pr,
              color: normHex(pr.color, parsed.color),
            }));
          }
        }
        res.json(parsed);
        return;
      } catch (err: unknown) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        const isRetryable =
          /429|503|rate limit|quota|resource_exhausted|high demand|overloaded|unavailable/i.test(msg);
        console.warn(`[/api/ai-mcad-part] model ${modelName} failed (${isRetryable ? 'retrying next' : 'stopping'}):`, msg);
        if (!isRetryable) break;
      }
    }

    const msg = lastErr instanceof Error ? lastErr.message : 'AI CAD part generation failed.';
    const isRateLimited = /429|rate limit|quota|resource_exhausted/i.test(msg);
    res.status(isRateLimited ? 429 : 502).json({
      error: isRateLimited
        ? lang === 'ar'
          ? 'تم تجاوز حد الطلبات اليومي للباقة المجانية مؤقتاً. يرجى المحاولة لاحقاً.'
          : 'Free-tier AI rate limit temporarily reached. Please try again later.'
        : msg,
    });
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
3. Keep "reply" concise (2-4 helpful engineering sentences).`,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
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

  registerHardwareBuilderRoutes(app);

  const httpServer = http.createServer(app);
  const hmrEnabled = process.env.ENABLE_HMR === 'true' && process.env.DISABLE_HMR !== 'true';
  if (!hmrEnabled) {
    process.env.DISABLE_HMR = 'true';
  }

  const escapeHtmlAttr = (value: string): string =>
    value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const resolveRequestOrigin = (req: express.Request): string => {
    const envUrl = process.env.APP_URL?.trim();
    if (envUrl && /^https?:\/\//i.test(envUrl)) {
      return envUrl.replace(/\/+$/, '');
    }
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const proto = rawProto === 'https' ? 'https' : 'http';
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`).split(',')[0].trim();
    const safeHost = /^[a-zA-Z0-9.:-]+$/.test(rawHost) ? rawHost : `localhost:${PORT}`;
    return `${proto}://${safeHost}`;
  };

  const renderSeoHtml = (html: string, req: express.Request): string => {
    const origin = resolveRequestOrigin(req);
    const pageParam = typeof req.query.page === 'string' ? req.query.page : 'home';
    const guideParam = typeof req.query.guide === 'string' ? req.query.guide : null;
    const langParam = req.query.lang === 'en' ? 'en' : 'ar';
    const seo = resolvePageSeo(pageParam, guideParam, langParam);
    const fullUrl = `${origin}${seo.canonicalPath}`;
    const fullImg = `${origin}${SEO_DEFAULT_IMAGE}`;
    const jsonLd = JSON.stringify(buildJsonLd(pageParam, guideParam, langParam, origin)).replace(/</g, '\\u003c');

    let out = html
      .replace(/<html[^>]*>/i, `<html lang="${langParam}" dir="${langParam === 'ar' ? 'rtl' : 'ltr'}" class="dark">`)
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(seo.title)}</title>`)
      .replace(
        /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="description" content="${escapeHtmlAttr(seo.description)}" />`
      )
      .replace(
        /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="keywords" content="${escapeHtmlAttr(seo.keywords)}" />`
      )
      .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${escapeHtmlAttr(seo.title)}" />`)
      .replace(
        /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta property="og:description" content="${escapeHtmlAttr(seo.description)}" />`
      )
      .replace(/<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${escapeHtmlAttr(fullImg)}" />`)
      .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${escapeHtmlAttr(seo.title)}" />`)
      .replace(
        /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
        `<meta name="twitter:description" content="${escapeHtmlAttr(seo.description)}" />`
      )
      .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${escapeHtmlAttr(fullImg)}" />`)
      .replace(
        /<script\s+id="maro-jsonld"\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
        `<script id="maro-jsonld" type="application/ld+json">${jsonLd}</script>`
      );

    if (/<link\s+rel="canonical"/i.test(out)) {
      out = out.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${escapeHtmlAttr(fullUrl)}" />`);
    } else {
      out = out.replace(/<\/head>/i, `    <link rel="canonical" href="${escapeHtmlAttr(fullUrl)}" />\n  </head>`);
    }
    if (/<meta\s+property="og:url"/i.test(out)) {
      out = out.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${escapeHtmlAttr(fullUrl)}" />`);
    } else {
      out = out.replace(/<\/head>/i, `    <meta property="og:url" content="${escapeHtmlAttr(fullUrl)}" />\n  </head>`);
    }
    return out;
  };

  app.get('/robots.txt', (req, res) => {
    const origin = resolveRequestOrigin(req);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(`User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /ws/\n\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = resolveRequestOrigin(req);
    const today = new Date().toISOString().slice(0, 10);
    const pageEntries = (Object.keys(PAGE_SEO_MAP) as SeoPageId[]).map((pageId) => {
      const entry = PAGE_SEO_MAP[pageId];
      const loc = pageId === 'home' ? `${origin}/` : `${origin}/?page=${encodeURIComponent(pageId)}`;
      return `  <url>\n    <loc>${escapeHtmlAttr(loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`;
    });
    const guideEntries = GUIDE_SEO_LIST.map((g) => {
      const loc = `${origin}/?page=guides&guide=${encodeURIComponent(g.slug)}`;
      return `  <url>\n    <loc>${escapeHtmlAttr(loc)}</loc>\n    <lastmod>${g.lastmod}</lastmod>\n    <changefreq>monthly</changefreq>\n    <priority>0.85</priority>\n  </url>`;
    });
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
      ...pageEntries,
      ...guideEntries,
    ].join('\n')}\n</urlset>\n`;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  });

  if (!IS_PROD) {
    // Silent kill-switch for any stale dev service worker (no navigate/reload loops)
    app.get(['/sw.js', '/dev-sw.js', '/registerSW.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`
        if (typeof self !== 'undefined' && 'registration' in self) {
          self.addEventListener('install', function () { self.skipWaiting(); });
          self.addEventListener('activate', function (e) {
            e.waitUntil(
              Promise.all([
                self.caches ? self.caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return self.caches.delete(k); })); }) : Promise.resolve(),
                self.registration.unregister()
              ])
            );
          });
        }
      `);
    });

    // Prefer serving the compiled bundle in dev preview so the browser fetches
    // ~5 bundled files instead of 130+ unbundled modules (prevents proxy "Rate exceeded.")
    const distDir = path.resolve(__dirname, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    const sendSpaIndexSafely = (req: express.Request, res: express.Response, allowWait: boolean) => {
      const trySend = (retriesLeft: number) => {
        if (!fs.existsSync(distIndex)) {
          if (allowWait && retriesLeft > 0) {
            setTimeout(() => trySend(retriesLeft - 1), 150);
            return;
          }
          res
            .status(503)
            .setHeader('Retry-After', '2')
            .type('html')
            .send(
              '<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="2"><title>Rebuilding…</title></head><body style="margin:0;background:#0b0f12;color:#e2e8f0;font-family:sans-serif;display:grid;place-items:center;min-height:100vh"><div>Updating app build…</div></body></html>'
            );
          return;
        }
        try {
          const rawHtml = fs.readFileSync(distIndex, 'utf8');
          res.setHeader('Cache-Control', 'no-cache');
          res.type('html').send(renderSeoHtml(rawHtml, req));
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code === 'ENOENT' && allowWait && retriesLeft > 0 && !res.headersSent) {
            setTimeout(() => trySend(retriesLeft - 1), 150);
            return;
          }
          if (!res.headersSent) {
            res.status(503).setHeader('Retry-After', '2').end('Rebuilding bundle, please retry.');
          }
        }
      };
      trySend(allowWait ? 20 : 0);
    };

    if (fs.existsSync(distIndex)) {
      app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }));
      app.use(
        express.static(distDir, {
          index: false,
          maxAge: '5m',
          setHeaders: (res, filePath) => {
            if (/\.(html|webmanifest)$/i.test(filePath) || /(sw|registerSW)\.js$/i.test(filePath)) {
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            }
          },
        })
      );
      app.use((req, res, next) => {
        if (req.path.startsWith('/api/') || req.path.startsWith('/ws/')) {
          next();
          return;
        }
        sendSpaIndexSafely(req, res, true);
      });
    } else {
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
    }
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const distIndex = path.join(distDir, 'index.html');
    app.use('/assets', express.static(path.join(distDir, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (/\.(html|webmanifest)$/i.test(filePath) || /(sw|registerSW)\.js$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        },
      })
    );
    app.use((req, res) => {
      if (!fs.existsSync(distIndex)) {
        res.status(503).setHeader('Retry-After', '2').send('Build output not found. Run npm run build first.');
        return;
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      try {
        const rawHtml = fs.readFileSync(distIndex, 'utf8');
        res.type('html').send(renderSeoHtml(rawHtml, req));
      } catch {
        if (!res.headersSent) {
          res.status(503).setHeader('Retry-After', '2').send('Build output updating. Please retry.');
        }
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
