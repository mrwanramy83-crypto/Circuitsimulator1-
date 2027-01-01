import * as THREE from 'three';
import {
  createBoxBumpTexture,
  createBrushedSteelBumpTexture,
  createContactShadowTexture,
  createEsp32TopTexture,
  createGreenArenaTexture,
  createHcSr04Texture,
  createL9110sTexture,
  createTireBumpTexture,
  createTireTreadTexture,
  createWoodBumpTexture,
  createWoodRailTexture,
} from '../robotCarLab/robotTextures';
import {
  createServoLabelTexture,
  createUnoBumpTexture,
  createUnoTopTexture,
} from '../virtualLab/unoTextures';
export {
  SHARED_MAT_SURFACES,
  SHARED_PBR_SPECS,
  SHARED_PCB_PALETTE,
  createBrushedMetalMat,
  createClearAcrylicMat,
  createCopperTraceMat,
  createEmissiveLedMat,
  createMattePolymerMat,
  createPcbSubstrateMat,
  createSiliconeWireMat,
  finalizeSharedTexture,
} from '../three/sharedPbrLibrary';

export interface CadTextureSet {
  carbonMap: THREE.CanvasTexture;
  carbonBump: THREE.CanvasTexture;
  carbonRough: THREE.CanvasTexture;
  greenAnodizedMap: THREE.CanvasTexture;
  silverBrushedMap: THREE.CanvasTexture;
  metalBump: THREE.CanvasTexture;
  rubberMap: THREE.CanvasTexture;
  rubberBump: THREE.CanvasTexture;
  pcbGreenMap: THREE.CanvasTexture;
  pcbBlueMap: THREE.CanvasTexture;
  pcbRedMap: THREE.CanvasTexture;
  orangeAnodizedMap: THREE.CanvasTexture;
  studioFloorLight: THREE.CanvasTexture;
  studioFloorDark: THREE.CanvasTexture;
  // Shared high-craft textures from the last 3 labs (RobotCarLab + VirtualLab)
  esp32Top: THREE.CanvasTexture;
  unoTop: THREE.CanvasTexture;
  unoBump: THREE.CanvasTexture;
  l9110sTop: THREE.CanvasTexture;
  hcsr04Face: THREE.CanvasTexture;
  tireTread: THREE.CanvasTexture;
  tireBump: THREE.CanvasTexture;
  steelBump: THREE.CanvasTexture;
  servoLabel: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  greenArenaMap: THREE.CanvasTexture;
  woodRailMap: THREE.CanvasTexture;
  woodBumpMap: THREE.CanvasTexture;
  boxBumpMap: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic pseudo-random helper so brushed metal streaks look consistent across reloads. */
function hash1(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/** High-resolution 2x2 twill carbon fiber weave (albedo + bump + roughness). */
function makeTwillCarbon(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;

  const bc = document.createElement('canvas');
  bc.width = bc.height = size;
  const bctx = bc.getContext('2d')!;

  const rc = document.createElement('canvas');
  rc.width = rc.height = size;
  const rctx = rc.getContext('2d')!;

  ctx.fillStyle = '#111419';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#555555';
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#707070';
  rctx.fillRect(0, 0, size, size);

  const cell = 16;
  for (let y = 0; y < size; y += cell) {
    for (let x = 0; x < size; x += cell) {
      const phase = ((x / cell) + (y / cell)) % 4;
      const bright = phase < 2;

      const grad = bright
        ? ctx.createLinearGradient(x, y, x + cell, y)
        : ctx.createLinearGradient(x, y, x, y + cell);
      if (bright) {
        grad.addColorStop(0, '#1e232b');
        grad.addColorStop(0.35, '#3b4350');
        grad.addColorStop(0.65, '#2b313c');
        grad.addColorStop(1, '#14171c');
      } else {
        grad.addColorStop(0, '#14171c');
        grad.addColorStop(0.4, '#242933');
        grad.addColorStop(0.7, '#2d3440');
        grad.addColorStop(1, '#101318');
      }
      ctx.fillStyle = grad;
      ctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);

      // Subtle micro-filament striations
      ctx.fillStyle = bright ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
      for (let s = 2; s < cell; s += 3) {
        if (bright) ctx.fillRect(x + 1, y + s, cell - 2, 1);
        else ctx.fillRect(x + s, y + 1, 1, cell - 2);
      }

      const bGrad = bctx.createLinearGradient(x, y, x + cell, y + cell);
      bGrad.addColorStop(0, bright ? '#b8b8b8' : '#3d3d3d');
      bGrad.addColorStop(0.5, bright ? '#eaeaea' : '#646464');
      bGrad.addColorStop(1, bright ? '#858585' : '#2c2c2c');
      bctx.fillStyle = bGrad;
      bctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);

      rctx.fillStyle = bright ? '#4c4c4c' : '#8d8d8d';
      rctx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.anisotropy = 4;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(5, 5);

  const roughnessMap = new THREE.CanvasTexture(rc);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(5, 5);

  return { map, bumpMap, roughnessMap };
}

/** Fine directional brushed anodized CNC aluminum texture. */
function makeBrushedAnodized(hex: string, repeat = 2): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y < h; y++) {
    const wave = Math.sin(y * 0.85) * 6 + Math.sin(y * 2.7) * 4;
    const grain = (hash1(y * 1.93) - 0.5) * 14;
    const delta = wave + grain;
    ctx.fillStyle =
      delta > 0
        ? `rgba(255,255,255,${Math.min(0.11, delta / 190)})`
        : `rgba(0,0,0,${Math.min(0.12, -delta / 170)})`;
    ctx.fillRect(0, y, w, 1);
  }
  // Subtle micro-milling sheen bands
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(0.5, 'rgba(0,0,0,0.03)');
  sheen.addColorStop(1, 'rgba(255,255,255,0.05)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Matching directional brushed metal micro-bump texture. */
function makeMetalBump(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = Math.floor(110 + hash1(y * 3.17) * 40 + Math.sin(y * 1.4) * 12);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

/** Vulcanized ribbed rubber texture for tires and hexapod foot pads. */
function makeRubberTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  const bc = document.createElement('canvas');
  bc.width = bc.height = 128;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#181b20';
  ctx.fillRect(0, 0, 128, 128);
  bctx.fillStyle = '#606060';
  bctx.fillRect(0, 0, 128, 128);

  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = '#22262c';
    ctx.fillRect(0, y, 128, 9);
    ctx.fillStyle = '#111418';
    ctx.fillRect(0, y + 9, 128, 7);

    bctx.fillStyle = '#d4d4d4';
    bctx.fillRect(0, y, 128, 8);
    bctx.fillStyle = '#262626';
    bctx.fillRect(0, y + 8, 128, 8);
  }

  for (let i = 0; i < 650; i++) {
    const px = hash1(i * 1.13) * 128;
    const py = hash1(i * 2.71) * 128;
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fillRect(px, py, 2, 2);
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  return { map, bumpMap };
}

/** Realistic PCB solder mask with copper traces, silkscreen frames & gold vias. */
function makePcbTexture(maskHex: string, traceHex: string): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = maskHex;
  ctx.fillRect(0, 0, s, s);

  // Subtle etched copper trace routing
  ctx.strokeStyle = traceHex;
  ctx.lineWidth = 2.5;
  for (let i = 0; i < 16; i++) {
    const y0 = 16 + i * 14;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(64 + (i % 4) * 28, y0);
    ctx.lineTo(84 + (i % 4) * 28, y0 + (i % 2 === 0 ? 12 : -12));
    ctx.lineTo(s, y0 + (i % 2 === 0 ? 12 : -12));
    ctx.stroke();
  }
  // White silkscreen border & reference marks
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, s - 16, s - 16);
  ctx.strokeRect(42, 42, 86, 86);
  ctx.strokeRect(146, 130, 76, 88);

