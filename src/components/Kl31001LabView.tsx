import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cable,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Cpu,
  Maximize2,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Square,
  StepForward,
  Table2,
  Volume2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  bbHoleId,
  computeKlTruthTableFromBoard,
  createInitialKlHardwareState,
  evaluateKlHardware,
  KL_BB_COLS,
  KL_BOT_ROWS,
  KL_IC_SPECS,
  KL_PRESETS,
  KL_TOP_ROWS,
  KL_WIRE_COLORS,
  KlHardwareState,
  KlIcType,
  railHoleId,
  SEVEN_SEG_MAP,
} from '../engine/kl31001Engine';
import { CircuitProject } from '../types/circuit';
import { StudioLang } from '../types/studio';

interface Kl31001LabViewProps {
  project: CircuitProject;
  lang: StudioLang;
  onExitToCircuit?: () => void;
}

type ToolId = 'wire' | 'probe' | 'cut';

interface Pt {
  x: number;
  y: number;
}

const BOARD_W = 1160;
const BOARD_H = 636;
const CLOCK_RANGES: KlHardwareState['clockRange'][] = ['10', '100', '1K', '10K', '100K', '1M'];
const IC_TYPES: KlIcType[] = ['74LS00', '74LS02', '74LS04', '74LS08', '74LS32', '74LS86', '74LS76', '74LS48'];
const TOOLBAR_COLORS = ['#dc2626', '#ea580c', '#16a34a', '#2563eb', '#0891b2', '#7c3aed', '#eab308'];

const ScrewHead: React.FC = () => (
  <div className="w-6 h-6 rounded-full border-[1.5px] border-slate-900 bg-[#FAF9F5] flex items-center justify-center shrink-0">
    <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 text-slate-900">
      <line x1="8" y1="3" x2="8" y2="13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <line x1="3" y1="8" x2="13" y2="8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  </div>
);

const SevenSegBox: React.FC<{ value: number | null; label: string }> = ({ value, label }) => {
  const segs = value !== null ? SEVEN_SEG_MAP[value & 15] ?? [0, 0, 0, 0, 0, 0, 0] : [0, 0, 0, 0, 0, 0, 0];
  const on = '#ef4444';
  const off = '#334155';
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="w-7 h-10 bg-[#1e2430] border border-slate-900 rounded-[2px] flex items-center justify-center p-0.5 shadow-inner">
        <svg viewBox="0 0 40 64" className="w-full h-full">
          <polygon points="8,4 32,4 28,8 12,8" fill={segs[0] ? on : off} />
          <polygon points="33,6 37,10 35,29 31,27 30,10" fill={segs[1] ? on : off} />
          <polygon points="31,35 35,37 33,56 29,59 28,38" fill={segs[2] ? on : off} />
          <polygon points="6,59 30,59 27,55 11,55" fill={segs[3] ? on : off} />
          <polygon points="5,35 9,38 8,55 4,56 3,38" fill={segs[4] ? on : off} />
          <polygon points="7,6 11,10 10,27 6,29 5,10" fill={segs[5] ? on : off} />
          <polygon points="9,31 12,28 29,28 31,31 28,34 11,34" fill={segs[6] ? on : off} />
        </svg>
      </div>
      <span className="font-mono-tech text-[7.5px] font-bold text-slate-900">{label}</span>
    </div>
  );
};

