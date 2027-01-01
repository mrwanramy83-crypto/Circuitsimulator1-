import * as THREE from 'three';
import { ImaginedPropSpec, ImaginedWorldSpec } from '../types/imaginedArena';

/** Strip stray quotes/whitespace from AI-generated color strings and fall back safely if invalid. */
export function sanitizeCssColor(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().replace(/^['"`]+|['"`]+$/g, '').trim().replace(/;$/, '');
  if (!cleaned) return fallback;
  if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(cleaned)) {
    return cleaned;
  }
  if (/^(rgba?|hsla?)\([^)]+\)$/i.test(cleaned) || /^[a-z]+$/i.test(cleaned)) {
    return cleaned;
  }
  const hexMatch = cleaned.match(/#([0-9a-f]{6}|[0-9a-f]{3})\b/i);
  if (hexMatch) return hexMatch[0];
  return fallback;
}

/** Deterministic pseudo-noise for terrain hills, dunes & rocky ridges. */
function waveNoise(x: number, z: number, freq: number): number {
  const s1 = Math.sin(x * freq) * Math.cos(z * freq * 0.9);
  const s2 = Math.sin(x * freq * 1.9 + 1.4) * Math.sin(z * freq * 1.7 + 0.6) * 0.45;
  const s3 = Math.cos((x + z) * freq * 0.65) * 0.35;
  return (s1 + s2 + s3) / 1.8;
}

/** Exact terrain elevation sampler so robots smoothly climb dunes, hills, craters & stay flat in center spawn! */
export function sampleTerrainHeight(spec: ImaginedWorldSpec, x: number, z: number): number {
  const flatCore = Math.min(1, Math.max(0, (Math.hypot(x, z) - 2.2) / 3.0));
  if (
    spec.terrain === 'flat_grid' ||
    spec.terrain === 'industrial_floor' ||
    spec.terrain === 'cyber_city'
  ) {
    return 0;
  }
  const freq = THREE.MathUtils.clamp(spec.terrainFrequency || 0.3, 0.12, 0.65);
  const amp = THREE.MathUtils.clamp(spec.terrainHeight || 0.8, 0, 2.2);
  let h = waveNoise(x, z, freq) * amp;

  if (spec.terrain === 'dunes') {
    h = (Math.sin(x * freq + Math.sin(z * freq * 0.5) * 1.2) * 0.65 + 0.25) * amp;
  } else if (spec.terrain === 'rocky_craters' || spec.terrain === 'lunar') {
    const rim = Math.abs(waveNoise(x, z, freq * 1.2)) * amp * 0.7;
    h = rim - 0.15 * amp;
    // Carve craters declared as props
    for (const p of spec.props) {
      if (p.kind === 'crater') {
        const dist = Math.hypot(x - p.x, z - p.z);
        const rad = Math.max(0.8, p.scaleX * 1.4);
        if (dist < rad * 1.35) {
          const u = dist / rad;
          if (u < 0.85) h -= (1 - (u / 0.85) ** 2) * 0.42 * p.scaleY;
          else h += Math.sin(((u - 0.85) / 0.5) * Math.PI) * 0.22 * p.scaleY;
        }
      }
    }
  }
  return h * flatCore;
}

function makeSkyDome(topHex: string, horizonHex: string): THREE.Mesh {
  const safeTop = sanitizeCssColor(topHex, '#0f172a');
  const safeHorizon = sanitizeCssColor(horizonHex, '#334155');
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, safeTop);
  grad.addColorStop(0.55, safeHorizon);
  grad.addColorStop(1, safeHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(
    new THREE.SphereGeometry(58, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
  );
}

function makeStarfield(): THREE.Points {
  const count = 420;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.46;
    const r = 46;
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) + 2;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: 0xffffff, size: 0.22, sizeAttenuation: true, fog: false })
  );
}

