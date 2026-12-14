import React from 'react';
import { BookOpen, Cpu, Zap } from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { getDatasheetForType } from '../data/datasheets';
import { BreadboardComponent, SimulationSnapshot } from '../types/circuit';

interface DatasheetPinoutTabProps {
  selectedComp: BreadboardComponent | null;
  snapshot: SimulationSnapshot;
  onProbeHole: (holeId: string) => void;
}

export const DatasheetPinoutTab: React.FC<DatasheetPinoutTabProps> = ({
  selectedComp,
  snapshot,
  onProbeHole,
}) => {
  if (!selectedComp) {
    return (
      <div className="p-4 text-center text-xs opacity-70 space-y-2">
        <BookOpen className="w-7 h-7 mx-auto opacity-50" />
        <div>Select any IC, microcontroller, LED, or sensor on the board to inspect its pinout diagram, ratings, and internal silicon architecture.</div>
      </div>
    );
  }

  const cat = COMPONENT_CATALOG[selectedComp.type];
  const ds = getDatasheetForType(selectedComp.type);

  return (
    <div className="p-3 space-y-3 text-xs">
      <div className="rounded-xl studio-inset p-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-sm flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-[var(--accent-primary)]" />
            {ds?.title ?? cat.name}
          </span>
          <span className="font-mono-tech text-[10px] px-1.5 py-0.5 rounded studio-elevated text-[var(--accent-primary)] font-semibold">
            {cat.pinCount}P
          </span>
        </div>
        <p className="text-[11px] opacity-80 leading-relaxed">{ds?.summary ?? cat.description}</p>
        {ds && (
          <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10.5px]">
            <div className="rounded-lg studio-elevated px-2 py-1">
              <div className="opacity-60">Supply</div>
              <div className="font-mono-tech text-emerald-700 dark:text-emerald-300 font-semibold">{ds.supplyRange}</div>
            </div>
            <div className="rounded-lg studio-elevated px-2 py-1">
              <div className="opacity-60">Max Current</div>
              <div className="font-mono-tech text-amber-700 dark:text-amber-300 font-semibold">{ds.maxCurrent}</div>
            </div>
          </div>
        )}
      </div>

      {/* Internal Block Architecture Diagram */}
      {ds?.internalBlocks && ds.internalBlocks.length > 0 && (
        <div className="rounded-xl studio-inset p-2.5 space-y-1.5">
          <div className="text-[11px] font-semibold opacity-80">Internal Functional Architecture</div>
          <svg viewBox="0 0 220 110" className="w-full h-28 rounded-lg studio-elevated border border-[var(--border-subtle)]">
            {ds.internalBlocks.map((blk, i) => (
              <g key={i}>
                <rect
                  x={(blk.xPct / 100) * 220}
                  y={(blk.yPct / 100) * 110}
                  width={(blk.wPct / 100) * 220}
                  height={(blk.hPct / 100) * 110}
                  rx={4}
                  style={{
                    fill: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                    stroke: 'var(--accent-primary)',
                  }}
                  strokeWidth={1}
                />
                <text
                  x={((blk.xPct + blk.wPct / 2) / 100) * 220}
                  y={((blk.yPct + blk.hPct / 2) / 100) * 110 + 3}
                  textAnchor="middle"
                  style={{ fill: 'var(--text-primary)' }}
                  fontSize={8.5}
                  fontFamily="monospace"
                >
                  {blk.label}
                </text>
              </g>
            ))}
          </svg>
        </div>
      )}

      {/* Live Pinout Table (Click any row to probe hole) */}
      <div className="space-y-1">
        <div className="text-[11px] font-semibold opacity-80 flex items-center justify-between">
          <span>Interactive Pin Map</span>
          <span className="text-[10px] opacity-60">Click pin to probe</span>
        </div>
        <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
          {cat.pins.map((pin, idx) => {
            const holeId = selectedComp.pinHoles[idx];
            const st = holeId ? snapshot.holes[holeId] : undefined;
            const v = st?.voltage;
            return (
              <button
                key={`${pin.name}_${idx}`}
                type="button"
                onClick={() => holeId && onProbeHole(holeId)}
                className="w-full text-left flex items-center justify-between gap-2 rounded-lg studio-elevated hover:border-cyan-500/50 border border-[var(--border-subtle)] px-2.5 py-1.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono-tech text-[10px] px-1 rounded studio-inset text-[var(--text-secondary)]">
                    #{idx + 1}
                  </span>
                  <span className="font-semibold truncate">{pin.name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0 font-mono-tech text-[10.5px]">
                  <span className="opacity-65">{holeId ?? '--'}</span>
                  <span
                    className={`flex items-center gap-0.5 ${
                      st?.logic === 'HIGH'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : st?.logic === 'LOW'
                        ? 'text-[var(--text-secondary)]'
                        : 'text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    <Zap className="w-2.5 h-2.5" />
                    {v !== null && v !== undefined ? `${v.toFixed(2)}V` : 'FLT'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {ds && ds.pinNotes.length > 0 && (
        <div className="rounded-xl studio-inset p-2.5 space-y-1">
          <div className="text-[11px] font-semibold opacity-80">Engineering Notes</div>
          <ul className="space-y-0.5 text-[10.5px] opacity-75">
            {ds.pinNotes.map((n, i) => (
              <li key={i}>• {n}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
