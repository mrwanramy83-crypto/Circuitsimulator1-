import * as THREE from 'three';
import {
  COMPONENT_CATALOG,
  getCatalogForComponent,
  getEffectiveLedVisual,
  getResistorColorBands,
} from '../../data/components';
import { COMPONENT_DATASHEETS } from '../../data/datasheets';
import {
  BOARD_HEIGHT,
  colIndexToLabel,
  getBoardCount,
  getBoardGap,
  getEffectiveRotation,
  getHoleCoords,
  getModulePinPositions,
  getTotalBoardWidth,
  LEFT_COLS,
  makeRailHole,
  parseWorkspaceAnchor,
  resolveBoardConfig,
  RIGHT_COLS,
} from '../../engine/breadboard';
import {
  BoardStyle,
  BreadboardComponent,
  ProtoBoardConfig,
  SimulationSnapshot,
  SolderBridge,
  SolderJoint,
  TrackCut,
  Wire,
} from '../../types/circuit';
import { CollabParticipantView } from '../../types/studio';
import {
  createScreenCanvasTexture,
  getBatteryJacketTexture,
  getBoardSurfaceTextures,
  getCarGradeTextures,
  getElectrolyticSleeveTexture,
  getIcLabelTexture,
  getMcuSilkscreenTexture,
  getResistorBodyTexture,
  PAD_PLATING_HEX,
  ProceduralTextureCache,
  SUBSTRATE_HEX,
} from './sceneMaterials';

export const WORLD_SCALE = 0.025;
export const BOARD_TOP_Y = 0.45;
export const PCB_THICKNESS = 0.16;
export const BOARD_BOTTOM_Y = BOARD_TOP_Y - PCB_THICKNESS + 0.002;

export function svgToWorld(
  svgX: number,
  svgY: number,
  totalSvgWidth: number,
  boardHeight = BOARD_HEIGHT
): THREE.Vector3 {
  return new THREE.Vector3(
    (svgX - totalSvgWidth / 2) * WORLD_SCALE,
    BOARD_TOP_Y,
    (svgY - boardHeight / 2) * WORLD_SCALE
  );
}

export function worldToSvg(
  wx: number,
  wz: number,
  totalSvgWidth: number,
  boardHeight = BOARD_HEIGHT
): { x: number; y: number } {
  return {
    x: wx / WORLD_SCALE + totalSvgWidth / 2,
    y: wz / WORLD_SCALE + boardHeight / 2,
  };
}

export interface FlowWireAnim {
  curve: THREE.CatmullRomCurve3;
  speed: number; // +forward, -reverse
  color: THREE.Color;
}

export interface DynamicHandles {
  leds: Map<
    string,
    {
      domeMat: THREE.MeshPhysicalMaterial;
      haloMat: THREE.MeshBasicMaterial;
      pointLight?: THREE.PointLight;
      colorHex: string;
    }
  >;
  rgbLeds: Map<string, { domeMat: THREE.MeshPhysicalMaterial }>;
  sevenSegs: Map<string, Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g' | 'dp', THREE.MeshStandardMaterial>>;
  motors: Map<string, { rotor: THREE.Group }>;
  servos: Map<string, { horn: THREE.Group; isStepper: boolean }>;
  buttons: Map<string, { cap: THREE.Mesh; capMat: THREE.MeshStandardMaterial; baseY: number }>;
  pots: Map<string, { dial: THREE.Mesh; rotOffsetRad: number }>;
  slideKnobs: Map<string, { knob: THREE.Mesh; isHoriz: boolean; rotDeg: number }>;
  screens: Map<string, {
    kind: 'lcd' | 'oled' | 'psu';
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    texture: THREE.CanvasTexture;
    lastKey: string;
  }>;
  neopixels: Map<string, THREE.MeshStandardMaterial[]>;
  flowInst?: THREE.InstancedMesh;
  flowWires: FlowWireAnim[];
  smokeInst?: THREE.InstancedMesh;
  damagedSpots: THREE.Vector3[];
  animClock: number;
  flowDummy: THREE.Object3D;
  smokeDummy: THREE.Object3D;
  tmpVec: THREE.Vector3;
  disposables: Array<{ dispose: () => void }>;
}

export function createRoundedBoxGeo(w: number, h: number, d: number, radius: number): THREE.BufferGeometry {
  const hw = Math.max(0.02, w / 2 - radius);
  const hd = Math.max(0.02, d / 2 - radius);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd - radius);
  shape.lineTo(hw, -hd - radius);
  shape.quadraticCurveTo(hw + radius, -hd - radius, hw + radius, -hd);
  shape.lineTo(hw + radius, hd);
  shape.quadraticCurveTo(hw + radius, hd + radius, hw, hd + radius);
  shape.lineTo(-hw, hd + radius);
  shape.quadraticCurveTo(-hw - radius, hd + radius, -hw - radius, hd);
  shape.lineTo(-hw - radius, -hd);
  shape.quadraticCurveTo(-hw - radius, -hd - radius, -hw, -hd - radius);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, h - 0.04),
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  return geo;
}

/** Two-part beveled DIP package upper cap with carved Pin-1 U-notch at local -Z */
export function createDipPackageGeo(w: number, h: number, d: number): THREE.BufferGeometry {
  const hw = Math.max(0.12, w / 2 - 0.02);
  const hd = Math.max(0.12, d / 2 - 0.02);
  const notchR = Math.min(0.115, hw * 0.34, hd * 0.24);
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hd);
  shape.lineTo(hw, -hd);
  shape.lineTo(hw, hd);
  shape.lineTo(notchR, hd);
  shape.absarc(0, hd, notchR, 0, Math.PI, true);
  shape.lineTo(-hw, hd);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.03, h - 0.045),
    bevelEnabled: true,
    bevelThickness: 0.022,
    bevelSize: 0.022,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  return geo;
}

/** Authentic stamped flat-shoulder metallic DIP leg in local DIP coordinates */
export function buildStampedDipLeg(
  parent: THREE.Group,
  localPinX: number,
  localPinZ: number,
  bodyHalfW: number,
  metalMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  isSmd = false
): void {
  const sign = localPinX < 0 ? -1 : 1;
  const edgeX = sign * bodyHalfW;
  const midX = (edgeX + localPinX) * 0.5;
  const shoulderSpan = Math.max(0.06, Math.abs(localPinX - edgeX) + 0.045);

  if (isSmd) {
    const smdGeo = new THREE.BoxGeometry(shoulderSpan, 0.026, 0.055);
    disposables.push(smdGeo);
    const smd = new THREE.Mesh(smdGeo, metalMat);
    smd.position.set(midX, BOARD_TOP_Y + 0.06, localPinZ);
    parent.add(smd);
    return;
  }

  const shoulderGeo = new THREE.BoxGeometry(shoulderSpan, 0.032, 0.088);
  const upperGeo = new THREE.BoxGeometry(0.032, 0.09, 0.088);
  const pinGeo = new THREE.BoxGeometry(0.024, 0.19, 0.044);
  disposables.push(shoulderGeo, upperGeo, pinGeo);

  const shoulder = new THREE.Mesh(shoulderGeo, metalMat);
  shoulder.position.set(midX, BOARD_TOP_Y + 0.195, localPinZ);
  shoulder.castShadow = true;

  const upper = new THREE.Mesh(upperGeo, metalMat);
  upper.position.set(localPinX, BOARD_TOP_Y + 0.155, localPinZ);
  upper.castShadow = true;

  const pin = new THREE.Mesh(pinGeo, metalMat);
  pin.position.set(localPinX, BOARD_TOP_Y + 0.02, localPinZ);

  parent.add(shoulder, upper, pin);
}

function createLedDomeGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.172, 0.0),
    new THREE.Vector2(0.172, 0.052),
    new THREE.Vector2(0.142, 0.058),
    new THREE.Vector2(0.142, 0.245),
    new THREE.Vector2(0.125, 0.305),
    new THREE.Vector2(0.082, 0.355),
    new THREE.Vector2(0.0, 0.382),
  ];
  return new THREE.LatheGeometry(pts, 28);
}

function createResistorBodyGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -0.36),
    new THREE.Vector2(0.065, -0.352),
    new THREE.Vector2(0.104, -0.325),
    new THREE.Vector2(0.114, -0.27),
    new THREE.Vector2(0.106, -0.2),
    new THREE.Vector2(0.088, -0.14),
    new THREE.Vector2(0.086, 0.0),
    new THREE.Vector2(0.088, 0.14),
    new THREE.Vector2(0.106, 0.2),
    new THREE.Vector2(0.114, 0.27),
    new THREE.Vector2(0.104, 0.325),
    new THREE.Vector2(0.065, 0.352),
    new THREE.Vector2(0.0, 0.36),
  ];
  const geo = new THREE.LatheGeometry(pts, 24);
  geo.rotateZ(-Math.PI / 2);

  // Remap UVs so U runs linearly along axial X (-0.36..+0.36) and V wraps seamlessly 0..1 around circumference
  const posAttr = geo.attributes.position;
  const uvAttr = geo.attributes.uv;
  if (posAttr && uvAttr) {
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const uAxial = THREE.MathUtils.clamp((x + 0.36) / 0.72, 0.005, 0.995);
      const vRadial = uvAttr.getX(i);
      uvAttr.setXY(i, uAxial, vRadial);
    }
    uvAttr.needsUpdate = true;
  }
  return geo;
}

function tagSubtree(obj: THREE.Object3D, data: Record<string, unknown>) {
  obj.traverse((child) => {
    Object.assign(child.userData, data);
  });
}

function sanitizeWireHex(raw: unknown, fallback = '#22D3EE'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/^["']+|["']+$/g, '').replace(/;+$/, '').trim();
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(cleaned)) return cleaned;
  const match = cleaned.match(/#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}/);
  return match ? match[0] : fallback;
}

function getWaypointWorldY(
  basePlaneY: number,
  dirY: number,
  archHeight: number,
  minClearance?: number
): number {
  const baseLift = Math.max(0.28, archHeight * 0.72);
  const clearanceLift = minClearance ? Math.max(0, minClearance - basePlaneY) : 0;
  return basePlaneY + dirY * Math.max(baseLift, clearanceLift);
}

/** Light 2D XZ segment-vs-AABB check for auto-lifting top jumper wires over tall parts. */
function segmentIntersectsBoxXZ(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number
): boolean {
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dz = bz - az;
  const checks: Array<[number, number]> = [
    [-dx, ax - minX],
    [dx, maxX - ax],
    [-dz, az - minZ],
    [dz, maxZ - az],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-6) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

interface WireClearanceBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  topY: number;
}

export function buildWireCurve(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  archHeight: number,
  waypointsWorld?: THREE.Vector3[],
  options?: {
    layer?: 'top' | 'bottom';
    routingStyle?: 'curved' | 'orthogonal';
    bottomY?: number;
    laneIndex?: number;
    minClearanceY?: number;
  }
): THREE.CatmullRomCurve3 {
  const isBottom = options?.layer === 'bottom';
  const basePlaneY = isBottom ? (options?.bottomY ?? BOARD_BOTTOM_Y) : BOARD_TOP_Y;
  const dirY = isBottom ? -1 : 1;
  const lane = options?.laneIndex ?? 0;
  const clearanceLift =
    !isBottom && options?.minClearanceY !== undefined
      ? Math.max(0, options.minClearanceY - basePlaneY)
      : 0;
  const distXZ = Math.hypot(p2.x - p1.x, p2.z - p1.z);

  // Guard against degenerate zero-length / coincident endpoints (prevents TubeGeometry NaN normals)
  if (distXZ < 0.025 && (!waypointsWorld || waypointsWorld.length === 0)) {
    const safeH = basePlaneY + dirY * Math.max(0.28, Math.min(0.9, archHeight * 0.6));
    return new THREE.CatmullRomCurve3([
      new THREE.Vector3(p1.x, basePlaneY + dirY * 0.01, p1.z),
      new THREE.Vector3(p1.x + 0.08, safeH, p1.z),
      new THREE.Vector3(p1.x + 0.16, basePlaneY + dirY * 0.01, p1.z),
    ]);
  }

  if (options?.routingStyle === 'orthogonal' && (!waypointsWorld || waypointsWorld.length === 0)) {
    const laneLayer = lane % 5;
    const hoverLift = isBottom
      ? 0.12 + laneLayer * 0.035
      : Math.max(Math.min(0.68, Math.max(0.26, archHeight * 0.36) + laneLayer * 0.055), clearanceLift + laneLayer * 0.045);
    const hoverY = basePlaneY + dirY * Math.min(2.35, hoverLift);
    const spanX = p2.x - p1.x;
    const spanZ = p2.z - p1.z;
    // Avoid coincident control points on straight horizontal or vertical spans
    if (Math.abs(spanX) < 0.06 || Math.abs(spanZ) < 0.06) {
      return new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(p1.x, basePlaneY - dirY * 0.04, p1.z),
          new THREE.Vector3(p1.x, hoverY, p1.z),
          new THREE.Vector3((p1.x + p2.x) * 0.5, hoverY, (p1.z + p2.z) * 0.5),
          new THREE.Vector3(p2.x, hoverY, p2.z),
          new THREE.Vector3(p2.x, basePlaneY - dirY * 0.04, p2.z),
        ],
        false,
        'catmullrom',
        0.12
      );
    }
    const laneShift = Math.abs(spanX) > 1.2 ? ((lane % 5) - 2) * 0.14 : 0;
    const midX = THREE.MathUtils.clamp(
      (p1.x + p2.x) * 0.5 + laneShift,
      Math.min(p1.x, p2.x) + 0.08,
      Math.max(p1.x, p2.x) - 0.08
    );
    return new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(p1.x, basePlaneY - dirY * 0.04, p1.z),
        new THREE.Vector3(p1.x, hoverY, p1.z),
        new THREE.Vector3(midX, hoverY, p1.z),
        new THREE.Vector3(midX, hoverY, p2.z),
        new THREE.Vector3(p2.x, hoverY, p2.z),
        new THREE.Vector3(p2.x, basePlaneY - dirY * 0.04, p2.z),
      ],
      false,
      'catmullrom',
      0.14
    );
  }

  if (waypointsWorld && waypointsWorld.length > 0) {
    const wpY = getWaypointWorldY(basePlaneY, dirY, archHeight, options?.minClearanceY);
    const pts: THREE.Vector3[] = [
      new THREE.Vector3(p1.x, basePlaneY - dirY * 0.04, p1.z),
      new THREE.Vector3(p1.x, basePlaneY + dirY * 0.25, p1.z),
    ];
    waypointsWorld.forEach((wp) => {
      const prev = pts[pts.length - 1];
      if (Math.hypot(wp.x - prev.x, wp.z - prev.z) < 0.04) return;
      pts.push(new THREE.Vector3(wp.x, wpY, wp.z));
    });
    pts.push(
      new THREE.Vector3(p2.x, basePlaneY + dirY * 0.25, p2.z),
      new THREE.Vector3(p2.x, basePlaneY - dirY * 0.04, p2.z)
    );
    return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.32);
  }

  const dist = p1.distanceTo(p2);
  if (!isBottom) {
    // Crisp DuPont pre-formed jumper: vertical leg out of pin boot -> tight 90° elbow -> staggered flat cambered span
    const laneLift = (lane % 4) * 0.085;
    const desiredCrown = Math.max(Math.min(1.65, Math.max(0.44, archHeight * 0.68) + laneLift), clearanceLift + laneLift * 0.5);
    const crownY = basePlaneY + Math.min(2.45, desiredCrown);
    const stemTopY = Math.min(crownY - 0.05, basePlaneY + 0.26);
    const elbowFactor = dist > 0.4 ? Math.min(0.14, 0.14 / Math.max(0.5, dist)) : 0.18;
    const e1 = new THREE.Vector3().lerpVectors(p1, p2, elbowFactor);
    e1.y = crownY - 0.025;
    const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
    mid.y = crownY + Math.min(0.1, dist * 0.018);
    const e2 = new THREE.Vector3().lerpVectors(p2, p1, elbowFactor);
    e2.y = crownY - 0.025;

    return new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(p1.x, basePlaneY + 0.02, p1.z),
        new THREE.Vector3(p1.x, stemTopY, p1.z),
        e1,
        mid,
        e2,
        new THREE.Vector3(p2.x, stemTopY, p2.z),
        new THREE.Vector3(p2.x, basePlaneY + 0.02, p2.z),
      ],
      false,
      'catmullrom',
      0.28
    );
  }

  const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
  const arch = Math.min(0.48, Math.max(0.14, archHeight * 0.35));
  mid.y = basePlaneY - arch;

  const q1 = new THREE.Vector3().lerpVectors(p1, mid, 0.35);
  q1.y = Math.min(q1.y, basePlaneY - 0.1);
  const q2 = new THREE.Vector3().lerpVectors(p2, mid, 0.35);
  q2.y = Math.min(q2.y, basePlaneY - 0.1);

  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(p1.x, basePlaneY + 0.05, p1.z),
    new THREE.Vector3(p1.x, basePlaneY - 0.15, p1.z),
    q1,
    mid,
    q2,
    new THREE.Vector3(p2.x, basePlaneY - 0.15, p2.z),
    new THREE.Vector3(p2.x, basePlaneY + 0.05, p2.z),
  ]);
}

