import { COMPONENT_CATALOG } from '../data/components';
import { BreadboardComponent, ICInternalMemory, McuRuleBlock, SerialLogEntry } from '../types/circuit';

export const DEFAULT_ARDUINO_SKETCH = `// Built-in Arduino Sketch (setup + loop)
void setup() {
  pinMode(13, OUTPUT);
  Serial.println("ProtoLab MCU Ready");
}

void loop() {
  digitalWrite(13, HIGH);
  Serial.println("1.00");
  delay(500);
  digitalWrite(13, LOW);
  Serial.println("0.00");
  delay(500);
}`;

export const DEFAULT_MICROPYTHON_SKETCH = `# MicroPython (ESP32 / RP2040 Pico)
from machine import Pin
import time

led = Pin(2, Pin.OUT)
print("MicroPython Boot OK")

while True:
  led.value(1)
  print("3.30")
  time.sleep(0.5)
  led.value(0)
  print("0.00")
  time.sleep(0.5)`;

export const DEFAULT_MCU_BLOCKS: McuRuleBlock[] = [
  {
    id: 'blk_1',
    trigger: 'blink',
    targetPin: 'D13',
    periodMs: 1000,
    serialMessage: 'Blink D13',
  },
];

export interface SketchDiagnostic {
  line: number;
  severity: 'error' | 'warning' | 'info';
  message: string;
  messageAr: string;
}

export interface SketchValidationResult {
  ok: boolean;
  isPython: boolean;
  diagnostics: SketchDiagnostic[];
  configuredPins: Array<{ pin: string; mode: 'OUTPUT' | 'INPUT' | 'PWM' }>;
  serialBaud: number | null;
  flashBytes: number;
  maxFlashBytes: number;
  ramBytes: number;
  maxRamBytes: number;
}

interface ParsedAction {
  kind: 'pinMode' | 'digitalWrite' | 'analogWrite' | 'delay' | 'serialPrint';
  pin?: string;
  val?: number;
  ms?: number;
  text?: string;
}

function normalizePinName(raw: string, vars?: Map<string, string>, is3V3 = false): string {
  const cleaned = raw.trim().replace(/['"]/g, '');
  const resolved = vars?.get(cleaned) ?? cleaned;
  const s = resolved.trim().toUpperCase();
  if (s === 'LED_BUILTIN') return is3V3 ? 'D2' : 'D13';
  if (/^\d+$/.test(s)) return `D${s}`;
  return s;
}

function parseMicroPython(code: string): { setup: ParsedAction[]; loop: ParsedAction[] } {
  const setup: ParsedAction[] = [];
  const loop: ParsedAction[] = [];
  const varToPin = new Map<string, string>();
  let inWhile = false;

  const lines = code.split(/\n+/);
  for (const raw of lines) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;

    if (/^while\s+True\s*:/.test(line)) {
      inWhile = true;
      continue;
    }

    const pinAssign = /^([a-zA-Z_]\w*)\s*=\s*(?:machine\.)?Pin\(\s*([^,]+)\s*,\s*(?:machine\.)?Pin\.(OUT|IN)\s*\)/.exec(line);
    if (pinAssign) {
      const pinName = normalizePinName(pinAssign[2]);
      varToPin.set(pinAssign[1], pinName);
      setup.push({ kind: 'pinMode', pin: pinName, val: pinAssign[3] === 'OUT' ? 1 : 0 });
      continue;
    }

    const target = inWhile ? loop : setup;

    const valCall = /^([a-zA-Z_]\w*)\.(value|on|off)\s*\(\s*([^)]*)\s*\)/.exec(line);
    if (valCall && varToPin.has(valCall[1])) {
      const pName = varToPin.get(valCall[1])!;
      let v = 0;
      if (valCall[2] === 'on') v = 1;
      else if (valCall[2] === 'off') v = 0;
      else {
        const arg = valCall[3].trim().toUpperCase();
        v = arg === '1' || arg === 'TRUE' ? 1 : 0;
      }
      target.push({ kind: 'digitalWrite', pin: pName, val: v });
      continue;
    }

    const sleepCall = /^(?:time|utime)\.(sleep|sleep_ms)\s*\(\s*([0-9.]+)\s*\)/.exec(line);
    if (sleepCall) {
      const rawVal = Number(sleepCall[2]) || 0.2;
      const ms = sleepCall[1] === 'sleep_ms' ? Math.max(25, rawVal) : Math.max(25, rawVal * 1000);
      target.push({ kind: 'delay', ms });
      continue;
    }

    const printCall = /^print\s*\(\s*["']?([^"')]+)["']?\s*\)/.exec(line);
    if (printCall) {
      target.push({ kind: 'serialPrint', text: printCall[1] });
    }
  }

  return { setup, loop };
}

