import { COMPONENT_CATALOG, getCatalogForComponent } from '../data/components';
import {
  BoardStyle,
  BreadboardComponent,
  ComponentType,
  ProtoBoardConfig,
  ProtoBoardSize,
  ProtoBoardVariant,
  TrackCut,
} from '../types/circuit';
import { GridSnapPrecision } from '../types/studio';

export const ROWS_PER_BOARD = 30;
export const LEFT_COLS = ['A', 'B', 'C', 'D', 'E'] as const;
export const RIGHT_COLS = ['F', 'G', 'H', 'I', 'J'] as const;
export const ALL_STRIP_COLS = [...LEFT_COLS, ...RIGHT_COLS] as const;

export const HOLE_PITCH = 22;
export const BOARD_WIDTH = 372;
export const BOARD_HEIGHT = 720;
export const BOARD_GAP = 36;
export const MAX_BOARDS = 4;
export const MAX_PROTO_COLS = 44;
export const MAX_PROTO_ROWS = 60;

export const PROTO_SIZE_PRESETS: Record<
  Exclude<ProtoBoardSize, 'custom'>,
  { cols: number; rows: number; label: string }
> = {
  '2x8': { cols: 6, rows: 28, label: '2×8 cm (6×28)' },
  '3x7': { cols: 10, rows: 24, label: '3×7 cm (10×24)' },
  '4x6': { cols: 14, rows: 20, label: '4×6 cm (14×20)' },
  '5x7': { cols: 18, rows: 24, label: '5×7 cm (18×24)' },
  '6x8': { cols: 20, rows: 28, label: '6×8 cm (20×28)' },
  '7x9': { cols: 24, rows: 30, label: '7×9 cm (24×30)' },
  '8x12': { cols: 28, rows: 40, label: '8×12 cm (28×40)' },
  '9x15': { cols: 32, rows: 48, label: '9×15 cm (32×48)' },
  '10x15': { cols: 36, rows: 50, label: '10×15 cm (36×50)' },
  '12x18': { cols: 42, rows: 58, label: '12×18 cm (42×58)' },
};

export function colIndexToLabel(idx: number): string {
  const n = Math.max(0, Math.floor(idx));
  if (n < 26) return String.fromCharCode(65 + n);
  const first = Math.floor(n / 26) - 1;
  const second = n % 26;
  return String.fromCharCode(65 + first) + String.fromCharCode(65 + second);
}

export function colLabelToIndex(label: string): number {
  const up = label.toUpperCase();
  if (up.length === 1) return up.charCodeAt(0) - 65;
  if (up.length === 2) return (up.charCodeAt(0) - 64) * 26 + (up.charCodeAt(1) - 65);
  return 0;
}

export interface ResolvedBoardConfig {
  variant: ProtoBoardVariant;
  cols: number;
  rows: number;
  hasRails: boolean;
  hasDipTrench: boolean;
  isSolderable: boolean;
  isDoubleSided: boolean;
  isStripboard: boolean;
  isRoundedMint: boolean;
  busGroupSize: number;
  boardWidth: number;
  boardHeight: number;
  substrateColor: NonNullable<ProtoBoardConfig['substrateColor']>;
  padPlating: NonNullable<ProtoBoardConfig['padPlating']>;
  silkscreenLabel: string;
}

export function resolveBoardConfig(
  protoConfig?: ProtoBoardConfig,
  boardStyle?: BoardStyle
): ResolvedBoardConfig {
  if (!protoConfig) {
    const isLegacySolder = boardStyle === 'solderboard';
    return {
      variant: isLegacySolder ? 'phenolic_perf' : 'breadboard',
      cols: 10,
      rows: ROWS_PER_BOARD,
      hasRails: true,
      hasDipTrench: true,
      isSolderable: isLegacySolder,
      isDoubleSided: false,
      isStripboard: false,
      isRoundedMint: false,
      busGroupSize: 1,
      boardWidth: BOARD_WIDTH,
      boardHeight: BOARD_HEIGHT,
      substrateColor: isLegacySolder ? 'phenolic-brown' : 'white',
      padPlating: isLegacySolder ? 'copper' : 'tin',
      silkscreenLabel: isLegacySolder ? 'FR-2 PERF' : 'PROTOLAB-830',
    };
  }

  const variant = protoConfig.variant;
  const isPerma = variant === 'perma_proto' || variant === 'perma_830' || variant === 'perma_400' || variant === 'perma_170' || variant === 'perma_mint';
  const hasDipTrench = variant === 'breadboard' || isPerma;
  const hasRails = variant === 'breadboard' || variant === 'perma_proto' || variant === 'perma_830' || variant === 'perma_400' || variant === 'perma_mint';
  const defaultRows = variant === 'perma_830' ? 60 : variant === 'perma_170' ? 17 : variant === 'phenolic_breadboard' ? 48 : 30;
  const defaultCols = variant === 'phenolic_breadboard' ? 32 : 24;
  const rows = Math.max(8, Math.min(MAX_PROTO_ROWS, Math.round(protoConfig.rows || defaultRows)));
  const cols = hasDipTrench
    ? 10
    : Math.max(6, Math.min(MAX_PROTO_COLS, Math.round(protoConfig.cols || defaultCols)));

  const busGroupSize = variant === 'busboard_3hole' || variant === 'phenolic_tripad' ? 3 : variant === 'busboard_2hole' ? 2 : 1;
  const boardWidth = hasDipTrench ? (hasRails ? BOARD_WIDTH : BOARD_WIDTH - 90) : Math.max(280, 92 + (cols - 1) * HOLE_PITCH);
  const boardHeight =
    hasDipTrench && rows === ROWS_PER_BOARD
      ? BOARD_HEIGHT
      : Math.max(280, 84 + (rows - 1) * HOLE_PITCH);

  return {
    variant,
    cols,
    rows,
    hasRails,
    hasDipTrench,
    isSolderable: variant !== 'breadboard',
    isDoubleSided: variant === 'fr4_proto' || isPerma || variant === 'busboard_3hole' || variant === 'busboard_2hole',
    isStripboard: variant === 'stripboard',
    isRoundedMint: variant === 'perma_mint',
    busGroupSize,
    boardWidth,
    boardHeight,
    substrateColor:
      protoConfig.substrateColor ??
      (variant === 'phenolic_perf' || variant === 'phenolic_breadboard' || variant === 'phenolic_tripad'
        ? 'phenolic-brown'
        : variant === 'fr4_proto' || variant === 'perma_mint'
        ? 'fr4-green'
        : isPerma
        ? 'black'
        : variant === 'busboard_3hole'
        ? 'blue'
        : variant === 'busboard_2hole'
        ? 'red'
        : 'white'),
    padPlating: protoConfig.padPlating ?? (isPerma ? 'gold' : variant === 'fr4_proto' || variant === 'busboard_3hole' || variant === 'busboard_2hole' ? 'tin' : 'copper'),
    silkscreenLabel: protoConfig.silkscreenLabel ?? '',
  };
}

