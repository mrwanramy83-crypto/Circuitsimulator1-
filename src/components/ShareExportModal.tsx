import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ClipboardCopy,
  Copy,
  Download,
  FileJson,
  FileUp,
  GitFork,
  Image as ImageIcon,
  Link2,
  Share2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import {
  buildGerberZipBytes,
  buildTonerTransferEtchPdf,
  exportKiCadPcbSexpr,
  exportSceneToGlb,
  exportSceneToStl,
  exportSpiceNetlist,
  importSpiceOrFritzingText,
} from '../engine/fabExport';
import {
  buildShareUrl,
  composeCleanShareScreenshotPng,
  copyPngBlobToClipboard,
  downloadPngBlob,
  encodeProjectToShareToken,
  parseImportedCircuitInput,
  PngExportResult,
  serializeCircuitJson,
  slugifyFilename,
} from '../engine/shareExport';
import { CircuitProject } from '../types/circuit';
import { StudioLang, StudioWorkspaceMode } from '../types/studio';

interface ShareExportModalProps {
  open: boolean;
  project: CircuitProject;
  workspaceView: StudioWorkspaceMode;
  lang?: StudioLang;
  onExportBreadboardPng: (targetLongEdgePx: number) => Promise<PngExportResult>;
  onGetSceneRoot?: () => THREE.Group | null;
  onImportProject: (imported: CircuitProject) => void;
  onForkProject?: () => void;
  onClose: () => void;
}

