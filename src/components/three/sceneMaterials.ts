import * as THREE from 'three';
import {
  ALL_STRIP_COLS,
  colIndexToLabel,
  HOLE_PITCH,
  ResolvedBoardConfig,
} from '../../engine/breadboard';
import { ComponentType, ProtoPadPlating, ProtoSubstrateColor } from '../../types/circuit';
import { StudioTheme } from '../../types/studio';
import { SHARED_MAT_SURFACES } from './sharedPbrLibrary';
import {
  createBrushedSteelBumpTexture,
  createContactShadowTexture as createCarContactShadowTexture,
  createEsp32TopTexture,
  createHcSr04Texture,
  createL9110sTexture,
} from '../robotCarLab/robotTextures';
import {
  createServoLabelTexture,
  createUnoBumpTexture,
  createUnoTopTexture,
} from '../virtualLab/unoTextures';
export { SHARED_PBR_SPECS } from './sharedPbrLibrary';

export interface CarGradeTexturePack {
  brushedSteelBump: THREE.CanvasTexture;
  esp32Top: THREE.CanvasTexture;
  unoTop: THREE.CanvasTexture;
  unoBump: THREE.CanvasTexture;
  hcsr04Face: THREE.CanvasTexture;
  l9110sTop: THREE.CanvasTexture;
  servoLabel: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

export interface ProceduralTextureCache {
  maxAnisotropy: number;
  breadboardTopTex: Map<string, THREE.CanvasTexture>;
  breadboardBotTex: Map<string, THREE.CanvasTexture>;
  icLabelTex: Map<string, THREE.CanvasTexture>;
  mcuSilkTex: Map<string, THREE.CanvasTexture>;
  resistorTex: Map<string, THREE.CanvasTexture>;
  matGridTex: Map<string, THREE.CanvasTexture>;
  elecCapTex: THREE.CanvasTexture | null;
  contactShadowTex: THREE.CanvasTexture | null;
  batteryTex: THREE.CanvasTexture | null;
  carGradePack: CarGradeTexturePack | null;
}

export function createTextureCache(maxAnisotropy: number): ProceduralTextureCache {
  return {
    maxAnisotropy: Math.max(4, maxAnisotropy),
    breadboardTopTex: new Map(),
    breadboardBotTex: new Map(),
    icLabelTex: new Map(),
    mcuSilkTex: new Map(),
    resistorTex: new Map(),
    matGridTex: new Map(),
    elecCapTex: null,
    contactShadowTex: null,
    batteryTex: null,
    carGradePack: null,
  };
}

/** Lazily creates the exact high-craft PBR texture pack used by the ESP32 Robot Car & Uno Lab. */
export function getCarGradeTextures(cache: ProceduralTextureCache): CarGradeTexturePack {
  if (cache.carGradePack) return cache.carGradePack;
  const aniso = Math.max(4, cache.maxAnisotropy);
  const pack: CarGradeTexturePack = {
    brushedSteelBump: createBrushedSteelBumpTexture(aniso),
    esp32Top: createEsp32TopTexture(aniso),
    unoTop: createUnoTopTexture(aniso),
    unoBump: createUnoBumpTexture(aniso),
    hcsr04Face: createHcSr04Texture(aniso),
    l9110sTop: createL9110sTexture(aniso),
    servoLabel: createServoLabelTexture(aniso),
    contactShadow: createCarContactShadowTexture(),
  };
  cache.carGradePack = pack;
  return pack;
}

export const SUBSTRATE_HEX: Record<ProtoSubstrateColor, string> = {
  'phenolic-brown': '#8C5828',
  'fr4-green': '#14532D',
  blue: '#103B78',
  black: '#171B22',
  red: '#7F1D1D',
  white: '#EDEAE2',
};

export const SUBSTRATE_BOTTOM_HEX: Record<ProtoSubstrateColor, string> = {
  'phenolic-brown': '#6B3F1B',
  'fr4-green': '#104425',
  blue: '#0D2F61',
  black: '#12151B',
  red: '#5C1313',
  white: '#DDD8CE',
};

export const PAD_PLATING_HEX: Record<ProtoPadPlating, number> = {
  copper: 0xd97736,
  tin: 0xd5dee8,
  gold: 0xeab308,
};

export const PAD_PLATING_CSS: Record<ProtoPadPlating, string> = {
  copper: '#D97736',
  tin: '#CBD5E1',
  gold: '#EAB308',
};

function hexLuminance(hex: string): number {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getEsdMatTexture(
  cache: ProceduralTextureCache,
  theme: StudioTheme = 'maro-cat',
  viewportBgHex?: string
): THREE.CanvasTexture {
  const isLightTheme = viewportBgHex ? hexLuminance(viewportBgHex) > 0.56 : false;
  const key = `${theme}:${viewportBgHex ?? 'default'}:${isLightTheme ? 'L' : 'D'}`;
  const existing = cache.matGridTex.get(key);
  if (existing) return existing;

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isLightTheme
    ? viewportBgHex || SHARED_MAT_SURFACES.lightWorkbench
    : SHARED_MAT_SURFACES.darkWorkbench;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = isLightTheme
    ? 'rgba(15, 23, 42, 0.038)'
    : 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  ctx.strokeStyle = isLightTheme
    ? 'rgba(15, 23, 42, 0.075)'
    : 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.25;
  for (let i = 0; i <= size; i += step * 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 9);
  tex.anisotropy = cache.maxAnisotropy;
  cache.matGridTex.set(key, tex);
  return tex;
}

export function getContactShadowTexture(cache: ProceduralTextureCache): THREE.CanvasTexture {
  if (cache.contactShadowTex) return cache.contactShadowTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(3, 7, 18, 0.62)');
  grad.addColorStop(0.55, 'rgba(3, 7, 18, 0.28)');
  grad.addColorStop(1, 'rgba(3, 7, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.contactShadowTex = tex;
  return tex;
}

export function getBoardSurfaceTextures(
  boardIdx: number,
  cfg: ResolvedBoardConfig,
  cache: ProceduralTextureCache,
  themeColors?: { breadboardBodyHex?: string; railPlusHex?: string; railMinusHex?: string }
): { topTex: THREE.CanvasTexture; bottomTex: THREE.CanvasTexture } {
  const bodyCustom = themeColors?.breadboardBodyHex || '#F3F5F7';
  const railPlus = themeColors?.railPlusHex || '#EF4444';
  const railMinus = themeColors?.railMinusHex || '#3B82F6';
  const key = `${boardIdx}:${cfg.variant}:${cfg.cols}x${cfg.rows}:${cfg.substrateColor}:${cfg.padPlating}:${cfg.silkscreenLabel}:${bodyCustom}:${railPlus}:${railMinus}`;
  const cachedTop = cache.breadboardTopTex.get(key);
  const cachedBot = cache.breadboardBotTex.get(key);
  if (cachedTop && cachedBot) return { topTex: cachedTop, bottomTex: cachedBot };

  const W = cfg.boardWidth;
  const H = cfg.boardHeight;
  const scale = 2;

  const isPerma =
    cfg.variant === 'perma_proto' ||
    cfg.variant === 'perma_830' ||
    cfg.variant === 'perma_400' ||
    cfg.variant === 'perma_170' ||
    cfg.variant === 'perma_mint';

  // === TOP TEXTURE ===
  const topCanvas = document.createElement('canvas');
  topCanvas.width = W * scale;
  topCanvas.height = H * scale;
  const tctx = topCanvas.getContext('2d')!;
  tctx.scale(scale, scale);

  const isLightMask = cfg.substrateColor === 'white' || cfg.variant === 'breadboard';
  const silkColor = isLightMask ? '#475569' : 'rgba(248, 250, 252, 0.9)';
  const silkMuted = isLightMask ? '#64748B' : 'rgba(226, 232, 240, 0.6)';

  tctx.fillStyle = cfg.variant === 'breadboard' ? bodyCustom : SUBSTRATE_HEX[cfg.substrateColor];
  tctx.fillRect(0, 0, W, H);

  if (
    cfg.variant === 'phenolic_perf' ||
    cfg.variant === 'phenolic_breadboard' ||
    cfg.variant === 'phenolic_tripad' ||
    (cfg.variant === 'stripboard' && cfg.substrateColor === 'phenolic-brown')
  ) {
    tctx.fillStyle = 'rgba(0, 0, 0, 0.045)';
    for (let y = 0; y < H; y += 9) tctx.fillRect(0, y, W, 2);
  } else if (cfg.isSolderable) {
    tctx.strokeStyle = isLightMask ? 'rgba(15, 23, 42, 0.04)' : 'rgba(255, 255, 255, 0.035)';
    tctx.lineWidth = 0.75;
    for (let gx = 0; gx < W; gx += 11) {
      tctx.beginPath();
      tctx.moveTo(gx, 0);
      tctx.lineTo(gx, H);
      tctx.stroke();
    }
    for (let gy = 0; gy < H; gy += 11) {
      tctx.beginPath();
      tctx.moveTo(0, gy);
      tctx.lineTo(W, gy);
      tctx.stroke();
    }
  }

  tctx.strokeStyle = cfg.variant === 'breadboard' ? '#DCE1E8' : silkMuted;
  tctx.lineWidth = cfg.variant === 'breadboard' ? 1.4 : 1.4;
  tctx.strokeRect(4, 4, W - 8, H - 8);

  if (cfg.variant === 'breadboard') {
    // Subtle molded rail separator grooves + center DIP trench recess tint
    tctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
    tctx.fillRect(178, 30, 14, H - 52);
    tctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    tctx.lineWidth = 0.8;
    tctx.beginPath();
    tctx.moveTo(64, 24);
    tctx.lineTo(64, H - 16);
    tctx.moveTo(308, 24);
    tctx.lineTo(308, H - 16);
    tctx.stroke();
  }

  const defaultTitle =
    cfg.variant === 'breadboard'
      ? `MB-${cfg.rows >= 50 ? '102' : '400'} · B${boardIdx + 1}`
      : cfg.variant === 'phenolic_breadboard'
      ? `${cfg.cols === 32 && cfg.rows === 48 ? '09cm*15cm-5' : `${cfg.cols}×${cfg.rows}`} PHENOLIC`
      : cfg.variant === 'phenolic_tripad'
      ? `TRIPAD 3-HOLE · ${cfg.cols}×${cfg.rows}`
      : cfg.variant === 'perma_830'
      ? `PERMA-PROTO FULL 830 · B${boardIdx + 1}`
      : cfg.variant === 'perma_170'
      ? `PERMA-PROTO 170 · B${boardIdx + 1}`
      : cfg.variant === 'perma_mint'
      ? `MINT-TIN PERMA-PROTO`
      : isPerma
      ? `PERMA-PROTO HALF 400 · B${boardIdx + 1}`
      : cfg.variant === 'busboard_3hole'
      ? `BUSBOARD 3-HOLE · ${cfg.cols}×${cfg.rows}`
      : cfg.variant === 'busboard_2hole'
      ? `BUSBOARD 2-HOLE · ${cfg.cols}×${cfg.rows}`
      : cfg.variant === 'stripboard'
      ? `VERO-STRIP ${cfg.cols}×${cfg.rows}`
      : cfg.variant === 'fr4_proto'
      ? `FR-4 PTH ${cfg.cols}×${cfg.rows}`
      : `FR-2 PERF ${cfg.cols}×${cfg.rows}`;

  if (cfg.variant !== 'breadboard' || cfg.silkscreenLabel) {
    tctx.fillStyle = silkColor;
    tctx.font = '700 9.5px monospace';
    tctx.textAlign = 'center';
    tctx.fillText((cfg.silkscreenLabel || defaultTitle).slice(0, 28), W / 2, 17);
  }

  const xShift = cfg.hasDipTrench && !cfg.hasRails ? -45 : 0;

  if (cfg.hasDipTrench) {
    if (isPerma) {
      tctx.strokeStyle = 'rgba(255,255,255,0.12)';
      tctx.lineCap = 'round';
      tctx.lineWidth = 8;
      const topY = 42;
      const botY = 42 + (cfg.rows - 1) * HOLE_PITCH;
      if (cfg.hasRails) {
        for (const rx of [25, 47, 325, 347]) {
          tctx.beginPath();
          tctx.moveTo(rx, topY);
          tctx.lineTo(rx, botY);
          tctx.stroke();
        }
      }
      for (let r = 1; r <= cfg.rows; r++) {
        const y = 42 + (r - 1) * HOLE_PITCH;
        tctx.beginPath();
        tctx.moveTo(79 + xShift, y);
        tctx.lineTo(79 + xShift + 4 * HOLE_PITCH, y);
        tctx.moveTo(205 + xShift, y);
        tctx.lineTo(205 + xShift + 4 * HOLE_PITCH, y);
        tctx.stroke();
      }
    }

    if (cfg.hasRails) {
      tctx.lineCap = 'round';
      tctx.lineWidth = 2.4;
      tctx.strokeStyle = railPlus;
      tctx.beginPath();
      tctx.moveTo(14, 34);
      tctx.lineTo(14, H - 20);
      tctx.moveTo(314, 34);
      tctx.lineTo(314, H - 20);
      tctx.stroke();

      tctx.strokeStyle = railMinus;
      tctx.beginPath();
      tctx.moveTo(57, 34);
      tctx.lineTo(57, H - 20);
      tctx.moveTo(357, 34);
      tctx.lineTo(357, H - 20);
      tctx.stroke();

      tctx.font = '700 13px sans-serif';
      tctx.fillStyle = railPlus;
      tctx.fillText('+', 25, 29);
      tctx.fillText('+', 325, 29);
      tctx.fillText('+', 25, H - 9);
      tctx.fillText('+', 325, H - 9);
      tctx.fillStyle = railMinus;
      tctx.fillText('−', 47, 29);
      tctx.fillText('−', 347, 29);
      tctx.fillText('−', 47, H - 9);
      tctx.fillText('−', 347, H - 9);
    }

    tctx.fillStyle = silkColor;
    tctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
    ALL_STRIP_COLS.forEach((col, idx) => {
      const x = (idx < 5 ? 79 + idx * HOLE_PITCH : 205 + (idx - 5) * HOLE_PITCH) + xShift;
      tctx.fillText(col, x, 28);
      tctx.fillText(col, x, H - 10);
    });

    tctx.fillStyle = silkMuted;
    tctx.font = '700 9px system-ui, -apple-system, sans-serif';
    for (let r = 1; r <= cfg.rows; r++) {
      if (r === 1 || r % 5 === 0) {
        const y = 42 + (r - 1) * HOLE_PITCH + 3;
        tctx.textAlign = 'right';
        tctx.fillText(String(r), 67 + xShift, y);
        tctx.textAlign = 'left';
        tctx.fillText(String(r), 305 + xShift, y);
      }
    }

    // Subtle molded chamfer bevel frames around each breadboard socket pocket
    if (cfg.variant === 'breadboard') {
      const drawSocketPocketBevel = (hx: number, hy: number) => {
        tctx.fillStyle = '#E5E9F0';
        tctx.fillRect(hx - 6.5, hy - 6.5, 13, 13);
        tctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        tctx.lineWidth = 0.9;
        tctx.beginPath();
        tctx.moveTo(hx - 6.5, hy + 6.5);
        tctx.lineTo(hx - 6.5, hy - 6.5);
        tctx.lineTo(hx + 6.5, hy - 6.5);
        tctx.stroke();
      };
      for (let r = 1; r <= cfg.rows; r++) {
        const hy = 42 + (r - 1) * HOLE_PITCH;
        if (cfg.hasRails) {
          for (const rx of [25, 47, 325, 347]) {
            drawSocketPocketBevel(rx, hy);
          }
        }
        for (let idx = 0; idx < ALL_STRIP_COLS.length; idx++) {
          const hx = (idx < 5 ? 79 + idx * HOLE_PITCH : 205 + (idx - 5) * HOLE_PITCH) + xShift;
          drawSocketPocketBevel(hx, hy);
        }
      }
    }
  } else {
    // Crisp white 5x5 silkscreen block grid matching physical phenolic boards (09cm*15cm)
    if (cfg.variant === 'phenolic_breadboard' || cfg.variant === 'phenolic_perf') {
      const gx0 = 46 - HOLE_PITCH * 0.5;
      const gx1 = 46 + (cfg.cols - 1) * HOLE_PITCH + HOLE_PITCH * 0.5;
      const gy0 = 42 - HOLE_PITCH * 0.5;
      const gy1 = 42 + (cfg.rows - 1) * HOLE_PITCH + HOLE_PITCH * 0.5;
      tctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      tctx.lineWidth = 1.35;
      tctx.strokeRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
      for (let c = 5; c < cfg.cols; c += 5) {
        const x = 46 + (c - 0.5) * HOLE_PITCH;
        tctx.beginPath();
        tctx.moveTo(x, gy0);
        tctx.lineTo(x, gy1);
        tctx.stroke();
      }
      for (let r = 5; r < cfg.rows; r += 5) {
        const y = 42 + (r - 0.5) * HOLE_PITCH;
        tctx.beginPath();
        tctx.moveTo(gx0, y);
        tctx.lineTo(gx1, y);
        tctx.stroke();
      }
    }

    if (cfg.busGroupSize > 1) {
      tctx.strokeStyle = 'rgba(255,255,255,0.16)';
      tctx.lineWidth = 8;
      tctx.lineCap = 'round';
      for (let r = 1; r <= cfg.rows; r++) {
        const y = 42 + (r - 1) * HOLE_PITCH;
        for (let g = 0; g < cfg.cols; g += cfg.busGroupSize) {
          const endC = Math.min(cfg.cols - 1, g + cfg.busGroupSize - 1);
          if (endC > g) {
            tctx.beginPath();
            tctx.moveTo(46 + g * HOLE_PITCH, y);
            tctx.lineTo(46 + endC * HOLE_PITCH, y);
            tctx.stroke();
          }
        }
      }
    }

    tctx.fillStyle = silkColor;
    tctx.font = '700 9px monospace';
    tctx.textAlign = 'center';
    for (let c = 0; c < cfg.cols; c++) {
      if (cfg.cols <= 20 || c === 0 || c % 2 === 0) {
        const x = 46 + c * HOLE_PITCH;
        tctx.fillText(colIndexToLabel(c), x, 29);
        tctx.fillText(colIndexToLabel(c), x, H - 9);
      }
    }
    tctx.fillStyle = silkMuted;
    tctx.font = '700 8.5px monospace';
    for (let r = 1; r <= cfg.rows; r++) {
      if (r === 1 || r % 2 === 1 || r === cfg.rows) {
        const y = 42 + (r - 1) * HOLE_PITCH + 3;
        tctx.textAlign = 'right';
        tctx.fillText(String(r), 26, y);
        tctx.textAlign = 'left';
        tctx.fillText(String(r), W - 26, y);
      }
    }
  }

  // === BOTTOM COPPER LAYER TEXTURE ===
  const botCanvas = document.createElement('canvas');
  botCanvas.width = W * scale;
  botCanvas.height = H * scale;
  const bctx = botCanvas.getContext('2d')!;
  bctx.scale(scale, scale);

  bctx.fillStyle = cfg.variant === 'breadboard' ? '#DFDBD2' : SUBSTRATE_BOTTOM_HEX[cfg.substrateColor];
  bctx.fillRect(0, 0, W, H);

  bctx.save();
  bctx.translate(0, H);
  bctx.scale(1, -1);

  if (cfg.variant === 'phenolic_breadboard') {
    const copperCss = PAD_PLATING_CSS[cfg.padPlating];
    // Top & bottom shiny copper edge-connector fingers (32 cols A..F style)
    for (let c = 0; c < cfg.cols; c++) {
      const x = 46 + c * HOLE_PITCH;
      bctx.fillStyle = copperCss;
      bctx.fillRect(x - 6.5, 5, 13, 18);
      bctx.fillRect(x - 6.5, H - 23, 13, 18);
      bctx.fillStyle = 'rgba(255, 240, 214, 0.34)';
      bctx.fillRect(x - 3.5, 7, 4, 14);
      bctx.fillRect(x - 3.5, H - 21, 4, 14);

      bctx.fillStyle = 'rgba(255, 248, 232, 0.85)';
      bctx.font = '700 7.5px monospace';
      bctx.textAlign = 'center';
      const lbl = String.fromCharCode(65 + (c % 26));
      bctx.fillText(lbl, x, 31);
      bctx.fillText(lbl, x, H - 26);
    }

    // Repeating 6-row layout per column: row 1 isolated pad, rows 2..6 vertical 5-hole copper strip
    bctx.lineCap = 'round';
    for (let startRow = 2; startRow <= cfg.rows; startRow += 6) {
      const endRow = Math.min(cfg.rows, startRow + 4);
      if (endRow <= startRow) continue;
      const y1 = 42 + (startRow - 1) * HOLE_PITCH;
      const y2 = 42 + (endRow - 1) * HOLE_PITCH;
      for (let c = 0; c < cfg.cols; c++) {
        const x = 46 + c * HOLE_PITCH;
        bctx.strokeStyle = copperCss;
        bctx.lineWidth = 14.5;
        bctx.beginPath();
        bctx.moveTo(x, y1);
        bctx.lineTo(x, y2);
        bctx.stroke();

        bctx.strokeStyle = 'rgba(255, 240, 212, 0.24)';
        bctx.lineWidth = 4;
        bctx.beginPath();
        bctx.moveTo(x - 2, y1);
        bctx.lineTo(x - 2, y2);
        bctx.stroke();
      }
    }

    // Bottom side row index markings + board size stamp
    bctx.fillStyle = 'rgba(255, 245, 225, 0.78)';
    bctx.font = '700 8px monospace';
    for (let r = 1; r <= cfg.rows; r++) {
      if (r === 1 || r % 2 === 0 || r === cfg.rows) {
        const y = 42 + (r - 1) * HOLE_PITCH + 2.5;
        bctx.textAlign = 'left';
        bctx.fillText(String(r), W - 24, y);
      }
    }
    bctx.save();
    bctx.translate(16, H / 2);
    bctx.rotate(-Math.PI / 2);
    bctx.textAlign = 'center';
    bctx.font = '700 9px monospace';
    bctx.fillText(cfg.silkscreenLabel || '09cm*15cm-5', 0, 0);
    bctx.restore();
  } else if (cfg.variant === 'stripboard') {
    const stripColor = PAD_PLATING_CSS[cfg.padPlating];
    for (let r = 1; r <= cfg.rows; r++) {
      const y = 42 + (r - 1) * HOLE_PITCH;
      const x1 = 46 - 7;
      const x2 = 46 + (cfg.cols - 1) * HOLE_PITCH + 7;
      bctx.fillStyle = stripColor;
      bctx.fillRect(x1, y - 6.5, x2 - x1, 13);
      bctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      bctx.fillRect(x1, y - 4, x2 - x1, 2);
    }
  } else if (isPerma) {
    bctx.strokeStyle = PAD_PLATING_CSS[cfg.padPlating];
    bctx.lineCap = 'round';
    bctx.lineWidth = 7;
    const topY = 42;
    const botY = 42 + (cfg.rows - 1) * HOLE_PITCH;
    if (cfg.hasRails) {
      for (const rx of [25, 47, 325, 347]) {
        bctx.beginPath();
        bctx.moveTo(rx, topY);
        bctx.lineTo(rx, botY);
        bctx.stroke();
      }
    }
    for (let r = 1; r <= cfg.rows; r++) {
      const y = 42 + (r - 1) * HOLE_PITCH;
      bctx.beginPath();
      bctx.moveTo(79 + xShift, y);
      bctx.lineTo(79 + xShift + 4 * HOLE_PITCH, y);
      bctx.moveTo(205 + xShift, y);
      bctx.lineTo(205 + xShift + 4 * HOLE_PITCH, y);
      bctx.stroke();
    }
  } else if (cfg.busGroupSize > 1) {
    bctx.strokeStyle = PAD_PLATING_CSS[cfg.padPlating];
    bctx.lineCap = 'round';
    bctx.lineWidth = 9;
    for (let r = 1; r <= cfg.rows; r++) {
      const y = 42 + (r - 1) * HOLE_PITCH;
      for (let g = 0; g < cfg.cols; g += cfg.busGroupSize) {
        const endC = Math.min(cfg.cols - 1, g + cfg.busGroupSize - 1);
        bctx.beginPath();
        bctx.moveTo(46 + g * HOLE_PITCH, y);
        bctx.lineTo(46 + endC * HOLE_PITCH, y);
        bctx.stroke();
      }
    }
  } else if (cfg.isSolderable) {
    bctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    bctx.lineWidth = 1.2;
    bctx.strokeRect(6, 6, W - 12, H - 12);
  }
  bctx.restore();

  const topTex = new THREE.CanvasTexture(topCanvas);
  topTex.colorSpace = THREE.SRGBColorSpace;
  topTex.anisotropy = cache.maxAnisotropy;

  const botTex = new THREE.CanvasTexture(botCanvas);
  botTex.colorSpace = THREE.SRGBColorSpace;
  botTex.anisotropy = cache.maxAnisotropy;

  cache.breadboardTopTex.set(key, topTex);
  cache.breadboardBotTex.set(key, botTex);
  return { topTex, bottomTex: botTex };
}

export function getResistorBodyTexture(
  bands: string[],
  isPrecisionBlue: boolean,
  cache: ProceduralTextureCache
): THREE.CanvasTexture {
  const key = `v2:${isPrecisionBlue ? '5' : '4'}:${bands.join(',')}`;
  const existing = cache.resistorTex.get(key);
  if (existing) return existing;

  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Smooth axial ceramic body lacquer with subtle cap shading at both ends
  const baseGrad = ctx.createLinearGradient(0, 0, W, 0);
  if (isPrecisionBlue) {
    baseGrad.addColorStop(0, '#1B5A8A');
    baseGrad.addColorStop(0.16, '#2678B3');
    baseGrad.addColorStop(0.5, '#2E84C2');
    baseGrad.addColorStop(0.84, '#2678B3');
    baseGrad.addColorStop(1, '#1B5A8A');
  } else {
    baseGrad.addColorStop(0, '#CFAF7E');
    baseGrad.addColorStop(0.16, '#E4CDA0');
    baseGrad.addColorStop(0.5, '#EAD6AE');
    baseGrad.addColorStop(0.84, '#E4CDA0');
    baseGrad.addColorStop(1, '#CFAF7E');
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, W, H);

  // Crisp flush painted color bands mapped linearly along axial U (0..1)
  const positions = bands.length >= 5 ? [102, 168, 234, 300, 396] : [108, 184, 260, 392];
  const bandWidth = bands.length >= 5 ? 28 : 34;
  bands.slice(0, positions.length).forEach((hex, idx) => {
    const bx = positions[idx] - bandWidth / 2;
    ctx.fillStyle = hex;
    ctx.fillRect(bx, 0, bandWidth, H);
    // Subtle lacquer edge specular highlight on gold/silver/colored bands
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(bx + 2, 0, 4, H);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.fillRect(bx + bandWidth - 3, 0, 3, H);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = cache.maxAnisotropy;
  cache.resistorTex.set(key, tex);
  return tex;
}

export function getIcLabelTexture(
  label: string,
  cache: ProceduralTextureCache
): THREE.CanvasTexture {
  const key = `v2:${label}`;
  const existing = cache.icLabelTex.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E222A';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle epoxy micro-texture speckle for authentic matte laser-etched package
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  for (let i = 0; i < 160; i++) {
    const px = ((i * 73) % 508) + 2;
    const py = ((i * 137) % 252) + 2;
    ctx.fillRect(px, py, 2, 2);
  }

  // Subtle molded Pin-1 corner dimple on top surface
  ctx.fillStyle = '#12151B';
  ctx.beginPath();
  ctx.arc(54, 198, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Deterministic realistic laser lot code based on part name
  let hash = 0;
  for (let i = 0; i < label.length; i++) {
    hash = (hash * 31 + label.charCodeAt(i)) & 0xffff;
  }
  const lotLine1 = `${(10 + (hash % 89)).toString()}${String.fromCharCode(65 + (hash % 20))}${String.fromCharCode(65 + ((hash >> 3) % 20))}${(10 + ((hash >> 6) % 89)).toString()}`;
  const lotLine2 = `MYS ${String((hash % 9) + 1).padStart(2, '0')} ${104 + (hash % 88)}`;

  ctx.fillStyle = '#E5E7EB';
  ctx.font = '700 48px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 12), 266, 86);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 28px monospace';
  ctx.fillText(lotLine1, 266, 144);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px monospace';
  ctx.fillText(lotLine2, 266, 184);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = cache.maxAnisotropy;
  cache.icLabelTex.set(key, tex);
  return tex;
}

export function getMcuSilkscreenTexture(
  type: ComponentType,
  shortName: string,
  cache: ProceduralTextureCache
): THREE.CanvasTexture {
  const key = `${type}:${shortName}`;
  const existing = cache.mcuSilkTex.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  const isArduino = type === 'ARDUINO_UNO' || type === 'ARDUINO_NANO';
  const isEsp = type === 'ESP32' || type === 'ESP8266';
  const isPi = type === 'RPI_PICO' || type === 'RPI_GPIO';
  const isUltra = type === 'SENSOR_HCSR04';

  ctx.fillStyle = isArduino
    ? '#006E80'
    : isEsp
    ? '#1B2230'
    : isPi
    ? '#14532D'
    : isUltra
    ? '#1D4ED8'
    : '#1E293B';
  ctx.fillRect(0, 0, 512, 320);

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(40 + i * 70, 32);
    ctx.lineTo(75 + i * 70, 120);
    ctx.lineTo(75 + i * 70, 288);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 488, 296);

  ctx.fillStyle = '#F8FAFC';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 32px monospace';
  ctx.fillText(shortName.toUpperCase(), 256, 152);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.font = '600 16px monospace';
  if (isArduino) {
    ctx.fillText('DIGITAL PWM~   TX RX   POWER / ANALOG', 256, 198);
  } else if (isEsp) {
    ctx.fillText('WIFI + BLE 3.3V LOGIC', 256, 198);
  } else if (isUltra) {
    ctx.fillText('VCC    TRIG    ECHO    GND', 256, 272);
  } else {
    ctx.fillText('INTERACTIVE MODULE', 256, 198);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = cache.maxAnisotropy;
  cache.mcuSilkTex.set(key, tex);
  return tex;
}

export function getBatteryJacketTexture(cache: ProceduralTextureCache): THREE.CanvasTexture {
  if (cache.batteryTex) return cache.batteryTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 320);

  const grad = ctx.createLinearGradient(0, 210, 0, 320);
  grad.addColorStop(0, '#B45309');
  grad.addColorStop(0.5, '#F59E0B');
  grad.addColorStop(1, '#D97706');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 210, 256, 110);

  ctx.fillStyle = '#0F172A';
  ctx.font = '800 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('9V', 128, 272);

  ctx.font = '800 26px monospace';
  ctx.fillStyle = '#DC2626';
  ctx.fillText('+', 62, 304);
  ctx.fillStyle = '#0F172A';
  ctx.fillText('−', 194, 304);

  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 204, 256, 6);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 24px monospace';
  ctx.fillText('ALKALINE', 128, 108);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 17px monospace';
  ctx.fillText('HEAVY DUTY', 128, 142);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = cache.maxAnisotropy;
  cache.batteryTex = tex;
  return tex;
}

export function getElectrolyticSleeveTexture(cache: ProceduralTextureCache): THREE.CanvasTexture {
  if (cache.elecCapTex) return cache.elecCapTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(0, 0, 48, 128);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 26px monospace';
  ctx.textAlign = 'center';
  for (let y = 26; y <= 114; y += 30) {
    ctx.fillText('−', 24, y);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = cache.maxAnisotropy;
  cache.elecCapTex = tex;
  return tex;
}

export function createScreenCanvasTexture(
  width: number,
  height: number,
  maxAnisotropy: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: THREE.CanvasTexture } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return { canvas, ctx, texture };
}

export function disposeTextureCache(cache: ProceduralTextureCache) {
  cache.breadboardTopTex.forEach((t) => t.dispose());
  cache.breadboardTopTex.clear();
  cache.breadboardBotTex.forEach((t) => t.dispose());
  cache.breadboardBotTex.clear();
  cache.icLabelTex.forEach((t) => t.dispose());
  cache.icLabelTex.clear();
  cache.mcuSilkTex.forEach((t) => t.dispose());
  cache.mcuSilkTex.clear();
  cache.resistorTex.forEach((t) => t.dispose());
  cache.resistorTex.clear();
  cache.matGridTex.forEach((t) => t.dispose());
  cache.matGridTex.clear();
  cache.elecCapTex?.dispose();
  cache.elecCapTex = null;
  cache.contactShadowTex?.dispose();
  cache.contactShadowTex = null;
  cache.batteryTex?.dispose();
  cache.batteryTex = null;
  if (cache.carGradePack) {
    cache.carGradePack.brushedSteelBump.dispose();
    cache.carGradePack.esp32Top.dispose();
    cache.carGradePack.unoTop.dispose();
    cache.carGradePack.unoBump.dispose();
    cache.carGradePack.hcsr04Face.dispose();
    cache.carGradePack.l9110sTop.dispose();
    cache.carGradePack.servoLabel.dispose();
    cache.carGradePack.contactShadow.dispose();
    cache.carGradePack = null;
  }
}
