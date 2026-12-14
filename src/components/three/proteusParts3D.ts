import * as THREE from 'three';
import { getHoleCoords } from '../../engine/breadboard';
import {
  BoardStyle,
  BreadboardComponent,
  ProtoBoardConfig,
  SimulationSnapshot,
} from '../../types/circuit';
import {
  BOARD_TOP_Y,
  buildStampedDipLeg,
  createDipPackageGeo,
  createRoundedBoxGeo,
  svgToWorld,
} from './buildCircuit3D';

export interface Proteus3DBarHandle {
  compId: string;
  segMats: THREE.MeshStandardMaterial[];
  colorMode: string;
  lastKey: string;
}

export interface Proteus3DFuseHandle {
  compId: string;
  filamentMesh: THREE.Mesh;
  filamentMat: THREE.MeshStandardMaterial;
  lastBlown: boolean;
}

export interface Proteus3DCrystalHandle {
  compId: string;
  glowRingMat: THREE.MeshBasicMaterial;
}

export interface ProteusParts3DSet {
  barHandles: Map<string, Proteus3DBarHandle>;
  fuseHandles: Map<string, Proteus3DFuseHandle>;
  crystalHandles: Map<string, Proteus3DCrystalHandle>;
  dispose: () => void;
}

const PROTEUS_SPECIAL_TYPES = new Set([
  'TRANSISTOR_NPN',
  'TRANSISTOR_PNP',
  'MOSFET_N',
  'SCR_TRIAC',
  'BRIDGE_RECTIFIER',
  'FUSE_GLASS',
  'CRYSTAL_16MHZ',
  'SCREW_TERMINAL_2P',
  'IC_TL072',
  'IC_LM386',
  'IC_MAX232',
  'IC_PCF8574',
  'IC_ATTINY85',
  'BARGRAPH_10SEG',
  'SENSOR_ACS712',
]);

function tagTree(obj: THREE.Object3D, compId: string): void {
  obj.traverse((child) => {
    child.userData.compId = compId;
  });
}

