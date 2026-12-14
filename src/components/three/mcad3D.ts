import * as THREE from 'three';
import {
  FilamentMaterial,
  McadCutoutSpec,
  McadDesignSpec,
  McadPresetId,
} from '../../types/mcad';

export const MCAD_PRESETS: Record<
  McadPresetId,
  {
    name: string;
    nameAr: string;
    defaultL: number;
    defaultW: number;
    defaultH: number;
    defaultColor: string;
    defaultMaterial: FilamentMaterial;
  }
> = {
  rover_4wd: {
    name: '4WD Rover Chassis',
    nameAr: 'شاسيه روفر 4WD',
    defaultL: 195,
    defaultW: 135,
    defaultH: 52,
    defaultColor: '#06B6D4',
    defaultMaterial: 'PETG',
  },
  quadcopter_x: {
    name: 'Quadcopter X-Frame',
    nameAr: 'إطار درون رباعي X-Frame',
    defaultL: 185,
    defaultW: 185,
    defaultH: 46,
    defaultColor: '#334155',
    defaultMaterial: 'CARBON_FIBER',
  },
  snap_box: {
    name: 'Parametric Snap-Fit Box',
    nameAr: 'صندوق حماية Snap-Fit',
    defaultL: 182,
    defaultW: 112,
    defaultH: 48,
    defaultColor: '#0EA5E9',
    defaultMaterial: 'PLA',
  },
  robot_arm_4dof: {
    name: '4-DOF Robotic Arm',
    nameAr: 'ذراع روبوتية 4 محاور',
    defaultL: 170,
    defaultW: 130,
    defaultH: 95,
    defaultColor: '#10B981',
    defaultMaterial: 'PETG',
  },
  rocket: {
    name: 'Aerospace Telemetry Rocket',
    nameAr: 'صاروخ قياس عن بعد',
    defaultL: 220,
    defaultW: 96,
    defaultH: 76,
    defaultColor: '#EF4444',
    defaultMaterial: 'ABS',
  },
  rov_sub: {
    name: 'Underwater ROV Submarine',
    nameAr: 'غواصة ROV استكشافية',
    defaultL: 205,
    defaultW: 132,
    defaultH: 66,
    defaultColor: '#F59E0B',
    defaultMaterial: 'PETG',
  },
  f1_car: {
    name: 'F1 Telemetry Aero Shell',
    nameAr: 'هيكل سيارة سباق F1',
    defaultL: 220,
    defaultW: 128,
    defaultH: 50,
    defaultColor: '#DC2626',
    defaultMaterial: 'ABS',
  },
  weather_station: {
    name: 'Solar Weather Station',
    nameAr: 'محطة طقس شمسية',
    defaultL: 185,
    defaultW: 128,
    defaultH: 88,
    defaultColor: '#E2E8F0',
    defaultMaterial: 'ABS',
  },
};

export function createDefaultMcadSpec(presetId: McadPresetId = 'snap_box'): McadDesignSpec {
  const p = MCAD_PRESETS[presetId];
  return {
    presetId,
    name: p.name,
    nameAr: p.nameAr,
    cavityLengthMm: p.defaultL,
    cavityWidthMm: p.defaultW,
    cavityHeightMm: p.defaultH,
    wallThicknessMm: 2.4,
    cornerRadiusMm: 5.5,
    standoffHeightMm: 5.5,
    lidType: 'hinged',
    ventPattern: 'none',
    layerVisibility: {
      base: true,
      lid: true,
      standoffs: true,
      cutouts: true,
      pcb: true,
    },
    filamentMaterial: p.defaultMaterial,
    filamentColor: p.defaultColor,
    explodedFactor: 0,
    xrayMode: false,
    lidOpenDeg: 0,
    clipAxis: 'none',
    clipOffsetPct: 0,
    showCircuitInside: true,
    cutouts: [
      { id: 'c_usb', type: 'usb_b', label: 'USB-B Port', face: 'back', offsetU: 0, offsetV: 0 },
    ],
  };
}

function createRoundedRectShape(w: number, d: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;
  const rr = Math.min(r, hw * 0.45, hd * 0.45);
  s.moveTo(-hw + rr, -hd);
  s.lineTo(hw - rr, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + rr);
  s.lineTo(hw, hd - rr);
  s.quadraticCurveTo(hw, hd, hw - rr, hd);
  s.lineTo(-hw + rr, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - rr);
  s.lineTo(-hw, -hd + rr);
  s.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
  return s;
}

