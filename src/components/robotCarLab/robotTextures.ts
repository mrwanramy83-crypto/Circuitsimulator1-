import * as THREE from 'three';
import { finalizeSharedTexture, SHARED_MAT_SURFACES } from '../three/sharedPbrLibrary';

function finalize(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  rx = 1,
  ry = 1
): THREE.CanvasTexture {
  return finalizeSharedTexture(canvas, maxAniso, rx, ry, false);
}

/** Green self-healing electronics workbench mat texture with metric grid. */
export function createGreenArenaTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = SHARED_MAT_SURFACES.esdGreen;
  ctx.fillRect(0, 0, size, size);

  // Subtle surface speckle for tactile cutting-mat look
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % size;
    const y = (i * 197) % size;
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor grid lines
  const step = size / 8;
  ctx.strokeStyle = 'rgba(232, 245, 236, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const p = i * step + 0.5;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
  }
  ctx.stroke();

  // Major outer border per tile
  ctx.strokeStyle = 'rgba(236, 253, 245, 0.34)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  // Crosshair ticks at tile center
  const c = size / 2;
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.25)';
  ctx.beginPath();
  ctx.moveTo(c - 10, c);
  ctx.lineTo(c + 10, c);
  ctx.moveTo(c, c - 10);
  ctx.lineTo(c, c + 10);
  ctx.stroke();

  return finalize(canvas, maxAniso, 6, 6);
}

/** Cardboard obstacle box texture with subtle packaging tape strip. */
export function createBoxTexture(baseColor: string, maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Corrugated horizontal grain lines
  ctx.fillStyle = 'rgba(0, 0, 0, 0.04)';
  for (let y = 0; y < size; y += 8) {
    ctx.fillRect(0, y, size, 2);
  }

  // Kraft packing tape band across center
  ctx.fillStyle = 'rgba(255, 248, 220, 0.32)';
  ctx.fillRect(0, size * 0.42, size, size * 0.16);

  // Crisp subtle edge frame
  ctx.strokeStyle = 'rgba(92, 61, 34, 0.25)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, size - 6, size - 6);

  return finalize(canvas, maxAniso);
}

/** Rubber tire tread texture wrapped around robot car wheels. */
export function createTireTreadTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E242B';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#0F1317';
  for (let y = 0; y < h; y += 16) {
    ctx.fillRect(6, y, w * 0.4, 7);
    ctx.fillRect(w * 0.54, y + 8, w * 0.4, 7);
  }

  return finalize(canvas, maxAniso, 1, 2);
}

/** Soft radial contact shadow under the car and boxes. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(15, 38, 26, 0.42)');
  g.addColorStop(0.55, 'rgba(15, 38, 26, 0.16)');
  g.addColorStop(1, 'rgba(15, 38, 26, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Natural beechwood grain texture for the workbench arena frame rails. */
export function createWoodRailTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#C9A982';
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y += 3) {
    const shade = 0.04 + 0.06 * Math.sin(y * 0.25);
    ctx.fillStyle = `rgba(92, 62, 34, ${shade.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 64) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + y * 0.1) * 3);
    }
    ctx.lineWidth = 2;
    ctx.strokeStyle = `rgba(92, 62, 34, ${(shade + 0.03).toFixed(3)})`;
    ctx.stroke();
  }

  return finalize(canvas, maxAniso, 3, 1);
}

/** Linear bump map for bold chunky rubber tire tread blocks. */
export function createTireBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#101010';
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#f8f8f8';
  for (let y = 0; y < h; y += 16) {
    ctx.fillRect(6, y, w * 0.4, 9);
    ctx.fillRect(w * 0.54, y + 8, w * 0.4, 9);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Linear wood grain bump map for workbench arena rails. */
export function createWoodBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 3) {
    const shade = 120 + Math.round(Math.sin(y * 0.25) * 65);
    ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, y);
    for (let x = 0; x <= w; x += 64) {
      ctx.lineTo(x, y + Math.sin(x * 0.02 + y * 0.1) * 3);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Linear corrugated cardboard bump map for obstacle boxes. */
export function createBoxBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 8) {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, y + 4, size, 2);
  }
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, size * 0.42, size, size * 0.16);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Linear brushed steel/nickel bump map for RF shields, motor cans, and transducer housings. */
export function createBrushedSteelBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const v = 96 + ((y * 47) % 64);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** ESP32 DevKit dark PCB silkscreen + gold PCB Wi-Fi antenna. */
export function createEsp32TopTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141A23';
  ctx.fillRect(0, 0, w, h);

  // Dual gold pin header pads
  ctx.fillStyle = '#D9B664';
  for (let i = 0; i < 15; i++) {
    const y = 32 + i * 22;
    ctx.beginPath();
    ctx.arc(18, y, 5, 0, Math.PI * 2);
    ctx.arc(w - 18, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gold PCB meander Wi-Fi antenna at front
  ctx.strokeStyle = '#EAB308';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(76, 62);
  ctx.lineTo(76, 28);
  ctx.lineTo(100, 28);
  ctx.lineTo(100, 56);
  ctx.lineTo(124, 56);
  ctx.lineTo(124, 28);
  ctx.lineTo(148, 28);
  ctx.lineTo(148, 56);
  ctx.lineTo(176, 56);
  ctx.lineTo(176, 28);
  ctx.stroke();

  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ESP32', w / 2, 268);
  ctx.font = 'bold 14px monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('DEVKIT V1', w / 2, 290);

  return finalize(canvas, maxAniso);
}

/** L9110S dual H-bridge red PCB texture. */
export function createL9110sTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 192;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#B91C1C';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('L9110S', w / 2, 210);
  ctx.font = '600 13px monospace';
  ctx.fillText('H-BRIDGE', w / 2, 232);

  return finalize(canvas, maxAniso);
}

/** HC-SR04 ultrasonic sensor blue PCB silkscreen. */
export function createHcSr04Texture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 112;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, w - 12, h - 12);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('T', 34, 96);
  ctx.fillText('R', w - 34, 96);
  ctx.font = 'bold 18px monospace';
  ctx.fillText('HC-SR04', w / 2, 26);

  return finalize(canvas, maxAniso);
}
