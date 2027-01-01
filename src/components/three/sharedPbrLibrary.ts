import * as THREE from 'three';

/**
 * Unified PBR Material & Calibration Library shared across Maro Lab's 3D scenes:
 * Breadboard Studio, Robotics/MCAD Studio, Imagined Arena, ESP32 Robot Car,
 * Virtual Arduino Uno Lab, and Guided LED Circuits.
 */

export const SHARED_PBR_SPECS = {
  brushedMetal: { metalness: 0.9, roughness: 0.28 },
  anodizedAluminum: { metalness: 0.78, roughness: 0.34 },
  chromePin: { color: 0xe6edf2, metalness: 0.96, roughness: 0.14 },
  goldContact: { color: 0xeab308, metalness: 0.94, roughness: 0.2 },
  copperTrace: { color: 0xd97736, metalness: 0.9, roughness: 0.28 },
  tinSolder: { color: 0xd5dee8, metalness: 0.92, roughness: 0.22 },
  mattePolymer: { metalness: 0.04, roughness: 0.62 },
  satinEnclosure: { metalness: 0.08, roughness: 0.42 },
  rubberTire: { color: 0x16191f, metalness: 0.02, roughness: 0.88 },
  pcbMask: { metalness: 0.12, roughness: 0.36 },
  siliconeWire: { metalness: 0.05, roughness: 0.5 },
  clearAcrylic: { metalness: 0.0, roughness: 0.08, transmission: 0.82, opacity: 0.38 },
} as const;

export const SHARED_PCB_PALETTE = {
  green: 0x14532d,
  teal: 0x0e5b68,
  blue: 0x103b78,
  black: 0x171b22,
  red: 0x7f1d1d,
  white: 0xedeae2,
  phenolic: 0x8c5828,
} as const;

export const SHARED_MAT_SURFACES = {
  darkWorkbench: '#0E161B',
  lightWorkbench: '#E8F0F4',
  darkGrid: '#1B3B44',
  lightGrid: '#BFD4DC',
  esdGreen: '#26684D',
} as const;

/** Configure standard sRGB anisotropy and repeat mode for procedural canvas textures. */
export function finalizeSharedTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy = 4,
  repeatX = 1,
  repeatY = 1,
  isDataMap = false
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isDataMap ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeatY > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createBrushedMetalMat(
  color: THREE.ColorRepresentation = 0xcbd5e1,
  bumpMap?: THREE.Texture
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: SHARED_PBR_SPECS.brushedMetal.metalness,
    roughness: SHARED_PBR_SPECS.brushedMetal.roughness,
    bumpMap,
    bumpScale: bumpMap ? 0.015 : 0,
  });
}

export function createMattePolymerMat(
  color: THREE.ColorRepresentation = 0x1d232b,
  bumpMap?: THREE.Texture
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: SHARED_PBR_SPECS.mattePolymer.metalness,
    roughness: SHARED_PBR_SPECS.mattePolymer.roughness,
    bumpMap,
    bumpScale: bumpMap ? 0.01 : 0,
  });
}

export function createCopperTraceMat(bumpMap?: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: SHARED_PBR_SPECS.copperTrace.color,
    metalness: SHARED_PBR_SPECS.copperTrace.metalness,
    roughness: SHARED_PBR_SPECS.copperTrace.roughness,
    bumpMap,
    bumpScale: bumpMap ? 0.008 : 0,
  });
}

export function createPcbSubstrateMat(
  color: THREE.ColorRepresentation = SHARED_PCB_PALETTE.green,
  map?: THREE.Texture,
  bumpMap?: THREE.Texture
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : color,
    map,
    bumpMap,
    bumpScale: bumpMap ? 0.012 : 0,
    metalness: SHARED_PBR_SPECS.pcbMask.metalness,
    roughness: SHARED_PBR_SPECS.pcbMask.roughness,
  });
}

export function createSiliconeWireMat(color: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: SHARED_PBR_SPECS.siliconeWire.metalness,
    roughness: SHARED_PBR_SPECS.siliconeWire.roughness,
  });
}

export function createEmissiveLedMat(
  color: THREE.ColorRepresentation,
  intensity = 1.6
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    metalness: 0.05,
    roughness: 0.16,
  });
}

export function createClearAcrylicMat(
  tint: THREE.ColorRepresentation = 0xdbeafe,
  opacity = SHARED_PBR_SPECS.clearAcrylic.opacity
): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: SHARED_PBR_SPECS.clearAcrylic.metalness,
    roughness: SHARED_PBR_SPECS.clearAcrylic.roughness,
    transparent: true,
    opacity,
    clearcoat: 0.9,
    clearcoatRoughness: 0.08,
  });
}
