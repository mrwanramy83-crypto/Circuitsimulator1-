import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  FileJson,
  GitFork,
  Link2,
  Share2,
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
  downloadPngBlob,
  encodeProjectToShareToken,
  parseImportedCircuitInput,
  PngExportResult,
  serializeCircuitJson,
  slugifyFilename,
} from '../engine/shareExport';
import { CircuitProject } from '../types/circuit';
import { StudioWorkspaceMode } from '../types/studio';

interface ShareExportModalProps {
  open: boolean;
  project: CircuitProject;
  workspaceView: StudioWorkspaceMode;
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
  a.click();
  URL.revokeObjectURL(url);
}

export const ShareExportModal: React.FC<ShareExportModalProps> = ({
  open,
  project,
  workspaceView,
  onExportBreadboardPng,
  onGetSceneRoot,
  onImportProject,
  onForkProject,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'share' | 'import'>('share');
  const [pngRes, setPngRes] = useState<2560 | 3840>(3840);
  const [exportingPng, setExportingPng] = useState(false);
  const [pngStatus, setPngStatus] = useState<string | null>(null);
  const [pngError, setPngError] = useState<string | null>(null);

  const [shareUrl, setShareUrl] = useState('');
  const [copiedTarget, setCopiedTarget] = useState<'url' | 'json' | null>(null);
  const [appliedToBar, setAppliedToBar] = useState(false);

  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const jsonString = useMemo(
    () => (open ? serializeCircuitJson(project, false) : ''),
    [open, project]
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPngStatus(null);
    setPngError(null);
    setAppliedToBar(false);
    setImportError(null);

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

  const handleCopy = async (text: string, target: 'url' | 'json') => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(target);
      window.setTimeout(() => {
        setCopiedTarget((cur) => (cur === target ? null : cur));
      }, 2000);
    } catch {
      // Fallback selection copy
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

  const handleExportPng = async () => {
    setExportingPng(true);
    setPngError(null);
    setPngStatus(null);
    try {
      const result = await onExportBreadboardPng(pngRes);
      downloadPngBlob(result.blob, project.name);
      const sizeKb = Math.max(1, Math.round(result.blob.size / 1024));
      setPngStatus(`Saved ${result.width} × ${result.height} px PNG (${sizeKb} KB)`);
    } catch (err) {
      setPngError(err instanceof Error ? err.message : 'Unable to capture breadboard PNG');
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadJson = () => {
    const pretty = serializeCircuitJson(project, true);
    const blob = new Blob([pretty], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugifyFilename(project.name)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportSubmit = async () => {
    setImporting(true);
    setImportError(null);
    try {
      const parsed = await parseImportedCircuitInput(importText);
      if (parsed) {
        onImportProject(parsed);
        setImportText('');
        onClose();
        return;
      }
      // Fallback: check SPICE netlist or Fritzing XML
      const importedParts = importSpiceOrFritzingText(importText);
      if (importedParts.length > 0) {
        onImportProject({
          version: 1,
          name: 'Imported SPICE / Fritzing Netlist',
          dualBoard: false,
          boardCount: 1,
          components: importedParts,
          wires: [],
        });
        setImportText('');
        onClose();
        return;
      }
      setImportError('Invalid link, JSON, SPICE netlist, or Fritzing XML.');
    } catch {
      setImportError('Failed to decode circuit data.');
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
        className="w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl studio-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">Export &amp; Share Circuit</h2>
              <p className="text-[11px] opacity-65 truncate">
                {project.name} · {project.components.length} parts · {project.wires.length} wires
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
            <span className="truncate">Export / CAD / Share</span>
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
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Import URL / JSON / SPICE</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {activeTab === 'share' ? (
            <>
              {/* 1. High-Resolution PNG Export */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Camera className="w-4 h-4 text-emerald-500" />
                    <span className="text-xs font-semibold">High-Resolution Breadboard PNG</span>
                  </div>
                  <div className="flex items-center gap-1 studio-surface p-0.5 rounded-lg border border-[var(--border-subtle)]">
                    {([2560, 3840] as const).map((res) => (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setPngRes(res)}
                        className={`px-2 py-0.5 rounded-md font-mono-tech text-[11px] font-semibold transition-colors ${
                          pngRes === res
                            ? 'studio-accent-btn'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                      >
                        {res === 3840 ? '4K' : '2K'}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={exportingPng}
                  onClick={handleExportPng}
                  className="w-full py-2.5 px-3 rounded-lg studio-accent-btn hover:opacity-90 disabled:opacity-50 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {exportingPng
                      ? 'Rendering High-Res PNG...'
                      : `Export Breadboard PNG (${pngRes === 3840 ? '4K · 3840px' : '2K · 2560px'})`}
                  </span>
                </button>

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

              {/* 2. PCB Fabrication, 3D Mesh (.GLB/.STL) & ECAD Netlists */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="text-xs font-semibold">CAD, Fabrication &amp; 3D Mesh Exports</div>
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

              {/* 3. Unique Shareable URL */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span className="text-xs font-semibold">Unique Shareable URL</span>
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
                    <span>{copiedTarget === 'url' ? 'Copied URL!' : 'Copy Share URL'}</span>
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
                      <span>Fork Copy</span>
                    </button>
                  )}
                </div>
              </section>

              {/* 4. Shareable JSON String */}
              <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileJson className="w-4 h-4 text-amber-500" />
                    <span className="text-xs font-semibold">Circuit JSON String</span>
                  </div>
                  <span className="font-mono-tech text-[10px] opacity-65">
                    {(jsonString.length / 1024).toFixed(1)} KB
                  </span>
                </div>

                <textarea
                  readOnly
                  rows={3}
                  value={jsonString}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label="Circuit JSON string"
                  className="w-full rounded-lg studio-surface border border-[var(--border-subtle)] px-2.5 py-2 font-mono-tech text-[11px] opacity-85 resize-none focus:outline-none focus:border-amber-500"
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopy(jsonString, 'json')}
                    className="flex-1 py-2 px-3 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    {copiedTarget === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedTarget === 'json' ? 'Copied JSON!' : 'Copy JSON String'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="py-2 px-3 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-xs font-medium flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-amber-500" />
                    <span>.json</span>
                  </button>
                </div>
              </section>
            </>
          ) : (
            <section className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-3">
              <div className="space-y-1">
                <h3 className="text-xs font-semibold">Paste Share URL, JSON, SPICE, or Fritzing XML</h3>
                <p className="text-[11px] opacity-70">
                  Accepts ProtoLab links (<span className="font-mono-tech">#c=...</span>), JSON, SPICE netlists (<span className="font-mono-tech">.cir</span>), or Fritzing <span className="font-mono-tech">.fzz</span> XML.
                </p>
              </div>

              <textarea
                rows={7}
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
                <span>{importing ? 'Decoding Circuit...' : 'Import & Load Circuit'}</span>
              </button>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
