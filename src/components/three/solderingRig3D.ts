import * as THREE from 'three';
import { SolderQuality } from '../../types/circuit';

export function evaluateSolderQuality(tempC: number): SolderQuality {
  if (tempC < 260) return 'cold';
  if (tempC > 400) return 'overheated';
  return 'good';
}

let sharedAudioCtx: AudioContext | null = null;

/** Procedural Web Audio rosin flux sizzle sound when solder melts */
export function playSolderSizzle(tempC: number) {
  try {
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtor();
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    const ctx = sharedAudioCtx;
    const duration = tempC < 260 ? 0.14 : tempC > 400 ? 0.34 : 0.24;
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * duration);
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.pow(1 - i / len, 1.8);
      const crackle = Math.random() < 0.04 ? (Math.random() * 2 - 1) * 0.9 : 0;
      data[i] = ((Math.random() * 2 - 1) * 0.28 + crackle) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = THREE.MathUtils.clamp(2200 + (tempC - 200) * 14, 1800, 6200);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.value = 0.12;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // Ignore blocked audio contexts silently
  }
}

interface SmokeParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
}

export interface SolderingIronRig {
  root: THREE.Group;
  ironGroup: THREE.Group;
  tipMat: THREE.MeshStandardMaterial;
  tipLight: THREE.PointLight | null;
  heatRingMesh: THREE.Mesh;
  heatRingMat: THREE.MeshBasicMaterial;
  smokeGroup: THREE.Group;
  particles: SmokeParticle[];
  disposables: Array<{ dispose: () => void }>;
  curPos: THREE.Vector3;
  heatTimer: number;
  smokeSpawnAccum: number;
}

