import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  FileCode2,
  HardDriveUpload,
  Loader2,
  Plug,
  Send,
  ShieldCheck,
  Terminal,
  Trash2,
  Unplug,
  Upload,
  Usb,
  XCircle,
} from 'lucide-react';
import { downloadBlob } from '../engine/bomExport';
import {
  buildFirmwareBundleZip,
  buildFlashCommands,
  buildPlatformIoIni,
  computeMd5Hex,
  computeSha256Hex,
  defaultFlashOffsetForTarget,
  EspFlashResult,
  FLASH_TARGET_META,
  flashEspBinaryWebSerial,
  isEspFlashTarget,
  isMicroPythonTarget,
  isWebSerialSupported,
  parseHexOffset,
  sanitizeProjectSlug,
  uploadMicroPythonMainWebSerial,
} from '../engine/firmwareFlasher';
import { validateArduinoSketch } from '../engine/mcuEngine';
import { WebSerialBridge } from '../engine/webSerialBridge';
import { FlashBoardTarget } from '../types/blueprint';
import { CircuitProject, ComponentType } from '../types/circuit';
import { StudioLang } from '../types/studio';

export interface FirmwareFlasherPanelProps {
  projectName: string;
  code: string;
  onChangeCode?: (next: string) => void;
  language: 'cpp' | 'micropython';
  onChangeLanguage?: (next: 'cpp' | 'micropython') => void;
  target: FlashBoardTarget;
  onChangeTarget?: (next: FlashBoardTarget) => void;
  mcuType?: ComponentType;
  project?: CircuitProject | null;
  firmwareNotes?: string;
  lang?: StudioLang;
  compact?: boolean;
}

const TARGET_OPTIONS: FlashBoardTarget[] = [
  'esp32',
  'esp32c3',
  'esp32s3',
  'esp8266',
  'arduino_uno',
  'arduino_nano',
  'rpi_pico',
];

const FLASH_BAUDS = [115200, 460800, 921600];
const MONITOR_BAUDS = [9600, 57600, 115200, 230400];

function targetToValidatorType(target: FlashBoardTarget, fallback?: ComponentType): ComponentType {
  if (fallback) return fallback;
  if (target === 'esp32' || target === 'esp32c3' || target === 'esp32s3') return 'ESP32';
  if (target === 'esp8266') return 'ESP8266';
  if (target === 'arduino_nano') return 'ARDUINO_NANO';
  if (target === 'rpi_pico') return 'RPI_PICO';
  return 'ARDUINO_UNO';
}

