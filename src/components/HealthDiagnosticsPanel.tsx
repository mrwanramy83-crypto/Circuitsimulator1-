import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, OctagonAlert, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { ErcIssue, runElectricalRulesCheck } from '../engine/erc';
import {
  BreadboardComponent,
  ProtoBoardConfig,
  SimulationSnapshot,
  SolderBridge,
  SolderJoint,
  TrackCut,
  Wire,
} from '../types/circuit';

interface HealthDiagnosticsPanelProps {
  open: boolean;
  snapshot: SimulationSnapshot;
  components?: BreadboardComponent[];
  wires?: Wire[];
  solderJoints?: SolderJoint[];
  solderBridges?: SolderBridge[];
  trackCuts?: TrackCut[];
  protoConfig?: ProtoBoardConfig;
  onSelectComponent: (id: string) => void;
  onProbeHole?: (holeId: string) => void;
  onClose: () => void;
}

export const HealthDiagnosticsPanel: React.FC<HealthDiagnosticsPanelProps> = ({
  open,
  snapshot,
  components = [],
  wires = [],
  solderJoints = [],
  solderBridges = [],
  trackCuts = [],
  protoConfig,
  onSelectComponent,
  onProbeHole,
  onClose,
}) => {
  const [filter, setFilter] = useState<'all' | 'error' | 'warning'>('all');
  const [scanTick, setScanTick] = useState<number>(1);
  const [lastScanTime, setLastScanTime] = useState<string>(() => new Date().toLocaleTimeString());

  const ercIssues: ErcIssue[] = useMemo(() => {
    void scanTick;
    return runElectricalRulesCheck({
      components,
      wires,
      solderBridges,
      trackCuts,
      protoConfig,
      snapshot,
    });
  }, [components, wires, solderBridges, trackCuts, protoConfig, snapshot, scanTick]);

  const combinedItems = useMemo(() => {
    const list: Array<{
      id: string;
      severity: 'error' | 'warning';
      title: string;
      detail: string;
      code: string;
      componentId?: string;
      holeId?: string;
    }> = [];
    for (const e of ercIssues) {
      list.push({
        id: e.id,
        severity: e.severity === 'error' ? 'error' : 'warning',
        title: e.title,
        detail: e.detail,
        code: e.rule,
        componentId: e.componentId,
      });
    }
    for (const al of snapshot.alerts) {
      if (!list.some((x) => x.title === al.title && x.componentId === al.componentId)) {
        list.push({
          id: `sim-${al.id}`,
          severity: al.severity === 'error' ? 'error' : 'warning',
          title: al.title,
          detail: al.detail,
          code: 'SIM',
          componentId: al.componentId,
        });
      }
    }
    return list;
  }, [ercIssues, snapshot.alerts]);

  if (!open) return null;

  const errors = combinedItems.filter((a) => a.severity === 'error');
  const warnings = combinedItems.filter((a) => a.severity === 'warning');
  const filtered = combinedItems.filter((item) => filter === 'all' || item.severity === filter);
  const isHealthy = errors.length === 0 && warnings.length === 0;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl studio-surface shadow-2xl overflow-hidden max-h-[88dvh] pb-safe flex flex-col">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)] gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldCheck className={`w-5 h-5 shrink-0 ${isHealthy ? 'text-emerald-500' : 'text-amber-500'}`} />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold truncate">ERC &amp; Circuit Diagnostics</h2>
              <p className="text-xs opacity-70">
                {errors.length} errors · {warnings.length} warnings · Scanned {lastScanTime}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setScanTick((n) => n + 1);
                setLastScanTime(new Date().toLocaleTimeString());
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Check Circuit
            </button>
            <button type="button" onClick={onClose} className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl opacity-75 hover:opacity-100 hover:bg-slate-500/15 shrink-0">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-4 py-2 studio-inset border-b border-[var(--border-subtle)] text-xs">
          {([
            ['all', `All (${combinedItems.length})`],
            ['error', `Errors (${errors.length})`],
            ['warning', `Warnings (${warnings.length})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`px-2.5 py-1 rounded-lg font-medium ${
                filter === key ? 'studio-accent-btn font-semibold' : 'studio-elevated border border-[var(--border-subtle)] opacity-80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5">
          {isHealthy ? (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-4 flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
              <div>
                <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-300">ERC Passed — Zero Electrical Faults</div>
                <div className="text-xs text-emerald-700 dark:text-emerald-400/80 mt-0.5">
                  No VCC-to-GND shorts, floating logic inputs, missing decoupling caps, damaged components, or reverse-polarity caps detected.
                </div>
              </div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center text-xs opacity-65 py-6">No issues in this filter.</div>
          ) : (
            filtered.map((al) => (
              <button
                key={al.id}
                type="button"
                onClick={() => {
                  if (al.componentId) onSelectComponent(al.componentId);
                  else if (al.holeId) onProbeHole?.(al.holeId);
                  onClose();
                }}
                className={`w-full text-left rounded-xl p-3.5 border flex items-start gap-3 transition-colors ${
                  al.severity === 'error'
                    ? 'bg-red-500/10 border-red-500/40 hover:border-red-500 text-red-700 dark:text-red-100'
                    : 'bg-amber-500/10 border-amber-500/40 hover:border-amber-500 text-amber-800 dark:text-amber-100'
                }`}
              >
                {al.severity === 'error' ? (
                  <OctagonAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">{al.title}</span>
                    <span className="font-mono-tech text-[10px] opacity-70 shrink-0">{al.code}</span>
                  </div>
                  <div className="text-[11px] opacity-85 mt-0.5">{al.detail}</div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
