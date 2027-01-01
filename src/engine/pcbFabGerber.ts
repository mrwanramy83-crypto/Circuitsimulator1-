import { COMPONENT_CATALOG } from '../data/components';
import { CircuitProject, PcbDesign } from '../types/circuit';
import { getAllWorldPads, getPcbFootprintSpec, PcbDrcIssue, syncPcbWithCircuit } from './pcb';

export type GerberLayerKey =
  | 'F_Cu'
  | 'B_Cu'
  | 'F_Mask'
  | 'B_Mask'
  | 'F_Silk'
  | 'F_Paste'
  | 'B_Paste'
  | 'Edge_Cuts'
  | 'PTH_Drill'
  | 'NPTH_Drill'
  | 'Drill_Chart_SVG'
  | 'Drill_Chart_PDF'
  | 'Drill_Chart_CSV'
  | 'CPL_CSV'
  | 'Fab_Readme';

export interface GerberExportOptions {
  layers?: Partial<Record<GerberLayerKey, boolean>>;
  maskExpansionMm?: number;
  tentVias?: boolean;
  includeCopperPour?: boolean;
  combineDrills?: boolean;
  boardThicknessMm?: 0.8 | 1.0 | 1.2 | 1.6 | 2.0;
  copperOz?: 1 | 2;
  drcIssues?: PcbDrcIssue[];
}

export interface DrillToolEntry {
  toolNumber: number;
  toolId: string; // e.g. T01
  diameterMm: number;
  diameterMil: number;
  plating: 'PTH' | 'NPTH';
  count: number;
  symbolIndex: number;
  toleranceMm: number;
  purpose: string;
}

export interface DrillHoleRecord {
  index: number;
  toolId: string;
  diameterMm: number;
  plating: 'PTH' | 'NPTH';
  xMm: number;
  yMm: number;
  kind: 'pad' | 'via' | 'mount';
  label: string;
}

export interface DrillChartData {
  boardTitle: string;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  copperOz: number;
  solderMask: string;
  finish: string;
  tools: DrillToolEntry[];
  holes: DrillHoleRecord[];
  totalPth: number;
  totalNpth: number;
  totalHoles: number;
}

export interface GeneratedManufacturingFile {
  key: GerberLayerKey | 'Combined_Drill';
  filename: string;
  label: string;
  description: string;
  mime: string;
  content: string | Uint8Array;
  bytes: number;
}

const DEFAULT_LAYER_SELECTION: Record<GerberLayerKey, boolean> = {
  F_Cu: true,
  B_Cu: true,
  F_Mask: true,
  B_Mask: true,
  F_Silk: true,
  F_Paste: true,
  B_Paste: false,
  Edge_Cuts: true,
  PTH_Drill: true,
  NPTH_Drill: true,
  Drill_Chart_SVG: true,
  Drill_Chart_PDF: true,
  Drill_Chart_CSV: true,
  CPL_CSV: true,
  Fab_Readme: true,
};

/** Match a pad/trace net name against a copper pour zone net (e.g. GND, 0V, VSS) */
export function matchesPourNet(netName: string | undefined, pourNetName: string): boolean {
  if (!netName) return false;
  const n = netName.trim().toUpperCase();
  const p = pourNetName.trim().toUpperCase();
  if (!n || !p) return false;
  if (n === p) return true;
  if (p === 'GND' && (n === '0V' || n === 'VSS' || n === 'COM' || n.includes('GND'))) return true;
  return n.includes(p);
}

/** 4.4 metric RS-274X coordinate formatter (0.0001 mm resolution) */
const fmtMm44 = (mm: number) => Math.round(mm * 10000);

const roundMm = (mm: number, digits = 3) => {
  const f = Math.pow(10, digits);
  return Math.round(mm * f) / f;
};

export function slugifyPcbName(name: string): string {
  const clean = (name || 'board').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return clean || 'board';
}

function escapeXml(str: string): string {
  return str.replace(/[<>&"']/g, (ch) => {
    if (ch === '<') return '&lt;';
    if (ch === '>') return '&gt;';
    if (ch === '&') return '&amp;';
    if (ch === '"') return '&quot;';
    return '&#39;';
  });
}

function csvCell(val: string | number): string {
  const s = String(val);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

// Compact single-stroke vector font (normalized 0..1 W x 0..1 H) for true RS-274X silkscreen text
const STROKE_FONT: Record<string, Array<Array<[number, number]>>> = {
  A: [[[0, 0], [0.5, 1], [1, 0]], [[0.2, 0.35], [0.8, 0.35]]],
  B: [[[0, 0], [0, 1], [0.7, 1], [0.95, 0.8], [0.7, 0.55], [0, 0.55]], [[0.7, 0.55], [1, 0.3], [0.75, 0], [0, 0]]],
  C: [[[1, 0.85], [0.7, 1], [0.25, 1], [0, 0.7], [0, 0.3], [0.25, 0], [0.7, 0], [1, 0.15]]],
  D: [[[0, 0], [0, 1], [0.6, 1], [1, 0.7], [1, 0.3], [0.6, 0], [0, 0]]],
  E: [[[1, 1], [0, 1], [0, 0], [1, 0]], [[0, 0.5], [0.75, 0.5]]],
  F: [[[1, 1], [0, 1], [0, 0]], [[0, 0.5], [0.75, 0.5]]],
  G: [[[1, 0.85], [0.7, 1], [0.25, 1], [0, 0.7], [0, 0.3], [0.25, 0], [0.75, 0], [1, 0.25], [1, 0.5], [0.55, 0.5]]],
  H: [[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[0, 0.5], [1, 0.5]]],
  I: [[[0.2, 1], [0.8, 1]], [[0.5, 1], [0.5, 0]], [[0.2, 0], [0.8, 0]]],
  J: [[[0.2, 1], [0.9, 1]], [[0.7, 1], [0.7, 0.2], [0.45, 0], [0.15, 0], [0, 0.2]]],
  K: [[[0, 0], [0, 1]], [[0.95, 1], [0, 0.45], [0.95, 0]]],
  L: [[[0, 1], [0, 0], [0.95, 0]]],
  M: [[[0, 0], [0, 1], [0.5, 0.45], [1, 1], [1, 0]]],
  N: [[[0, 0], [0, 1], [1, 0], [1, 1]]],
  O: [[[0.25, 1], [0.75, 1], [1, 0.75], [1, 0.25], [0.75, 0], [0.25, 0], [0, 0.25], [0, 0.75], [0.25, 1]]],
  P: [[[0, 0], [0, 1], [0.75, 1], [1, 0.78], [0.75, 0.5], [0, 0.5]]],
  Q: [[[0.25, 1], [0.75, 1], [1, 0.75], [1, 0.25], [0.75, 0], [0.25, 0], [0, 0.25], [0, 0.75], [0.25, 1]], [[0.55, 0.3], [1, 0]]],
  R: [[[0, 0], [0, 1], [0.75, 1], [1, 0.78], [0.75, 0.5], [0, 0.5]], [[0.5, 0.5], [1, 0]]],
  S: [[[1, 0.85], [0.75, 1], [0.25, 1], [0, 0.75], [0.25, 0.52], [0.75, 0.48], [1, 0.25], [0.75, 0], [0.25, 0], [0, 0.15]]],
  T: [[[0, 1], [1, 1]], [[0.5, 1], [0.5, 0]]],
  U: [[[0, 1], [0, 0.25], [0.25, 0], [0.75, 0], [1, 0.25], [1, 1]]],
  V: [[[0, 1], [0.5, 0], [1, 1]]],
  W: [[[0, 1], [0.2, 0], [0.5, 0.55], [0.8, 0], [1, 1]]],
  X: [[[0, 1], [1, 0]], [[1, 1], [0, 0]]],
  Y: [[[0, 1], [0.5, 0.5], [1, 1]], [[0.5, 0.5], [0.5, 0]]],
  Z: [[[0, 1], [1, 1], [0, 0], [1, 0]]],
  '0': [[[0.25, 1], [0.75, 1], [1, 0.75], [1, 0.25], [0.75, 0], [0.25, 0], [0, 0.25], [0, 0.75], [0.25, 1]], [[0.15, 0.15], [0.85, 0.85]]],
  '1': [[[0.2, 0.8], [0.5, 1], [0.5, 0]], [[0.2, 0], [0.8, 0]]],
  '2': [[[0, 0.8], [0.25, 1], [0.75, 1], [1, 0.75], [0, 0], [1, 0]]],
  '3': [[[0, 0.85], [0.25, 1], [0.75, 1], [1, 0.78], [0.7, 0.52], [0.35, 0.52]], [[0.7, 0.52], [1, 0.26], [0.75, 0], [0.25, 0], [0, 0.15]]],
  '4': [[[0.75, 0], [0.75, 1], [0, 0.35], [1, 0.35]]],
  '5': [[[1, 1], [0.1, 1], [0, 0.55], [0.75, 0.55], [1, 0.3], [0.75, 0], [0.2, 0], [0, 0.15]]],
  '6': [[[0.85, 1], [0.35, 1], [0, 0.65], [0, 0.25], [0.25, 0], [0.75, 0], [1, 0.28], [0.75, 0.52], [0, 0.52]]],
  '7': [[[0, 1], [1, 1], [0.35, 0]]],
  '8': [[[0.25, 0.52], [0.75, 0.52], [0.95, 0.75], [0.75, 1], [0.25, 1], [0.05, 0.75], [0.25, 0.52]], [[0.25, 0.52], [0, 0.26], [0.25, 0], [0.75, 0], [1, 0.26], [0.75, 0.52]]],
  '9': [[[1, 0.48], [0.25, 0.48], [0, 0.72], [0.25, 1], [0.75, 1], [1, 0.72], [1, 0.28], [0.65, 0], [0.15, 0]]],
  '-': [[[0.15, 0.5], [0.85, 0.5]]],
  '_': [[[0, 0], [1, 0]]],
  '.': [[[0.45, 0], [0.55, 0], [0.55, 0.12], [0.45, 0.12], [0.45, 0]]],
  '+': [[[0.5, 0.2], [0.5, 0.8]], [[0.2, 0.5], [0.8, 0.5]]],
  '/': [[[0.1, 0], [0.9, 1]]],
  ':': [[[0.45, 0.2], [0.55, 0.2], [0.55, 0.3], [0.45, 0.3]], [[0.45, 0.7], [0.55, 0.7], [0.55, 0.8], [0.45, 0.8]]],
};

function emitStrokeText(
  text: string,
  startX: number,
  baseY: number,
  heightMm: number,
  rotDeg: number,
  centerAlign: boolean,
  boardH: number
): string[] {
  const clean = text.toUpperCase().replace(/[^A-Z0-9\-_.+/: ]/g, '');
  if (!clean) return [];
  const charW = heightMm * 0.62;
  const advance = heightMm * 0.82;
  const totalW = Math.max(0, (clean.length - 1) * advance + charW);
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const xOffset = centerAlign ? -totalW / 2 : 0;
  const out: string[] = [];

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const strokes = STROKE_FONT[ch];
    if (!strokes) continue;
    const ox = xOffset + i * advance;
    for (const poly of strokes) {
      poly.forEach(([nx, ny], idx) => {
        const lx = ox + nx * charW;
        const ly = ny * heightMm;
        const wx = startX + lx * cos - ly * sin;
        const wy = baseY - (lx * sin + ly * cos);
        // Flip Y for RS-274X bottom-left origin
        const gy = boardH - wy;
        out.push(`X${fmtMm44(wx)}Y${fmtMm44(gy)}${idx === 0 ? 'D02*' : 'D01*'}`);
      });
    }
  }
  return out;
}