function collectCppConstants(code: string): Map<string, string> {
  const vars = new Map<string, string>();
  const lines = code.split(/\n+/);
  for (const raw of lines) {
    const line = raw.replace(/\/\/.*$/, '').trim();
    const defM = /^#define\s+([A-Za-z_]\w*)\s+([A-Za-z0-9_.'"]+)/.exec(line);
    if (defM) {
      vars.set(defM[1], defM[2]);
      continue;
    }
    const varM = /^(?:const\s+)?(?:int|byte|uint8_t|uint16_t|unsigned\s+int|long)\s+([A-Za-z_]\w*)\s*=\s*([A-Za-z0-9_.'"]+)\s*;/.exec(
      line
    );
    if (varM) {
      vars.set(varM[1], varM[2]);
    }
  }
  return vars;
}

function resolveNumericExpr(raw: string, vars: Map<string, string>): number {
  const cleaned = raw.trim();
  const mapped = vars.get(cleaned) ?? cleaned;
  const n = Number(mapped);
  return Number.isFinite(n) ? n : 0;
}

function parseSketch(code: string, is3V3 = false): { setup: ParsedAction[]; loop: ParsedAction[] } {
  // Auto-detect MicroPython syntax
  if (/(?:^|\n)\s*(?:from\s+machine\s+import|import\s+machine|while\s+True\s*:|def\s+)/m.test(code)) {
    return parseMicroPython(code);
  }

  const vars = collectCppConstants(code);
  const setup: ParsedAction[] = [];
  const loop: ParsedAction[] = [];

  const extractBody = (fnName: string): string => {
    const fnMatch = new RegExp(`\\b${fnName}\\s*\\([^)]*\\)`).exec(code);
    if (!fnMatch) return '';
    const braceStart = code.indexOf('{', fnMatch.index);
    if (braceStart < 0) return '';
    let depth = 0;
    for (let i = braceStart; i < code.length; i++) {
      if (code[i] === '{') depth++;
      else if (code[i] === '}') {
        depth--;
        if (depth === 0) return code.slice(braceStart + 1, i);
      }
    }
    return code.slice(braceStart + 1);
  };

  const parseBlock = (body: string): ParsedAction[] => {
    const actions: ParsedAction[] = [];
    const lines = body.split(/[;\n]+/);
    for (const raw of lines) {
      const line = raw.replace(/\/\/.*$/, '').trim();
      if (!line) continue;

      const pm = /^pinMode\s*\(\s*([^,]+)\s*,\s*([^)]+)\)/.exec(line);
      if (pm) {
        actions.push({
          kind: 'pinMode',
          pin: normalizePinName(pm[1], vars, is3V3),
          val: pm[2].toUpperCase().includes('OUT') ? 1 : 0,
        });
        continue;
      }
      const dw = /^digitalWrite\s*\(\s*([^,]+)\s*,\s*([^)]+)\)/.exec(line);
      if (dw) {
        const vStr = (vars.get(dw[2].trim()) ?? dw[2]).trim().toUpperCase();
        const val = vStr === 'HIGH' || vStr === '1' || vStr === 'TRUE' ? 1 : 0;
        actions.push({ kind: 'digitalWrite', pin: normalizePinName(dw[1], vars, is3V3), val });
        continue;
      }
      const aw = /^analogWrite\s*\(\s*([^,]+)\s*,\s*([^)]+)\)/.exec(line);
      if (aw) {
        const val = Math.max(0, Math.min(255, resolveNumericExpr(aw[2], vars)));
        actions.push({ kind: 'analogWrite', pin: normalizePinName(aw[1], vars, is3V3), val });
        continue;
      }
      const tn = /^tone\s*\(\s*([^,]+)\s*,\s*([^,)]+)/.exec(line);
      if (tn) {
        const freq = resolveNumericExpr(tn[2], vars);
        actions.push({
          kind: 'analogWrite',
          pin: normalizePinName(tn[1], vars, is3V3),
          val: freq > 0 ? 128 : 0,
        });
        continue;
      }
      const ntn = /^noTone\s*\(\s*([^)]+)\)/.exec(line);
      if (ntn) {
        actions.push({ kind: 'digitalWrite', pin: normalizePinName(ntn[1], vars, is3V3), val: 0 });
        continue;
      }
      const dl = /^delay\s*\(\s*([^)]+)\s*\)/.exec(line);
      if (dl) {
        actions.push({ kind: 'delay', ms: Math.max(25, resolveNumericExpr(dl[1], vars) || 100) });
        continue;
      }
      const sp = /^Serial\.(?:println|print)\s*\(\s*["']?([^"')]+)["']?\s*\)/.exec(line);
      if (sp) {
        actions.push({ kind: 'serialPrint', text: sp[1] });
      }
    }
    return actions;
  };

  const setupBody = extractBody('setup');
  const loopBody = extractBody('loop');
  if (!setupBody && !loopBody) {
    return { setup: [], loop: parseBlock(code) };
  }
  return { setup: parseBlock(setupBody), loop: parseBlock(loopBody) };
}

