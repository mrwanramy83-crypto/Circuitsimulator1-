import * as THREE from 'three';
import {
  createBrushedSteelBumpTexture,
  createContactShadowTexture,
  createEsp32TopTexture,
  createHcSr04Texture,
  createL9110sTexture,
  createTireBumpTexture,
  createTireTreadTexture,
} from '../robotCarLab/robotTextures';
import { createServoLabelTexture } from '../virtualLab/unoTextures';

export function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const info = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|software|mesa offscreen|subzero/i.test(info)) {
        return true;
      }
    }
    const base = String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software/i.test(base);
  } catch {
    return false;
  }
}

export interface BuiltRobotCar3D {
  /** Root positioned at y=0 ground plane, front faces local -Z (matching RobotCarLab). */
  root: THREE.Group;
  /** Rotating SG90 servo + HC-SR04 turret group. */
  turretGroup: THREE.Group;
  /** All 4 wheel groups (order: FL, FR, RL, RR). Rotate on local X to roll. */
  wheels: THREE.Group[];
  /** Soft grounded radial contact shadow plane (stays at y=0.008). */
  shadowMesh: THREE.Mesh;
  /** Rear LED status bar material. */
  statusLedMat: THREE.MeshStandardMaterial;
  /** Front warm LED headlight material. */
  headlightMat: THREE.MeshStandardMaterial;
  /** Translucent ultrasonic scan cone attached to turret. */
  radarCone: THREE.Mesh;
  radarConeMat: THREE.MeshBasicMaterial;
  /** Set radar cone color & depth scaling from ultrasonic reading in cm. */
  setSonarReading: (distanceCm: number) => void;
  /** Spin wheels based on linear displacement in car-local units. */
  spinWheels: (forwardDelta: number, turnDelta?: number) => void;
  /** Toggle headlight glow for night/dark arena modes. */
  setNightLights: (on: boolean) => void;
  /** Dispose all owned geometries, materials, and procedural textures. */
  dispose: () => void;
}

export interface BuildRobotCarOptions {
  maxAniso?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  showRadarCone?: boolean;
  /** Optional scale multiplier (car chassis base footprint is ~1.12 W x 1.58 L). */
  scale?: number;
  /** Yaw offset applied to inner chassis (e.g. -Math.PI/2 so front faces +X, Math.PI so front faces +Z). */
  forwardYawOffset?: number;
  /** Optional shared contact shadow texture so caller can reuse it across obstacles. */
  sharedShadowTex?: THREE.Texture;
}

/**
 * High-craft composite ESP32 4WD Acrylic Robot Car ported directly from RobotCarLab.
 * Features procedural PBR silkscreens, bump-mapped rubber treads, clearcoated acrylic decks,
 * brass standoffs, yellow TT gearmotors, L9110S driver, buck converter, dual 18650 cells,
 * curved jumper wire harness, SG90 servo turret, HC-SR04 ultrasonic sensor, and headlights.
 */
