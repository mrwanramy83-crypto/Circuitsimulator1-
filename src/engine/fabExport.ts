import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { COMPONENT_CATALOG } from '../data/components';
import { BreadboardComponent, CircuitProject, PcbDesign } from '../types/circuit';
import { getPcbFootprintSpec, syncPcbWithCircuit } from './pcb';

// ---- CRC32 + Uncompressed Store ZIP Builder (Gerber + Excellon Production Archive) ----
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

export function createZipArchive(files: Array<{ name: string; content: string | Uint8Array }>): Uint8Array {
  const enc = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = enc.encode(file.name);
    const data = typeof file.content === 'string' ? enc.encode(file.content) : file.content;
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0, true);
    lv.setUint16(8, 0, true); // store
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const p of localParts) { out.set(p, pos); pos += p.length; }
  for (const p of centralParts) { out.set(p, pos); pos += p.length; }
  out.set(eocd, pos);
  return out;
}

const fmtGerber = (mm: number) => Math.round(mm * 10000);

export function buildGerberZipBytes(project: CircuitProject): { bytes: Uint8Array; fileList: string[] } {
  const pcb: PcbDesign = project.pcb ?? syncPcbWithCircuit(undefined, project);
  const compMap = new Map(project.components.map((c) => [c.id, c]));

  const buildCopperLayer = (layer: 'F.Cu' | 'B.Cu') => {
    const lines = [
      `G04 ProtoLab Studio RS-274X ${layer}*`,
      '%FSLAX44Y44*%',
      '%MOMM*%',
      '%ADD10C,0.400*%',
      '%ADD11C,0.750*%',
      '%ADD12C,1.700*%',
      '%ADD13R,1.700X1.700*%',
    ];
    // Pads (through-hole on both layers)
    pcb.footprints.forEach((fp) => {
      const comp = compMap.get(fp.componentId);
      if (!comp) return;
      const spec = getPcbFootprintSpec(comp);
      const rad = (fp.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      spec.pads.forEach((p) => {
        const px = fp.xMm + p.dxMm * cos - p.dyMm * sin;
        const py = fp.yMm + p.dxMm * sin + p.dyMm * cos;
        lines.push(p.shape === 'rect' ? 'D13*' : 'D12*');
        lines.push(`X${fmtGerber(px)}Y${fmtGerber(py)}D03*`);
      });
    });
    // Traces
    pcb.traces
      .filter((t) => t.layer === layer)
      .forEach((tr) => {
        lines.push(tr.widthMm >= 0.6 ? 'D11*' : 'D10*');
        tr.points.forEach((pt, idx) => {
          lines.push(`X${fmtGerber(pt.xMm)}Y${fmtGerber(pt.yMm)}${idx === 0 ? 'D02*' : 'D01*'}`);
        });
      });
    lines.push('M02*');
    return lines.join('\n');
  };

  const buildEdgeCuts = () => [
    'G04 Board Outline Edge.Cuts*',
    '%FSLAX44Y44*%',
    '%MOMM*%',
    '%ADD10C,0.150*%',
    'D10*',
    `X0Y0D02*`,
    `X${fmtGerber(pcb.widthMm)}Y0D01*`,
    `X${fmtGerber(pcb.widthMm)}Y${fmtGerber(pcb.heightMm)}D01*`,
    `X0Y${fmtGerber(pcb.heightMm)}D01*`,
    `X0Y0D01*`,
    'M02*',
  ].join('\n');

  const buildExcellon = () => {
    const lines = ['M48', 'METRIC,TZ', 'T1C0.900', 'T2C3.200', '%', 'T1'];
    pcb.footprints.forEach((fp) => {
      const comp = compMap.get(fp.componentId);
      if (!comp) return;
      const spec = getPcbFootprintSpec(comp);
      const rad = (fp.rotationDeg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      spec.pads.forEach((p) => {
        const px = fp.xMm + p.dxMm * cos - p.dyMm * sin;
        const py = fp.yMm + p.dxMm * sin + p.dyMm * cos;
        lines.push(`X${px.toFixed(3)}Y${py.toFixed(3)}`);
      });
    });
    lines.push('T2');
    pcb.mountHoles.forEach((mh) => lines.push(`X${mh.xMm.toFixed(3)}Y${mh.yMm.toFixed(3)}`));
    lines.push('M30');
    return lines.join('\n');
  };

  const base = (project.name || 'protolab').replace(/[^a-zA-Z0-9_-]/g, '_');
  const files = [
    { name: `${base}-F_Cu.gtl`, content: buildCopperLayer('F.Cu') },
    { name: `${base}-B_Cu.gbl`, content: buildCopperLayer('B.Cu') },
    { name: `${base}-F_Mask.gts`, content: buildCopperLayer('F.Cu') },
    { name: `${base}-B_Mask.gbs`, content: buildCopperLayer('B.Cu') },
    { name: `${base}-F_Silkscreen.gto`, content: `G04 Silkscreen ${base}*\n%FSLAX44Y44*%\n%MOMM*%\nM02*` },
    { name: `${base}-Edge_Cuts.gm1`, content: buildEdgeCuts() },
    { name: `${base}-PTH.drl`, content: buildExcellon() },
  ];

  return { bytes: createZipArchive(files), fileList: files.map((f) => f.name) };
}

/**
 * Generates an exact 1:1 True-Scale Printable Toner-Transfer Etch PDF (72 pt/in = 2.83464567 pt/mm)
 * with A4 canvas, mirrored bottom copper, high-contrast black pads/traces, white drill center dots,
 * and a 50mm × 50mm ruler calibration box.
 */
export function buildTonerTransferEtchPdf(project: CircuitProject, mirrorBottom = true): Uint8Array {
  const pcb: PcbDesign = project.pcb ?? syncPcbWithCircuit(undefined, project);
  const compMap = new Map(project.components.map((c) => [c.id, c]));
  const PT_PER_MM = 72 / 25.4; // 2.83464567
  const pageW = 595.28; // A4 pt
  const pageH = 841.89;
  const originXPt = 85;
  const originYPt = 220;

  const toPtX = (mm: number) =>
    mirrorBottom
      ? originXPt + (pcb.widthMm - mm) * PT_PER_MM
      : originXPt + mm * PT_PER_MM;
  const toPtY = (mm: number) => originYPt + (pcb.heightMm - mm) * PT_PER_MM;

  const ops: string[] = [];
  // Title
  ops.push('BT /F1 12 Tf 85 780 Td (ProtoLab Studio - 1:1 True-Scale Toner Transfer Etch Mask) Tj ET');
  ops.push(`BT /F1 9 Tf 85 764 Td (Board: ${pcb.widthMm.toFixed(1)}mm x ${pcb.heightMm.toFixed(1)}mm | ${mirrorBottom ? 'Mirrored Bottom Copper' : 'Direct Top Copper'}) Tj ET`);

  // 50mm x 50mm Calibration Box
  const calX = 85;
  const calY = 60;
  const calSize = 50 * PT_PER_MM;
  ops.push(`0.8 w 0 0 0 RG ${calX.toFixed(2)} ${calY.toFixed(2)} ${calSize.toFixed(2)} ${calSize.toFixed(2)} re S`);
  ops.push(`BT /F1 8 Tf ${calX} ${(calY - 12).toFixed(2)} Td (50.0mm x 50.0mm Printer Calibration Square - Verify 100% Scale) Tj ET`);

  // Board outline
  ops.push(`0.6 w 0 0 0 RG ${originXPt} ${originYPt} ${(pcb.widthMm * PT_PER_MM).toFixed(2)} ${(pcb.heightMm * PT_PER_MM).toFixed(2)} re S`);

  // Copper traces (1 J = round cap)
  ops.push('1 J 1 j 0 0 0 RG');
  for (const tr of pcb.traces) {
    if (tr.points.length < 2) continue;
    ops.push(`${(tr.widthMm * PT_PER_MM).toFixed(2)} w`);
    tr.points.forEach((pt, idx) => {
      ops.push(`${toPtX(pt.xMm).toFixed(2)} ${toPtY(pt.yMm).toFixed(2)} ${idx === 0 ? 'm' : 'l'}`);
    });
    ops.push('S');
  }

  // Copper pads + white drill centers
  for (const fp of pcb.footprints) {
    const comp = compMap.get(fp.componentId);
    if (!comp) continue;
    const spec = getPcbFootprintSpec(comp);
    const rad = (fp.rotationDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    for (const p of spec.pads) {
      const px = toPtX(fp.xMm + p.dxMm * cos - p.dyMm * sin);
      const py = toPtY(fp.yMm + p.dxMm * sin + p.dyMm * cos);
      const rPt = (Math.max(p.padW, p.padH) / 2) * PT_PER_MM;
      const drillPt = (p.drillMm / 2) * PT_PER_MM;
      ops.push(`0 0 0 rg ${(px - rPt).toFixed(2)} ${(py - rPt).toFixed(2)} ${(rPt * 2).toFixed(2)} ${(rPt * 2).toFixed(2)} re f`);
      ops.push(`1 1 1 rg ${(px - drillPt).toFixed(2)} ${(py - drillPt).toFixed(2)} ${(drillPt * 2).toFixed(2)} ${(drillPt * 2).toFixed(2)} re f`);
    }
  }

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

// ---- Three.js .GLB & .STL 3D Mesh Exporters ----
export async function exportSceneToGlb(object3D: THREE.Object3D): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      object3D,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(result);
        else resolve(new TextEncoder().encode(JSON.stringify(result)).buffer);
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

export function exportSceneToStl(object3D: THREE.Object3D): ArrayBuffer {
  const exporter = new STLExporter();
  const res = exporter.parse(object3D, { binary: true });
  return res instanceof DataView ? res.buffer : new TextEncoder().encode(res).buffer;
}

// ---- KiCad / Fritzing / SPICE Netlist Import & Export ----
export function exportSpiceNetlist(project: CircuitProject): string {
  const lines = [`* SPICE Netlist exported by ProtoLab Studio 3D`, `* Project: ${project.name}`, ''];
  project.components.forEach((c, idx) => {
    const n0 = c.pinHoles[0] ? c.pinHoles[0].replace(/[:+]/g, '_') : `N${idx}_1`;
    const n1 = c.pinHoles[1] ? c.pinHoles[1].replace(/[:+]/g, '_') : `N${idx}_2`;
    if (c.type === 'RESISTOR') lines.push(`R${idx + 1} ${n0} ${n1} ${c.props.resistance ?? 330}`);
    else if (c.type.startsWith('CAP_')) lines.push(`C${idx + 1} ${n0} ${n1} ${c.props.capacitanceF ?? 1e-7}`);
    else if (c.type === 'BATTERY_9V') lines.push(`V${idx + 1} ${n0} ${n1} DC 9.0`);
    else if (c.type === 'DC_POWER_SUPPLY') lines.push(`V${idx + 1} ${n0} ${n1} DC ${c.props.supplyVoltage ?? 5.0}`);
    else if (c.type === 'LED' || c.type.startsWith('DIODE_')) lines.push(`D${idx + 1} ${n0} ${n1} D1N4148`);
    else lines.push(`XU${idx + 1} ${c.pinHoles.map((h) => h.replace(/[:+]/g, '_')).join(' ')} ${c.type}`);
  });
  lines.push('.model D1N4148 D(Is=2.52n Rs=.568 N=1.752)');
  lines.push('.tran 1m 100m', '.end');
  return lines.join('\n');
}

export function exportKiCadPcbSexpr(project: CircuitProject): string {
  const pcb = project.pcb ?? syncPcbWithCircuit(undefined, project);
  const compMap = new Map(project.components.map((c) => [c.id, c]));
  const fps = pcb.footprints.map((fp) => {
    const c = compMap.get(fp.componentId);
    const ref = fp.refDes;
    const val = c ? COMPONENT_CATALOG[c.type].shortName : 'PART';
    return `  (footprint "ProtoLab:${val}" (layer "F.Cu") (at ${fp.xMm.toFixed(2)} ${fp.yMm.toFixed(2)} ${fp.rotationDeg}) (property "Reference" "${ref}"))`;
  });
  return `(kicad_pcb (version 20221018) (generator "ProtoLabStudio")\n  (general (thickness 1.6))\n${fps.join('\n')}\n)`;
}

export function importSpiceOrFritzingText(text: string): BreadboardComponent[] {
  const imported: BreadboardComponent[] = [];
  const lines = text.split(/\r?\n/);
  let row = 4;

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('*') || line.startsWith('.')) continue;
    const rMatch = /^R\w*\s+\S+\s+\S+\s+([0-9.]+[kKmM]?)/i.exec(line);
    if (rMatch) {
      let val = parseFloat(rMatch[1]);
      if (/k/i.test(rMatch[1])) val *= 1000;
      else if (/m/i.test(rMatch[1])) val *= 1e6;
      imported.push({
        id: `imp_r_${row}`,
        type: 'RESISTOR',
        anchorHole: `0:C${row}`,
        pinHoles: [`0:C${row}`, `0:C${row + 3}`],
        props: { resistance: val, label: `R${imported.length + 1}` },
      });
      row += 4;
    } else if (/^C\w*\s+/i.test(line)) {
      imported.push({
        id: `imp_c_${row}`,
        type: 'CAP_CERAMIC',
        anchorHole: `0:G${row}`,
        pinHoles: [`0:G${row}`, `0:G${row + 2}`],
        props: { capacitanceF: 100e-9, label: `C${imported.length + 1}` },
      });
      row += 3;
    } else if (/^D\w*\s+/i.test(line)) {
      imported.push({
        id: `imp_d_${row}`,
        type: 'LED',
        anchorHole: `0:H${row}`,
        pinHoles: [`0:H${row}`, `0:H${row + 1}`],
        props: { ledColor: 'green', label: `D${imported.length + 1}` },
      });
      row += 2;
    }
    if (row > 26) row = 4;
  }

  // Also parse Fritzing XML <instance title="..." moduleIdRef="...">
  const fritzMatches = text.matchAll(/moduleIdRef="([^"]+)"/g);
  for (const m of fritzMatches) {
    const mod = m[1].toLowerCase();
    const type = mod.includes('555') ? 'NE555' : mod.includes('arduino') ? 'ARDUINO_UNO' : mod.includes('led') ? 'LED' : 'RESISTOR';
    imported.push({
      id: `fz_${imported.length + 1}`,
      type,
      anchorHole: type === 'ARDUINO_UNO' ? 'ws:-200,80' : `0:E${row}`,
      pinHoles: type === 'NE555' ? [`0:E${row}`, `0:E${row + 1}`, `0:E${row + 2}`, `0:E${row + 3}`, `0:F${row + 3}`, `0:F${row + 2}`, `0:F${row + 1}`, `0:F${row}`] : [`0:C${row}`, `0:C${row + 2}`],
      props: {},
    });
    row = Math.min(25, row + 4);
  }

  return imported;
}
