import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Crosshair,
  Download,
  LineChart,
  Maximize2,
  Minimize2,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sliders,
  SplitSquareHorizontal,
  Terminal,
  Trash2,
  Usb,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { downloadBlob } from '../engine/bomExport';
import { downloadPngBlob, exportSvgElementToHighResPng } from '../engine/shareExport';
import { WebSerialBridge } from '../engine/webSerialBridge';
import {
  BreadboardComponent,
  ComponentType,
  NetLabel,
  ScopeSample,
  SerialLogEntry,
  SimulationSnapshot,
} from '../types/circuit';
import { StudioLang } from '../types/studio';

export type ScopeSheetTab = 'scope' | 'serial' | 'split';

interface OscilloscopeBottomSheetProps {
  open: boolean;
  onClose: () => void;
  lang: StudioLang;
  projectName?: string;
  samples: ScopeSample[];
  serialLogs?: SerialLogEntry[];
  onPushSerialLog?: (entry: SerialLogEntry) => void;
  onClearSerialLogs?: () => void;
  components: BreadboardComponent[];
  netLabels: NetLabel[];
  snapshot: SimulationSnapshot;
  ch1Hole: string | null;
  ch2Hole: string | null;
  onChangeChannelHole: (channel: 1 | 2, holeId: string | null) => void;
  onPlaceProbe: (probeType: Extract<ComponentType, 'SCOPE_CH1' | 'SCOPE_CH2'>) => void;
  onDeleteProbe: (compId: string) => void;
  pickingChannel?: 1 | 2 | null;
  onStartPickOnBoard?: (channel: 1 | 2 | null) => void;
  probedHole: string | null;
  isPaused: boolean;
  onTogglePause: () => void;
  onClearSamples: () => void;
  onOpenFullInstruments?: () => void;
}

type TriggerEdge = 'RISING' | 'FALLING' | 'OFF';
type TriggerSource = 1 | 2;
type TraceRenderMode = 'step' | 'linear';
type SerialSubView = 'console' | 'plotter' | 'both';
type GridStyle = 'lines' | 'dots' | 'off';
type CursorMode = 'time' | 'voltage' | 'both';

interface NodeOption {
  holeId: string;
  label: string;
  group: 'timers' | 'active' | 'labels' | 'holes';
  voltage: number | null;
}

interface ChannelStats {
  freqHz: number | null;
  freqLabel: string;
  periodLabel: string;
  dutyLabel: string;
  vpp: number;
  vppLabel: string;
  vavgLabel: string;
  vrmsLabel: string;
  vMin: number;
  vMax: number;
  minMaxLabel: string;
}

const TIME_DIV_OPTIONS = [10, 25, 50, 100, 250, 500, 1000, 2000] as const;
const VOLT_DIV_OPTIONS = [0.2, 0.5, 1, 2, 5] as const;
const H_DIV_OPTIONS = [6, 8, 10, 12] as const;
const V_DIV_OPTIONS = [4, 6, 8] as const;

function formatTimeAxis(ms: number): string {
  const abs = Math.abs(ms);
  if (abs === 0) return '0';
  if (abs >= 1000) {
    const s = ms / 1000;
    return Number.isInteger(s) ? `${s}s` : `${s.toFixed(abs >= 10000 ? 0 : 2)}s`;
  }
  return `${Math.round(ms)}ms`;
}

function formatVoltageDelta(dv: number): string {
  const sign = dv >= 0 ? '+' : '';
  if (Math.abs(dv) < 1 && Math.abs(dv) > 0) {
    return `${sign}${Math.round(dv * 1000)}mV`;
  }
  return `${sign}${dv.toFixed(2)}V`;
}

function formatFreqDisplay(hz: number | null): string {
  if (hz === null || !Number.isFinite(hz) || hz <= 0) return '-- Hz';
  if (hz >= 1000) return `${(hz / 1000).toFixed(2)} kHz`;
  if (hz >= 100) return `${hz.toFixed(1)} Hz`;
  if (hz >= 1) return `${hz.toFixed(2)} Hz`;
  return `${(hz * 1000).toFixed(1)} mHz`;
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
      periodLabel: '-- ms',
      dutyLabel: '--%',
      vpp: 0,
      vppLabel: '-- Vpp',
      vavgLabel: '-- V',
      vrmsLabel: '-- V',
      vMin: 0,
      vMax: 0,
      minMaxLabel: '-- / --',
    };
  }

  let vMin = Infinity;
  let vMax = -Infinity;
  let sumV = 0;
  let sumV2 = 0;
  for (const pt of valid) {
    if (pt.v < vMin) vMin = pt.v;
    if (pt.v > vMax) vMax = pt.v;
    sumV += pt.v;
    sumV2 += pt.v * pt.v;
  }
  const vAvg = sumV / valid.length;
  const vRms = Math.sqrt(sumV2 / valid.length);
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
  let periodLabel = '-- ms';

  if (risingEdges.length >= 2) {
    const spanMs = risingEdges[risingEdges.length - 1] - risingEdges[0];
    if (spanMs > 0) {
      freqHz = ((risingEdges.length - 1) * 1000) / spanMs;
      const periodMs = 1000 / freqHz;
      freqLabel =
        freqHz >= 1000
          ? `${(freqHz / 1000).toFixed(2)} kHz`
          : `${freqHz.toFixed(2)} Hz`;
      periodLabel =
        periodMs >= 1000
          ? `${(periodMs / 1000).toFixed(2)} s`
          : `${Math.round(periodMs)} ms`;
    }
  }

  return {
    freqHz,
    freqLabel,
    periodLabel,
    dutyLabel,
    vpp,
    vppLabel: `${vpp.toFixed(2)} Vpp`,
    vavgLabel: `${vAvg.toFixed(2)} V`,
    vrmsLabel: `${vRms.toFixed(2)} V`,
    vMin,
    vMax,
    minMaxLabel: `${vMin.toFixed(1)}V / ${vMax.toFixed(1)}V`,
  };
}

function extractNumericChannels(msg: string): number[] {
  const matches = msg.match(/-?\d+(?:\.\d+)?/g);
  if (!matches) return [];
  return matches
    .slice(0, 3)
    .map((m) => Number(m))
    .filter((n) => Number.isFinite(n));
}

