import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Crosshair,
  Download,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { downloadBlob } from '../engine/bomExport';
import {
  BreadboardComponent,
  ComponentType,
  NetLabel,
  ScopeSample,
  SimulationSnapshot,
} from '../types/circuit';
import { StudioLang } from '../types/studio';

interface OscilloscopeBottomSheetProps {
  open: boolean;
  onClose: () => void;
  lang: StudioLang;
  samples: ScopeSample[];
  components: BreadboardComponent[];
  netLabels: NetLabel[];
  snapshot: SimulationSnapshot;
  ch1Hole: string | null;
  ch2Hole: string | null;
  onChangeChannelHole: (channel: 1 | 2, holeId: string | null) => void;
  onPlaceProbe: (probeType: Extract<ComponentType, 'SCOPE_CH1' | 'SCOPE_CH2'>) => void;
  onDeleteProbe: (compId: string) => void;
  probedHole: string | null;
  isPaused: boolean;
  onTogglePause: () => void;
  onClearSamples: () => void;
  onOpenFullInstruments?: () => void;
}

type TriggerEdge = 'RISING' | 'FALLING' | 'OFF';
type TriggerSource = 1 | 2;
type TraceRenderMode = 'step' | 'linear';

interface NodeOption {
  holeId: string;
  label: string;
  group: 'timers' | 'active' | 'labels' | 'holes';
  voltage: number | null;
}

interface ChannelStats {
  freqHz: number | null;
  freqLabel: string;
  dutyLabel: string;
  vppLabel: string;
  minMaxLabel: string;
}

function computeChannelStats(
  samples: ScopeSample[],
  accessor: (s: ScopeSample) => number | null
): ChannelStats {
  const valid: Array<{ t: number; v: number }> = [];
  for (const s of samples) {
    const v = accessor(s);
    if (v !== null && Number.isFinite(v)) valid.push({ t: s.t, v });
  }
  if (valid.length < 2) {
    return {
      freqHz: null,
      freqLabel: '-- Hz',
      dutyLabel: '--%',
      vppLabel: '-- Vpp',
      minMaxLabel: '-- / --',
    };
  }

  let vMin = Infinity;
  let vMax = -Infinity;
  for (const pt of valid) {
    if (pt.v < vMin) vMin = pt.v;
    if (pt.v > vMax) vMax = pt.v;
  }
  const vpp = Math.max(0, vMax - vMin);
  const mid = vpp > 0.4 ? vMin + vpp * 0.5 : 1.8;

  const risingEdges: number[] = [];
  let highTime = 0;
  let totalSpan = 0;

  for (let i = 1; i < valid.length; i++) {
    const prev = valid[i - 1];
    const curr = valid[i];
    const dt = Math.max(0, curr.t - prev.t);
    totalSpan += dt;
    if (curr.v >= mid) highTime += dt;
    if (vpp > 0.35 && prev.v < mid && curr.v >= mid) {
      risingEdges.push(curr.t);
    }
  }

  const dutyLabel =
    vpp > 0.35 && totalSpan > 0 ? `${Math.round((highTime / totalSpan) * 100)}%` : '--%';

  let freqHz: number | null = null;
  let freqLabel = vpp <= 0.2 ? 'DC' : '-- Hz';

  if (risingEdges.length >= 2) {
    const spanMs = risingEdges[risingEdges.length - 1] - risingEdges[0];
    if (spanMs > 0) {
      freqHz = ((risingEdges.length - 1) * 1000) / spanMs;
      freqLabel =
        freqHz >= 1000
          ? `${(freqHz / 1000).toFixed(2)} kHz`
          : `${freqHz.toFixed(2)} Hz`;
    }
  }

  return {
    freqHz,
    freqLabel,
    dutyLabel,
    vppLabel: `${vpp.toFixed(2)} Vpp`,
    minMaxLabel: `${vMin.toFixed(1)}V / ${vMax.toFixed(1)}V`,
  };
}