export function validateArduinoSketch(
  code: string,
  compType: BreadboardComponent['type'] = 'ARDUINO_UNO'
): SketchValidationResult {
  const is3V3 =
    compType === 'ESP32' || compType === 'ESP8266' || compType === 'RPI_PICO' || compType === 'RPI_GPIO';
  const maxFlashBytes =
    compType === 'ARDUINO_MEGA'
      ? 253952
      : compType === 'ESP32'
      ? 1310720
      : compType === 'RPI_PICO'
      ? 2097152
      : compType === 'IC_ATTINY85'
      ? 8192
      : 32256;
  const maxRamBytes =
    compType === 'ARDUINO_MEGA'
      ? 8192
      : compType === 'ESP32'
      ? 327680
      : compType === 'RPI_PICO'
      ? 264000
      : compType === 'IC_ATTINY85'
      ? 512
      : 2048;

  const isPython = /(?:^|\n)\s*(?:from\s+machine\s+import|import\s+machine|while\s+True\s*:|def\s+)/m.test(code);
  const diagnostics: SketchDiagnostic[] = [];
  const lines = code.split('\n');
  const cat = COMPONENT_CATALOG[compType];
  const validPins = new Set(
    cat.pins
      .filter((p) => p.role === 'IO' || p.role === 'OUT' || p.role === 'IN')
      .map((p) => p.name.toUpperCase().replace('~', ''))
  );

  const pinModes = new Map<string, 'OUTPUT' | 'INPUT' | 'PWM'>();
  const vars = collectCppConstants(code);
  let serialBaud: number | null = null;
  let usesSerialPrint = false;

  if (!isPython) {
    let braceBalance = 0;
    let inBlockComment = false;
    const braceStack: number[] = [];

    lines.forEach((rawLine, idx) => {
      const lineNum = idx + 1;
      let line = rawLine;

      if (inBlockComment) {
        const endIdx = line.indexOf('*/');
        if (endIdx >= 0) {
          line = line.slice(endIdx + 2);
          inBlockComment = false;
        } else {
          return;
        }
      }
      const startBlockIdx = line.indexOf('/*');
      if (startBlockIdx >= 0) {
        const endIdx = line.indexOf('*/', startBlockIdx + 2);
        if (endIdx >= 0) {
          line = line.slice(0, startBlockIdx) + line.slice(endIdx + 2);
        } else {
          line = line.slice(0, startBlockIdx);
          inBlockComment = true;
        }
      }

      const codeOnly = line.replace(/\/\/.*$/, '').trim();
      if (!codeOnly) return;

      // Track string quotes & parentheses per line
      let inStr = false;
      let strChar = '';
      let parenBal = 0;
      for (let i = 0; i < codeOnly.length; i++) {
        const ch = codeOnly[i];
        const prev = i > 0 ? codeOnly[i - 1] : '';
        if (inStr) {
          if (ch === strChar && prev !== '\\') inStr = false;
          continue;
        }
        if (ch === '"' || ch === "'") {
          inStr = true;
          strChar = ch;
        } else if (ch === '(') {
          parenBal++;
        } else if (ch === ')') {
          parenBal--;
          if (parenBal < 0) {
            diagnostics.push({
              line: lineNum,
              severity: 'error',
              message: "Unexpected closing ')'",
              messageAr: "قوس إغلاق ')' غير متوقع",
            });
            parenBal = 0;
          }
        } else if (ch === '{') {
          braceBalance++;
          braceStack.push(lineNum);
        } else if (ch === '}') {
          braceBalance--;
          braceStack.pop();
          if (braceBalance < 0) {
            diagnostics.push({
              line: lineNum,
              severity: 'error',
              message: "Unexpected closing '}'",
              messageAr: "قوس إغلاق '}' غير متوقع",
            });
            braceBalance = 0;
          }
        }
      }

      if (inStr) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          message: 'Unterminated string literal',
          messageAr: 'نص غير مغلق بعلامة اقتباس',
        });
      }
      if (parenBal > 0) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          message: "Missing closing ')'",
          messageAr: "ينقص قوس إغلاق ')'",
        });
      }

      // Check missing semicolon on single-line C++ statements
      const skipSemicolon =
        codeOnly.startsWith('#') ||
        codeOnly.endsWith('{') ||
        codeOnly.endsWith('}') ||
        codeOnly.endsWith(';') ||
        codeOnly.endsWith(':') ||
        /^(?:if|else\s+if|else|for|while|switch)\b/.test(codeOnly) ||
        /^(?:void|int|float|double|bool|char|String|long|unsigned)\s+[A-Za-z_]\w*\s*\([^)]*\)\s*$/.test(
          codeOnly
        );
      if (!skipSemicolon && /[A-Za-z0-9_)"']$/.test(codeOnly)) {
        diagnostics.push({
          line: lineNum,
          severity: 'error',
          message: "Expected ';' at end of statement",
          messageAr: "ينقص ';' في نهاية السطر البرمجي",
        });
      }

      const sb = /\bSerial\.begin\s*\(\s*(\d+)\s*\)/.exec(codeOnly);
      if (sb) serialBaud = Number(sb[1]) || 9600;
      if (/\bSerial\.(?:print|println)\s*\(/.test(codeOnly)) usesSerialPrint = true;

      const pm = /\bpinMode\s*\(\s*([^,]+)\s*,\s*([^)]+)\)/.exec(codeOnly);
      if (pm) {
        const pin = normalizePinName(pm[1], vars, is3V3);
        const mode = pm[2].toUpperCase().includes('OUT') ? 'OUTPUT' : 'INPUT';
        pinModes.set(pin, mode);
        if (!validPins.has(pin) && !pin.startsWith('GPIO')) {
          diagnostics.push({
            line: lineNum,
            severity: 'warning',
            message: `Pin '${pin}' is not present on ${cat.shortName}`,
            messageAr: `المنفذ '${pin}' غير موجود على لوحة ${cat.shortName}`,
          });
        }
      }

      const dw = /\bdigitalWrite\s*\(\s*([^,]+)\s*,\s*([^)]+)\)/.exec(codeOnly);
      if (dw) {
        const pin = normalizePinName(dw[1], vars, is3V3);
        if (!pinModes.has(pin)) {
          pinModes.set(pin, 'OUTPUT');
          diagnostics.push({
            line: lineNum,
            severity: 'warning',
            message: `digitalWrite(${pin}) called without pinMode(${pin}, OUTPUT) in setup()`,
            messageAr: `تم استخدام digitalWrite(${pin}) بدون تعريف pinMode(${pin}, OUTPUT)`,
          });
        }
      }

      const aw = /\banalogWrite\s*\(\s*([^,]+)\s*,/.exec(codeOnly);
      if (aw) {
        const pin = normalizePinName(aw[1], vars, is3V3);
        pinModes.set(pin, 'PWM');
      }
    });

    if (braceBalance > 0 && braceStack.length > 0) {
      diagnostics.push({
        line: braceStack[braceStack.length - 1],
        severity: 'error',
        message: "Unclosed '{' block — missing '}'",
        messageAr: "يوجد قوس '{' مفتوح بدون '}'",
      });
    }

    if (!/\bvoid\s+setup\s*\(/.test(code)) {
      diagnostics.push({
        line: 1,
        severity: 'warning',
        message: 'Missing void setup() entry function',
        messageAr: 'الدالة الأساسية void setup() غير موجودة',
      });
    }
    if (!/\bvoid\s+loop\s*\(/.test(code)) {
      diagnostics.push({
        line: 1,
        severity: 'warning',
        message: 'Missing void loop() entry function',
        messageAr: 'الدالة الرئيسية void loop() غير موجودة',
      });
    }
    if (usesSerialPrint && serialBaud === null) {
      diagnostics.push({
        line: 1,
        severity: 'info',
        message: 'Tip: add Serial.begin(115200); in setup() for real hardware UART',
        messageAr: 'نصيحة: أضف Serial.begin(115200); داخل setup() للعمل على اللوحة الحقيقية',
      });
    }
  } else {
    // Basic MicroPython checks
    lines.forEach((rawLine, idx) => {
      const codeOnly = rawLine.replace(/#.*$/, '').trim();
      if (!codeOnly) return;
      const pm = /^([a-zA-Z_]\w*)\s*=\s*(?:machine\.)?Pin\(\s*([^,]+)\s*,\s*(?:machine\.)?Pin\.(OUT|IN)\s*\)/.exec(
        codeOnly
      );
      if (pm) {
        pinModes.set(normalizePinName(pm[2], undefined, true), pm[3] === 'OUT' ? 'OUTPUT' : 'INPUT');
      }
    });
  }

  const hasError = diagnostics.some((d) => d.severity === 'error');
  const parsed = parseSketch(code, is3V3);
  const instrCount = parsed.setup.length + parsed.loop.length;
  const flashBytes = Math.min(maxFlashBytes, (isPython ? 1800 : 940) + instrCount * 42 + code.length * 2);
  const ramBytes = Math.min(maxRamBytes, (isPython ? 4200 : 184) + pinModes.size * 6 + vars.size * 4);

  return {
    ok: !hasError,
    isPython,
    diagnostics,
    configuredPins: Array.from(pinModes.entries()).map(([pin, mode]) => ({ pin, mode })),
    serialBaud,
    flashBytes,
    maxFlashBytes,
    ramBytes,
    maxRamBytes,
  };
}

export function formatArduinoCode(code: string): string {
  if (/(?:^|\n)\s*(?:from\s+machine\s+import|import\s+machine|while\s+True\s*:|def\s+)/m.test(code)) {
    return code
      .split('\n')
      .map((l) => l.replace(/\t/g, '  ').replace(/\s+$/, ''))
      .join('\n')
      .trimEnd();
  }

  let indent = 0;
  const out: string[] = [];
  for (const rawLine of code.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      continue;
    }
    const cleanNoComment = trimmed.replace(/\/\/.*$/, '').trim();
    if (cleanNoComment.startsWith('}')) {
      indent = Math.max(0, indent - 1);
    }
    out.push(`${'  '.repeat(indent)}${trimmed}`);
    const opens = (cleanNoComment.match(/\{/g) ?? []).length;
    const closes = (cleanNoComment.match(/\}/g) ?? []).length;
    if (cleanNoComment.startsWith('}')) {
      indent = Math.max(0, indent + opens - Math.max(0, closes - 1));
    } else {
      indent = Math.max(0, indent + opens - closes);
    }
  }
  return out.join('\n').trimEnd();
}