export function buildRobotCar3D(opts: BuildRobotCarOptions = {}): BuiltRobotCar3D {
  const maxAniso = Math.max(1, opts.maxAniso ?? 4);
  const castShadow = opts.castShadow ?? true;
  const receiveShadow = opts.receiveShadow ?? true;
  const showRadarCone = opts.showRadarCone ?? true;

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  if (opts.forwardYawOffset) {
    bodyPivot.rotation.y = opts.forwardYawOffset;
  }
  root.add(bodyPivot);

  const ownedTextures: THREE.Texture[] = [];
  const tireTex = createTireTreadTexture(maxAniso);
  const tireBumpTex = createTireBumpTexture(maxAniso);
  const steelBumpTex = createBrushedSteelBumpTexture(maxAniso);
  const espTex = createEsp32TopTexture(maxAniso);
  const driverTex = createL9110sTexture(maxAniso);
  const hcTex = createHcSr04Texture(maxAniso);
  const servoTex = createServoLabelTexture(maxAniso);
  ownedTextures.push(tireTex, tireBumpTex, steelBumpTex, espTex, driverTex, hcTex, servoTex);

  const shadowTex = opts.sharedShadowTex ?? createContactShadowTexture();
  if (!opts.sharedShadowTex) {
    ownedTextures.push(shadowTex);
  }

  // Contact shadow underneath car
  const shadowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 2.3),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.008;
  bodyPivot.add(shadowMesh);

  // Materials — high PBR contrast between matte rubber, glossy rims, brushed steel, & clear acrylic
  const yellowRimMat = new THREE.MeshPhysicalMaterial({
    color: '#FACC15',
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.65,
    clearcoatRoughness: 0.14,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    map: tireTex,
    bumpMap: tireBumpTex,
    bumpScale: 0.055,
    roughness: 0.94,
    metalness: 0.0,
  });
  const ttMotorMat = new THREE.MeshPhysicalMaterial({
    color: '#EAB308',
    roughness: 0.3,
    metalness: 0.08,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
  });
  const spokeMat = new THREE.MeshStandardMaterial({
    color: '#CA8A04',
    roughness: 0.32,
    metalness: 0.08,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#E2E8F0',
    bumpMap: steelBumpTex,
    bumpScale: 0.012,
    metalness: 0.94,
    roughness: 0.16,
  });

  // 4 Yellow TT wheels with chunky matte rubber tread bump & glossy injection-molded rims
  const wheels: THREE.Group[] = [];
  const wheelCoords: Array<[number, number]> = [
    [-0.56, -0.44],
    [0.56, -0.44],
    [-0.56, 0.44],
    [0.56, 0.44],
  ];

  const tireGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.165, 28);
  const rimLipGeo = new THREE.TorusGeometry(0.205, 0.018, 10, 24);
  const rimGeo = new THREE.CylinderGeometry(0.195, 0.195, 0.145, 20);
  const spokeGeo = new THREE.BoxGeometry(0.175, 0.36, 0.044);
  const hubNutGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.215, 6);
  const motorBoxGeo = new THREE.BoxGeometry(0.2, 0.17, 0.3);
  const motorCanGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.18, 14);

  wheelCoords.forEach(([wx, wz]) => {
    const wGroup = new THREE.Group();
    wGroup.position.set(wx, 0.28, wz);

    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = castShadow;

    const rimLip = new THREE.Mesh(rimLipGeo, yellowRimMat);
    rimLip.rotation.y = Math.PI / 2;
    rimLip.position.x = wx < 0 ? -0.084 : 0.084;

    const rim = new THREE.Mesh(rimGeo, yellowRimMat);
    rim.rotation.z = Math.PI / 2;

    for (let s = 0; s < 3; s++) {
      const bar = new THREE.Mesh(spokeGeo, spokeMat);
      bar.rotation.x = (s / 3) * Math.PI;
      wGroup.add(bar);
    }

    const hubNut = new THREE.Mesh(hubNutGeo, chromeMat);
    hubNut.rotation.z = Math.PI / 2;

    wGroup.add(tire, rim, rimLip, hubNut);
    bodyPivot.add(wGroup);
    wheels.push(wGroup);

    // TT motor: yellow gearbox + brushed silver DC motor can
    const motor = new THREE.Mesh(motorBoxGeo, ttMotorMat);
    motor.position.set(wx * 0.62, 0.27, wz);
    motor.castShadow = castShadow;
    const can = new THREE.Mesh(motorCanGeo, chromeMat);
    can.rotation.x = Math.PI / 2;
    can.position.set(wx * 0.62, 0.27, wz + (wz < 0 ? 0.22 : -0.22));
    bodyPivot.add(motor, can);
  });

  // Double-deck clear frosted acrylic chassis plates (lower + upper)
  const acrylicMat = new THREE.MeshPhysicalMaterial({
    color: '#DDF0FA',
    roughness: 0.12,
    metalness: 0.06,
    transparent: true,
    opacity: 0.78,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.045, 1.5), acrylicMat);
  lowerDeck.position.set(0, 0.22, 0);
  lowerDeck.receiveShadow = receiveShadow;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.06, 1.58), acrylicMat);
  deck.position.set(0, 0.4, 0);
  deck.castShadow = castShadow;
  deck.receiveShadow = receiveShadow;
  bodyPivot.add(lowerDeck, deck);

  // 4 Hex brass standoffs + top silver socket screws
  const standoffGeo = new THREE.CylinderGeometry(0.036, 0.036, 0.19, 6);
  const brassMat = new THREE.MeshStandardMaterial({ color: '#D4A847', metalness: 0.86, roughness: 0.24 });
  const screwCapGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.028, 12);
  [
    [-0.4, -0.65],
    [0.4, -0.65],
    [-0.4, 0.65],
    [0.4, 0.65],
  ].forEach(([sx, sz]) => {
    const s = new THREE.Mesh(standoffGeo, brassMat);
    s.position.set(sx, 0.31, sz);
    const cap = new THREE.Mesh(screwCapGeo, chromeMat);
    cap.position.set(sx, 0.442, sz);
    bodyPivot.add(s, cap);
  });

  // ESP32 DevKit module with silkscreen + gold PCB Wi-Fi antenna + RF shield + USB + buttons
  const espSideMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.55 });
  const espTopMat = new THREE.MeshStandardMaterial({ map: espTex, roughness: 0.38, metalness: 0.15 });
  const espPcb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.64), [
    espSideMat,
    espSideMat,
    espTopMat,
    espSideMat,
    espSideMat,
    espSideMat,
  ]);
  espPcb.position.set(-0.2, 0.455, -0.1);
  espPcb.castShadow = castShadow;
  const rfCan = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.048, 0.26), chromeMat);
  rfCan.position.set(-0.2, 0.496, -0.17);
  const microUsb = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.08), chromeMat);
  microUsb.position.set(-0.2, 0.486, 0.21);
  const btnMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.42 });
  const btnEn = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.026, 0.038), btnMat);
  btnEn.position.set(-0.295, 0.485, 0.18);
  const btnBoot = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.026, 0.038), btnMat);
  btnBoot.position.set(-0.105, 0.485, 0.18);
  const antRidge = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.012, 0.075),
    new THREE.MeshStandardMaterial({ color: '#EAB308', metalness: 0.92, roughness: 0.18 })
  );
  antRidge.position.set(-0.2, 0.479, -0.35);
  bodyPivot.add(espPcb, rfCan, microUsb, btnEn, btnBoot, antRidge);

  // L9110S Motor Driver with silkscreen + dual ICs + green screw terminal
  const drvSideMat = new THREE.MeshStandardMaterial({ color: '#991B1B', roughness: 0.46 });
  const drvTopMat = new THREE.MeshStandardMaterial({ map: driverTex, roughness: 0.4, metalness: 0.1 });
  const driver = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.045, 0.36), [
    drvSideMat,
    drvSideMat,
    drvTopMat,
    drvSideMat,
    drvSideMat,
    drvSideMat,
  ]);
  driver.position.set(0.24, 0.455, -0.08);
  const icMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.48 });
  const icGeo = new THREE.BoxGeometry(0.085, 0.035, 0.12);
  const driverIc1 = new THREE.Mesh(icGeo, icMat);
  driverIc1.position.set(0.18, 0.49, -0.08);
  const driverIc2 = new THREE.Mesh(icGeo, icMat);
  driverIc2.position.set(0.3, 0.49, -0.08);
  const termBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.09, 0.09),
    new THREE.MeshStandardMaterial({ color: '#15803D', roughness: 0.55 })
  );
  termBlock.position.set(0.24, 0.5, 0.08);
  bodyPivot.add(driver, driverIc1, driverIc2, termBlock);

  // Mini 5V Buck Converter with inductor coil
  const buckPcb = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.035, 0.18),
    new THREE.MeshStandardMaterial({ color: '#0369A1', roughness: 0.45 })
  );
  buckPcb.position.set(0.28, 0.45, 0.17);
  const coil = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.055, 0.09), chromeMat);
  coil.position.set(0.28, 0.49, 0.17);
  bodyPivot.add(buckPcb, coil);

  // Dual 18650 Battery Holder (rear) with glossy clearcoated Li-ion cells & metal button caps
  const holder = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.18, 0.48),
    new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.64 })
  );
  holder.position.set(0, 0.515, 0.48);
  holder.castShadow = castShadow;
  const cellMat = new THREE.MeshPhysicalMaterial({
    color: '#0284C7',
    roughness: 0.24,
    metalness: 0.2,
    clearcoat: 0.65,
  });
  const cellGeo = new THREE.CylinderGeometry(0.086, 0.086, 0.45, 20);
  const capGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12);
  [0.38, 0.58].forEach((cz, idx) => {
    const cell = new THREE.Mesh(cellGeo, cellMat);
    cell.rotation.z = Math.PI / 2;
    cell.position.set(0, 0.565, cz);
    const posCap = new THREE.Mesh(capGeo, chromeMat);
    posCap.rotation.z = Math.PI / 2;
    posCap.position.set(idx === 0 ? 0.235 : -0.235, 0.565, cz);
    bodyPivot.add(cell, posCap);
  });
  bodyPivot.add(holder);

  // Slide power switch on rear deck corner
  const swHousing = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.07, 0.09),
    new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.5 })
  );
  swHousing.position.set(-0.36, 0.46, 0.68);
  const swToggle = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.06, 0.06),
    new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.35 })
  );
  swToggle.position.set(-0.34, 0.51, 0.68);
  bodyPivot.add(swHousing, swToggle);

  // Color-coded curved jumper wire harness
  const addHarness = (pts: THREE.Vector3[], hex: string) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    const wire = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 14, 0.015, 6, false),
      new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45 })
    );
    bodyPivot.add(wire);
  };
  addHarness(
    [new THREE.Vector3(-0.04, 0.49, -0.14), new THREE.Vector3(0.05, 0.58, -0.18), new THREE.Vector3(0.14, 0.49, -0.14)],
    '#F59E0B'
  );
  addHarness(
    [new THREE.Vector3(-0.04, 0.49, -0.06), new THREE.Vector3(0.05, 0.6, -0.06), new THREE.Vector3(0.14, 0.49, -0.06)],
    '#22C55E'
  );
  addHarness(
    [new THREE.Vector3(-0.18, 0.49, -0.32), new THREE.Vector3(-0.16, 0.62, -0.48), new THREE.Vector3(-0.06, 0.56, -0.58)],
    '#3B82F6'
  );
  addHarness(
    [new THREE.Vector3(-0.1, 0.49, -0.32), new THREE.Vector3(-0.08, 0.64, -0.48), new THREE.Vector3(0.04, 0.56, -0.58)],
    '#EF4444'
  );

  // Rear 3D status LED bar
  const statusLedMat = new THREE.MeshStandardMaterial({
    color: '#10B981',
    emissive: '#10B981',
    emissiveIntensity: 0.9,
    roughness: 0.25,
  });
  const ledBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.045, 0.055), statusLedMat);
  ledBar.position.set(0, 0.47, 0.76);
  bodyPivot.add(ledBar);

  // Dual front warm LED headlights embedded on leading deck edge
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#FEF9C3',
    emissive: '#FDE047',
    emissiveIntensity: 0.35,
    roughness: 0.16,
    metalness: 0.1,
  });
  const lampHousingMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.5 });
  const lampGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.045, 16);
  const lampBezelGeo = new THREE.TorusGeometry(0.058, 0.011, 8, 16);
  [-0.31, 0.31].forEach((lx) => {
    const lens = new THREE.Mesh(lampGeo, headlightMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(lx, 0.4, -0.795);
    const bezel = new THREE.Mesh(lampBezelGeo, lampHousingMat);
    bezel.position.set(lx, 0.4, -0.795);
    bodyPivot.add(lens, bezel);
  });

  // SG90 Servo base on front with silkscreen label texture
  const servoBlueMat = new THREE.MeshPhysicalMaterial({
    color: '#2563EB',
    roughness: 0.26,
    clearcoat: 0.75,
    clearcoatRoughness: 0.14,
  });
  const servoLabelMat = new THREE.MeshStandardMaterial({
    map: servoTex,
    roughness: 0.34,
    metalness: 0.05,
  });
  const servoBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.18), [
    servoLabelMat,
    servoLabelMat,
    servoBlueMat,
    servoBlueMat,
    servoBlueMat,
    servoBlueMat,
  ]);
  servoBase.position.set(0, 0.53, -0.62);
  servoBase.castShadow = castShadow;
  bodyPivot.add(servoBase);

  // Rotating Turret + HC-SR04 Ultrasonic Sensor with silkscreen & metallic transducer rings
  const turretGroup = new THREE.Group();
  turretGroup.position.set(0, 0.66, -0.62);

  const horn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.05, 18),
    new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.36 })
  );
  const hcSideMat = new THREE.MeshStandardMaterial({ color: '#1E3A8A', roughness: 0.42 });
  const hcFaceMat = new THREE.MeshStandardMaterial({ map: hcTex, roughness: 0.38 });
  const hcBoard = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.23, 0.06), [
    hcSideMat,
    hcSideMat,
    hcSideMat,
    hcSideMat,
    hcFaceMat,
    hcFaceMat,
  ]);
  hcBoard.position.set(0, 0.135, -0.05);
  hcBoard.castShadow = castShadow;

  const transInnerMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.72, metalness: 0.2 });
  const eyeGeo = new THREE.CylinderGeometry(0.088, 0.088, 0.12, 22);
  const lipGeo = new THREE.TorusGeometry(0.082, 0.012, 10, 22);
  const holeGeo = new THREE.CylinderGeometry(0.062, 0.062, 0.02, 18);
  [-0.17, 0.17].forEach((tx) => {
    const eye = new THREE.Mesh(eyeGeo, chromeMat);
    eye.rotation.x = Math.PI / 2;
    eye.position.set(tx, 0.135, -0.11);
    const lip = new THREE.Mesh(lipGeo, chromeMat);
    lip.position.set(tx, 0.135, -0.168);
    const hole = new THREE.Mesh(holeGeo, transInnerMat);
    hole.rotation.x = Math.PI / 2;
    hole.position.set(tx, 0.135, -0.165);
    turretGroup.add(eye, lip, hole);
  });

  // Subtle translucent ultrasonic scan cone attached to turret
  const coneGeo = new THREE.ConeGeometry(0.52, 2.1, 20, 1, true);
  coneGeo.rotateX(Math.PI / 2);
  coneGeo.translate(0, 0, -1.2);
  const radarConeMat = new THREE.MeshBasicMaterial({
    color: '#10B981',
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const radarCone = new THREE.Mesh(coneGeo, radarConeMat);
  radarCone.position.set(0, 0.135, -0.05);
  radarCone.visible = showRadarCone;
  turretGroup.add(horn, hcBoard, radarCone);
  bodyPivot.add(turretGroup);

  if (opts.scale && opts.scale !== 1) {
    root.scale.setScalar(opts.scale);
  }

  return {
    root,
    turretGroup,
    wheels,
    shadowMesh,
    statusLedMat,
    headlightMat,
    radarCone,
    radarConeMat,
    setSonarReading(distanceCm: number) {
      const danger = distanceCm < 32;
      const warn = distanceCm < 55;
      radarConeMat.color.set(danger ? '#EF4444' : warn ? '#F59E0B' : '#10B981');
      const coneScaleZ = Math.min(1.25, Math.max(0.22, distanceCm / 65));
      radarCone.scale.set(0.75 + coneScaleZ * 0.3, 0.75 + coneScaleZ * 0.3, coneScaleZ);
    },
    spinWheels(forwardDelta: number, turnDelta = 0) {
      const spin = forwardDelta / 0.28;
      wheels[0].rotation.x -= spin - turnDelta;
      wheels[2].rotation.x -= spin - turnDelta;
      wheels[1].rotation.x -= spin + turnDelta;
      wheels[3].rotation.x -= spin + turnDelta;
    },
    setNightLights(on: boolean) {
      headlightMat.emissiveIntensity = on ? 2.4 : 0.35;
    },
    dispose() {
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
            disposedGeos.add(mesh.geometry);
            mesh.geometry.dispose();
          }
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => {
              if (!disposedMats.has(m)) {
                disposedMats.add(m);
                m.dispose();
              }
            });
          } else if (mesh.material && !disposedMats.has(mesh.material)) {
            disposedMats.add(mesh.material);
            mesh.material.dispose();
          }
        }
      });
      ownedTextures.forEach((t) => t.dispose());
    },
  };
}