export function createSolderingIronRig(isSoftwareGl: boolean): SolderingIronRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  root.visible = false;

  // Tilt pivot at tip (0,0,0) so the tip precisely touches the target hole/pad
  const ironGroup = new THREE.Group();
  ironGroup.rotation.z = -0.58; // ~33 deg ergonomic angle
  ironGroup.rotation.x = 0.22;
  root.add(ironGroup);

  // 1. Conical copper/iron tip (0 .. 0.62 along +Y)
  const tipGeo = new THREE.CylinderGeometry(0.085, 0.014, 0.62, 14);
  const tipMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.85,
    roughness: 0.24,
    emissive: 0xff4500,
    emissiveIntensity: 0.2,
  });
  const tipMesh = new THREE.Mesh(tipGeo, tipMat);
  tipMesh.position.y = 0.31;
  tipMesh.castShadow = true;
  ironGroup.add(tipMesh);

  // 2. Brushed stainless heater barrel
  const barrelGeo = new THREE.CylinderGeometry(0.11, 0.085, 1.45, 16);
  const barrelMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    metalness: 0.88,
    roughness: 0.28,
    envMapIntensity: 0.9,
  });
  const barrel = new THREE.Mesh(barrelGeo, barrelMat);
  barrel.position.y = 1.32;
  barrel.castShadow = true;
  ironGroup.add(barrel);

  // 3. Fluted heat-guard collar (amber/brass)
  const collarGeo = new THREE.CylinderGeometry(0.19, 0.14, 0.28, 16);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.36,
    metalness: 0.25,
  });
  const collar = new THREE.Mesh(collarGeo, collarMat);
  collar.position.y = 2.15;
  ironGroup.add(collar);

  // 4. Ergonomic rubberized grip handle
  const handleGeo = new THREE.CylinderGeometry(0.16, 0.2, 2.25, 16);
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.72,
    metalness: 0.04,
  });
  const handle = new THREE.Mesh(handleGeo, handleMat);
  handle.position.y = 3.4;
  handle.castShadow = true;
  ironGroup.add(handle);

  // 5. Grip accent ring + tail strain-relief
  const gripBandGeo = new THREE.CylinderGeometry(0.205, 0.205, 0.22, 16);
  const gripBandMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, roughness: 0.45 });
  const gripBand = new THREE.Mesh(gripBandGeo, gripBandMat);
  gripBand.position.y = 2.55;
  ironGroup.add(gripBand);

  const tailGeo = new THREE.CylinderGeometry(0.06, 0.14, 0.45, 12);
  const tail = new THREE.Mesh(tailGeo, handleMat);
  tail.position.y = 4.7;
  ironGroup.add(tail);

  // Tip thermal glow light (GPU only)
  const tipLight = !isSoftwareGl ? new THREE.PointLight(0xff6b2b, 0.45, 2.8, 2) : null;
  if (tipLight) {
    tipLight.position.set(0, 0.18, 0);
    ironGroup.add(tipLight);
  }

  // Thermal wetting pulse ring on board around target pad
  const heatRingGeo = new THREE.RingGeometry(0.12, 0.24, 24);
  heatRingGeo.rotateX(-Math.PI / 2);
  const heatRingMat = new THREE.MeshBasicMaterial({
    color: 0xf97316,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthTest: false,
  });
  const heatRingMesh = new THREE.Mesh(heatRingGeo, heatRingMat);
  heatRingMesh.renderOrder = 22;
  root.add(heatRingMesh);

  // Pooled rosin flux smoke particles in world space
  const smokeGroup = new THREE.Group();
  const smokeGeo = new THREE.SphereGeometry(0.11, 10, 8);
  const particles: SmokeParticle[] = [];
  for (let i = 0; i < 18; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(smokeGeo, mat);
    mesh.visible = false;
    smokeGroup.add(mesh);
    particles.push({ mesh, mat, life: 0, maxLife: 1, vx: 0, vy: 0, vz: 0 });
    disposables.push(mat);
  }

  disposables.push(
    tipGeo,
    tipMat,
    barrelGeo,
    barrelMat,
    collarGeo,
    collarMat,
    handleGeo,
    handleMat,
    gripBandGeo,
    gripBandMat,
    tailGeo,
    smokeGeo,
    heatRingGeo,
    heatRingMat
  );

  return {
    root,
    ironGroup,
    tipMat,
    tipLight,
    heatRingMesh,
    heatRingMat,
    smokeGroup,
    particles,
    disposables,
    curPos: new THREE.Vector3(0, 2, 0),
    heatTimer: 0,
    smokeSpawnAccum: 0,
  };
}

export function triggerSolderMeltBurst(rig: SolderingIronRig, worldPos: THREE.Vector3) {
  rig.curPos.x = worldPos.x;
  rig.curPos.z = worldPos.z;
  rig.heatTimer = 0.42;
}

