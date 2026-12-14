import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Cable,
  Cpu,
  Eraser,
  Play,
  Pause,
  Plus,
  RotateCcw,
  Sparkles,
  StepForward,
  Table2,
  Trash2,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ClockRangeHz,
  KL_BB_COLS,
  KL_IC_CATALOG,
  KL_IC_CATEGORY_LABELS,
  KL_PRESETS,
  KL_RAIL_HOLES,
  KlCircuitState,
  KlIcCategory,
  KlIcModelId,
  KlIcRuntimeMem,
  KlWire,
  evaluateKl31001Step,
} from '../engine/kl31001Engine';
import { circuitHaptics } from '../engine/haptics';
import { circuitAudio } from '../engine/soundEffects';
import { CircuitProject, SimulationSnapshot } from '../types/circuit';
import { StudioLang } from '../types/studio';

interface Kl31001LabViewProps {
  lang: StudioLang;
  project: CircuitProject;
  snapshot: SimulationSnapshot;
  isRunning: boolean;
  onToggleRun: () => void;
  onStepClock: () => void;
  onToggleCompInteraction: (id: string, pressed?: boolean, extra?: { dipIdx?: number }) => void;
  onLoadPreset: (proj: CircuitProject) => void;
}

type TrainerTool = 'wire' | 'probe' | 'place_ic' | 'erase_wire';

interface Point2D {
  x: number;
  y: number;
}

interface CapturedTruthRow {
  id: string;
  inputs: string;
  leds: string;
  digits: string;
}

const WIRE_PALETTE = [
  { hex: '#DC2626', name: 'Red', nameAr: 'أحمر' },
  { hex: '#1E293B', name: 'Black', nameAr: 'أسود' },
  { hex: '#16A34A', name: 'Green', nameAr: 'أخضر' },
  { hex: '#2563EB', name: 'Blue', nameAr: 'أزرق' },
  { hex: '#EA580C', name: 'Orange', nameAr: 'برتقالي' },
  { hex: '#9333EA', name: 'Purple', nameAr: 'بنفسجي' },
  { hex: '#EAB308', name: 'Yellow', nameAr: 'أصفر' },
  { hex: '#0284C7', name: 'Cyan', nameAr: 'سماوي' },
];

const CLOCK_RANGES: Array<{ hz: ClockRangeHz; label: string; angleDeg: number }> = [
  { hz: 10, label: '10', angleDeg: -120 },
  { hz: 100, label: '100', angleDeg: -72 },
  { hz: 1000, label: '1K', angleDeg: -24 },
  { hz: 10000, label: '10K', angleDeg: 24 },
  { hz: 100000, label: '100K', angleDeg: 72 },
  { hz: 1000000, label: '1M', angleDeg: 120 },
];

const ADJUST_STEPS = [1.5, 3.3, 5.0, 6.0, 9.0, 12.0, 15.0];

// 7-segment bitmask gfedcba for values 0..F
const SEVEN_SEG_TABLE: number[] = [
  0x3f, // 0
  0x06, // 1
  0x5b, // 2
  0x4f, // 3
  0x66, // 4
  0x6d, // 5
  0x7d, // 6
  0x07, // 7
  0x7f, // 8
  0x6f, // 9
  0x77, // A
  0x7c, // b
  0x39, // C
  0x5e, // d
  0x79, // E
  0x71, // F
];

const PANEL_W = 1280;
const PANEL_H = 750;

// Breadboard geometry inside SVG viewBox
const BB_COL1_X = 334;
const BB_DX = 17.5;
const BB_TOP_ROWS_Y = [242, 260, 278, 296, 314]; // A..E
const BB_BOT_ROWS_Y = [380, 398, 416, 434, 452]; // F..J
const BB_TP_PLUS_Y = 186;
const BB_TP_MINUS_Y = 204;
const BB_BP_PLUS_Y = 490;
const BB_BP_MINUS_Y = 508;

function getRailHoleX(idx1Based: number): number {
  const zero = idx1Based - 1;
  const group = Math.floor(zero / 5);
  const inGroup = zero % 5;
  return 346 + group * (5 * 17.5 + 14) + inGroup * 17.5;
}

// Compute exact SVG (x, y) for every breadboard hole and hardware banana socket
function buildNodeCoordinateMap(): Record<string, Point2D> {
  const map: Record<string, Point2D> = {};

  // Breadboard terminal holes A..J x 1..36
  const topRows = ['A', 'B', 'C', 'D', 'E'];
  const botRows = ['F', 'G', 'H', 'I', 'J'];
  for (let col = 1; col <= KL_BB_COLS; col++) {
    const x = BB_COL1_X + (col - 1) * BB_DX;
    topRows.forEach((r, idx) => {
      map[`BB:${r}${col}`] = { x, y: BB_TOP_ROWS_Y[idx] };
    });
    botRows.forEach((r, idx) => {
      map[`BB:${r}${col}`] = { x, y: BB_BOT_ROWS_Y[idx] };
    });
  }

  // Power rails (30 holes each, 6 groups x 5)
  for (let i = 1; i <= KL_RAIL_HOLES; i++) {
    const x = getRailHoleX(i);
    map[`BB:TP+${i}`] = { x, y: BB_TP_PLUS_Y };
    map[`BB:TP-${i}`] = { x, y: BB_TP_MINUS_Y };
    map[`BB:BP+${i}`] = { x, y: BB_BP_PLUS_Y };
    map[`BB:BP-${i}`] = { x, y: BB_BP_MINUS_Y };
  }

  // (3) LIN SIGNAL
  map['SK:LIN_A'] = { x: 178, y: 128 };
  map['SK:LIN_B'] = { x: 228, y: 128 };

  // (5) STANDARD FREQUENCY
  const stdY = [224, 248, 272, 296];
  map['SK:STD_1HZ_TTL'] = { x: 56, y: stdY[0] };
  map['SK:STD_1HZ_CMOS'] = { x: 224, y: stdY[0] };
  map['SK:STD_1MHZ_TTL'] = { x: 56, y: stdY[1] };
  map['SK:STD_1MHZ_CMOS'] = { x: 224, y: stdY[1] };
  map['SK:STD_50HZ_TTL'] = { x: 56, y: stdY[2] };
  map['SK:STD_50HZ_CMOS'] = { x: 224, y: stdY[2] };
  map['SK:STD_GND'] = { x: 56, y: stdY[3] };
  map['SK:STD_GND_2'] = { x: 224, y: stdY[3] };

  // (4) CLOCK GENERATOR
  map['SK:CLK_TTL'] = { x: 56, y: 362 };
  map['SK:CLK_CMOS'] = { x: 224, y: 362 };
  map['SK:CLK_GND'] = { x: 56, y: 390 };
  map['SK:CLK_GND_2'] = { x: 224, y: 390 };

  // (9) THUMBWHEEL SWITCHES
  const twY = [622, 646, 670, 694];
  [8, 4, 2, 1].forEach((w, i) => {
    map[`SK:TW10_${w}`] = { x: 132, y: twY[i] };
    map[`SK:TW1_${w}`] = { x: 192, y: twY[i] };
  });
  map['SK:TW_COM'] = { x: 51, y: 697 };
  map['SK:TW1_COM'] = { x: 87, y: 697 };

  // (8) PULSER SWITCHES
  map['SK:SWB_TTL_N'] = { x: 252, y: 604 };
  map['SK:SWB_TTL_P'] = { x: 284, y: 604 };
  map['SK:SWA_TTL_N'] = { x: 320, y: 604 };
  map['SK:SWA_TTL_P'] = { x: 352, y: 604 };
  map['SK:SWB_CMOS_N'] = { x: 252, y: 632 };
  map['SK:SWB_CMOS_P'] = { x: 284, y: 632 };
  map['SK:SWA_CMOS_N'] = { x: 320, y: 632 };
  map['SK:SWA_CMOS_P'] = { x: 352, y: 632 };

  // (11) LOGIC INDICATORS L15..L0
  for (let i = 0; i < 16; i++) {
    const bit = 15 - i;
    const x = 304 + i * 44;
    map[`SK:L${bit}`] = { x, y: 112 };
  }

  // (7) DATA SWITCHES SW3..SW0 & Full 8-bit DIP1 (7..0) + DIP2 (7..0)
  for (let i = 0; i < 4; i++) {
    const bit = 3 - i;
    const x = 426 + i * 42;
    map[`SK:SW${bit}_TTL`] = { x, y: 600 };
    map[`SK:SW${bit}_CMOS`] = { x, y: 630 };
  }
  for (let i = 0; i < 8; i++) {
    const bit = 7 - i;
    const dx = 656 + i * 42;
    map[`SK:DIP1_${bit}`] = { x: dx, y: 600 };
    map[`SK:DIP2_${bit}`] = { x: dx, y: 630 };
  }

  // DIGITAL DISPLAYS (DIG3..DIG0, each A B C D sockets underneath)
  const digCenters = [1044, 1102, 1160, 1218]; // DIG3, DIG2, DIG1, DIG0
  const bits = ['D', 'C', 'B', 'A'];
  digCenters.forEach((cx, idx) => {
    const digIdx = 3 - idx;
    bits.forEach((b, bIdx) => {
      const col = bIdx % 2;
      const row = Math.floor(bIdx / 2);
      map[`SK:DIG${digIdx}_${b}`] = {
        x: cx - 10 + col * 20,
        y: 136 + row * 24,
      };
    });
  });

  // (12) SPEAKER
  map['SK:SPK_POS'] = { x: 1054, y: 242 };
  map['SK:SPK_NEG'] = { x: 1110, y: 242 };

  // DC POWER SUPPLY (4 common GND terminals under +5V, -5V, +12V, -12V)
  map['SK:PWR_P5V'] = { x: 1034, y: 340 };
  map['SK:PWR_N5V'] = { x: 1084, y: 340 };
  map['SK:PWR_P12V'] = { x: 1134, y: 340 };
  map['SK:PWR_N12V'] = { x: 1184, y: 340 };
  map['SK:PWR_GND'] = { x: 1034, y: 382 };
  map['SK:PWR_GND_2'] = { x: 1084, y: 382 };
  map['SK:PWR_GND_3'] = { x: 1134, y: 382 };
  map['SK:PWR_GND_4'] = { x: 1184, y: 382 };
  map['SK:ADJ_OUT'] = { x: 1054, y: 462 };
  map['SK:ADJ_GND'] = { x: 1206, y: 462 };

  // (13) LOGIC PROBE
  map['SK:PROBE_IN'] = { x: 1056, y: 696 };

  return map;
}

const NODE_COORDS = buildNodeCoordinateMap();

function formatNodeName(nodeId: string, ics: KlCircuitState['ics']): string {
  if (nodeId.startsWith('SK:')) return nodeId.slice(3);
  if (nodeId.startsWith('BB:')) {
    const raw = nodeId.slice(3);
    // Check if an IC pin sits in this column strip
    const m = /^([A-J])(\d+)$/.exec(raw);
    if (m) {
      const row = m[1];
      const col = Number(m[2]);
      const isTop = row <= 'E';
      for (const ic of ics) {
        const cat = KL_IC_CATALOG[ic.model];
        const half = cat.pins / 2;
        if (col >= ic.startCol && col < ic.startCol + half) {
          const pinNum = isTop
            ? half + 1 + (ic.startCol + half - 1 - col)
            : 1 + (col - ic.startCol);
          const pDef = cat.pinout.find((p) => p.pin === pinNum);
          if (pDef) return `${raw} (${ic.id} Pin ${pinNum}: ${pDef.label})`;
        }
      }
    }
    return raw;
  }
  return nodeId;
}

