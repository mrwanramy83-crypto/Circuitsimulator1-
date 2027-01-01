import * as THREE from 'three';
import { MCAD_MATERIAL_PRESETS } from '../../engine/mcadAssemblyPresets';
import { McadAiPrimitive, McadAssemblyPart } from '../../types/mcadAssembly';
import { applyCadEdgesRecursive, CadTextureSet, createSocketCapBolt } from './cadMaterials';

function makeRoundedFlange(w: number, d: number, thickness: number, radius: number, withHoles = false): THREE.ExtrudeGeometry {
  const hw = w / 2;
  const hd = d / 2;
  const r = Math.min(radius, hw * 0.4, hd * 0.4);
  const s = new THREE.Shape();
  s.moveTo(-hw + r, -hd);
  s.lineTo(hw - r, -hd);
  s.quadraticCurveTo(hw, -hd, hw, -hd + r);
  s.lineTo(hw, hd - r);
  s.quadraticCurveTo(hw, hd, hw - r, hd);
  s.lineTo(-hw + r, hd);
  s.quadraticCurveTo(-hw, hd, -hw, hd - r);
  s.lineTo(-hw, -hd + r);
  s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  if (withHoles) {
    const holeOffsetX = hw - Math.max(0.14, r * 0.9);
    const holeOffsetY = hd - Math.max(0.14, r * 0.9);
    for (const [hx, hy] of [
      [-holeOffsetX, -holeOffsetY],
      [holeOffsetX, -holeOffsetY],
      [holeOffsetX, holeOffsetY],
      [-holeOffsetX, holeOffsetY],
    ]) {
      const h = new THREE.Path();
      h.absarc(hx, hy, 0.065, 0, Math.PI * 2, true);
      s.holes.push(h);
    }
  }

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function makeGearGeometry(outerR: number, innerR: number, thickness: number, teeth = 18): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  const rootR = outerR * 0.86;
  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.2;
    const a2 = a0 + step * 0.32;
    const a3 = a0 + step * 0.62;
    const a4 = a0 + step * 0.74;
    if (i === 0) shape.moveTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
    else shape.lineTo(Math.cos(a0) * rootR, Math.sin(a0) * rootR);
    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  if (innerR > 0.02) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness / 2, 0);
  return geo;
}

function makeHollowRingGeo(outerR: number, innerR: number, height: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const h = new THREE.Path();
  h.absarc(0, 0, Math.min(innerR, outerR * 0.9), 0, Math.PI * 2, true);
  s.holes.push(h);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: height,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
    curveSegments: 36,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -height / 2, 0);
  return geo;
}

function makeTaperedLinkShape(len: number, baseW: number, tipW: number, pocket = true): THREE.Shape {
  const r0 = baseW / 2;
  const r1 = tipW / 2;
  const s = new THREE.Shape();
  s.absarc(0, 0, r0, Math.PI, Math.PI * 2, false);
  s.lineTo(r1, len);
  s.absarc(0, len, r1, 0, Math.PI, false);
  s.lineTo(-r0, 0);
  if (pocket && len > 0.7) {
    const p = new THREE.Path();
    p.moveTo(-r1 * 0.45, r0 * 0.85);
    p.lineTo(r1 * 0.45, r0 * 0.85);
    p.lineTo(r1 * 0.32, len - r1 * 0.85);
    p.lineTo(-r1 * 0.32, len - r1 * 0.85);
    p.closePath();
    s.holes.push(p);
  }
  return s;
}

function safeHexColor(val: string | undefined, fallback = '#565c66'): THREE.Color {
  if (!val) return new THREE.Color(fallback);
  const s = val.trim();
  if (/^[0-9a-fA-F]{6}$/.test(s) || /^[0-9a-fA-F]{3}$/.test(s)) {
    return new THREE.Color(`#${s}`);
  }
  try {
    return new THREE.Color(s);
  } catch {
    return new THREE.Color(fallback);
  }
}

