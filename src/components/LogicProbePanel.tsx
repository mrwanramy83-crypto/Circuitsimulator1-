import React from 'react';
import { Activity, X } from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { BreadboardComponent, SimulationSnapshot } from '../types/circuit';

interface LogicProbePanelProps {
  probedHole: string | null;
  snapshot: SimulationSnapshot;
  components: BreadboardComponent[];
  onClose: () => void;
}

export const LogicProbePanel: React.FC<LogicProbePanelProps> = ({
  probedHole,
  snapshot,
  components,
  onClose,
}) => {
  if (!probedHole) return null;

  const state = snapshot.holes[probedHole];
  const voltage = state?.voltage ?? null;
  const logic = state?.logic ?? 'FLOATING';

  // Find any component pin occupying this hole
  let pinMatch: string | null = null;
  for (const c of components) {
    const idx = c.pinHoles.indexOf(probedHole);
    if (idx >= 0) {
      const cat = COMPONENT_CATALOG[c.type];
      const pinName = cat.pins[idx]?.name ?? `Pin ${idx + 1}`;
      pinMatch = `${cat.shortName} · ${pinName}`;
      break;
    }
  }

  const attachedFreq = components.find(
    (c) => c.type === 'FREQ_COUNTER' && (c.pinHoles[0] === probedHole || c.anchorHole === probedHole)
  );
  const freqState = attachedFreq ? snapshot.freqCounters?.[attachedFreq.id] : undefined;

  const logicColor =
    logic === 'HIGH'
      ? 'text-red-600 dark:text-red-400 border-red-500/40 bg-red-500/10'
      : logic === 'LOW'
      ? 'text-sky-600 dark:text-sky-400 border-sky-500/40 bg-sky-500/10'
      : logic === 'CONFLICT'
      ? 'text-amber-700 dark:text-amber-300 border-amber-500/50 bg-amber-500/15'
      : 'text-[var(--text-secondary)] border-[var(--border-subtle)] studio-inset';

  return (
    <div className="pointer-events-auto w-64 rounded-xl studio-surface p-3 shadow-xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
          <Activity className="w-3.5 h-3.5 text-amber-500" />
          <span>Multimeter & Logic Probe</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close probe readout"
          className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/15"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <div className="font-mono-tech text-2xl font-semibold text-[var(--text-primary)]">
          {voltage !== null ? `${voltage.toFixed(2)} V` : '--- V'}
        </div>
        <span className={`font-mono-tech text-xs font-semibold px-2 py-0.5 rounded border ${logicColor}`}>
          {logic}
        </span>
      </div>

      <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--text-secondary)] space-y-0.5 font-mono-tech">
        <div className="flex justify-between">
          <span>Node</span>
          <span className="text-[var(--text-primary)]">{probedHole}</span>
        </div>
        {freqState && (
          <div className="flex justify-between gap-2">
            <span>Frequency</span>
            <span className="text-purple-600 dark:text-purple-300 font-semibold">{freqState.formattedFreq}</span>
          </div>
        )}
        {pinMatch && (
          <div className="flex justify-between gap-2">
            <span>Pin</span>
            <span className="text-amber-600 dark:text-amber-300 truncate">{pinMatch}</span>
          </div>
        )}
        {state?.drivenBy && (
          <div className="flex justify-between gap-2">
            <span>Source</span>
            <span className="text-[var(--text-primary)] truncate">{state.drivenBy}</span>
          </div>
        )}
      </div>
    </div>
  );
};