export const FirmwareFlasherPanel: React.FC<FirmwareFlasherPanelProps> = ({
  projectName,
  code,
  onChangeCode,
  language,
  onChangeLanguage,
  target,
  onChangeTarget,
  mcuType,
  project,
  firmwareNotes,
  lang = 'en',
  compact = false,
}) => {
  const isAr = lang === 'ar';
  const serialSupported = isWebSerialSupported();

  const [localTarget, setLocalTarget] = useState<FlashBoardTarget>(target);
  const activeTarget = onChangeTarget ? target : localTarget;
  const meta = FLASH_TARGET_META[activeTarget];

  const [flashBaud, setFlashBaud] = useState<number>(meta.defaultBaud);
  const [offsetHex, setOffsetHex] = useState<string>(defaultFlashOffsetForTarget(activeTarget));
  const [eraseAll, setEraseAll] = useState(false);

  const [binFileName, setBinFileName] = useState<string | null>(null);
  const [binBytes, setBinBytes] = useState<Uint8Array | null>(null);
  const [binMd5, setBinMd5] = useState<string | null>(null);
  const [binSha256, setBinSha256] = useState<string | null>(null);
  const [isDraggingBin, setIsDraggingBin] = useState(false);
  const binInputRef = useRef<HTMLInputElement | null>(null);

  const [flashing, setFlashing] = useState(false);
  const [flashPct, setFlashPct] = useState(0);
  const [flashLogs, setFlashLogs] = useState<string[]>([]);
  const [flashError, setFlashError] = useState<string | null>(null);
  const [flashResult, setFlashResult] = useState<EspFlashResult | null>(null);
  const [pyResult, setPyResult] = useState<{ bytesWritten: number; md5: string } | null>(null);

  const [monitorBaud, setMonitorBaud] = useState<number>(115200);
  const [monitorConnected, setMonitorConnected] = useState(false);
  const [monitorStatus, setMonitorStatus] = useState('');
  const [monitorLines, setMonitorLines] = useState<string[]>([]);
  const [monitorCmd, setMonitorCmd] = useState('');
  const bridgeRef = useRef<WebSerialBridge | null>(null);
  const monitorEndRef = useRef<HTMLDivElement | null>(null);
  const flashLogEndRef = useRef<HTMLDivElement | null>(null);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showCliCommands, setShowCliCommands] = useState(!compact);

  useEffect(() => {
    setLocalTarget(target);
  }, [target]);

  useEffect(() => {
    setOffsetHex(defaultFlashOffsetForTarget(activeTarget));
    setFlashBaud(FLASH_TARGET_META[activeTarget].defaultBaud);
  }, [activeTarget]);

  useEffect(() => {
    const bridge = new WebSerialBridge({
      onLine: (line) => {
        setMonitorLines((prev) => [...prev.slice(-249), line]);
      },
      onStatus: (connected, info) => {
        setMonitorConnected(connected);
        setMonitorStatus(info);
      },
    });
    bridgeRef.current = bridge;
    return () => {
      void bridge.disconnect();
      bridgeRef.current = null;
    };
  }, []);

  useEffect(() => {
    monitorEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [monitorLines]);

  useEffect(() => {
    flashLogEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [flashLogs]);

  const validation = useMemo(
    () => validateArduinoSketch(code, targetToValidatorType(activeTarget, mcuType)),
    [code, activeTarget, mcuType]
  );

  const cliCommands = useMemo(
    () => buildFlashCommands(activeTarget, binFileName ?? `${sanitizeProjectSlug(projectName)}.bin`, offsetHex),
    [activeTarget, binFileName, projectName, offsetHex]
  );

  const slug = sanitizeProjectSlug(projectName);
  const espCapable = isEspFlashTarget(activeTarget);
  const pyCapable = isMicroPythonTarget(activeTarget);
  const validOffset = parseHexOffset(offsetHex) !== null;

  const appendFlashLog = (line: string) => {
    const ts = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    setFlashLogs((prev) => [...prev.slice(-199), `[${ts}] ${line}`]);
  };

  const handleSelectTarget = (next: FlashBoardTarget) => {
    if (onChangeTarget) onChangeTarget(next);
    else setLocalTarget(next);
    setFlashError(null);
    setFlashResult(null);
    setPyResult(null);
  };

  const loadBinFile = async (file: File) => {
    setFlashError(null);
    setFlashResult(null);
    if (!file.name.toLowerCase().endsWith('.bin')) {
      setFlashError(
        isAr
          ? 'يرجى اختيار ملف firmware بصيغة .bin مُجمَّع مسبقاً.'
          : 'Please choose a compiled .bin firmware image.'
      );
      return;
    }
    if (file.size === 0) {
      setFlashError(isAr ? 'الملف المحدد فارغ.' : 'Selected binary file is empty.');
      return;
    }
    if (file.size > 16 * 1024 * 1024) {
      setFlashError(isAr ? 'حجم الملف يتجاوز 16MB.' : 'Binary file exceeds 16 MB limit.');
      return;
    }
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    setBinFileName(file.name);
    setBinBytes(bytes);
    setBinMd5(computeMd5Hex(bytes));
    setBinSha256(await computeSha256Hex(bytes));
  };

  const handleFlashEsp = async () => {
    if (!binBytes || !espCapable || flashing) return;
    setFlashing(true);
    setFlashError(null);
    setFlashResult(null);
    setPyResult(null);
    setFlashPct(0);
    setFlashLogs([]);
    try {
      if (monitorConnected && bridgeRef.current) {
        appendFlashLog(isAr ? 'جاري فصل شاشة السيريال قبل بدء الرفع...' : 'Disconnecting serial monitor to free USB port...');
        await bridgeRef.current.disconnect();
      }
      const res = await flashEspBinaryWebSerial({
        bytes: binBytes,
        offsetHex,
        baudRate: flashBaud,
        eraseAll,
        onLog: appendFlashLog,
        onProgress: (pct) => setFlashPct(pct),
      });
      setFlashResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFlashError(msg);
      appendFlashLog(`ERROR: ${msg}`);
    } finally {
      setFlashing(false);
    }
  };

  const handleUploadMicroPython = async () => {
    if (!pyCapable || flashing || !code.trim()) return;
    setFlashing(true);
    setFlashError(null);
    setFlashResult(null);
    setPyResult(null);
    setFlashPct(0);
    setFlashLogs([]);
    try {
      if (monitorConnected && bridgeRef.current) {
        appendFlashLog(isAr ? 'جاري فصل شاشة السيريال قبل بدء الرفع...' : 'Disconnecting serial monitor to free USB port...');
        await bridgeRef.current.disconnect();
      }
      const res = await uploadMicroPythonMainWebSerial({
        code,
        baudRate: 115200,
        onLog: appendFlashLog,
        onProgress: (pct) => setFlashPct(pct),
      });
      setPyResult(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setFlashError(msg);
      appendFlashLog(`ERROR: ${msg}`);
    } finally {
      setFlashing(false);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDownloadSource = () => {
    const ext = language === 'micropython' ? 'py' : 'ino';
    const filename = language === 'micropython' ? 'main.py' : `${slug}.${ext}`;
    downloadBlob(new Blob([code], { type: 'text/plain;charset=utf-8' }), filename);
  };

  const handleDownloadPioIni = () => {
    downloadBlob(
      new Blob([buildPlatformIoIni(activeTarget, projectName)], { type: 'text/plain;charset=utf-8' }),
      'platformio.ini'
    );
  };

  const handleDownloadBundle = () => {
    const blob = buildFirmwareBundleZip({
      name: projectName,
      code,
      language,
      target: activeTarget,
      project,
    });
    downloadBlob(blob, `${slug}-firmware-bundle.zip`);
  };

  const handleToggleMonitor = async () => {
    if (!bridgeRef.current) return;
    if (monitorConnected) {
      await bridgeRef.current.disconnect();
    } else {
      await bridgeRef.current.connect(monitorBaud);
    }
  };

  const handleSendMonitor = async (e: React.FormEvent) => {
    e.preventDefault();
    const txt = monitorCmd.trim();
    if (!txt || !bridgeRef.current || !monitorConnected) return;
    setMonitorLines((prev) => [...prev.slice(-249), `> ${txt}`]);
    await bridgeRef.current.sendCommand(txt);
    setMonitorCmd('');
  };

  const errCount = validation.diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = validation.diagnostics.filter((d) => d.severity === 'warning').length;

  return (
    <div className="space-y-4">
      {/* Target & Export Controls */}
      <div className="rounded-xl studio-surface border border-[var(--border-subtle)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex flex-col gap-1 text-[11px]">
              <span className="opacity-70 font-medium">{isAr ? 'اللوحة المستهدفة' : 'Target Board'}</span>
              <select
                value={activeTarget}
                onChange={(e) => handleSelectTarget(e.target.value as FlashBoardTarget)}
                className="min-h-[36px] rounded-lg studio-inset border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:border-[var(--accent-primary)]"
              >
                {TARGET_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {FLASH_TARGET_META[opt].label} ({FLASH_TARGET_META[opt].chip})
                  </option>
                ))}
              </select>
            </label>

            {onChangeLanguage && (
              <div className="flex flex-col gap-1 text-[11px]">
                <span className="opacity-70 font-medium">{isAr ? 'لغة البرمجيات' : 'Firmware'}</span>
                <div className="flex items-center rounded-lg studio-inset border border-[var(--border-subtle)] p-0.5">
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('cpp')}
                    className={`min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      language === 'cpp' ? 'studio-accent-btn font-semibold' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    Arduino C++
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLanguage('micropython')}
                    className={`min-h-[30px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap ${
                      language === 'micropython' ? 'studio-accent-btn font-semibold' : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    MicroPython
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-1 text-[11px]">
              <span className="opacity-70 font-medium">FQBN</span>
              <span className="min-h-[36px] flex items-center font-mono-tech text-[11px] opacity-80">
                {meta.fqbn}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadSource}
              className="min-h-[36px] px-3 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileCode2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{language === 'micropython' ? 'main.py' : `.ino`}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPioIni}
              className="min-h-[36px] px-3 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 opacity-80" />
              <span>platformio.ini</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadBundle}
              className="min-h-[36px] px-3 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileArchive className="w-3.5 h-3.5" />
              <span>{isAr ? 'حزمة .zip' : 'Bundle .zip'}</span>
            </button>
          </div>
        </div>

        {/* Validation Readout */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--border-subtle)] text-xs">
          <div className="flex items-center gap-2 font-medium">
            {validation.ok ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="text-emerald-600 dark:text-emerald-300">
                  {isAr ? 'فحص صيغة الكود سليم' : 'Sketch check passed'}
                </span>
              </>
            ) : (
              <>
                <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                <span className="text-red-500">
                  {errCount} {isAr ? 'أخطاء' : errCount === 1 ? 'error' : 'errors'}
                  {warnCount > 0 ? ` · ${warnCount} ${isAr ? 'تحذيرات' : 'warnings'}` : ''}
                </span>
              </>
            )}
          </div>
          <div className="font-mono-tech text-[11px] opacity-75 tabular-nums">
            Flash {validation.flashBytes.toLocaleString()} / {validation.maxFlashBytes.toLocaleString()} B
            {' · '}
            RAM {validation.ramBytes.toLocaleString()} B
            {' · '}
            {validation.configuredPins.length} {isAr ? 'أرجل نشطة' : 'active pins'}
          </div>
        </div>

        {firmwareNotes && (
          <p className="text-xs opacity-75 leading-relaxed">{firmwareNotes}</p>
        )}
      </div>

      {/* Editable Source Code (non-compact mode) */}
      {!compact && (
        <div className="rounded-xl studio-surface border border-[var(--border-subtle)] overflow-hidden">
          <div className="flex items-center justify-between px-3.5 py-2 studio-elevated border-b border-[var(--border-subtle)] text-xs">
            <span className="font-medium flex items-center gap-1.5">
              <FileCode2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              {language === 'micropython' ? 'main.py (MicroPython)' : `${slug}.ino (Arduino C++)`}
            </span>
            <button
              type="button"
              onClick={() => void handleCopy('source', code)}
              className="px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] flex items-center gap-1"
            >
              {copiedKey === 'source' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
              <span>{copiedKey === 'source' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
            </button>
          </div>
          <textarea
            value={code}
            onChange={(e) => onChangeCode?.(e.target.value)}
            readOnly={!onChangeCode}
            spellCheck={false}
            dir="ltr"
            className="w-full h-52 p-3.5 studio-inset font-mono-tech text-xs leading-relaxed focus:outline-none resize-y"
          />
          {validation.diagnostics.length > 0 && (
            <div className="border-t border-[var(--border-subtle)] p-2.5 space-y-1 max-h-28 overflow-y-auto studio-elevated">
              {validation.diagnostics.map((d, idx) => (
                <div key={idx} className="flex items-center gap-2 text-[11px] font-mono-tech">
                  {d.severity === 'error' ? (
                    <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  )}
                  <span className="opacity-65 tabular-nums">L{d.line}</span>
                  <span>{isAr ? d.messageAr : d.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Honest WebSerial Browser Notice */}
      {!serialSupported && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-semibold">
              {isAr ? 'واجهة WebSerial غير مدعومة في هذا المتصفح' : 'WebSerial API unavailable in this browser'}
            </div>
            <p className="opacity-80">
              {isAr
                ? 'استخدم متصفح Chrome أو Edge على الحاسوب لرفع ملفات .bin أو MicroPython مباشرة عبر USB. يمكنك تنزيل حزمة المشروع .zip واستخدام الأوامر أدناه في أي وقت.'
                : 'Use desktop Chrome or Edge for direct browser USB flashing and serial monitoring. You can still download the .zip bundle and flash with the CLI commands below.'}
            </p>
          </div>
        </div>
      )}

      {/* Dual Pane: Real USB Flasher + Live WebSerial Monitor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* USB Flasher & MD5 Verification */}
        <div className="rounded-xl studio-surface border border-[var(--border-subtle)] p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Usb className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{isAr ? 'الرفع عبر USB والتحقق MD5' : 'USB Flasher & MD5 Check'}</span>
            </h3>
            <span className="text-[11px] font-mono-tech opacity-70">esptool-js · WebSerial</span>
          </div>

          <p className="text-xs opacity-75 leading-relaxed">
            {isAr
              ? 'ملفات .bin تُرفع مباشرة إلى ESP32/ESP8266 مع قراءة والتحقق من بصمة MD5 من ذاكرة الشريحة. أكواد C++ (.ino) تتطلب التجميع أولاً عبر arduino-cli أو PlatformIO، بينما يُرفع MicroPython مباشرة كملف main.py.'
              : 'Compiled .bin images flash directly to ESP32/ESP8266 with hardware SPI flash MD5 verification. Arduino C++ (.ino) must first be compiled to .bin via arduino-cli or PlatformIO; MicroPython uploads directly as main.py.'}
          </p>

          {espCapable && (
            <>
              {/* .bin Drop / File Picker */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingBin(true);
                }}
                onDragLeave={() => setIsDraggingBin(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingBin(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void loadBinFile(file);
                }}
                className={`rounded-xl border border-dashed p-3.5 text-center transition-colors ${
                  isDraggingBin
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                    : 'border-[var(--border-subtle)] studio-inset'
                }`}
              >
                <input
                  ref={binInputRef}
                  type="file"
                  accept=".bin"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void loadBinFile(file);
                  }}
                />
                <div className="flex flex-col items-center gap-1.5">
                  <Upload className="w-5 h-5 text-[var(--accent-primary)]" />
                  <div className="text-xs font-medium">
                    {binFileName
                      ? `${binFileName} · ${(binBytes?.length ?? 0).toLocaleString()} B`
                      : isAr
                      ? 'اسحب ملف firmware.bin هنا أو اختره'
                      : 'Drop compiled firmware.bin here or browse'}
                  </div>
                  <button
                    type="button"
                    onClick={() => binInputRef.current?.click()}
                    className="mt-1 px-3 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-medium"
                  >
                    {binFileName ? (isAr ? 'تغيير الملف' : 'Replace .bin') : isAr ? 'اختيار ملف .bin' : 'Choose .bin'}
                  </button>
                </div>

                {binMd5 && (
                  <div className="mt-3 pt-2.5 border-t border-[var(--border-subtle)] text-left font-mono-tech text-[10.5px] space-y-1 break-all" dir="ltr">
                    <div>
                      <span className="opacity-65">MD5: </span>
                      <span className="text-[var(--accent-primary)]">{binMd5}</span>
                    </div>
                    {binSha256 && binSha256 !== 'unavailable' && (
                      <div>
                        <span className="opacity-65">SHA-256: </span>
                        <span className="opacity-85">{binSha256}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Flash Options */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] opacity-70">{isAr ? 'سرعة الرفع (Baud)' : 'Flash Baud'}</span>
                  <select
                    value={flashBaud}
                    onChange={(e) => setFlashBaud(Number(e.target.value))}
                    className="min-h-[34px] rounded-lg studio-inset border border-[var(--border-subtle)] px-2.5 font-mono-tech text-xs"
                  >
                    {FLASH_BAUDS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] opacity-70">{isAr ? 'عنوان البدء (Offset)' : 'Flash Offset'}</span>
                  <div className="flex gap-1">
                    <input
                      type="text"
                      value={offsetHex}
                      onChange={(e) => setOffsetHex(e.target.value)}
                      dir="ltr"
                      className={`min-w-0 flex-1 min-h-[34px] rounded-lg studio-inset border px-2.5 font-mono-tech text-xs focus:outline-none ${
                        validOffset ? 'border-[var(--border-subtle)] focus:border-[var(--accent-primary)]' : 'border-red-500'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setOffsetHex(offsetHex === '0x0' ? '0x10000' : '0x0')}
                      title={isAr ? 'تبديل بين 0x0 و 0x10000' : 'Toggle 0x0 / 0x10000'}
                      className="px-2 rounded-lg studio-elevated border border-[var(--border-subtle)] font-mono-tech text-[10.5px] shrink-0"
                    >
                      {offsetHex === '0x0' ? '0x10000' : '0x0'}
                    </button>
                  </div>
                </label>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer select-none opacity-85">
                <input
                  type="checkbox"
                  checked={eraseAll}
                  onChange={(e) => setEraseAll(e.target.checked)}
                  className="accent-[var(--accent-primary)]"
                />
                <span>{isAr ? 'مسح كامل ذاكرة الفلاش قبل الكتابة (Erase All)' : 'Erase entire flash before writing'}</span>
              </label>

              <button
                type="button"
                disabled={!serialSupported || !binBytes || !validOffset || flashing}
                onClick={() => void handleFlashEsp()}
                className="min-h-[40px] w-full px-4 py-2 rounded-xl studio-accent-btn text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
              >
                {flashing ? <Loader2 className="w-4 h-4 animate-spin" /> : <HardDriveUpload className="w-4 h-4" />}
                <span>
                  {flashing
                    ? isAr
                      ? `جاري الرفع... ${flashPct}%`
                      : `Flashing... ${flashPct}%`
                    : isAr
                    ? `توصيل ورفع .bin عبر USB (${meta.label})`
                    : `Connect & Flash .bin (${meta.label})`}
                </span>
              </button>
            </>
          )}

          {pyCapable && (
            <button
              type="button"
              disabled={!serialSupported || flashing || !code.trim()}
              onClick={() => void handleUploadMicroPython()}
              className="min-h-[38px] w-full px-4 py-2 rounded-xl studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-45"
            >
              {flashing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Usb className="w-3.5 h-3.5 text-[var(--accent-primary)]" />}
              <span>
                {isAr
                  ? 'رفع main.py مباشرة (MicroPython Raw REPL)'
                  : 'Upload main.py directly (MicroPython Raw REPL)'}
              </span>
            </button>
          )}

          {!espCapable && !pyCapable && (
            <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 text-xs opacity-85 leading-relaxed">
              {isAr
                ? `لوحة ${meta.label} (${meta.chip}) تستخدم محمّل AVR (STK500). نزّل حزمة المشروع .zip وارفعها محلياً باستخدام arduino-cli أو PlatformIO أو Arduino IDE، ثم افتح شاشة السيريال بجانبها لمراقبة المخرجات.`
                : `${meta.label} (${meta.chip}) uses the AVR STK500 bootloader. Download the .zip bundle and flash with arduino-cli, PlatformIO, or Arduino IDE, then use the live WebSerial monitor beside it to inspect output.`}
            </div>
          )}

          {flashing && (
            <div className="space-y-1">
              <div className="h-2 rounded-full studio-inset overflow-hidden">
                <svg className="w-full h-full block" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
                  <rect width={flashPct} height="4" fill="var(--accent-primary)" />
                </svg>
              </div>
              <div className="text-[11px] font-mono-tech opacity-75 text-right tabular-nums">{flashPct}%</div>
            </div>
          )}

          {flashError && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 flex items-start gap-2 text-xs text-red-700 dark:text-red-200">
              <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
              <span className="break-words">{flashError}</span>
            </div>
          )}

          {flashResult && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <span>{isAr ? 'تم الرفع والتحقق من بصمة MD5 بنجاح' : 'Flashed & MD5 Verified on Chip'}</span>
              </div>
              <div className="font-mono-tech text-[11px] space-y-0.5 opacity-90 break-all" dir="ltr">
                <div>
                  Chip: {flashResult.chip}
                  {flashResult.flashSize ? ` · ${flashResult.flashSize}` : ''}
                  {flashResult.mac ? ` · ${flashResult.mac}` : ''}
                </div>
                <div>Written: {flashResult.bytesWritten.toLocaleString()} B</div>
                <div>MD5: {flashResult.chipMd5}</div>
              </div>
            </div>
          )}

          {pyResult && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <span>{isAr ? 'تم رفع main.py وإعادة تشغيل اللوحة' : 'main.py uploaded & board rebooted'}</span>
              </div>
              <div className="font-mono-tech text-[11px] opacity-85" dir="ltr">
                {pyResult.bytesWritten.toLocaleString()} B · MD5 {pyResult.md5}
              </div>
            </div>
          )}

          {flashLogs.length > 0 && (
            <div className="h-32 rounded-xl studio-inset border border-[var(--border-subtle)] p-2.5 overflow-y-auto font-mono-tech text-[11px] space-y-0.5" dir="ltr">
              {flashLogs.map((line, i) => (
                <div key={i} className={line.includes('ERROR:') ? 'text-red-500' : line.includes('MATCH VERIFIED') ? 'text-emerald-500' : 'opacity-85'}>
                  {line}
                </div>
              ))}
              <div ref={flashLogEndRef} />
            </div>
          )}
        </div>

        {/* Live WebSerial Monitor */}
        <div className="rounded-xl studio-surface border border-[var(--border-subtle)] p-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{isAr ? 'مراقب USB التسلسلي المباشر' : 'Live WebSerial Monitor'}</span>
              {monitorConnected && (
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" aria-label="Connected" />
              )}
            </h3>
            <div className="flex items-center gap-1.5">
              <select
                value={monitorBaud}
                disabled={monitorConnected}
                onChange={(e) => setMonitorBaud(Number(e.target.value))}
                className="min-h-[32px] rounded-lg studio-inset border border-[var(--border-subtle)] px-2 font-mono-tech text-[11px] disabled:opacity-50"
              >
                {MONITOR_BAUDS.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
              <button
                type="button"
                disabled={!serialSupported || flashing}
                onClick={() => void handleToggleMonitor()}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 border disabled:opacity-45 ${
                  monitorConnected
                    ? 'border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-300'
                    : 'studio-elevated border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                }`}
              >
                {monitorConnected ? <Unplug className="w-3.5 h-3.5" /> : <Plug className="w-3.5 h-3.5" />}
                <span>{monitorConnected ? (isAr ? 'فصل' : 'Disconnect') : isAr ? 'اتصال' : 'Connect'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMonitorLines([])}
                aria-label={isAr ? 'مسح السجل' : 'Clear log'}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg studio-inset border border-[var(--border-subtle)] opacity-75 hover:opacity-100"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {monitorStatus && (
            <div className="text-[11px] font-mono-tech opacity-70">{monitorStatus}</div>
          )}

          <div
            className="flex-1 min-h-[210px] max-h-[300px] rounded-xl studio-inset border border-[var(--border-subtle)] p-3 overflow-y-auto font-mono-tech text-xs space-y-1"
            dir="ltr"
          >
            {monitorLines.length === 0 ? (
              <div className="opacity-50">
                {isAr
                  ? 'صِل لوحة حقيقية عبر USB لمشاهدة رسائل Serial.println() الحية...'
                  : 'Connect a physical board over USB to inspect live Serial output...'}
              </div>
            ) : (
              monitorLines.map((line, i) => (
                <div key={i} className={line.startsWith('>') ? 'text-[var(--accent-primary)]' : 'text-emerald-600 dark:text-emerald-300 break-words'}>
                  {line}
                </div>
              ))
            )}
            <div ref={monitorEndRef} />
          </div>

          <form onSubmit={(e) => void handleSendMonitor(e)} className="flex gap-2">
            <input
              type="text"
              value={monitorCmd}
              disabled={!monitorConnected}
              onChange={(e) => setMonitorCmd(e.target.value)}
              placeholder={isAr ? 'إرسال أمر تسلسلي...' : 'Send serial command...'}
              className="flex-1 min-w-0 min-h-[36px] rounded-lg studio-inset border border-[var(--border-subtle)] px-3 font-mono-tech text-xs focus:outline-none focus:border-[var(--accent-primary)] disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!monitorConnected || !monitorCmd.trim()}
              className="min-h-[36px] px-3 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1.5 disabled:opacity-45 shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isAr ? 'إرسال' : 'Send'}</span>
            </button>
          </form>
        </div>
      </div>

      {/* CLI Commands (arduino-cli / esptool / PlatformIO) */}
      <div className="rounded-xl studio-surface border border-[var(--border-subtle)] overflow-hidden">
        <button
          type="button"
          onClick={() => setShowCliCommands((v) => !v)}
          className="w-full px-4 py-2.5 studio-elevated flex items-center justify-between text-xs font-semibold"
        >
          <span>{isAr ? 'أوامر التجميع والرفع (arduino-cli · esptool · PlatformIO)' : 'Build & Flash CLI Commands (arduino-cli · esptool · PlatformIO)'}</span>
          <span className="opacity-65">{showCliCommands ? (isAr ? 'إخفاء' : 'Hide') : isAr ? 'عرض' : 'Show'}</span>
        </button>
        {showCliCommands && (
          <div className="p-3.5 grid grid-cols-1 md:grid-cols-3 gap-3">
            {([
              ['arduino', 'arduino-cli', cliCommands.arduinoCli],
              ['esptool', espCapable ? 'esptool.py' : 'avrdude', cliCommands.esptool],
              ['pio', 'PlatformIO', cliCommands.platformio],
            ] as const).map(([key, label, cmd]) => (
              <div key={key} className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px] font-semibold">
                  <span>{label}</span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(key, cmd)}
                    className="px-2 py-0.5 rounded studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] flex items-center gap-1 font-normal"
                  >
                    {copiedKey === key ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedKey === key ? (isAr ? 'نُسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                  </button>
                </div>
                <pre className="font-mono-tech text-[10.5px] opacity-85 whitespace-pre-wrap break-all leading-relaxed" dir="ltr">
                  {cmd}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