function makeRoundedPlateGeo(widthX: number, thickY: number, depthZ: number, radius = 0.45): THREE.BufferGeometry {
  const shape = createRoundedRectShape(widthX, depthZ, radius);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickY,
    bevelEnabled: true,
    bevelThickness: Math.min(0.06, thickY * 0.25),
    bevelSize: 0.06,
    bevelSegments: 2,
    curveSegments: 8,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function makeFilamentMaterial(
  spec: McadDesignSpec,
  clipPlanes: THREE.Plane[],
  tintOverride?: number
): THREE.MeshStandardMaterial {
  const baseColor = tintOverride !== undefined ? new THREE.Color(tintOverride) : new THREE.Color(spec.filamentColor || '#06B6D4');
  const matProps: Record<FilamentMaterial, { roughness: number; metalness: number }> = {
    PLA: { roughness: 0.42, metalness: 0.04 },
    PETG: { roughness: 0.26, metalness: 0.1 },
    ABS: { roughness: 0.54, metalness: 0.03 },
    CARBON_FIBER: { roughness: 0.6, metalness: 0.28 },
  };
  const cfg = matProps[spec.filamentMaterial] ?? matProps.PLA;
  return new THREE.MeshStandardMaterial({
    color: baseColor,
    roughness: cfg.roughness,
    metalness: cfg.metalness,
    transparent: spec.xrayMode,
    opacity: spec.xrayMode ? 0.42 : 1.0,
    depthWrite: !spec.xrayMode,
    clippingPlanes: clipPlanes,
    clipShadows: true,
    side: THREE.DoubleSide,
  });
}

function tagPart(obj: THREE.Object3D, partId: string, partLabel: string): void {
  obj.traverse((ch) => {
    ch.userData.mcadPartId = partId;
    ch.userData.mcadPartLabel = partLabel;
  });
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function getCutoutFaceTransform(
  cut: McadCutoutSpec,
  spec: McadDesignSpec,
  mountOffsetY = 0
): {
  pos: THREE.Vector3;
  size: THREE.Vector3;
  normal: THREE.Vector3;
  uAxis: THREE.Vector3;
  vAxis: THREE.Vector3;
  uSpan: number;
  vSpan: number;
} {
  const L = spec.cavityLengthMm / 10;
  const W = spec.cavityWidthMm / 10;
  const H = spec.cavityHeightMm / 10;
  const wall = Math.max(0.12, spec.wallThicknessMm / 10);
  const exp = THREE.MathUtils.clamp(spec.explodedFactor, 0, 1);

  const defaultDims: Record<McadCutoutSpec['type'], [number, number]> = {
    usb_b: [1.4, 1.15],
    ultrasonic_hcsr04: [4.4, 1.75],
    motor_shaft: [1.45, 1.45],
    display_window: [4.6, 2.5],
    power_switch: [1.6, 1.05],
    vent_louvers: [3.2, 1.25],
  };
  const [dw, dh] = defaultDims[cut.type] ?? [1.6, 1.2];
  const uW = cut.widthMm ? cut.widthMm / 10 : dw;
  const vH = cut.heightMm ? cut.heightMm / 10 : dh;

  const u = THREE.MathUtils.clamp(cut.offsetU ?? 0, -1, 1);
  const v = THREE.MathUtils.clamp(cut.offsetV ?? 0, -1, 1);
  const midY = wall + H * 0.44 + mountOffsetY;

  if (cut.face === 'back') {
    const uSpan = Math.max(1, W * 0.72);
    const vSpan = Math.max(0.6, H * 0.48);
    return {
      pos: new THREE.Vector3(-(L + wall) / 2 - 0.04, midY + v * (vSpan * 0.5), u * (uSpan * 0.5)),
      size: new THREE.Vector3(0.45, vH, uW),
      normal: new THREE.Vector3(-1, 0, 0),
      uAxis: new THREE.Vector3(0, 0, 1),
      vAxis: new THREE.Vector3(0, 1, 0),
      uSpan,
      vSpan,
    };
  }
  if (cut.face === 'front') {
    const uSpan = Math.max(1, W * 0.72);
    const vSpan = Math.max(0.6, H * 0.48);
    return {
      pos: new THREE.Vector3((L + wall) / 2 + 0.04, midY + v * (vSpan * 0.5), u * (uSpan * 0.5)),
      size: new THREE.Vector3(0.45, vH, uW),
      normal: new THREE.Vector3(1, 0, 0),
      uAxis: new THREE.Vector3(0, 0, 1),
      vAxis: new THREE.Vector3(0, 1, 0),
      uSpan,
      vSpan,
    };
  }
  if (cut.face === 'left') {
    const uSpan = Math.max(1, L * 0.72);
    const vSpan = Math.max(0.6, H * 0.48);
    return {
      pos: new THREE.Vector3(u * (uSpan * 0.5), midY + v * (vSpan * 0.5), (W + wall) / 2 + 0.04),
      size: new THREE.Vector3(uW, vH, 0.45),
      normal: new THREE.Vector3(0, 0, 1),
      uAxis: new THREE.Vector3(1, 0, 0),
      vAxis: new THREE.Vector3(0, 1, 0),
      uSpan,
      vSpan,
    };
  }
  if (cut.face === 'right') {
    const uSpan = Math.max(1, L * 0.72);
    const vSpan = Math.max(0.6, H * 0.48);
    return {
      pos: new THREE.Vector3(u * (uSpan * 0.5), midY + v * (vSpan * 0.5), -(W + wall) / 2 - 0.04),
      size: new THREE.Vector3(uW, vH, 0.45),
      normal: new THREE.Vector3(0, 0, -1),
      uAxis: new THREE.Vector3(1, 0, 0),
      vAxis: new THREE.Vector3(0, 1, 0),
      uSpan,
      vSpan,
    };
  }
  // top face
  const uSpan = Math.max(1, L * 0.72);
  const vSpan = Math.max(1, W * 0.68);
  return {
    pos: new THREE.Vector3(u * (uSpan * 0.5), wall + H + exp * 2.8 + 0.1 + mountOffsetY, v * (vSpan * 0.5)),
    size: new THREE.Vector3(uW, 0.35, vH),
    normal: new THREE.Vector3(0, 1, 0),
    uAxis: new THREE.Vector3(1, 0, 0),
    vAxis: new THREE.Vector3(0, 0, 1),
    uSpan,
    vSpan,
  };
}

export function buildMcadGroup3D(
  spec: McadDesignSpec,
  options?: {
    mountedUnderBoard?: boolean;
    selectedPartId?: string | null;
    selectedCutoutId?: string | null;
    clipPlane?: THREE.Plane | null;
    circuitEnvelope?: {
      boardLengthMm: number;
      boardWidthMm: number;
      tallestPartMm: number;
      fits: boolean;
    };
  }
): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const L = spec.cavityLengthMm / 10;
  const W = spec.cavityWidthMm / 10;
  const H = spec.cavityHeightMm / 10;
  const wall = Math.max(0.12, spec.wallThicknessMm / 10);
  const exp = THREE.MathUtils.clamp(spec.explodedFactor, 0, 1);
  const lidOpenRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(spec.lidOpenDeg ?? 0, 0, 115));

  const clipPlanes = options?.clipPlane ? [options.clipPlane] : [];

  const primaryMat = makeFilamentMaterial(spec, clipPlanes);
  const selectedMat = makeFilamentMaterial(spec, clipPlanes, 0x22d3ee);
  selectedMat.emissive = new THREE.Color(0x0891b2);
  selectedMat.emissiveIntensity = 0.25;

  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.52,
    metalness: 0.38,
    transparent: spec.xrayMode,
    opacity: spec.xrayMode ? 0.5 : 1.0,
    clippingPlanes: clipPlanes,
    clipShadows: true,
    side: THREE.DoubleSide,
  });
  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.72,
    metalness: 0.05,
    clippingPlanes: clipPlanes,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.26,
    metalness: 0.86,
    clippingPlanes: clipPlanes,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.05,
    transmission: 0.65,
    transparent: true,
    opacity: 0.56,
    clippingPlanes: clipPlanes,
  });
  const portInteriorMat = new THREE.MeshStandardMaterial({
    color: 0x020617,
    roughness: 0.85,
    metalness: 0.1,
  });

  const extraDisposables: Array<{ dispose: () => void }> = [];
  const matFor = (partId: string) => (options?.selectedPartId === partId ? selectedMat : primaryMat);
  const mountOffsetY = options?.mountedUnderBoard ? -0.34 : 0;

  const cornerR = THREE.MathUtils.clamp((spec.cornerRadiusMm ?? 5.5) / 10, 0.08, 1.4);
  const standoffH = THREE.MathUtils.clamp((spec.standoffHeightMm ?? 5.5) / 10, 0.25, 1.4);
  const lidType = spec.lidType ?? 'hinged';
  const ventPattern = spec.ventPattern ?? 'none';
  const layers = spec.layerVisibility ?? {
    base: true,
    lid: true,
    standoffs: true,
    cutouts: true,
    pcb: true,
  };

  if (spec.presetId === 'snap_box' || spec.presetId === 'weather_station') {
    const baseGroup = new THREE.Group();
    baseGroup.visible = layers.base !== false;
    const trayGeo = makeRoundedPlateGeo(L + wall * 2, wall, W + wall * 2, cornerR);
    extraDisposables.push(trayGeo);
    const trayMesh = new THREE.Mesh(trayGeo, matFor('base_tray'));
    trayMesh.position.set(0, wall / 2 + mountOffsetY, 0);
    trayMesh.castShadow = true;
    trayMesh.receiveShadow = true;
    tagPart(trayMesh, 'base_tray', 'Bottom Enclosure Tray');
    baseGroup.add(trayMesh);

    // 4 Perimeter walls
    const wallH = H * 0.72;
    const wallY = wall + wallH / 2 + mountOffsetY;
    const wFront = addBox(baseGroup, wall, wallH, W, matFor('wall_front'), (L + wall) / 2, wallY, 0);
    tagPart(wFront, 'wall_front', 'Front Panel Wall');
    const wBack = addBox(baseGroup, wall, wallH, W, matFor('wall_back'), -(L + wall) / 2, wallY, 0);
    tagPart(wBack, 'wall_back', 'Rear Panel Wall');
    const wLeft = addBox(baseGroup, L + wall * 2, wallH, wall, matFor('wall_left'), 0, wallY, (W + wall) / 2);
    tagPart(wLeft, 'wall_left', 'Left Side Wall');
    const wRight = addBox(baseGroup, L + wall * 2, wallH, wall, matFor('wall_right'), 0, wallY, -(W + wall) / 2);
    tagPart(wRight, 'wall_right', 'Right Side Wall');

    // Silicone perimeter seal gasket ring along top rim
    const gasketRim = addBox(baseGroup, L + wall * 1.4, 0.08, W + wall * 1.4, gasketMat, 0, wall + wallH + 0.03 + mountOffsetY, 0);
    tagPart(gasketRim, 'gasket_seal', 'Perimeter Gasket Seal');

    // 4 knurled brass threaded standoffs (controlled by standoffs layer)
    if (layers.standoffs !== false) {
      const standoffsGrp = new THREE.Group();
      const stGeo = new THREE.CylinderGeometry(0.18, 0.22, standoffH, 14);
      const colRingGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12);
      extraDisposables.push(stGeo, colRingGeo);
      let stIdx = 0;
      for (const sx of [-L * 0.42, L * 0.42]) {
        for (const sz of [-W * 0.38, W * 0.38]) {
          const st = new THREE.Mesh(stGeo, brassMat);
          st.position.set(sx, wall + standoffH * 0.5 + mountOffsetY, sz);
          const colRing = new THREE.Mesh(colRingGeo, accentMat);
          colRing.position.set(sx, wall + standoffH + mountOffsetY, sz);
          tagPart(st, `standoff_${stIdx++}`, 'M3 Brass PCB Standoff');
          standoffsGrp.add(st, colRing);
        }
      }
      group.add(standoffsGrp);
    }

    // Top Lid Assembly (hinged / snap / screw)
    const lidPivot = new THREE.Group();
    lidPivot.visible = layers.lid !== false;
    const lidLift = options?.mountedUnderBoard ? exp * 2.8 + 0.8 : exp * 3.4;
    const hingeX = -(L + wall * 2) / 2;
    const hingeY = wall + H + lidLift + mountOffsetY;
    lidPivot.position.set(hingeX, hingeY, 0);
    lidPivot.rotation.z = lidType === 'hinged' ? lidOpenRad : 0;
    if (lidType !== 'hinged' && lidOpenRad > 0) {
      lidPivot.position.y += (lidOpenRad / (Math.PI * 0.6)) * 2.4;
    }

    const lidGeo = makeRoundedPlateGeo(L + wall * 2.2, wall * 1.15, W + wall * 2.2, cornerR + 0.04);
    extraDisposables.push(lidGeo);
    const lidMesh = new THREE.Mesh(lidGeo, matFor('top_lid'));
    lidMesh.position.set((L + wall * 2) / 2, 0, 0);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    tagPart(lidMesh, 'top_lid', `${lidType.toUpperCase()} Top Lid`);
    lidPivot.add(lidMesh);

    if (lidType === 'hinged') {
      const barrelGeo = new THREE.CylinderGeometry(0.16, 0.16, W * 0.48, 12);
      extraDisposables.push(barrelGeo);
      const hingeBarrel = new THREE.Mesh(barrelGeo, accentMat);
      hingeBarrel.rotation.x = Math.PI / 2;
      lidPivot.add(hingeBarrel);
    }

    if (lidType === 'snap' || lidType === 'hinged') {
      const snap1 = addBox(lidPivot, 1.2, 0.4, wall * 0.8, accentMat, (L + wall * 2) / 2, -0.22, (W + wall) / 2);
      const snap2 = addBox(lidPivot, 1.2, 0.4, wall * 0.8, accentMat, (L + wall * 2) / 2, -0.22, -(W + wall) / 2);
      tagPart(snap1, 'snap_tab', 'Snap-Fit Clip');
      tagPart(snap2, 'snap_tab', 'Snap-Fit Clip');
    } else if (lidType === 'screw') {
      const boltGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.18, 12);
      extraDisposables.push(boltGeo);
      for (const bx of [wall * 1.8, L + wall * 0.2]) {
        for (const bz of [-(W * 0.43), W * 0.43]) {
          const bolt = new THREE.Mesh(boltGeo, brassMat);
          bolt.position.set(bx, wall * 0.65, bz);
          tagPart(bolt, 'm3_screw', 'M3 Captive Lid Bolt');
          lidPivot.add(bolt);
        }
      }
    }

    // Cooling Vent Grille on Top Lid (Slots or Hex pattern)
    if (ventPattern === 'slots') {
      const slotGeo = new THREE.BoxGeometry(Math.min(3.6, L * 0.26), 0.14, 0.24);
      extraDisposables.push(slotGeo);
      for (let i = -2; i <= 2; i++) {
        const slot = new THREE.Mesh(slotGeo, portInteriorMat);
        slot.position.set((L + wall * 2) * 0.5, wall * 0.56, i * 0.55);
        slot.userData.excludeFromStl = true;
        lidPivot.add(slot);
      }
    } else if (ventPattern === 'hex') {
      const hexGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.14, 6);
      extraDisposables.push(hexGeo);
      for (let ix = -1; ix <= 1; ix++) {
        for (let iz = -2; iz <= 2; iz++) {
          const hex = new THREE.Mesh(hexGeo, portInteriorMat);
          hex.position.set((L + wall * 2) * 0.5 + ix * 0.72, wall * 0.56, iz * 0.68 + (ix % 2) * 0.34);
          hex.userData.excludeFromStl = true;
          lidPivot.add(hex);
        }
      }
    }

    if (spec.presetId === 'weather_station') {
      const mastGeo = new THREE.CylinderGeometry(0.18, 0.22, 2.2, 12);
      extraDisposables.push(mastGeo);
      const mast = new THREE.Mesh(mastGeo, accentMat);
      mast.position.set((L + wall * 2) * 0.22, 1.1, 0);
      tagPart(mast, 'anemometer_mast', 'Weather Sensor Mast');
      lidPivot.add(mast);

      const solarFrame = addBox(lidPivot, L * 0.48, 0.14, W * 0.58, accentMat, (L + wall * 2) * 0.66, 0.65, 0);
      solarFrame.rotation.z = -0.28;
      const solarCell = addBox(lidPivot, L * 0.44, 0.05, W * 0.52, glassMat, (L + wall * 2) * 0.66, 0.72, 0);
      solarCell.rotation.z = -0.28;
      tagPart(solarFrame, 'solar_panel', '5V Solar Canopy');
      tagPart(solarCell, 'solar_panel', '5V Solar Canopy');
    }

    group.add(baseGroup, lidPivot);
  } else if (spec.presetId === 'rover_4wd' || spec.presetId === 'f1_car') {
    const isF1 = spec.presetId === 'f1_car';
    const lowerGeo = makeRoundedPlateGeo(L, wall * 1.2, W * 0.78, 0.65);
    const upperGeo = makeRoundedPlateGeo(L * 0.86, wall, W * 0.68, 0.55);
    extraDisposables.push(lowerGeo, upperGeo);

    const lowerDeck = new THREE.Mesh(lowerGeo, matFor('lower_deck'));
    lowerDeck.position.set(0, wall + mountOffsetY, 0);
    lowerDeck.castShadow = true;
    lowerDeck.receiveShadow = true;
    tagPart(lowerDeck, 'lower_deck', 'Lower Chassis Plate');
    group.add(lowerDeck);

    const upperDeckY = wall + H * 0.68 + exp * 2.6 + mountOffsetY;
    const upperDeck = new THREE.Mesh(upperGeo, matFor('upper_deck'));
    upperDeck.position.set(0, upperDeckY, 0);
    upperDeck.castShadow = true;
    tagPart(upperDeck, 'upper_deck', 'Upper Electronics Deck');
    group.add(upperDeck);

    const colGeo = new THREE.CylinderGeometry(0.14, 0.14, H * 0.66, 10);
    extraDisposables.push(colGeo);
    for (const sx of [-L * 0.36, L * 0.36]) {
      for (const sz of [-W * 0.28, W * 0.28]) {
        const col = new THREE.Mesh(colGeo, brassMat);
        col.position.set(sx, wall + H * 0.33 + mountOffsetY, sz);
        tagPart(col, 'brass_pillar', 'Hex Brass Standoff');
        group.add(col);
      }
    }

    if (isF1) {
      const fWing = addBox(group, 1.4, 0.16, W * 1.05, matFor('front_wing'), L * 0.56, wall + 0.2 + mountOffsetY, 0);
      const rWing = addBox(group, 1.2, 0.18, W * 0.96, matFor('rear_wing'), -L * 0.52, wall + 1.4 + exp * 0.8 + mountOffsetY, 0);
      tagPart(fWing, 'front_wing', 'Front Aero Wing');
      tagPart(rWing, 'rear_wing', 'Rear Aero Wing');
      addBox(group, 0.2, 1.1, 0.2, accentMat, -L * 0.5, wall + 0.7 + mountOffsetY, -W * 0.25);
      addBox(group, 0.2, 1.1, 0.2, accentMat, -L * 0.5, wall + 0.7 + mountOffsetY, W * 0.25);
    }

    const wheelRadius = isF1 ? 1.45 : 1.65;
    const wheelWidth = 0.85;
    const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24);
    tireGeo.rotateX(Math.PI / 2);
    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.58, wheelRadius * 0.58, wheelWidth + 0.05, 16);
    rimGeo.rotateX(Math.PI / 2);
    extraDisposables.push(tireGeo, rimGeo);

    let wIdx = 0;
    for (const wx of [-L * 0.34, L * 0.34]) {
      for (const side of [-1, 1]) {
        const wz = side * (W * 0.44 + wheelWidth * 0.5 + exp * 1.4);
        const wy = wall + 0.25 + mountOffsetY;
        const tire = new THREE.Mesh(tireGeo, accentMat);
        tire.position.set(wx, wy, wz);
        tire.castShadow = true;
        const rim = new THREE.Mesh(rimGeo, brassMat);
        rim.position.set(wx, wy, wz);
        const id = `wheel_${wIdx++}`;
        tagPart(tire, id, 'Drive Wheel Assembly');
        tagPart(rim, id, 'Drive Wheel Assembly');
        group.add(tire, rim);
      }
    }
  } else if (spec.presetId === 'quadcopter_x') {
    const hubL = Math.max(8, L * 0.46);
    const hubW = Math.max(6.5, W * 0.36);
    const hub1 = addBox(group, hubL, wall, hubW, matFor('fc_lower'), 0, wall + mountOffsetY, 0);
    const hub2 = addBox(group, hubL * 0.9, wall, hubW * 0.88, matFor('fc_upper'), 0, wall + H * 0.65 + exp * 2.4 + mountOffsetY, 0);
    tagPart(hub1, 'fc_lower', 'Lower Power Plate');
    tagPart(hub2, 'fc_upper', 'Flight Controller Deck');

    const armLen = Math.max(L, W) * 0.64;
    const motorGeo = new THREE.CylinderGeometry(0.65, 0.65, 0.75, 18);
    const propGeo = new THREE.BoxGeometry(3.8, 0.08, 0.38);
    const guardGeo = new THREE.TorusGeometry(2.15, 0.12, 8, 28);
    guardGeo.rotateX(Math.PI / 2);
    extraDisposables.push(motorGeo, propGeo, guardGeo);

    const angles = [Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.25, -Math.PI * 0.75];
    angles.forEach((ang, idx) => {
      const armGroup = new THREE.Group();
      const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, wall * 1.5, 0.85), matFor(`arm_${idx}`));
      arm.position.set(armLen * 0.42, wall * 1.5 + mountOffsetY, 0);
      arm.castShadow = true;
      armGroup.add(arm);

      const mx = armLen * 0.86;
      const motor = new THREE.Mesh(motorGeo, brassMat);
      motor.position.set(mx, wall * 2.4 + mountOffsetY, 0);
      armGroup.add(motor);

      const prop = new THREE.Mesh(propGeo, idx % 2 === 0 ? primaryMat : accentMat);
      prop.position.set(mx, wall * 3.1 + exp * 1.8 + mountOffsetY, 0);
      prop.rotation.y = idx * 0.6;
      armGroup.add(prop);

      const guard = new THREE.Mesh(guardGeo, accentMat);
      guard.position.set(mx, wall * 2.9 + mountOffsetY, 0);
      armGroup.add(guard);

      tagPart(armGroup, `arm_${idx}`, `Motor Arm #${idx + 1}`);
      armGroup.rotation.y = ang;
      group.add(armGroup);
    });
  } else if (spec.presetId === 'robot_arm_4dof') {
    const basePl = addBox(group, L, wall * 1.4, W, matFor('arm_base'), 0, wall + mountOffsetY, 0);
    tagPart(basePl, 'arm_base', 'Turntable Base Plate');
    const baseCylinder = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 1.4, 24), accentMat);
    baseCylinder.position.set(0, wall * 1.4 + 0.7 + mountOffsetY, 0);
    tagPart(baseCylinder, 'turret_ring', 'Rotation Bearing Ring');
    group.add(baseCylinder);

    const shoulder = new THREE.Group();
    shoulder.position.set(0, wall * 1.4 + 1.4 + exp * 1.2 + mountOffsetY, 0);
    const turret = addBox(shoulder, 2.2, 1.8, 2.2, matFor('shoulder'), 0, 0.9, 0);
    const lowerLink = addBox(shoulder, 1.0, H * 0.75, 1.2, matFor('lower_link'), 0.6, H * 0.4 + 1.2, 0);
    lowerLink.rotation.z = -0.32;
    const upperLink = addBox(shoulder, 4.4, 0.9, 1.0, matFor('upper_link'), 3.2, H * 0.72 + 1.4 + exp * 1.1, 0);
    upperLink.rotation.z = 0.25;
    addBox(shoulder, 1.6, 0.25, 0.3, brassMat, 5.6, H * 0.8 + 1.7 + exp * 1.4, -0.55);
    addBox(shoulder, 1.6, 0.25, 0.3, brassMat, 5.6, H * 0.8 + 1.7 + exp * 1.4, 0.55);
    tagPart(turret, 'shoulder', 'Shoulder Servo Block');
    tagPart(lowerLink, 'lower_link', 'Primary Arm Link');
    tagPart(upperLink, 'upper_link', 'Forearm Link');
    group.add(shoulder);
  } else if (spec.presetId === 'rocket') {
    const bodyRadius = Math.max(2.6, Math.min(4.8, W * 0.46));
    const fuselageGeo = new THREE.CylinderGeometry(bodyRadius, bodyRadius, L * 0.74, 28);
    fuselageGeo.rotateZ(Math.PI / 2);
    const fuselage = new THREE.Mesh(fuselageGeo, matFor('fuselage'));
    fuselage.position.set(-L * 0.08, bodyRadius + mountOffsetY, 0);
    fuselage.castShadow = true;
    tagPart(fuselage, 'fuselage', 'Airframe Payload Tube');
    group.add(fuselage);

    const noseGeo = new THREE.ConeGeometry(bodyRadius, L * 0.34, 28);
    noseGeo.rotateZ(-Math.PI / 2);
    const nose = new THREE.Mesh(noseGeo, accentMat);
    nose.position.set(L * 0.46 + exp * 2.2, bodyRadius + mountOffsetY, 0);
    tagPart(nose, 'nose_cone', 'Ogive Nose Cone');
    group.add(nose);

    const finGeo = new THREE.BoxGeometry(2.6, 2.2, 0.18);
    extraDisposables.push(fuselageGeo, noseGeo, finGeo);
    for (let i = 0; i < 4; i++) {
      const finHolder = new THREE.Group();
      finHolder.position.set(-L * 0.36, bodyRadius + mountOffsetY, 0);
      finHolder.rotation.x = (i * Math.PI) / 2;
      const fin = new THREE.Mesh(finGeo, matFor(`fin_${i}`));
      fin.position.set(0, bodyRadius + 0.9 + exp * 0.9, 0);
      tagPart(fin, `fin_${i}`, `Stabilizer Fin #${i + 1}`);
      finHolder.add(fin);
      group.add(finHolder);
    }
  } else if (spec.presetId === 'rov_sub') {
    const hullRadius = Math.max(2.6, W * 0.4);
    const hullGeo = new THREE.CapsuleGeometry(hullRadius, Math.max(4, L * 0.55), 14, 24);
    hullGeo.rotateZ(Math.PI / 2);
    const hull = new THREE.Mesh(hullGeo, matFor('rov_hull'));
    hull.position.set(0, hullRadius + mountOffsetY, 0);
    tagPart(hull, 'rov_hull', 'Pressure Capsule Hull');
    group.add(hull);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(hullRadius * 0.78, 20, 16), glassMat);
    dome.position.set(L * 0.38 + exp * 1.4, hullRadius + mountOffsetY, 0);
    tagPart(dome, 'rov_dome', 'Acrylic Camera Dome');
    group.add(dome);

    const podGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.2, 16);
    podGeo.rotateZ(Math.PI / 2);
    extraDisposables.push(hullGeo, podGeo);
    for (const side of [-1, 1]) {
      const pod = new THREE.Mesh(podGeo, accentMat);
      pod.position.set(-1.2, hullRadius + mountOffsetY, side * (hullRadius + 1.15 + exp));
      tagPart(pod, side > 0 ? 'thruster_l' : 'thruster_r', 'Thruster Shroud');
      group.add(pod);
    }
    const handle = addBox(group, L * 0.45, 0.35, 1.4, accentMat, 0, hullRadius * 2 + 0.45 + exp * 1.4 + mountOffsetY, 0);
    tagPart(handle, 'rov_handle', 'Top Recovery Skid');
  }

  // Interactive Hardware Cutout Ports & Bezels (selectable & draggable along face!)
  if (layers.cutouts !== false) {
    for (const cut of spec.cutouts) {
      const tf = getCutoutFaceTransform(cut, spec, mountOffsetY);
      const isSelCut = options?.selectedCutoutId === cut.id;

      const cutMat = new THREE.MeshStandardMaterial({
        color: isSelCut ? 0x22d3ee : 0x06b6d4,
        emissive: isSelCut ? 0x06b6d4 : 0x083344,
        emissiveIntensity: isSelCut ? 1.1 : 0.35,
        roughness: 0.32,
        metalness: 0.55,
        transparent: true,
        opacity: 0.92,
      });
      extraDisposables.push(cutMat);

      const cutGrp = new THREE.Group();
      cutGrp.position.copy(tf.pos);

      const frameGeo = new THREE.BoxGeometry(tf.size.x, tf.size.y, tf.size.z);
      const frameMesh = new THREE.Mesh(frameGeo, cutMat);
      frameMesh.userData.excludeFromStl = true;
      extraDisposables.push(frameGeo);

      const coreGeo = new THREE.BoxGeometry(
        Math.max(0.25, tf.size.x * 0.82),
        Math.max(0.25, tf.size.y * 0.72),
        Math.max(0.25, tf.size.z * 0.82)
      );
      const coreMesh = new THREE.Mesh(coreGeo, portInteriorMat);
      coreMesh.userData.excludeFromStl = true;
      extraDisposables.push(coreGeo);

      cutGrp.add(frameMesh, coreMesh);

      if (cut.type === 'ultrasonic_hcsr04') {
        const eyeGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.5, 16);
        eyeGeo.rotateZ(Math.PI / 2);
        extraDisposables.push(eyeGeo);
        for (const dz of [-1.05, 1.05]) {
          const eye = new THREE.Mesh(eyeGeo, brassMat);
          eye.position.set(0, 0, dz);
          eye.userData.excludeFromStl = true;
          cutGrp.add(eye);
        }
      }

      cutGrp.traverse((ch) => {
        ch.userData.cutoutId = cut.id;
        ch.userData.cutoutFace = cut.face;
        ch.userData.excludeFromStl = true;
      });
      group.add(cutGrp);
    }
  }

  // Optional Inside Circuit Envelope Ghost (never included in STL!)
  if (layers.pcb !== false && spec.showCircuitInside && options?.circuitEnvelope && !options?.mountedUnderBoard) {
    const env = options.circuitEnvelope;
    const cL = env.boardLengthMm / 10;
    const cW = env.boardWidthMm / 10;
    const cH = env.tallestPartMm / 10;
    const envColor = env.fits ? 0x10b981 : 0xf59e0b;

    const pcbGhostGeo = new THREE.BoxGeometry(cL, 0.25, cW);
    const pcbGhostMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      roughness: 0.4,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const pcbGhost = new THREE.Mesh(pcbGhostGeo, pcbGhostMat);
    pcbGhost.position.set(0, wall + 0.65, 0);
    pcbGhost.userData.excludeFromStl = true;

    const tallBoxGeo = new THREE.BoxGeometry(cL * 0.94, Math.max(0.4, cH), cW * 0.94);
    const tallEdgesGeo = new THREE.EdgesGeometry(tallBoxGeo);
    const tallLinesMat = new THREE.LineBasicMaterial({ color: envColor, transparent: true, opacity: 0.78 });
    const tallLines = new THREE.LineSegments(tallEdgesGeo, tallLinesMat);
    tallLines.position.set(0, wall + 0.55 + Math.max(0.4, cH) / 2, 0);
    tallLines.userData.excludeFromStl = true;

    extraDisposables.push(pcbGhostGeo, pcbGhostMat, tallBoxGeo, tallEdgesGeo, tallLinesMat);
    group.add(pcbGhost, tallLines);
  }

  const dispose = () => {
    group.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    extraDisposables.forEach((d) => d.dispose());
    primaryMat.dispose();
    selectedMat.dispose();
    accentMat.dispose();
    gasketMat.dispose();
    brassMat.dispose();
    glassMat.dispose();
    portInteriorMat.dispose();
  };

  return { group, dispose };
}
