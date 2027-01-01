import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Scissors } from 'lucide-react';
import { evaluateBatteryIndicator } from '../engine/batteryIndicator';
import { circuitHaptics, isTouchOrPenPointer } from '../engine/haptics';
import {
  COMPONENT_CATALOG,
  getCatalogForComponent,
  getEffectiveLedVisual,
  getResistorColorBands,
} from '../data/components';
import {
  ALL_STRIP_COLS,
  colIndexToLabel,
  computePinHoles,
  findNearestHole,
  getBoardCount,
  getBoardGap,
  getConnectedBoardHoles,
  getEffectiveRotation,
  getHoleCoords,
  getModulePinPositions,
  getTotalBoardWidth,
  HOLE_PITCH,
  LEFT_COLS,
  makeRailHole,
  makeWorkspaceAnchor,
  normalizeAnchorForPlacement,
  parseWorkspaceAnchor,
  resolveBoardConfig,
  ResolvedBoardConfig,
  RIGHT_COLS,
} from '../engine/breadboard';
import {
  BoardStyle,
  BreadboardComponent,
  ComponentType,
  NetLabel,
  ProtoBoardConfig,
  SimulationSnapshot,
  SolderBridge,
  SolderJoint,
  SolderSubMode,
  ToolMode,
  TrackCut,
  Wire,
} from '../types/circuit';
import { GridSnapPrecision } from '../types/studio';
import { exportSvgElementToHighResPng, PngExportResult } from '../engine/shareExport';
import { TutorialTargetVisual } from '../engine/tutorialEngine';
import { evaluateSolderQuality } from './three/solderingRig3D';
import { PAD_PLATING_CSS, SUBSTRATE_HEX } from './three/sceneMaterials';

interface BreadboardCanvasProps {
  dualBoard: boolean;
  boardCount?: number;
  mergedBoards?: boolean;
  bridgePowerRails?: boolean;
  boardStyle?: BoardStyle;
  protoConfig?: ProtoBoardConfig;
  trackCuts?: TrackCut[];
  snapPrecision?: GridSnapPrecision;
  wireVoltageOverlay?: boolean;
  currentFlowOverlay?: boolean;
  components: BreadboardComponent[];
  wires: Wire[];
  netLabels?: NetLabel[];
  solderJoints?: SolderJoint[];
  solderBridges?: SolderBridge[];
  solderSubMode?: SolderSubMode;
  solderTempC?: number;
  snapshot: SimulationSnapshot;
  toolMode: ToolMode;
  activeWireColor: string;
  activeNetLabelName?: string;
  busWidth: number;
  pendingPlaceType: ComponentType | null;
  selectedId: string | null;
  probedHole: string | null;
  highlightedNetId: string | null;
  view3D: boolean;
  onSelect: (id: string | null) => void;
  onAddWire: (fromHole: string, toHole: string, color: string) => void;
  onAddBus: (fromHole: string, toHole: string, color: string, width: number) => void;
  onDeleteWire: (id: string) => void;
  onSetNetLabel?: (holeId: string, name: string) => void;
  onRemoveNetLabel?: (holeId: string) => void;
  onChangeActiveNetLabelName?: (name: string) => void;
  onSolderHole?: (holeId: string, tempC: number) => void;
  onSolderBridge?: (fromHole: string, toHole: string, tempC: number) => void;
  onDesolderJoint?: (id: string) => void;
  onDesolderBridge?: (id: string) => void;
  onToggleTrackCut?: (board: number, colIdx: number, row: number) => void;
  onChangeSolderSubMode?: (mode: SolderSubMode) => void;
  onChangeSolderTempC?: (tempC: number) => void;
  onToggleBoardStyle?: () => void;
  onAutoSolderPins?: () => void;
  onPlaceComponent: (type: ComponentType, anchorHole: string) => void;
  onMoveComponent: (id: string, newAnchorHole: string) => void;
  onDeleteComponent: (id: string) => void;
  onToggleComponentInteraction: (id: string, pressed?: boolean, extra?: { dipIdx?: number; key?: string | null }) => void;
  onProbeHole: (holeId: string | null) => void;
  onHighlightNet: (netId: string | null) => void;
  onCancelPlace: () => void;
  onRegisterPngExporter?: (exporter: ((targetLongEdgePx?: number) => Promise<PngExportResult>) | null) => void;
  tutorialTarget?: TutorialTargetVisual | null;
}

interface ViewportTransform {
  scale: number;
  tx: number;
  ty: number;
}

