export type RobotPartCategoryId =
  | 'fasteners'
  | 'frames'
  | 'motors'
  | 'boards'
  | 'sensors'
  | 'kits';

export interface PlacedStudioPart {
  uid: string;
  libId: string;
  label: string;
  pos: [number, number, number];
  rot: [number, number, number]; // radians
  scale: [number, number, number];
  colorOverride?: string;
}

export interface SavedRobotAssembly {
  id: string;
  name: string;
  updatedAt: number;
  parts: PlacedStudioPart[];
}

const SAVED_ASSEMBLIES_KEY = 'protolab_robot_assemblies_v1';

export function loadSavedAssemblies(): SavedRobotAssembly[] {
  try {
    const raw = localStorage.getItem(SAVED_ASSEMBLIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRobotAssembly(name: string, parts: PlacedStudioPart[]): SavedRobotAssembly {
  const cleanName = name.trim() || `Robot Project ${new Date().toLocaleDateString()}`;
  const entry: SavedRobotAssembly = {
    id: `asm_${Date.now().toString(36)}`,
    name: cleanName,
    updatedAt: Date.now(),
    parts: JSON.parse(JSON.stringify(parts)),
  };
  const existing = loadSavedAssemblies().filter((a) => a.name !== cleanName);
  const next = [entry, ...existing].slice(0, 20);
  try {
    localStorage.setItem(SAVED_ASSEMBLIES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return entry;
}

export function deleteSavedAssembly(id: string): SavedRobotAssembly[] {
  const next = loadSavedAssemblies().filter((a) => a.id !== id);
  try {
    localStorage.setItem(SAVED_ASSEMBLIES_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}