function downloadBinaryBlob(filename: string, data: BlobPart, mime: string) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export const ShareExportModal: React.FC<ShareExportModalProps> = ({
  open,
  project,
  workspaceView,
  lang = 'en',
  onExportBreadboardPng,
  onGetSceneRoot,
  onImportProject,
  onForkProject,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const [activeTab, setActiveTab] = useState<'share' | 'import'>('share');
  const [pngRes, setPngRes] = useState<2560 | 3840>(2560);
  const [includeShareFrame, setIncludeShareFrame] = useState(true);
  const [shareFrameTheme, setShareFrameTheme] = useState<'studio' | 'light'>('studio');
  const [exportingPng, setExportingPng] = useState(false);
  const [pngStatus, setPngStatus] = useState<string | null>(null);
  const [pngError, setPngError] = useState<string | null>(null);
  const [capturedPng, setCapturedPng] = useState<{
    result: PngExportResult;
    previewUrl: string;
  } | null>(null);
  const [copiedImage, setCopiedImage] = useState(false);

  const [shareUrl, setShareUrl] = useState('');
  const [copiedTarget, setCopiedTarget] = useState<'url' | 'json' | null>(null);
  const [appliedToBar, setAppliedToBar] = useState(false);
  const [jsonSavedFlash, setJsonSavedFlash] = useState(false);

  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [stagedFileCircuit, setStagedFileCircuit] = useState<{
    filename: string;
    sizeKb: number;
    circuit: CircuitProject;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const jsonString = useMemo(
    () => (open ? serializeCircuitJson(project, false) : ''),
    [open, project]
  );

  useEffect(() => {
    return () => {
      if (capturedPng?.previewUrl) {
        URL.revokeObjectURL(capturedPng.previewUrl);
      }
    };
  }, [capturedPng]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPngStatus(null);
    setPngError(null);
    setAppliedToBar(false);
    setImportError(null);
    setStagedFileCircuit(null);
    setCapturedPng((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });

    void encodeProjectToShareToken(project).then((token) => {
      if (!cancelled) {
        setShareUrl(buildShareUrl(token));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, project]);

  if (!open) return null;

  const t = {
    title: isAr ? 'حفظ وتصدير ومشاركة الدارة' : 'Export, Import & Share Circuit',
    exportTab: isAr ? 'حفظ لقطة وملف JSON / CAD' : 'Save, Screenshot & CAD',
    importTab: isAr ? 'استيراد من الجهاز / رابط' : 'Load File / Import',
    partsLabel: isAr ? 'قطعة' : 'parts',
    wiresLabel: isAr ? 'سلك' : 'wires',
    saveJsonTitle: isAr ? 'حفظ تصميم اللوحة (.json)' : 'Save Breadboard Layout (.json)',
    saveJsonDesc: isAr
      ? 'احفظ جميع القطع والأسلاك وإعدادات البوردة في ملف JSON قابل لإعادة الفتح والمشاركة.'
      : 'Download complete circuit layout, components, wires, and board setup as a portable JSON file.',
    downloadJsonBtn: isAr ? 'تنزيل ملف الدارة (.json)' : 'Save Layout (.json)',
    loadFromDeviceQuick: isAr ? 'فتح ملف من الجهاز...' : 'Load .json from Device',
    screenshotTitle: isAr ? 'تصوير نظيف للوحة (PNG)' : 'Clean Canvas Screenshot (PNG)',
    screenshotDesc: isAr
      ? 'التقاط صورة نقية وعالية الدقة بدون أي قوائم أو إشارات تحويم لمشاركتها مع الأصدقاء والمعلمين.'
      : 'Captures a distraction-free high-res image (no hover rings or tool overlays) ideal for sharing.',
    framedCard: isAr ? 'بطاقة مشاركة بعنوان' : 'Title Card Frame',
    rawCanvas: isAr ? 'اللوحة فقط' : 'Raw Canvas',
    captureBtn: isAr ? 'التقاط وتنزيل الصورة (.png)' : 'Capture & Download PNG',
    previewOnlyBtn: isAr ? 'معاينة ونسخ' : 'Preview & Copy',
    copyImgBtn: isAr ? 'نسخ الصورة' : 'Copy Image',
    copiedImgBtn: isAr ? 'تم نسخ الصورة!' : 'Image Copied!',
    dropTitle: isAr ? 'اسحب ملف الدارة هنا أو اختر من جهازك' : 'Drop circuit file here or browse device storage',
    dropHint: isAr
      ? 'يدعم ملفات .json و SPICE (.cir) و Fritzing (.fzz / .txt)'
      : 'Supports Maro Lab .json, SPICE netlists (.cir), and Fritzing (.fzz / .txt)',
    browseBtn: isAr ? 'اختيار ملف من الجهاز' : 'Choose File from Device',
    loadStagedBtn: isAr ? 'تحميل الدارة على اللوحة الآن' : 'Load Circuit onto Breadboard',
  };

  const handleCopy = async (text: string, target: 'url' | 'json') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((cur) => (cur === target ? null : cur));
      }, 2000);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((cur) => (cur === target ? null : cur));
      }, 2000);
    }
  };

  const handleApplyToAddressBar = () => {
    if (!shareUrl || typeof window === 'undefined') return;
    const hashIdx = shareUrl.indexOf('#');
    if (hashIdx >= 0) {
      window.history.replaceState(null, '', shareUrl.slice(hashIdx));
      setAppliedToBar(true);
      window.setTimeout(() => setAppliedToBar(false), 2400);
    }
  };

  const captureCleanPng = async (alsoDownload: boolean) => {
    setExportingPng(true);
    setPngError(null);
    setPngStatus(null);
    try {
      const rawResult = await onExportBreadboardPng(pngRes);
      const finalResult = await composeCleanShareScreenshotPng(rawResult, project, {
        includeHeaderFrame: includeShareFrame,
        theme: shareFrameTheme,
        subtitle: `${project.components.length} ${t.partsLabel} · ${project.wires.length} ${t.wiresLabel} · ${workspaceView.toUpperCase()}`,
      });

      const previewUrl = URL.createObjectURL(finalResult.blob);
      setCapturedPng((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return { result: finalResult, previewUrl };
      });

      if (alsoDownload) {
        downloadPngBlob(finalResult.blob, project.name, includeShareFrame ? 'share-card' : 'breadboard');
      }
      const sizeKb = Math.max(1, Math.round(finalResult.blob.size / 1024));
      setPngStatus(
        isAr
          ? `تم التقاط صورة ${finalResult.width} × ${finalResult.height} بكسل (${sizeKb} KB)`
          : `Captured ${finalResult.width} × ${finalResult.height} px PNG (${sizeKb} KB)`
      );
    } catch (err) {
      setPngError(
        err instanceof Error
          ? err.message
          : isAr
          ? 'تعذر التقاط صورة اللوحة'
          : 'Unable to capture breadboard PNG'
      );
    } finally {
      setExportingPng(false);
    }
  };

  const handleCopyCapturedPng = async () => {
    if (!capturedPng) return;
    const ok = await copyPngBlobToClipboard(capturedPng.result.blob);
    if (ok) {
      setCopiedImage(true);
      window.setTimeout(() => setCopiedImage(false), 2200);
    } else {
      setPngError(
        isAr
          ? 'نسخ الصور غير مدعوم في هذا المتصفح — استخدم زر التنزيل.'
          : 'Clipboard image copy is blocked in this browser — use Download PNG.'
      );
    }
  };

  const handleDownloadJson = () => {
    const pretty = serializeCircuitJson(project, true);
    const blob = new Blob([pretty], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugifyFilename(project.name)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setJsonSavedFlash(true);
    window.setTimeout(() => setJsonSavedFlash(false), 2200);
  };

  const decodeCircuitText = async (rawText: string, fallbackName = 'Imported Circuit'): Promise<CircuitProject | null> => {
    const parsed = await parseImportedCircuitInput(rawText);
    if (parsed) return parsed;
    const importedParts = importSpiceOrFritzingText(rawText);
    if (importedParts.length > 0) {
      return {
        version: 1,
        name: fallbackName,
        dualBoard: false,
        boardCount: 1,
        components: importedParts,
        wires: [],
      };
    }
    return null;
  };

  const handleFileSelected = async (file: File) => {
    setImportError(null);
    setStagedFileCircuit(null);
    try {
      const text = await file.text();
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported Circuit';
      const parsed = await decodeCircuitText(text, baseName);
      if (!parsed) {
        setImportError(
          isAr
            ? `تعذر قراءة الملف "${file.name}". تأكد أنه ملف Circuit JSON أو SPICE/Fritzing صالح.`
            : `Could not parse "${file.name}". Expected a valid Circuit JSON, SPICE (.cir), or Fritzing XML file.`
        );
        return;
      }
      setStagedFileCircuit({
        filename: file.name,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
        circuit: parsed,
      });
    } catch {
      setImportError(isAr ? 'فشل قراءة الملف من الجهاز.' : 'Failed to read file from device.');
    }
  };

  const handleImportSubmit = async () => {
    setImporting(true);
    setImportError(null);
    try {
      const parsed = await decodeCircuitText(importText, 'Imported SPICE / Fritzing Netlist');
      if (parsed) {
        onImportProject(parsed);
        setImportText('');
        onClose();
        return;
      }
      setImportError(
        isAr
          ? 'صيغة غير صالحة: أدخل رابط مشاركة أو JSON أو SPICE أو Fritzing XML.'
          : 'Invalid link, JSON, SPICE netlist, or Fritzing XML.'
      );
    } catch {
      setImportError(isAr ? 'تعذر فك تشفير بيانات الدارة.' : 'Failed to decode circuit data.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl studio-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">{t.title}</h2>
              <p className="text-[11px] opacity-65 truncate">
                {project.name} · {project.components.length} {t.partsLabel} · {project.wires.length}{' '}
                {t.wiresLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Export & Share modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl opacity-70 hover:opacity-100 studio-elevated shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 pt-3 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('share')}
            className={`flex-1 min-h-[38px] py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'share'
                ? 'studio-accent-btn'
                : 'studio-elevated border border-[var(--border-subtle)] opacity-80 hover:opacity-100'
            }`}
          >
            <Camera className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.exportTab}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`flex-1 min-h-[38px] py-2 px-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              activeTab === 'import'
                ? 'studio-accent-btn'
                : 'studio-elevated border border-[var(--border-subtle)] opacity-80 hover:opacity-100'
            }`}
          >
            <FileUp className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{t.importTab}</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5">
          {activeTab === 'share' ? (
            <>
              {/* 1. Save & Load Circuit Layout (.json) */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <FileJson className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold">{t.saveJsonTitle}</div>
                      <p className="text-[11px] opacity-70">{t.saveJsonDesc}</p>
                    </div>
                  </div>
                  <span className="font-mono-tech text-[10px] opacity-65 shrink-0">
                    {(jsonString.length / 1024).toFixed(1)} KB
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="py-2.5 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-amber-600 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {jsonSavedFlash ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {jsonSavedFlash
                        ? isAr
                          ? 'تم تنزيل الملف!'
                          : 'Saved .json!'
                        : t.downloadJsonBtn}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('import')}
                    className="py-2.5 px-3 rounded-lg studio-elevated hover:border-[var(--accent-primary)] border border-[var(--border-subtle)] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    <span>{t.loadFromDeviceQuick}</span>
                  </button>
                </div>
              </section>

              {/* 2. Clean High-Resolution Canvas Screenshot */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <Camera className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">{t.screenshotTitle}</div>
                      <p className="text-[11px] opacity-70">{t.screenshotDesc}</p>
                    </div>
                  </div>
                </div>

                {/* Screenshot Style & Resolution Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <div className="flex items-center gap-1 studio-surface p-0.5 rounded-lg border border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setIncludeShareFrame(true)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        includeShareFrame ? 'studio-accent-btn' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      {t.framedCard}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIncludeShareFrame(false)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        !includeShareFrame ? 'studio-accent-btn' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      {t.rawCanvas}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {includeShareFrame && (
                      <div className="flex items-center gap-0.5 studio-surface p-0.5 rounded-lg border border-[var(--border-subtle)]">
                        <button
                          type="button"
                          onClick={() => setShareFrameTheme('studio')}
                          className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                            shareFrameTheme === 'studio' ? 'studio-elevated text-cyan-400' : 'opacity-65'
                          }`}
                        >
                          Dark
                        </button>
                        <button
                          type="button"
                          onClick={() => setShareFrameTheme('light')}
                          className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                            shareFrameTheme === 'light' ? 'bg-slate-200 text-slate-900' : 'opacity-65'
                          }`}
                        >
                          Light
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-1 studio-surface p-0.5 rounded-lg border border-[var(--border-subtle)]">
                      {([2560, 3840] as const).map((res) => (
                        <button
                          key={res}
                          type="button"
                          onClick={() => setPngRes(res)}
                          className={`px-2 py-0.5 rounded-md font-mono-tech text-[11px] font-semibold transition-colors ${
                            pngRes === res ? 'studio-accent-btn' : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {res === 3840 ? '4K' : '2K'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exportingPng}
                    onClick={() => void captureCleanPng(true)}
                    className="flex-1 min-w-[180px] py-2.5 px-3 rounded-lg studio-accent-btn hover:opacity-90 disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {exportingPng
                        ? isAr
                          ? 'جاري التصوير...'
                          : 'Capturing Clean PNG...'
                        : `${t.captureBtn} (${pngRes === 3840 ? '4K' : '2K'})`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={exportingPng}
                    onClick={() => void captureCleanPng(false)}
                    className="py-2.5 px-3 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5"
                  >
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t.previewOnlyBtn}</span>
                  </button>
                </div>

                {capturedPng && (
                  <div className="rounded-xl studio-surface border border-[var(--border-subtle)] p-2.5 space-y-2">
                    <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-black/20">
                      <img
                        src={capturedPng.previewUrl}
                        alt={`${project.name} clean breadboard preview`}
                        className="w-full max-h-48 object-contain block"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono-tech opacity-75">
                        {capturedPng.result.width} × {capturedPng.result.height} px
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleCopyCapturedPng()}
                          className="px-2.5 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-emerald-500/60 font-semibold flex items-center gap-1"
                        >
                          {copiedImage ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <ClipboardCopy className="w-3.5 h-3.5 text-emerald-500" />
                          )}
                          <span>{copiedImage ? t.copiedImgBtn : t.copyImgBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadPngBlob(
                              capturedPng.result.blob,
                              project.name,
                              includeShareFrame ? 'share-card' : 'breadboard'
                            )
                          }
                          className="px-2.5 py-1 rounded-lg studio-accent-btn font-semibold flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PNG</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {pngStatus && (
                  <div className="text-[11px] font-mono-tech text-emerald-600 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
                    {pngStatus}
                  </div>
                )}
                {pngError && (
                  <div className="text-[11px] text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-2.5 py-1.5">
                    {pngError}
                  </div>
                )}
              </section>

              {/* 3. Unique Shareable URL */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span className="text-xs font-semibold">
                      {isAr ? 'رابط مشاركة مباشر' : 'Unique Shareable URL'}
                    </span>
                  </div>
                  <span className="font-mono-tech text-[10px] opacity-65">
                    {shareUrl ? `${shareUrl.length} chars` : 'Encoding...'}
                  </span>
                </div>

                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Shareable circuit URL"
                  className="w-full rounded-lg studio-surface border border-[var(--border-subtle)] px-2.5 py-2 font-mono-tech text-[11px] text-[var(--accent-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!shareUrl}
                    onClick={() => void handleCopy(shareUrl, 'url')}
                    className="flex-1 min-w-[140px] py-2 px-3 rounded-lg studio-accent-btn disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    {copiedTarget === 'url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTarget === 'url' ? 'Copied URL!' : isAr ? 'نسخ الرابط' : 'Copy Share URL'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!shareUrl}
                    onClick={handleApplyToAddressBar}
                    className="py-2 px-3 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-xs font-medium flex items-center gap-1.5"
                  >
                    {appliedToBar ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
                    <span>{appliedToBar ? 'Updated URL Bar' : 'Sync URL'}</span>
                  </button>
                  {onForkProject && (
                    <button
                      type="button"
                      onClick={() => {
                        onForkProject();
                        onClose();
                      }}
                      className="py-2 px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-600 dark:text-amber-200 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <GitFork className="w-3.5 h-3.5" />
                      <span>{isAr ? 'نسخة مستقلة' : 'Fork Copy'}</span>
                    </button>
                  )}
                </div>
              </section>

              {/* 4. PCB Fabrication, 3D Mesh (.GLB/.STL) & ECAD Netlists */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="text-xs font-semibold">
                  {isAr ? 'تصنيع PCB ونماذج 3D والشبكات' : 'CAD, Fabrication & 3D Mesh Exports'}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      const { bytes } = buildGerberZipBytes(project);
                      downloadBinaryBlob(`${slugifyFilename(project.name)}-gerbers.zip`, bytes.buffer as ArrayBuffer, 'application/zip');
                    }}
                    className="py-2 px-2.5 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-emerald-600 dark:text-emerald-300 font-semibold"
                  >
                    Gerber ZIP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const bytes = buildTonerTransferEtchPdf(project, true);
                      downloadBinaryBlob(`${slugifyFilename(project.name)}-etch-1to1.pdf`, bytes.buffer as ArrayBuffer, 'application/pdf');
                    }}
                    className="py-2 px-2.5 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-amber-600 dark:text-amber-300 font-semibold"
                  >
                    1:1 Etch PDF
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const root = onGetSceneRoot?.();
                      if (!root) {
                        setPngError('Switch to 3D View to export 3D .GLB model.');
                        return;
                      }
                      const buf = await exportSceneToGlb(root);
                      downloadBinaryBlob(`${slugifyFilename(project.name)}.glb`, buf, 'model/gltf-binary');
                    }}
                    className="py-2 px-2.5 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-[var(--accent-primary)] font-semibold"
                  >
                    3D Model (.GLB)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const root = onGetSceneRoot?.();
                      if (!root) {
                        setPngError('Switch to 3D View to export 3D .STL mesh.');
                        return;
                      }
                      const buf = exportSceneToStl(root);
                      downloadBinaryBlob(`${slugifyFilename(project.name)}.stl`, buf, 'model/stl');
                    }}
                    className="py-2 px-2.5 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-sky-600 dark:text-sky-300 font-semibold"
                  >
                    3D Print (.STL)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const cir = exportSpiceNetlist(project);
                      downloadBinaryBlob(`${slugifyFilename(project.name)}.cir`, cir, 'text/plain');
                    }}
                    className="py-2 px-2.5 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] font-semibold"
                  >
                    SPICE (.CIR)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const kicad = exportKiCadPcbSexpr(project);
                      downloadBinaryBlob(`${slugifyFilename(project.name)}.kicad_pcb`, kicad, 'text/plain');
                    }}
                    className="py-2 px-2.5 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] font-semibold"
                  >
                    KiCad (.kicad_pcb)
                  </button>
                </div>
              </section>

              {/* 5. Raw JSON String Inspector */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    {isAr ? 'نص JSON الخام للنسخ السريع' : 'Circuit JSON String'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(jsonString, 'json')}
                    className="px-2.5 py-1 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-[11px] font-semibold flex items-center gap-1"
                  >
                    {copiedTarget === 'json' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedTarget === 'json' ? 'Copied JSON!' : isAr ? 'نسخ JSON' : 'Copy JSON'}</span>
                  </button>
                </div>
                <textarea
                  readOnly
                  rows={2}
                  value={jsonString}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Circuit JSON string"
                  className="w-full rounded-lg studio-surface border border-[var(--border-subtle)] px-2.5 py-1.5 font-mono-tech text-[10.5px] opacity-80 resize-none focus:outline-none"
                />
              </section>
            </>
          ) : (
            <>
              {/* Load Existing File from Device Storage */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,.cir,.spice,.fzz,.txt,application/json,text/plain"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileSelected(file);
                    e.target.value = '';
                  }}
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleFileSelected(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`rounded-xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors space-y-2 ${
                    isDraggingFile
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                      : 'border-[var(--border-subtle)] studio-surface hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <div className="mx-auto w-10 h-10 rounded-full studio-elevated border border-[var(--border-subtle)] flex items-center justify-center">
                    <FileUp className="w-5 h-5 text-[var(--accent-primary)]" />
                  </div>
                  <div className="text-xs font-semibold">{t.dropTitle}</div>
                  <p className="text-[11px] opacity-70">{t.dropHint}</p>
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t.browseBtn}</span>
                    </span>
                  </div>
                </div>

                {stagedFileCircuit && (
                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/40 p-3 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{stagedFileCircuit.circuit.name}</span>
                        </div>
                        <div className="text-[11px] font-mono-tech opacity-80 mt-0.5">
                          {stagedFileCircuit.filename} ({stagedFileCircuit.sizeKb} KB) ·{' '}
                          {stagedFileCircuit.circuit.components.length} {t.partsLabel} ·{' '}
                          {stagedFileCircuit.circuit.wires.length} {t.wiresLabel}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStagedFileCircuit(null)}
                        className="p-1 rounded hover:bg-black/15"
                        aria-label="Discard loaded file preview"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onImportProject(stagedFileCircuit.circuit);
                        setStagedFileCircuit(null);
                        onClose();
                      }}
                      className="w-full py-2.5 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                    >
                      <Check className="w-4 h-4" />
                      <span>{t.loadStagedBtn}</span>
                    </button>
                  </div>
                )}
              </section>

              {/* Paste Link, JSON, SPICE, or Fritzing XML */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-3">
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold">
                    {isAr
                      ? 'أو الصق رابط مشاركة / JSON / SPICE'
                      : 'Or Paste Share URL, JSON, SPICE, or Fritzing XML'}
                  </h3>
                  <p className="text-[11px] opacity-70">
                    {isAr ? (
                      'يقبل روابط #c=... أو نصوص JSON أو SPICE (.cir) أو Fritzing XML.'
                    ) : (
                      <>
                        Accepts links (<span className="font-mono-tech">#c=...</span>), JSON, SPICE netlists (
                        <span className="font-mono-tech">.cir</span>), or Fritzing{' '}
                        <span className="font-mono-tech">.fzz</span> XML.
                      </>
                    )}
                  </p>
                </div>

                <textarea
                  rows={5}
                  value={importText}
                  onChange={(e) => {
                    setImportText(e.target.value);
                    if (importError) setImportError(null);
                  }}
                  placeholder="Paste #c=... link, JSON, R1 N1 N2 330, or Fritzing XML..."
                  className="w-full rounded-lg studio-surface border border-[var(--border-subtle)] p-2.5 font-mono-tech text-[11px] placeholder:opacity-50 focus:outline-none focus:border-amber-500"
                />

                {importError && (
                  <div className="text-[11px] text-red-500 bg-red-500/10 border border-red-500/30 rounded-lg px-2.5 py-2">
                    {importError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={importing || !importText.trim()}
                  onClick={() => void handleImportSubmit()}
                  className="w-full py-2.5 px-3 rounded-lg studio-accent-btn disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {importing
                      ? isAr
                        ? 'جاري استيراد الدارة...'
                        : 'Decoding Circuit...'
                      : isAr
                      ? 'استيراد وتشغيل الدارة'
                      : 'Import & Load Circuit'}
                  </span>
                </button>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
