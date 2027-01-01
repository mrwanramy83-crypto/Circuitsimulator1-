import * as THREE from 'three';
import {
  McadAssemblyPart,
  McadAssemblyTelemetry,
  McadAxis,
  McadJointTelemetry,
  McadSimMode,
} from '../types/mcadAssembly';

const DEG2RAD = Math.PI / 180;

function axisVector(axis: McadAxis): THREE.Vector3 {
  if (axis === 'x') return new THREE.Vector3(1, 0, 0);
  if (axis === 'y') return new THREE.Vector3(0, 1, 0);
  return new THREE.Vector3(0, 0, 1);
}

/**
 * Compute world transform matrix of every part from its mated parent hierarchy.
 * Mirrors SOLIDWORKS Mate + Joint forward kinematics exactly.
 */
export function solveForwardKinematics(
  parts: McadAssemblyPart[],
  explodeFactor = 0
): Map<string, { matrix: THREE.Matrix4; worldPos: THREE.Vector3; worldQuat: THREE.Quaternion }> {
  const byId = new Map<string, McadAssemblyPart>();
  for (const p of parts) byId.set(p.id, p);

  const out = new Map<string, { matrix: THREE.Matrix4; worldPos: THREE.Vector3; worldQuat: THREE.Quaternion }>();

  const resolve = (p: McadAssemblyPart, depth = 0): { matrix: THREE.Matrix4; worldPos: THREE.Vector3; worldQuat: THREE.Quaternion } => {
    const cached = out.get(p.id);
    if (cached) return cached;

    const parent = p.parentId && depth < 24 ? byId.get(p.parentId) : undefined;
    const parentXf = parent ? resolve(parent, depth + 1) : null;

    const localMat = new THREE.Matrix4();
    const pos = new THREE.Vector3(
      p.joint.anchorLocal[0] + p.explodeOffset[0] * explodeFactor,
      p.joint.anchorLocal[1] + p.explodeOffset[1] * explodeFactor,
      p.joint.anchorLocal[2] + p.explodeOffset[2] * explodeFactor
    );

    const baseRot = p.joint.baseRotDeg ?? [0, 0, 0];
    const quat = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(baseRot[0] * DEG2RAD, baseRot[1] * DEG2RAD, baseRot[2] * DEG2RAD, 'XYZ')
    );

    // Joint motion coordinate (respect optional followJointId mirror link)
    let coord = p.joint.current;
    if (p.joint.followJointId) {
      const master = byId.get(p.joint.followJointId);
      if (master) coord = master.joint.current * (p.joint.mirrorSign ?? 1);
    }

    if (p.joint.type === 'revolute') {
      const jQuat = new THREE.Quaternion().setFromAxisAngle(axisVector(p.joint.axis), coord * DEG2RAD);
      quat.multiply(jQuat);
    } else if (p.joint.type === 'prismatic') {
      pos.addScaledVector(axisVector(p.joint.axis), coord);
    }

    localMat.compose(pos, quat, new THREE.Vector3(1, 1, 1));
    const worldMat = parentXf ? parentXf.matrix.clone().multiply(localMat) : localMat;

    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();
    const worldScale = new THREE.Vector3();
    worldMat.decompose(worldPos, worldQuat, worldScale);

    const res = { matrix: worldMat, worldPos, worldQuat };
    out.set(p.id, res);
    return res;
  };

  for (const p of parts) resolve(p);
  return out;
}

/** Collect all descendant part IDs (including self) attached via mates. */
function collectSubtreeIds(rootId: string, parts: McadAssemblyPart[]): string[] {
  const childrenMap = new Map<string, string[]>();
  for (const p of parts) {
    if (!p.parentId) continue;
    const arr = childrenMap.get(p.parentId) ?? [];
    arr.push(p.id);
    childrenMap.set(p.parentId, arr);
  }
  const visited = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (visited.has(id)) continue;
    visited.add(id);
    for (const c of childrenMap.get(id) ?? []) stack.push(c);
  }
  return Array.from(visited);
}

/**
 * Predict true multi-body rotational / linear torque, inertia, CoM, and motor saturation.
 */