export function getBoardCount(boardCountOrDual: number | boolean | undefined): number {
  if (typeof boardCountOrDual === 'number') {
    return Math.max(1, Math.min(MAX_BOARDS, Math.round(boardCountOrDual)));
  }
  return boardCountOrDual ? 2 : 1;
}

export function getBoardGap(mergedBoards?: boolean): number {
  return mergedBoards ? 0 : BOARD_GAP;
}

export function getTotalBoardWidth(
  boardCountOrDual: number | boolean | undefined,
  mergedBoards?: boolean,
  protoConfig?: ProtoBoardConfig,
  boardStyle?: BoardStyle
): number {
  const count = getBoardCount(boardCountOrDual);
  const gap = getBoardGap(mergedBoards);
  const cfg = resolveBoardConfig(protoConfig, boardStyle);
  return count * cfg.boardWidth + Math.max(0, count - 1) * gap;
}

export interface ParsedHole {
  board: number;
  kind: 'rail' | 'strip';
  railSide?: 'L+' | 'L-' | 'R+' | 'R-';
  col?: string;
  colIndex?: number;
  row: number;
}

export function parseHoleId(holeId: string): ParsedHole | null {
  const parts = holeId.split(':');
  if (parts.length !== 2) return null;
  const board = Number(parts[0]);
  if (Number.isNaN(board) || board < 0 || board >= MAX_BOARDS) return null;
  const loc = parts[1];

  const railMatch = /^(L\+|L-|R\+|R-)(\d+)$/.exec(loc);
  if (railMatch) {
    const row = Number(railMatch[2]);
    if (row < 1 || row > MAX_PROTO_ROWS) return null;
    return { board, kind: 'rail', railSide: railMatch[1] as ParsedHole['railSide'], row };
  }

  const stripMatch = /^([A-Z]{1,2})(\d+)$/.exec(loc);
  if (stripMatch) {
    const col = stripMatch[1];
    const colIndex = colLabelToIndex(col);
    const row = Number(stripMatch[2]);
    if (colIndex < 0 || colIndex >= MAX_PROTO_COLS || row < 1 || row > MAX_PROTO_ROWS) return null;
    return {
      board,
      kind: 'strip',
      col,
      colIndex,
      row,
    };
  }

  return null;
}

export function parseWorkspaceAnchor(anchor: string): { x: number; y: number } | null {
  if (!anchor.startsWith('ws:')) return null;
  const [xs, ys] = anchor.slice(3).split(',');
  const x = Number(xs);
  const y = Number(ys);
  if (Number.isNaN(x) || Number.isNaN(y)) return null;
  return { x, y };
}

export function makeWorkspaceAnchor(
  x: number,
  y: number,
  snapPrecision: GridSnapPrecision = '2.54mm'
): string {
  if (snapPrecision === 'free') {
    return `ws:${Math.round(x)},${Math.round(y)}`;
  }
  const pitch = snapPrecision === '1.27mm' ? HOLE_PITCH / 2 : HOLE_PITCH;
  const gx = Math.round(x / pitch) * pitch;
  const gy = Math.round(y / pitch) * pitch;
  return `ws:${gx},${gy}`;
}

export function makeStripHole(
  board: number,
  colIndex: number,
  row: number,
  protoConfig?: ProtoBoardConfig,
  boardStyle?: BoardStyle
): string {
  const cfg = resolveBoardConfig(protoConfig, boardStyle);
  const clampedCol = Math.max(0, Math.min(cfg.cols - 1, colIndex));
  const clampedRow = Math.max(1, Math.min(cfg.rows, row));
  return `${board}:${colIndexToLabel(clampedCol)}${clampedRow}`;
}

export function makeRailHole(
  board: number,
  railSide: 'L+' | 'L-' | 'R+' | 'R-',
  row: number,
  maxRows = MAX_PROTO_ROWS
): string {
  const clampedRow = Math.max(1, Math.min(maxRows, row));
  return `${board}:${railSide}${clampedRow}`;
}

/** Internal electrical net ID respecting Breadboard, Perma-Proto, BusBoard 2/3-hole, Phenolic/FR-4 Perfboard, and Stripboard track cuts. */
export function getInternalNetId(
  holeId: string,
  protoConfig?: ProtoBoardConfig,
  trackCuts: TrackCut[] = []
): string {
  if (holeId.startsWith('mod:')) {
    return `net:${holeId}`;
  }
  const p = parseHoleId(holeId);
  if (!p) return `invalid:${holeId}`;

  const variant = protoConfig?.variant ?? 'breadboard';

  if (variant === 'phenolic_perf' || variant === 'fr4_proto') {
    const label = p.kind === 'rail' ? p.railSide : p.col;
    return `net:${p.board}:pad:${label}${p.row}`;
  }

  if (variant === 'phenolic_breadboard') {
    if (p.kind === 'rail') return `net:${p.board}:pad:${p.railSide}${p.row}`;
    const mod = (p.row - 1) % 6;
    if (mod === 0) {
      return `net:${p.board}:pad:${p.col}${p.row}`;
    }
    const block = Math.floor((p.row - 1) / 6);
    return `net:${p.board}:vbus5:${p.col}:b${block}`;
  }

  if (variant === 'busboard_3hole' || variant === 'busboard_2hole' || variant === 'phenolic_tripad') {
    if (p.kind === 'rail') return `net:${p.board}:pad:${p.railSide}${p.row}`;
    const grp = variant === 'busboard_2hole' ? 2 : 3;
    const busBucket = Math.floor((p.colIndex ?? 0) / grp);
    return `net:${p.board}:bus${grp}:${p.row}:g${busBucket}`;
  }

  if (variant === 'stripboard') {
    if (p.kind === 'rail') {
      return `net:${p.board}:pad:${p.railSide}${p.row}`;
    }
    const ci = p.colIndex ?? 0;
    let segIdx = 0;
    for (const cut of trackCuts) {
      if (cut.board === p.board && cut.row === p.row && cut.colIdx < ci) {
        segIdx++;
      }
    }
    return `net:${p.board}:vstrip:${p.row}:s${segIdx}`;
  }

  // 'breadboard' or any 'perma_*': classic 5-hole terminal strips & optional dual rails
  if (p.kind === 'rail') {
    if (variant === 'perma_170') {
      return `net:${p.board}:pad:${p.railSide}${p.row}`;
    }
    return `net:${p.board}:rail:${p.railSide}`;
  }
  const half = (p.colIndex ?? 0) < 5 ? 'AE' : 'FJ';
  return `net:${p.board}:strip:${half}:${p.row}`;
}