function buildPropMesh(p: ImaginedPropSpec): THREE.Group {
  const g = new THREE.Group();
  const safeColor = sanitizeCssColor(p.color, '#64748b');
  const safeAccent = sanitizeCssColor(p.accentColor, '#38bdf8');
  const baseMat = new THREE.MeshStandardMaterial({
    color: safeColor,
    roughness: 0.72,
    metalness: p.kind === 'pillar' || p.kind === 'shelf_rack' || p.kind === 'ramp' ? 0.5 : 0.15,
  });
  const accMat = new THREE.MeshStandardMaterial({
    color: safeAccent,
    emissive: safeAccent,
    emissiveIntensity: p.kind === 'building_neon' || p.kind === 'arch_gate' || p.kind === 'moving_gate' ? 1.2 : 0.15,
    roughness: 0.35,
  });

  const sx = THREE.MathUtils.clamp(p.scaleX || 1, 0.3, 4.5);
  const sy = THREE.MathUtils.clamp(p.scaleY || 1, 0.25, 8);
  const sz = THREE.MathUtils.clamp(p.scaleZ || 1, 0.3, 4.5);

  switch (p.kind) {
    case 'boulder': {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65, 1), baseMat);
      rock.scale.set(sx, sy * 0.7, sz);
      rock.position.y = 0.28 * sy;
      rock.castShadow = true;
      rock.receiveShadow = true;
      g.add(rock);
      break;
    }
    case 'crater': {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(sx * 1.15, 0.16 * sy, 8, 28),
        baseMat
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.04;
      ring.receiveShadow = true;
      g.add(ring);
      break;
    }
    case 'tree_pine': {
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.18, 0.85, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3d2e, roughness: 0.92 })
      );
      trunk.position.y = 0.42;
      trunk.castShadow = true;
      g.add(trunk);
      const foliageMat = new THREE.MeshStandardMaterial({ color: p.color || '#1f5e3b', roughness: 0.85 });
      for (let i = 0; i < 3; i++) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85 - i * 0.2, 1.25 - i * 0.15, 8), foliageMat);
        cone.position.y = 1.15 + i * 0.65;
        cone.castShadow = true;
        g.add(cone);
      }
      g.scale.set(sx * 0.75, sy * 0.85, sz * 0.75);
      break;
    }
    case 'building_neon': {
      const h = Math.max(2.2, sy * 2.4);
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4 * sx, h, 1.4 * sz), baseMat);
      tower.position.y = h / 2;
      tower.castShadow = true;
      tower.receiveShadow = true;
      g.add(tower);
      for (let y = 0.8; y < h - 0.3; y += 0.75) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(1.44 * sx, 0.1, 1.44 * sz), accMat);
        band.position.y = y;
        g.add(band);
      }
      break;
    }
    case 'ramp': {
      const shape = new THREE.Shape();
      shape.moveTo(-1.1, 0);
      shape.lineTo(1.1, 0);
      shape.lineTo(1.1, 0.75);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.5, bevelEnabled: false });
      geo.translate(0, 0, -0.75);
      const wedge = new THREE.Mesh(geo, baseMat);
      wedge.scale.set(sx, sy, sz);
      wedge.castShadow = true;
      wedge.receiveShadow = true;
      g.add(wedge);
      break;
    }
    case 'arch_gate': {
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.2 * sy, 0.35), baseMat);
      left.position.set(-1.1 * sx, 1.1 * sy, 0);
      const right = left.clone();
      right.position.x = 1.1 * sx;
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.5 * sx, 0.28, 0.38), accMat);
      top.position.set(0, 2.2 * sy, 0);
      left.castShadow = right.castShadow = top.castShadow = true;
      g.add(left, right, top);
      break;
    }
    case 'moving_gate': {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.8 * sx, 0.85 * sy, 0.3), baseMat);
      bar.position.y = 0.43 * sy;
      bar.castShadow = true;
      const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.82 * sx, 0.12, 0.32), accMat);
      beacon.position.y = 0.88 * sy;
      g.add(bar, beacon);
      break;
    }
    case 'shelf_rack': {
      const w = 1.9 * sx;
      const h = 2.1 * sy;
      for (const px of [-w / 2, w / 2]) {
        for (const pz of [-0.4, 0.4]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, h, 0.09), baseMat);
          post.position.set(px, h / 2, pz);
          post.castShadow = true;
          g.add(post);
        }
      }
      for (let i = 1; i <= 3; i++) {
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(w, 0.07, 0.9), baseMat);
        shelf.position.y = (i / 3) * (h - 0.15);
        shelf.castShadow = true;
        g.add(shelf);
        const box = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.35, 0.5),
          new THREE.MeshStandardMaterial({ color: p.accentColor || '#d97706', roughness: 0.65 })
        );
        box.position.set((i - 2) * 0.45, shelf.position.y + 0.21, 0);
        box.castShadow = true;
        g.add(box);
      }
      break;
    }
    case 'solar_panel': {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.9, 10), baseMat);
      post.position.y = 0.45;
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(1.4 * sx, 0.06, 0.95 * sz),
        new THREE.MeshStandardMaterial({ color: 0x102a56, metalness: 0.85, roughness: 0.18 })
      );
      panel.position.y = 0.92;
      panel.rotation.x = 0.38;
      panel.castShadow = true;
      g.add(post, panel);
      break;
    }
    case 'water_pool': {
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(1.4 * sx, 28),
        new THREE.MeshStandardMaterial({
          color: p.color || '#0ea5e9',
          metalness: 0.88,
          roughness: 0.08,
          transparent: true,
          opacity: 0.85,
        })
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.03;
      g.add(pool);
      break;
    }
    case 'flag_post': {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.2, 10), baseMat);
      pole.position.y = 1.1;
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.44, 0.04), accMat);
      flag.position.set(0.38, 1.9, 0);
      pole.castShadow = flag.castShadow = true;
      g.add(pole, flag);
      break;
    }
    case 'pillar': {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * sx, 0.44 * sx, 2.6 * sy, 18), baseMat);
      cyl.position.y = 1.3 * sy;
      cyl.castShadow = true;
      g.add(cyl);
      break;
    }
    case 'wall': {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6 * sx, 1.0 * sy, 0.32 * sz), baseMat);
      wall.position.y = 0.5 * sy;
      wall.castShadow = true;
      wall.receiveShadow = true;
      g.add(wall);
      break;
    }
    case 'crate':
    default: {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85 * sx, 0.85 * sy, 0.85 * sz), baseMat);
      crate.position.y = 0.425 * sy;
      crate.castShadow = true;
      crate.receiveShadow = true;
      g.add(crate);
    }
  }

  g.position.set(p.x, 0, p.z);
  g.rotation.y = THREE.MathUtils.degToRad(p.rotYDeg || 0);
  return g;
}