export const OscilloscopeBottomSheet: React.FC<OscilloscopeBottomSheetProps> = ({
  open,
  onClose,
  lang,
  samples,
  components,
  netLabels,
  snapshot,
  ch1Hole,
  ch2Hole,
  onChangeChannelHole,
  onPlaceProbe,
  onDeleteProbe,
  probedHole,
  isPaused,
  onTogglePause,
  onClearSamples,
  onOpenFullInstruments,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [ch1Enabled, setCh1Enabled] = useState(true);
  const [ch2Enabled, setCh2Enabled] = useState(true);
  const [timeDivMs, setTimeDivMs] = useState<number>(250); // 10 divs => 2.5s window ideal for NE555 1-5 Hz
  const [voltsDiv, setVoltsDiv] = useState<number>(2); // 6 divs => 0..12V
  const [triggerSource, setTriggerSource] = useState<TriggerSource>(1);
  const [triggerEdge, setTriggerEdge] = useState<TriggerEdge>('RISING');
  const [triggerV, setTriggerV] = useState<number>(2.5);
  const [traceMode, setTraceMode] = useState<TraceRenderMode>('step');
  const [showCursors, setShowCursors] = useState<boolean>(false);
  const [cursor1Pct, setCursor1Pct] = useState<number>(25);
  const [cursor2Pct, setCursor2Pct] = useState<number>(65);
  const [manualHoleInput, setManualHoleInput] = useState<{ ch: 1 | 2; value: string } | null>(null);
  const [hoverPct, setHoverPct] = useState<number | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const ch1ProbeComp = useMemo(
    () => components.find((c) => c.type === 'SCOPE_CH1') ?? null,
    [components]
  );
  const ch2ProbeComp = useMemo(
    () => components.find((c) => c.type === 'SCOPE_CH2') ?? null,
    [components]
  );

  // Build quick selectable circuit nodes from components, net labels, and active holes
  const nodeOptions = useMemo<NodeOption[]>(() => {
    const byHole = new Map<string, NodeOption>();

    // 1. Prioritize Timer ICs (NE555 / LM556) clock & control pins
    for (const c of components) {
      if (c.type === 'NE555' || c.type === 'LM556') {
        const cat = COMPONENT_CATALOG[c.type];
        c.pinHoles.forEach((h, idx) => {
          if (!h) return;
          const pinName = cat.pins[idx]?.name ?? `Pin ${idx + 1}`;
          if (pinName === 'GND' || pinName === 'VCC') return;
          if (!byHole.has(h)) {
            byHole.set(h, {
              holeId: h,
              label: `${cat.shortName} · ${pinName} (${h})`,
              group: 'timers',
              voltage: snapshot.holes[h]?.voltage ?? null,
            });
          }
        });
      }
    }

    // 2. Other active components (ICs, MCUs, LEDs, Switches, Pots, Resistors)
    for (const c of components) {
      if (
        c.type === 'SCOPE_CH1' ||
        c.type === 'SCOPE_CH2' ||
        c.type.startsWith('LOGIC_CH') ||
        c.type === 'DMM_POS' ||
        c.type === 'DMM_NEG' ||
        c.type === 'FREQ_COUNTER'
      ) {
        continue;
      }
      const cat = COMPONENT_CATALOG[c.type];
      c.pinHoles.forEach((h, idx) => {
        if (!h || byHole.has(h)) return;
        const pinName = cat.pins[idx]?.name ?? `P${idx + 1}`;
        const tag = c.props.label ? `${c.props.label}` : cat.shortName;
        byHole.set(h, {
          holeId: h,
          label: `${tag} · ${pinName} (${h})`,
          group: 'active',
          voltage: snapshot.holes[h]?.voltage ?? null,
        });
      });
    }

    // 3. Net Labels
    for (const nl of netLabels) {
      if (!nl.holeId) continue;
      byHole.set(nl.holeId, {
        holeId: nl.holeId,
        label: `${nl.name} (${nl.holeId})`,
        group: 'labels',
        voltage: snapshot.holes[nl.holeId]?.voltage ?? null,
      });
    }

    // 4. Ensure currently selected holes are always represented
    for (const h of [ch1Hole, ch2Hole]) {
      if (h && !byHole.has(h)) {
        byHole.set(h, {
          holeId: h,
          label: `Node ${h}`,
          group: 'holes',
          voltage: snapshot.holes[h]?.voltage ?? null,
        });
      }
    }

    return Array.from(byHole.values());
  }, [components, netLabels, snapshot.holes, ch1Hole, ch2Hole]);

  const ne555QuickTargets = useMemo(() => {
    const timer = components.find((c) => c.type === 'NE555' || c.type === 'LM556');
    if (!timer) return null;
    if (timer.type === 'NE555') {
      return {
        outHole: timer.pinHoles[2] ?? null, // Pin 3 OUT
        trigHole: timer.pinHoles[1] ?? timer.pinHoles[5] ?? null, // Pin 2 TRIG / Pin 6 THRES
        freqHz: timer.props.frequencyHz ?? 1.5,
      };
    }
    return {
      outHole: timer.pinHoles[4] ?? null, // 1OUT
      trigHole: timer.pinHoles[8] ?? null, // 2OUT
      freqHz: timer.props.frequencyHz ?? 1.5,
    };
  }, [components]);

  const hDivs = 10;
  const vDivs = 6;
  const windowMs = timeDivMs * hDivs;
  const maxVolts = voltsDiv * vDivs;
  const svgW = 680;
  const svgH = expanded ? 240 : 164;
  const padX = 34;
  const padY = 12;
  const plotW = svgW - padX - 10;
  const plotH = svgH - padY * 2;

  const visibleSamples = useMemo(() => {
    if (samples.length === 0) return [];
    const tEnd = samples[samples.length - 1].t;
    let tStart = tEnd - windowMs;

    if (triggerEdge !== 'OFF') {
      const trigAccessor = (s: ScopeSample) => (triggerSource === 1 ? s.ch1 : s.ch2);
      for (let i = samples.length - 1; i >= 1; i--) {
        const curr = trigAccessor(samples[i]);
        const prev = trigAccessor(samples[i - 1]);
        if (curr === null || prev === null) continue;
        const hit =
          triggerEdge === 'RISING'
            ? prev < triggerV && curr >= triggerV
            : prev > triggerV && curr <= triggerV;
        if (hit && tEnd - samples[i].t < windowMs * 0.85) {
          tStart = samples[i].t - windowMs * 0.18;
          break;
        }
      }
    }

    return samples.filter((s) => s.t >= tStart && s.t <= tStart + windowMs);
  }, [samples, windowMs, triggerEdge, triggerSource, triggerV]);

  const scopeStartT =
    visibleSamples[0]?.t ?? (samples[samples.length - 1]?.t ?? 0) - windowMs;

  const mapVoltageToY = (v: number) => {
    const clamped = Math.max(-voltsDiv * 0.25, Math.min(maxVolts, v));
    return padY + plotH - (clamped / maxVolts) * plotH;
  };

  const buildTracePath = (accessor: (s: ScopeSample) => number | null) => {
    if (visibleSamples.length === 0) return '';
    let d = '';
    let penDown = false;
    let prevY = 0;

    for (const s of visibleSamples) {
      const v = accessor(s);
      if (v === null) {
        penDown = false;
        continue;
      }
      const x = padX + ((s.t - scopeStartT) / windowMs) * plotW;
      const y = mapVoltageToY(v);
      if (!penDown) {
        d += `M ${x.toFixed(1)} ${y.toFixed(1)}`;
        penDown = true;
      } else if (traceMode === 'step') {
        d += ` L ${x.toFixed(1)} ${prevY.toFixed(1)} L ${x.toFixed(1)} ${y.toFixed(1)}`;
      } else {
        d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      prevY = y;
    }
    return d;
  };

  const path1 = useMemo(
    () => (ch1Enabled ? buildTracePath((s) => s.ch1) : ''),
    [ch1Enabled, visibleSamples, scopeStartT, windowMs, maxVolts, plotW, plotH, traceMode]
  );
  const path2 = useMemo(
    () => (ch2Enabled ? buildTracePath((s) => s.ch2) : ''),
    [ch2Enabled, visibleSamples, scopeStartT, windowMs, maxVolts, plotW, plotH, traceMode]
  );

  const ch1Stats = useMemo(() => computeChannelStats(visibleSamples, (s) => s.ch1), [visibleSamples]);
  const ch2Stats = useMemo(() => computeChannelStats(visibleSamples, (s) => s.ch2), [visibleSamples]);

  const latestSample = samples[samples.length - 1] ?? null;
  const ch1Now = ch1Hole ? snapshot.holes[ch1Hole]?.voltage ?? latestSample?.ch1 ?? null : null;
  const ch2Now = ch2Hole ? snapshot.holes[ch2Hole]?.voltage ?? latestSample?.ch2 ?? null : null;

  const sampleAtPct = (pct: number): ScopeSample | null => {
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
    return best;
  };

  const hoverSample = hoverPct !== null ? sampleAtPct(hoverPct) : null;

  const cursorMetrics = useMemo(() => {
    const dtMs = Math.abs(cursor2Pct - cursor1Pct) * 0.01 * windowMs;
    const s1 = sampleAtPct(cursor1Pct);
    const s2 = sampleAtPct(cursor2Pct);
    const v1 = s1?.ch1 ?? null;
    const v2 = s2?.ch1 ?? null;
    const dv = v1 !== null && v2 !== null ? v2 - v1 : null;
    const freq = dtMs > 1 ? 1000 / dtMs : null;
    return { dtMs, dv, freq };
  }, [cursor1Pct, cursor2Pct, windowMs, visibleSamples, scopeStartT]);

  const handleExportCsv = () => {
    const lines = ['time_ms,ch1_hole,ch1_V,ch2_hole,ch2_V'];
    for (const s of samples) {
      lines.push(
        `${Math.round(s.t)},${ch1Hole ?? ''},${s.ch1 ?? ''},${ch2Hole ?? ''},${s.ch2 ?? ''}`
      );
    }
    downloadBlob(
      new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }),
      `oscilloscope_capture_${Date.now()}.csv`
    );
  };

  if (!open) return null;

  const t = {
    title: lang === 'ar' ? 'راسم الإشارة الافتراضي (Oscilloscope)' : 'Virtual Oscilloscope',
    subtitle:
      lang === 'ar'
        ? 'قياس قناتين متزامنتين للجهد عبر الزمن'
        : 'Dual-channel real-time voltage vs. time analyzer',
    probePrompt:
      lang === 'ar'
        ? 'اختر نقطتين من القائمة أدناه أو اسحب مجساً على البوردة (مثل مخرج NE555)'
        : 'Select up to two circuit nodes below or place CH1/CH2 probes on the breadboard',
    auto555: lang === 'ar' ? 'التقاط إشارة NE555 تلقائياً' : 'Auto-Probe NE555 Clock',
    run: lang === 'ar' ? 'تشغيل' : 'Run',
    hold: lang === 'ar' ? 'تثبيت' : 'Hold',
    clear: lang === 'ar' ? 'مسح' : 'Clear',
    placeProbe: lang === 'ar' ? 'تثبيت مجس' : 'Place Probe',
    useProbed: lang === 'ar' ? 'النقطة المختارة' : 'Use Probed',
    moreTools: lang === 'ar' ? 'أدوات المختبر' : 'All Instruments',
  };

  return (
    <section
      role="dialog"
      aria-label={t.title}
      className="absolute inset-x-0 bottom-0 z-30 flex flex-col studio-surface border-t border-[var(--border-subtle)] rounded-t-2xl shadow-[0_-12px_36px_rgba(0,0,0,0.35)] transition-transform duration-200 ease-out"
    >
      {/* Bottom Sheet Handle & Header */}
      <div className="px-3 sm:px-4 pt-1.5 pb-2 border-b border-[var(--border-subtle)] studio-elevated rounded-t-2xl space-y-1.5">
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Compact oscilloscope height' : 'Expand oscilloscope height'}
            className="w-10 h-1.5 rounded-full bg-slate-500/40 hover:bg-slate-400/70 transition-colors cursor-ns-resize"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Waves className="w-4 h-4 text-cyan-500 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
                  {t.title}
                </h3>
                <span className="hidden md:inline text-[11px] text-[var(--text-secondary)] whitespace-nowrap">
                  · {t.subtitle}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {ne555QuickTargets?.outHole && (
              <button
                type="button"
                onClick={() => {
                  onChangeChannelHole(1, ne555QuickTargets.outHole);
                  if (ne555QuickTargets.trigHole && ne555QuickTargets.trigHole !== ne555QuickTargets.outHole) {
                    onChangeChannelHole(2, ne555QuickTargets.trigHole);
                  }
                  setCh1Enabled(true);
                  setCh2Enabled(Boolean(ne555QuickTargets.trigHole));
                }}
                className="h-7 px-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-500 hover:bg-amber-500/25 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Zap className="w-3 h-3" />
                <span>{t.auto555}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onTogglePause}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 border ${
                isPaused
                  ? 'bg-emerald-500 text-slate-950 border-transparent'
                  : 'studio-inset border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {isPaused ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3" />}
              <span>{isPaused ? t.run : t.hold}</span>
            </button>

            <button
              type="button"
              onClick={onClearSamples}
              title={t.clear}
              className="h-7 px-2 rounded-lg studio-inset border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[var(--accent-primary)]"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">{t.clear}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              title="Export CSV"
              className="h-7 px-2 rounded-lg studio-inset border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[var(--accent-primary)]"
            >
              <Download className="w-3 h-3" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            {onOpenFullInstruments && (
              <button
                type="button"
                onClick={onOpenFullInstruments}
                className="hidden sm:flex h-7 px-2 rounded-lg studio-inset border border-[var(--border-subtle)] text-[11px] font-medium items-center gap-1 whitespace-nowrap shrink-0 hover:border-[var(--accent-primary)]"
              >
                <Activity className="w-3 h-3 text-cyan-400" />
                <span>{t.moreTools}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-label={expanded ? 'Restore height' : 'Maximize height'}
              className="h-7 w-7 rounded-lg studio-inset border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close oscilloscope"
              className="h-7 px-2 rounded-lg studio-inset border border-[var(--border-subtle)] flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
            >
              <ChevronDown className="w-3.5 h-3.5" />
              <X className="w-3 h-3 sm:hidden" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Oscilloscope Body */}
      <div className="p-2.5 sm:px-4 sm:py-3 overflow-y-auto max-h-[68dvh] space-y-2.5">
        {/* Top Control Strip: Timebase, Vertical Scale, Edge Mode, Trigger, Cursors */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)]">
              <span className="px-1.5 text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
                T/Div
              </span>
              {[50, 100, 250, 500, 1000, 2000].map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => setTimeDivMs(ms)}
                  className={`px-1.5 py-0.5 rounded text-[10.5px] whitespace-nowrap shrink-0 transition-colors ${
                    timeDivMs === ms
                      ? 'bg-cyan-500/25 text-cyan-400 font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {ms >= 1000 ? `${ms / 1000}s` : `${ms}ms`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)]">
              <span className="px-1.5 text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
                V/Div
              </span>
              {[0.5, 1, 2, 5].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVoltsDiv(v)}
                  className={`px-1.5 py-0.5 rounded text-[10.5px] whitespace-nowrap shrink-0 transition-colors ${
                    voltsDiv === v
                      ? 'bg-amber-500/25 text-amber-400 font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {v}V
                </button>
              ))}
            </div>

            <div className="flex items-center gap-0.5 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setTraceMode('step')}
                className={`px-2 py-0.5 rounded text-[10.5px] whitespace-nowrap shrink-0 ${
                  traceMode === 'step'
                    ? 'studio-accent-btn font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Square
              </button>
              <button
                type="button"
                onClick={() => setTraceMode('linear')}
                className={`px-2 py-0.5 rounded text-[10.5px] whitespace-nowrap shrink-0 ${
                  traceMode === 'linear'
                    ? 'studio-accent-btn font-semibold'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Linear
              </button>
            </div>
          </div>

          {/* Trigger & Cursors */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTriggerSource((s) => (s === 1 ? 2 : 1))}
              className={`px-2 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap shrink-0 ${
                triggerSource === 1
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-400'
                  : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-400'
              }`}
            >
              Trig CH{triggerSource}
            </button>
            <button
              type="button"
              onClick={() =>
                setTriggerEdge((e) => (e === 'RISING' ? 'FALLING' : e === 'FALLING' ? 'OFF' : 'RISING'))
              }
              className="px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] text-[10.5px] font-semibold whitespace-nowrap shrink-0"
            >
              {triggerEdge === 'RISING' ? 'Rising ↗' : triggerEdge === 'FALLING' ? 'Falling ↘' : 'Free Run'}
            </button>
            {triggerEdge !== 'OFF' && (
              <label className="flex items-center gap-1.5 px-2 py-0.5 rounded-md studio-inset border border-[var(--border-subtle)]">
                <span className="text-[10px] text-amber-400">{triggerV.toFixed(1)}V</span>
                <input
                  type="range"
                  min={0.2}
                  max={Math.max(1, maxVolts - 0.5)}
                  step={0.1}
                  value={triggerV}
                  onChange={(e) => setTriggerV(Number(e.target.value))}
                  className="w-16 accent-amber-500 h-1"
                  aria-label="Trigger voltage level"
                />
              </label>
            )}
            <button
              type="button"
              onClick={() => setShowCursors((s) => !s)}
              className={`px-2 py-1 rounded-md border text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 ${
                showCursors
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                  : 'studio-inset border-[var(--border-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              <Crosshair className="w-3 h-3" />
              <span>Cursors</span>
            </button>
          </div>
        </div>

        {/* Calibrated Dark Graticule Waveform Plot */}
        <div className="rounded-xl bg-[#070B12] border border-slate-800 overflow-hidden relative">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full block cursor-crosshair select-none"
            style={{ height: expanded ? 240 : 164 }}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const xSvg = ((e.clientX - rect.left) / Math.max(1, rect.width)) * svgW;
              const pct = Math.max(0, Math.min(100, ((xSvg - padX) / plotW) * 100));
              setHoverPct(pct);
            }}
            onMouseLeave={() => setHoverPct(null)}
          >
            {/* Vertical time divisions */}
            {Array.from({ length: hDivs + 1 }).map((_, idx) => {
              const x = padX + (idx / hDivs) * plotW;
              return (
                <line
                  key={`v-${idx}`}
                  x1={x}
                  y1={padY}
                  x2={x}
                  y2={padY + plotH}
                  stroke={idx === 0 || idx === hDivs ? '#334155' : '#1E293B'}
                  strokeWidth={idx % 5 === 0 ? 1 : 0.7}
                  strokeDasharray={idx === 0 || idx === hDivs ? undefined : '2 3'}
                />
              );
            })}

            {/* Horizontal voltage divisions & scale labels */}
            {Array.from({ length: vDivs + 1 }).map((_, idx) => {
              const y = padY + (idx / vDivs) * plotH;
              const vVal = maxVolts - idx * voltsDiv;
              return (
                <g key={`h-${idx}`}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={padX + plotW}
                    y2={y}
                    stroke={idx === vDivs ? '#475569' : '#1E293B'}
                    strokeWidth={idx === vDivs ? 1 : 0.7}
                    strokeDasharray={idx === vDivs ? undefined : '2 3'}
                  />
                  <text
                    x={padX - 4}
                    y={y + 3}
                    textAnchor="end"
                    fill="#64748B"
                    fontSize={8.5}
                    className="font-mono tabular-nums"
                  >
                    {vVal % 1 === 0 ? `${vVal}V` : `${vVal.toFixed(1)}V`}
                  </text>
                </g>
              );
            })}

            {/* Trigger level line */}
            {triggerEdge !== 'OFF' && (
              <line
                x1={padX}
                y1={mapVoltageToY(triggerV)}
                x2={padX + plotW}
                y2={mapVoltageToY(triggerV)}
                stroke={triggerSource === 1 ? '#F59E0B' : '#06B6D4'}
                strokeOpacity={0.42}
                strokeWidth={1}
                strokeDasharray="4 3"
              />
            )}

            {/* Channel 2 (Cyan) & Channel 1 (Amber) Waveforms */}
            {path2 && (
              <path
                d={path2}
                fill="none"
                stroke="#06B6D4"
                strokeWidth={1.9}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
            {path1 && (
              <path
                d={path1}
                fill="none"
                stroke="#F59E0B"
                strokeWidth={2.1}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {/* Hover crosshair */}
            {hoverPct !== null && (
              <line
                x1={padX + (hoverPct / 100) * plotW}
                y1={padY}
                x2={padX + (hoverPct / 100) * plotW}
                y2={padY + plotH}
                stroke="#94A3B8"
                strokeOpacity={0.55}
                strokeWidth={1}
              />
            )}

            {/* Interactive T1 & T2 Measurement Cursors */}
            {showCursors && (
              <>
                <line
                  x1={padX + (cursor1Pct / 100) * plotW}
                  y1={padY}
                  x2={padX + (cursor1Pct / 100) * plotW}
                  y2={padY + plotH}
                  stroke="#10B981"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
                <text
                  x={padX + (cursor1Pct / 100) * plotW + 3}
                  y={padY + 10}
                  fill="#10B981"
                  fontSize={9}
                  className="font-mono font-semibold"
                >
                  T1
                </text>
                <line
                  x1={padX + (cursor2Pct / 100) * plotW}
                  y1={padY}
                  x2={padX + (cursor2Pct / 100) * plotW}
                  y2={padY + plotH}
                  stroke="#EC4899"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
                <text
                  x={padX + (cursor2Pct / 100) * plotW + 3}
                  y={padY + 10}
                  fill="#EC4899"
                  fontSize={9}
                  className="font-mono font-semibold"
                >
                  T2
                </text>
              </>
            )}
          </svg>

          {/* Live Hover Crosshair Telemetry HUD */}
          {hoverSample && (
            <div className="pointer-events-none absolute top-2 right-2 rounded-md bg-slate-950/90 border border-slate-700/80 px-2 py-1 font-mono tabular-nums text-[10.5px] text-slate-200 flex items-center gap-2.5">
              <span className="text-slate-400">
                t={((hoverSample.t - scopeStartT) / 1000).toFixed(2)}s
              </span>
              {ch1Enabled && hoverSample.ch1 !== null && (
                <span className="text-amber-400">CH1: {hoverSample.ch1.toFixed(2)}V</span>
              )}
              {ch2Enabled && hoverSample.ch2 !== null && (
                <span className="text-cyan-400">CH2: {hoverSample.ch2.toFixed(2)}V</span>
              )}
            </div>
          )}

          {/* Empty / No-Node-Probed Prompt */}
          {!ch1Hole && !ch2Hole && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 text-center px-4 gap-2">
              <p className="text-xs text-slate-300 max-w-md">{t.probePrompt}</p>
              {ne555QuickTargets?.outHole && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeChannelHole(1, ne555QuickTargets.outHole);
                    if (ne555QuickTargets.trigHole && ne555QuickTargets.trigHole !== ne555QuickTargets.outHole) {
                      onChangeChannelHole(2, ne555QuickTargets.trigHole);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5"
                >
                  <Zap className="w-3.5 h-3.5" />
                  <span>{t.auto555}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Cursor Controls when enabled */}
        {showCursors && (
          <div className="rounded-xl studio-inset border border-[var(--border-subtle)] px-3 py-2 flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums">
            <label className="flex items-center gap-2 flex-1 min-w-[140px]">
              <span className="text-emerald-400 font-semibold">T1</span>
              <input
                type="range"
                min={2}
                max={98}
                value={cursor1Pct}
                onChange={(e) => setCursor1Pct(Number(e.target.value))}
                className="flex-1 accent-emerald-500 h-1"
              />
            </label>
            <label className="flex items-center gap-2 flex-1 min-w-[140px]">
              <span className="text-pink-400 font-semibold">T2</span>
              <input
                type="range"
                min={2}
                max={98}
                value={cursor2Pct}
                onChange={(e) => setCursor2Pct(Number(e.target.value))}
                className="flex-1 accent-pink-500 h-1"
              />
            </label>
            <div className="flex items-center gap-3 text-[var(--text-primary)]">
              <span>ΔT: {Math.round(cursorMetrics.dtMs)} ms</span>
              {cursorMetrics.freq !== null && (
                <span>1/ΔT: {cursorMetrics.freq.toFixed(2)} Hz</span>
              )}
              <span>
                ΔV:{' '}
                {cursorMetrics.dv !== null
                  ? `${cursorMetrics.dv >= 0 ? '+' : ''}${cursorMetrics.dv.toFixed(2)}V`
                  : '--'}
              </span>
            </div>
          </div>
        )}

        {/* Dual-Channel Node Probing Cards (CH1 Amber & CH2 Cyan) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {([
            {
              ch: 1 as const,
              label: 'CH1',
              hole: ch1Hole,
              enabled: ch1Enabled,
              setEnabled: setCh1Enabled,
              probeComp: ch1ProbeComp,
              probeType: 'SCOPE_CH1' as const,
              val: ch1Now,
              stats: ch1Stats,
              accentText: 'text-amber-500',
              accentBorder: 'border-amber-500/35',
              dotColor: '#F59E0B',
            },
            {
              ch: 2 as const,
              label: 'CH2',
              hole: ch2Hole,
              enabled: ch2Enabled,
              setEnabled: setCh2Enabled,
              probeComp: ch2ProbeComp,
              probeType: 'SCOPE_CH2' as const,
              val: ch2Now,
              stats: ch2Stats,
              accentText: 'text-cyan-500',
              accentBorder: 'border-cyan-500/35',
              dotColor: '#06B6D4',
            },
          ]).map((channel) => {
            const isEditingHole = manualHoleInput?.ch === channel.ch;
            return (
              <div
                key={channel.label}
                className={`rounded-xl studio-inset border p-2.5 space-y-2 ${
                  channel.hole && channel.enabled
                    ? channel.accentBorder
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                {/* Channel Title + Instant Voltage + Enable/Clear */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => channel.setEnabled((v) => !v)}
                      className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-opacity whitespace-nowrap shrink-0 ${
                        channel.enabled ? 'opacity-100' : 'opacity-45'
                      }`}
                      style={{
                        backgroundColor: `${channel.dotColor}22`,
                        color: channel.dotColor,
                      }}
                    >
                      {channel.label}
                    </button>
                    <span className="font-mono tabular-nums text-sm font-semibold text-[var(--text-primary)] whitespace-nowrap">
                      {channel.val !== null ? `${channel.val.toFixed(2)} V` : '--- V'}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[var(--text-secondary)] truncate">
                      {channel.stats.freqLabel} · {channel.stats.dutyLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {probedHole && probedHole !== channel.hole && (
                      <button
                        type="button"
                        onClick={() => {
                          onChangeChannelHole(channel.ch, probedHole);
                          channel.setEnabled(true);
                        }}
                        className="px-2 py-0.5 rounded studio-elevated border border-[var(--border-subtle)] text-[10.5px] font-medium whitespace-nowrap hover:border-[var(--accent-primary)]"
                        title={`Assign ${probedHole}`}
                      >
                        {t.useProbed} ({probedHole})
                      </button>
                    )}

                    {channel.probeComp ? (
                      <button
                        type="button"
                        onClick={() => onDeleteProbe(channel.probeComp!.id)}
                        className="p-1 rounded studio-elevated text-[var(--text-secondary)] hover:text-red-400"
                        title="Remove 3D probe"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onPlaceProbe(channel.probeType)}
                        className="px-2 py-0.5 rounded studio-elevated border border-[var(--border-subtle)] text-[10.5px] font-medium flex items-center gap-0.5 whitespace-nowrap hover:border-[var(--accent-primary)]"
                      >
                        <Plus className="w-3 h-3" />
                        <span>{t.placeProbe}</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Node / Hole Selector Row */}
                <div className="flex items-center gap-1.5">
                  {isEditingHole ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const trimmed = manualHoleInput.value.trim();
                        onChangeChannelHole(channel.ch, trimmed || null);
                        channel.setEnabled(true);
                        setManualHoleInput(null);
                      }}
                      className="flex-1 flex items-center gap-1"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={manualHoleInput.value}
                        onChange={(e) =>
                          setManualHoleInput({ ch: channel.ch, value: e.target.value })
                        }
                        placeholder="0:D10"
                        className="flex-1 min-w-0 rounded-lg studio-elevated border border-[var(--accent-primary)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] outline-none"
                      />
                      <button
                        type="submit"
                        className="px-2 py-1 rounded-lg studio-accent-btn text-[10.5px] font-semibold whitespace-nowrap"
                      >
                        OK
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualHoleInput(null)}
                        className="px-1.5 py-1 rounded-lg studio-elevated text-[10.5px]"
                      >
                        ×
                      </button>
                    </form>
                  ) : (
                    <>
                      <select
                        value={channel.hole ?? ''}
                        onChange={(e) => {
                          const val = e.target.value.trim();
                          onChangeChannelHole(channel.ch, val || null);
                          if (val) channel.setEnabled(true);
                        }}
                        aria-label={`${channel.label} target circuit node`}
                        className="flex-1 min-w-0 rounded-lg studio-elevated border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-mono text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)] cursor-pointer"
                      >
                        <option value="">
                          {lang === 'ar' ? '-- اختر نقطة للقياس --' : '-- Select circuit node --'}
                        </option>
                        {nodeOptions.map((opt) => (
                          <option
                            key={opt.holeId}
                            value={opt.holeId}
                            className="bg-[var(--bg-panel)] text-[var(--text-primary)]"
                          >
                            {opt.label}
                            {opt.voltage !== null ? ` · ${opt.voltage.toFixed(1)}V` : ''}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          setManualHoleInput({ ch: channel.ch, value: channel.hole ?? '0:' })
                        }
                        className="px-2 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[10.5px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0"
                        title="Type hole ID manually (e.g. 0:D10)"
                      >
                        Hole
                      </button>

                      {channel.hole && (
                        <button
                          type="button"
                          onClick={() => onChangeChannelHole(channel.ch, null)}
                          className="px-1.5 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[10.5px] text-[var(--text-secondary)] hover:text-red-400 shrink-0"
                          title="Disconnect channel"
                        >
                          Off
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Compact Vpp / Vmin-Vmax Summary */}
                <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-[var(--text-secondary)]">
                  <span>{channel.stats.vppLabel}</span>
                  <span>Min/Max: {channel.stats.minMaxLabel}</span>
                  <span>Node: {channel.hole ?? 'None'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