export function getConnectedBoardHoles(
  holeId: string,
  protoConfig?: ProtoBoardConfig,
  trackCuts: TrackCut[] = [],
  boardStyle?: BoardStyle
): string[] {
  if (holeId.startsWith('mod:')) return [holeId];
  const p = parseHoleId(holeId);
  if (!p) return [];
  const cfg = resolveBoardConfig(protoConfig, boardStyle);

  if (cfg.variant === 'phenolic_perf' || cfg.variant === 'fr4_proto') {
    return [holeId];
  }

  if (cfg.variant === 'phenolic_breadboard') {
    if (p.kind === 'rail' || !p.col) return [holeId];
    const mod = (p.row - 1) % 6;
    if (mod === 0) return [holeId];
    const block = Math.floor((p.row - 1) / 6);
    const startRow = block * 6 + 2;
    const endRow = Math.min(cfg.rows, startRow + 4);
    const res: string[] = [];
    for (let r = startRow; r <= endRow; r++) {
      res.push(`${p.board}:${p.col}${r}`);
    }
    return res;
  }

  if (cfg.variant === 'busboard_3hole' || cfg.variant === 'busboard_2hole' || cfg.variant === 'phenolic_tripad') {
    if (p.kind === 'rail') return [holeId];
    const grp = cfg.busGroupSize;
    const ci = p.colIndex ?? 0;
    const startCol = Math.floor(ci / grp) * grp;
    const endCol = Math.min(cfg.cols - 1, startCol + grp - 1);
    const res: string[] = [];
    for (let c = startCol; c <= endCol; c++) {
      res.push(`${p.board}:${colIndexToLabel(c)}${p.row}`);
    }
    return res;
  }

  if (cfg.variant === 'stripboard') {
    if (p.kind === 'rail') return [holeId];
    const ci = p.colIndex ?? 0;
    let startCol = 0;
    let endCol = cfg.cols - 1;
    for (const cut of trackCuts) {
      if (cut.board === p.board && cut.row === p.row) {
        if (cut.colIdx < ci && cut.colIdx + 1 > startCol) {
          startCol = cut.colIdx + 1;
        }
        if (cut.colIdx >= ci && cut.colIdx < endCol) {
          endCol = cut.colIdx;
        }
      }
    }
    const res: string[] = [];
    for (let c = startCol; c <= endCol; c++) {
      res.push(`${p.board}:${colIndexToLabel(c)}${p.row}`);
    }
    return res;
  }

  const holes: string[] = [];
  if (p.kind === 'rail' && p.railSide) {
    if (!cfg.hasRails) return [holeId];
    for (let r = 1; r <= cfg.rows; r++) {
      holes.push(makeRailHole(p.board, p.railSide, r, cfg.rows));
    }
    return holes;
  }
  const cols = (p.colIndex ?? 0) < 5 ? LEFT_COLS : RIGHT_COLS;
  for (const c of cols) {
    holes.push(`${p.board}:${c}${p.row}`);
  }
  return holes;
}

export type RotationDeg = number;

export function normalizeDeg(deg: number): number {
  return ((Math.round(deg) % 360) + 360) % 360;
}

export function getEffectiveRotation(props: BreadboardComponent['props'] = {}): RotationDeg {
  if (typeof props.rotationDeg === 'number' && !Number.isNaN(props.rotationDeg)) {
    return normalizeDeg(props.rotationDeg);
  }
  return props.orientation === 'horizontal' ? 90 : 0;
}

export function supportsFreeAngle(type: ComponentType): boolean {
  const cat = COMPONENT_CATALOG[type];
  return cat.placement === 'workspace' || type === 'BATTERY_9V' || type === 'BATTERY_INDICATOR';
}

export function getSupportedRotationAngles(
  type: ComponentType,
  props: BreadboardComponent['props'] = {}
): number[] {
  const cat = COMPONENT_CATALOG[type];
  if (cat.placement === 'probe') return [0];
  if (cat.isDipIc || (type === 'SLIDE_SWITCH' && props.slideVariant === 'DPDT')) {
    return [0, 180];
  }
  if (type === 'PUSH_BUTTON') {
    return [0, 90, 180, 270];
  }
  if (
    type === 'POTENTIOMETER' ||
    type === 'SLIDE_SWITCH' ||
    type === 'TOGGLE_SWITCH' ||
    type === 'LED_RGB' ||
    type === 'ROTARY_SWITCH' ||
    type === 'SENSOR_LM35' ||
    type === 'TRANSISTOR_NPN' ||
    type === 'TRANSISTOR_PNP' ||
    type === 'MOSFET_N' ||
    type === 'SCR_TRIAC' ||
    type === 'SENSOR_ACS712' ||
    type.startsWith('REGULATOR_')
  ) {
    return [0, 45, 135, 180, 225, 315];
  }
  return [0, 45, 90, 135, 180, 225, 270, 315];
}

export function getNextRotation(
  type: ComponentType,
  props: BreadboardComponent['props'] = {}
): RotationDeg {
  const cur = getEffectiveRotation(props);
  const angles = getSupportedRotationAngles(type, props);
  const idx = angles.findIndex((a) => a > cur);
  return idx >= 0 ? angles[idx] : angles[0];
}

/** Computes pin positions along the perimeter of a workspace-placed module, respecting rotationDeg */
export function getModulePinPositions(comp: BreadboardComponent): Array<{ id: string; x: number; y: number }> {
  const ws = parseWorkspaceAnchor(comp.anchorHole);
  if (!ws) return [];
  const cat = getCatalogForComponent(comp);
  const w = cat.widthPx ?? 140;
  const h = cat.heightPx ?? 96;
  const n = cat.pins.length;
  const cx = ws.x + w / 2;
  const cy = ws.y + h / 2;
  const deg = getEffectiveRotation(comp.props);
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePt = (px: number, py: number) => {
    if (deg === 0) return { x: px, y: py };
    const dx = px - cx;
    const dy = py - cy;
    return {
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos,
    };
  };

  const result: Array<{ id: string; x: number; y: number }> = [];

  if (n <= 6) {
    const spacing = Math.min(24, (w - 20) / Math.max(1, n - 1));
    const startX = ws.x + w / 2 - ((n - 1) * spacing) / 2;
    for (let i = 0; i < n; i++) {
      const rp = rotatePt(startX + i * spacing, ws.y + h - 8);
      result.push({
        id: comp.pinHoles[i] ?? `mod:${comp.id}:${i}`,
        x: rp.x,
        y: rp.y,
      });
    }
    return result;
  }

  const topCount = Math.ceil(n / 2);
  const botCount = n - topCount;
  const topSpace = Math.min(18, (w - 22) / Math.max(1, topCount - 1));
  const botSpace = Math.min(18, (w - 22) / Math.max(1, botCount - 1));
  const topStart = ws.x + w / 2 - ((topCount - 1) * topSpace) / 2;
  const botStart = ws.x + w / 2 - ((botCount - 1) * botSpace) / 2;

  for (let i = 0; i < n; i++) {
    if (i < topCount) {
      const rp = rotatePt(topStart + i * topSpace, ws.y + 8);
      result.push({
        id: comp.pinHoles[i] ?? `mod:${comp.id}:${i}`,
        x: rp.x,
        y: rp.y,
      });
    } else {
      const bi = i - topCount;
      const rp = rotatePt(botStart + bi * botSpace, ws.y + h - 8);
      result.push({
        id: comp.pinHoles[i] ?? `mod:${comp.id}:${i}`,
        x: rp.x,
        y: rp.y,
      });
    }
  }
  return result;
}