function makeWireArch(
  wireId: string,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  archHeight: number,
  colorHex: string,
  highlighted: 'none' | 'selected' | 'net',
  waypointsWorld: THREE.Vector3[],
  metalMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  wireOpts?: {
    layer?: 'top' | 'bottom';
    wireStyle?: 'insulated' | 'bare-copper';
    routingStyle?: 'curved' | 'orthogonal';
    wireGaugeMm?: number;
    bottomY?: number;
    laneIndex?: number;
    minClearanceY?: number;
  }
): { grp: THREE.Group; curve: THREE.CatmullRomCurve3 } {
  const grp = new THREE.Group();
  const isBareCopper = wireOpts?.wireStyle === 'bare-copper';
  const isBottom = wireOpts?.layer === 'bottom';
  const radius = Math.min(0.075, Math.max(0.026, (wireOpts?.wireGaugeMm ?? 0.6) * 0.076));
  const safeColor = sanitizeWireHex(colorHex, '#22D3EE');
  const curve = buildWireCurve(p1, p2, archHeight, waypointsWorld, wireOpts);

  const tubeGeo = new THREE.TubeGeometry(curve, waypointsWorld.length > 0 ? 36 : 32, radius, 12, false);
  const tubeMat = isBareCopper
    ? new THREE.MeshStandardMaterial({
        color: 0xd97736,
        roughness: 0.22,
        metalness: 0.92,
        envMapIntensity: 1.2,
      })
    : new THREE.MeshPhysicalMaterial({
        color: safeColor,
        roughness: 0.32,
        metalness: 0.02,
        clearcoat: 0.45,
        clearcoatRoughness: 0.22,
        envMapIntensity: 0.65,
      });
  disposables.push(tubeGeo, tubeMat);
  const mesh = new THREE.Mesh(tubeGeo, tubeMat);
  mesh.castShadow = true;
  mesh.userData = { wireId };
  grp.add(mesh);

  const entryY = isBottom ? (wireOpts?.bottomY ?? BOARD_BOTTOM_Y) - 0.03 : BOARD_TOP_Y + 0.02;
  const pinGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.16, 10);
  disposables.push(pinGeo);
  for (const end of [p1, p2]) {
    const pin = new THREE.Mesh(pinGeo, metalMat);
    pin.position.set(end.x, entryY, end.z);
    pin.userData = { wireId };
    grp.add(pin);
  }
  if (!isBareCopper && !isBottom) {
    const bootRadius = Math.max(radius * 1.44, 0.066);
    const collarGeo = new THREE.CylinderGeometry(bootRadius * 0.96, bootRadius, 0.23, 14);
    const lipGeo = new THREE.CylinderGeometry(bootRadius * 1.12, bootRadius * 1.12, 0.04, 14);
    const collarMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.56,
      metalness: 0.06,
      envMapIntensity: 0.45,
    });
    disposables.push(collarGeo, lipGeo, collarMat);
    for (const end of [p1, p2]) {
      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.set(end.x, BOARD_TOP_Y + 0.125, end.z);
      collar.castShadow = true;
      collar.userData = { wireId };
      const lip = new THREE.Mesh(lipGeo, collarMat);
      lip.position.set(end.x, BOARD_TOP_Y + 0.03, end.z);
      lip.userData = { wireId };
      grp.add(collar, lip);
    }
  }

  if (highlighted !== 'none') {
    const auraGeo = new THREE.TubeGeometry(curve, 24, radius + 0.032, 8, false);
    const auraMat = new THREE.MeshBasicMaterial({
      color: highlighted === 'net' ? 0x06b6d4 : 0xf59e0b,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    disposables.push(auraGeo, auraMat);
    const aura = new THREE.Mesh(auraGeo, auraMat);
    aura.userData = { wireId };
    grp.add(aura);
  }

  if (highlighted === 'selected' && waypointsWorld.length > 0) {
    const dirY = isBottom ? -1 : 1;
    const baseY = isBottom ? (wireOpts?.bottomY ?? BOARD_BOTTOM_Y) : BOARD_TOP_Y;
    const knobGeo = new THREE.SphereGeometry(0.11, 14, 12);
    const knobMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    });
    disposables.push(knobGeo, knobMat);
    const wpY = getWaypointWorldY(baseY, dirY, archHeight, wireOpts?.minClearanceY);
    waypointsWorld.forEach((wp, idx) => {
      const sp = new THREE.Mesh(knobGeo, knobMat);
      sp.position.set(wp.x, wpY, wp.z);
      sp.userData = { wireId, wireHandleIdx: idx };
      grp.add(sp);
    });
  }

  return { grp, curve };
}

function makeBatteryLeadWire(
  wireId: string,
  termWorld: THREE.Vector3,
  holeWorld: THREE.Vector3,
  archTopY: number,
  colorHex: string,
  metalMat: THREE.Material,
  disposables: Array<{ dispose: () => void }>
): THREE.Group {
  const grp = new THREE.Group();
  const exitDir = new THREE.Vector3(holeWorld.x - termWorld.x, 0, holeWorld.z - termWorld.z);
  if (exitDir.lengthSq() > 1e-4) exitDir.normalize();
  const pOut = termWorld.clone().addScaledVector(exitDir, 0.32);
  pOut.y = termWorld.y + 0.06;

  const mid = new THREE.Vector3().lerpVectors(termWorld, holeWorld, 0.52);
  mid.y = archTopY;

  const pEntry = new THREE.Vector3(holeWorld.x, BOARD_TOP_Y + 0.24, holeWorld.z);
  const pPlug = new THREE.Vector3(holeWorld.x, BOARD_TOP_Y + 0.04, holeWorld.z);

  const curve = new THREE.CatmullRomCurve3([
    termWorld.clone(),
    pOut,
    mid,
    pEntry,
    pPlug,
  ]);
  const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.044, 8, false);
  const tubeMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.48,
    metalness: 0.04,
    envMapIntensity: 0.48,
  });
  const pinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.19, 8);
  disposables.push(tubeGeo, tubeMat, pinGeo);

  const mesh = new THREE.Mesh(tubeGeo, tubeMat);
  mesh.castShadow = true;
  mesh.userData = { wireId };

  const pin = new THREE.Mesh(pinGeo, metalMat);
  pin.position.set(holeWorld.x, BOARD_TOP_Y + 0.04, holeWorld.z);
  pin.userData = { wireId };

  grp.add(mesh, pin);
  return grp;
}

