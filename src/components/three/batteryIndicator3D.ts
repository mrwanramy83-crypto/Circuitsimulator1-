import * as THREE from 'three';
import { getHoleCoords } from '../../engine/breadboard';
import { evaluateBatteryIndicator, BatteryIndicatorStatus } from '../../engine/batteryIndicator';
import { BoardStyle, BreadboardComponent, ProtoBoardConfig, SimulationSnapshot } from '../../types/circuit';
import { BOARD_TOP_Y, svgToWorld } from './buildCircuit3D';

export interface BatteryIndicator3DHandle {
  compId: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  warnLedMat: THREE.MeshStandardMaterial;
  warnHaloMat: THREE.MeshBasicMaterial;
  okLedMat: THREE.MeshStandardMaterial;
  lastKey: string;
}

export interface BatteryIndicator3DSet {
  handles: Map<string, BatteryIndicator3DHandle>;
  dispose: () => void;
}

function drawBatteryScreen(
  ctx: CanvasRenderingContext2D,
  status: BatteryIndicatorStatus
): void {
  // Deep OLED panel backdrop
  ctx.fillStyle = '#060A13';
  ctx.fillRect(0, 0, 256, 128);

  // Outer digital bezel hairline
  ctx.strokeStyle = status.isLowPower
    ? '#EF4444'
    : status.connected
    ? '#06B6D4'
    : '#334155';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 120);

  // Header status bar
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 15px monospace';
  ctx.fillText('BATT MON', 14, 25);

  const badgeText =
    status.stateLabel === 'DISCONNECTED'
      ? 'NO REF'
      : status.stateLabel === 'REVERSE'
      ? 'REV POL!'
      : status.isLowPower
      ? 'LOW PWR!'
      : 'OK';
  const badgeColor = !status.connected
    ? '#64748B'
    : status.isLowPower
    ? '#EF4444'
    : '#10B981';

  ctx.fillStyle = badgeColor;
  ctx.textAlign = 'right';
  ctx.font = '700 16px monospace';
  ctx.fillText(badgeText, 240, 25);
  ctx.textAlign = 'left';

  // Primary large 7-segment-style digital voltage readout
  const readoutText = status.connected ? `${status.voltage!.toFixed(2)} V` : '--.-- V';
  ctx.fillStyle = !status.connected
    ? '#475569'
    : status.isLowPower
    ? '#FCA5A5'
    : '#38BDF8';
  ctx.font = '700 42px monospace';
  ctx.textAlign = 'center';
  ctx.fillText(readoutText, 128, 76);
  ctx.textAlign = 'left';

  // Battery Charge Bar Graph
  const barX = 16;
  const barY = 92;
  const barW = 192;
  const barH = 22;
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.strokeRect(barX, barY, barW, barH);
  // Battery terminal nub
  ctx.fillStyle = '#475569';
  ctx.fillRect(barX + barW, barY + 5, 6, barH - 10);

  const segCount = 10;
  const litSegs = status.connected
    ? Math.max(status.voltage! > 0.15 ? 1 : 0, Math.round((status.chargePct / 100) * segCount))
    : 0;
  const segW = (barW - 12 - (segCount - 1) * 3) / segCount;

  for (let i = 0; i < segCount; i++) {
    const sx = barX + 6 + i * (segW + 3);
    if (i < litSegs) {
      ctx.fillStyle = status.isLowPower
        ? '#EF4444'
        : status.chargePct < 55
        ? '#F59E0B'
        : '#10B981';
    } else {
      ctx.fillStyle = '#1E293B';
    }
    ctx.fillRect(sx, barY + 4, segW, barH - 8);
  }

  // Percentage readout beside bar
  ctx.fillStyle = status.connected ? '#E2E8F0' : '#475569';
  ctx.font = '700 15px monospace';
  ctx.textAlign = 'right';
  ctx.fillText(status.connected ? `${status.chargePct}%` : '--%', 244, 108);
  ctx.textAlign = 'left';
}