/** SVG coordinate lookup for a breadboard/protoboard hole OR workspace module terminal */
export function getHoleCoords(
  holeId: string,
  components?: BreadboardComponent[],
  options?: { mergedBoards?: boolean; protoConfig?: ProtoBoardConfig; boardStyle?: BoardStyle }
): { x: number; y: number } | null {
  if (holeId.startsWith('mod:') && components) {
    const [, compId, pinIdxStr] = holeId.split(':');
    const comp = components.find((c) => c.id === compId);
    if (!comp) return null;
    const pins = getModulePinPositions(comp);
    const idx = Number(pinIdxStr);
    return pins[idx] ? { x: pins[idx].x, y: pins[idx].y } : null;
  }

  const p = parseHoleId(holeId);
  if (!p) return null;

  const cfg = resolveBoardConfig(options?.protoConfig, options?.boardStyle);
  const gap = getBoardGap(options?.mergedBoards);
  const boardXOffset = p.board * (cfg.boardWidth + gap);
  const yStart = 42;
  const rowClamped = Math.min(cfg.rows, Math.max(1, p.row));
  const y = yStart + (rowClamped - 1) * HOLE_PITCH;

  if (!cfg.hasRails) {
    const idx =
      p.kind === 'rail'
        ? p.railSide?.startsWith('L')
          ? 0
          : cfg.cols - 1
        : Math.min(cfg.cols - 1, Math.max(0, p.colIndex ?? 0));
    const x = 46 + idx * HOLE_PITCH;
    return { x: boardXOffset + x, y };
  }

  let x = 0;
  if (p.kind === 'rail') {
    if (p.railSide === 'L+') x = 25;
    else if (p.railSide === 'L-') x = 47;
    else if (p.railSide === 'R+') x = 325;
    else x = 347;
  } else {
    const idx = Math.min(9, p.colIndex ?? 0);
    if (idx < 5) {
      x = 79 + idx * HOLE_PITCH;
    } else {
      x = 205 + (idx - 5) * HOLE_PITCH;
    }
  }

  return { x: boardXOffset + x, y };
}

export function getAllHoles(
  boardCountOrDual: number | boolean,
  components: BreadboardComponent[] = [],
  protoConfig?: ProtoBoardConfig,
  boardStyle?: BoardStyle
): string[] {
  const count = getBoardCount(boardCountOrDual);
  const cfg = resolveBoardConfig(protoConfig, boardStyle);
  const result: string[] = [];
  for (let b = 0; b < count; b++) {
    for (let r = 1; r <= cfg.rows; r++) {
      if (cfg.hasRails) {
        result.push(makeRailHole(b, 'L+', r, cfg.rows));
        result.push(makeRailHole(b, 'L-', r, cfg.rows));
      }
      for (let c = 0; c < cfg.cols; c++) {
        result.push(`${b}:${colIndexToLabel(c)}${r}`);
      }
      if (cfg.hasRails) {
        result.push(makeRailHole(b, 'R+', r, cfg.rows));
        result.push(makeRailHole(b, 'R-', r, cfg.rows));
      }
    }
  }
  for (const c of components) {
    for (const ph of c.pinHoles) {
      if (ph.startsWith('mod:')) result.push(ph);
    }
  }
  return result;
}

export function findNearestHole(
  x: number,
  y: number,
  boardCountOrDual: number | boolean,
  maxDist = 20,
  components: BreadboardComponent[] = [],
  options?: { mergedBoards?: boolean; protoConfig?: ProtoBoardConfig; boardStyle?: BoardStyle }
): string | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let bestId: string | null = null;
  let bestDistSq = maxDist * maxDist;

  for (const comp of components) {
    if (!comp.anchorHole.startsWith('ws:')) continue;
    const pins = getModulePinPositions(comp);
    for (const pin of pins) {
      const dx = pin.x - x;
      const dy = pin.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestId = pin.id;
      }
    }
  }

  const count = getBoardCount(boardCountOrDual);
  const cfg = resolveBoardConfig(options?.protoConfig, options?.boardStyle);
  const gap = getBoardGap(options?.mergedBoards);

  for (let b = 0; b < count; b++) {
    const boardXOffset = b * (cfg.boardWidth + gap);
    if (x < boardXOffset - 24 || x > boardXOffset + cfg.boardWidth + 24) continue;
    const approxRow = Math.round((y - 42) / HOLE_PITCH) + 1;
    for (let r = Math.max(1, approxRow - 1); r <= Math.min(cfg.rows, approxRow + 1); r++) {
      const candidates: string[] = [];
      if (cfg.hasRails) {
        candidates.push(makeRailHole(b, 'L+', r, cfg.rows), makeRailHole(b, 'L-', r, cfg.rows));
      }
      for (let c = 0; c < cfg.cols; c++) {
        candidates.push(`${b}:${colIndexToLabel(c)}${r}`);
      }
      if (cfg.hasRails) {
        candidates.push(makeRailHole(b, 'R+', r, cfg.rows), makeRailHole(b, 'R-', r, cfg.rows));
      }
      for (const id of candidates) {
        const pt = getHoleCoords(id, undefined, options);
        if (!pt) continue;
        const dx = pt.x - x;
        const dy = pt.y - y;
        const dSq = dx * dx + dy * dy;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestId = id;
        }
      }
    }
  }

  return bestId;
}

/** Computes parallel wire pairs for Bus / Ribbon Wire placement */
export function computeBusWirePairs(
  fromHole: string,
  toHole: string,
  width = 4,
  protoConfig?: ProtoBoardConfig
): Array<{ fromHole: string; toHole: string }> {
  const p1 = parseHoleId(fromHole);
  const p2 = parseHoleId(toHole);
  if (!p1 || !p2) return [{ fromHole, toHole }];
  const cfg = resolveBoardConfig(protoConfig);

  const pairs: Array<{ fromHole: string; toHole: string }> = [];
  for (let i = 0; i < width; i++) {
    const r1 = p1.row + i;
    const r2 = p2.row + i;
    if (r1 > cfg.rows || r2 > cfg.rows) break;
    const h1 =
      p1.kind === 'rail' && p1.railSide
        ? makeRailHole(p1.board, p1.railSide, r1, cfg.rows)
        : makeStripHole(p1.board, p1.colIndex ?? 0, r1, protoConfig);
    const h2 =
      p2.kind === 'rail' && p2.railSide
        ? makeRailHole(p2.board, p2.railSide, r2, cfg.rows)
        : makeStripHole(p2.board, p2.colIndex ?? 0, r2, protoConfig);
    pairs.push({ fromHole: h1, toHole: h2 });
  }
  return pairs.length > 0 ? pairs : [{ fromHole, toHole }];
}