export function buildCircuitScene3D(params: {
  dualBoard: boolean;
  boardCount?: number;
  mergedBoards?: boolean;
  bridgePowerRails?: boolean;
  boardStyle?: BoardStyle;
  protoConfig?: ProtoBoardConfig;
  trackCuts?: TrackCut[];
  autoSolderMode?: boolean;
  xrayOpacity?: number;
  thermalHeatmap?: boolean;
  wireVoltageOverlay?: boolean;
  currentFlowOverlay?: boolean;
  themeColors?: { breadboardBodyHex?: string; railPlusHex?: string; railMinusHex?: string };
  diffOverlay?: { addedIds: Set<string>; removedIds: Set<string> } | null;
  collabPeers?: CollabParticipantView[];
  components: BreadboardComponent[];
  wires: Wire[];
  solderJoints?: SolderJoint[];
  solderBridges?: SolderBridge[];
  snapshot: SimulationSnapshot;
  selectedId: string | null;
  probedHole: string | null;
  highlightedNetId: string | null;
  texCache: ProceduralTextureCache;
  isSoftwareGl: boolean;
  ghostOnly?: boolean;
}): { root: THREE.Group; handles: DynamicHandles } {
  const {
    dualBoard,
    boardCount,
    mergedBoards = false,
    bridgePowerRails = false,
    boardStyle = 'breadboard',
    protoConfig,
    trackCuts = [],
    autoSolderMode = true,
    xrayOpacity = 1.0,
    thermalHeatmap = false,
    wireVoltageOverlay = false,
    currentFlowOverlay = false,
    themeColors,
    diffOverlay = null,
    collabPeers = [],
    components,
    wires,
    solderJoints = [],
    solderBridges = [],
    snapshot,
    selectedId,
    probedHole,
    highlightedNetId,
    texCache,
    isSoftwareGl,
    ghostOnly = false,
  } = params;

  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const handles: DynamicHandles = {
    leds: new Map(),
    rgbLeds: new Map(),
    sevenSegs: new Map(),
    motors: new Map(),
    servos: new Map(),
    buttons: new Map(),
    pots: new Map(),
    slideKnobs: new Map(),
    screens: new Map(),
    neopixels: new Map(),
    flowWires: [],
    damagedSpots: [],
    animClock: 0,
    flowDummy: new THREE.Object3D(),
    smokeDummy: new THREE.Object3D(),
    tmpVec: new THREE.Vector3(),
    disposables,
  };

  const count = getBoardCount(boardCount ?? dualBoard);
  const gap = getBoardGap(mergedBoards);
  const cfg = resolveBoardConfig(protoConfig, boardStyle);
  const totalSvgWidth = getTotalBoardWidth(count, mergedBoards, protoConfig, boardStyle);
  const boards = Array.from({ length: count }, (_, i) => i);
  const toWorld = (sx: number, sy: number) => svgToWorld(sx, sy, totalSvgWidth, cfg.boardHeight);

  const carPack = getCarGradeTextures(texCache);

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xe2e8f0,
    bumpMap: carPack.brushedSteelBump,
    bumpScale: 0.012,
    metalness: 0.95,
    roughness: 0.16,
    envMapIntensity: 1.15,
  });
  const goldPinMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    bumpMap: carPack.brushedSteelBump,
    bumpScale: 0.008,
    metalness: 0.92,
    roughness: 0.18,
    envMapIntensity: 1.15,
  });
  const darkEpoxyMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.48,
    metalness: 0.06,
    envMapIntensity: 0.58,
    transparent: xrayOpacity < 0.98,
    opacity: Math.max(0.28, xrayOpacity),
  });
  const selectOutlineMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
  });
  disposables.push(metalMat, goldPinMat, darkEpoxyMat, selectOutlineMat);

  const ledDomeGeo = createLedDomeGeometry();
  const resBodyGeo = createResistorBodyGeometry();
  const leadCylGeo = new THREE.CylinderGeometry(0.018, 0.018, 1, 8);
  disposables.push(ledDomeGeo, resBodyGeo, leadCylGeo);

  const addBentLead = (parent: THREE.Group, p: THREE.Vector3, topY: number) => {
    const h = topY - (BOARD_TOP_Y - 0.06);
    const mesh = new THREE.Mesh(leadCylGeo, metalMat);
    mesh.scale.set(1, Math.max(0.1, h), 1);
    mesh.position.set(p.x, BOARD_TOP_Y - 0.06 + h / 2, p.z);
    parent.add(mesh);
  };

  // === 1. BUILD 3D BREADBOARD OR PROTOTYPING PCB ===
  const isSolderBoard = cfg.isSolderable;
  const bw = cfg.boardWidth * WORLD_SCALE;
  const bd = cfg.boardHeight * WORLD_SCALE;
  const pcbThickness = PCB_THICKNESS;
  const boardBodyY = isSolderBoard ? BOARD_TOP_Y - pcbThickness : 0.022;
  const bottomFaceY = isSolderBoard ? BOARD_TOP_Y - pcbThickness : 0.022;
  const boardBodyHeight = isSolderBoard ? pcbThickness : BOARD_TOP_Y - boardBodyY;
  const effectiveXray = !isSolderBoard && xrayOpacity < 0.98;

  const boardBodyGeo = createRoundedBoxGeo(
    bw,
    boardBodyHeight,
    bd,
    isSolderBoard ? 0.14 : 0.2
  );
  const bodyHex = isSolderBoard
    ? SUBSTRATE_HEX[cfg.substrateColor]
    : themeColors?.breadboardBodyHex || '#F3F5F7';
  const boardBodyMat = new THREE.MeshStandardMaterial({
    color: bodyHex,
    roughness:
      cfg.variant === 'phenolic_perf' || cfg.variant === 'phenolic_breadboard' || cfg.variant === 'phenolic_tripad'
        ? 0.58
        : isSolderBoard
        ? 0.52
        : 0.68,
    metalness: isSolderBoard ? 0.04 : 0.0,
    envMapIntensity: isSolderBoard ? 0.42 : 0.26,
    transparent: effectiveXray,
    opacity: effectiveXray ? Math.max(0.24, xrayOpacity) : 1.0,
    depthWrite: !effectiveXray,
  });
  const trenchMat = new THREE.MeshStandardMaterial({
    color: 0xe2e6ed,
    roughness: 0.72,
    metalness: 0.0,
    envMapIntensity: 0.25,
    transparent: effectiveXray,
    opacity: effectiveXray ? Math.max(0.24, xrayOpacity) : 1.0,
  });
  const tabGeo = new THREE.BoxGeometry(0.16, 0.18, 0.34);
  const standoffGeo = new THREE.CylinderGeometry(0.11, 0.13, BOARD_TOP_Y - pcbThickness + 0.02, 8);
  const mountPadGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.018, 18);
  const mountDrillGeo = new THREE.CylinderGeometry(0.11, 0.11, pcbThickness + 0.04, 14);
  const topDecalGeo = new THREE.PlaneGeometry(bw - 0.06, bd - 0.06);
  topDecalGeo.rotateX(-Math.PI / 2);
  const botDecalGeo = new THREE.PlaneGeometry(bw - 0.06, bd - 0.06);
  botDecalGeo.rotateX(Math.PI / 2);
  const contactGeo = new THREE.PlaneGeometry(bw * 1.18, bd * 1.09);
  contactGeo.rotateX(-Math.PI / 2);
  const contactMat = new THREE.MeshBasicMaterial({
    map: carPack.contactShadow,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
  });
  disposables.push(
    boardBodyGeo,
    boardBodyMat,
    trenchMat,
    tabGeo,
    standoffGeo,
    mountPadGeo,
    mountDrillGeo,
    topDecalGeo,
    botDecalGeo,
    contactGeo,
    contactMat
  );

  const allSocketPositions: Array<{ holeId: string; pos: THREE.Vector3 }> = [];
  const holeOpts = { mergedBoards, protoConfig, boardStyle };

  if (!ghostOnly) for (const b of boards) {
    const bxSvg = b * (cfg.boardWidth + gap) + cfg.boardWidth / 2;
    const center = toWorld(bxSvg, cfg.boardHeight / 2);

    const shadowPlane = new THREE.Mesh(contactGeo, contactMat);
    shadowPlane.position.set(center.x, 0.008, center.z);
    root.add(shadowPlane);

    const chassis = new THREE.Mesh(boardBodyGeo, boardBodyMat);
    chassis.position.set(center.x, boardBodyY, center.z);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    root.add(chassis);

    if (isSolderBoard) {
      const cornerOffsets: Array<[number, number]> = [
        [-bw / 2 + 0.34, -bd / 2 + 0.34],
        [bw / 2 - 0.34, -bd / 2 + 0.34],
        [-bw / 2 + 0.34, bd / 2 - 0.34],
        [bw / 2 - 0.34, bd / 2 - 0.34],
      ];
      for (const [ox, oz] of cornerOffsets) {
        const standoff = new THREE.Mesh(standoffGeo, goldPinMat);
        standoff.position.set(center.x + ox, (BOARD_TOP_Y - pcbThickness) * 0.5 + 0.01, center.z + oz);
        standoff.castShadow = true;
        root.add(standoff);

        const padTop = new THREE.Mesh(mountPadGeo, goldPinMat);
        padTop.position.set(center.x + ox, BOARD_TOP_Y + 0.008, center.z + oz);
        const padBot = new THREE.Mesh(mountPadGeo, goldPinMat);
        padBot.position.set(center.x + ox, bottomFaceY - 0.006, center.z + oz);
        const drill = new THREE.Mesh(mountDrillGeo, darkEpoxyMat);
        drill.position.set(center.x + ox, BOARD_TOP_Y - pcbThickness / 2 + 0.005, center.z + oz);
        root.add(padTop, padBot, drill);
      }

      if (mergedBoards && b < count - 1) {
        for (const tz of [-bd * 0.32, 0, bd * 0.32]) {
          const bite = new THREE.Mesh(tabGeo, boardBodyMat);
          bite.scale.set(0.8, 0.65, 1);
          bite.position.set(center.x + bw / 2, BOARD_TOP_Y - pcbThickness * 0.5, center.z + tz);
          root.add(bite);
        }
      }
    } else {
      for (const tz of [-bd * 0.3, 0, bd * 0.3]) {
        const tab = new THREE.Mesh(tabGeo, boardBodyMat);
        tab.position.set(center.x + bw / 2 + (mergedBoards && b < count - 1 ? 0.0 : 0.04), 0.12, center.z + tz);
        tab.castShadow = true;
        root.add(tab);
      }

      // Internal breadboard spring clip bus strips revealed under X-Ray transparency!
      if (effectiveXray) {
        const clipBusGeo = new THREE.BoxGeometry(2.15, 0.08, 0.11);
        const clipRailGeo = new THREE.BoxGeometry(0.1, 0.08, bd - 1.1);
        disposables.push(clipBusGeo, clipRailGeo);
        const clipInst = new THREE.InstancedMesh(clipBusGeo, metalMat, cfg.rows * 2);
        const cdummy = new THREE.Object3D();
        let ci = 0;
        for (let r = 1; r <= cfg.rows; r++) {
          const z = toWorld(0, 42 + (r - 1) * 22).z;
          const xL = toWorld(b * (cfg.boardWidth + gap) + 79 + 44, 0).x;
          const xR = toWorld(b * (cfg.boardWidth + gap) + 205 + 44, 0).x;
          cdummy.position.set(xL, 0.25, z);
          cdummy.updateMatrix();
          clipInst.setMatrixAt(ci++, cdummy.matrix);
          cdummy.position.set(xR, 0.25, z);
          cdummy.updateMatrix();
          clipInst.setMatrixAt(ci++, cdummy.matrix);
        }
        clipInst.instanceMatrix.needsUpdate = true;
        clipInst.computeBoundingSphere();
        root.add(clipInst);

        for (const rx of [25, 47, 325, 347]) {
          const rMesh = new THREE.Mesh(clipRailGeo, metalMat);
          rMesh.position.set(toWorld(b * (cfg.boardWidth + gap) + rx, 0).x, 0.25, center.z);
          root.add(rMesh);
        }
      }

      if (mergedBoards && b < count - 1) {
        const seamGeo = new THREE.BoxGeometry(0.05, BOARD_TOP_Y + 0.012, bd - 0.5);
        const seamMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.1 });
        disposables.push(seamGeo, seamMat);
        const seam = new THREE.Mesh(seamGeo, seamMat);
        seam.position.set(center.x + bw / 2, BOARD_TOP_Y * 0.5 + 0.02, center.z);
        root.add(seam);
      }
    }

    // Top & Bottom surface textures (Silkscreen + Bottom Copper)
    const { topTex, bottomTex } = getBoardSurfaceTextures(b, cfg, texCache, themeColors);
    const topMat = new THREE.MeshStandardMaterial({
      map: topTex,
      roughness: isSolderBoard ? 0.46 : 0.78,
      metalness: isSolderBoard ? 0.08 : 0.0,
      envMapIntensity: isSolderBoard ? 0.44 : 0.22,
      transparent: effectiveXray,
      opacity: effectiveXray ? Math.max(0.28, xrayOpacity) : 1.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const botMat = new THREE.MeshStandardMaterial({
      map: bottomTex,
      roughness: cfg.isStripboard || cfg.variant === 'phenolic_breadboard' ? 0.3 : 0.55,
      metalness: cfg.isStripboard || cfg.variant === 'phenolic_breadboard' ? 0.42 : 0.06,
      envMapIntensity: 0.78,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    disposables.push(topMat, botMat);

    const decalTop = new THREE.Mesh(topDecalGeo, topMat);
    decalTop.position.set(center.x, BOARD_TOP_Y + 0.005, center.z);
    decalTop.receiveShadow = true;
    root.add(decalTop);

    const decalBot = new THREE.Mesh(botDecalGeo, botMat);
    decalBot.position.set(center.x, bottomFaceY - 0.005, center.z);
    decalBot.receiveShadow = true;
    root.add(decalBot);

    if (!isSolderBoard) {
      const trenchGeo = new THREE.BoxGeometry(0.32, 0.005, bd - 1.25);
      disposables.push(trenchGeo);
      const trench = new THREE.Mesh(trenchGeo, trenchMat);
      trench.position.set(center.x, BOARD_TOP_Y + 0.006, center.z + 0.14);
      trench.receiveShadow = true;
      root.add(trench);
    }

    for (let r = 1; r <= cfg.rows; r++) {
      const ids: string[] = [];
      if (cfg.hasRails) {
        ids.push(makeRailHole(b, 'L+', r, cfg.rows), makeRailHole(b, 'L-', r, cfg.rows));
        LEFT_COLS.forEach((c) => ids.push(`${b}:${c}${r}`));
        RIGHT_COLS.forEach((c) => ids.push(`${b}:${c}${r}`));
        ids.push(makeRailHole(b, 'R+', r, cfg.rows), makeRailHole(b, 'R-', r, cfg.rows));
      } else {
        for (let c = 0; c < cfg.cols; c++) {
          ids.push(`${b}:${colIndexToLabel(c)}${r}`);
        }
      }
      for (const hid of ids) {
        const pt = getHoleCoords(hid, undefined, holeOpts);
        if (pt) {
          allSocketPositions.push({ holeId: hid, pos: toWorld(pt.x, pt.y) });
        }
      }
    }
  }

  // Stripboard Track Cuts (drilled copper track breaks on bottom side)
  if (cfg.isStripboard && trackCuts.length > 0) {
    const cutRingGeo = new THREE.CylinderGeometry(0.145, 0.11, 0.032, 16);
    const cutCoreMat = new THREE.MeshStandardMaterial({
      color: 0x2f180b,
      roughness: 0.78,
      metalness: 0.05,
    });
    const cutEdgeGeo = new THREE.RingGeometry(0.11, 0.155, 16);
    cutEdgeGeo.rotateX(Math.PI / 2);
    disposables.push(cutRingGeo, cutCoreMat, cutEdgeGeo);

    for (const tc of trackCuts) {
      const hA = getHoleCoords(`${tc.board}:${colIndexToLabel(tc.colIdx)}${tc.row}`, undefined, holeOpts);
      const hB = getHoleCoords(`${tc.board}:${colIndexToLabel(tc.colIdx + 1)}${tc.row}`, undefined, holeOpts);
      if (!hA || !hB) continue;
      const wp = toWorld((hA.x + hB.x) / 2, hA.y);
      const crater = new THREE.Mesh(cutRingGeo, cutCoreMat);
      crater.position.set(wp.x, bottomFaceY - 0.008, wp.z);
      crater.userData = { trackCutId: tc.id };
      const rim = new THREE.Mesh(cutEdgeGeo, darkEpoxyMat);
      rim.position.set(wp.x, bottomFaceY - 0.025, wp.z);
      rim.userData = { trackCutId: tc.id };
      root.add(crater, rim);
    }
  }

  // Visual jumper bridges when Power Rails are linked across multiple breadboards
  if (bridgePowerRails && count > 1 && cfg.hasRails) {
    for (let b = 0; b < count; b++) {
      const lxP = getHoleCoords(makeRailHole(b, 'L+', cfg.rows, cfg.rows), undefined, holeOpts);
      const rxP = getHoleCoords(makeRailHole(b, 'R+', cfg.rows, cfg.rows), undefined, holeOpts);
      const lxN = getHoleCoords(makeRailHole(b, 'L-', Math.max(1, cfg.rows - 1), cfg.rows), undefined, holeOpts);
      const rxN = getHoleCoords(makeRailHole(b, 'R-', Math.max(1, cfg.rows - 1), cfg.rows), undefined, holeOpts);
      if (lxP && rxP) {
        root.add(
          makeWireArch(
            `rail-inner+:${b}`,
            toWorld(lxP.x, lxP.y),
            toWorld(rxP.x, rxP.y),
            0.34,
            '#DC2626',
            'none',
            [],
            metalMat,
            disposables
          ).grp
        );
      }
      if (lxN && rxN) {
        root.add(
          makeWireArch(
            `rail-inner-:${b}`,
            toWorld(lxN.x, lxN.y),
            toWorld(rxN.x, rxN.y),
            0.28,
            '#2563EB',
            'none',
            [],
            metalMat,
            disposables
          ).grp
        );
      }

      if (b < count - 1) {
        const p1 = getHoleCoords(makeRailHole(b, 'R+', 1, cfg.rows), undefined, holeOpts);
        const p2 = getHoleCoords(makeRailHole(b + 1, 'L+', 1, cfg.rows), undefined, holeOpts);
        const n1 = getHoleCoords(makeRailHole(b, 'R-', 2, cfg.rows), undefined, holeOpts);
        const n2 = getHoleCoords(makeRailHole(b + 1, 'L-', 2, cfg.rows), undefined, holeOpts);
        if (p1 && p2) {
          root.add(
            makeWireArch(
              `rail-link+:${b}`,
              toWorld(p1.x, p1.y),
              toWorld(p2.x, p2.y),
              0.38,
              '#DC2626',
              'none',
              [],
              metalMat,
              disposables
            ).grp
          );
        }
        if (n1 && n2) {
          root.add(
            makeWireArch(
              `rail-link-:${b}`,
              toWorld(n1.x, n1.y),
              toWorld(n2.x, n2.y),
              0.32,
              '#2563EB',
              'none',
              [],
              metalMat,
              disposables
            ).grp
          );
        }
      }
    }
  }

  // Instanced sockets & copper pads (both Top PTH when double-sided AND Bottom copper layer!)
  if (allSocketPositions.length > 0) {
    const padHex = PAD_PLATING_HEX[cfg.padPlating];
    const padMetalMat = new THREE.MeshStandardMaterial({
      color: padHex,
      metalness: 0.9,
      roughness: 0.22,
      envMapIntensity: 1.2,
    });
    const drillMat = new THREE.MeshStandardMaterial({ color: 0x05080f, roughness: 0.85, metalness: 0.05 });
    const dummy = new THREE.Object3D();

    if (isSolderBoard) {
      const botPadGeo = new THREE.CylinderGeometry(0.138, 0.138, 0.016, 16);
      const drillGeo = new THREE.CylinderGeometry(0.062, 0.062, pcbThickness + 0.025, 10);
      disposables.push(padMetalMat, drillMat, botPadGeo, drillGeo);

      const botPadInst = new THREE.InstancedMesh(botPadGeo, padMetalMat, allSocketPositions.length);
      const drillInst = new THREE.InstancedMesh(drillGeo, drillMat, allSocketPositions.length);
      allSocketPositions.forEach((item, idx) => {
        dummy.position.set(item.pos.x, bottomFaceY - 0.008, item.pos.z);
        dummy.updateMatrix();
        botPadInst.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(item.pos.x, BOARD_TOP_Y - pcbThickness / 2 + 0.002, item.pos.z);
        dummy.updateMatrix();
        drillInst.setMatrixAt(idx, dummy.matrix);
      });
      botPadInst.instanceMatrix.needsUpdate = true;
      drillInst.instanceMatrix.needsUpdate = true;
      botPadInst.computeBoundingSphere();
      drillInst.computeBoundingSphere();
      root.add(botPadInst, drillInst);

      // Top plated through-holes on double-sided FR-4 or Perma-Proto
      if (cfg.isDoubleSided) {
        const topPadInst = new THREE.InstancedMesh(botPadGeo, padMetalMat, allSocketPositions.length);
        allSocketPositions.forEach((item, idx) => {
          dummy.position.set(item.pos.x, BOARD_TOP_Y + 0.007, item.pos.z);
          dummy.updateMatrix();
          topPadInst.setMatrixAt(idx, dummy.matrix);
        });
        topPadInst.instanceMatrix.needsUpdate = true;
        topPadInst.computeBoundingSphere();
        root.add(topPadInst);
      }
    } else {
      // Crisp recessed dark ABS sockets cleanly above decalTop with inner recessed spring clip blades
      const socketOuterGeo = new THREE.BoxGeometry(0.195, 0.009, 0.195);
      const socketOuterMat = new THREE.MeshStandardMaterial({ color: 0x090c12, roughness: 0.88, metalness: 0.04 });
      const socketClipGeo = new THREE.BoxGeometry(0.092, 0.005, 0.042);
      const socketClipMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.84, roughness: 0.32 });
      disposables.push(padMetalMat, drillMat, socketOuterGeo, socketOuterMat, socketClipGeo, socketClipMat);

      const outerInst = new THREE.InstancedMesh(socketOuterGeo, socketOuterMat, allSocketPositions.length);
      const clipInst = new THREE.InstancedMesh(socketClipGeo, socketClipMat, allSocketPositions.length);
      allSocketPositions.forEach((item, idx) => {
        dummy.position.set(item.pos.x, BOARD_TOP_Y + 0.0095, item.pos.z);
        dummy.updateMatrix();
        outerInst.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(item.pos.x, BOARD_TOP_Y + 0.009, item.pos.z);
        dummy.updateMatrix();
        clipInst.setMatrixAt(idx, dummy.matrix);
      });
      outerInst.instanceMatrix.needsUpdate = true;
      clipInst.instanceMatrix.needsUpdate = true;
      outerInst.computeBoundingSphere();
      clipInst.computeBoundingSphere();
      root.add(outerInst, clipInst);
    }

    // Real-time Continuity Highlighting on BOTH top and bottom faces
    const targetNet =
      highlightedNetId ?? (probedHole ? snapshot.holes[probedHole]?.netId ?? null : null);
    if (targetNet || probedHole) {
      const activeHoles = allSocketPositions.filter((item) => {
        if (item.holeId === probedHole) return true;
        return Boolean(targetNet && snapshot.holes[item.holeId]?.netId === targetNet);
      });
      if (activeHoles.length > 0) {
        const ringGeoTop = new THREE.RingGeometry(0.11, 0.175, 16);
        ringGeoTop.rotateX(-Math.PI / 2);
        const ringGeoBot = new THREE.RingGeometry(0.11, 0.175, 16);
        ringGeoBot.rotateX(Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        });
        disposables.push(ringGeoTop, ringGeoBot, ringMat);
        const hlTop = new THREE.InstancedMesh(ringGeoTop, ringMat, activeHoles.length);
        const hlBot = new THREE.InstancedMesh(ringGeoBot, ringMat, activeHoles.length);
        activeHoles.forEach((h, i) => {
          dummy.position.set(h.pos.x, BOARD_TOP_Y + 0.024, h.pos.z);
          dummy.updateMatrix();
          hlTop.setMatrixAt(i, dummy.matrix);
          dummy.position.set(h.pos.x, bottomFaceY - 0.022, h.pos.z);
          dummy.updateMatrix();
          hlBot.setMatrixAt(i, dummy.matrix);
        });
        hlTop.instanceMatrix.needsUpdate = true;
        hlBot.instanceMatrix.needsUpdate = true;
        hlTop.computeBoundingSphere();
        hlBot.computeBoundingSphere();
        root.add(hlTop, hlBot);
      }
    }
  }

  // === 2. BUILD 3D JUMPERS, BOTTOM COPPER WIRES, VOLTAGE COLORS & CURRENT FLOW DATA ===
  // Compute rough XZ bounding boxes + clearance heights for tall board-mounted components
  const wireClearanceBoxes: WireClearanceBox[] = [];
  for (const comp of components) {
    if (comp.anchorHole.startsWith('ws:')) continue;
    const cat = COMPONENT_CATALOG[comp.type];
    if (!cat || cat.placement === 'probe') continue;
    let heightLift = 0.0;
    const t = comp.type;
    if (t.startsWith('IC_') || t.startsWith('REG_') || t === 'NE555') heightLift = 0.48;
    else if (t === 'CAP_ELECTROLYTIC' || t === 'POTENTIOMETER' || t === 'PUSH_BUTTON' || t === 'SLIDE_SWITCH' || t === 'TOGGLE_SWITCH' || t === 'ROCKER_SWITCH') heightLift = 0.78;
    else if (
      t.startsWith('ARDUINO_') ||
      t === 'ESP32' ||
      t === 'ESP8266' ||
      t === 'OLED_DISPLAY' ||
      t === 'LCD_16X2' ||
      t === 'LCD_20X4_I2C' ||
      t.startsWith('RELAY_') ||
      t === 'PIEZO_BUZZER'
    ) heightLift = 1.08;
    else if (t === 'LED' || t === 'LED_RGB' || t === 'SEVEN_SEG') heightLift = 0.85;
    if (heightLift <= 0) continue;

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const ph of comp.pinHoles) {
      const pc = getHoleCoords(ph, components, holeOpts);
      if (!pc) continue;
      const pw = toWorld(pc.x, pc.y);
      if (pw.x < minX) minX = pw.x;
      if (pw.x > maxX) maxX = pw.x;
      if (pw.z < minZ) minZ = pw.z;
      if (pw.z > maxZ) maxZ = pw.z;
    }
    if (Number.isFinite(minX)) {
      wireClearanceBoxes.push({
        minX: minX - 0.14,
        maxX: maxX + 0.14,
        minZ: minZ - 0.14,
        maxZ: maxZ + 0.14,
        topY: BOARD_TOP_Y + heightLift,
      });
    }
  }

  wires.forEach((wire, idx) => {
    if (!wire.fromHole || !wire.toHole || wire.fromHole === wire.toHole) return;
    const c1 = getHoleCoords(wire.fromHole, components, holeOpts);
    const c2 = getHoleCoords(wire.toHole, components, holeOpts);
    if (!c1 || !c2) return;
    const p1 = toWorld(c1.x, c1.y);
    const p2 = toWorld(c2.x, c2.y);
    const dist = p1.distanceTo(p2);
    if (dist < 0.025) return;
    const arch = Math.min(2.15, Math.max(0.42, dist * 0.22 + (idx % 4) * 0.09));
    const stFrom = snapshot.holes[wire.fromHole];
    const net = stFrom?.netId;
    const hl =
      selectedId === wire.id
        ? 'selected'
        : highlightedNetId && net === highlightedNetId
        ? 'net'
        : 'none';
    const wpsWorld = (wire.waypoints ?? []).map((wp) => toWorld(wp.x, wp.y));

    let minClearanceY: number | undefined;
    if ((wire.layer ?? 'top') === 'top') {
      let maxHitTop = 0;
      for (const box of wireClearanceBoxes) {
        const startInside = p1.x >= box.minX && p1.x <= box.maxX && p1.z >= box.minZ && p1.z <= box.maxZ;
        const endInside = p2.x >= box.minX && p2.x <= box.maxX && p2.z >= box.minZ && p2.z <= box.maxZ;
        if (startInside && endInside) continue;
        if (segmentIntersectsBoxXZ(p1.x, p1.z, p2.x, p2.z, box.minX, box.maxX, box.minZ, box.maxZ)) {
          if (box.topY > maxHitTop) maxHitTop = box.topY;
        }
      }
      if (maxHitTop > 0) minClearanceY = maxHitTop + 0.14;
    }

    let effectiveColor = sanitizeWireHex(wire.color, '#22D3EE');
    if (wireVoltageOverlay) {
      const v = stFrom?.voltage ?? null;
      if (stFrom?.logic === 'CONFLICT') effectiveColor = '#EF4444';
      else if (v !== null && v >= 4.0) effectiveColor = '#10B981';
      else if (v !== null && v >= 1.5) effectiveColor = '#F59E0B';
      else if (v !== null && Math.abs(v) < 0.45) effectiveColor = '#38BDF8';
      else effectiveColor = '#64748B';
    }

    const { grp: wireGrp, curve } = makeWireArch(
      wire.id,
      p1,
      p2,
      arch,
      effectiveColor,
      hl,
      wpsWorld,
      metalMat,
      disposables,
      {
        layer: wire.layer ?? 'top',
        wireStyle: wire.wireStyle ?? 'insulated',
        routingStyle: wire.routingStyle ?? 'curved',
        wireGaugeMm: wire.wireGaugeMm ?? 0.6,
        bottomY: bottomFaceY,
        laneIndex: idx,
        minClearanceY,
      }
    );
    root.add(wireGrp);

    if (currentFlowOverlay && stFrom?.voltage !== null && stFrom?.voltage !== undefined) {
      const speedMag = stFrom.voltage >= 0.5 ? Math.min(2.2, 0.35 + Math.abs(stFrom.voltage) * 0.14) : 0.28;
      handles.flowWires.push({
        curve,
        speed: stFrom.voltage >= 0.4 ? speedMag : -speedMag * 0.6,
        color: new THREE.Color(stFrom.voltage >= 3.5 ? '#22C55E' : stFrom.voltage >= 1.0 ? '#FBBF24' : '#38BDF8'),
      });
    }
  });

  if (currentFlowOverlay && handles.flowWires.length > 0) {
    const dotGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const totalDots = Math.min(240, handles.flowWires.length * 3);
    disposables.push(dotGeo, dotMat);
    const flowInst = new THREE.InstancedMesh(dotGeo, dotMat, totalDots);
    for (let i = 0; i < totalDots; i++) {
      const fw = handles.flowWires[i % handles.flowWires.length];
      flowInst.setColorAt(i, fw.color);
    }
    if (flowInst.instanceColor) flowInst.instanceColor.needsUpdate = true;
    flowInst.computeBoundingSphere();
    handles.flowInst = flowInst;
    root.add(flowInst);
  }

  // === 2b. BUILD 3D SOLDER JOINTS (AUTOMATIC LEAD FILLETS + MANUAL JOINTS) & SOLDER BRIDGES ===
  const autoSolderedHoles = new Set<string>();
  if (isSolderBoard && autoSolderMode !== false) {
    for (const c of components) {
      if (COMPONENT_CATALOG[c.type].placement === 'probe') continue;
      for (const h of c.pinHoles) {
        if (!h.startsWith('mod:')) autoSolderedHoles.add(h);
      }
    }
  }
  const hasAnySolder = solderJoints.length > 0 || solderBridges.length > 0 || autoSolderedHoles.size > 0;
  if (hasAnySolder) {
    const filletPts: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.142, 0.0),
      new THREE.Vector2(0.11, 0.03),
      new THREE.Vector2(0.072, 0.075),
      new THREE.Vector2(0.045, 0.135),
      new THREE.Vector2(0.0, 0.145),
    ];
    const filletTopGeo = new THREE.LatheGeometry(filletPts, 16);
    const filletBotGeo = filletTopGeo.clone();
    filletBotGeo.rotateX(Math.PI);
    const clippedPinGeo = new THREE.CylinderGeometry(0.02, 0.015, 0.19, 8);
    const coldBlobGeo = new THREE.SphereGeometry(0.12, 12, 10);
    coldBlobGeo.scale(1.05, 0.72, 1.05);
    const fluxRingGeo = new THREE.RingGeometry(0.12, 0.195, 20);
    fluxRingGeo.rotateX(isSolderBoard ? Math.PI / 2 : -Math.PI / 2);

    const goodSolderMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      metalness: 0.96,
      roughness: 0.12,
      envMapIntensity: 1.35,
    });
    const coldSolderMat = new THREE.MeshStandardMaterial({
      color: 0x8b95a5,
      metalness: 0.35,
      roughness: 0.84,
      envMapIntensity: 0.35,
    });
    const burntSolderMat = new THREE.MeshStandardMaterial({
      color: 0x9ca3af,
      metalness: 0.65,
      roughness: 0.45,
      envMapIntensity: 0.65,
    });
    const rosinHaloMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const scorchHaloMat = new THREE.MeshBasicMaterial({
      color: 0x3b1f0e,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    disposables.push(
      filletTopGeo,
      filletBotGeo,
      clippedPinGeo,
      coldBlobGeo,
      fluxRingGeo,
      goodSolderMat,
      coldSolderMat,
      burntSolderMat,
      rosinHaloMat,
      scorchHaloMat
    );

    const onBot = isSolderBoard;
    const baseBeadY = onBot ? bottomFaceY - 0.008 : BOARD_TOP_Y + 0.008;

    const addSolderPadAt = (
      pos: THREE.Vector3,
      quality: SolderJoint['quality'],
      userData: Record<string, unknown>,
      withClippedPin = false
    ) => {
      const mat =
        quality === 'cold'
          ? coldSolderMat
          : quality === 'overheated'
          ? burntSolderMat
          : goodSolderMat;
      const beadGeo = quality === 'cold' ? coldBlobGeo : onBot ? filletBotGeo : filletTopGeo;
      const bead = new THREE.Mesh(beadGeo, mat);
      bead.position.set(
        pos.x,
        quality === 'cold' ? (onBot ? bottomFaceY - 0.055 : BOARD_TOP_Y + 0.055) : baseBeadY,
        pos.z
      );
      bead.castShadow = true;
      bead.userData = userData;
      root.add(bead);

      if (withClippedPin && onBot) {
        const pinTip = new THREE.Mesh(clippedPinGeo, metalMat);
        pinTip.position.set(pos.x, bottomFaceY - 0.09, pos.z);
        root.add(pinTip);
      }

      if (quality === 'good' || quality === 'overheated') {
        const halo = new THREE.Mesh(fluxRingGeo, quality === 'overheated' ? scorchHaloMat : rosinHaloMat);
        halo.position.set(pos.x, onBot ? bottomFaceY - 0.011 : BOARD_TOP_Y + 0.011, pos.z);
        halo.userData = userData;
        root.add(halo);
      }
    };

    const manualJointSet = new Set(solderJoints.map((j) => j.holeId));
    autoSolderedHoles.forEach((hid) => {
      if (manualJointSet.has(hid)) return;
      const c = getHoleCoords(hid, components, holeOpts);
      if (!c) return;
      addSolderPadAt(toWorld(c.x, c.y), 'good', { autoPinHole: hid }, true);
    });

    for (const joint of solderJoints) {
      const c = getHoleCoords(joint.holeId, components, holeOpts);
      if (!c) continue;
      addSolderPadAt(
        toWorld(c.x, c.y),
        joint.quality,
        { solderJointId: joint.id },
        autoSolderedHoles.has(joint.holeId)
      );
    }

    for (const bridge of solderBridges) {
      const c1 = getHoleCoords(bridge.fromHole, components, holeOpts);
      const c2 = getHoleCoords(bridge.toHole, components, holeOpts);
      if (!c1 || !c2) continue;
      const p1 = toWorld(c1.x, c1.y);
      const p2 = toWorld(c2.x, c2.y);
      const ud = { solderBridgeId: bridge.id };

      addSolderPadAt(p1, bridge.quality, ud);
      addSolderPadAt(p2, bridge.quality, ud);

      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const dist = p1.distanceTo(p2);
      const lift = Math.min(0.14, 0.045 + dist * 0.035);
      const yDir = onBot ? -1 : 1;
      const bY = onBot ? bottomFaceY : BOARD_TOP_Y;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p1.x, bY + yDir * 0.04, p1.z),
        new THREE.Vector3(mid.x, bY + yDir * lift, mid.z),
        new THREE.Vector3(p2.x, bY + yDir * 0.04, p2.z),
      ]);
      const bridgeGeo = new THREE.TubeGeometry(curve, 16, 0.072, 10, false);
      disposables.push(bridgeGeo);
      const mat =
        bridge.quality === 'cold'
          ? coldSolderMat
          : bridge.quality === 'overheated'
          ? burntSolderMat
          : goodSolderMat;
      const mesh = new THREE.Mesh(bridgeGeo, mat);
      mesh.castShadow = true;
      mesh.userData = ud;
      root.add(mesh);
    }
  }

  let activePointLights = 0;
  const batterySideCounts = { left: 0, right: 0, top: 0, bottom: 0 };

  // === 3. BUILD 3D COMPONENTS ===
  for (const comp of components) {
    const cat = getCatalogForComponent(comp);
    const isSelected = selectedId === comp.id;

    // A) WORKSPACE MODULES
    if (comp.anchorHole.startsWith('ws:')) {
      const ws = parseWorkspaceAnchor(comp.anchorHole);
      if (!ws) continue;
      const wSvg = cat.widthPx ?? 140;
      const hSvg = cat.heightPx ?? 96;
      const center = toWorld(ws.x + wSvg / 2, ws.y + hSvg / 2);
      const w = wSvg * WORLD_SCALE;
      const d = hSvg * WORLD_SCALE;
      const rotDeg = getEffectiveRotation(comp.props);
      const stackYOffset = comp.props.stackedOnId ? 0.44 : 0;
      const grp = new THREE.Group();
      grp.position.set(center.x, stackYOffset, center.z);

      const bodyGrp = new THREE.Group();
      bodyGrp.rotation.y = -THREE.MathUtils.degToRad(rotDeg);
      grp.add(bodyGrp);

      const modShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 1.18, d * 1.18).rotateX(-Math.PI / 2),
        contactMat
      );
      disposables.push(modShadow.geometry);
      modShadow.position.y = 0.015;
      bodyGrp.add(modShadow);

      const pcbColor =
        comp.type === 'ARDUINO_UNO' || comp.type === 'ARDUINO_NANO'
          ? 0x006e80
          : comp.type === 'ESP32' || comp.type === 'ESP8266'
          ? 0x1b2230
          : comp.type === 'RPI_PICO' || comp.type === 'RPI_GPIO'
          ? 0x14532d
          : comp.type === 'L298N'
          ? 0x7f1d1d
          : comp.type === 'SENSOR_HCSR04'
          ? 0x1d4ed8
          : 0x172030;

      const boardH = comp.type === 'DC_POWER_SUPPLY' ? 1.15 : 0.16;
      const isUnoFamily = comp.type === 'ARDUINO_UNO' || comp.type === 'ARDUINO_NANO';
      const pcbGeo = createRoundedBoxGeo(w, boardH, d, 0.14);
      const pcbMat = new THREE.MeshPhysicalMaterial({
        color: pcbColor,
        bumpMap: isUnoFamily ? carPack.unoBump : undefined,
        bumpScale: isUnoFamily ? 0.026 : 0,
        roughness: 0.34,
        metalness: 0.14,
        clearcoat: 0.52,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.65,
      });
      disposables.push(pcbGeo, pcbMat);
      const pcb = new THREE.Mesh(pcbGeo, pcbMat);
      pcb.position.y = 0.02;
      pcb.castShadow = true;
      pcb.receiveShadow = true;
      bodyGrp.add(pcb);

      if (cat.category === 'mcu' || comp.type === 'SENSOR_HCSR04' || comp.type === 'L298N') {
        let silkTex: THREE.CanvasTexture;
        let silkBump: THREE.CanvasTexture | undefined;
        let silkBumpScale = 0;
        let rotateForLandscape = false;
        let silkClearcoat = 0.44;
        let silkRoughness = 0.36;
        let silkMetalness = 0.12;

        if (comp.type === 'ESP32' || comp.type === 'ESP8266') {
          silkTex = carPack.esp32Top;
          rotateForLandscape = w > d;
          silkClearcoat = 0.46;
          silkRoughness = 0.36;
          silkMetalness = 0.15;
        } else if (comp.type === 'ARDUINO_UNO') {
          silkTex = carPack.unoTop;
          silkBump = carPack.unoBump;
          silkBumpScale = 0.032;
          silkClearcoat = 0.52;
          silkRoughness = 0.34;
          silkMetalness = 0.14;
        } else if (comp.type === 'SENSOR_HCSR04') {
          silkTex = carPack.hcsr04Face;
          silkClearcoat = 0.42;
          silkRoughness = 0.36;
          silkMetalness = 0.12;
        } else if (comp.type === 'L298N') {
          silkTex = carPack.l9110sTop;
          rotateForLandscape = w > d;
          silkClearcoat = 0.46;
          silkRoughness = 0.38;
          silkMetalness = 0.12;
        } else {
          silkTex = getMcuSilkscreenTexture(comp.type, cat.shortName, texCache);
          silkClearcoat = 0.38;
          silkRoughness = 0.40;
          silkMetalness = 0.10;
        }

        const silkGeo = rotateForLandscape
          ? new THREE.PlaneGeometry(d * 0.90, w * 0.94)
          : new THREE.PlaneGeometry(w * 0.94, d * 0.90);
        if (rotateForLandscape) {
          silkGeo.rotateZ(-Math.PI / 2);
        }
        silkGeo.rotateX(-Math.PI / 2);

        const silkMat = new THREE.MeshPhysicalMaterial({
          map: silkTex,
          bumpMap: silkBump,
          bumpScale: silkBumpScale,
          roughness: silkRoughness,
          metalness: silkMetalness,
          clearcoat: silkClearcoat,
          clearcoatRoughness: 0.24,
          envMapIntensity: 0.62,
          polygonOffset: true,
          polygonOffsetFactor: -1,
          polygonOffsetUnits: -1,
        });
        disposables.push(silkGeo, silkMat);
        const silkMesh = new THREE.Mesh(silkGeo, silkMat);
        silkMesh.position.set(0, boardH + 0.024, 0);
        bodyGrp.add(silkMesh);
      }

      if (isSelected) {
        const ringGeo = new THREE.RingGeometry(Math.max(w, d) * 0.56, Math.max(w, d) * 0.61, 4);
        ringGeo.rotateZ(Math.PI / 4);
        ringGeo.rotateX(-Math.PI / 2);
        disposables.push(ringGeo);
        const sel = new THREE.Mesh(ringGeo, selectOutlineMat);
        sel.position.y = 0.035;
        bodyGrp.add(sel);
      }

      const pinPositions = getModulePinPositions(comp);
      const pinHeaderGeo = new THREE.BoxGeometry(0.085, 0.24, 0.085);
      const hdrPlasticGeo = new THREE.BoxGeometry(0.18, 0.15, 0.18);
      disposables.push(pinHeaderGeo, hdrPlasticGeo);
      for (const pin of pinPositions) {
        const wp = toWorld(pin.x, pin.y);
        const lx = wp.x - center.x;
        const lz = wp.z - center.z;
        const hdr = new THREE.Mesh(hdrPlasticGeo, darkEpoxyMat);
        hdr.position.set(lx, boardH + 0.08, lz);
        const metalPin = new THREE.Mesh(pinHeaderGeo, goldPinMat);
        metalPin.position.set(lx, boardH + 0.17, lz);
        grp.add(hdr, metalPin);
      }

      // Specialized 3D Hardware Details per Workspace Module
      if (cat.category === 'mcu') {
        const usbGeo = new THREE.BoxGeometry(0.6, 0.3, 0.65);
        const mcuChipGeo = new THREE.BoxGeometry(w * 0.34, 0.12, d * 0.28);
        const oscGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.26, 12);
        oscGeo.rotateZ(Math.PI / 2);
        disposables.push(usbGeo, mcuChipGeo, oscGeo);

        const usb = new THREE.Mesh(usbGeo, metalMat);
        usb.position.set(-w * 0.4, boardH + 0.16, -d * 0.12);
        usb.castShadow = true;

        if (comp.type === 'ESP32' || comp.type === 'ESP8266') {
          // Brushed aluminum RF shield can
          const rfGeo = new THREE.BoxGeometry(w * 0.36, 0.18, d * 0.45);
          disposables.push(rfGeo);
          const rfCan = new THREE.Mesh(rfGeo, metalMat);
          rfCan.position.set(w * 0.12, boardH + 0.11, 0);
          rfCan.castShadow = true;
          bodyGrp.add(rfCan);
        } else {
          const chip = new THREE.Mesh(mcuChipGeo, darkEpoxyMat);
          chip.position.set(0.12, boardH + 0.08, 0);
          bodyGrp.add(chip);
        }

        if (comp.type === 'ARDUINO_UNO') {
          // Barrel jack & Red Reset button
          const jackGeo = new THREE.BoxGeometry(0.68, 0.38, 0.44);
          const rstBaseGeo = new THREE.BoxGeometry(0.22, 0.08, 0.22);
          const rstBtnGeo = new THREE.CylinderGeometry(0.07, 0.07, 0.1, 12);
          const rstMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
          disposables.push(jackGeo, rstBaseGeo, rstBtnGeo, rstMat);

          const jack = new THREE.Mesh(jackGeo, darkEpoxyMat);
          jack.position.set(-w * 0.36, boardH + 0.2, d * 0.26);
          jack.castShadow = true;
          const rstBase = new THREE.Mesh(rstBaseGeo, metalMat);
          rstBase.position.set(-w * 0.22, boardH + 0.06, -d * 0.28);
          const rstBtn = new THREE.Mesh(rstBtnGeo, rstMat);
          rstBtn.position.set(-w * 0.22, boardH + 0.12, -d * 0.28);
          bodyGrp.add(jack, rstBase, rstBtn);
        }

        const osc = new THREE.Mesh(oscGeo, metalMat);
        osc.position.set(-w * 0.12, boardH + 0.09, d * 0.15);
        bodyGrp.add(usb, osc);
      } else if (comp.type === 'LCD_16X2' || comp.type === 'OLED_DISPLAY') {
        const isLcd = comp.type === 'LCD_16X2';
        const bezelGeo = new THREE.BoxGeometry(w * 0.86, 0.26, d * 0.58);
        const screenGeo = new THREE.PlaneGeometry(w * 0.78, d * 0.48);
        screenGeo.rotateX(-Math.PI / 2);
        const { canvas, ctx, texture } = createScreenCanvasTexture(256, 128, texCache.maxAnisotropy);
        const screenMat = new THREE.MeshBasicMaterial({ map: texture });
        disposables.push(bezelGeo, screenGeo, screenMat, texture);

        const bezel = new THREE.Mesh(bezelGeo, darkEpoxyMat);
        bezel.position.set(0, boardH + 0.13, 0.04);
        bezel.castShadow = true;
        const scr = new THREE.Mesh(screenGeo, screenMat);
        scr.position.set(0, boardH + 0.265, 0.04);
        bodyGrp.add(bezel, scr);
        handles.screens.set(comp.id, {
          kind: isLcd ? 'lcd' : 'oled',
          canvas,
          ctx,
          texture,
          lastKey: '',
        });
      } else if (comp.type === 'DC_POWER_SUPPLY') {
        const screenGeo = new THREE.PlaneGeometry(w * 0.72, d * 0.44);
        screenGeo.rotateX(-Math.PI / 2);
        const { canvas, ctx, texture } = createScreenCanvasTexture(256, 128, texCache.maxAnisotropy);
        const screenMat = new THREE.MeshBasicMaterial({ map: texture });
        const knobGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.28, 18);
        disposables.push(screenGeo, screenMat, texture, knobGeo);

        const scr = new THREE.Mesh(screenGeo, screenMat);
        scr.position.set(0, boardH + 0.025, -0.2);
        const knob = new THREE.Mesh(knobGeo, metalMat);
        knob.position.set(w * 0.25, boardH + 0.15, d * 0.25);
        bodyGrp.add(scr, knob);
        handles.screens.set(comp.id, { kind: 'psu', canvas, ctx, texture, lastKey: '' });
      } else if (comp.type === 'NEOPIXEL_STRIP') {
        const pxGeo = new THREE.BoxGeometry(0.32, 0.12, 0.32);
        disposables.push(pxGeo);
        const mats: THREE.MeshStandardMaterial[] = [];
        for (let i = 0; i < 8; i++) {
          const m = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            emissive: 0x000000,
            emissiveIntensity: 1.5,
            roughness: 0.25,
          });
          disposables.push(m);
          mats.push(m);
          const px = new THREE.Mesh(pxGeo, m);
          px.position.set(-w * 0.38 + i * (w * 0.11), boardH + 0.08, 0);
          bodyGrp.add(px);
        }
        handles.neopixels.set(comp.id, mats);
      } else if (comp.type === 'DC_MOTOR') {
        const motorCanGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.9, 20);
        const shaftGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10);
        const bladeGeo = new THREE.BoxGeometry(1.15, 0.05, 0.16);
        const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35 });
        disposables.push(motorCanGeo, shaftGeo, bladeGeo, bladeMat);

        const can = new THREE.Mesh(motorCanGeo, metalMat);
        can.position.set(0, boardH + 0.47, 0);
        can.castShadow = true;
        const rotor = new THREE.Group();
        rotor.position.set(0, boardH + 1.07, 0);
        const shaft = new THREE.Mesh(shaftGeo, metalMat);
        shaft.position.y = -0.15;
        const b1 = new THREE.Mesh(bladeGeo, bladeMat);
        const b2 = new THREE.Mesh(bladeGeo, bladeMat);
        b2.rotation.y = Math.PI / 2;
        rotor.add(shaft, b1, b2);
        bodyGrp.add(can, rotor);
        handles.motors.set(comp.id, { rotor });
      } else if (comp.type === 'SERVO_MOTOR' || comp.type === 'STEPPER_28BYJ48') {
        const isStepper = comp.type === 'STEPPER_28BYJ48';
        const bodyGeo = isStepper
          ? new THREE.CylinderGeometry(0.65, 0.65, 0.55, 20)
          : new THREE.BoxGeometry(1.15, 0.74, 0.68);
        const earGeo = new THREE.BoxGeometry(1.48, 0.08, 0.68);
        const bodyMat = new THREE.MeshPhysicalMaterial({
          color: isStepper ? 0xdbe3ec : 0x1d4ed8,
          bumpMap: isStepper ? carPack.brushedSteelBump : undefined,
          bumpScale: isStepper ? 0.012 : 0,
          roughness: isStepper ? 0.2 : 0.24,
          metalness: isStepper ? 0.92 : 0.06,
          clearcoat: isStepper ? 0 : 0.85,
          clearcoatRoughness: 0.12,
          transparent: !isStepper,
          opacity: isStepper ? 1 : 0.92,
          envMapIntensity: isStepper ? 1.1 : 0.85,
        });
        const hornGeo = new THREE.BoxGeometry(0.18, 0.08, 0.96);
        const hornMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32 });
        const gearCapGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 16);
        disposables.push(bodyGeo, earGeo, bodyMat, hornGeo, hornMat, gearCapGeo);

        const body = new THREE.Mesh(bodyGeo, bodyMat);
        body.position.set(0, boardH + 0.34, 0);
        body.castShadow = true;
        if (!isStepper) {
          const ears = new THREE.Mesh(earGeo, bodyMat);
          ears.position.set(0, boardH + 0.46, 0);
          const cap = new THREE.Mesh(gearCapGeo, bodyMat);
          cap.position.set(0.18, boardH + 0.74, 0);
          const labelGeo = new THREE.PlaneGeometry(1.06, 0.46);
          const labelMat = new THREE.MeshStandardMaterial({
            map: carPack.servoLabel,
            roughness: 0.38,
            metalness: 0.05,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          });
          disposables.push(labelGeo, labelMat);
          const labelFront = new THREE.Mesh(labelGeo, labelMat);
          labelFront.position.set(0, boardH + 0.24, 0.344);
          const labelBack = new THREE.Mesh(labelGeo, labelMat);
          labelBack.rotation.y = Math.PI;
          labelBack.position.set(0, boardH + 0.24, -0.344);
          bodyGrp.add(ears, cap, labelFront, labelBack);
        }
        const horn = new THREE.Group();
        horn.position.set(isStepper ? 0 : 0.18, boardH + 0.82, 0);
        const hornMesh = new THREE.Mesh(hornGeo, hornMat);
        hornMesh.position.z = 0.28;
        const hubGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.1, 14);
        disposables.push(hubGeo);
        horn.add(hornMesh, new THREE.Mesh(hubGeo, hornMat));
        bodyGrp.add(body, horn);
        handles.servos.set(comp.id, { horn, isStepper });
      } else if (comp.type === 'SENSOR_HCSR04') {
        const cylGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.5, 20);
        const meshMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.44, metalness: 0.58 });
        const xtalGeo = new THREE.BoxGeometry(0.28, 0.12, 0.12);
        disposables.push(cylGeo, meshMat, xtalGeo);
        for (const sx of [-0.66, 0.66]) {
          const can = new THREE.Mesh(cylGeo, metalMat);
          can.position.set(sx, boardH + 0.25, -0.05);
          can.castShadow = true;
          const core = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.51, 16), meshMat);
          disposables.push(core.geometry);
          core.position.set(sx, boardH + 0.25, -0.05);
          bodyGrp.add(can, core);
        }
        const xtal = new THREE.Mesh(xtalGeo, metalMat);
        xtal.position.set(0, boardH + 0.08, -0.2);
        bodyGrp.add(xtal);
      } else if (comp.type === 'KEYPAD_4X4') {
        const keys = [
          ['1', '2', '3', 'A'],
          ['4', '5', '6', 'B'],
          ['7', '8', '9', 'C'],
          ['*', '0', '#', 'D'],
        ];
        const keyGeo = new THREE.BoxGeometry(0.45, 0.14, 0.42);
        disposables.push(keyGeo);
        keys.forEach((rowArr, r) => {
          rowArr.forEach((k, ci) => {
            const pressed = comp.props.activeKey === k;
            const km = new THREE.MeshStandardMaterial({
              color: pressed ? 0xf59e0b : 0x334155,
              roughness: 0.45,
            });
            disposables.push(km);
            const cap = new THREE.Mesh(keyGeo, km);
            cap.position.set(-0.85 + ci * 0.56, boardH + (pressed ? 0.04 : 0.1), -0.82 + r * 0.54);
            cap.userData = { compId: comp.id, key: k };
            bodyGrp.add(cap);
          });
        });
      }

      tagSubtree(grp, { compId: comp.id });
      root.add(grp);
      continue;
    }

    // B) BREADBOARD COMPONENTS
    const pts = comp.pinHoles
      .map((h) => getHoleCoords(h, components, holeOpts))
      .filter((p): p is { x: number; y: number } => Boolean(p))
      .map((p) => toWorld(p.x, p.y));
    if (pts.length === 0) continue;

    const isDamaged =
      Boolean(snapshot.leds[comp.id]?.burnedOut) ||
      Boolean(snapshot.capacitors[comp.id]?.reversePolarity) ||
      Boolean(snapshot.resistors[comp.id]?.overPower) ||
      snapshot.alerts.some((a) => a.severity === 'error' && a.componentId === comp.id);
    if (isDamaged) {
      const pCenter = pts.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(pts.length);
      handles.damagedSpots.push(new THREE.Vector3(pCenter.x, BOARD_TOP_Y + 0.35, pCenter.z));
    }

    const grp = new THREE.Group();

    // 1. 7-Segment Display
    if (comp.type === 'SEVEN_SEG' && pts.length >= 10) {
      const rotDeg = getEffectiveRotation(comp.props);
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minZ = Math.min(...pts.map((p) => p.z));
      const maxZ = Math.max(...pts.map((p) => p.z));
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const w = maxX - minX + 0.52;
      const d = maxZ - minZ + 0.55;

      pts.forEach((p) => addBentLead(grp, p, BOARD_TOP_Y + 0.15));

      const bodyGeo = createRoundedBoxGeo(w, 0.46, d, 0.08);
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.45 });
      disposables.push(bodyGeo, bodyMat);
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      body.position.set(cx, BOARD_TOP_Y + 0.1, cz);
      body.castShadow = true;
      grp.add(body);

      const makeSegMat = () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0x2a1418,
          emissive: 0xff2233,
          emissiveIntensity: 0,
          roughness: 0.3,
        });
        disposables.push(m);
        return m;
      };
      const segMats = {
        a: makeSegMat(),
        b: makeSegMat(),
        c: makeSegMat(),
        d: makeSegMat(),
        e: makeSegMat(),
        f: makeSegMat(),
        g: makeSegMat(),
        dp: makeSegMat(),
      };

      const sy = BOARD_TOP_Y + 0.57;
      const hSegGeo = new THREE.BoxGeometry(0.42, 0.03, 0.09);
      const vSegGeo = new THREE.BoxGeometry(0.09, 0.03, 0.48);
      const dpGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.03, 12);
      disposables.push(hSegGeo, vSegGeo, dpGeo);

      const segGrp = new THREE.Group();
      segGrp.position.set(cx, sy, cz);
      if (rotDeg === 180) segGrp.rotation.y = Math.PI;
      grp.add(segGrp);

      const addSeg = (geo: THREE.BufferGeometry, mat: THREE.Material, ox: number, oz: number) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(ox, 0, oz);
        segGrp.add(m);
      };
      addSeg(hSegGeo, segMats.a, 0, -0.58);
      addSeg(vSegGeo, segMats.b, 0.24, -0.29);
      addSeg(vSegGeo, segMats.c, 0.24, 0.29);
      addSeg(hSegGeo, segMats.d, 0, 0.58);
      addSeg(vSegGeo, segMats.e, -0.24, 0.29);
      addSeg(vSegGeo, segMats.f, -0.24, -0.29);
      addSeg(hSegGeo, segMats.g, 0, 0);
      addSeg(dpGeo, segMats.dp, 0.42, 0.58);

      handles.sevenSegs.set(comp.id, segMats);
    }
    // 2. DIP Switch Banks (4-way / 8-way)
    else if (comp.type === 'DIP_SWITCH_4' || comp.type === 'DIP_SWITCH_8') {
      const half = cat.pinCount / 2;
      const minX = Math.min(...pts.map((p) => p.x));
      const maxX = Math.max(...pts.map((p) => p.x));
      const minZ = Math.min(...pts.map((p) => p.z));
      const maxZ = Math.max(...pts.map((p) => p.z));
      const cx = (minX + maxX) / 2;
      const cz = (minZ + maxZ) / 2;
      const w = maxX - minX - 0.14;
      const d = maxZ - minZ + 0.34;
      pts.forEach((p) => addBentLead(grp, p, BOARD_TOP_Y + 0.16));

      const housingGeo = createRoundedBoxGeo(w, 0.24, d, 0.04);
      const housingMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 });
      const pipGeo = new THREE.BoxGeometry(0.18, 0.08, 0.18);
      const pipMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
      disposables.push(housingGeo, housingMat, pipGeo, pipMat);

      const box = new THREE.Mesh(housingGeo, housingMat);
      box.position.set(cx, BOARD_TOP_Y + 0.08, cz);
      box.castShadow = true;
      grp.add(box);

      const states = comp.props.dipStates ?? Array(half).fill(false);
      for (let i = 0; i < half; i++) {
        const on = Boolean(states[i]);
        const pip = new THREE.Mesh(pipGeo, pipMat);
        pip.position.set(cx + (on ? 0.14 : -0.14), BOARD_TOP_Y + 0.34, pts[i].z);
        pip.userData = { compId: comp.id, dipIdx: i };
        grp.add(pip);
      }
    }
    // 3. Standard & Custom DIP/SMD ICs (2-tier beveled epoxy + Pin-1 U-notch + stamped metallic shoulder leads)
    else if (cat.isDipIc) {
      const half = Math.max(2, Math.ceil(pts.length / 2));
      const p1 = pts[0];
      const pEnd1 = pts[half - 1];
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
      const centerVec = new THREE.Vector3(cx, 0, cz);
      const rowVec = pEnd1.clone().sub(p1);
      const axisYaw = Math.atan2(rowVec.x, rowVec.z);
      const invAxisQuat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -axisYaw);

      const localPts = pts.map((p) => p.clone().sub(centerVec).applyQuaternion(invAxisQuat));
      const minLX = Math.min(...localPts.map((p) => p.x));
      const maxLX = Math.max(...localPts.map((p) => p.x));
      const minLZ = Math.min(...localPts.map((p) => p.z));
      const maxLZ = Math.max(...localPts.map((p) => p.z));

      const isSmd = comp.type === 'CUSTOM_IC' && comp.props.customIcSpec?.packageType === 'SMD';
      const w = Math.max(0.58, maxLX - minLX - (isSmd ? 0.24 : 0.16));
      const d = Math.max(0.56, maxLZ - minLZ + 0.34);
      const hasDiag = snapshot.icDiagnostics.some((dg) => dg.componentId === comp.id);

      const dipGrp = new THREE.Group();
      dipGrp.position.set(cx, 0, cz);
      dipGrp.rotation.y = axisYaw;

      localPts.forEach((lp) => {
        buildStampedDipLeg(
          dipGrp,
          lp.x,
          lp.z,
          w / 2,
          isSmd ? goldPinMat : metalMat,
          disposables,
          isSmd
        );
      });

      const bodyLowerGeo = createRoundedBoxGeo(w + 0.02, isSmd ? 0.08 : 0.11, d + 0.02, 0.03);
      const bodyUpperGeo = createDipPackageGeo(w, isSmd ? 0.11 : 0.15, d);
      const icBodyMat = new THREE.MeshStandardMaterial({
        color: 0x1e222a,
        roughness: 0.56,
        metalness: 0.04,
        envMapIntensity: 0.45,
        transparent: xrayOpacity < 0.98,
        opacity: Math.max(0.28, xrayOpacity),
      });
      disposables.push(bodyLowerGeo, bodyUpperGeo, icBodyMat);

      const bodyLower = new THREE.Mesh(bodyLowerGeo, icBodyMat);
      bodyLower.position.set(0, BOARD_TOP_Y + (isSmd ? 0.05 : 0.095), 0);
      bodyLower.castShadow = true;

      const bodyUpper = new THREE.Mesh(bodyUpperGeo, icBodyMat);
      bodyUpper.position.set(0, BOARD_TOP_Y + (isSmd ? 0.12 : 0.19), 0);
      bodyUpper.castShadow = true;
      dipGrp.add(bodyLower, bodyUpper);

      const lblTex = getIcLabelTexture(cat.shortName, texCache);
      const lblGeo = new THREE.PlaneGeometry(d * 0.78, w * 0.76);
      lblGeo.rotateX(-Math.PI / 2);
      lblGeo.rotateY(-Math.PI / 2);
      const lblMat = new THREE.MeshStandardMaterial({
        map: lblTex,
        roughness: 0.62,
        metalness: 0.0,
        envMapIntensity: 0.35,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      disposables.push(lblGeo, lblMat);
      const lblMesh = new THREE.Mesh(lblGeo, lblMat);
      lblMesh.position.set(0, BOARD_TOP_Y + (isSmd ? 0.235 : 0.345), 0.04);
      dipGrp.add(lblMesh);

      if (hasDiag) {
        const errGeo = new THREE.RingGeometry(0.18, 0.25, 16);
        errGeo.rotateX(-Math.PI / 2);
        const errMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
        disposables.push(errGeo, errMat);
        const errRing = new THREE.Mesh(errGeo, errMat);
        errRing.position.set(0, BOARD_TOP_Y + 0.36, 0);
        dipGrp.add(errRing);
      }

      // X-Ray Internal Silicon Logic Blocks when X-Ray opacity is lowered!
      const ds = COMPONENT_DATASHEETS[comp.type];
      if (xrayOpacity < 0.88 && ds?.internalBlocks && ds.internalBlocks.length > 0) {
        const blocks = ds.internalBlocks;
        const blkGeo = new THREE.BoxGeometry(w * 0.42, 0.09, Math.max(0.14, (d * 0.65) / blocks.length));
        const blkMat = new THREE.MeshStandardMaterial({
          color: 0x22d3ee,
          emissive: 0x06b6d4,
          emissiveIntensity: 1.1,
          roughness: 0.2,
        });
        disposables.push(blkGeo, blkMat);
        blocks.forEach((_: unknown, bi: number) => {
          const zPos = -d * 0.28 + ((bi + 0.5) / blocks.length) * (d * 0.56);
          const bm = new THREE.Mesh(blkGeo, blkMat);
          bm.position.set(0, BOARD_TOP_Y + 0.21, zPos);
          dipGrp.add(bm);
        });
      }
      grp.add(dipGrp);
    }
    // 4. LED (5mm Translucent Dome + Internal Cathode Anvil Cup + Bent Leads + PointLight)
    else if (comp.type === 'LED' && pts.length >= 2) {
      const p1 = pts[0];
      const p2 = pts[1];
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const angleY = -Math.atan2(p2.z - p1.z, p2.x - p1.x);
      const colInfo = getEffectiveLedVisual(comp.props);
      const ledState = snapshot.leds[comp.id];

      addBentLead(grp, p1, BOARD_TOP_Y + 0.25);
      addBentLead(grp, p2, BOARD_TOP_Y + 0.25);

      const domeMat = new THREE.MeshPhysicalMaterial({
        color: colInfo.body,
        emissive: colInfo.body,
        emissiveIntensity: ledState?.lit && !ledState.burnedOut ? 2.0 : 0.04,
        roughness: 0.1,
        metalness: 0.0,
        envMapIntensity: 1.0,
        transparent: true,
        transmission: isSoftwareGl ? 0 : 0.46,
        ior: 1.5,
        opacity: isSoftwareGl ? 0.85 : 0.92,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: colInfo.glow,
        transparent: true,
        opacity: ledState?.lit && !ledState.burnedOut ? 0.34 : 0,
        depthWrite: false,
      });
      const haloGeo = new THREE.SphereGeometry(0.35, 14, 12);
      const notchGeo = new THREE.BoxGeometry(0.05, 0.055, 0.22);
      const anvilGeo = new THREE.BoxGeometry(0.065, 0.16, 0.035);
      const postGeo = new THREE.BoxGeometry(0.03, 0.13, 0.03);
      disposables.push(domeMat, haloMat, haloGeo, notchGeo, anvilGeo, postGeo);

      const dome = new THREE.Mesh(ledDomeGeo, domeMat);
      dome.position.set(mid.x, BOARD_TOP_Y + 0.22, mid.z);
      dome.rotation.y = angleY;
      dome.castShadow = true;

      // Internal cathode reflector anvil & anode lead post visible through dome
      const anvil = new THREE.Mesh(anvilGeo, metalMat);
      anvil.position.set(0.038, 0.145, 0);
      const post = new THREE.Mesh(postGeo, metalMat);
      post.position.set(-0.04, 0.12, 0);
      dome.add(anvil, post);

      const notch = new THREE.Mesh(notchGeo, darkEpoxyMat);
      notch.position.set(0.156, 0.028, 0);
      dome.add(notch);

      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(mid.x, BOARD_TOP_Y + 0.46, mid.z);
      grp.add(dome, halo);

      let pointLight: THREE.PointLight | undefined;
      if (!isSoftwareGl && activePointLights < 4) {
        pointLight = new THREE.PointLight(
          colInfo.glow,
          ledState?.lit && !ledState.burnedOut ? 1.5 : 0,
          3.4,
          2
        );
        pointLight.position.set(mid.x, BOARD_TOP_Y + 0.65, mid.z);
        grp.add(pointLight);
        activePointLights++;
      }

      handles.leds.set(comp.id, { domeMat, haloMat, pointLight, colorHex: colInfo.body });
    }
    // 5. RGB LED (4-pin)
    else if (comp.type === 'LED_RGB' && pts.length >= 4) {
      pts.forEach((p) => addBentLead(grp, p, BOARD_TOP_Y + 0.24));
      const mid = pts[1];
      const domeMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        emissive: 0x000000,
        emissiveIntensity: 1.4,
        roughness: 0.14,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        transparent: true,
        opacity: 0.9,
      });
      disposables.push(domeMat);
      const dome = new THREE.Mesh(ledDomeGeo, domeMat);
      dome.scale.set(1.25, 1.1, 1.25);
      dome.position.set(mid.x, BOARD_TOP_Y + 0.22, mid.z);
      grp.add(dome);
      handles.rgbLeds.set(comp.id, { domeMat });
    }
    // 6. Fixed Resistor (Smooth Lathe Dog-Bone Ceramic + Flush Painted Color Bands + Continuous Bent Leads)
    else if (comp.type === 'RESISTOR' && pts.length >= 2) {
      const p1 = pts[0];
      const p2 = pts[1];
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const angleY = -Math.atan2(p2.z - p1.z, p2.x - p1.x);
      const bands = getResistorColorBands(comp.props.resistance ?? 330, comp.props.bandMode ?? '4-band');
      const bodyY = BOARD_TOP_Y + 0.225;

      // Continuous rounded-elbow tinned copper lead from socket 1 -> ceramic body -> socket 2
      const dir = new THREE.Vector3().subVectors(p2, p1);
      const spanDist = dir.length();
      if (spanDist > 1e-4) dir.divideScalar(spanDist);
      const rBend = Math.min(0.08, spanDist * 0.16);
      const leadCurve = new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(p1.x, BOARD_TOP_Y - 0.04, p1.z),
          new THREE.Vector3(p1.x, bodyY - 0.06, p1.z),
          new THREE.Vector3(p1.x + dir.x * rBend, bodyY, p1.z + dir.z * rBend),
          new THREE.Vector3(mid.x, bodyY, mid.z),
          new THREE.Vector3(p2.x - dir.x * rBend, bodyY, p2.z - dir.z * rBend),
          new THREE.Vector3(p2.x, bodyY - 0.06, p2.z),
          new THREE.Vector3(p2.x, BOARD_TOP_Y - 0.04, p2.z),
        ],
        false,
        'catmullrom',
        0.22
      );
      const continuousLeadGeo = new THREE.TubeGeometry(leadCurve, 26, 0.022, 8, false);
      disposables.push(continuousLeadGeo);
      const leadMesh = new THREE.Mesh(continuousLeadGeo, metalMat);
      leadMesh.castShadow = true;
      grp.add(leadMesh);

      const resHolder = new THREE.Group();
      resHolder.position.set(mid.x, bodyY, mid.z);
      resHolder.rotation.y = angleY;

      const is5Band = (comp.props.bandMode ?? '4-band') === '5-band';
      const resMat = new THREE.MeshPhysicalMaterial({
        map: getResistorBodyTexture(bands, is5Band, texCache),
        roughness: 0.24,
        metalness: 0.04,
        clearcoat: 0.8,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.72,
      });
      disposables.push(resMat);
      const resBody = new THREE.Mesh(resBodyGeo, resMat);
      resBody.castShadow = true;
      resHolder.add(resBody);
      grp.add(resHolder);
    }
    // 7. Interactive 3D Potentiometer (supports vertical & diagonal angles)
    else if (comp.type === 'POTENTIOMETER' && pts.length >= 3) {
      const rotDeg = getEffectiveRotation(comp.props);
      pts.forEach((p) => addBentLead(grp, p, BOARD_TOP_Y + 0.16));
      const basePos = pts[1];
      const spanAngle = -Math.atan2(pts[2].z - pts[0].z, pts[2].x - pts[0].x) - Math.PI / 2;
      const offsetX = Math.cos(spanAngle) * -0.24;
      const offsetZ = -Math.sin(spanAngle) * -0.24;
      const baseGeo = new THREE.BoxGeometry(0.48, 0.28, 0.76);
      const baseMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, envMapIntensity: 0.5 });
      const dialGeo = new THREE.CylinderGeometry(0.19, 0.21, 0.28, 18);
      const ptrGeo = new THREE.BoxGeometry(0.05, 0.07, 0.2);
      const ptrMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });
      disposables.push(baseGeo, baseMat, dialGeo, ptrGeo, ptrMat);

      const base = new THREE.Mesh(baseGeo, baseMat);
      base.position.set(basePos.x + offsetX, BOARD_TOP_Y + 0.2, basePos.z + offsetZ);
      base.rotation.y = spanAngle;
      base.castShadow = true;

      const rotOffsetRad = -THREE.MathUtils.degToRad(rotDeg);
      const wiperRot = THREE.MathUtils.degToRad(135 - ((comp.props.wiperPos ?? 50) / 100) * 270) + rotOffsetRad;
      const dial = new THREE.Mesh(dialGeo, metalMat);
      dial.position.set(basePos.x + offsetX, BOARD_TOP_Y + 0.44, basePos.z + offsetZ);
      dial.rotation.y = wiperRot;
      dial.userData = { compId: comp.id, potKnob: true };
      const ptr = new THREE.Mesh(ptrGeo, ptrMat);
      ptr.position.set(0, 0.14, -0.06);
      ptr.userData = { compId: comp.id, potKnob: true };
      dial.add(ptr);
      grp.add(base, dial);
      handles.pots.set(comp.id, { dial, rotOffsetRad });
    }
    // 8. Capacitors & Inductors & LDR & Thermistor (oriented along pin vector)
    else if (
      (comp.type === 'CAP_CERAMIC' ||
        comp.type === 'CAP_ELECTROLYTIC' ||
        comp.type === 'CAP_VARIABLE' ||
        comp.type === 'INDUCTOR' ||
        comp.type === 'LDR' ||
        comp.type === 'THERMISTOR') &&
      pts.length >= 2
    ) {
      const p1 = pts[0];
      const p2 = pts[1];
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const angleY = -Math.atan2(p2.z - p1.z, p2.x - p1.x);
      addBentLead(grp, p1, BOARD_TOP_Y + 0.24);
      addBentLead(grp, p2, BOARD_TOP_Y + 0.24);

      if (comp.type === 'CAP_ELECTROLYTIC') {
        const sleeveGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.62, 20);
        const capTopGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 18);
        const sleeveMat = new THREE.MeshStandardMaterial({
          map: getElectrolyticSleeveTexture(texCache),
          roughness: 0.42,
          envMapIntensity: 0.5,
        });
        disposables.push(sleeveGeo, capTopGeo, sleeveMat);
        const cyl = new THREE.Mesh(sleeveGeo, sleeveMat);
        cyl.position.set(mid.x, BOARD_TOP_Y + 0.48, mid.z);
        cyl.rotation.y = angleY + Math.PI / 2;
        cyl.castShadow = true;
        const lid = new THREE.Mesh(capTopGeo, metalMat);
        lid.position.set(mid.x, BOARD_TOP_Y + 0.8, mid.z);
        grp.add(cyl, lid);
      } else if (comp.type === 'INDUCTOR') {
        const coreGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.56, 16);
        coreGeo.rotateZ(Math.PI / 2);
        const coilMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.85, roughness: 0.25 });
        const coreMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
        disposables.push(coreGeo, coilMat, coreMat);
        const holder = new THREE.Group();
        holder.position.set(mid.x, BOARD_TOP_Y + 0.26, mid.z);
        holder.rotation.y = angleY;
        holder.add(new THREE.Mesh(coreGeo, coreMat));
        const ringGeo = new THREE.TorusGeometry(0.15, 0.032, 8, 16);
        ringGeo.rotateY(Math.PI / 2);
        disposables.push(ringGeo);
        for (let k = -2; k <= 2; k++) {
          const coil = new THREE.Mesh(ringGeo, coilMat);
          coil.position.x = k * 0.085;
          holder.add(coil);
        }
        grp.add(holder);
      } else {
        const discGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.1, 16);
        discGeo.rotateX(Math.PI / 2);
        const col =
          comp.type === 'CAP_CERAMIC'
            ? 0xd97706
            : comp.type === 'CAP_VARIABLE'
            ? 0x16a34a
            : comp.type === 'LDR'
            ? 0xb45309
            : 0x0284c7;
        const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45, envMapIntensity: 0.45 });
        disposables.push(discGeo, m);
        const disc = new THREE.Mesh(discGeo, m);
        disc.position.set(mid.x, BOARD_TOP_Y + 0.34, mid.z);
        disc.rotation.y = angleY;
        disc.castShadow = true;
        grp.add(disc);
      }
    }
    // 9. Diodes (Rectifier, Zener, Schottky)
    else if (comp.type.startsWith('DIODE_') && pts.length >= 2) {
      const p1 = pts[0];
      const p2 = pts[1];
      const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
      const angleY = -Math.atan2(p2.z - p1.z, p2.x - p1.x);
      const bodyY = BOARD_TOP_Y + 0.2;
      addBentLead(grp, p1, bodyY);
      addBentLead(grp, p2, bodyY);

      const dGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.42, 14);
      dGeo.rotateZ(Math.PI / 2);
      const bandGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.07, 14);
      bandGeo.rotateZ(Math.PI / 2);
      const dMat = new THREE.MeshStandardMaterial({
        color: comp.type === 'DIODE_ZENER' ? 0xdc2626 : comp.type === 'DIODE_SCHOTTKY' ? 0x0284c7 : 0x1e293b,
        roughness: 0.35,
      });
      const bMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.4 });
      disposables.push(dGeo, bandGeo, dMat, bMat);

      const holder = new THREE.Group();
      holder.position.set(mid.x, bodyY, mid.z);
      holder.rotation.y = angleY;
      holder.add(new THREE.Mesh(dGeo, dMat));
      const band = new THREE.Mesh(bandGeo, bMat);
      band.position.x = 0.13;
      holder.add(band);
      grp.add(holder);
    }
    // 10. Tactile Push Button (Authentic Omron 6x6 switch: dark base, stamped brushed silver plate + rivets, satin charcoal plunger, flat L-leads)
    else if (comp.type === 'PUSH_BUTTON' && pts.length >= 4) {
      const cx = (pts[0].x + pts[3].x) / 2;
      const cz = (pts[0].z + pts[3].z) / 2;

      const baseGeo = createRoundedBoxGeo(0.76, 0.13, 0.76, 0.05);
      const plateGeo = createRoundedBoxGeo(0.74, 0.045, 0.74, 0.045);
      const rivetGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.052, 10);
      const collarGeo = new THREE.CylinderGeometry(0.215, 0.235, 0.04, 20);
      const capGeo = new THREE.CylinderGeometry(0.16, 0.17, 0.19, 22);
      const active = Boolean(comp.props.pressed || comp.props.latched);

      const housingMat = new THREE.MeshStandardMaterial({
        color: 0x22262f,
        roughness: 0.58,
        metalness: 0.04,
      });
      const plateMat = new THREE.MeshStandardMaterial({
        color: 0xd0d7e0,
        metalness: 0.88,
        roughness: 0.24,
        envMapIntensity: 1.0,
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: active ? 0xf59e0b : 0x272c36,
        emissive: active ? 0xd97706 : 0x000000,
        emissiveIntensity: active ? 0.45 : 0,
        roughness: 0.36,
        metalness: 0.06,
      });
      disposables.push(baseGeo, plateGeo, rivetGeo, collarGeo, capGeo, housingMat, plateMat, capMat);

      // 4 stamped flat L-shaped silver pins from switch sides into pin holes
      pts.forEach((p) => {
        const dx = p.x - cx;
        const dz = p.z - cz;
        const horizLen = Math.max(0.08, Math.abs(dx) - 0.32);
        const legHGeo = new THREE.BoxGeometry(horizLen, 0.028, 0.075);
        const legVGeo = new THREE.BoxGeometry(0.028, 0.16, 0.068);
        disposables.push(legHGeo, legVGeo);
        const legH = new THREE.Mesh(legHGeo, metalMat);
        legH.position.set(cx + Math.sign(dx) * (0.33 + horizLen * 0.5 - 0.02), BOARD_TOP_Y + 0.085, p.z);
        const legV = new THREE.Mesh(legVGeo, metalMat);
        legV.position.set(p.x, BOARD_TOP_Y + 0.015, p.z + Math.sign(dz) * 0.0);
        grp.add(legH, legV);
      });

      const base = new THREE.Mesh(baseGeo, housingMat);
      base.position.set(cx, BOARD_TOP_Y + 0.055, cz);
      base.castShadow = true;

      const plate = new THREE.Mesh(plateGeo, plateMat);
      plate.position.set(cx, BOARD_TOP_Y + 0.18, cz);
      plate.castShadow = true;

      for (const rx of [-0.28, 0.28]) {
        for (const rz of [-0.28, 0.28]) {
          const rivet = new THREE.Mesh(rivetGeo, housingMat);
          rivet.position.set(cx + rx, BOARD_TOP_Y + 0.205, cz + rz);
          grp.add(rivet);
        }
      }

      const collar = new THREE.Mesh(collarGeo, housingMat);
      collar.position.set(cx, BOARD_TOP_Y + 0.23, cz);

      const baseY = BOARD_TOP_Y + 0.315;
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(cx, active ? baseY - 0.075 : baseY, cz);
      cap.castShadow = true;
      grp.add(base, plate, collar, cap);
      handles.buttons.set(comp.id, { cap, capMat, baseY });
    }
    // 11. Slide / Toggle / Rocker / Rotary Switches (supports vertical, horizontal & diagonal angles)
    else if (
      comp.type === 'SLIDE_SWITCH' ||
      comp.type === 'TOGGLE_SWITCH' ||
      comp.type === 'ROCKER_SWITCH' ||
      comp.type === 'ROTARY_SWITCH'
    ) {
      const rotDeg = getEffectiveRotation(comp.props);
      pts.forEach((p) => addBentLead(grp, p, BOARD_TOP_Y + 0.14));
      const pFirst = pts[0];
      const pLast = pts[pts.length - 1];
      const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
      const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
      const span = Math.max(0.85, pFirst.distanceTo(pLast) + 0.46);
      const axisYaw = -Math.atan2(pLast.z - pFirst.z, pLast.x - pFirst.x) + Math.PI / 2;

      const swGrp = new THREE.Group();
      swGrp.position.set(cx, 0, cz);
      swGrp.rotation.y = axisYaw;

      const bodyGeo = createRoundedBoxGeo(0.46, 0.28, span, 0.05);
      const isLeft = (comp.props.switchPos ?? 'left') === 'left';

      if (comp.type === 'SLIDE_SWITCH') {
        const slotGeo = new THREE.BoxGeometry(0.22, 0.06, Math.max(0.4, span - 0.24));
        const leverGeo = createRoundedBoxGeo(0.28, 0.28, 0.34, 0.04);
        const leverMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xb45309,
          emissiveIntensity: 0.22,
          roughness: 0.34,
          metalness: 0.06,
        });
        disposables.push(bodyGeo, slotGeo, leverGeo, leverMat);

        const body = new THREE.Mesh(bodyGeo, metalMat);
        body.position.set(0, BOARD_TOP_Y + 0.08, 0);
        body.castShadow = true;

        const slot = new THREE.Mesh(slotGeo, darkEpoxyMat);
        slot.position.set(0, BOARD_TOP_Y + 0.35, 0);

        const lever = new THREE.Mesh(leverGeo, leverMat);
        lever.position.set(0, BOARD_TOP_Y + 0.29, isLeft ? -0.22 : 0.22);
        lever.castShadow = true;

        swGrp.add(body, slot, lever);
        handles.slideKnobs.set(comp.id, { knob: lever, isHoriz: false, rotDeg });
      } else {
        const leverGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.38, 12);
        disposables.push(bodyGeo, leverGeo);
        const body = new THREE.Mesh(bodyGeo, darkEpoxyMat);
        body.position.set(0, BOARD_TOP_Y + 0.08, 0);
        body.castShadow = true;
        swGrp.add(body);

        const lever = new THREE.Mesh(leverGeo, metalMat);
        lever.position.set(0, BOARD_TOP_Y + 0.38, 0);
        if (comp.type === 'ROTARY_SWITCH') {
          lever.rotation.y = ((comp.props.rotaryPos ?? 0) * Math.PI) / 4;
        } else {
          lever.rotation.x = isLeft ? -0.38 : 0.38;
        }
        swGrp.add(lever);
      }
      grp.add(swGrp);
    }
    // 12. 9V Battery — ALWAYS grounded cleanly outside the breadboard on the ESD workbench
    else if (comp.type === 'BATTERY_9V' && pts.length >= 2) {
      const rotDeg = getEffectiveRotation(comp.props);
      const pPos = pts[0];
      const pNeg = pts[1];
      const midX = (pPos.x + pNeg.x) / 2;
      const midZ = (pPos.z + pNeg.z) / 2;

      const boardHalfW = (totalSvgWidth * WORLD_SCALE) / 2;
      const boardHalfD = bd / 2;
      const sector = Math.round(rotDeg / 45) % 8;
      const placeTopOrBottom = sector === 2 || sector === 6;

      let bx = 0;
      let bz = 0;
      let baseYaw = 0;

      if (placeTopOrBottom) {
        const side = midZ <= 0 ? 'top' : 'bottom';
        const stackIdx = batterySideCounts[side]++;
        bz = side === 'top' ? -boardHalfD - 2.15 : boardHalfD + 2.15;
        bx = THREE.MathUtils.clamp(midX + stackIdx * 2.15, -boardHalfW + 1.0, boardHalfW - 1.0);
        baseYaw = side === 'top' ? 0 : Math.PI;
      } else {
        const side = midX <= 0 ? 'left' : 'right';
        const stackIdx = batterySideCounts[side]++;
        bx = side === 'left' ? -boardHalfW - 2.15 : boardHalfW + 2.15;
        bz = THREE.MathUtils.clamp(midZ + stackIdx * 2.15, -boardHalfD + 1.2, boardHalfD - 1.2);
        baseYaw = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
      }

      // Allow subtle or custom bench angle rotation without ever pushing battery into the breadboard
      const benchExtraAngle = rotDeg % 90 !== 0 ? THREE.MathUtils.degToRad((rotDeg % 90) - 45) * 0.65 : 0;
      const yaw = baseYaw + benchExtraAngle;

      const batGrp = new THREE.Group();
      batGrp.position.set(bx, 0, bz);
      batGrp.rotation.y = yaw;

      // Grounding contact shadow under 9V battery on bench
      const batShadowGeo = new THREE.PlaneGeometry(2.05, 2.85);
      batShadowGeo.rotateX(-Math.PI / 2);
      disposables.push(batShadowGeo);
      const batShadow = new THREE.Mesh(batShadowGeo, contactMat);
      batShadow.position.set(0, 0.015, 0.05);
      batGrp.add(batShadow);

      // Matte black body + copper collar + crisp top label + molded snap connector cap
      const batBodyGeo = createRoundedBoxGeo(1.36, 0.7, 1.48, 0.08);
      const collarGeo = createRoundedBoxGeo(1.38, 0.71, 0.56, 0.08);
      const capGeo = createRoundedBoxGeo(1.16, 0.44, 0.34, 0.05);
      const topLabelGeo = new THREE.PlaneGeometry(1.22, 1.88);
      topLabelGeo.rotateX(-Math.PI / 2);
      const studGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.16, 12);
      studGeo.rotateX(Math.PI / 2);

      const batBodyMat = new THREE.MeshStandardMaterial({
        color: 0x111827,
        roughness: 0.58,
        metalness: 0.05,
        envMapIntensity: 0.42,
      });
      const collarMat = new THREE.MeshStandardMaterial({
        color: 0xd97706,
        roughness: 0.38,
        metalness: 0.35,
        envMapIntensity: 0.7,
      });
      const topLabelMat = new THREE.MeshStandardMaterial({
        map: getBatteryJacketTexture(texCache),
        roughness: 0.52,
        metalness: 0.06,
        envMapIntensity: 0.4,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const capMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.62,
        envMapIntensity: 0.35,
      });
      const ledOnMat = new THREE.MeshBasicMaterial({
        color: comp.props.batteryOn !== false ? 0x10b981 : 0xef4444,
      });
      const ledDotGeo = new THREE.SphereGeometry(0.06, 10, 8);
      disposables.push(
        batBodyGeo,
        collarGeo,
        capGeo,
        topLabelGeo,
        studGeo,
        batBodyMat,
        collarMat,
        topLabelMat,
        capMat,
        ledOnMat,
        ledDotGeo
      );

      const body = new THREE.Mesh(batBodyGeo, batBodyMat);
      body.position.set(0, 0.02, -0.3);
      body.castShadow = true;
      body.receiveShadow = true;

      const collar = new THREE.Mesh(collarGeo, collarMat);
      collar.position.set(0, 0.02, 0.62);
      collar.castShadow = true;
      collar.receiveShadow = true;

      const label = new THREE.Mesh(topLabelGeo, topLabelMat);
      label.position.set(0, 0.735, -0.05);

      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(0, 0.14, 1.04);
      cap.castShadow = true;

      const studA = new THREE.Mesh(studGeo, metalMat);
      studA.position.set(0.28, 0.38, 0.96);
      const studB = new THREE.Mesh(studGeo, metalMat);
      studB.position.set(-0.28, 0.38, 0.96);

      const onDot = new THREE.Mesh(ledDotGeo, ledOnMat);
      onDot.position.set(0, 0.74, -0.82);

      batGrp.add(body, collar, label, cap, studA, studB, onDot);
      grp.add(batGrp);

      // Compute exact world positions of the two snap-cap cable exits
      const localTermA = new THREE.Vector3(0.28, 0.4, 1.18);
      const localTermB = new THREE.Vector3(-0.28, 0.4, 1.18);
      const toWorld = (v: THREE.Vector3) => {
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        return new THREE.Vector3(
          bx + v.x * c + v.z * s,
          v.y,
          bz - v.x * s + v.z * c
        );
      };
      const wA = toWorld(localTermA);
      const wB = toWorld(localTermB);

      // Assign + and - wires to avoid unnecessary crossover
      const directSum = wA.distanceTo(pPos) + wB.distanceTo(pNeg);
      const crossSum = wA.distanceTo(pNeg) + wB.distanceTo(pPos);
      const termPosWorld = directSum <= crossSum ? wA : wB;
      const termNegWorld = directSum <= crossSum ? wB : wA;

      grp.add(makeBatteryLeadWire(`bat+:${comp.id}`, termPosWorld, pPos, BOARD_TOP_Y + 0.92, '#DC2626', metalMat, disposables));
      grp.add(makeBatteryLeadWire(`bat-:${comp.id}`, termNegWorld, pNeg, BOARD_TOP_Y + 0.76, '#1E293B', metalMat, disposables));
    }
    // 13. TO-220 Regulators (7805, 7809, 7812, 7905, LM317 — supports vertical & diagonal angles)
    else if (comp.type.startsWith('REGULATOR_') && pts.length >= 3) {
      const rotDeg = getEffectiveRotation(comp.props);
      pts.forEach((p) => addBentLead(grp, p, BOARD_TOP_Y + 0.34));
      const mid = pts[1];
      const axisYaw = -Math.atan2(pts[2].z - pts[0].z, pts[2].x - pts[0].x) + Math.PI / 2;
      const flip = rotDeg >= 135 && rotDeg <= 225 ? -1 : 1;
      const regGrp = new THREE.Group();
      regGrp.position.set(mid.x, 0, mid.z);
      regGrp.rotation.y = axisYaw;

      const tabGeo = new THREE.BoxGeometry(0.08, 0.78, 0.95);
      const pkgGeo = new THREE.BoxGeometry(0.24, 0.48, 0.95);
      const holeRingGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.1, 14);
      holeRingGeo.rotateZ(Math.PI / 2);
      disposables.push(tabGeo, pkgGeo, holeRingGeo);
      const tab = new THREE.Mesh(tabGeo, metalMat);
      tab.position.set(-0.1 * flip, BOARD_TOP_Y + 0.68, 0);
      tab.castShadow = true;
      const hole = new THREE.Mesh(holeRingGeo, darkEpoxyMat);
      hole.position.set(-0.1 * flip, BOARD_TOP_Y + 0.9, 0);
      const pkg = new THREE.Mesh(pkgGeo, darkEpoxyMat);
      pkg.position.set(0.04 * flip, BOARD_TOP_Y + 0.52, 0);
      pkg.castShadow = true;
      regGrp.add(tab, hole, pkg);
      grp.add(regGrp);
    }
    // 14. Probes (Oscilloscope / Logic / DMM with trailing flexible lead)
    else if (cat.placement === 'probe') {
      const p = pts[0];
      const probeCol =
        comp.type === 'SCOPE_CH1'
          ? 0xf59e0b
          : comp.type === 'SCOPE_CH2'
          ? 0x06b6d4
          : comp.type === 'DMM_POS'
          ? 0xef4444
          : comp.type === 'DMM_NEG'
          ? 0x334155
          : 0x10b981;
      const tipGeo = new THREE.ConeGeometry(0.04, 0.36, 10);
      tipGeo.rotateX(Math.PI);
      const bodyGeo = new THREE.CylinderGeometry(0.095, 0.07, 1.05, 14);
      const bodyMat = new THREE.MeshStandardMaterial({ color: probeCol, roughness: 0.35 });
      disposables.push(tipGeo, bodyGeo, bodyMat);

      const tip = new THREE.Mesh(tipGeo, metalMat);
      tip.position.set(p.x, BOARD_TOP_Y + 0.14, p.z);
      const handle = new THREE.Mesh(bodyGeo, bodyMat);
      handle.position.set(p.x + 0.08, BOARD_TOP_Y + 0.78, p.z);
      handle.rotation.z = -0.18;
      handle.castShadow = true;

      // Trailing instrument lead wire arching off to edge
      const leadCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(p.x + 0.17, BOARD_TOP_Y + 1.24, p.z),
        new THREE.Vector3(p.x + 0.85, BOARD_TOP_Y + 1.55, p.z + 0.2),
        new THREE.Vector3(p.x + 2.1, BOARD_TOP_Y + 0.25, p.z + 0.6),
      ]);
      const trailGeo = new THREE.TubeGeometry(leadCurve, 14, 0.032, 6, false);
      disposables.push(trailGeo);
      const trail = new THREE.Mesh(trailGeo, bodyMat);

      grp.add(tip, handle, trail);
    }
    // 15. Fallback compact module (Buzzer, Optocoupler, L298N, etc.)
    else {
      pts.forEach((p) => addBentLead(grp, p, BOARD_TOP_Y + 0.18));
      const mid = pts[Math.floor(pts.length / 2)];
      const bodyGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.38, 18);
      disposables.push(bodyGeo);
      const body = new THREE.Mesh(bodyGeo, darkEpoxyMat);
      body.position.set(mid.x, BOARD_TOP_Y + 0.32, mid.z);
      body.castShadow = true;
      grp.add(body);
    }

    if (isDamaged && !comp.anchorHole.startsWith('ws:')) {
      const pCenter = pts.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(pts.length);
      const scorchGeo = new THREE.RingGeometry(0.28, 0.42, 18);
      scorchGeo.rotateX(-Math.PI / 2);
      const scorchMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
      disposables.push(scorchGeo, scorchMat);
      const scorch = new THREE.Mesh(scorchGeo, scorchMat);
      scorch.position.set(pCenter.x, BOARD_TOP_Y + 0.035, pCenter.z);
      grp.add(scorch);
    }

    if (isSelected && !comp.anchorHole.startsWith('ws:')) {
      const pCenter = pts.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(pts.length);
      const selGeo = new THREE.RingGeometry(0.45, 0.56, 20);
      selGeo.rotateX(-Math.PI / 2);
      disposables.push(selGeo);
      const sel = new THREE.Mesh(selGeo, selectOutlineMat);
      sel.position.set(pCenter.x, BOARD_TOP_Y + 0.03, pCenter.z);
      grp.add(sel);
    }

    // Thermal Infrared Heatmap Aura (°C)
    if (thermalHeatmap && pts.length > 0) {
      const tempC = snapshot.componentTempsC?.[comp.id] ?? 25;
      const tNorm = THREE.MathUtils.clamp((tempC - 25) / 85, 0, 1);
      const thColor = new THREE.Color().setHSL(0.62 * (1 - tNorm), 0.95, 0.5);
      const pCenter = pts.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(pts.length);
      const thGeo = new THREE.CircleGeometry(0.42 + tNorm * 0.35, 18);
      thGeo.rotateX(-Math.PI / 2);
      const thMat = new THREE.MeshBasicMaterial({
        color: thColor,
        transparent: true,
        opacity: 0.28 + tNorm * 0.45,
        depthWrite: false,
      });
      disposables.push(thGeo, thMat);
      const thMesh = new THREE.Mesh(thGeo, thMat);
      thMesh.position.set(pCenter.x, BOARD_TOP_Y + 0.025, pCenter.z);
      grp.add(thMesh);
    }

    // 3D Diff View Highlight (Green = Added vs Snapshot, Red = Removed)
    if (diffOverlay && pts.length > 0 && (diffOverlay.addedIds.has(comp.id) || diffOverlay.removedIds.has(comp.id))) {
      const pCenter = pts.reduce((acc, p) => acc.add(p), new THREE.Vector3()).divideScalar(pts.length);
      const dfGeo = new THREE.RingGeometry(0.54, 0.66, 24);
      dfGeo.rotateX(-Math.PI / 2);
      const dfMat = new THREE.MeshBasicMaterial({
        color: diffOverlay.addedIds.has(comp.id) ? 0x10b981 : 0xef4444,
        side: THREE.DoubleSide,
      });
      disposables.push(dfGeo, dfMat);
      const dfMesh = new THREE.Mesh(dfGeo, dfMat);
      dfMesh.position.set(pCenter.x, BOARD_TOP_Y + 0.04, pCenter.z);
      grp.add(dfMesh);
    }

    tagSubtree(grp, { compId: comp.id });
    root.add(grp);
  }

  // === 3b. LIVE COLLABORATIVE ENGINEER 3D CURSORS ===
  if (collabPeers.length > 0) {
    const curGeo = new THREE.ConeGeometry(0.16, 0.42, 12);
    curGeo.rotateX(Math.PI);
    disposables.push(curGeo);
    for (const peer of collabPeers) {
      if (!peer.cursor) continue;
      const curMat = new THREE.MeshBasicMaterial({ color: peer.color || '#06B6D4' });
      disposables.push(curMat);
      const cone = new THREE.Mesh(curGeo, curMat);
      cone.position.set(peer.cursor.x, Math.max(BOARD_TOP_Y + 0.55, peer.cursor.y), peer.cursor.z);
      root.add(cone);
    }
  }

  // === 4. PRE-ALLOCATED 3D SMOKE PARTICLES FOR OVERSTRESSED/BURNED COMPONENTS ===
  if (handles.damagedSpots.length > 0) {
    const puffGeo = new THREE.SphereGeometry(0.16, 10, 8);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const totalPuffs = Math.min(48, handles.damagedSpots.length * 6);
    disposables.push(puffGeo, puffMat);
    const smokeInst = new THREE.InstancedMesh(puffGeo, puffMat, totalPuffs);
    smokeInst.computeBoundingSphere();
    handles.smokeInst = smokeInst;
    root.add(smokeInst);
  }

  return { root, handles };
}

