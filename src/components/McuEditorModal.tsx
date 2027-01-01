import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Cpu,
  LineChart,
  Play,
  Plus,
  Send,
  Terminal,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import {
  DEFAULT_ARDUINO_SKETCH,
  DEFAULT_MCU_BLOCKS,
  DEFAULT_MICROPYTHON_SKETCH,
  validateArduinoSketch,
} from '../engine/mcuEngine';
import { componentTypeToFlashTarget } from '../engine/firmwareFlasher';
import { BreadboardComponent, CircuitProject, McuRuleBlock, SerialLogEntry } from '../types/circuit';
import { StudioLang } from '../types/studio';
import { ArduinoCodeEditor, ArduinoCodeEditorHandle } from './ArduinoCodeEditor';
import { FirmwareFlasherPanel } from './FirmwareFlasherPanel';

interface McuEditorModalProps {
  open: boolean;
  comp: BreadboardComponent | null;
  project?: CircuitProject | null;
  serialLogs: SerialLogEntry[];
  lang?: StudioLang;
  onUpdateProps: (id: string, patch: Partial<BreadboardComponent['props']>) => void;
  onPushSerialLog?: (entry: SerialLogEntry) => void;
  onClearLogs: () => void;
  onClose: () => void;
}

const PRESET_SKETCHES = [
  {
    name: 'Blink (D13)',
    lang: 'cpp' as const,
    code: DEFAULT_ARDUINO_SKETCH,
  },
  {
    name: 'Traffic Light',
    lang: 'cpp' as const,
    code: `// 3-LED Traffic Light Sequence (D11 Green, D12 Yellow, D13 Red)
#define RED_LED 13
#define YEL_LED 12
#define GRN_LED 11

void setup() {
  Serial.begin(115200);
  pinMode(RED_LED, OUTPUT);
  pinMode(YEL_LED, OUTPUT);
  pinMode(GRN_LED, OUTPUT);
  Serial.println("Traffic Light Ready");
}

void loop() {
  digitalWrite(GRN_LED, HIGH);
  digitalWrite(YEL_LED, LOW);
  digitalWrite(RED_LED, LOW);
  Serial.println("1.0");
  delay(800);

  digitalWrite(GRN_LED, LOW);
  digitalWrite(YEL_LED, HIGH);
  Serial.println("2.0");
  delay(400);

  digitalWrite(YEL_LED, LOW);
  digitalWrite(RED_LED, HIGH);
  Serial.println("3.0");
  delay(800);
}`,
  },
  {
    name: 'PWM Ramp (D9)',
    lang: 'cpp' as const,
    code: `void setup() {
  Serial.begin(115200);
  pinMode(9, OUTPUT);
  Serial.println("PWM Ramp Start");
}

void loop() {
  analogWrite(9, 64);
  Serial.println("1.25");
  delay(350);
  analogWrite(9, 192);
  Serial.println("3.75");
  delay(350);
  analogWrite(9, 255);
  Serial.println("5.00");
  delay(350);
  analogWrite(9, 0);
  Serial.println("0.00");
  delay(350);
}`,
  },
  {
    name: 'Buzzer Tone (D8)',
    lang: 'cpp' as const,
    code: `const int BUZZER_PIN = 8;

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
}

void loop() {
  tone(BUZZER_PIN, 880);
  Serial.println("880");
  delay(300);
  noTone(BUZZER_PIN);
  Serial.println("0");
  delay(400);
}`,
  },
  {
    name: 'MicroPython LED',
    lang: 'py' as const,
    code: DEFAULT_MICROPYTHON_SKETCH,
  },
];

const CPP_SNIPPET_GROUPS = [
  {
    group: 'GPIO',
    items: [
      'pinMode(13, OUTPUT);',
      'pinMode(2, INPUT_PULLUP);',
      'digitalWrite(13, HIGH);',
      'digitalWrite(13, LOW);',
    ],
  },
  {
    group: 'PWM & Audio',
    items: ['analogWrite(9, 128);', 'tone(8, 1000);', 'noTone(8);'],
  },
  {
    group: 'Serial & Timing',
    items: ['Serial.begin(115200);', 'Serial.println("2.50");', 'delay(500);'],
  },
];

