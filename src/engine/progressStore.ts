export interface MissionBadgeSpec {
  id: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  color: string;
  icon: 'zap' | 'cpu' | 'award' | 'flame' | 'check' | 'shield';
}

export interface LearningProgressState {
  completedMissions: string[];
  truthTablePassed: string[];
  badges: string[];
  currentStreakDays: number;
  longestStreakDays: number;
  totalMissionsCompleted: number;
  xp: number;
  lastActiveDate: string;
}

const PROGRESS_KEY = 'circuitforge_learning_progress_v1';

export const MISSION_BADGES: MissionBadgeSpec[] = [
  {
    id: 'first-mission',
    titleEn: 'First Spark',
    titleAr: 'الشرارة الأولى',
    descEn: 'Complete your first guided mission',
    descAr: 'أكمل أول مهمة تفاعلية موجهة',
    color: '#22d3ee',
    icon: 'zap',
  },
  {
    id: 'truth-master',
    titleEn: 'Truth-Table Pro',
    titleAr: 'بطل جدول الحقيقة',
    descEn: 'Pass an automated truth-table grader',
    descAr: 'اجتز اختبار جدول الحقيقة التلقائي',
    color: '#34d399',
    icon: 'check',
  },
  {
    id: 'memory-architect',
    titleEn: 'Memory Builder',
    titleAr: 'مهندس الذاكرة',
    descEn: 'Build SR Latch or D Flip-Flop',
    descAr: 'ابنِ قلاب SR Latch أو D Flip-Flop',
    color: '#a78bfa',
    icon: 'shield',
  },
  {
    id: 'alu-engineer',
    titleEn: 'ALU Architect',
    titleAr: 'مهندس الجمع الثنائي',
    descEn: 'Complete Half Adder & Full Adder',
    descAr: 'أكمل الجامع النصفي والجامع الكامل',
    color: '#fbbf24',
    icon: 'cpu',
  },
  {
    id: 'streak-3',
    titleEn: '3-Day Streak',
    titleAr: 'سلسلة 3 أيام',
    descEn: 'Learn 3 days in a row',
    descAr: 'تعلّم 3 أيام متتالية',
    color: '#fb923c',
    icon: 'flame',
  },
  {
    id: 'maro-champion',
    titleEn: 'Maro Graduate',
    titleAr: 'خريج مارو',
    descEn: 'Complete all 6 guided missions',
    descAr: 'أكمل جميع المهام التفاعلية الـ 6',
    color: '#f43f5e',
    icon: 'award',
  },
];

export const DEFAULT_LEARNING_PROGRESS: LearningProgressState = {
  completedMissions: [],
  truthTablePassed: [],
  badges: [],
  currentStreakDays: 0,
  longestStreakDays: 0,
  totalMissionsCompleted: 0,
  xp: 0,
  lastActiveDate: '',
};