export function evaluateMcuComponent(params: {
  comp: BreadboardComponent;
  mem: ICInternalMemory;
  dtMs: number;
  advanceClocks: boolean;
  simTimeMs: number;
  readPinVoltage: (pinIdx: number) => number | null;
  drivePin: (pinIdx: number, voltage: number, strong?: boolean) => void;
  pushSerialLog: (entry: SerialLogEntry) => void;
}): { overVoltagePins: string[] } {
  const { comp, mem, dtMs, advanceClocks, simTimeMs, readPinVoltage, drivePin, pushSerialLog } = params;
  const cat = COMPONENT_CATALOG[comp.type];
  const is3V3 = comp.type === 'ESP32' || comp.type === 'ESP8266' || comp.type === 'RPI_PICO' || comp.type === 'RPI_GPIO';
  const logicV = is3V3 ? 3.3 : 5.0;

  cat.pins.forEach((pin, idx) => {
    if (pin.name === '5V' || pin.name === 'VBUS') drivePin(idx, 5.0, true);
    else if (pin.name === '3.3V' || pin.name === '3V3') drivePin(idx, 3.3, true);
    else if (pin.name === 'GND') drivePin(idx, 0.0, true);
  });

  const overVoltagePins: string[] = [];
  if (is3V3) {
    cat.pins.forEach((pin, idx) => {
      if (pin.role === 'IO' || pin.role === 'IN') {
        const v = readPinVoltage(idx);
        if (v !== null && v > 3.8) {
          overVoltagePins.push(pin.name);
        }
      }
    });
  }

  if (comp.props.mcuRunning === false) {
    return { overVoltagePins };
  }

  if (!mem.mcuPinsOut) mem.mcuPinsOut = {};
  const prevT = mem.mcuTimeMs ?? 0;
  if (advanceClocks) {
    mem.mcuTimeMs = prevT + dtMs;
  }
  const t = mem.mcuTimeMs ?? 0;

  const findPinIdx = (target: string): number => {
    const norm = target.toUpperCase().replace('~', '');
    return cat.pins.findIndex((p) => {
      const pn = p.name.toUpperCase().replace('~', '');
      return (
        pn === norm ||
        pn.startsWith(`${norm}_`) ||
        (norm.startsWith('D') && pn === `GPIO${norm.slice(1)}`) ||
        (norm.startsWith('D') && pn === `GP${norm.slice(1)}`)
      );
    });
  };

  if ((comp.props.mcuMode ?? 'code') === 'blocks') {
    const blocks = comp.props.mcuBlocks ?? DEFAULT_MCU_BLOCKS;
    for (const blk of blocks) {
      const targetIdx = findPinIdx(blk.targetPin);
      if (targetIdx < 0) continue;

      if (blk.trigger === 'always') {
        mem.mcuPinsOut[blk.targetPin] = { mode: 'OUT', val: 1, pwm: 255 };
      } else if (blk.trigger === 'blink') {
        const period = Math.max(100, blk.periodMs ?? 1000);
        const on = (t % period) < period / 2;
        mem.mcuPinsOut[blk.targetPin] = { mode: 'OUT', val: on ? 1 : 0, pwm: on ? 255 : 0 };
      } else if (blk.trigger === 'pwm_sweep') {
        const phase = (t % 2000) / 2000;
        const tri = phase < 0.5 ? phase * 2 : (1 - phase) * 2;
        mem.mcuPinsOut[blk.targetPin] = { mode: 'OUT', val: tri > 0.5 ? 1 : 0, pwm: Math.round(tri * 255) };
      } else if ((blk.trigger === 'if_high' || blk.trigger === 'if_low') && blk.inputPin) {
        const inIdx = findPinIdx(blk.inputPin);
        const inV = inIdx >= 0 ? readPinVoltage(inIdx) : null;
        const isHigh = inV !== null && inV >= 1.8;
        const cond = blk.trigger === 'if_high' ? isHigh : !isHigh;
        mem.mcuPinsOut[blk.targetPin] = { mode: 'OUT', val: cond ? 1 : 0, pwm: cond ? 255 : 0 };
      }
    }
  } else {
    const fallbackCode = is3V3 ? DEFAULT_MICROPYTHON_SKETCH : DEFAULT_ARDUINO_SKETCH;
    const parsed = parseSketch(comp.props.mcuCode ?? fallbackCode, is3V3);

    if (prevT === 0 && advanceClocks) {
      for (const act of parsed.setup) {
        if (act.kind === 'pinMode' && act.pin) {
          mem.mcuPinsOut[act.pin] = { mode: act.val ? 'OUT' : 'IN', val: 0, pwm: 0 };
        } else if (act.kind === 'serialPrint' && act.text) {
          pushSerialLog({ t: simTimeMs, boardName: cat.shortName, message: act.text });
        }
      }
    }

    let totalLoopMs = 0;
    const timeline: Array<{ atMs: number; action: ParsedAction }> = [];
    for (const act of parsed.loop) {
      if (act.kind === 'delay') {
        totalLoopMs += act.ms ?? 100;
      } else {
        timeline.push({ atMs: totalLoopMs, action: act });
      }
    }

    if (totalLoopMs <= 0) totalLoopMs = 1000;
    const loopPos = t % totalLoopMs;
    const prevLoopPos = prevT % totalLoopMs;

    for (const item of timeline) {
      const act = item.action;
      if (item.atMs <= loopPos) {
        if (act.kind === 'digitalWrite' && act.pin) {
          mem.mcuPinsOut[act.pin] = { mode: 'OUT', val: act.val ?? 0, pwm: act.val ? 255 : 0 };
        } else if (act.kind === 'analogWrite' && act.pin) {
          const pwm = act.val ?? 128;
          mem.mcuPinsOut[act.pin] = { mode: 'OUT', val: pwm >= 128 ? 1 : 0, pwm };
        }
      }
      const crossed =
        advanceClocks &&
        ((prevLoopPos <= item.atMs && loopPos > item.atMs) ||
          (prevLoopPos > loopPos && (item.atMs >= prevLoopPos || item.atMs <= loopPos)));
      if (crossed && act.kind === 'serialPrint' && act.text) {
        pushSerialLog({ t: simTimeMs, boardName: cat.shortName, message: act.text });
      }
    }
  }

  for (const [pinName, st] of Object.entries(mem.mcuPinsOut)) {
    if (st.mode !== 'OUT') continue;
    const idx = findPinIdx(pinName);
    if (idx >= 0) {
      const outV = st.pwm > 0 && st.pwm < 255 ? (st.pwm / 255) * logicV : st.val ? logicV : 0;
      drivePin(idx, outV, true);
    }
  }

  return { overVoltagePins };
}