export function updateSolderingIronRig(
  rig: SolderingIronRig,
  params: {
    visible: boolean;
    targetWorld: THREE.Vector3 | null;
    tempC: number;
    isDesolder: boolean;
    solderMode?: string;
    dtSec: number;
  }
) {
  const { visible, targetWorld, tempC, isDesolder, solderMode, dtSec } = params;

  if (rig.heatTimer > 0) {
    rig.heatTimer = Math.max(0, rig.heatTimer - dtSec);
  }

  // Update active smoke puffs even right after moving away
  let anySmokeActive = false;
  for (const p of rig.particles) {
    if (p.life > 0) {
      anySmokeActive = true;
      p.life -= dtSec;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const prog = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dtSec;
      p.mesh.position.y += p.vy * dtSec;
      p.mesh.position.z += p.vz * dtSec;
      const sc = 0.55 + prog * 1.9;
      p.mesh.scale.setScalar(sc);
      p.mat.opacity = Math.sin(Math.min(1, prog) * Math.PI) * 0.34;
    }
  }
  rig.smokeGroup.visible = visible || anySmokeActive;

  if (!visible || !targetWorld) {
    rig.root.visible = false;
    return;
  }

  rig.root.visible = true;
  const hoverLift = rig.heatTimer > 0 ? 0.01 : solderMode === 'hot_air' ? 0.55 : 0.34;
  const goalY = targetWorld.y + hoverLift;

  rig.curPos.x = THREE.MathUtils.damp(rig.curPos.x, targetWorld.x, 18, dtSec);
  rig.curPos.y = THREE.MathUtils.damp(rig.curPos.y, goalY, 18, dtSec);
  rig.curPos.z = THREE.MathUtils.damp(rig.curPos.z, targetWorld.z, 18, dtSec);
  rig.ironGroup.position.copy(rig.curPos);

  // Temperature & Mode-driven tip glow
  const hotNorm = THREE.MathUtils.clamp((tempC - 200) / 250, 0, 1);
  if (isDesolder) {
    rig.tipMat.emissive.setHex(0x06b6d4);
    rig.tipMat.emissiveIntensity = 0.25 + (rig.heatTimer > 0 ? 0.7 : 0);
  } else if (solderMode === 'hot_air') {
    rig.tipMat.emissive.setHex(0xf43f5e);
    rig.tipMat.emissiveIntensity = 0.45 + hotNorm * 1.1;
  } else if (solderMode === 'flux' || solderMode === 'paste_syringe') {
    rig.tipMat.emissive.setHex(0xeab308);
    rig.tipMat.emissiveIntensity = 0.35;
  } else if (solderMode === 'tweezers' || solderMode === 'cutters') {
    rig.tipMat.emissive.setHex(0x38bdf8);
    rig.tipMat.emissiveIntensity = 0.2;
  } else {
    rig.tipMat.emissive.setHex(tempC > 395 ? 0xff3b00 : 0xf97316);
    rig.tipMat.emissiveIntensity = 0.1 + hotNorm * 0.95 + (rig.heatTimer > 0 ? 0.45 : 0);
  }
  if (rig.tipLight) {
    rig.tipLight.intensity = 0.2 + hotNorm * 0.7 + (rig.heatTimer > 0 ? 0.6 : 0);
  }

  // Board thermal pulse ring
  rig.heatRingMesh.position.set(rig.curPos.x, targetWorld.y + 0.025, rig.curPos.z);
  if (rig.heatTimer > 0) {
    const p = 1 - rig.heatTimer / 0.42;
    rig.heatRingMat.color.setHex(isDesolder ? 0x22d3ee : tempC > 400 ? 0xef4444 : 0xf97316);
    rig.heatRingMat.opacity = (1 - p) * 0.88;
    rig.heatRingMesh.scale.setScalar(1 + p * 1.15);
  } else {
    rig.heatRingMat.opacity = 0;
  }

  // Emit rosin flux smoke puffs while hovering hot or actively melting solder
  const emitRate = rig.heatTimer > 0 ? 22 : hotNorm > 0.3 ? 4.5 : 1.5;
  rig.smokeSpawnAccum += dtSec * emitRate;
  if (rig.smokeSpawnAccum >= 1) {
    rig.smokeSpawnAccum = 0;
    const slot = rig.particles.find((p) => p.life <= 0);
    if (slot) {
      slot.maxLife = rig.heatTimer > 0 ? 0.85 : 0.65;
      slot.life = slot.maxLife;
      slot.vx = (Math.random() - 0.5) * 0.26;
      slot.vy = 0.85 + Math.random() * 0.55;
      slot.vz = (Math.random() - 0.5) * 0.26;
      slot.mesh.position.set(
        rig.curPos.x + (Math.random() - 0.5) * 0.05,
        rig.curPos.y + 0.06,
        rig.curPos.z + (Math.random() - 0.5) * 0.05
      );
      slot.mesh.scale.setScalar(0.5);
      slot.mat.color.setHex(tempC > 400 ? 0x94a3b8 : 0xf1f5f9);
      slot.mat.opacity = 0.28;
      slot.mesh.visible = true;
    }
  }
}
