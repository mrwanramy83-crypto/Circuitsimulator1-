import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Code2,
  Cpu,
  Download,
  FileCode2,
  FileJson,
  Settings2,
  Upload,
  Usb,
  XCircle,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { DEFAULT_ARDUINO_SKETCH, validateArduinoSketch } from '../engine/mcuEngine';
import { WebSerialBridge } from '../engine/webSerialBridge';
import { CircuitProject } from '../types/circuit';
import { UniversalAiConfig, UniversalAiProvider } from '../types/aiAdapter';
import { StudioLang } from '../types/studio';
import { ArduinoCodeEditor, ArduinoCodeEditorHandle } from './ArduinoCodeEditor';

interface FilesHubTabProps {
  lang: StudioLang;
  project: CircuitProject;
  aiConfig: UniversalAiConfig;
  onUpdateAiConfig: (next: UniversalAiConfig) => void;
  onUpdateMcuCode: (compId: string, code: string) => void;
  onImportNetlistJson: (proj: CircuitProject) => void;
  onSaveCloudSnapshot: () => void;
}

type FileEditorMode = 'ino' | 'netlist' | 'platformio' | 'ai_adapter';

export const FilesHubTab: React.FC<FilesHubTabProps> = ({
  lang,
  project,
  aiConfig,
  onUpdateAiConfig,
  onUpdateMcuCode,
  onImportNetlistJson,
  onSaveCloudSnapshot,
}) => {
  const isAr = lang === 'ar';
  const [activeFile, setActiveFile] = useState<FileEditorMode>('ino');
  const [serialConnected, setSerialConnected] = useState(false);
  const [serialStatus, setSerialStatus] = useState('USB Serial Ready');
  const [serialLines, setSerialLines] = useState<string[]>([]);
  const [bridge] = useState(
    () =>
      new WebSerialBridge({
        onLine: (line) => setSerialLines((prev) => [...prev.slice(-39), line]),
        onStatus: (conn, info) => {
          setSerialConnected(conn);
          setSerialStatus(info);
        },
      })
  );

  const mcuComp = useMemo(
    () => project.components.find((c) => COMPONENT_CATALOG[c.type]?.category === 'mcu') ?? null,
    [project.components]
  );

  const [codeDraft, setCodeDraft] = useState(mcuComp?.props.mcuCode ?? DEFAULT_ARDUINO_SKETCH);
  const [netlistDraft, setNetlistDraft] = useState(() => JSON.stringify(project, null, 2));
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const editorRef = useRef<ArduinoCodeEditorHandle | null>(null);

  const sketchValidation = useMemo(
    () => validateArduinoSketch(codeDraft, mcuComp?.type ?? 'ARDUINO_UNO'),
    [codeDraft, mcuComp?.type]
  );

  useEffect(() => {
    setCodeDraft(mcuComp?.props.mcuCode ?? DEFAULT_ARDUINO_SKETCH);
  }, [mcuComp?.id, mcuComp?.props.mcuCode]);

  useEffect(() => {
    setNetlistDraft(JSON.stringify(project, null, 2));
  }, [project]);

  const platformIoIni = useMemo(() => {
    const boardId =
      mcuComp?.type === 'ARDUINO_MEGA'
        ? 'megaatmega2560'
        : mcuComp?.type === 'ARDUINO_NANO'
        ? 'nanoatmega328'
        : mcuComp?.type === 'ESP32'
        ? 'esp32dev'
        : mcuComp?.type === 'RPI_PICO'
        ? 'pico'
        : 'uno';
    const platform = mcuComp?.type === 'ESP32' ? 'espressif32' : mcuComp?.type === 'RPI_PICO' ? 'raspberrypi' : 'atmelavr';
    const framework = mcuComp?.type === 'RPI_PICO' ? 'arduino' : 'arduino';
    return `; CircuitForge 3D Studio — PlatformIO Configuration
[env:${boardId}]
platform = ${platform}
board = ${boardId}
framework = ${framework}
monitor_speed = 115200
build_flags = -D CIRCUITFORGE_TARGET=1
`;
  }, [mcuComp?.type]);

  const handleSaveIno = () => {
    if (!sketchValidation.ok) {
      setStatusMsg(
        isAr
          ? 'يوجد أخطاء برمجية في الكود — راجع التنبيهات أسفل المحرر.'
          : 'Sketch has syntax errors — review diagnostics below.'
      );
      return;
    }
    if (mcuComp) {
      onUpdateMcuCode(mcuComp.id, codeDraft);
      setStatusMsg(isAr ? 'تم فحص الكود وتحديثه في المحاكي بنجاح.' : 'Verified and synced firmware to active MCU.');
    } else {
      setStatusMsg(isAr ? 'أضف Arduino Uno أو ESP32 للدارة لتشغيل الكود.' : 'Place an MCU (Arduino/ESP32) on the board first.');
    }
  };

  const handleVerifySketch = () => {
    if (sketchValidation.ok) {
      setStatusMsg(
        isAr
          ? `تم التحقق بنجاح · الذاكرة ${sketchValidation.flashBytes.toLocaleString()} / ${sketchValidation.maxFlashBytes.toLocaleString()} بايت`
          : `Compile check passed · Flash ${sketchValidation.flashBytes.toLocaleString()} / ${sketchValidation.maxFlashBytes.toLocaleString()} B`
      );
    } else {
      const errCount = sketchValidation.diagnostics.filter((d) => d.severity === 'error').length;
      setStatusMsg(
        isAr ? `تم اكتشاف ${errCount} خطأ في الكود.` : `Found ${errCount} syntax error(s) in sketch.`
      );
    }
  };

  const handleApplyNetlist = () => {
    try {
      const parsed = JSON.parse(netlistDraft) as CircuitProject;
      if (!Array.isArray(parsed.components) || !Array.isArray(parsed.wires)) {
        throw new Error('Invalid netlist JSON');
      }
      onImportNetlistJson(parsed);
      setStatusMsg(isAr ? 'تم تطبيق Netlist JSON على الدارة.' : 'Applied netlist JSON to workbench.');
    } catch {
      setStatusMsg(isAr ? 'خطأ في صيغة JSON.' : 'Invalid JSON syntax.');
    }
  };

  const downloadText = (name: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConnectAndUploadUsb = async () => {
    if (serialConnected) {
      await bridge.sendCommand(codeDraft.slice(0, 512));
      setStatusMsg(isAr ? 'تم إرسال الحزمة عبر منفذ USB WebSerial.' : 'Transmitted sketch stream over USB WebSerial.');
      return;
    }
    await bridge.connect(115200);
  };

  return (
    <div className="flex-1 flex flex-col studio-inset overflow-hidden">
      {/* Top Toolbar */}
      <div className="shrink-0 studio-surface border-b border-[var(--border-subtle)] px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {(
            [
              ['ino', 'sketch.ino (C++)', FileCode2],
              ['netlist', 'netlist.json', FileJson],
              ['platformio', 'platformio.ini', Code2],
              ['ai_adapter', isAr ? 'محول الذكاء الاصطناعي' : 'Universal AI Adapter', Settings2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveFile(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
                activeFile === id
                  ? 'studio-accent-btn font-semibold'
                  : 'studio-inset border border-[var(--border-subtle)] opacity-85 hover:opacity-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleConnectAndUploadUsb()}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
              serialConnected
                ? 'studio-accent-btn'
                : 'studio-inset border border-[var(--border-subtle)] text-amber-600 dark:text-amber-400 hover:border-amber-500'
            }`}
          >
            <Usb className="w-3.5 h-3.5" />
            <span>{serialConnected ? (isAr ? 'رفع عبر USB' : 'USB Upload') : isAr ? 'ربط USB WebSerial' : 'Connect USB'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSaveCloudSnapshot();
              setStatusMsg(isAr ? 'تمت مزامنة المشروع وحفظه.' : 'Project snapshot synced locally.');
            }}
            className="px-3 py-1.5 rounded-lg studio-inset border border-[var(--border-subtle)] text-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:border-[var(--accent-primary)]"
          >
            <Cloud className="w-3.5 h-3.5" />
            <span>{isAr ? 'مزامنة وحفظ' : 'Sync Project'}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="shrink-0 bg-emerald-500/15 border-b border-emerald-500/30 px-4 py-1.5 text-xs text-emerald-600 dark:text-emerald-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Main Editor Body */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 flex flex-col gap-3">
        {activeFile === 'ino' && (
          <div className="flex-1 flex flex-col gap-2.5 min-h-[340px]">
            <div className="flex items-center justify-between text-xs opacity-75 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span>
                  {mcuComp
                    ? `${isAr ? 'المتحكم المرتبط:' : 'Target MCU:'} ${COMPONENT_CATALOG[mcuComp.type].name}`
                    : isAr
                    ? 'عرض برمجي عام (أضف Arduino لتشغيله)'
                    : 'Standalone Sketch View (place an Arduino to execute)'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tech tabular-nums text-[11px]">
                  Flash {Math.round((sketchValidation.flashBytes / sketchValidation.maxFlashBytes) * 100)}%
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadText('sketch.ino', codeDraft)}
                  className="px-2.5 py-1 rounded-md studio-surface border border-[var(--border-subtle)] flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> .INO
                </button>
                <button
                  type="button"
                  onClick={handleSaveIno}
                  className="px-3 py-1 rounded-md studio-accent-btn hover:opacity-90 font-semibold flex items-center gap-1"
                >
                  <Upload className="w-3 h-3" /> {isAr ? 'فحص وحفظ بالمحاكي' : 'Verify & Sync'}
                </button>
              </div>
            </div>

            <ArduinoCodeEditor
              ref={editorRef}
              value={codeDraft}
              onChange={setCodeDraft}
              diagnostics={sketchValidation.diagnostics}
              isPython={sketchValidation.isPython}
              lang={lang}
              minHeightClass="h-72 sm:h-80"
              onVerify={handleVerifySketch}
            />

            {sketchValidation.diagnostics.length > 0 && (
              <div className="rounded-xl studio-surface border border-[var(--border-subtle)] p-2.5 space-y-1 max-h-28 overflow-y-auto">
                {sketchValidation.diagnostics.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => editorRef.current?.focusLine(d.line)}
                    className="w-full text-left flex items-center gap-2 px-2 py-1 rounded studio-inset hover:border-[var(--accent-primary)] text-[11px] font-mono-tech"
                  >
                    {d.severity === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                    ) : d.severity === 'warning' ? (
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    )}
                    <span className="opacity-65 tabular-nums shrink-0">L{d.line}</span>
                    <span className="truncate">{isAr ? d.messageAr : d.message}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-xl studio-surface border border-[var(--border-subtle)] p-2.5 font-mono-tech text-[11px]">
              <div className="opacity-65 mb-1">WebSerial Monitor — {serialStatus}</div>
              {serialLines.length === 0 ? (
                <div className="opacity-50">No USB serial stream yet.</div>
              ) : (
                serialLines.map((l, i) => <div key={i}>{l}</div>)
              )}
            </div>
          </div>
        )}

        {activeFile === 'netlist' && (
          <div className="flex-1 flex flex-col gap-2 min-h-[300px]">
            <div className="flex items-center justify-between text-xs opacity-75">
              <span>{project.components.length} components · {project.wires.length} wires</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => downloadText('netlist.json', netlistDraft)}
                  className="px-2.5 py-1 rounded-md studio-surface border border-[var(--border-subtle)] flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> Export JSON
                </button>
                <button
                  type="button"
                  onClick={handleApplyNetlist}
                  className="px-3 py-1 rounded-md studio-accent-btn font-semibold"
                >
                  {isAr ? 'تطبيق Netlist' : 'Apply Netlist'}
                </button>
              </div>
            </div>
            <textarea
              value={netlistDraft}
              onChange={(e) => setNetlistDraft(e.target.value)}
              spellCheck={false}
              dir="ltr"
              className="flex-1 min-h-[320px] rounded-xl studio-surface border border-[var(--border-subtle)] p-3 font-mono-tech text-xs focus:outline-none focus:border-[var(--accent-primary)] resize-none"
            />
          </div>
        )}

        {activeFile === 'platformio' && (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs opacity-75">
              <span>PlatformIO Build Manifest</span>
              <button
                type="button"
                onClick={() => downloadText('platformio.ini', platformIoIni)}
                className="px-2.5 py-1 rounded-md studio-surface border border-[var(--border-subtle)] flex items-center gap-1"
              >
                <Download className="w-3 h-3" /> platformio.ini
              </button>
            </div>
            <pre
              dir="ltr"
              className="rounded-xl studio-surface border border-[var(--border-subtle)] p-3.5 font-mono-tech text-xs overflow-x-auto"
            >
              {platformIoIni}
            </pre>
          </div>
        )}

        {activeFile === 'ai_adapter' && (
          <div className="max-w-2xl rounded-xl studio-surface border border-[var(--border-subtle)] p-4 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[var(--accent-primary)]" />
              <h3 className="text-sm font-bold">
                {isAr ? 'محول الذكاء الاصطناعي الشامل (Universal AI Adapter)' : 'Universal AI Adapter'}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {(
                [
                  ['gemini', 'Gemini API (Built-in)'],
                  ['github_models', 'GitHub Models'],
                  ['groq', 'Groq Cloud'],
                  ['openrouter', 'OpenRouter'],
                  ['ollama', 'Ollama Local'],
                  ['offline', 'Offline Fallback'],
                ] as Array<[UniversalAiProvider, string]>
              ).map(([provId, label]) => (
                <button
                  key={provId}
                  type="button"
                  onClick={() => onUpdateAiConfig({ ...aiConfig, provider: provId })}
                  className={`p-2.5 rounded-xl border text-xs font-semibold text-start ${
                    aiConfig.provider === provId
                      ? 'studio-elevated border-[var(--accent-primary)] text-[var(--accent-primary)]'
                      : 'studio-inset border-[var(--border-subtle)] opacity-85 hover:opacity-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {aiConfig.provider === 'gemini' && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 text-xs text-emerald-700 dark:text-emerald-200">
                {isAr
                  ? 'محرك Gemini مدمج ويعمل عبر الخادم الآمن مباشرة دون الحاجة لإدخال أي مفتاح.'
                  : 'Gemini API routes securely through the built-in server proxy — zero client key setup needed.'}
              </div>
            )}

            {aiConfig.provider === 'ollama' && (
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-80">Ollama Endpoint URL</span>
                <input
                  type="text"
                  dir="ltr"
                  value={aiConfig.customEndpoint || 'http://localhost:11434/v1/chat/completions'}
                  onChange={(e) => onUpdateAiConfig({ ...aiConfig, customEndpoint: e.target.value })}
                  className="rounded-lg studio-inset border border-[var(--border-subtle)] px-3 py-2 font-mono-tech text-xs"
                />
              </label>
            )}

            {(aiConfig.provider === 'github_models' ||
              aiConfig.provider === 'groq' ||
              aiConfig.provider === 'openrouter' ||
              aiConfig.provider === 'ollama') && (
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-80">Model Identifier</span>
                <input
                  type="text"
                  dir="ltr"
                  value={aiConfig.modelName}
                  onChange={(e) => onUpdateAiConfig({ ...aiConfig, modelName: e.target.value })}
                  placeholder={aiConfig.provider === 'ollama' ? 'llama3.1' : 'gpt-4o-mini'}
                  className="rounded-lg studio-inset border border-[var(--border-subtle)] px-3 py-2 font-mono-tech text-xs"
                />
              </label>
            )}

            {(aiConfig.provider === 'github_models' ||
              aiConfig.provider === 'groq' ||
              aiConfig.provider === 'openrouter') && (
              <label className="flex flex-col gap-1 text-xs">
                <span className="opacity-80">External Provider Token (Optional)</span>
                <input
                  type="password"
                  dir="ltr"
                  value={aiConfig.externalToken ?? ''}
                  onChange={(e) => onUpdateAiConfig({ ...aiConfig, externalToken: e.target.value })}
                  placeholder="Bearer token..."
                  className="rounded-lg studio-inset border border-[var(--border-subtle)] px-3 py-2 font-mono-tech text-xs"
                />
              </label>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