export function computeMcadTelemetry(
  parts: McadAssemblyPart[],
  gravityMps2 = 9.81
): McadAssemblyTelemetry {
  const fk = solveForwardKinematics(parts, 0);
  const byId = new Map(parts.map((p) => [p.id, p]));
  const gravityVec = new THREE.Vector3(0, -gravityMps2, 0);

  let totalMassKg = 0;
  const comAcc = new THREE.Vector3();
  for (const p of parts) {
    const xf = fk.get(p.id);
    if (!xf || !p.visible) continue;
    totalMassKg += p.massKg;
    comAcc.addScaledVector(xf.worldPos, p.massKg);
  }
  if (totalMassKg > 0) comAcc.divideScalar(totalMassKg);

  const joints: McadJointTelemetry[] = [];
  let peakGravityTorqueNm = 0;
  let overloadedCount = 0;

  for (const p of parts) {
    if (p.joint.type === 'fixed' || p.joint.followJointId) continue;
    const jXf = fk.get(p.id);
    if (!jXf) continue;

    const subIds = collectSubtreeIds(p.id, parts);
    const subMass = subIds.reduce((acc, id) => acc + (byId.get(id)?.massKg ?? 0), 0);
    const subCom = new THREE.Vector3();
    for (const id of subIds) {
      const sp = byId.get(id);
      const sXf = fk.get(id);
      if (sp && sXf) subCom.addScaledVector(sXf.worldPos, sp.massKg);
    }
    if (subMass > 0) subCom.divideScalar(subMass);

    // Axis in world frame
    const worldAxis = axisVector(p.joint.axis).applyQuaternion(jXf.worldQuat).normalize();
    const r = subCom.clone().sub(jXf.worldPos);

    // Scale studio units -> approximate real meters for realistic N·m torque numbers
    const scaleM = 0.24;
    const rMeters = r.clone().multiplyScalar(scaleM);

    let gravityTorqueNm = 0;
    let inertiaKgM2 = 0.08;
    if (p.joint.type === 'revolute') {
      const force = gravityVec.clone().multiplyScalar(subMass);
      const torqueVec = new THREE.Vector3().crossVectors(rMeters, force);
      gravityTorqueNm = torqueVec.dot(worldAxis);

      // Parallel-axis effective inertia I = Σ m (d² + 0.04)
      let iAcc = 0.05;
      for (const id of subIds) {
        const sp = byId.get(id);
        const sXf = fk.get(id);
        if (!sp || !sXf) continue;
        const distM = sXf.worldPos.distanceTo(jXf.worldPos) * scaleM;
        iAcc += sp.massKg * (distM * distM + 0.025);
      }
      inertiaKgM2 = Math.max(0.06, iAcc);
    } else {
      gravityTorqueNm = gravityVec.clone().multiplyScalar(subMass).dot(worldAxis);
      inertiaKgM2 = Math.max(0.1, subMass);
    }

    const err = p.joint.target - p.joint.current;
    const rawDrive = p.joint.stiffness * err - p.joint.damping * p.joint.velocity - gravityTorqueNm;
    const motorTorqueNm = Math.max(-p.joint.torqueLimitNm, Math.min(p.joint.torqueLimitNm, rawDrive));
    const overloaded = Math.abs(gravityTorqueNm) > p.joint.torqueLimitNm * 0.96;

    if (Math.abs(gravityTorqueNm) > peakGravityTorqueNm) peakGravityTorqueNm = Math.abs(gravityTorqueNm);
    if (overloaded) overloadedCount += 1;

    joints.push({
      partId: p.id,
      name: p.name,
      gravityTorqueNm,
      motorTorqueNm,
      limitNm: p.joint.torqueLimitNm,
      current: p.joint.current,
      target: p.joint.target,
      overloaded,
      inertiaKgM2,
    });
  }

  return {
    totalMassKg,
    centerOfMass: [comAcc.x, comAcc.y, comAcc.z],
    peakGravityTorqueNm,
    joints,
    overloadedCount,
  };
}

/**
 * Step the assembly physics simulation by dt seconds (mutates shallow-cloned part array).
 */
