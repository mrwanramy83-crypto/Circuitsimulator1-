import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BatteryCharging,
  Bug,
  CheckCircle2,
  Flame,
  ShieldCheck,
  Sigma,
  Thermometer,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { runElectricalRulesCheck } from '../engine/erc';
import {
  computePowerBudget,
  extractBooleanAndKMap,
  gradeLabMission,
  injectPracticeFault,
  PracticeFault,
  runMonteCarloSweep,
  solveCircuitMath,
} from '../engine/logicAnalysis';
import { CircuitProject, RealWorldPhysicsConfig, SimulationSnapshot } from '../types/circuit';

interface DiagnosticsMathTabProps {
  project: CircuitProject;
  snapshot: SimulationSnapshot;
  probedHole?: string | null;
  thermalHeatmap: boolean;
  onToggleThermalHeatmap: () => void;
  onSelectComponent?: (id: string) => void;
  onProbeHole?: (holeId: string) => void;
  onUpdatePhysics: (cfg: RealWorldPhysicsConfig) => void;
  onApplyFaultProject: (faulted: CircuitProject) => void;
}

export const DiagnosticsMathTab: React.FC<DiagnosticsMathTabProps> = ({
  project,
  snapshot,
  probedHole,
  thermalHeatmap,
  onToggleThermalHeatmap,
  onSelectComponent,
  onProbeHole,
  onUpdatePhysics,
  onApplyFaultProject,
}) => {
  const [section, setSection] = useState<'health' | 'math' | 'kmap' | 'montecarlo' | 'labs'>('health');
  const [activeFault, setActiveFault] = useState<PracticeFault | null>(null);
  const [faultBackup, setFaultBackup] = useState<CircuitProject | null>(null);
  const [missionId, setMissionId] = useState('mission-gate');
  const [gradeRes, setGradeRes] = useState<{ passed: boolean; score: number; feedback: string[] } | null>(null);
  const [mcResult, setMcResult] = useState<ReturnType<typeof runMonteCarloSweep> | null>(null);

  const ercIssues = useMemo(
    () =>
      runElectricalRulesCheck({
        components: project.components,
        wires: project.wires,
        solderBridges: project.solderBridges,
        trackCuts: project.trackCuts,
        protoConfig: project.protoConfig,
        snapshot,
      }),
    [project, snapshot]
  );

  const mathRes = useMemo(
    () => solveCircuitMath(project, snapshot, probedHole ?? undefined, '0:L-1'),
    [project, snapshot, probedHole]
  );

  const kmapRes = useMemo(() => extractBooleanAndKMap(project, 0), [project]);
  const powerBudget = useMemo(() => computePowerBudget(project, snapshot), [project, snapshot]);

  const physics: RealWorldPhysicsConfig = project.realWorldPhysics ?? {
    enabled: false,
    psuRipple: false,
    switchBounce: false,
    parasiticResistance: false,
  };

  const hotComponents = useMemo(() => {
    return Object.entries(snapshot.componentTempsC ?? {})
      .map(([id, tempC]) => {
        const comp = project.components.find((c) => c.id === id);
        return {
          id,
          name: comp?.props.label || (comp ? COMPONENT_CATALOG[comp.type].shortName : id),
          tempC,
        };
      })
      .filter((x) => x.tempC > 27)
      .sort((a, b) => b.tempC - a.tempC);
  }, [snapshot.componentTempsC, project.components]);

  return (
    <div className="p-3 space-y-3 text-xs">
      {/* Compact Sub-Nav */}
      <div className="flex flex-wrap gap-1 rounded-xl studio-inset p-1">
        {(
          [
            ['health', 'ERC & Heat'],
            ['math', 'KCL / Thevenin'],
            ['kmap', 'K-Map'],
            ['montecarlo', 'Monte Carlo'],
            ['labs', 'Fault & Grade'],
          ] as const
        ).map(([id, lbl]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold transition-colors ${
              section === id ? 'studio-accent-btn' : 'opacity-75 hover:opacity-100'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* 1. ERC, THERMAL HEATMAP & REAL-WORLD PHYSICS */}
      {section === 'health' && (
        <div className="space-y-3">
          <div className="rounded-xl studio-inset p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold flex items-center gap-1.5">
                <ShieldCheck className={`w-4 h-4 ${ercIssues.length === 0 ? 'text-emerald-400' : 'text-amber-400'}`} />
                ERC &amp; Alerts ({ercIssues.length + snapshot.alerts.length})
              </span>
              <button
                type="button"
                onClick={onToggleThermalHeatmap}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold flex items-center gap-1 border ${
                  thermalHeatmap
                    ? 'bg-orange-500/20 border-orange-400/60 text-orange-800 dark:text-orange-200'
                    : 'studio-elevated border-[var(--border-subtle)]'
                }`}
              >
                <Thermometer className="w-3 h-3" /> Thermal 3D: {thermalHeatmap ? 'ON' : 'OFF'}
              </button>
            </div>
            {ercIssues.length === 0 && snapshot.alerts.length === 0 ? (
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" /> Clean electrical connectivity &amp; safe currents.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
                {ercIssues.map((iss) => (
                  <button
                    key={iss.id}
                    type="button"
                    onClick={() => {
                      if (iss.componentId) onSelectComponent?.(iss.componentId);
                    }}
                    className={`w-full text-left rounded-lg p-2 border text-[11px] ${
                      iss.severity === 'error'
                        ? 'bg-red-500/15 border-red-500/40 text-red-800 dark:text-red-200'
                        : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    <div className="font-semibold flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3 shrink-0" /> {iss.title}
                    </div>
                    <div className="opacity-80 mt-0.5">{iss.detail}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Power Budget & Battery Runtime */}
          <div className="rounded-xl studio-inset p-2.5 space-y-1.5">
            <div className="font-semibold flex items-center gap-1.5">
              <BatteryCharging className="w-4 h-4 text-emerald-400" /> Power Budget &amp; Runtime
            </div>
            <div className="grid grid-cols-2 gap-1.5 font-mono-tech text-[11px]">
              <div className="rounded-lg studio-elevated p-2">
                <div className="text-[10px] opacity-65">Draw</div>
                <div className="text-cyan-300">{powerBudget.totalCurrentMa} mA ({powerBudget.totalPowerMw} mW)</div>
              </div>
              <div className="rounded-lg studio-elevated p-2">
                <div className="text-[10px] opacity-65">18650 / 9V Life</div>
                <div className="text-amber-300">{powerBudget.liIon18650Hours}h / {powerBudget.battery9vHours}h</div>
              </div>
            </div>
          </div>

          {/* Thermal Component Table */}
          {hotComponents.length > 0 && (
            <div className="rounded-xl studio-inset p-2.5 space-y-1.5">
              <div className="font-semibold flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5 text-orange-400" /> Component Temperatures
              </div>
              <div className="space-y-1 max-h-28 overflow-y-auto">
                {hotComponents.map((hc) => (
                  <div key={hc.id} className="flex justify-between font-mono-tech text-[11px]">
                    <span className="truncate">{hc.name}</span>
                    <span className={hc.tempC > 65 ? 'text-red-400 font-semibold' : 'text-orange-300'}>
                      {hc.tempC.toFixed(1)} °C
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Non-Ideality Physics Toggles */}
          <div className="rounded-xl studio-inset p-2.5 space-y-1.5">
            <div className="font-semibold">Real-World Non-Idealities</div>
            {(
              [
                ['enabled', 'Enable Physical Non-Idealities'],
                ['psuRipple', 'Supply Ripple & Voltage Sag'],
                ['switchBounce', 'Mechanical Switch Contact Bounce'],
                ['parasiticResistance', 'PCB Trace & Jumper Impedance'],
              ] as const
            ).map(([k, lbl]) => (
              <label key={k} className="flex items-center justify-between gap-2 py-0.5 cursor-pointer">
                <span className="text-[11px]">{lbl}</span>
                <input
                  type="checkbox"
                  checked={physics[k]}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onUpdatePhysics(
                      k === 'enabled'
                        ? { ...physics, enabled: checked }
                        : { ...physics, enabled: checked ? true : physics.enabled, [k]: checked }
                    );
                  }}
                  className="accent-cyan-400"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* 2. SYMBOLIC CIRCUIT MATH (KCL/KVL & THEVENIN/NORTON) */}
      {section === 'math' && (
        <div className="space-y-2.5">
          {mathRes.thevenin && (
            <div className="rounded-xl studio-inset p-3 space-y-1.5 border border-cyan-500/30">
              <div className="font-semibold text-cyan-300 flex items-center gap-1.5">
                <Sigma className="w-4 h-4" /> Thevenin / Norton ({mathRes.thevenin.nodeA} ↔ {mathRes.thevenin.nodeB})
              </div>
              <div className="grid grid-cols-3 gap-1.5 font-mono-tech text-[11px]">
                <div className="rounded-lg studio-elevated p-2">
                  <div className="text-[10px] opacity-65">Vth</div>
                  <div className="text-emerald-300">{mathRes.thevenin.vTh} V</div>
                </div>
                <div className="rounded-lg studio-elevated p-2">
                  <div className="text-[10px] opacity-65">Rth</div>
                  <div className="text-amber-300">{mathRes.thevenin.rTh} Ω</div>
                </div>
                <div className="rounded-lg studio-elevated p-2">
                  <div className="text-[10px] opacity-65">I_Norton</div>
                  <div className="text-sky-300">{mathRes.thevenin.iNortonMa} mA</div>
                </div>
              </div>
            </div>
          )}
          <div className="rounded-xl studio-inset p-2.5 space-y-1">
            <div className="font-semibold">KCL Branch Equations</div>
            {mathRes.kclEquations.map((eq, i) => (
              <div key={i} className="font-mono-tech text-[10.5px] text-[var(--text-secondary)]">{eq}</div>
            ))}
          </div>
          <div className="rounded-xl studio-inset p-2.5 space-y-1">
            <div className="font-semibold">KVL Loop Equations</div>
            {mathRes.kvlEquations.map((eq, i) => (
              <div key={i} className="font-mono-tech text-[10.5px] text-[var(--text-secondary)]">{eq}</div>
            ))}
          </div>
        </div>
      )}

      {/* 3. BOOLEAN SIMPLIFIER & KARNAUGH MAP */}
      {section === 'kmap' && (
        <div className="rounded-xl studio-inset p-3 space-y-2.5">
          <div className="font-semibold flex items-center gap-1.5">
            <Activity className="w-4 h-4 text-emerald-500" /> Quine-McCluskey &amp; K-Map
          </div>
          {!kmapRes ? (
            <div className="text-[11px] opacity-70">
              Add at least 2 switches/buttons and an output LED or probe to extract a Boolean expression &amp; Karnaugh Map.
            </div>
          ) : (
            <>
              <div className="rounded-lg studio-elevated p-2 font-mono-tech text-[11px] text-cyan-700 dark:text-cyan-300">
                {kmapRes.expression}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-center font-mono-tech text-[11px] border-collapse">
                  <thead>
                    <tr>
                      <th className="p-1 border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                        {kmapRes.varNames.join('/')}
                      </th>
                      {kmapRes.colLabels.map((cl) => (
                        <th key={cl} className="p-1 border border-[var(--border-subtle)] text-amber-600 dark:text-amber-300">{cl}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {kmapRes.rowLabels.map((rl) => (
                      <tr key={rl}>
                        <td className="p-1 border border-[var(--border-subtle)] text-amber-600 dark:text-amber-300 font-semibold">{rl}</td>
                        {kmapRes.colLabels.map((cl) => {
                          const cell = kmapRes.cells.find((c) => c.rowLabel === rl && c.colLabel === cl);
                          const val = cell?.value ?? 0;
                          return (
                            <td
                              key={cl}
                              className={`p-1.5 border border-[var(--border-subtle)] font-bold ${
                                val === 1 ? 'bg-emerald-500/25 text-emerald-700 dark:text-emerald-300' : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {val}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* 4. MONTE CARLO TOLERANCE SWEEP */}
      {section === 'montecarlo' && (
        <div className="rounded-xl studio-inset p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Monte Carlo Tolerance Sweep (25×)</span>
            <button
              type="button"
              onClick={() => {
                const target = probedHole || project.components.find((c) => c.type === 'LED')?.pinHoles[0] || '0:A1';
                setMcResult(runMonteCarloSweep(project, target, 25));
              }}
              className="px-2.5 py-1 rounded-lg studio-accent-btn text-[11px] font-semibold"
            >
              Run Sweep
            </button>
          </div>
          {!mcResult ? (
            <div className="text-[11px] opacity-70">
              Probe any node (or click Run Sweep) to evaluate ±5% resistor &amp; capacitor manufacturing spread.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-3 gap-1.5 font-mono-tech text-[11px]">
                <div className="rounded-lg studio-elevated p-2">
                  <div className="text-[10px] opacity-60">Nominal</div>
                  <div>{mcResult.nominalV}V</div>
                </div>
                <div className="rounded-lg studio-elevated p-2">
                  <div className="text-[10px] opacity-60">Min / Max</div>
                  <div>{mcResult.minV}–{mcResult.maxV}V</div>
                </div>
                <div className="rounded-lg studio-elevated p-2">
                  <div className="text-[10px] opacity-60">σ StdDev</div>
                  <div>{mcResult.stdDevV}V</div>
                </div>
              </div>
              <div className="flex items-end gap-0.5 h-16 studio-elevated rounded-lg p-1.5">
                {mcResult.samples.map((v, i) => {
                  const norm = Math.max(8, Math.min(100, (v / Math.max(0.5, mcResult.maxV)) * 100));
                  return (
                    <div
                      key={i}
                      title={`Run #${i + 1}: ${v}V`}
                      className="flex-1 bg-[var(--accent-primary)]/80 rounded-t-sm"
                      style={{ height: `${norm}%` }}
                    />
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. FAULT INJECTION & LAB MISSION GRADER */}
      {section === 'labs' && (
        <div className="space-y-3">
          <div className="rounded-xl studio-inset p-3 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <Bug className="w-4 h-4 text-rose-500" /> Practice Fault Troubleshooting
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const res = injectPracticeFault(project);
                  if (res) {
                    if (!faultBackup) setFaultBackup(JSON.parse(JSON.stringify(project)) as CircuitProject);
                    setActiveFault(res.fault);
                    onApplyFaultProject(res.faultedProject);
                  }
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-rose-500/20 border border-rose-500/50 text-rose-800 dark:text-rose-200 font-semibold"
              >
                Inject Random Fault
              </button>
              {faultBackup && (
                <button
                  type="button"
                  onClick={() => {
                    onApplyFaultProject(faultBackup);
                    setFaultBackup(null);
                    setActiveFault(null);
                  }}
                  className="py-1.5 px-2.5 rounded-lg studio-elevated"
                >
                  Reveal / Restore
                </button>
              )}
            </div>
            {activeFault && (
              <div className="rounded-lg bg-amber-500/15 border border-amber-500/40 p-2 text-[11px] text-amber-800 dark:text-amber-200">
                <strong>Hint:</strong> {activeFault.hint}
              </div>
            )}
          </div>

          <div className="rounded-xl studio-inset p-3 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <Award className="w-4 h-4 text-amber-500" /> Automated Lab Rubric Grader
            </div>
            <div className="flex items-center gap-1.5">
              <select
                value={missionId}
                onChange={(e) => setMissionId(e.target.value)}
                className="flex-1 rounded-lg studio-elevated px-2 py-1 text-[11px]"
              >
                <option value="mission-led">LED Current-Limiting Lab</option>
                <option value="mission-gate">Digital Logic Gate Truth-Table Lab</option>
                <option value="mission-timer">NE555 / Counter Lab</option>
              </select>
              <button
                type="button"
                onClick={() => setGradeRes(gradeLabMission(project, missionId))}
                className="px-3 py-1 rounded-lg studio-accent-btn font-semibold"
              >
                Grade Build
              </button>
            </div>
            {gradeRes && (
              <div className="space-y-1 rounded-lg studio-elevated p-2">
                <div className={`font-semibold ${gradeRes.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-300'}`}>
                  Score: {gradeRes.score}% — {gradeRes.passed ? 'PASSED' : 'NEEDS FIXES'}
                </div>
                {gradeRes.feedback.map((line, i) => (
                  <div key={i} className="text-[10.5px] opacity-85">{line}</div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
