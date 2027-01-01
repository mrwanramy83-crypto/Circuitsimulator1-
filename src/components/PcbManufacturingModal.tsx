import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  Layers,
  Printer,
  X,
} from 'lucide-react';
import { createZipArchive } from '../engine/fabExport';
import {
  computeDrillChartData,
  generateDrillChartCsv,
  generateDrillChartPdf,
  generateDrillChartSvg,
  generateExcellonDrillFile,
  generateManufacturingFiles,
  GerberExportOptions,
  GerberLayerKey,
  getDrillToolColor,
  matchesPourNet,
  slugifyPcbName,
} from '../engine/pcbFabGerber';
import { getAllWorldPads, getPcbFootprintSpec, PCB_MASK_PALETTE, PcbDrcIssue } from '../engine/pcb';
import { CircuitProject, PcbDesign } from '../types/circuit';

interface PcbManufacturingModalProps {
  open: boolean;
  onClose: () => void;
  project: CircuitProject;
  pcb: PcbDesign;
  drcIssues: PcbDrcIssue[];
}

type ModalTab = 'gerber' | 'drill' | 'preview';

function triggerDownload(filename: string, content: string | Uint8Array, mime: string) {
  const blob =
    typeof content === 'string'
      ? new Blob([content], { type: mime })
      : new Blob([content.slice().buffer as ArrayBuffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 2500);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

const DrillSymbolIcon: React.FC<{ symbolIndex: number; color: string; size?: number }> = ({
  symbolIndex,
  color,
  size = 18,
}) => {
  const s = 6.2;
  const cx = 10;
  const cy = 10;
  const idx = symbolIndex % 8;
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" className="shrink-0">
      {idx === 0 && (
        <>
          <circle cx={cx} cy={cy} r={s} fill="none" stroke={color} strokeWidth="1.6" />
          <line x1={cx - s * 1.25} y1={cy} x2={cx + s * 1.25} y2={cy} stroke={color} strokeWidth="1.4" />
          <line x1={cx} y1={cy - s * 1.25} x2={cx} y2={cy + s * 1.25} stroke={color} strokeWidth="1.4" />
        </>
      )}
      {idx === 1 && (
        <>
          <rect x={cx - s} y={cy - s} width={s * 2} height={s * 2} fill="none" stroke={color} strokeWidth="1.6" />
          <circle cx={cx} cy={cy} r={1.6} fill={color} />
        </>
      )}
      {idx === 2 && (
        <>
          <circle cx={cx} cy={cy} r={s * 0.92} fill="none" stroke={color} strokeWidth="1.2" />
          <line x1={cx - s} y1={cy - s} x2={cx + s} y2={cy + s} stroke={color} strokeWidth="1.6" />
          <line x1={cx + s} y1={cy - s} x2={cx - s} y2={cy + s} stroke={color} strokeWidth="1.6" />
        </>
      )}
      {idx === 3 && (
        <polygon
          points={`${cx},${cy - s * 1.1} ${cx + s * 1.05},${cy + s * 0.85} ${cx - s * 1.05},${cy + s * 0.85}`}
          fill="none"
          stroke={color}
          strokeWidth="1.6"
        />
      )}
      {idx === 4 && (
        <polygon
          points={`${cx},${cy - s * 1.12} ${cx + s * 1.12},${cy} ${cx},${cy + s * 1.12} ${cx - s * 1.12},${cy}`}
          fill="none"
          stroke={color}
          strokeWidth="1.6"
        />
      )}
      {idx === 5 && (
        <>
          <circle cx={cx} cy={cy} r={s} fill="none" stroke={color} strokeWidth="1.6" />
          <line x1={cx - s * 0.72} y1={cy - s * 0.72} x2={cx + s * 0.72} y2={cy + s * 0.72} stroke={color} strokeWidth="1.4" />
          <line x1={cx + s * 0.72} y1={cy - s * 0.72} x2={cx - s * 0.72} y2={cy + s * 0.72} stroke={color} strokeWidth="1.4" />
        </>
      )}
      {idx === 6 && (
        <>
          <polygon
            points={Array.from({ length: 6 }, (_, k) => {
              const a = (Math.PI / 3) * k - Math.PI / 6;
              return `${(cx + Math.cos(a) * s * 1.05).toFixed(2)},${(cy + Math.sin(a) * s * 1.05).toFixed(2)}`;
            }).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth="1.6"
          />
          <circle cx={cx} cy={cy} r={1.6} fill={color} />
        </>
      )}
      {idx === 7 && (
        <polygon
          points={`${cx - s},${cy - s} ${cx + s},${cy - s} ${cx - s},${cy + s} ${cx + s},${cy + s}`}
          fill="none"
          stroke={color}
          strokeWidth="1.6"
        />
      )}
    </svg>
  );
};

export const PcbManufacturingModal: React.FC<PcbManufacturingModalProps> = ({
  open,
  onClose,
  project,
  pcb,
  drcIssues,
}) => {
  const [tab, setTab] = useState<ModalTab>('gerber');
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedLayers, setSelectedLayers] = useState<Record<GerberLayerKey, boolean>>({
    F_Cu: true,
    B_Cu: true,
    F_Mask: true,
    B_Mask: true,
    F_Silk: true,
    F_Paste: true,
    B_Paste: false,
    Edge_Cuts: true,
    PTH_Drill: true,
    NPTH_Drill: true,
    Drill_Chart_SVG: true,
    Drill_Chart_PDF: true,
    Drill_Chart_CSV: true,
    CPL_CSV: true,
    Fab_Readme: true,
  });
  const [maskExpansionMm, setMaskExpansionMm] = useState<number>(0.1);
  const [tentVias, setTentVias] = useState<boolean>(true);
  const [includeCopperPour, setIncludeCopperPour] = useState<boolean>(true);
  const [combineDrills, setCombineDrills] = useState<boolean>(false);
  const [boardThicknessMm, setBoardThicknessMm] = useState<0.8 | 1.0 | 1.2 | 1.6 | 2.0>(1.6);
  const [copperOz, setCopperOz] = useState<1 | 2>(1);

  const [previewMask, setPreviewMask] = useState({
    topCu: true,
    botCu: true,
    mask: true,
    silk: true,
    drills: true,
    outline: true,
    pour: true,
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(id);
  }, [notice]);

  const exportOptions: GerberExportOptions = useMemo(
    () => ({
      layers: selectedLayers,
      maskExpansionMm,
      tentVias,
      includeCopperPour,
      combineDrills,
      boardThicknessMm,
      copperOz,
      drcIssues,
    }),
    [selectedLayers, maskExpansionMm, tentVias, includeCopperPour, combineDrills, boardThicknessMm, copperOz, drcIssues]
  );

  const projectWithPcb = useMemo(() => ({ ...project, pcb }), [project, pcb]);
  const baseName = useMemo(() => slugifyPcbName(pcb.boardTitle || project.name || 'board'), [pcb.boardTitle, project.name]);

  const { files, chart } = useMemo(
    () => generateManufacturingFiles(projectWithPcb, exportOptions),
    [projectWithPcb, exportOptions]
  );

  const drillChartData = useMemo(
    () => computeDrillChartData(projectWithPcb, pcb, exportOptions),
    [projectWithPcb, pcb, exportOptions]
  );

  const drillChartSvg = useMemo(() => generateDrillChartSvg(drillChartData), [drillChartData]);
  const drillChartDataUrl = useMemo(
    () => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(drillChartSvg)}`,
    [drillChartSvg]
  );

  const { pads, netInfo } = useMemo(() => getAllWorldPads(pcb, project), [pcb, project]);
  const compMap = useMemo(() => new Map(project.components.map((c) => [c.id, c])), [project.components]);
  const maskPalette = PCB_MASK_PALETTE[pcb.solderMask];

  if (!open || typeof document === 'undefined') return null;

  const errCount = drcIssues.filter((i) => i.severity === 'error').length;
  const warnCount = drcIssues.filter((i) => i.severity === 'warning').length;
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);

  const handleDownloadZip = () => {
    const zipBytes = createZipArchive(files.map((f) => ({ name: f.filename, content: f.content })));
    const zipName = `${baseName}-gerbers-fab.zip`;
    triggerDownload(zipName, zipBytes, 'application/zip');
    setNotice(`Downloaded ${zipName} (${files.length} files)`);
  };

  const handlePrintDrillChart = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument;
    if (doc) {
      doc.open();
      doc.write(
        `<!doctype html><html><head><title>${baseName} Drill Chart</title><style>body{margin:12mm;background:#fff;display:flex;justify-content:center;}svg{max-width:100%;height:auto;}</style></head><body>${drillChartSvg}</body></html>`
      );
      doc.close();
      setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        setTimeout(() => iframe.remove(), 1200);
      }, 150);
    } else {
      iframe.remove();
    }
  };

  const layerChecklist: Array<{ key: GerberLayerKey; label: string; ext: string }> = [
    { key: 'F_Cu', label: 'Top Copper', ext: '.gtl' },
    { key: 'B_Cu', label: 'Bottom Copper', ext: '.gbl' },
    { key: 'F_Mask', label: 'Top Solder Mask', ext: '.gts' },
    { key: 'B_Mask', label: 'Bottom Solder Mask', ext: '.gbs' },
    { key: 'F_Silk', label: 'Top Silkscreen', ext: '.gto' },
    { key: 'F_Paste', label: 'Top Paste Stencil', ext: '.gtp' },
    { key: 'B_Paste', label: 'Bottom Paste Stencil', ext: '.gbp' },
    { key: 'Edge_Cuts', label: 'Board Outline', ext: '.gm1' },
    { key: 'PTH_Drill', label: 'PTH Excellon Drill', ext: '.drl' },
    { key: 'NPTH_Drill', label: 'NPTH Mounting Holes', ext: '.drl' },
    { key: 'Drill_Chart_SVG', label: 'Drill Drawing Chart', ext: '.svg' },
    { key: 'Drill_Chart_PDF', label: 'Drill Chart PDF', ext: '.pdf' },
    { key: 'Drill_Chart_CSV', label: 'Drill Schedule Table', ext: '.csv' },
    { key: 'CPL_CSV', label: 'Pick & Place Centroid', ext: '.csv' },
    { key: 'Fab_Readme', label: 'Manufacturing Notes', ext: '.txt' },
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="PCB Gerber and Drill Chart Export"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-2xl studio-surface border border-[var(--border-subtle)] text-[var(--text-primary)] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-semibold tracking-tight truncate">
              Manufacturing Export — Gerber &amp; Drill Charts
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5 tabular-nums">
              <span className="truncate">{chart.boardTitle}</span>
              <span aria-hidden="true">·</span>
              <span>{chart.widthMm.toFixed(1)} × {chart.heightMm.toFixed(1)} mm</span>
              <span aria-hidden="true">·</span>
              <span>{chart.totalHoles} holes ({chart.totalPth} PTH / {chart.totalNpth} NPTH)</span>
              <span aria-hidden="true">·</span>
              <span>RS-274X &amp; Excellon 2</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export dialog"
            className="p-2 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:opacity-90 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs & DRC Summary */}
        <div className="px-5 py-2.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0 studio-inset">
          <div className="flex items-center gap-1 p-1 rounded-lg studio-surface border border-[var(--border-subtle)]">
            {(
              [
                ['gerber', 'Gerber & ZIP', FileArchive],
                ['drill', 'Drill Chart', FileSpreadsheet],
                ['preview', 'Layer Preview', Layers],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  tab === id
                    ? 'studio-accent-btn font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs tabular-nums">
            {errCount === 0 && warnCount === 0 ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                DRC Clean · Ready for Fabrication
              </span>
            ) : (
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  errCount > 0 ? 'text-rose-500' : 'text-amber-500'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                {errCount} errors · {warnCount} warnings
              </span>
            )}
          </div>
        </div>

        {/* Main Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          {tab === 'gerber' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Manufacturing Options */}
              <div className="lg:col-span-5 space-y-4">
                <div>
                  <h3 className="text-xs font-semibold text-[var(--text-primary)] mb-2.5">
                    Fabrication Specifications
                  </h3>
                  <div className="space-y-2.5 text-xs">
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span className="text-[var(--text-secondary)] block">Board Thickness</span>
                        <select
                          value={boardThicknessMm}
                          onChange={(e) => setBoardThicknessMm(Number(e.target.value) as 0.8 | 1.0 | 1.2 | 1.6 | 2.0)}
                          className="w-full rounded-lg studio-inset border border-[var(--border-subtle)] px-2.5 py-1.5 font-mono-tech"
                        >
                          <option value={0.8}>0.8 mm</option>
                          <option value={1.0}>1.0 mm</option>
                          <option value={1.2}>1.2 mm</option>
                          <option value={1.6}>1.6 mm (Std)</option>
                          <option value={2.0}>2.0 mm</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[var(--text-secondary)] block">Copper Weight</span>
                        <select
                          value={copperOz}
                          onChange={(e) => setCopperOz(Number(e.target.value) as 1 | 2)}
                          className="w-full rounded-lg studio-inset border border-[var(--border-subtle)] px-2.5 py-1.5 font-mono-tech"
                        >
                          <option value={1}>1 oz (35 µm)</option>
                          <option value={2}>2 oz (70 µm)</option>
                        </select>
                      </label>
                    </div>

                    <label className="block space-y-1">
                      <span className="flex items-center justify-between text-[var(--text-secondary)]">
                        <span>Solder Mask Expansion</span>
                        <span className="font-mono-tech text-[var(--text-primary)] tabular-nums">
                          +{maskExpansionMm.toFixed(2)} mm
                        </span>
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={0.25}
                        step={0.025}
                        value={maskExpansionMm}
                        onChange={(e) => setMaskExpansionMm(Number(e.target.value))}
                        className="w-full accent-[var(--accent-primary)] h-1.5"
                      />
                    </label>

                    <div className="pt-1 space-y-2">
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span>Tent Vias (Cover with Solder Mask)</span>
                        <input
                          type="checkbox"
                          checked={tentVias}
                          onChange={(e) => setTentVias(e.target.checked)}
                          className="accent-[var(--accent-primary)] w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span>Include Enabled GND Copper Pour</span>
                        <input
                          type="checkbox"
                          checked={includeCopperPour}
                          onChange={(e) => setIncludeCopperPour(e.target.checked)}
                          className="accent-[var(--accent-primary)] w-4 h-4"
                        />
                      </label>
                      <label className="flex items-center justify-between gap-2 cursor-pointer">
                        <span>Combine PTH + NPTH into Single .drl</span>
                        <input
                          type="checkbox"
                          checked={combineDrills}
                          onChange={(e) => setCombineDrills(e.target.checked)}
                          className="accent-[var(--accent-primary)] w-4 h-4"
                        />
                      </label>
                    </div>
                  </div>
                </div>

                {/* Layer Include Checklist */}
                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-semibold">Included Layers &amp; Charts</h3>
                    <div className="flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedLayers(
                            Object.fromEntries(layerChecklist.map((l) => [l.key, true])) as Record<GerberLayerKey, boolean>
                          )
                        }
                        className="text-[var(--accent-primary)] hover:underline"
                      >
                        All
                      </button>
                      <span aria-hidden="true" className="opacity-40">·</span>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedLayers({
                            F_Cu: true,
                            B_Cu: true,
                            F_Mask: true,
                            B_Mask: true,
                            F_Silk: true,
                            F_Paste: false,
                            B_Paste: false,
                            Edge_Cuts: true,
                            PTH_Drill: true,
                            NPTH_Drill: true,
                            Drill_Chart_SVG: false,
                            Drill_Chart_PDF: false,
                            Drill_Chart_CSV: false,
                            CPL_CSV: false,
                            Fab_Readme: true,
                          })
                        }
                        className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                      >
                        Fab Minimal
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {layerChecklist.map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 py-1 px-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={selectedLayers[item.key]}
                          onChange={(e) =>
                            setSelectedLayers((prev) => ({ ...prev, [item.key]: e.target.checked }))
                          }
                          className="accent-[var(--accent-primary)] w-3.5 h-3.5 shrink-0"
                        />
                        <span className="truncate flex-1">{item.label}</span>
                        <span className="font-mono-tech text-[10px] opacity-60 shrink-0">{item.ext}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Generated File Manifest & Individual Downloads */}
              <div className="lg:col-span-7 flex flex-col min-h-0">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-semibold">
                    Output Files ({files.length}) · {formatBytes(totalBytes)} uncompressed
                  </h3>
                  <button
                    type="button"
                    onClick={() => setTab('drill')}
                    className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    Inspect Drill Chart →
                  </button>
                </div>

                <div className="rounded-xl border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] overflow-hidden">
                  {files.map((f) => (
                    <div
                      key={f.filename}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-xs hover:bg-black/5 dark:hover:bg-white/5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <FileText className="w-3.5 h-3.5 opacity-60 shrink-0" />
                          <span className="font-mono-tech font-semibold truncate">{f.filename}</span>
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5 ps-5.5">
                          {f.description}
                        </div>
                      </div>
                      <span className="font-mono-tech text-[10.5px] opacity-60 tabular-nums shrink-0">
                        {formatBytes(f.bytes)}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          triggerDownload(f.filename, f.content, f.mime);
                          setNotice(`Downloaded ${f.filename}`);
                        }}
                        aria-label={`Download ${f.filename}`}
                        className="px-2.5 py-1 rounded-md studio-elevated border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[var(--accent-primary)]"
                      >
                        <Download className="w-3 h-3" />
                        <span>Save</span>
                      </button>
                    </div>
                  ))}
                  {files.length === 0 && (
                    <div className="p-6 text-center text-xs text-[var(--text-secondary)]">
                      Select at least one layer or chart to export.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'drill' && (
            <div className="space-y-5">
              {/* Quick Drill Export Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                <div className="text-xs text-[var(--text-secondary)] tabular-nums">
                  {drillChartData.tools.length} unique drill tools · {drillChartData.totalHoles} total hits ({drillChartData.totalPth} PTH, {drillChartData.totalNpth} NPTH)
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const pdfBytes = generateDrillChartPdf(drillChartData);
                      triggerDownload(`${baseName}-drill-chart.pdf`, pdfBytes, 'application/pdf');
                      setNotice(`Downloaded ${baseName}-drill-chart.pdf`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" /> Drill Chart PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerDownload(`${baseName}-drill-chart.svg`, drillChartSvg, 'image/svg+xml');
                      setNotice(`Downloaded ${baseName}-drill-chart.svg`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" /> Drill Chart SVG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const csv = generateDrillChartCsv(drillChartData);
                      triggerDownload(`${baseName}-drill-chart.csv`, csv, 'text/csv;charset=utf-8');
                      setNotice(`Downloaded ${baseName}-drill-chart.csv`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" /> Drill CSV
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintDrillChart}
                    className="px-2.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5" /> Print
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const drl = generateExcellonDrillFile(drillChartData, 'PTH');
                      triggerDownload(`${baseName}-PTH.drl`, drl, 'text/plain');
                      setNotice(`Downloaded ${baseName}-PTH.drl`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-xs font-mono-tech whitespace-nowrap"
                  >
                    PTH.drl
                  </button>
                  {drillChartData.totalNpth > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const drl = generateExcellonDrillFile(drillChartData, 'NPTH');
                        triggerDownload(`${baseName}-NPTH.drl`, drl, 'text/plain');
                        setNotice(`Downloaded ${baseName}-NPTH.drl`);
                      }}
                      className="px-2.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-xs font-mono-tech whitespace-nowrap"
                    >
                      NPTH.drl
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const drl = generateExcellonDrillFile(drillChartData, 'ALL');
                      triggerDownload(`${baseName}-ALL.drl`, drl, 'text/plain');
                      setNotice(`Downloaded ${baseName}-ALL.drl`);
                    }}
                    className="px-2.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-xs font-mono-tech whitespace-nowrap"
                  >
                    ALL.drl
                  </button>
                </div>
              </div>

              {/* Live Visual Drill Drawing Preview */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-white p-3 flex items-center justify-center overflow-auto">
                <img
                  src={drillChartDataUrl}
                  alt={`Drill drawing and tool chart for ${drillChartData.boardTitle}`}
                  className="max-w-full h-auto max-h-[400px]"
                />
              </div>

              {/* Structured Tool Table */}
              <div>
                <h3 className="text-xs font-semibold mb-2">Excellon Drill Tool Schedule</h3>
                <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                  <table className="w-full text-xs text-start border-collapse tabular-nums">
                    <thead className="studio-inset border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)]">
                      <tr>
                        <th className="py-2 px-3 text-start font-semibold">Tool</th>
                        <th className="py-2 px-3 text-start font-semibold">Symbol</th>
                        <th className="py-2 px-3 text-start font-semibold">Diameter (mm)</th>
                        <th className="py-2 px-3 text-start font-semibold">Diameter (mil)</th>
                        <th className="py-2 px-3 text-start font-semibold">Plating</th>
                        <th className="py-2 px-3 text-start font-semibold">Qty</th>
                        <th className="py-2 px-3 text-start font-semibold">Tolerance</th>
                        <th className="py-2 px-3 text-start font-semibold">Usage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {drillChartData.tools.map((t) => (
                        <tr key={t.toolId} className="hover:bg-black/5 dark:hover:bg-white/5">
                          <td className="py-2 px-3 font-mono-tech font-semibold">{t.toolId}</td>
                          <td className="py-2 px-3">
                            <DrillSymbolIcon symbolIndex={t.symbolIndex} color={getDrillToolColor(t.symbolIndex)} />
                          </td>
                          <td className="py-2 px-3 font-mono-tech">{t.diameterMm.toFixed(2)}</td>
                          <td className="py-2 px-3 font-mono-tech opacity-80">{t.diameterMil.toFixed(1)}</td>
                          <td className={`py-2 px-3 font-semibold ${t.plating === 'PTH' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            {t.plating}
                          </td>
                          <td className="py-2 px-3 font-mono-tech font-semibold">{t.count}</td>
                          <td className="py-2 px-3 font-mono-tech opacity-75">±{t.toleranceMm.toFixed(2)} mm</td>
                          <td className="py-2 px-3 text-[var(--text-secondary)]">{t.purpose}</td>
                        </tr>
                      ))}
                      {drillChartData.tools.length === 0 && (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-[var(--text-secondary)]">
                            No drilled holes on this PCB layout yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {tab === 'preview' && (
            <div className="space-y-4">
              {/* Toggle Chips */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {(
                  [
                    ['topCu', 'F.Cu Top', 'text-rose-500'],
                    ['botCu', 'B.Cu Bottom', 'text-sky-500'],
                    ['pour', 'GND Pour', 'text-cyan-500'],
                    ['mask', 'Solder Mask', 'text-emerald-500'],
                    ['silk', 'Silkscreen', 'text-amber-500'],
                    ['drills', 'Drill Hits', 'text-[var(--text-primary)]'],
                    ['outline', 'Edge.Cuts', 'text-yellow-500'],
                  ] as const
                ).map(([key, label, cls]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPreviewMask((p) => ({ ...p, [key]: !p[key] }))}
                    className={`px-2.5 py-1 rounded-md border text-xs font-medium whitespace-nowrap transition-colors ${
                      previewMask[key]
                        ? `studio-surface border-[var(--accent-primary)] ${cls} font-semibold`
                        : 'studio-inset border-[var(--border-subtle)] opacity-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Combined Gerber Layer Stack Preview */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[#090B0F] p-4 flex items-center justify-center overflow-auto min-h-[360px]">
                <svg
                  viewBox={`-4 -4 ${pcb.widthMm + 8} ${pcb.heightMm + 8}`}
                  className="max-w-full max-h-[430px] w-auto h-auto"
                >
                  <defs>
                    {previewMask.pour &&
                      includeCopperPour &&
                      (pcb.copperPours ?? [])
                        .filter((p) => p.enabled)
                        .map((pour) => {
                          const inset = Math.max(0.5, Math.min(1.5, (pour.clearanceMm ?? 2) * 0.45));
                          const isoClr = 0.42;
                          const thermalMoat = 0.36;
                          const spokeW = 0.44;
                          return (
                            <mask key={`mask-${pour.id}`} id={`mfg-pour-mask-${pour.id}`}>
                              <rect x={-4} y={-4} width={pcb.widthMm + 8} height={pcb.heightMm + 8} fill="black" />
                              <rect
                                x={inset}
                                y={inset}
                                width={Math.max(2, pcb.widthMm - inset * 2)}
                                height={Math.max(2, pcb.heightMm - inset * 2)}
                                rx={0.6}
                                fill="white"
                              />
                              {/* Opposing-net trace isolation channels */}
                              {pcb.traces
                                .filter((t) => t.layer === pour.layer && t.points.length >= 2)
                                .filter((t) => !matchesPourNet(netInfo.netNames.get(t.netId), pour.netName))
                                .map((tr) => (
                                  <polyline
                                    key={`mc-tr-${tr.id}`}
                                    points={tr.points.map((pt) => `${pt.xMm},${pt.yMm}`).join(' ')}
                                    fill="none"
                                    stroke="black"
                                    strokeWidth={tr.widthMm + isoClr * 2}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  />
                                ))}
                              {/* Pad antipads & same-net thermal relief moats */}
                              {pads.map((p, idx) => {
                                const isSame = matchesPourNet(p.netName, pour.netName);
                                const gap = isSame ? thermalMoat : isoClr;
                                const r = Math.max(p.padW, p.padH) / 2;
                                return (
                                  <g key={`mc-p-${idx}`}>
                                    {p.shape === 'rect' ? (
                                      <rect
                                        x={p.xMm - p.padW / 2 - gap}
                                        y={p.yMm - p.padH / 2 - gap}
                                        width={p.padW + gap * 2}
                                        height={p.padH + gap * 2}
                                        rx={0.2}
                                        fill="black"
                                      />
                                    ) : (
                                      <circle cx={p.xMm} cy={p.yMm} r={r + gap} fill="black" />
                                    )}
                                    {isSame && (
                                      <>
                                        <line
                                          x1={p.xMm - (p.padW / 2 + gap + 0.35)}
                                          y1={p.yMm}
                                          x2={p.xMm + (p.padW / 2 + gap + 0.35)}
                                          y2={p.yMm}
                                          stroke="white"
                                          strokeWidth={spokeW}
                                        />
                                        <line
                                          x1={p.xMm}
                                          y1={p.yMm - (p.padH / 2 + gap + 0.35)}
                                          x2={p.xMm}
                                          y2={p.yMm + (p.padH / 2 + gap + 0.35)}
                                          stroke="white"
                                          strokeWidth={spokeW}
                                        />
                                      </>
                                    )}
                                  </g>
                                );
                              })}
                              {/* Opposing-net via antipads */}
                              {pcb.vias
                                .filter((v) => !matchesPourNet(netInfo.netNames.get(v.netId), pour.netName))
                                .map((v) => (
                                  <circle
                                    key={`mc-v-${v.id}`}
                                    cx={v.xMm}
                                    cy={v.yMm}
                                    r={v.outerDiamMm / 2 + isoClr}
                                    fill="black"
                                  />
                                ))}
                              {/* NPTH mounting hole keepouts */}
                              {pcb.mountHoles.map((mh) => (
                                <circle
                                  key={`mc-mh-${mh.id}`}
                                  cx={mh.xMm}
                                  cy={mh.yMm}
                                  r={mh.drillMm / 2 + Math.max(isoClr, 0.55)}
                                  fill="black"
                                />
                              ))}
                            </mask>
                          );
                        })}
                  </defs>

                  {/* Board Substrate / Solder Mask */}
                  {previewMask.mask && (
                    <rect
                      x={0}
                      y={0}
                      width={pcb.widthMm}
                      height={pcb.heightMm}
                      rx={1.5}
                      fill={maskPalette.maskHex}
                      opacity={0.9}
                    />
                  )}
                  {/* Real Masked Copper Pours (with cutouts & 4-spoke thermal reliefs) */}
                  {previewMask.pour &&
                    includeCopperPour &&
                    (pcb.copperPours ?? [])
                      .filter((p) => p.enabled)
                      .map((pour) => (
                        <rect
                          key={`pour-fill-${pour.id}`}
                          x={0}
                          y={0}
                          width={pcb.widthMm}
                          height={pcb.heightMm}
                          fill={pour.layer === 'F.Cu' ? '#DC2626' : '#0284C7'}
                          opacity={0.34}
                          mask={`url(#mfg-pour-mask-${pour.id})`}
                        />
                      ))}
                  {/* Bottom Copper Traces */}
                  {previewMask.botCu &&
                    pcb.traces
                      .filter((t) => t.layer === 'B.Cu' && t.points.length >= 2)
                      .map((tr) => (
                        <polyline
                          key={tr.id}
                          points={tr.points.map((pt) => `${pt.xMm},${pt.yMm}`).join(' ')}
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth={tr.widthMm}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.9}
                        />
                      ))}
                  {/* Top Copper Traces */}
                  {previewMask.topCu &&
                    pcb.traces
                      .filter((t) => t.layer === 'F.Cu' && t.points.length >= 2)
                      .map((tr) => (
                        <polyline
                          key={tr.id}
                          points={tr.points.map((pt) => `${pt.xMm},${pt.yMm}`).join(' ')}
                          fill="none"
                          stroke="#FB7185"
                          strokeWidth={tr.widthMm}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.92}
                        />
                      ))}
                  {/* Through-hole pads */}
                  {(previewMask.topCu || previewMask.botCu) &&
                    pads.map((p, idx) =>
                      p.shape === 'rect' ? (
                        <rect
                          key={`p-${idx}`}
                          x={p.xMm - p.padW / 2}
                          y={p.yMm - p.padH / 2}
                          width={p.padW}
                          height={p.padH}
                          fill={pcb.finish === 'enig' ? '#FACC15' : '#CBD5E1'}
                          opacity={0.92}
                        />
                      ) : (
                        <circle
                          key={`p-${idx}`}
                          cx={p.xMm}
                          cy={p.yMm}
                          r={Math.max(p.padW, p.padH) / 2}
                          fill={pcb.finish === 'enig' ? '#FACC15' : '#CBD5E1'}
                          opacity={0.92}
                        />
                      )
                    )}
                  {/* Vias */}
                  {(previewMask.topCu || previewMask.botCu) &&
                    pcb.vias.map((v) => (
                      <circle
                        key={v.id}
                        cx={v.xMm}
                        cy={v.yMm}
                        r={v.outerDiamMm / 2}
                        fill="#FACC15"
                        opacity={0.92}
                      />
                    ))}
                  {/* Silkscreen outlines + labels */}
                  {previewMask.silk &&
                    pcb.footprints.map((fp) => {
                      const comp = compMap.get(fp.componentId);
                      if (!comp) return null;
                      const spec = getPcbFootprintSpec(comp);
                      return (
                        <g
                          key={`sk-${fp.componentId}`}
                          transform={`translate(${fp.xMm},${fp.yMm}) rotate(${fp.rotationDeg})`}
                        >
                          <rect
                            x={-spec.widthMm / 2}
                            y={-spec.heightMm / 2}
                            width={spec.widthMm}
                            height={spec.heightMm}
                            fill="none"
                            stroke="#F8FAFC"
                            strokeWidth={0.2}
                            opacity={0.9}
                          />
                          <text
                            x={0}
                            y={-spec.heightMm / 2 - 0.7}
                            textAnchor="middle"
                            fontSize={1.9}
                            fontFamily="monospace"
                            fill="#F8FAFC"
                          >
                            {fp.refDes}
                          </text>
                        </g>
                      );
                    })}
                  {/* Drill hits */}
                  {previewMask.drills && (
                    <>
                      {pads
                        .filter((p) => p.drillMm > 0)
                        .map((p, i) => (
                          <circle key={`d-${i}`} cx={p.xMm} cy={p.yMm} r={p.drillMm / 2} fill="#090B0F" />
                        ))}
                      {pcb.vias.map((v) => (
                        <circle key={`dv-${v.id}`} cx={v.xMm} cy={v.yMm} r={v.drillMm / 2} fill="#090B0F" />
                      ))}
                      {pcb.mountHoles.map((mh) => (
                        <g key={`mh-${mh.id}`}>
                          <circle cx={mh.xMm} cy={mh.yMm} r={mh.drillMm / 2} fill="#090B0F" stroke="#F59E0B" strokeWidth={0.25} />
                        </g>
                      ))}
                    </>
                  )}
                  {/* Edge.Cuts */}
                  {previewMask.outline && (
                    <rect
                      x={0}
                      y={0}
                      width={pcb.widthMm}
                      height={pcb.heightMm}
                      fill="none"
                      stroke="#FACC15"
                      strokeWidth={0.3}
                    />
                  )}
                </svg>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3 shrink-0 studio-inset">
          <div className="text-xs text-[var(--text-secondary)] min-h-[18px]">
            {notice ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">{notice}</span>
            ) : (
              <span>Compatible with JLCPCB, PCBWay, OSHPark, KiCad GerbView &amp; gerbv</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg studio-elevated border border-[var(--border-subtle)] text-xs font-medium whitespace-nowrap"
            >
              Close
            </button>
            <button
              type="button"
              disabled={files.length === 0}
              onClick={handleDownloadZip}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-sm"
            >
              <FileArchive className="w-3.5 h-3.5" />
              <span>Download Manufacturing ZIP ({files.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