class ApertureTable {
  private map = new Map<string, number>();
  private defs: string[] = [];
  private nextCode = 10;

  circle(diamMm: number): string {
    const d = Math.max(0.05, roundMm(diamMm, 3));
    const key = `C:${d.toFixed(3)}`;
    let code = this.map.get(key);
    if (!code) {
      code = this.nextCode++;
      this.map.set(key, code);
      this.defs.push(`%ADD${code}C,${d.toFixed(3)}*%`);
    }
    return `D${code}*`;
  }

  rect(wMm: number, hMm: number): string {
    const w = Math.max(0.05, roundMm(wMm, 3));
    const h = Math.max(0.05, roundMm(hMm, 3));
    const key = `R:${w.toFixed(3)}X${h.toFixed(3)}`;
    let code = this.map.get(key);
    if (!code) {
      code = this.nextCode++;
      this.map.set(key, code);
      this.defs.push(`%ADD${code}R,${w.toFixed(3)}X${h.toFixed(3)}*%`);
    }
    return `D${code}*`;
  }

  obround(wMm: number, hMm: number): string {
    const w = Math.max(0.05, roundMm(wMm, 3));
    const h = Math.max(0.05, roundMm(hMm, 3));
    const key = `O:${w.toFixed(3)}X${h.toFixed(3)}`;
    let code = this.map.get(key);
    if (!code) {
      code = this.nextCode++;
      this.map.set(key, code);
      this.defs.push(`%ADD${code}O,${w.toFixed(3)}X${h.toFixed(3)}*%`);
    }
    return `D${code}*`;
  }

  getDefinitions(): string[] {
    return this.defs;
  }
}

function rotatedRectSize(w: number, h: number, rotDeg: number): [number, number] {
  const norm = ((Math.round(rotDeg / 90) * 90) % 180 + 180) % 180;
  return norm === 90 ? [h, w] : [w, h];
}

function buildGerberHeader(title: string, fileFunction: string, apertures: ApertureTable): string[] {
  const today = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return [
    `G04 #@! TF.GenerationSoftware,MaroLab,PCB-CAD,2.4*`,
    `G04 #@! TF.CreationDate,${today}*`,
    `G04 #@! TF.FileFunction,${fileFunction}*`,
    `G04 ${title}*`,
    '%FSLAX44Y44*%',
    '%MOMM*%',
    '%LPD*%',
    ...apertures.getDefinitions(),
    'G01*',
  ];
}

