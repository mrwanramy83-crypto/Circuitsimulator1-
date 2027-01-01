import { COMPONENT_CATALOG } from '../data/components';
import {
  BreadboardComponent,
  CircuitProject,
  ComponentType,
  NetLabel,
  ProtoBoardConfig,
  TrackCut,
  Wire,
} from '../types/circuit';
import { computePinHoles, getBoardCount } from './breadboard';

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function gzipCompress(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('gzip');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    void writer.write(copy);
    void writer.close();
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

async function gzipDecompress(input: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  try {
    const ds = new DecompressionStream('gzip');
    const writer = ds.writable.getWriter();
    const copy = new Uint8Array(input.byteLength);
    copy.set(input);
    void writer.write(copy);
    void writer.close();
    const buf = await new Response(ds.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

export function validateAndNormalizeProject(raw: unknown): CircuitProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.components) || !Array.isArray(obj.wires)) return null;

  const protoConfig =
    obj.protoConfig && typeof obj.protoConfig === 'object'
      ? (obj.protoConfig as ProtoBoardConfig)
      : undefined;

  const trackCuts: TrackCut[] = Array.isArray(obj.trackCuts)
    ? (obj.trackCuts as TrackCut[]).filter(
        (tc) =>
          tc &&
          typeof tc.board === 'number' &&
          typeof tc.colIdx === 'number' &&
          typeof tc.row === 'number'
      )
    : [];

  const boardStyle = obj.boardStyle === 'solderboard' ? 'solderboard' : 'breadboard';

  const components: BreadboardComponent[] = [];
  for (const item of obj.components) {
    if (!item || typeof item !== 'object') continue;
    const c = item as Record<string, unknown>;
    const id = typeof c.id === 'string' && c.id ? c.id : `c_${components.length}`;
    const type = c.type as ComponentType;
    if (!type || !COMPONENT_CATALOG[type]) continue;
    const anchorHole = typeof c.anchorHole === 'string' ? c.anchorHole : '0:A1';
    const props =
      c.props && typeof c.props === 'object'
        ? { ...(c.props as BreadboardComponent['props']), pressed: false }
        : {};
    const pinHoles =
      Array.isArray(c.pinHoles) && c.pinHoles.length > 0 && c.pinHoles.every((h) => typeof h === 'string')
        ? (c.pinHoles as string[])
        : computePinHoles(type, anchorHole, props, id, protoConfig, boardStyle) ?? [anchorHole];
    components.push({ id, type, anchorHole, pinHoles, props });
  }

  const wires: Wire[] = [];
  for (const item of obj.wires) {
    if (!item || typeof item !== 'object') continue;
    const w = item as Record<string, unknown>;
    if (typeof w.fromHole !== 'string' || typeof w.toHole !== 'string') continue;
    wires.push({
      id: typeof w.id === 'string' && w.id ? w.id : `w_${wires.length}`,
      fromHole: w.fromHole,
      toHole: w.toHole,
      color: typeof w.color === 'string' ? w.color : '#EF4444',
      label: typeof w.label === 'string' ? w.label : undefined,
      busId: typeof w.busId === 'string' ? w.busId : undefined,
      layer: w.layer === 'bottom' ? 'bottom' : w.layer === 'top' ? 'top' : undefined,
      wireStyle: w.wireStyle === 'bare-copper' ? 'bare-copper' : w.wireStyle === 'insulated' ? 'insulated' : undefined,
      routingStyle: w.routingStyle === 'orthogonal' ? 'orthogonal' : w.routingStyle === 'curved' ? 'curved' : undefined,
      wireGaugeMm: typeof w.wireGaugeMm === 'number' ? w.wireGaugeMm : undefined,
      waypoints: Array.isArray(w.waypoints)
        ? (w.waypoints as Array<{ x: number; y: number }>).filter(
            (pt) => pt && typeof pt.x === 'number' && typeof pt.y === 'number'
          )
        : undefined,
    });
  }

  const cnt = getBoardCount(
    typeof obj.boardCount === 'number' ? obj.boardCount : Boolean(obj.dualBoard)
  );

  const netLabels: NetLabel[] = [];
  if (Array.isArray(obj.netLabels)) {
    for (const item of obj.netLabels) {
      if (!item || typeof item !== 'object') continue;
      const nl = item as Record<string, unknown>;
      if (typeof nl.holeId !== 'string' || typeof nl.name !== 'string') continue;
      const name = nl.name.trim();
      if (!name) continue;
      netLabels.push({
        id: typeof nl.id === 'string' && nl.id ? nl.id : `nl_${netLabels.length}`,
        holeId: nl.holeId,
        name,
        color: typeof nl.color === 'string' ? nl.color : undefined,
      });
    }
  }

  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Shared Circuit',
    dualBoard: cnt > 1,
    boardCount: cnt,
    mergedBoards: Boolean(obj.mergedBoards),
    bridgePowerRails: Boolean(obj.bridgePowerRails),
    boardStyle,
    protoConfig,
    trackCuts,
    components,
    wires,
    netLabels,
    solderJoints: Array.isArray(obj.solderJoints)
      ? (obj.solderJoints as CircuitProject['solderJoints'])
      : [],
    solderBridges: Array.isArray(obj.solderBridges)
      ? (obj.solderBridges as CircuitProject['solderBridges'])
      : [],
    pcb: obj.pcb && typeof obj.pcb === 'object' ? (obj.pcb as CircuitProject['pcb']) : undefined,
  };
}

