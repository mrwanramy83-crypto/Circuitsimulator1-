import * as THREE from 'three';
import { getHoleCoords } from '../../engine/breadboard';
import {
  BoardStyle,
  BreadboardComponent,
  FreqCounterEvalState,
  ProtoBoardConfig,
  SimulationSnapshot,
} from '../../types/circuit';
import { BOARD_TOP_Y, svgToWorld } from './buildCircuit3D';

export interface FreqCounter3DHandle {
  compId: string;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  pulseLedMat: THREE.MeshStandardMaterial;
  pulseHaloMat: THREE.MeshBasicMaterial;
  lastKey: string;
}

export interface FreqCounter3DSet {
  handles: Map<string, FreqCounter3DHandle>;
  dispose: () => void;
}

function drawFreqScreen(
  ctx: CanvasRenderingContext2D,
  st: FreqCounterEvalState | undefined
): void {
  ctx.fillStyle = '#050814';
  ctx.fillRect(0, 0, 256, 128);

  const state = st?.signalState ?? 'FLOATING';
  const borderCol =
    state === 'OSCILLATING'
      ? '#A855F7'
      : state === 'STATIC_HIGH'
      ? '#EF4444'
      : state === 'STATIC_LOW'
      ? '#38BDF8'
      : '#334155';

  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 120);

  // Header
  ctx.fillStyle = '#94A3B8';
  ctx.font = '700 14px monospace';
  ctx.textAlign = 'left';
  ctx.fillText('FREQ COUNTER', 12, 24);

  const badge =
    state === 'OSCILLATING'
      ? 'LOCKED'
      : state === 'STATIC_HIGH'
      ? 'HI DC'
      : state === 'STATIC_LOW'
      ? 'LO DC'
      : 'NO SIG';
  const badgeCol =
    state === 'OSCILLATING'
      ? '#C084FC'
      : state === 'STATIC_HIGH'
      ? '#F87171'
      : state === 'STATIC_LOW'
      ? '#38BDF8'
      : '#64748B';

  ctx.fillStyle = badgeCol;
  ctx.textAlign = 'right';
  ctx.font = '700 14px monospace';
  ctx.fillText(badge, 242, 24);

  // Main Frequency Readout
  const mainText = st ? st.formattedFreq : '--- Hz';
  ctx.fillStyle = state === 'OSCILLATING' ? '#E9D5FF' : state === 'FLOATING' ? '#475569' : '#CBD5E1';
  ctx.textAlign = 'center';
  ctx.font = mainText.length > 10 ? '700 30px monospace' : '700 36px monospace';
  ctx.fillText(mainText, 128, 74);

  // Footer telemetry bar
  ctx.strokeStyle = '#1E293B';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(12, 92);
  ctx.lineTo(244, 92);
  ctx.stroke();

  const dutyStr = st?.dutyCyclePct !== null && st?.dutyCyclePct !== undefined ? `D:${st.dutyCyclePct}%` : 'D:--%';
  const edgeStr = `EDG:${st?.edgeCount ?? 0}`;
  const trigStr = `T:${(st?.triggerV ?? 2.0).toFixed(1)}V`;

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(dutyStr, 12, 113);
  ctx.textAlign = 'center';
  ctx.fillText(edgeStr, 134, 113);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#38BDF8';
  ctx.fillText(trigStr, 244, 113);
  ctx.textAlign = 'left';
}