function buildAiPrimitives(
  primitives: McadAiPrimitive[],
  tex: CadTextureSet
): THREE.Group {
  const g = new THREE.Group();
  for (const pr of primitives) {
    const mat = new THREE.MeshStandardMaterial({
      color: safeHexColor(pr.color, '#565c66'),
      metalness: Math.max(0, Math.min(1, pr.metalness ?? 0.65)),
      roughness: Math.max(0.08, Math.min(1, pr.roughness ?? 0.35)),
      bumpMap: tex.metalBump,
      bumpScale: 0.008,
    });

    const sx = Math.max(0.03, pr.size?.[0] ?? 0.4);
    const sy = Math.max(0.03, pr.size?.[1] ?? 0.4);
    const sz = Math.max(0.03, pr.size?.[2] ?? 0.4);

    let geo: THREE.BufferGeometry;
    if (pr.shape === 'cylinder') {
      geo = new THREE.CylinderGeometry(sx / 2, sx / 2, sy, 28);
    } else if (pr.shape === 'tube') {
      geo = makeHollowRingGeo(sx / 2, Math.max(0.02, Math.min(sz / 2, sx * 0.42)), sy);
    } else if (pr.shape === 'ring') {
      geo = makeHollowRingGeo(sx / 2, sx * 0.32, Math.min(sy, 0.25));
    } else if (pr.shape === 'sphere') {
      geo = new THREE.SphereGeometry(sx / 2, 24, 18);
    } else if (pr.shape === 'gear') {
      geo = makeGearGeometry(sx / 2, sx * 0.16, sy, Math.max(10, Math.round(sz) || 18));
    } else if (pr.shape === 'plate') {
      geo = makeRoundedFlange(sx, sz, sy, Math.min(sx, sz) * 0.14, true);
      geo.translate(0, -sy / 2, 0);
    } else {
      geo = new THREE.BoxGeometry(sx, sy, sz);
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pr.pos?.[0] ?? 0, pr.pos?.[1] ?? 0, pr.pos?.[2] ?? 0);
    mesh.rotation.set(
      ((pr.rotDeg?.[0] ?? 0) * Math.PI) / 180,
      ((pr.rotDeg?.[1] ?? 0) * Math.PI) / 180,
      ((pr.rotDeg?.[2] ?? 0) * Math.PI) / 180
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  }
  return g;
}

/**
 * Build a SOLIDWORKS-grade procedural 3D CAD mesh group for an individual MCAD assembly part.
 */
export function buildMcadPart3D(
  part: McadAssemblyPart,
  tex: CadTextureSet,
  edgeMat: THREE.LineBasicMaterial,
  showEdges = true
): THREE.Group {
  const g = new THREE.Group();
  g.userData.mcadPartId = part.id;

  const preset = MCAD_MATERIAL_PRESETS[part.material] ?? MCAD_MATERIAL_PRESETS.gunmetal;
  const primaryMat = new THREE.MeshPhysicalMaterial({
    color: safeHexColor(part.color, preset.color),
    metalness: preset.metalness,
    roughness: preset.roughness,
    clearcoat: part.material === 'carbon_fiber' ? 0.45 : preset.metalness > 0.5 ? 0.22 : 0.35,
    clearcoatRoughness: 0.2,
    map: part.material === 'carbon_fiber' ? tex.carbonMap : undefined,
    roughnessMap: part.material === 'carbon_fiber' ? tex.carbonRough : undefined,
    bumpMap: part.material === 'carbon_fiber' ? tex.carbonBump : tex.steelBump,
    bumpScale: part.material === 'carbon_fiber' ? 0.01 : 0.009,
  });

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0ea,
    metalness: 0.94,
    roughness: 0.18,
    bumpMap: tex.steelBump,
    bumpScale: 0.012,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x22262d,
    metalness: 0.72,
    roughness: 0.36,
    bumpMap: tex.metalBump,
    bumpScale: 0.005,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a847,
    metalness: 0.88,
    roughness: 0.24,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    map: tex.rubberMap,
    bumpMap: tex.rubberBump,
    bumpScale: 0.025,
    color: 0xffffff,
    metalness: 0.02,
    roughness: 0.94,
  });
  const decalMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    metalness: 0.1,
    roughness: 0.32,
    clearcoat: 0.45,
  });

  const [dx, dy, dz] = part.dimensions;

  const addFastenerRing = (radius: number, y: number, count: number, parent: THREE.Object3D, axis: 'y' | 'z' = 'y') => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const b =
        axis === 'y'
          ? createSocketCapBolt(Math.cos(a) * radius, y, Math.sin(a) * radius, darkMat, steelMat, 'y', 0.028)
          : createSocketCapBolt(Math.cos(a) * radius, Math.sin(a) * radius, y, darkMat, steelMat, 'z', 0.028);
      parent.add(b);
    }
  };

  switch (part.kind) {
    case 'flanged_base': {
      // Square chamfered mounting plate with 4 corner bolt holes
      const plate = new THREE.Mesh(makeRoundedFlange(dx, dz, 0.09, 0.14, true), primaryMat);
      plate.position.y = 0.015;
      g.add(plate);

      // Tapered cylindrical pedestal drum matching SOLIDWORKS arm base
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.31, dx * 0.36, dy * 0.82, 36), primaryMat);
      drum.position.y = 0.09 + (dy * 0.82) / 2;
      g.add(drum);

      // Top machined bearing lip
      const lip = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.35, dx * 0.35, 0.075, 36), primaryMat);
      lip.position.y = dy;
      g.add(lip);

      addFastenerRing(dx * 0.31, dy + 0.04, 12, g, 'y');

      // 4 corner hex anchor bolts around flange
      const ox = dx * 0.41;
      const oz = dz * 0.41;
      for (const [bx, bz] of [[-ox, -oz], [ox, -oz], [ox, oz], [-ox, oz]]) {
        const bolt = createSocketCapBolt(bx, 0.11, bz, steelMat, darkMat, 'y', 0.048);
        g.add(bolt);
      }
      break;
    }

    case 'bearing_ring': {
      const outerR = dx / 2;
      const innerR = outerR * 0.62;
      const outerRace = new THREE.Mesh(makeHollowRingGeo(outerR, outerR * 0.84, dy), steelMat);
      const innerRace = new THREE.Mesh(makeHollowRingGeo(innerR * 1.18, innerR, dy), darkMat);
      g.add(outerRace, innerRace);
      const ballCount = 14;
      const ballR = dy * 0.38;
      const trackR = (outerR * 0.84 + innerR * 1.18) / 2;
      for (let i = 0; i < ballCount; i++) {
        const a = (i / ballCount) * Math.PI * 2;
        const ball = new THREE.Mesh(new THREE.SphereGeometry(ballR, 14, 12), steelMat);
        ball.position.set(Math.cos(a) * trackR, 0, Math.sin(a) * trackR);
        g.add(ball);
      }
      const cage = new THREE.Mesh(new THREE.TorusGeometry(trackR, dy * 0.09, 8, 32), brassMat);
      cage.rotation.x = Math.PI / 2;
      g.add(cage);
      break;
    }

    case 'turret_hub': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.46, dx * 0.5, dy * 0.42, 36), primaryMat);
      base.position.y = dy * 0.21;
      g.add(base);

      // Twin cast side cheeks supporting shoulder drum
      for (const sz of [-dz * 0.31, dz * 0.31]) {
        const cheek = new THREE.Mesh(new THREE.BoxGeometry(dx * 0.72, dy * 0.88, 0.14), primaryMat);
        cheek.position.set(0.02, dy * 0.55, sz);
        g.add(cheek);
      }

      // Rear mounting shelf for dual brake/servo cans
      const shelf = new THREE.Mesh(makeRoundedFlange(dx * 0.65, dz * 0.72, 0.09, 0.08), darkMat);
      shelf.position.set(-dx * 0.58, dy * 0.22, 0);
      g.add(shelf);

      addFastenerRing(dx * 0.44, dy * 0.42, 10, g, 'y');
      break;
    }

    case 'motor_can': {
      const r = dx / 2;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dy, 28), primaryMat);
      g.add(body);
      const endCap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.94, r, 0.07, 24), darkMat);
      endCap.position.y = dy / 2 + 0.035;
      const frontFlange = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.055, 24), steelMat);
      frontFlange.position.y = -dy / 2;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, 0.18, 16), brassMat);
      shaft.position.y = -dy / 2 - 0.1;
      g.add(endCap, frontFlange, shaft);
      break;
    }

    case 'stepper_nema': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(dx, dy, dz), darkMat);
      g.add(body);
      const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(dx * 1.02, 0.06, dz * 1.02), steelMat);
      frontPlate.position.y = dy / 2;
      const backPlate = new THREE.Mesh(new THREE.BoxGeometry(dx * 1.02, 0.06, dz * 1.02), steelMat);
      backPlate.position.y = -dy / 2;
      const boss = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.24, dx * 0.24, 0.05, 20), steelMat);
      boss.position.y = dy / 2 + 0.04;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 16), steelMat);
      shaft.position.y = dy / 2 + 0.14;
      // Brass wire connector header on side
      const plug = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.18), brassMat);
      plug.position.set(dx / 2 + 0.05, -dy * 0.3, 0);
      g.add(frontPlate, backPlate, boss, shaft, plug);
      break;
    }

    case 'shoulder_housing': {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.44, dx * 0.44, dz, 36), primaryMat);
      drum.rotation.x = Math.PI / 2;
      g.add(drum);

      // Machined bearing caps & ring bolts on both sides
      for (const side of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.34, dx * 0.34, 0.06, 28), darkMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.z = side * (dz / 2 + 0.03);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.18, dx * 0.18, 0.08, 22), steelMat);
        hub.rotation.x = Math.PI / 2;
        hub.position.z = side * (dz / 2 + 0.05);
        g.add(cap, hub);
        addFastenerRing(dx * 0.27, side * (dz / 2 + 0.06), 8, g, 'z');
      }

      // Side drive motor block jutting out to +Z
      const sideMotor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), darkMat);
      sideMotor.position.set(0, 0, dz / 2 + 0.22);
      g.add(sideMotor);
      break;
    }

    case 'machined_link': {
      // Sculpted CNC lower arm link with curved ribs, lightening pocket, and pivot bearing bosses
      const shape = makeTaperedLinkShape(dy * 0.92, dx, dx * 0.68, true);
      const extGeo = new THREE.ExtrudeGeometry(shape, {
        depth: dz,
        bevelEnabled: true,
        bevelThickness: 0.02,
        bevelSize: 0.018,
        bevelSegments: 2,
      });
      extGeo.translate(0, 0, -dz / 2);
      g.add(new THREE.Mesh(extGeo, primaryMat));

      // Center recessed structural web inside pocket
      const web = new THREE.Mesh(new THREE.BoxGeometry(dx * 0.54, dy * 0.58, dz * 0.28), darkMat);
      web.position.set(0, dy * 0.44, 0);
      g.add(web);

      // Shoulder & elbow circular bearing bosses
      const lowerBoss = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.48, dx * 0.48, dz + 0.08, 32), primaryMat);
      lowerBoss.rotation.x = Math.PI / 2;
      const lowerCap = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.28, dx * 0.28, dz + 0.14, 24), steelMat);
      lowerCap.rotation.x = Math.PI / 2;
      const upperBoss = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.36, dx * 0.36, dz + 0.08, 28), primaryMat);
      upperBoss.rotation.x = Math.PI / 2;
      upperBoss.position.y = dy * 0.92;
      const upperCap = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.2, dx * 0.2, dz + 0.14, 24), steelMat);
      upperCap.rotation.x = Math.PI / 2;
      upperCap.position.y = dy * 0.92;
      g.add(lowerBoss, lowerCap, upperBoss, upperCap);

      addFastenerRing(dx * 0.38, dz / 2 + 0.06, 8, g, 'z');
      addFastenerRing(dx * 0.38, -(dz / 2 + 0.06), 8, g, 'z');
      break;
    }

    case 'gearbox_drum': {
      const r = dx / 2;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(r, r, dz, 32), primaryMat);
      drum.rotation.x = Math.PI / 2;
      g.add(drum);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.85, r * 0.95, 0.22, 28), darkMat);
      collar.position.y = r * 0.72;
      g.add(collar);
      const rearEncoder = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.24, 24), darkMat);
      rearEncoder.position.set(0, -r * 0.55, 0);
      g.add(rearEncoder);
      for (const side of [-1, 1]) {
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.64, r * 0.64, 0.06, 24), steelMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.z = side * (dz / 2 + 0.03);
        g.add(cap);
        addFastenerRing(r * 0.78, side * (dz / 2 + 0.04), 8, g, 'z');
      }
      break;
    }

    case 'forearm_tube': {
      const r = dx / 2;
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.84, r, dy, 32), primaryMat);
      tube.position.y = dy / 2;
      g.add(tube);

      const collarBottom = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.12, r * 1.12, 0.14, 32), darkMat);
      collarBottom.position.y = 0.09;
      const collarTop = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.14, 32), darkMat);
      collarTop.position.y = dy - 0.1;
      const cautionStrip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, r * 1.92), decalMat);
      cautionStrip.position.y = dy * 0.58;
      g.add(collarBottom, collarTop, cautionStrip);

      addFastenerRing(r * 0.94, 0.16, 8, g, 'y');
      break;
    }

    case 'wrist_clevis': {
      // Forked U-bracket housing matching screenshot wrist
      const bridge = new THREE.Mesh(new THREE.CylinderGeometry(dx * 0.44, dx * 0.48, 0.18, 28), primaryMat);
      bridge.position.y = 0.09;
      g.add(bridge);
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.BoxGeometry(0.12, dy * 0.72, dz * 0.72), primaryMat);
        ear.position.set(side * (dx * 0.36), dy * 0.46, 0);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 22), steelMat);
        cap.rotation.z = Math.PI / 2;
        cap.position.set(side * (dx * 0.44), dy * 0.62, 0);
        g.add(ear, cap);
      }
      const centerBall = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, dx * 0.66, 24), darkMat);
      centerBall.rotation.z = Math.PI / 2;
      centerBall.position.y = dy * 0.62;
      g.add(centerBall);
      break;
    }

    case 'wrist_roll_cap': {
      const r = dx / 2;
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.96, dy * 0.65, 28), primaryMat);
      flange.position.y = dy * 0.32;
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 0.08, 28), steelMat);
      ring.position.y = dy * 0.68;
      const mountBar = new THREE.Mesh(new THREE.BoxGeometry(dx * 1.15, 0.12, dz * 0.65), darkMat);
      mountBar.position.y = dy * 0.84;
      g.add(flange, ring, mountBar);
      addFastenerRing(r * 0.74, dy * 0.72, 6, g, 'y');
      break;
    }

    case 'gripper_jaw': {
      // Articulated twin-link gripper finger with toothed rubber gripping pad
      const baseLink = new THREE.Mesh(new THREE.BoxGeometry(dx * 0.55, dy * 0.48, dz * 0.75), primaryMat);
      baseLink.position.set(0, dy * 0.24, 0);
      baseLink.rotation.z = -0.18;
      const tipBar = new THREE.Mesh(new THREE.BoxGeometry(dx * 0.62, dy * 0.56, dz * 0.82), primaryMat);
      tipBar.position.set(0.05, dy * 0.68, 0);
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.045, dy * 0.44, dz * 0.76), rubberMat);
      pad.position.set(0.095, dy * 0.68, 0);
      // Gripper serration ridges
      for (let i = 0; i < 6; i++) {
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.028, dz * 0.76), steelMat);
        ridge.position.set(0.118, dy * 0.49 + i * (dy * 0.072), 0);
        g.add(ridge);
      }
      // Linkage pin boss
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, dz * 0.92, 14), brassMat);
      pin.rotation.x = Math.PI / 2;
      pin.position.set(0.01, dy * 0.42, 0);
      g.add(baseLink, tipBar, pad, pin);
      break;
    }

    case 'gear_wheel': {
      g.add(new THREE.Mesh(makeGearGeometry(dx / 2, dx * 0.14, dy, 20), primaryMat));
      break;
    }

    case 'l_bracket': {
      const legA = new THREE.Mesh(new THREE.BoxGeometry(dx, 0.08, dz), primaryMat);
      legA.position.y = 0.04;
      const legB = new THREE.Mesh(new THREE.BoxGeometry(0.08, dy, dz), primaryMat);
      legB.position.set(-dx / 2 + 0.04, dy / 2, 0);
      const gusset = new THREE.Mesh(new THREE.BoxGeometry(dx * 0.45, dy * 0.45, 0.05), darkMat);
      gusset.position.set(-dx * 0.22, dy * 0.25, 0);
      gusset.rotation.z = Math.PI / 4;
      g.add(legA, legB, gusset);
      break;
    }

    case 'cylinder': {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(dx / 2, dx / 2, dy, 32), primaryMat);
      m.position.y = dy / 2;
      g.add(m);
      break;
    }

    case 'tube': {
      const m = new THREE.Mesh(makeHollowRingGeo(dx / 2, Math.min(dz / 2, dx * 0.42), dy), primaryMat);
      m.position.y = dy / 2;
      g.add(m);
      break;
    }

    case 'ai_composite': {
      if (part.aiPrimitives && part.aiPrimitives.length > 0) {
        g.add(buildAiPrimitives(part.aiPrimitives, tex));
      } else {
        g.add(new THREE.Mesh(new THREE.BoxGeometry(dx, dy, dz), primaryMat));
      }
      break;
    }

    case 'box':
    default: {
      const m = new THREE.Mesh(new THREE.BoxGeometry(dx, dy, dz), primaryMat);
      m.position.y = dy / 2;
      g.add(m);
      break;
    }
  }

  g.traverse((ch) => {
    if ((ch as THREE.Mesh).isMesh) {
      ch.castShadow = true;
      ch.receiveShadow = true;
    }
  });

  if (showEdges) {
    applyCadEdgesRecursive(g, edgeMat, 28);
  }
  return g;
}
