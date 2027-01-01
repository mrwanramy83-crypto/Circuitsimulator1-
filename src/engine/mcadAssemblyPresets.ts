import {
  McadAssemblyPart,
  McadMaterialPreset,
  McadPartKind,
  SavedAiMcadPart,
} from '../types/mcadAssembly';

export const MCAD_MATERIAL_PRESETS: Record<
  McadMaterialPreset,
  { label: string; labelAr: string; color: string; metalness: number; roughness: number }
> = {
  gunmetal: {
    label: 'Machined Gunmetal',
    labelAr: 'معدن رمادي داكن',
    color: '#4f555e',
    metalness: 0.72,
    roughness: 0.34,
  },
  machined_steel: {
    label: 'CNC Brushed Steel',
    labelAr: 'فولاذ مصقول CNC',
    color: '#9ca3af',
    metalness: 0.88,
    roughness: 0.24,
  },
  anodized_black: {
    label: 'Anodized Black Alu',
    labelAr: 'ألمنيوم أسود مؤكسد',
    color: '#252930',
    metalness: 0.76,
    roughness: 0.3,
  },
  anodized_silver: {
    label: 'Anodized Silver',
    labelAr: 'ألمنيوم فضي',
    color: '#b8bec7',
    metalness: 0.86,
    roughness: 0.22,
  },
  brass: {
    label: 'Machined Brass',
    labelAr: 'نحاس أصفر',
    color: '#c8a24a',
    metalness: 0.88,
    roughness: 0.28,
  },
  carbon_fiber: {
    label: 'Carbon Fiber',
    labelAr: 'ألياف الكربون',
    color: '#22262b',
    metalness: 0.35,
    roughness: 0.38,
  },
  petg_orange: {
    label: 'PETG Industrial Orange',
    labelAr: 'PETG برتقالي صناعي',
    color: '#d97706',
    metalness: 0.08,
    roughness: 0.42,
  },
  petg_emerald: {
    label: 'PETG Emerald',
    labelAr: 'PETG زمردي',
    color: '#0d9488',
    metalness: 0.1,
    roughness: 0.4,
  },
};



export function createNewPartEntry(kind: McadPartKind, parentId: string | null): McadAssemblyPart {
  const id = `part_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const defaults: Record<McadPartKind, { name: string; nameAr: string; dim: [number, number, number]; mass: number; mat: McadMaterialPreset }> = {
    flanged_base: { name: 'Flanged Base', nameAr: 'قاعدة مثقبة', dim: [1.4, 0.48, 1.4], mass: 3.2, mat: 'gunmetal' },
    bearing_ring: { name: 'Ball Bearing', nameAr: 'رومان بلي', dim: [0.85, 0.16, 0.85], mass: 0.9, mat: 'machined_steel' },
    turret_hub: { name: 'Turret Hub', nameAr: 'محور دوار', dim: [0.95, 0.56, 0.95], mass: 2.1, mat: 'gunmetal' },
    motor_can: { name: 'Servo Motor Can', nameAr: 'موتور سيرفو', dim: [0.4, 0.68, 0.4], mass: 0.85, mat: 'anodized_silver' },
    stepper_nema: { name: 'NEMA17 Stepper', nameAr: 'ستيبر NEMA17', dim: [0.42, 0.48, 0.42], mass: 0.55, mat: 'anodized_black' },
    shoulder_housing: { name: 'Pivot Housing', nameAr: 'مبيت مفصل', dim: [0.82, 0.68, 0.72], mass: 1.4, mat: 'gunmetal' },
    machined_link: { name: 'CNC Arm Link', nameAr: 'ذراع CNC مفرغة', dim: [0.48, 1.65, 0.36], mass: 1.8, mat: 'gunmetal' },
    gearbox_drum: { name: 'Gearbox Drum', nameAr: 'علبة تروس', dim: [0.62, 0.62, 0.58], mass: 1.2, mat: 'gunmetal' },
    forearm_tube: { name: 'Hollow Shaft', nameAr: 'عمود أنبوبي', dim: [0.38, 1.35, 0.38], mass: 0.95, mat: 'gunmetal' },
    wrist_clevis: { name: 'Wrist Clevis', nameAr: 'مفصل U-Clevis', dim: [0.48, 0.56, 0.52], mass: 0.6, mat: 'gunmetal' },
    wrist_roll_cap: { name: 'Roll Flange', nameAr: 'شفة دوران', dim: [0.42, 0.3, 0.42], mass: 0.4, mat: 'anodized_black' },
    gripper_jaw: { name: 'Gripper Jaw', nameAr: 'فك قابض', dim: [0.16, 0.65, 0.24], mass: 0.25, mat: 'machined_steel' },
    gear_wheel: { name: 'Spur Gear', nameAr: 'ترس مسنن', dim: [0.82, 0.16, 0.82], mass: 0.45, mat: 'brass' },
    l_bracket: { name: 'L-Bracket', nameAr: 'براكيت L', dim: [0.55, 0.55, 0.34], mass: 0.28, mat: 'anodized_black' },
    box: { name: 'Machined Block', nameAr: 'كتلة مصمتة', dim: [0.6, 0.45, 0.6], mass: 0.65, mat: 'gunmetal' },
    cylinder: { name: 'Solid Cylinder', nameAr: 'أسطوانة مصمتة', dim: [0.5, 0.7, 0.5], mass: 0.55, mat: 'machined_steel' },
    tube: { name: 'Hollow Tube', nameAr: 'أنبوب مجوف', dim: [0.52, 0.8, 0.34], mass: 0.35, mat: 'anodized_silver' },
    ai_composite: { name: 'AI Custom Part', nameAr: 'قطعة ذكاء اصطناعي', dim: [1, 1, 1], mass: 0.6, mat: 'gunmetal' },
  };
  const d = defaults[kind];
  const matInfo = MCAD_MATERIAL_PRESETS[d.mat];
  return {
    id,
    name: d.name,
    nameAr: d.nameAr,
    kind,
    parentId,
    explodeOffset: [0, 0.7, 0],
    massKg: d.mass,
    material: d.mat,
    color: matInfo.color,
    dimensions: [...d.dim] as [number, number, number],
    visible: true,
    joint: {
      type: kind === 'gear_wheel' || kind === 'machined_link' ? 'revolute' : 'fixed',
      axis: kind === 'gear_wheel' ? 'y' : 'z',
      anchorLocal: [0, 0.85, 0],
      min: -120,
      max: 120,
      target: 0,
      current: 0,
      velocity: 0,
      torqueLimitNm: 45,
      stiffness: 6.5,
      damping: 3.5,
    },
  };
}

const AI_MCAD_PARTS_KEY = 'protolab_ai_mcad_parts_v1';

export function loadSavedAiMcadParts(): SavedAiMcadPart[] {
  try {
    const raw = localStorage.getItem(AI_MCAD_PARTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAiMcadPart(part: SavedAiMcadPart): SavedAiMcadPart[] {
  const next = [part, ...loadSavedAiMcadParts().filter((x) => x.id !== part.id)].slice(0, 30);
  try {
    localStorage.setItem(AI_MCAD_PARTS_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

export function deleteAiMcadPart(id: string): SavedAiMcadPart[] {
  const next = loadSavedAiMcadParts().filter((x) => x.id !== id);
  try {
    localStorage.setItem(AI_MCAD_PARTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
