import * as THREE from 'three';
import { finalizeSharedTexture } from '../three/sharedPbrLibrary';

function finalizeColorTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  return finalizeSharedTexture(canvas, maxAnisotropy, repeatX, repeatY, false);
}

/**
 * Cream architectural engineering-grid floor texture.
 */
export function createCreamGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F5EFE3';
  ctx.fillRect(0, 0, size, size);

  // Subtle paper grain
  for (let i = 0; i < 900; i++) {
    const x = (i * 197) % size;
    const y = (i * 353) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 112, 86, 0.035)' : 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Minor grid lines
  const minor = size / 8;
  ctx.strokeStyle = 'rgba(146, 128, 102, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 8; i++) {
    const p = i * minor + 0.5;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
  }
  ctx.stroke();

  // Major border lines
  ctx.strokeStyle = 'rgba(122, 103, 76, 0.30)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  // Plus registration mark at center
  ctx.strokeStyle = 'rgba(110, 92, 68, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(size / 2 - 7, size / 2);
  ctx.lineTo(size / 2 + 7, size / 2);
  ctx.moveTo(size / 2, size / 2 - 7);
  ctx.lineTo(size / 2, size / 2 + 7);
  ctx.stroke();

  return finalizeColorTexture(canvas, maxAnisotropy, 10, 10);
}

/**
 * Green self-healing electronics workbench / PCB cutting mat texture.
 */
export function createGreenWorkbenchTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 640;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Matte cutting-mat base gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1B6648');
  grad.addColorStop(0.5, '#1F7352');
  grad.addColorStop(1, '#185C41');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle matte surface micro-speckle
  for (let i = 0; i < 3600; i++) {
    const x = (i * 271 + 17) % w;
    const y = (i * 409 + 43) % h;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.028)' : 'rgba(6, 30, 20, 0.045)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer technical border frame
  const pad = 28;
  ctx.strokeStyle = 'rgba(224, 245, 232, 0.52)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // Inner millimeter grid
  const step = 32;
  ctx.strokeStyle = 'rgba(218, 244, 229, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = pad + step; x < w - pad; x += step) {
    ctx.moveTo(x + 0.5, pad);
    ctx.lineTo(x + 0.5, h - pad);
  }
  for (let y = pad + step; y < h - pad; y += step) {
    ctx.moveTo(pad, y + 0.5);
    ctx.lineTo(w - pad, y + 0.5);
  }
  ctx.stroke();

  // Bold 4-step major grid
  ctx.strokeStyle = 'rgba(228, 249, 236, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = pad + step * 4; x < w - pad; x += step * 4) {
    ctx.moveTo(x + 0.5, pad);
    ctx.lineTo(x + 0.5, h - pad);
  }
  for (let y = pad + step * 4; y < h - pad; y += step * 4) {
    ctx.moveTo(pad, y + 0.5);
    ctx.lineTo(w - pad, y + 0.5);
  }
  ctx.stroke();

  // Subtle corner ruler ticks
  ctx.fillStyle = 'rgba(232, 248, 238, 0.65)';
  ctx.font = '600 13px monospace';
  ctx.textAlign = 'center';
  for (let i = 0; i <= 7; i++) {
    const x = pad + i * step * 4;
    if (x <= w - pad) {
      ctx.fillText(String(i * 4), x, pad - 9);
      ctx.fillText(String(i * 4), x, h - pad + 18);
    }
  }

  // Subtle silkscreen corner title
  ctx.textAlign = 'left';
  ctx.font = '700 15px monospace';
  ctx.fillStyle = 'rgba(236, 253, 245, 0.42)';
  ctx.fillText('CIRCUITFORGE · LAB MAT 3D · LED-01', pad + 16, h - pad - 14);

  // Subtle flow arrows printed lightly on mat showing closed loop direction
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 7]);
  ctx.strokeRect(130, 148, w - 260, h - 296);
  ctx.setLineDash([]);

  return finalizeColorTexture(canvas, maxAnisotropy, 1, 1);
}

/**
 * Engraved top dial plate for the variable resistor (potentiometer).
 */
export function createPotentiometerDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#1E3A5F';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  // Arc ticks from -135 deg to +135 deg
  const steps = 10;
  for (let i = 0; i <= steps; i++) {
    const a = -Math.PI * 1.25 + (i / steps) * (Math.PI * 1.5);
    const r0 = 76;
    const r1 = i % 2 === 0 ? 96 : 88;
    ctx.strokeStyle = i === steps ? '#F59E0B' : '#E2E8F0';
    ctx.lineWidth = i % 2 === 0 ? 4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('MIN', 44, size - 24);
  ctx.fillText('MAX', size - 44, size - 24);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Battery side/top label texture showing DC polarity and 3D lab mark.
 */
export function createBatteryLabelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, w, h);

  // Accent amber band
  ctx.fillStyle = '#D97706';
  ctx.fillRect(0, 0, 120, h);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DC', 60, 125);
  ctx.font = 'bold 30px monospace';
  ctx.fillText('3–12V', 60, 168);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText('POWER LAB', 152, 108);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 22px monospace';
  ctx.fillText('REGULATED SOURCE', 152, 150);

  // Polarity badges
  ctx.fillStyle = '#EF4444';
  ctx.font = 'bold 34px monospace';
  ctx.fillText('+', 152, 206);
  ctx.fillStyle = '#38BDF8';
  ctx.fillText('−', 214, 206);

  return finalizeColorTexture(canvas, maxAnisotropy);
}

/**
 * Soft radial contact shadow sprite texture for grounding components on the green mat.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(6, 20, 14, 0.50)');
  grad.addColorStop(0.55, 'rgba(6, 20, 14, 0.20)');
  grad.addColorStop(1, 'rgba(6, 20, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft radial glow sprite texture used around the illuminated LED dome.
 */
export function createGlowSpriteTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.58)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.14)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
