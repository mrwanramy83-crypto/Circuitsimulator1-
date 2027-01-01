import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Gauge,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Trash2,
  Volume2,
  Waves,
} from 'lucide-react';
import { downloadBlob } from '../engine/bomExport';
import { formatPeriodDisplay } from '../engine/frequencyCounter';
import { circuitAudio } from '../engine/soundEffects';
import {
  BreadboardComponent,
  ComponentType,
  ScopeSample,
  SimulationSnapshot,
} from '../types/circuit';

interface InstrumentsDockProps {
  samples: ScopeSample[];
  components: BreadboardComponent[];
  snapshot: SimulationSnapshot;
  isPaused: boolean;
  embedded?: boolean;
  onTogglePause: () => void;
  onPlaceProbe: (probeType: ComponentType) => void;
  onDeleteComponent: (id: string) => void;
  onClose: () => void;
}

type InstrumentTab = 'scope' | 'logic' | 'dmm' | 'freq';
type DmmMode = 'DCV' | 'ACV' | 'DCA' | 'OHM' | 'CONT';
type TriggerEdge = 'RISING' | 'FALLING' | 'OFF';
type LogicProtocol = 'RAW' | 'UART' | 'I2C' | 'SPI';

function estimateFreqAndDuty(
  samples: ScopeSample[],
  accessor: (s: ScopeSample) => number | null
): { freq: string; duty: string } {
  const valid = samples.filter((s) => accessor(s) !== null);
  if (valid.length < 4) return { freq: '-- Hz', duty: '--%' };
  const risingEdges: number[] = [];
  let highTime = 0;
  let totalSpan = 0;
  for (let i = 1; i < valid.length; i++) {
    const prev = accessor(valid[i - 1])!;
    const curr = accessor(valid[i])!;
    const dt = Math.max(0, valid[i].t - valid[i - 1].t);
    totalSpan += dt;
    if (curr >= 2.0) highTime += dt;
    if (prev < 2.0 && curr >= 2.0) risingEdges.push(valid[i].t);
  }
  const duty = totalSpan > 0 ? `${Math.round((highTime / totalSpan) * 100)}%` : '--%';
  if (risingEdges.length < 2) return { freq: '-- Hz', duty };
  const totalMs = risingEdges[risingEdges.length - 1] - risingEdges[0];
  if (totalMs <= 0) return { freq: '-- Hz', duty };
  const hz = ((risingEdges.length - 1) * 1000) / totalMs;
  return { freq: `${hz.toFixed(2)} Hz`, duty };
}

function playContinuityBeep() {
  circuitAudio.playContinuityBeep();
}

