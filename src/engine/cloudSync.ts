import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { CircuitProject } from '../types/circuit';
import { SavedProjectRecord, StudioLang } from '../types/studio';
import {
  DEFAULT_LEARNING_PROGRESS,
  LearningProgressState,
  mergeLearningProgress,
} from './progressStore';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `proj_${Date.now()}`;
}

/** Recursively strip undefined properties because Firestore rejects undefined values. */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function buildCompactProjectMap(project: CircuitProject): Record<string, unknown> {
  return stripUndefined({
    version: project.version ?? 1,
    name: (project.name || 'Untitled Circuit').slice(0, 160),
    dualBoard: Boolean(project.dualBoard),
    boardCount: typeof project.boardCount === 'number' ? project.boardCount : project.dualBoard ? 2 : 1,
    mergedBoards: Boolean(project.mergedBoards),
    components: (project.components ?? []).slice(0, 300),
    wires: (project.wires ?? []).slice(0, 500),
    solderBridges: project.solderBridges ?? [],
    trackCuts: project.trackCuts ?? [],
    netLabels: project.netLabels ?? [],
    protoConfig: project.protoConfig,
  });
}

export async function syncUserProfileToCloud(user: User, lang: StudioLang): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    await setDoc(
      doc(db, 'users', user.uid),
      {
        uid: user.uid,
        displayName: (user.displayName || user.email?.split('@')[0] || 'Student').slice(0, 120),
        email: (user.email || '').slice(0, 160),
        photoURL: user.photoURL ? user.photoURL.slice(0, 500) : null,
        lang,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function pushProjectToCloud(user: User, rec: SavedProjectRecord): Promise<void> {
  if (!user.emailVerified) return;
  const docId = sanitizeId(rec.id);
  const path = `users/${user.uid}/projects/${docId}`;
  const ref = doc(db, 'users', user.uid, 'projects', docId);
  try {
    const existing = await getDoc(ref);
    const basePayload = {
      title: (rec.title || rec.project.name || 'Untitled Circuit').slice(0, 160),
      tags: (rec.tags ?? []).slice(0, 20),
      pinned: Boolean(rec.pinned),
      pinnedAt: typeof rec.pinnedAt === 'number' ? rec.pinnedAt : null,
      componentCount: Math.min(500, rec.project.components?.length ?? rec.componentCount ?? 0),
      wireCount: Math.min(1000, rec.project.wires?.length ?? rec.wireCount ?? 0),
      updatedAtMs: rec.updatedAt || Date.now(),
      project: buildCompactProjectMap(rec.project),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, basePayload);
    } else {
      await setDoc(ref, {
        id: docId,
        ownerId: user.uid,
        ...basePayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteProjectFromCloud(user: User, projectId: string): Promise<void> {
  if (!user.emailVerified) return;
  const docId = sanitizeId(projectId);
  const path = `users/${user.uid}/projects/${docId}`;
  try {
    await deleteDoc(doc(db, 'users', user.uid, 'projects', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function pushProgressToCloud(
  user: User,
  progress: LearningProgressState
): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}/progress/main`;
  const ref = doc(db, 'users', user.uid, 'progress', 'main');
  try {
    const lastActiveDate = /^\d{4}-\d{2}-\d{2}$/.test(progress.lastActiveDate)
      ? progress.lastActiveDate
      : '';
    await setDoc(ref, {
      ownerId: user.uid,
      completedMissions: progress.completedMissions.slice(0, 50),
      truthTablePassed: progress.truthTablePassed.slice(0, 50),
      badges: progress.badges.slice(0, 50),
      currentStreakDays: Math.min(10000, Math.max(0, Math.round(progress.currentStreakDays))),
      longestStreakDays: Math.min(10000, Math.max(0, Math.round(progress.longestStreakDays))),
      totalMissionsCompleted: Math.min(500, progress.completedMissions.length),
      xp: Math.min(1000000, Math.max(0, Math.round(progress.xp))),
      lastActiveDate,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncAllOnSignIn(
  user: User,
  lang: StudioLang,
  localProjects: SavedProjectRecord[],
  localProgress: LearningProgressState
): Promise<{
  projects: SavedProjectRecord[];
  progress: LearningProgressState;
}> {
  await syncUserProfileToCloud(user, lang);

  // 1. Fetch & merge projects
  const projectsColPath = `users/${user.uid}/projects`;
  let cloudProjects: SavedProjectRecord[] = [];
  try {
    const snap = await getDocs(collection(db, 'users', user.uid, 'projects'));
    cloudProjects = snap.docs
      .map((d) => {
        const data = d.data();
        if (!data || !data.project || typeof data.project !== 'object') return null;
        return {
          id: typeof data.id === 'string' ? data.id : d.id,
          title: typeof data.title === 'string' ? data.title : 'Untitled Circuit',
          tags: Array.isArray(data.tags) ? data.tags : [],
          updatedAt: typeof data.updatedAtMs === 'number' ? data.updatedAtMs : Date.now(),
          pinned: Boolean(data.pinned),
          pinnedAt: typeof data.pinnedAt === 'number' ? data.pinnedAt : undefined,
          componentCount:
            typeof data.componentCount === 'number'
              ? data.componentCount
              : data.project.components?.length ?? 0,
          wireCount:
            typeof data.wireCount === 'number' ? data.wireCount : data.project.wires?.length ?? 0,
          project: data.project as CircuitProject,
        } as SavedProjectRecord;
      })
      .filter((item): item is SavedProjectRecord => item !== null);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, projectsColPath);
  }

  const byId = new Map<string, SavedProjectRecord>();
  for (const cp of cloudProjects) byId.set(cp.id, cp);

  const toUpload: SavedProjectRecord[] = [];
  for (const lp of localProjects) {
    const docId = sanitizeId(lp.id);
    const existing = byId.get(docId);
    if (!existing) {
      // Only upload user-created/pinned projects or non-default records when cloud is empty
      if (lp.pinned || !lp.id.startsWith('proj_seed_') || cloudProjects.length === 0) {
        const normalized = { ...lp, id: docId };
        byId.set(docId, normalized);
        toUpload.push(normalized);
      }
    } else if (lp.updatedAt > existing.updatedAt) {
      const merged = { ...lp, id: docId };
      byId.set(docId, merged);
      toUpload.push(merged);
    }
  }

  // Push missing/newer local projects in background sequence (bounded count)
  for (const item of toUpload.slice(0, 12)) {
    await pushProjectToCloud(user, item);
  }

  const mergedProjects = Array.from(byId.values()).sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return b.updatedAt - a.updatedAt;
  });

  // 2. Fetch & merge learning progress
  const progressPath = `users/${user.uid}/progress/main`;
  let cloudProgress: LearningProgressState = DEFAULT_LEARNING_PROGRESS;
  try {
    const pSnap = await getDoc(doc(db, 'users', user.uid, 'progress', 'main'));
    if (pSnap.exists()) {
      const data = pSnap.data();
      cloudProgress = {
        completedMissions: Array.isArray(data.completedMissions) ? data.completedMissions : [],
        truthTablePassed: Array.isArray(data.truthTablePassed) ? data.truthTablePassed : [],
        badges: Array.isArray(data.badges) ? data.badges : [],
        currentStreakDays: typeof data.currentStreakDays === 'number' ? data.currentStreakDays : 0,
        longestStreakDays: typeof data.longestStreakDays === 'number' ? data.longestStreakDays : 0,
        totalMissionsCompleted:
          typeof data.totalMissionsCompleted === 'number' ? data.totalMissionsCompleted : 0,
        xp: typeof data.xp === 'number' ? data.xp : 0,
        lastActiveDate: typeof data.lastActiveDate === 'string' ? data.lastActiveDate : '',
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, progressPath);
  }

  const mergedProgress = mergeLearningProgress(localProgress, cloudProgress);
  await pushProgressToCloud(user, mergedProgress);

  return { projects: mergedProjects, progress: mergedProgress };
}
