import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Box,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  FlaskConical,
  Navigation,
  Play,
  Radar,
  RotateCcw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import {
  ARENA_HALF_SIZE,
  CarCameraMode,
  CarObstacleLogEntry,
  CarProgramConfig,
  CarTestId,
  CarTestStatus,
  DEFAULT_CAR_PROGRAM_CONFIG,
  DriveMode,
  ESP32_CAR_BOM,
  ESP32_CAR_PINOUT,
  generateEsp32CarCode,
  ManualCommand,
  mapPhaseToFlowStep,
  ObstacleMapItem,
  PHASE_LABEL_AR,
  PHASE_LABEL_EN,
  PROGRAM_FLOW_STEPS,
  RobotTelemetry,
} from '../../types/robotCarLab';
import { StudioLang } from '../../types/studio';

export type CarLabTab = 'drive' | 'radar' | 'code' | 'tests' | 'parts';

interface ArenaCarLabPanelProps {
  lang: StudioLang;
  open: boolean;
  onClose: () => void;
  driveMode: DriveMode;
  onDriveModeChange: (mode: DriveMode) => void;
  running: boolean;
  onToggleRun: () => void;
  speedPct: number;
  onSpeedChange: (val: number) => void;
  manualCommand: ManualCommand;
  onManualCommand: (cmd: ManualCommand) => void;
  cameraMode: CarCameraMode;
  onCameraModeChange: (mode: CarCameraMode) => void;
  onResetCar: () => void;
  showObstacles: boolean;
  onToggleObstacles: () => void;
  telemetry: RobotTelemetry;
  bestAvoided: number;
  obstacles: ObstacleMapItem[];
  arenaHalfSize?: number;
  programConfig: CarProgramConfig;
  onChangeProgramConfig: (next: CarProgramConfig) => void;
  obstacleLog: CarObstacleLogEntry[];
  onClearObstacleLog: () => void;
  testStatuses: Record<CarTestId, CarTestStatus>;
  testSummary: Record<CarTestId, string>;
  onRunTest: (id: CarTestId) => void;
  onRunAllTests: () => void;
  onResetTests: () => void;
  onToggleSafetyDividerConfirm: () => void;
  checkedBomIds: string[];
  onToggleBomItem: (id: string) => void;
  isCustomWorld: boolean;
  isRobotActor: boolean;
}

const MAP_SIZE = 196;

function toMapCoord(world: number, halfSize: number): number {
  const safeHalf = Number.isFinite(halfSize) && halfSize > 0 ? halfSize : ARENA_HALF_SIZE;
  const safeWorld = Number.isFinite(world) ? world : 0;
  const clamped = Math.max(-safeHalf, Math.min(safeHalf, safeWorld));
  return ((clamped + safeHalf) / (safeHalf * 2)) * MAP_SIZE;
}