function makeEtchedTopTexture(
  title: string,
  subtitle: string,
  bgHex = '#1E222A',
  fgHex = '#E5E7EB',
  _accentHex = '#94A3B8',
  maxAnisotropy = 4,
  drawBorder = false,
  showPin1Dimple = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 256);

  if (drawBorder) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 496, 240);
  }

  if (showPin1Dimple) {
    ctx.fillStyle = '#12151B';
    ctx.beginPath();
    ctx.arc(52, 200, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.fillStyle = fgHex;
  ctx.font = '700 46px "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, showPin1Dimple ? 266 : 256, 98);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 26px monospace';
  ctx.fillText(subtitle, showPin1Dimple ? 266 : 256, 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  return tex;
}

function getBarColorHex(idx: number, mode: string): number {
  if (mode === 'green') return 0x22c55e;
  if (mode === 'red') return 0xef4444;
  if (mode === 'cyan') return 0x06b6d4;
  if (idx < 5) return 0x22c55e;
  if (idx < 8) return 0xf59e0b;
  return 0xef4444;
}

export function attachProteusParts3D(params: {
  circuitRoot: THREE.Group;
  components: BreadboardComponent[];
  snapshot: SimulationSnapshot;
  mergedBoards: boolean;
  protoConfig?: ProtoBoardConfig;
  boardStyle?: BoardStyle;
  totalSvgWidth: number;
  totalSvgHeight: number;
  maxAnisotropy: number;
}): ProteusParts3DSet {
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
  const barHandles = new Map<string, Proteus3DBarHandle>();
  const fuseHandles = new Map<string, Proteus3DFuseHandle>();
  const crystalHandles = new Map<string, Proteus3DCrystalHandle>();
  const holeOpts = { mergedBoards, protoConfig, boardStyle };

  const specialComps = components.filter((c) => PROTEUS_SPECIAL_TYPES.has(c.type));
  if (specialComps.length === 0) {
    return { barHandles, fuseHandles, crystalHandles, dispose: () => undefined };
  }

  const groupByCompId = new Map<string, THREE.Group>();
  for (const child of circuitRoot.children) {
    const cid = child.userData?.compId as string | undefined;
    if (cid && child instanceof THREE.Group) {
      groupByCompId.set(cid, child);
    }
  }

  const epoxyMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45, metalness: 0.14 });
  const aluminumMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.25, metalness: 0.88 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.82 });
  const greenBlockMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.42, metalness: 0.08 });
  const bluePcbMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4, metalness: 0.15 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xe0f2fe,
    roughness: 0.12,
    metalness: 0.05,
    transmission: 0.72,
    transparent: true,
    opacity: 0.62,
  });

  disposables.push(epoxyMat, aluminumMat, brassMat, greenBlockMat, bluePcbMat, glassMat);

  for (const comp of specialComps) {
    const compGrp = groupByCompId.get(comp.id);
    if (!compGrp) continue;

    const pts = comp.pinHoles
      .map((h) => getHoleCoords(h, components, holeOpts))
      .filter((pt): pt is { x: number; y: number } => Boolean(pt))
      .map((pt) => svgToWorld(pt.x, pt.y, totalSvgWidth, totalSvgHeight));
    if (pts.length === 0) continue;

    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;

    // Preserve leads / selection ring, clear generic placeholder body cylinders or plain boxes
    for (let i = compGrp.children.length - 1; i >= 0; i--) {
      const ch = compGrp.children[i];
      if (
        ch instanceof THREE.Mesh &&
        (ch.geometry instanceof THREE.CylinderGeometry || ch.geometry instanceof THREE.BoxGeometry)
      ) {
        // Keep vertical small metal pins touching holes; remove bulky horizontal/body meshes
        if (ch.position.y > BOARD_TOP_Y + 0.08 || comp.type === 'BARGRAPH_10SEG' || comp.type === 'BRIDGE_RECTIFIER') {
          compGrp.remove(ch);
        }
      }
    }

    if (comp.type === 'TRANSISTOR_NPN' || comp.type === 'TRANSISTOR_PNP') {
      // TO-92 D-shaped flat-face package
      const yaw =
        pts.length >= 2 ? -Math.atan2(pts[pts.length - 1].z - pts[0].z, pts[pts.length - 1].x - pts[0].x) : 0;
      const g = new THREE.Group();
      g.position.set(cx, BOARD_TOP_Y + 0.34, cz);
      g.rotation.y = yaw;

      const bodyGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.36, 16, 1, false, 0, Math.PI);
      const body = new THREE.Mesh(bodyGeo, epoxyMat);
      body.castShadow = true;
      const flatGeo = new THREE.BoxGeometry(0.36, 0.36, 0.08);
      const flat = new THREE.Mesh(flatGeo, epoxyMat);
      flat.position.z = 0.04;
      const labelTex = makeEtchedTopTexture(
        comp.type === 'TRANSISTOR_NPN' ? '2N2222' : '2N3906',
        comp.type === 'TRANSISTOR_NPN' ? 'NPN EBC' : 'PNP EBC',
        '#111827',
        '#F8FAFC',
        comp.type === 'TRANSISTOR_NPN' ? '#06B6D4' : '#EC4899',
        maxAnisotropy
      );
      const faceMat = new THREE.MeshBasicMaterial({ map: labelTex });
      const faceGeo = new THREE.PlaneGeometry(0.32, 0.24);
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.z = 0.085;
      disposables.push(bodyGeo, flatGeo, labelTex, faceMat, faceGeo);

      g.add(body, flat, face);
      tagTree(g, comp.id);
      compGrp.add(g);
    } else if (comp.type === 'MOSFET_N' || comp.type === 'SCR_TRIAC') {
      // TO-220 package with brushed aluminum heatsink tab + mounting hole
      const yaw =
        pts.length >= 2 ? -Math.atan2(pts[pts.length - 1].z - pts[0].z, pts[pts.length - 1].x - pts[0].x) : 0;
      const g = new THREE.Group();
      g.position.set(cx, BOARD_TOP_Y + 0.48, cz);
      g.rotation.y = yaw;

      const bodyGeo = new THREE.BoxGeometry(0.68, 0.54, 0.26);
      const tabGeo = new THREE.BoxGeometry(0.66, 0.42, 0.08);
      const holeGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.11, 14);
      holeGeo.rotateX(Math.PI / 2);

      const body = new THREE.Mesh(bodyGeo, epoxyMat);
      body.castShadow = true;
      const tab = new THREE.Mesh(tabGeo, aluminumMat);
      tab.position.set(0, 0.42, -0.09);
      const hole = new THREE.Mesh(holeGeo, epoxyMat);
      hole.position.set(0, 0.48, -0.09);

      const labelTex = makeEtchedTopTexture(
        comp.type === 'MOSFET_N' ? 'IRF540N' : 'BT136',
        comp.type === 'MOSFET_N' ? 'G  D  S' : 'MT1 MT2 G',
        '#111827',
        '#F8FAFC',
        '#F59E0B',
        maxAnisotropy
      );
      const faceMat = new THREE.MeshBasicMaterial({ map: labelTex });
      const faceGeo = new THREE.PlaneGeometry(0.62, 0.42);
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.z = 0.135;
      disposables.push(bodyGeo, tabGeo, holeGeo, labelTex, faceMat, faceGeo);

      g.add(body, tab, hole, face);
      tagTree(g, comp.id);
      compGrp.add(g);
    } else if (comp.type === 'FUSE_GLASS' && pts.length >= 2) {
      // 5x20mm cartridge glass fuse spanning between pts[0] & pts[1]
      const p0 = pts[0];
      const p1 = pts[1];
      const dist = p0.distanceTo(p1);
      const yaw = -Math.atan2(p1.z - p0.z, p1.x - p0.x);
      const g = new THREE.Group();
      g.position.set(cx, BOARD_TOP_Y + 0.28, cz);
      g.rotation.y = yaw;

      const tubeLen = Math.max(0.75, dist * 0.85);
      const tubeGeo = new THREE.CylinderGeometry(0.14, 0.14, tubeLen * 0.65, 16);
      tubeGeo.rotateZ(Math.PI / 2);
      const capGeo = new THREE.CylinderGeometry(0.155, 0.155, tubeLen * 0.18, 16);
      capGeo.rotateZ(Math.PI / 2);
      const filGeo = new THREE.CylinderGeometry(0.018, 0.018, tubeLen * 0.66, 8);
      filGeo.rotateZ(Math.PI / 2);
      const filMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.25,
        metalness: 0.7,
        roughness: 0.2,
      });

      const tube = new THREE.Mesh(tubeGeo, glassMat);
      const capL = new THREE.Mesh(capGeo, aluminumMat);
      capL.position.x = -tubeLen * 0.4;
      const capR = new THREE.Mesh(capGeo, aluminumMat);
      capR.position.x = tubeLen * 0.4;
      const filamentMesh = new THREE.Mesh(filGeo, filMat);

      disposables.push(tubeGeo, capGeo, filGeo, filMat);
      g.add(tube, capL, capR, filamentMesh);
      tagTree(g, comp.id);
      compGrp.add(g);

      fuseHandles.set(comp.id, {
        compId: comp.id,
        filamentMesh,
        filamentMat: filMat,
        lastBlown: Boolean(comp.props.fuseBlown),
      });
    } else if (comp.type === 'CRYSTAL_16MHZ' && pts.length >= 2) {
      const p0 = pts[0];
      const p1 = pts[1];
      const yaw = -Math.atan2(p1.z - p0.z, p1.x - p0.x);
      const g = new THREE.Group();
      g.position.set(cx, BOARD_TOP_Y + 0.3, cz);
      g.rotation.y = yaw;

      const bodyGeo = new THREE.CapsuleGeometry(0.16, 0.36, 8, 14);
      bodyGeo.rotateZ(Math.PI / 2);
      const body = new THREE.Mesh(bodyGeo, aluminumMat);
      body.scale.set(1, 1.3, 0.55);
      body.castShadow = true;

      const labelTex = makeEtchedTopTexture(
        `${comp.props.crystalFreqMhz ?? 16}.000`,
        'MHz HC49S',
        '#CBD5E1',
        '#0F172A',
        '#334155',
        maxAnisotropy
      );
      const faceMat = new THREE.MeshBasicMaterial({ map: labelTex });
      const faceGeo = new THREE.PlaneGeometry(0.42, 0.2);
      faceGeo.rotateX(-Math.PI / 2);
      const face = new THREE.Mesh(faceGeo, faceMat);
      face.position.y = 0.215;

      const ringGeo = new THREE.RingGeometry(0.28, 0.35, 20);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = -0.25;

      disposables.push(bodyGeo, labelTex, faceMat, faceGeo, ringGeo, ringMat);
      g.add(body, face, ring);
      tagTree(g, comp.id);
      compGrp.add(g);
      crystalHandles.set(comp.id, { compId: comp.id, glowRingMat: ringMat });
    } else if (comp.type === 'SCREW_TERMINAL_2P' && pts.length >= 2) {
      const p0 = pts[0];
      const p1 = pts[1];
      const yaw = -Math.atan2(p1.z - p0.z, p1.x - p0.x);
      const g = new THREE.Group();
      g.position.set(cx, BOARD_TOP_Y + 0.28, cz);
      g.rotation.y = yaw;

      const blockGeo = new THREE.BoxGeometry(0.86, 0.52, 0.54);
      const block = new THREE.Mesh(blockGeo, greenBlockMat);
      block.castShadow = true;
      const screwGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12);
      const slotGeo = new THREE.BoxGeometry(0.18, 0.03, 0.035);
      for (const sx of [-0.21, 0.21]) {
        const s = new THREE.Mesh(screwGeo, brassMat);
        s.position.set(sx, 0.27, 0);
        const slot = new THREE.Mesh(slotGeo, epoxyMat);
        slot.position.set(sx, 0.315, 0);
        g.add(s, slot);
      }
      disposables.push(blockGeo, screwGeo, slotGeo);
      g.add(block);
      tagTree(g, comp.id);
      compGrp.add(g);
    } else if (comp.type === 'SENSOR_ACS712' && pts.length >= 3) {
      const yaw = -Math.atan2(pts[2].z - pts[0].z, pts[2].x - pts[0].x);
      const g = new THREE.Group();
      g.position.set(cx, BOARD_TOP_Y + 0.24, cz);
      g.rotation.y = yaw;

      const pcbGeo = new THREE.BoxGeometry(1.15, 0.12, 0.92);
      const pcb = new THREE.Mesh(pcbGeo, bluePcbMat);
      pcb.castShadow = true;
      const icGeo = new THREE.BoxGeometry(0.32, 0.09, 0.28);
      const ic = new THREE.Mesh(icGeo, epoxyMat);
      ic.position.set(0, 0.09, 0.12);
      const termGeo = new THREE.BoxGeometry(0.68, 0.38, 0.42);
      const term = new THREE.Mesh(termGeo, greenBlockMat);
      term.position.set(0, 0.23, -0.22);
      const tex = makeEtchedTopTexture('ACS712', 'HALL ±5A', '#1D4ED8', '#FFFFFF', '#38BDF8', maxAnisotropy);
      const lMat = new THREE.MeshBasicMaterial({ map: tex });
      const lGeo = new THREE.PlaneGeometry(0.55, 0.22);
      lGeo.rotateX(-Math.PI / 2);
      const lbl = new THREE.Mesh(lGeo, lMat);
      lbl.position.set(0, 0.065, 0.32);

      disposables.push(pcbGeo, icGeo, termGeo, tex, lMat, lGeo);
      g.add(pcb, ic, term, lbl);
      tagTree(g, comp.id);
      compGrp.add(g);
    } else if (comp.type === 'BARGRAPH_10SEG' && pts.length >= 20) {
      const topLeft = pts[0];
      const botLeft = pts[9];
      const yaw = -Math.atan2(botLeft.z - topLeft.z, botLeft.x - topLeft.x) + Math.PI / 2;
      const g = new THREE.Group();
      g.position.set(cx, BOARD_TOP_Y + 0.25, cz);
      g.rotation.y = yaw;

      const spanLen = topLeft.distanceTo(botLeft) + 0.48;
      const bodyGeo = new THREE.BoxGeometry(spanLen, 0.34, 0.88);
      const body = new THREE.Mesh(bodyGeo, epoxyMat);
      body.castShadow = true;
      g.add(body);
      disposables.push(bodyGeo);

      const segGeo = new THREE.BoxGeometry((spanLen - 0.38) / 11.5, 0.06, 0.56);
      disposables.push(segGeo);
      const segMats: THREE.MeshStandardMaterial[] = [];
      const colorMode = comp.props.bargraphColorMode ?? 'multi';
      const bars = snapshot.proteusPartStates?.[comp.id]?.bars ?? Array(10).fill(false);

      for (let i = 0; i < 10; i++) {
        const colHex = getBarColorHex(i, colorMode);
        const lit = Boolean(bars[i]);
        const sMat = new THREE.MeshStandardMaterial({
          color: lit ? colHex : 0x1e293b,
          emissive: colHex,
          emissiveIntensity: lit ? 2.1 : 0.04,
          roughness: 0.25,
        });
        disposables.push(sMat);
        segMats.push(sMat);
        const seg = new THREE.Mesh(segGeo, sMat);
        const sx = -spanLen / 2 + 0.3 + (i * (spanLen - 0.6)) / 9;
        seg.position.set(sx, 0.175, 0);
        g.add(seg);
      }

      tagTree(g, comp.id);
      compGrp.add(g);
      barHandles.set(comp.id, {
        compId: comp.id,
        segMats,
        colorMode,
        lastKey: bars.map((b) => (b ? '1' : '0')).join(''),
      });
    } else {
      // DIP ICs: BRIDGE_RECTIFIER (4P), IC_TL072 (8P), IC_LM386 (8P), IC_MAX232 (16P), IC_PCF8574 (16P), IC_ATTINY85 (8P)
      // Remove any remaining generic pins inside compGrp so we replace with clean stamped flat metallic DIP pins
      for (let i = compGrp.children.length - 1; i >= 0; i--) {
        const ch = compGrp.children[i];
        if (ch instanceof THREE.Mesh && ch.geometry instanceof THREE.CylinderGeometry) {
          compGrp.remove(ch);
        }
      }

      const half = Math.max(2, Math.ceil(pts.length / 2));
      const p1 = pts[0];
      const pEnd1 = pts[half - 1];
      const centerVec = new THREE.Vector3(cx, 0, cz);
      const rowVec = pEnd1.clone().sub(p1);
      const axisYaw = Math.atan2(rowVec.x, rowVec.z);
      const invAxisQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -axisYaw);

      const localPts = pts.map((p) => p.clone().sub(centerVec).applyQuaternion(invAxisQuat));
      const minLX = Math.min(...localPts.map((p) => p.x));
      const maxLX = Math.max(...localPts.map((p) => p.x));
      const minLZ = Math.min(...localPts.map((p) => p.z));
      const maxLZ = Math.max(...localPts.map((p) => p.z));

      const w = Math.max(0.58, maxLX - minLX - 0.16);
      const d = Math.max(0.56, maxLZ - minLZ + 0.34);

      const g = new THREE.Group();
      g.position.set(cx, 0, cz);
      g.rotation.y = axisYaw;

      localPts.forEach((lp) => {
        buildStampedDipLeg(g, lp.x, lp.z, w / 2, aluminumMat, disposables, false);
      });

      const bodyLowerGeo = createRoundedBoxGeo(w + 0.02, 0.11, d + 0.02, 0.03);
      const bodyUpperGeo = createDipPackageGeo(w, 0.15, d);
      const icMat = new THREE.MeshStandardMaterial({
        color: 0x1e222a,
        roughness: 0.56,
        metalness: 0.04,
      });

      const bodyLower = new THREE.Mesh(bodyLowerGeo, icMat);
      bodyLower.position.set(0, BOARD_TOP_Y + 0.095, 0);
      bodyLower.castShadow = true;

      const bodyUpper = new THREE.Mesh(bodyUpperGeo, icMat);
      bodyUpper.position.set(0, BOARD_TOP_Y + 0.19, 0);
      bodyUpper.castShadow = true;

      const titles: Record<string, [string, string]> = {
        BRIDGE_RECTIFIER: ['DB107', 'AC ~ + -'],
        IC_TL072: ['TL072', 'JFET OP-AMP'],
        IC_LM386: ['LM386', 'AUDIO AMP'],
        IC_MAX232: ['MAX232', 'RS-232 TX/RX'],
        IC_PCF8574: ['PCF8574', 'I2C 8-BIT'],
        IC_ATTINY85: ['ATTINY85', 'AVR MCU'],
      };
      const [title, sub] = titles[comp.type] ?? [comp.type, 'DIP IC'];
      const tex = makeEtchedTopTexture(title, sub, '#1E222A', '#E5E7EB', '#94A3B8', maxAnisotropy, false, true);
      const topMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.62,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const topGeo = new THREE.PlaneGeometry(d * 0.78, w * 0.76);
      topGeo.rotateX(-Math.PI / 2);
      topGeo.rotateY(-Math.PI / 2);
      const topMesh = new THREE.Mesh(topGeo, topMat);
      topMesh.position.set(0, BOARD_TOP_Y + 0.345, 0.04);

      disposables.push(bodyLowerGeo, bodyUpperGeo, icMat, tex, topMat, topGeo);
      g.add(bodyLower, bodyUpper, topMesh);
      tagTree(g, comp.id);
      compGrp.add(g);
    }
  }

  return {
    barHandles,
    fuseHandles,
    crystalHandles,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

export function updateProteusParts3D(
  set: ProteusParts3DSet | null,
  components: BreadboardComponent[],
  snapshot: SimulationSnapshot,
  timeMs: number
): void {
  if (!set) return;

  for (const comp of components) {
    const state = snapshot.proteusPartStates?.[comp.id];

    const barH = set.barHandles.get(comp.id);
    if (barH) {
      const bars = state?.bars ?? Array(10).fill(false);
      const key = bars.map((b) => (b ? '1' : '0')).join('');
      if (barH.lastKey !== key) {
        barH.lastKey = key;
        barH.segMats.forEach((mat, idx) => {
          const lit = Boolean(bars[idx]);
          const colHex = getBarColorHex(idx, barH.colorMode);
          mat.color.setHex(lit ? colHex : 0x1e293b);
          mat.emissive.setHex(colHex);
          mat.emissiveIntensity = lit ? 2.2 : 0.04;
        });
      }
    }

    const fuseH = set.fuseHandles.get(comp.id);
    if (fuseH) {
      const blown = Boolean(state?.blown || comp.props.fuseBlown);
      fuseH.filamentMesh.visible = !blown;
      if (blown !== fuseH.lastBlown) {
        fuseH.lastBlown = blown;
      }
      if (!blown && state?.active) {
        const glow = Math.min(2.2, 0.2 + ((state.currentMa ?? 0) / 500) * 1.4);
        fuseH.filamentMat.emissiveIntensity = glow;
      }
    }

    const xtalH = set.crystalHandles.get(comp.id);
    if (xtalH) {
      if (state?.active) {
        const pulse = 0.35 + 0.25 * Math.sin(timeMs * 0.012);
        xtalH.glowRingMat.opacity = pulse;
      } else {
        xtalH.glowRingMat.opacity = 0;
      }
    }
  }
}
