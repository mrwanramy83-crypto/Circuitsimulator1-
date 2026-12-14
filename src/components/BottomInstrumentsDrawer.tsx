import React, { useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Radio,
  Table2,
  TrendingUp,
  Waves,
} from 'lucide-react';
import { computeBodeAndFft, generateTruthTableAndTiming } from '../engine/logicAnalysis';
import {
  BreadboardComponent,
  CircuitProject,
  ComponentType,
  FunctionGenConfig,
  ScopeSample,
  SimulationSnapshot,
} from '../types/circuit';
import { InstrumentsDock } from './InstrumentsDock';

type BottomTab = 'scope' | 'funcgen' | 'bode' | 'truth';

interface BottomInstrumentsDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  project: CircuitProject;
  samples: ScopeSample[];
  components: BreadboardComponent[];
  snapshot: SimulationSnapshot;
  isPaused: boolean;
  funcGen: FunctionGenConfig;
  onChangeFuncGen: (next: FunctionGenConfig) => void;
  onTogglePause: () => void;
  onPlaceProbe: (probeType: ComponentType) => void;
  onDeleteComponent: (id: string) => void;
}

export const BottomInstrumentsDrawer: React.FC<BottomInstrumentsDrawerProps> = ({
  open,
  onToggleOpen,
  project,
  samples,
  components,
  snapshot,
  isPaused,
  funcGen,
  onChangeFuncGen,
  onTogglePause,
  onPlaceProbe,
  onDeleteComponent,
}) => {
  const [tab, setTab] = useState<BottomTab>('scope');

  const bodeFft = useMemo(
    () => (open && tab === 'bode' ? computeBodeAndFft(project, samples) : null),
    [open, tab, project, samples]
  );

  const truthTable = useMemo(
    () => (open && tab === 'truth' ? generateTruthTableAndTiming(project) : null),
    [open, tab, project]
  );

  if (!open) return null;

  return (
    <div className="shrink-0 studio-surface border-t border-[var(--border-subtle)] flex flex-col">
      {/* Compact Header Bar */}
      <div className="h-9 px-3 flex items-center justify-between gap-2 studio-elevated">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {(
            [
              ['scope', 'Oscilloscope / Logic / DMM', Waves],
              ['funcgen', 'Function Generator', Radio],
              ['bode', 'Bode & FFT', TrendingUp],
              ['truth', 'Truth Table & Timing', Table2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                tab === id
                  ? 'studio-accent-btn font-semibold'
                  : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleOpen}
          className="px-2 py-1 rounded-md text-[11px] font-medium opacity-80 hover:opacity-100 flex items-center gap-1 shrink-0"
          aria-label="Collapse lab instruments"
        >
          <span>Hide</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="h-52 max-h-[38dvh] overflow-y-auto border-t border-[var(--border-subtle)] p-2.5">
          {tab === 'scope' && (
            <InstrumentsDock
              embedded
              samples={samples}
              components={components}
              snapshot={snapshot}
              isPaused={isPaused}
              onTogglePause={onTogglePause}
              onPlaceProbe={onPlaceProbe}
              onDeleteComponent={onDeleteComponent}
              onClose={onToggleOpen}
            />
          )}

          {tab === 'funcgen' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl studio-inset p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-amber-400" /> Signal Output
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeFuncGen({ ...funcGen, enabled: !funcGen.enabled })}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                      funcGen.enabled ? 'bg-emerald-500 text-slate-950' : 'studio-elevated opacity-80'
                    }`}
                  >
                    {funcGen.enabled ? 'OUTPUT ON' : 'OUTPUT OFF'}
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {(['sine', 'square', 'triangle', 'sawtooth'] as const).map((wf) => (
                    <button
                      key={wf}
                      type="button"
                      onClick={() => onChangeFuncGen({ ...funcGen, waveform: wf })}
                      className={`py-1.5 rounded-md font-mono-tech text-[10.5px] uppercase ${
                        funcGen.waveform === wf ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                      }`}
                    >
                      {wf}
                    </button>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] opacity-75">Inject Target Hole</span>
                  <input
                    type="text"
                    value={funcGen.targetHole}
                    onChange={(e) => onChangeFuncGen({ ...funcGen, targetHole: e.target.value.trim() })}
                    placeholder="0:E5"
                    className="w-full rounded-lg studio-elevated px-2.5 py-1 font-mono-tech text-xs"
                  />
                </label>
              </div>

              <div className="rounded-xl studio-inset p-3 space-y-2">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Frequency</span>
                    <span className="font-mono-tech text-cyan-300">{funcGen.frequencyHz} Hz</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1000}
                    step={0.5}
                    value={funcGen.frequencyHz}
                    onChange={(e) => onChangeFuncGen({ ...funcGen, frequencyHz: Number(e.target.value) })}
                    className="w-full accent-cyan-500"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>Amplitude (Vpk)</span>
                    <span className="font-mono-tech text-amber-300">{funcGen.amplitudeV.toFixed(1)} V</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={12}
                    step={0.5}
                    value={funcGen.amplitudeV}
                    onChange={(e) => onChangeFuncGen({ ...funcGen, amplitudeV: Number(e.target.value) })}
                    className="w-full accent-amber-500"
                  />
                </label>
              </div>

              <div className="rounded-xl studio-inset p-3 space-y-2">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span>DC Offset</span>
                    <span className="font-mono-tech text-emerald-300">{funcGen.offsetV.toFixed(1)} V</span>
                  </div>
                  <input
                    type="range"
                    min={-5}
                    max={5}
                    step={0.25}
                    value={funcGen.offsetV}
                    onChange={(e) => onChangeFuncGen({ ...funcGen, offsetV: Number(e.target.value) })}
                    className="w-full accent-emerald-500"
                  />
                </label>

                <div className="rounded-lg studio-elevated px-2.5 py-2 flex items-center justify-between text-[11px]">
                  <span className="opacity-75">Range (Vmin → Vmax)</span>
                  <span className="font-mono-tech text-cyan-300">
                    {(funcGen.offsetV - funcGen.amplitudeV * 0.5).toFixed(2)}V →{' '}
                    {(funcGen.offsetV + funcGen.amplitudeV * 0.5).toFixed(2)}V
                  </span>
                </div>
              </div>
            </div>
          )}

          {tab === 'bode' && bodeFft && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl studio-inset p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Bode Frequency Response</span>
                  <span className="font-mono-tech text-[11px] text-cyan-300">fc = {bodeFft.fcHz} Hz</span>
                </div>
                <svg viewBox="0 0 260 110" className="w-full h-28 bg-[#070B12] rounded-lg border border-slate-800">
                  <line x1="15" y1="20" x2="250" y2="20" stroke="#1E293B" strokeDasharray="3 3" />
                  <line x1="15" y1="60" x2="250" y2="60" stroke="#1E293B" strokeDasharray="3 3" />
                  <polyline
                    fill="none"
                    stroke="#06B6D4"
                    strokeWidth="2"
                    points={bodeFft.bode
                      .map((pt, i) => {
                        const x = 15 + (i / Math.max(1, bodeFft.bode.length - 1)) * 235;
                        const y = Math.min(100, Math.max(15, 20 - pt.magDb * 1.4));
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="1.4"
                    strokeDasharray="3 2"
                    points={bodeFft.bode
                      .map((pt, i) => {
                        const x = 15 + (i / Math.max(1, bodeFft.bode.length - 1)) * 235;
                        const y = Math.min(102, Math.max(18, 22 - pt.phaseDeg * 0.75));
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(' ')}
                  />
                </svg>
              </div>

              <div className="rounded-xl studio-inset p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Live FFT Spectrum (CH1)</span>
                  <span className="font-mono-tech text-[10.5px] opacity-70">{bodeFft.fftBins.length} bins</span>
                </div>
                <div className="h-28 bg-[#070B12] rounded-lg border border-slate-800 px-2 pb-2 pt-3 flex items-end gap-1">
                  {bodeFft.fftBins.map((bin, i) => {
                    const maxMag = Math.max(0.1, ...bodeFft.fftBins.map((b) => b.mag));
                    const pct = Math.max(4, Math.min(100, (bin.mag / maxMag) * 100));
                    return (
                      <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
                        <div
                          className="w-full rounded-t bg-emerald-400/85"
                          style={{ height: `${pct}%` }}
                          title={`${bin.freqHz} Hz: ${bin.mag} V`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'truth' && truthTable && (
            <div className="text-xs space-y-2">
              {truthTable.rows.length === 0 ? (
                <div className="rounded-xl studio-inset p-4 text-center opacity-75">
                  Place switches or push buttons + LEDs/Logic Probes on your board to auto-extract a live digital truth table.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                  <table className="w-full text-left font-mono-tech text-[11px]">
                    <thead className="studio-elevated">
                      <tr>
                        {truthTable.inputs.map((inp) => (
                          <th key={inp.id} className="px-2.5 py-1.5 border-b border-[var(--border-subtle)] text-[var(--accent-primary)]">
                            {inp.label}
                          </th>
                        ))}
                        {truthTable.outputs.map((out) => (
                          <th key={out.id} className="px-2.5 py-1.5 border-b border-[var(--border-subtle)] text-emerald-600 dark:text-emerald-300">
                            {out.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {truthTable.rows.map((r, idx) => (
                        <tr key={idx} className="border-b border-[var(--border-subtle)] hover:bg-slate-500/10">
                          {r.inBits.map((b, i) => (
                            <td key={i} className="px-2.5 py-1">{b}</td>
                          ))}
                          {r.outBits.map((b, i) => (
                            <td key={i} className={`px-2.5 py-1 font-semibold ${b ? 'text-emerald-500' : 'opacity-55'}`}>
                              {b} ({r.voltages[i]}V)
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
      </div>
    </div>
  );
};