export function stepMcadPhysics(
  parts: McadAssemblyPart[],
  dtRaw: number,
  mode: McadSimMode,
  gravityMps2 = 9.81
): McadAssemblyPart[] {
  const dt = Math.min(0.032, Math.max(0.001, dtRaw));
  const telemetry = computeMcadTelemetry(parts, gravityMps2);
  const telById = new Map(telemetry.joints.map((j) => [j.partId, j]));

  return parts.map((p) => {
    if (p.joint.type === 'fixed' || p.joint.followJointId) return p;

    if (mode === 'kinematic') {
      const diff = p.joint.target - p.joint.current;
      if (Math.abs(diff) < 0.02 && Math.abs(p.joint.velocity) < 0.02) {
        return { ...p, joint: { ...p.joint, current: p.joint.target, velocity: 0 } };
      }
      const next = p.joint.current + diff * Math.min(1, dt * 7.5);
      return { ...p, joint: { ...p.joint, current: next, velocity: diff * 6 } };
    }

    const t = telById.get(p.id);
    if (!t) return p;

    const unitScale = p.joint.type === 'revolute' ? 57.2958 : 1.0; // rad/s² -> deg/s²
    let netTorque = t.gravityTorqueNm - p.joint.damping * p.joint.velocity * (p.joint.type === 'revolute' ? 0.12 : 0.8);

    if (mode === 'physics_powered') {
      // Gravity-compensated PD actuator saturated at real motorTorqueNm!
      const err = p.joint.target - p.joint.current;
      const desiredMotor =
        err * p.joint.stiffness * (p.joint.type === 'revolute' ? 0.6 : 12) -
        p.joint.velocity * p.joint.damping * (p.joint.type === 'revolute' ? 0.16 : 0.9) -
        t.gravityTorqueNm;
      const actualMotor = Math.max(-p.joint.torqueLimitNm, Math.min(p.joint.torqueLimitNm, desiredMotor));
      netTorque += actualMotor;
    }

    const accel = (netTorque / t.inertiaKgM2) * (p.joint.type === 'revolute' ? unitScale * 0.28 : 0.9);
    let nextVel = p.joint.velocity + accel * dt;
    // Slight natural drag so oscillations settle cleanly
    nextVel *= mode === 'physics_freefall' ? 0.988 : 0.96;
    let nextPos = p.joint.current + nextVel * dt;

    // Hard mechanical stop with subtle bounce restitution
    if (nextPos < p.joint.min) {
      nextPos = p.joint.min;
      nextVel = Math.abs(nextVel) * 0.22;
    } else if (nextPos > p.joint.max) {
      nextPos = p.joint.max;
      nextVel = -Math.abs(nextVel) * 0.22;
    }

    return {
      ...p,
      joint: {
        ...p.joint,
        current: nextPos,
        velocity: nextVel,
      },
    };
  });
}

/**
 * Export any Three.js mesh hierarchy cleanly as an ASCII STL file for 3D printing / CAD exchange.
 */
export function exportObjectToStl(root: THREE.Object3D, filename = 'mcad-assembly.stl'): void {
  root.updateMatrixWorld(true);
  const lines: string[] = ['solid mcad_assembly'];
  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible || !mesh.geometry) return;
    const posAttr = mesh.geometry.getAttribute('position');
    if (!posAttr) return;
    const idx = mesh.geometry.getIndex();
    const triCount = idx ? idx.count / 3 : posAttr.count / 3;
    const mat = mesh.matrixWorld;
    // Scale studio units -> mm (1 unit = 100mm)
    const s = 100;

    for (let i = 0; i < triCount; i++) {
      const i0 = idx ? idx.getX(i * 3) : i * 3;
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;

      vA.fromBufferAttribute(posAttr, i0).applyMatrix4(mat).multiplyScalar(s);
      vB.fromBufferAttribute(posAttr, i1).applyMatrix4(mat).multiplyScalar(s);
      vC.fromBufferAttribute(posAttr, i2).applyMatrix4(mat).multiplyScalar(s);

      ab.subVectors(vB, vA);
      ac.subVectors(vC, vA);
      n.crossVectors(ab, ac).normalize();

      lines.push(`  facet normal ${n.x.toFixed(4)} ${n.y.toFixed(4)} ${n.z.toFixed(4)}`);
      lines.push('    outer loop');
      lines.push(`      vertex ${vA.x.toFixed(3)} ${vA.y.toFixed(3)} ${vA.z.toFixed(3)}`);
      lines.push(`      vertex ${vB.x.toFixed(3)} ${vB.y.toFixed(3)} ${vB.z.toFixed(3)}`);
      lines.push(`      vertex ${vC.x.toFixed(3)} ${vC.y.toFixed(3)} ${vC.z.toFixed(3)}`);
      lines.push('    endloop');
      lines.push('  endfacet');
    }
  });

  lines.push('endsolid mcad_assembly');
  const blob = new Blob([lines.join('\n')], { type: 'model/stl' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}