export const Kl31001LabView: React.FC<Kl31001LabViewProps> = ({ lang }) => {
  const isAr = lang === 'ar';
  const [state, setState] = useState<KlHardwareState>(() => createInitialKlHardwareState('ref_combo'));
  const [activePresetId, setActivePresetId] = useState('ref_combo');
  const [tool, setTool] = useState<ToolId>('wire');
  const [wireColor, setWireColor] = useState('#2563eb');
  const [wiringFrom, setWiringFrom] = useState<string | null>(null);
  const [cursorPt, setCursorPt] = useState<Pt | null>(null);
  const [hoveredWireId, setHoveredWireId] = useState<string | null>(null);
  const [hoveredProbeId, setHoveredProbeId] = useState<string | null>(null);
  const [selectedIcId, setSelectedIcId] = useState<string | null>(null);
  const [showIcMenu, setShowIcMenu] = useState(false);
  const [addingIcType, setAddingIcType] = useState<KlIcType | null>(null);
  const [showTruthDrawer, setShowTruthDrawer] = useState(false);
  const [copiedCsv, setCopiedCsv] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [autoFit, setAutoFit] = useState(true);
  const [coords, setCoords] = useState<Record<string, Pt>>({});

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const boardRef = useRef<HTMLDivElement | null>(null);
  const holeRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const preset = useMemo(
    () => KL_PRESETS.find((p) => p.id === activePresetId) ?? KL_PRESETS[0],
    [activePresetId]
  );

  const ev = useMemo(() => evaluateKlHardware(state, false), [state]);
  const truth = useMemo(() => computeKlTruthTableFromBoard(state), [state]);

  // Smooth Fit scaling so the ENTIRE KL-31001 trainer fits centered inside the navy canvas on any screen!
  const computeFitZoom = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const availW = Math.max(320, vp.clientWidth - 28);
    const availH = Math.max(240, vp.clientHeight - 28);
    const nextZoom = Math.min(1.18, Math.max(0.42, Math.min(availW / BOARD_W, availH / BOARD_H)));
    setZoom(nextZoom);
  }, []);

  useLayoutEffect(() => {
    if (autoFit) computeFitZoom();
  }, [autoFit, showTruthDrawer, computeFitZoom]);

  // Measure every banana socket & breadboard hole in UNSCALED faceplate coordinates (dividing by zoom!)
  const measureAll = useCallback(() => {
    const board = boardRef.current;
    if (!board) return;
    const bRect = board.getBoundingClientRect();
    const scaleX = bRect.width / BOARD_W || 1;
    const scaleY = bRect.height / BOARD_H || 1;
    const next: Record<string, Pt> = {};
    for (const [id, el] of Object.entries(holeRefs.current)) {
      if (!el) continue;
      const r = el.getBoundingClientRect();
      next[id] = {
        x: (r.left - bRect.left + r.width / 2) / scaleX,
        y: (r.top - bRect.top + r.height / 2) / scaleY,
      };
    }
    setCoords(next);
  }, []);

  useLayoutEffect(() => {
    measureAll();
    const raf = window.requestAnimationFrame(measureAll);
    return () => window.cancelAnimationFrame(raf);
  }, [measureAll, zoom, state.wires.length, state.ics.length, showTruthDrawer]);

  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const ro = new ResizeObserver(() => {
      if (autoFit) computeFitZoom();
      window.requestAnimationFrame(measureAll);
    });
    ro.observe(vp);
    return () => ro.disconnect();
  }, [autoFit, computeFitZoom, measureAll]);

  // Clock step / pulse generator
  const stepClock = useCallback(() => {
    setState((prev) => {
      if (!prev.powered) return prev;
      const nextClk: 0 | 1 = prev.clockLevel === 1 ? 0 : 1;
      const draft: KlHardwareState = { ...prev, clockLevel: nextClk };
      const res = evaluateKlHardware(draft, true);
      return { ...draft, ffMem: res.nextFfMem };
    });
  }, []);

  useEffect(() => {
    if (!state.powered || !state.clockRunning) return;
    const ms = state.clockRange === '10' ? 450 : state.clockRange === '100' ? 240 : 140;
    const id = window.setInterval(stepClock, ms);
    return () => window.clearInterval(id);
  }, [state.powered, state.clockRunning, state.clockRange, stepClock]);

  const regRef = useCallback(
    (id: string) => (el: HTMLButtonElement | null) => {
      holeRefs.current[id] = el;
    },
    []
  );

  const handleTerminalClick = useCallback(
    (id: string) => {
      if (addingIcType) return;
      if (tool === 'probe') {
        setHoveredProbeId(id);
        return;
      }
      if (tool === 'cut') return;
      if (!wiringFrom) {
        setWiringFrom(id);
        return;
      }
      if (wiringFrom === id) {
        setWiringFrom(null);
        setCursorPt(null);
        return;
      }
      setState((prev) => {
        const dup = prev.wires.some(
          (w) => (w.from === wiringFrom && w.to === id) || (w.from === id && w.to === wiringFrom)
        );
        if (dup) return prev;
        return {
          ...prev,
          wires: [
            ...prev.wires,
            {
              id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              from: wiringFrom,
              to: id,
              color: wireColor,
            },
          ],
        };
      });
      setWiringFrom(null);
      setCursorPt(null);
    },
    [addingIcType, tool, wiringFrom, wireColor]
  );

  const handlePlaceIcAtCol = (col: number) => {
    if (!addingIcType) return;
    const spec = KL_IC_SPECS[addingIcType];
    const span = spec.pinCount / 2;
    const safeCol = Math.max(1, Math.min(KL_BB_COLS - span + 1, col));
    setState((prev) => ({
      ...prev,
      ics: [...prev.ics, { id: `u_${Date.now()}`, label: `U${prev.ics.length + 1}`, type: addingIcType, startCol: safeCol }],
    }));
    setAddingIcType(null);
    setTool('wire');
  };

  const handleLoadPreset = (presetId: string) => {
    setActivePresetId(presetId);
    setWiringFrom(null);
    setAddingIcType(null);
    setSelectedIcId(null);
    setState(createInitialKlHardwareState(presetId));
  };

  const renderSocket = (id: string, label?: string, size: 'sm' | 'md' = 'sm') => {
    const val = ev.socketValues[id];
    const isStart = wiringFrom === id;
    const dim = size === 'sm' ? 'w-3 h-3' : 'w-3.5 h-3.5';
    const core =
      val === 1 ? 'bg-emerald-500' : val === 0 ? 'bg-slate-900' : 'bg-slate-700/75';
    return (
      <div className="inline-flex flex-col items-center gap-0.5 leading-none">
        <button
          ref={regRef(id)}
          type="button"
          onClick={() => handleTerminalClick(id)}
          onMouseEnter={() => tool === 'probe' && setHoveredProbeId(id)}
          title={`${id}${val === 1 ? ' = 1 (5.0V)' : val === 0 ? ' = 0 (0.0V)' : ' = Hi-Z'}`}
          className={`${dim} rounded-full border-[1.5px] ${
            isStart
              ? 'border-sky-500 ring-2 ring-sky-400 scale-110'
              : 'border-slate-900 hover:border-sky-600'
          } bg-white flex items-center justify-center transition-transform cursor-crosshair shrink-0`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${core}`} />
        </button>
        {label !== undefined && (
          <span className="font-mono-tech text-[7.5px] font-bold text-slate-900">{label}</span>
        )}
      </div>
    );
  };

  const renderBbHole = (id: string, row: string, col: number) => {
    const isStart = wiringFrom === id;
    const val = ev.socketValues[id];
    const tint =
      val === 1
        ? 'bg-emerald-600'
        : val === 0
          ? 'bg-slate-900'
          : col % 5 === 0
            ? 'bg-slate-800'
            : 'bg-slate-900';
    return (
      <button
        key={id}
        ref={regRef(id)}
        type="button"
        onMouseEnter={() => tool === 'probe' && setHoveredProbeId(id)}
        onClick={() => (addingIcType ? handlePlaceIcAtCol(col) : handleTerminalClick(id))}
        title={`${row}${col}${val === 1 ? ' = HIGH' : val === 0 ? ' = LOW' : ''}`}
        className={`w-[11px] h-[11px] flex items-center justify-center rounded-[1px] cursor-crosshair ${
          isStart ? 'ring-2 ring-sky-500 scale-125 z-10' : 'hover:scale-125'
        }`}
      >
        <span className={`w-[5px] h-[5px] rounded-[0.5px] ${tint}`} />
      </button>
    );
  };

  const copyCsv = () => {
    if (truth.rows.length === 0) return;
    const head = [...truth.inLabels, ...truth.outLabels].join(',');
    const body = truth.rows.map((r) => [...r.inBits, ...r.outBits.map((v) => (v === null ? 'Z' : v))].join(',')).join('\n');
    navigator.clipboard?.writeText(`${head}\n${body}`).catch(() => {});
    setCopiedCsv(true);
    window.setTimeout(() => setCopiedCsv(false), 1500);
  };

  const clockRangeIdx = CLOCK_RANGES.indexOf(state.clockRange);
  const rangeAngle = -135 + (clockRangeIdx / (CLOCK_RANGES.length - 1)) * 270;
  const fineAngle = -135 + ((state.clockFine - 0.1) / 0.9) * 270;
  const adjAngle = -135 + ((state.adjVoltage - 1.5) / 13.5) * 270;

  const probedVal = hoveredProbeId ? ev.socketValues[hoveredProbeId] : undefined;

  return (
    <div className="flex-1 flex flex-col min-h-0 studio-canvas text-[var(--text-primary)] overflow-hidden">
      {/* ===== TOP KL-31001 TOOLBAR ===== */}
      <header className="px-3 py-1.5 studio-surface border-b border-[var(--maro-hairline)] flex flex-wrap items-center justify-between gap-2 shrink-0 z-30">
        {/* Left: Brand + Preset Dropdown */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)] whitespace-nowrap">
            <Cpu className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>KL-31001 Lab</span>
          </div>
          <select
            value={activePresetId}
            onChange={(e) => handleLoadPreset(e.target.value)}
            aria-label="KL-31001 Experiment Preset"
            className="studio-inset text-[var(--text-primary)] border border-[var(--maro-hairline)] rounded-lg px-2.5 py-1 text-xs font-medium max-w-[260px] truncate focus:outline-none focus:border-[var(--accent-primary)]"
          >
            {KL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {isAr ? p.labelAr : p.labelEn}
              </option>
            ))}
          </select>
        </div>

        {/* Center: Wire | Probe | + Add IC | Cut Wire | Color Dots */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setTool('wire');
              setAddingIcType(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition-colors ${
              tool === 'wire' && !addingIcType
                ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)] shadow'
                : 'studio-elevated border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--maro-copper-line)]'
            }`}
          >
            <Cable className="w-3.5 h-3.5" />
            <span>Wire</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTool('probe');
              setWiringFrom(null);
              setAddingIcType(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition-colors ${
              tool === 'probe'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)] shadow'
                : 'studio-elevated border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--maro-copper-line)]'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Probe</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowIcMenu((v) => !v)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition-colors ${
                addingIcType || showIcMenu
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'studio-elevated border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--maro-copper-line)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{addingIcType ? `Place ${addingIcType}` : 'Add IC'}</span>
            </button>
            {showIcMenu && (
              <div className="absolute top-full mt-1 start-0 w-44 studio-surface border border-[var(--maro-copper-line)] rounded-xl shadow-2xl p-1 z-50">
                {IC_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setAddingIcType(t);
                      setShowIcMenu(false);
                      setWiringFrom(null);
                    }}
                    className="w-full text-start px-2.5 py-1.5 rounded-lg text-xs hover:bg-[var(--accent-primary)]/15 flex items-center justify-between"
                  >
                    <span className="font-mono-tech font-bold text-amber-500 dark:text-amber-300">{t}</span>
                    <span className="text-[10px] text-[var(--text-muted)]">{isAr ? KL_IC_SPECS[t].shortDescAr : KL_IC_SPECS[t].shortDescEn}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setTool('cut');
              setWiringFrom(null);
              setAddingIcType(null);
            }}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border transition-colors ${
              tool === 'cut'
                ? 'bg-rose-600 text-white border-rose-500 shadow'
                : 'studio-elevated border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--maro-copper-line)]'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Cut Wire</span>
          </button>

          {/* Wire Color Swatches */}
          <div className="flex items-center gap-1 ps-1">
            {TOOLBAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setWireColor(c);
                  setTool('wire');
                }}
                aria-label={`Wire color ${c}`}
                style={{ backgroundColor: c }}
                className={`w-4 h-4 rounded-full border-2 transition-transform ${
                  wireColor === c ? 'border-white scale-115 shadow' : 'border-transparent opacity-85 hover:opacity-100'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Right: Run | STEP | Reset | Truth Table | Fit | Zoom */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setState((p) => ({ ...p, clockRunning: !p.clockRunning }))}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${
              state.clockRunning ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white hover:bg-emerald-500'
            }`}
          >
            {state.clockRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{state.clockRunning ? 'Stop' : 'Run'}</span>
          </button>

          <button
            type="button"
            onClick={stepClock}
            className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-500/20 border border-amber-400/60 text-amber-300 inline-flex items-center gap-1 hover:bg-amber-500/30"
          >
            <StepForward className="w-3 h-3" />
            <span>STEP</span>
          </button>

          <button
            type="button"
            onClick={() => handleLoadPreset(activePresetId)}
            title={isAr ? 'إعادة ضبط' : 'Reset'}
            className="p-1.5 rounded-lg studio-elevated border border-[var(--maro-hairline)] hover:border-[var(--maro-copper-line)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowTruthDrawer((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
              showTruthDrawer
                ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--accent-fg)]'
                : 'studio-elevated border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--maro-copper-line)]'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Truth Table</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoFit(true);
              computeFitZoom();
            }}
            className="px-2 py-1 rounded-lg text-xs font-semibold studio-elevated border border-[var(--maro-hairline)] hover:border-[var(--maro-copper-line)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1"
            title="Fit trainer to screen"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Fit</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoFit(false);
              setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))));
            }}
            aria-label="Zoom out"
            className="p-1.5 rounded-lg studio-elevated border border-[var(--maro-hairline)] hover:border-[var(--maro-copper-line)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setAutoFit(false);
              setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))));
            }}
            aria-label="Zoom in"
            className="p-1.5 rounded-lg studio-elevated border border-[var(--maro-hairline)] hover:border-[var(--maro-copper-line)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Thin Subtitle / Status Bar */}
      <div className="px-4 py-1 studio-inset border-b border-[var(--maro-hairline)] flex items-center justify-between gap-3 text-[11.5px] shrink-0">
        <span className="text-[var(--accent-primary)] font-medium truncate">
          {addingIcType
            ? isAr
              ? `اضغط على أي عمود في البريدبورد لوضع شريحة ${addingIcType}`
              : `Click any breadboard column to place ${addingIcType}`
            : tool === 'probe' && hoveredProbeId
              ? `PROBE ${hoveredProbeId}: ${probedVal === 1 ? 'HIGH (+5.0V)' : probedVal === 0 ? 'LOW (0.0V)' : 'Hi-Z (Floating)'}`
              : wiringFrom
                ? `Wiring from ${wiringFrom} — click destination hole or socket (Right-click to cancel)`
                : tool === 'cut'
                  ? 'Cut Wire mode — click any wire to remove it'
                  : isAr
                    ? preset.descAr
                    : preset.descEn}
        </span>
        <span className="font-mono-tech text-[11px] text-slate-300 shrink-0">
          ICs: {state.ics.length} · Wires: {state.wires.length}
        </span>
      </div>

      {/* ===== MAIN DEEP NAVY VIEWPORT + AUTO-SCALED CREAM K&H KL-31001 FACEPLATE ===== */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div
          ref={viewportRef}
          className="flex-1 min-w-0 overflow-auto flex items-center justify-center p-3 bg-[radial-gradient(ellipse_at_center,#12294d_0%,#081730_75%)]"
        >
          {/* Scaled box wrapper keeps scrollbars exact */}
          <div
            style={{ width: `${BOARD_W * zoom}px`, height: `${BOARD_H * zoom}px` }}
            className="relative shrink-0"
          >
            <div
              ref={boardRef}
              dir="ltr"
              style={{
                width: `${BOARD_W}px`,
                height: `${BOARD_H}px`,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
              onPointerMove={(e) => {
                if (!wiringFrom || !boardRef.current) return;
                const r = boardRef.current.getBoundingClientRect();
                setCursorPt({
                  x: (e.clientX - r.left) / (r.width / BOARD_W || 1),
                  y: (e.clientY - r.top) / (r.height / BOARD_H || 1),
                });
              }}
              onContextMenu={(e) => {
                if (wiringFrom || addingIcType) {
                  e.preventDefault();
                  setWiringFrom(null);
                  setAddingIcType(null);
                  setCursorPt(null);
                }
              }}
              className="relative bg-[#FAF9F4] text-slate-950 border-[2.5px] border-slate-900 rounded-[14px] p-3 shadow-[0_24px_60px_rgba(0,0,0,0.55)] select-none"
            >
              {/* SVG Outlined Curved Jumper Wires */}
              <svg className="pointer-events-none absolute inset-0 w-full h-full z-30 overflow-visible">
                {state.wires.map((w) => {
                  const a = coords[w.from];
                  const b = coords[w.to];
                  if (!a || !b) return null;
                  const dist = Math.hypot(b.x - a.x, b.y - a.y);
                  const lift = Math.min(82, Math.max(18, dist * 0.24));
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2 - lift;
                  const d = `M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}`;
                  const active = hoveredWireId === w.id;
                  return (
                    <g key={w.id}>
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={12}
                        className="pointer-events-auto cursor-pointer"
                        onMouseEnter={() => setHoveredWireId(w.id)}
                        onMouseLeave={() => setHoveredWireId((cur) => (cur === w.id ? null : cur))}
                        onClick={() => {
                          if (tool === 'cut' || !wiringFrom) {
                            setState((prev) => ({ ...prev, wires: prev.wires.filter((x) => x.id !== w.id) }));
                          }
                        }}
                      />
                      <path d={d} fill="none" stroke="#0f172a" strokeWidth={active ? 6.2 : 4.5} strokeLinecap="round" />
                      <path
                        d={d}
                        fill="none"
                        stroke={active && tool === 'cut' ? '#ef4444' : active ? '#fde047' : w.color}
                        strokeWidth={active ? 3.8 : 2.7}
                        strokeLinecap="round"
                      />
                      <circle cx={a.x} cy={a.y} r={3} fill={w.color} stroke="#0f172a" strokeWidth={1.1} />
                      <circle cx={b.x} cy={b.y} r={3} fill={w.color} stroke="#0f172a" strokeWidth={1.1} />
                    </g>
                  );
                })}

                {wiringFrom && coords[wiringFrom] && cursorPt && (
                  <path
                    d={`M ${coords[wiringFrom].x} ${coords[wiringFrom].y} Q ${(coords[wiringFrom].x + cursorPt.x) / 2} ${(coords[wiringFrom].y + cursorPt.y) / 2 - 36} ${cursorPt.x} ${cursorPt.y}`}
                    fill="none"
                    stroke={wireColor}
                    strokeWidth={3}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                )}
              </svg>

              {/* Exact 3-Column K&H KL-31001 Faceplate Layout */}
              <div className="grid grid-cols-[188px_1fr_184px] gap-2.5 h-full items-stretch">
                {/* === LEFT COLUMN === */}
                <div className="flex flex-col gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="border-[1.5px] border-slate-900 rounded px-1.5 py-0.5 font-mono-tech text-[10px] font-black italic">
                        K&amp;H
                      </span>
                      <span className="font-mono-tech text-[15px] font-black tracking-tight">KL-31001</span>
                    </div>
                    <div className="font-mono-tech text-[10px] font-bold italic tracking-wider text-slate-800 mt-0.5">
                      DIGITAL LOGIC LAB
                    </div>
                  </div>

                  {/* (3) LIN SIGNAL */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 space-y-1">
                    <div className="font-mono-tech text-[9px] font-bold italic">(3) LIN SIGNAL</div>
                    <div className="flex items-center justify-between gap-2 px-1">
                      <div className="w-10 h-10 rounded-full border-[1.5px] border-slate-900 flex items-center justify-center font-mono-tech text-[8.5px] font-bold">
                        FUSE
                      </div>
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="font-mono-tech text-[8px] font-bold">OUTPUT</span>
                        <span className="font-mono-tech text-[7.5px] border-x border-t border-slate-900 px-1 leading-tight">
                          6Vr.m.s.
                        </span>
                        <div className="flex items-center gap-2.5">
                          {renderSocket('LIN_AC1')}
                          {renderSocket('LIN_AC2')}
                        </div>
                      </div>
                    </div>
                    <p className="text-[7px] text-slate-700 leading-tight">Max 50mA · AC Line Output</p>
                  </div>

                  {/* (5) STANDARD FREQUENCY */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 space-y-1">
                    <div className="font-mono-tech text-[8.5px] font-bold text-center">STANDARD FREQUENCY (5)</div>
                    <div className="flex justify-between text-[7.5px] font-mono-tech font-bold px-2">
                      <span>TTL</span>
                      <span>CMOS</span>
                    </div>
                    {([
                      ['1Hz', 'FREQ_1HZ_TTL', 'FREQ_1HZ_CMOS'],
                      ['1MHz', 'FREQ_1MHZ_TTL', 'FREQ_1MHZ_CMOS'],
                      ['50Hz/60Hz', 'FREQ_50HZ_TTL', 'FREQ_50HZ_CMOS'],
                      ['GND', 'FREQ_GND', 'FREQ_GND2'],
                    ] as const).map(([lbl, lId, rId]) => (
                      <div key={lbl} className="flex items-center justify-between gap-1 px-1">
                        {renderSocket(lId)}
                        <span className="flex-1 h-px bg-slate-900/50" />
                        <span className="font-mono-tech text-[7.5px] font-bold">{lbl}</span>
                        <span className="flex-1 h-px bg-slate-900/50" />
                        {renderSocket(rId)}
                      </div>
                    ))}
                  </div>

                  {/* (4) CLOCK GENERATOR */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="font-mono-tech text-[8.5px] font-bold text-center">CLOCK GENERATOR (4)</div>
                      <div className="flex justify-between text-[7.5px] font-mono-tech font-bold px-2 mt-0.5">
                        <span>TTL</span>
                        <span>CMOS</span>
                      </div>
                      <div className="flex items-center justify-between px-1 mt-0.5">
                        {renderSocket('CLK_TTL')}
                        <span className="font-mono-tech text-[7.5px] font-bold">OUTPUT</span>
                        {renderSocket('CLK_CMOS')}
                      </div>
                      <div className="flex items-center justify-between px-1 mt-1">
                        {renderSocket('CLK_GND')}
                        <span className="font-mono-tech text-[7.5px] font-bold">GND</span>
                        {renderSocket('CLK_GND2')}
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-0.5">
                      <span className="font-mono-tech text-[7.5px] font-bold">RANGE ({state.clockRange})</span>
                      <button
                        type="button"
                        onClick={() =>
                          setState((p) => ({
                            ...p,
                            clockRange: CLOCK_RANGES[(CLOCK_RANGES.indexOf(p.clockRange) + 1) % CLOCK_RANGES.length],
                          }))
                        }
                        className="relative w-10 h-10 rounded-full border-[1.5px] border-slate-900 bg-white flex items-center justify-center hover:bg-amber-50"
                      >
                        <span
                          className="absolute w-[2px] h-3.5 bg-slate-900 origin-bottom bottom-1/2 rounded-full"
                          style={{ transform: `rotate(${rangeAngle}deg)` }}
                        />
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                      </button>
                    </div>

                    <div className="flex items-end justify-between gap-2 px-1">
                      <button
                        type="button"
                        onClick={stepClock}
                        className="px-2 py-1 bg-slate-950 text-amber-300 font-mono-tech text-[8.5px] font-bold rounded-[3px] hover:bg-slate-800"
                      >
                        STEP ↑
                      </button>
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="font-mono-tech text-[7px] font-bold">FREQ (x{state.clockFine.toFixed(1)})</span>
                        <button
                          type="button"
                          onClick={() =>
                            setState((p) => ({ ...p, clockFine: Number(((p.clockFine % 1) + 0.1).toFixed(1)) }))
                          }
                          className="relative w-9 h-9 rounded-full border-[1.5px] border-slate-900 bg-white flex items-center justify-center"
                        >
                          <span
                            className="absolute w-[2px] h-3 bg-slate-900 origin-bottom bottom-1/2 rounded-full"
                            style={{ transform: `rotate(${fineAngle}deg)` }}
                          />
                          <span className="w-1.5 h-1.5 rounded-full bg-slate-900" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* (9) THUMBWHEEL SWITCHES with ▲ / ▼ Arrows! */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 space-y-1">
                    <div className="font-mono-tech text-[8.5px] font-bold text-center">THUMBWHEEL SWITCHES (9)</div>
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        {([
                          ['tens', state.thumbTens, 'x10'],
                          ['ones', state.thumbOnes, 'x1'],
                        ] as const).map(([key, val, lbl]) => (
                          <div key={key} className="flex flex-col items-center">
                            <button
                              type="button"
                              onClick={() =>
                                setState((p) => ({
                                  ...p,
                                  thumbTens: key === 'tens' ? (p.thumbTens + 1) % 10 : p.thumbTens,
                                  thumbOnes: key === 'ones' ? (p.thumbOnes + 1) % 10 : p.thumbOnes,
                                }))
                              }
                              className="p-0.5 text-slate-700 hover:text-black"
                              aria-label={`Increment ${lbl}`}
                            >
                              <ChevronUp className="w-3 h-3" />
                            </button>
                            <div className="w-6 h-7 border-[1.5px] border-slate-900 bg-white flex items-center justify-center font-mono-tech text-xs font-black">
                              {val}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setState((p) => ({
                                  ...p,
                                  thumbTens: key === 'tens' ? (p.thumbTens + 9) % 10 : p.thumbTens,
                                  thumbOnes: key === 'ones' ? (p.thumbOnes + 9) % 10 : p.thumbOnes,
                                }))
                              }
                              className="p-0.5 text-slate-700 hover:text-black"
                              aria-label={`Decrement ${lbl}`}
                            >
                              <ChevronDown className="w-3 h-3" />
                            </button>
                            <span className="font-mono-tech text-[7px] font-bold">{lbl}</span>
                          </div>
                        ))}
                      </div>
                      <div className="flex-1 space-y-1">
                        {([3, 2, 1, 0] as const).map((b) => (
                          <div key={b} className="flex items-center justify-between px-1">
                            {renderSocket(`THMB_X10_${b}`)}
                            <span className="font-mono-tech text-[7.5px] font-bold">{1 << b}</span>
                            {renderSocket(`THMB_X1_${b}`)}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* === CENTER COLUMN === */}
                <div className="flex flex-col gap-2 min-w-0">
                  {/* Top: (11) LOGIC INDICATORS L15..L0 */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] px-2.5 py-1.5">
                    <div className="flex items-center justify-between font-mono-tech text-[9px] font-bold mb-1">
                      <span>LOGIC INDICATORS</span>
                      <span className="italic">(11)</span>
                    </div>
                    <div className="grid grid-cols-[repeat(16,minmax(0,1fr))] gap-0.5">
                      {Array.from({ length: 16 }, (_, idx) => {
                        const ledNum = 15 - idx;
                        const val = ev.leds[ledNum];
                        return (
                          <div key={ledNum} className="flex flex-col items-center gap-0.5">
                            <span
                              className={`w-4 h-4 rounded-full border-[1.5px] border-slate-900 transition-all ${
                                val === 1
                                  ? 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.95)]'
                                  : val === 0
                                    ? 'bg-slate-900'
                                    : 'bg-slate-200'
                              }`}
                            />
                            <span className="font-mono-tech text-[7.5px] font-bold">L{ledNum}</span>
                            {renderSocket(`L${ledNum}`)}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Middle: (14) BREADBOARD 840 points × 2 with 4 Corner Screws (15) */}
                  <div className="relative flex-1 border-[1.5px] border-slate-900 rounded-[10px] bg-white px-3 py-2 flex flex-col justify-between shadow-inner">
                    {/* 4 Corner Mounting Screws (15) */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <ScrewHead />
                        <span className="font-mono-tech text-[9px] font-bold italic">(14) BREADBOARD 840 points × 2</span>
                        {selectedIcId && (
                          <button
                            type="button"
                            onClick={() => {
                              setState((p) => ({ ...p, ics: p.ics.filter((i) => i.id !== selectedIcId) }));
                              setSelectedIcId(null);
                            }}
                            className="ms-2 font-mono-tech text-[8.5px] text-rose-700 hover:underline inline-flex items-center gap-0.5"
                          >
                            <X className="w-2.5 h-2.5" />
                            <span>Remove {state.ics.find((i) => i.id === selectedIcId)?.label}</span>
                          </button>
                        )}
                      </div>
                      <ScrewHead />
                    </div>

                    <div className="my-1 px-6">
                      {/* Top Power Rails (+ red, - blue) */}
                      <div className="space-y-0.5 mb-1.5 border-b border-slate-200 pb-1">
                        <div className="flex items-center gap-1">
                          <span className="w-3 font-mono-tech text-[9px] font-bold text-red-600">+</span>
                          <div className="flex-1 grid grid-cols-[repeat(36,minmax(0,1fr))]">
                            {Array.from({ length: KL_BB_COLS }, (_, i) => i + 1).map((col) =>
                              renderBbHole(railHoleId('TP', col), 'TP+', col)
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="w-3 font-mono-tech text-[9px] font-bold text-blue-700">−</span>
                          <div className="flex-1 grid grid-cols-[repeat(36,minmax(0,1fr))]">
                            {Array.from({ length: KL_BB_COLS }, (_, i) => i + 1).map((col) =>
                              renderBbHole(railHoleId('TM', col), 'TM-', col)
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Column Numbers */}
                      <div className="flex items-center gap-1 mb-0.5">
                        <span className="w-3" />
                        <div className="flex-1 grid grid-cols-[repeat(36,minmax(0,1fr))] text-center font-mono-tech text-[7.5px] font-bold text-slate-600">
                          {Array.from({ length: KL_BB_COLS }, (_, i) => i + 1).map((col) => (
                            <span key={col}>{col === 1 || col % 5 === 0 ? col : ''}</span>
                          ))}
                        </div>
                      </div>

                      {/* Top Rows A..E */}
                      <div className="space-y-0.5">
                        {KL_TOP_ROWS.map((row) => (
                          <div key={row} className="flex items-center gap-1">
                            <span className="w-3 font-mono-tech text-[8px] font-bold text-slate-600">{row}</span>
                            <div className="flex-1 grid grid-cols-[repeat(36,minmax(0,1fr))]">
                              {Array.from({ length: KL_BB_COLS }, (_, i) => i + 1).map((col) =>
                                renderBbHole(bbHoleId(row, col), row, col)
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Center DIP Trench with Real DIP-14/16 IC Chips */}
                      <div className="relative h-10 my-0.5 bg-slate-200/80 border-y border-slate-300 flex items-center gap-1">
                        <span className="w-3" />
                        <div className="relative flex-1 h-full">
                          {state.ics.map((ic) => {
                            const spec = KL_IC_SPECS[ic.type];
                            const span = spec.pinCount / 2;
                            const leftPct = ((ic.startCol - 1) / KL_BB_COLS) * 100;
                            const widthPct = (span / KL_BB_COLS) * 100;
                            const powered = ev.poweredIcIds.has(ic.id);
                            const selected = selectedIcId === ic.id;
                            return (
                              <button
                                key={ic.id}
                                type="button"
                                onClick={() => setSelectedIcId(ic.id)}
                                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                                title={`${ic.label}: ${ic.type} (${spec.name})`}
                                className={`absolute top-0 bottom-0 rounded-[3px] bg-[#141413] text-white border ${
                                  selected
                                    ? 'border-sky-400 ring-2 ring-sky-400/50'
                                    : powered
                                      ? 'border-emerald-400'
                                      : 'border-amber-500/80'
                                } flex flex-col justify-between px-0.5 py-0.5 z-20 cursor-pointer shadow-md`}
                              >
                                <div className="flex justify-around w-full font-mono-tech text-[6px] text-amber-200 leading-none">
                                  {spec.topLabels.map((pl) => (
                                    <span key={`t_${pl}`}>{pl}</span>
                                  ))}
                                </div>
                                <div className="font-mono-tech text-[8.5px] font-black text-amber-300 leading-none flex items-center justify-center gap-1">
                                  <span>{ic.label}:{ic.type}</span>
                                </div>
                                <div className="flex justify-around w-full font-mono-tech text-[6px] text-slate-300 leading-none">
                                  {spec.bottomLabels.map((pl) => (
                                    <span key={`b_${pl}`}>{pl}</span>
                                  ))}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Bottom Rows F..J */}
                      <div className="space-y-0.5">
                        {KL_BOT_ROWS.map((row) => (
                          <div key={row} className="flex items-center gap-1">
                            <span className="w-3 font-mono-tech text-[8px] font-bold text-slate-600">{row}</span>
                            <div className="flex-1 grid grid-cols-[repeat(36,minmax(0,1fr))]">
                              {Array.from({ length: KL_BB_COLS }, (_, i) => i + 1).map((col) =>
                                renderBbHole(bbHoleId(row, col), row, col)
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Bottom Power Rails */}
                      <div className="space-y-0.5 mt-1.5 border-t border-slate-200 pt-1">
                        <div className="flex items-center gap-1">
                          <span className="w-3 font-mono-tech text-[9px] font-bold text-red-600">+</span>
                          <div className="flex-1 grid grid-cols-[repeat(36,minmax(0,1fr))]">
                            {Array.from({ length: KL_BB_COLS }, (_, i) => i + 1).map((col) =>
                              renderBbHole(railHoleId('BP', col), 'BP+', col)
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="w-3 font-mono-tech text-[9px] font-bold text-blue-700">−</span>
                          <div className="flex-1 grid grid-cols-[repeat(36,minmax(0,1fr))]">
                            {Array.from({ length: KL_BB_COLS }, (_, i) => i + 1).map((col) =>
                              renderBbHole(railHoleId('BM', col), 'BM-', col)
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <ScrewHead />
                      <span className="font-mono-tech text-[8px] text-slate-400">
                        PROTOLAB-840 · {ev.poweredIcIds.size}/{state.ics.length} ICs Powered
                      </span>
                      <ScrewHead />
                    </div>
                  </div>

                  {/* Bottom: (8) PULSER SWITCHES | (7) DATA SWITCHES (6) */}
                  <div className="flex items-stretch gap-2">
                    <div className="w-[162px] border-[1.5px] border-slate-900 rounded-[6px] p-1.5 flex flex-col justify-between shrink-0">
                      <div className="font-mono-tech text-[8.5px] font-bold text-center">PULSER SWITCHES (8)</div>
                      <div className="grid grid-cols-5 gap-1 items-center text-center mt-0.5">
                        <span className="font-mono-tech text-[7.5px] font-bold">TTL</span>
                        {renderSocket('PUL_B_TTL', 'B')}
                        {renderSocket('PUL_BN_TTL', "B̄")}
                        {renderSocket('PUL_A_TTL', 'A')}
                        {renderSocket('PUL_AN_TTL', "Ā")}
                      </div>
                      <div className="flex items-center justify-around mt-1">
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-mono-tech text-[7.5px] font-bold">SWB</span>
                          <button
                            type="button"
                            onPointerDown={() => setState((p) => ({ ...p, pulserB: true }))}
                            onPointerUp={() => setState((p) => ({ ...p, pulserB: false }))}
                            onPointerLeave={() => setState((p) => ({ ...p, pulserB: false }))}
                            className={`w-6 h-6 rounded-full border-[1.5px] border-slate-900 ${
                              state.pulserB ? 'bg-red-500 scale-95' : 'bg-red-600/90 hover:bg-red-500'
                            }`}
                          />
                        </div>
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-mono-tech text-[7.5px] font-bold">SWA</span>
                          <button
                            type="button"
                            onPointerDown={() => setState((p) => ({ ...p, pulserA: true }))}
                            onPointerUp={() => setState((p) => ({ ...p, pulserA: false }))}
                            onPointerLeave={() => setState((p) => ({ ...p, pulserA: false }))}
                            className={`w-6 h-6 rounded-full border-[1.5px] border-slate-900 ${
                              state.pulserA ? 'bg-red-500 scale-95' : 'bg-red-600/90 hover:bg-red-500'
                            }`}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 border-[1.5px] border-slate-900 rounded-[6px] p-1.5 flex flex-col justify-between">
                      <div className="font-mono-tech text-[8.5px] font-bold text-center">(7) DATA SWITCHES (6)</div>
                      <div className="flex items-end justify-between gap-2 pt-0.5">
                        <div className="flex items-end gap-2">
                          <div className="flex flex-col gap-2 font-mono-tech text-[7px] font-bold pb-7">
                            <span>TTL</span>
                            <span>CMOS</span>
                          </div>
                          {([3, 2, 1, 0] as const).map((i) => {
                            const on = state.sw[i];
                            return (
                              <div key={i} className="flex flex-col items-center gap-1">
                                {renderSocket(`SW${i}_TTL`)}
                                {renderSocket(`SW${i}_CMOS`)}
                                <span className="font-mono-tech text-[7.5px] font-bold">SW{i}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setState((p) => {
                                      const next = [...p.sw] as [boolean, boolean, boolean, boolean];
                                      next[i] = !next[i];
                                      return { ...p, sw: next };
                                    })
                                  }
                                  className={`w-6 h-6 rounded-full border-[1.5px] border-slate-900 flex items-center justify-center ${
                                    on ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'bg-slate-200'
                                  }`}
                                >
                                  <span className={`w-2.5 h-2.5 rounded-full ${on ? 'bg-white' : 'bg-slate-900'}`} />
                                </button>
                                <span className="font-mono-tech text-[7.5px] font-bold">{on ? '1' : '0'}</span>
                              </div>
                            );
                          })}
                        </div>

                        <div className="flex-1 flex flex-col gap-1">
                          <div className="flex items-center gap-1 justify-end">
                            <span className="font-mono-tech text-[7px] font-bold">DIP1</span>
                            {Array.from({ length: 8 }, (_, idx) => {
                              const b = 7 - idx;
                              return <div key={`d1_${b}`}>{renderSocket(`DIP1_${b}`, `${b}`)}</div>;
                            })}
                          </div>
                          <div className="flex items-center gap-1 justify-end">
                            <span className="font-mono-tech text-[7px] font-bold">DIP2</span>
                            {Array.from({ length: 8 }, (_, idx) => {
                              const b = 7 - idx;
                              return <div key={`d2_${b}`}>{renderSocket(`DIP2_${b}`)}</div>;
                            })}
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-0.5">
                            <div className="flex items-center gap-0.5">
                              <span className="font-mono-tech text-[7px] font-bold">DIP2</span>
                              <div className="flex border-[1.5px] border-slate-900 p-0.5 gap-0.5 bg-white">
                                {state.dip2.map((on, idx) => (
                                  <button
                                    key={`d2s_${idx}`}
                                    type="button"
                                    onClick={() =>
                                      setState((p) => {
                                        const next = [...p.dip2];
                                        next[idx] = !next[idx];
                                        return { ...p, dip2: next };
                                      })
                                    }
                                    className={`w-3 h-4 border border-slate-900 text-[6.5px] font-mono-tech ${
                                      on ? 'bg-amber-500 text-white font-bold' : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {idx + 1}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div className="flex items-center gap-0.5">
                              <div className="flex border-[1.5px] border-slate-900 p-0.5 gap-0.5 bg-white">
                                {state.dip1.map((on, idx) => (
                                  <button
                                    key={`d1s_${idx}`}
                                    type="button"
                                    onClick={() =>
                                      setState((p) => {
                                        const next = [...p.dip1];
                                        next[idx] = !next[idx];
                                        return { ...p, dip1: next };
                                      })
                                    }
                                    className={`w-3 h-4 border border-slate-900 text-[6.5px] font-mono-tech ${
                                      on ? 'bg-emerald-600 text-white font-bold' : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {idx + 1}
                                  </button>
                                ))}
                              </div>
                              <span className="font-mono-tech text-[7px] font-bold">DIP1</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* === RIGHT COLUMN: DIGITAL DISPLAYS | SPEAKER | DC POWER | ADJUST POWER | LOGIC PROBE === */}
                <div className="flex flex-col gap-2">
                  {/* DIGITAL DISPLAYS (Top-right matching laptop photo!) */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 space-y-1">
                    <div className="font-mono-tech text-[8.5px] font-bold text-center">DIGITAL DISPLAYS</div>
                    <div className="flex items-center justify-around">
                      {[3, 2, 1, 0].map((dIdx) => (
                        <SevenSegBox key={dIdx} value={ev.displays[dIdx]} label={`DIG${dIdx}`} />
                      ))}
                    </div>
                    <div className="grid grid-cols-4 gap-0.5 pt-0.5 text-center">
                      {([3, 2, 1, 0] as const).map((dIdx) => (
                        <div key={dIdx} className="flex flex-col items-center gap-0.5">
                          <span className="font-mono-tech text-[7px] font-bold">D{dIdx}</span>
                          {renderSocket(`DISP${dIdx}_A`)}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* (12) SPEAKER */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5">
                    <div className="font-mono-tech text-[8.5px] font-bold italic">(12) SPEAKER</div>
                    <div className="flex items-center justify-between px-1 pt-1">
                      <div className="flex items-center gap-1.5">
                        {renderSocket('SPK_P', '+')}
                        <span className="font-mono-tech text-[7.5px] font-bold">INPUT</span>
                        {renderSocket('SPK_N', '−')}
                      </div>
                      <Volume2 className={`w-6 h-6 ${ev.speakerActive ? 'text-emerald-600' : 'text-slate-800'}`} />
                    </div>
                  </div>

                  {/* (2) DC POWER SUPPLY */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 space-y-1.5">
                    <div className="font-mono-tech text-[8.5px] font-bold text-center border-b border-slate-900 pb-0.5">
                      DC POWER SUPPLY
                    </div>
                    <div className="font-mono-tech text-[7.5px] font-bold text-center">(2) FIXED POWER</div>
                    <div className="grid grid-cols-4 gap-0.5 text-center">
                      {renderSocket('PWR_5V', '+5V')}
                      {renderSocket('PWR_M5V', '-5V')}
                      {renderSocket('PWR_12V', '+12V')}
                      {renderSocket('PWR_M12V', '-12V')}
                    </div>
                    <div className="flex items-center justify-between px-2 pt-1 border-t border-slate-900/40">
                      {renderSocket('PWR_GND')}
                      <span className="flex-1 h-px bg-slate-900 mx-1" />
                      <span className="font-mono-tech text-[8px] font-bold">GND</span>
                      <span className="flex-1 h-px bg-slate-900 mx-1" />
                      {renderSocket('PWR_GND2')}
                    </div>
                  </div>

                  {/* (1) ADJUST POWER */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 flex-1 flex flex-col justify-between">
                    <div className="font-mono-tech text-[8.5px] font-bold italic">(1) ADJUST POWER</div>
                    <div className="flex items-center justify-between px-1">
                      {renderSocket('PWR_ADJ', '1.5~15V')}
                      <span className="font-mono-tech text-[7.5px] font-bold">OUTPUT</span>
                      {renderSocket('ADJ_GND', 'GND')}
                    </div>
                    <div className="flex flex-col items-center gap-0.5 py-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          setState((p) => ({
                            ...p,
                            adjVoltage: p.adjVoltage >= 15 ? 1.5 : Number((p.adjVoltage + 1.5).toFixed(1)),
                          }))
                        }
                        className="relative w-11 h-11 rounded-full border-[1.5px] border-slate-900 bg-white flex items-center justify-center hover:bg-amber-50"
                      >
                        <span
                          className="absolute w-[2px] h-3.5 bg-slate-900 origin-bottom bottom-1/2 rounded-full"
                          style={{ transform: `rotate(${adjAngle}deg)` }}
                        />
                        <span className="font-mono-tech text-[8px] font-bold bg-white px-0.5 rounded">
                          {state.adjVoltage.toFixed(1)}V
                        </span>
                      </button>
                      <div className="w-full flex justify-between text-[7px] font-mono-tech font-bold px-2">
                        <span>min.</span>
                        <span>max.</span>
                      </div>
                    </div>
                  </div>

                  {/* (13) LOGIC PROBE */}
                  <div className="border-[1.5px] border-slate-900 rounded-[6px] p-1.5 space-y-1">
                    <div className="font-mono-tech text-[8.5px] font-bold text-center">LOGIC PROBE (13)</div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-center">
                        <div className="flex flex-col items-center gap-0.5">
                          <span
                            className={`w-3.5 h-3.5 rounded-full border-[1.5px] border-slate-900 ${
                              ev.probeState === 'HI' ? 'bg-red-600 shadow-[0_0_8px_#dc2626]' : 'bg-white'
                            }`}
                          />
                          <span className="font-mono-tech text-[7px] font-bold">HI</span>
                        </div>
                        <div className="flex flex-col items-center gap-0.5">
                          <span
                            className={`w-3.5 h-3.5 rounded-full border-[1.5px] border-slate-900 ${
                              ev.probeState === 'LO' ? 'bg-emerald-500 shadow-[0_0_8px_#10b981]' : 'bg-white'
                            }`}
                          />
                          <span className="font-mono-tech text-[7px] font-bold">LO</span>
                        </div>
                        {renderSocket('PROBE_IN', 'INPUT')}
                        <div className="flex flex-col items-center gap-0.5">
                          <span
                            className={`w-3.5 h-3.5 rounded-full border-[1.5px] border-slate-900 ${
                              ev.probePulse ? 'bg-amber-400 shadow-[0_0_8px_#f59e0b]' : 'bg-white'
                            }`}
                          />
                          <span className="font-mono-tech text-[7px] font-bold">PULSE</span>
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 font-mono-tech text-[7.5px] font-bold">
                        <button
                          type="button"
                          onClick={() => setState((p) => ({ ...p, probeFamily: p.probeFamily === 'TTL' ? 'CMOS' : 'TTL' }))}
                          className="px-1.5 py-0.5 border border-slate-900 rounded bg-slate-100 hover:bg-amber-100"
                        >
                          {state.probeFamily}
                        </button>
                        <button
                          type="button"
                          onClick={() => setState((p) => ({ ...p, probeMode: p.probeMode === 'PULSE' ? 'MEM' : 'PULSE' }))}
                          className="px-1.5 py-0.5 border border-slate-900 rounded bg-slate-100 hover:bg-amber-100"
                        >
                          {state.probeMode}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Truth Table Side Drawer */}
        {showTruthDrawer && (
          <aside className="w-72 shrink-0 studio-surface border-s border-[var(--maro-hairline)] p-3 overflow-y-auto space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--maro-hairline)] pb-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {isAr ? 'جدول الحقيقة الحي' : 'Live Truth Table'}
              </span>
              <div className="flex items-center gap-1">
                {truth.rows.length > 0 && (
                  <button
                    type="button"
                    onClick={copyCsv}
                    className="p-1 rounded studio-elevated border border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    title="Copy CSV"
                  >
                    {copiedCsv ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowTruthDrawer(false)}
                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {truth.rows.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                {isAr ? 'وصل مؤشر LED لعرض جدول الحقيقة.' : 'Connect a Logic Indicator (L0–L15) to generate truth table.'}
              </p>
            ) : (
              <div className="overflow-x-auto border border-[var(--maro-hairline)] rounded-xl">
                <table className="w-full font-mono-tech text-[11px]">
                  <thead className="studio-inset border-b border-[var(--maro-hairline)]">
                    <tr>
                      {truth.inLabels.map((l) => (
                        <th key={l} className="px-2 py-1.5 text-center text-[var(--accent-primary)]">{l}</th>
                      ))}
                      {truth.outLabels.map((l) => (
                        <th key={l} className="px-2 py-1.5 text-center text-emerald-500 dark:text-emerald-400">{l}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {truth.rows.map((r, i) => (
                      <tr
                        key={i}
                        className={`border-b border-[var(--maro-hairline)] last:border-b-0 ${
                          r.isCurrent ? 'bg-[var(--accent-primary)]/18 font-bold' : ''
                        }`}
                      >
                        {r.inBits.map((b, j) => (
                          <td key={j} className="px-2 py-1 text-center">{b}</td>
                        ))}
                        {r.outBits.map((v, j) => (
                          <td
                            key={j}
                            className={`px-2 py-1 text-center font-bold ${
                              v === 1 ? 'text-emerald-500 dark:text-emerald-400' : v === 0 ? 'text-[var(--text-muted)]' : 'text-amber-500 dark:text-amber-300'
                            }`}
                          >
                            {v === null ? 'Z' : v}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