export const ArenaCarLabPanel: React.FC<ArenaCarLabPanelProps> = ({
  lang,
  open,
  onClose,
  driveMode,
  onDriveModeChange,
  running,
  onToggleRun,
  speedPct,
  onSpeedChange,
  manualCommand,
  onManualCommand,
  cameraMode,
  onCameraModeChange,
  onResetCar,
  showObstacles,
  onToggleObstacles,
  telemetry,
  bestAvoided,
  obstacles,
  arenaHalfSize = ARENA_HALF_SIZE,
  programConfig,
  onChangeProgramConfig,
  obstacleLog,
  onClearObstacleLog,
  testStatuses,
  testSummary,
  onRunTest,
  onRunAllTests,
  onResetTests,
  onToggleSafetyDividerConfirm,
  checkedBomIds,
  onToggleBomItem,
  isCustomWorld,
  isRobotActor,
}) => {
  const isAr = lang === 'ar';
  const [tab, setTab] = useState<CarLabTab>('drive');
  const [copiedCode, setCopiedCode] = useState(false);

  const generatedCode = useMemo(
    () => generateEsp32CarCode(programConfig, speedPct),
    [programConfig, speedPct]
  );

  if (!open) return null;

  const activeFlow = mapPhaseToFlowStep(
    telemetry.phase,
    telemetry.distanceCm,
    programConfig.stopDistanceCm
  );
  const phaseLabel = isAr ? PHASE_LABEL_AR[telemetry.phase] : PHASE_LABEL_EN[telemetry.phase];

  const safeHalf = Number.isFinite(arenaHalfSize) && arenaHalfSize > 0 ? arenaHalfSize : ARENA_HALF_SIZE;
  const carMx = toMapCoord(telemetry.x, safeHalf);
  const carMy = toMapCoord(telemetry.z, safeHalf);
  // In ImaginedArena, heading=0 faces +Z (downward on map), positive heading turns toward +X
  const headingDeg = Number.isFinite(telemetry.headingRad)
    ? (-telemetry.headingRad * 180) / Math.PI + 180
    : 0;
  const hitMx = telemetry.hitX !== null ? toMapCoord(telemetry.hitX, safeHalf) : carMx;
  const hitMy = telemetry.hitZ !== null ? toMapCoord(telemetry.hitZ, safeHalf) : carMy;
  const stopRadiusPx = Math.max(8, Math.min(MAP_SIZE * 0.45, ((programConfig.stopDistanceCm / 20) / (safeHalf * 2)) * MAP_SIZE));
  const sweepR = Math.max(20, stopRadiusPx * 1.35);
  const rightOffRad = ((90 - programConfig.scanRightDeg) * Math.PI) / 180;
  const leftOffRad = ((90 - programConfig.scanLeftDeg) * Math.PI) / 180;
  const rx = Math.sin(rightOffRad) * sweepR;
  const ry = -Math.cos(rightOffRad) * sweepR;
  const lx = Math.sin(leftOffRad) * sweepR;
  const ly = -Math.cos(leftOffRad) * sweepR;

  const distTone =
    telemetry.distanceCm < programConfig.stopDistanceCm
      ? 'text-rose-600 dark:text-rose-300 bg-rose-500/15 border-rose-500/40'
      : telemetry.distanceCm < programConfig.stopDistanceCm + 20
      ? 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/40'
      : 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/40';

  const holdBind = (cmd: ManualCommand) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      if (driveMode !== 'manual') onDriveModeChange('manual');
      onManualCommand(cmd);
    },
    onPointerUp: () => onManualCommand('stop'),
    onPointerLeave: () => {
      if (manualCommand === cmd) onManualCommand('stop');
    },
    onPointerCancel: () => onManualCommand('stop'),
  });

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(generatedCode);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const tabs: Array<{ id: CarLabTab; labelAr: string; labelEn: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'drive', labelAr: 'القيادة', labelEn: 'Drive', icon: Navigation },
    { id: 'radar', labelAr: 'الحواجز', labelEn: 'Radar', icon: Radar },
    { id: 'code', labelAr: 'البرمجة', labelEn: 'Code', icon: Code2 },
    { id: 'tests', labelAr: 'اختبارات', labelEn: 'Tests', icon: FlaskConical },
    { id: 'parts', labelAr: 'منافذ/قطع', labelEn: 'Pins/BOM', icon: ShieldAlert },
  ];

  const testDefs: Array<{ id: CarTestId; titleAr: string; titleEn: string; descAr: string; descEn: string }> = [
    {
      id: 'ultrasonic_sweep',
      titleAr: 'فحص السيرفو وحساس HC-SR04',
      titleEn: 'SG90 Sweep & HC-SR04 Test',
      descAr: 'يمسح اليمين والوسط واليسار ويسجّل قراءات المسافة الحية.',
      descEn: 'Sweeps right, center, and left while recording live distances.',
    },
    {
      id: 'drive_forward',
      titleAr: 'اختبار التقدّم (المحركات للأمام)',
      titleEn: 'Forward Drive Motor Test',
      descAr: 'يشغّل المحركات الأربعة للأمام للتحقق من السرعة والحركة.',
      descEn: 'Runs all 4 TT motors forward to verify displacement and speed.',
    },
    {
      id: 'drive_reverse',
      titleAr: 'اختبار الرجوع للخلف',
      titleEn: 'Reverse Drive Test',
      descAr: 'يعكس اتجاه L9110S لفحص حركة الرجوع للخلف.',
      descEn: 'Reverses L9110S PWM channels to confirm backing clearance.',
    },
    {
      id: 'obstacle_stop',
      titleAr: 'اختبار كشف وتفادي الحواجز',
      titleEn: 'Obstacle Detection & Avoidance',
      descAr: 'يتحقق من استجابة السيارة عند الاقتراب أقل من عتبة التوقف.',
      descEn: 'Verifies stop & steer response below configured distance threshold.',
    },
    {
      id: 'safety_divider',
      titleAr: 'تأكيد مقسم الجهد ECHO (5V ← 3.3V)',
      titleEn: 'ECHO 5V → 3.3V Divider Check',
      descAr: 'مقاومة 1kΩ + 2kΩ لحماية منفذ GPIO 18 في ESP32.',
      descEn: 'Verify 1kΩ + 2kΩ divider protects ESP32 GPIO 18 input.',
    },
  ];

  const passedCount = Object.values(testStatuses).filter((s) => s === 'passed').length;

  return (
    <aside
      dir={isAr ? 'rtl' : 'ltr'}
      className="shrink-0 w-full lg:w-[372px] xl:w-[400px] lg:h-full max-h-[48vh] lg:max-h-none flex flex-col studio-surface border-t lg:border-t-0 lg:border-s border-[var(--border-subtle)] shadow-2xl z-30 overflow-hidden"
    >
      {/* Header */}
      <div className="px-3 py-2 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[var(--text-primary)] truncate flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
            <span>{isAr ? 'مختبر سيارة ESP32 في الساحة' : 'ESP32 Car Arena Lab'}</span>
          </div>
          <div className="text-[10.5px] text-[var(--text-muted)] truncate tabular-nums">
            {phaseLabel} ·{' '}
            <span className="font-mono-tech font-semibold text-[var(--text-primary)]" dir="ltr">
              {telemetry.distanceCm} cm
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={isAr ? 'إغلاق لوحة السيارة' : 'Close car lab panel'}
          className="p-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="px-2 py-1.5 border-b border-[var(--border-subtle)] studio-inset flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2 py-1.5 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'studio-accent-btn font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span>{isAr ? t.labelAr : t.labelEn}</span>
              {t.id === 'tests' && passedCount > 0 && (
                <span className="text-[9.5px] font-mono-tech opacity-85" dir="ltr">
                  {passedCount}/5
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3 text-xs">
        {!isRobotActor && (
          <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 px-2.5 py-2 text-[11px] text-amber-800 dark:text-amber-200">
            {isAr
              ? 'ملاحظة: يتم استخدام الحساس والقيادة حالياً على الروبوت المجمّع.'
              : 'Note: Ultrasonic sensing and auto-avoidance are running on your custom robot.'}
          </div>
        )}

        {/* ==================== DRIVE TAB ==================== */}
        {tab === 'drive' && (
          <>
            {/* Mode + Run/Stop + Reset */}
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="inline-flex studio-inset border border-[var(--border-subtle)] rounded-xl p-0.5 gap-0.5">
                <button
                  type="button"
                  onClick={() => onDriveModeChange('auto')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    driveMode === 'auto'
                      ? 'studio-accent-btn'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isAr ? 'تلقائي' : 'Auto'}
                </button>
                <button
                  type="button"
                  onClick={() => onDriveModeChange('manual')}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    driveMode === 'manual'
                      ? 'studio-accent-btn'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isAr ? 'يدوي' : 'Manual'}
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleRun}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-all ${
                  running
                    ? 'bg-rose-600 hover:bg-rose-500 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                {running ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span>{running ? (isAr ? 'إيقاف' : 'Stop') : isAr ? 'تشغيل' : 'Run'}</span>
              </button>

              <button
                type="button"
                onClick={onResetCar}
                className="px-2.5 py-1.5 rounded-xl studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isAr ? 'إعادة' : 'Reset'}</span>
              </button>
            </div>

            {/* Obstacles Toggle (Starter Arena) */}
            {!isCustomWorld && (
              <button
                type="button"
                onClick={onToggleObstacles}
                className={`w-full px-3 py-1.5 rounded-xl border text-[11px] font-semibold flex items-center justify-between transition-colors ${
                  showObstacles
                    ? 'bg-amber-500/15 border-amber-500/45 text-amber-800 dark:text-amber-200'
                    : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Box className="w-3.5 h-3.5" />
                  <span>{isAr ? 'حواجز الصناديق الخشبية (5)' : 'Obstacle Boxes (5)'}</span>
                </span>
                <span className="font-mono-tech">{showObstacles ? 'ON' : 'OFF'}</span>
              </button>
            )}

            {/* Telemetry Cards */}
            <div className="grid grid-cols-3 gap-2">
              <div className={`rounded-xl border p-2 text-center ${distTone}`}>
                <div className="text-[10px] font-bold opacity-85">{isAr ? 'المسافة' : 'Distance'}</div>
                <div className="text-sm font-mono-tech tabular-nums font-bold" dir="ltr">
                  {telemetry.distanceCm} cm
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] studio-elevated p-2 text-center">
                <div className="text-[10px] font-bold text-[var(--text-muted)]">{isAr ? 'السرعة' : 'Speed'}</div>
                <div className="text-sm font-mono-tech tabular-nums font-bold text-[var(--text-primary)]" dir="ltr">
                  {telemetry.speedCms} cm/s
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] studio-elevated p-2 text-center">
                <div className="text-[10px] font-bold text-[var(--text-muted)]">{isAr ? 'السيرفو' : 'Servo'}</div>
                <div className="text-sm font-mono-tech tabular-nums font-bold text-[var(--accent-primary)]" dir="ltr">
                  {telemetry.servoAngleDeg}°
                </div>
              </div>
            </div>

            {/* Speed Slider */}
            <div className="studio-elevated border border-[var(--border-subtle)] rounded-xl px-3 py-2 flex items-center gap-2.5">
              <span className="text-[11px] font-semibold text-[var(--text-secondary)] whitespace-nowrap">
                {isAr ? 'السرعة' : 'Speed'}
              </span>
              <input
                type="range"
                min={35}
                max={100}
                value={speedPct}
                onChange={(e) => onSpeedChange(Number(e.target.value))}
                className="flex-1 accent-[var(--accent-primary)] cursor-pointer"
                aria-label={isAr ? 'السرعة' : 'Speed'}
              />
              <span className="text-[11px] font-mono-tech tabular-nums font-bold w-9 text-center" dir="ltr">
                {speedPct}%
              </span>
            </div>

            {/* Camera Modes */}
            <div className="grid grid-cols-5 gap-1 studio-inset border border-[var(--border-subtle)] rounded-xl p-1">
              {(
                [
                  ['iso', '3/4'],
                  ['follow', isAr ? 'تتبع' : 'Follow'],
                  ['fpv', 'FPV'],
                  ['top', isAr ? 'علوي' : 'Top'],
                  ['orbit', isAr ? 'حر' : 'Orbit'],
                ] as Array<[CarCameraMode, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onCameraModeChange(id)}
                  className={`py-1 rounded-lg text-[10.5px] font-semibold transition-colors ${
                    cameraMode === id
                      ? 'studio-accent-btn'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* D-Pad + Stats */}
            <div className="studio-elevated border border-[var(--border-subtle)] rounded-xl p-2.5 flex items-center gap-3">
              <div className="grid grid-cols-3 gap-1 shrink-0 select-none" dir="ltr">
                <div />
                <button
                  type="button"
                  {...holdBind('forward')}
                  aria-label="Forward"
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center ${
                    manualCommand === 'forward'
                      ? 'studio-accent-btn border-transparent'
                      : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <div />
                <button
                  type="button"
                  {...holdBind('left')}
                  aria-label="Left"
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center ${
                    manualCommand === 'left'
                      ? 'studio-accent-btn border-transparent'
                      : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onManualCommand('stop')}
                  aria-label="Stop"
                  className="h-9 w-9 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-600 dark:text-rose-300 flex items-center justify-center font-bold text-[9.5px]"
                >
                  {isAr ? 'قف' : 'STP'}
                </button>
                <button
                  type="button"
                  {...holdBind('right')}
                  aria-label="Right"
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center ${
                    manualCommand === 'right'
                      ? 'studio-accent-btn border-transparent'
                      : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div />
                <button
                  type="button"
                  {...holdBind('backward')}
                  aria-label="Backward"
                  className={`h-9 w-9 rounded-lg border flex items-center justify-center ${
                    manualCommand === 'backward'
                      ? 'studio-accent-btn border-transparent'
                      : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                  }`}
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <div />
              </div>

              <div className="flex-1 min-w-0 space-y-1 text-[11px]">
                <div className="font-bold text-[var(--text-primary)] truncate">
                  {phaseLabel}
                </div>
                <div className="text-[var(--text-secondary)]">
                  {isAr ? 'عوائق تم تفاديها:' : 'Obstacles avoided:'}{' '}
                  <span className="font-mono-tech font-bold text-[var(--accent-primary)]">
                    {telemetry.avoidedCount}
                  </span>{' '}
                  <span className="text-[var(--text-muted)]">
                    ({isAr ? 'الأفضل' : 'Best'}: {bestAvoided})
                  </span>
                </div>
                <div className="flex items-center gap-2 font-mono-tech text-[10.5px] text-[var(--text-secondary)]" dir="ltr">
                  <span>R: {telemetry.rightScanCm ?? '--'}cm</span>
                  <span>L: {telemetry.leftScanCm ?? '--'}cm</span>
                </div>
                {telemetry.collided && (
                  <div className="inline-flex items-center gap-1 text-rose-500 font-semibold text-[10.5px]">
                    <AlertTriangle className="w-3 h-3" />
                    <span>{isAr ? 'تلامس مع حاجز!' : 'Obstacle Contact!'}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Keyboard Hints */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[var(--text-muted)] px-1" dir="ltr">
              <span><kbd className="cf-kbd">WASD</kbd> Drive</span>
              <span><kbd className="cf-kbd">Space</kbd> Run/Stop</span>
              <span><kbd className="cf-kbd">M</kbd> Mode</span>
              <span><kbd className="cf-kbd">C</kbd> Cam</span>
              <span><kbd className="cf-kbd">R</kbd> Reset</span>
            </div>
          </>
        )}

        {/* ==================== RADAR & OBSTACLES TAB ==================== */}
        {tab === 'radar' && (
          <>
            {/* Top-down SVG Radar Minimap */}
            <div className="studio-elevated border border-[var(--border-subtle)] rounded-xl p-2.5 flex flex-col items-center gap-2">
              <div className="w-full flex items-center justify-between text-[11px] font-bold text-[var(--text-secondary)]">
                <span>{isAr ? 'خريطة رادار الحواجز الحية' : 'Live Obstacle Radar'}</span>
                <span className="font-mono-tech text-[var(--accent-primary)]" dir="ltr">
                  {(arenaHalfSize * 2 * 0.2).toFixed(1)}×{(arenaHalfSize * 2 * 0.2).toFixed(1)}m
                </span>
              </div>
              <svg
                width={MAP_SIZE}
                height={MAP_SIZE}
                viewBox={`0 0 ${MAP_SIZE} ${MAP_SIZE}`}
                className="rounded-xl border border-[var(--accent-primary)]/40 bg-[#08131A] shrink-0"
              >
                {[0.25, 0.5, 0.75].map((f) => (
                  <g key={f}>
                    <line
                      x1={MAP_SIZE * f}
                      y1={0}
                      x2={MAP_SIZE * f}
                      y2={MAP_SIZE}
                      stroke="rgba(31,210,231,0.16)"
                      strokeWidth="1"
                    />
                    <line
                      x1={0}
                      y1={MAP_SIZE * f}
                      x2={MAP_SIZE}
                      y2={MAP_SIZE * f}
                      stroke="rgba(31,210,231,0.16)"
                      strokeWidth="1"
                    />
                  </g>
                ))}

                {obstacles.map((b) => {
                  const safeW = Number.isFinite(b.w) && b.w > 0 ? b.w : 0.4;
                  const safeD = Number.isFinite(b.d) && b.d > 0 ? b.d : 0.4;
                  const bx = toMapCoord(b.x - safeW / 2, safeHalf);
                  const by = toMapCoord(b.z - safeD / 2, safeHalf);
                  const bw = Math.max(4, (safeW / (safeHalf * 2)) * MAP_SIZE);
                  const bh = Math.max(4, (safeD / (safeHalf * 2)) * MAP_SIZE);
                  return (
                    <rect
                      key={b.id}
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      rx={2}
                      fill="#1B3B44"
                      stroke="#22D3EE"
                      strokeOpacity="0.65"
                      strokeWidth="1"
                    />
                  );
                })}

                {/* Live Stop Threshold Ring & Ultrasonic Scan Sweep Cone */}
                <g transform={`translate(${carMx} ${carMy}) rotate(${headingDeg})`}>
                  <path
                    d={`M 0 0 L ${lx.toFixed(1)} ${ly.toFixed(1)} A ${sweepR.toFixed(1)} ${sweepR.toFixed(1)} 0 0 1 ${rx.toFixed(1)} ${ry.toFixed(1)} Z`}
                    fill="rgba(34,211,238,0.12)"
                    stroke="rgba(34,211,238,0.38)"
                    strokeWidth="0.9"
                    strokeDasharray="2 2"
                  />
                  <circle
                    cx={0}
                    cy={0}
                    r={stopRadiusPx}
                    fill="none"
                    stroke={telemetry.distanceCm < programConfig.stopDistanceCm ? 'rgba(248,113,113,0.65)' : 'rgba(245,158,11,0.42)'}
                    strokeWidth="1"
                    strokeDasharray="3 2"
                  />
                </g>

                {/* Ultrasonic Laser Ray */}
                <line
                  x1={carMx}
                  y1={carMy}
                  x2={hitMx}
                  y2={hitMy}
                  stroke={
                    telemetry.distanceCm < programConfig.stopDistanceCm
                      ? '#F87171'
                      : telemetry.distanceCm < programConfig.stopDistanceCm + 20
                      ? '#FBBF24'
                      : '#10B981'
                  }
                  strokeWidth="1.8"
                  strokeDasharray="3 2"
                />
                {telemetry.distanceCm < 138 && (
                  <circle cx={hitMx} cy={hitMy} r={3} fill="#EF4444" />
                )}

                {/* Car Marker */}
                <g transform={`translate(${carMx} ${carMy}) rotate(${headingDeg})`}>
                  <rect x={-5} y={-7} width={10} height={14} rx={2} fill="#E0F7FA" stroke="#08131A" strokeWidth="1" />
                  <rect x={-6.5} y={-5.5} width={1.8} height={4} rx={0.5} fill="#22D3EE" />
                  <rect x={4.7} y={-5.5} width={1.8} height={4} rx={0.5} fill="#22D3EE" />
                  <rect x={-6.5} y={1.5} width={1.8} height={4} rx={0.5} fill="#22D3EE" />
                  <rect x={4.7} y={1.5} width={1.8} height={4} rx={0.5} fill="#22D3EE" />
                  <polygon points="0,-9 -2.8,-4.5 2.8,-4.5" fill="#22C55E" />
                </g>
              </svg>
              <div className="w-full flex items-center justify-between text-[10.5px] font-mono-tech text-[var(--text-secondary)]" dir="ltr">
                <span>X:{telemetry.x.toFixed(1)} Z:{telemetry.z.toFixed(1)}</span>
                <span>{isAr ? 'حواجز' : 'Obs'}: {obstacles.length}</span>
              </div>
            </div>

            {/* Live Program Flow Step Diagram */}
            <div className="studio-elevated border border-[var(--border-subtle)] rounded-xl p-2.5 space-y-2">
              <div className="text-[11px] font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{isAr ? 'مخطط خطوة البرنامج الحالية' : 'Live Avoidance FSM Step'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PROGRAM_FLOW_STEPS.map((step, i) => {
                  const isActive = activeFlow === step.id;
                  return (
                    <div
                      key={step.id}
                      className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1.5 transition-colors ${
                        isActive
                          ? 'studio-accent-btn border-transparent'
                          : 'studio-inset text-[var(--text-secondary)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <span
                        className={`w-4 h-4 rounded text-[9.5px] flex items-center justify-center font-mono-tech shrink-0 ${
                          isActive ? 'bg-black/25 text-white' : 'studio-elevated text-[var(--text-muted)]'
                        }`}
                      >
                        {i + 1}
                      </span>
                      <span className="truncate">{isAr ? step.labelAr : step.labelEn}</span>
                    </div>
                  );
                })}
              </div>
              <div className="text-[10.5px] text-[var(--text-muted)]">
                {isAr ? 'عتبة التوقف:' : 'Stop threshold:'}{' '}
                <span className="font-mono-tech font-bold text-[var(--text-primary)]" dir="ltr">
                  {programConfig.stopDistanceCm} cm
                </span>{' '}
                · {isAr ? 'الفحص:' : 'Scan:'}{' '}
                <span className="font-mono-tech font-bold text-[var(--text-primary)]" dir="ltr">
                  {programConfig.scanRightDeg}° / {programConfig.scanLeftDeg}°
                </span>
              </div>
            </div>

            {/* Obstacle Observation Log */}
            <div className="studio-elevated border border-[var(--border-subtle)] rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--text-primary)]">
                  {isAr ? 'سجل ملاحظة الحواجز' : 'Obstacle Event Log'}
                </span>
                {obstacleLog.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearObstacleLog}
                    className="text-[10px] text-[var(--accent-primary)] hover:underline"
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
              </div>
              {obstacleLog.length === 0 ? (
                <div className="text-[10.5px] text-[var(--text-muted)] py-2 text-center">
                  {isAr
                    ? 'لم تُسجّل أحداث بعد. شغّل الوضع التلقائي لرصد الحواجز.'
                    : 'No events yet. Run Auto mode to observe obstacles.'}
                </div>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {obstacleLog.map((ev) => (
                    <div
                      key={ev.id}
                      className={`px-2 py-1 rounded-lg border text-[10.5px] flex items-center justify-between gap-2 ${
                        ev.severity === 'danger'
                          ? 'bg-rose-500/12 border-rose-500/35 text-rose-700 dark:text-rose-200'
                          : ev.severity === 'warn'
                          ? 'bg-amber-500/12 border-amber-500/35 text-amber-800 dark:text-amber-200'
                          : 'studio-inset border-[var(--border-subtle)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="truncate">{isAr ? ev.actionAr : ev.actionEn}</span>
                      <span className="font-mono-tech text-[10px] shrink-0" dir="ltr">
                        {ev.distanceCm}cm
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* ==================== CODE & PROGRAMMING TAB ==================== */}
        {tab === 'code' && (
          <>
            <div className="studio-elevated border border-[var(--border-subtle)] rounded-xl p-2.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[var(--text-primary)]">
                  {isAr ? 'متغيرات البرنامج (متزامنة مباشرة)' : 'Live Firmware Parameters'}
                </span>
                <button
                  type="button"
                  onClick={() => onChangeProgramConfig({ ...DEFAULT_CAR_PROGRAM_CONFIG })}
                  className="text-[10px] text-[var(--accent-primary)] hover:underline"
                >
                  {isAr ? 'افتراضي' : 'Defaults'}
                </button>
              </div>

              <label className="flex items-center justify-between gap-2 text-[11px] cursor-pointer">
                <span>{isAr ? 'تفعيل تفادي الحواجز التلقائي' : 'Auto Obstacle Avoidance'}</span>
                <input
                  type="checkbox"
                  checked={programConfig.autoAvoidEnabled}
                  onChange={(e) =>
                    onChangeProgramConfig({ ...programConfig, autoAvoidEnabled: e.target.checked })
                  }
                  className="accent-[var(--accent-primary)] w-4 h-4"
                />
              </label>

              <label className="block space-y-0.5 text-[11px]">
                <span className="flex justify-between text-[var(--text-secondary)]">
                  <span>{isAr ? 'عتبة التوقف عند الحاجز' : 'Stop Distance Threshold'}</span>
                  <span className="font-mono-tech font-bold text-[var(--text-primary)]" dir="ltr">
                    {programConfig.stopDistanceCm} cm
                  </span>
                </span>
                <input
                  type="range"
                  min={15}
                  max={75}
                  value={programConfig.stopDistanceCm}
                  onChange={(e) =>
                    onChangeProgramConfig({ ...programConfig, stopDistanceCm: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--accent-primary)]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5 text-[10.5px]">
                  <span className="flex justify-between text-[var(--text-secondary)]">
                    <span>{isAr ? 'فحص يمين' : 'Right Scan'}</span>
                    <span className="font-mono-tech font-bold text-[var(--text-primary)]" dir="ltr">
                      {programConfig.scanRightDeg}°
                    </span>
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={60}
                    value={programConfig.scanRightDeg}
                    onChange={(e) =>
                      onChangeProgramConfig({ ...programConfig, scanRightDeg: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="block space-y-0.5 text-[10.5px]">
                  <span className="flex justify-between text-[var(--text-secondary)]">
                    <span>{isAr ? 'فحص يسار' : 'Left Scan'}</span>
                    <span className="font-mono-tech font-bold text-[var(--text-primary)]" dir="ltr">
                      {programConfig.scanLeftDeg}°
                    </span>
                  </span>
                  <input
                    type="range"
                    min={120}
                    max={170}
                    value={programConfig.scanLeftDeg}
                    onChange={(e) =>
                      onChangeProgramConfig({ ...programConfig, scanLeftDeg: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-0.5 text-[10.5px]">
                  <span className="flex justify-between text-[var(--text-secondary)]">
                    <span>{isAr ? 'زمن الرجوع' : 'Reverse ms'}</span>
                    <span className="font-mono-tech font-bold text-[var(--text-primary)]" dir="ltr">
                      {programConfig.reverseMs}ms
                    </span>
                  </span>
                  <input
                    type="range"
                    min={200}
                    max={1200}
                    step={20}
                    value={programConfig.reverseMs}
                    onChange={(e) =>
                      onChangeProgramConfig({ ...programConfig, reverseMs: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </label>
                <label className="block space-y-0.5 text-[10.5px]">
                  <span className="flex justify-between text-[var(--text-secondary)]">
                    <span>{isAr ? 'زمن الالتفاف' : 'Turn ms'}</span>
                    <span className="font-mono-tech font-bold text-[var(--text-primary)]" dir="ltr">
                      {programConfig.turnMs}ms
                    </span>
                  </span>
                  <input
                    type="range"
                    min={250}
                    max={1200}
                    step={20}
                    value={programConfig.turnMs}
                    onChange={(e) =>
                      onChangeProgramConfig({ ...programConfig, turnMs: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent-primary)]"
                  />
                </label>
              </div>
            </div>

            {/* Live Generated ESP32 Sketch */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[#0B1117] overflow-hidden">
              <div className="px-2.5 py-1.5 bg-[#111923] border-b border-white/10 flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-mono-tech text-slate-300" dir="ltr">
                  esp32_obstacle_car.ino
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-100 text-[10px] font-medium inline-flex items-center gap-1"
                >
                  {copiedCode ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedCode ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                </button>
              </div>
              <pre
                dir="ltr"
                className="p-2.5 text-[10px] leading-relaxed font-mono-tech text-emerald-300/95 overflow-x-auto max-h-72 overflow-y-auto"
              >
                {generatedCode}
              </pre>
            </div>
          </>
        )}

        {/* ==================== TESTS TAB ==================== */}
        {tab === 'tests' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold text-[var(--text-primary)] tabular-nums">
                {isAr ? `الاختبارات (${passedCount}/5 مكتمل)` : `Diagnostics (${passedCount}/5 passed)`}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onRunAllTests}
                  className="px-2.5 py-1 rounded-lg studio-accent-btn text-[10.5px] font-semibold inline-flex items-center gap-1"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>{isAr ? 'تشغيل الكل' : 'Run All'}</span>
                </button>
                <button
                  type="button"
                  onClick={onResetTests}
                  className="px-2 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[10.5px]"
                >
                  {isAr ? 'تصفير' : 'Reset'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {testDefs.map((t) => {
                const status = testStatuses[t.id];
                const summary = testSummary[t.id];
                const badgeCls =
                  status === 'passed'
                    ? 'text-emerald-600 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/40'
                    : status === 'running'
                    ? 'text-sky-600 dark:text-sky-300 bg-sky-500/15 border-sky-500/40'
                    : status === 'warning'
                    ? 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/40'
                    : 'studio-inset border-[var(--border-subtle)] text-[var(--text-muted)]';

                return (
                  <div
                    key={t.id}
                    className="rounded-xl border border-[var(--border-subtle)] studio-elevated p-2.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11.5px] font-bold text-[var(--text-primary)]">
                          {isAr ? t.titleAr : t.titleEn}
                        </div>
                        <div className="text-[10.5px] text-[var(--text-secondary)]">
                          {isAr ? t.descAr : t.descEn}
                        </div>
                      </div>
                      <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold shrink-0 ${badgeCls}`}>
                        {status === 'passed'
                          ? isAr ? 'ناجح' : 'PASS'
                          : status === 'running'
                          ? isAr ? 'جارٍ...' : 'RUN'
                          : status === 'warning'
                          ? isAr ? 'تحقق' : 'WARN'
                          : isAr ? 'جاهز' : 'IDLE'}
                      </span>
                    </div>

                    {summary && (
                      <div className="text-[10.5px] font-mono-tech text-[var(--accent-primary)]">
                        {summary}
                      </div>
                    )}

                    {t.id === 'safety_divider' ? (
                      <button
                        type="button"
                        onClick={onToggleSafetyDividerConfirm}
                        className="px-2.5 py-1 rounded-lg studio-inset border border-[var(--border-subtle)] hover:border-emerald-500/50 text-[10.5px] font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                        <span>
                          {status === 'passed'
                            ? isAr ? 'تم تأكيد التوصيل الآمن' : 'Confirmed Safe'
                            : isAr ? 'تأكيد توصيل 1kΩ + 2kΩ' : 'Confirm 1kΩ + 2kΩ Wiring'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={status === 'running'}
                        onClick={() => onRunTest(t.id)}
                        className="px-2.5 py-1 rounded-lg studio-inset border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[10.5px] font-semibold disabled:opacity-50"
                      >
                        {status === 'running'
                          ? isAr ? 'جارٍ الاختبار...' : 'Testing...'
                          : isAr ? 'تشغيل الاختبار' : 'Run Test'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== PINOUT, SAFETY & BOM TAB ==================== */}
        {tab === 'parts' && (
          <div className="space-y-3">
            {/* Safety Warnings */}
            <div className="space-y-2">
              <div className="rounded-xl bg-rose-500/12 border border-rose-500/35 p-2.5 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-snug">
                  <div className="font-bold text-rose-600 dark:text-rose-300">
                    {isAr ? 'تنبيه سلامة بطاريات 18650 (7.4V–8.4V)' : '18650 Battery Safety (7.4V–8.4V)'}
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    {isAr
                      ? 'استخدم خلايا محمية مع منظم 5V Buck لتغذية ESP32 والسيرفو، ولا توصل 7.4V بمنفذ 3.3V مباشرة.'
                      : 'Use BMS-protected cells and a 5V buck converter for ESP32 & Servo. Never feed 7.4V into 3.3V.'}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-amber-500/12 border border-amber-500/35 p-2.5 flex items-start gap-2">
                <Cpu className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="text-[11px] leading-snug">
                  <div className="font-bold text-amber-700 dark:text-amber-300">
                    {isAr ? 'مقسم جهد إلزامي لمنفذ ECHO (5V ← 3.3V)' : 'Required ECHO Voltage Divider (5V → 3.3V)'}
                  </div>
                  <div className="text-[var(--text-secondary)]">
                    {isAr
                      ? 'وصّل ECHO عبر مقاومة 1kΩ إلى GPIO 18 ثم 2kΩ إلى GND.'
                      : 'Route ECHO through 1kΩ to GPIO 18, then 2kΩ to GND.'}
                  </div>
                </div>
              </div>
            </div>

            {/* Pinout Table */}
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[var(--text-primary)]">
                {isAr ? 'جدول توصيل المنافذ (ESP32 Pinout)' : 'ESP32 Wiring Pinout'}
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] overflow-x-auto">
                <table className="w-full text-[10.5px] text-start">
                  <thead className="studio-inset text-[var(--text-secondary)] border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-1.5 px-2 font-bold text-start">{isAr ? 'القطعة' : 'Module'}</th>
                      <th className="py-1.5 px-2 font-bold text-start">{isAr ? 'الطرف' : 'Pin'}</th>
                      <th className="py-1.5 px-2 font-bold text-start">ESP32</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {ESP32_CAR_PINOUT.map((row) => (
                      <tr key={`${row.moduleEn}-${row.pinLabel}`} className={row.warning ? 'bg-amber-500/10' : ''}>
                        <td className="py-1.5 px-2 font-medium text-[var(--text-primary)]">
                          <div>{isAr ? row.moduleAr : row.moduleEn}</div>
                          <div className="text-[9.5px] text-[var(--text-muted)]">{isAr ? row.noteAr : row.noteEn}</div>
                        </td>
                        <td className="py-1.5 px-2 font-mono-tech text-[var(--text-secondary)] whitespace-nowrap" dir="ltr">
                          {row.pinLabel}
                        </td>
                        <td className="py-1.5 px-2 font-mono-tech font-bold text-[var(--accent-primary)] whitespace-nowrap" dir="ltr">
                          {row.esp32Pin}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Interactive BOM Parts List */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-[var(--text-primary)]">
                  {isAr ? 'قائمة القطع (BOM)' : 'Car Parts List (BOM)'}
                </span>
                <span className="font-mono-tech text-[var(--text-muted)]" dir="ltr">
                  {checkedBomIds.length}/{ESP32_CAR_BOM.length}
                </span>
              </div>
              <div className="space-y-1">
                {ESP32_CAR_BOM.map((item) => {
                  const checked = checkedBomIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-2 p-2 rounded-lg border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-500/10 border-emerald-500/35'
                          : 'studio-elevated border-[var(--border-subtle)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggleBomItem(item.id)}
                        className="accent-emerald-500 mt-0.5 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-semibold flex items-center justify-between gap-1">
                          <span className={checked ? 'line-through opacity-70' : ''}>
                            {isAr ? item.nameAr : item.nameEn}
                          </span>
                          <span className="font-mono-tech text-[10px] text-[var(--accent-primary)] shrink-0" dir="ltr">
                            {item.qty}
                          </span>
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {isAr ? item.specAr : item.specEn}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
