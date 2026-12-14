import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  CircuitBoard,
  Cpu,
  GitCompare,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { convertBreadboardToPerfboard } from '../engine/breadboard';
import { CircuitProject, ProtoBoardVariant } from '../types/circuit';

/* ================= 1. AI PHOTO-TO-CIRCUIT & PHYSICAL BOARD SCANNER MODAL ================= */

interface VisionScanResult {
  summary: string;
  detectedParts: Array<{ type: string; anchorHole: string; label?: string; confidence?: number }>;
  detectedWires?: Array<{ fromHole: string; toHole: string; color: string }>;
  discrepancies?: Array<{ severity: 'error' | 'warn'; title: string; detail: string }>;
}

interface PhotoVisionScannerModalProps {
  open: boolean;
  project: CircuitProject;
  onApplyReconstructed: (result: VisionScanResult) => void;
  onClose: () => void;
}

export const PhotoVisionScannerModal: React.FC<PhotoVisionScannerModalProps> = ({
  open,
  project,
  onApplyReconstructed,
  onClose,
}) => {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<VisionScanResult | null>(null);

  if (!open) return null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImageDataUrl(String(reader.result));
      setScanResult(null);
      setError(null);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const runVisionScan = async () => {
    if (!imageDataUrl) return;
    setLoading(true);
    setError(null);
    try {
      const commaIdx = imageDataUrl.indexOf(',');
      const header = imageDataUrl.slice(0, commaIdx);
      const mimeMatch = /data:([^;]+)/.exec(header);
      const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
      const imageBase64 = imageDataUrl.slice(commaIdx + 1);

      const res = await fetch('/api/ai-vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          compareMode,
          existingComponents: compareMode ? project.components : undefined,
          existingWires: compareMode ? project.wires : undefined,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'Vision scanner request failed.');
      }
      const data = (await res.json()) as VisionScanResult;
      setScanResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze board image.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl studio-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] studio-elevated flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-semibold">AI Photo-to-Circuit &amp; Real-Board Scanner</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg opacity-75 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <label className="px-3 py-2 rounded-lg studio-accent-btn font-semibold cursor-pointer flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />
              <span>Upload / Capture Board Photo</span>
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleFile} />
            </label>

            <button
              type="button"
              onClick={() => setCompareMode((m) => !m)}
              className={`px-3 py-2 rounded-lg border font-medium flex items-center gap-1.5 ${
                compareMode
                  ? 'bg-amber-500/20 border-amber-500 text-amber-600 dark:text-amber-300'
                  : 'studio-inset border-[var(--border-subtle)]'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>{compareMode ? 'Compare vs Active 3D Design: ON' : 'Reconstruct New Circuit'}</span>
            </button>

            {imageDataUrl && (
              <button
                type="button"
                disabled={loading}
                onClick={() => void runVisionScan()}
                className="ml-auto px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loading ? 'Analyzing Board...' : 'Scan Physical Circuit'}</span>
              </button>
            )}
          </div>

          {imageDataUrl ? (
            <div className="rounded-xl overflow-hidden border border-[var(--border-subtle)] studio-inset max-h-60 flex items-center justify-center">
              <img src={imageDataUrl} alt="Uploaded circuit board" className="max-h-60 object-contain" />
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center opacity-70">
              Take or upload a top-down photo of your real breadboard or perfboard. AI detects ICs, LEDs, resistor bands, and jumper placements.
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-red-500/15 border border-red-500/40 px-3 py-2 text-red-500">
              {error}
            </div>
          )}

          {scanResult && (
            <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 space-y-2.5">
              <div className="font-semibold text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>{scanResult.summary}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {scanResult.detectedParts.map((part, i) => (
                  <div key={i} className="rounded-lg studio-surface border border-[var(--border-subtle)] px-2 py-1.5 font-mono-tech text-[10.5px]">
                    <div className="font-semibold truncate">{part.label || part.type}</div>
                    <div className="text-[var(--accent-primary)]">{part.anchorHole}</div>
                  </div>
                ))}
              </div>

              {scanResult.discrepancies && scanResult.discrepancies.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-amber-500">Physical-vs-Digital Findings</div>
                  {scanResult.discrepancies.map((d, idx) => (
                    <div
                      key={idx}
                      className={`rounded-lg px-2.5 py-1.5 border flex items-start gap-2 ${
                        d.severity === 'error'
                          ? 'bg-red-500/10 border-red-500/40 text-red-600 dark:text-red-200'
                          : 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-200'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">{d.title}</div>
                        <div className="text-[11px] opacity-85">{d.detail}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {scanResult.detectedParts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyReconstructed(scanResult);
                    onClose();
                  }}
                  className="w-full py-2 rounded-lg studio-accent-btn font-semibold"
                >
                  Reconstruct Detected Circuit in 3D Studio
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ================= 2. BREADBOARD-TO-PERFBOARD CONVERTER & A* AUTO-ROUTER MODAL ================= */

interface PerfboardConverterModalProps {
  open: boolean;
  project: CircuitProject;
  onApplyConversion: (convertedProject: CircuitProject) => void;
  onClose: () => void;
}

const TARGET_VARIANTS: Array<{ id: ProtoBoardVariant; label: string; desc: string }> = [
  { id: 'perma_400', label: 'Half-Size Perma-Proto (400 pts)', desc: 'Gold ENIG rails + DIP trench (30×10)' },
  { id: 'perma_830', label: 'Full-Size Perma-Proto (830 pts)', desc: 'Extended 60-row double-sided PCB' },
  { id: 'perma_170', label: 'Quarter-Size Perma-Proto (170 pts)', desc: 'Compact 17-row solderable proto' },
  { id: 'fr4_proto', label: 'FR-4 Perfboard (Isolated Pads)', desc: '2.54mm island grid + bottom bridges' },
  { id: 'stripboard', label: 'Veroboard Stripboard', desc: 'Continuous copper tracks + A* bridges' },
];

export const PerfboardConverterModal: React.FC<PerfboardConverterModalProps> = ({
  open,
  project,
  onApplyConversion,
  onClose,
}) => {
  const [targetVariant, setTargetVariant] = useState<ProtoBoardVariant>('perma_400');

  const preview = useMemo(
    () => (open ? convertBreadboardToPerfboard(project, targetVariant) : null),
    [open, project, targetVariant]
  );

  if (!open || !preview) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl studio-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-[var(--border-subtle)] studio-elevated flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CircuitBoard className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">Convert Breadboard to Perfboard / Perma-Proto</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg opacity-75 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto space-y-3 text-xs">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold opacity-80">Target Solderable Board</div>
            {TARGET_VARIANTS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setTargetVariant(v.id)}
                className={`w-full text-left px-3 py-2 rounded-xl border transition-colors ${
                  targetVariant === v.id
                    ? 'studio-elevated border-emerald-500 font-semibold'
                    : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                }`}
              >
                <div className="font-semibold">{v.label}</div>
                <div className="text-[11px] opacity-70">{v.desc}</div>
              </button>
            ))}
          </div>

          <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 grid grid-cols-3 gap-2 text-center font-mono-tech">
            <div>
              <div className="text-[10px] opacity-65">A* Routed Tracks</div>
              <div className="text-base font-bold text-emerald-500">{preview.routedTracksCount}</div>
            </div>
            <div>
              <div className="text-[10px] opacity-65">Auto Solder Fillets</div>
              <div className="text-base font-bold text-amber-500">{preview.solderJointsAdded}</div>
            </div>
            <div>
              <div className="text-[10px] opacity-65">Direct Bridges</div>
              <div className="text-base font-bold text-[var(--accent-primary)]">{preview.unroutedFallbacks}</div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg studio-elevated border border-[var(--border-subtle)] font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onApplyConversion(preview.project);
                onClose();
              }}
              className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Migrate &amp; Auto-Route Bottom Copper</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