export interface BuiltImaginedWorld {
  group: THREE.Group;
  weatherPoints: THREE.Points | null;
  movingProps: Array<{ group: THREE.Group; baseX: number; baseZ: number; phase: number; collisionIndex: number | null }>;
  collisionBoxes: Array<{ x: number; z: number; rx: number; rz: number }>;
  dispose: () => void;
}

/** Synthesize the complete procedural Three.js world scene from an ImaginedWorldSpec. */
export function buildImaginedWorld3D(spec: ImaginedWorldSpec): BuiltImaginedWorld {
  const group = new THREE.Group();
  const movingProps: BuiltImaginedWorld['movingProps'] = [];
  const collisionBoxes: BuiltImaginedWorld['collisionBoxes'] = [];

  // 1. Atmospheric Sky Gradient + Optional Starfield
  group.add(
    makeSkyDome(
      sanitizeCssColor(spec.skyTopColor, '#0f172a'),
      sanitizeCssColor(spec.skyHorizonColor, '#334155')
    )
  );
  if (spec.starsVisible) group.add(makeStarfield());

  // 2. Displaced Vertex-Colored Terrain Mesh
  const size = 28;
  const segs = 56;
  const tGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  tGeo.rotateX(-Math.PI / 2);
  const posAttr = tGeo.attributes.position as THREE.BufferAttribute;
  const c1 = new THREE.Color(sanitizeCssColor(spec.groundColor, '#475569'));
  const c2 = new THREE.Color(sanitizeCssColor(spec.groundSecondaryColor, '#334155'));
  const colors = new Float32Array(posAttr.count * 3);
  const tmpC = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = sampleTerrainHeight(spec, x, z);
    posAttr.setY(i, y);
    const mix = THREE.MathUtils.clamp((y + 0.6) / 1.8, 0, 1);
    tmpC.copy(c1).lerp(c2, mix);
    colors[i * 3] = tmpC.r;
    colors[i * 3 + 1] = tmpC.g;
    colors[i * 3 + 2] = tmpC.b;
  }
  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tGeo.computeVertexNormals();

  const tMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: spec.terrain === 'cyber_city' ? 0.28 : spec.terrain === 'snow_alpine' ? 0.72 : 0.9,
    metalness: spec.terrain === 'cyber_city' ? 0.35 : 0.04,
  });
  const terrainMesh = new THREE.Mesh(tGeo, tMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Subtle metric grid only for industrial/cyber/flat_grid arenas
  if (spec.terrain === 'flat_grid' || spec.terrain === 'industrial_floor' || spec.terrain === 'cyber_city') {
    const grid = new THREE.GridHelper(
      24,
      24,
      spec.terrain === 'cyber_city' ? 0x06b6d4 : 0x64748b,
      spec.terrain === 'cyber_city' ? 0x1e293b : 0x334155
    );
    grid.position.y = 0.015;
    group.add(grid);
  }

  // 3. Procedural Props (Buildings, Trees, Craters, Boulders, Ramps, Arches, Shelves...)
  spec.props.slice(0, 36).forEach((p, idx) => {
    const mesh = buildPropMesh(p);
    const groundY = sampleTerrainHeight(spec, p.x, p.z);
    mesh.position.y = groundY;
    group.add(mesh);
    let collisionIndex: number | null = null;
    if (p.kind !== 'crater' && p.kind !== 'water_pool' && p.kind !== 'arch_gate' && p.kind !== 'flag_post' && p.kind !== 'ramp') {
      collisionIndex = collisionBoxes.length;
      collisionBoxes.push({
        x: p.x,
        z: p.z,
        rx: 0.65 * Math.max(0.5, p.scaleX || 1),
        rz: 0.65 * Math.max(0.5, p.scaleZ || 1),
      });
    }
    if (p.moving || p.kind === 'moving_gate') {
      movingProps.push({ group: mesh, baseX: p.x, baseZ: p.z, phase: idx * 1.1, collisionIndex });
    }
  });

  // 4. Weather Particle System (Rain / Snow / Dust / Sparks)
  let weatherPoints: THREE.Points | null = null;
  if (spec.weather && spec.weather !== 'none') {
    const count = spec.weather === 'rain' ? 650 : 380;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 24;
      arr[i * 3 + 1] = Math.random() * 11;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 24;
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const wColor =
      spec.weather === 'rain'
        ? 0x93c5fd
        : spec.weather === 'snow'
        ? 0xffffff
        : spec.weather === 'sparks'
        ? 0xfbbf24
        : 0xd9a066;
    const wMat = new THREE.PointsMaterial({
      color: wColor,
      size: spec.weather === 'snow' ? 0.14 : spec.weather === 'rain' ? 0.08 : 0.12,
      transparent: true,
      opacity: spec.weather === 'rain' ? 0.65 : 0.78,
    });
    weatherPoints = new THREE.Points(wGeo, wMat);
    weatherPoints.userData.weather = spec.weather;
    group.add(weatherPoints);
  }

  return {
    group,
    weatherPoints,
    movingProps,
    collisionBoxes,
    dispose: () => {
      group.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh || (ch as THREE.Points).isPoints) {
          const obj = ch as THREE.Mesh;
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((mt) => mt.dispose());
          else (obj.material as THREE.Material).dispose();
        }
      });
    },
  };
}