  // Gold plated vias / pin headers
  for (let r = 0; r < 6; r++) {
    for (let col = 0; col < 10; col++) {
      const vx = 24 + col * 22;
      const vy = r < 3 ? 22 + r * 12 : s - 46 + (r - 3) * 12;
      ctx.fillStyle = '#d4a648';
      ctx.beginPath();
      ctx.arc(vx, vy, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0c1014';
      ctx.beginPath();
      ctx.arc(vx, vy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Crisp SOLIDWORKS-style matte drafting studio floor plane with subtle vignette & drafting grid. */
function makeStudioFloorTexture(isLight: boolean): THREE.CanvasTexture {
  const s = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createRadialGradient(s / 2, s / 2, 40, s / 2, s / 2, s * 0.5);
  if (isLight) {
    grad.addColorStop(0, '#f3f5f8');
    grad.addColorStop(0.55, '#e8edf2');
    grad.addColorStop(1, '#d8dfe8');
  } else {
    grad.addColorStop(0, '#1e2634');
    grad.addColorStop(0.58, '#151c27');
    grad.addColorStop(1, '#0e131c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Ultra-subtle square CAD drafting plate border matching SolidWorks Motion Study floor
  const inset = 128;
  ctx.strokeStyle = isLight ? 'rgba(100, 116, 139, 0.14)' : 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = 1.5;
  for (let i = inset; i <= s - inset; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, inset);
    ctx.lineTo(i, s - inset);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(inset, i);
    ctx.lineTo(s - inset, i);
    ctx.stroke();
  }
  // Subtle crisp outer floor plate edge
  ctx.strokeStyle = isLight ? 'rgba(71, 85, 105, 0.25)' : 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(inset, inset, s - inset * 2, s - inset * 2);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCadTextureSet(maxAniso = 4): CadTextureSet {
  const aniso = Math.max(1, maxAniso);
  const carbon = makeTwillCarbon();
  carbon.map.anisotropy = aniso;
  const rubber = makeRubberTextures();
  rubber.map.anisotropy = aniso;
  const greenAnodizedMap = makeBrushedAnodized('#1a5c44', 2);
  greenAnodizedMap.anisotropy = aniso;
  const silverBrushedMap = makeBrushedAnodized('#c7cfd8', 2);
  silverBrushedMap.anisotropy = aniso;
  const orangeAnodizedMap = makeBrushedAnodized('#cf6420', 2);
  orangeAnodizedMap.anisotropy = aniso;
  const metalBump = makeMetalBump();
  const pcbGreenMap = makePcbTexture('#0f5946', '#1c7c63');
  pcbGreenMap.anisotropy = aniso;
  const pcbBlueMap = makePcbTexture('#13467a', '#2466ab');
  pcbBlueMap.anisotropy = aniso;
  const pcbRedMap = makePcbTexture('#8a1e24', '#b23138');
  pcbRedMap.anisotropy = aniso;
  const studioFloorLight = makeStudioFloorTexture(true);
  studioFloorLight.anisotropy = aniso;
  const studioFloorDark = makeStudioFloorTexture(false);
  studioFloorDark.anisotropy = aniso;

  const esp32Top = createEsp32TopTexture(aniso);
  const unoTop = createUnoTopTexture(aniso);
  const unoBump = createUnoBumpTexture(aniso);
  const l9110sTop = createL9110sTexture(aniso);
  const hcsr04Face = createHcSr04Texture(aniso);
  const tireTread = createTireTreadTexture(aniso);
  const tireBump = createTireBumpTexture(aniso);
  const steelBump = createBrushedSteelBumpTexture(aniso);
  const servoLabel = createServoLabelTexture(aniso);
  const contactShadow = createContactShadowTexture();
  const greenArenaMap = createGreenArenaTexture(aniso);
  const woodRailMap = createWoodRailTexture(aniso);
  const woodBumpMap = createWoodBumpTexture(aniso);
  const boxBumpMap = createBoxBumpTexture(aniso);

  return {
    carbonMap: carbon.map,
    carbonBump: carbon.bumpMap,
    carbonRough: carbon.roughnessMap,
    greenAnodizedMap,
    silverBrushedMap,
    metalBump,
    rubberMap: rubber.map,
    rubberBump: rubber.bumpMap,
    pcbGreenMap,
    pcbBlueMap,
    pcbRedMap,
    orangeAnodizedMap,
    studioFloorLight,
    studioFloorDark,
    esp32Top,
    unoTop,
    unoBump,
    l9110sTop,
    hcsr04Face,
    tireTread,
    tireBump,
    steelBump,
    servoLabel,
    contactShadow,
    greenArenaMap,
    woodRailMap,
    woodBumpMap,
    boxBumpMap,
    dispose: () => {
      carbon.map.dispose();
      carbon.bumpMap.dispose();
      carbon.roughnessMap.dispose();
      greenAnodizedMap.dispose();
      silverBrushedMap.dispose();
      orangeAnodizedMap.dispose();
      metalBump.dispose();
      rubber.map.dispose();
      rubber.bumpMap.dispose();
      pcbGreenMap.dispose();
      pcbBlueMap.dispose();
      pcbRedMap.dispose();
      studioFloorLight.dispose();
      studioFloorDark.dispose();
      esp32Top.dispose();
      unoTop.dispose();
      unoBump.dispose();
      l9110sTop.dispose();
      hcsr04Face.dispose();
      tireTread.dispose();
      tireBump.dispose();
      steelBump.dispose();
      servoLabel.dispose();
      contactShadow.dispose();
      greenArenaMap.dispose();
      woodRailMap.dispose();
      woodBumpMap.dispose();
      boxBumpMap.dispose();
    },
  };
}

/** Add subtle SOLIDWORKS "Shaded with Edges" silhouette lines onto a single mesh. */
export function addCadEdges(
  mesh: THREE.Mesh,
  edgeMat: THREE.LineBasicMaterial,
  thresholdDeg = 28
): THREE.LineSegments {
  const existing = mesh.children.find((ch) => ch.userData.isCadEdge);
  if (existing) return existing as THREE.LineSegments;
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdDeg);
  const line = new THREE.LineSegments(edges, edgeMat);
  line.userData.isCadEdge = true;
  line.raycast = () => {};
  mesh.add(line);
  return line;
}

/** Apply crisp CAD edge overlays recursively to every mesh inside an assembly rig. */
export function applyCadEdgesRecursive(
  root: THREE.Object3D,
  edgeMat: THREE.LineBasicMaterial,
  thresholdDeg = 30
): void {
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (mesh.userData.skipCadEdge) return;
      addCadEdges(mesh, edgeMat, thresholdDeg);
    }
  });
}

/** Realistic M3 socket-head cap screw with dark recessed hex Allen drive cavity. */
export function createSocketCapBolt(
  x: number,
  y: number,
  z: number,
  steelMat: THREE.Material,
  socketMat: THREE.Material,
  axis: 'x' | 'y' | 'z' = 'z',
  radius = 0.03
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);

  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.04, radius * 0.88, 12),
    steelMat
  );
  head.userData.skipCadEdge = true;
  g.add(head);

  const recess = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, radius * 0.25, 6),
    socketMat
  );
  recess.position.y = radius * 0.42;
  recess.userData.skipCadEdge = true;
  g.add(recess);

  if (axis === 'x') g.rotation.z = -Math.PI / 2;
  if (axis === 'z') g.rotation.x = Math.PI / 2;
  return g;
}

/** Add a tiny corner washer + bolt ring on rectangular plates for authentic mechanical finish. */
export function addPlateCornerBolts(
  parent: THREE.Object3D,
  halfW: number,
  halfD: number,
  y: number,
  steelMat: THREE.Material,
  socketMat: THREE.Material,
  radius = 0.032
): void {
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parent.add(createSocketCapBolt(sx * halfW, y, sz * halfD, steelMat, socketMat, 'y', radius));
    }
  }
}