export function serializeCircuitJson(project: CircuitProject, pretty = true): string {
  const normalized = validateAndNormalizeProject(project) ?? project;
  return JSON.stringify(normalized, null, pretty ? 2 : 0);
}

export async function encodeProjectToShareToken(project: CircuitProject): Promise<string> {
  const compactJson = serializeCircuitJson(project, false);
  const utf8Bytes = new TextEncoder().encode(compactJson);
  const gzipped = await gzipCompress(utf8Bytes);
  if (gzipped && gzipped.length < utf8Bytes.length) {
    return `v1z.${bytesToBase64Url(gzipped)}`;
  }
  return `v1u.${bytesToBase64Url(utf8Bytes)}`;
}

export async function decodeProjectFromShareToken(tokenRaw: string): Promise<CircuitProject | null> {
  const token = tokenRaw.trim();
  if (!token) return null;

  try {
    let jsonText = '';
    if (token.startsWith('v1z.')) {
      const compressed = base64UrlToBytes(token.slice(4));
      const decompressed = await gzipDecompress(compressed);
      if (!decompressed) return null;
      jsonText = new TextDecoder().decode(decompressed);
    } else if (token.startsWith('v1u.')) {
      const bytes = base64UrlToBytes(token.slice(4));
      jsonText = new TextDecoder().decode(bytes);
    } else {
      return null;
    }

    const parsed: unknown = JSON.parse(jsonText);
    return validateAndNormalizeProject(parsed);
  } catch {
    return null;
  }
}

export function buildShareUrl(token: string): string {
  if (typeof window === 'undefined') return `#c=${token}`;
  return `${window.location.origin}${window.location.pathname}#c=${token}`;
}

export function extractShareTokenFromUrlOrHash(urlOrHash: string): string | null {
  const trimmed = urlOrHash.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('v1z.') || trimmed.startsWith('v1u.')) return trimmed;

  const hashIdx = trimmed.indexOf('#');
  if (hashIdx >= 0) {
    const hashParams = new URLSearchParams(trimmed.slice(hashIdx + 1));
    const fromHash = hashParams.get('c') ?? hashParams.get('circuit');
    if (fromHash) return fromHash;
  }

  const qIdx = trimmed.indexOf('?');
  if (qIdx >= 0) {
    const queryEnd = hashIdx > qIdx ? hashIdx : trimmed.length;
    const queryParams = new URLSearchParams(trimmed.slice(qIdx + 1, queryEnd));
    const fromQuery = queryParams.get('c') ?? queryParams.get('circuit');
    if (fromQuery) return fromQuery;
  }

  return null;
}

export function extractShareTokenFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  return extractShareTokenFromUrlOrHash(window.location.href);
}