export function generateManufacturingGerber(
  project: CircuitProject,
  pcb: PcbDesign,
  layer: 'F.Cu' | 'B.Cu' | 'F.Mask' | 'B.Mask' | 'F.Silk' | 'F.Paste' | 'B.Paste' | 'Edge.Cuts',
  options?: GerberExportOptions
): string {
  const maskExp = Math.max(0, Math.min(0.4, options?.maskExpansionMm ?? 0.1));
  const tentVias = options?.tentVias ?? true;
  const includePour = options?.includeCopperPour ?? true;
  const { pads } = getAllWorldPads(pcb, project);
  const compMap = new Map(project.components.map((c) => [c.id, c]));
  const fpMap = new Map(pcb.footprints.map((f) => [f.componentId, f]));

  const aps = new ApertureTable();
  const body: string[] = [];
  let fileFn = 'Other,User';
  let title = `${pcb.boardTitle || project.name || 'ProtoLab Board'} - ${layer}`;

  if (layer === 'F.Cu' || layer === 'B.Cu') {
    fileFn = layer === 'F.Cu' ? 'Copper,L1,Top' : 'Copper,L2,Bot';
    let activeAp = '';

    // Real copper pour zone with LPC clear-polarity antipads, trace isolation channels, & 4-spoke thermal reliefs
    const pour = includePour ? pcb.copperPours?.find((p) => p.enabled && p.layer === layer) : undefined;
    if (pour) {
      const edgeInset = Math.max(0.5, Math.min(1.5, pour.clearanceMm * 0.45));
      const padClearance = 0.42; // mm isolation around opposing-net pads/vias/traces
      const thermalGap = 0.36; // mm moat gap around same-net pads
      const spokeWidth = 0.44; // mm thermal relief spoke width
      const netNameMap = new Map<string, string>();
      for (const p of pads) {
        if (!netNameMap.has(p.netId)) netNameMap.set(p.netId, p.netName);
      }

      body.push(`G04 Copper Pour Region (${pour.netName}) with Antipad Cutouts & Thermal Reliefs*`);
      body.push('%LPD*%');
      body.push('G36*');
      body.push(`X${fmtMm44(edgeInset)}Y${fmtMm44(edgeInset)}D02*`);
      body.push(`X${fmtMm44(pcb.widthMm - edgeInset)}Y${fmtMm44(edgeInset)}D01*`);
      body.push(`X${fmtMm44(pcb.widthMm - edgeInset)}Y${fmtMm44(pcb.heightMm - edgeInset)}D01*`);
      body.push(`X${fmtMm44(edgeInset)}Y${fmtMm44(pcb.heightMm - edgeInset)}D01*`);
      body.push(`X${fmtMm44(edgeInset)}Y${fmtMm44(edgeInset)}D01*`);
      body.push('G37*');

      // Carve clearances & thermal moats using Gerber clear polarity (%LPC*%)
      body.push('%LPC*%');
      activeAp = '';

      // Clear opposing-net trace channels on this layer
      for (const tr of pcb.traces) {
        if (tr.layer !== layer || tr.points.length < 2) continue;
        if (matchesPourNet(netNameMap.get(tr.netId), pour.netName)) continue;
        const ap = aps.circle(tr.widthMm + padClearance * 2);
        if (ap !== activeAp) {
          body.push(ap);
          activeAp = ap;
        }
        tr.points.forEach((pt, idx) => {
          body.push(`X${fmtMm44(pt.xMm)}Y${fmtMm44(pcb.heightMm - pt.yMm)}${idx === 0 ? 'D02*' : 'D01*'}`);
        });
      }

      // Clear antipads (opposing net) or thermal moats (same net) around pads
      for (const pad of pads) {
        const fp = fpMap.get(pad.componentId);
        const [rw, rh] = rotatedRectSize(pad.padW, pad.padH, fp?.rotationDeg ?? 0);
        const isSameNet = matchesPourNet(pad.netName, pour.netName);
        const gap = isSameNet ? thermalGap : padClearance;
        const cw = rw + gap * 2;
        const ch = rh + gap * 2;
        const ap =
          pad.shape === 'rect'
            ? aps.rect(cw, ch)
            : Math.abs(cw - ch) > 0.15
            ? aps.obround(cw, ch)
            : aps.circle(Math.max(cw, ch));
        if (ap !== activeAp) {
          body.push(ap);
          activeAp = ap;
        }
        body.push(`X${fmtMm44(pad.xMm)}Y${fmtMm44(pcb.heightMm - pad.yMm)}D03*`);
      }

      // Clear antipads around opposing-net vias
      for (const via of pcb.vias) {
        if (matchesPourNet(netNameMap.get(via.netId), pour.netName)) continue;
        const ap = aps.circle(via.outerDiamMm + padClearance * 2);
        if (ap !== activeAp) {
          body.push(ap);
          activeAp = ap;
        }
        body.push(`X${fmtMm44(via.xMm)}Y${fmtMm44(pcb.heightMm - via.yMm)}D03*`);
      }

      // Clear keepout rings around NPTH mounting holes
      for (const mh of pcb.mountHoles) {
        const ap = aps.circle(mh.drillMm + Math.max(padClearance, 0.55) * 2);
        if (ap !== activeAp) {
          body.push(ap);
          activeAp = ap;
        }
        body.push(`X${fmtMm44(mh.xMm)}Y${fmtMm44(pcb.heightMm - mh.yMm)}D03*`);
      }

      // Switch back to dark polarity and draw 4-spoke thermal relief bridges for same-net pads
      body.push('%LPD*%');
      const spokeAp = aps.circle(spokeWidth);
      body.push(spokeAp);
      activeAp = spokeAp;
      for (const pad of pads) {
        if (!matchesPourNet(pad.netName, pour.netName)) continue;
        const fp = fpMap.get(pad.componentId);
        const [rw, rh] = rotatedRectSize(pad.padW, pad.padH, fp?.rotationDeg ?? 0);
        const gx = pad.xMm;
        const gy = pcb.heightMm - pad.yMm;
        const reachX = rw / 2 + thermalGap + 0.25;
        const reachY = rh / 2 + thermalGap + 0.25;
        // Horizontal spoke
        body.push(`X${fmtMm44(gx - reachX)}Y${fmtMm44(gy)}D02*`);
        body.push(`X${fmtMm44(gx + reachX)}Y${fmtMm44(gy)}D01*`);
        // Vertical spoke
        body.push(`X${fmtMm44(gx)}Y${fmtMm44(gy - reachY)}D02*`);
        body.push(`X${fmtMm44(gx)}Y${fmtMm44(gy + reachY)}D01*`);
      }
    }

    // Traces on this layer
    for (const tr of pcb.traces) {
      if (tr.layer !== layer || tr.points.length < 2) continue;
      const ap = aps.circle(tr.widthMm);
      if (ap !== activeAp) {
        body.push(ap);
        activeAp = ap;
      }
      tr.points.forEach((pt, idx) => {
        body.push(`X${fmtMm44(pt.xMm)}Y${fmtMm44(pcb.heightMm - pt.yMm)}${idx === 0 ? 'D02*' : 'D01*'}`);
      });
    }

    // Through-hole pads (present on both F.Cu and B.Cu)
    for (const pad of pads) {
      const fp = fpMap.get(pad.componentId);
      const [rw, rh] = rotatedRectSize(pad.padW, pad.padH, fp?.rotationDeg ?? 0);
      const ap =
        pad.shape === 'rect'
          ? aps.rect(rw, rh)
          : Math.abs(rw - rh) > 0.15
          ? aps.obround(rw, rh)
          : aps.circle(Math.max(rw, rh));
      if (ap !== activeAp) {
        body.push(ap);
        activeAp = ap;
      }
      body.push(`X${fmtMm44(pad.xMm)}Y${fmtMm44(pcb.heightMm - pad.yMm)}D03*`);
    }

    // Vias (annular copper ring on both layers)
    for (const via of pcb.vias) {
      const ap = aps.circle(via.outerDiamMm);
      if (ap !== activeAp) {
        body.push(ap);
        activeAp = ap;
      }
      body.push(`X${fmtMm44(via.xMm)}Y${fmtMm44(pcb.heightMm - via.yMm)}D03*`);
    }
  } else if (layer === 'F.Mask' || layer === 'B.Mask') {
    fileFn = layer === 'F.Mask' ? 'Soldermask,Top' : 'Soldermask,Bot';
    let activeAp = '';
    // True solder mask openings ONLY over pads (+ optional untented vias), NOT traces
    for (const pad of pads) {
      const fp = fpMap.get(pad.componentId);
      const [rw, rh] = rotatedRectSize(pad.padW, pad.padH, fp?.rotationDeg ?? 0);
      const expW = rw + maskExp * 2;
      const expH = rh + maskExp * 2;
      const ap =
        pad.shape === 'rect'
          ? aps.rect(expW, expH)
          : Math.abs(expW - expH) > 0.15
          ? aps.obround(expW, expH)
          : aps.circle(Math.max(expW, expH));
      if (ap !== activeAp) {
        body.push(ap);
        activeAp = ap;
      }
      body.push(`X${fmtMm44(pad.xMm)}Y${fmtMm44(pcb.heightMm - pad.yMm)}D03*`);
    }
    if (!tentVias) {
      for (const via of pcb.vias) {
        const ap = aps.circle(via.outerDiamMm + maskExp * 2);
        if (ap !== activeAp) {
          body.push(ap);
          activeAp = ap;
        }
        body.push(`X${fmtMm44(via.xMm)}Y${fmtMm44(pcb.heightMm - via.yMm)}D03*`);
      }
    }
  } else if (layer === 'F.Paste' || layer === 'B.Paste') {
    fileFn = layer === 'F.Paste' ? 'Paste,Top' : 'Paste,Bot';
    // Only SMD pads (drillMm === 0) get solder paste openings
    let activeAp = '';
    for (const pad of pads) {
      if (pad.drillMm > 0) continue;
      const fp = fpMap.get(pad.componentId);
      const side = fp?.side ?? 'top';
      if ((layer === 'F.Paste' && side !== 'top') || (layer === 'B.Paste' && side !== 'bottom')) continue;
      const [rw, rh] = rotatedRectSize(pad.padW, pad.padH, fp?.rotationDeg ?? 0);
      const ap = pad.shape === 'rect' ? aps.rect(rw, rh) : aps.circle(Math.max(rw, rh));
      if (ap !== activeAp) {
        body.push(ap);
        activeAp = ap;
      }
      body.push(`X${fmtMm44(pad.xMm)}Y${fmtMm44(pcb.heightMm - pad.yMm)}D03*`);
    }
  } else if (layer === 'F.Silk') {
    fileFn = 'Legend,Top';
    const outlineAp = aps.circle(0.15);
    const textAp = aps.circle(0.18);
    const dotAp = aps.circle(0.55);

    for (const fp of pcb.footprints) {
      const comp = compMap.get(fp.componentId);
      if (!comp) continue;
      const spec = getPcbFootprintSpec(comp);
      const hw = spec.widthMm / 2;
      const hh = spec.heightMm / 2;
      const rad = (fp.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      const toGerberXY = (lx: number, ly: number) => {
        const wx = fp.xMm + lx * cos - ly * sin;
        const wy = fp.yMm + lx * sin + ly * cos;
        return { x: fmtMm44(wx), y: fmtMm44(pcb.heightMm - wy) };
      };

      const corners = [
        toGerberXY(-hw, -hh),
        toGerberXY(hw, -hh),
        toGerberXY(hw, hh),
        toGerberXY(-hw, hh),
      ];
      body.push(outlineAp);
      body.push(`X${corners[0].x}Y${corners[0].y}D02*`);
      body.push(`X${corners[1].x}Y${corners[1].y}D01*`);
      body.push(`X${corners[2].x}Y${corners[2].y}D01*`);
      body.push(`X${corners[3].x}Y${corners[3].y}D01*`);
      body.push(`X${corners[0].x}Y${corners[0].y}D01*`);

      // Pin-1 silkscreen dot near first pad if multi-pin
      if (spec.pads.length > 1) {
        const p0 = spec.pads[0];
        const pt1 = toGerberXY(p0.dxMm, p0.dyMm - Math.max(p0.padH / 2, 0.7) - 0.65);
        body.push(dotAp);
        body.push(`X${pt1.x}Y${pt1.y}D03*`);
      }

      // Reference designator vector stroke text
      const refStrokes = emitStrokeText(fp.refDes, fp.xMm, fp.yMm - hh - 0.9, 1.5, 0, true, pcb.heightMm);
      if (refStrokes.length > 0) {
        body.push(textAp);
        body.push(...refStrokes);
      }
    }

    // Board title legend along bottom edge
    const boardLabel = (pcb.boardTitle || project.name || 'MAROLAB PCB').slice(0, 28);
    const titleStrokes = emitStrokeText(boardLabel, 4, pcb.heightMm - 2.6, 1.8, 0, false, pcb.heightMm);
    if (titleStrokes.length > 0) {
      body.push(textAp);
      body.push(...titleStrokes);
    }
  } else if (layer === 'Edge.Cuts') {
    fileFn = 'Profile,NP';
    body.push(aps.circle(0.15));
    body.push(`X0Y0D02*`);
    body.push(`X${fmtMm44(pcb.widthMm)}Y0D01*`);
    body.push(`X${fmtMm44(pcb.widthMm)}Y${fmtMm44(pcb.heightMm)}D01*`);
    body.push(`X0Y${fmtMm44(pcb.heightMm)}D01*`);
    body.push(`X0Y0D01*`);
  }

  const lines = [...buildGerberHeader(title, fileFn, aps), ...body, 'M02*'];
  return lines.join('\n');
}

/**
 * Compute full manufacturing Drill Chart dataset (unique tool sizes grouped by PTH/NPTH,
 * hole counts, purposes, tolerances, and every X/Y drill hit coordinate).
 */
export function computeDrillChartData(
  project: CircuitProject,
  pcb: PcbDesign,
  options?: GerberExportOptions
): DrillChartData {
  const { pads } = getAllWorldPads(pcb, project);
  const rawHits: Array<{
    diameterMm: number;
    plating: 'PTH' | 'NPTH';
    xMm: number;
    yMm: number;
    kind: 'pad' | 'via' | 'mount';
    label: string;
  }> = [];

  for (const pad of pads) {
    if (pad.drillMm <= 0) continue;
    rawHits.push({
      diameterMm: roundMm(pad.drillMm, 2),
      plating: 'PTH',
      xMm: roundMm(pad.xMm, 3),
      yMm: roundMm(pad.yMm, 3),
      kind: 'pad',
      label: `${pad.refDes}:${pad.name}`,
    });
  }

  for (const via of pcb.vias) {
    if (via.drillMm <= 0) continue;
    rawHits.push({
      diameterMm: roundMm(via.drillMm, 2),
      plating: 'PTH',
      xMm: roundMm(via.xMm, 3),
      yMm: roundMm(via.yMm, 3),
      kind: 'via',
      label: via.netId || 'VIA',
    });
  }

  for (const mh of pcb.mountHoles) {
    if (mh.drillMm <= 0) continue;
    rawHits.push({
      diameterMm: roundMm(mh.drillMm, 2),
      plating: 'NPTH',
      xMm: roundMm(mh.xMm, 3),
      yMm: roundMm(mh.yMm, 3),
      kind: 'mount',
      label: mh.id.toUpperCase(),
    });
  }

  const groupMap = new Map<string, {
    diameterMm: number;
    plating: 'PTH' | 'NPTH';
    hits: typeof rawHits;
    kinds: Set<string>;
  }>();

  for (const h of rawHits) {
    const key = `${h.plating}|${h.diameterMm.toFixed(2)}`;
    let g = groupMap.get(key);
    if (!g) {
      g = { diameterMm: h.diameterMm, plating: h.plating, hits: [], kinds: new Set() };
      groupMap.set(key, g);
    }
    g.hits.push(h);
    g.kinds.add(h.kind === 'pad' ? 'Component Pad' : h.kind === 'via' ? 'Via' : 'Mounting Hole');
  }

  const sortedGroups = Array.from(groupMap.values()).sort((a, b) => {
    if (a.plating !== b.plating) return a.plating === 'PTH' ? -1 : 1;
    return a.diameterMm - b.diameterMm;
  });

  const tools: DrillToolEntry[] = [];
  const holes: DrillHoleRecord[] = [];
  let hitIdx = 1;

  sortedGroups.forEach((g, idx) => {
    const toolNumber = idx + 1;
    const toolId = `T${String(toolNumber).padStart(2, '0')}`;
    tools.push({
      toolNumber,
      toolId,
      diameterMm: g.diameterMm,
      diameterMil: Math.round((g.diameterMm / 0.0254) * 10) / 10,
      plating: g.plating,
      count: g.hits.length,
      symbolIndex: idx % 8,
      toleranceMm: g.plating === 'PTH' ? 0.08 : 0.05,
      purpose: Array.from(g.kinds).join(' + '),
    });
    for (const h of g.hits) {
      holes.push({
        index: hitIdx++,
        toolId,
        diameterMm: g.diameterMm,
        plating: g.plating,
        xMm: h.xMm,
        yMm: h.yMm,
        kind: h.kind,
        label: h.label,
      });
    }
  });

  const totalPth = holes.filter((h) => h.plating === 'PTH').length;
  const totalNpth = holes.filter((h) => h.plating === 'NPTH').length;

  return {
    boardTitle: pcb.boardTitle || project.name || 'PCB Board',
    widthMm: roundMm(pcb.widthMm, 2),
    heightMm: roundMm(pcb.heightMm, 2),
    thicknessMm: options?.boardThicknessMm ?? 1.6,
    copperOz: options?.copperOz ?? 1,
    solderMask: pcb.solderMask,
    finish: pcb.finish,
    tools,
    holes,
    totalPth,
    totalNpth,
    totalHoles: holes.length,
  };
}

/** Generate valid Excellon NC Drill (.drl) file separated by PTH, NPTH, or ALL */
export function generateExcellonDrillFile(
  chart: DrillChartData,
  mode: 'PTH' | 'NPTH' | 'ALL'
): string {
  const tools = mode === 'ALL' ? chart.tools : chart.tools.filter((t) => t.plating === mode);
  const label =
    mode === 'PTH'
      ? 'Plated Through-Hole (PTH) Drill File'
      : mode === 'NPTH'
      ? 'Non-Plated Through-Hole (NPTH) Drill File'
      : 'Combined PTH + NPTH Drill File';
  const lines: string[] = [
    `; MaroLab PCB-CAD — ${label}`,
    `; Board: ${chart.boardTitle} (${chart.widthMm}mm x ${chart.heightMm}mm)`,
    `; Generated: ${new Date().toISOString()}`,
    'M48',
    'METRIC,TZ',
  ];

  // Re-number sequentially per file for strict Excellon compatibility
  tools.forEach((t, idx) => {
    const code = `T${String(idx + 1).padStart(2, '0')}`;
    lines.push(`${code}C${t.diameterMm.toFixed(3)}`);
  });
  lines.push('%');
  lines.push('G90'); // Absolute coordinates
  lines.push('G05'); // Drill mode

  tools.forEach((t, idx) => {
    const code = `T${String(idx + 1).padStart(2, '0')}`;
    lines.push(code);
    const matches = chart.holes.filter((h) => h.toolId === t.toolId);
    for (const h of matches) {
      // Bottom-left origin matches RS-274X Gerber files
      const gy = roundMm(chart.heightMm - h.yMm, 3);
      lines.push(`X${h.xMm.toFixed(3)}Y${gy.toFixed(3)}`);
    }
  });

  lines.push('T0');
  lines.push('M30');
  return lines.join('\n');
}

/** Return inline SVG path primitives for a distinct engineering drill symbol centered at (cx, cy) */
export function getDrillSymbolSvgMarkup(
  symbolIndex: number,
  cx: number,
  cy: number,
  r: number,
  color: string,
  strokeWidth = 0.24
): string {
  const s = Math.max(0.45, r);
  const idx = symbolIndex % 8;
  switch (idx) {
    case 0: // Circle + crosshair
      return `<circle cx="${cx}" cy="${cy}" r="${s}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/><line x1="${cx - s * 1.25}" y1="${cy}" x2="${cx + s * 1.25}" y2="${cy}" stroke="${color}" stroke-width="${strokeWidth}"/><line x1="${cx}" y1="${cy - s * 1.25}" x2="${cx}" y2="${cy + s * 1.25}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    case 1: // Square + center dot
      return `<rect x="${cx - s}" y="${cy - s}" width="${s * 2}" height="${s * 2}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/><circle cx="${cx}" cy="${cy}" r="${s * 0.22}" fill="${color}"/>`;
    case 2: // X cross
      return `<line x1="${cx - s}" y1="${cy - s}" x2="${cx + s}" y2="${cy + s}" stroke="${color}" stroke-width="${strokeWidth}"/><line x1="${cx + s}" y1="${cy - s}" x2="${cx - s}" y2="${cy + s}" stroke="${color}" stroke-width="${strokeWidth}"/><circle cx="${cx}" cy="${cy}" r="${s * 0.9}" fill="none" stroke="${color}" stroke-width="${strokeWidth * 0.7}"/>`;
    case 3: // Triangle up
      return `<polygon points="${cx},${cy - s * 1.15} ${cx + s * 1.05},${cy + s * 0.85} ${cx - s * 1.05},${cy + s * 0.85}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    case 4: // Diamond
      return `<polygon points="${cx},${cy - s * 1.15} ${cx + s * 1.15},${cy} ${cx},${cy + s * 1.15} ${cx - s * 1.15},${cy}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    case 5: // Circle + diagonal X
      return `<circle cx="${cx}" cy="${cy}" r="${s}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/><line x1="${cx - s * 0.75}" y1="${cy - s * 0.75}" x2="${cx + s * 0.75}" y2="${cy + s * 0.75}" stroke="${color}" stroke-width="${strokeWidth}"/><line x1="${cx + s * 0.75}" y1="${cy - s * 0.75}" x2="${cx - s * 0.75}" y2="${cy + s * 0.75}" stroke="${color}" stroke-width="${strokeWidth}"/>`;
    case 6: { // Hexagon
      const pts = Array.from({ length: 6 }, (_, k) => {
        const a = (Math.PI / 3) * k - Math.PI / 6;
        return `${(cx + Math.cos(a) * s * 1.08).toFixed(3)},${(cy + Math.sin(a) * s * 1.08).toFixed(3)}`;
      }).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/><circle cx="${cx}" cy="${cy}" r="${s * 0.25}" fill="${color}"/>`;
    }
    default: // Bowtie / hourglass
      return `<polygon points="${cx - s},${cy - s} ${cx + s},${cy - s} ${cx - s},${cy + s} ${cx + s},${cy + s}" fill="none" stroke="${color}" stroke-width="${strokeWidth}"/>`;
  }
}

const TOOL_COLORS = ['#0284C7', '#059669', '#D97706', '#DC2626', '#7C3AED', '#0D9488', '#DB2777', '#475569'];

export function getDrillToolColor(symbolIndex: number): string {
  return TOOL_COLORS[symbolIndex % TOOL_COLORS.length];
}

/**
 * Generate a complete, printable engineering Drill Drawing / Drill Chart SVG
 * with dimensioned board outline, per-hole drill symbols, title block, and legend table.
 */
export function generateDrillChartSvg(chart: DrillChartData): string {
  const margin = 16;
  const boardDrawX = margin + 10;
  const boardDrawY = margin + 14;
  const rowH = 6.2;
  const tableHeaderH = 7;
  const tableRows = Math.max(1, chart.tools.length);
  const tableH = tableHeaderH + tableRows * rowH + 6;
  const docW = Math.max(145, chart.widthMm + boardDrawX + margin + 8);
  const docH = boardDrawY + chart.heightMm + 22 + tableH + 14;
  const tableX = margin;
  const tableY = boardDrawY + chart.heightMm + 16;
  const tableW = docW - margin * 2;
  const toolMap = new Map(chart.tools.map((t) => [t.toolId, t]));

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${docW.toFixed(1)} ${docH.toFixed(1)}" width="${Math.round(docW * 6)}" height="${Math.round(docH * 6)}" style="background:#FFFFFF">`,
    `<rect x="0" y="0" width="${docW.toFixed(1)}" height="${docH.toFixed(1)}" fill="#FFFFFF"/>`,
    `<rect x="3" y="3" width="${(docW - 6).toFixed(1)}" height="${(docH - 6).toFixed(1)}" fill="none" stroke="#1E293B" stroke-width="0.6"/>`,
    // Header title strip
    `<text x="${margin}" y="12" font-family="monospace, sans-serif" font-size="4.4" font-weight="bold" fill="#0F172A">DRILL DRAWING &amp; TOOL CHART — ${escapeXml(chart.boardTitle)}</text>`,
    `<text x="${docW - margin}" y="12" text-anchor="end" font-family="monospace, sans-serif" font-size="2.8" fill="#475569">${chart.widthMm} × ${chart.heightMm} mm · ${chart.thicknessMm} mm FR4 · ${chart.copperOz}oz Cu · ${chart.finish.toUpperCase()} · Mask: ${chart.solderMask.toUpperCase()}</text>`,
    `<line x1="3" y1="15.5" x2="${(docW - 3).toFixed(1)}" y2="15.5" stroke="#CBD5E1" stroke-width="0.4"/>`,
  ];

  // Width dimension line (top of board)
  const dimY = boardDrawY - 5.2;
  parts.push(
    `<line x1="${boardDrawX}" y1="${dimY}" x2="${boardDrawX + chart.widthMm}" y2="${dimY}" stroke="#334155" stroke-width="0.32"/>`,
    `<line x1="${boardDrawX}" y1="${dimY - 1.5}" x2="${boardDrawX}" y2="${boardDrawY - 0.8}" stroke="#64748B" stroke-width="0.25"/>`,
    `<line x1="${boardDrawX + chart.widthMm}" y1="${dimY - 1.5}" x2="${boardDrawX + chart.widthMm}" y2="${boardDrawY - 0.8}" stroke="#64748B" stroke-width="0.25"/>`,
    `<rect x="${boardDrawX + chart.widthMm / 2 - 9}" y="${dimY - 2.3}" width="18" height="4.2" fill="#FFFFFF"/>`,
    `<text x="${boardDrawX + chart.widthMm / 2}" y="${dimY + 1.0}" text-anchor="middle" font-family="monospace, sans-serif" font-size="2.8" font-weight="bold" fill="#0F172A">${chart.widthMm.toFixed(1)} mm</text>`
  );

  // Height dimension line (left of board)
  const dimX = boardDrawX - 5.5;
  parts.push(
    `<line x1="${dimX}" y1="${boardDrawY}" x2="${dimX}" y2="${boardDrawY + chart.heightMm}" stroke="#334155" stroke-width="0.32"/>`,
    `<line x1="${dimX - 1.5}" y1="${boardDrawY}" x2="${boardDrawX - 0.8}" y2="${boardDrawY}" stroke="#64748B" stroke-width="0.25"/>`,
    `<line x1="${dimX - 1.5}" y1="${boardDrawY + chart.heightMm}" x2="${boardDrawX - 0.8}" y2="${boardDrawY + chart.heightMm}" stroke="#64748B" stroke-width="0.25"/>`,
    `<text x="${dimX - 1.4}" y="${boardDrawY + chart.heightMm / 2}" text-anchor="middle" transform="rotate(-90 ${dimX - 1.4} ${boardDrawY + chart.heightMm / 2})" font-family="monospace, sans-serif" font-size="2.8" font-weight="bold" fill="#0F172A">${chart.heightMm.toFixed(1)} mm</text>`
  );

  // Subtle 10mm reference grid inside board outline
  for (let gx = 10; gx < chart.widthMm; gx += 10) {
    parts.push(`<line x1="${boardDrawX + gx}" y1="${boardDrawY}" x2="${boardDrawX + gx}" y2="${boardDrawY + chart.heightMm}" stroke="#E2E8F0" stroke-width="0.18"/>`);
  }
  for (let gy = 10; gy < chart.heightMm; gy += 10) {
    parts.push(`<line x1="${boardDrawX}" y1="${boardDrawY + gy}" x2="${boardDrawX + chart.widthMm}" y2="${boardDrawY + gy}" stroke="#E2E8F0" stroke-width="0.18"/>`);
  }

  // Board outline
  parts.push(`<rect x="${boardDrawX}" y="${boardDrawY}" width="${chart.widthMm}" height="${chart.heightMm}" fill="none" stroke="#0F172A" stroke-width="0.55"/>`);

  // Datum (0,0) origin mark at bottom-left corner matching Gerber/Excellon origin
  const origX = boardDrawX;
  const origY = boardDrawY + chart.heightMm;
  parts.push(
    `<circle cx="${origX}" cy="${origY}" r="1.1" fill="#EF4444"/>`,
    `<text x="${origX + 1.8}" y="${origY + 3.4}" font-family="monospace, sans-serif" font-size="2.2" fill="#EF4444">ORIGIN (0,0) · BOTTOM-LEFT</text>`
  );

  // Plotted drill symbols
  for (const h of chart.holes) {
    const tool = toolMap.get(h.toolId);
    const col = tool ? getDrillToolColor(tool.symbolIndex) : '#0F172A';
    const symIdx = tool ? tool.symbolIndex : 0;
    const cx = boardDrawX + h.xMm;
    const cy = boardDrawY + h.yMm;
    const symR = Math.max(0.65, Math.min(2.1, h.diameterMm * 0.55));
    parts.push(getDrillSymbolSvgMarkup(symIdx, cx, cy, symR, col, 0.25));
  }

  // Legend / Tool Table
  const cols = [
    { label: 'TOOL', x: tableX + 2.5 },
    { label: 'SYM', x: tableX + 16 },
    { label: 'DIAM (mm)', x: tableX + 29 },
    { label: 'DIAM (mil)', x: tableX + 49 },
    { label: 'PLATING', x: tableX + 68 },
    { label: 'QTY', x: tableX + 86 },
    { label: 'TOL', x: tableX + 99 },
    { label: 'USAGE', x: tableX + 114 },
  ];

  parts.push(`<rect x="${tableX}" y="${tableY}" width="${tableW.toFixed(1)}" height="${(tableHeaderH + tableRows * rowH).toFixed(1)}" fill="#F8FAFC" stroke="#0F172A" stroke-width="0.45"/>`);
  parts.push(`<rect x="${tableX}" y="${tableY}" width="${tableW.toFixed(1)}" height="${tableHeaderH}" fill="#0F172A"/>`);
  for (const c of cols) {
    parts.push(`<text x="${c.x}" y="${tableY + 4.7}" font-family="monospace, sans-serif" font-size="2.4" font-weight="bold" fill="#FFFFFF">${c.label}</text>`);
  }

  if (chart.tools.length === 0) {
    parts.push(`<text x="${tableX + tableW / 2}" y="${tableY + tableHeaderH + 4.3}" text-anchor="middle" font-family="monospace, sans-serif" font-size="2.5" fill="#64748B">No drilled holes on board</text>`);
  } else {
    chart.tools.forEach((t, idx) => {
      const ry = tableY + tableHeaderH + idx * rowH;
      if (idx % 2 === 1) {
        parts.push(`<rect x="${tableX + 0.2}" y="${ry}" width="${(tableW - 0.4).toFixed(1)}" height="${rowH}" fill="#F1F5F9"/>`);
      }
      parts.push(`<line x1="${tableX}" y1="${ry + rowH}" x2="${tableX + tableW}" y2="${ry + rowH}" stroke="#CBD5E1" stroke-width="0.22"/>`);
      const col = getDrillToolColor(t.symbolIndex);
      parts.push(`<text x="${cols[0].x}" y="${ry + 4.1}" font-family="monospace, sans-serif" font-size="2.6" font-weight="bold" fill="#0F172A">${t.toolId}</text>`);
      parts.push(getDrillSymbolSvgMarkup(t.symbolIndex, cols[1].x + 2.8, ry + rowH / 2, 1.5, col, 0.3));
      parts.push(`<text x="${cols[2].x}" y="${ry + 4.1}" font-family="monospace, sans-serif" font-size="2.5" fill="#0F172A">${t.diameterMm.toFixed(2)}</text>`);
      parts.push(`<text x="${cols[3].x}" y="${ry + 4.1}" font-family="monospace, sans-serif" font-size="2.5" fill="#334155">${t.diameterMil.toFixed(1)}</text>`);
      parts.push(`<text x="${cols[4].x}" y="${ry + 4.1}" font-family="monospace, sans-serif" font-size="2.4" font-weight="bold" fill="${t.plating === 'PTH' ? '#047857' : '#B45309'}">${t.plating}</text>`);
      parts.push(`<text x="${cols[5].x}" y="${ry + 4.1}" font-family="monospace, sans-serif" font-size="2.5" font-weight="bold" fill="#0F172A">${t.count}</text>`);
      parts.push(`<text x="${cols[6].x}" y="${ry + 4.1}" font-family="monospace, sans-serif" font-size="2.3" fill="#475569">±${t.toleranceMm.toFixed(2)}</text>`);
      parts.push(`<text x="${cols[7].x}" y="${ry + 4.1}" font-family="monospace, sans-serif" font-size="2.3" fill="#334155">${escapeXml(t.purpose)}</text>`);
    });
  }

  // Footer totals & manufacturing note
  const footY = tableY + tableHeaderH + tableRows * rowH + 5.6;
  parts.push(
    `<text x="${tableX}" y="${footY}" font-family="monospace, sans-serif" font-size="2.6" font-weight="bold" fill="#0F172A">TOTAL HOLES: ${chart.totalHoles}  (PTH: ${chart.totalPth} · NPTH: ${chart.totalNpth})</text>`,
    `<text x="${tableX + tableW}" y="${footY}" text-anchor="end" font-family="monospace, sans-serif" font-size="2.4" fill="#64748B">UNITS: MM · ORIGIN: BOTTOM-LEFT · ALL DIMENSIONS FINISHED HOLE SIZE · ${new Date().toISOString().slice(0, 10)}</text>`,
    '</svg>'
  );
  return parts.join('\n');
}

/** Generate CSV Drill Chart (tool summary + exact bottom-left origin X/Y coordinates) */
export function generateDrillChartCsv(chart: DrillChartData): string {
  const lines: string[] = [
    `# MaroLab PCB Drill Chart — ${chart.boardTitle}`,
    `# Board: ${chart.widthMm}mm x ${chart.heightMm}mm | Thickness: ${chart.thicknessMm}mm | Total Holes: ${chart.totalHoles} (PTH: ${chart.totalPth}, NPTH: ${chart.totalNpth})`,
    '',
    'TOOL SUMMARY',
    ['Tool', 'Diameter (mm)', 'Diameter (mil)', 'Plating', 'Count', 'Tolerance (mm)', 'Usage'].map(csvCell).join(','),
  ];
  for (const t of chart.tools) {
    lines.push(
      [t.toolId, t.diameterMm.toFixed(2), t.diameterMil.toFixed(1), t.plating, t.count, `±${t.toleranceMm.toFixed(2)}`, t.purpose]
        .map(csvCell)
        .join(',')
    );
  }
  lines.push('');
  lines.push('HOLE COORDINATES (Origin: Bottom-Left)');
  lines.push(['#', 'Tool', 'Diameter (mm)', 'Plating', 'X (mm)', 'Y (mm)', 'Kind', 'Label'].map(csvCell).join(','));
  for (const h of chart.holes) {
    const gy = roundMm(chart.heightMm - h.yMm, 3);
    lines.push(
      [h.index, h.toolId, h.diameterMm.toFixed(2), h.plating, h.xMm.toFixed(3), gy.toFixed(3), h.kind, h.label]
        .map(csvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

/** Generate Pick-and-Place Centroid / CPL CSV */
export function generatePickAndPlaceCsv(project: CircuitProject, pcb: PcbDesign): string {
  const compMap = new Map(project.components.map((c) => [c.id, c]));
  const lines = [['Designator', 'Val', 'Package', 'Mid X (mm)', 'Mid Y (mm)', 'Rotation', 'Layer'].join(',')];
  for (const fp of pcb.footprints) {
    const comp = compMap.get(fp.componentId);
    const cat = comp ? COMPONENT_CATALOG[comp.type] : undefined;
    const val = cat?.shortName ?? comp?.type ?? 'PART';
    const spec = comp ? getPcbFootprintSpec(comp) : undefined;
    const pkg = spec ? `${spec.widthMm.toFixed(1)}x${spec.heightMm.toFixed(1)}mm` : 'THT';
    const gy = roundMm(pcb.heightMm - fp.yMm, 3);
    lines.push(
      [
        fp.refDes,
        val,
        pkg,
        fp.xMm.toFixed(3),
        gy.toFixed(3),
        fp.rotationDeg,
        fp.side === 'bottom' ? 'bottom' : 'top',
      ]
        .map(csvCell)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function generateFabReadme(
  chart: DrillChartData,
  fileNames: string[],
  drcIssues?: PcbDrcIssue[]
): string {
  const errCount = drcIssues?.filter((i) => i.severity === 'error').length ?? 0;
  const warnCount = drcIssues?.filter((i) => i.severity === 'warning').length ?? 0;
  const lines = [
    '============================================================',
    '  MAROLAB PCB-CAD — FABRICATION PACKAGE README',
    '============================================================',
    `Board Name     : ${chart.boardTitle}`,
    `Dimensions     : ${chart.widthMm} mm x ${chart.heightMm} mm`,
    `Layers         : 2 (Top Copper F.Cu + Bottom Copper B.Cu)`,
    `Thickness      : ${chart.thicknessMm} mm (FR4)`,
    `Copper Weight  : ${chart.copperOz} oz`,
    `Solder Mask    : ${chart.solderMask.toUpperCase()}`,
    `Surface Finish : ${chart.finish.toUpperCase()}`,
    `Gerber Format  : RS-274X (4.4 metric mm, bottom-left origin)`,
    `Drill Format   : Excellon 2 (METRIC, TZ, bottom-left origin)`,
    `Generated      : ${new Date().toISOString()}`,
    `DRC Status     : ${drcIssues ? `${errCount} errors, ${warnCount} warnings` : 'Not provided'}`,
    '',
    'INCLUDED FILES:',
    ...fileNames.map((n) => `  - ${n}`),
    '',
    'DRILL TOOL SUMMARY:',
    ...chart.tools.map(
      (t) =>
        `  ${t.toolId}  ${t.diameterMm.toFixed(2)} mm (${t.diameterMil.toFixed(1)} mil)  ${t.plating.padEnd(4)}  Qty: ${String(t.count).padStart(3)}  ±${t.toleranceMm.toFixed(2)} mm  ${t.purpose}`
    ),
    `  TOTAL: ${chart.totalHoles} holes (${chart.totalPth} PTH, ${chart.totalNpth} NPTH)`,
    '',
    'Notes for manufacturer:',
    '  1. All Gerber coordinates use absolute metric RS-274X with bottom-left (0,0) origin.',
    '  2. Drill sizes are finished hole sizes (FHS) after plating.',
    '  3. Confirm board outline on Edge_Cuts (.gm1).',
  ];
  return lines.join('\n');
}

function pdfEscape(str: string): string {
  return str.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function drawPdfDrillSymbol(
  ops: string[],
  symbolIndex: number,
  cx: number,
  cy: number,
  r: number,
  rgb: [number, number, number]
) {
  const s = Math.max(1.8, r);
  ops.push(`${rgb[0].toFixed(2)} ${rgb[1].toFixed(2)} ${rgb[2].toFixed(2)} RG 0.55 w`);
  const idx = symbolIndex % 8;
  const k = 0.55228475 * s;
  const drawCircle = (rad: number) => {
    const c = 0.55228475 * rad;
    ops.push(`${(cx + rad).toFixed(2)} ${cy.toFixed(2)} m`);
    ops.push(`${(cx + rad).toFixed(2)} ${(cy + c).toFixed(2)} ${(cx + c).toFixed(2)} ${(cy + rad).toFixed(2)} ${cx.toFixed(2)} ${(cy + rad).toFixed(2)} c`);
    ops.push(`${(cx - c).toFixed(2)} ${(cy + rad).toFixed(2)} ${(cx - rad).toFixed(2)} ${(cy + c).toFixed(2)} ${(cx - rad).toFixed(2)} ${cy.toFixed(2)} c`);
    ops.push(`${(cx - rad).toFixed(2)} ${(cy - c).toFixed(2)} ${(cx - c).toFixed(2)} ${(cy - rad).toFixed(2)} ${cx.toFixed(2)} ${(cy - rad).toFixed(2)} c`);
    ops.push(`${(cx + c).toFixed(2)} ${(cy - rad).toFixed(2)} ${(cx + rad).toFixed(2)} ${(cy - c).toFixed(2)} ${(cx + rad).toFixed(2)} ${cy.toFixed(2)} c S`);
  };
  switch (idx) {
    case 0: // Circle + crosshair
      drawCircle(s);
      ops.push(`${(cx - s * 1.25).toFixed(2)} ${cy.toFixed(2)} m ${(cx + s * 1.25).toFixed(2)} ${cy.toFixed(2)} l S`);
      ops.push(`${cx.toFixed(2)} ${(cy - s * 1.25).toFixed(2)} m ${cx.toFixed(2)} ${(cy + s * 1.25).toFixed(2)} l S`);
      break;
    case 1: // Square
      ops.push(`${(cx - s).toFixed(2)} ${(cy - s).toFixed(2)} ${(s * 2).toFixed(2)} ${(s * 2).toFixed(2)} re S`);
      break;
    case 2: // Circle + X
      drawCircle(s * 0.92);
      ops.push(`${(cx - s * 0.9).toFixed(2)} ${(cy - s * 0.9).toFixed(2)} m ${(cx + s * 0.9).toFixed(2)} ${(cy + s * 0.9).toFixed(2)} l S`);
      ops.push(`${(cx + s * 0.9).toFixed(2)} ${(cy - s * 0.9).toFixed(2)} m ${(cx - s * 0.9).toFixed(2)} ${(cy + s * 0.9).toFixed(2)} l S`);
      break;
    case 3: // Triangle
      ops.push(`${cx.toFixed(2)} ${(cy + s * 1.1).toFixed(2)} m ${(cx + s * 1.05).toFixed(2)} ${(cy - s * 0.85).toFixed(2)} l ${(cx - s * 1.05).toFixed(2)} ${(cy - s * 0.85).toFixed(2)} l h S`);
      break;
    case 4: // Diamond
      ops.push(`${cx.toFixed(2)} ${(cy + s * 1.1).toFixed(2)} m ${(cx + s * 1.1).toFixed(2)} ${cy.toFixed(2)} l ${cx.toFixed(2)} ${(cy - s * 1.1).toFixed(2)} l ${(cx - s * 1.1).toFixed(2)} ${cy.toFixed(2)} l h S`);
      break;
    default: // Circle + diagonal cross fallback
      void k;
      drawCircle(s);
      ops.push(`${(cx - s * 0.72).toFixed(2)} ${(cy - s * 0.72).toFixed(2)} m ${(cx + s * 0.72).toFixed(2)} ${(cy + s * 0.72).toFixed(2)} l S`);
      ops.push(`${(cx + s * 0.72).toFixed(2)} ${(cy - s * 0.72).toFixed(2)} m ${(cx - s * 0.72).toFixed(2)} ${(cy + s * 0.72).toFixed(2)} l S`);
      break;
  }
}

const PDF_TOOL_RGB: Array<[number, number, number]> = [
  [0.01, 0.52, 0.78],
  [0.02, 0.59, 0.41],
  [0.85, 0.47, 0.02],
  [0.86, 0.15, 0.15],
  [0.49, 0.23, 0.93],
  [0.05, 0.58, 0.53],
  [0.86, 0.15, 0.47],
  [0.28, 0.33, 0.41],
];

/**
 * Generate a direct, printable vector PDF Drill Drawing & Tool Schedule Chart (A4 landscape/portrait).
 * Pure client-side PDF-1.4 with zero external dependencies.
 */
export function generateDrillChartPdf(chart: DrillChartData): Uint8Array {
  const PT_PER_MM = 72 / 25.4;
  const pageW = 595.28; // A4 portrait width (pt)
  const pageH = 841.89; // A4 portrait height (pt)
  const margin = 38;
  const contentW = pageW - margin * 2;
  const tableRowH = 16;
  const tableHeaderH = 18;
  const tableH = tableHeaderH + Math.max(1, chart.tools.length) * tableRowH + 22;

  // Compute best drawing scale (prefer true 1:1 unless board exceeds available A4 drawing box)
  const maxDrawW = contentW - 44;
  const maxDrawH = pageH - margin * 2 - 86 - tableH - 42;
  const fitScale = Math.min(1.0, maxDrawW / Math.max(10, chart.widthMm * PT_PER_MM), maxDrawH / Math.max(10, chart.heightMm * PT_PER_MM));
  const ptPerMmScaled = PT_PER_MM * fitScale;
  const scaleLabel = fitScale >= 0.999 ? '1:1 TRUE SCALE' : `1:${(1 / fitScale).toFixed(2)} FIT SCALE`;

  const drawW = chart.widthMm * ptPerMmScaled;
  const drawH = chart.heightMm * ptPerMmScaled;
  const boardX = margin + (contentW - drawW) / 2 + 8;
  const boardY = pageH - margin - 78 - drawH;

  const ops: string[] = [];
  // Outer engineering border
  ops.push(`0.7 w 0.12 0.16 0.23 RG 18 18 ${(pageW - 36).toFixed(2)} ${(pageH - 36).toFixed(2)} re S`);

  // Title Block
  ops.push(`BT /F1 13 Tf ${margin} ${(pageH - margin - 14).toFixed(2)} Td (${pdfEscape(`DRILL DRAWING & TOOL CHART - ${chart.boardTitle}`)}) Tj ET`);
  ops.push(
    `BT /F1 8.5 Tf 0.3 0.36 0.44 rg ${margin} ${(pageH - margin - 29).toFixed(2)} Td (${pdfEscape(
      `Board: ${chart.widthMm.toFixed(1)} x ${chart.heightMm.toFixed(1)} mm  |  ${chart.thicknessMm} mm FR4  |  ${chart.copperOz}oz Cu  |  ${chart.finish.toUpperCase()}  |  Mask: ${chart.solderMask.toUpperCase()}  |  ${scaleLabel}`
    )}) Tj ET`
  );
  ops.push(`0.5 w 0.78 0.82 0.88 RG ${margin} ${(pageH - margin - 38).toFixed(2)} m ${(pageW - margin).toFixed(2)} ${(pageH - margin - 38).toFixed(2)} l S`);

  // Light 10mm reference grid
  ops.push('0.3 w 0.88 0.91 0.94 RG');
  for (let gx = 10; gx < chart.widthMm; gx += 10) {
    const px = boardX + gx * ptPerMmScaled;
    ops.push(`${px.toFixed(2)} ${boardY.toFixed(2)} m ${px.toFixed(2)} ${(boardY + drawH).toFixed(2)} l S`);
  }
  for (let gy = 10; gy < chart.heightMm; gy += 10) {
    const py = boardY + gy * ptPerMmScaled;
    ops.push(`${boardX.toFixed(2)} ${py.toFixed(2)} m ${(boardX + drawW).toFixed(2)} ${py.toFixed(2)} l S`);
  }

  // Board outline
  ops.push(`1.1 w 0.06 0.09 0.16 RG ${boardX.toFixed(2)} ${boardY.toFixed(2)} ${drawW.toFixed(2)} ${drawH.toFixed(2)} re S`);

  // Width dimension line
  const dimTopY = boardY + drawH + 14;
  ops.push(`0.5 w 0.2 0.25 0.33 RG ${boardX.toFixed(2)} ${dimTopY.toFixed(2)} m ${(boardX + drawW).toFixed(2)} ${dimTopY.toFixed(2)} l S`);
  ops.push(`${boardX.toFixed(2)} ${(boardY + drawH + 2).toFixed(2)} m ${boardX.toFixed(2)} ${(dimTopY + 4).toFixed(2)} l S`);
  ops.push(`${(boardX + drawW).toFixed(2)} ${(boardY + drawH + 2).toFixed(2)} m ${(boardX + drawW).toFixed(2)} ${(dimTopY + 4).toFixed(2)} l S`);
  ops.push(`BT /F1 8 Tf 0.06 0.09 0.16 rg ${(boardX + drawW / 2 - 18).toFixed(2)} ${(dimTopY + 4).toFixed(2)} Td (${chart.widthMm.toFixed(1)} mm) Tj ET`);

  // Height dimension line
  const dimLeftX = boardX - 16;
  ops.push(`0.5 w 0.2 0.25 0.33 RG ${dimLeftX.toFixed(2)} ${boardY.toFixed(2)} m ${dimLeftX.toFixed(2)} ${(boardY + drawH).toFixed(2)} l S`);
  ops.push(`${(dimLeftX - 4).toFixed(2)} ${boardY.toFixed(2)} m ${(boardX - 2).toFixed(2)} ${boardY.toFixed(2)} l S`);
  ops.push(`${(dimLeftX - 4).toFixed(2)} ${(boardY + drawH).toFixed(2)} m ${(boardX - 2).toFixed(2)} ${(boardY + drawH).toFixed(2)} l S`);
  ops.push(`BT /F1 8 Tf 0.06 0.09 0.16 rg ${(dimLeftX - 30).toFixed(2)} ${(boardY + drawH / 2).toFixed(2)} Td (${chart.heightMm.toFixed(1)}mm) Tj ET`);

  // Datum (0,0) marker at bottom-left
  ops.push(`0.94 0.27 0.27 rg ${(boardX - 2.4).toFixed(2)} ${(boardY - 2.4).toFixed(2)} 4.8 4.8 re f`);
  ops.push(`BT /F1 6.8 Tf 0.86 0.15 0.15 rg ${(boardX + 4).toFixed(2)} ${(boardY - 11).toFixed(2)} Td (ORIGIN (0,0) BOTTOM-LEFT) Tj ET`);

  // Plot every drill symbol
  const toolMap = new Map(chart.tools.map((t) => [t.toolId, t]));
  for (const h of chart.holes) {
    const tool = toolMap.get(h.toolId);
    const symIdx = tool ? tool.symbolIndex : 0;
    const rgb = PDF_TOOL_RGB[symIdx % PDF_TOOL_RGB.length];
    const px = boardX + h.xMm * ptPerMmScaled;
    const py = boardY + (chart.heightMm - h.yMm) * ptPerMmScaled;
    const radPt = Math.max(2.1, Math.min(5.5, (h.diameterMm / 2) * ptPerMmScaled * 1.15));
    drawPdfDrillSymbol(ops, symIdx, px, py, radPt, rgb);
  }

  // Drill Schedule Table
  const tableTopY = Math.min(boardY - 30, margin + tableH);
  const cols = [
    { label: 'TOOL', dx: 8 },
    { label: 'SYM', dx: 52 },
    { label: 'DIAM (mm)', dx: 88 },
    { label: 'DIAM (mil)', dx: 152 },
    { label: 'PLATING', dx: 214 },
    { label: 'QTY', dx: 274 },
    { label: 'TOLERANCE', dx: 314 },
    { label: 'USAGE', dx: 382 },
  ];

  // Header row
  ops.push(`0.06 0.09 0.16 rg ${margin} ${(tableTopY - tableHeaderH).toFixed(2)} ${contentW.toFixed(2)} ${tableHeaderH} re f`);
  for (const c of cols) {
    ops.push(`BT /F1 7.2 Tf 1 1 1 rg ${(margin + c.dx).toFixed(2)} ${(tableTopY - 12).toFixed(2)} Td (${c.label}) Tj ET`);
  }

  if (chart.tools.length === 0) {
    ops.push(`BT /F1 8 Tf 0.4 0.45 0.52 rg ${(margin + 180).toFixed(2)} ${(tableTopY - tableHeaderH - 11).toFixed(2)} Td (No drilled holes on board) Tj ET`);
  } else {
    chart.tools.forEach((t, idx) => {
      const rowTop = tableTopY - tableHeaderH - idx * tableRowH;
      const rowBot = rowTop - tableRowH;
      if (idx % 2 === 1) {
        ops.push(`0.95 0.96 0.98 rg ${margin} ${rowBot.toFixed(2)} ${contentW.toFixed(2)} ${tableRowH} re f`);
      }
      ops.push(`0.4 w 0.8 0.84 0.88 RG ${margin} ${rowBot.toFixed(2)} m ${(margin + contentW).toFixed(2)} ${rowBot.toFixed(2)} l S`);
      const rgb = PDF_TOOL_RGB[t.symbolIndex % PDF_TOOL_RGB.length];
      ops.push(`BT /F1 7.8 Tf 0.06 0.09 0.16 rg ${(margin + cols[0].dx).toFixed(2)} ${(rowBot + 5.2).toFixed(2)} Td (${t.toolId}) Tj ET`);
      drawPdfDrillSymbol(ops, t.symbolIndex, margin + cols[1].dx + 10, rowBot + tableRowH / 2, 4.1, rgb);
      ops.push(`BT /F1 7.6 Tf 0.06 0.09 0.16 rg ${(margin + cols[2].dx).toFixed(2)} ${(rowBot + 5.2).toFixed(2)} Td (${t.diameterMm.toFixed(2)}) Tj ET`);
      ops.push(`BT /F1 7.6 Tf 0.2 0.25 0.33 rg ${(margin + cols[3].dx).toFixed(2)} ${(rowBot + 5.2).toFixed(2)} Td (${t.diameterMil.toFixed(1)}) Tj ET`);
      const pRgb = t.plating === 'PTH' ? '0.02 0.47 0.34' : '0.71 0.33 0.04';
      ops.push(`BT /F1 7.5 Tf ${pRgb} rg ${(margin + cols[4].dx).toFixed(2)} ${(rowBot + 5.2).toFixed(2)} Td (${t.plating}) Tj ET`);
      ops.push(`BT /F1 7.6 Tf 0.06 0.09 0.16 rg ${(margin + cols[5].dx).toFixed(2)} ${(rowBot + 5.2).toFixed(2)} Td (${t.count}) Tj ET`);
      ops.push(`BT /F1 7.2 Tf 0.3 0.36 0.44 rg ${(margin + cols[6].dx).toFixed(2)} ${(rowBot + 5.2).toFixed(2)} Td (+/- ${t.toleranceMm.toFixed(2)} mm) Tj ET`);
      ops.push(`BT /F1 7.2 Tf 0.2 0.25 0.33 rg ${(margin + cols[7].dx).toFixed(2)} ${(rowBot + 5.2).toFixed(2)} Td (${pdfEscape(t.purpose.slice(0, 26))}) Tj ET`);
    });
  }

  // Table border & summary line
  const tblBot = tableTopY - tableHeaderH - Math.max(1, chart.tools.length) * tableRowH;
  ops.push(`0.6 w 0.06 0.09 0.16 RG ${margin} ${tblBot.toFixed(2)} ${contentW.toFixed(2)} ${(tableTopY - tblBot).toFixed(2)} re S`);
  ops.push(
    `BT /F1 8 Tf 0.06 0.09 0.16 rg ${margin} ${(tblBot - 14).toFixed(2)} Td (${pdfEscape(
      `TOTAL HOLES: ${chart.totalHoles} (PTH: ${chart.totalPth} / NPTH: ${chart.totalNpth})   |   ALL SIZES FINISHED HOLE DIAMETER   |   ${new Date().toISOString().slice(0, 10)}`
    )}) Tj ET`
  );

  // Assemble PDF-1.4 document
  const stream = ops.join('\n');
  const objects = [
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
    `4 0 obj << /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

export function generateManufacturingFiles(
  project: CircuitProject,
  options?: GerberExportOptions
): {
  files: GeneratedManufacturingFile[];
  chart: DrillChartData;
  baseName: string;
} {
  const pcb: PcbDesign = project.pcb ?? syncPcbWithCircuit(undefined, project);
  const baseName = slugifyPcbName(pcb.boardTitle || project.name || 'board');
  const sel: Record<GerberLayerKey, boolean> = {
    ...DEFAULT_LAYER_SELECTION,
    ...(options?.layers ?? {}),
  };
  const chart = computeDrillChartData(project, pcb, options);
  const files: GeneratedManufacturingFile[] = [];
  const push = (
    key: GeneratedManufacturingFile['key'],
    filename: string,
    label: string,
    description: string,
    mime: string,
    content: string | Uint8Array
  ) => {
    const byteLen = typeof content === 'string' ? new TextEncoder().encode(content).length : content.byteLength;
    files.push({
      key,
      filename,
      label,
      description,
      mime,
      content,
      bytes: byteLen,
    });
  };

  if (sel.F_Cu) {
    push('F_Cu', `${baseName}-F_Cu.gtl`, 'Top Copper (.gtl)', 'Pads, vias & F.Cu traces', 'text/plain', generateManufacturingGerber(project, pcb, 'F.Cu', options));
  }
  if (sel.B_Cu) {
    push('B_Cu', `${baseName}-B_Cu.gbl`, 'Bottom Copper (.gbl)', 'Pads, vias, B.Cu traces & thermal-relief pour', 'text/plain', generateManufacturingGerber(project, pcb, 'B.Cu', options));
  }
  if (sel.F_Mask) {
    push('F_Mask', `${baseName}-F_Mask.gts`, 'Top Solder Mask (.gts)', 'Expanded mask openings over pads', 'text/plain', generateManufacturingGerber(project, pcb, 'F.Mask', options));
  }
  if (sel.B_Mask) {
    push('B_Mask', `${baseName}-B_Mask.gbs`, 'Bottom Solder Mask (.gbs)', 'Expanded mask openings over pads', 'text/plain', generateManufacturingGerber(project, pcb, 'B.Mask', options));
  }
  if (sel.F_Silk) {
    push('F_Silk', `${baseName}-F_Silkscreen.gto`, 'Top Silkscreen (.gto)', 'Outlines, Pin-1 dots & ref labels', 'text/plain', generateManufacturingGerber(project, pcb, 'F.Silk', options));
  }
  if (sel.F_Paste) {
    push('F_Paste', `${baseName}-F_Paste.gtp`, 'Top Paste Stencil (.gtp)', 'SMD solder paste apertures', 'text/plain', generateManufacturingGerber(project, pcb, 'F.Paste', options));
  }
  if (sel.B_Paste) {
    push('B_Paste', `${baseName}-B_Paste.gbp`, 'Bottom Paste Stencil (.gbp)', 'Bottom SMD paste apertures', 'text/plain', generateManufacturingGerber(project, pcb, 'B.Paste', options));
  }
  if (sel.Edge_Cuts) {
    push('Edge_Cuts', `${baseName}-Edge_Cuts.gm1`, 'Board Outline (.gm1)', 'Routing profile / Edge cuts', 'text/plain', generateManufacturingGerber(project, pcb, 'Edge.Cuts', options));
  }

  if (options?.combineDrills) {
    if (sel.PTH_Drill || sel.NPTH_Drill) {
      push('Combined_Drill', `${baseName}-ALL.drl`, 'Combined Drill (.drl)', 'All PTH + NPTH Excellon holes', 'text/plain', generateExcellonDrillFile(chart, 'ALL'));
    }
  } else {
    if (sel.PTH_Drill) {
      push('PTH_Drill', `${baseName}-PTH.drl`, 'PTH Drill (.drl)', 'Plated component pads & vias', 'text/plain', generateExcellonDrillFile(chart, 'PTH'));
    }
    if (sel.NPTH_Drill && chart.totalNpth > 0) {
      push('NPTH_Drill', `${baseName}-NPTH.drl`, 'NPTH Drill (.drl)', 'Non-plated mounting holes', 'text/plain', generateExcellonDrillFile(chart, 'NPTH'));
    }
  }

  if (sel.Drill_Chart_SVG) {
    push('Drill_Chart_SVG', `${baseName}-drill-chart.svg`, 'Drill Drawing (.svg)', 'Printable dimensioned drill map & table', 'image/svg+xml', generateDrillChartSvg(chart));
  }
  if (sel.Drill_Chart_PDF) {
    push('Drill_Chart_PDF', `${baseName}-drill-chart.pdf`, 'Drill Chart (.pdf)', 'Vector PDF drill drawing & tool table', 'application/pdf', generateDrillChartPdf(chart));
  }
  if (sel.Drill_Chart_CSV) {
    push('Drill_Chart_CSV', `${baseName}-drill-chart.csv`, 'Drill Schedule (.csv)', 'Tool summary & X/Y hole coordinates', 'text/csv;charset=utf-8', generateDrillChartCsv(chart));
  }
  if (sel.CPL_CSV) {
    push('CPL_CSV', `${baseName}-CPL.csv`, 'Pick & Place (.csv)', 'Centroid X/Y & rotation list', 'text/csv;charset=utf-8', generatePickAndPlaceCsv(project, pcb));
  }
  if (sel.Fab_Readme) {
    const names = [...files.map((f) => f.filename), `${baseName}-FAB_README.txt`];
    push('Fab_Readme', `${baseName}-FAB_README.txt`, 'Fab Notes (.txt)', 'Stackup, finish, tools & DRC summary', 'text/plain', generateFabReadme(chart, names, options?.drcIssues));
  }

  return { files, chart, baseName };
}