export const InstrumentsDock: React.FC<InstrumentsDockProps> = ({
  samples,
  components,
  snapshot,
  isPaused,
  embedded = false,
  onTogglePause,
  onPlaceProbe,
  onDeleteComponent,
  onClose,
}) => {
  const [tab, setTab] = useState<InstrumentTab>('scope');
  const [timeDivMs, setTimeDivMs] = useState<number>(1000);
  const [voltsDiv, setVoltsDiv] = useState<number>(2);
  const [hDivs, setHDivs] = useState<number>(4);
  const [triggerV, setTriggerV] = useState<number>(2.5);
  const [triggerEdge, setTriggerEdge] = useState<TriggerEdge>('RISING');
  const [showCursors, setShowCursors] = useState<boolean>(false);
  const [cursor1Pct, setCursor1Pct] = useState<number>(25);
  const [cursor2Pct, setCursor2Pct] = useState<number>(75);
  const [vCursor1Pct, setVCursor1Pct] = useState<number>(75);
  const [vCursor2Pct, setVCursor2Pct] = useState<number>(25);
  const [hoverPct, setHoverPct] = useState<number | null>(null);
  const [hoverVolts, setHoverVolts] = useState<number | null>(null);
  const [protocol, setProtocol] = useState<LogicProtocol>('UART');
  const [dmmMode, setDmmMode] = useState<DmmMode>('DCV');
  const [minimized, setMinimized] = useState<boolean>(
    () => !embedded && typeof window !== 'undefined' && window.innerWidth < 1024
  );

  const lastBeepRef = useRef<number>(0);

  const vDivs = 3;
  const windowMs = timeDivMs * hDivs;
  const maxVolts = voltsDiv * vDivs;

  const ch1Probe = components.find((c) => c.type === 'SCOPE_CH1');
  const ch2Probe = components.find((c) => c.type === 'SCOPE_CH2');
  const logicProbes = (['LOGIC_CH0', 'LOGIC_CH1', 'LOGIC_CH2', 'LOGIC_CH3'] as const).map((t) => ({
    type: t,
    comp: components.find((c) => c.type === t),
  }));
  const dmmPos = components.find((c) => c.type === 'DMM_POS');
  const dmmNeg = components.find((c) => c.type === 'DMM_NEG');
  const freqProbes = components.filter((c) => c.type === 'FREQ_COUNTER');

  const latest = samples[samples.length - 1];
  const ch1Stats = useMemo(() => estimateFreqAndDuty(samples, (s) => s.ch1), [samples]);
  const ch2Stats = useMemo(() => estimateFreqAndDuty(samples, (s) => s.ch2), [samples]);

  const width = 320;
  const height = 112;

  const visibleSamples = useMemo(() => {
    if (samples.length === 0) return [];
    const tEnd = samples[samples.length - 1].t;
    let tStart = tEnd - windowMs;
    if (triggerEdge !== 'OFF') {
      // Align display start slightly before latest matching edge for stable visual trigger
      for (let i = samples.length - 1; i >= 1; i--) {
        const curr = samples[i].ch1;
        const prev = samples[i - 1].ch1;
        if (curr === null || prev === null) continue;
        const hit =
          triggerEdge === 'RISING'
            ? prev < triggerV && curr >= triggerV
            : prev > triggerV && curr <= triggerV;
        if (hit && tEnd - samples[i].t < windowMs * 0.85) {
          tStart = samples[i].t - windowMs * 0.2;
          break;
        }
      }
    }
    return samples.filter((s) => s.t >= tStart && s.t <= tStart + windowMs);
  }, [samples, windowMs, triggerEdge, triggerV]);

  const scopeStartT = visibleSamples[0]?.t ?? (samples[samples.length - 1]?.t ?? 0) - windowMs;

  const buildScopePath = (accessor: (s: ScopeSample) => number | null) => {
    if (visibleSamples.length === 0) return '';
    let d = '';
    let penDown = false;
    for (const s of visibleSamples) {
      const v = accessor(s);
      if (v === null) {
        penDown = false;
        continue;
      }
      const x = ((s.t - scopeStartT) / windowMs) * width;
      const clamped = Math.max(-maxVolts * 0.08, Math.min(maxVolts, v));
      const y = height - 8 - (clamped / maxVolts) * (height - 16);
      if (!penDown) {
        d += `M ${x.toFixed(1)} ${y.toFixed(1)}`;
        penDown = true;
      } else {
        d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
    }
    return d;
  };

  const path1 = useMemo(() => buildScopePath((s) => s.ch1), [visibleSamples, scopeStartT, windowMs, maxVolts]);
  const path2 = useMemo(() => buildScopePath((s) => s.ch2), [visibleSamples, scopeStartT, windowMs, maxVolts]);

  const cursorMetrics = useMemo(() => {
    const dtMs = Math.abs(cursor2Pct - cursor1Pct) * 0.01 * windowMs;
    const sampleAtPct = (pct: number): number | null => {
      if (visibleSamples.length === 0) return null;
      const targetT = scopeStartT + (pct / 100) * windowMs;
      let best = visibleSamples[0];
      let bestDiff = Math.abs(best.t - targetT);
      for (const s of visibleSamples) {
        const diff = Math.abs(s.t - targetT);
        if (diff < bestDiff) {
          best = s;
          bestDiff = diff;
        }
      }
      return best.ch1;
    };
    const v1 = sampleAtPct(cursor1Pct);
    const v2 = sampleAtPct(cursor2Pct);
    const dv = v1 !== null && v2 !== null ? v2 - v1 : null;
    const freqHz = dtMs > 0.01 ? 1000 / dtMs : null;

    // True RMS voltage on CH1 between T1 and T2
    const tMin = scopeStartT + (Math.min(cursor1Pct, cursor2Pct) / 100) * windowMs;
    const tMax = scopeStartT + (Math.max(cursor1Pct, cursor2Pct) / 100) * windowMs;
    const bandPts: Array<{ t: number; v: number }> = [];
    for (const s of visibleSamples) {
      if (s.t >= tMin && s.t <= tMax && s.ch1 !== null && Number.isFinite(s.ch1)) {
        bandPts.push({ t: s.t, v: s.ch1 });
      }
    }
    let vRms: number | null = null;
    if (bandPts.length === 1) {
      vRms = Math.abs(bandPts[0].v);
    } else if (bandPts.length >= 2) {
      let weightedSq = 0;
      let totalDt = 0;
      for (let i = 1; i < bandPts.length; i++) {
        const segDt = Math.max(0, bandPts[i].t - bandPts[i - 1].t);
        if (segDt > 0) {
          weightedSq += 0.5 * (bandPts[i - 1].v * bandPts[i - 1].v + bandPts[i].v * bandPts[i].v) * segDt;
          totalDt += segDt;
        }
      }
      vRms =
        totalDt > 0
          ? Math.sqrt(weightedSq / totalDt)
          : Math.sqrt(bandPts.reduce((acc, p) => acc + p.v * p.v, 0) / bandPts.length);
    }

    const vc1 = (vCursor1Pct / 100) * maxVolts;
    const vc2 = (vCursor2Pct / 100) * maxVolts;
    return { dtMs, v1, v2, dv, freqHz, vRms, vc1, vc2, vcdv: vc1 - vc2 };
  }, [cursor1Pct, cursor2Pct, vCursor1Pct, vCursor2Pct, windowMs, visibleSamples, scopeStartT, maxVolts]);

  // Protocol Decoder for Logic Analyzer
  const decodedFrames = useMemo(() => {
    const tEnd = samples[samples.length - 1]?.t ?? 0;
    const vis = samples.filter((s) => s.t >= tEnd - windowMs);
    if (vis.length < 3) return ['Capture running — attach D0–D3 to decode frames'];

    if (protocol === 'RAW') {
      let edges = 0;
      for (let i = 1; i < vis.length; i++) {
        if ((vis[i - 1].logic0 ?? 0) < 1.8 && (vis[i].logic0 ?? 0) >= 1.8) edges++;
      }
      return [`D0 Rising Edges: ${edges}`, `Window: ${(windowMs / 1000).toFixed(1)}s`];
    }

    if (protocol === 'UART') {
      const bytes: string[] = [];
      let cur = 0;
      let bitIdx = 0;
      for (let i = 1; i < vis.length; i++) {
        const bit = (vis[i].logic0 ?? 0) >= 1.8 ? 1 : 0;
        const prevBit = (vis[i - 1].logic0 ?? 0) >= 1.8 ? 1 : 0;
        if (bit !== prevBit || bitIdx > 0) {
          cur = (cur << 1) | bit;
          bitIdx++;
          if (bitIdx === 8) {
            bytes.push(`0x${(cur & 0xff).toString(16).toUpperCase().padStart(2, '0')}`);
            cur = 0;
            bitIdx = 0;
            if (bytes.length >= 6) break;
          }
        }
      }
      return bytes.length > 0
        ? [`UART D0 (RX): ${bytes.join(' ')}`]
        : ['UART D0 Idle (Mark HIGH) — waiting for transitions'];
    }

    if (protocol === 'I2C') {
      let starts = 0;
      let clocks = 0;
      for (let i = 1; i < vis.length; i++) {
        const sdaPrev = (vis[i - 1].logic0 ?? 0) >= 1.8;
        const sda = (vis[i].logic0 ?? 0) >= 1.8;
        const sclPrev = (vis[i - 1].logic1 ?? 0) >= 1.8;
        const scl = (vis[i].logic1 ?? 0) >= 1.8;
        if (!sclPrev && scl) clocks++;
        if (scl && sdaPrev && !sda) starts++;
      }
      return [`I2C D0(SDA)/D1(SCL): ${starts} START · ${clocks} CLK edges`];
    }

    // SPI
    let bits = 0;
    let byteAcc = 0;
    const spiHex: string[] = [];
    for (let i = 1; i < vis.length; i++) {
      const sckPrev = (vis[i - 1].logic0 ?? 0) >= 1.8;
      const sck = (vis[i].logic0 ?? 0) >= 1.8;
      const mosi = (vis[i].logic1 ?? 0) >= 1.8 ? 1 : 0;
      if (!sckPrev && sck) {
        byteAcc = (byteAcc << 1) | mosi;
        bits++;
        if (bits === 8) {
          spiHex.push(`0x${(byteAcc & 0xff).toString(16).toUpperCase().padStart(2, '0')}`);
          byteAcc = 0;
          bits = 0;
          if (spiHex.length >= 5) break;
        }
      }
    }
    return spiHex.length > 0
      ? [`SPI D0(SCK)/D1(MOSI): ${spiHex.join(' ')}`]
      : ['SPI D0(SCK)/D1(MOSI): Attach probes to clock & data pins'];
  }, [samples, windowMs, protocol]);

  const exportLogicCsv = () => {
    const lines = ['time_ms,D0_V,D1_V,D2_V,D3_V'];
    for (const s of samples) {
      lines.push(
        `${Math.round(s.t)},${s.logic0 ?? ''},${s.logic1 ?? ''},${s.logic2 ?? ''},${s.logic3 ?? ''}`
      );
    }
    downloadBlob(
      new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }),
      `protolab_logic_${Date.now()}.csv`
    );
  };

  const exportLogicVcd = () => {
    const out: string[] = [
      '$date',
      `  ${new Date().toISOString()}`,
      '$end',
      '$version ProtoLab 3D Logic Analyzer $end',
      '$timescale 1ms $end',
      '$scope module logic $end',
      '$var wire 1 ! D0 $end',
      '$var wire 1 " D1 $end',
      '$var wire 1 # D2 $end',
      '$var wire 1 $ D3 $end',
      '$upscope $end',
      '$enddefinitions $end',
    ];
    const t0 = samples[0]?.t ?? 0;
    for (const s of samples) {
      out.push(`#${Math.max(0, Math.round(s.t - t0))}`);
      out.push(`${(s.logic0 ?? 0) >= 1.8 ? 1 : 0}!`);
      out.push(`${(s.logic1 ?? 0) >= 1.8 ? 1 : 0}"`);
      out.push(`${(s.logic2 ?? 0) >= 1.8 ? 1 : 0}#`);
      out.push(`${(s.logic3 ?? 0) >= 1.8 ? 1 : 0}$`);
    }
    downloadBlob(
      new Blob([out.join('\n')], { type: 'text/plain;charset=utf-8' }),
      `protolab_logic_${Date.now()}.vcd`
    );
  };

  // Compute DMM reading (including Ohmmeter & Continuity)
  const dmmReading = useMemo(() => {
    const vPos = dmmPos ? snapshot.holes[dmmPos.anchorHole]?.voltage ?? null : null;
    const vNeg = dmmNeg ? snapshot.holes[dmmNeg.anchorHole]?.voltage ?? 0 : 0;
    const netPos = dmmPos ? snapshot.holes[dmmPos.anchorHole]?.netId : null;
    const netNeg = dmmNeg ? snapshot.holes[dmmNeg.anchorHole]?.netId : null;

    if (dmmMode === 'CONT' || dmmMode === 'OHM') {
      if (!dmmPos || !dmmNeg) {
        return { val: 'OL', sub: 'Attach both DMM+ & DMM− probes', continuous: false };
      }
      if (netPos && netNeg && netPos === netNeg) {
        return {
          val: dmmMode === 'CONT' ? '0.0 Ω · BEEP' : '0.0 Ω',
          sub: 'Direct electrical continuity',
          continuous: true,
        };
      }
      // Check passive resistive branch directly between netPos & netNeg
      let parallelRecip = 0;
      for (const comp of components) {
        if (comp.type !== 'RESISTOR' && comp.type !== 'POTENTIOMETER' && comp.type !== 'LDR' && comp.type !== 'THERMISTOR') {
          continue;
        }
        const nA = snapshot.holes[comp.pinHoles[0]]?.netId;
        const nB = snapshot.holes[comp.pinHoles[comp.pinHoles.length - 1]]?.netId;
        if (
          nA &&
          nB &&
          ((nA === netPos && nB === netNeg) || (nA === netNeg && nB === netPos))
        ) {
          const r =
            snapshot.resistors[comp.id]?.effectiveOhms ??
            comp.props.resistance ??
            330;
          if (r > 0) parallelRecip += 1 / r;
        }
      }
      if (parallelRecip > 0) {
        const eq = 1 / parallelRecip;
        const formatted =
          eq >= 1_000_000
            ? `${(eq / 1_000_000).toFixed(2)} MΩ`
            : eq >= 1000
            ? `${(eq / 1000).toFixed(2)} kΩ`
            : `${eq.toFixed(1)} Ω`;
        return {
          val: formatted,
          sub: eq < 50 ? 'Low resistance path' : 'Measured resistive branch',
          continuous: eq < 50,
        };
      }
      return { val: 'OL (Open)', sub: 'No continuity between probes', continuous: false };
    }

    if (dmmMode === 'ACV') {
      const vals = samples.map((s) => s.ch1).filter((v): v is number => v !== null);
      if (vals.length < 2) return { val: '0.00 Vpp', sub: 'Monitor CH1 for Vpp', continuous: false };
      const vpp = Math.max(...vals) - Math.min(...vals);
      return { val: `${vpp.toFixed(2)} Vpp`, sub: 'Peak-to-peak on CH1', continuous: false };
    }
    if (dmmMode === 'DCA') {
      const totalMa = Object.values(snapshot.resistors).reduce((acc, r) => acc + r.currentMa, 0);
      return { val: `${totalMa.toFixed(1)} mA`, sub: 'Total passive branch current', continuous: false };
    }
    if (vPos === null) return { val: '--- V', sub: 'Place DMM+ probe on any node', continuous: false };
    const diff = vPos - (vNeg ?? 0);
    return {
      val: `${diff >= 0 ? '+' : ''}${diff.toFixed(2)} V`,
      sub: dmmNeg ? `${dmmPos?.anchorHole} vs ${dmmNeg.anchorHole}` : `${dmmPos?.anchorHole} vs GND`,
      continuous: false,
    };
  }, [dmmMode, dmmPos, dmmNeg, snapshot.holes, snapshot.resistors, samples, components]);

  useEffect(() => {
    if (tab === 'dmm' && dmmMode === 'CONT' && dmmReading.continuous) {
      const now = Date.now();
      if (now - lastBeepRef.current > 900) {
        lastBeepRef.current = now;
        playContinuityBeep();
      }
    }
  }, [tab, dmmMode, dmmReading.continuous]);

  if (minimized && !embedded) {
    return (
      <div className="pointer-events-auto flex items-center gap-2 rounded-xl studio-surface px-3 py-2 shadow-xl">
        <Waves className="w-4 h-4 text-[var(--accent-primary)]" />
        <span className="text-xs font-medium">Instruments</span>
        <span className="font-mono-tech text-[11px] text-amber-600 dark:text-amber-400">
          {latest?.ch1 !== null && latest?.ch1 !== undefined ? `${latest.ch1.toFixed(1)}V` : '---'}
        </span>
        <button type="button" onClick={() => setMinimized(false)} aria-label="Expand instruments" className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? 'w-full space-y-2.5'
          : 'pointer-events-auto w-[min(368px,calc(100vw-16px))] max-h-[58dvh] sm:max-h-[78dvh] overflow-y-auto rounded-xl studio-surface p-3 shadow-2xl space-y-2.5'
      }
    >
      {/* Header & Instrument Tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 studio-inset p-0.5 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('scope')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 ${
              tab === 'scope' ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Waves className="w-3 h-3" /> Scope
          </button>
          <button
            type="button"
            onClick={() => setTab('logic')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 ${
              tab === 'logic' ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Activity className="w-3 h-3" /> Logic
          </button>
          <button
            type="button"
            onClick={() => setTab('dmm')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 ${
              tab === 'dmm' ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Gauge className="w-3 h-3" /> DMM
          </button>
          <button
            type="button"
            onClick={() => setTab('freq')}
            className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 ${
              tab === 'freq' ? 'bg-purple-500/25 text-purple-700 dark:text-purple-300' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Activity className="w-3 h-3" /> Freq
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onTogglePause}
            aria-label={isPaused ? 'Resume capture' : 'Pause capture'}
            className="p-1 rounded studio-elevated hover:opacity-90"
          >
            {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
          {!embedded && (
            <>
              <button type="button" onClick={() => setMinimized(true)} aria-label="Minimize instruments" className="p-1 rounded hover:bg-slate-500/15 opacity-70 hover:opacity-100">
                <Minimize2 className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={onClose} aria-label="Close instruments" className="px-1.5 py-0.5 rounded text-[11px] opacity-70 hover:opacity-100 hover:bg-slate-500/15">
                ✕
              </button>
            </>
          )}
        </div>
      </div>

      {/* TAB 1: OSCILLOSCOPE */}
      {tab === 'scope' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono-tech opacity-85">
            <div className="flex items-center gap-0.5">
              <span>T/Div:</span>
              {[250, 500, 1000, 2000].map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => setTimeDivMs(ms)}
                  className={`px-1 py-0.5 rounded ${timeDivMs === ms ? 'bg-cyan-500/25 text-cyan-300 font-semibold' : 'hover:bg-slate-800'}`}
                >
                  {ms >= 1000 ? `${ms / 1000}s` : `${ms}m`}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-0.5">
              <span>Grid:</span>
              {[4, 6, 8].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setHDivs(n)}
                  className={`px-1 py-0.5 rounded ${hDivs === n ? 'bg-emerald-500/25 text-emerald-300 font-semibold' : 'hover:bg-slate-800'}`}
                >
                  {n}H
                </button>
              ))}
            </div>
            <div className="flex items-center gap-0.5">
              <span>V/Div:</span>
              {[1, 2, 5].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVoltsDiv(v)}
                  className={`px-1 py-0.5 rounded ${voltsDiv === v ? 'bg-amber-500/25 text-amber-300 font-semibold' : 'hover:bg-slate-800'}`}
                >
                  {v}V
                </button>
              ))}
            </div>
          </div>

          <div dir="ltr" className="rounded-lg bg-[#070B12] border border-slate-800 overflow-hidden relative">
            <svg
              viewBox={`0 0 ${width} ${height + 12}`}
              className="w-full h-[124px] block cursor-crosshair select-none"
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const xSvg = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
                const ySvg = ((e.clientY - rect.top) / Math.max(1, rect.height)) * (height + 12);
                setHoverPct(Math.max(0, Math.min(100, (xSvg / width) * 100)));
                const plotY = Math.max(8, Math.min(height - 8, ySvg));
                setHoverVolts(((height - 8 - plotY) / (height - 16)) * maxVolts);
              }}
              onMouseLeave={() => {
                setHoverPct(null);
                setHoverVolts(null);
              }}
            >
              {/* Configurable horizontal time divisions */}
              {Array.from({ length: hDivs + 1 }).map((_, idx) => {
                const x = (idx / hDivs) * width;
                const tMs = idx * timeDivMs;
                const tLbl = tMs === 0 ? '0' : tMs >= 1000 ? `${(tMs / 1000).toFixed(tMs % 1000 === 0 ? 0 : 1)}s` : `${tMs}m`;
                return (
                  <g key={`hd-${idx}`}>
                    {idx > 0 && idx < hDivs && (
                      <line x1={x} y1={0} x2={x} y2={height} stroke="#1E293B" strokeWidth={0.7} strokeDasharray="2 3" />
                    )}
                    {(hDivs <= 6 || idx % 2 === 0 || idx === hDivs) && (
                      <text
                        x={x}
                        y={height + 9}
                        textAnchor={idx === 0 ? 'start' : idx === hDivs ? 'end' : 'middle'}
                        fill="#64748B"
                        fontSize={7.2}
                        className="font-mono-tech"
                      >
                        {tLbl}
                      </text>
                    )}
                  </g>
                );
              })}
              {/* Vertical voltage divisions & labels */}
              {Array.from({ length: vDivs + 1 }).map((_, idx) => {
                const y = 8 + (idx / vDivs) * (height - 16);
                const vVal = maxVolts - idx * voltsDiv;
                return (
                  <g key={`vd-${idx}`}>
                    <line x1={0} y1={y} x2={width} y2={y} stroke={idx === vDivs ? '#334155' : '#1E293B'} strokeWidth={0.7} strokeDasharray={idx === vDivs ? undefined : '2 3'} />
                    <text x={3} y={Math.max(7, y - 2)} fill="#64748B" fontSize={6.8} className="font-mono-tech">
                      {vVal}V
                    </text>
                  </g>
                );
              })}
              {/* Trigger line */}
              {triggerEdge !== 'OFF' && (
                <line
                  x1={0}
                  y1={height - 8 - (triggerV / maxVolts) * (height - 16)}
                  x2={width}
                  y2={height - 8 - (triggerV / maxVolts) * (height - 16)}
                  stroke="#F59E0B"
                  strokeOpacity={0.38}
                  strokeDasharray="3 3"
                />
              )}
              {path2 && <path d={path2} fill="none" stroke="#06B6D4" strokeWidth={1.8} strokeLinejoin="round" />}
              {path1 && <path d={path1} fill="none" stroke="#F59E0B" strokeWidth={2} strokeLinejoin="round" />}
              {/* Hover crosshair */}
              {hoverPct !== null && hoverVolts !== null && (
                <>
                  <line x1={(hoverPct / 100) * width} y1={0} x2={(hoverPct / 100) * width} y2={height} stroke="#94A3B8" strokeOpacity={0.4} strokeWidth={0.7} />
                  <line x1={0} y1={height - 8 - (hoverVolts / maxVolts) * (height - 16)} x2={width} y2={height - 8 - (hoverVolts / maxVolts) * (height - 16)} stroke="#94A3B8" strokeOpacity={0.35} strokeWidth={0.7} strokeDasharray="2 2" />
                </>
              )}
              {/* Interactive V1 & V2 voltage cursors */}
              {showCursors && (() => {
                const y1 = height - 8 - (vCursor1Pct / 100) * (height - 16);
                const y2 = height - 8 - (vCursor2Pct / 100) * (height - 16);
                return (
                  <>
                    <line x1={0} y1={y1} x2={width} y2={y1} stroke="#A78BFA" strokeWidth={1.1} strokeDasharray="3 2" />
                    <text x={width - 36} y={Math.max(8, y1 - 2)} fill="#DDD6FE" fontSize={7} className="font-mono-tech">
                      V1 {cursorMetrics.vc1.toFixed(1)}V
                    </text>
                    <line x1={0} y1={y2} x2={width} y2={y2} stroke="#38BDF8" strokeWidth={1.1} strokeDasharray="3 2" />
                    <text x={width - 36} y={Math.min(height - 3, y2 + 8)} fill="#BAE6FD" fontSize={7} className="font-mono-tech">
                      V2 {cursorMetrics.vc2.toFixed(1)}V
                    </text>
                  </>
                );
              })()}
              {/* Interactive T1 & T2 measurement cursors */}
              {showCursors && (
                <>
                  <rect
                    x={(Math.min(cursor1Pct, cursor2Pct) / 100) * width}
                    y={0}
                    width={(Math.abs(cursor2Pct - cursor1Pct) / 100) * width}
                    height={height}
                    fill="#10B981"
                    fillOpacity={0.07}
                  />
                  <line x1={(cursor1Pct / 100) * width} y1={0} x2={(cursor1Pct / 100) * width} y2={height} stroke="#10B981" strokeWidth={1.4} strokeDasharray="3 2" />
                  <text x={(cursor1Pct / 100) * width + 3} y={11} fill="#10B981" fontSize={8} className="font-mono-tech">T1</text>
                  <line x1={(cursor2Pct / 100) * width} y1={0} x2={(cursor2Pct / 100) * width} y2={height} stroke="#EC4899" strokeWidth={1.4} strokeDasharray="3 2" />
                  <text x={(cursor2Pct / 100) * width + 3} y={11} fill="#EC4899" fontSize={8} className="font-mono-tech">T2</text>
                </>
              )}
            </svg>
            {hoverPct !== null && hoverVolts !== null && (
              <div className="pointer-events-none absolute top-1 right-1 rounded bg-slate-950/90 border border-slate-700/80 px-1.5 py-0.5 font-mono-tech text-[9.5px] text-slate-200 flex items-center gap-1.5">
                <span className="text-slate-400">
                  t={Math.round((hoverPct / 100) * windowMs)}ms
                </span>
                <span className="text-violet-300">{hoverVolts.toFixed(2)}V</span>
              </div>
            )}
            {!ch1Probe && !ch2Probe && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-950/75 text-[11px] text-slate-400 text-center px-4">
                Place CH1 or CH2 probe onto any hole or pin
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono-tech opacity-85">
            <button
              type="button"
              onClick={() =>
                setTriggerEdge((e) => (e === 'RISING' ? 'FALLING' : e === 'FALLING' ? 'OFF' : 'RISING'))
              }
              className="px-1.5 py-0.5 rounded studio-elevated font-semibold"
            >
              Trig: {triggerEdge}
            </button>
            <span>{triggerV.toFixed(1)}V</span>
            <input
              type="range"
              min={0.5}
              max={Math.max(1, maxVolts - 0.5)}
              step={0.5}
              value={triggerV}
              onChange={(e) => setTriggerV(Number(e.target.value))}
              className="flex-1 min-w-[60px] accent-amber-500 h-1"
            />
            <button
              type="button"
              onClick={() => setShowCursors((s) => !s)}
              className={`px-1.5 py-0.5 rounded font-semibold ${
                showCursors ? 'bg-emerald-500/20 text-emerald-300' : 'studio-elevated'
              }`}
            >
              Cursors
            </button>
          </div>

          {showCursors && (
            <div dir="ltr" className="rounded-lg studio-inset p-2 space-y-1.5 text-[10px] font-mono-tech">
              <div className="flex items-center gap-2">
                <span className="text-emerald-400 w-5">T1</span>
                <input type="range" min={2} max={98} value={cursor1Pct} onChange={(e) => setCursor1Pct(Number(e.target.value))} className="flex-1 accent-emerald-500 h-1" />
                <span className="text-pink-400 w-5">T2</span>
                <input type="range" min={2} max={98} value={cursor2Pct} onChange={(e) => setCursor2Pct(Number(e.target.value))} className="flex-1 accent-pink-500 h-1" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-violet-400 w-5">V1</span>
                <input type="range" min={0} max={100} value={vCursor1Pct} onChange={(e) => setVCursor1Pct(Number(e.target.value))} className="flex-1 accent-violet-500 h-1" />
                <span className="text-sky-400 w-5">V2</span>
                <input type="range" min={0} max={100} value={vCursor2Pct} onChange={(e) => setVCursor2Pct(Number(e.target.value))} className="flex-1 accent-sky-500 h-1" />
              </div>
              <div className="flex flex-wrap justify-between gap-x-2.5 gap-y-0.5 text-slate-300">
                <span>ΔT: {Math.round(cursorMetrics.dtMs)}ms</span>
                <span className="text-cyan-400 font-semibold">
                  Δf:{' '}
                  {cursorMetrics.freqHz === null
                    ? '-- Hz'
                    : cursorMetrics.freqHz >= 1000
                    ? `${(cursorMetrics.freqHz / 1000).toFixed(2)}kHz`
                    : cursorMetrics.freqHz >= 1
                    ? `${cursorMetrics.freqHz.toFixed(2)}Hz`
                    : `${(cursorMetrics.freqHz * 1000).toFixed(1)}mHz`}
                </span>
                <span className="text-emerald-400 font-semibold">
                  Vrms: {cursorMetrics.vRms !== null ? `${cursorMetrics.vRms.toFixed(2)}V` : '--'}
                </span>
                <span className="text-amber-300">ΔV: {cursorMetrics.vcdv >= 0 ? '+' : ''}{cursorMetrics.vcdv.toFixed(2)}V</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tech">
            {[
              { label: 'CH1', type: 'SCOPE_CH1' as const, probe: ch1Probe, val: latest?.ch1, stats: ch1Stats, color: 'text-amber-400' },
              { label: 'CH2', type: 'SCOPE_CH2' as const, probe: ch2Probe, val: latest?.ch2, stats: ch2Stats, color: 'text-cyan-400' },
            ].map((ch) => (
              <div key={ch.label} className="flex items-center justify-between rounded-lg studio-inset px-2 py-1.5">
                <div className="min-w-0">
                  <div className={`font-semibold truncate ${ch.color}`}>{ch.label} · {ch.probe ? ch.probe.anchorHole : 'Off'}</div>
                  <div className="text-[10px] opacity-75">
                    {ch.val !== null && ch.val !== undefined ? `${ch.val.toFixed(2)}V` : '---'} · {ch.stats.freq}
                  </div>
                  <div className="text-[9.5px] opacity-65">Duty: {ch.stats.duty}</div>
                </div>
                {ch.probe ? (
                  <button type="button" onClick={() => onDeleteComponent(ch.probe!.id)} className="p-1 opacity-70 hover:text-red-400">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button type="button" onClick={() => onPlaceProbe(ch.type)} className="flex items-center gap-0.5 px-1.5 py-1 rounded studio-elevated text-[10px]">
                    <Plus className="w-3 h-3" /> Place
                  </button>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* TAB 2: 4-CHANNEL LOGIC ANALYZER + DECODER + CSV/VCD EXPORT */}
      {tab === 'logic' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-1 text-[10px] font-mono-tech">
            <div className="flex items-center gap-1">
              {(['RAW', 'UART', 'I2C', 'SPI'] as const).map((proto) => (
                <button
                  key={proto}
                  type="button"
                  onClick={() => setProtocol(proto)}
                  className={`px-1.5 py-0.5 rounded font-semibold ${
                    protocol === proto ? 'bg-emerald-500/25 text-emerald-300' : 'studio-elevated opacity-75'
                  }`}
                >
                  {proto}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={exportLogicCsv}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded studio-elevated hover:opacity-90"
                title="Export CSV"
              >
                <Download className="w-3 h-3" /> CSV
              </button>
              <button
                type="button"
                onClick={exportLogicVcd}
                className="flex items-center gap-0.5 px-1.5 py-0.5 rounded studio-elevated hover:opacity-90"
                title="Export IEEE 1364 VCD"
              >
                <Download className="w-3 h-3" /> VCD
              </button>
            </div>
          </div>

          <div className="rounded-lg bg-[#070B12] border border-slate-800 p-2 space-y-1.5">
            {logicProbes.map((lp, rowIdx) => {
              const colors = ['#10B981', '#F59E0B', '#06B6D4', '#A855F7'];
              const accessor = (s: ScopeSample) => (rowIdx === 0 ? s.logic0 : rowIdx === 1 ? s.logic1 : rowIdx === 2 ? s.logic2 : s.logic3);
              const tEnd = samples[samples.length - 1]?.t ?? 0;
              const tStart = tEnd - windowMs;
              const vis = samples.filter((s) => s.t >= tStart);
              let d = '';
              vis.forEach((s, idx) => {
                const v = accessor(s);
                if (v === null) return;
                const x = ((s.t - tStart) / windowMs) * 240;
                const y = v >= 1.8 ? 3 : 17;
                d += idx === 0 || !d ? `M ${x.toFixed(1)} ${y}` : ` L ${x.toFixed(1)} ${y}`;
              });

              return (
                <div key={lp.type} className="flex items-center gap-2">
                  <div className="w-16 shrink-0 text-[10px] font-mono-tech flex items-center justify-between">
                    <span style={{ color: colors[rowIdx] }} className="font-semibold">D{rowIdx}</span>
                    {lp.comp ? (
                      <button type="button" onClick={() => onDeleteComponent(lp.comp!.id)} className="text-slate-500 hover:text-red-400">×</button>
                    ) : (
                      <button type="button" onClick={() => onPlaceProbe(lp.type)} className="text-slate-400 hover:text-white">+</button>
                    )}
                  </div>
                  <svg viewBox="0 0 240 20" className="flex-1 h-5 bg-slate-950/70 rounded">
                    {d && <path d={d} fill="none" stroke={colors[rowIdx]} strokeWidth={1.6} />}
                  </svg>
                </div>
              );
            })}
          </div>

          <div className="rounded-lg studio-inset p-2 font-mono-tech text-[10px] text-emerald-300 space-y-0.5">
            {decodedFrames.map((line, i) => (
              <div key={i} className="truncate">{line}</div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: DIGITAL MULTIMETER */}
      {tab === 'dmm' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-5 gap-1">
            {([
              ['DCV', 'DC V'],
              ['ACV', 'AC Vpp'],
              ['DCA', 'mA'],
              ['OHM', 'Ω'],
              ['CONT', 'Cont'],
            ] as const).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => setDmmMode(m)}
                className={`py-1.5 rounded-lg text-[10.5px] font-mono-tech font-semibold ${
                  dmmMode === m ? 'bg-amber-500 text-slate-950' : 'studio-elevated opacity-85'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="rounded-lg bg-[#070B12] border border-slate-800 p-3 flex items-center justify-between gap-2">
            <div>
              <div className="font-mono-tech text-2xl font-semibold text-amber-400">{dmmReading.val}</div>
              <div className="font-mono-tech text-[11px] text-slate-400 mt-0.5">{dmmReading.sub}</div>
            </div>
            {dmmMode === 'CONT' && (
              <Volume2 className={`w-5 h-5 shrink-0 ${dmmReading.continuous ? 'text-emerald-400 animate-pulse' : 'text-slate-600'}`} />
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono-tech">
            <div className="flex items-center justify-between rounded-lg studio-inset px-2 py-1.5">
              <span className="text-red-400 truncate">{dmmPos ? `DMM+ (${dmmPos.anchorHole})` : 'DMM+ Off'}</span>
              {dmmPos ? (
                <button type="button" onClick={() => onDeleteComponent(dmmPos.id)} className="opacity-70 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
              ) : (
                <button type="button" onClick={() => onPlaceProbe('DMM_POS')} className="text-amber-300 text-[10px]">+ Place</button>
              )}
            </div>
            <div className="flex items-center justify-between rounded-lg studio-inset px-2 py-1.5">
              <span className="opacity-85 truncate">{dmmNeg ? `COM (${dmmNeg.anchorHole})` : 'COM → GND'}</span>
              {dmmNeg ? (
                <button type="button" onClick={() => onDeleteComponent(dmmNeg.id)} className="opacity-70 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
              ) : (
                <button type="button" onClick={() => onPlaceProbe('DMM_NEG')} className="text-sky-300 text-[10px]">+ Place</button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DIGITAL FREQUENCY COUNTER PROBES */}
      {tab === 'freq' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono-tech text-purple-300 font-semibold">
              Digital Frequency Counter ({freqProbes.length} active)
            </span>
            <button
              type="button"
              onClick={() => onPlaceProbe('FREQ_COUNTER')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-500/20 border border-purple-500/40 text-purple-200 hover:bg-purple-500/30 text-[10.5px] font-mono-tech font-semibold"
            >
              <Plus className="w-3 h-3" /> Place Freq Probe
            </button>
          </div>

          {freqProbes.length === 0 ? (
            <div className="rounded-lg bg-[#070B12] border border-slate-800 p-3 text-center text-[11px] text-slate-400 font-mono-tech">
              No frequency counter probe attached yet. Click &ldquo;Place Freq Probe&rdquo; and snap onto any NE555, Crystal, Divider, or MCU clock node.
            </div>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto pr-0.5">
              {freqProbes.map((fp, idx) => {
                const st = snapshot.freqCounters?.[fp.id];
                return (
                  <div
                    key={fp.id}
                    className="rounded-lg bg-[#070B12] border border-purple-500/30 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[10px] font-mono-tech font-bold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300">
                          FC{idx + 1} · {fp.anchorHole}
                        </span>
                        <span className="font-mono-tech text-lg font-bold text-purple-200 truncate">
                          {st?.formattedFreq ?? '--- Hz'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteComponent(fp.id)}
                        className="p-1 text-slate-400 hover:text-red-400"
                        title="Remove frequency probe"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono-tech text-slate-400">
                      <div className="rounded bg-slate-900/90 px-1.5 py-1">
                        Period: <span className="text-slate-200">{formatPeriodDisplay(st?.periodMs ?? null)}</span>
                      </div>
                      <div className="rounded bg-slate-900/90 px-1.5 py-1">
                        Duty: <span className="text-slate-200">{st?.dutyCyclePct !== null && st?.dutyCyclePct !== undefined ? `${st.dutyCyclePct}%` : '--%'}</span>
                      </div>
                      <div className="rounded bg-slate-900/90 px-1.5 py-1">
                        Edges: <span className="text-purple-300">{st?.edgeCount ?? 0}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