export async function parseImportedCircuitInput(rawText: string): Promise<CircuitProject | null> {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // 1. Direct JSON string
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      return validateAndNormalizeProject(parsed);
    } catch {
      return null;
    }
  }

  // 2. Full URL, hash (#c=...), query (?c=...), or raw token (v1z. / v1u.)
  const token = extractShareTokenFromUrlOrHash(trimmed);
  if (token) {
    return decodeProjectFromShareToken(token);
  }

  return null;
}

export function slugifyFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'circuit';
}

export function downloadPngBlob(blob: Blob, projectName: string, suffix = 'breadboard') {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugifyFilename(projectName)}-${suffix}.png`;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

export interface PngExportResult {
  blob: Blob;
  width: number;
  height: number;
}

export async function copyPngBlobToClipboard(blob: Blob): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
    return false;
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export interface ShareCardOptions {
  includeHeaderFrame?: boolean;
  theme?: 'studio' | 'light';
  subtitle?: string;
}

export async function composeCleanShareScreenshotPng(
  rawPng: PngExportResult,
  project: CircuitProject,
  options: ShareCardOptions = {}
): Promise<PngExportResult> {
  const { includeHeaderFrame = true, theme = 'studio', subtitle } = options;
  if (!includeHeaderFrame) return rawPng;

  const imgUrl = URL.createObjectURL(rawPng.blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to decode captured canvas'));
      image.src = imgUrl;
    });

    const headerH = Math.max(88, Math.round(rawPng.height * 0.085));
    const pad = Math.max(24, Math.round(rawPng.width * 0.018));
    const outW = rawPng.width + pad * 2;
    const outH = rawPng.height + headerH + pad * 2;

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawPng;

    const isLight = theme === 'light';
    ctx.fillStyle = isLight ? '#F8FAFC' : '#0B0F17';
    ctx.fillRect(0, 0, outW, outH);

    // Subtle card border
    ctx.strokeStyle = isLight ? '#CBD5E1' : '#1E293B';
    ctx.lineWidth = Math.max(2, Math.round(outW * 0.0015));
    ctx.strokeRect(pad * 0.5, pad * 0.5, outW - pad, outH - pad);

    // Header bar
    const titleSize = Math.max(26, Math.round(headerH * 0.36));
    const metaSize = Math.max(16, Math.round(headerH * 0.22));
    ctx.fillStyle = isLight ? '#0F172A' : '#F8FAFC';
    ctx.font = `700 ${titleSize}px system-ui, -apple-system, Segoe UI, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(project.name || 'Circuit Design', pad + 8, pad + headerH * 0.36);

    const metaText =
      subtitle ||
      `${project.components.length} components · ${project.wires.length} wires · ${new Date().toLocaleDateString()}`;
    ctx.fillStyle = isLight ? '#475569' : '#94A3B8';
    ctx.font = `500 ${metaSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(metaText, pad + 8, pad + headerH * 0.72);

    // Canvas image
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, pad, pad + headerH, rawPng.width, rawPng.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Failed to encode share PNG'))),
        'image/png'
      );
    });
    return { blob, width: outW, height: outH };
  } finally {
    URL.revokeObjectURL(imgUrl);
  }
}

export async function exportSvgElementToHighResPng(
  svgEl: SVGSVGElement,
  targetMinWidth = 2880,
  backgroundColor = '#0B0F17'
): Promise<PngExportResult> {
  const rect = svgEl.getBoundingClientRect();
  const vb = svgEl.viewBox.baseVal;
  const srcW = vb && vb.width > 0 ? vb.width : Math.max(1, rect.width || 1200);
  const srcH = vb && vb.height > 0 ? vb.height : Math.max(1, rect.height || 800);

  const scale = Math.max(2, Math.min(4, targetMinWidth / srcW));
  const outW = Math.round(srcW * scale);
  const outH = Math.round(srcH * scale);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(outW));
  clone.setAttribute('height', String(outH));
  if (!clone.getAttribute('viewBox')) {
    clone.setAttribute('viewBox', `0 0 ${srcW} ${srcH}`);
  }

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to rasterize SVG'));
      image.src = svgUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');

    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, outW, outH);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))),
        'image/png'
      );
    });
    return { blob, width: outW, height: outH };
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
