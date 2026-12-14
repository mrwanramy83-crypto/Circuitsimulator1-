import { CircuitProject } from '../types/circuit';
import { SavedProjectRecord, VersionSnapshot } from '../types/studio';
import { STARTER_TEMPLATES } from '../data/templates';

const PROJECTS_KEY = 'protolab_saved_projects_v1';
const SNAPSHOTS_KEY = 'protolab_version_snapshots_v1';

export function inferProjectTags(project: CircuitProject): string[] {
  const tags = new Set<string>();
  const types = project.components.map((c) => c.type);
  if (types.some((t) => t.startsWith('ARDUINO_') || t === 'ESP32' || t === 'ESP8266' || t === 'RPI_PICO')) {
    tags.add('Arduino Kit');
  }
  if (types.some((t) => t.startsWith('IC_74LS') || t.startsWith('CD40'))) {
    tags.add('Digital Logic');
  }
  if (types.some((t) => t === 'NE555' || t === 'LM556' || t === 'LM741' || t === 'POTENTIOMETER')) {
    tags.add('Analog');
  }
  if (project.protoConfig && project.protoConfig.variant !== 'breadboard') {
    tags.add('Solder / PCB');
  }
  if (tags.size === 0) tags.add('Starter');
  return Array.from(tags);
}

export function loadSavedProjects(): SavedProjectRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedProjectRecord[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  // Seed initial library from featured starter templates so dashboard feels alive immediately
  const seeded: SavedProjectRecord[] = STARTER_TEMPLATES.slice(0, 4).map((tpl, idx) => ({
    id: `proj_seed_${tpl.id}`,
    title: tpl.title,
    tags: inferProjectTags(tpl.project),
    updatedAt: Date.now() - idx * 3600_000,
    componentCount: tpl.project.components.length,
    wireCount: tpl.project.wires.length,
    project: JSON.parse(JSON.stringify(tpl.project)) as CircuitProject,
  }));
  saveProjectsList(seeded);
  return seeded;
}

export function saveProjectsList(records: SavedProjectRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
}

function sortSavedProjects(records: SavedProjectRecord[]): SavedProjectRecord[] {
  return [...records].sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return b.updatedAt - a.updatedAt;
  });
}

export function upsertSavedProject(
  records: SavedProjectRecord[],
  project: CircuitProject,
  existingId?: string | null,
  thumbnailDataUrl?: string,
  pin = true
): { records: SavedProjectRecord[]; savedId: string } {
  const id = existingId || `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const existing = records.find((r) => r.id === id);
  const now = Date.now();
  const isPinned = pin || Boolean(existing?.pinned);
  const rec: SavedProjectRecord = {
    id,
    title: project.name || 'Untitled Circuit',
    tags: inferProjectTags(project),
    updatedAt: now,
    pinned: isPinned,
    pinnedAt: isPinned ? existing?.pinnedAt ?? now : undefined,
    componentCount: project.components.length,
    wireCount: project.wires.length,
    thumbnailDataUrl: thumbnailDataUrl ?? existing?.thumbnailDataUrl,
    project: JSON.parse(JSON.stringify(project)) as CircuitProject,
  };
  const next = sortSavedProjects([rec, ...records.filter((r) => r.id !== id)]);
  saveProjectsList(next);
  return { records: next, savedId: id };
}

export function togglePinSavedProject(records: SavedProjectRecord[], id: string): SavedProjectRecord[] {
  const now = Date.now();
  const next = sortSavedProjects(
    records.map((r) =>
      r.id === id
        ? {
            ...r,
            pinned: !r.pinned,
            pinnedAt: !r.pinned ? now : undefined,
          }
        : r
    )
  );
  saveProjectsList(next);
  return next;
}

export function loadVersionSnapshots(projectId: string): VersionSnapshot[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`${SNAPSHOTS_KEY}_${projectId}`);
    return raw ? (JSON.parse(raw) as VersionSnapshot[]) : [];
  } catch {
    return [];
  }
}

export function saveVersionSnapshot(projectId: string, label: string, project: CircuitProject): VersionSnapshot[] {
  const cur = loadVersionSnapshots(projectId);
  const snap: VersionSnapshot = {
    id: `snap_${Date.now()}`,
    label: label.trim() || `Checkpoint #${cur.length + 1}`,
    timestamp: Date.now(),
    project: JSON.parse(JSON.stringify(project)) as CircuitProject,
  };
  const next = [snap, ...cur].slice(0, 20);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(`${SNAPSHOTS_KEY}_${projectId}`, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}