export function updateDynamic3DHandles(
  handles: DynamicHandles,
  components: BreadboardComponent[],
  snapshot: SimulationSnapshot,
  dtSec: number
) {
  handles.animClock += dtSec;

  // 0. Animate Current Flow Directional Particles (zero allocation!)
  if (handles.flowInst && handles.flowWires.length > 0) {
    const count = handles.flowInst.count;
    for (let i = 0; i < count; i++) {
      const fw = handles.flowWires[i % handles.flowWires.length];
      const slot = Math.floor(i / handles.flowWires.length);
      const rawT = (handles.animClock * fw.speed * 0.45 + slot * 0.333) % 1;
      const u = rawT < 0 ? rawT + 1 : rawT;
      fw.curve.getPointAt(u, handles.tmpVec);
      handles.flowDummy.position.copy(handles.tmpVec);
      handles.flowDummy.updateMatrix();
      handles.flowInst.setMatrixAt(i, handles.flowDummy.matrix);
    }
    handles.flowInst.instanceMatrix.needsUpdate = true;
  }

  // 0b. Animate 3D Smoke Plumes on Damaged/Burned Parts (zero allocation!)
  if (handles.smokeInst && handles.damagedSpots.length > 0) {
    const total = handles.smokeInst.count;
    for (let i = 0; i < total; i++) {
      const spot = handles.damagedSpots[i % handles.damagedSpots.length];
      const phase = ((handles.animClock * 0.7 + (i * 0.17)) % 1);
      const s = 0.45 + phase * 1.35;
      handles.smokeDummy.position.set(
        spot.x + Math.sin(handles.animClock * 2.1 + i) * 0.08 * phase,
        spot.y + phase * 1.45,
        spot.z + Math.cos(handles.animClock * 1.7 + i) * 0.08 * phase
      );
      handles.smokeDummy.scale.set(s, s * 0.85, s);
      handles.smokeDummy.updateMatrix();
      handles.smokeInst.setMatrixAt(i, handles.smokeDummy.matrix);
    }
    handles.smokeInst.instanceMatrix.needsUpdate = true;
  }
  for (const comp of components) {
    // 1. LEDs (+ real PointLight intensity update)
    const ledH = handles.leds.get(comp.id);
    if (ledH) {
      const st = snapshot.leds[comp.id];
      if (st?.burnedOut) {
        ledH.domeMat.color.setHex(0x27272a);
        ledH.domeMat.emissiveIntensity = 0;
        ledH.haloMat.opacity = 0;
        if (ledH.pointLight) ledH.pointLight.intensity = 0;
      } else if (st?.lit) {
        ledH.domeMat.color.set(ledH.colorHex);
        ledH.domeMat.emissiveIntensity = 1.6 + st.brightness * 1.8;
        ledH.haloMat.opacity = 0.24 + st.brightness * 0.26;
        if (ledH.pointLight) ledH.pointLight.intensity = 0.8 + st.brightness * 1.1;
      } else {
        ledH.domeMat.color.set(ledH.colorHex);
        ledH.domeMat.emissiveIntensity = 0.04;
        ledH.haloMat.opacity = 0;
        if (ledH.pointLight) ledH.pointLight.intensity = 0;
      }
    }

    // 2. RGB LEDs
    const rgbH = handles.rgbLeds.get(comp.id);
    if (rgbH) {
      const st = snapshot.rgbLeds[comp.id];
      if (st) {
        rgbH.domeMat.emissive.setRGB(st.r / 255, st.g / 255, st.b / 255);
      }
    }

    // 3. 7-Segment Display
    const segH = handles.sevenSegs.get(comp.id);
    if (segH) {
      const st = snapshot.sevenSegs[comp.id]?.segments;
      (['a', 'b', 'c', 'd', 'e', 'f', 'g', 'dp'] as const).forEach((k) => {
        const on = Boolean(st?.[k]);
        segH[k].emissiveIntensity = on ? 2.4 : 0;
        segH[k].color.setHex(on ? 0xff4455 : 0x2a1418);
      });
    }

    // 4. Push Buttons
    const btnH = handles.buttons.get(comp.id);
    if (btnH) {
      const active = Boolean(comp.props.pressed || comp.props.latched);
      btnH.cap.position.y = active ? btnH.baseY - 0.075 : btnH.baseY;
      btnH.capMat.color.setHex(active ? 0xf59e0b : 0x272c36);
      btnH.capMat.emissive.setHex(active ? 0xd97706 : 0x000000);
      btnH.capMat.emissiveIntensity = active ? 0.45 : 0;
    }

    // 4b. Potentiometers (live smooth knob rotation)
    const potH = handles.pots.get(comp.id);
    if (potH) {
      const targetRot =
        THREE.MathUtils.degToRad(135 - ((comp.props.wiperPos ?? 50) / 100) * 270) + potH.rotOffsetRad;
      potH.dial.rotation.y = targetRot;
    }

    // 4c. Slide Switches
    const slideH = handles.slideKnobs.get(comp.id);
    if (slideH) {
      const isLeft = (comp.props.switchPos ?? 'left') === 'left';
      slideH.knob.position.z = isLeft ? -0.22 : 0.22;
    }

    // 5. DC Motor Rotor Spin
    const motH = handles.motors.get(comp.id);
    if (motH) {
      const act = snapshot.actuators[comp.id];
      if (act?.motorRpm && act.motorDir) {
        const radPerSec = (act.motorRpm / 60) * Math.PI * 0.5 * act.motorDir;
        motH.rotor.rotation.y += radPerSec * dtSec;
      }
    }

    // 6. Servo & Stepper Horn Angle
    const srvH = handles.servos.get(comp.id);
    if (srvH) {
      const act = snapshot.actuators[comp.id];
      const deg = srvH.isStepper ? act?.stepperAngle ?? 0 : (act?.servoAngle ?? 90) - 90;
      const targetRad = -THREE.MathUtils.degToRad(deg);
      srvH.horn.rotation.y = THREE.MathUtils.damp(srvH.horn.rotation.y, targetRad, 10, dtSec);
    }

    // 7. NeoPixel Strip
    const neoH = handles.neopixels.get(comp.id);
    if (neoH) {
      const cols = snapshot.actuators[comp.id]?.neopixelColors;
      neoH.forEach((mat, i) => {
        const hex = cols?.[i] ?? '#1E293B';
        mat.color.set(hex);
        mat.emissive.set(hex === '#1E293B' ? '#000000' : hex);
      });
    }

    // 8. LCD / OLED / Bench PSU Screen Textures
    const scr = handles.screens.get(comp.id);
    if (scr) {
      const act = snapshot.actuators[comp.id];
      let nextKey = '';
      if (scr.kind === 'lcd') {
        const l1 = act?.lcdLines?.[0] ?? '';
        const l2 = act?.lcdLines?.[1] ?? '';
        nextKey = `lcd:${l1}|${l2}`;
        if (scr.lastKey !== nextKey) {
          scr.lastKey = nextKey;
          scr.ctx.fillStyle = l1 || l2 ? '#3F6212' : '#1E293B';
          scr.ctx.fillRect(0, 0, 256, 128);
          scr.ctx.fillStyle = '#ECFCCB';
          scr.ctx.font = '700 22px monospace';
          scr.ctx.fillText(l1.slice(0, 16), 14, 48);
          scr.ctx.fillText(l2.slice(0, 16), 14, 92);
          scr.texture.needsUpdate = true;
        }
      } else if (scr.kind === 'oled') {
        const lines = act?.oledLines ?? ['OLED Ready'];
        nextKey = `oled:${lines.join('|')}`;
        if (scr.lastKey !== nextKey) {
          scr.lastKey = nextKey;
          scr.ctx.fillStyle = '#020617';
          scr.ctx.fillRect(0, 0, 256, 128);
          scr.ctx.fillStyle = '#38BDF8';
          scr.ctx.font = '700 18px monospace';
          lines.slice(0, 4).forEach((ln, idx) => {
            scr.ctx.fillText(ln.slice(0, 20), 12, 28 + idx * 26);
          });
          scr.texture.needsUpdate = true;
        }
      } else if (scr.kind === 'psu') {
        const txt = comp.props.supplyOn !== false ? `${(comp.props.supplyVoltage ?? 5).toFixed(1)} V` : 'OFF';
        nextKey = `psu:${txt}`;
        if (scr.lastKey !== nextKey) {
          scr.lastKey = nextKey;
          scr.ctx.fillStyle = '#070B12';
          scr.ctx.fillRect(0, 0, 256, 128);
          scr.ctx.fillStyle = comp.props.supplyOn !== false ? '#10B981' : '#EF4444';
          scr.ctx.font = '700 44px monospace';
          scr.ctx.textAlign = 'center';
          scr.ctx.fillText(txt, 128, 78);
          scr.ctx.textAlign = 'left';
          scr.texture.needsUpdate = true;
        }
      }
    }
  }
}