const PY_SNIPPETS = [
  'led = Pin(2, Pin.OUT)',
  'led.value(1)',
  'led.value(0)',
  'time.sleep(0.5)',
  'print("3.30")',
];

export const McuEditorModal: React.FC<McuEditorModalProps> = ({
  open,
  comp,
  project,
  serialLogs,
  lang = 'en',
  onUpdateProps,
  onPushSerialLog,
  onClearLogs,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<'code' | 'blocks' | 'serial' | 'plotter' | 'flash'>('code');
  const [serialInput, setSerialInput] = useState('');
  const [verifiedNonce, setVerifiedNonce] = useState(0);
  const editorRef = useRef<ArduinoCodeEditorHandle | null>(null);

  const numericSeries = useMemo(() => {
    const nums: number[] = [];
    for (const log of serialLogs.slice(-48)) {
      const m = /-?\d+(?:\.\d+)?/.exec(log.message);
      if (m) nums.push(Number(m[0]));
    }
    return nums;
  }, [serialLogs]);

  const is3V3 =
    comp?.type === 'ESP32' ||
    comp?.type === 'ESP8266' ||
    comp?.type === 'RPI_PICO' ||
    comp?.type === 'RPI_GPIO';
  const defaultCode = is3V3 ? DEFAULT_MICROPYTHON_SKETCH : DEFAULT_ARDUINO_SKETCH;
  const code = comp?.props.mcuCode ?? defaultCode;

  const validation = useMemo(
    () => validateArduinoSketch(code, comp?.type ?? 'ARDUINO_UNO'),
    [code, comp?.type]
  );

  const plotPath = useMemo(() => {
    if (numericSeries.length < 2) return '';
    const min = Math.min(0, ...numericSeries);
    const max = Math.max(5, ...numericSeries);
    const span = Math.max(0.1, max - min);
    return numericSeries
      .map((v, i) => {
        const x = (i / Math.max(1, numericSeries.length - 1)) * 360;
        const y = 138 - ((v - min) / span) * 124;
        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ');
  }, [numericSeries]);

  if (!open || !comp) return null;
  const cat = COMPONENT_CATALOG[comp.type];
  const mode = comp.props.mcuMode ?? 'code';
  const isPython = validation.isPython;
  const blocks = comp.props.mcuBlocks ?? DEFAULT_MCU_BLOCKS;
  const ioPins = cat.pins
    .filter((p) => p.role === 'IO' || p.role === 'OUT')
    .map((p) => p.name.replace('~', ''));

  const pinModeMap = new Map(validation.configuredPins.map((p) => [p.pin, p.mode]));

  const addBlock = () => {
    const next: McuRuleBlock = {
      id: `blk_${Date.now()}`,
      trigger: 'blink',
      targetPin: ioPins[0] ?? 'D13',
      periodMs: 1000,
    };
    onUpdateProps(comp.id, { mcuMode: 'blocks', mcuBlocks: [...blocks, next] });
  };

  const insertSnippet = (snippet: string) => {
    if (editorRef.current) {
      editorRef.current.insertSnippet(snippet);
      return;
    }
    onUpdateProps(comp.id, { mcuMode: 'code', mcuCode: `${code}\n${snippet}` });
  };

  const handleSendSerial = (e: React.FormEvent) => {
    e.preventDefault();
    const txt = serialInput.trim();
    if (!txt) return;
    onPushSerialLog?.({
      t: Date.now() % 100000,
      boardName: `${cat.shortName} RX`,
      message: `> ${txt}`,
    });
    setSerialInput('');
  };

  const errorCount = validation.diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = validation.diagnostics.filter((d) => d.severity === 'warning').length;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4">
      <div className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl studio-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden max-h-[92dvh] pb-safe flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] gap-2 studio-elevated">
          <div className="flex items-center gap-2.5 min-w-0">
            <Code2 className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-semibold truncate">
                {cat.name} · {isAr ? 'بيئة تطوير Arduino' : 'Arduino & Embedded IDE'}
              </h2>
              <div className="flex items-center gap-2 text-[11px] opacity-70 truncate tabular-nums">
                <span>
                  {mode === 'blocks' ? (isAr ? 'كتل برمجية' : 'Visual Blocks') : isPython ? 'MicroPython' : 'Arduino C++'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Flash {Math.round((validation.flashBytes / validation.maxFlashBytes) * 100)}% (
                  {validation.flashBytes.toLocaleString()} B)
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  RAM {Math.round((validation.ramBytes / validation.maxRamBytes) * 100)}%
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl opacity-75 hover:opacity-100 hover:bg-slate-500/15 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs & Run Toggle */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-2 studio-inset border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar shrink-0">
          <div className="flex gap-1.5 shrink-0">
            {([
              ['code', isPython ? 'MicroPython' : 'Arduino C++'],
              ['blocks', isAr ? 'الكتل المرئية' : 'Visual Blocks'],
              ['serial', `${isAr ? 'المنفذ التسلسلي' : 'Serial'} (${serialLogs.length})`],
              ['plotter', isAr ? 'الراسم البياني' : 'Plotter'],
              ['flash', isAr ? 'رفع USB' : 'Flash USB'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTab(id);
                  if (id === 'code' || id === 'blocks') onUpdateProps(comp.id, { mcuMode: id });
                }}
                className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  tab === id ? 'studio-accent-btn font-semibold' : 'studio-elevated opacity-85 hover:opacity-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onUpdateProps(comp.id, { mcuRunning: comp.props.mcuRunning === false })}
            className={`shrink-0 min-h-[34px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border ${
              comp.props.mcuRunning !== false
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                : 'studio-elevated border-[var(--border-subtle)] opacity-75'
            }`}
          >
            <Play className="w-3 h-3" />
            <span>{comp.props.mcuRunning !== false ? (isAr ? 'قيد التشغيل' : 'Running') : isAr ? 'متوقف' : 'Stopped'}</span>
          </button>
        </div>

        <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 space-y-3">
          {tab === 'code' && (
            <>
              {/* Sketch Presets */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] opacity-70">{isAr ? 'قوالب جاهزة:' : 'Templates:'}</span>
                  {PRESET_SKETCHES.map((pr) => (
                    <button
                      key={pr.name}
                      type="button"
                      onClick={() => onUpdateProps(comp.id, { mcuMode: 'code', mcuCode: pr.code })}
                      className="px-2.5 py-1 rounded-md studio-inset border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] text-[var(--accent-primary)] font-medium"
                    >
                      {pr.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Syntax-Highlighted Code Editor */}
              <ArduinoCodeEditor
                ref={editorRef}
                value={code}
                onChange={(next) => onUpdateProps(comp.id, { mcuMode: 'code', mcuCode: next })}
                diagnostics={validation.diagnostics}
                isPython={isPython}
                lang={lang}
                minHeightClass="h-64 sm:h-72"
                onVerify={() => setVerifiedNonce((n) => n + 1)}
              />

              {/* Verify / Compiler Diagnostics Panel */}
              <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-medium">
                    {validation.ok ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="text-emerald-600 dark:text-emerald-300">
                          {verifiedNonce > 0
                            ? isAr
                              ? 'تم التحقق بنجاح — الكود جاهز للتشغيل'
                              : 'Compile check passed — ready for simulation'
                            : isAr
                            ? 'صيغة الكود سليمة'
                            : 'Syntax OK'}
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                        <span className="text-red-500">
                          {errorCount} {isAr ? 'أخطاء' : errorCount === 1 ? 'error' : 'errors'}
                          {warningCount > 0 ? ` · ${warningCount} ${isAr ? 'تحذيرات' : 'warnings'}` : ''}
                        </span>
                      </>
                    )}
                  </div>
                  <span className="font-mono-tech text-[10.5px] opacity-65 tabular-nums">
                    {validation.serialBaud ? `UART ${validation.serialBaud}` : 'No UART'}
                  </span>
                </div>

                {validation.diagnostics.length > 0 && (
                  <div className="space-y-1 max-h-24 overflow-y-auto">
                    {validation.diagnostics.map((d, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => editorRef.current?.focusLine(d.line)}
                        className="w-full text-left flex items-center gap-2 px-2 py-1 rounded studio-surface hover:border-[var(--accent-primary)] text-[11px] font-mono-tech"
                      >
                        {d.severity === 'error' ? (
                          <XCircle className="w-3 h-3 text-red-500 shrink-0" />
                        ) : d.severity === 'warning' ? (
                          <AlertTriangle className="w-3 h-3 text-amber-500 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-3 h-3 text-[var(--accent-primary)] shrink-0" />
                        )}
                        <span className="opacity-65 tabular-nums shrink-0">L{d.line}</span>
                        <span className="truncate">{isAr ? d.messageAr : d.message}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Interactive Board Pinout Reference */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px] opacity-70">
                  <span className="flex items-center gap-1 font-semibold">
                    <Cpu className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    {isAr ? 'منافذ اللوحة (اضغط لإدراج الرقم)' : 'Board I/O Pinout (click to insert)'}
                  </span>
                  <span className="tabular-nums">{validation.configuredPins.length} active</span>
                </div>
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-0.5">
                  {ioPins.slice(0, 22).map((pn) => {
                    const pMode = pinModeMap.get(pn);
                    const numeric = pn.startsWith('D') && /^\d+$/.test(pn.slice(1)) ? pn.slice(1) : pn;
                    return (
                      <button
                        key={pn}
                        type="button"
                        onClick={() => insertSnippet(numeric)}
                        className={`px-2 py-0.5 rounded font-mono-tech text-[10.5px] whitespace-nowrap shrink-0 border transition-colors ${
                          pMode === 'PWM'
                            ? 'bg-violet-500/20 border-violet-500/50 text-violet-600 dark:text-violet-200'
                            : pMode === 'OUTPUT'
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-600 dark:text-emerald-200'
                            : pMode === 'INPUT'
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-600 dark:text-amber-200'
                            : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                        }`}
                      >
                        {pn}
                        {pMode ? ` (${pMode})` : ''}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick-Insert Snippet Bar */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] opacity-70 font-semibold">
                  {isAr ? 'إدراج أوامر سريعة' : `Quick Snippets (${isPython ? 'MicroPython' : 'Arduino C++'})`}
                </div>
                {isPython ? (
                  <div className="flex flex-wrap gap-1.5">
                    {PY_SNIPPETS.map((snip) => (
                      <button
                        key={snip}
                        type="button"
                        onClick={() => insertSnippet(snip)}
                        className="px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] font-mono-tech text-[10.5px] text-[var(--accent-primary)]"
                      >
                        + {snip}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {CPP_SNIPPET_GROUPS.map((grp) => (
                      <div key={grp.group} className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] opacity-60 w-24 shrink-0">{grp.group}</span>
                        {grp.items.map((snip) => (
                          <button
                            key={snip}
                            type="button"
                            onClick={() => insertSnippet(snip)}
                            className="px-2 py-0.5 rounded-md studio-inset border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] font-mono-tech text-[10.5px] text-[var(--accent-primary)]"
                          >
                            + {snip}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'blocks' && (
            <div className="space-y-2.5">
              {blocks.map((blk) => (
                <div key={blk.id} className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={blk.trigger}
                    onChange={(e) =>
                      onUpdateProps(comp.id, {
                        mcuBlocks: blocks.map((b) =>
                          b.id === blk.id ? { ...b, trigger: e.target.value as McuRuleBlock['trigger'] } : b
                        ),
                      })
                    }
                    className="rounded-lg studio-elevated border border-[var(--border-subtle)] px-2 py-1.5"
                  >
                    <option value="always">Always HIGH</option>
                    <option value="blink">Blink Clock</option>
                    <option value="pwm_sweep">PWM Sweep</option>
                    <option value="if_high">If Input HIGH</option>
                    <option value="if_low">If Input LOW</option>
                  </select>

                  <span className="opacity-70">→ Pin</span>
                  <select
                    value={blk.targetPin}
                    onChange={(e) =>
                      onUpdateProps(comp.id, {
                        mcuBlocks: blocks.map((b) => (b.id === blk.id ? { ...b, targetPin: e.target.value } : b)),
                      })
                    }
                    className="rounded-lg studio-elevated border border-[var(--border-subtle)] px-2 py-1.5 text-[var(--accent-primary)] font-mono-tech"
                  >
                    {ioPins.map((pn) => (
                      <option key={pn} value={pn}>{pn}</option>
                    ))}
                  </select>

                  {blk.trigger === 'blink' && (
                    <input
                      type="number"
                      min={100}
                      max={5000}
                      step={100}
                      value={blk.periodMs ?? 1000}
                      onChange={(e) =>
                        onUpdateProps(comp.id, {
                          mcuBlocks: blocks.map((b) =>
                            b.id === blk.id ? { ...b, periodMs: Number(e.target.value) } : b
                          ),
                        })
                      }
                      className="w-20 rounded-lg studio-elevated border border-[var(--border-subtle)] px-2 py-1.5 font-mono-tech"
                    />
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProps(comp.id, { mcuBlocks: blocks.filter((b) => b.id !== blk.id) })
                    }
                    className="ml-auto p-1.5 opacity-70 hover:text-red-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}

              <button
                type="button"
                onClick={addBlock}
                className="w-full py-2 rounded-xl studio-elevated border border-[var(--border-subtle)] text-xs font-medium text-[var(--accent-primary)] flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Logic Rule Block
              </button>
            </div>
          )}

          {tab === 'serial' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs opacity-75">
                <span className="flex items-center gap-1.5"><Terminal className="w-3.5 h-3.5" /> UART Monitor (115200 Baud)</span>
                <button type="button" onClick={onClearLogs} className="hover:underline">Clear</button>
              </div>
              <form onSubmit={handleSendSerial} className="flex gap-1.5">
                <input
                  type="text"
                  value={serialInput}
                  onChange={(e) => setSerialInput(e.target.value)}
                  placeholder="Send UART command or numeric value..."
                  className="flex-1 rounded-lg studio-inset border border-[var(--border-subtle)] px-3 py-1.5 font-mono-tech text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button type="submit" className="px-3 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1">
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </form>
              <div className="h-56 rounded-xl studio-inset border border-[var(--border-subtle)] p-3 overflow-y-auto font-mono-tech text-xs space-y-1">
                {serialLogs.length === 0 ? (
                  <div className="opacity-50">Waiting for Serial.println() or print() output...</div>
                ) : (
                  serialLogs.map((log, i) => (
                    <div key={i} className="text-emerald-600 dark:text-emerald-300">
                      <span className="opacity-60">[{(log.t / 1000).toFixed(1)}s {log.boardName}] </span>
                      <span>{log.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'plotter' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs opacity-80">
                <span className="flex items-center gap-1.5"><LineChart className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> Live Serial Plotter ({numericSeries.length} pts)</span>
                {numericSeries.length > 0 && (
                  <span className="font-mono-tech text-[var(--accent-primary)] tabular-nums">
                    Latest: {numericSeries[numericSeries.length - 1].toFixed(2)}
                  </span>
                )}
              </div>
              <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3">
                <svg viewBox="0 0 360 150" className="w-full h-40 block">
                  {[0.25, 0.5, 0.75].map((f) => (
                    <line key={f} x1={0} y1={150 * f} x2={360} y2={150 * f} stroke="currentColor" strokeOpacity={0.14} strokeDasharray="3 3" />
                  ))}
                  {plotPath ? (
                    <path d={plotPath} fill="none" stroke="var(--accent-primary)" strokeWidth={2.2} strokeLinejoin="round" />
                  ) : (
                    <text x={180} y={78} textAnchor="middle" fill="currentColor" fillOpacity={0.5} fontSize={11} className="font-mono-tech">
                      Print numeric values in Serial (e.g. &quot;3.30&quot;) to plot
                    </text>
                  )}
                </svg>
              </div>
            </div>
          )}

          {tab === 'flash' && (
            <FirmwareFlasherPanel
              projectName={project?.name || cat.shortName}
              code={code}
              language={isPython ? 'micropython' : 'cpp'}
              target={componentTypeToFlashTarget(comp.type)}
              mcuType={comp.type}
              project={project}
              lang={lang}
              compact
            />
          )}
        </div>
      </div>
    </div>
  );
};