function tagTree(obj: THREE.Object3D, compId: string): void {
  obj.traverse((child) => {
    child.userData.compId = compId;
  });
}

export function attachBatteryIndicators3D(params: {
  circuitRoot: THREE.Group;
  components: BreadboardComponent[];
  snapshot: SimulationSnapshot;
  mergedBoards: boolean;
  protoConfig?: ProtoBoardConfig;
  boardStyle?: BoardStyle;
  totalSvgWidth: number;
  totalSvgHeight: number;
  maxAnisotropy: number;
}): BatteryIndicator3DSet {
  const {
    circuitRoot,
    components,
    snapshot,
    mergedBoards,
    protoConfig,
    boardStyle,
    totalSvgWidth,
    totalSvgHeight,
    maxAnisotropy,
  } = params;

  const disposables: Array<{ dispose: () => void }> = [];
  const handles = new Map<string, BatteryIndicator3DHandle>();
  const holeOpts = { mergedBoards, protoConfig, boardStyle };

  const indicatorComps = components.filter((c) => c.type === 'BATTERY_INDICATOR');
  if (indicatorComps.length === 0) {
    return { handles, dispose: () => undefined };
  }

  // Index top-level groups inside circuitRoot by compId
  const groupByCompId = new Map<string, THREE.Group>();
  for (const child of circuitRoot.children) {
    const cid = child.userData?.compId as string | undefined;
    if (cid && child instanceof THREE.Group) {
      groupByCompId.set(cid, child);
    }
  }

  const housingGeo = new THREE.BoxGeometry(1.18, 0.24, 0.72);
  const bezelGeo = new THREE.BoxGeometry(1.04, 0.05, 0.54);
  const screenGeo = new THREE.PlaneGeometry(0.84, 0.44);
  screenGeo.rotateX(-Math.PI / 2);
  const ledDomeGeo = new THREE.SphereGeometry(0.068, 14, 10);
  const ledHaloGeo = new THREE.CircleGeometry(0.14, 16);
  ledHaloGeo.rotateX(-Math.PI / 2);
  const okLedGeo = new THREE.BoxGeometry(0.07, 0.03, 0.05);
  const ringGeo = new THREE.RingGeometry(0.055, 0.095, 14);
  ringGeo.rotateX(-Math.PI / 2);

  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.48,
    metalness: 0.16,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.45,
  });
  const goldPadMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.28,
    metalness: 0.85,
  });

  disposables.push(
    housingGeo,
    bezelGeo,
    screenGeo,
    ledDomeGeo,
    ledHaloGeo,
    okLedGeo,
    ringGeo,
    housingMat,
    bezelMat,
    goldPadMat
  );

  for (const comp of indicatorComps) {
    const compGrp = groupByCompId.get(comp.id);
    if (!compGrp) continue;

    // Remove generic fallback cylinder from circuitRoot group while keeping leads & selection ring
    for (let i = compGrp.children.length - 1; i >= 0; i--) {
      const ch = compGrp.children[i];
      if (ch instanceof THREE.Mesh && ch.geometry instanceof THREE.CylinderGeometry) {
        compGrp.remove(ch);
      }
    }

    const pts = comp.pinHoles
      .map((h) => getHoleCoords(h, components, holeOpts))
      .filter((pt): pt is { x: number; y: number } => Boolean(pt))
      .map((pt) => svgToWorld(pt.x, pt.y, totalSvgWidth, totalSvgHeight));

    if (pts.length === 0) continue;
    const pPos = pts[0];
    const pNeg = pts[1] ?? pts[0];
    const cx = (pPos.x + pNeg.x) / 2;
    const cz = (pPos.z + pNeg.z) / 2;
    const yaw = -Math.atan2(pNeg.z - pPos.z, pNeg.x - pPos.x);

    const modGrp = new THREE.Group();
    modGrp.position.set(cx, BOARD_TOP_Y + 0.24, cz);
    modGrp.rotation.y = yaw;

    const housing = new THREE.Mesh(housingGeo, housingMat);
    housing.castShadow = true;
    housing.receiveShadow = true;

    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    bezel.position.set(0, 0.13, 0);

    // Canvas digital screen texture
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(4, maxAnisotropy);
    const screenMat = new THREE.MeshBasicMaterial({ map: texture });
    disposables.push(texture, screenMat);

    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.set(-0.04, 0.16, 0);

    // Low-Power Warning LED (Red) + Bloom Halo
    const warnLedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0,
      roughness: 0.2,
      metalness: 0.05,
    });
    const warnHaloMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const okLedMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x10b981,
      emissiveIntensity: 0,
      roughness: 0.25,
    });
    disposables.push(warnLedMat, warnHaloMat, okLedMat);

    const warnLed = new THREE.Mesh(ledDomeGeo, warnLedMat);
    warnLed.position.set(0.45, 0.175, -0.14);

    const warnHalo = new THREE.Mesh(ledHaloGeo, warnHaloMat);
    warnHalo.position.set(0.45, 0.165, -0.14);

    const okLed = new THREE.Mesh(okLedGeo, okLedMat);
    okLed.position.set(0.45, 0.162, 0.14);

    // Gold terminal pad rings marking V+ and GND pins
    const padPos = new THREE.Mesh(ringGeo, goldPadMat);
    padPos.position.set(-0.46, 0.125, 0.26);
    const padNeg = new THREE.Mesh(ringGeo, goldPadMat);
    padNeg.position.set(0.46, 0.125, 0.26);

    modGrp.add(housing, bezel, screen, warnLed, warnHalo, okLed, padPos, padNeg);
    tagTree(modGrp, comp.id);
    compGrp.add(modGrp);

    const handle: BatteryIndicator3DHandle = {
      compId: comp.id,
      canvas,
      ctx,
      texture,
      warnLedMat,
      warnHaloMat,
      okLedMat,
      lastKey: '',
    };
    handles.set(comp.id, handle);

    const initialStatus = evaluateBatteryIndicator(comp, snapshot);
    drawBatteryScreen(ctx, initialStatus);
    texture.needsUpdate = true;
    handle.lastKey = `${initialStatus.formattedVoltage}:${initialStatus.stateLabel}:${initialStatus.chargePct}`;
  }

  return {
    handles,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function updateBatteryIndicators3D(
  set: BatteryIndicator3DSet | null,
  components: BreadboardComponent[],
  snapshot: SimulationSnapshot,
  timeMs: number
): void {
  if (!set || set.handles.size === 0) return;

  for (const comp of components) {
    if (comp.type !== 'BATTERY_INDICATOR') continue;
    const h = set.handles.get(comp.id);
    if (!h) continue;

    const status = evaluateBatteryIndicator(comp, snapshot);
    const key = `${status.formattedVoltage}:${status.stateLabel}:${status.chargePct}:${status.thresholdV}`;
    if (h.lastKey !== key) {
      h.lastKey = key;
      drawBatteryScreen(h.ctx, status);
      h.texture.needsUpdate = true;
    }

    if (status.isLowPower) {
      const pulse = 0.65 + 0.35 * Math.sin(timeMs * 0.009);
      h.warnLedMat.color.setHex(0xef4444);
      h.warnLedMat.emissive.setHex(0xef4444);
      h.warnLedMat.emissiveIntensity = 1.65 + pulse * 1.1;
      h.warnHaloMat.opacity = 0.22 + pulse * 0.26;
      h.okLedMat.emissiveIntensity = 0;
    } else if (status.connected) {
      h.warnLedMat.color.setHex(0x451a1a);
      h.warnLedMat.emissiveIntensity = 0.02;
      h.warnHaloMat.opacity = 0;
      h.okLedMat.emissiveIntensity = 1.4;
    } else {
      h.warnLedMat.color.setHex(0x334155);
      h.warnLedMat.emissiveIntensity = 0;
      h.warnHaloMat.opacity = 0;
      h.okLedMat.emissiveIntensity = 0;
    }
  }
}
