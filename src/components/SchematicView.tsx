import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cable,
  Download,
  Eye,
  EyeOff,
  FileText,
  LayoutGrid,
  MousePointer2,
  RotateCw,
  Sun,
  Moon,
  Tag,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  COMPONENT_CATALOG,
  formatCapacitance,
  formatInductance,
  formatOhms,
  getCatalogForComponent,
  getEffectiveLedVisual,
} from '../data/components';
import { buildImagePdfBlob, downloadBlob } from '../engine/bomExport';
import { getInternalNetId } from '../engine/breadboard';
import { evaluateBatteryIndicator } from '../engine/batteryIndicator';
import { downloadPngBlob, exportSvgElementToHighResPng, slugifyFilename } from '../engine/shareExport';
import {
  BreadboardComponent,
  ComponentType,
  NetLabel,
  ProtoBoardConfig,
  SimulationSnapshot,
  SolderBridge,
  ToolMode,
  TrackCut,
  Wire,
} from '../types/circuit';

interface SchematicViewProps {
  components: BreadboardComponent[];
  wires: Wire[];
  netLabels?: NetLabel[];
  solderBridges?: SolderBridge[];
  protoConfig?: ProtoBoardConfig;
  trackCuts?: TrackCut[];
  projectName?: string;
  snapshot: SimulationSnapshot;
  boardCount?: number;
  bridgePowerRails?: boolean;
  selectedId: string | null;
  toolMode: ToolMode;
  activeWireColor: string;
  activeNetLabelName: string;
  pendingPlaceType: ComponentType | null;
  onSelect: (id: string | null) => void;
  onChangeToolMode: (mode: ToolMode) => void;
  onChangeActiveNetLabelName: (name: string) => void;
  onSetNetLabel: (holeId: string, name: string) => void;
  onRemoveNetLabel: (holeId: string) => void;
  onPlaceComponentAtSchematic: (type: ComponentType, schX: number, schY: number) => void;
  onCancelPlace: () => void;
  onUpdateCompProps: (id: string, patch: Partial<BreadboardComponent['props']>) => void;
  onAddWire: (fromHole: string, toHole: string, color: string) => void;
  onDeleteWire: (id: string) => void;
  onDeleteComponent: (id: string) => void;
  onToggleComponentInteraction: (
    id: string,
    pressed?: boolean,
    extra?: { dipIdx?: number; key?: string | null }
  ) => void;
}

interface PlacedSymbolPin {
  idx: number;
  name: string;
  localX: number;
  localY: number;
  edgeLocalX: number;
  edgeLocalY: number;
  x: number;
  y: number;
  edgeX: number;
  edgeY: number;
  outX: number;
  outY: number;
  side: 'left' | 'right';
  hole: string;
}

interface PlacedSymbol {
  comp: BreadboardComponent;
  refDes: string;
  valueText: string;
  x: number;
  y: number;
  rotDeg: number;
  w: number;
  h: number;
  pinCoords: PlacedSymbolPin[];
}

class SimpleUF {
  parent = new Map<string, string>();
  find(k: string): string {
    if (!this.parent.has(k)) this.parent.set(k, k);
    let r = k;
    while (this.parent.get(r) !== r) r = this.parent.get(r)!;
    let c = k;
    while (c !== r) {
      const n = this.parent.get(c)!;
      this.parent.set(c, r);
      c = n;
    }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.parent.set(rb, ra);
  }
}

const QUICK_LABEL_PRESETS = ['VCC', 'GND', 'CLK', 'RST', 'DATA', 'EN', 'OUT', 'Q0'];

function snapToSchGrid(val: number, grid = 20): number {
  return Math.round(val / grid) * grid;
}

function isPowerLabelName(name: string): boolean {
  const n = name.trim().toUpperCase();
  return n === 'VCC' || n === 'VDD' || n === '+5V' || n === '5V' || n === '+3.3V' || n === '3.3V' || n === '+9V' || n === '+12V';
}

function isGroundLabelName(name: string): boolean {
  const n = name.trim().toUpperCase();
  return n === 'GND' || n === 'VSS' || n === '0V';
}