const SevenSegSvg: React.FC<{ x: number; y: number; value: number | null; label: string }> = ({
  x,
  y,
  value,
  label,
}) => {
  const mask = value !== null ? SEVEN_SEG_TABLE[value & 0x0f] : 0;
  const on = '#22C55E';
  const off = '#1E293B';
  const seg = (bit: number) => ((mask & (1 << bit)) !== 0 ? on : off);

  return (
    <g transform={`translate(${x}, ${y})`}>
      <rect x={0} y={0} width={44} height={66} rx={4} fill="#0B111A" stroke="#334155" strokeWidth={1.5} />
      {/* a */}
      <polygon points="10,8 34,8 31,12 13,12" fill={seg(0)} />
      {/* b */}
      <polygon points="35,9 35,31 31,29 31,13" fill={seg(1)} />
      {/* c */}
      <polygon points="35,35 35,57 31,53 31,37" fill={seg(2)} />
      {/* d */}
      <polygon points="10,58 34,58 31,54 13,54" fill={seg(3)} />
      {/* e */}
      <polygon points="9,35 9,57 13,53 13,37" fill={seg(4)} />
      {/* f */}
      <polygon points="9,9 9,31 13,29 13,13" fill={seg(5)} />
      {/* g */}
      <polygon points="11,33 14,30 30,30 33,33 30,36 14,36" fill={seg(6)} />
      <text x={22} y={77} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#334155">
        {label}
      </text>
    </g>
  );
};