/** Computes pinHoles for any component anchored at `anchorHole`, respecting rotationDeg, Custom ICs, and ProtoBoard geometry */
export function computePinHoles(
  type: ComponentType,
  anchorHole: string,
  props: BreadboardComponent['props'] = {},
  compId = 'temp',
  protoConfig?: ProtoBoardConfig,
  boardStyle?: BoardStyle
): string[] | null {
  const customSpec = type === 'CUSTOM_IC' ? props.customIcSpec : undefined;
  const catalog = customSpec
    ? getCatalogForComponent({ id: compId, type, anchorHole, pinHoles: [], props })
    : COMPONENT_CATALOG[type];
  const cfg = resolveBoardConfig(protoConfig, boardStyle);
  const rotDeg = getEffectiveRotation(props);

  if (catalog.placement === 'workspace' || anchorHole.startsWith('ws:')) {
    return Array.from({ length: catalog.pinCount }, (_, i) => `mod:${compId}:${i}`);
  }

  const parsed = parseHoleId(anchorHole);
  if (!parsed) return null;
  const b = parsed.board;

  if (catalog.placement === 'probe') {
    return [anchorHole];
  }

  // DIP ICs, DIP Switches, 7-Segment Display & Custom ICs
  if (catalog.isDipIc) {
    const half = Math.max(2, Math.ceil(catalog.pinCount / 2));
    const maxStartRow = Math.max(1, cfg.rows - half + 1);
    const startRow = Math.max(1, Math.min(maxStartRow, parsed.row));
    const pins: string[] = [];

    if (cfg.hasDipTrench) {
      for (let i = 0; i < half; i++) {
        pins.push(`${b}:E${startRow + i}`);
      }
      for (let i = half - 1; i >= 0; i--) {
        pins.push(`${b}:F${startRow + i}`);
      }
    } else {
      const spanCols = 3; // 300-mil standard DIP width (3 pitches)
      const leftCol = Math.max(0, Math.min(cfg.cols - 1 - spanCols, parsed.colIndex ?? 2));
      const rightCol = leftCol + spanCols;
      for (let i = 0; i < half; i++) {
        pins.push(`${b}:${colIndexToLabel(leftCol)}${startRow + i}`);
      }
      for (let i = half - 1; i >= 0; i--) {
        pins.push(`${b}:${colIndexToLabel(rightCol)}${startRow + i}`);
      }
    }
    const sector = Math.round(rotDeg / 45) % 8;
    if (sector >= 3 && sector <= 5) {
      return [...pins.slice(half), ...pins.slice(0, half)];
    }
    return pins;
  }

  const sector = Math.round(rotDeg / 45) % 8;

  if (type === 'BATTERY_9V' || type === 'BATTERY_INDICATOR') {
    if (parsed.kind === 'rail' && parsed.railSide && cfg.hasRails) {
      const plusSide = parsed.railSide.startsWith('L') ? 'L+' : 'R+';
      const minusSide = parsed.railSide.startsWith('L') ? 'L-' : 'R-';
      const pair = [makeRailHole(b, plusSide, parsed.row, cfg.rows), makeRailHole(b, minusSide, parsed.row, cfg.rows)];
      return sector >= 3 && sector <= 6 ? [pair[1], pair[0]] : pair;
    }
    const r = Math.min(cfg.rows - 1, parsed.row);
    const ci = Math.min(cfg.cols - 1, parsed.colIndex ?? 0);
    if (sector === 2 || sector === 6) {
      const cNext = ci + 1 < cfg.cols ? ci + 1 : ci - 1;
      const pair = [makeStripHole(b, Math.min(ci, cNext), r, protoConfig, boardStyle), makeStripHole(b, Math.max(ci, cNext), r, protoConfig, boardStyle)];
      return sector === 6 ? [pair[1], pair[0]] : pair;
    }
    if (sector === 1 || sector === 3 || sector === 5 || sector === 7) {
      const c2 = ci < cfg.cols - 1 ? ci + 1 : ci - 1;
      const pair =
        sector === 1 || sector === 5
          ? [makeStripHole(b, ci, r, protoConfig, boardStyle), makeStripHole(b, c2, r + 1, protoConfig, boardStyle)]
          : [makeStripHole(b, c2, r, protoConfig, boardStyle), makeStripHole(b, ci, r + 1, protoConfig, boardStyle)];
      return sector >= 3 && sector <= 6 ? [pair[1], pair[0]] : pair;
    }
    const pair = [makeStripHole(b, ci, r, protoConfig, boardStyle), makeStripHole(b, ci, r + 1, protoConfig, boardStyle)];
    return sector === 4 ? [pair[1], pair[0]] : pair;
  }

  const buildSilPins = (count: number): string[] => {
    const r = Math.min(cfg.rows - (count - 1), parsed.row);
    const ci = parsed.kind === 'strip' ? Math.min(cfg.cols - 1, parsed.colIndex ?? 0) : 0;
    const isDiagRight = sector === 1 || sector === 5;
    const isDiagLeft = sector === 3 || sector === 7;
    const isReversed = sector >= 3 && sector <= 5;
    const pins: string[] = [];
    for (let i = 0; i < count; i++) {
      let col = ci;
      if (isDiagRight) {
        col = ci + count - 1 < cfg.cols ? ci + i : Math.max(0, ci - i);
      } else if (isDiagLeft) {
        col = ci - (count - 1) >= 0 ? ci - i : Math.min(cfg.cols - 1, ci + i);
      }
      pins.push(makeStripHole(b, col, r + i, protoConfig, boardStyle));
    }
    return isReversed ? [...pins].reverse() : pins;
  };

  if (
    type === 'REGULATOR_7805' ||
    type === 'REGULATOR_7809' ||
    type === 'REGULATOR_7812' ||
    type === 'REGULATOR_7905' ||
    type === 'REGULATOR_LM317' ||
    type === 'POTENTIOMETER' ||
    type === 'TOGGLE_SWITCH' ||
    type === 'SENSOR_LM35' ||
    type === 'TRANSISTOR_NPN' ||
    type === 'TRANSISTOR_PNP' ||
    type === 'MOSFET_N' ||
    type === 'SCR_TRIAC' ||
    type === 'SENSOR_ACS712'
  ) {
    return buildSilPins(3);
  }

  if (type === 'SLIDE_SWITCH') {
    if (props.slideVariant === 'DPDT') {
      const r = Math.min(cfg.rows - 2, parsed.row);
      const cLeft = cfg.hasRails ? 4 : Math.max(0, Math.min(cfg.cols - 3, parsed.colIndex ?? 3));
      const cRight = cfg.hasRails ? 5 : cLeft + 2;
      const pins = [
        makeStripHole(b, cLeft, r, protoConfig, boardStyle),
        makeStripHole(b, cLeft, r + 1, protoConfig, boardStyle),
        makeStripHole(b, cLeft, r + 2, protoConfig, boardStyle),
        makeStripHole(b, cRight, r, protoConfig, boardStyle),
        makeStripHole(b, cRight, r + 1, protoConfig, boardStyle),
        makeStripHole(b, cRight, r + 2, protoConfig, boardStyle),
      ];
      return sector >= 3 && sector <= 5
        ? [...pins.slice(3).reverse(), ...pins.slice(0, 3).reverse()]
        : pins;
    }
    return buildSilPins(3);
  }

  if (type === 'LED_RGB') {
    return buildSilPins(4);
  }

  if (type === 'ROTARY_SWITCH') {
    return buildSilPins(5);
  }

  if (type === 'PUSH_BUTTON') {
    const r = Math.min(cfg.rows - 2, parsed.row);
    const ci = parsed.kind === 'strip' ? Math.min(cfg.cols - 1, parsed.colIndex ?? 4) : 4;
    const base =
      cfg.hasRails && ci >= 3 && ci <= 6
        ? [`${b}:E${r}`, `${b}:E${r + 2}`, `${b}:F${r}`, `${b}:F${r + 2}`]
        : [
            makeStripHole(b, Math.min(cfg.cols - 3, ci), r, protoConfig, boardStyle),
            makeStripHole(b, Math.min(cfg.cols - 3, ci), r + 2, protoConfig, boardStyle),
            makeStripHole(b, Math.min(cfg.cols - 3, ci) + 2, r, protoConfig, boardStyle),
            makeStripHole(b, Math.min(cfg.cols - 3, ci) + 2, r + 2, protoConfig, boardStyle),
          ];
    if (sector === 1 || sector === 2) return [base[1], base[3], base[0], base[2]];
    if (sector === 3 || sector === 4) return [base[3], base[2], base[1], base[0]];
    if (sector >= 5) return [base[2], base[0], base[3], base[1]];
    return base;
  }

  if (catalog.pinCount >= 3 && catalog.pinCount <= 8) {
    return buildSilPins(catalog.pinCount);
  }

  const defaultSpan =
    type === 'RESISTOR' ||
    type === 'INDUCTOR' ||
    type === 'DIODE_RECTIFIER' ||
    type === 'DIODE_ZENER' ||
    type === 'DIODE_SCHOTTKY' ||
    type === 'FUSE_GLASS'
      ? 3
      : type === 'ROCKER_SWITCH'
      ? 2
      : 1;
  const span = props.span ?? defaultSpan;
  const isHorizontal = sector === 2 || sector === 6;
  const isDiagonal = sector === 1 || sector === 3 || sector === 5 || sector === 7;
  const isFlipped = sector >= 4 && sector <= 6;
  const maxCol = cfg.cols - 1;

  let pair: [string, string];
  if (isDiagonal) {
    const ci = parsed.kind === 'strip' ? Math.min(maxCol, parsed.colIndex ?? 2) : parsed.railSide?.startsWith('L') ? 0 : maxCol;
    const rowSpan = Math.max(1, Math.min(3, span));
    const colSpan = Math.max(1, Math.min(3, span));
    const r1 = Math.min(cfg.rows - rowSpan, parsed.row);
    const r2 = r1 + rowSpan;
    const goRight = sector === 1 || sector === 5;
    let c1 = ci;
    let c2 = goRight ? ci + colSpan : ci - colSpan;
    if (c2 > maxCol) {
      c1 = Math.max(0, maxCol - colSpan);
      c2 = maxCol;
    } else if (c2 < 0) {
      c1 = Math.min(maxCol, colSpan);
      c2 = 0;
    }
    if (sector === 3) {
      pair = [makeStripHole(b, Math.min(c1, c2), r2, protoConfig, boardStyle), makeStripHole(b, Math.max(c1, c2), r1, protoConfig, boardStyle)];
    } else if (sector === 7) {
      pair = [makeStripHole(b, Math.max(c1, c2), r1, protoConfig, boardStyle), makeStripHole(b, Math.min(c1, c2), r2, protoConfig, boardStyle)];
    } else {
      pair = [makeStripHole(b, c1, r1, protoConfig, boardStyle), makeStripHole(b, c2, r2, protoConfig, boardStyle)];
    }
  } else if (isHorizontal) {
    if (parsed.kind === 'rail' && parsed.railSide && cfg.hasRails) {
      const targetCol = parsed.railSide.startsWith('L') ? 'A' : 'J';
      pair = [anchorHole, `${b}:${targetCol}${parsed.row}`];
    } else {
      const ci = Math.min(maxCol, parsed.colIndex ?? 4);
      if (cfg.hasRails) {
        if (ci < 5) {
          pair = [makeStripHole(b, ci, parsed.row, protoConfig, boardStyle), `${b}:F${parsed.row}`];
        } else {
          pair = [`${b}:E${parsed.row}`, makeStripHole(b, ci, parsed.row, protoConfig, boardStyle)];
        }
      } else {
        const c1 = Math.min(Math.max(0, maxCol - span), ci);
        pair = [makeStripHole(b, c1, parsed.row, protoConfig, boardStyle), makeStripHole(b, Math.min(maxCol, c1 + span), parsed.row, protoConfig, boardStyle)];
      }
    }
  } else if (parsed.kind === 'rail' && parsed.railSide && cfg.hasRails) {
    const targetCol = parsed.railSide.startsWith('L') ? 'A' : 'J';
    const r2 = Math.min(cfg.rows, parsed.row + span);
    pair = [anchorHole, `${b}:${targetCol}${r2}`];
  } else {
    const r1 = Math.min(cfg.rows - span, parsed.row);
    const ci = Math.min(maxCol, parsed.colIndex ?? 0);
    pair = [makeStripHole(b, ci, r1, protoConfig, boardStyle), makeStripHole(b, ci, r1 + span, protoConfig, boardStyle)];
  }

  return isFlipped ? [pair[1], pair[0]] : pair;
}