export const SchematicView: React.FC<SchematicViewProps> = ({
  components,
  wires,
  netLabels = [],
  solderBridges = [],
  protoConfig,
  trackCuts = [],
  projectName = 'circuit',
  snapshot,
  boardCount = 1,
  bridgePowerRails = false,
  selectedId,
  toolMode,
  activeWireColor,
  activeNetLabelName,
  pendingPlaceType,
  onSelect,
  onChangeToolMode,
  onChangeActiveNetLabelName,
  onSetNetLabel,
  onRemoveNetLabel,
  onPlaceComponentAtSchematic,
  onCancelPlace,
  onUpdateCompProps,
  onAddWire,
  onDeleteWire,
  onDeleteComponent,
  onToggleComponentInteraction,
}) => {
  const [proteusTheme, setProteusTheme] = useState<'proteus' | 'dark'>('proteus');
  const [hideLabeledWires, setHideLabeledWires] = useState(true);
  const [showLiveProbes, setShowLiveProbes] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [selectedWireNetId, setSelectedWireNetId] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'png' | 'pdf' | null>(null);

  const [wireStartPin, setWireStartPin] = useState<{ hole: string; x: number; y: number; label: string } | null>(null);
  const [hoverSvgPt, setHoverSvgPt] = useState<{ x: number; y: number } | null>(null);
  const [draggingSym, setDraggingSym] = useState<{
    compId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    liveX: number;
    liveY: number;
    moved: boolean;
  } | null>(null);
  const [labelModalTarget, setLabelModalTarget] = useState<{ holeId: string; pinTitle: string } | null>(null);
  const [modalLabelInput, setModalLabelInput] = useState(activeNetLabelName);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const panDragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => {
    if (toolMode !== 'wire') {
      setWireStartPin(null);
    }
  }, [toolMode]);

  useEffect(() => {
    if (selectedId && components.some((c) => c.id === selectedId)) {
      setSelectedWireNetId(null);
    }
  }, [selectedId, components]);

  const labelByHole = useMemo(() => {
    const map = new Map<string, NetLabel>();
    for (const nl of netLabels) {
      map.set(nl.holeId, nl);
    }
    return map;
  }, [netLabels]);

  const palette = useMemo(() => {
    if (proteusTheme === 'proteus') {
      return {
        bg: '#FAF6E8',
        sheetBorder: '#8B7E66',
        gridDot: 'rgba(100, 95, 78, 0.28)',
        gridMajor: 'rgba(100, 95, 78, 0.10)',
        ink: '#000084',
        icFill: '#FFF9C8',
        icStroke: '#840000',
        bodyFill: '#FFFDF4',
        pinLine: '#840000',
        pinText: '#000084',
        wireDefault: '#006600',
        wireHigh: '#DC2626',
        wireGnd: '#1D4ED8',
        refText: '#000084',
        valText: '#006600',
        selectStroke: '#D97706',
        labelBg: '#FFF3BF',
        labelStroke: '#000084',
        labelText: '#000084',
      };
    }
    return {
      bg: '#0D131F',
      sheetBorder: '#334155',
      gridDot: 'rgba(148, 163, 184, 0.16)',
      gridMajor: 'rgba(148, 163, 184, 0.06)',
      ink: '#E2E8F0',
      icFill: '#141C2B',
      icStroke: '#64748B',
      bodyFill: '#111827',
      pinLine: '#94A3B8',
      pinText: '#CBD5E1',
      wireDefault: '#38BDF8',
      wireHigh: '#EF4444',
      wireGnd: '#64748B',
      refText: '#F8FAFC',
      valText: '#38BDF8',
      selectStroke: '#F59E0B',
      labelBg: '#1E293B',
      labelStroke: '#22D3EE',
      labelText: '#67E8F9',
    };
  }, [proteusTheme]);

  const clientToSvg = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (!ctm) return null;
    const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
    return { x: pt.x, y: pt.y };
  }, []);

  const layout = useMemo(() => {
    const visibleComps = components.filter((c) => COMPONENT_CATALOG[c.type].placement !== 'probe');

    const netIdOf = (hole: string) => getInternalNetId(hole, protoConfig, trackCuts);
    const uf = new SimpleUF();
    wires.forEach((w) => uf.union(netIdOf(w.fromHole), netIdOf(w.toHole)));
    solderBridges.forEach((sb) => uf.union(netIdOf(sb.fromHole), netIdOf(sb.toHole)));

    const labelsByNorm = new Map<string, string[]>();
    netLabels.forEach((nl) => {
      const norm = nl.name.trim().toUpperCase();
      if (!norm) return;
      const list = labelsByNorm.get(norm) ?? [];
      list.push(nl.holeId);
      labelsByNorm.set(norm, list);
    });
    labelsByNorm.forEach((holes) => {
      for (let i = 1; i < holes.length; i++) {
        uf.union(netIdOf(holes[0]), netIdOf(holes[i]));
      }
    });

    if (bridgePowerRails && boardCount > 1) {
      for (let b = 0; b < boardCount; b++) {
        uf.union(netIdOf(`${b}:L+1`), netIdOf(`${b}:R+1`));
        uf.union(netIdOf(`${b}:L-1`), netIdOf(`${b}:R-1`));
        if (b < boardCount - 1) {
          uf.union(netIdOf(`${b}:R+1`), netIdOf(`${b + 1}:L+1`));
          uf.union(netIdOf(`${b}:R-1`), netIdOf(`${b + 1}:L-1`));
        }
      }
    }

    const getNetKey = (hole: string) => {
      if (snapshot.holes[hole]?.netId) return snapshot.holes[hole].netId;
      return uf.find(netIdOf(hole));
    };

    const cols: Record<number, BreadboardComponent[]> = { 0: [], 1: [], 2: [], 3: [] };
    visibleComps.forEach((c) => {
      const cat = getCatalogForComponent(c);
      if (cat.category === 'power') cols[0].push(c);
      else if (cat.category === 'switch' || cat.category === 'sensor' || c.type === 'POTENTIOMETER') cols[1].push(c);
      else if (cat.category === 'diode_led' || cat.category === 'actuator' || c.type === 'SEVEN_SEG') cols[3].push(c);
      else cols[2].push(c);
    });

    const autoPosByCompId = new Map<string, { x: number; y: number }>();
    const colXs = [150, 410, 720, 1050];
    [0, 1, 2, 3].forEach((colIdx) => {
      let curY = 100;
      cols[colIdx].forEach((comp) => {
        const cat = getCatalogForComponent(comp);
        const isLargeIc = cat.isDipIc || cat.category === 'mcu' || comp.type === 'SEVEN_SEG';
        const rows = Math.max(1, isLargeIc ? Math.ceil(cat.pins.length / 2) : 1);
        const h = isLargeIc ? Math.max(82, rows * 22 + 28) : 64;
        autoPosByCompId.set(comp.id, { x: colXs[colIdx], y: curY + h / 2 });
        curY += h + 58;
      });
    });

    const refCounts: Record<string, number> = {};
    const nextRef = (prefix: string) => {
      refCounts[prefix] = (refCounts[prefix] ?? 0) + 1;
      return `${prefix}${refCounts[prefix]}`;
    };

    const symbols: PlacedSymbol[] = visibleComps.map((comp) => {
      const cat = getCatalogForComponent(comp);
      const isLargeIc = cat.isDipIc || cat.category === 'mcu' || comp.type === 'SEVEN_SEG';
      const prefix =
        comp.type === 'RESISTOR' || comp.type === 'POTENTIOMETER' || comp.type === 'LDR' || comp.type === 'THERMISTOR'
          ? 'R'
          : comp.type.startsWith('CAP_')
          ? 'C'
          : comp.type === 'INDUCTOR'
          ? 'L'
          : comp.type === 'LED' || comp.type === 'LED_RGB' || comp.type.startsWith('DIODE_')
          ? 'D'
          : comp.type.includes('SWITCH') || comp.type === 'PUSH_BUTTON'
          ? 'SW'
          : comp.type === 'BATTERY_9V' || comp.type === 'DC_POWER_SUPPLY' || comp.type === 'BATTERY_INDICATOR'
          ? 'V'
          : 'U';
      const refDes = nextRef(prefix);

      let valueText = cat.shortName;
      if (comp.type === 'RESISTOR' || comp.type === 'POTENTIOMETER') {
        valueText = formatOhms(comp.props.resistance ?? 330);
      } else if (comp.type.startsWith('CAP_')) {
        valueText = formatCapacitance(comp.props.capacitanceF ?? 100e-9);
      } else if (comp.type === 'INDUCTOR') {
        valueText = formatInductance(comp.props.inductanceH ?? 1e-3);
      } else if (comp.type === 'LED') {
        valueText = `${(comp.props.ledColor ?? 'red').toUpperCase()} LED`;
      } else if (comp.type === 'BATTERY_9V') {
        valueText = '9.0V';
      } else if (comp.type === 'DC_POWER_SUPPLY') {
        valueText = `${(comp.props.supplyVoltage ?? 5).toFixed(1)}V`;
      } else if (comp.type === 'BATTERY_INDICATOR') {
        valueText = evaluateBatteryIndicator(comp, snapshot).formattedVoltage;
      }

      const pinCount = cat.pins.length;
      const leftCount = isLargeIc ? Math.ceil(pinCount / 2) : Math.min(1, pinCount);
      const rightCount = pinCount - leftCount;
      const rows = Math.max(1, leftCount, rightCount);
      const w = isLargeIc ? 168 : 114;
      const h = isLargeIc
        ? Math.max(82, rows * 22 + 28)
        : pinCount >= 3
        ? Math.max(68, rows * 26 + 24)
        : 64;

      const auto = autoPosByCompId.get(comp.id) ?? { x: 240, y: 180 };
      const baseX = typeof comp.props.schX === 'number' ? comp.props.schX : auto.x;
      const baseY = typeof comp.props.schY === 'number' ? comp.props.schY : auto.y;
      const liveDragging = draggingSym?.compId === comp.id ? draggingSym : null;
      const cx = liveDragging ? liveDragging.liveX : baseX;
      const cy = liveDragging ? liveDragging.liveY : baseY;

      const rotDeg = ((comp.props.schRot ?? 0) % 360 + 360) % 360;
      const rad = (rotDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const pinCoords: PlacedSymbolPin[] = [];
      cat.pins.forEach((pinDef, idx) => {
        const isLeft = isLargeIc ? idx < leftCount : idx === 0;
        const localIdx = isLeft ? idx : idx - leftCount;
        const totalOnSide = isLeft ? leftCount : Math.max(1, rightCount);
        const localY =
          totalOnSide === 1
            ? 0
            : -h / 2 + 22 + (localIdx / Math.max(1, totalOnSide - 1)) * (h - 44);
        const localX = isLeft ? -w / 2 - 22 : w / 2 + 22;
        const edgeLocalX = isLeft ? -w / 2 : w / 2;
        const edgeLocalY = localY;

        const worldPx = cx + localX * cos - localY * sin;
        const worldPy = cy + localX * sin + localY * cos;
        const worldEdgeX = cx + edgeLocalX * cos - edgeLocalY * sin;
        const worldEdgeY = cy + edgeLocalX * sin + edgeLocalY * cos;
        const baseOutX = isLeft ? -1 : 1;
        const outX = Math.round(baseOutX * cos);
        const outY = Math.round(baseOutX * sin);

        pinCoords.push({
          idx,
          name: pinDef.name,
          localX,
          localY,
          edgeLocalX,
          edgeLocalY,
          x: worldPx,
          y: worldPy,
          edgeX: worldEdgeX,
          edgeY: worldEdgeY,
          outX,
          outY,
          side: isLeft ? 'left' : 'right',
          hole: comp.pinHoles[idx] ?? '',
        });
      });

      return { comp, refDes, valueText, x: cx, y: cy, rotDeg, w, h, pinCoords };
    });

    // Identify nets attached to the currently selected component so clicking a part reveals ALL its wires in RED
    const selectedCompSym = symbols.find((s) => s.comp.id === selectedId) ?? null;
    const selectedCompNetIds = new Set<string>();
    if (selectedCompSym) {
      selectedCompSym.pinCoords.forEach((p) => {
        if (p.hole) selectedCompNetIds.add(getNetKey(p.hole));
      });
    }

    // Build electrical nets for schematic Manhattan routing
    // When a component or wire net is selected, always reveal its full connected path even if pins carry Net Labels!
    const netMap = new Map<
      string,
      Array<{
        x: number;
        y: number;
        hole: string;
        voltage: number | null;
        logic: string;
        pinTitle: string;
        compId: string;
      }>
    >();

    symbols.forEach((sym) => {
      sym.pinCoords.forEach((pin) => {
        if (!pin.hole) return;
        const nk = getNetKey(pin.hole);
        const forceShow = selectedCompNetIds.has(nk) || selectedWireNetId === nk;
        if (hideLabeledWires && labelByHole.has(pin.hole) && !forceShow) return;
        const st = snapshot.holes[pin.hole];
        const list = netMap.get(nk) ?? [];
        list.push({
          x: pin.x,
          y: pin.y,
          hole: pin.hole,
          voltage: st?.voltage ?? null,
          logic: st?.logic ?? 'FLOATING',
          pinTitle: `${sym.refDes}:${pin.idx + 1} (${pin.name})`,
          compId: sym.comp.id,
        });
        netMap.set(nk, list);
      });
    });

    const routedNets: Array<{
      netId: string;
      color: string;
      label: string;
      wireId?: string;
      paths: string[];
      junctions: Array<{ x: number; y: number }>;
      endpoints: Array<{ x: number; y: number; hole: string; pinTitle: string; compId: string }>;
    }> = [];

    let netIdx = 0;
    netMap.forEach((pins, netId) => {
      if (pins.length < 2) return;
      netIdx++;
      const sampleV = pins.find((p) => p.voltage !== null)?.voltage ?? null;
      const isGnd = sampleV !== null && Math.abs(sampleV) < 0.35;
      const isHigh = sampleV !== null && sampleV >= 2.2;
      const wireMatch = wires.find(
        (w) => getNetKey(w.fromHole) === netId || getNetKey(w.toHole) === netId
      );
      const labelMatch = pins
        .map((p) => labelByHole.get(p.hole)?.name)
        .find((n): n is string => Boolean(n));
      const color = isGnd
        ? palette.wireGnd
        : isHigh
        ? palette.wireHigh
        : proteusTheme === 'proteus'
        ? palette.wireDefault
        : wireMatch?.color ?? palette.wireDefault;
      const label =
        labelMatch ||
        wireMatch?.label ||
        (isGnd ? 'GND' : sampleV !== null ? `${sampleV.toFixed(1)}V` : `N${netIdx}`);

      const sorted = [...pins].sort((a, b) => a.x - b.x || a.y - b.y);
      const trunkX = Math.round((sorted[0].x + sorted[sorted.length - 1].x) / 2) + ((netIdx % 5) - 2) * 10;
      const paths: string[] = [];
      const junctions: Array<{ x: number; y: number }> = [];

      sorted.forEach((pt, idx) => {
        paths.push(`M ${pt.x} ${pt.y} L ${trunkX} ${pt.y}`);
        if (idx > 0) {
          paths.push(`M ${trunkX} ${sorted[idx - 1].y} L ${trunkX} ${pt.y}`);
        }
        if (sorted.length > 2 && idx > 0 && idx < sorted.length - 1) {
          junctions.push({ x: trunkX, y: pt.y });
        }
      });

      routedNets.push({
        netId,
        color,
        label,
        wireId: wireMatch?.id,
        paths,
        junctions,
        endpoints: sorted.map((p) => ({
          x: p.x,
          y: p.y,
          hole: p.hole,
          pinTitle: p.pinTitle,
          compId: p.compId,
        })),
      });
    });

    const freqProbes = components.filter((c) => c.type === 'FREQ_COUNTER');
    const pinByNet = new Map<string, { x: number; y: number; hole: string }>();
    symbols.forEach((sym) => {
      sym.pinCoords.forEach((p) => {
        if (!p.hole) return;
        const nk = getNetKey(p.hole);
        if (!pinByNet.has(nk)) {
          pinByNet.set(nk, { x: p.x, y: p.y, hole: p.hole });
        }
      });
    });
    const freqProbePins: Array<{ probeId: string; x: number; y: number; hole: string }> = [];
    freqProbes.forEach((fp, idx) => {
      const hole = fp.pinHoles[0] ?? fp.anchorHole;
      const netPin = hole ? pinByNet.get(getNetKey(hole)) : undefined;
      if (netPin) {
        freqProbePins.push({ probeId: fp.id, x: netPin.x, y: netPin.y, hole });
      } else {
        freqProbePins.push({ probeId: fp.id, x: 96 + idx * 140, y: 42, hole });
      }
    });

    const maxRight = Math.max(1280, symbols.reduce((acc, s) => Math.max(acc, s.x + s.w / 2 + 160), 1280));
    const maxBottom = Math.max(760, symbols.reduce((acc, s) => Math.max(acc, s.y + s.h / 2 + 120), 760));
    return {
      symbols,
      routedNets,
      freqProbePins,
      selectedCompSym,
      selectedCompNetIds,
      width: maxRight,
      height: maxBottom,
    };
  }, [
    components,
    wires,
    netLabels,
    solderBridges,
    protoConfig,
    trackCuts,
    snapshot.holes,
    boardCount,
    bridgePowerRails,
    draggingSym,
    hideLabeledWires,
    labelByHole,
    palette,
    proteusTheme,
    selectedId,
    selectedWireNetId,
  ]);

  const handlePinClick = (e: React.MouseEvent, sym: PlacedSymbol, pin: PlacedSymbolPin) => {
    e.stopPropagation();
    if (!pin.hole) return;

    if (toolMode === 'label') {
      const existing = labelByHole.get(pin.hole);
      const targetName = activeNetLabelName.trim();
      if (existing && existing.name.toUpperCase() === targetName.toUpperCase()) {
        onRemoveNetLabel(pin.hole);
      } else if (targetName) {
        onSetNetLabel(pin.hole, targetName);
      } else {
        setModalLabelInput(existing?.name ?? 'NET1');
        setLabelModalTarget({ holeId: pin.hole, pinTitle: `${sym.refDes}.${pin.name}` });
      }
      return;
    }

    if (toolMode === 'wire') {
      if (!wireStartPin) {
        setWireStartPin({
          hole: pin.hole,
          x: pin.x,
          y: pin.y,
          label: `${sym.refDes}.${pin.name}`,
        });
      } else if (wireStartPin.hole !== pin.hole) {
        onAddWire(wireStartPin.hole, pin.hole, activeWireColor);
        setWireStartPin(null);
      } else {
        setWireStartPin(null);
      }
      return;
    }

    if (toolMode === 'delete') {
      if (labelByHole.has(pin.hole)) {
        onRemoveNetLabel(pin.hole);
      }
      return;
    }

    // Default in select mode: open quick Net Label popover on double click or select parent comp
    setSelectedWireNetId(null);
    onSelect(sym.comp.id);
  };

  const handlePinDoubleClick = (e: React.MouseEvent, sym: PlacedSymbol, pin: PlacedSymbolPin) => {
    e.stopPropagation();
    if (!pin.hole) return;
    const existing = labelByHole.get(pin.hole);
    setModalLabelInput(existing?.name ?? activeNetLabelName ?? 'CLK');
    setLabelModalTarget({ holeId: pin.hole, pinTitle: `${sym.refDes}.${pin.name}` });
  };

  const handleSymbolPointerDown = (e: React.PointerEvent, sym: PlacedSymbol) => {
    if (toolMode !== 'select') return;
    e.stopPropagation();
    setSelectedWireNetId(null);
    onSelect(sym.comp.id);
    setDraggingSym({
      compId: sym.comp.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: sym.x,
      origY: sym.y,
      liveX: sym.x,
      liveY: sym.y,
      moved: false,
    });
  };

  const handleCanvasPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button, input')) return;

    if (toolMode === 'place' && pendingPlaceType) {
      const svgPt = clientToSvg(e.clientX, e.clientY);
      if (svgPt) {
        onPlaceComponentAtSchematic(pendingPlaceType, snapToSchGrid(svgPt.x), snapToSchGrid(svgPt.y));
      }
      return;
    }

    panDragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    if (toolMode === 'wire' || toolMode === 'place') {
      const pt = clientToSvg(e.clientX, e.clientY);
      if (pt) setHoverSvgPt(pt);
    }

    if (draggingSym) {
      const dx = (e.clientX - draggingSym.startClientX) / zoom;
      const dy = (e.clientY - draggingSym.startClientY) / zoom;
      const moved = draggingSym.moved || Math.hypot(dx, dy) > 4;
      setDraggingSym((prev) =>
        prev
          ? {
              ...prev,
              liveX: snapToSchGrid(prev.origX + dx),
              liveY: snapToSchGrid(prev.origY + dy),
              moved,
            }
          : null
      );
      return;
    }

    if (panDragRef.current) {
      setPan({
        x: panDragRef.current.px + (e.clientX - panDragRef.current.x),
        y: panDragRef.current.py + (e.clientY - panDragRef.current.y),
      });
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent) => {
    if (draggingSym) {
      const symComp = components.find((c) => c.id === draggingSym.compId);
      if (draggingSym.moved) {
        onUpdateCompProps(draggingSym.compId, {
          schX: draggingSym.liveX,
          schY: draggingSym.liveY,
        });
      } else if (symComp) {
        // Quick single tap without drag toggles interactive switches/buttons/supplies right inside Proteus!
        if (
          symComp.type === 'PUSH_BUTTON' ||
          symComp.type === 'SLIDE_SWITCH' ||
          symComp.type === 'TOGGLE_SWITCH' ||
          symComp.type === 'ROCKER_SWITCH' ||
          symComp.type === 'ROTARY_SWITCH' ||
          symComp.type === 'BATTERY_9V' ||
          symComp.type === 'DC_POWER_SUPPLY'
        ) {
          onToggleComponentInteraction(symComp.id);
        }
      }
      setDraggingSym(null);
    }
    if (
      panDragRef.current &&
      Math.hypot(e.clientX - panDragRef.current.x, e.clientY - panDragRef.current.y) < 4 &&
      !(e.target as HTMLElement).closest('g, button, input')
    ) {
      setSelectedWireNetId(null);
      onSelect(null);
    }
    panDragRef.current = null;
  };

  const handleRotateSelectedSchematic = () => {
    if (!selectedId) return;
    const comp = components.find((c) => c.id === selectedId);
    if (!comp) return;
    const nextRot = ((comp.props.schRot ?? 0) + 90) % 360;
    onUpdateCompProps(comp.id, { schRot: nextRot });
  };

  const handleAutoArrange = () => {
    components.forEach((comp) => {
      if (comp.props.schX !== undefined || comp.props.schY !== undefined || comp.props.schRot) {
        onUpdateCompProps(comp.id, { schX: undefined, schY: undefined, schRot: 0 });
      }
    });
    setPan({ x: 0, y: 0 });
    setZoom(1);
  };

  const handleExportSchematicPng = async () => {
    if (!svgRef.current) return;
    setExportingFormat('png');
    try {
      const res = await exportSvgElementToHighResPng(svgRef.current, 2880);
      downloadPngBlob(res.blob, `${projectName}-schematic`);
    } finally {
      setExportingFormat(null);
    }
  };

  const handleExportSchematicPdf = async () => {
    if (!svgRef.current) return;
    setExportingFormat('pdf');
    try {
      const svgEl = svgRef.current;
      const vb = svgEl.viewBox.baseVal;
      const outW = Math.round((vb?.width || 1280) * 2);
      const outH = Math.round((vb?.height || 760) * 2);
      const clone = svgEl.cloneNode(true) as SVGSVGElement;
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      clone.setAttribute('width', String(outW));
      clone.setAttribute('height', String(outH));
      const serialized = new XMLSerializer().serializeToString(clone);
      const url = URL.createObjectURL(new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' }));
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const i = new Image();
          i.onload = () => resolve(i);
          i.onerror = () => reject(new Error('SVG rasterize failed'));
          i.src = url;
        });
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = palette.bg;
          ctx.fillRect(0, 0, outW, outH);
          ctx.drawImage(img, 0, 0, outW, outH);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.94);
          const pdfBlob = buildImagePdfBlob(dataUrl, outW, outH);
          downloadBlob(pdfBlob, `${slugifyFilename(projectName)}-schematic.pdf`);
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden select-none transition-colors"
      style={{ backgroundColor: palette.bg }}
      onPointerDown={handleCanvasPointerDown}
      onPointerMove={handleCanvasPointerMove}
      onPointerUp={handleCanvasPointerUp}
      onPointerCancel={handleCanvasPointerUp}
    >
      {/* Top Proteus CAD Toolbar */}
      <div className="pointer-events-none absolute top-2 sm:top-3 inset-x-2 sm:inset-x-3 z-20 flex flex-col gap-1.5 items-start">
        <div className="pointer-events-auto max-w-full overflow-x-auto no-scrollbar flex items-center gap-1 rounded-xl studio-surface px-2 py-1.5 text-xs shadow-xl">
          <span className="font-semibold text-amber-600 dark:text-amber-300 px-1.5 whitespace-nowrap">Proteus ISIS</span>
          <span className="font-mono-tech text-[11px] text-[var(--text-secondary)] pr-1.5 border-r border-[var(--border-subtle)] whitespace-nowrap hidden sm:inline">
            {layout.symbols.length} Parts · {netLabels.length} Labels
          </span>

          <button
            type="button"
            onClick={() => onChangeToolMode('select')}
            className={`min-h-[30px] px-2 rounded-lg flex items-center gap-1 font-medium whitespace-nowrap ${
              toolMode === 'select' ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)] hover:bg-slate-500/15'
            }`}
            title="Move / Drag Symbols & Click Switches"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            <span>Move</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeToolMode('wire')}
            className={`min-h-[30px] px-2 rounded-lg flex items-center gap-1 font-medium whitespace-nowrap ${
              toolMode === 'wire' ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)] hover:bg-slate-500/15'
            }`}
            title="Wire Pin-to-Pin in Proteus Schematic"
          >
            <Cable className="w-3.5 h-3.5" />
            <span>Wire</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeToolMode(toolMode === 'label' ? 'select' : 'label')}
            className={`min-h-[30px] px-2 rounded-lg flex items-center gap-1 font-medium whitespace-nowrap ${
              toolMode === 'label' ? 'studio-accent-btn font-semibold' : 'text-[var(--accent-primary)] hover:bg-slate-500/15'
            }`}
            title="Net Label Tool (LBL) — Stamp Labels on Pins to Connect Wirelessly"
          >
            <Tag className="w-3.5 h-3.5" />
            <span>Label (LBL)</span>
          </button>

          {selectedId && components.some((c) => c.id === selectedId) && (
            <button
              type="button"
              onClick={handleRotateSelectedSchematic}
              className="min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-amber-600 dark:text-amber-300 hover:bg-slate-500/15 whitespace-nowrap"
              title="Rotate Schematic Symbol 90°"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Rotate 90°</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onChangeToolMode(toolMode === 'delete' ? 'select' : 'delete')}
            className={`min-h-[30px] px-2 rounded-lg flex items-center gap-1 font-medium whitespace-nowrap ${
              toolMode === 'delete' ? 'bg-red-500 text-white' : 'text-[var(--text-secondary)] hover:text-red-500 hover:bg-slate-500/15'
            }`}
            title="Delete Component, Wire or Label"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-4 bg-[var(--border-subtle)] mx-0.5 shrink-0" />

          <button
            type="button"
            onClick={() => setHideLabeledWires((v) => !v)}
            className={`min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
              hideLabeledWires ? 'bg-cyan-500/20 text-cyan-700 dark:text-cyan-300 border border-cyan-500/40' : 'text-[var(--text-secondary)] hover:bg-slate-500/15'
            }`}
            title="Hide crossing wires on pins that already use Net Labels (Proteus Style)"
          >
            {hideLabeledWires ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Clean Nets</span>
          </button>

          <button
            type="button"
            onClick={handleAutoArrange}
            className="min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-[11px] text-[var(--text-secondary)] hover:bg-slate-500/15 whitespace-nowrap"
            title="Auto-Arrange Schematic Sheet"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Auto Layout</span>
          </button>

          <button
            type="button"
            onClick={() => setShowLiveProbes((v) => !v)}
            className={`min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-[11px] font-medium whitespace-nowrap ${
              showLiveProbes ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40' : 'text-[var(--text-secondary)] hover:bg-slate-500/15'
            }`}
            title="Show live 0/1 logic probes & animated current flow"
          >
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
            <span className="hidden sm:inline">Live 0/1 & Flow</span>
          </button>

          <button
            type="button"
            onClick={() => setProteusTheme((t) => (t === 'proteus' ? 'dark' : 'proteus'))}
            className="min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-300 hover:bg-slate-500/15 whitespace-nowrap"
            title="Switch Proteus Classic Paper / Dark Blueprint Theme"
          >
            {proteusTheme === 'proteus' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{proteusTheme === 'proteus' ? 'Paper' : 'Dark'}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleExportSchematicPng()}
            className="min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-300 hover:bg-slate-500/15 whitespace-nowrap"
            title="Export High-Resolution Schematic PNG"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingFormat === 'png' ? '...' : 'PNG'}</span>
          </button>

          <button
            type="button"
            disabled={exportingFormat !== null}
            onClick={() => void handleExportSchematicPdf()}
            className="min-h-[30px] px-2 rounded-lg flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-300 hover:bg-slate-500/15 whitespace-nowrap"
            title="Export Schematic as Printable PDF"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{exportingFormat === 'pdf' ? '...' : 'PDF'}</span>
          </button>
        </div>

        {/* Active Label Picker Bar when LBL Tool is Active */}
        {toolMode === 'label' && (
          <div className="pointer-events-auto max-w-full overflow-x-auto no-scrollbar flex items-center gap-1.5 rounded-xl studio-surface border border-cyan-500/50 px-2.5 py-1.5 text-xs shadow-xl">
            <span className="text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 whitespace-nowrap">LBL Name:</span>
            <input
              type="text"
              maxLength={12}
              value={activeNetLabelName}
              onChange={(e) => onChangeActiveNetLabelName(e.target.value.toUpperCase())}
              placeholder="e.g. CLK"
              className="w-24 rounded-lg studio-inset px-2 py-1 font-mono-tech text-xs focus:outline-none focus:border-cyan-400"
            />
            {QUICK_LABEL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeActiveNetLabelName(preset)}
                className={`px-2 py-1 rounded-md font-mono-tech text-[11px] font-semibold whitespace-nowrap ${
                  activeNetLabelName.toUpperCase() === preset
                    ? 'studio-accent-btn'
                    : 'studio-elevated'
                }`}
              >
                {preset}
              </button>
            ))}
            <span className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap pl-1">
              Tap any pin to stamp/toggle label
            </span>
          </div>
        )}

        {/* Placement Helper Banner inside Proteus */}
        {toolMode === 'place' && pendingPlaceType && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl studio-surface border border-amber-500/50 px-3 py-1.5 text-xs shadow-lg">
            <span>
              Tap Proteus sheet to place <strong className="text-amber-600 dark:text-amber-400">{COMPONENT_CATALOG[pendingPlaceType].name}</strong>
            </span>
            <button
              type="button"
              onClick={onCancelPlace}
              className="px-2 py-0.5 rounded studio-elevated"
            >
              Cancel
            </button>
          </div>
        )}

        {toolMode === 'wire' && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-xl studio-surface px-3 py-1 text-[11px] shadow">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: activeWireColor }} />
            <span>
              {wireStartPin
                ? `From ${wireStartPin.label} → Tap target pin to wire`
                : 'Tap any two component pins to draw a wire'}
            </span>
            {wireStartPin && (
              <button
                type="button"
                onClick={() => setWireStartPin(null)}
                className="px-1.5 py-0.5 rounded studio-elevated"
              >
                Cancel
              </button>
            )}
          </div>
        )}
      </div>

      {/* Empty Sheet Prompt */}
      {layout.symbols.length === 0 && toolMode !== 'place' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 text-center">
          <div className="rounded-2xl studio-surface px-5 py-4 text-sm max-w-md shadow-xl">
            <div className="font-semibold mb-1">Proteus Schematic Workspace Ready</div>
            <div className="text-xs text-[var(--text-secondary)]">
              Open the Components drawer to place ICs, switches, resistors, and LEDs directly onto the Proteus sheet, wire pins, or stamp Net Labels (VCC, GND, CLK).
            </div>
          </div>
        </div>
      )}

      {/* Main Proteus CAD SVG Canvas */}
      <div
        className="w-full h-full flex items-center justify-center origin-center"
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          className="w-full h-full max-w-[1440px]"
        >
          <defs>
            <pattern id="proteusDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="10" cy="10" r="1.05" fill={palette.gridDot} />
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke={palette.gridMajor} strokeWidth="0.6" />
            </pattern>
          </defs>

          <rect width={layout.width} height={layout.height} fill="url(#proteusDots)" />
          {/* Proteus Drawing Frame & Title Block */}
          <rect
            x={16}
            y={16}
            width={layout.width - 32}
            height={layout.height - 32}
            fill="none"
            stroke={palette.sheetBorder}
            strokeWidth={1.5}
          />
          <g transform={`translate(${layout.width - 260}, ${layout.height - 54})`}>
            <rect width={244} height={38} fill={palette.bg} stroke={palette.sheetBorder} strokeWidth={1.2} />
            <text x={8} y={15} fill={palette.refText} fontSize={10} fontWeight={700} fontFamily="monospace">
              PROTOLAB · PROTEUS ISIS CAPTURE
            </text>
            <text x={8} y={29} fill={palette.valText} fontSize={9} fontFamily="monospace">
              LIVE LOGIC PROBES: ■ HIGH (5V)  ■ LOW (0V)
            </text>
          </g>

          {/* Orthogonal Routed Wires (sorted so highlighted wires draw on top) */}
          {[...layout.routedNets]
            .sort((a, b) => {
              const aPri = layout.selectedCompNetIds.has(a.netId) || selectedWireNetId === a.netId ? 1 : 0;
              const bPri = layout.selectedCompNetIds.has(b.netId) || selectedWireNetId === b.netId ? 1 : 0;
              return aPri - bPri;
            })
            .map((net) => {
              const isCompConnected = layout.selectedCompNetIds.has(net.netId);
              const isSelectedPath = selectedWireNetId === net.netId;
              const isDimmed =
                (layout.selectedCompNetIds.size > 0 && !isCompConnected) ||
                (selectedWireNetId !== null && !isSelectedPath);
              const strokeColor = isCompConnected
                ? '#EF4444'
                : isSelectedPath
                ? '#F59E0B'
                : net.color;
              const strokeW = isCompConnected ? 3.8 : isSelectedPath ? 4.2 : 2.2;

              return (
                <g
                  key={net.netId}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (toolMode === 'delete' && net.wireId) {
                      onDeleteWire(net.wireId);
                      if (selectedWireNetId === net.netId) setSelectedWireNetId(null);
                      return;
                    }
                    setSelectedWireNetId((prev) => (prev === net.netId ? null : net.netId));
                    if (net.wireId) {
                      onSelect(net.wireId);
                    } else {
                      onSelect(null);
                    }
                  }}
                  className="cursor-pointer"
                >
                  {net.paths.map((d, i) => (
                    <g key={i}>
                      {/* Generous invisible hit path for mouse & touch */}
                      <path d={d} fill="none" stroke="transparent" strokeWidth={14} strokeLinecap="round" />
                      {(isCompConnected || isSelectedPath) && (
                        <path
                          d={d}
                          fill="none"
                          stroke={isCompConnected ? '#EF4444' : '#F59E0B'}
                          strokeWidth={8.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeOpacity={0.26}
                        />
                      )}
                      <path
                        d={d}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={strokeW}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeOpacity={isDimmed ? 0.35 : 0.96}
                      />
                      {showLiveProbes && !isDimmed && (net.color === '#EF4444' || net.color === '#F59E0B' || net.color === '#10B981' || net.color === '#06B6D4') && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#38BDF8"
                          strokeWidth={1.6}
                          strokeDasharray="4 10"
                          strokeLinecap="round"
                          strokeOpacity={0.75}
                        >
                          <animate
                            attributeName="stroke-dashoffset"
                            from="28"
                            to="0"
                            dur="1.1s"
                            repeatCount="indefinite"
                          />
                        </path>
                      )}
                      {isSelectedPath && (
                        <path
                          d={d}
                          fill="none"
                          stroke="#FEF08A"
                          strokeWidth={1.6}
                          strokeDasharray="6 6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      )}
                    </g>
                  ))}
                  {net.junctions.map((j, i) => (
                    <circle
                      key={`j-${i}`}
                      cx={j.x}
                      cy={j.y}
                      r={isCompConnected || isSelectedPath ? 5.4 : 4.2}
                      fill={strokeColor}
                      fillOpacity={isDimmed ? 0.4 : 1}
                    />
                  ))}
                  {(isCompConnected || isSelectedPath) &&
                    net.endpoints.map((ep, i) => (
                      <circle
                        key={`ep-${i}`}
                        cx={ep.x}
                        cy={ep.y}
                        r={8}
                        fill="none"
                        stroke={isCompConnected ? '#EF4444' : '#F59E0B'}
                        strokeWidth={2.2}
                      />
                    ))}
                </g>
              );
            })}

          {/* Interactive Wire Preview */}
          {toolMode === 'wire' && wireStartPin && hoverSvgPt && (
            <path
              d={`M ${wireStartPin.x} ${wireStartPin.y} L ${(wireStartPin.x + hoverSvgPt.x) / 2} ${wireStartPin.y} L ${(wireStartPin.x + hoverSvgPt.x) / 2} ${hoverSvgPt.y} L ${hoverSvgPt.x} ${hoverSvgPt.y}`}
              fill="none"
              stroke={activeWireColor}
              strokeWidth={2.2}
              strokeDasharray="6 4"
            />
          )}

          {/* Place Mode Ghost Cursor */}
          {toolMode === 'place' && pendingPlaceType && hoverSvgPt && (
            <rect
              x={snapToSchGrid(hoverSvgPt.x) - 55}
              y={snapToSchGrid(hoverSvgPt.y) - 32}
              width={110}
              height={64}
              rx={6}
              fill="none"
              stroke="#F59E0B"
              strokeWidth={2}
              strokeDasharray="5 4"
            />
          )}

          {/* Component Schematic Symbols */}
          {layout.symbols.map((sym) => {
            const { comp, refDes, valueText, x, y, rotDeg, w, h, pinCoords } = sym;
            const isSel = selectedId === comp.id;
            const cat = getCatalogForComponent(comp);
            const isIc = cat.isDipIc || cat.category === 'mcu' || comp.type === 'SEVEN_SEG';
            const ledState = snapshot.leds[comp.id];
            const segState = snapshot.sevenSegs[comp.id];
            const ledVisual = comp.type === 'LED' ? getEffectiveLedVisual(comp.props) : null;

            const isSwitch =
              comp.type === 'PUSH_BUTTON' ||
              comp.type === 'SLIDE_SWITCH' ||
              comp.type === 'TOGGLE_SWITCH' ||
              comp.type === 'ROCKER_SWITCH';

            const switchClosed =
              comp.type === 'PUSH_BUTTON'
                ? Boolean(comp.props.pressed || comp.props.latched)
                : comp.type === 'ROCKER_SWITCH'
                ? comp.props.switchClosed !== false
                : (comp.props.switchPos ?? 'left') === 'right';

            return (
              <g
                key={comp.id}
                onPointerDown={(e) => handleSymbolPointerDown(e, sym)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (toolMode === 'delete') {
                    onDeleteComponent(comp.id);
                    return;
                  }
                  setSelectedWireNetId(null);
                  onSelect(comp.id);
                }}
                className="cursor-pointer"
              >
                {/* Rotated Body & Pin Stubs around (x, y) */}
                <g transform={`translate(${x}, ${y}) rotate(${rotDeg})`}>
                  {/* Pin leads, Pin Connection Numbers (on ALL components), and inner pin names */}
                  {pinCoords.map((p) => (
                    <g key={p.idx}>
                      <line
                        x1={p.localX}
                        y1={p.localY}
                        x2={p.edgeLocalX}
                        y2={p.edgeLocalY}
                        stroke={palette.pinLine}
                        strokeWidth={2}
                      />
                      {/* Connection / Pin Number on EVERY component pin */}
                      <text
                        x={p.side === 'left' ? p.edgeLocalX - 5 : p.edgeLocalX + 5}
                        y={p.localY - 4}
                        textAnchor={p.side === 'left' ? 'end' : 'start'}
                        fill={palette.valText}
                        fontSize={9}
                        fontWeight={700}
                        fontFamily="monospace"
                      >
                        {p.idx + 1}
                      </text>
                      {/* Inner Pin Role / Name */}
                      {(isIc || cat.pins.length > 2 || comp.type === 'LED' || comp.type.startsWith('DIODE_') || comp.type === 'BATTERY_9V' || comp.type === 'DC_POWER_SUPPLY' || comp.type === 'BATTERY_INDICATOR' || comp.type === 'CAP_ELECTROLYTIC') && (
                        <text
                          x={p.side === 'left' ? p.edgeLocalX + 5 : p.edgeLocalX - 5}
                          y={p.localY + 3.5}
                          textAnchor={p.side === 'left' ? 'start' : 'end'}
                          fill={palette.pinText}
                          fontSize={isIc ? 10 : 8.5}
                          fontWeight={600}
                          fontFamily="monospace"
                        >
                          {p.name}
                        </text>
                      )}
                    </g>
                  ))}

                  {/* Symbol Body Geometry */}
                  {comp.type === 'SEVEN_SEG' ? (
                    <g>
                      <rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        rx={4}
                        fill="#111827"
                        stroke={isSel ? palette.selectStroke : palette.icStroke}
                        strokeWidth={isSel ? 2.6 : 1.8}
                      />
                      {/* Live 7-Segment Display Preview */}
                      <g transform="translate(0, 6)">
                        {[
                          ['a', -14, -26, 28, 5],
                          ['b', 14, -21, 5, 22],
                          ['c', 14, 5, 5, 22],
                          ['d', -14, 26, 28, 5],
                          ['e', -19, 5, 5, 22],
                          ['f', -19, -21, 5, 22],
                          ['g', -14, 0, 28, 5],
                        ].map(([k, sx, sy, sw, sh]) => {
                          const on = segState?.segments?.[k as keyof typeof segState.segments];
                          return (
                            <rect
                              key={String(k)}
                              x={Number(sx)}
                              y={Number(sy)}
                              width={Number(sw)}
                              height={Number(sh)}
                              rx={2}
                              fill={on ? '#EF4444' : '#334155'}
                            />
                          );
                        })}
                      </g>
                    </g>
                  ) : isIc ? (
                    <g>
                      <rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        rx={3}
                        fill={palette.icFill}
                        stroke={isSel ? palette.selectStroke : palette.icStroke}
                        strokeWidth={isSel ? 2.8 : 1.8}
                      />
                      {/* Pin-1 IC notch */}
                      <path
                        d={`M -10 ${-h / 2} A 10 10 0 0 0 10 ${-h / 2}`}
                        fill="none"
                        stroke={palette.icStroke}
                        strokeWidth={1.6}
                      />
                    </g>
                  ) : comp.type === 'RESISTOR' || comp.type === 'POTENTIOMETER' || comp.type === 'LDR' || comp.type === 'THERMISTOR' ? (
                    <g>
                      <rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        rx={6}
                        fill="transparent"
                        stroke={isSel ? palette.selectStroke : 'transparent'}
                        strokeWidth={2}
                      />
                      <line x1={-w / 2} y1={0} x2={-36} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <line x1={36} y1={0} x2={w / 2} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <path
                        d="M -36 0 L -28 -10 L -16 10 L -4 -10 L 8 10 L 20 -10 L 28 10 L 36 0"
                        fill="none"
                        stroke={palette.ink}
                        strokeWidth={2.5}
                        strokeLinejoin="round"
                      />
                    </g>
                  ) : comp.type.startsWith('CAP_') ? (
                    <g>
                      <rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        rx={6}
                        fill="transparent"
                        stroke={isSel ? palette.selectStroke : 'transparent'}
                        strokeWidth={2}
                      />
                      <line x1={-w / 2} y1={0} x2={-6} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <line x1={-6} y1={-15} x2={-6} y2={15} stroke={palette.ink} strokeWidth={3} />
                      {comp.type === 'CAP_ELECTROLYTIC' ? (
                        <path d="M 8 -15 Q 2 0 8 15" fill="none" stroke={palette.ink} strokeWidth={3} />
                      ) : (
                        <line x1={6} y1={-15} x2={6} y2={15} stroke={palette.ink} strokeWidth={3} />
                      )}
                      <line x1={6} y1={0} x2={w / 2} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                    </g>
                  ) : comp.type === 'LED' || comp.type.startsWith('DIODE_') ? (
                    <g>
                      <rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        rx={6}
                        fill="transparent"
                        stroke={isSel ? palette.selectStroke : 'transparent'}
                        strokeWidth={2}
                      />
                      <line x1={-w / 2} y1={0} x2={-16} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <line x1={14} y1={0} x2={w / 2} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <polygon
                        points="-16,-14 -16,14 14,0"
                        fill={
                          comp.type === 'LED'
                            ? ledState?.lit
                              ? ledVisual?.glow ?? '#F87171'
                              : palette.bodyFill
                            : palette.bodyFill
                        }
                        stroke={palette.ink}
                        strokeWidth={2}
                      />
                      <line x1={14} y1={-14} x2={14} y2={14} stroke={palette.ink} strokeWidth={2.8} />
                      {comp.type === 'LED' && (
                        <>
                          <line x1={4} y1={-16} x2={14} y2={-26} stroke={palette.ink} strokeWidth={1.6} />
                          <line x1={12} y1={-12} x2={22} y2={-22} stroke={palette.ink} strokeWidth={1.6} />
                        </>
                      )}
                    </g>
                  ) : isSwitch ? (
                    <g>
                      <rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        rx={6}
                        fill={palette.bodyFill}
                        stroke={isSel ? palette.selectStroke : palette.icStroke}
                        strokeWidth={isSel ? 2.4 : 1.4}
                      />
                      <line x1={-w / 2} y1={0} x2={-20} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <line x1={20} y1={0} x2={w / 2} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <circle cx={-20} cy={0} r={3.5} fill={palette.ink} />
                      <circle cx={20} cy={0} r={3.5} fill={palette.ink} />
                      <line
                        x1={-20}
                        y1={0}
                        x2={20}
                        y2={switchClosed ? 0 : -15}
                        stroke={switchClosed ? '#16A34A' : palette.ink}
                        strokeWidth={2.8}
                        strokeLinecap="round"
                      />
                    </g>
                  ) : comp.type === 'BATTERY_INDICATOR' ? (
                    (() => {
                      const batSt = evaluateBatteryIndicator(comp, snapshot);
                      return (
                        <g>
                          <rect
                            x={-w / 2}
                            y={-h / 2}
                            width={w}
                            height={h}
                            rx={6}
                            fill="#0F172A"
                            stroke={isSel ? palette.selectStroke : batSt.isLowPower ? '#EF4444' : '#06B6D4'}
                            strokeWidth={isSel ? 2.6 : 1.8}
                          />
                          <text
                            x={0}
                            y={-8}
                            textAnchor="middle"
                            fill="#94A3B8"
                            fontSize={8}
                            fontWeight={700}
                            fontFamily="monospace"
                          >
                            BATT VOLT
                          </text>
                          <text
                            x={0}
                            y={7}
                            textAnchor="middle"
                            fill={!batSt.connected ? '#64748B' : batSt.isLowPower ? '#FCA5A5' : '#38BDF8'}
                            fontSize={12.5}
                            fontWeight={700}
                            fontFamily="monospace"
                          >
                            {batSt.formattedVoltage}
                          </text>
                          <circle
                            cx={-10}
                            cy={19}
                            r={4}
                            fill={batSt.isLowPower ? '#EF4444' : '#3F1D20'}
                          />
                          <text
                            x={4}
                            y={22}
                            textAnchor="start"
                            fill={batSt.isLowPower ? '#EF4444' : '#10B981'}
                            fontSize={8}
                            fontWeight={700}
                            fontFamily="monospace"
                          >
                            {batSt.isLowPower ? 'LOW' : batSt.connected ? 'OK' : '--'}
                          </text>
                        </g>
                      );
                    })()
                  ) : comp.type === 'TRANSISTOR_NPN' || comp.type === 'TRANSISTOR_PNP' ? (
                    <g>
                      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={6} fill={palette.bodyFill} stroke={isSel ? palette.selectStroke : 'transparent'} strokeWidth={2} />
                      <circle cx={0} cy={0} r={20} fill="none" stroke={palette.ink} strokeWidth={1.8} />
                      <line x1={-22} y1={0} x2={-6} y2={0} stroke={palette.ink} strokeWidth={2.2} />
                      <line x1={-6} y1={-13} x2={-6} y2={13} stroke={palette.ink} strokeWidth={3} />
                      <line x1={-6} y1={-6} x2={12} y2={-16} stroke={palette.ink} strokeWidth={2.2} />
                      <line x1={-6} y1={6} x2={12} y2={16} stroke={palette.ink} strokeWidth={2.2} />
                      <polygon
                        points={comp.type === 'TRANSISTOR_NPN' ? '12,16 3,15 8,8' : '-6,-6 3,-7 -2,-14'}
                        fill={palette.ink}
                      />
                    </g>
                  ) : comp.type === 'MOSFET_N' || comp.type === 'SCR_TRIAC' ? (
                    <g>
                      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={6} fill={palette.bodyFill} stroke={isSel ? palette.selectStroke : 'transparent'} strokeWidth={2} />
                      <circle cx={0} cy={0} r={20} fill="none" stroke={palette.ink} strokeWidth={1.8} />
                      <line x1={-22} y1={6} x2={-9} y2={6} stroke={palette.ink} strokeWidth={2} />
                      <line x1={-9} y1={-12} x2={-9} y2={12} stroke={palette.ink} strokeWidth={2.4} />
                      <line x1={-4} y1={-13} x2={-4} y2={-5} stroke={palette.ink} strokeWidth={2.6} />
                      <line x1={-4} y1={-3} x2={-4} y2={3} stroke={palette.ink} strokeWidth={2.6} />
                      <line x1={-4} y1={5} x2={-4} y2={13} stroke={palette.ink} strokeWidth={2.6} />
                      <line x1={-4} y1={-9} x2={14} y2={-9} stroke={palette.ink} strokeWidth={2} />
                      <line x1={-4} y1={9} x2={14} y2={9} stroke={palette.ink} strokeWidth={2} />
                    </g>
                  ) : comp.type === 'FUSE_GLASS' ? (
                    <g>
                      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={6} fill="transparent" stroke={isSel ? palette.selectStroke : 'transparent'} strokeWidth={2} />
                      <line x1={-w / 2} y1={0} x2={-22} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <line x1={22} y1={0} x2={w / 2} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <rect x={-22} y={-8} width={44} height={16} rx={3} fill={palette.bodyFill} stroke={snapshot.proteusPartStates?.[comp.id]?.blown ? '#EF4444' : palette.ink} strokeWidth={1.8} />
                      <path d="M -22 0 Q -11 -10 0 0 Q 11 10 22 0" fill="none" stroke={snapshot.proteusPartStates?.[comp.id]?.blown ? '#EF4444' : palette.ink} strokeWidth={2} />
                    </g>
                  ) : comp.type === 'CRYSTAL_16MHZ' ? (
                    <g>
                      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={6} fill="transparent" stroke={isSel ? palette.selectStroke : 'transparent'} strokeWidth={2} />
                      <line x1={-w / 2} y1={0} x2={-12} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <line x1={12} y1={0} x2={w / 2} y2={0} stroke={palette.pinLine} strokeWidth={2} />
                      <line x1={-12} y1={-14} x2={-12} y2={14} stroke={palette.ink} strokeWidth={2.5} />
                      <rect x={-6} y={-14} width={12} height={28} fill="none" stroke={palette.ink} strokeWidth={2.2} />
                      <line x1={12} y1={-14} x2={12} y2={14} stroke={palette.ink} strokeWidth={2.5} />
                    </g>
                  ) : comp.type === 'BRIDGE_RECTIFIER' ? (
                    <g>
                      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={6} fill={palette.icFill} stroke={isSel ? palette.selectStroke : palette.icStroke} strokeWidth={isSel ? 2.6 : 1.6} />
                      <polygon points="0,-24 24,0 0,24 -24,0" fill="none" stroke={palette.ink} strokeWidth={1.8} />
                      <text x={0} y={4} textAnchor="middle" fill={palette.ink} fontSize={10} fontWeight={700} fontFamily="monospace">DB107</text>
                    </g>
                  ) : comp.type === 'BARGRAPH_10SEG' ? (
                    <g>
                      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={5} fill="#0F172A" stroke={isSel ? palette.selectStroke : palette.icStroke} strokeWidth={isSel ? 2.6 : 1.6} />
                      {Array.from({ length: 10 }, (_, idx) => {
                        const lit = Boolean(snapshot.proteusPartStates?.[comp.id]?.bars?.[idx]);
                        const col = idx < 5 ? '#22C55E' : idx < 8 ? '#F59E0B' : '#EF4444';
                        return (
                          <rect
                            key={idx}
                            x={-w / 2 + 12}
                            y={-h / 2 + 10 + idx * ((h - 20) / 10)}
                            width={w - 24}
                            height={Math.max(4, (h - 26) / 12)}
                            rx={1.5}
                            fill={lit ? col : '#1E293B'}
                          />
                        );
                      })}
                    </g>
                  ) : (
                    <rect
                      x={-w / 2}
                      y={-h / 2}
                      width={w}
                      height={h}
                      rx={6}
                      fill={palette.icFill}
                      stroke={isSel ? palette.selectStroke : palette.icStroke}
                      strokeWidth={isSel ? 2.6 : 1.6}
                    />
                  )}
                </g>

                {/* Upright Designator & Value Labels */}
                <text
                  x={x}
                  y={y - h / 2 - 10}
                  textAnchor="middle"
                  fill={palette.refText}
                  fontSize={12}
                  fontWeight={700}
                  fontFamily="monospace"
                >
                  {refDes} · {valueText}
                </text>

                {/* World-Space Pins: Proteus Logic Probe Squares + Interactive Hit Areas + Net Labels */}
                {pinCoords.map((p) => {
                  const st = snapshot.holes[p.hole];
                  const pinCol =
                    st?.logic === 'HIGH'
                      ? '#EF4444'
                      : st?.logic === 'LOW'
                      ? '#2563EB'
                      : st?.logic === 'CONFLICT'
                      ? '#F59E0B'
                      : '#94A3B8';
                  const isWireActive = wireStartPin?.hole === p.hole;
                  const netLbl = p.hole ? labelByHole.get(p.hole) : undefined;

                  return (
                    <g
                      key={`pin-world-${p.idx}`}
                      onClick={(e) => handlePinClick(e, sym, p)}
                      onDoubleClick={(e) => handlePinDoubleClick(e, sym, p)}
                      onPointerDown={(e) => e.stopPropagation()}
                      className="cursor-crosshair"
                    >
                      {/* Generous touch target */}
                      <circle cx={p.x} cy={p.y} r={11} fill="transparent" />

                      {/* Proteus Logic Indicator Square */}
                      <rect
                        x={p.x - 4.5}
                        y={p.y - 4.5}
                        width={9}
                        height={9}
                        rx={1.2}
                        fill={pinCol}
                        stroke={isWireActive ? '#F59E0B' : palette.bg}
                        strokeWidth={isWireActive ? 2.2 : 1.1}
                      />
                      {showLiveProbes && (st?.logic === 'HIGH' || st?.logic === 'LOW') && (
                        <text
                          x={p.x}
                          y={p.y + 3}
                          textAnchor="middle"
                          fill="#FFFFFF"
                          fontSize={7.5}
                          fontWeight={800}
                          fontFamily="monospace"
                          style={{ pointerEvents: 'none' }}
                        >
                          {st.logic === 'HIGH' ? '1' : '0'}
                        </text>
                      )}

                      {/* Proteus Net Label Flag (PWR / GND / Signal LBL) */}
                      {netLbl && (
                        <g transform={`translate(${p.x}, ${p.y})`}>
                          {isPowerLabelName(netLbl.name) ? (
                            <g>
                              <line x1={0} y1={0} x2={0} y2={-16} stroke={palette.ink} strokeWidth={2} />
                              <polygon points="0,-24 -7,-14 7,-14" fill="none" stroke={palette.ink} strokeWidth={2} />
                              <text
                                x={0}
                                y={-27}
                                textAnchor="middle"
                                fill={palette.ink}
                                fontSize={10.5}
                                fontWeight={700}
                                fontFamily="monospace"
                              >
                                {netLbl.name}
                              </text>
                            </g>
                          ) : isGroundLabelName(netLbl.name) ? (
                            <g>
                              <line x1={0} y1={0} x2={0} y2={14} stroke={palette.ink} strokeWidth={2} />
                              <line x1={-9} y1={14} x2={9} y2={14} stroke={palette.ink} strokeWidth={2} />
                              <line x1={-6} y1={18} x2={6} y2={18} stroke={palette.ink} strokeWidth={2} />
                              <line x1={-3} y1={22} x2={3} y2={22} stroke={palette.ink} strokeWidth={2} />
                              <text
                                x={0}
                                y={33}
                                textAnchor="middle"
                                fill={palette.ink}
                                fontSize={9.5}
                                fontWeight={700}
                                fontFamily="monospace"
                              >
                                {netLbl.name}
                              </text>
                            </g>
                          ) : (
                            <g
                              transform={`translate(${p.outX * 8}, ${p.outY * 8})`}
                            >
                              <rect
                                x={p.outX < 0 ? -Math.max(36, netLbl.name.length * 7.5 + 12) : 0}
                                y={-10}
                                width={Math.max(36, netLbl.name.length * 7.5 + 12)}
                                height={19}
                                rx={3}
                                fill={palette.labelBg}
                                stroke={palette.labelStroke}
                                strokeWidth={1.4}
                              />
                              <text
                                x={p.outX < 0 ? -Math.max(36, netLbl.name.length * 7.5 + 12) / 2 : Math.max(36, netLbl.name.length * 7.5 + 12) / 2}
                                y={3}
                                textAnchor="middle"
                                fill={palette.labelText}
                                fontSize={10.5}
                                fontWeight={700}
                                fontFamily="monospace"
                              >
                                {netLbl.name}
                              </text>
                            </g>
                          )}
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Proteus-style Live Frequency Counter Probe Readout Flags */}
          {layout.freqProbePins.map((fp) => {
            const fst = snapshot.freqCounters?.[fp.probeId];
            const label = `FREQ ${fst?.formattedFreq ?? '0.00 Hz'}`;
            const w = Math.max(108, label.length * 7.2 + 18);
            const active = fst?.signalState === 'OSCILLATING';
            return (
              <g
                key={`sch-freq-${fp.probeId}`}
                transform={`translate(${fp.x}, ${fp.y - 26})`}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(fp.probeId);
                }}
                className="cursor-pointer"
              >
                <line x1={0} y1={14} x2={0} y2={26} stroke="#A855F7" strokeWidth={1.6} strokeDasharray="3 2" />
                <rect
                  x={-w / 2}
                  y={-6}
                  width={w}
                  height={20}
                  rx={4}
                  fill="#0B0F17"
                  stroke={selectedId === fp.probeId ? '#F59E0B' : active ? '#10B981' : '#A855F7'}
                  strokeWidth={selectedId === fp.probeId ? 2 : 1.4}
                />
                <circle
                  cx={-w / 2 + 8}
                  cy={4}
                  r={3}
                  fill={active ? '#10B981' : fst?.signalState === 'STATIC_HIGH' ? '#F59E0B' : '#94A3B8'}
                />
                <text
                  x={6}
                  y={7.5}
                  textAnchor="middle"
                  fill={active ? '#6EE7B7' : '#E9D5FF'}
                  fontSize={10}
                  fontWeight={700}
                  fontFamily="monospace"
                >
                  {label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Quick Net Label Modal when double-clicking a pin or stamping with empty input */}
      {labelModalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setLabelModalTarget(null)}
        >
          <div
            className="w-full max-w-xs rounded-2xl studio-surface p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold font-mono-tech">
                Net Label · {labelModalTarget.pinTitle}
              </span>
              <button
                type="button"
                onClick={() => setLabelModalTarget(null)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              maxLength={12}
              value={modalLabelInput}
              onChange={(e) => setModalLabelInput(e.target.value.toUpperCase())}
              placeholder="e.g. VCC, GND, CLK, Q0"
              className="w-full rounded-lg studio-inset px-3 py-2 font-mono-tech text-sm focus:outline-none focus:border-cyan-400"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && modalLabelInput.trim()) {
                  onSetNetLabel(labelModalTarget.holeId, modalLabelInput.trim());
                  onChangeActiveNetLabelName(modalLabelInput.trim());
                  setLabelModalTarget(null);
                }
              }}
            />
            <div className="flex flex-wrap gap-1">
              {QUICK_LABEL_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setModalLabelInput(p)}
                  className="px-2 py-1 rounded studio-elevated font-mono-tech text-[11px] text-cyan-700 dark:text-cyan-300"
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              {labelByHole.has(labelModalTarget.holeId) ? (
                <button
                  type="button"
                  onClick={() => {
                    onRemoveNetLabel(labelModalTarget.holeId);
                    setLabelModalTarget(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-500/20 text-red-600 dark:text-red-300 text-xs font-medium"
                >
                  Remove
                </button>
              ) : (
                <div />
              )}
              <button
                type="button"
                onClick={() => {
                  if (modalLabelInput.trim()) {
                    onSetNetLabel(labelModalTarget.holeId, modalLabelInput.trim());
                    onChangeActiveNetLabelName(modalLabelInput.trim());
                  }
                  setLabelModalTarget(null);
                }}
                className="px-4 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold"
              >
                Apply Label
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Left Wire Full-Path or Component Red-Wires Trace Callout */}
      {(selectedWireNetId || layout.selectedCompSym) && (
        <div className="pointer-events-auto absolute bottom-3 left-3 z-20 max-w-[min(460px,calc(100vw-150px))] rounded-xl studio-surface px-3 py-2 text-[11px] shadow-xl">
          {selectedWireNetId ? (
            (() => {
              const activeNet = layout.routedNets.find((n) => n.netId === selectedWireNetId);
              return (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-amber-600 dark:text-amber-300 font-mono-tech">
                      Full Wire Path · {activeNet?.label ?? selectedWireNetId}
                    </div>
                    <div className="text-[var(--text-secondary)] font-mono-tech truncate">
                      {activeNet && activeNet.endpoints.length > 0
                        ? activeNet.endpoints.map((ep) => ep.pinTitle).join(' ── ')
                        : 'No routed pin endpoints'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWireNetId(null);
                      onSelect(null);
                    }}
                    className="shrink-0 px-2 py-0.5 rounded studio-elevated"
                  >
                    Clear
                  </button>
                </div>
              );
            })()
          ) : layout.selectedCompSym ? (
            (() => {
              const compNets = layout.routedNets.filter((n) =>
                layout.selectedCompNetIds.has(n.netId)
              );
              return (
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-red-600 dark:text-red-400 font-mono-tech">
                      {layout.selectedCompSym.refDes} ({layout.selectedCompSym.valueText}) · {compNets.length}{' '}
                      {compNets.length === 1 ? 'Connected Wire' : 'Connected Wires'} (Red)
                    </div>
                    <div className="text-[var(--text-secondary)] font-mono-tech truncate">
                      {compNets.length > 0
                        ? compNets.map((n) => n.label).join(' · ')
                        : 'No wired nets attached'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelect(null)}
                    className="shrink-0 px-2 py-0.5 rounded studio-elevated"
                  >
                    Clear
                  </button>
                </div>
              );
            })()
          ) : null}
        </div>
      )}

      {/* Zoom Controls */}
      <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 rounded-xl studio-surface p-1 shadow-xl">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(2.4, z + 0.2))}
          className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg hover:bg-slate-500/15"
          aria-label="Zoom in schematic"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.4, z - 0.2))}
          className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg hover:bg-slate-500/15"
          aria-label="Zoom out schematic"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setPan({ x: 0, y: 0 });
          }}
          className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-500/15"
          aria-label="Reset schematic view"
        >
          <RotateCw className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
