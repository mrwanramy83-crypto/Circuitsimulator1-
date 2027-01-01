import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CircuitBoard,
  Cpu,
  Wand2,
  X,
} from 'lucide-react';
import { convertBreadboardToPerfboard } from '../engine/breadboard';
import { CircuitProject, ProtoBoardVariant } from '../types/circuit';

/* ================= BREADBOARD-TO-PERFBOARD CONVERTER & A* AUTO-ROUTER MODAL ================= */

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