/** Static breadboard / Perfboard / FR-4 / Stripboard / Perma-Proto chassis & socket matrix */
const StaticBreadboardChassis = React.memo(function StaticBreadboardChassis({
  boardIdx,
  totalBoards,
  mergedBoards,
  view3D,
  boardStyle,
  cfg,
  protoConfig,
  trackCuts,
  toolMode,
  onToggleTrackCut,
}: {
  boardIdx: number;
  totalBoards: number;
  mergedBoards: boolean;
  view3D: boolean;
  boardStyle: BoardStyle;
  cfg: ResolvedBoardConfig;
  protoConfig?: ProtoBoardConfig;
  trackCuts: TrackCut[];
  toolMode: ToolMode;
  onToggleTrackCut?: (board: number, colIdx: number, row: number) => void;
}) {
  const gap = getBoardGap(mergedBoards);
  const bx = boardIdx * (cfg.boardWidth + gap);
  const hasRightNeighbor = boardIdx < totalBoards - 1;
  const isSolderBoard = cfg.isSolderable;
  const bw = cfg.boardWidth;
  const bh = cfg.boardHeight;
  const topHoleY = 42;
  const botHoleY = 42 + (cfg.rows - 1) * HOLE_PITCH;
  const subHex = cfg.variant === 'breadboard' ? '#E9EDF2' : SUBSTRATE_HEX[cfg.substrateColor];
  const padHex = PAD_PLATING_CSS[cfg.padPlating];
  const isDarkSub = cfg.variant !== 'breadboard' && cfg.substrateColor !== 'white';
  const silkColor = isDarkSub ? '#F8FAFC' : '#334155';
  const stripTraceColor =
    cfg.substrateColor === 'phenolic-brown'
      ? '#B4692E'
      : cfg.substrateColor === 'fr4-green'
      ? '#1E7041'
      : cfg.substrateColor === 'blue'
      ? '#1D4ED8'
      : '#334155';
  const holeOpts = useMemo(() => ({ mergedBoards, protoConfig, boardStyle }), [mergedBoards, protoConfig, boardStyle]);
  const cutSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of trackCuts) {
      if (c.board === boardIdx) s.add(`${c.colIdx}:${c.row}`);
    }
    return s;
  }, [trackCuts, boardIdx]);

  const variantTitle =
    cfg.silkscreenLabel.trim() ||
    (cfg.variant === 'breadboard'
      ? `BOARD ${boardIdx + 1} · ${cfg.rows} ROWS`
      : cfg.variant === 'phenolic_breadboard'
      ? `09cm*15cm-5 (${cfg.cols}×${cfg.rows})`
      : cfg.variant === 'phenolic_tripad'
      ? `TRIPAD 3-HOLE ${cfg.cols}×${cfg.rows}`
      : cfg.variant === 'phenolic_perf'
      ? `FR-2 PHENOLIC ${cfg.cols}×${cfg.rows}`
      : cfg.variant === 'fr4_proto'
      ? `FR-4 PTH ${cfg.cols}×${cfg.rows}`
      : cfg.variant === 'stripboard'
      ? `STRIPBOARD ${cfg.cols}×${cfg.rows}`
      : `PERMA-PROTO ${boardIdx + 1} · ${cfg.rows}R`);

  const gx0 = 46 - HOLE_PITCH * 0.5;
  const gx1 = 46 + (cfg.cols - 1) * HOLE_PITCH + HOLE_PITCH * 0.5;
  const gy0 = 42 - HOLE_PITCH * 0.5;
  const gy1 = 42 + (cfg.rows - 1) * HOLE_PITCH + HOLE_PITCH * 0.5;

  return (
    <g transform={`translate(${bx}, 0)`}>
      {view3D && (
        <rect
          x={4}
          y={12}
          width={bw}
          height={bh}
          rx={isSolderBoard ? 8 : 14}
          fill={isDarkSub ? '#020617' : '#64748B'}
          opacity={0.5}
        />
      )}
      <rect
        x={0}
        y={0}
        width={bw}
        height={bh}
        rx={mergedBoards ? 6 : isSolderBoard ? 9 : 14}
        fill={subHex}
        stroke={isDarkSub ? '#475569' : '#CBD5E1'}
        strokeWidth={2}
      />
      <rect
        x={6}
        y={6}
        width={bw - 12}
        height={bh - 12}
        rx={mergedBoards ? 4 : isSolderBoard ? 6 : 10}
        fill="none"
        stroke={silkColor}
        strokeOpacity={isDarkSub ? 0.36 : 0.65}
        strokeWidth={isSolderBoard ? 1.1 : 1.5}
      />

      {/* 5x5 silkscreen coordinate block grid on phenolic boards */}
      {(cfg.variant === 'phenolic_breadboard' || cfg.variant === 'phenolic_perf') && (
        <g stroke="#FFFFFF" strokeOpacity={0.78} strokeWidth={1.2} fill="none">
          <rect x={gx0} y={gy0} width={gx1 - gx0} height={gy1 - gy0} />
          {Array.from({ length: Math.floor((cfg.cols - 1) / 5) }, (_, idx) => {
            const x = 46 + ((idx + 1) * 5 - 0.5) * HOLE_PITCH;
            return <line key={`gx-${idx}`} x1={x} y1={gy0} x2={x} y2={gy1} />;
          })}
          {Array.from({ length: Math.floor((cfg.rows - 1) / 5) }, (_, idx) => {
            const y = 42 + ((idx + 1) * 5 - 0.5) * HOLE_PITCH;
            return <line key={`gy-${idx}`} x1={gx0} y1={y} x2={gx1} y2={y} />;
          })}
        </g>
      )}

      {/* Phenolic Breadboard Combo 5-hole vertical strips & edge fingers */}
      {cfg.variant === 'phenolic_breadboard' && (
        <g>
          {Array.from({ length: cfg.cols }, (_, c) => {
            const x = 46 + c * HOLE_PITCH;
            return (
              <g key={`pb-edge-${c}`}>
                <rect x={x - 5} y={4} width={10} height={13} rx={1.5} fill={padHex} opacity={0.85} />
                <rect x={x - 5} y={bh - 17} width={10} height={13} rx={1.5} fill={padHex} opacity={0.85} />
              </g>
            );
          })}
          {Array.from({ length: Math.ceil(cfg.rows / 6) }, (_, block) => {
            const startRow = block * 6 + 2;
            const endRow = Math.min(cfg.rows, startRow + 4);
            if (endRow <= startRow) return null;
            const y1 = 42 + (startRow - 1) * HOLE_PITCH;
            const y2 = 42 + (endRow - 1) * HOLE_PITCH;
            return Array.from({ length: cfg.cols }, (_, c) => {
              const x = 46 + c * HOLE_PITCH;
              return (
                <line
                  key={`pb-strip-${block}-${c}`}
                  x1={x}
                  y1={y1}
                  x2={x}
                  y2={y2}
                  stroke={padHex}
                  strokeOpacity={0.34}
                  strokeWidth={11}
                  strokeLinecap="round"
                />
              );
            });
          })}
        </g>
      )}

      {cfg.variant === 'perma_proto' && (
        <>
          {[25, 47, 325, 347].map((rx) => (
            <line
              key={`rail-trace-${rx}`}
              x1={rx}
              y1={topHoleY}
              x2={rx}
              y2={botHoleY}
              stroke={stripTraceColor}
              strokeWidth={10}
              strokeLinecap="round"
            />
          ))}
          {Array.from({ length: cfg.rows }, (_, rIdx) => {
            const ty = 42 + rIdx * HOLE_PITCH;
            return (
              <g key={`strip-trace-${rIdx}`}>
                <line x1={79} y1={ty} x2={79 + 4 * HOLE_PITCH} y2={ty} stroke={stripTraceColor} strokeWidth={10} strokeLinecap="round" />
                <line x1={205} y1={ty} x2={205 + 4 * HOLE_PITCH} y2={ty} stroke={stripTraceColor} strokeWidth={10} strokeLinecap="round" />
              </g>
            );
          })}
        </>
      )}

      {/* Stripboard continuous horizontal row copper strips + track cuts */}
      {cfg.isStripboard &&
        Array.from({ length: cfg.rows }, (_, rIdx) => {
          const row = rIdx + 1;
          const y = 42 + rIdx * HOLE_PITCH;
          const xStart = 46;
          const xEnd = 46 + (cfg.cols - 1) * HOLE_PITCH;
          return (
            <g key={`vero-row-${row}`}>
              <line
                x1={xStart}
                y1={y}
                x2={xEnd}
                y2={y}
                stroke={stripTraceColor}
                strokeOpacity={0.72}
                strokeWidth={10}
                strokeLinecap="round"
              />
              {Array.from({ length: Math.max(0, cfg.cols - 1) }, (_, cIdx) => {
                const isCut = cutSet.has(`${cIdx}:${row}`);
                const cx = xStart + (cIdx + 0.5) * HOLE_PITCH;
                return (
                  <g key={`seg-${cIdx}`}>
                    {isCut && (
                      <g>
                        <rect x={cx - 4.5} y={y - 6} width={9} height={12} rx={2} fill={subHex} />
                        <circle cx={cx} cy={y} r={4.2} fill="#0F172A" stroke="#F97316" strokeWidth={1} />
                        <line x1={cx - 2.4} y1={y - 2.4} x2={cx + 2.4} y2={y + 2.4} stroke="#FB923C" strokeWidth={1.1} />
                      </g>
                    )}
                    {toolMode === 'track_cut' && onToggleTrackCut && (
                      <rect
                        x={cx - 8}
                        y={y - 8}
                        width={16}
                        height={16}
                        rx={3}
                        fill={isCut ? 'rgba(249,115,22,0.22)' : 'rgba(255,255,255,0.06)'}
                        stroke={isCut ? '#F97316' : '#FBBF24'}
                        strokeOpacity={0.5}
                        strokeDasharray="2 2"
                        className="cursor-pointer"
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onToggleTrackCut(boardIdx, cIdx, row);
                        }}
                      />
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}

      {/* 4 corner M3 mounting holes on all solderable PCBs/Perfboards */}
      {isSolderBoard &&
        [
          [13, 13],
          [bw - 13, 13],
          [13, bh - 13],
          [bw - 13, bh - 13],
        ].map(([mx, my], idx) => (
          <g key={`mnt-${idx}`}>
            <circle cx={mx} cy={my} r={6.5} fill={padHex} stroke="#78350F" strokeWidth={0.8} />
            <circle cx={mx} cy={my} r={3.4} fill="#090D16" />
          </g>
        ))}

      {mergedBoards && hasRightNeighbor && (
        <>
          <line
            x1={bw}
            y1={14}
            x2={bw}
            y2={bh - 14}
            stroke={isDarkSub ? '#86EFAC' : '#94A3B8'}
            strokeWidth={2}
            strokeDasharray={isSolderBoard ? '4 5' : '8 6'}
          />
          {[180, 360, 540]
            .filter((ty) => ty < bh - 20)
            .map((ty) => (
              <rect
                key={ty}
                x={bw - 5}
                y={ty - 10}
                width={10}
                height={20}
                rx={2}
                fill={isDarkSub ? '#166534' : '#CBD5E1'}
                stroke={isDarkSub ? '#4ADE80' : '#64748B'}
                strokeWidth={0.8}
              />
            ))}
        </>
      )}

      <text
        x={bw / 2}
        y={20}
        textAnchor="middle"
        fill={silkColor}
        fontSize={10}
        fontWeight={600}
        className="font-mono-tech select-none"
      >
        {variantTitle}
      </text>

      {cfg.hasRails ? (
        <>
          <line x1={15} y1={34} x2={15} y2={bh - 22} stroke={isDarkSub ? '#EF4444' : '#DC2626'} strokeWidth={2.2} strokeLinecap="round" />
          <line x1={57} y1={34} x2={57} y2={bh - 22} stroke={isDarkSub ? '#38BDF8' : '#2563EB'} strokeWidth={2.2} strokeLinecap="round" />
          <line x1={315} y1={34} x2={315} y2={bh - 22} stroke={isDarkSub ? '#EF4444' : '#DC2626'} strokeWidth={2.2} strokeLinecap="round" />
          <line x1={357} y1={34} x2={357} y2={bh - 22} stroke={isDarkSub ? '#38BDF8' : '#2563EB'} strokeWidth={2.2} strokeLinecap="round" />

          <text x={25} y={28} textAnchor="middle" fill={isDarkSub ? '#FCA5A5' : '#DC2626'} fontSize={11} fontWeight={700} className="select-none">+</text>
          <text x={47} y={28} textAnchor="middle" fill={isDarkSub ? '#7DD3FC' : '#2563EB'} fontSize={12} fontWeight={700} className="select-none">−</text>
          <text x={325} y={28} textAnchor="middle" fill={isDarkSub ? '#FCA5A5' : '#DC2626'} fontSize={11} fontWeight={700} className="select-none">+</text>
          <text x={347} y={28} textAnchor="middle" fill={isDarkSub ? '#7DD3FC' : '#2563EB'} fontSize={12} fontWeight={700} className="select-none">−</text>

          {ALL_STRIP_COLS.map((col, idx) => {
            const x = idx < 5 ? 79 + idx * HOLE_PITCH : 205 + (idx - 5) * HOLE_PITCH;
            return (
              <g key={`col-${col}`}>
                <text x={x} y={29} textAnchor="middle" fill={silkColor} fontSize={9.5} fontWeight={600} className="font-mono-tech select-none">{col}</text>
                <text x={x} y={bh - 12} textAnchor="middle" fill={silkColor} fontSize={9.5} fontWeight={600} className="font-mono-tech select-none">{col}</text>
              </g>
            );
          })}

          {cfg.variant === 'perma_proto' ? (
            <line
              x1={bw / 2}
              y1={36}
              x2={bw / 2}
              y2={bh - 22}
              stroke={silkColor}
              strokeOpacity={0.42}
              strokeWidth={1.2}
              strokeDasharray="4 4"
            />
          ) : (
            <rect x={180} y={34} width={12} height={bh - 56} rx={3} fill="#CBD5E1" stroke="#94A3B8" strokeWidth={0.75} />
          )}
        </>
      ) : (
        Array.from({ length: cfg.cols }, (_, ci) => {
          const x = 46 + ci * HOLE_PITCH;
          const lbl = colIndexToLabel(ci);
          return (
            <g key={`col-${ci}`}>
              <text x={x} y={31} textAnchor="middle" fill={silkColor} fontSize={8.2} fontWeight={600} className="font-mono-tech select-none">{lbl}</text>
              <text x={x} y={bh - 12} textAnchor="middle" fill={silkColor} fontSize={8.2} fontWeight={600} className="font-mono-tech select-none">{lbl}</text>
            </g>
          );
        })
      )}

      {Array.from({ length: cfg.rows }, (_, rIdx) => {
        const row = rIdx + 1;
        const y = 42 + rIdx * HOLE_PITCH;
        const showRowNum = row === 1 || row % 5 === 0 || (!cfg.hasRails && row % 2 === 1);
        const rowHoles = cfg.hasRails
          ? [
              makeRailHole(boardIdx, 'L+', row, cfg.rows),
              makeRailHole(boardIdx, 'L-', row, cfg.rows),
              ...LEFT_COLS.map((c) => `${boardIdx}:${c}${row}`),
              ...RIGHT_COLS.map((c) => `${boardIdx}:${c}${row}`),
              makeRailHole(boardIdx, 'R+', row, cfg.rows),
              makeRailHole(boardIdx, 'R-', row, cfg.rows),
            ]
          : Array.from({ length: cfg.cols }, (_, ci) => `${boardIdx}:${colIndexToLabel(ci)}${row}`);

        return (
          <g key={`row-${row}`}>
            {showRowNum && (
              <>
                <text x={cfg.hasRails ? 66 : 30} y={y + 3} textAnchor="end" fill={silkColor} fillOpacity={0.8} fontSize={8} fontWeight={600} className="font-mono-tech select-none">{row}</text>
                <text x={cfg.hasRails ? 306 : bw - 30} y={y + 3} textAnchor="start" fill={silkColor} fillOpacity={0.8} fontSize={8} fontWeight={600} className="font-mono-tech select-none">{row}</text>
              </>
            )}
            {rowHoles.map((holeId) => {
              const pt = getHoleCoords(holeId, undefined, holeOpts);
              if (!pt) return null;
              const localX = pt.x - bx;
              if (isSolderBoard) {
                return (
                  <g key={holeId}>
                    <circle cx={localX} cy={y} r={5.4} fill={padHex} stroke="#78350F" strokeOpacity={0.55} strokeWidth={0.75} />
                    <circle cx={localX} cy={y} r={2.5} fill="#070B12" />
                  </g>
                );
              }
              return (
                <g key={holeId}>
                  <rect x={localX - 4.5} y={y - 4.5} width={9} height={9} rx={1.5} fill="#1E293B" stroke="#94A3B8" strokeWidth={0.6} />
                  <rect x={localX - 2} y={y - 2} width={4} height={4} rx={0.6} fill="#0F172A" />
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
});

export const BreadboardCanvas: React.FC<BreadboardCanvasProps> = ({
  dualBoard,
  boardCount: boardCountProp,
  mergedBoards = false,
  bridgePowerRails = false,
  boardStyle = 'breadboard',
  protoConfig,
  trackCuts = [],
  snapPrecision = '2.54mm',
  wireVoltageOverlay = false,
  currentFlowOverlay = false,
  components,
  wires,
  netLabels = [],
  solderJoints = [],
  solderBridges = [],
  solderSubMode = 'joint',
  solderTempC = 350,
  snapshot,
  toolMode,
  activeWireColor,
  activeNetLabelName = 'CLK',
  busWidth,
  pendingPlaceType,
  selectedId,
  probedHole,
  highlightedNetId,
  view3D,
  onSelect,
  onAddWire,
  onAddBus,
  onDeleteWire,
  onSetNetLabel,
  onRemoveNetLabel,
  onChangeActiveNetLabelName,
  onSolderHole,
  onSolderBridge,
  onDesolderJoint,
  onDesolderBridge,
  onToggleTrackCut,
  onChangeSolderSubMode,
  onChangeSolderTempC,
  onToggleBoardStyle,
  onAutoSolderPins,
  onPlaceComponent,
  onMoveComponent,
  onDeleteComponent,
  onToggleComponentInteraction,
  onProbeHole,
  onHighlightNet,
  onCancelPlace,
  onRegisterPngExporter,
  tutorialTarget = null,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const effectiveBoardCount = getBoardCount(boardCountProp ?? dualBoard);
  const resolvedCfg = useMemo(() => resolveBoardConfig(protoConfig, boardStyle), [protoConfig, boardStyle]);
  const holeOpts = useMemo(
    () => ({ mergedBoards, protoConfig, boardStyle }),
    [mergedBoards, protoConfig, boardStyle]
  );
  const totalWidth = getTotalBoardWidth(effectiveBoardCount, mergedBoards, protoConfig, boardStyle);
  const totalHeight = resolvedCfg.boardHeight;

  const [vp, setVp] = useState<ViewportTransform>({ scale: 1, tx: 0, ty: 0 });
  const [hoverHole, setHoverHole] = useState<string | null>(null);
  const [hoverSvgPt, setHoverSvgPt] = useState<{ x: number; y: number } | null>(null);
  const [wireStartHole, setWireStartHole] = useState<string | null>(null);
  const [solderStartHole, setSolderStartHole] = useState<string | null>(null);
  const [dragWirePoint, setDragWirePoint] = useState<{ x: number; y: number } | null>(null);
  const [draggingComp, setDraggingComp] = useState<{ id: string; anchorHole: string } | null>(null);
  const [heldButtonId, setHeldButtonId] = useState<string | null>(null);
  const [activeTouchPointer, setActiveTouchPointer] = useState(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ dist: number; midX: number; midY: number } | null>(null);
  const vpRef = useRef<ViewportTransform>(vp);
  vpRef.current = vp;
  const vpRafRef = useRef<number>(0);
  const pendingVpRef = useRef<ViewportTransform | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const panDragRef = useRef<{
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    startTx: number;
    startTy: number;
    moved: boolean;
    mode: 'pan' | 'wire' | 'comp' | 'place';
    compId?: string;
    wireStart?: string;
    dragOffsetX?: number;
    dragOffsetY?: number;
  } | null>(null);

  const scheduleVp = useCallback((next: ViewportTransform) => {
    pendingVpRef.current = next;
    vpRef.current = next;
    if (vpRafRef.current) return;
    vpRafRef.current = requestAnimationFrame(() => {
      vpRafRef.current = 0;
      if (pendingVpRef.current) {
        setVp(pendingVpRef.current);
        pendingVpRef.current = null;
      }
    });
  }, []);

  useEffect(() => {
    const clearPointers = () => {
      pointersRef.current.clear();
      pinchStateRef.current = null;
      panDragRef.current = null;
      setDraggingComp(null);
      setDragWirePoint(null);
      setActiveTouchPointer(false);
    };
    window.addEventListener('blur', clearPointers);
    document.addEventListener('visibilitychange', clearPointers);
    return () => {
      window.removeEventListener('blur', clearPointers);
      document.removeEventListener('visibilitychange', clearPointers);
      if (vpRafRef.current) cancelAnimationFrame(vpRafRef.current);
    };
  }, []);

  /** Scale SVG snap radius with zoom on touch/pen so thumbs always get a comfortable target. */
  const getHoleHitRadius = useCallback((pointerType?: string | null, extraPx = 0) => {
    if (isTouchOrPenPointer(pointerType)) {
      const targetCssPx = 28 + extraPx;
      return Math.max(22, Math.min(46, targetCssPx / Math.max(0.3, vpRef.current.scale)));
    }
    return 18 + extraPx * 0.35;
  }, []);

  const fitToScreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const hasWorkspaceMods = components.some((c) => c.anchorHole.startsWith('ws:'));
    const effectiveW = hasWorkspaceMods ? totalWidth + 240 : totalWidth;
    const s = Math.min((rect.width - 24) / effectiveW, (rect.height - 24) / totalHeight, 1.3);
    const tx = (rect.width - totalWidth * s) / 2;
    const ty = (rect.height - totalHeight * s) / 2;
    setVp({ scale: Math.max(0.3, s), tx, ty });
  }, [totalWidth, totalHeight, components]);

  useEffect(() => {
    fitToScreen();
  }, [effectiveBoardCount, mergedBoards, resolvedCfg.boardWidth, resolvedCfg.boardHeight]); // Auto-refit when board dimensions or merge layout change

  useEffect(() => {
    if (!onRegisterPngExporter) return;
    onRegisterPngExporter(async (targetLongEdgePx = 2880) => {
      if (!svgRef.current) throw new Error('2D Breadboard canvas is not ready');
      return exportSvgElementToHighResPng(svgRef.current, targetLongEdgePx);
    });
    return () => {
      onRegisterPngExporter(null);
    };
  }, [onRegisterPngExporter]);

  useEffect(() => {
    if (toolMode !== 'wire' && toolMode !== 'bus') {
      setWireStartHole(null);
      setDragWirePoint(null);
    }
    if (toolMode !== 'solder') {
      setSolderStartHole(null);
    }
  }, [toolMode]);

  useEffect(() => {
    if (solderSubMode !== 'bridge') setSolderStartHole(null);
  }, [solderSubMode]);

  const clientToSvg = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const ctm = svg.getScreenCTM();
    if (ctm) {
      const pt = new DOMPoint(clientX, clientY).matrixTransform(ctm.inverse());
      return { x: pt.x, y: pt.y };
    }
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * totalWidth,
      y: ((clientY - rect.top) / rect.height) * totalHeight,
    };
  }, [totalWidth, totalHeight]);

  const highlightedNetHoles = useMemo(() => {
    const set = new Set<string>();
    if (highlightedNetId) {
      for (const [hid, st] of Object.entries(snapshot.holes)) {
        if (st.netId === highlightedNetId) set.add(hid);
      }
      return set;
    }
    const target = probedHole ?? hoverHole;
    if (!target) return set;
    const holeState = snapshot.holes[target];
    if (!holeState) return new Set(getConnectedBoardHoles(target, protoConfig, trackCuts, boardStyle));
    for (const [hid, st] of Object.entries(snapshot.holes)) {
      if (st.netId === holeState.netId) set.add(hid);
    }
    return set;
  }, [highlightedNetId, probedHole, hoverHole, snapshot.holes, protoConfig, trackCuts, boardStyle]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    setVp((prev) => {
      const nextScale = Math.max(0.35, Math.min(3.5, prev.scale * factor));
      const ratio = nextScale / prev.scale;
      return { scale: nextScale, tx: cx - (cx - prev.tx) * ratio, ty: cy - (cy - prev.ty) * ratio };
    });
  };

  const getPinchMetrics = (map: Map<number, { x: number; y: number }>) => {
    const pts = Array.from(map.values());
    const dx = pts[1].x - pts[0].x;
    const dy = pts[1].y - pts[0].y;
    return { dist: Math.hypot(dx, dy), midX: (pts[0].x + pts[1].x) / 2, midY: (pts[0].y + pts[1].y) / 2 };
  };

  const completeWire = (start: string, end: string) => {
    if (toolMode === 'bus') onAddBus(start, end, activeWireColor, busWidth);
    else onAddWire(start, end, activeWireColor);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const isTouch = isTouchOrPenPointer(e.pointerType);
    if (isTouch) setActiveTouchPointer(true);

    const el = containerRef.current;
    if (el) {
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      pinchStateRef.current = getPinchMetrics(pointersRef.current);
      panDragRef.current = null;
      lastTapRef.current = null;
      setDraggingComp(null);
      setDragWirePoint(null);
      if (heldButtonId) {
        onToggleComponentInteraction(heldButtonId, false);
        setHeldButtonId(null);
      }
      return;
    }
    if (pointersRef.current.size > 2) return;

    const svgPt = clientToSvg(e.clientX, e.clientY);
    const hitR = getHoleHitRadius(e.pointerType);
    const nearest = svgPt ? findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, hitR, components, holeOpts) : null;

    if (toolMode === 'place' && pendingPlaceType && svgPt) {
      if (nearest) {
        setHoverHole(nearest);
        if (isTouch) circuitHaptics.vibrateHoleSnap(nearest);
      }
      setHoverSvgPt(svgPt);

      // On touch/pen, slide-to-aim and commit on release so pinch/scroll gestures never drop unwanted parts.
      if (isTouch) {
        panDragRef.current = {
          pointerId: e.pointerId,
          pointerType: e.pointerType,
          startX: e.clientX,
          startY: e.clientY,
          startTx: vpRef.current.tx,
          startTy: vpRef.current.ty,
          moved: false,
          mode: 'place',
        };
        return;
      }

      const cat = COMPONENT_CATALOG[pendingPlaceType];
      if (cat.placement === 'workspace') {
        const anchor = makeWorkspaceAnchor(svgPt.x - (cat.widthPx ?? 140) / 2, svgPt.y - (cat.heightPx ?? 90) / 2, snapPrecision);
        onPlaceComponent(pendingPlaceType, anchor);
        return;
      }
      if (nearest) {
        const anchor = normalizeAnchorForPlacement(pendingPlaceType, nearest, {}, protoConfig, boardStyle);
        onPlaceComponent(pendingPlaceType, anchor);
      }
      return;
    }

    if (toolMode === 'solder') {
      if (solderSubMode === 'desolder') {
        if (nearest) {
          const mj = solderJoints.find((j) => j.holeId === nearest);
          const mb = solderBridges.find((b) => b.fromHole === nearest || b.toHole === nearest);
          if (mj) onDesolderJoint?.(mj.id);
          if (mb) onDesolderBridge?.(mb.id);
        }
        return;
      }
      if (solderSubMode === 'bridge') {
        if (nearest) {
          if (!solderStartHole) {
            setSolderStartHole(nearest);
            circuitHaptics.vibrateWireStart();
          } else if (nearest !== solderStartHole) {
            onSolderBridge?.(solderStartHole, nearest, solderTempC);
            setSolderStartHole(null);
          } else {
            setSolderStartHole(null);
          }
        }
        return;
      }
      if (nearest) {
        onSolderHole?.(nearest, solderSubMode === 'hot_air' ? Math.max(330, solderTempC) : solderTempC);
      }
      return;
    }

    if (toolMode === 'net') {
      if (nearest) {
        const st = snapshot.holes[nearest];
        onHighlightNet(st ? st.netId : null);
      } else {
        onHighlightNet(null);
      }
      return;
    }

    if (toolMode === 'label') {
      if (nearest) {
        const existing = netLabels.find((nl) => nl.holeId === nearest);
        const target = activeNetLabelName.trim();
        if (existing && existing.name.toUpperCase() === target.toUpperCase()) {
          onRemoveNetLabel?.(nearest);
        } else if (target) {
          onSetNetLabel?.(nearest, target);
        }
      }
      return;
    }

    if (toolMode === 'probe') {
      if (nearest) onProbeHole(nearest);
      panDragRef.current = { pointerId: e.pointerId, pointerType: e.pointerType, startX: e.clientX, startY: e.clientY, startTx: vpRef.current.tx, startTy: vpRef.current.ty, moved: false, mode: 'pan' };
      return;
    }

    if (toolMode === 'wire' || toolMode === 'bus') {
      if (nearest) {
        setHoverHole(nearest);
        if (!wireStartHole) {
          setWireStartHole(nearest);
          circuitHaptics.vibrateWireStart();
          setDragWirePoint(svgPt);
          panDragRef.current = { pointerId: e.pointerId, pointerType: e.pointerType, startX: e.clientX, startY: e.clientY, startTx: vpRef.current.tx, startTy: vpRef.current.ty, moved: false, mode: 'wire', wireStart: nearest };
        } else if (nearest !== wireStartHole) {
          completeWire(wireStartHole, nearest);
          setWireStartHole(null);
          setDragWirePoint(null);
        } else {
          setWireStartHole(null);
          setDragWirePoint(null);
        }
        return;
      }
    }

    panDragRef.current = { pointerId: e.pointerId, pointerType: e.pointerType, startX: e.clientX, startY: e.clientY, startTx: vpRef.current.tx, startTy: vpRef.current.ty, moved: false, mode: 'pan' };
  };

  const handleComponentPointerDown = (e: React.PointerEvent, comp: BreadboardComponent) => {
    e.stopPropagation();
    const isTouch = isTouchOrPenPointer(e.pointerType);
    if (isTouch) setActiveTouchPointer(true);

    const el = containerRef.current;
    if (el) {
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    }
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size >= 2) {
      pinchStateRef.current = getPinchMetrics(pointersRef.current);
      panDragRef.current = null;
      lastTapRef.current = null;
      setDraggingComp(null);
      return;
    }

    if (toolMode === 'delete') {
      onDeleteComponent(comp.id);
      return;
    }

    const svgPt = clientToSvg(e.clientX, e.clientY);
    const hitR = getHoleHitRadius(e.pointerType);
    const nearest = svgPt ? findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, hitR, components, holeOpts) : null;

    if (toolMode === 'place' && pendingPlaceType && svgPt) {
      if (isTouch) {
        setHoverSvgPt(svgPt);
        if (nearest) {
          setHoverHole(nearest);
          circuitHaptics.vibrateHoleSnap(nearest);
        }
        panDragRef.current = {
          pointerId: e.pointerId,
          pointerType: e.pointerType,
          startX: e.clientX,
          startY: e.clientY,
          startTx: vpRef.current.tx,
          startTy: vpRef.current.ty,
          moved: false,
          mode: 'place',
        };
      }
      return;
    }

    if (toolMode === 'solder' && (nearest || solderSubMode === 'hot_air')) {
      if (solderSubMode === 'desolder') {
        if (nearest) {
          const mj = solderJoints.find((j) => j.holeId === nearest);
          const mb = solderBridges.find((b) => b.fromHole === nearest || b.toHole === nearest);
          if (mj) onDesolderJoint?.(mj.id);
          if (mb) onDesolderBridge?.(mb.id);
        }
      } else if (solderSubMode === 'hot_air') {
        const effTemp = Math.max(330, solderTempC);
        comp.pinHoles.forEach((ph) => onSolderHole?.(ph, effTemp));
      } else if (solderSubMode === 'bridge') {
        if (nearest) {
          if (!solderStartHole) setSolderStartHole(nearest);
          else if (nearest !== solderStartHole) {
            onSolderBridge?.(solderStartHole, nearest, solderTempC);
            setSolderStartHole(null);
          }
        }
      } else if (nearest) {
        onSolderHole?.(nearest, solderTempC);
      }
      return;
    }

    if (toolMode === 'net' && nearest) {
      onHighlightNet(snapshot.holes[nearest]?.netId ?? null);
      return;
    }

    if (toolMode === 'label') {
      const targetHole = nearest ?? comp.pinHoles[0];
      if (targetHole) {
        const existing = netLabels.find((nl) => nl.holeId === targetHole);
        const targetName = activeNetLabelName.trim();
        if (existing && existing.name.toUpperCase() === targetName.toUpperCase()) {
          onRemoveNetLabel?.(targetHole);
        } else if (targetName) {
          onSetNetLabel?.(targetHole, targetName);
        }
      }
      return;
    }

    if (toolMode === 'probe') {
      const target = nearest ?? comp.pinHoles[0];
      if (target) onProbeHole(target);
      return;
    }

    if (toolMode === 'wire' || toolMode === 'bus') {
      if (nearest) {
        setHoverHole(nearest);
        if (!wireStartHole) {
          setWireStartHole(nearest);
          circuitHaptics.vibrateWireStart();
          setDragWirePoint(svgPt);
          panDragRef.current = { pointerId: e.pointerId, pointerType: e.pointerType, startX: e.clientX, startY: e.clientY, startTx: vpRef.current.tx, startTy: vpRef.current.ty, moved: false, mode: 'wire', wireStart: nearest };
        } else if (nearest !== wireStartHole) {
          completeWire(wireStartHole, nearest);
          setWireStartHole(null);
          setDragWirePoint(null);
        } else {
          setWireStartHole(null);
          setDragWirePoint(null);
        }
      }
      return;
    }

    onSelect(comp.id);
    if (comp.type === 'PUSH_BUTTON') {
      setHeldButtonId(comp.id);
      onToggleComponentInteraction(comp.id, true);
    }

    const ws = parseWorkspaceAnchor(comp.anchorHole);
    panDragRef.current = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      startX: e.clientX,
      startY: e.clientY,
      startTx: vpRef.current.tx,
      startTy: vpRef.current.ty,
      moved: false,
      mode: 'comp',
      compId: comp.id,
      dragOffsetX: ws && svgPt ? svgPt.x - ws.x : 0,
      dragOffsetY: ws && svgPt ? svgPt.y - ws.y : 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const isTouch = isTouchOrPenPointer(e.pointerType);
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchStateRef.current && containerRef.current) {
      const next = getPinchMetrics(pointersRef.current);
      const prev = pinchStateRef.current;
      const rect = containerRef.current.getBoundingClientRect();
      const midRelX = next.midX - rect.left;
      const midRelY = next.midY - rect.top;
      const ratio = prev.dist > 8 ? next.dist / prev.dist : 1;
      const v = vpRef.current;
      const newScale = Math.max(0.35, Math.min(3.5, v.scale * ratio));
      const actualRatio = newScale / v.scale;
      scheduleVp({
        scale: newScale,
        tx: midRelX - (midRelX - v.tx) * actualRatio + (next.midX - prev.midX),
        ty: midRelY - (midRelY - v.ty) * actualRatio + (next.midY - prev.midY),
      });
      pinchStateRef.current = next;
      return;
    }

    const svgPt = clientToSvg(e.clientX, e.clientY);
    if (svgPt) setHoverSvgPt(svgPt);
    const hitR = getHoleHitRadius(e.pointerType, isTouch ? 4 : 0);
    const nearest = svgPt ? findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, hitR, components, holeOpts) : null;
    if (nearest !== hoverHole) {
      setHoverHole(nearest);
      if (nearest && (toolMode === 'place' || toolMode === 'wire' || toolMode === 'bus') && isTouch) {
        circuitHaptics.vibrateHoleSnap(nearest);
      }
    }

    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) {
      // Allow tap-then-move wire preview on touch after choosing start hole
      if (wireStartHole && svgPt && !isTouch) {
        setDragWirePoint(svgPt);
      }
      return;
    }

    const moveThreshold = isTouch ? 10 : 6;
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > moveThreshold) {
      drag.moved = true;
    }

    if (drag.mode === 'place') {
      // Live preview automatically follows hoverHole/hoverSvgPt while sliding finger.
      return;
    }

    if (drag.mode === 'pan') {
      if (toolMode === 'probe' && nearest) onProbeHole(nearest);
      else {
        scheduleVp({
          scale: vpRef.current.scale,
          tx: drag.startTx + (e.clientX - drag.startX),
          ty: drag.startTy + (e.clientY - drag.startY),
        });
      }
    } else if (drag.mode === 'wire' && svgPt) {
      setDragWirePoint(svgPt);
      if (nearest && isTouch) {
        circuitHaptics.vibrateHoleSnap(nearest);
      }
    } else if (drag.mode === 'comp' && drag.compId && drag.moved && svgPt) {
      const comp = components.find((c) => c.id === drag.compId);
      if (comp) {
        if (heldButtonId === comp.id) {
          onToggleComponentInteraction(comp.id, false);
          setHeldButtonId(null);
        }
        const cat = getCatalogForComponent(comp);
        if (cat.placement === 'workspace' || comp.anchorHole.startsWith('ws:')) {
          const anchor = makeWorkspaceAnchor(svgPt.x - (drag.dragOffsetX ?? 0), svgPt.y - (drag.dragOffsetY ?? 0), snapPrecision);
          setDraggingComp({ id: comp.id, anchorHole: anchor });
        } else if (nearest) {
          const snapped = normalizeAnchorForPlacement(comp.type, nearest, comp.props, protoConfig, boardStyle);
          setDraggingComp({ id: comp.id, anchorHole: snapped });
          if (isTouch) {
            circuitHaptics.vibrateHoleSnap(snapped);
          }
        }
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    const isCancel = e.type === 'pointercancel';
    const isTouch = isTouchOrPenPointer(e.pointerType);
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchStateRef.current = null;
    if (pointersRef.current.size === 0 && isTouch) {
      // Keep subtle reticle briefly hidden after lift
      setActiveTouchPointer(false);
    }
    if (heldButtonId) {
      onToggleComponentInteraction(heldButtonId, false);
      setHeldButtonId(null);
    }

    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    panDragRef.current = null;

    if (isCancel) {
      setDraggingComp(null);
      if (drag.mode === 'wire' && drag.moved) {
        setWireStartHole(null);
        setDragWirePoint(null);
      }
      return;
    }

    if (drag.mode === 'place' && pendingPlaceType) {
      const svgPt = clientToSvg(e.clientX, e.clientY);
      const hitR = getHoleHitRadius(e.pointerType, 6);
      const targetHole = svgPt
        ? findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, hitR, components, holeOpts)
        : hoverHole;
      const cat = COMPONENT_CATALOG[pendingPlaceType];
      if (cat.placement === 'workspace' && svgPt) {
        const anchor = makeWorkspaceAnchor(svgPt.x - (cat.widthPx ?? 140) / 2, svgPt.y - (cat.heightPx ?? 90) / 2, snapPrecision);
        onPlaceComponent(pendingPlaceType, anchor);
      } else if (targetHole) {
        const anchor = normalizeAnchorForPlacement(pendingPlaceType, targetHole, {}, protoConfig, boardStyle);
        onPlaceComponent(pendingPlaceType, anchor);
      }
      return;
    }

    if (drag.mode === 'wire' && drag.moved && drag.wireStart) {
      const svgPt = clientToSvg(e.clientX, e.clientY);
      const endHitR = getHoleHitRadius(e.pointerType, 8);
      const endHole = svgPt ? findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, endHitR, components, holeOpts) : null;
      if (endHole && endHole !== drag.wireStart) completeWire(drag.wireStart, endHole);
      setWireStartHole(null);
      setDragWirePoint(null);
    } else if (drag.mode === 'comp' && drag.compId) {
      if (drag.moved && draggingComp && draggingComp.id === drag.compId) {
        onMoveComponent(drag.compId, draggingComp.anchorHole);
      } else if (!drag.moved) {
        const comp = components.find((c) => c.id === drag.compId);
        if (
          comp &&
          (comp.type === 'SLIDE_SWITCH' ||
            comp.type === 'TOGGLE_SWITCH' ||
            comp.type === 'ROCKER_SWITCH' ||
            comp.type === 'ROTARY_SWITCH' ||
            comp.type === 'BATTERY_9V' ||
            comp.type === 'DC_POWER_SUPPLY' ||
            comp.type === 'SENSOR_PIR' ||
            comp.type === 'SENSOR_IR')
        ) {
          onToggleComponentInteraction(comp.id);
        }
      }
      setDraggingComp(null);
    } else if (drag.mode === 'pan' && !drag.moved && toolMode === 'select') {
      const svgPt = clientToSvg(e.clientX, e.clientY);
      const hitR = getHoleHitRadius(e.pointerType, -4);
      const nearest = svgPt ? findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, hitR, components, holeOpts) : null;
      if (!nearest) {
        onSelect(null);
        // Double-tap on empty space toggles comfortable zoom / fit on touch devices
        if (isTouch && containerRef.current) {
          const now = Date.now();
          const prevTap = lastTapRef.current;
          if (prevTap && now - prevTap.time < 300 && Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 36) {
            lastTapRef.current = null;
            const cur = vpRef.current;
            if (cur.scale > 1.35) {
              fitToScreen();
            } else {
              const rect = containerRef.current.getBoundingClientRect();
              const cx = e.clientX - rect.left;
              const cy = e.clientY - rect.top;
              const nextScale = Math.min(2.4, Math.max(1.65, cur.scale * 1.9));
              const ratio = nextScale / cur.scale;
              scheduleVp({
                scale: nextScale,
                tx: cx - (cx - cur.tx) * ratio,
                ty: cy - (cy - cur.ty) * ratio,
              });
            }
          } else {
            lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
          }
        }
      }
    }
  };

  // Ghost preview
  const ghostPreview = useMemo(() => {
    if (toolMode === 'place' && pendingPlaceType) {
      const cat = COMPONENT_CATALOG[pendingPlaceType];
      if (cat.placement === 'workspace' && hoverSvgPt) {
        const anchor = makeWorkspaceAnchor(hoverSvgPt.x - (cat.widthPx ?? 140) / 2, hoverSvgPt.y - (cat.heightPx ?? 90) / 2, snapPrecision);
        return { type: pendingPlaceType, anchorHole: anchor, pinHoles: computePinHoles(pendingPlaceType, anchor, {}, 'temp', protoConfig, boardStyle) ?? [] };
      }
      if (hoverHole) {
        const anchor = normalizeAnchorForPlacement(pendingPlaceType, hoverHole, {}, protoConfig, boardStyle);
        return { type: pendingPlaceType, anchorHole: anchor, pinHoles: computePinHoles(pendingPlaceType, anchor, {}, 'temp', protoConfig, boardStyle) ?? [] };
      }
    }
    if (draggingComp) {
      const comp = components.find((c) => c.id === draggingComp.id);
      if (comp) {
        return {
          type: comp.type,
          anchorHole: draggingComp.anchorHole,
          pinHoles: computePinHoles(comp.type, draggingComp.anchorHole, comp.props, comp.id, protoConfig, boardStyle) ?? [],
        };
      }
    }
    return null;
  }, [toolMode, pendingPlaceType, hoverHole, hoverSvgPt, draggingComp, components, snapPrecision, protoConfig, boardStyle]);

  // Exact alignment guides, target pin-landing rings, and occupied-hole collision check
  const placementMeta = useMemo(() => {
    if (!ghostPreview) return null;
    const isWs = ghostPreview.anchorHole.startsWith('ws:');
    const anchorPt = isWs ? null : getHoleCoords(ghostPreview.anchorHole, components, holeOpts);
    const excludeId = draggingComp?.id ?? null;
    const occupiedSet = new Set<string>();
    for (const c of components) {
      if (c.id === excludeId) continue;
      for (const ph of c.pinHoles ?? []) {
        occupiedSet.add(ph);
      }
    }
    const pins = ghostPreview.pinHoles
      .map((hid) => {
        const pt = getHoleCoords(hid, components, holeOpts);
        if (!pt) return null;
        return {
          holeId: hid,
          shortId: hid.replace(/^\d+:/, '').replace(/^B\d+:/, ''),
          pt,
          occupied: occupiedSet.has(hid),
        };
      })
      .filter((item): item is { holeId: string; shortId: string; pt: { x: number; y: number }; occupied: boolean } => Boolean(item));
    const hasConflict = pins.some((p) => p.occupied);
    const anchorShort = isWs ? 'Bench' : ghostPreview.anchorHole.replace(/^\d+:/, '').replace(/^B\d+:/, '');
    const pinsSummary =
      pins.length <= 4
        ? pins.map((p) => p.shortId).join(' · ')
        : `${pins[0]?.shortId ?? ''}..${pins[pins.length - 1]?.shortId ?? ''} (${pins.length}p)`;
    return { isWs, anchorPt, anchorShort, pins, hasConflict, pinsSummary };
  }, [ghostPreview, components, holeOpts, draggingComp?.id]);

  // Direct Drag & Drop from ComponentDrawer onto 2D BreadboardCanvas
  const handleDropFromDrawer = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const compType = e.dataTransfer.getData('application/protolab-component') as ComponentType;
      if (!compType || !COMPONENT_CATALOG[compType]) return;
      const svgPt = clientToSvg(e.clientX, e.clientY);
      if (!svgPt) return;
      const cat = COMPONENT_CATALOG[compType];
      if (cat.placement === 'workspace') {
        const anchor = makeWorkspaceAnchor(
          svgPt.x - (cat.widthPx ?? 140) / 2,
          svgPt.y - (cat.heightPx ?? 90) / 2,
          snapPrecision
        );
        onPlaceComponent(compType, anchor);
      } else {
        const hole = findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, 30, components, holeOpts);
        if (hole) {
          const anchor = normalizeAnchorForPlacement(compType, hole, {}, protoConfig, boardStyle);
          onPlaceComponent(compType, anchor);
        }
      }
    },
    [clientToSvg, snapPrecision, onPlaceComponent, effectiveBoardCount, components, holeOpts, protoConfig, boardStyle]
  );

  // Highlight electrically connected holes on the same strip/rail while hovering in wire/place/drag/bus/solder modes
  const connectedStripHoles = useMemo(() => {
    const activeHole =
      wireStartHole && toolMode === 'wire'
        ? hoverHole ?? wireStartHole
        : toolMode === 'wire' || toolMode === 'bus' || toolMode === 'place' || toolMode === 'solder' || draggingComp
        ? hoverHole
        : null;
    if (!activeHole) return [];
    const list = getConnectedBoardHoles(activeHole, protoConfig, trackCuts, boardStyle).slice(0, 64);
    return list
      .map((hid) => {
        const pt = getHoleCoords(hid, components, holeOpts);
        return pt ? { hid, pt } : null;
      })
      .filter((item): item is { hid: string; pt: { x: number; y: number } } => Boolean(item));
  }, [wireStartHole, hoverHole, toolMode, draggingComp, protoConfig, trackCuts, boardStyle, components, holeOpts]);

  const wireSameNet = useMemo(() => {
    if (!wireStartHole || !hoverHole || wireStartHole === hoverHole) return false;
    const startNet = snapshot.holes[wireStartHole]?.netId;
    const endNet = snapshot.holes[hoverHole]?.netId;
    if (startNet && endNet && startNet === endNet) return true;
    const startConnected = getConnectedBoardHoles(wireStartHole, protoConfig, trackCuts, boardStyle);
    return startConnected.includes(hoverHole);
  }, [wireStartHole, hoverHole, snapshot.holes, protoConfig, trackCuts, boardStyle]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (wireStartHole) {
        setWireStartHole(null);
        setDragWirePoint(null);
      } else if (solderStartHole) {
        setSolderStartHole(null);
      } else if (toolMode === 'place' && pendingPlaceType) {
        onCancelPlace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [wireStartHole, solderStartHole, toolMode, pendingPlaceType, onCancelPlace]);

  const boards = useMemo(() => Array.from({ length: effectiveBoardCount }, (_, i) => i), [effectiveBoardCount]);

  const renderWire = (wire: Wire) => {
    const p1 = getHoleCoords(wire.fromHole, components, holeOpts);
    const p2 = getHoleCoords(wire.toHole, components, holeOpts);
    if (!p1 || !p2) return null;
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const arch = Math.min(48, Math.max(14, dist * 0.18));
    const mx = (p1.x + p2.x) / 2;
    const my = wire.routingStyle === 'orthogonal' ? (p1.y + p2.y) / 2 : (p1.y + p2.y) / 2 - arch;
    const pathD =
      wire.routingStyle === 'orthogonal'
        ? `M ${p1.x} ${p1.y} L ${mx} ${p1.y} L ${mx} ${p2.y} L ${p2.x} ${p2.y}`
        : `M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`;
    const isSelected = selectedId === wire.id;
    const wireHoleSt = snapshot.holes[wire.fromHole];
    const wireNet = wireHoleSt?.netId;
    const isNetActive = Boolean(highlightedNetId && wireNet === highlightedNetId);
    const baseStroke =
      wire.wireStyle === 'bare-copper'
        ? '#D97736'
        : wireVoltageOverlay && wireHoleSt && wireHoleSt.voltage !== null
        ? wireHoleSt.voltage >= 3.3
          ? '#10B981'
          : wireHoleSt.voltage > 0.4
          ? '#F59E0B'
          : '#38BDF8'
        : wire.color;
    const strokeW = Math.max(2.2, Math.min(7, (wire.wireGaugeMm ?? 0.65) * 6.2)) + (wire.busId ? 0.8 : 0);
    const isBottom = wire.layer === 'bottom';

    return (
      <g
        key={wire.id}
        className="cursor-pointer"
        opacity={isBottom ? 0.72 : 1}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (toolMode === 'delete') onDeleteWire(wire.id);
          else if (toolMode === 'net') onHighlightNet(wireNet ?? null);
          else onSelect(wire.id);
        }}
      >
        <path d={pathD} fill="none" stroke="#000000" strokeOpacity={view3D ? 0.35 : 0.18} strokeWidth={strokeW + 1.5} strokeLinecap="round" transform="translate(2, 4)" />
        <path d={pathD} fill="none" stroke="transparent" strokeWidth={26} strokeLinecap="round" />
        {(isSelected || isNetActive) && (
          <path d={pathD} fill="none" stroke={isNetActive ? '#06B6D4' : '#F59E0B'} strokeWidth={strokeW + 4.5} strokeOpacity={0.7} strokeLinecap="round" />
        )}
        <circle cx={p1.x} cy={p1.y} r={3.6} fill="#CBD5E1" stroke="#475569" strokeWidth={0.8} />
        <circle cx={p2.x} cy={p2.y} r={3.6} fill="#CBD5E1" stroke="#475569" strokeWidth={0.8} />
        <path
          d={pathD}
          fill="none"
          stroke={baseStroke}
          strokeWidth={strokeW}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={isBottom ? '6 4' : undefined}
        />
        {wire.wireStyle !== 'bare-copper' && (
          <path d={pathD} fill="none" stroke="#FFFFFF" strokeOpacity={0.25} strokeWidth={1.1} strokeLinecap="round" />
        )}
        {currentFlowOverlay && wireHoleSt && wireHoleSt.logic !== 'FLOATING' && (
          <path
            d={pathD}
            fill="none"
            stroke="#FEF08A"
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeDasharray="3 12"
            strokeDashoffset={-((snapshot.tickCount ?? 0) * 5) % 15}
          />
        )}
        {wire.label && (
          <g transform={`translate(${mx}, ${wire.routingStyle === 'orthogonal' ? my - 6 : my + arch * 0.45})`}>
            <rect x={-18} y={-8} width={36} height={14} rx={4} fill="#0F172A" stroke={baseStroke} strokeWidth={1} />
            <text y={2} textAnchor="middle" fill="#F8FAFC" fontSize={7.5} fontWeight={600} className="font-mono-tech select-none">
              {wire.label.slice(0, 6)}
            </text>
          </g>
        )}
      </g>
    );
  };

  const renderWorkspaceModule = (comp: BreadboardComponent, isGhost = false) => {
    const ws = parseWorkspaceAnchor(comp.anchorHole);
    if (!ws) return null;
    const cat = COMPONENT_CATALOG[comp.type];
    const w = cat.widthPx ?? 140;
    const h = cat.heightPx ?? 96;
    const pins = getModulePinPositions(comp);
    const isSelected = !isGhost && selectedId === comp.id;
    const act = snapshot.actuators[comp.id];
    const rotDeg = getEffectiveRotation(comp.props);
    const mcx = ws.x + w / 2;
    const mcy = ws.y + h / 2;

    const bodyFill =
      comp.type === 'ARDUINO_UNO' || comp.type === 'ARDUINO_NANO'
        ? '#0E5A6F'
        : comp.type === 'ESP32' || comp.type === 'ESP8266'
        ? '#1E293B'
        : comp.type === 'RPI_PICO' || comp.type === 'RPI_GPIO'
        ? '#14532D'
        : comp.type === 'L298N'
        ? '#7F1D1D'
        : '#172030';

    return (
      <g
        key={isGhost ? `ghost-${comp.id}` : comp.id}
        opacity={isGhost ? 0.55 : 1}
        className={isGhost ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'}
        onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}
      >
        <g transform={rotDeg ? `rotate(${rotDeg} ${mcx} ${mcy})` : undefined}>
          <rect x={ws.x + 4} y={ws.y + 6} width={w} height={h} rx={10} fill="#000000" fillOpacity={0.35} />
          {isSelected && <rect x={ws.x - 3} y={ws.y - 3} width={w + 6} height={h + 6} rx={12} fill="none" stroke="#F59E0B" strokeWidth={2.2} />}
          <rect x={ws.x} y={ws.y} width={w} height={h} rx={9} fill={bodyFill} stroke="#475569" strokeWidth={1.4} />

          {/* Title */}
          <text x={ws.x + w / 2} y={ws.y + 26} textAnchor="middle" fill="#F8FAFC" fontSize={10} fontWeight={700} className="font-mono-tech select-none">
            {cat.shortName}
          </text>

        {/* Specialized Visuals inside Modules */}
        {comp.type === 'LCD_16X2' && (
          <g transform={`translate(${ws.x + 14}, ${ws.y + 32})`}>
            <rect width={w - 28} height={42} rx={4} fill={act?.lcdLines?.[0] || act?.lcdLines?.[1] ? '#3F6212' : '#1E293B'} stroke="#84CC16" strokeWidth={1} />
            <text x={8} y={17} fill="#ECFCCB" fontSize={10} className="font-mono-tech select-none">{act?.lcdLines?.[0] ?? ''}</text>
            <text x={8} y={33} fill="#ECFCCB" fontSize={10} className="font-mono-tech select-none">{act?.lcdLines?.[1] ?? ''}</text>
          </g>
        )}

        {comp.type === 'OLED_DISPLAY' && (
          <g transform={`translate(${ws.x + 16}, ${ws.y + 32})`}>
            <rect width={w - 32} height={48} rx={3} fill="#020617" stroke="#38BDF8" strokeWidth={1} />
            {(act?.oledLines ?? []).map((ln, idx) => (
              <text key={idx} x={6} y={14 + idx * 13} fill="#38BDF8" fontSize={8.5} className="font-mono-tech select-none">{ln}</text>
            ))}
          </g>
        )}

        {comp.type === 'NEOPIXEL_STRIP' && (
          <g transform={`translate(${ws.x + 14}, ${ws.y + 34})`}>
            {(act?.neopixelColors ?? Array(8).fill('#1E293B')).map((col, idx) => (
              <rect key={idx} x={idx * 20} y={0} width={16} height={16} rx={3} fill={col} stroke="#475569" strokeWidth={0.8} />
            ))}
          </g>
        )}

        {comp.type === 'DC_MOTOR' && (
          <g transform={`translate(${ws.x + w / 2}, ${ws.y + 52})`}>
            <circle r={20} fill="#334155" stroke="#94A3B8" strokeWidth={1.5} />
            <g transform={`rotate(${((snapshot.tickCount * (act?.motorDir ?? 0) * 28) % 360)})`}>
              <line x1={-14} y1={0} x2={14} y2={0} stroke="#F59E0B" strokeWidth={3} strokeLinecap="round" />
              <line x1={0} y1={-14} x2={0} y2={14} stroke="#F59E0B" strokeWidth={3} strokeLinecap="round" />
            </g>
            <text y={32} textAnchor="middle" fill="#CBD5E1" fontSize={8} className="font-mono-tech select-none">
              {act?.motorRpm ? `${act.motorRpm} RPM` : '0 RPM'}
            </text>
          </g>
        )}

        {(comp.type === 'SERVO_MOTOR' || comp.type === 'STEPPER_28BYJ48') && (
          <g transform={`translate(${ws.x + w / 2}, ${ws.y + 54})`}>
            <circle r={18} fill="#1E293B" stroke="#64748B" strokeWidth={1.5} />
            <g transform={`rotate(${(comp.type === 'SERVO_MOTOR' ? (act?.servoAngle ?? 90) - 90 : act?.stepperAngle ?? 0)})`}>
              <rect x={-4} y={-22} width={8} height={24} rx={4} fill="#F8FAFC" stroke="#0F172A" strokeWidth={1} />
            </g>
            <circle r={5} fill="#F59E0B" />
            <text y={30} textAnchor="middle" fill="#CBD5E1" fontSize={8} className="font-mono-tech select-none">
              {comp.type === 'SERVO_MOTOR' ? `${act?.servoAngle ?? 90}°` : `${act?.stepperAngle ?? 0}°`}
            </text>
          </g>
        )}

        {comp.type === 'DC_POWER_SUPPLY' && (
          <text x={ws.x + w / 2} y={ws.y + 54} textAnchor="middle" fill={comp.props.supplyOn !== false ? '#10B981' : '#EF4444'} fontSize={14} fontWeight={700} className="font-mono-tech select-none">
            {comp.props.supplyOn !== false ? `${(comp.props.supplyVoltage ?? 5).toFixed(1)} V` : 'OFF'}
          </text>
        )}

        {comp.type === 'RELAY_MODULE' && (
          <text x={ws.x + w / 2} y={ws.y + 56} textAnchor="middle" fill={act?.relayEnergized ? '#10B981' : '#94A3B8'} fontSize={10} fontWeight={700} className="font-mono-tech select-none">
            {act?.relayEnergized ? 'NO CLOSED' : 'NC CLOSED'}
          </text>
        )}

        {comp.type === 'SENSOR_HCSR04' && (
          <g transform={`translate(${ws.x + 28}, ${ws.y + 46})`}>
            <circle cx={14} cy={0} r={14} fill="#0F172A" stroke="#94A3B8" strokeWidth={1.5} />
            <circle cx={76} cy={0} r={14} fill="#0F172A" stroke="#94A3B8" strokeWidth={1.5} />
            <text x={45} y={4} textAnchor="middle" fill="#38BDF8" fontSize={8.5} className="font-mono-tech select-none">
              {comp.props.distanceCm ?? 45}cm
            </text>
          </g>
        )}

        {comp.type === 'KEYPAD_4X4' && !isGhost && (
          <g transform={`translate(${ws.x + 14}, ${ws.y + 34})`}>
            {[
              ['1', '2', '3', 'A'],
              ['4', '5', '6', 'B'],
              ['7', '8', '9', 'C'],
              ['*', '0', '#', 'D'],
            ].map((rowArr, r) =>
              rowArr.map((k, ci) => {
                const pressed = comp.props.activeKey === k;
                return (
                  <g
                    key={k}
                    transform={`translate(${ci * 31}, ${r * 28})`}
                    className="cursor-pointer"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onToggleComponentInteraction(comp.id, true, { key: pressed ? null : k });
                    }}
                  >
                    <rect width={27} height={24} rx={4} fill={pressed ? '#F59E0B' : '#334155'} stroke="#64748B" strokeWidth={0.8} />
                    <text x={13.5} y={16} textAnchor="middle" fill={pressed ? '#0F172A' : '#F8FAFC'} fontSize={10} fontWeight={700} className="font-mono-tech select-none">
                      {k}
                    </text>
                  </g>
                );
              })
            )}
          </g>
        )}
        </g>

        {/* Header Pin Terminals (coordinates already rotated by getModulePinPositions) */}
        {pins.map((pin, idx) => {
          const st = snapshot.holes[pin.id];
          const pinCol = st?.logic === 'HIGH' ? '#EF4444' : st?.logic === 'LOW' ? '#3B82F6' : '#94A3B8';
          return (
            <g key={pin.id}>
              <circle cx={pin.x} cy={pin.y} r={4.2} fill="#0F172A" stroke={pinCol} strokeWidth={1.6} />
              <circle cx={pin.x} cy={pin.y} r={1.8} fill="#E2E8F0" />
            </g>
          );
        })}
      </g>
    );
  };

  const renderComponent = (comp: BreadboardComponent, isGhost = false) => {
    if (comp.anchorHole.startsWith('ws:')) {
      return renderWorkspaceModule(comp, isGhost);
    }

    const pts = comp.pinHoles.map((h) => getHoleCoords(h, components, holeOpts)).filter((p): p is { x: number; y: number } => Boolean(p));
    if (pts.length === 0) return null;

    const isSelected = !isGhost && selectedId === comp.id;
    const cat = getCatalogForComponent(comp);
    const hasDiag = !isGhost && snapshot.icDiagnostics.some((d) => d.componentId === comp.id);
    const isDamaged =
      !isGhost &&
      (Boolean(snapshot.leds[comp.id]?.burnedOut) ||
        Boolean(snapshot.capacitors[comp.id]?.reversePolarity) ||
        Boolean(snapshot.resistors[comp.id]?.overPower) ||
        snapshot.alerts.some((d) => d.severity === 'error' && d.componentId === comp.id));
    const opacity = isGhost ? 0.55 : 1;

    // DIP Switch Banks (4-way / 8-way)
    if (comp.type === 'DIP_SWITCH_4' || comp.type === 'DIP_SWITCH_8') {
      const half = cat.pinCount / 2;
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const cx = (minX + maxX) / 2;
      const x = minX + 4;
      const y = minY - 6;
      const w = maxX - minX - 8;
      const h = maxY - minY + 12;
      const states = comp.props.dipStates ?? Array(half).fill(false);

      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className={isGhost ? 'pointer-events-none' : 'cursor-pointer'} onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((pt, idx) => (
            <rect key={idx} x={pt.x - (pt.x < cx ? 2 : 7)} y={pt.y - 3} width={9} height={6} rx={1} fill="#CBD5E1" />
          ))}
          {isSelected && <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={5} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <rect x={x} y={y} width={w} height={h} rx={3} fill="#B91C1C" stroke="#7F1D1D" strokeWidth={1.2} />
          {Array.from({ length: half }, (_, i) => {
            const ry = pts[i].y - 5;
            const on = Boolean(states[i]);
            return (
              <g
                key={i}
                onPointerDown={
                  isGhost
                    ? undefined
                    : (e) => {
                        e.stopPropagation();
                        onSelect(comp.id);
                        onToggleComponentInteraction(comp.id, undefined, { dipIdx: i });
                      }
                }
              >
                <rect x={x + 4} y={ry} width={w - 8} height={10} rx={2} fill="#1E293B" />
                <rect x={on ? x + w - 14 : x + 5} y={ry + 1.5} width={9} height={7} rx={1.5} fill={on ? '#F8FAFC' : '#94A3B8'} />
              </g>
            );
          })}
        </g>
      );
    }

    // Standard & Custom DIP/SMD ICs
    if (cat.isDipIc && comp.type !== 'SEVEN_SEG') {
      const rotDeg = getEffectiveRotation(comp.props);
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const x = minX + 4;
      const y = minY - 6;
      const w = maxX - minX - 8;
      const h = maxY - minY + 12;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const isSmd = comp.type === 'CUSTOM_IC' && comp.props.customIcSpec?.packageType === 'SMD';

      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className={isGhost ? 'pointer-events-none' : 'cursor-grab active:cursor-grabbing'} onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((pt, idx) => (
            <rect
              key={idx}
              x={pt.x - (pt.x < cx ? 2 : 7)}
              y={pt.y - 3}
              width={9}
              height={isSmd ? 4.5 : 6}
              rx={isSmd ? 0.5 : 1}
              fill={isSmd ? '#EAB308' : '#CBD5E1'}
              stroke="#475569"
              strokeWidth={0.6}
            />
          ))}
          <rect x={x + 3} y={y + 4} width={w} height={h} rx={4} fill="#000000" fillOpacity={0.25} />
          {(isSelected || hasDiag || isDamaged) && (
            <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={6} fill="none" stroke={hasDiag || isDamaged ? '#EF4444' : '#F59E0B'} strokeWidth={2} strokeDasharray={(hasDiag || isDamaged) && !isSelected ? '4 2' : undefined} />
          )}
          <rect x={x} y={y} width={w} height={h} rx={isSmd ? 1.5 : 3.5} fill={isSmd ? '#0F172A' : '#181F2A'} stroke={isSmd ? '#475569' : '#334155'} strokeWidth={1.2} />
          {rotDeg === 180 ? (
            <>
              <path d={`M ${cx - 6} ${y + h} A 6 6 0 0 1 ${cx + 6} ${y + h}`} fill="#0B0F17" stroke="#334155" strokeWidth={0.8} />
              <circle cx={x + w - 6} cy={y + h - 8} r={2.2} fill="#64748B" />
            </>
          ) : (
            <>
              <path d={`M ${cx - 6} ${y} A 6 6 0 0 0 ${cx + 6} ${y}`} fill="#0B0F17" stroke="#334155" strokeWidth={0.8} />
              <circle cx={x + 6} cy={y + 8} r={2.2} fill="#64748B" />
            </>
          )}
          <text x={cx} y={cy + 3} textAnchor="middle" fill="#E2E8F0" fontSize={8.2} fontWeight={600} transform={`rotate(${rotDeg === 180 ? 90 : -90} ${cx} ${cy})`} className="font-mono-tech select-none">
            {cat.shortName}
          </text>
          {(hasDiag || isDamaged) && (
            <g transform={`translate(${cx}, ${rotDeg === 180 ? y + 8 : y + h - 8})`}>
              <circle r={6} fill="#EF4444" />
              <text y={3} textAnchor="middle" fill="#FFFFFF" fontSize={8} fontWeight={700}>!</text>
            </g>
          )}
        </g>
      );
    }

    // 7-Segment Display
    if (comp.type === 'SEVEN_SEG') {
      const rotDeg = getEffectiveRotation(comp.props);
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const x = minX - 10;
      const y = minY - 10;
      const w = maxX - minX + 20;
      const h = maxY - minY + 20;
      const evalSeg = snapshot.sevenSegs[comp.id];
      const segs = evalSeg?.segments ?? { a: false, b: false, c: false, d: false, e: false, f: false, g: false, dp: false };
      const segOn = '#FF2E43';
      const segOff = '#262E3D';
      const cx = x + w / 2;
      const cy = y + h / 2;

      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className={isGhost ? 'pointer-events-none' : 'cursor-grab'} onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((pt, idx) => <circle key={idx} cx={pt.x} cy={pt.y} r={3.5} fill="#CBD5E1" stroke="#475569" strokeWidth={0.8} />)}
          <rect x={x + 4} y={y + 6} width={w} height={h} rx={6} fill="#000000" fillOpacity={0.3} />
          {isSelected && <rect x={x - 3} y={y - 3} width={w + 6} height={h + 6} rx={8} fill="none" stroke="#F59E0B" strokeWidth={2.2} />}
          <rect x={x} y={y} width={w} height={h} rx={5} fill="#111827" stroke="#334155" strokeWidth={1.5} />
          <g transform={rotDeg === 180 ? `rotate(180 ${cx} ${cy})` : undefined}>
            <g transform={`translate(${cx - 18}, ${cy - 34}) skewX(-5)`}>
              <polygon points="4,0 30,0 26,6 8,6" fill={segs.a ? segOn : segOff} />
              <polygon points="31,2 35,6 33,30 27,27 29,6" fill={segs.b ? segOn : segOff} />
              <polygon points="28,36 33,39 30,63 26,67 24,61" fill={segs.c ? segOn : segOff} />
              <polygon points="4,68 26,68 22,62 8,62" fill={segs.d ? segOn : segOff} />
              <polygon points="2,39 7,36 6,61 1,64 0,60" fill={segs.e ? segOn : segOff} />
              <polygon points="3,6 9,8 7,28 2,31 0,27" fill={segs.f ? segOn : segOff} />
              <polygon points="6,31 28,31 31,34 28,37 6,37 3,34" fill={segs.g ? segOn : segOff} />
              <circle cx={38} cy={65} r={3} fill={segs.dp ? segOn : segOff} />
            </g>
          </g>
        </g>
      );
    }

    // 9V Battery
    if (comp.type === 'BATTERY_9V') {
      const rotDeg = getEffectiveRotation(comp.props);
      const pPos = pts[0];
      const pNeg = pts[1] ?? pts[0];
      const isOn = comp.props.batteryOn !== false;
      const isHoriz = rotDeg === 90 || rotDeg === 270;
      const bx = isHoriz ? (pPos.x + pNeg.x) / 2 : Math.min(pPos.x, pNeg.x) - 34;
      const by = isHoriz ? Math.min(pPos.y, pNeg.y) - 48 : Math.min(pPos.y, pNeg.y) - 10;
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-pointer" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={isHoriz ? bx - 8 : bx + 26} y1={isHoriz ? by + 34 : by + 12} x2={pPos.x} y2={pPos.y} stroke="#DC2626" strokeWidth={3} strokeLinecap="round" />
          <line x1={isHoriz ? bx + 8 : bx + 26} y1={isHoriz ? by + 34 : by + 28} x2={pNeg.x} y2={pNeg.y} stroke="#1E293B" strokeWidth={3} strokeLinecap="round" />
          <circle cx={pPos.x} cy={pPos.y} r={3.6} fill="#EF4444" />
          <circle cx={pNeg.x} cy={pNeg.y} r={3.6} fill="#334155" />
          <g transform={rotDeg ? `rotate(${rotDeg} ${bx - 2} ${by + 19})` : undefined}>
            {isSelected && <rect x={bx - 33} y={by - 5} width={62} height={48} rx={8} fill="none" stroke="#F59E0B" strokeWidth={2} />}
            <rect x={bx - 30} y={by - 2} width={56} height={42} rx={6} fill="#111827" stroke="#334155" strokeWidth={1.2} />
            <rect x={bx - 30} y={by - 2} width={18} height={42} rx={4} fill="#D97706" />
            <text x={bx - 2} y={by + 18} textAnchor="middle" fill="#F8FAFC" fontSize={10} fontWeight={700} className="font-mono-tech select-none">9V</text>
            <text x={bx - 2} y={by + 30} textAnchor="middle" fill={isOn ? '#10B981' : '#EF4444'} fontSize={8} fontWeight={600} className="font-mono-tech select-none">{isOn ? 'ON' : 'OFF'}</text>
          </g>
        </g>
      );
    }

    // Battery Voltage Indicator (OLED Digital Readout + Low-Power Warning LED)
    if (comp.type === 'BATTERY_INDICATOR') {
      const pPos = pts[0];
      const pNeg = pts[1] ?? pts[0];
      const mx = (pPos.x + pNeg.x) / 2;
      const my = (pPos.y + pNeg.y) / 2;
      const angleDeg = (Math.atan2(pNeg.y - pPos.y, pNeg.x - pPos.x) * 180) / Math.PI;
      const status = evaluateBatteryIndicator(comp, snapshot);
      const textCol = !status.connected
        ? '#64748B'
        : status.isLowPower
        ? '#FCA5A5'
        : '#38BDF8';
      const barCol = status.isLowPower
        ? '#EF4444'
        : status.chargePct < 55
        ? '#F59E0B'
        : '#10B981';

      return (
        <g
          key={isGhost ? `ghost-${comp.id}` : comp.id}
          opacity={opacity}
          className={isGhost ? 'pointer-events-none' : 'cursor-grab'}
          onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}
        >
          <circle cx={pPos.x} cy={pPos.y} r={3.6} fill="#EF4444" stroke="#0F172A" strokeWidth={0.8} />
          <circle cx={pNeg.x} cy={pNeg.y} r={3.6} fill="#334155" stroke="#0F172A" strokeWidth={0.8} />
          <g transform={`translate(${mx}, ${my}) rotate(${angleDeg})`}>
            {isSelected && (
              <rect x={-31} y={-19} width={62} height={38} rx={7} fill="none" stroke="#F59E0B" strokeWidth={2} />
            )}
            <rect
              x={-28}
              y={-16}
              width={56}
              height={32}
              rx={5}
              fill="#0F172A"
              stroke={status.isLowPower ? '#EF4444' : '#334155'}
              strokeWidth={1.4}
            />
            <rect x={-24} y={-12} width={38} height={24} rx={3} fill="#020617" stroke="#1E293B" strokeWidth={0.8} />
            <text
              x={-5}
              y={1}
              textAnchor="middle"
              fill={textCol}
              fontSize={9.5}
              fontWeight={700}
              className="font-mono-tech select-none"
            >
              {status.formattedVoltage}
            </text>
            {/* Battery Charge Bar */}
            <rect x={-21} y={4.5} width={32} height={4.5} rx={1} fill="#1E293B" />
            {status.connected && (
              <rect
                x={-21}
                y={4.5}
                width={Math.max(2, (32 * status.chargePct) / 100)}
                height={4.5}
                rx={1}
                fill={barCol}
              />
            )}
            {/* Low-Power Warning LED (Red) */}
            {status.isLowPower && (
              <circle cx={21} cy={-6} r={6} fill="#EF4444" fillOpacity={0.3} />
            )}
            <circle
              cx={21}
              cy={-6}
              r={3.5}
              fill={status.isLowPower ? '#EF4444' : '#3F1D20'}
              stroke="#020617"
              strokeWidth={0.7}
            />
            {/* Healthy OK LED (Green) */}
            <circle
              cx={21}
              cy={6}
              r={2.5}
              fill={status.connected && !status.isLowPower ? '#10B981' : '#1E293B'}
              stroke="#020617"
              strokeWidth={0.6}
            />
          </g>
        </g>
      );
    }

    // Proteus Discrete Transistors & Power Switches (TO-92 / TO-220 / ACS712)
    if (
      comp.type === 'TRANSISTOR_NPN' ||
      comp.type === 'TRANSISTOR_PNP' ||
      comp.type === 'MOSFET_N' ||
      comp.type === 'SCR_TRIAC' ||
      comp.type === 'SENSOR_ACS712'
    ) {
      const rotDeg = getEffectiveRotation(comp.props);
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const px = pts[0].x;
      const cy = (minY + maxY) / 2;
      const flip = rotDeg === 180;
      const bx = flip ? px + 16 : px - 16;
      const pState = snapshot.proteusPartStates?.[comp.id];
      const isPower = comp.type === 'MOSFET_N' || comp.type === 'SCR_TRIAC';
      const isAcs = comp.type === 'SENSOR_ACS712';
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => (
            <g key={i}>
              <line x1={bx} y1={p.y} x2={p.x} y2={p.y} stroke="#CBD5E1" strokeWidth={2.2} />
              <circle cx={p.x} cy={p.y} r={3} fill="#CBD5E1" />
            </g>
          ))}
          {isSelected && <rect x={bx - 14} y={minY - 5} width={28} height={maxY - minY + 10} rx={5} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          {isAcs ? (
            <>
              <rect x={bx - 12} y={minY - 2} width={24} height={maxY - minY + 4} rx={3} fill="#1D4ED8" stroke="#60A5FA" strokeWidth={1} />
              <text x={bx} y={cy + 3} textAnchor="middle" fill="#FFFFFF" fontSize={6.5} fontWeight={700} transform={`rotate(-90 ${bx} ${cy})`} className="font-mono-tech select-none">ACS712</text>
            </>
          ) : isPower ? (
            <>
              <rect x={bx - 11} y={minY - 1} width={8} height={maxY - minY + 2} rx={1} fill="#94A3B8" />
              <rect x={bx - 3} y={minY + 1} width={13} height={maxY - minY - 2} rx={2} fill="#111827" stroke={pState?.active ? '#10B981' : '#334155'} strokeWidth={1.1} />
              <text x={bx + 3.5} y={cy + 2} textAnchor="middle" fill="#E2E8F0" fontSize={6} fontWeight={700} transform={`rotate(-90 ${bx + 3.5} ${cy})`} className="font-mono-tech select-none">
                {comp.type === 'MOSFET_N' ? 'IRF540' : 'BT136'}
              </text>
            </>
          ) : (
            <>
              <path
                d={`M ${bx - 8} ${cy - 12} A 10 12 0 1 1 ${bx - 8} ${cy + 12} Z`}
                fill="#111827"
                stroke={pState?.active ? '#06B6D4' : '#475569'}
                strokeWidth={1.2}
              />
              <text x={bx} y={cy + 2.5} textAnchor="middle" fill="#E2E8F0" fontSize={6.2} fontWeight={700} className="font-mono-tech select-none">
                {comp.type === 'TRANSISTOR_NPN' ? 'NPN' : 'PNP'}
              </text>
            </>
          )}
        </g>
      );
    }

    // 5x20mm Glass Fuse
    if (comp.type === 'FUSE_GLASS') {
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
      const blown = Boolean(snapshot.proteusPartStates?.[comp.id]?.blown || comp.props.fuseBlown);
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#CBD5E1" strokeWidth={2.2} />
          <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
            {(isSelected || blown) && <rect x={-18} y={-9} width={36} height={18} rx={4} fill="none" stroke={blown ? '#EF4444' : '#F59E0B'} strokeWidth={1.8} />}
            <rect x={-15} y={-5.5} width={30} height={11} rx={2} fill="#0F172A" fillOpacity={0.45} stroke="#94A3B8" strokeWidth={1.1} />
            <rect x={-15} y={-5.5} width={6} height={11} fill="#CBD5E1" />
            <rect x={9} y={-5.5} width={6} height={11} fill="#CBD5E1" />
            {!blown ? (
              <line x1={-9} y1={0} x2={9} y2={0} stroke="#FBBF24" strokeWidth={1.5} />
            ) : (
              <path d="M -9 0 L -3 -2 M 3 2 L 9 0" stroke="#EF4444" strokeWidth={1.4} />
            )}
          </g>
        </g>
      );
    }

    // Quartz Crystal HC-49S & 2P Screw Terminal
    if (comp.type === 'CRYSTAL_16MHZ' || comp.type === 'SCREW_TERMINAL_2P') {
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
      const isXtal = comp.type === 'CRYSTAL_16MHZ';
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#CBD5E1" strokeWidth={2.2} />
          <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
            {isSelected && <rect x={-17} y={-10} width={34} height={20} rx={5} fill="none" stroke="#F59E0B" strokeWidth={1.8} />}
            {isXtal ? (
              <>
                <rect x={-13} y={-6} width={26} height={12} rx={6} fill="#CBD5E1" stroke="#475569" strokeWidth={1} />
                <text x={0} y={2.5} textAnchor="middle" fill="#0F172A" fontSize={6.2} fontWeight={700} className="font-mono-tech select-none">
                  {comp.props.crystalFreqMhz ?? 16}M
                </text>
              </>
            ) : (
              <>
                <rect x={-14} y={-8} width={28} height={16} rx={2} fill="#15803D" stroke="#22C55E" strokeWidth={1} />
                <circle cx={-6.5} cy={0} r={3.5} fill="#F59E0B" />
                <circle cx={6.5} cy={0} r={3.5} fill="#F59E0B" />
              </>
            )}
          </g>
        </g>
      );
    }

    // 10-Segment LED Bar Graph (20-pin DIP)
    if (comp.type === 'BARGRAPH_10SEG' && pts.length >= 20) {
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const bars = snapshot.proteusPartStates?.[comp.id]?.bars ?? Array(10).fill(false);
      const mode = comp.props.bargraphColorMode ?? 'multi';
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={3.2} fill="#CBD5E1" />
          ))}
          {isSelected && <rect x={minX + 2} y={minY - 8} width={maxX - minX - 4} height={maxY - minY + 16} rx={4} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <rect x={minX + 5} y={minY - 5} width={maxX - minX - 10} height={maxY - minY + 10} rx={3} fill="#0F172A" stroke="#334155" strokeWidth={1.2} />
          {Array.from({ length: 10 }, (_, idx) => {
            const py = pts[idx].y;
            const lit = Boolean(bars[idx]);
            const col =
              mode === 'green' ? '#22C55E' : mode === 'red' ? '#EF4444' : mode === 'cyan' ? '#06B6D4' : idx < 5 ? '#22C55E' : idx < 8 ? '#F59E0B' : '#EF4444';
            return (
              <rect
                key={idx}
                x={minX + 10}
                y={py - 4}
                width={maxX - minX - 20}
                height={8}
                rx={1.5}
                fill={lit ? col : '#1E293B'}
              />
            );
          })}
        </g>
      );
    }

    // TO-220 Regulators (7805, 7809, 7812, 7905, LM317)
    if (comp.type.startsWith('REGULATOR_')) {
      const rotDeg = getEffectiveRotation(comp.props);
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const px = pts[0].x;
      const y = minY - 4;
      const h = maxY - minY + 8;
      const flip = rotDeg === 180;
      const x = flip ? px + 16 : px - 16;
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => (
            <g key={i}>
              <line x1={flip ? p.x + 8 : p.x - 8} y1={p.y} x2={p.x} y2={p.y} stroke="#CBD5E1" strokeWidth={2.5} />
              <circle cx={p.x} cy={p.y} r={3.2} fill="#CBD5E1" />
            </g>
          ))}
          {isSelected && <rect x={x - 14} y={y - 3} width={28} height={h + 6} rx={4} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <rect x={flip ? x + 2 : x - 11} y={y} width={9} height={h} rx={1.5} fill="#94A3B8" stroke="#475569" strokeWidth={0.8} />
          <circle cx={flip ? x + 6.5 : x - 6.5} cy={y + h / 2} r={2.2} fill="#1E293B" />
          <rect x={flip ? x - 10 : x - 2} y={y + 2} width={12} height={h - 4} rx={2} fill="#181F2A" stroke="#334155" strokeWidth={1} />
          <text x={flip ? x - 4 : x + 4} y={y + h / 2 + 2} textAnchor="middle" fill="#E2E8F0" fontSize={6.8} fontWeight={600} transform={`rotate(${flip ? 90 : -90} ${flip ? x - 4 : x + 4} ${y + h / 2})`} className="font-mono-tech select-none">
            {cat.shortName.split(' ')[0]}
          </text>
        </g>
      );
    }

    // Resistor (4-band or 5-band)
    if (comp.type === 'RESISTOR') {
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
      const bands = getResistorColorBands(comp.props.resistance ?? 330, comp.props.bandMode ?? '4-band');
      const overPower = !isGhost && snapshot.resistors[comp.id]?.overPower;

      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#CBD5E1" strokeWidth={2.5} strokeLinecap="round" />
          <circle cx={p1.x} cy={p1.y} r={3} fill="#CBD5E1" />
          <circle cx={p2.x} cy={p2.y} r={3} fill="#CBD5E1" />
          <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
            {(isSelected || overPower) && <rect x={-17} y={-8} width={34} height={16} rx={5} fill="none" stroke={overPower ? '#EF4444' : '#F59E0B'} strokeWidth={2} />}
            <rect x={-14} y={-5.5} width={28} height={11} rx={4} fill={comp.props.bandMode === '5-band' ? '#7DD3FC' : '#DEC29B'} stroke="#64748B" strokeWidth={1} />
            {bands.map((col, idx) => (
              <rect key={idx} x={-10 + idx * 4.4} y={-5.2} width={2.5} height={10.4} fill={col} />
            ))}
          </g>
        </g>
      );
    }

    // Potentiometer / Trimpot
    if (comp.type === 'POTENTIOMETER') {
      const rotDeg = getEffectiveRotation(comp.props);
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const cx = p2.x + (rotDeg === 180 ? 16 : -16);
      const cy = p2.y;
      const pos = comp.props.wiperPos ?? 50;
      const rot = -135 + (pos / 100) * 270 + (rotDeg === 180 ? 180 : 0);
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => (
            <g key={i}>
              <line x1={cx} y1={p.y} x2={p.x} y2={p.y} stroke="#CBD5E1" strokeWidth={2} />
              <circle cx={p.x} cy={p.y} r={3} fill="#CBD5E1" />
            </g>
          ))}
          {isSelected && <circle cx={cx} cy={cy} r={19} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <circle cx={cx} cy={cy} r={15} fill="#1E293B" stroke="#64748B" strokeWidth={1.4} />
          <g transform={`translate(${cx}, ${cy}) rotate(${rot})`}>
            <circle r={9} fill="#334155" />
            <line x1={0} y1={0} x2={0} y2={-8} stroke="#F59E0B" strokeWidth={2.4} strokeLinecap="round" />
          </g>
        </g>
      );
    }

    // LDR & Thermistor
    if (comp.type === 'LDR' || comp.type === 'THERMISTOR') {
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#CBD5E1" strokeWidth={2.2} />
          {isSelected && <circle cx={mx} cy={my} r={12} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          {comp.type === 'LDR' ? (
            <>
              <circle cx={mx} cy={my} r={8.5} fill="#B45309" stroke="#FDE68A" strokeWidth={1} />
              <path d={`M ${mx - 5} ${my - 2} Q ${mx} ${my - 5} ${mx + 5} ${my - 2} Q ${mx} ${my + 2} ${mx - 5} ${my + 3}`} fill="none" stroke="#DC2626" strokeWidth={1.4} />
            </>
          ) : (
            <ellipse cx={mx} cy={my} rx={6} ry={8} fill="#0F172A" stroke="#38BDF8" strokeWidth={1.2} />
          )}
        </g>
      );
    }

    // Capacitors (Ceramic, Electrolytic, Variable) & Inductor
    if (comp.type === 'CAP_CERAMIC' || comp.type === 'CAP_ELECTROLYTIC' || comp.type === 'CAP_VARIABLE' || comp.type === 'INDUCTOR') {
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const revWarn = !isGhost && snapshot.capacitors[comp.id]?.reversePolarity;

      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#CBD5E1" strokeWidth={2.2} />
          <circle cx={p1.x} cy={p1.y} r={3} fill="#CBD5E1" />
          <circle cx={p2.x} cy={p2.y} r={3} fill="#CBD5E1" />
          {(isSelected || revWarn) && <circle cx={mx} cy={my} r={13} fill="none" stroke={revWarn ? '#EF4444' : '#F59E0B'} strokeWidth={2} />}
          {comp.type === 'CAP_CERAMIC' && <ellipse cx={mx} cy={my} rx={7} ry={8} fill="#D97706" stroke="#92400E" strokeWidth={1.2} />}
          {comp.type === 'CAP_VARIABLE' && (
            <>
              <rect x={mx - 8} y={my - 8} width={16} height={16} rx={3} fill="#16A34A" stroke="#14532D" strokeWidth={1.2} />
              <circle cx={mx} cy={my} r={4.5} fill="#CBD5E1" />
            </>
          )}
          {comp.type === 'CAP_ELECTROLYTIC' && (
            <>
              <circle cx={mx} cy={my} r={9.5} fill="#1E3A8A" stroke="#60A5FA" strokeWidth={1.2} />
              <path d={`M ${mx - 6} ${my + 4} L ${mx + 6} ${my + 4}`} stroke="#F8FAFC" strokeWidth={2} />
              <text x={p1.x + 6} y={p1.y + 2} fill="#DC2626" fontSize={8} fontWeight={700} className="select-none">+</text>
            </>
          )}
          {comp.type === 'INDUCTOR' && (
            <g transform={`translate(${mx}, ${my}) rotate(${(Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI - 90})`}>
              <rect x={-7} y={-13} width={14} height={26} rx={4} fill="#065F46" stroke="#34D399" strokeWidth={1} />
              {[-8, -3, 2, 7].map((yy) => (
                <line key={yy} x1={-6} y1={yy} x2={6} y2={yy} stroke="#D97706" strokeWidth={2} />
              ))}
            </g>
          )}
        </g>
      );
    }

    // Diodes (Rectifier, Zener, Schottky)
    if (comp.type === 'DIODE_RECTIFIER' || comp.type === 'DIODE_ZENER' || comp.type === 'DIODE_SCHOTTKY') {
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const angle = (Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI;
      const bodyFill = comp.type === 'DIODE_ZENER' ? '#EA580C' : '#111827';
      const bandFill = comp.type === 'DIODE_ZENER' ? '#0F172A' : '#E2E8F0';
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#CBD5E1" strokeWidth={2.2} />
          <g transform={`translate(${mx}, ${my}) rotate(${angle})`}>
            {isSelected && <rect x={-14} y={-7} width={28} height={14} rx={4} fill="none" stroke="#F59E0B" strokeWidth={2} />}
            <rect x={-11} y={-4.5} width={22} height={9} rx={2} fill={bodyFill} stroke="#475569" strokeWidth={1} />
            <rect x={5} y={-4.5} width={3.5} height={9} fill={bandFill} />
          </g>
        </g>
      );
    }

    // LED
    if (comp.type === 'LED') {
      const p1 = pts[0];
      const p2 = pts[1] ?? p1;
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const palette = getEffectiveLedVisual(comp.props);
      const evalState = snapshot.leds[comp.id];
      const lit = !isGhost && evalState?.lit;
      const burned = !isGhost && (evalState?.burnedOut || isDamaged);
      const brightness = evalState?.brightness ?? 0;

      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-pointer" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          <line x1={p1.x} y1={p1.y} x2={mx} y2={my} stroke="#CBD5E1" strokeWidth={2.4} />
          <line x1={p2.x} y1={p2.y} x2={mx} y2={my} stroke="#94A3B8" strokeWidth={2.4} />
          {lit && !burned && <circle cx={mx} cy={my} r={18} fill={palette.glow} fillOpacity={0.38 * brightness} />}
          {isSelected && <circle cx={mx} cy={my} r={12.5} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <circle cx={mx} cy={my} r={9} fill={burned ? '#3F3F46' : palette.body} fillOpacity={burned ? 0.9 : lit ? 0.95 : 0.38} stroke={burned ? '#EF4444' : palette.body} strokeWidth={1.6} />
          {lit && !burned && <circle cx={mx - 2.5} cy={my - 2.5} r={3} fill="#FFFFFF" fillOpacity={0.75 * brightness} />}
          <text x={p1.x + 6} y={p1.y + 2} fill="#DC2626" fontSize={7.5} fontWeight={700} className="select-none">+</text>
          {burned && (
            <g transform={`translate(${mx + 9}, ${my - 9})`}>
              <circle r={6.5} fill="#EF4444" stroke="#0B0F17" strokeWidth={1.2} />
              <text y={3} textAnchor="middle" fill="#FFFFFF" fontSize={8.5} fontWeight={700}>!</text>
            </g>
          )}
        </g>
      );
    }

    // RGB LED (4-pin)
    if (comp.type === 'LED_RGB') {
      const cx = pts[1].x;
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const cy = (minY + maxY) / 2;
      const rgb = snapshot.rgbLeds[comp.id];
      const lit = rgb && (rgb.r > 0 || rgb.g > 0 || rgb.b > 0);
      const col = lit ? `rgb(${rgb.r * 255}, ${rgb.g * 255}, ${rgb.b * 255})` : '#CBD5E1';
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-pointer" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3} fill="#CBD5E1" />)}
          {lit && <circle cx={cx} cy={cy} r={20} fill={col} fillOpacity={0.35} />}
          {isSelected && <circle cx={cx} cy={cy} r={14} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <circle cx={cx} cy={cy} r={10} fill={col} fillOpacity={lit ? 0.95 : 0.45} stroke="#94A3B8" strokeWidth={1.5} />
        </g>
      );
    }

    // Push Button, Slide, Toggle, Rocker, Rotary Switches
    if (comp.type === 'PUSH_BUTTON') {
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
      const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const w = Math.max(24, Math.max(...xs) - Math.min(...xs) - 4);
      const h = Math.max(28, Math.max(...ys) - Math.min(...ys) - 4);
      const isPressed = Boolean(comp.props.pressed || comp.props.latched);
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-pointer" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((pt, i) => <circle key={i} cx={pt.x} cy={pt.y} r={3.5} fill="#CBD5E1" />)}
          {isSelected && <rect x={cx - w / 2 - 4} y={cy - h / 2 - 4} width={w + 8} height={h + 8} rx={6} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <rect x={cx - w / 2} y={cy - h / 2} width={w} height={h} rx={4} fill="#334155" stroke="#1E293B" strokeWidth={1.5} />
          <circle cx={cx} cy={cy} r={isPressed ? 7.5 : 8.5} fill={isPressed ? '#F59E0B' : '#0F172A'} stroke="#64748B" strokeWidth={1.2} />
        </g>
      );
    }

    if (comp.type === 'SLIDE_SWITCH' || comp.type === 'TOGGLE_SWITCH' || comp.type === 'ROCKER_SWITCH') {
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxY = Math.max(...pts.map((p) => p.y));
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const isHoriz = maxX - minX > maxY - minY;
      const span = Math.max(28, Math.max(maxX - minX, maxY - minY) + 8);
      const yTop = cy - span / 2;
      const yBot = cy + span / 2;
      const pos = comp.props.switchPos ?? 'left';
      const closed = comp.props.switchClosed !== false;
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-pointer" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((pt, i) => <circle key={i} cx={pt.x} cy={pt.y} r={3.2} fill="#CBD5E1" />)}
          <g transform={isHoriz ? `rotate(90 ${cx} ${cy})` : undefined}>
            {isSelected && <rect x={cx - 12} y={yTop - 3} width={24} height={span + 6} rx={4} fill="none" stroke="#F59E0B" strokeWidth={2} />}
            <rect x={cx - 9} y={yTop} width={18} height={span} rx={2.5} fill={comp.type === 'ROCKER_SWITCH' ? '#1E293B' : '#475569'} stroke="#0F172A" strokeWidth={1.2} />
            {comp.type === 'TOGGLE_SWITCH' ? (
              <circle cx={cx} cy={pos === 'left' ? yTop + 12 : yBot - 12} r={5.5} fill="#E2E8F0" stroke="#475569" strokeWidth={1.2} />
            ) : comp.type === 'ROCKER_SWITCH' ? (
              <rect x={cx - 6} y={yTop + 4} width={12} height={span - 8} rx={2} fill={closed ? '#DC2626' : '#334155'} />
            ) : (
              <rect x={cx - 5} y={pos === 'left' ? yTop + 4 : yTop + span - 22} width={10} height={18} rx={2} fill="#F59E0B" />
            )}
          </g>
        </g>
      );
    }

    if (comp.type === 'ROTARY_SWITCH') {
      const rotDeg = getEffectiveRotation(comp.props);
      const cx = pts[0].x + (rotDeg === 180 ? 14 : -14);
      const cy = pts[2]?.y ?? pts[0].y;
      const rotPos = comp.props.rotaryPos ?? 0;
      const angle = -60 + rotPos * 40 + (rotDeg === 180 ? 180 : 0);
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-pointer" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3} fill="#CBD5E1" />)}
          {isSelected && <circle cx={cx} cy={cy} r={18} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <circle cx={cx} cy={cy} r={14} fill="#1E293B" stroke="#94A3B8" strokeWidth={1.4} />
          <g transform={`translate(${cx}, ${cy}) rotate(${angle})`}>
            <rect x={-2} y={-11} width={4} height={12} rx={1.5} fill="#F59E0B" />
          </g>
        </g>
      );
    }

    // Piezo Buzzer & LM35
    if (comp.type === 'PIEZO_BUZZER') {
      const mx = (pts[0].x + pts[1].x) / 2;
      const my = (pts[0].y + pts[1].y) / 2;
      const freq = snapshot.actuators[comp.id]?.buzzerFreqHz ?? 0;
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3} fill="#CBD5E1" />)}
          {freq > 0 && <circle cx={mx} cy={my} r={17} fill="none" stroke="#F59E0B" strokeOpacity={0.5} strokeWidth={1.5} strokeDasharray="3 3" />}
          {isSelected && <circle cx={mx} cy={my} r={14} fill="none" stroke="#F59E0B" strokeWidth={2} />}
          <circle cx={mx} cy={my} r={11.5} fill="#181F2A" stroke="#475569" strokeWidth={1.4} />
          <circle cx={mx} cy={my} r={3.5} fill="#0B0F17" stroke="#94A3B8" strokeWidth={0.8} />
        </g>
      );
    }

    if (comp.type === 'SENSOR_LM35') {
      const rotDeg = getEffectiveRotation(comp.props);
      const cx = pts[1].x;
      const cy = pts[1].y;
      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3} fill="#CBD5E1" />)}
          <g transform={rotDeg === 180 ? `rotate(180 ${cx} ${cy})` : undefined}>
            {isSelected && <circle cx={cx - 8} cy={cy} r={12} fill="none" stroke="#F59E0B" strokeWidth={2} />}
            <path d={`M ${cx - 4} ${cy - 9} A 9 9 0 0 0 ${cx - 4} ${cy + 9} Z`} fill="#111827" stroke="#64748B" strokeWidth={1.2} />
          </g>
        </g>
      );
    }

    // Instrument Probes (Scope CH1/CH2, Logic D0-D3, DMM +/-, Freq Counter)
    if (cat.placement === 'probe') {
      const pt = pts[0];
      const probeColors: Record<string, string> = {
        SCOPE_CH1: '#F59E0B',
        SCOPE_CH2: '#06B6D4',
        LOGIC_CH0: '#10B981',
        LOGIC_CH1: '#F59E0B',
        LOGIC_CH2: '#06B6D4',
        LOGIC_CH3: '#A855F7',
        DMM_POS: '#EF4444',
        DMM_NEG: '#94A3B8',
        FREQ_COUNTER: '#A855F7',
      };
      const color = probeColors[comp.type] ?? '#F59E0B';
      const freqState = comp.type === 'FREQ_COUNTER' ? snapshot.freqCounters?.[comp.id] : undefined;
      const label =
        comp.type === 'FREQ_COUNTER'
          ? freqState?.formattedFreq ?? '--- Hz'
          : cat.pins[0]?.name ?? 'PRB';
      const boxWidth = comp.type === 'FREQ_COUNTER' ? 66 : 44;

      return (
        <g key={isGhost ? `ghost-${comp.id}` : comp.id} opacity={opacity} className="cursor-grab active:cursor-grabbing" onPointerDown={isGhost ? undefined : (e) => handleComponentPointerDown(e, comp)}>
          {isSelected && <circle cx={pt.x} cy={pt.y} r={11} fill="none" stroke="#FFFFFF" strokeWidth={1.8} />}
          <circle cx={pt.x} cy={pt.y} r={4} fill="#E2E8F0" stroke="#0F172A" strokeWidth={1} />
          <path d={`M ${pt.x} ${pt.y - 3} L ${pt.x + 12} ${pt.y - 19} L ${pt.x + 12 + boxWidth} ${pt.y - 19} L ${pt.x + 12 + boxWidth} ${pt.y - 4} L ${pt.x + 15} ${pt.y - 4} Z`} fill="#0F172A" stroke={color} strokeWidth={1.6} />
          {comp.type === 'FREQ_COUNTER' && (
            <circle
              cx={pt.x + 18}
              cy={pt.y - 11.5}
              r={2.2}
              fill={
                freqState?.signalState === 'OSCILLATING'
                  ? '#C084FC'
                  : freqState?.signalState === 'STATIC_HIGH'
                  ? '#EF4444'
                  : freqState?.signalState === 'STATIC_LOW'
                  ? '#38BDF8'
                  : '#475569'
              }
            />
          )}
          <text
            x={comp.type === 'FREQ_COUNTER' ? pt.x + 15 + boxWidth / 2 : pt.x + 29}
            y={pt.y - 8}
            textAnchor="middle"
            fill={comp.type === 'FREQ_COUNTER' ? '#E9D5FF' : color}
            fontSize={comp.type === 'FREQ_COUNTER' ? 7.6 : 8.2}
            fontWeight={700}
            className="font-mono-tech select-none"
          >
            {label}
          </text>
        </g>
      );
    }

    return null;
  };

  const wireStartPt = wireStartHole ? getHoleCoords(wireStartHole, components, holeOpts) : null;
  const solderStartPt = solderStartHole ? getHoleCoords(solderStartHole, components, holeOpts) : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full overflow-hidden tech-grid-bg touch-none select-none"
      style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUpOrCancel}
      onPointerCancel={handlePointerUpOrCancel}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/protolab-component')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          const svgPt = clientToSvg(e.clientX, e.clientY);
          if (svgPt) {
            setHoverSvgPt(svgPt);
            const nearest = findNearestHole(svgPt.x, svgPt.y, effectiveBoardCount, 30, components, holeOpts);
            setHoverHole(nearest);
          }
        }
      }}
      onDrop={handleDropFromDrawer}
    >
      <div
        className="w-full h-full origin-top-left"
        style={{ transform: `translate3d(${vp.tx}px, ${vp.ty}px, 0) scale(${vp.scale})` }}
      >
        <div
          className="transition-transform duration-300 ease-out origin-center"
          style={{
            width: totalWidth,
            height: totalHeight,
          }}
        >
          <svg
            ref={svgRef}
            width={totalWidth}
            height={totalHeight}
            viewBox={`0 0 ${totalWidth} ${totalHeight}`}
            className="overflow-visible drop-shadow-[0_24px_40px_rgba(0,0,0,0.65)]"
          >
            {/* Memoized static breadboards / PCB / Stripboard / Perma-Proto boards */}
            {boards.map((b) => (
              <StaticBreadboardChassis
                key={b}
                boardIdx={b}
                totalBoards={effectiveBoardCount}
                mergedBoards={mergedBoards}
                view3D={view3D}
                boardStyle={boardStyle}
                cfg={resolvedCfg}
                protoConfig={protoConfig}
                trackCuts={trackCuts}
                toolMode={toolMode}
                onToggleTrackCut={onToggleTrackCut}
              />
            ))}

            {/* Linked Multi-Board Power Rail Bridges */}
            {bridgePowerRails && effectiveBoardCount > 1 && resolvedCfg.hasRails && boards.map((b) => {
              const items: React.ReactNode[] = [];
              const lp = getHoleCoords(makeRailHole(b, 'L+', resolvedCfg.rows, resolvedCfg.rows), undefined, holeOpts);
              const rp = getHoleCoords(makeRailHole(b, 'R+', resolvedCfg.rows, resolvedCfg.rows), undefined, holeOpts);
              const ln = getHoleCoords(makeRailHole(b, 'L-', Math.max(1, resolvedCfg.rows - 1), resolvedCfg.rows), undefined, holeOpts);
              const rn = getHoleCoords(makeRailHole(b, 'R-', Math.max(1, resolvedCfg.rows - 1), resolvedCfg.rows), undefined, holeOpts);
              if (lp && rp) items.push(<path key={`bi+${b}`} d={`M ${lp.x} ${lp.y} Q ${(lp.x + rp.x) / 2} ${lp.y + 18} ${rp.x} ${rp.y}`} fill="none" stroke="#DC2626" strokeWidth={3} strokeLinecap="round" />);
              if (ln && rn) items.push(<path key={`bi-${b}`} d={`M ${ln.x} ${ln.y} Q ${(ln.x + rn.x) / 2} ${ln.y + 14} ${rn.x} ${rn.y}`} fill="none" stroke="#2563EB" strokeWidth={3} strokeLinecap="round" />);
              if (b < effectiveBoardCount - 1) {
                const p1 = getHoleCoords(makeRailHole(b, 'R+', 1), undefined, holeOpts);
                const p2 = getHoleCoords(makeRailHole(b + 1, 'L+', 1), undefined, holeOpts);
                const n1 = getHoleCoords(makeRailHole(b, 'R-', 2), undefined, holeOpts);
                const n2 = getHoleCoords(makeRailHole(b + 1, 'L-', 2), undefined, holeOpts);
                if (p1 && p2) items.push(<path key={`bl+${b}`} d={`M ${p1.x} ${p1.y} Q ${(p1.x + p2.x) / 2} ${p1.y - 16} ${p2.x} ${p2.y}`} fill="none" stroke="#DC2626" strokeWidth={3.2} strokeLinecap="round" />);
                if (n1 && n2) items.push(<path key={`bl-${b}`} d={`M ${n1.x} ${n1.y} Q ${(n1.x + n2.x) / 2} ${n1.y - 14} ${n2.x} ${n2.y}`} fill="none" stroke="#2563EB" strokeWidth={3.2} strokeLinecap="round" />);
              }
              return <g key={`rail-bridges-${b}`} className="pointer-events-none">{items}</g>;
            })}

            {/* Dynamic Signal / Net Highlight Overlay */}
            {Array.from(highlightedNetHoles).map((hid) => {
              const pt = getHoleCoords(hid, components, holeOpts);
              if (!pt) return null;
              const st = snapshot.holes[hid];
              const ringColor =
                highlightedNetId
                  ? '#06B6D4'
                  : probedHole === hid || wireStartHole === hid
                  ? '#F59E0B'
                  : st?.logic === 'HIGH'
                  ? '#EF4444'
                  : st?.logic === 'LOW'
                  ? '#3B82F6'
                  : '#64748B';
              return (
                <circle
                  key={`hl-${hid}`}
                  cx={pt.x}
                  cy={pt.y}
                  r={8.5}
                  fill={ringColor}
                  fillOpacity={0.22}
                  stroke={ringColor}
                  strokeWidth={1.6}
                  className="pointer-events-none"
                />
              );
            })}

            {/* Components & Modules */}
            {components.map((c) => renderComponent(c, false))}

            {/* Wires */}
            {wires.map(renderWire)}

            {/* Proteus-Style Net Labels on Holes */}
            {netLabels.map((nl) => {
              const p = getHoleCoords(nl.holeId, components, holeOpts);
              if (!p) return null;
              const bw = Math.max(26, nl.name.length * 6.2 + 8);
              return (
                <g
                  key={nl.id}
                  onPointerDown={(e) => {
                    if (toolMode === 'delete' || toolMode === 'label') {
                      e.stopPropagation();
                      onRemoveNetLabel?.(nl.holeId);
                    }
                  }}
                  className="cursor-pointer"
                >
                  <circle cx={p.x} cy={p.y} r={6} fill="none" stroke="#06B6D4" strokeWidth={1.8} />
                  <rect
                    x={p.x - bw / 2}
                    y={p.y - 20}
                    width={bw}
                    height={13}
                    rx={3}
                    fill="#0F172A"
                    stroke="#06B6D4"
                    strokeWidth={1.1}
                  />
                  <text
                    x={p.x}
                    y={p.y - 10.5}
                    textAnchor="middle"
                    fill="#67E8F9"
                    fontSize={8.5}
                    fontWeight={700}
                    className="font-mono-tech select-none"
                  >
                    {nl.name}
                  </text>
                </g>
              );
            })}

            {/* 2D Solder Bridges & Solder Joint Fillets */}
            {solderBridges.map((sb) => {
              const p1 = getHoleCoords(sb.fromHole, components, holeOpts);
              const p2 = getHoleCoords(sb.toHole, components, holeOpts);
              if (!p1 || !p2) return null;
              const fill = sb.quality === 'cold' ? '#94A3B8' : sb.quality === 'overheated' ? '#78716C' : '#E2E8F0';
              const stroke = sb.quality === 'overheated' ? '#451A03' : '#64748B';
              return (
                <g
                  key={sb.id}
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    if (toolMode === 'delete' || (toolMode === 'solder' && solderSubMode === 'desolder')) {
                      e.stopPropagation();
                      onDesolderBridge?.(sb.id);
                    }
                  }}
                >
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={stroke} strokeWidth={9} strokeLinecap="round" />
                  <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke={fill} strokeWidth={6} strokeLinecap="round" />
                  <circle cx={p1.x} cy={p1.y} r={6} fill={fill} stroke={stroke} strokeWidth={1.2} />
                  <circle cx={p2.x} cy={p2.y} r={6} fill={fill} stroke={stroke} strokeWidth={1.2} />
                </g>
              );
            })}

            {solderJoints.map((sj) => {
              const p = getHoleCoords(sj.holeId, components, holeOpts);
              if (!p) return null;
              const fill = sj.quality === 'cold' ? '#94A3B8' : sj.quality === 'overheated' ? '#A8A29E' : '#F1F5F9';
              const halo = sj.quality === 'overheated' ? '#7C2D12' : '#D97706';
              return (
                <g
                  key={sj.id}
                  className="cursor-pointer"
                  onPointerDown={(e) => {
                    if (toolMode === 'delete' || (toolMode === 'solder' && solderSubMode === 'desolder')) {
                      e.stopPropagation();
                      onDesolderJoint?.(sj.id);
                    }
                  }}
                >
                  {sj.quality !== 'cold' && <circle cx={p.x} cy={p.y} r={8.2} fill={halo} fillOpacity={sj.quality === 'overheated' ? 0.55 : 0.25} />}
                  <circle cx={p.x} cy={p.y} r={6.2} fill={fill} stroke="#475569" strokeWidth={1.1} />
                  {sj.quality === 'good' && <circle cx={p.x - 1.5} cy={p.y - 1.5} r={2.2} fill="#FFFFFF" fillOpacity={0.85} />}
                </g>
              );
            })}

            {/* Precision Alignment Crosshairs & Pin Landing Rings */}
            {placementMeta && !placementMeta.isWs && placementMeta.anchorPt && (
              <g className="pointer-events-none">
                <line
                  x1={0}
                  y1={placementMeta.anchorPt.y}
                  x2={totalWidth}
                  y2={placementMeta.anchorPt.y}
                  stroke={placementMeta.hasConflict ? '#EF4444' : 'var(--accent-primary)'}
                  strokeWidth={1.1}
                  strokeDasharray="4 4"
                  strokeOpacity={0.55}
                />
                <line
                  x1={placementMeta.anchorPt.x}
                  y1={0}
                  x2={placementMeta.anchorPt.x}
                  y2={totalHeight}
                  stroke={placementMeta.hasConflict ? '#EF4444' : 'var(--accent-primary)'}
                  strokeWidth={1.1}
                  strokeDasharray="4 4"
                  strokeOpacity={0.55}
                />
                {placementMeta.pins.map((pin) => {
                  const ringColor = pin.occupied ? '#EF4444' : 'var(--accent-primary)';
                  return (
                    <g key={`ghost-pin-${pin.holeId}`}>
                      <circle
                        cx={pin.pt.x}
                        cy={pin.pt.y}
                        r={8.2}
                        fill={ringColor}
                        fillOpacity={pin.occupied ? 0.28 : 0.18}
                        stroke={ringColor}
                        strokeWidth={1.8}
                      />
                      <circle cx={pin.pt.x} cy={pin.pt.y} r={2.2} fill={pin.occupied ? '#FCA5A5' : '#ECFEFF'} />
                    </g>
                  );
                })}
              </g>
            )}

            {/* Ghost Preview */}
            {ghostPreview &&
              renderComponent(
                { id: 'ghost', type: ghostPreview.type, anchorHole: ghostPreview.anchorHole, pinHoles: ghostPreview.pinHoles, props: {} },
                true
              )}

            {/* Live Snapped Coordinate & Conflict Badge on Desktop (Place or Drag) */}
            {!activeTouchPointer && placementMeta && !placementMeta.isWs && placementMeta.anchorPt && (() => {
              const inv = Math.max(0.55, Math.min(1.5, 1 / Math.max(0.4, vp.scale)));
              const badgeColor = placementMeta.hasConflict ? '#EF4444' : 'var(--accent-primary)';
              const text = placementMeta.hasConflict
                ? `⚠ ${placementMeta.anchorShort} · Occupied`
                : `${placementMeta.anchorShort}${placementMeta.pinsSummary ? ` · ${placementMeta.pinsSummary}` : ''}`;
              const w = Math.max(92, text.length * 6.2 + 20);
              return (
                <g
                  className="pointer-events-none"
                  transform={`translate(${placementMeta.anchorPt.x}, ${placementMeta.anchorPt.y - 26 * inv}) scale(${inv * 0.9})`}
                >
                  <rect
                    x={-w / 2}
                    y={-11}
                    width={w}
                    height={21}
                    rx={6}
                    fill="#071016"
                    fillOpacity={0.94}
                    stroke={badgeColor}
                    strokeWidth={1.3}
                  />
                  <text
                    y={3}
                    textAnchor="middle"
                    fill={placementMeta.hasConflict ? '#FCA5A5' : '#ECFEFF'}
                    fontSize={9.5}
                    fontWeight={700}
                    className="font-mono-tech select-none"
                  >
                    {text}
                  </text>
                </g>
              );
            })()}

            {/* Electrically Connected Strip / Rail Highlight (helps avoid accidental shorts) */}
            {connectedStripHoles.length > 1 && (
              <g className="pointer-events-none">
                {connectedStripHoles.map(({ hid, pt }) => (
                  <circle
                    key={`strip-${hid}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={6.4}
                    fill={wireStartHole && wireSameNet ? '#F59E0B' : '#10B981'}
                    fillOpacity={0.14}
                    stroke={wireStartHole && wireSameNet ? '#F59E0B' : '#34D399'}
                    strokeWidth={0.9}
                    strokeOpacity={0.62}
                  />
                ))}
              </g>
            )}

            {/* Persistent Wire Start Anchor Ring */}
            {wireStartPt && (toolMode === 'wire' || toolMode === 'bus') && (
              <g className="pointer-events-none">
                <circle
                  cx={wireStartPt.x}
                  cy={wireStartPt.y}
                  r={11.5}
                  fill={activeWireColor}
                  fillOpacity={0.2}
                  stroke={activeWireColor}
                  strokeWidth={2}
                  strokeDasharray="3 2"
                />
                <circle cx={wireStartPt.x} cy={wireStartPt.y} r={4.2} fill="#FFFFFF" stroke={activeWireColor} strokeWidth={1.8} />
              </g>
            )}

            {/* Live Wire / Bus / Solder Bridge Preview (arched to match routed wire) */}
            {wireStartPt && dragWirePoint && (() => {
              const targetPt = hoverHole ? getHoleCoords(hoverHole, components, holeOpts) ?? dragWirePoint : dragWirePoint;
              const wDist = Math.hypot(targetPt.x - wireStartPt.x, targetPt.y - wireStartPt.y);
              const wArch = Math.min(44, Math.max(12, wDist * 0.17));
              const wmx = (wireStartPt.x + targetPt.x) / 2;
              const wmy = (wireStartPt.y + targetPt.y) / 2 - wArch;
              const liveD = `M ${wireStartPt.x} ${wireStartPt.y} Q ${wmx} ${wmy} ${targetPt.x} ${targetPt.y}`;
              const previewStroke = wireSameNet ? '#F59E0B' : activeWireColor;
              const inv = Math.max(0.55, Math.min(1.5, 1 / Math.max(0.4, vp.scale)));
              const startShort = (wireStartHole ?? '').replace(/^\d+:/, '').replace(/^B\d+:/, '');
              const endShort = hoverHole ? hoverHole.replace(/^\d+:/, '').replace(/^B\d+:/, '') : '';
              const badgeTxt = wireSameNet
                ? `⚠ ${startShort} → ${endShort} · Same node`
                : endShort
                ? `${startShort} → ${endShort}`
                : `From ${startShort}`;
              const bw = Math.max(76, badgeTxt.length * 6.0 + 18);
              return (
                <g className="pointer-events-none">
                  <path
                    d={liveD}
                    fill="none"
                    stroke="#000000"
                    strokeOpacity={0.22}
                    strokeWidth={toolMode === 'bus' ? 8 : 5.5}
                    strokeLinecap="round"
                    transform="translate(1, 3)"
                  />
                  <path
                    d={liveD}
                    fill="none"
                    stroke={previewStroke}
                    strokeWidth={toolMode === 'bus' ? 6 : 3.8}
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                  />
                  <circle cx={wireStartPt.x} cy={wireStartPt.y} r={5.5} fill={activeWireColor} stroke="#0F172A" strokeWidth={1.4} />
                  {hoverHole && hoverHole !== wireStartHole && (
                    <g>
                      <circle cx={targetPt.x} cy={targetPt.y} r={10.5} fill={previewStroke} fillOpacity={0.24} stroke={previewStroke} strokeWidth={2} />
                      <circle cx={targetPt.x} cy={targetPt.y} r={4} fill="#FFFFFF" stroke={previewStroke} strokeWidth={1.8} />
                    </g>
                  )}
                  {!activeTouchPointer && hoverHole && hoverHole !== wireStartHole && (
                    <g transform={`translate(${targetPt.x}, ${targetPt.y - 24 * inv}) scale(${inv * 0.9})`}>
                      <rect
                        x={-bw / 2}
                        y={-11}
                        width={bw}
                        height={20}
                        rx={6}
                        fill="#071016"
                        fillOpacity={0.94}
                        stroke={previewStroke}
                        strokeWidth={1.25}
                      />
                      <text
                        y={2.5}
                        textAnchor="middle"
                        fill={wireSameNet ? '#FCD34D' : '#ECFEFF'}
                        fontSize={9.2}
                        fontWeight={700}
                        className="font-mono-tech select-none"
                      >
                        {badgeTxt}
                      </text>
                    </g>
                  )}
                </g>
              );
            })()}

            {/* Floating Magnified Touch Loupe (prevents thumb occlusion on mobile) */}
            {activeTouchPointer && hoverHole && (toolMode === 'place' || toolMode === 'wire' || toolMode === 'bus' || toolMode === 'solder' || draggingComp) && (() => {
              const hp = getHoleCoords(hoverHole, components, holeOpts);
              if (!hp) return null;
              const inv = Math.max(0.55, Math.min(1.65, 1 / Math.max(0.35, vp.scale)));
              const labelText = hoverHole.replace(/^B\d+:/, '');
              const st = snapshot.holes[hoverHole];
              const voltText = st && st.voltage !== null ? `${st.voltage.toFixed(1)}V` : 'FLT';
              const loupeR = 28 * inv * 0.85;
              const loupeCy = hp.y - 54 * inv * 0.9;
              const clipId = 'touch-loupe-clip';
              const nearbyHoles = Object.keys(snapshot.holes)
                .map((id) => ({ id, p: getHoleCoords(id, components, holeOpts) }))
                .filter((item): item is { id: string; p: { x: number; y: number } } => {
                  if (!item.p) return false;
                  return Math.hypot(item.p.x - hp.x, item.p.y - hp.y) <= 28;
                });
              return (
                <g className="pointer-events-none">
                  <defs>
                    <clipPath id={clipId}>
                      <circle cx={hp.x} cy={loupeCy} r={loupeR} />
                    </clipPath>
                  </defs>
                  {/* Target crosshair under finger */}
                  <circle cx={hp.x} cy={hp.y} r={11 * inv * 0.72} fill="var(--accent-primary)" fillOpacity={0.18} stroke="var(--accent-primary)" strokeWidth={1.6 * inv * 0.78} />
                  <line x1={hp.x} y1={loupeCy + loupeR} x2={hp.x} y2={hp.y - 10 * inv * 0.7} stroke="var(--accent-primary)" strokeWidth={1.4 * inv * 0.8} strokeDasharray="3 2" opacity={0.85} />
                  {/* Loupe outer bezel */}
                  <circle cx={hp.x} cy={loupeCy} r={loupeR + 1.5} fill="#0C0D11" fillOpacity={0.94} stroke="var(--accent-primary)" strokeWidth={2.2 * inv * 0.75} />
                  {/* Magnified mini-view (1.8x) inside clip */}
                  <g clipPath={`url(#${clipId})`}>
                    <g transform={`translate(${hp.x}, ${loupeCy}) scale(1.75) translate(${-hp.x}, ${-hp.y})`}>
                      {nearbyHoles.map(({ id, p }) => {
                        const nst = snapshot.holes[id];
                        const isCur = id === hoverHole;
                        const fill = isCur ? 'var(--accent-primary)' : nst?.logic === 'HIGH' ? '#10B981' : nst?.logic === 'LOW' ? '#64748B' : '#334155';
                        return (
                          <circle
                            key={id}
                            cx={p.x}
                            cy={p.y}
                            r={isCur ? 3.4 : 2.3}
                            fill={fill}
                            stroke={isCur ? '#ECFEFF' : '#0F172A'}
                            strokeWidth={isCur ? 0.9 : 0.4}
                          />
                        );
                      })}
                    </g>
                    <line x1={hp.x - 8 * inv * 0.8} y1={loupeCy} x2={hp.x + 8 * inv * 0.8} y2={loupeCy} stroke="var(--accent-primary)" strokeWidth={1.1 * inv * 0.75} opacity={0.75} />
                    <line x1={hp.x} y1={loupeCy - 8 * inv * 0.8} x2={hp.x} y2={loupeCy + 8 * inv * 0.8} stroke="var(--accent-primary)" strokeWidth={1.1 * inv * 0.75} opacity={0.75} />
                  </g>
                  {/* Readout badge under loupe rim */}
                  <g transform={`translate(${hp.x}, ${loupeCy - loupeR - 11 * inv * 0.8}) scale(${inv * 0.82})`}>
                    <rect x={-38} y={-10} width={76} height={19} rx={6} fill="#0C0D11" stroke="var(--accent-primary)" strokeWidth={1.4} />
                    <text y={3} textAnchor="middle" fill="#ECFEFF" fontSize={9.5} fontWeight={700} className="font-mono-tech select-none">
                      {labelText} · {voltText}
                    </text>
                  </g>
                </g>
              );
            })()}

            {/* Instant Signal Probe Tooltip on Desktop Hole Hover */}
            {!activeTouchPointer && hoverHole && !draggingComp && toolMode !== 'place' && (() => {
              const hp = getHoleCoords(hoverHole, components, holeOpts);
              if (!hp) return null;
              const st = snapshot.holes[hoverHole];
              if (!st) return null;
              const inv = Math.max(0.55, Math.min(1.5, 1 / Math.max(0.4, vp.scale)));
              const labelText = hoverHole.replace(/^B\d+:/, '');
              const logic = st.logic ?? 'FLT';
              const logicColor = logic === 'HIGH' ? '#22C55E' : logic === 'LOW' ? '#94A3B8' : '#F59E0B';
              const netShort = (netLabels.find((n) => n.holeId === hoverHole)?.name ?? (st.netId || '')).slice(0, 8);
              const voltStr = st.voltage !== null ? `${st.voltage.toFixed(2)}V` : '—';
              const tipText = `${labelText}  ${voltStr}  ${logic}${netShort ? ` · ${netShort}` : ''}`;
              const w = Math.max(96, tipText.length * 6.0 + 18);
              return (
                <g className="pointer-events-none" transform={`translate(${hp.x}, ${hp.y - 22 * inv}) scale(${inv * 0.9})`}>
                  <rect x={-w / 2} y={-11} width={w} height={21} rx={6} fill="#0C0D11" fillOpacity={0.93} stroke={logicColor} strokeWidth={1.2} />
                  <circle cx={-w / 2 + 9} cy={-0.5} r={3} fill={logicColor} />
                  <text x={5} y={3} textAnchor="middle" fill="#F3FAFB" fontSize={9.5} fontWeight={600} className="font-mono-tech select-none">
                    {tipText}
                  </text>
                </g>
              );
            })()}

            {toolMode === 'solder' && solderSubMode === 'bridge' && solderStartPt && hoverSvgPt && (
              <g className="pointer-events-none">
                <line
                  x1={solderStartPt.x}
                  y1={solderStartPt.y}
                  x2={hoverHole ? getHoleCoords(hoverHole, components, holeOpts)?.x ?? hoverSvgPt.x : hoverSvgPt.x}
                  y2={hoverHole ? getHoleCoords(hoverHole, components, holeOpts)?.y ?? hoverSvgPt.y : hoverSvgPt.y}
                  stroke="#E2E8F0"
                  strokeWidth={6}
                  strokeDasharray="5 4"
                  strokeLinecap="round"
                />
                <circle cx={solderStartPt.x} cy={solderStartPt.y} r={5.5} fill="#F97316" />
              </g>
            )}
            {/* Guided Tutorial Hole Highlights & Guide Wires */}
            {tutorialTarget && (
              <g className="pointer-events-none">
                {tutorialTarget.wirePairs.map((pair, idx) => {
                  const p1 = getHoleCoords(pair.fromHole, components, holeOpts);
                  const p2 = getHoleCoords(pair.toHole, components, holeOpts);
                  if (!p1 || !p2) return null;
                  const mx = (p1.x + p2.x) / 2;
                  const my = (p1.y + p2.y) / 2 - Math.min(36, Math.hypot(p2.x - p1.x, p2.y - p1.y) * 0.2);
                  const guideColor = pair.color === '#334155' ? '#94A3B8' : pair.color;
                  return (
                    <path
                      key={`tut-w-${idx}`}
                      d={`M ${p1.x} ${p1.y} Q ${mx} ${my} ${p2.x} ${p2.y}`}
                      fill="none"
                      stroke={guideColor}
                      strokeWidth={3.5}
                      strokeDasharray="6 4"
                      strokeOpacity={0.9}
                    />
                  );
                })}
                {tutorialTarget.secondaryHoles.map((hid) => {
                  const pt = getHoleCoords(hid, components, holeOpts);
                  if (!pt) return null;
                  return (
                    <circle
                      key={`tut-sec-${hid}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={10}
                      fill="#38BDF8"
                      fillOpacity={0.18}
                      stroke="#38BDF8"
                      strokeWidth={1.8}
                      strokeDasharray="3 2"
                    />
                  );
                })}
                {tutorialTarget.primaryHoles.map((hid) => {
                  const pt = getHoleCoords(hid, components, holeOpts);
                  if (!pt) return null;
                  return (
                    <g key={`tut-pri-${hid}`}>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={12}
                        fill="#06B6D4"
                        fillOpacity={0.25}
                        stroke="#06B6D4"
                        strokeWidth={2.4}
                      />
                      <circle cx={pt.x} cy={pt.y} r={16} fill="none" stroke="#F59E0B" strokeWidth={1.4} strokeDasharray="4 3" />
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        </div>
      </div>

      {/* Placement / Wiring / Bus / Net / Solder Mode Helper Banner */}
      {toolMode === 'place' && pendingPlaceType && (
        <div
          className={`pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 sm:gap-3 rounded-xl studio-surface px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs shadow-lg border ${
            placementMeta?.hasConflict ? 'border-rose-500/60' : 'border-[var(--accent-primary)]/50'
          }`}
        >
          <span className="truncate">
            Place <strong className="text-[var(--accent-primary)]">{COMPONENT_CATALOG[pendingPlaceType].name}</strong>
            {placementMeta && !placementMeta.isWs && (
              <span className={`ms-1.5 font-mono-tech font-bold ${placementMeta.hasConflict ? 'text-rose-400' : 'text-emerald-400'}`}>
                → {placementMeta.anchorShort}
                {placementMeta.pinsSummary ? ` [${placementMeta.pinsSummary}]` : ''}
                {placementMeta.hasConflict ? ' · Occupied' : ''}
              </span>
            )}
            <span className="hidden md:inline ms-2 opacity-60 text-[10px]">Arrows: 1-hole nudge</span>
          </span>
          <button onClick={onCancelPlace} className="shrink-0 min-h-[28px] px-2.5 py-0.5 rounded-lg studio-elevated font-medium">
            Cancel
          </button>
        </div>
      )}

      {(toolMode === 'wire' || toolMode === 'bus') && (
        <div
          className={`pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 rounded-xl studio-surface px-3 py-1.5 text-[11px] sm:text-xs shadow-md border ${
            wireSameNet ? 'border-amber-500/60' : 'border-[var(--accent-primary)]/40'
          }`}
        >
          <span className="inline-block w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: wireSameNet ? '#F59E0B' : activeWireColor }} />
          <span className="truncate">
            {toolMode === 'bus'
              ? wireStartHole
                ? `Bus (${busWidth}×) from ${wireStartHole.replace(/^\d+:/, '')} → Tap target`
                : `Drag or tap 2 holes for ${busWidth}-wire parallel bus`
              : wireStartHole
              ? wireSameNet
                ? `⚠ ${wireStartHole.replace(/^\d+:/, '')} → ${hoverHole?.replace(/^\d+:/, '')} · Same node`
                : `From ${wireStartHole.replace(/^\d+:/, '')}${hoverHole && hoverHole !== wireStartHole ? ` → ${hoverHole.replace(/^\d+:/, '')}` : ' → Tap or drag to target'}`
              : 'Drag or tap two holes/pins to wire'}
          </span>
          {wireStartHole && (
            <button
              type="button"
              onClick={() => {
                setWireStartHole(null);
                setDragWirePoint(null);
              }}
              className="shrink-0 min-h-[28px] px-2.5 py-0.5 rounded-lg studio-elevated font-medium touch-manipulation"
            >
              Cancel
            </button>
          )}
        </div>
      )}

      {toolMode === 'solder' && (
        <div className="pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 rounded-xl studio-surface border border-orange-500/45 px-2.5 sm:px-3 py-1.5 text-xs shadow-xl max-w-[calc(100vw-16px)]">
          <div className="flex items-center gap-1 text-orange-600 dark:text-orange-400 font-semibold">
            <Flame className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Soldering Station</span>
          </div>
          <div className="flex flex-wrap items-center gap-0.5 rounded-lg studio-inset p-0.5">
            {(
              [
                ['joint', 'Iron'],
                ['bridge', 'Bridge'],
                ['desolder', 'Pump'],
                ['hot_air', 'Hot-Air'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeSolderSubMode?.(m)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  solderSubMode === m
                    ? m === 'desolder'
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] font-semibold'
                      : m === 'hot_air'
                      ? 'bg-rose-500 text-white font-semibold'
                      : 'bg-orange-500 text-slate-950 font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          {solderSubMode !== 'desolder' && (
            <div className="flex items-center gap-2 pl-1 border-l border-[var(--border-subtle)]">
              <input
                type="range"
                min={200}
                max={450}
                step={10}
                value={solderTempC}
                onChange={(e) => onChangeSolderTempC?.(Number(e.target.value))}
                className="w-20 sm:w-24 accent-orange-500 h-1.5"
              />
              <span
                className={`font-mono-tech text-[11px] font-semibold whitespace-nowrap ${
                  evaluateSolderQuality(solderTempC) === 'cold'
                    ? 'text-sky-600 dark:text-sky-300'
                    : evaluateSolderQuality(solderTempC) === 'overheated'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-emerald-600 dark:text-emerald-300'
                }`}
              >
                {solderTempC}°C{' '}
                {evaluateSolderQuality(solderTempC) === 'cold'
                  ? '(Cold)'
                  : evaluateSolderQuality(solderTempC) === 'overheated'
                  ? '(Hot!)'
                  : '(OK)'}
              </span>
            </div>
          )}
          {onAutoSolderPins && solderSubMode !== 'desolder' && (
            <button
              type="button"
              onClick={onAutoSolderPins}
              title="Solder all inserted component & wire leads"
              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-500/20 border border-amber-500/50 text-amber-700 dark:text-amber-200 hover:bg-amber-500/30 whitespace-nowrap"
            >
              Solder All Leads
            </button>
          )}
        </div>
      )}

      {toolMode === 'net' && (
        <div className="pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 rounded-xl studio-surface border border-[var(--accent-primary)]/45 px-3 py-1.5 text-[11px] sm:text-xs text-[var(--text-primary)] shadow-md">
          <span className="truncate">{highlightedNetId ? `Highlighting Net: ${highlightedNetId}` : 'Tap any wire or hole to highlight its net'}</span>
          {highlightedNetId && (
            <button onClick={() => onHighlightNet(null)} className="shrink-0 px-2 py-0.5 rounded studio-elevated">Clear</button>
          )}
        </div>
      )}

      {toolMode === 'label' && (
        <div className="pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] overflow-x-auto no-scrollbar flex items-center gap-1.5 rounded-xl studio-surface border border-[var(--accent-primary)]/50 px-3 py-1.5 text-xs shadow-xl">
          <span className="font-semibold text-[var(--accent-primary)] whitespace-nowrap">Label:</span>
          <input
            type="text"
            maxLength={12}
            value={activeNetLabelName}
            onChange={(e) => onChangeActiveNetLabelName?.(e.target.value.toUpperCase())}
            className="w-20 rounded-md studio-inset px-2 py-0.5 font-mono-tech text-xs"
          />
          {['VCC', 'GND', 'CLK', 'RST', 'DATA'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeActiveNetLabelName?.(preset)}
              className={`px-1.5 py-0.5 rounded font-mono-tech text-[10px] font-semibold ${
                activeNetLabelName.toUpperCase() === preset ? 'studio-accent-btn' : 'studio-elevated'
              }`}
            >
              {preset}
            </button>
          ))}
          <span className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap">Tap hole to apply</span>
        </div>
      )}

      {toolMode === 'track_cut' && (
        <div className="pointer-events-none absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 rounded-xl studio-surface border border-orange-500/45 px-3 py-1.5 text-[11px] sm:text-xs text-orange-700 dark:text-orange-200 shadow-lg">
          <Scissors className="w-3.5 h-3.5 text-orange-500 shrink-0" />
          <span className="truncate">
            {resolvedCfg.isStripboard
              ? 'Click any copper track segment between holes to cut or restore strip continuity'
              : 'Switch board variant to Stripboard (Veroboard) to cut copper strips'}
          </span>
        </div>
      )}

      {/* Zoom & Fit Controls */}
      <div className="absolute right-3 bottom-3 z-20 flex flex-col gap-1.5">
        <button type="button" aria-label="Zoom In" onClick={() => scheduleVp({ ...vpRef.current, scale: Math.min(3.5, vpRef.current.scale * 1.2) })} className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl studio-surface flex items-center justify-center text-base font-semibold shadow-md touch-manipulation">+</button>
        <button type="button" aria-label="Zoom Out" onClick={() => scheduleVp({ ...vpRef.current, scale: Math.max(0.3, vpRef.current.scale * 0.83) })} className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl studio-surface flex items-center justify-center text-base font-semibold shadow-md touch-manipulation">−</button>
        <button type="button" aria-label="Fit Board" onClick={fitToScreen} className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl studio-surface text-[var(--text-secondary)] flex items-center justify-center text-[11px] font-mono-tech font-semibold shadow-md touch-manipulation">FIT</button>
      </div>
    </div>
  );
};
