import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Code2,
  Download,
  FileCode2,
  FileJson,
  Upload,
  XCircle,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { DEFAULT_ARDUINO_SKETCH, validateArduinoSketch } from '../engine/mcuEngine';
import { CircuitProject } from '../types/circuit';
import { UniversalAiConfig } from '../types/aiAdapter';
import { StudioLang } from '../types/studio';
import { ArduinoCodeEditor, ArduinoCodeEditorHandle } from './ArduinoCodeEditor';

interface FilesHubTabProps {
  lang: StudioLang;
  project: CircuitProject;
  aiConfig?: UniversalAiConfig;
  onUpdateAiConfig?: (next: UniversalAiConfig) => void;
  onUpdateMcuCode: (compId: string, code: string) => void;
  onImportNetlistJson: (proj: CircuitProject) => void;
  onSaveCloudSnapshot: () => void;
}

type FileEditorMode = 'ino' | 'netlist' | 'platformio';

export const FilesHubTab: React.FC<FilesHubTabProps> = ({
  lang,
  project,
  onUpdateMcuCode,
  onImportNetlistJson,
  onSaveCloudSnapshot,
}) => {
  const isAr = lang === 'ar';
  const [activeFile, setActiveFile] = useState<FileEditorMode>('ino');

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
    const platform =
      mcuComp?.type === 'ESP32'
        ? 'espressif32'
        : mcuComp?.type === 'RPI_PICO'
        ? 'raspberrypi'
        : 'atmelavr';
    return `; CircuitForge 3D Studio — PlatformIO Configuration
[env:${boardId}]
platform = ${platform}
board = ${boardId}
framework = arduino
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
      setStatusMsg(
        isAr ? 'تم فحص الكود وتحديثه في المحاكي بنجاح.' : 'Verified and synced firmware to active MCU.'
      );
    } else {
      setStatusMsg(
        isAr
          ? 'أضف Arduino Uno أو ESP32 للدارة لتشغيل الكود.'
          : 'Place an MCU (Arduino/ESP32) on the board first.'
      );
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
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveFile(id)}
              className={`px-3 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 whitespace-nowrap ${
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

        <button
          type="button"
          onClick={() => {
            onSaveCloudSnapshot();
            setStatusMsg(isAr ? 'تم حفظ نسخة المشروع محلياً.' : 'Project snapshot saved locally.');
          }}
          className="px-3 py-1.5 studio-ui-radius-sm studio-inset border border-[var(--border-subtle)] text-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:border-[var(--accent-primary)]"
        >
          <Cloud className="w-3.5 h-3.5" />
          <span>{isAr ? 'حفظ المشروع' : 'Save Project'}</span>
        </button>
      </div>

      {statusMsg && (
        <div className="shrink-0 bg-emerald-500/15 border-b border-emerald-500/30 px-4 py-1.5 text-xs text-emerald-700 dark:text-emerald-200 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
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
                  className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> .INO
                </button>
                <button
                  type="button"
                  onClick={handleSaveIno}
                  className="px-3 py-1 studio-ui-radius-sm studio-accent-btn hover:opacity-90 font-semibold flex items-center gap-1"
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
              minHeightClass="h-80 sm:h-96"
              onVerify={handleVerifySketch}
            />

            {sketchValidation.diagnostics.length > 0 && (
              <div className="studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-2.5 space-y-1 max-h-28 overflow-y-auto">
                {sketchValidation.diagnostics.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => editorRef.current?.focusLine(d.line)}
                    className="w-full text-start flex items-center gap-2 px-2 py-1 studio-ui-radius-sm studio-inset hover:border-[var(--accent-primary)] text-[11px] font-mono-tech"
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

            <p className="text-[11px] text-[var(--text-muted)]">
              {isAr
                ? 'لرفع ملف فيرموير ثنائي حقيقي عبر USB استخدم أداة الحرق في صفحة المُنشئ أو حمّل ملف sketch.ino وارفعه عبر Arduino IDE.'
                : 'To flash real hardware over USB, use the Firmware Flasher in AI Builder or download sketch.ino for Arduino IDE.'}
            </p>
          </div>
        )}

        {activeFile === 'netlist' && (
          <div className="flex-1 flex flex-col gap-2 min-h-[300px]">
            <div className="flex items-center justify-between text-xs opacity-75 flex-wrap gap-2">
              <span>
                {project.components.length} components · {project.wires.length} wires
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <label className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] flex items-center gap-1 cursor-pointer">
                  <Upload className="w-3 h-3 text-[var(--accent-primary)]" />
                  <span>{isAr ? 'فتح ملف .json' : 'Load .json'}</span>
                  <input
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      void file.text().then((txt) => {
                        try {
                          const parsed = JSON.parse(txt) as CircuitProject;
                          if (!Array.isArray(parsed.components) || !Array.isArray(parsed.wires)) {
                            throw new Error('Invalid layout');
                          }
                          setNetlistDraft(txt);
                          onImportNetlistJson(parsed);
                          setStatusMsg(
                            isAr
                              ? `تم تحميل "${file.name}" إلى لوحة التجارب.`
                              : `Loaded "${file.name}" onto breadboard.`
                          );
                        } catch {
                          setStatusMsg(isAr ? 'ملف JSON غير صالح.' : 'Invalid circuit JSON file.');
                        }
                      });
                      e.target.value = '';
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => downloadText('netlist.json', netlistDraft)}
                  className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] flex items-center gap-1"
                >
                  <Download className="w-3 h-3" /> Export JSON
                </button>
                <button
                  type="button"
                  onClick={handleApplyNetlist}
                  className="px-3 py-1 studio-ui-radius-sm studio-accent-btn font-semibold"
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
              className="flex-1 min-h-[320px] studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-3 font-mono-tech text-xs focus:outline-none focus:border-[var(--accent-primary)] resize-none"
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
                className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] flex items-center gap-1"
              >
                <Download className="w-3 h-3" /> platformio.ini
              </button>
            </div>
            <pre
              dir="ltr"
              className="studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-3.5 font-mono-tech text-xs overflow-x-auto"
            >
              {platformIoIni}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};
