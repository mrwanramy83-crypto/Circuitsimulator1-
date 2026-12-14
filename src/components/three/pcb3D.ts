import * as THREE from 'three';
import { COMPONENT_CATALOG, getResistorColorBands, LED_COLORS } from '../../data/components';
import {
  getAllWorldPads,
  getPcbFootprintSpec,
  PCB_MASK_PALETTE,
} from '../../engine/pcb';
import {
  CircuitProject,
  PcbDesign,
  SimulationSnapshot,
} from '../../types/circuit';

export const PCB_SCALE = 0.1; // 10mm = 1.0 world unit

export interface Pcb3DBuildResult {
  group: THREE.Group;
  dispose: () => void;
}

function createSilkscreenTexture(
  pcb: PcbDesign,
  project: CircuitProject,
  silkHex: string
): THREE.CanvasTexture {
  const pxPerMm = 12;
  const w = Math.max(256, Math.round(pcb.widthMm * pxPerMm));
  const h = Math.max(256, Math.round(pcb.heightMm * pxPerMm));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = silkHex;
  ctx.fillStyle = silkHex;
  ctx.lineWidth = 2.2;

  // Board perimeter outline
  ctx.strokeRect(4, 4, w - 8, h - 8);

  const compMap = new Map(project.components.map((c) => [c.id, c]));

  for (const fp of pcb.footprints) {
    const comp = compMap.get(fp.componentId);
    if (!comp) continue;
    const spec = getPcbFootprintSpec(comp);
    const cx = fp.xMm * pxPerMm;
    const cy = fp.yMm * pxPerMm;
    const bw = spec.widthMm * pxPerMm;
    const bh = spec.heightMm * pxPerMm;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((fp.rotationDeg * Math.PI) / 180);

    // Component silkscreen courtyard
    ctx.lineWidth = 2;
    ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);

    // Pin 1 dot indicator
    if (spec.pads.length > 0) {
      const p0 = spec.pads[0];
      ctx.beginPath();
      ctx.arc(p0.dxMm * pxPerMm - 10, p0.dyMm * pxPerMm, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // RefDes label
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(fp.refDes, 0, -bh / 2 - 4);
    ctx.restore();
  }

  // Board title & corner fiducial text
  if (pcb.boardTitle) {
    ctx.font = 'bold 26px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(pcb.boardTitle, 18, h - 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function buildPcbScene3D(
  pcb: PcbDesign,
  project: CircuitProject,
  snapshot: SimulationSnapshot
): Pcb3DBuildResult {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const wW = pcb.widthMm * PCB_SCALE;
  const hW = pcb.heightMm * PCB_SCALE;
  const boardThick = 0.16; // 1.6mm standard FR-4 PCB
  const topY = boardThick / 2;
  const botY = -boardThick / 2;

  const toWorldX = (xMm: number) => (xMm - pcb.widthMm / 2) * PCB_SCALE;
  const toWorldZ = (yMm: number) => (yMm - pcb.heightMm / 2) * PCB_SCALE;

  const palette = PCB_MASK_PALETTE[pcb.solderMask];
  const padHex = pcb.finish === 'enig' ? '#EAB308' : '#D1D5DB';

  // 1. FR-4 Fiberglass Substrate + Colored Solder Mask Skins
  const fr4Mat = track(
    new THREE.MeshStandardMaterial({
      color: '#9F9762',
      roughness: 0.75,
      metalness: 0.05,
    })
  );
  const maskMat = track(
    new THREE.MeshPhysicalMaterial({
      color: palette.maskHex,
      roughness: pcb.solderMask === 'black' ? 0.65 : 0.34,
      metalness: 0.06,
      clearcoat: pcb.solderMask === 'black' ? 0.15 : 0.45,
      clearcoatRoughness: 0.25,
    })
  );

  const coreGeo = track(new THREE.BoxGeometry(wW, boardThick, hW));
  const coreMesh = new THREE.Mesh(coreGeo, [
    fr4Mat,
    fr4Mat,
    maskMat,
    maskMat,
    fr4Mat,
    fr4Mat,
  ]);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  group.add(coreMesh);

  // 2. Top Silkscreen Layer
  const silkTex = track(createSilkscreenTexture(pcb, project, palette.silkHex));
  const silkMat = track(
    new THREE.MeshBasicMaterial({
      map: silkTex,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    })
  );
  const silkGeo = track(new THREE.PlaneGeometry(wW, hW));
  const silkMesh = new THREE.Mesh(silkGeo, silkMat);
  silkMesh.rotation.x = -Math.PI / 2;
  silkMesh.position.y = topY + 0.004;
  group.add(silkMesh);

  // 3. Copper Traces (Top F.Cu and Bottom B.Cu)
  const fTraceMat = track(
    new THREE.MeshStandardMaterial({
      color: palette.traceFHex,
      roughness: 0.35,
      metalness: 0.25,
    })
  );
  const bTraceMat = track(
    new THREE.MeshStandardMaterial({
      color: palette.traceBHex,
      roughness: 0.38,
      metalness: 0.25,
    })
  );

  // Optional Copper Ground Pour zone rendering
  if (pcb.copperPours?.some((cp) => cp.enabled)) {
    pcb.copperPours
      .filter((cp) => cp.enabled)
      .forEach((cp) => {
        const pourGeo = track(new THREE.PlaneGeometry(wW - 0.3, hW - 0.3));
        const pourMat = track(
          new THREE.MeshStandardMaterial({
            color: cp.layer === 'F.Cu' ? palette.traceFHex : palette.traceBHex,
            roughness: 0.32,
            metalness: 0.38,
            transparent: true,
            opacity: 0.52,
          })
        );
        const pourMesh = new THREE.Mesh(pourGeo, pourMat);
        pourMesh.rotation.x = cp.layer === 'F.Cu' ? -Math.PI / 2 : Math.PI / 2;
        pourMesh.position.y = cp.layer === 'F.Cu' ? topY + 0.0025 : botY - 0.0025;
        group.add(pourMesh);
      });
  }

  for (const tr of pcb.traces) {
    if (tr.points.length < 2) continue;
    const isTop = tr.layer === 'F.Cu';
    const yPos = isTop ? topY + 0.006 : botY - 0.006;
    const mat = isTop ? fTraceMat : bTraceMat;
    const widthW = Math.max(0.025, tr.widthMm * PCB_SCALE);

    for (let i = 0; i < tr.points.length - 1; i++) {
      const p1 = tr.points[i];
      const p2 = tr.points[i + 1];
      const x1 = toWorldX(p1.xMm);
      const z1 = toWorldZ(p1.yMm);
      const x2 = toWorldX(p2.xMm);
      const z2 = toWorldZ(p2.yMm);
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.002) continue;

      const segGeo = track(new THREE.BoxGeometry(len + widthW * 0.65, 0.008, widthW));
      const seg = new THREE.Mesh(segGeo, mat);
      seg.position.set((x1 + x2) / 2, yPos, (z1 + z2) / 2);
      seg.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
      group.add(seg);
    }
  }

  // 4. Metallic Pads, Vias, and Mounting Holes (ENIG Gold or HASL Silver)
  const metalMat = track(
    new THREE.MeshStandardMaterial({
      color: padHex,
      metalness: 0.86,
      roughness: 0.24,
    })
  );
  const drillMat = track(
    new THREE.MeshBasicMaterial({
      color: '#070A10',
    })
  );

  const { pads } = getAllWorldPads(pcb, project);

  for (const pad of pads) {
    const wx = toWorldX(pad.xMm);
    const wz = toWorldZ(pad.yMm);
    const pw = pad.padW * PCB_SCALE;
    const ph = pad.padH * PCB_SCALE;
    const drillR = (pad.drillMm * PCB_SCALE) / 2;

    if (pad.shape === 'rect') {
      const pGeo = track(new THREE.BoxGeometry(pw, boardThick + 0.016, ph));
      const pMesh = new THREE.Mesh(pGeo, metalMat);
      pMesh.position.set(wx, 0, wz);
      group.add(pMesh);
    } else {
      const pGeo = track(new THREE.CylinderGeometry(pw / 2, pw / 2, boardThick + 0.016, 16));
      const pMesh = new THREE.Mesh(pGeo, metalMat);
      pMesh.position.set(wx, 0, wz);
      group.add(pMesh);
    }

    const dGeo = track(new THREE.CylinderGeometry(drillR, drillR, boardThick + 0.02, 12));
    const dMesh = new THREE.Mesh(dGeo, drillMat);
    dMesh.position.set(wx, 0, wz);
    group.add(dMesh);
  }

  for (const via of pcb.vias) {
    const wx = toWorldX(via.xMm);
    const wz = toWorldZ(via.yMm);
    const r = (via.outerDiamMm * PCB_SCALE) / 2;
    const dr = (via.drillMm * PCB_SCALE) / 2;
    const vGeo = track(new THREE.CylinderGeometry(r, r, boardThick + 0.016, 14));
    const vMesh = new THREE.Mesh(vGeo, metalMat);
    vMesh.position.set(wx, 0, wz);
    group.add(vMesh);

    const dGeo = track(new THREE.CylinderGeometry(dr, dr, boardThick + 0.02, 10));
    const dMesh = new THREE.Mesh(dGeo, drillMat);
    dMesh.position.set(wx, 0, wz);
    group.add(dMesh);
  }

  for (const mh of pcb.mountHoles) {
    const wx = toWorldX(mh.xMm);
    const wz = toWorldZ(mh.yMm);
    const r = ((mh.drillMm + 1.4) * PCB_SCALE) / 2;
    const dr = (mh.drillMm * PCB_SCALE) / 2;
    const ringGeo = track(new THREE.CylinderGeometry(r, r, boardThick + 0.014, 20));
    const ringMesh = new THREE.Mesh(ringGeo, metalMat);
    ringMesh.position.set(wx, 0, wz);
    group.add(ringMesh);

    const holeGeo = track(new THREE.CylinderGeometry(dr, dr, boardThick + 0.022, 18));
    const holeMesh = new THREE.Mesh(holeGeo, drillMat);
    holeMesh.position.set(wx, 0, wz);
    group.add(holeMesh);
  }

  // 5. Mounted 3D Components on top of the PCB
  const compMap = new Map(project.components.map((c) => [c.id, c]));
  const silverLeadMat = track(
    new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.85, roughness: 0.22 })
  );
  const blackEpoxyMat = track(
    new THREE.MeshStandardMaterial({ color: '#1E2430', roughness: 0.45, metalness: 0.1 })
  );

  for (const fp of pcb.footprints) {
    const comp = compMap.get(fp.componentId);
    if (!comp) continue;
    const cat = COMPONENT_CATALOG[comp.type];
    const spec = getPcbFootprintSpec(comp);

    const compGroup = new THREE.Group();
    compGroup.position.set(toWorldX(fp.xMm), topY, toWorldZ(fp.yMm));
    compGroup.rotation.y = -(fp.rotationDeg * Math.PI) / 180;

    // Pins into PCB holes
    for (const pad of spec.pads) {
      const pinGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 8));
      const pinMesh = new THREE.Mesh(pinGeo, silverLeadMat);
      pinMesh.position.set(pad.dxMm * PCB_SCALE, 0.07, pad.dyMm * PCB_SCALE);
      compGroup.add(pinMesh);
    }

    if (cat.isDipIc) {
      const bodyGeo = track(
        new THREE.BoxGeometry(spec.widthMm * PCB_SCALE * 0.65, 0.26, spec.heightMm * PCB_SCALE * 0.88)
      );
      const body = new THREE.Mesh(bodyGeo, blackEpoxyMat);
      body.position.y = 0.22;
      body.castShadow = true;
      compGroup.add(body);
    } else if (comp.type === 'RESISTOR' || comp.type === 'INDUCTOR' || comp.type.startsWith('DIODE_')) {
      const isDiode = comp.type.startsWith('DIODE_');
      const bodyMat = track(
        new THREE.MeshStandardMaterial({
          color: isDiode ? '#1E293B' : comp.type === 'INDUCTOR' ? '#0F766E' : '#D6B98C',
          roughness: 0.45,
        })
      );
      const cylGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 16));
      cylGeo.rotateZ(Math.PI / 2);
      const body = new THREE.Mesh(cylGeo, bodyMat);
      body.position.y = 0.22;
      body.castShadow = true;
      compGroup.add(body);

      if (comp.type === 'RESISTOR') {
        const bands = getResistorColorBands(comp.props.resistance ?? 330, '4-band');
        bands.slice(0, 4).forEach((hex, bi) => {
          const bMat = track(new THREE.MeshStandardMaterial({ color: hex, roughness: 0.4 }));
          const bGeo = track(new THREE.CylinderGeometry(0.114, 0.114, 0.045, 16));
          bGeo.rotateZ(Math.PI / 2);
          const bMesh = new THREE.Mesh(bGeo, bMat);
          bMesh.position.set(-0.16 + bi * 0.105, 0.22, 0);
          compGroup.add(bMesh);
        });
      }
    } else if (comp.type === 'LED') {
      const col = LED_COLORS[comp.props.ledColor ?? 'red'];
      const ledState = snapshot.leds[comp.id];
      const lit = Boolean(ledState?.lit && !ledState?.burnedOut);
      const ledMat = track(
        new THREE.MeshPhysicalMaterial({
          color: col.glow,
          emissive: lit ? col.glow : '#000000',
          emissiveIntensity: lit ? Math.max(0.8, (ledState?.brightness ?? 1) * 1.8) : 0,
          roughness: 0.2,
          transmission: 0.35,
          transparent: true,
          opacity: 0.9,
        })
      );
      const baseCyl = track(new THREE.CylinderGeometry(0.22, 0.22, 0.28, 18));
      const baseMesh = new THREE.Mesh(baseCyl, ledMat);
      baseMesh.position.y = 0.28;
      compGroup.add(baseMesh);

      const domeGeo = track(new THREE.SphereGeometry(0.22, 18, 12));
      const dome = new THREE.Mesh(domeGeo, ledMat);
      dome.position.y = 0.42;
      compGroup.add(dome);
    } else if (comp.type.startsWith('CAP_')) {
      const isElec = comp.type === 'CAP_ELECTROLYTIC';
      const capMat = track(
        new THREE.MeshStandardMaterial({
          color: isElec ? '#1D4ED8' : '#D97706',
          roughness: 0.35,
          metalness: isElec ? 0.3 : 0.05,
        })
      );
      const capGeo = track(
        isElec
          ? new THREE.CylinderGeometry(0.24, 0.24, 0.55, 18)
          : new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16)
      );
      if (!isElec) capGeo.rotateX(Math.PI / 2);
      const capMesh = new THREE.Mesh(capGeo, capMat);
      capMesh.position.y = isElec ? 0.36 : 0.24;
      capMesh.castShadow = true;
      compGroup.add(capMesh);
    } else if (comp.type.startsWith('REGULATOR_') || comp.type === 'POTENTIOMETER' || comp.type === 'PUSH_BUTTON') {
      const boxGeo = track(
        new THREE.BoxGeometry(spec.widthMm * PCB_SCALE * 0.72, 0.32, spec.heightMm * PCB_SCALE * 0.72)
      );
      const boxMesh = new THREE.Mesh(boxGeo, blackEpoxyMat);
      boxMesh.position.y = 0.22;
      boxMesh.castShadow = true;
      compGroup.add(boxMesh);

      if (comp.type === 'PUSH_BUTTON') {
        const capMat = track(new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.4 }));
        const capGeo = track(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 16));
        const cap = new THREE.Mesh(capGeo, capMat);
        cap.position.y = 0.44;
        compGroup.add(cap);
      } else if (comp.type === 'POTENTIOMETER') {
        const shaftMat = track(new THREE.MeshStandardMaterial({ color: '#38BDF8', roughness: 0.35 }));
        const shaftGeo = track(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 18));
        const shaft = new THREE.Mesh(shaftGeo, shaftMat);
        shaft.position.y = 0.52;
        compGroup.add(shaft);
      }
    } else {
      // Pin Header / Terminal / Module Header Housing
      const hdrGeo = track(
        new THREE.BoxGeometry(spec.widthMm * PCB_SCALE * 0.85, 0.22, spec.heightMm * PCB_SCALE * 0.85)
      );
      const hdrMat = track(
        new THREE.MeshStandardMaterial({
          color: comp.type === 'BATTERY_9V' || comp.type === 'DC_POWER_SUPPLY' ? '#047857' : '#1E293B',
          roughness: 0.5,
        })
      );
      const hdr = new THREE.Mesh(hdrGeo, hdrMat);
      hdr.position.y = 0.18;
      hdr.castShadow = true;
      compGroup.add(hdr);
    }

    group.add(compGroup);
  }

  return {
    group,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