export const OscilloscopeBottomSheet: React.FC<OscilloscopeBottomSheetProps> = ({
  open,
  onClose,
  lang,
  projectName = 'circuit',
  samples,
  serialLogs = [],
  onPushSerialLog,
  onClearSerialLogs,
  components,
  netLabels,
  snapshot,
  ch1Hole,
  ch2Hole,
  onChangeChannelHole,
  onPlaceProbe,
  onDeleteProbe,
  pickingChannel = null,
  onStartPickOnBoard,
  probedHole,
  isPaused,
  onTogglePause,
  onClearSamples,
  onOpenFullInstruments,
}) => {
  const isAr = lang === 'ar';
  const [sheetTab, setSheetTab] = useState<ScopeSheetTab>('scope');
  const [expanded, setExpanded] = useState(false);

  // Oscilloscope state
  const [ch1Enabled, setCh1Enabled] = useState(true);
  const [ch2Enabled, setCh2Enabled] = useState(true);
  const [showMathTrace, setShowMathTrace] = useState(false);
  const [timeDivMs, setTimeDivMs] = useState<number>(250);
  const [voltsDiv, setVoltsDiv] = useState<number>(2);
  const [hDivs, setHDivs] = useState<number>(10);
  const [vDivs, setVDivs] = useState<number>(6);
  const [gridStyle, setGridStyle] = useState<GridStyle>('lines');
  const [showSubTicks, setShowSubTicks] = useState<boolean>(true);
  const [triggerSource, setTriggerSource] = useState<TriggerSource>(1);
  const [triggerEdge, setTriggerEdge] = useState<TriggerEdge>('RISING');
  const [triggerV, setTriggerV] = useState<number>(2.5);
  const [traceMode, setTraceMode] = useState<TraceRenderMode>('step');
  const [showCursors, setShowCursors] = useState<boolean>(false);
  const [cursorMode, setCursorMode] = useState<CursorMode>('both');
  const [cursorChannel, setCursorChannel] = useState<TriggerSource>(1);
  const [cursor1Pct, setCursor1Pct] = useState<number>(25);
  const [cursor2Pct, setCursor2Pct] = useState<number>(65);
  const [vCursor1Pct, setVCursor1Pct] = useState<number>(75);
  const [vCursor2Pct, setVCursor2Pct] = useState<number>(25);
  const [draggingCursor, setDraggingCursor] = useState<'t1' | 't2' | 'v1' | 'v2' | null>(null);
  const [manualHoleInput, setManualHoleInput] = useState<{ ch: 1 | 2; value: string } | null>(null);
  const [hoverPct, setHoverPct] = useState<number | null>(null);
  const [hoverVolts, setHoverVolts] = useState<number | null>(null);

  // Serial Monitor state
  const [serialSubView, setSerialSubView] = useState<SerialSubView>('both');
  const [serialFilter, setSerialFilter] = useState('');
  const [showTimestamps, setShowTimestamps] = useState(true);
  const [autoScroll, setAutoScroll] = useState(true);
  const [baudRate, setBaudRate] = useState(115200);
  const [serialInput, setSerialInput] = useState('');
  const [lineEnding, setLineEnding] = useState<'nl' | 'crnl' | 'none'>('nl');
  const [hwConnected, setHwConnected] = useState(false);
  const [hwStatus, setHwStatus] = useState('USB Ready');
  const [hwLogs, setHwLogs] = useState<SerialLogEntry[]>([]);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const serialScrollRef = useRef<HTMLDivElement | null>(null);
  const bridgeRef = useRef<WebSerialBridge | null>(null);

  useEffect(() => {
    return () => {
      void bridgeRef.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (pickingChannel) onStartPickOnBoard?.(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, pickingChannel, onStartPickOnBoard]);

  const combinedSerialLogs = useMemo(() => {
    if (hwLogs.length === 0) return serialLogs;
    return [...serialLogs, ...hwLogs].sort((a, b) => a.t - b.t).slice(-200);
  }, [serialLogs, hwLogs]);

  const filteredSerialLogs = useMemo(() => {
    const q = serialFilter.trim().toLowerCase();
    if (!q) return combinedSerialLogs;
    return combinedSerialLogs.filter(
      (entry) =>
        entry.message.toLowerCase().includes(q) || entry.boardName.toLowerCase().includes(q)
    );
  }, [combinedSerialLogs, serialFilter]);

  useEffect(() => {
    if (!autoScroll || !serialScrollRef.current) return;
    serialScrollRef.current.scrollTop = serialScrollRef.current.scrollHeight;
  }, [filteredSerialLogs.length, autoScroll, sheetTab, serialSubView]);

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

    // 1. Prioritize Timer ICs (NE555 / LM556) clock & capacitor pins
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

  const windowMs = timeDivMs * hDivs;
  const maxVolts = voltsDiv * vDivs;
  const svgW = 680;
  const svgH = expanded ? 256 : 182;
  const padX = 40;
  const padTop = 14;
  const padBottom = 22;
  const plotW = svgW - padX - 12;
  const plotH = svgH - padTop - padBottom;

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
    const clamped = Math.max(-voltsDiv * 0.4, Math.min(maxVolts, v));
    return padTop + plotH - (clamped / maxVolts) * plotH;
  };

  const buildTracePath = (
    accessor: (s: ScopeSample) => number | null,
    forceLinear = false
  ) => {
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
      } else if (traceMode === 'step' && !forceLinear) {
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
    () => (ch2Enabled ? buildTracePath((s) => s.ch2, true) : ''),
    [ch2Enabled, visibleSamples, scopeStartT, windowMs, maxVolts, plotW, plotH]
  );
  const pathMath = useMemo(
    () =>
      showMathTrace && ch1Enabled && ch2Enabled
        ? buildTracePath((s) =>
            s.ch1 !== null && s.ch2 !== null ? s.ch1 - s.ch2 : null
          )
        : '',
    [showMathTrace, ch1Enabled, ch2Enabled, visibleSamples, scopeStartT, windowMs, maxVolts, plotW, plotH, traceMode]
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
    const getCh = (s: ScopeSample | null) =>
      s === null ? null : cursorChannel === 1 ? s.ch1 : s.ch2;
    const t1V = getCh(s1);
    const t2V = getCh(s2);
    const tDv = t1V !== null && t2V !== null ? t2V - t1V : null;
    const freq = dtMs > 0.01 ? 1000 / dtMs : null;

    // Compute true RMS & average voltage over the active channel samples between T1 and T2
    const tMinPct = Math.min(cursor1Pct, cursor2Pct);
    const tMaxPct = Math.max(cursor1Pct, cursor2Pct);
    const tMin = scopeStartT + (tMinPct / 100) * windowMs;
    const tMax = scopeStartT + (tMaxPct / 100) * windowMs;
    const bandPts: Array<{ t: number; v: number }> = [];
    for (const s of visibleSamples) {
      if (s.t < tMin || s.t > tMax) continue;
      const v = getCh(s);
      if (v !== null && Number.isFinite(v)) bandPts.push({ t: s.t, v });
    }

    let vRms: number | null = null;
    let vAvg: number | null = null;
    let edgeFreqHz: number | null = null;
    if (bandPts.length === 1) {
      vRms = Math.abs(bandPts[0].v);
      vAvg = bandPts[0].v;
    } else if (bandPts.length >= 2) {
      let weightedSq = 0;
      let weightedSum = 0;
      let totalDt = 0;
      let vMinB = Infinity;
      let vMaxB = -Infinity;
      for (const p of bandPts) {
        if (p.v < vMinB) vMinB = p.v;
        if (p.v > vMaxB) vMaxB = p.v;
      }
      const mid = vMaxB - vMinB > 0.4 ? vMinB + (vMaxB - vMinB) * 0.5 : 1.8;
      const rising: number[] = [];
      for (let i = 1; i < bandPts.length; i++) {
        const p0 = bandPts[i - 1];
        const p1 = bandPts[i];
        const segDt = Math.max(0, p1.t - p0.t);
        if (segDt > 0) {
          weightedSq += 0.5 * (p0.v * p0.v + p1.v * p1.v) * segDt;
          weightedSum += 0.5 * (p0.v + p1.v) * segDt;
          totalDt += segDt;
        }
        if (vMaxB - vMinB > 0.35 && p0.v < mid && p1.v >= mid) {
          rising.push(p1.t);
        }
      }
      if (totalDt > 0) {
        vRms = Math.sqrt(weightedSq / totalDt);
        vAvg = weightedSum / totalDt;
      } else {
        const sq = bandPts.reduce((acc, p) => acc + p.v * p.v, 0);
        const sm = bandPts.reduce((acc, p) => acc + p.v, 0);
        vRms = Math.sqrt(sq / bandPts.length);
        vAvg = sm / bandPts.length;
      }
      if (rising.length >= 2) {
        const span = rising[rising.length - 1] - rising[0];
        if (span > 0) edgeFreqHz = ((rising.length - 1) * 1000) / span;
      }
    }

    const v1 = (vCursor1Pct / 100) * maxVolts;
    const v2 = (vCursor2Pct / 100) * maxVolts;
    const vDv = v1 - v2;
    const vDivSpan = Math.abs(vDv) / Math.max(0.01, voltsDiv);

    return {
      dtMs,
      t1V,
      t2V,
      tDv,
      freq,
      vRms,
      vAvg,
      edgeFreqHz,
      bandSampleCount: bandPts.length,
      v1,
      v2,
      vDv,
      vDivSpan,
    };
  }, [cursor1Pct, cursor2Pct, vCursor1Pct, vCursor2Pct, windowMs, visibleSamples, scopeStartT, cursorChannel, maxVolts, voltsDiv]);

  const showTimeCursors = showCursors && (cursorMode === 'time' || cursorMode === 'both');
  const showVoltCursors = showCursors && (cursorMode === 'voltage' || cursorMode === 'both');

  const getPointerNormalized = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xSvg = ((e.clientX - rect.left) / Math.max(1, rect.width)) * svgW;
    const ySvg = ((e.clientY - rect.top) / Math.max(1, rect.height)) * svgH;
    const pctX = Math.max(0, Math.min(100, ((xSvg - padX) / plotW) * 100));
    const pctY = Math.max(0, Math.min(100, ((padTop + plotH - ySvg) / plotH) * 100));
    return { xSvg, ySvg, pctX, pctY };
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!showCursors) return;
    const { xSvg, ySvg } = getPointerNormalized(e);
    if (xSvg < padX - 8 || xSvg > padX + plotW + 8 || ySvg < padTop - 8 || ySvg > padTop + plotH + 8) {
      return;
    }
    const candidates: Array<{ id: 't1' | 't2' | 'v1' | 'v2'; dist: number }> = [];
    if (showTimeCursors) {
      candidates.push({ id: 't1', dist: Math.abs(xSvg - (padX + (cursor1Pct / 100) * plotW)) });
      candidates.push({ id: 't2', dist: Math.abs(xSvg - (padX + (cursor2Pct / 100) * plotW)) });
    }
    if (showVoltCursors) {
      candidates.push({ id: 'v1', dist: Math.abs(ySvg - (padTop + plotH - (vCursor1Pct / 100) * plotH)) });
      candidates.push({ id: 'v2', dist: Math.abs(ySvg - (padTop + plotH - (vCursor2Pct / 100) * plotH)) });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    if (candidates[0] && candidates[0].dist <= 18) {
      setDraggingCursor(candidates[0].id);
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const { pctX, pctY } = getPointerNormalized(e);
    setHoverPct(pctX);
    setHoverVolts((pctY / 100) * maxVolts);
    if (!draggingCursor) return;
    if (draggingCursor === 't1') setCursor1Pct(Math.max(1, Math.min(99, pctX)));
    else if (draggingCursor === 't2') setCursor2Pct(Math.max(1, Math.min(99, pctX)));
    else if (draggingCursor === 'v1') setVCursor1Pct(Math.max(0, Math.min(100, pctY)));
    else if (draggingCursor === 'v2') setVCursor2Pct(Math.max(0, Math.min(100, pctY)));
  };

  const handleSvgMouseUp = () => setDraggingCursor(null);

  // Serial Plotter Data (up to 3 channels extracted from numeric logs)
  const serialPlotData = useMemo(() => {
    const series: [number[], number[], number[]] = [[], [], []];
    for (const log of combinedSerialLogs.slice(-80)) {
      const vals = extractNumericChannels(log.message);
      if (vals.length > 0) {
        series[0].push(vals[0]);
        if (vals.length > 1) series[1].push(vals[1]);
        if (vals.length > 2) series[2].push(vals[2]);
      }
    }
    const allNums = [...series[0], ...series[1], ...series[2]];
    const minV = allNums.length > 0 ? Math.min(...allNums) : 0;
    const maxV = allNums.length > 0 ? Math.max(...allNums) : 5;
    const span = Math.max(0.5, maxV - minV);
    const buildSeriesPath = (arr: number[]) => {
      if (arr.length < 2) return '';
      return arr
        .map((v, i) => {
          const x = (i / Math.max(1, arr.length - 1)) * 360;
          const y = 114 - ((v - minV) / span) * 96;
          return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
        })
        .join(' ');
    };
    return {
      series,
      minV,
      maxV,
      paths: [buildSeriesPath(series[0]), buildSeriesPath(series[1]), buildSeriesPath(series[2])],
    };
  }, [combinedSerialLogs]);

  const handleAutoScale = () => {
    const peakV = Math.max(
      ch1Enabled && ch1Hole ? ch1Stats.vMax : 0,
      ch2Enabled && ch2Hole ? ch2Stats.vMax : 0,
      ch1Now ?? 0,
      ch2Now ?? 0
    );
    const neededPerDiv = Math.max(0.2, (peakV * 1.2) / vDivs);
    const chosenV = VOLT_DIV_OPTIONS.find((v) => v >= neededPerDiv) ?? 5;
    setVoltsDiv(chosenV);

    const f = ch1Stats.freqHz ?? ch2Stats.freqHz ?? ne555QuickTargets?.freqHz ?? null;
    if (f && f > 0) {
      // Aim for ~2.5 cycles across 10 horizontal divs
      const targetWindowMs = (2.5 / f) * 1000;
      const targetPerDiv = targetWindowMs / hDivs;
      const chosenT =
        TIME_DIV_OPTIONS.reduce((best, cand) =>
          Math.abs(cand - targetPerDiv) < Math.abs(best - targetPerDiv) ? cand : best
        ) ?? 250;
      setTimeDivMs(chosenT);
    }

    const activeMin = ch1Stats.vpp > 0.3 ? ch1Stats.vMin : ch2Stats.vMin;
    const activeVpp = ch1Stats.vpp > 0.3 ? ch1Stats.vpp : ch2Stats.vpp;
    if (activeVpp > 0.3) {
      setTriggerV(Number((activeMin + activeVpp * 0.5).toFixed(1)));
    }
  };

  const handleAutoProbeNe555 = () => {
    if (!ne555QuickTargets?.outHole) return;
    onChangeChannelHole(1, ne555QuickTargets.outHole);
    if (ne555QuickTargets.trigHole && ne555QuickTargets.trigHole !== ne555QuickTargets.outHole) {
      onChangeChannelHole(2, ne555QuickTargets.trigHole);
      setCh2Enabled(true);
    }
    setCh1Enabled(true);
    setTriggerSource(1);
    setTriggerEdge('RISING');
    setTriggerV(2.5);
    const targetWindowMs = (2.5 / Math.max(0.25, ne555QuickTargets.freqHz)) * 1000;
    const targetPerDiv = targetWindowMs / hDivs;
    const chosenT =
      TIME_DIV_OPTIONS.reduce((best, cand) =>
        Math.abs(cand - targetPerDiv) < Math.abs(best - targetPerDiv) ? cand : best
      ) ?? 250;
    setTimeDivMs(chosenT);
    setVoltsDiv(1);
    if (sheetTab === 'serial') setSheetTab('split');
  };

  const handleExportCsv = () => {
    const lines = ['time_ms,ch1_hole,ch1_V,ch2_hole,ch2_V,math_V'];
    for (const s of samples) {
      const m = s.ch1 !== null && s.ch2 !== null ? (s.ch1 - s.ch2).toFixed(3) : '';
      lines.push(
        `${Math.round(s.t)},${ch1Hole ?? ''},${s.ch1 ?? ''},${ch2Hole ?? ''},${s.ch2 ?? ''},${m}`
      );
    }
    downloadBlob(
      new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }),
      `oscilloscope_capture_${Date.now()}.csv`
    );
  };

  const handleExportScopePng = async () => {
    if (!svgRef.current) return;
    try {
      const png = await exportSvgElementToHighResPng(svgRef.current, 2400, '#070B12');
      downloadPngBlob(png.blob, projectName, 'oscilloscope');
    } catch {
      // Ignore rasterization failure
    }
  };

  const handleExportSerialTxt = () => {
    const lines = combinedSerialLogs.map(
      (entry) => `[${(entry.t / 1000).toFixed(3)}s | ${entry.boardName}] ${entry.message}`
    );
    downloadBlob(
      new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }),
      `serial_log_${Date.now()}.txt`
    );
  };

  const handleSendSerial = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = serialInput.trim();
    if (!trimmed) return;
    const suffix = lineEnding === 'crnl' ? '\r\n' : lineEnding === 'nl' ? '\n' : '';
    onPushSerialLog?.({
      t: samples[samples.length - 1]?.t ?? Date.now(),
      boardName: 'TX > UART',
      message: trimmed,
    });
    if (hwConnected && bridgeRef.current) {
      await bridgeRef.current.sendCommand(`${trimmed}${suffix}`);
    }
    setSerialInput('');
  };

  const toggleHardwareSerial = async () => {
    if (hwConnected && bridgeRef.current) {
      await bridgeRef.current.disconnect();
      setHwConnected(false);
      return;
    }
    const bridge = new WebSerialBridge({
      onLine: (line) =>
        setHwLogs((prev) => [
          ...prev.slice(-79),
          { t: samples[samples.length - 1]?.t ?? Date.now(), boardName: 'USB-RX', message: line },
        ]),
      onStatus: (conn, info) => {
        setHwConnected(conn);
        setHwStatus(info);
      },
    });
    bridgeRef.current = bridge;
    await bridge.connect(baudRate);
  };

  if (!open) return null;

  const t = {
    title: isAr ? 'راسم الإشارة ومراقب المنفذ التسلسلي' : 'Oscilloscope & Serial Monitor',
    scopeTab: isAr ? 'راسم الإشارة' : 'Scope',
    serialTab: isAr ? 'المنفذ التسلسلي' : 'Serial',
    splitTab: isAr ? 'عرض مزدوج' : 'Split',
    probePrompt: isAr
      ? 'اختر نقطتين من القائمة أو التقط من اللوحة مباشرة (مثل مخرج ساعة NE555)'
      : 'Select breadboard nodes below or pick directly on the board (e.g. NE555 clock)',
    auto555: isAr ? 'التقاط ساعة NE555' : 'Auto-Probe NE555',
    autoScale: isAr ? 'ضبط تلقائي' : 'Auto-Scale',
    run: isAr ? 'تشغيل' : 'Run',
    hold: isAr ? 'تثبيت' : 'Hold',
    clear: isAr ? 'مسح' : 'Clear',
    placeProbe: isAr ? 'مجس 3D' : '3D Probe',
    useProbed: isAr ? 'المحددة' : 'Use',
    pickOnBoard: isAr ? 'التقاط من اللوحة' : 'Pick',
    pickingNow: isAr ? 'انقر أي ثقب...' : 'Click hole...',
    moreTools: isAr ? 'كل الأجهزة' : 'All Tools',
  };

  const renderScopePanel = () => (
    <div className="space-y-2.5 flex-1 min-w-0">
      {/* Top Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Timebase */}
          <div className="flex items-center gap-0.5 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)] overflow-x-auto no-scrollbar">
            <span className="px-1.5 text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
              T/Div
            </span>
            {TIME_DIV_OPTIONS.map((ms) => (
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

          {/* Vertical Scale */}
          <div className="flex items-center gap-0.5 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)]">
            <span className="px-1.5 text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
              V/Div
            </span>
            {VOLT_DIV_OPTIONS.map((v) => (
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

          {/* Configurable Timebase Grid */}
          <div
            className="flex items-center gap-1 studio-inset rounded-lg px-1.5 py-0.5 border border-[var(--border-subtle)]"
            title={isAr ? 'إعدادات شبكة محور الزمن والجهد' : 'Configure timebase & voltage grid'}
          >
            <span className="text-[10px] text-[var(--text-secondary)] whitespace-nowrap">
              {isAr ? 'الشبكة' : 'Grid'}
            </span>
            <select
              aria-label={isAr ? 'تقسيمات الزمن الأفقية' : 'Horizontal time divisions'}
              value={hDivs}
              onChange={(e) => setHDivs(Number(e.target.value))}
              className="bg-transparent text-[10.5px] text-cyan-400 font-semibold outline-none cursor-pointer"
            >
              {H_DIV_OPTIONS.map((n) => (
                <option key={n} value={n} className="bg-slate-900 text-slate-100">
                  {n}H
                </option>
              ))}
            </select>
            <span className="text-[10px] opacity-40">×</span>
            <select
              aria-label={isAr ? 'تقسيمات الجهد العمودية' : 'Vertical voltage divisions'}
              value={vDivs}
              onChange={(e) => setVDivs(Number(e.target.value))}
              className="bg-transparent text-[10.5px] text-amber-400 font-semibold outline-none cursor-pointer"
            >
              {V_DIV_OPTIONS.map((n) => (
                <option key={n} value={n} className="bg-slate-900 text-slate-100">
                  {n}V
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() =>
                setGridStyle((g) => (g === 'lines' ? 'dots' : g === 'dots' ? 'off' : 'lines'))
              }
              className="px-1.5 py-0.5 rounded text-[10px] hover:bg-slate-500/15 text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
              title={isAr ? 'تبديل نمط الشبكة' : 'Cycle grid style (lines / dots / off)'}
            >
              {gridStyle === 'lines' ? (isAr ? 'خطوط' : 'Lines') : gridStyle === 'dots' ? (isAr ? 'نقاط' : 'Dots') : isAr ? 'إيقاف' : 'Off'}
            </button>
            <button
              type="button"
              onClick={() => setShowSubTicks((s) => !s)}
              className={`px-1 py-0.5 rounded text-[10px] whitespace-nowrap ${
                showSubTicks
                  ? 'bg-cyan-500/20 text-cyan-400 font-semibold'
                  : 'text-[var(--text-secondary)] opacity-65'
              }`}
              title={isAr ? 'إظهار التقسيمات الفرعية' : 'Toggle minor graticule sub-ticks'}
            >
              {isAr ? 'فرعي' : 'Ticks'}
            </button>
          </div>

          {/* Mode + Math */}
          <div className="flex items-center gap-0.5 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setTraceMode('step')}
              className={`px-2 py-0.5 rounded text-[10.5px] whitespace-nowrap shrink-0 ${
                traceMode === 'step' ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              Square
            </button>
            <button
              type="button"
              onClick={() => setTraceMode('linear')}
              className={`px-2 py-0.5 rounded text-[10.5px] whitespace-nowrap shrink-0 ${
                traceMode === 'linear' ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              Linear
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowMathTrace((m) => !m)}
            className={`px-2 py-1 rounded-md border text-[10.5px] font-semibold whitespace-nowrap shrink-0 ${
              showMathTrace
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400'
                : 'studio-inset border-[var(--border-subtle)] text-[var(--text-secondary)]'
            }`}
            title="Plot differential CH1 - CH2 math trace"
          >
            CH1−CH2
          </button>
        </div>

        {/* Trigger, Auto-Scale, Cursors */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAutoScale}
            className="px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] hover:border-cyan-500/60 text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 text-cyan-400"
          >
            <Sliders className="w-3 h-3" />
            <span>{t.autoScale}</span>
          </button>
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
                max={Math.max(1, maxVolts - 0.3)}
                step={0.1}
                value={Math.min(triggerV, Math.max(1, maxVolts - 0.3))}
                onChange={(e) => setTriggerV(Number(e.target.value))}
                className="w-14 accent-amber-500 h-1"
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

      {/* Picking banner when user clicks Pick on Board */}
      {pickingChannel && (
        <div className="rounded-lg bg-cyan-500/15 border border-cyan-500/45 px-3 py-1.5 text-xs text-cyan-300 flex items-center justify-between gap-2">
          <span>
            {isAr
              ? `انقر على أي ثقب في البوردة لتوصيل القناة CH${pickingChannel}`
              : `Click any breadboard hole or IC pin to connect Probe CH${pickingChannel}`}
          </span>
          <button
            type="button"
            onClick={() => onStartPickOnBoard?.(null)}
            className="px-2 py-0.5 rounded bg-cyan-500/25 font-semibold text-[11px]"
          >
            {isAr ? 'إلغاء' : 'Cancel'}
          </button>
        </div>
      )}

      {/* Calibrated Dark Graticule Waveform Plot */}
      <div dir="ltr" className="rounded-xl bg-[#070B12] border border-slate-800 overflow-hidden relative">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className={`w-full block select-none ${draggingCursor ? 'cursor-grabbing' : 'cursor-crosshair'}`}
          style={{ height: svgH }}
          onMouseDown={handleSvgMouseDown}
          onMouseMove={handleSvgMouseMove}
          onMouseUp={handleSvgMouseUp}
          onMouseLeave={() => {
            setHoverPct(null);
            setHoverVolts(null);
            setDraggingCursor(null);
          }}
        >
          {/* Plot border frame */}
          <rect
            x={padX}
            y={padTop}
            width={plotW}
            height={plotH}
            fill="#070B12"
            stroke="#334155"
            strokeWidth={0.9}
          />

          {/* Configurable Timebase Grid (Lines / Dots / Off) */}
          {gridStyle === 'lines' &&
            Array.from({ length: hDivs + 1 }).map((_, idx) => {
              const x = padX + (idx / hDivs) * plotW;
              const isMid = idx === Math.floor(hDivs / 2) && hDivs % 2 === 0;
              return (
                <line
                  key={`v-${idx}`}
                  x1={x}
                  y1={padTop}
                  x2={x}
                  y2={padTop + plotH}
                  stroke={isMid ? '#334155' : '#1E293B'}
                  strokeWidth={idx === 0 || idx === hDivs || isMid ? 0.9 : 0.7}
                  strokeDasharray={idx === 0 || idx === hDivs || isMid ? undefined : '2 3'}
                />
              );
            })}

          {gridStyle === 'lines' &&
            Array.from({ length: vDivs + 1 }).map((_, idx) => {
              const y = padTop + (idx / vDivs) * plotH;
              const isMid = idx === Math.floor(vDivs / 2) && vDivs % 2 === 0;
              return (
                <line
                  key={`hl-${idx}`}
                  x1={padX}
                  y1={y}
                  x2={padX + plotW}
                  y2={y}
                  stroke={idx === vDivs ? '#475569' : isMid ? '#334155' : '#1E293B'}
                  strokeWidth={idx === vDivs || isMid ? 0.95 : 0.7}
                  strokeDasharray={idx === vDivs || isMid ? undefined : '2 3'}
                />
              );
            })}

          {gridStyle === 'dots' &&
            Array.from({ length: hDivs + 1 }).map((_, hi) =>
              Array.from({ length: vDivs + 1 }).map((__, vi) => (
                <circle
                  key={`dot-${hi}-${vi}`}
                  cx={padX + (hi / hDivs) * plotW}
                  cy={padTop + (vi / vDivs) * plotH}
                  r={1.1}
                  fill="#475569"
                />
              ))
            )}

          {/* Minor Graticule Sub-Ticks along center X & Y axes */}
          {showSubTicks && gridStyle !== 'off' && (
            <g stroke="#475569" strokeWidth={0.8}>
              {Array.from({ length: hDivs * 5 + 1 }).map((_, i) => {
                if (i % 5 === 0) return null;
                const x = padX + (i / (hDivs * 5)) * plotW;
                const cy = padTop + plotH / 2;
                return <line key={`sx-${i}`} x1={x} y1={cy - 2.4} x2={x} y2={cy + 2.4} />;
              })}
              {Array.from({ length: vDivs * 5 + 1 }).map((_, i) => {
                if (i % 5 === 0) return null;
                const y = padTop + (i / (vDivs * 5)) * plotH;
                const cx = padX + plotW / 2;
                return <line key={`sy-${i}`} x1={cx - 2.4} y1={y} x2={cx + 2.4} y2={y} />;
              })}
            </g>
          )}

          {/* Voltage Y-Axis Scale Labels */}
          {Array.from({ length: vDivs + 1 }).map((_, idx) => {
            const y = padTop + (idx / vDivs) * plotH;
            const vVal = maxVolts - idx * voltsDiv;
            return (
              <text
                key={`vl-${idx}`}
                x={padX - 5}
                y={y + 3}
                textAnchor="end"
                fill="#64748B"
                fontSize={8.5}
                className="font-mono tabular-nums"
              >
                {vVal % 1 === 0 ? `${vVal}V` : `${vVal.toFixed(1)}V`}
              </text>
            );
          })}

          {/* Time X-Axis Division Labels */}
          {Array.from({ length: hDivs + 1 }).map((_, idx) => {
            const step = hDivs >= 10 ? 2 : 1;
            if (idx !== hDivs && idx % step !== 0) return null;
            const x = padX + (idx / hDivs) * plotW;
            const tVal = idx * timeDivMs;
            return (
              <text
                key={`tl-${idx}`}
                x={x}
                y={padTop + plotH + 13}
                textAnchor={idx === 0 ? 'start' : idx === hDivs ? 'end' : 'middle'}
                fill="#64748B"
                fontSize={8.2}
                className="font-mono tabular-nums"
              >
                {formatTimeAxis(tVal)}
              </text>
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
              strokeOpacity={0.45}
              strokeWidth={1}
              strokeDasharray="4 3"
            />
          )}

          {/* Math Trace (Emerald) */}
          {pathMath && (
            <path
              d={pathMath}
              fill="none"
              stroke="#10B981"
              strokeWidth={1.6}
              strokeDasharray="4 2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Channel 2 (Cyan) & Channel 1 (Amber) Waveforms */}
          {path2 && (
            <path
              d={path2}
              fill="none"
              stroke="#06B6D4"
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          {path1 && (
            <path
              d={path1}
              fill="none"
              stroke="#F59E0B"
              strokeWidth={2.2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* Hover crosshair (Time + Voltage) & Waveform Sample Dots */}
          {hoverPct !== null && (
            <>
              <line
                x1={padX + (hoverPct / 100) * plotW}
                y1={padTop}
                x2={padX + (hoverPct / 100) * plotW}
                y2={padTop + plotH}
                stroke="#94A3B8"
                strokeOpacity={0.45}
                strokeWidth={0.9}
              />
              {hoverVolts !== null && (
                <line
                  x1={padX}
                  y1={padTop + plotH - (hoverVolts / maxVolts) * plotH}
                  x2={padX + plotW}
                  y2={padTop + plotH - (hoverVolts / maxVolts) * plotH}
                  stroke="#94A3B8"
                  strokeOpacity={0.35}
                  strokeWidth={0.8}
                  strokeDasharray="2 3"
                />
              )}
              {ch1Enabled && hoverSample?.ch1 !== null && hoverSample?.ch1 !== undefined && (
                <circle
                  cx={padX + (hoverPct / 100) * plotW}
                  cy={mapVoltageToY(hoverSample.ch1)}
                  r={3.2}
                  fill="#F59E0B"
                  stroke="#070B12"
                  strokeWidth={1.2}
                />
              )}
              {ch2Enabled && hoverSample?.ch2 !== null && hoverSample?.ch2 !== undefined && (
                <circle
                  cx={padX + (hoverPct / 100) * plotW}
                  cy={mapVoltageToY(hoverSample.ch2)}
                  r={3.2}
                  fill="#06B6D4"
                  stroke="#070B12"
                  strokeWidth={1.2}
                />
              )}
            </>
          )}

          {/* Interactive V1 & V2 Horizontal Voltage Cursors */}
          {showVoltCursors && (() => {
            const y1 = padTop + plotH - (vCursor1Pct / 100) * plotH;
            const y2 = padTop + plotH - (vCursor2Pct / 100) * plotH;
            const bandTop = Math.min(y1, y2);
            const bandH = Math.abs(y2 - y1);
            return (
              <>
                <rect
                  x={padX}
                  y={bandTop}
                  width={plotW}
                  height={bandH}
                  fill="#A78BFA"
                  fillOpacity={0.07}
                />
                <line
                  x1={padX}
                  y1={y1}
                  x2={padX + plotW}
                  y2={y1}
                  stroke="#A78BFA"
                  strokeWidth={1.4}
                  strokeDasharray="4 2"
                />
                <rect x={padX + plotW - 56} y={y1 - 11} width={54} height={11} rx={2.5} fill="#4C1D95" fillOpacity={0.9} />
                <text
                  x={padX + plotW - 29}
                  y={y1 - 3}
                  textAnchor="middle"
                  fill="#DDD6FE"
                  fontSize={7.8}
                  className="font-mono font-semibold tabular-nums"
                >
                  V1 {cursorMetrics.v1.toFixed(2)}V
                </text>

                <line
                  x1={padX}
                  y1={y2}
                  x2={padX + plotW}
                  y2={y2}
                  stroke="#38BDF8"
                  strokeWidth={1.4}
                  strokeDasharray="4 2"
                />
                <rect x={padX + plotW - 56} y={y2 + 1} width={54} height={11} rx={2.5} fill="#0C4A6E" fillOpacity={0.9} />
                <text
                  x={padX + plotW - 29}
                  y={y2 + 9}
                  textAnchor="middle"
                  fill="#BAE6FD"
                  fontSize={7.8}
                  className="font-mono font-semibold tabular-nums"
                >
                  V2 {cursorMetrics.v2.toFixed(2)}V
                </text>
              </>
            );
          })()}

          {/* Interactive T1 & T2 Vertical Time Measurement Cursors */}
          {showTimeCursors && (() => {
            const x1 = padX + (cursor1Pct / 100) * plotW;
            const x2 = padX + (cursor2Pct / 100) * plotW;
            const bandLeft = Math.min(x1, x2);
            const bandW = Math.abs(x2 - x1);
            return (
              <>
                <rect
                  x={bandLeft}
                  y={padTop}
                  width={bandW}
                  height={plotH}
                  fill="#10B981"
                  fillOpacity={0.07}
                />
                <line
                  x1={x1}
                  y1={padTop}
                  x2={x1}
                  y2={padTop + plotH}
                  stroke="#10B981"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
                <text
                  x={x1 + 3}
                  y={padTop + 10}
                  fill="#10B981"
                  fontSize={8.5}
                  className="font-mono font-semibold tabular-nums"
                >
                  T1{cursorMetrics.t1V !== null ? ` ${cursorMetrics.t1V.toFixed(2)}V` : ''}
                </text>
                <line
                  x1={x2}
                  y1={padTop}
                  x2={x2}
                  y2={padTop + plotH}
                  stroke="#EC4899"
                  strokeWidth={1.4}
                  strokeDasharray="3 2"
                />
                <text
                  x={x2 + 3}
                  y={padTop + 20}
                  fill="#EC4899"
                  fontSize={8.5}
                  className="font-mono font-semibold tabular-nums"
                >
                  T2{cursorMetrics.t2V !== null ? ` ${cursorMetrics.t2V.toFixed(2)}V` : ''}
                </text>
              </>
            );
          })()}
        </svg>

        {/* Corner Graticule Scale Badge */}
        <div className="pointer-events-none absolute top-1.5 left-11 rounded bg-slate-950/75 border border-slate-800/90 px-1.5 py-0.5 font-mono tabular-nums text-[9.5px] text-slate-400">
          {hDivs}×{vDivs} · {timeDivMs >= 1000 ? `${timeDivMs / 1000}s` : `${timeDivMs}ms`}/div · {voltsDiv}V/div
        </div>

        {/* Live Hover Crosshair Telemetry HUD (Time + Cursor Voltage + Traces) */}
        {hoverPct !== null && (
          <div className="pointer-events-none absolute top-1.5 right-2 rounded-md bg-slate-950/90 border border-slate-700/80 px-2 py-0.5 font-mono tabular-nums text-[10px] text-slate-200 flex items-center gap-2">
            <span className="text-slate-400">
              t={formatTimeAxis((hoverPct / 100) * windowMs)}
            </span>
            {hoverVolts !== null && (
              <span className="text-violet-300">Y:{hoverVolts.toFixed(2)}V</span>
            )}
            {hoverSample && ch1Enabled && hoverSample.ch1 !== null && (
              <span className="text-amber-400">CH1:{hoverSample.ch1.toFixed(2)}V</span>
            )}
            {hoverSample && ch2Enabled && hoverSample.ch2 !== null && (
              <span className="text-cyan-400">CH2:{hoverSample.ch2.toFixed(2)}V</span>
            )}
            {hoverSample && showMathTrace && hoverSample.ch1 !== null && hoverSample.ch2 !== null && (
              <span className="text-emerald-400">
                Δ:{(hoverSample.ch1 - hoverSample.ch2).toFixed(2)}V
              </span>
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
                onClick={handleAutoProbeNe555}
                className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{t.auto555}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Time & Voltage Cursor Controls + Readouts */}
      {showCursors && (
        <div
          dir="ltr"
          className="rounded-xl studio-inset border border-[var(--border-subtle)] px-3 py-2 space-y-2 text-[11px] font-mono tabular-nums"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {(
                [
                  ['both', isAr ? 'زمن + جهد' : 'Time + Volt'],
                  ['time', isAr ? 'الزمن T' : 'Time'],
                  ['voltage', isAr ? 'الجهد V' : 'Voltage'],
                ] as const
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCursorMode(m)}
                  className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors ${
                    cursorMode === m
                      ? 'bg-emerald-500/25 text-emerald-400 border border-emerald-500/40'
                      : 'studio-elevated text-[var(--text-secondary)] border border-transparent'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="text-[var(--text-secondary)]">{isAr ? 'القناة:' : 'Track:'}</span>
              {([1, 2] as const).map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => setCursorChannel(ch)}
                  className={`px-1.5 py-0.5 rounded font-semibold ${
                    cursorChannel === ch
                      ? ch === 1
                        ? 'bg-amber-500/25 text-amber-400'
                        : 'bg-cyan-500/25 text-cyan-400'
                      : 'studio-elevated text-[var(--text-secondary)]'
                  }`}
                >
                  CH{ch}
                </button>
              ))}
              <span className="text-[var(--text-muted)] hidden sm:inline">
                {isAr ? '· اسحب المؤشرات على الشاشة مباشرة' : '· Drag cursors directly on plot'}
              </span>
            </div>
          </div>

          {showTimeCursors && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 flex-1 min-w-[130px]">
                <span className="text-emerald-400 font-semibold w-6">T1</span>
                <input
                  type="range"
                  min={1}
                  max={99}
                  step={0.5}
                  value={cursor1Pct}
                  onChange={(e) => setCursor1Pct(Number(e.target.value))}
                  className="flex-1 accent-emerald-500 h-1"
                />
                <span className="text-[10px] text-emerald-300 w-16 text-right">
                  {cursorMetrics.t1V !== null ? `${cursorMetrics.t1V.toFixed(2)}V` : '--'}
                </span>
              </label>
              <label className="flex items-center gap-2 flex-1 min-w-[130px]">
                <span className="text-pink-400 font-semibold w-6">T2</span>
                <input
                  type="range"
                  min={1}
                  max={99}
                  step={0.5}
                  value={cursor2Pct}
                  onChange={(e) => setCursor2Pct(Number(e.target.value))}
                  className="flex-1 accent-pink-500 h-1"
                />
                <span className="text-[10px] text-pink-300 w-16 text-right">
                  {cursorMetrics.t2V !== null ? `${cursorMetrics.t2V.toFixed(2)}V` : '--'}
                </span>
              </label>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10.5px] text-[var(--text-primary)]">
                <span>ΔT: {formatTimeAxis(cursorMetrics.dtMs)}</span>
                <span
                  className="text-cyan-400 font-semibold"
                  title={isAr ? 'تردد الفرق بين المؤشرين (1 / ΔT)' : 'Delta frequency between cursors (1 / ΔT)'}
                >
                  Δf: {formatFreqDisplay(cursorMetrics.freq)}
                </span>
                <span
                  className="text-emerald-400 font-semibold"
                  title={
                    isAr
                      ? `الجهد الفعال الحقيقي (RMS) للقناة CH${cursorChannel} بين T1 وT2 (${cursorMetrics.bandSampleCount} عينة${cursorMetrics.vAvg !== null ? ` · المتوسط ${cursorMetrics.vAvg.toFixed(2)}V` : ''})`
                      : `True RMS voltage for CH${cursorChannel} between T1 and T2 (${cursorMetrics.bandSampleCount} samples${cursorMetrics.vAvg !== null ? ` · Avg ${cursorMetrics.vAvg.toFixed(2)}V` : ''})`
                  }
                >
                  Vrms: {cursorMetrics.vRms !== null ? `${cursorMetrics.vRms.toFixed(2)}V` : '--'}
                </span>
                <span className="text-amber-300">
                  CH{cursorChannel} ΔV:{' '}
                  {cursorMetrics.tDv !== null ? formatVoltageDelta(cursorMetrics.tDv) : '--'}
                </span>
                {cursorMetrics.edgeFreqHz !== null && (
                  <span
                    className="text-slate-400"
                    title={isAr ? 'تردد الإشارة المقاس بين T1 وT2' : 'Measured signal frequency inside T1–T2'}
                  >
                    f<sub>sig</sub>: {formatFreqDisplay(cursorMetrics.edgeFreqHz)}
                  </span>
                )}
              </div>
            </div>
          )}

          {showVoltCursors && (
            <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-[var(--border-subtle)]/60">
              <label className="flex items-center gap-2 flex-1 min-w-[130px]">
                <span className="text-violet-400 font-semibold w-6">V1</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={vCursor1Pct}
                  onChange={(e) => setVCursor1Pct(Number(e.target.value))}
                  className="flex-1 accent-violet-500 h-1"
                />
                <span className="text-[10px] text-violet-300 w-14 text-right">
                  {cursorMetrics.v1.toFixed(2)}V
                </span>
              </label>
              <label className="flex items-center gap-2 flex-1 min-w-[130px]">
                <span className="text-sky-400 font-semibold w-6">V2</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={vCursor2Pct}
                  onChange={(e) => setVCursor2Pct(Number(e.target.value))}
                  className="flex-1 accent-sky-500 h-1"
                />
                <span className="text-[10px] text-sky-300 w-14 text-right">
                  {cursorMetrics.v2.toFixed(2)}V
                </span>
              </label>
              <div className="flex items-center gap-2.5 text-[10.5px] text-[var(--text-primary)]">
                <span className="text-violet-300">
                  ΔV: {formatVoltageDelta(cursorMetrics.vDv)}
                </span>
                <span className="text-slate-400">
                  ({cursorMetrics.vDivSpan.toFixed(2)} div)
                </span>
              </div>
            </div>
          )}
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
            accentBorder: 'border-cyan-500/35',
            dotColor: '#06B6D4',
          },
        ]).map((channel) => {
          const isEditingHole = manualHoleInput?.ch === channel.ch;
          const isPickingThis = pickingChannel === channel.ch;
          return (
            <div
              key={channel.label}
              className={`rounded-xl studio-inset border p-2.5 space-y-2 ${
                channel.hole && channel.enabled ? channel.accentBorder : 'border-[var(--border-subtle)]'
              }`}
            >
              {/* Channel Title + Instant Voltage + Actions */}
              <div className="flex items-center justify-between gap-1.5 flex-wrap">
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
                  {onStartPickOnBoard && (
                    <button
                      type="button"
                      onClick={() => onStartPickOnBoard(isPickingThis ? null : channel.ch)}
                      className={`px-2 py-0.5 rounded text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap border ${
                        isPickingThis
                          ? 'bg-cyan-500 text-slate-950 border-transparent animate-pulse'
                          : 'studio-elevated border-[var(--border-subtle)] hover:border-cyan-500/60'
                      }`}
                    >
                      <MousePointerClick className="w-3 h-3" />
                      <span>{isPickingThis ? t.pickingNow : t.pickOnBoard}</span>
                    </button>
                  )}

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
                        {isAr ? '-- اختر نقطة للقياس --' : '-- Select circuit node --'}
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

              {/* Extended Telemetry Summary: Vpp / Vavg / Vrms / Period / Min-Max */}
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] font-mono tabular-nums text-[var(--text-secondary)]">
                <span>Vpp: {channel.stats.vppLabel}</span>
                <span>Avg: {channel.stats.vavgLabel}</span>
                <span>RMS: {channel.stats.vrmsLabel}</span>
                <span>T: {channel.stats.periodLabel}</span>
                <span>{channel.stats.minMaxLabel}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  const renderSerialPanel = () => (
    <div className="space-y-2.5 flex-1 min-w-0 flex flex-col">
      {/* Serial Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Sub-view switcher */}
          <div className="flex items-center gap-0.5 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)]">
            {([
              ['console', isAr ? 'سجل' : 'Console', Terminal],
              ['plotter', isAr ? 'راسم' : 'Plotter', LineChart],
              ['both', isAr ? 'كلاهما' : 'Both', SplitSquareHorizontal],
            ] as const).map(([id, lbl, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSerialSubView(id)}
                className={`px-2 py-0.5 rounded text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap ${
                  serialSubView === id ? 'studio-accent-btn' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{lbl}</span>
              </button>
            ))}
          </div>

          <select
            value={baudRate}
            onChange={(e) => setBaudRate(Number(e.target.value))}
            disabled={hwConnected}
            aria-label="Serial baud rate"
            className="rounded-lg studio-inset border border-[var(--border-subtle)] px-2 py-1 font-mono text-[10.5px] text-[var(--text-primary)] outline-none"
          >
            {[9600, 19200, 38400, 57600, 115200].map((b) => (
              <option key={b} value={b} className="bg-[var(--bg-panel)]">
                {b} baud
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!WebSerialBridge.isSupported()}
            onClick={() => void toggleHardwareSerial()}
            title={hwStatus}
            className={`px-2 py-1 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap disabled:opacity-45 ${
              hwConnected
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-400'
                : 'studio-inset border-[var(--border-subtle)] text-amber-400 hover:border-amber-500/60'
            }`}
          >
            <Usb className="w-3 h-3" />
            <span>{hwConnected ? 'USB Connected' : 'USB Serial'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="relative">
            <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 opacity-55" />
            <input
              type="text"
              value={serialFilter}
              onChange={(e) => setSerialFilter(e.target.value)}
              placeholder={isAr ? 'بحث في السجل...' : 'Filter...'}
              className="w-28 sm:w-36 rounded-lg studio-inset border border-[var(--border-subtle)] pl-6 pr-2 py-1 text-[10.5px] font-mono outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowTimestamps((v) => !v)}
            className={`px-2 py-1 rounded-md border text-[10.5px] font-mono ${
              showTimestamps
                ? 'studio-accent-btn border-transparent'
                : 'studio-inset border-[var(--border-subtle)] opacity-75'
            }`}
          >
            Time
          </button>

          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            className={`px-2 py-1 rounded-md border text-[10.5px] font-mono ${
              autoScroll
                ? 'studio-accent-btn border-transparent'
                : 'studio-inset border-[var(--border-subtle)] opacity-75'
            }`}
          >
            AutoScroll
          </button>

          <button
            type="button"
            onClick={handleExportSerialTxt}
            className="px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] text-[10.5px] flex items-center gap-1 hover:border-[var(--accent-primary)]"
          >
            <Download className="w-3 h-3" />
            <span>.txt</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClearSerialLogs?.();
              setHwLogs([]);
            }}
            className="px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] text-[10.5px] hover:text-red-400"
          >
            {t.clear}
          </button>
        </div>
      </div>

      {/* Console + Live Plotter Split */}
      <div
        className={`grid gap-2.5 ${
          serialSubView === 'both' ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'
        }`}
      >
        {(serialSubView === 'console' || serialSubView === 'both') && (
          <div className="flex flex-col gap-2">
            <div
              ref={serialScrollRef}
              className={`rounded-xl bg-[#070B12] border border-slate-800 p-2.5 overflow-y-auto font-mono text-[11px] space-y-1 ${
                expanded ? 'h-56' : 'h-36'
              }`}
            >
              {filteredSerialLogs.length === 0 ? (
                <div className="text-slate-500 text-xs">
                  {isAr
                    ? 'لا توجد بيانات تسلسلية بعد — شغّل الدارة مع Arduino/ESP32 أو أرسل أمراً أدناه.'
                    : 'Waiting for Serial.println() output or USB UART data...'}
                </div>
              ) : (
                filteredSerialLogs.map((entry, idx) => {
                  const isTx = entry.boardName.startsWith('TX');
                  return (
                    <div
                      key={idx}
                      className={`break-words leading-relaxed ${
                        isTx ? 'text-amber-300' : 'text-emerald-300'
                      }`}
                    >
                      {showTimestamps && (
                        <span className="text-slate-500 mr-1.5 tabular-nums">
                          [{(entry.t / 1000).toFixed(2)}s]
                        </span>
                      )}
                      <span className="text-cyan-400/85 mr-1.5">[{entry.boardName}]</span>
                      <span>{entry.message}</span>
                    </div>
                  );
                })
              )}
            </div>

            <form onSubmit={(e) => void handleSendSerial(e)} className="flex items-center gap-1.5">
              <input
                type="text"
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
                placeholder={
                  isAr ? 'أرسل نص أو رقم عبر UART...' : 'Transmit UART command or numeric sample...'
                }
                className="flex-1 min-w-0 rounded-lg studio-inset border border-[var(--border-subtle)] px-2.5 py-1.5 font-mono text-[11px] outline-none focus:border-[var(--accent-primary)]"
              />
              <select
                value={lineEnding}
                onChange={(e) => setLineEnding(e.target.value as 'nl' | 'crnl' | 'none')}
                aria-label="Line ending"
                className="rounded-lg studio-inset border border-[var(--border-subtle)] px-2 py-1.5 font-mono text-[10.5px] outline-none"
              >
                <option value="nl" className="bg-[var(--bg-panel)]">\n</option>
                <option value="crnl" className="bg-[var(--bg-panel)]">\r\n</option>
                <option value="none" className="bg-[var(--bg-panel)]">None</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg studio-accent-btn text-[11px] font-semibold flex items-center gap-1 shrink-0"
              >
                <Send className="w-3 h-3" />
                <span>{isAr ? 'إرسال' : 'Send'}</span>
              </button>
            </form>
          </div>
        )}

        {(serialSubView === 'plotter' || serialSubView === 'both') && (
          <div className="rounded-xl bg-[#070B12] border border-slate-800 p-2.5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
              <span className="flex items-center gap-1.5 font-semibold">
                <LineChart className="w-3.5 h-3.5 text-cyan-400" />
                <span>{isAr ? 'الراسم الرقمي التسلسلي' : 'Live Serial Plotter'}</span>
              </span>
              <div className="flex items-center gap-2 tabular-nums text-[10.5px]">
                {serialPlotData.series[0].length > 0 && (
                  <span className="text-amber-400">
                    S0: {serialPlotData.series[0][serialPlotData.series[0].length - 1].toFixed(2)}
                  </span>
                )}
                {serialPlotData.series[1].length > 0 && (
                  <span className="text-cyan-400">
                    S1: {serialPlotData.series[1][serialPlotData.series[1].length - 1].toFixed(2)}
                  </span>
                )}
                {serialPlotData.series[2].length > 0 && (
                  <span className="text-emerald-400">
                    S2: {serialPlotData.series[2][serialPlotData.series[2].length - 1].toFixed(2)}
                  </span>
                )}
              </div>
            </div>

            <svg viewBox="0 0 360 124" className="w-full h-36 block">
              {[0.2, 0.5, 0.8].map((f) => (
                <line
                  key={f}
                  x1={0}
                  y1={124 * f}
                  x2={360}
                  y2={124 * f}
                  stroke="#1E293B"
                  strokeDasharray="3 3"
                />
              ))}
              {serialPlotData.paths[0] ? (
                <>
                  <path d={serialPlotData.paths[0]} fill="none" stroke="#F59E0B" strokeWidth={2} strokeLinejoin="round" />
                  {serialPlotData.paths[1] && (
                    <path d={serialPlotData.paths[1]} fill="none" stroke="#06B6D4" strokeWidth={1.8} strokeLinejoin="round" />
                  )}
                  {serialPlotData.paths[2] && (
                    <path d={serialPlotData.paths[2]} fill="none" stroke="#10B981" strokeWidth={1.8} strokeLinejoin="round" />
                  )}
                  <text x={4} y={14} fill="#64748B" fontSize={8.5} className="font-mono">
                    {serialPlotData.maxV.toFixed(1)}
                  </text>
                  <text x={4} y={118} fill="#64748B" fontSize={8.5} className="font-mono">
                    {serialPlotData.minV.toFixed(1)}
                  </text>
                </>
              ) : (
                <text
                  x={180}
                  y={64}
                  textAnchor="middle"
                  fill="#64748B"
                  fontSize={10.5}
                  className="font-mono"
                >
                  Print numeric values (e.g. &quot;2.45, 4.90&quot;) to plot live curves
                </text>
              )}
            </svg>
          </div>
        )}
      </div>
    </div>
  );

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
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <Waves className="w-4 h-4 text-cyan-500 shrink-0" />
            <h3 className="text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
              {t.title}
            </h3>

            {/* Scope | Serial | Split Switcher */}
            <div className="flex items-center gap-0.5 studio-inset rounded-lg p-0.5 border border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setSheetTab('scope')}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${
                  sheetTab === 'scope' ? 'studio-accent-btn' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Waves className="w-3 h-3" />
                <span>{t.scopeTab}</span>
              </button>
              <button
                type="button"
                onClick={() => setSheetTab('serial')}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${
                  sheetTab === 'serial' ? 'studio-accent-btn' : 'text-[var(--text-secondary)]'
                }`}
              >
                <Terminal className="w-3 h-3" />
                <span>{t.serialTab}</span>
                {combinedSerialLogs.length > 0 && (
                  <span className="px-1 rounded bg-emerald-500/20 text-emerald-400 font-mono text-[9.5px]">
                    {combinedSerialLogs.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSheetTab('split')}
                className={`hidden md:flex px-2 py-0.5 rounded text-[11px] font-semibold items-center gap-1 whitespace-nowrap ${
                  sheetTab === 'split' ? 'studio-accent-btn' : 'text-[var(--text-secondary)]'
                }`}
              >
                <SplitSquareHorizontal className="w-3 h-3" />
                <span>{t.splitTab}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {ne555QuickTargets?.outHole && (
              <button
                type="button"
                onClick={handleAutoProbeNe555}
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
              title="Export Waveform CSV"
              className="h-7 px-2 rounded-lg studio-inset border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[var(--accent-primary)]"
            >
              <Download className="w-3 h-3" />
              <span className="hidden sm:inline">CSV</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportScopePng()}
              title="Export Scope Screenshot PNG"
              className="h-7 px-2 rounded-lg studio-inset border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 hover:border-[var(--accent-primary)]"
            >
              <Download className="w-3 h-3 text-cyan-400" />
              <span className="hidden sm:inline">PNG</span>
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

      {/* Main Oscilloscope & Serial Body */}
      <div className="p-2.5 sm:px-4 sm:py-3 overflow-y-auto max-h-[70dvh]">
        {sheetTab === 'scope' && renderScopePanel()}
        {sheetTab === 'serial' && renderSerialPanel()}
        {sheetTab === 'split' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
            <div className="xl:col-span-7">{renderScopePanel()}</div>
            <div className="xl:col-span-5">{renderSerialPanel()}</div>
          </div>
        )}
      </div>
    </section>
  );
};