export const Kl31001LabView: React.FC<Kl31001LabViewProps> = ({
  lang,
  isRunning,
  onToggleRun,
}) => {
  const isAr = lang === 'ar';

  const [presetId, setPresetId] = useState<string>(KL_PRESETS[0].id);
  const [circuit, setCircuit] = useState<KlCircuitState>(() =>
    JSON.parse(JSON.stringify(KL_PRESETS[0].state))
  );
  const [tool, setTool] = useState<TrainerTool>('wire');
  const [wireColor, setWireColor] = useState<string>(WIRE_PALETTE[0].hex);
  const [pendingStartNode, setPendingStartNode] = useState<string | null>(null);
  const [icCategoryFilter, setIcCategoryFilter] = useState<KlIcCategory | 'all'>('all');
  const [selectedIcModel, setSelectedIcModel] = useState<KlIcModelId>('74LS00');
  const [selectedIcId, setSelectedIcId] = useState<string | null>(null);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);
  const [cursorSvgPt, setCursorSvgPt] = useState<Point2D | null>(null);
  const [hoverCol, setHoverCol] = useState<number | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [showTruthDrawer, setShowTruthDrawer] = useState<boolean>(false);
  const [truthRows, setTruthRows] = useState<CapturedTruthRow[]>([]);

  const [simTimeMs, setSimTimeMs] = useState<number>(0);
  const [manualClkHigh, setManualClkHigh] = useState<boolean>(false);
  const icMemRef = useRef<Record<string, KlIcRuntimeMem>>({});
  const probeMemLatchedRef = useRef<boolean>(false);
  const prevProbeHighRef = useRef<boolean | undefined>(undefined);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  // Measure trainer viewport so the full 1280x750 panel always fits with zero swiping
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const update = () => {
      setViewportSize({
        width: el.clientWidth,
        height: el.clientHeight,
      });
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => update());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  // Advance clock animation timer smoothly when running
  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSimTimeMs((t) => t + 45);
    }, 45);
    return () => window.clearInterval(id);
  }, [isRunning]);

  // Evaluate full KL-31001 trainer logic state
  const evalResult = useMemo(() => {
    const res = evaluateKl31001Step({
      circuit,
      simTimeMs,
      manualClkHigh,
      prevIcMemory: icMemRef.current,
      prevProbeMemLatched: probeMemLatchedRef.current,
      prevProbeHigh: prevProbeHighRef.current,
    });
    icMemRef.current = res.nextIcMemory;
    probeMemLatchedRef.current = res.nextProbeMemLatched;
    prevProbeHighRef.current = res.probe.hi;
    return res;
  }, [circuit, simTimeMs, manualClkHigh]);

  // Sync trainer speaker with Web Audio engine
  useEffect(() => {
    if (isRunning && evalResult.speakerFreqHz > 0) {
      circuitAudio.syncActiveBuzzers([
        { id: 'kl31001_speaker', freqHz: evalResult.speakerFreqHz, mode: 'pulsed' },
      ]);
    } else {
      circuitAudio.syncActiveBuzzers([]);
    }
    return () => {
      circuitAudio.syncActiveBuzzers([]);
    };
  }, [isRunning, evalResult.speakerFreqHz]);

  const prevKlShortRef = useRef(false);
  useEffect(() => {
    if (evalResult.shortCircuit && !prevKlShortRef.current) {
      circuitAudio.playShortCircuitWarning();
      circuitHaptics.vibrateShortCircuit();
    }
    prevKlShortRef.current = evalResult.shortCircuit;
  }, [evalResult.shortCircuit]);

  const loadPreset = useCallback((id: string) => {
    const found = KL_PRESETS.find((p) => p.id === id);
    if (!found) return;
    icMemRef.current = {};
    probeMemLatchedRef.current = false;
    prevProbeHighRef.current = undefined;
    setPresetId(found.id);
    setCircuit(JSON.parse(JSON.stringify(found.state)));
    setPendingStartNode(null);
    setSelectedIcId(null);
    setTruthRows([]);
    circuitAudio.playComponentSnap();
    circuitHaptics.vibrateComponentPlace();
  }, []);

  const toSvgPoint = useCallback((clientX: number, clientY: number): Point2D | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * PANEL_W,
      y: ((clientY - rect.top) / rect.height) * PANEL_H,
    };
  }, []);

  const handleNodeInteraction = useCallback(
    (nodeId: string) => {
      if (tool === 'wire') {
        if (!pendingStartNode) {
          setPendingStartNode(nodeId);
          circuitAudio.playWireClick();
          circuitHaptics.vibrateWireStart();
          return;
        }
        if (pendingStartNode === nodeId) {
          setPendingStartNode(null);
          return;
        }
        const newWire: KlWire = {
          id: `kw_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          from: pendingStartNode,
          to: nodeId,
          color: wireColor,
        };
        setCircuit((prev) => ({
          ...prev,
          wires: [...prev.wires, newWire],
        }));
        setPendingStartNode(null);
        circuitAudio.playWirePop();
        circuitHaptics.vibrateWireConnect();
      } else if (tool === 'probe') {
        setHoveredNode(nodeId);
        circuitAudio.playPushButtonClick(true);
        circuitHaptics.vibrateHoleSnap();
      }
    },
    [pendingStartNode, tool, wireColor]
  );

  const handleRemoveWire = useCallback(
    (wireId: string) => {
      setCircuit((prev) => ({
        ...prev,
        wires: prev.wires.filter((w) => w.id !== wireId),
      }));
      circuitAudio.playWireClick();
      circuitHaptics.vibrateComponentMove();
    },
    []
  );

  const handlePlaceIcAtCol = useCallback(
    (col: number) => {
      const cat = KL_IC_CATALOG[selectedIcModel];
      const half = cat.pins / 2;
      const clampedStart = Math.max(1, Math.min(KL_BB_COLS - half + 1, col));

      // Check collision with existing ICs
      const overlaps = circuit.ics.some((existing) => {
        const eHalf = KL_IC_CATALOG[existing.model].pins / 2;
        const eEnd = existing.startCol + eHalf - 1;
        const nEnd = clampedStart + half - 1;
        return !(nEnd < existing.startCol || clampedStart > eEnd);
      });
      if (overlaps) return;

      const usedNums = new Set(circuit.ics.map((i) => Number(i.id.replace(/\D/g, '')) || 0));
      let nextNum = 1;
      while (usedNums.has(nextNum)) nextNum++;

      const newIc = {
        id: `U${nextNum}`,
        model: selectedIcModel,
        startCol: clampedStart,
      };
      setCircuit((prev) => ({ ...prev, ics: [...prev.ics, newIc] }));
      setSelectedIcId(newIc.id);
      setTool('wire');
      circuitAudio.playComponentSnap();
      circuitHaptics.vibrateComponentPlace();
    },
    [circuit.ics, selectedIcModel]
  );

  const handleRemoveIc = useCallback((icId: string) => {
    setCircuit((prev) => ({
      ...prev,
      ics: prev.ics.filter((i) => i.id !== icId),
    }));
    setSelectedIcId(null);
    circuitAudio.playComponentSnap();
  }, []);

  const toggleSw = (bitIdx: number) => {
    setCircuit((prev) => {
      const next = [...prev.controls.sw] as [boolean, boolean, boolean, boolean];
      next[bitIdx] = !next[bitIdx];
      circuitAudio.playSwitchToggle(next[bitIdx]);
      circuitHaptics.vibrateSwitchToggle();
      return { ...prev, controls: { ...prev.controls, sw: next } };
    });
  };

  const toggleDip = (bank: 'dip1' | 'dip2', idx: number) => {
    setCircuit((prev) => {
      const cur = prev.controls[bank] ?? [];
      const arr = Array.from({ length: 8 }, (_, i) => Boolean(cur[i]));
      arr[idx] = !arr[idx];
      circuitAudio.playSwitchToggle(arr[idx]);
      circuitHaptics.vibrateSwitchToggle();
      return { ...prev, controls: { ...prev.controls, [bank]: arr } };
    });
  };

  const stepManualClock = () => {
    circuitAudio.playPushButtonClick(true);
    circuitHaptics.vibrateButtonPress(true);
    setManualClkHigh(true);
    setSimTimeMs((t) => t + 10);
    window.setTimeout(() => {
      setManualClkHigh(false);
      setSimTimeMs((t) => t + 10);
    }, 110);
  };

  const triggerPulser = (which: 'swaPressed' | 'swbPressed') => {
    circuitAudio.playPushButtonClick(true);
    circuitHaptics.vibrateButtonPress(true);
    setCircuit((prev) => ({
      ...prev,
      controls: { ...prev.controls, [which]: true },
    }));
    window.setTimeout(() => {
      setCircuit((prev) => ({
        ...prev,
        controls: { ...prev.controls, [which]: false },
      }));
    }, 180);
  };

  const stepClockRange = () => {
    const idx = CLOCK_RANGES.findIndex((r) => r.hz === circuit.controls.clockRangeHz);
    const next = CLOCK_RANGES[(idx + 1) % CLOCK_RANGES.length];
    circuitAudio.playSwitchToggle(true);
    circuitHaptics.vibrateSwitchToggle();
    setCircuit((prev) => ({
      ...prev,
      controls: { ...prev.controls, clockRangeHz: next.hz },
    }));
  };

  const stepClockFine = () => {
    const cur = circuit.controls.clockFreqMul;
    const next = cur >= 0.99 ? 0.1 : Number((cur + 0.15).toFixed(2));
    circuitAudio.playSwitchToggle(true);
    setCircuit((prev) => ({
      ...prev,
      controls: { ...prev.controls, clockFreqMul: Math.min(1, next) },
    }));
  };

  const stepAdjustPower = () => {
    const idx = ADJUST_STEPS.findIndex((v) => Math.abs(v - circuit.controls.adjustVoltage) < 0.25);
    const nextV = ADJUST_STEPS[(idx + 1) % ADJUST_STEPS.length];
    circuitAudio.playSwitchToggle(true);
    circuitHaptics.vibrateSwitchToggle();
    setCircuit((prev) => ({
      ...prev,
      controls: { ...prev.controls, adjustVoltage: nextV },
    }));
  };

  const cycleThumbwheel = (field: 'thumbTens' | 'thumbOnes', delta: number) => {
    circuitAudio.playSwitchToggle(delta > 0);
    circuitHaptics.vibrateSwitchToggle();
    setCircuit((prev) => ({
      ...prev,
      controls: {
        ...prev.controls,
        [field]: (prev.controls[field] + delta + 10) % 10,
      },
    }));
  };

  const captureCurrentTruthRow = () => {
    const swStr = [3, 2, 1, 0].map((i) => (circuit.controls.sw[i] ? '1' : '0')).join('');
    const ledStr = [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (evalResult.ledStates[i] ? '1' : '0')).join('');
    const digStr = [3, 2, 1, 0]
      .map((d) => (evalResult.digits[d] !== null ? evalResult.digits[d]!.toString(16).toUpperCase() : '-'))
      .join('');
    setTruthRows((prev) => [
      { id: `tr_${Date.now()}`, inputs: swStr, leds: ledStr, digits: digStr },
      ...prev.slice(0, 15),
    ]);
    circuitAudio.playPushButtonClick(true);
  };

  const autoScanTruthTable = () => {
    const rows: CapturedTruthRow[] = [];
    for (let mask = 0; mask < 8; mask++) {
      const b2 = (mask & 4) !== 0;
      const b1 = (mask & 2) !== 0;
      const b0 = (mask & 1) !== 0;
      const testState: KlCircuitState = {
        ...circuit,
        controls: {
          ...circuit.controls,
          sw: [b0, b1, b2, circuit.controls.sw[3]],
        },
      };
      const res = evaluateKl31001Step({
        circuit: testState,
        simTimeMs,
        manualClkHigh: false,
        prevIcMemory: icMemRef.current,
        prevProbeMemLatched: false,
      });
      rows.push({
        id: `auto_${mask}`,
        inputs: `${circuit.controls.sw[3] ? 1 : 0}${b2 ? 1 : 0}${b1 ? 1 : 0}${b0 ? 1 : 0}`,
        leds: [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (res.ledStates[i] ? '1' : '0')).join(''),
        digits: [3, 2, 1, 0]
          .map((d) => (res.digits[d] !== null ? res.digits[d]!.toString(16).toUpperCase() : '-'))
          .join(''),
      });
    }
    setTruthRows(rows);
    setShowTruthDrawer(true);
    circuitAudio.playPushButtonClick(true);
  };

  // Compute arched curved jumper path between two coordinates
  const makeJumperPath = (a: Point2D, b: Point2D, seedIndex: number) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    const arch = Math.min(110, Math.max(24, dist * 0.28)) + (seedIndex % 3) * 6;
    const midX = (a.x + b.x) * 0.5;
    const midY = (a.y + b.y) * 0.5 - arch;
    const c1x = a.x + dx * 0.25;
    const c1y = Math.min(a.y, midY) - arch * 0.15;
    const c2x = b.x - dx * 0.25;
    const c2y = Math.min(b.y, midY) - arch * 0.15;
    return `M ${a.x} ${a.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${b.x} ${b.y}`;
  };

  const activePreset = KL_PRESETS.find((p) => p.id === presetId) ?? KL_PRESETS[0];
  const hoveredVoltage = hoveredNode ? (evalResult.nodeVoltage[hoveredNode] ?? null) : null;
  const hoveredLogic = (hoveredNode ? evalResult.nodeLogic[hoveredNode] : null) ?? 'FLOAT';
  const rangeAngle = CLOCK_RANGES.find((r) => r.hz === circuit.controls.clockRangeHz)?.angleDeg ?? -120;
  const fineAngle = -130 + circuit.controls.clockFreqMul * 260;
  const adjAngle = -125 + ((circuit.controls.adjustVoltage - 1.5) / 13.5) * 250;

  const hasViewport = viewportSize.width > 0 && viewportSize.height > 0;
  const isSmallViewport = viewportSize.width > 0 && viewportSize.width < 640;
  const viewportPad = isSmallViewport ? 10 : 20;
  const availW = Math.max(200, viewportSize.width - viewportPad);
  const availH = Math.max(140, viewportSize.height - viewportPad);
  const fitScale = hasViewport
    ? Math.max(0.15, Math.min(availW / PANEL_W, availH / PANEL_H))
    : 1;
  const isFitMode = zoom <= 1.01;
  const renderedW = Math.floor(PANEL_W * fitScale * zoom);
  const renderedH = Math.floor(PANEL_H * fitScale * zoom);

  // Socket SVG helper
  const renderSocket = (
    nodeId: string,
    opts?: { r?: number; activeColor?: string; title?: string }
  ) => {
    const pt = NODE_COORDS[nodeId];
    if (!pt) return null;
    const isStart = pendingStartNode === nodeId;
    const isHov = hoveredNode === nodeId;
    const logic = evalResult.nodeLogic[nodeId];
    const r = opts?.r ?? 7;

    let coreFill = '#1E293B';
    if (logic === 'HIGH') coreFill = '#16A34A';
    else if (logic === 'CONFLICT') coreFill = '#DC2626';

    return (
      <g
        key={nodeId}
        transform={`translate(${pt.x}, ${pt.y})`}
        onClick={(e) => {
          e.stopPropagation();
          handleNodeInteraction(nodeId);
        }}
        onMouseEnter={() => setHoveredNode(nodeId)}
        onMouseLeave={() => setHoveredNode((prev) => (prev === nodeId ? null : prev))}
        className="cursor-pointer"
      >
        {/* Generous touch target */}
        <circle r={r + 5} fill="transparent" />
        {(isStart || isHov) && (
          <circle
            r={r + 3.5}
            fill="none"
            stroke={isStart ? '#0284C7' : '#F59E0B'}
            strokeWidth={2}
          />
        )}
        <circle r={r} fill="#CBD5E1" stroke="#0F172A" strokeWidth={1.3} />
        <circle r={r * 0.56} fill={opts?.activeColor ?? coreFill} stroke="#0F172A" strokeWidth={0.8} />
        {opts?.title && <title>{opts.title}</title>}
      </g>
    );
  };

  return (
    <div className="w-full h-full bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-hidden select-none">
      {/* Compact Single-Line Top Trainer Toolbar */}
      <div className="shrink-0 studio-surface border-b border-[var(--border-subtle)] px-2 py-1 flex flex-nowrap items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <Cpu className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <span className="font-display text-xs font-bold whitespace-nowrap hidden sm:inline">
              {isAr ? 'جهاز KL-31001' : 'KL-31001 Lab'}
            </span>
          </div>

          <select
            aria-label={isAr ? 'اختر تجربة المعمل' : 'Select Lab Experiment'}
            value={presetId}
            onChange={(e) => loadPreset(e.target.value)}
            className="studio-inset border border-[var(--border-subtle)] rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-[var(--accent-primary)] max-w-[180px] sm:max-w-[260px]"
          >
            {KL_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {isAr ? p.nameAr : p.name}
              </option>
            ))}
          </select>
        </div>

        {/* Interactive Mode Switcher */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center studio-inset border border-[var(--border-subtle)] rounded-lg p-0.5 shrink-0">
            {(
              [
                ['wire', isAr ? 'سلك' : 'Wire', Cable],
                ['probe', isAr ? 'مسبار' : 'Probe', Activity],
                ['place_ic', isAr ? 'إضافة IC' : 'Add IC', Plus],
                ['erase_wire', isAr ? 'حذف سلك' : 'Cut Wire', Eraser],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTool(id);
                  setPendingStartNode(null);
                }}
                className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                  tool === id
                    ? 'studio-accent-btn font-semibold'
                    : 'opacity-75 hover:opacity-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {tool === 'wire' && (
            <div className="flex items-center gap-1 studio-inset border border-[var(--border-subtle)] rounded-lg px-1.5 py-1">
              {WIRE_PALETTE.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  title={isAr ? c.nameAr : c.name}
                  onClick={() => setWireColor(c.hex)}
                  className={`w-4 h-4 rounded-full border transition-transform ${
                    wireColor === c.hex ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/40 scale-125' : 'border-[var(--border-subtle)]'
                  }`}
                  style={{ backgroundColor: c.hex }}
                />
              ))}
            </div>
          )}

          {tool === 'place_ic' && (
            <div className="flex items-center gap-1 shrink-0">
              <select
                aria-label={isAr ? 'تصنيف الشرائح' : 'IC Category'}
                value={icCategoryFilter}
                onChange={(e) => {
                  const nextCat = e.target.value as KlIcCategory | 'all';
                  setIcCategoryFilter(nextCat);
                  if (nextCat !== 'all' && KL_IC_CATALOG[selectedIcModel].category !== nextCat) {
                    const firstMatch = Object.values(KL_IC_CATALOG).find((c) => c.category === nextCat);
                    if (firstMatch) setSelectedIcModel(firstMatch.id);
                  }
                }}
                className="studio-inset border border-[var(--border-subtle)] rounded-lg px-1.5 py-1 text-xs max-w-[130px]"
              >
                {KL_IC_CATEGORY_LABELS.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {isAr ? cat.nameAr : cat.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="IC Model"
                value={selectedIcModel}
                onChange={(e) => setSelectedIcModel(e.target.value as KlIcModelId)}
                className="studio-inset border border-[var(--accent-primary)] rounded-lg px-2 py-1 text-xs max-w-[185px]"
              >
                {icCategoryFilter === 'all'
                  ? KL_IC_CATEGORY_LABELS.filter((c) => c.id !== 'all').map((cat) => (
                      <optgroup key={cat.id} label={isAr ? cat.nameAr : cat.name}>
                        {Object.values(KL_IC_CATALOG)
                          .filter((ic) => ic.category === cat.id)
                          .map((ic) => (
                            <option key={ic.id} value={ic.id}>
                              {ic.id} ({ic.pins}P) · {isAr ? ic.nameAr : ic.name}
                            </option>
                          ))}
                      </optgroup>
                    ))
                  : Object.values(KL_IC_CATALOG)
                      .filter((ic) => ic.category === icCategoryFilter)
                      .map((ic) => (
                        <option key={ic.id} value={ic.id}>
                          {ic.id} ({ic.pins}P) · {isAr ? ic.nameAr : ic.name}
                        </option>
                      ))}
              </select>
            </div>
          )}
        </div>

        {/* Simulation, Zoom & Truth Table Actions */}
        <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleRun}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap ${
              isRunning
                ? 'studio-accent-btn'
                : 'studio-elevated border border-[var(--border-subtle)]'
            }`}
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isRunning ? (isAr ? 'يعمل' : 'Run') : isAr ? 'متوقف' : 'Paused'}</span>
          </button>

          <button
            type="button"
            onClick={stepManualClock}
            className="px-2.5 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-amber-500 text-amber-500 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <StepForward className="w-3.5 h-3.5" />
            <span>STEP</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (circuit.wires.length > 0) {
                setCircuit((p) => ({ ...p, wires: p.wires.slice(0, -1) }));
                circuitAudio.playWireClick();
              }
            }}
            title={isAr ? 'تراجع عن آخر سلك' : 'Undo last wire'}
            className="px-2 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] opacity-80 hover:opacity-100 text-xs flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowTruthDrawer((v) => !v)}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 border whitespace-nowrap ${
              showTruthDrawer
                ? 'studio-accent-btn border-transparent'
                : 'studio-elevated border-[var(--border-subtle)] opacity-85 hover:opacity-100'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>{isAr ? 'جدول الحقيقة' : 'Truth Table'}</span>
          </button>

          <div className="flex items-center studio-inset border border-[var(--border-subtle)] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              disabled={isFitMode}
              className="p-1 opacity-75 hover:opacity-100 disabled:opacity-35 disabled:cursor-default"
              title={isAr ? 'تصغير' : 'Zoom Out'}
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="px-1.5 text-[11px] font-mono-tech opacity-85 hover:opacity-100 whitespace-nowrap"
              title={isAr ? 'ملاءمة الشاشة بالكامل' : 'Fit Full Panel'}
            >
              {isFitMode ? (isAr ? 'كامل' : 'Fit') : `${Math.round(zoom * 100)}%`}
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 2.5}
              className="p-1 opacity-75 hover:opacity-100 disabled:opacity-35 disabled:cursor-default"
              title={isAr ? 'تكبير' : 'Zoom In'}
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Single-Line Live Telemetry / Node Inspector Strip */}
      <div className="shrink-0 studio-inset border-b border-[var(--border-subtle)] px-2.5 py-1 flex flex-nowrap items-center justify-between gap-3 text-[11px] overflow-x-auto no-scrollbar">
        <div className="flex flex-nowrap items-center gap-2 shrink-0 whitespace-nowrap">
          {tool === 'place_ic' ? (
            <span className="font-semibold text-cyan-600 dark:text-cyan-400">
              {isAr
                ? `وضع التركيب: ${selectedIcModel} (${KL_IC_CATALOG[selectedIcModel].pins} أطراف) — اضغط على أعمدة البوردة لتركيبه`
                : `Place IC: ${selectedIcModel} (${KL_IC_CATALOG[selectedIcModel].pins}-Pin DIP) — Click breadboard columns to insert`}
            </span>
          ) : (
            <span className="font-semibold text-[var(--accent-primary)]">
              {isAr ? activePreset.subtitleAr : activePreset.subtitle}
            </span>
          )}
          {evalResult.shortCircuit && (
            <span className="font-semibold text-rose-500 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5" />
              {isAr ? 'تنبيه: تصادم منطقي HIGH/LOW!' : 'Bus conflict HIGH vs LOW detected!'}
            </span>
          )}
        </div>

        <div className="flex flex-nowrap items-center gap-3 font-mono-tech tabular-nums shrink-0 whitespace-nowrap">
          {pendingStartNode && (
            <span className="text-[var(--accent-primary)]">
              {isAr ? 'بداية السلك:' : 'Wire start:'} {formatNodeName(pendingStartNode, circuit.ics)} →{' '}
              {isAr ? 'اختر النهاية' : 'select target'}
            </span>
          )}
          {hoveredNode ? (
            <span>
              {formatNodeName(hoveredNode, circuit.ics)} ·{' '}
              <span
                className={
                  hoveredLogic === 'HIGH'
                    ? 'text-emerald-500 font-bold'
                    : hoveredLogic === 'LOW'
                    ? 'text-sky-500 font-bold'
                    : hoveredLogic === 'CONFLICT'
                    ? 'text-rose-500 font-bold'
                    : 'opacity-65'
                }
              >
                {hoveredLogic}
                {typeof hoveredVoltage === 'number' && Number.isFinite(hoveredVoltage)
                  ? ` (${hoveredVoltage.toFixed(2)}V)`
                  : ''}
              </span>
            </span>
          ) : (
            <span className="opacity-70">
              {isAr
                ? `الشرائح: ${circuit.ics.length} · الأسلاك: ${circuit.wires.length}`
                : `ICs: ${circuit.ics.length} · Wires: ${circuit.wires.length}`}
            </span>
          )}

          {selectedIcId && (
            <button
              type="button"
              onClick={() => handleRemoveIc(selectedIcId)}
              className="text-rose-500 hover:underline flex items-center gap-1 font-sans font-semibold"
            >
              <Trash2 className="w-3 h-3" />
              <span>
                {isAr ? `إزالة ${selectedIcId}` : `Remove ${selectedIcId}`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Authentic Silkscreened K&H KL-31001 Trainer + Optional Truth Table Drawer */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        <div
          ref={viewportRef}
          className={`flex-1 min-h-0 min-w-0 p-1 sm:p-2 bg-[var(--bg-canvas)] flex ${
            isFitMode ? 'overflow-hidden items-center justify-center' : 'overflow-auto'
          }`}
        >
          <div
            dir="ltr"
            style={
              hasViewport
                ? {
                    width: `${renderedW}px`,
                    height: `${renderedH}px`,
                  }
                : {
                    width: '100%',
                    maxHeight: '100%',
                    aspectRatio: `${PANEL_W} / ${PANEL_H}`,
                  }
            }
            className="m-auto shrink-0 box-border rounded-xl sm:rounded-2xl shadow-2xl border border-[var(--border-subtle)] studio-surface p-1 sm:p-1.5 flex items-center justify-center"
          >
            <svg
              ref={svgRef}
              viewBox={`0 0 ${PANEL_W} ${PANEL_H}`}
              preserveAspectRatio="xMidYMid meet"
              className={`w-full h-full block touch-manipulation ${
                tool === 'probe' ? 'cursor-crosshair' : 'cursor-default'
              }`}
              onMouseMove={(e) => {
                if (pendingStartNode || tool === 'place_ic') {
                  const pt = toSvgPoint(e.clientX, e.clientY);
                  setCursorSvgPt(pt);
                  if (tool === 'place_ic' && pt && pt.y >= 230 && pt.y <= 465) {
                    const col = Math.round((pt.x - BB_COL1_X) / BB_DX) + 1;
                    if (col >= 1 && col <= KL_BB_COLS) setHoverCol(col);
                    else setHoverCol(null);
                  } else {
                    setHoverCol(null);
                  }
                }
              }}
              onClick={() => {
                if (tool === 'place_ic' && hoverCol !== null) {
                  handlePlaceIcAtCol(hoverCol);
                } else {
                  setSelectedIcId(null);
                }
              }}
            >
              <defs>
                <filter id="klWireShadow" x="-15%" y="-15%" width="130%" height="140%">
                  <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor="#0F172A" floodOpacity="0.35" />
                </filter>
                <filter id="klLedGlow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="3.2" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Outer Hardware Silkscreen Plate */}
              <rect
                x={8}
                y={8}
                width={PANEL_W - 16}
                height={PANEL_H - 16}
                rx={16}
                fill="#F8F6EE"
                stroke="#111827"
                strokeWidth={3.5}
              />

              {/* ================= LEFT COLUMN ================= */}
              {/* Brand Title */}
              <g>
                <rect x={22} y={22} width={52} height={22} rx={3} fill="none" stroke="#111827" strokeWidth={1.6} />
                <text x={48} y={37} textAnchor="middle" fontSize={12} fontWeight={800} fontStyle="italic" fill="#111827">
                  K&amp;H
                </text>
                <text x={86} y={39} fontSize={21} fontWeight={900} fontStyle="italic" fill="#111827">
                  KL-31001
                </text>
                <text x={24} y={62} fontSize={13.5} fontWeight={800} fontStyle="italic" letterSpacing={0.5} fill="#111827">
                  DIGITAL LOGIC LAB
                </text>
              </g>

              {/* (3) LIN SIGNAL */}
              <g>
                <rect x={22} y={76} width={238} height={100} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={22} y1={98} x2={260} y2={98} stroke="#111827" strokeWidth={1.3} />
                <text x={44} y={91} fontSize={11.5} fontWeight={800} fontStyle="italic" fill="#111827">
                  (3) LIN SIGNAL
                </text>
                {/* FUSE */}
                <circle cx={68} cy={132} r={24} fill="#F1F5F9" stroke="#111827" strokeWidth={1.6} />
                <text x={68} y={136} textAnchor="middle" fontSize={11} fontWeight={700} fill="#111827">
                  FUSE
                </text>
                <text x={42} y={168} fontSize={8.5} fontWeight={600} fill="#334155">
                  Max 50mA · AC Line Output
                </text>
                {/* OUTPUT 6Vr.m.s. */}
                <text x={203} y={110} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  OUTPUT
                </text>
                <text x={203} y={119} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#334155">
                  6Vr.m.s.
                </text>
                <path d="M 178 118 V 113 H 228 V 118" fill="none" stroke="#111827" strokeWidth={1} />
                {renderSocket('SK:LIN_A', { title: 'LIN AC 6Vrms' })}
                {renderSocket('SK:LIN_B', { title: 'LIN AC GND' })}
              </g>

              {/* (5) STANDARD FREQUENCY */}
              <g>
                <rect x={22} y={184} width={238} height={130} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={22} y1={204} x2={260} y2={204} stroke="#111827" strokeWidth={1.3} />
                <text x={141} y={198} textAnchor="middle" fontSize={11} fontWeight={800} fill="#111827">
                  STANDARD FREQUENCY (5)
                </text>
                <text x={56} y={215} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#111827">
                  TTL
                </text>
                <text x={224} y={215} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#111827">
                  CMOS
                </text>
                {[
                  ['1Hz', 224, 'SK:STD_1HZ_TTL', 'SK:STD_1HZ_CMOS'],
                  ['1MHz', 248, 'SK:STD_1MHZ_TTL', 'SK:STD_1MHZ_CMOS'],
                  ['50Hz/60Hz', 272, 'SK:STD_50HZ_TTL', 'SK:STD_50HZ_CMOS'],
                  ['GND', 296, 'SK:STD_GND', 'SK:STD_GND_2'],
                ].map(([label, cy, skLeft, skRight]) => (
                  <g key={String(label)}>
                    <line x1={65} y1={Number(cy)} x2={106} y2={Number(cy)} stroke="#111827" strokeWidth={1} />
                    <text x={140} y={Number(cy) + 3.5} textAnchor="middle" fontSize={10} fontWeight={700} fill="#111827">
                      {label}
                    </text>
                    {skRight && (
                      <line x1={174} y1={Number(cy)} x2={215} y2={Number(cy)} stroke="#111827" strokeWidth={1} />
                    )}
                    {renderSocket(String(skLeft), { title: `${label} TTL` })}
                    {skRight && renderSocket(String(skRight), { title: `${label} CMOS` })}
                  </g>
                ))}
              </g>

              {/* (4) CLOCK GENERATOR */}
              <g>
                <rect x={22} y={322} width={238} height={228} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={22} y1={342} x2={260} y2={342} stroke="#111827" strokeWidth={1.3} />
                <text x={141} y={336} textAnchor="middle" fontSize={11} fontWeight={800} fill="#111827">
                  CLOCK GENERATOR (4)
                </text>
                <text x={56} y={352} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  TTL
                </text>
                <text x={224} y={352} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  CMOS
                </text>
                <line x1={65} y1={362} x2={112} y2={362} stroke="#111827" strokeWidth={1} />
                <text x={141} y={365} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                  OUTPUT
                </text>
                <line x1={170} y1={362} x2={215} y2={362} stroke="#111827" strokeWidth={1} />
                {renderSocket('SK:CLK_TTL', {
                  activeColor: evalResult.nodeLogic['SK:CLK_TTL'] === 'HIGH' ? '#16A34A' : '#1E293B',
                  title: 'Clock Generator TTL Output',
                })}
                {renderSocket('SK:CLK_CMOS', {
                  activeColor: evalResult.nodeLogic['SK:CLK_CMOS'] === 'HIGH' ? '#EA580C' : '#1E293B',
                  title: 'Clock Generator CMOS Output',
                })}

                <line x1={65} y1={390} x2={116} y2={390} stroke="#111827" strokeWidth={1} />
                <text x={141} y={393} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#111827">
                  GND
                </text>
                <line x1={166} y1={390} x2={215} y2={390} stroke="#111827" strokeWidth={1} />
                {renderSocket('SK:CLK_GND', { title: 'Clock GND (TTL)' })}
                {renderSocket('SK:CLK_GND_2', { title: 'Clock GND (CMOS)' })}

                {/* RANGE Rotary Knob */}
                <text x={141} y={408} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                  RANGE (Hz)
                </text>
                {CLOCK_RANGES.map((r) => {
                  const rad = ((r.angleDeg - 90) * Math.PI) / 180;
                  const tx = 141 + Math.cos(rad) * 33;
                  const ty = 438 + Math.sin(rad) * 28 + 3;
                  const active = circuit.controls.clockRangeHz === r.hz;
                  return (
                    <text
                      key={r.hz}
                      x={tx}
                      y={ty}
                      textAnchor="middle"
                      fontSize={8.5}
                      fontWeight={active ? 900 : 600}
                      fill={active ? '#0284C7' : '#334155'}
                    >
                      {r.label}
                    </text>
                  );
                })}
                <g
                  transform={`translate(141, 438)`}
                  onClick={(e) => {
                    e.stopPropagation();
                    stepClockRange();
                  }}
                  className="cursor-pointer"
                >
                  <circle r={21} fill="#E2E8F0" stroke="#111827" strokeWidth={1.8} />
                  <g transform={`rotate(${rangeAngle})`}>
                    <line x1={0} y1={0} x2={0} y2={-17} stroke="#0F172A" strokeWidth={2.5} strokeLinecap="round" />
                  </g>
                  <title>{isAr ? 'اضغط لتغيير نطاق التردد' : 'Click to cycle Clock Range'}</title>
                </g>

                {/* FREQUENCY Fine Rotary Knob */}
                <text x={141} y={479} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                  FREQUENCY (x{(circuit.controls.clockFreqMul ?? 1).toFixed(1)})
                </text>
                <g
                  transform="translate(141, 511)"
                  onClick={(e) => {
                    e.stopPropagation();
                    stepClockFine();
                  }}
                  className="cursor-pointer"
                >
                  <circle r={21} fill="#E2E8F0" stroke="#111827" strokeWidth={1.8} />
                  <g transform={`rotate(${fineAngle})`}>
                    <line x1={0} y1={0} x2={0} y2={-17} stroke="#0F172A" strokeWidth={2.5} strokeLinecap="round" />
                  </g>
                  <title>{isAr ? 'اضغط لضبط التردد الدقيق' : 'Click to adjust Clock Frequency'}</title>
                </g>
                <text x={108} y={538} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#334155">
                  x0.1
                </text>
                <text x={174} y={538} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#334155">
                  x1
                </text>

                {/* STEP ↑ Button */}
                <g
                  transform="translate(34, 488)"
                  onClick={(e) => {
                    e.stopPropagation();
                    stepManualClock();
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={0}
                    y={0}
                    width={52}
                    height={26}
                    rx={4}
                    fill={manualClkHigh ? '#0284C7' : '#111827'}
                    stroke="#0F172A"
                    strokeWidth={1.5}
                  />
                  <text x={26} y={17} textAnchor="middle" fontSize={10} fontWeight={800} fill="#FACC15">
                    STEP ↑
                  </text>
                  <title>{isAr ? 'نبضة ساعة يدوية مفردة' : 'Single Manual Clock Pulse'}</title>
                </g>
              </g>

              {/* ================= CENTER TOP: (11) LOGIC INDICATORS ================= */}
              <g>
                <rect x={270} y={22} width={724} height={112} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={270} y1={42} x2={994} y2={42} stroke="#111827" strokeWidth={1.3} />
                <text x={632} y={36} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#111827">
                  LOGIC INDICATORS (11)
                </text>

                {Array.from({ length: 16 }, (_, i) => {
                  const bit = 15 - i;
                  const x = 304 + i * 44;
                  const lit = evalResult.ledStates[bit];
                  const skId = `SK:L${bit}`;
                  const conflict = evalResult.nodeLogic[skId] === 'CONFLICT';
                  const connected = evalResult.nodeLogic[skId] !== 'FLOAT';
                  return (
                    <g key={`ind_${bit}`}>
                      {/* LED bezel + glowing bulb */}
                      <circle
                        cx={x}
                        cy={66}
                        r={11}
                        fill="#0F172A"
                        stroke="#334155"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={x}
                        cy={66}
                        r={8}
                        fill={
                          conflict
                            ? '#EF4444'
                            : lit
                            ? '#22C55E'
                            : connected
                            ? '#1E293B'
                            : '#334155'
                        }
                        filter={lit || conflict ? 'url(#klLedGlow)' : undefined}
                      />
                      {lit && <circle cx={x - 2.5} cy={63.5} r={2.5} fill="#DCFCE7" opacity={0.85} />}
                      <text x={x} y={91} textAnchor="middle" fontSize={10} fontWeight={800} fill="#111827">
                        L{bit}
                      </text>
                      {renderSocket(skId, { title: `Logic Indicator L${bit}` })}
                    </g>
                  );
                })}
              </g>

              {/* ================= CENTER: (14) BREADBOARD 840 points × 2 ================= */}
              <g>
                <rect x={270} y={142} width={724} height={410} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />

                {/* Corner Screw Standoffs (15) */}
                {[
                  [288, 166],
                  [976, 166],
                  [288, 526],
                  [976, 526],
                ].map(([sx, sy], idx) => (
                  <g key={`scr_${idx}`} transform={`translate(${sx}, ${sy})`}>
                    <circle r={11} fill="#F1F5F9" stroke="#111827" strokeWidth={1.3} />
                    <line x1={-5} y1={0} x2={5} y2={0} stroke="#111827" strokeWidth={1.6} />
                    <line x1={0} y1={-5} x2={0} y2={5} stroke="#111827" strokeWidth={1.6} />
                  </g>
                ))}
                <text x={288} y={149} textAnchor="middle" fontSize={9.5} fontWeight={700} fontStyle="italic" fill="#111827">
                  (15)
                </text>

                {/* Inner Molded Breadboard Body */}
                <rect x={306} y={156} width={652} height={382} rx={8} fill="#F8FAFC" stroke="#94A3B8" strokeWidth={1.5} />
                <text x={320} y={171} fontSize={10} fontWeight={800} fontStyle="italic" fill="#111827">
                  (14) BREADBOARD 840 points × 2
                </text>

                {/* Top & Bottom Rail Color Stripes */}
                <line x1={336} y1={177} x2={938} y2={177} stroke="#EF4444" strokeWidth={2.2} />
                <line x1={336} y1={213} x2={938} y2={213} stroke="#2563EB" strokeWidth={2.2} />
                <line x1={336} y1={481} x2={938} y2={481} stroke="#EF4444" strokeWidth={2.2} />
                <line x1={336} y1={517} x2={938} y2={517} stroke="#2563EB" strokeWidth={2.2} />

                <text x={318} y={190} fontSize={11} fontWeight={900} fill="#DC2626">+</text>
                <text x={319} y={208} fontSize={12} fontWeight={900} fill="#2563EB">-</text>
                <text x={318} y={494} fontSize={11} fontWeight={900} fill="#DC2626">+</text>
                <text x={319} y={512} fontSize={12} fontWeight={900} fill="#2563EB">-</text>

                {/* Power Rail Holes */}
                {Array.from({ length: KL_RAIL_HOLES }, (_, i) => i + 1).map((idx) => {
                  const x = getRailHoleX(idx);
                  return (
                    <g key={`rails_${idx}`}>
                      {[
                        [`BB:TP+${idx}`, BB_TP_PLUS_Y, '#DC2626'],
                        [`BB:TP-${idx}`, BB_TP_MINUS_Y, '#2563EB'],
                        [`BB:BP+${idx}`, BB_BP_PLUS_Y, '#DC2626'],
                        [`BB:BP-${idx}`, BB_BP_MINUS_Y, '#2563EB'],
                      ].map(([id, cy, ring]) => {
                        const nodeId = String(id);
                        const active = pendingStartNode === nodeId || hoveredNode === nodeId;
                        const logic = evalResult.nodeLogic[nodeId];
                        return (
                          <g
                            key={nodeId}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleNodeInteraction(nodeId);
                            }}
                            onMouseEnter={() => setHoveredNode(nodeId)}
                            onMouseLeave={() => setHoveredNode((p) => (p === nodeId ? null : p))}
                            className="cursor-pointer"
                          >
                            <rect
                              x={x - 6.5}
                              y={Number(cy) - 6.5}
                              width={13}
                              height={13}
                              fill="transparent"
                            />
                            {active && (
                              <circle
                                cx={x}
                                cy={Number(cy)}
                                r={6.5}
                                fill="none"
                                stroke="#0284C7"
                                strokeWidth={1.8}
                              />
                            )}
                            <rect
                              x={x - 3.3}
                              y={Number(cy) - 3.3}
                              width={6.6}
                              height={6.6}
                              rx={1}
                              fill={
                                logic === 'HIGH'
                                  ? '#16A34A'
                                  : logic === 'CONFLICT'
                                  ? '#DC2626'
                                  : '#0F172A'
                              }
                              stroke={String(ring)}
                              strokeWidth={0.9}
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}

                {/* Row Labels A-E & F-J */}
                {['A', 'B', 'C', 'D', 'E'].map((r, idx) => (
                  <g key={`rl_t_${r}`}>
                    <text x={317} y={BB_TOP_ROWS_Y[idx] + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#475569">
                      {r}
                    </text>
                    <text x={953} y={BB_TOP_ROWS_Y[idx] + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#475569">
                      {r}
                    </text>
                  </g>
                ))}
                {['F', 'G', 'H', 'I', 'J'].map((r, idx) => (
                  <g key={`rl_b_${r}`}>
                    <text x={317} y={BB_BOT_ROWS_Y[idx] + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#475569">
                      {r}
                    </text>
                    <text x={953} y={BB_BOT_ROWS_Y[idx] + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#475569">
                      {r}
                    </text>
                  </g>
                ))}

                {/* Column Numbers */}
                {[1, 5, 10, 15, 20, 25, 30, 35].map((c) => {
                  const x = BB_COL1_X + (c - 1) * BB_DX;
                  return (
                    <g key={`colnum_${c}`}>
                      <text x={x} y={228} textAnchor="middle" fontSize={9} fontWeight={700} fill="#475569">
                        {c}
                      </text>
                      <text x={x} y={469} textAnchor="middle" fontSize={9} fontWeight={700} fill="#475569">
                        {c}
                      </text>
                    </g>
                  );
                })}

                {/* Center DIP Trench */}
                <rect x={326} y={334} width={624} height={26} rx={3} fill="#E2E8F0" stroke="#CBD5E1" strokeWidth={1} />

                {/* Terminal Holes A..J x 1..36 */}
                {Array.from({ length: KL_BB_COLS }, (_, cIdx) => {
                  const col = cIdx + 1;
                  const x = BB_COL1_X + cIdx * BB_DX;
                  const rows = [
                    ...['A', 'B', 'C', 'D', 'E'].map((r, idx) => [r, BB_TOP_ROWS_Y[idx]] as const),
                    ...['F', 'G', 'H', 'I', 'J'].map((r, idx) => [r, BB_BOT_ROWS_Y[idx]] as const),
                  ];
                  return rows.map(([row, cy]) => {
                    const nodeId = `BB:${row}${col}`;
                    const active = pendingStartNode === nodeId || hoveredNode === nodeId;
                    const logic = evalResult.nodeLogic[nodeId];
                    return (
                      <g
                        key={nodeId}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (tool === 'place_ic') handlePlaceIcAtCol(col);
                          else handleNodeInteraction(nodeId);
                        }}
                        onMouseEnter={() => setHoveredNode(nodeId)}
                        onMouseLeave={() => setHoveredNode((p) => (p === nodeId ? null : p))}
                        className="cursor-pointer"
                      >
                        <rect x={x - 7} y={cy - 7} width={14} height={14} fill="transparent" />
                        {active && (
                          <circle cx={x} cy={cy} r={6.5} fill="none" stroke="#0284C7" strokeWidth={1.8} />
                        )}
                        <rect
                          x={x - 3.1}
                          y={cy - 3.1}
                          width={6.2}
                          height={6.2}
                          rx={1}
                          fill={
                            logic === 'HIGH'
                              ? '#16A34A'
                              : logic === 'CONFLICT'
                              ? '#DC2626'
                              : logic === 'LOW'
                              ? '#0284C7'
                              : '#0F172A'
                          }
                        />
                      </g>
                    );
                  });
                })}

                {/* Placed DIP ICs */}
                {circuit.ics.map((ic) => {
                  const cat = KL_IC_CATALOG[ic.model];
                  const half = cat.pins / 2;
                  const xStart = BB_COL1_X + (ic.startCol - 1) * BB_DX;
                  const xEnd = xStart + (half - 1) * BB_DX;
                  const bodyX = xStart - 7;
                  const bodyW = xEnd - xStart + 14;
                  const bodyCx = bodyX + bodyW * 0.5;
                  const isSel = selectedIcId === ic.id;
                  const pInfo = evalResult.icPowered[ic.id];
                  const powered = Boolean(pInfo?.vccOk && pInfo?.gndOk);
                  const isPassive =
                    ic.model === '7SEG-DIP' ||
                    ic.model === '10SEG-BAR' ||
                    ic.model === 'PC817' ||
                    ic.model === 'DB107';
                  const dipVis = evalResult.dipDisplayState[ic.id];
                  const is4Pin = half <= 2;
                  const is8Pin = half <= 4;
                  const titleSize = is4Pin ? 6.2 : is8Pin ? 8.2 : 10.2;
                  const pinLabelSize = is4Pin ? 4.8 : is8Pin ? 5.6 : 6.4;

                  return (
                    <g
                      key={ic.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedIcId(ic.id);
                      }}
                      className="cursor-pointer"
                    >
                      {/* Silver DIP Legs into E & F */}
                      {Array.from({ length: half }, (_, pIdx) => {
                        const lx = xStart + pIdx * BB_DX;
                        return (
                          <g key={`legs_${ic.id}_${pIdx}`}>
                            <rect x={lx - 2} y={311} width={4} height={11} fill="#94A3B8" stroke="#475569" strokeWidth={0.5} />
                            <rect x={lx - 2} y={372} width={4} height={11} fill="#94A3B8" stroke="#475569" strokeWidth={0.5} />
                          </g>
                        );
                      })}
                      {/* Black DIP Package Body */}
                      <rect
                        x={bodyX}
                        y={320}
                        width={bodyW}
                        height={54}
                        rx={4}
                        fill="#14181F"
                        stroke={isSel ? '#06B6D4' : '#334155'}
                        strokeWidth={isSel ? 2.4 : 1.4}
                      />
                      {/* Pin-1 Notch & Dot */}
                      <path
                        d={`M ${bodyX} 341 A 6 6 0 0 1 ${bodyX} 353`}
                        fill="#334155"
                      />
                      <circle cx={xStart} cy={365} r={is4Pin ? 1.6 : 2.2} fill="#94A3B8" />

                      {/* Live On-Board 7-Segment DIP Display */}
                      {dipVis?.kind === '7seg' ? (
                        <g>
                          <rect
                            x={bodyCx - 13}
                            y={332}
                            width={26}
                            height={30}
                            rx={3}
                            fill="#090D14"
                            stroke="#334155"
                            strokeWidth={0.9}
                          />
                          {/* a,b,c,d,e,f,g segments */}
                          <polygon points={`${bodyCx - 6},335 ${bodyCx + 6},335 ${bodyCx + 4.5},337.5 ${bodyCx - 4.5},337.5`} fill={dipVis.segments[0] ? '#EF4444' : '#1E293B'} />
                          <polygon points={`${bodyCx + 7},336 ${bodyCx + 7},346 ${bodyCx + 4.5},344.8 ${bodyCx + 4.5},338`} fill={dipVis.segments[1] ? '#EF4444' : '#1E293B'} />
                          <polygon points={`${bodyCx + 7},348 ${bodyCx + 7},358 ${bodyCx + 4.5},356 ${bodyCx + 4.5},349.2`} fill={dipVis.segments[2] ? '#EF4444' : '#1E293B'} />
                          <polygon points={`${bodyCx - 6},359 ${bodyCx + 6},359 ${bodyCx + 4.5},356.5 ${bodyCx - 4.5},356.5`} fill={dipVis.segments[3] ? '#EF4444' : '#1E293B'} />
                          <polygon points={`${bodyCx - 7},348 ${bodyCx - 7},358 ${bodyCx - 4.5},356 ${bodyCx - 4.5},349.2`} fill={dipVis.segments[4] ? '#EF4444' : '#1E293B'} />
                          <polygon points={`${bodyCx - 7},336 ${bodyCx - 7},346 ${bodyCx - 4.5},344.8 ${bodyCx - 4.5},338`} fill={dipVis.segments[5] ? '#EF4444' : '#1E293B'} />
                          <polygon points={`${bodyCx - 5.5},347 ${bodyCx - 4},345.6 ${bodyCx + 4},345.6 ${bodyCx + 5.5},347 ${bodyCx + 4},348.4 ${bodyCx - 4},348.4`} fill={dipVis.segments[6] ? '#EF4444' : '#1E293B'} />
                          <circle cx={bodyCx + 9.5} cy={358} r={1.4} fill={dipVis.dp ? '#EF4444' : '#1E293B'} />
                          <text x={bodyX + 12} y={350} fontSize={6.5} fontWeight={800} fill="#94A3B8">
                            {ic.id}
                          </text>
                        </g>
                      ) : dipVis?.kind === 'bargraph' ? (
                        <g>
                          <rect
                            x={bodyX + 6}
                            y={334}
                            width={bodyW - 12}
                            height={26}
                            rx={2.5}
                            fill="#090D14"
                            stroke="#334155"
                            strokeWidth={0.9}
                          />
                          {dipVis.bars.map((lit, bIdx) => {
                            const bx = xStart + bIdx * BB_DX - 4.5;
                            const onColor = bIdx < 6 ? '#22C55E' : bIdx < 8 ? '#FACC15' : '#EF4444';
                            return (
                              <rect
                                key={`bar_${ic.id}_${bIdx}`}
                                x={bx}
                                y={337}
                                width={9}
                                height={20}
                                rx={1.4}
                                fill={lit ? onColor : '#1E293B'}
                                filter={lit ? 'url(#klLedGlow)' : undefined}
                              />
                            );
                          })}
                        </g>
                      ) : (
                        <>
                          {/* Center IC Name + Power Status */}
                          <text
                            x={bodyCx}
                            y={351}
                            textAnchor="middle"
                            fontSize={titleSize}
                            fontWeight={800}
                            fill="#F8FAFC"
                          >
                            {is4Pin ? ic.model : `${ic.id}:${ic.model}`}
                          </text>
                          <circle
                            cx={bodyX + bodyW - (is4Pin ? 4.5 : 8)}
                            cy={is4Pin ? 341 : 347}
                            r={is4Pin ? 2.1 : 3}
                            fill={isPassive ? '#06B6D4' : powered ? '#22C55E' : '#F59E0B'}
                          />
                        </>
                      )}

                      {/* Pinout Silkscreen Labels Top (half+1..pins) & Bottom (1..half) */}
                      {Array.from({ length: half }, (_, idx) => {
                        const px = xStart + idx * BB_DX;
                        const botPin = cat.pinout[idx];
                        const topPin = cat.pinout[cat.pins - 1 - idx];
                        return (
                          <g key={`lbl_${ic.id}_${idx}`}>
                            <text x={px} y={329.5} textAnchor="middle" fontSize={pinLabelSize} fontWeight={700} fill="#FBBF24">
                              {topPin?.label}
                            </text>
                            <text x={px} y={369.5} textAnchor="middle" fontSize={pinLabelSize} fontWeight={700} fill="#FBBF24">
                              {botPin?.label}
                            </text>
                          </g>
                        );
                      })}
                      <title>
                        {`${ic.id}: ${cat.name} (${
                          isPassive
                            ? 'Passive / Opto / Display DIP'
                            : powered
                            ? `Supply OK (${pInfo?.vccV?.toFixed(1) ?? '5.0'}V)`
                            : 'Connect VCC & GND'
                        })`}
                      </title>
                    </g>
                  );
                })}

                {/* Ghost IC Placement Preview */}
                {tool === 'place_ic' && hoverCol !== null && (
                  <g opacity={0.72} pointerEvents="none">
                    {(() => {
                      const cat = KL_IC_CATALOG[selectedIcModel];
                      const half = cat.pins / 2;
                      const startC = Math.max(1, Math.min(KL_BB_COLS - half + 1, hoverCol));
                      const endC = startC + half - 1;
                      const overlaps = circuit.ics.some((existing) => {
                        const eHalf = KL_IC_CATALOG[existing.model].pins / 2;
                        const eEnd = existing.startCol + eHalf - 1;
                        return !(endC < existing.startCol || startC > eEnd);
                      });
                      const x0 = BB_COL1_X + (startC - 1) * BB_DX - 7;
                      const w = (half - 1) * BB_DX + 14;
                      return (
                        <g>
                          <rect
                            x={x0}
                            y={320}
                            width={w}
                            height={54}
                            rx={4}
                            fill={overlaps ? '#EF4444' : '#06B6D4'}
                            stroke="#FFFFFF"
                            strokeWidth={1.5}
                            strokeDasharray="4 2"
                          />
                          <text
                            x={x0 + w * 0.5}
                            y={351}
                            textAnchor="middle"
                            fontSize={half <= 2 ? 6.5 : half <= 4 ? 8.5 : 10}
                            fontWeight={800}
                            fill="#FFFFFF"
                          >
                            {overlaps ? '✕' : `${cat.id}`}
                          </text>
                        </g>
                      );
                    })()}
                  </g>
                )}
              </g>

              {/* ================= BOTTOM LEFT: (9) THUMBWHEEL SWITCHES ================= */}
              <g>
                <rect x={22} y={558} width={196} height={166} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={22} y1={578} x2={218} y2={578} stroke="#111827" strokeWidth={1.3} />
                <text x={120} y={572} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#111827">
                  THUMBWHEEL SWITCHES (9)
                </text>

                {/* x10 and x1 clickable digit boxes */}
                {(
                  [
                    ['thumbTens', 36, 'x10', circuit.controls.thumbTens],
                    ['thumbOnes', 72, 'x1', circuit.controls.thumbOnes],
                  ] as const
                ).map(([field, bx, lbl, val]) => (
                  <g key={field} transform={`translate(${bx}, 596)`}>
                    <rect x={0} y={0} width={30} height={66} rx={4} fill="#E2E8F0" stroke="#111827" strokeWidth={1.4} />
                    <g
                      onClick={(e) => {
                        e.stopPropagation();
                        cycleThumbwheel(field, 1);
                      }}
                      className="cursor-pointer"
                    >
                      <rect x={2} y={2} width={26} height={15} rx={2} fill="#CBD5E1" />
                      <text x={15} y={13} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">▲</text>
                    </g>
                    <rect x={4} y={21} width={22} height={24} rx={2} fill="#FFFFFF" stroke="#475569" strokeWidth={1} />
                    <text x={15} y={38} textAnchor="middle" fontSize={15} fontWeight={900} fill="#0F172A">
                      {val}
                    </text>
                    <g
                      onClick={(e) => {
                        e.stopPropagation();
                        cycleThumbwheel(field, -1);
                      }}
                      className="cursor-pointer"
                    >
                      <rect x={2} y={49} width={26} height={15} rx={2} fill="#CBD5E1" />
                      <text x={15} y={60} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">▼</text>
                    </g>
                    <text x={15} y={78} textAnchor="middle" fontSize={9.5} fontWeight={700} fill="#111827">
                      {lbl}
                    </text>
                  </g>
                ))}

                {/* COMMON & 8-4-2-1 BCD Sockets */}
                <text x={132} y={596} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  x10
                </text>
                <text x={192} y={596} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  x1
                </text>
                {[8, 4, 2, 1].map((w, idx) => {
                  const sy = 622 + idx * 24;
                  return (
                    <g key={`twrow_${w}`}>
                      <line x1={141} y1={sy} x2={154} y2={sy} stroke="#111827" strokeWidth={1} />
                      <text x={162} y={sy + 3.5} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                        {w}
                      </text>
                      <line x1={170} y1={sy} x2={183} y2={sy} stroke="#111827" strokeWidth={1} />
                      {renderSocket(`SK:TW10_${w}`, { title: `Thumbwheel x10 Bit ${w}` })}
                      {renderSocket(`SK:TW1_${w}`, { title: `Thumbwheel x1 Bit ${w}` })}
                    </g>
                  );
                })}
                <line x1={51} y1={697} x2={87} y2={697} stroke="#111827" strokeWidth={1.1} />
                {renderSocket('SK:TW_COM', { r: 6.2, title: 'Thumbwheel x10 Common (+5V)' })}
                {renderSocket('SK:TW1_COM', { r: 6.2, title: 'Thumbwheel x1 Common (+5V)' })}
                <text x={69} y={717} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#111827">
                  COMMON
                </text>
              </g>

              {/* ================= BOTTOM CENTER-LEFT: (8) PULSER SWITCHES ================= */}
              <g>
                <rect x={226} y={558} width={150} height={166} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={226} y1={578} x2={376} y2={578} stroke="#111827" strokeWidth={1.3} />
                <text x={301} y={572} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#111827">
                  PULSER SWITCHES (8)
                </text>

                <text x={252} y={592} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">B̄</text>
                <text x={284} y={592} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">B</text>
                <text x={320} y={592} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">Ā</text>
                <text x={352} y={592} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">A</text>
                <text x={233} y={608} fontSize={7.5} fontWeight={700} fill="#475569">TTL</text>
                <text x={231} y={636} fontSize={7} fontWeight={700} fill="#475569">CMOS</text>

                {renderSocket('SK:SWB_TTL_N', { title: 'SWB Inverted TTL (B̄)' })}
                {renderSocket('SK:SWB_TTL_P', { title: 'SWB Pulse TTL (B)' })}
                {renderSocket('SK:SWA_TTL_N', { title: 'SWA Inverted TTL (Ā)' })}
                {renderSocket('SK:SWA_TTL_P', { title: 'SWA Pulse TTL (A)' })}
                {renderSocket('SK:SWB_CMOS_N', { title: 'SWB Inverted CMOS (B̄)' })}
                {renderSocket('SK:SWB_CMOS_P', { title: 'SWB Pulse CMOS (B)' })}
                {renderSocket('SK:SWA_CMOS_N', { title: 'SWA Inverted CMOS (Ā)' })}
                {renderSocket('SK:SWA_CMOS_P', { title: 'SWA Pulse CMOS (A)' })}

                {/* SWB & SWA Pushbuttons */}
                {(
                  [
                    ['swbPressed', 268, 'SWB', circuit.controls.swbPressed],
                    ['swaPressed', 336, 'SWA', circuit.controls.swaPressed],
                  ] as const
                ).map(([key, cx, lbl, active]) => (
                  <g
                    key={key}
                    transform={`translate(${cx}, 684)`}
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerPulser(key);
                    }}
                    className="cursor-pointer"
                  >
                    <text x={0} y={-22} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                      {lbl}
                    </text>
                    <circle r={17} fill="#E2E8F0" stroke="#111827" strokeWidth={1.6} />
                    <circle
                      r={11}
                      fill={active ? '#0284C7' : '#DC2626'}
                      stroke="#0F172A"
                      strokeWidth={1.2}
                    />
                    <title>{isAr ? `اضغط ${lbl} لإرسال نبضة` : `Press ${lbl} debounced pulser`}</title>
                  </g>
                ))}
              </g>

              {/* ================= BOTTOM CENTER: (7) DATA SWITCHES (6) ================= */}
              <g>
                <rect x={384} y={558} width={610} height={166} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={384} y1={578} x2={994} y2={578} stroke="#111827" strokeWidth={1.3} />
                <text x={689} y={572} textAnchor="middle" fontSize={11} fontWeight={800} fill="#111827">
                  (7) DATA SWITCHES (6)
                </text>

                <text x={395} y={604} fontSize={8.5} fontWeight={800} fill="#111827">TTL</text>
                <text x={392} y={634} fontSize={8} fontWeight={800} fill="#111827">CMOS</text>

                {/* SW3..SW0 Toggle Switches */}
                {[3, 2, 1, 0].map((bit, idx) => {
                  const x = 426 + idx * 42;
                  const on = circuit.controls.sw[bit];
                  return (
                    <g key={`swblock_${bit}`}>
                      {renderSocket(`SK:SW${bit}_TTL`, { title: `SW${bit} TTL Output` })}
                      {renderSocket(`SK:SW${bit}_CMOS`, { title: `SW${bit} CMOS Output` })}
                      <g
                        transform={`translate(${x}, 682)`}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSw(bit);
                        }}
                        className="cursor-pointer"
                      >
                        <rect x={-16} y={-32} width={32} height={58} fill="transparent" />
                        <text x={0} y={-23} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                          SW{bit}
                        </text>
                        <circle r={14.5} fill="#E2E8F0" stroke="#111827" strokeWidth={1.5} />
                        <circle r={6.5} fill={on ? '#16A34A' : '#475569'} />
                        {/* Metallic Bat Toggle Lever */}
                        <line
                          x1={0}
                          y1={0}
                          x2={0}
                          y2={on ? -12.5 : 12.5}
                          stroke="#0F172A"
                          strokeWidth={4.5}
                          strokeLinecap="round"
                        />
                        <circle cx={0} cy={on ? -12.5 : 12.5} r={3.4} fill={on ? '#22C55E' : '#94A3B8'} stroke="#0F172A" strokeWidth={1} />
                        <text x={0} y={26} textAnchor="middle" fontSize={8.5} fontWeight={900} fill={on ? '#16A34A' : '#64748B'}>
                          {on ? '1' : '0'}
                        </text>
                      </g>
                    </g>
                  );
                })}
                <text x={576} y={712} fontSize={8} fontWeight={800} fill="#334155">
                  TTL LEVEL
                </text>

                {/* Full Dual 8-Bit DIP1 (7..0) & DIP2 (7..0) Socket Matrix */}
                <text x={625} y={604} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#111827">DIP1</text>
                <text x={625} y={634} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#111827">DIP2</text>
                {[7, 6, 5, 4, 3, 2, 1, 0].map((bit, idx) => {
                  const x = 656 + idx * 42;
                  return (
                    <g key={`dipcol_${bit}`}>
                      <text x={x} y={590} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">
                        {bit}
                      </text>
                      {renderSocket(`SK:DIP1_${bit}`, { title: `DIP1 Bit ${bit}` })}
                      {renderSocket(`SK:DIP2_${bit}`, { title: `DIP2 Bit ${bit}` })}
                    </g>
                  );
                })}

                {/* DIP2 8-Switch Bank (Left: bits 7..0 / labels 1..8) */}
                <text x={622} y={691} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">DIP2</text>
                <rect x={642} y={668} width={150} height={38} rx={3} fill="#F1F5F9" stroke="#111827" strokeWidth={1.4} />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
                  const bit = 7 - idx;
                  const on = Boolean(circuit.controls.dip2[bit]);
                  const sx = 647 + idx * 18;
                  return (
                    <g
                      key={`dip2_rock_${idx}`}
                      transform={`translate(${sx}, 673)`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleDip('dip2', bit);
                      }}
                      className="cursor-pointer"
                    >
                      <rect x={0} y={0} width={14} height={27} rx={1.5} fill="#CBD5E1" stroke="#334155" strokeWidth={0.9} />
                      <rect
                        x={1.5}
                        y={on ? 2 : 14}
                        width={11}
                        height={11}
                        rx={1}
                        fill={on ? '#EA580C' : '#FFFFFF'}
                        stroke="#111827"
                        strokeWidth={0.8}
                      />
                      <text x={7} y={40} textAnchor="middle" fontSize={7.5} fontWeight={700} fill="#111827">
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}

                {/* DIP1 8-Switch Bank (Right: bits 7..0 / labels 1..8) */}
                <text x={979} y={691} textAnchor="middle" fontSize={9} fontWeight={800} fill="#111827">DIP1</text>
                <rect x={814} y={668} width={150} height={38} rx={3} fill="#F1F5F9" stroke="#111827" strokeWidth={1.4} />
                {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => {
                  const bit = 7 - idx;
                  const on = Boolean(circuit.controls.dip1[bit]);
                  const sx = 819 + idx * 18;
                  return (
                    <g
                      key={`dip1_rock_${idx}`}
                      transform={`translate(${sx}, 673)`}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleDip('dip1', bit);
                      }}
                      className="cursor-pointer"
                    >
                      <rect x={0} y={0} width={14} height={27} rx={1.5} fill="#CBD5E1" stroke="#334155" strokeWidth={0.9} />
                      <rect
                        x={1.5}
                        y={on ? 2 : 14}
                        width={11}
                        height={11}
                        rx={1}
                        fill={on ? '#16A34A' : '#FFFFFF'}
                        stroke="#111827"
                        strokeWidth={0.8}
                      />
                      <text x={7} y={40} textAnchor="middle" fontSize={7.5} fontWeight={700} fill="#111827">
                        {idx + 1}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* ================= RIGHT COLUMN ================= */}
              {/* DIGITAL DISPLAYS (10) */}
              <g>
                <rect x={1004} y={22} width={254} height={162} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={1004} y1={42} x2={1258} y2={42} stroke="#111827" strokeWidth={1.3} />
                <text x={1131} y={36} textAnchor="middle" fontSize={11} fontWeight={800} fill="#111827">
                  DIGITAL DISPLAYS
                </text>

                {[1022, 1080, 1138, 1196].map((dx, idx) => {
                  const digIdx = 3 - idx;
                  return (
                    <SevenSegSvg
                      key={`seg_${digIdx}`}
                      x={dx}
                      y={49}
                      value={evalResult.digits[digIdx]}
                      label={`DIG${digIdx}`}
                    />
                  );
                })}

                {[3, 2, 1, 0].map((digIdx, idx) => {
                  const cx = [1044, 1102, 1160, 1218][idx];
                  return (
                    <g key={`digsk_${digIdx}`}>
                      {['D', 'C', 'B', 'A'].map((b) =>
                        renderSocket(`SK:DIG${digIdx}_${b}`, {
                          r: 5.2,
                          title: `DIG${digIdx} BCD Input ${b}`,
                        })
                      )}
                      <text x={cx - 10} y={148} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#475569">D</text>
                      <text x={cx + 10} y={148} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#475569">C</text>
                      <text x={cx - 10} y={172} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#475569">B</text>
                      <text x={cx + 10} y={172} textAnchor="middle" fontSize={6.5} fontWeight={700} fill="#475569">A</text>
                    </g>
                  );
                })}
              </g>

              {/* (12) SPEAKER */}
              <g>
                <rect x={1004} y={192} width={254} height={80} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={1004} y1={212} x2={1258} y2={212} stroke="#111827" strokeWidth={1.3} />
                <text x={1054} y={206} fontSize={11} fontWeight={800} fill="#111827">
                  (12) SPEAKER
                </text>
                <text x={1082} y={228} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  INPUT
                </text>
                {renderSocket('SK:SPK_POS', { title: 'Speaker Input (+)' })}
                {renderSocket('SK:SPK_NEG', { title: 'Speaker Input (-)' })}
                <text x={1054} y={259} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">+</text>
                <text x={1110} y={259} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#111827">-</text>

                {/* Speaker Cone & Mute Toggle */}
                <g
                  transform="translate(1166, 218)"
                  onClick={(e) => {
                    e.stopPropagation();
                    setCircuit((p) => ({
                      ...p,
                      controls: { ...p.controls, speakerEnabled: !p.controls.speakerEnabled },
                    }));
                  }}
                  className="cursor-pointer"
                >
                  <rect
                    x={0}
                    y={9}
                    width={12}
                    height={26}
                    fill={evalResult.speakerFreqHz > 0 ? '#F59E0B' : '#E2E8F0'}
                    stroke="#111827"
                    strokeWidth={1.5}
                  />
                  <polygon
                    points="12,9 32,0 32,44 12,35"
                    fill="#F8FAFC"
                    stroke="#111827"
                    strokeWidth={1.5}
                  />
                  {evalResult.speakerFreqHz > 0 && (
                    <path d="M 38 14 Q 45 22 38 30 M 44 9 Q 54 22 44 35" fill="none" stroke="#16A34A" strokeWidth={2} />
                  )}
                  <text x={58} y={26} fontSize={9} fontWeight={800} fill={circuit.controls.speakerEnabled ? '#16A34A' : '#DC2626'}>
                    {circuit.controls.speakerEnabled ? 'ON' : 'MUTE'}
                  </text>
                </g>
              </g>

              {/* DC POWER SUPPLY: (2) FIXED POWER & (1) ADJUST POWER */}
              <g>
                <rect x={1004} y={280} width={254} height={304} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={1004} y1={300} x2={1258} y2={300} stroke="#111827" strokeWidth={1.3} />
                <text x={1131} y={294} textAnchor="middle" fontSize={11} fontWeight={800} fill="#111827">
                  DC POWER SUPPLY
                </text>
                <text x={1020} y={317} fontSize={10} fontWeight={800} fontStyle="italic" fill="#111827">
                  (2) FIXED POWER
                </text>

                {[
                  ['SK:PWR_P5V', '+5V', 1034, '#DC2626'],
                  ['SK:PWR_N5V', '-5V', 1084, '#0284C7'],
                  ['SK:PWR_P12V', '+12V', 1134, '#EA580C'],
                  ['SK:PWR_N12V', '-12V', 1184, '#475569'],
                ].map(([id, lbl, sx, clr]) => (
                  <g key={String(id)}>
                    {renderSocket(String(id), { activeColor: String(clr), title: `${lbl} Fixed DC` })}
                    <text x={Number(sx)} y={360} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                      {lbl}
                    </text>
                  </g>
                ))}
                {/* Common GND Bus linking all 4 GND terminals */}
                <line x1={1034} y1={382} x2={1184} y2={382} stroke="#111827" strokeWidth={1.3} />
                {renderSocket('SK:PWR_GND', { activeColor: '#0F172A', title: 'Common DC Ground #1 (0V)' })}
                {renderSocket('SK:PWR_GND_2', { activeColor: '#0F172A', title: 'Common DC Ground #2 (0V)' })}
                {renderSocket('SK:PWR_GND_3', { activeColor: '#0F172A', title: 'Common DC Ground #3 (0V)' })}
                {renderSocket('SK:PWR_GND_4', { activeColor: '#0F172A', title: 'Common DC Ground #4 (0V)' })}
                <text x={1109} y={403} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                  GND
                </text>

                {/* Divider to (1) ADJUST POWER */}
                <line x1={1004} y1={414} x2={1258} y2={414} stroke="#111827" strokeWidth={1.4} />
                <text x={1020} y={432} fontSize={10} fontWeight={800} fontStyle="italic" fill="#111827">
                  (1) ADJUST POWER
                </text>
                <text x={1130} y={466} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                  OUTPUT
                </text>
                <line x1={1064} y1={462} x2={1102} y2={462} stroke="#111827" strokeWidth={1} />
                <line x1={1158} y1={462} x2={1196} y2={462} stroke="#111827" strokeWidth={1} />
                {renderSocket('SK:ADJ_OUT', {
                  activeColor: '#DC2626',
                  title: `Variable DC ${(circuit.controls.adjustVoltage ?? 5).toFixed(1)}V`,
                })}
                {renderSocket('SK:ADJ_GND', { activeColor: '#0F172A', title: 'Adjust Supply GND' })}
                <text x={1054} y={481} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  1.5V~15V
                </text>
                <text x={1206} y={481} textAnchor="middle" fontSize={9} fontWeight={700} fill="#111827">
                  GND
                </text>

                {/* Rotary Voltage Dial */}
                <g
                  transform="translate(1130, 526)"
                  onClick={(e) => {
                    e.stopPropagation();
                    stepAdjustPower();
                  }}
                  className="cursor-pointer"
                >
                  <circle r={27} fill="#E2E8F0" stroke="#111827" strokeWidth={1.8} />
                  <g transform={`rotate(${adjAngle})`}>
                    <line x1={0} y1={-16} x2={0} y2={-26} stroke="#DC2626" strokeWidth={2.5} strokeLinecap="round" />
                  </g>
                  <text x={0} y={4} textAnchor="middle" fontSize={11} fontWeight={900} fill="#0F172A">
                    {(circuit.controls.adjustVoltage ?? 5).toFixed(1)}V
                  </text>
                  <title>{isAr ? 'اضغط لتغيير جهد الإخراج المتغير' : 'Click to step Adjustable Voltage'}</title>
                </g>
                <text x={1084} y={564} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#475569">
                  min.
                </text>
                <text x={1176} y={564} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#475569">
                  max.
                </text>
              </g>

              {/* ================= (13) LOGIC PROBE ================= */}
              <g>
                <rect x={1004} y={592} width={254} height={132} rx={8} fill="#FFFFFF" stroke="#111827" strokeWidth={1.8} />
                <line x1={1004} y1={612} x2={1258} y2={612} stroke="#111827" strokeWidth={1.3} />
                <text x={1131} y={606} textAnchor="middle" fontSize={11} fontWeight={800} fill="#111827">
                  LOGIC PROBE (13)
                </text>

                {/* HI / LO / PULSE LEDs */}
                {(
                  [
                    [1044, 636, 'HI', evalResult.probe.hi, '#EF4444'],
                    [1106, 636, 'LO', evalResult.probe.lo, '#22C55E'],
                    [1106, 686, 'PULSE', evalResult.probe.pulse, '#F59E0B'],
                  ] as const
                ).map(([lx, ly, lbl, on, glowClr]) => (
                  <g key={lbl}>
                    <circle cx={lx} cy={ly} r={10} fill="#0F172A" stroke="#334155" strokeWidth={1.4} />
                    <circle
                      cx={lx}
                      cy={ly}
                      r={7}
                      fill={on ? glowClr : '#1E293B'}
                      filter={on ? 'url(#klLedGlow)' : undefined}
                    />
                    <text x={lx} y={ly + 20} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                      {lbl}
                    </text>
                  </g>
                ))}

                {renderSocket('SK:PROBE_IN', { title: 'Logic Probe Input' })}
                <text x={1056} y={716} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#111827">
                  INPUT
                </text>

                {/* TTL/CMOS Switch */}
                <g
                  transform="translate(1180, 624)"
                  onClick={(e) => {
                    e.stopPropagation();
                    circuitAudio.playSwitchToggle(true);
                    setCircuit((p) => ({
                      ...p,
                      controls: {
                        ...p.controls,
                        probeFamily: p.controls.probeFamily === 'TTL' ? 'CMOS' : 'TTL',
                      },
                    }));
                  }}
                  className="cursor-pointer"
                >
                  <rect x={0} y={0} width={18} height={34} rx={2} fill="#CBD5E1" stroke="#111827" strokeWidth={1.3} />
                  <rect
                    x={2}
                    y={circuit.controls.probeFamily === 'TTL' ? 2 : 18}
                    width={14}
                    height={14}
                    rx={1.5}
                    fill="#111827"
                  />
                  <text x={24} y={11} fontSize={9} fontWeight={800} fill="#111827">TTL</text>
                  <text x={24} y={31} fontSize={9} fontWeight={800} fill="#111827">CMOS</text>
                </g>

                {/* MEM/PULSE Switch */}
                <g
                  transform="translate(1180, 672)"
                  onClick={(e) => {
                    e.stopPropagation();
                    circuitAudio.playSwitchToggle(true);
                    probeMemLatchedRef.current = false;
                    setCircuit((p) => ({
                      ...p,
                      controls: {
                        ...p.controls,
                        probeMode: p.controls.probeMode === 'MEM' ? 'PULSE' : 'MEM',
                      },
                    }));
                  }}
                  className="cursor-pointer"
                >
                  <rect x={0} y={0} width={18} height={34} rx={2} fill="#CBD5E1" stroke="#111827" strokeWidth={1.3} />
                  <rect
                    x={2}
                    y={circuit.controls.probeMode === 'MEM' ? 2 : 18}
                    width={14}
                    height={14}
                    rx={1.5}
                    fill="#111827"
                  />
                  <text x={24} y={11} fontSize={9} fontWeight={800} fill="#111827">MEM</text>
                  <text x={24} y={31} fontSize={9} fontWeight={800} fill="#111827">PULSE</text>
                </g>
              </g>

              {/* ================= CURVED COLORED JUMPER WIRES OVERLAY ================= */}
              <g filter="url(#klWireShadow)">
                {circuit.wires.map((w, idx) => {
                  const a = NODE_COORDS[w.from];
                  const b = NODE_COORDS[w.to];
                  if (!a || !b) return null;
                  const pathD = makeJumperPath(a, b, idx);
                  const removable = tool === 'erase_wire';
                  return (
                    <g
                      key={w.id}
                      onClick={(e) => {
                        if (removable) {
                          e.stopPropagation();
                          handleRemoveWire(w.id);
                        }
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        handleRemoveWire(w.id);
                      }}
                      className={removable ? 'cursor-pointer' : undefined}
                    >
                      {/* Wide invisible click hit area */}
                      <path d={pathD} fill="none" stroke="transparent" strokeWidth={12} />
                      {/* Dark insulation border */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke="#0F172A"
                        strokeWidth={5.2}
                        strokeLinecap="round"
                      />
                      {/* Colored PVC wire */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke={removable ? '#FB7185' : w.color}
                        strokeWidth={3.2}
                        strokeLinecap="round"
                      />
                      {/* Terminal pins */}
                      <circle cx={a.x} cy={a.y} r={3.2} fill={w.color} stroke="#0F172A" strokeWidth={1} />
                      <circle cx={b.x} cy={b.y} r={3.2} fill={w.color} stroke="#0F172A" strokeWidth={1} />
                    </g>
                  );
                })}

                {/* Active Drag Preview Wire */}
                {pendingStartNode && cursorSvgPt && NODE_COORDS[pendingStartNode] && (
                  <path
                    d={makeJumperPath(NODE_COORDS[pendingStartNode], cursorSvgPt, 1)}
                    fill="none"
                    stroke={wireColor}
                    strokeWidth={3}
                    strokeDasharray="6 4"
                    pointerEvents="none"
                  />
                )}
              </g>
            </svg>
          </div>
        </div>

        {/* Optional Collapsible Truth Table & Trainer Verification Drawer */}
        {showTruthDrawer && (
          <aside className="w-full max-h-[42%] lg:max-h-none lg:w-80 xl:w-96 shrink-0 studio-surface border-t lg:border-t-0 lg:border-s border-[var(--border-subtle)] p-3 flex flex-col gap-3 overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <Table2 className="w-4 h-4 text-amber-500" />
                <span>{isAr ? 'جدول الحقيقة والقياس' : 'Truth Table & Verification'}</span>
              </div>
              <button
                type="button"
                onClick={() => setTruthRows([])}
                className="text-[11px] opacity-70 hover:opacity-100"
              >
                {isAr ? 'مسح' : 'Clear'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={captureCurrentTruthRow}
                className="flex-1 px-3 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isAr ? 'التقاط الصف الحالي' : 'Capture Row'}</span>
              </button>
              <button
                type="button"
                onClick={autoScanTruthTable}
                className="flex-1 px-3 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-amber-600 dark:text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAr ? 'مسح SW0–SW2' : 'Auto Scan SW0–2'}</span>
              </button>
            </div>

            {truthRows.length === 0 ? (
              <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-4 text-center text-xs opacity-75">
                {isAr
                  ? 'اضغط مفاتيح SW0..SW3 أو استخدم "مسح SW0–SW2" لتوليد جدول الحقيقة للدائرة الحية فوراً.'
                  : 'Flip SW0–SW3 switches or click "Auto Scan SW0–2" to generate a live truth table from your wired ICs.'}
              </div>
            ) : (
              <div className="rounded-lg border border-[var(--border-subtle)] overflow-hidden">
                <table className="w-full text-left font-mono-tech tabular-nums text-[11px]">
                  <thead className="studio-inset opacity-75">
                    <tr>
                      <th className="px-2.5 py-1.5">SW3..0</th>
                      <th className="px-2.5 py-1.5">L7..L0</th>
                      <th className="px-2.5 py-1.5">DIG3..0</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {truthRows.map((row) => (
                      <tr key={row.id} className="hover:bg-slate-500/10">
                        <td className="px-2.5 py-1.5 text-[var(--accent-primary)]">{row.inputs}</td>
                        <td className="px-2.5 py-1.5 text-emerald-600 dark:text-emerald-400">{row.leds}</td>
                        <td className="px-2.5 py-1.5 text-amber-600 dark:text-amber-300 font-bold">{row.digits}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Quick IC Power Diagnostic List */}
            {circuit.ics.length > 0 && (
              <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
                <span className="text-[11px] font-semibold opacity-80">
                  {isAr ? 'حالة تغذية الشرائح (VCC / GND):' : 'Placed IC Supply Health:'}
                </span>
                {circuit.ics.map((ic) => {
                  const p = evalResult.icPowered[ic.id];
                  const isPassive =
                    ic.model === '7SEG-DIP' ||
                    ic.model === '10SEG-BAR' ||
                    ic.model === 'PC817' ||
                    ic.model === 'DB107';
                  const ok = Boolean(p?.vccOk && p?.gndOk);
                  return (
                    <div
                      key={`diag_${ic.id}`}
                      className="flex items-center justify-between px-2.5 py-1.5 rounded-lg studio-inset border border-[var(--border-subtle)] text-[11px]"
                    >
                      <span className="font-mono-tech">
                        {ic.id} ({ic.model}) · col {ic.startCol}
                      </span>
                      <span
                        className={
                          isPassive
                            ? 'text-cyan-500 font-semibold'
                            : ok
                            ? 'text-emerald-500 font-semibold'
                            : 'text-amber-500 font-semibold'
                        }
                      >
                        {isPassive
                          ? '● PASSIVE'
                          : ok
                          ? `● ${p?.vccV ? `${p.vccV.toFixed(1)}V` : '5V'} OK`
                          : !p?.vccOk
                          ? '▲ No VCC'
                          : '▲ No GND'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
};