export function normalizeAnchorForPlacement(
  type: ComponentType,
  holeIdOrWs: string,
  props: BreadboardComponent['props'] = {},
  protoConfig?: ProtoBoardConfig,
  boardStyle?: BoardStyle
): string {
  const customSpec = type === 'CUSTOM_IC' ? props.customIcSpec : undefined;
  const catalog = customSpec
    ? getCatalogForComponent({ id: 'norm', type, anchorHole: holeIdOrWs, pinHoles: [], props })
    : COMPONENT_CATALOG[type];
  if (catalog.placement === 'workspace' || holeIdOrWs.startsWith('ws:')) {
    return holeIdOrWs;
  }
  const parsed = parseHoleId(holeIdOrWs);
  if (!parsed) return holeIdOrWs;
  const cfg = resolveBoardConfig(protoConfig, boardStyle);
  if (catalog.isDipIc) {
    const half = Math.ceil(catalog.pinCount / 2);
    const row = Math.max(1, Math.min(cfg.rows - half + 1, parsed.row));
    if (cfg.hasRails) return `${parsed.board}:E${row}`;
    const colIdx = Math.max(0, Math.min(cfg.cols - 4, parsed.colIndex ?? 2));
    return `${parsed.board}:${colIndexToLabel(colIdx)}${row}`;
  }
  const computed = computePinHoles(type, holeIdOrWs, props, 'norm', protoConfig, boardStyle);
  return computed ? computed[0] : holeIdOrWs;
}