export function getTodayDateStr(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDateDiffDays(olderDate: string, newerDate: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(olderDate) || !/^\d{4}-\d{2}-\d{2}$/.test(newerDate)) {
    return 999;
  }
  const a = new Date(`${olderDate}T00:00:00Z`).getTime();
  const b = new Date(`${newerDate}T00:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

function computeEarnedBadges(state: LearningProgressState): string[] {
  const earned = new Set<string>(state.badges);
  if (state.completedMissions.length >= 1) earned.add('first-mission');
  if (state.truthTablePassed.length >= 1) earned.add('truth-master');
  if (
    state.completedMissions.includes('sr-latch') ||
    state.completedMissions.includes('d-flip-flop')
  ) {
    earned.add('memory-architect');
  }
  if (
    state.completedMissions.includes('half-adder') &&
    state.completedMissions.includes('full-adder')
  ) {
    earned.add('alu-engineer');
  }
  if (state.currentStreakDays >= 3 || state.longestStreakDays >= 3) {
    earned.add('streak-3');
  }
  if (state.completedMissions.length >= 6) {
    earned.add('maro-champion');
  }
  return Array.from(earned);
}

function applyStreakBump(prev: LearningProgressState): {
  currentStreakDays: number;
  longestStreakDays: number;
  lastActiveDate: string;
} {
  const today = getTodayDateStr();
  if (!prev.lastActiveDate) {
    return { currentStreakDays: 1, longestStreakDays: Math.max(1, prev.longestStreakDays), lastActiveDate: today };
  }
  const diff = getDateDiffDays(prev.lastActiveDate, today);
  if (diff <= 0) {
    return {
      currentStreakDays: Math.max(1, prev.currentStreakDays),
      longestStreakDays: Math.max(prev.longestStreakDays, prev.currentStreakDays, 1),
      lastActiveDate: prev.lastActiveDate > today ? prev.lastActiveDate : today,
    };
  }
  if (diff === 1) {
    const next = prev.currentStreakDays + 1;
    return {
      currentStreakDays: next,
      longestStreakDays: Math.max(prev.longestStreakDays, next),
      lastActiveDate: today,
    };
  }
  return {
    currentStreakDays: 1,
    longestStreakDays: Math.max(prev.longestStreakDays, 1),
    lastActiveDate: today,
  };
}

export function loadLearningProgress(): LearningProgressState {
  if (typeof window === 'undefined') return DEFAULT_LEARNING_PROGRESS;
  try {
    const raw = window.localStorage.getItem(PROGRESS_KEY);
    if (!raw) return DEFAULT_LEARNING_PROGRESS;
    const p = JSON.parse(raw) as Partial<LearningProgressState>;
    const normalized: LearningProgressState = {
      completedMissions: Array.isArray(p.completedMissions)
        ? p.completedMissions.filter((x): x is string => typeof x === 'string')
        : [],
      truthTablePassed: Array.isArray(p.truthTablePassed)
        ? p.truthTablePassed.filter((x): x is string => typeof x === 'string')
        : [],
      badges: Array.isArray(p.badges)
        ? p.badges.filter((x): x is string => typeof x === 'string')
        : [],
      currentStreakDays: typeof p.currentStreakDays === 'number' ? Math.max(0, p.currentStreakDays) : 0,
      longestStreakDays: typeof p.longestStreakDays === 'number' ? Math.max(0, p.longestStreakDays) : 0,
      totalMissionsCompleted:
        typeof p.totalMissionsCompleted === 'number' ? Math.max(0, p.totalMissionsCompleted) : 0,
      xp: typeof p.xp === 'number' ? Math.max(0, p.xp) : 0,
      lastActiveDate: typeof p.lastActiveDate === 'string' ? p.lastActiveDate : '',
    };
    normalized.badges = computeEarnedBadges(normalized);
    return normalized;
  } catch {
    return DEFAULT_LEARNING_PROGRESS;
  }
}

export function saveLearningProgress(progress: LearningProgressState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage errors
  }
}

export function recordMissionCompleted(
  prev: LearningProgressState,
  missionId: string
): { next: LearningProgressState; newBadges: MissionBadgeSpec[] } {
  const already = prev.completedMissions.includes(missionId);
  const completedMissions = already ? prev.completedMissions : [...prev.completedMissions, missionId];
  const streak = applyStreakBump(prev);
  const next: LearningProgressState = {
    ...prev,
    ...streak,
    completedMissions,
    totalMissionsCompleted: completedMissions.length,
    xp: prev.xp + (already ? 25 : 150),
  };
  next.badges = computeEarnedBadges(next);
  const newBadges = MISSION_BADGES.filter(
    (b) => next.badges.includes(b.id) && !prev.badges.includes(b.id)
  );
  saveLearningProgress(next);
  return { next, newBadges };
}

export function recordTruthTablePassed(
  prev: LearningProgressState,
  missionId: string
): { next: LearningProgressState; newBadges: MissionBadgeSpec[] } {
  const already = prev.truthTablePassed.includes(missionId);
  const truthTablePassed = already ? prev.truthTablePassed : [...prev.truthTablePassed, missionId];
  const streak = applyStreakBump(prev);
  const next: LearningProgressState = {
    ...prev,
    ...streak,
    truthTablePassed,
    xp: prev.xp + (already ? 10 : 100),
  };
  next.badges = computeEarnedBadges(next);
  const newBadges = MISSION_BADGES.filter(
    (b) => next.badges.includes(b.id) && !prev.badges.includes(b.id)
  );
  saveLearningProgress(next);
  return { next, newBadges };
}

export function mergeLearningProgress(
  local: LearningProgressState,
  cloud: LearningProgressState
): LearningProgressState {
  const completedMissions = Array.from(
    new Set([...local.completedMissions, ...cloud.completedMissions])
  ).slice(0, 50);
  const truthTablePassed = Array.from(
    new Set([...local.truthTablePassed, ...cloud.truthTablePassed])
  ).slice(0, 50);
  const lastActiveDate =
    local.lastActiveDate >= cloud.lastActiveDate ? local.lastActiveDate : cloud.lastActiveDate;
  const currentStreakDays = Math.max(local.currentStreakDays, cloud.currentStreakDays);
  const longestStreakDays = Math.max(
    local.longestStreakDays,
    cloud.longestStreakDays,
    currentStreakDays
  );
  const merged: LearningProgressState = {
    completedMissions,
    truthTablePassed,
    badges: Array.from(new Set([...local.badges, ...cloud.badges])).slice(0, 50),
    currentStreakDays,
    longestStreakDays,
    totalMissionsCompleted: completedMissions.length,
    xp: Math.max(local.xp, cloud.xp),
    lastActiveDate,
  };
  merged.badges = computeEarnedBadges(merged);
  return merged;
}