function makeRoundedBodyGeo(w: number, d: number, thickness: number, r = 0.08): THREE.ExtrudeGeometry {
  const hw = w / 2 - r;
  const hd = d / 2 - r;
  const s = new THREE.Shape();
  s.moveTo(-hw, -d / 2);
  s.lineTo(hw, -d / 2);
  s.quadraticCurveTo(w / 2, -d / 2, w / 2, -hd);
  s.lineTo(w / 2, hd);
  s.quadraticCurveTo(w / 2, d / 2, hw, d / 2);
  s.lineTo(-hw, d / 2);
  s.quadraticCurveTo(-w / 2, d / 2, -w / 2, hd);
  s.lineTo(-w / 2, -hd);
  s.quadraticCurveTo(-w / 2, -d / 2, -hw, -d / 2);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function tagTree(obj: THREE.Object3D, compId: string): void {
  obj.traverse((child) => {
    child.userData.compId = compId;
  });
}

export function attachFreqCounters3D(params: {
  circuitRoot: THREE.Group;
  components: BreadboardComponent[];
  snapshot: SimulationSnapshot;
  mergedBoards: boolean;
  protoConfig?: ProtoBoardConfig;
  boardStyle?: BoardStyle;
  totalSvgWidth: number;
  totalSvgHeight: number;
  maxAnisotropy: number;
}): FreqCounter3DSet {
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
  const handles = new Map<string, FreqCounter3DHandle>();
  const holeOpts = { mergedBoards, protoConfig, boardStyle };

  const probeComps = components.filter((c) => c.type === 'FREQ_COUNTER');
  if (probeComps.length === 0) {
    return { handles, dispose: () => undefined };
  }

  const groupByCompId = new Map<string, THREE.Group>();
  for (const child of circuitRoot.children) {
    const cid = child.userData?.compId as string | undefined;
    if (cid && child instanceof THREE.Group) {
      groupByCompId.set(cid, child);
    }
  }

  // Shared procedural geometries for the composite probe assembly
  const tipGeo = new THREE.ConeGeometry(0.036, 0.32, 12);
  tipGeo.rotateX(Math.PI);
  const collarGeo = new THREE.CylinderGeometry(0.068, 0.052, 0.22, 14);
  const housingGeo = makeRoundedBodyGeo(0.56, 1.32, 0.16, 0.09);
  const bezelGeo = makeRoundedBodyGeo(0.46, 0.84, 0.04, 0.05);
  const screenGeo = new THREE.PlaneGeometry(0.40, 0.72);
  screenGeo.rotateX(-Math.PI / 2);
  // Orient canvas horizontal text cleanly across probe face
  screenGeo.rotateY(Math.PI / 2);
  const ledDomeGeo = new THREE.SphereGeometry(0.052, 12, 10);
  const haloGeo = new THREE.CircleGeometry(0.11, 16);
  haloGeo.rotateX(-Math.PI / 2);
  const bootGeo = new THREE.CylinderGeometry(0.048, 0.064, 0.20, 10);

  const goldPogoMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    roughness: 0.22,
    metalness: 0.92,
  });
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.50,
    metalness: 0.14,
  });
  const bezelMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.24,
    metalness: 0.68,
  });
  const strainMat = new THREE.MeshStandardMaterial({
    color: 0x7e22ce,
    roughness: 0.42,
    metalness: 0.12,
  });

  disposables.push(
    tipGeo,
    collarGeo,
    housingGeo,
    bezelGeo,
    screenGeo,
    ledDomeGeo,
    haloGeo,
    bootGeo,
    goldPogoMat,
    bodyMat,
    bezelMat,
    strainMat
  );

  for (const comp of probeComps) {
    const compGrp = groupByCompId.get(comp.id);
    if (!compGrp) continue;

    // Remove fallback probe meshes so we mount our composite digital probe (keep RingGeometry selection indicator)
    for (let i = compGrp.children.length - 1; i >= 0; i--) {
      const ch = compGrp.children[i];
      if (ch instanceof THREE.Mesh && !(ch.geometry instanceof THREE.RingGeometry)) {
        compGrp.remove(ch);
      }
    }

    const ptSvg = getHoleCoords(comp.pinHoles[0] ?? comp.anchorHole, components, holeOpts);
    if (!ptSvg) continue;
    const p = svgToWorld(ptSvg.x, ptSvg.y, totalSvgWidth, totalSvgHeight);

    const rootGrp = new THREE.Group();
    rootGrp.position.set(p.x, BOARD_TOP_Y, p.z);

    // Part 1: Spring-loaded gold pogo tip & knurled collar seated vertically in hole
    const tip = new THREE.Mesh(tipGeo, goldPogoMat);
    tip.position.set(0, 0.14, 0);
    const collar = new THREE.Mesh(collarGeo, goldPogoMat);
    collar.position.set(0, 0.36, 0);
    collar.castShadow = true;

    // Angled wand pivot mounted above collar
    const wandGrp = new THREE.Group();
    wandGrp.position.set(0.06, 0.48, 0);
    wandGrp.rotation.z = -0.34;
    wandGrp.rotation.y = 0.28;

    // Part 2: Ergonomic beveled polymer housing
    const housing = new THREE.Mesh(housingGeo, bodyMat);
    housing.position.set(0, 0.56, 0);
    housing.rotation.x = Math.PI / 2;
    housing.castShadow = true;
    housing.receiveShadow = true;

    // Part 3: Brushed anodized metallic screen bezel
    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    bezel.position.set(0, 0.62, 0.085);
    bezel.rotation.x = Math.PI / 2;

    // Part 4: Procedural OLED Digital Readout CanvasTexture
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
    screen.position.set(0, 0.62, 0.114);
    screen.rotation.x = Math.PI / 2;

    // Part 5: Synchronized Pulse Activity LED + Glow Halo
    const pulseLedMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0xa855f7,
      emissiveIntensity: 0,
      roughness: 0.2,
      metalness: 0.05,
    });
    const pulseHaloMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    disposables.push(pulseLedMat, pulseHaloMat);

    const pulseLed = new THREE.Mesh(ledDomeGeo, pulseLedMat);
    pulseLed.position.set(0, 0.15, 0.105);
    const pulseHalo = new THREE.Mesh(haloGeo, pulseHaloMat);
    pulseHalo.position.set(0, 0.15, 0.112);
    pulseHalo.rotation.x = Math.PI / 2;

    // Part 6: Strain relief boot & coaxial BNC bench cable
    const boot = new THREE.Mesh(bootGeo, strainMat);
    boot.position.set(0, 1.26, 0);

    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.34, 0),
      new THREE.Vector3(0.45, 1.72, 0.22),
      new THREE.Vector3(1.25, 1.15, 0.55),
      new THREE.Vector3(1.85, 0.12, 0.85),
    ]);
    const cableGeo = new THREE.TubeGeometry(cableCurve, 16, 0.030, 8, false);
    disposables.push(cableGeo);
    const cable = new THREE.Mesh(cableGeo, strainMat);

    wandGrp.add(housing, bezel, screen, pulseLed, pulseHalo, boot, cable);
    rootGrp.add(tip, collar, wandGrp);
    tagTree(rootGrp, comp.id);
    compGrp.add(rootGrp);

    const st = snapshot.freqCounters?.[comp.id];
    drawFreqScreen(ctx, st);
    texture.needsUpdate = true;

    handles.set(comp.id, {
      compId: comp.id,
      canvas,
      ctx,
      texture,
      pulseLedMat,
      pulseHaloMat,
      lastKey: st
        ? `${st.formattedFreq}:${st.signalState}:${st.dutyCyclePct}:${st.edgeCount}:${st.triggerV}`
        : 'init',
    });
  }

  return {
    handles,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function updateFreqCounters3D(
  set: FreqCounter3DSet | null,
  components: BreadboardComponent[],
  snapshot: SimulationSnapshot,
  timeMs: number
): void {
  if (!set || set.handles.size === 0) return;

  for (const comp of components) {
    if (comp.type !== 'FREQ_COUNTER') continue;
    const h = set.handles.get(comp.id);
    if (!h) continue;

    const st = snapshot.freqCounters?.[comp.id];
    const key = st
      ? `${st.formattedFreq}:${st.signalState}:${st.dutyCyclePct}:${st.edgeCount}:${st.triggerV}`
      : 'empty';

    if (h.lastKey !== key) {
      h.lastKey = key;
      drawFreqScreen(h.ctx, st);
      h.texture.needsUpdate = true;
    }

    if (st?.signalState === 'OSCILLATING') {
      const rate = Math.min(18, Math.max(2, st.frequencyHz));
      const blink = 0.45 + 0.55 * Math.sin((timeMs / 1000) * Math.PI * 2 * Math.min(8, rate * 0.5));
      const intensity = st.pulseFlash ? 2.8 : 0.95 + blink * 1.1;
      h.pulseLedMat.color.setHex(0xc084fc);
      h.pulseLedMat.emissive.setHex(0xa855f7);
      h.pulseLedMat.emissiveIntensity = intensity;
      h.pulseHaloMat.opacity = st.pulseFlash ? 0.48 : 0.16 + blink * 0.18;
    } else if (st?.signalState === 'STATIC_HIGH') {
      h.pulseLedMat.color.setHex(0xef4444);
      h.pulseLedMat.emissive.setHex(0xef4444);
      h.pulseLedMat.emissiveIntensity = 1.1;
      h.pulseHaloMat.opacity = 0.12;
    } else if (st?.signalState === 'STATIC_LOW') {
      h.pulseLedMat.color.setHex(0x38bdf8);
      h.pulseLedMat.emissive.setHex(0x0284c7);
      h.pulseLedMat.emissiveIntensity = 0.65;
      h.pulseHaloMat.opacity = 0.06;
    } else {
      h.pulseLedMat.color.setHex(0x334155);
      h.pulseLedMat.emissiveIntensity = 0;
      h.pulseHaloMat.opacity = 0;
    }
  }
}