export function findFreeComponentAnchor(
  type: ComponentType,
  existingComponents: BreadboardComponent[],
  boardCount: number,
  props: BreadboardComponent['props'] = {},
  protoConfig?: ProtoBoardConfig,
  boardStyle?: BoardStyle
): string {
  const cat = COMPONENT_CATALOG[type];
  const cfg = resolveBoardConfig(protoConfig, boardStyle);

  if (cat.placement === 'probe') {
    return '0:A1';
  }

  if (cat.placement === 'workspace') {
    const usedBoxes = existingComponents
      .filter((c) => c.anchorHole.startsWith('ws:'))
      .map((c) => {
        const ws = parseWorkspaceAnchor(c.anchorHole);
        const cc = COMPONENT_CATALOG[c.type];
        return {
          x: ws?.x ?? 0,
          y: ws?.y ?? 0,
          w: cc.widthPx ?? 140,
          h: cc.heightPx ?? 90,
        };
      });
    const w = cat.widthPx ?? 140;
    const h = cat.heightPx ?? 90;
    for (let col = 0; col < 4; col++) {
      for (let row = 0; row < 6; row++) {
        const x = -220 + col * 240;
        const y = 40 + row * 130;
        const collides = usedBoxes.some(
          (b) => x < b.x + b.w + 16 && x + w + 16 > b.x && y < b.y + b.h + 16 && y + h + 16 > b.y
        );
        if (!collides) {
          return makeWorkspaceAnchor(x, y);
        }
      }
    }
    return makeWorkspaceAnchor(-220, 40 + existingComponents.length * 44);
  }

  const occupiedHoles = new Set<string>();
  for (const c of existingComponents) {
    for (const h of c.pinHoles) occupiedHoles.add(h);
  }

  if (cat.isDipIc) {
    const pinCnt = props.customIcSpec?.pinCount ?? cat.pinCount;
    const half = Math.max(2, Math.ceil(pinCnt / 2));
    for (let b = 0; b < boardCount; b++) {
      for (let row = 2; row <= cfg.rows - half + 1; row++) {
        const candidate = cfg.hasRails ? `${b}:E${row}` : `${b}:C${row}`;
        const pins = computePinHoles(type, candidate, props, 'probe', protoConfig, boardStyle);
        if (pins && pins.every((p) => !occupiedHoles.has(p))) {
          return candidate;
        }
      }
    }
    return cfg.hasRails ? '0:E3' : '0:C3';
  }

  const candidateCols = cfg.hasDipTrench
    ? ['C', 'G', 'B', 'H', 'D', 'I', 'A', 'J']
    : Array.from({ length: Math.min(cfg.cols, 12) }, (_, i) => colIndexToLabel(i));
  for (let b = 0; b < boardCount; b++) {
    for (let row = 2; row <= Math.max(2, cfg.rows - 3); row++) {
      for (const col of candidateCols) {
        const candidate = `${b}:${col}${row}`;
        const pins = computePinHoles(type, candidate, props, 'probe', protoConfig, boardStyle);
        if (pins && pins.every((p) => !occupiedHoles.has(p))) {
          return candidate;
        }
      }
    }
  }
  return '0:C4';
}

export interface PerfboardConversionResult {
  project: import('../types/circuit').CircuitProject;
  routedTracksCount: number;
  solderJointsAdded: number;
  unroutedFallbacks: number;
  previewRoutes: Array<{ wireId: string; waypoints: Array<{ x: number; y: number }>; layer: 'bottom' | 'top' }>;
}

/**
 * One-Click Breadboard-to-Perfboard / Perma-Proto Converter with Manhattan A* Bottom-Layer Auto-Router.
 * Preserves logical grouping while routing jumper wires into clean non-overlapping bottom-layer bare copper tracks.
 */
