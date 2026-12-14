import * as THREE from 'three';

/**
 * Generates a valid binary STL buffer from any Three.js Group / Object3D.
 * Scales scene units to millimeters (1 scene unit = 10mm unless scaleToMm specified)
 * so Cura / PrusaSlicer opens parts at accurate physical print dimensions.
 */
export function exportGroupToBinaryStl(root: THREE.Object3D, scaleToMm = 10): ArrayBuffer {
  root.updateMatrixWorld(true);

  const triangles: Array<{
    n: THREE.Vector3;
    a: THREE.Vector3;
    b: THREE.Vector3;
    c: THREE.Vector3;
  }> = [];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const cb = new THREE.Vector3();
  const ab = new THREE.Vector3();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !mesh.visible) return;
    if (mesh.userData?.excludeFromStl) return;

    const geom = mesh.geometry as THREE.BufferGeometry;
    const pos = geom.getAttribute('position');
    if (!pos) return;
    const idx = geom.getIndex();
    const matWorld = mesh.matrixWorld;

    const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
    for (let i = 0; i < triCount; i++) {
      const i0 = idx ? idx.getX(i * 3) : i * 3;
      const i1 = idx ? idx.getX(i * 3 + 1) : i * 3 + 1;
      const i2 = idx ? idx.getX(i * 3 + 2) : i * 3 + 2;

      vA.fromBufferAttribute(pos, i0).applyMatrix4(matWorld).multiplyScalar(scaleToMm);
      vB.fromBufferAttribute(pos, i1).applyMatrix4(matWorld).multiplyScalar(scaleToMm);
      vC.fromBufferAttribute(pos, i2).applyMatrix4(matWorld).multiplyScalar(scaleToMm);

      cb.subVectors(vC, vB);
      ab.subVectors(vA, vB);
      const normal = new THREE.Vector3().crossVectors(cb, ab);
      const len = normal.length();
      if (len > 1e-7) normal.divideScalar(len);
      else normal.set(0, 1, 0);

      triangles.push({
        n: normal,
        a: vA.clone(),
        b: vB.clone(),
        c: vC.clone(),
      });
    }
  });

  const bufferLength = 84 + triangles.length * 50;
  const buf = new ArrayBuffer(bufferLength);
  const view = new DataView(buf);

  const header = 'CircuitForge 3D MCAD Export (mm) - Cura/PrusaSlicer Ready';
  for (let i = 0; i < 80; i++) {
    view.setUint8(i, i < header.length ? header.charCodeAt(i) : 32);
  }
  view.setUint32(80, triangles.length, true);

  let offset = 84;
  for (let i = 0; i < triangles.length; i++) {
    const t = triangles[i];
    // Write Z-up for 3D printing slicer convention: X->X, Z->-Y, Y->Z
    view.setFloat32(offset, t.n.x, true);
    view.setFloat32(offset + 4, -t.n.z, true);
    view.setFloat32(offset + 8, t.n.y, true);

    view.setFloat32(offset + 12, t.a.x, true);
    view.setFloat32(offset + 16, -t.a.z, true);
    view.setFloat32(offset + 20, t.a.y, true);

    view.setFloat32(offset + 24, t.b.x, true);
    view.setFloat32(offset + 28, -t.b.z, true);
    view.setFloat32(offset + 32, t.b.y, true);

    view.setFloat32(offset + 36, t.c.x, true);
    view.setFloat32(offset + 40, -t.c.z, true);
    view.setFloat32(offset + 44, t.c.y, true);

    view.setUint16(offset + 48, 0, true);
    offset += 50;
  }

  return buf;
}

export function downloadStlFile(filename: string, root: THREE.Object3D, scaleToMm = 10): number {
  const buf = exportGroupToBinaryStl(root, scaleToMm);
  const blob = new Blob([buf], { type: 'model/stl' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.stl') ? filename : `${filename}.stl`;
  a.click();
  URL.revokeObjectURL(url);
  return Math.max(0, (buf.byteLength - 84) / 50);
}
