import * as THREE from 'three';
import { finalizeSharedTexture } from '../three/sharedPbrLibrary';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  rx = 1,
  ry = 1
): THREE.CanvasTexture {
  return finalizeSharedTexture(canvas, maxAniso, rx, ry, false);
}

/** Cool neutral grey studio grid floor texture. */
export function createStudioGreyGridTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E8ECF1';
  ctx.fillRect(0, 0, size, size);

  const minor = size / 8;
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.14)';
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

  ctx.strokeStyle = 'rgba(71, 85, 105, 0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  return finalizeTexture(canvas, maxAniso, 12, 12);
}

/** Arduino Uno R3 top silkscreen texture (original CircuitForge design). */
export function createUnoTopTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Classic teal-cyan solder mask
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#007C84');
  grad.addColorStop(0.55, '#016B73');
  grad.addColorStop(1, '#025E66');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative copper traces beneath solder mask
  ctx.strokeStyle = 'rgba(20, 160, 170, 0.35)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 14; i++) {
    const x = 340 + i * 38;
    ctx.beginPath();
    ctx.moveTo(x, 86);
    ctx.lineTo(x, 220 + (i % 3) * 18);
    ctx.lineTo(x - 16, 260 + (i % 3) * 18);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const x = 590 + i * 44;
    ctx.beginPath();
    ctx.moveTo(x, h - 86);
    ctx.lineTo(x, h - 205);
    ctx.stroke();
  }

  // White silkscreen border
  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Branding silkscreen (original text)
  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UNO R3', 565, 255);
  ctx.font = '600 22px monospace';
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  ctx.fillText('CIRCUITFORGE LAB', 565, 290);

  // Digital header labels
  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.fillText('DIGITAL (PWM ~)', 610, 108);
  const dLabels = ['13', '12', '11~', '10~', '9~', '8', '7', '6~', '5~', '4', '3~', '2', 'TX1', 'RX0'];
  dLabels.forEach((lbl, i) => {
    const x = 285 + i * 48;
    ctx.font = 'bold 17px monospace';
    ctx.fillText(lbl, x, 76);
  });

  // Power & Analog header labels
  ctx.font = 'bold 18px monospace';
  ctx.fillText('POWER', 380, h - 104);
  const pLabels = ['3.3V', '5V', 'GND', 'GND', 'VIN'];
  pLabels.forEach((lbl, i) => {
    ctx.font = 'bold 15px monospace';
    ctx.fillText(lbl, 290 + i * 50, h - 66);
  });

  ctx.font = 'bold 18px monospace';
  ctx.fillText('ANALOG IN', 760, h - 104);
  const aLabels = ['A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  aLabels.forEach((lbl, i) => {
    ctx.font = 'bold 16px monospace';
    ctx.fillText(lbl, 635 + i * 52, h - 66);
  });

  // Status LED labels
  ctx.textAlign = 'left';
  ctx.font = 'bold 17px monospace';
  ctx.fillText('ON', 835, 390);
  ctx.fillText('L', 355, 195);
  ctx.fillText('TX', 355, 232);
  ctx.fillText('RX', 355, 269);

  // Mounting hole white rings
  const holes: Array<[number, number]> = [
    [60, 70],
    [w - 60, 70],
    [w - 60, h - 70],
    [180, h - 70],
  ];
  holes.forEach(([hx, hy]) => {
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(hx, hy, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  return finalizeTexture(canvas, maxAniso);
}

/** Arduino Uno R3 bottom copper/solder mask texture for Bottom View inspection. */
export function createUnoBottomTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#015860';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Solder pads matrix under DIP-28 socket
  ctx.fillStyle = '#D9B664';
  for (let i = 0; i < 14; i++) {
    const x = 440 + i * 32;
    ctx.beginPath();
    ctx.arc(x, 420, 7, 0, Math.PI * 2);
    ctx.arc(x, 515, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Header solder pads top & bottom
  for (let i = 0; i < 14; i++) {
    const x = 285 + i * 48;
    ctx.beginPath();
    ctx.arc(x, 48, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 11; i++) {
    const x = 290 + i * 56;
    ctx.beginPath();
    ctx.arc(x, h - 48, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(w / 2, h / 2 - 40);
  ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('UNO R3 · BOTTOM COPPER', 0, 0);
  ctx.font = '600 22px monospace';
  ctx.fillText('CIRCUITFORGE VIRTUAL LAB', 0, 38);
  ctx.restore();

  return finalizeTexture(canvas, maxAniso);
}

/** ATmega328P IC package engraved top texture. */
export function createAtmegaTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 160;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181C22';
  ctx.fillRect(0, 0, w, h);

  // Pin-1 notch semicircle
  ctx.fillStyle = '#2B313B';
  ctx.beginPath();
  ctx.arc(0, h / 2, 26, -Math.PI / 2, Math.PI / 2);
  ctx.fill();

  ctx.fillStyle = '#CBD5E1';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ATMEGA328P-PU', w / 2, 74);
  ctx.font = '600 22px monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('16 MHz · DIP-28', w / 2, 114);

  return finalizeTexture(canvas, maxAniso);
}

/** Potentiometer dial face texture (0–1023 ADC). */
export function createKnobDialTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size / 2;

  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI * 1.25 + (i / 10) * (Math.PI * 1.5);
    const r0 = 76;
    const r1 = i % 2 === 0 ? 98 : 88;
    ctx.strokeStyle = i === 10 ? '#F59E0B' : '#E2E8F0';
    ctx.lineWidth = i % 2 === 0 ? 4 : 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    ctx.lineTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    ctx.stroke();
  }

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('0', 46, size - 26);
  ctx.fillText('1023', size - 48, size - 26);

  return finalizeTexture(canvas, maxAniso);
}

/** Soft radial contact shadow sprite texture. */
export function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(15, 23, 42, 0.36)');
  g.addColorStop(0.55, 'rgba(15, 23, 42, 0.14)');
  g.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Linear bump map matching Uno R3 etched copper traces, fiberglass weave & pad relief. */
export function createUnoBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#404040';
  ctx.fillRect(0, 0, w, h);

  // Tactile FR4 fiberglass weave relief
  ctx.fillStyle = '#5a5a5a';
  for (let y = 0; y < h; y += 6) {
    for (let x = (y % 12 === 0 ? 0 : 3); x < w; x += 6) {
      ctx.fillRect(x, y, 3, 2);
    }
  }

  // Strongly raised etched copper traces beneath solder mask
  ctx.strokeStyle = '#ececec';
  ctx.lineWidth = 7;
  for (let i = 0; i < 14; i++) {
    const x = 340 + i * 38;
    ctx.beginPath();
    ctx.moveTo(x, 86);
    ctx.lineTo(x, 220 + (i % 3) * 18);
    ctx.lineTo(x - 16, 260 + (i % 3) * 18);
    ctx.stroke();
  }
  for (let i = 0; i < 6; i++) {
    const x = 590 + i * 44;
    ctx.beginPath();
    ctx.moveTo(x, h - 86);
    ctx.lineTo(x, h - 205);
    ctx.stroke();
  }

  // Raised white silkscreen border frame
  ctx.strokeStyle = '#d4d4d4';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Raised solder pad rings at mounting holes
  [
    [60, 70],
    [w - 60, 70],
    [w - 60, h - 70],
    [180, h - 70],
  ].forEach(([hx, hy]) => {
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath();
    ctx.arc(hx, hy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#181818';
    ctx.beginPath();
    ctx.arc(hx, hy, 12, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Linear brushed aluminum bump map for USB shields, capacitor cans, and crystals. */
export function createBrushedAluminumBumpTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y++) {
    const v = 96 + ((y * 53) % 64);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, w, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = Math.max(1, maxAniso);
  tex.needsUpdate = true;
  return tex;
}

/** Printed side decal texture for SG90 micro servo. */
export function createServoLabelTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1D4ED8';
  ctx.fillRect(0, 0, w, h);

  // Crisp glossy white badge border
  ctx.strokeStyle = '#E0F2FE';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SG90', w / 2, 58);

  ctx.fillStyle = '#BAE6FD';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('MICRO SERVO 9g', w / 2, 86);
  ctx.font = '600 13px monospace';
  ctx.fillText('4.8V – 6.0V · 180°', w / 2, 108);

  return finalizeTexture(canvas, maxAniso);
}

/** Silkscreen breakout PCB texture for 10kΩ potentiometer module. */
export function createPotPcbTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F4C5C';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('GND', 22, 62);
  ctx.fillText('SIG', 22, 134);
  ctx.fillText('VCC', 22, 206);

  ctx.textAlign = 'center';
  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText('10kΩ POT', w / 2 + 12, 240);

  return finalizeTexture(canvas, maxAniso);
}