export function convertBreadboardToPerfboard(
  source: import('../types/circuit').CircuitProject,
  targetVariant: ProtoBoardVariant = 'perma_400'
): PerfboardConversionResult {
  const nextProto: ProtoBoardConfig = {
    variant: targetVariant,
    size: targetVariant === 'perma_830' ? '10x15' : targetVariant === 'perma_170' ? '5x7' : '7x9',
    cols: targetVariant.startsWith('perma_') ? 10 : 24,
    rows: targetVariant === 'perma_830' ? 60 : targetVariant === 'perma_170' ? 17 : Math.max(30, source.protoConfig?.rows ?? 30),
    substrateColor: targetVariant.startsWith('perma_') ? 'black' : 'fr4-green',
    padPlating: targetVariant.startsWith('perma_') ? 'gold' : 'tin',
    silkscreenLabel: targetVariant.startsWith('perma_') ? 'PERMA-PROTO' : 'FR-4 AUTO-ROUTE',
  };
  const cfg = resolveBoardConfig(nextProto, 'solderboard');

  const migratedComponents = source.components.map((comp) => {
    let nextAnchor = comp.anchorHole;
    const p = parseHoleId(comp.anchorHole);
    if (p && !cfg.hasDipTrench && p.kind === 'strip') {
      // Map breadboard A-E/F-J across center trench to 300-mil DIP spacing on uniform perfboard
      const ci = p.colIndex ?? 0;
      const mappedCol = ci < 5 ? ci + 2 : ci + 4;
      nextAnchor = `${p.board}:${colIndexToLabel(Math.min(cfg.cols - 1, mappedCol))}${Math.min(cfg.rows, p.row)}`;
    } else if (p && p.kind === 'rail' && !cfg.hasRails) {
      nextAnchor = `${p.board}:A${Math.min(cfg.rows, p.row)}`;
    }
    const nextPins = computePinHoles(comp.type, nextAnchor, comp.props, comp.id, nextProto, 'solderboard') ?? comp.pinHoles;
    return {
      ...comp,
      anchorHole: nextAnchor,
      pinHoles: nextPins,
    };
  });

  // Grid occupancy for bottom-layer A* routing (on 22px SVG pitch cells)
  const occupiedCells = new Set<string>();
  const boardCount = getBoardCount(source.boardCount ?? source.dualBoard);
  const toGrid = (pt: { x: number; y: number }) => ({
    gx: Math.round(pt.x / HOLE_PITCH),
    gy: Math.round(pt.y / HOLE_PITCH),
  });
  const toSvgPt = (gx: number, gy: number) => ({
    x: gx * HOLE_PITCH,
    y: gy * HOLE_PITCH,
  });

  const routeAStar = (
    startPt: { x: number; y: number },
    goalPt: { x: number; y: number }
  ): Array<{ x: number; y: number }> | null => {
    const s = toGrid(startPt);
    const g = toGrid(goalPt);
    if (s.gx === g.gx && s.gy === g.gy) return [];

    const maxSteps = 520;
    const open: Array<{ gx: number; gy: number; gScore: number; fScore: number; px?: number; py?: number }> = [
      { gx: s.gx, gy: s.gy, gScore: 0, fScore: Math.abs(g.gx - s.gx) + Math.abs(g.gy - s.gy) },
    ];
    const cameFrom = new Map<string, string>();
    const bestG = new Map<string, number>([[`${s.gx},${s.gy}`, 0]]);
    const closed = new Set<string>();
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    let steps = 0;
    while (open.length > 0 && steps < maxSteps) {
      steps++;
      open.sort((a, b) => a.fScore - b.fScore);
      const cur = open.shift()!;
      const curKey = `${cur.gx},${cur.gy}`;
      if (cur.gx === g.gx && cur.gy === g.gy) {
        const pathCells: Array<{ gx: number; gy: number }> = [];
        let k: string | undefined = curKey;
        while (k && cameFrom.has(k)) {
          const [cx, cy] = k.split(',').map(Number);
          pathCells.unshift({ gx: cx, gy: cy });
          k = cameFrom.get(k);
        }
        // Keep interior corner bends as waypoints
        const waypoints: Array<{ x: number; y: number }> = [];
        for (let i = 1; i < pathCells.length - 1; i++) {
          const prev = pathCells[i - 1];
          const curr = pathCells[i];
          const next = pathCells[i + 1];
          const dx1 = curr.gx - prev.gx;
          const dy1 = curr.gy - prev.gy;
          const dx2 = next.gx - curr.gx;
          const dy2 = next.gy - curr.gy;
          if (dx1 !== dx2 || dy1 !== dy2) {
            waypoints.push(toSvgPt(curr.gx, curr.gy));
          }
          occupiedCells.add(`${curr.gx},${curr.gy}`);
        }
        return waypoints;
      }

      closed.add(curKey);
      for (const [dx, dy] of dirs) {
        const nx = cur.gx + dx;
        const ny = cur.gy + dy;
        const nk = `${nx},${ny}`;
        if (closed.has(nk)) continue;
        if (nx < -14 || nx > 64 * boardCount || ny < -4 || ny > cfg.rows + 6) continue;
        const isGoal = nx === g.gx && ny === g.gy;
        const penalty = !isGoal && occupiedCells.has(nk) ? 9 : 1;
        const tentativeG = cur.gScore + penalty;
        if (tentativeG < (bestG.get(nk) ?? Infinity)) {
          cameFrom.set(nk, curKey);
          bestG.set(nk, tentativeG);
          open.push({
            gx: nx,
            gy: ny,
            gScore: tentativeG,
            fScore: tentativeG + Math.abs(g.gx - nx) + Math.abs(g.gy - ny),
          });
        }
      }
    }
    return null;
  };

  let routedTracksCount = 0;
  let unroutedFallbacks = 0;
  const previewRoutes: PerfboardConversionResult['previewRoutes'] = [];

  const holeOpts = { mergedBoards: source.mergedBoards, protoConfig: nextProto, boardStyle: 'solderboard' as const };

  const migratedWires = source.wires.map((w) => {
    const remapHole = (hid: string): string => {
      if (hid.startsWith('mod:') || hid.startsWith('ws:')) return hid;
      const p = parseHoleId(hid);
      if (!p) return hid;
      if (!cfg.hasDipTrench && p.kind === 'strip') {
        const ci = p.colIndex ?? 0;
        const mappedCol = ci < 5 ? ci + 2 : ci + 4;
        return `${p.board}:${colIndexToLabel(Math.min(cfg.cols - 1, mappedCol))}${Math.min(cfg.rows, p.row)}`;
      }
      if (p.kind === 'rail' && !cfg.hasRails) {
        return `${p.board}:${p.railSide?.startsWith('L') ? 'A' : 'J'}${Math.min(cfg.rows, p.row)}`;
      }
      return hid;
    };

    const fromHole = remapHole(w.fromHole);
    const toHole = remapHole(w.toHole);
    const p1 = getHoleCoords(fromHole, migratedComponents, holeOpts);
    const p2 = getHoleCoords(toHole, migratedComponents, holeOpts);

    let waypoints = w.waypoints;
    if (p1 && p2) {
      const astar = routeAStar(p1, p2);
      if (astar) {
        waypoints = astar;
        routedTracksCount++;
      } else {
        unroutedFallbacks++;
      }
    }

    previewRoutes.push({ wireId: w.id, waypoints: waypoints ?? [], layer: 'bottom' });
    return {
      ...w,
      fromHole,
      toHole,
      layer: 'bottom' as const,
      wireStyle: 'bare-copper' as const,
      routingStyle: 'orthogonal' as const,
      waypoints,
    };
  });

  // Auto-generate clean solder joints for every component pin & wire end
  const jointMap = new Map<string, import('../types/circuit').SolderJoint>();
  for (const j of source.solderJoints ?? []) jointMap.set(j.holeId, j);
  const ensureJoint = (holeId: string) => {
    if (!holeId || holeId.startsWith('mod:') || holeId.startsWith('ws:')) return;
    if (!jointMap.has(holeId)) {
      jointMap.set(holeId, {
        id: `sj_auto_${Math.random().toString(36).slice(2, 8)}`,
        holeId,
        quality: 'good',
        tempC: 350,
      });
    }
  };
  migratedComponents.forEach((c) => c.pinHoles.forEach(ensureJoint));
  migratedWires.forEach((w) => {
    ensureJoint(w.fromHole);
    ensureJoint(w.toHole);
  });

  const solderJoints = Array.from(jointMap.values());
  return {
    project: {
      ...source,
      boardStyle: 'solderboard',
      protoConfig: nextProto,
      components: migratedComponents,
      wires: migratedWires,
      solderJoints,
    },
    routedTracksCount,
    solderJointsAdded: solderJoints.length,
    unroutedFallbacks,
    previewRoutes,
  };
}

/** Auto-snaps stackable Arduino Shields onto nearby Arduino Uno / Mega / Leonardo boards */
export function findStackableShieldTarget(
  anchorHole: string,
  existingComponents: BreadboardComponent[]
): BreadboardComponent | null {
  const ws = parseWorkspaceAnchor(anchorHole);
  if (!ws) return null;
  let best: BreadboardComponent | null = null;
  let bestDist = 140;
  for (const comp of existingComponents) {
    if (comp.type !== 'ARDUINO_UNO' && comp.type !== 'ARDUINO_MEGA' && comp.type !== 'ARDUINO_LEONARDO') continue;
    const cw = parseWorkspaceAnchor(comp.anchorHole);
    if (!cw) continue;
    const dist = Math.hypot(cw.x - ws.x, cw.y - ws.y);
    if (dist < bestDist) {
      bestDist = dist;
      best = comp;
    }
  }
  return best;
}

