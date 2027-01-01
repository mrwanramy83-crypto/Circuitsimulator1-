import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cable,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Cpu,
  Eye,
  Layers,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import {
  BOARD_CATALOG,
  BoardId,
  LabCameraView,
  MissionJsonEntry,
  UNO_ASSEMBLY_STEPS,
  VirtualLabMode,
} from '../../types/virtualLab';

export interface VirtualLabFeedback {
  tone: 'ok' | 'bad' | 'info';
  text: string;
}

interface VirtualLabDockProps {
  mode: VirtualLabMode;
  onModeChange: (mode: VirtualLabMode) => void;
  missions: MissionJsonEntry[];
  activeMission: MissionJsonEntry;
  completedMissions: string[];
  activeBoard: BoardId;
  onBoardNotice: (boardName: string) => void;
  cameraView: LabCameraView;
  onCameraViewChange: (view: LabCameraView) => void;
  running: boolean;
  onToggleRun: () => void;
  connectedWireCount: number;
  requiredWireCount: number;
  onAutoWire: () => void;
  onClearWires: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  knobValue: number;
  onKnobChange: (val: number) => void;
  servoAngleDeg: number;
  feedback: VirtualLabFeedback | null;
  nextWireHint: string | null;
  findMode: boolean;
  onToggleFindMode: () => void;
  findPrompt: string | null;
  findHint: string | null;
  findScore: number;
  findTotal: number;
  findBestScore: number;
  assemblyStep: number;
  exploded: boolean;
  autoAssembling: boolean;
  onPrevAssembly: () => void;
  onNextAssembly: () => void;
  onToggleAutoAssemble: () => void;
  onToggleExplode: () => void;
  onResetAssembly: () => void;
}

export const VirtualLabDock: React.FC<VirtualLabDockProps> = ({
  mode,
  onModeChange,
  missions,
  activeMission,
  completedMissions,
  activeBoard,
  onBoardNotice,
  cameraView,
  onCameraViewChange,
  running,
  onToggleRun,
  connectedWireCount,
  requiredWireCount,
  onAutoWire,
  onClearWires,
  soundEnabled,
  onToggleSound,
  isFullscreen,
  onToggleFullscreen,
  knobValue,
  onKnobChange,
  servoAngleDeg,
  feedback,
  nextWireHint,
  findMode,
  onToggleFindMode,
  findPrompt,
  findHint,
  findScore,
  findTotal,
  findBestScore,
  assemblyStep,
  exploded,
  autoAssembling,
  onPrevAssembly,
  onNextAssembly,
  onToggleAutoAssemble,
  onToggleExplode,
  onResetAssembly,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const voltage = ((knobValue / 1023) * 5).toFixed(2);
  const allConnected = connectedWireCount >= requiredWireCount && requiredWireCount > 0;
  const activeStepSpec = assemblyStep > 0 ? UNO_ASSEMBLY_STEPS[assemblyStep - 1] : null;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeMission.arduinoCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const viewOptions: Array<{ id: LabCameraView; label: string }> = [
    { id: 'iso', label: '3/4' },
    { id: 'top', label: 'علوي' },
    { id: 'bottom', label: 'سفلي' },
    { id: 'front', label: 'أمامي' },
  ];

  const feedbackClass =
    feedback?.tone === 'ok'
      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
      : feedback?.tone === 'bad'
      ? 'bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300'
      : 'bg-[var(--accent-primary)]/14 border-[var(--maro-copper-line)] text-[var(--text-primary)]';

  return (
    <div
      dir="rtl"
      className="shrink-0 w-full lg:w-[410px] xl:w-[460px] lg:h-full lg:flex lg:flex-col studio-surface border-t lg:border-t-0 lg:border-s border-[var(--maro-hairline)] shadow-2xl z-20"
    >
      {/* Top tab & collapse header */}
      <div className="max-w-6xl lg:max-w-none w-full mx-auto px-3 sm:px-4 pt-2.5 pb-2 flex items-center justify-between gap-2 lg:border-b lg:border-[var(--maro-hairline)]">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              onModeChange('mission');
            }}
            className={`min-h-[40px] px-4 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap border transition-all active:scale-[0.98] ${
              mode === 'mission'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                : 'studio-elevated text-[var(--text-secondary)] border-[var(--maro-hairline)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Wrench className="w-4 h-4" />
            <span>المهمة</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              onModeChange('explore');
            }}
            className={`min-h-[40px] px-4 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap border transition-all active:scale-[0.98] ${
              mode === 'explore'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                : 'studio-elevated text-[var(--text-secondary)] border-[var(--maro-hairline)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>مستكشف اللوحة</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              onModeChange('code');
            }}
            className={`min-h-[40px] px-4 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap border transition-all active:scale-[0.98] ${
              mode === 'code'
                ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                : 'studio-elevated text-[var(--text-secondary)] border-[var(--maro-hairline)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Code2 className="w-4 h-4" />
            <span>الكود</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-label={collapsed ? 'فتح اللوحة' : 'طي اللوحة'}
          className="lg:hidden min-h-[40px] min-w-[40px] rounded-2xl studio-elevated border border-[var(--maro-hairline)] text-[var(--text-primary)] inline-flex items-center justify-center shrink-0"
        >
          {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="max-w-6xl lg:max-w-none w-full mx-auto px-3 sm:px-4 py-3 max-h-[44vh] sm:max-h-[40vh] lg:max-h-none lg:flex-1 overflow-y-auto space-y-3">
          {/* Live Feedback Banner */}
          {feedback && (
            <div className={`px-3.5 py-2.5 rounded-2xl border text-xs sm:text-sm font-semibold ${feedbackClass}`}>
              {feedback.text}
            </div>
          )}

          {/* ================= MISSION TAB ================= */}
          {mode === 'mission' && (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleRun}
                  className={`min-h-[42px] px-4 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all shadow-sm active:scale-[0.98] ${
                    running
                      ? 'bg-rose-600 text-white hover:bg-rose-500'
                      : 'bg-[var(--accent-primary)] text-[var(--accent-fg)] hover:brightness-110'
                  }`}
                >
                  {running ? <Square className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                  <span>{running ? 'إيقاف' : 'تشغيل'}</span>
                </button>

                <button
                  type="button"
                  onClick={onAutoWire}
                  className="min-h-[42px] px-4 rounded-2xl studio-elevated border border-[var(--maro-copper-line)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/14 text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all active:scale-[0.98]"
                >
                  <Cable className="w-4 h-4" />
                  <span>وصّل لي</span>
                </button>

                <button
                  type="button"
                  onClick={onClearWires}
                  className="min-h-[42px] px-3.5 rounded-2xl studio-elevated border border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>أزل الأسلاك</span>
                </button>

                <button
                  type="button"
                  onClick={() => onCameraViewChange(cameraView === 'top' ? 'iso' : 'top')}
                  className={`min-h-[42px] px-3.5 rounded-2xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 ${
                    cameraView === 'top'
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                      : 'studio-elevated text-[var(--text-secondary)] border-[var(--maro-hairline)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Eye className="w-4 h-4" />
                  <span>منظر علوي</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSound}
                  className="min-h-[42px] px-3.5 rounded-2xl studio-elevated border border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4 text-[var(--accent-primary)]" /> : <VolumeX className="w-4 h-4 text-[var(--text-muted)]" />}
                  <span>صوت</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleFullscreen}
                  className="min-h-[42px] px-3.5 rounded-2xl studio-elevated border border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  <span>ملء الشاشة</span>
                </button>
              </div>

              {/* Slider + Live Telemetry Card */}
              <div className="grid grid-cols-1 gap-3">
                <div className="studio-elevated border border-[var(--maro-hairline)] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <span className="font-bold text-[var(--text-primary)]">المقبض (المقاومة المتغيرة A0)</span>
                    <span className="font-mono tabular-nums font-bold text-[var(--accent-primary)] bg-[var(--accent-primary)]/14 border border-[var(--maro-copper-line)] px-2.5 py-0.5 rounded-lg text-[11px] sm:text-xs" dir="ltr">
                      ADC {knobValue} · {voltage}V · {servoAngleDeg}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1023}
                    value={knobValue}
                    onChange={(e) => onKnobChange(Number(e.target.value))}
                    className="w-full h-3 rounded-full accent-[var(--accent-primary)] cursor-pointer"
                    aria-label="المقبض"
                  />
                  <div className="flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                    <span>0 (0°)</span>
                    <span>512 (90°)</span>
                    <span>1023 (180°)</span>
                  </div>
                </div>

                <div className="studio-elevated border border-[var(--maro-hairline)] rounded-2xl p-3.5 flex flex-col justify-between gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--text-primary)]">حالة التوصيل</span>
                    <span
                      className={`text-xs font-bold tabular-nums px-2.5 py-1 rounded-xl border ${
                        allConnected
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/40'
                      }`}
                    >
                      {connectedWireCount} / {requiredWireCount} أسلاك
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {allConnected
                      ? running
                        ? 'الدائرة تعمل! حرّك المقبض لمشاهدة ذراع السيرفو يتحرك فوراً.'
                        : 'اكتملت التوصيلات — اضغط "تشغيل" لبدء حركة السيرفو.'
                      : nextWireHint || 'المس منفذين في المشهد 3D لتوصيل سلك، أو اضغط "وصّل لي".'}
                  </p>
                </div>
              </div>

              {/* Mission Cards Strip */}
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-[var(--text-muted)]">مسار المهمات (JSON)</div>
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {missions.map((m) => {
                    const isActive = m.id === activeMission.id;
                    const isDone = completedMissions.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={!m.available}
                        className={`shrink-0 w-[205px] rounded-2xl p-3 border text-start transition-colors ${
                          isActive
                            ? 'bg-[var(--accent-primary)]/18 text-[var(--text-primary)] border-[var(--accent-primary)]'
                            : m.available
                            ? 'studio-elevated text-[var(--text-primary)] border-[var(--maro-hairline)] hover:border-[var(--accent-primary)]/60'
                            : 'studio-inset text-[var(--text-muted)] border-[var(--maro-hairline)] opacity-60 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                          <span>#{m.number} · {m.levelAr}</span>
                          {isDone ? (
                            <CheckCircle2 className="w-4 h-4 text-[var(--signal-high)]" />
                          ) : !m.available ? (
                            <span>قريباً</span>
                          ) : (
                            <span className="text-[var(--accent-primary)]">{m.durationAr}</span>
                          )}
                        </div>
                        <div className="mt-1 text-sm font-bold truncate">{m.titleAr}</div>
                        <div className="mt-1 text-[11px] text-[var(--text-secondary)] line-clamp-2">
                          {m.descriptionAr}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* ================= BOARD EXPLORER TAB ================= */}
          {mode === 'explore' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 studio-inset border border-[var(--maro-hairline)] rounded-2xl p-1">
                  {viewOptions.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onCameraViewChange(v.id)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold transition-colors ${
                        cameraView === v.id
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowHint(false);
                      onToggleFindMode();
                    }}
                    className={`min-h-[42px] px-4 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 border ${
                      findMode
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                        : 'studio-elevated text-[var(--text-primary)] border-[var(--maro-hairline)] hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <Search className="w-4 h-4" />
                    <span>ابحث عن القطعة</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleAutoAssemble}
                    className={`min-h-[42px] px-4 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 border ${
                      autoAssembling || assemblyStep > 0
                        ? 'bg-emerald-600 text-white border-emerald-500'
                        : 'studio-elevated text-[var(--text-primary)] border-[var(--maro-hairline)] hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    <span>{autoAssembling ? 'إيقاف التركيب' : 'ركّبها'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onToggleExplode}
                    className={`min-h-[42px] px-3.5 rounded-2xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 border ${
                      exploded
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'studio-elevated text-[var(--text-primary)] border-[var(--maro-hairline)] hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    {exploded ? <ArrowDown className="w-4 h-4" /> : <ArrowUp className="w-4 h-4" />}
                    <span>{exploded ? 'تجميع الكل' : 'تفكيك'}</span>
                  </button>
                </div>
              </div>

              {findMode && findPrompt && (
                <div className="bg-[var(--accent-primary)]/14 border border-[var(--maro-copper-line)] rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-[var(--accent-primary)]">
                    <span>اختبار: المس القطعة على المجسم ثلاثي الأبعاد</span>
                    <span>
                      النقاط: {findScore} / {findTotal} (الأفضل: {findBestScore})
                    </span>
                  </div>
                  <div className="text-sm sm:text-base font-bold text-[var(--text-primary)]">{findPrompt}</div>
                  {showHint && findHint ? (
                    <div className="text-xs text-[var(--text-secondary)]">{findHint}</div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowHint(true)}
                      className="text-xs font-bold text-[var(--accent-primary)] underline underline-offset-4"
                    >
                      إظهار تلميح
                    </button>
                  )}
                </div>
              )}

              {activeStepSpec && !findMode && (
                <div className="studio-elevated border border-[var(--maro-hairline)] rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[var(--signal-high)]">
                      الخطوة {activeStepSpec.step} من {UNO_ASSEMBLY_STEPS.length}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={onPrevAssembly}
                        className="min-h-[36px] px-3 rounded-xl studio-inset border border-[var(--maro-hairline)] text-[var(--text-primary)] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <ChevronRight className="w-4 h-4" />
                        <span>السابق</span>
                      </button>
                      <button
                        type="button"
                        onClick={onNextAssembly}
                        className="min-h-[36px] px-3 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-fg)] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <span>التالي</span>
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={onResetAssembly}
                        className="min-h-[36px] min-w-[36px] rounded-xl studio-inset border border-[var(--maro-hairline)] text-[var(--text-primary)] inline-flex items-center justify-center"
                        title="إعادة التجميع الكامل"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">{activeStepSpec.titleAr}</div>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{activeStepSpec.descAr}</p>
                </div>
              )}

              <div className="flex gap-2 overflow-x-auto pb-1">
                {BOARD_CATALOG.map((b) => {
                  const isActive = b.id === activeBoard;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        if (!b.available) onBoardNotice(b.name);
                      }}
                      className={`shrink-0 min-h-[54px] px-4 py-2 rounded-2xl border text-start transition-colors ${
                        isActive
                          ? 'bg-[var(--accent-primary)]/18 text-[var(--text-primary)] border-[var(--accent-primary)]'
                          : b.available
                          ? 'studio-elevated text-[var(--text-primary)] border-[var(--maro-hairline)] hover:border-[var(--accent-primary)]/60'
                          : 'studio-inset text-[var(--text-muted)] border-[var(--maro-hairline)] opacity-70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold" dir="ltr">
                        <span>{b.name}</span>
                        <span className={`text-[10px] ${isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'}`}>
                          {b.available ? b.voltage : 'قريباً'}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 text-[var(--text-secondary)]">
                        {b.subtitleAr}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* ================= ARDUINO CODE TAB ================= */}
          {mode === 'code' && (
            <div className="studio-inset rounded-2xl border border-[var(--maro-hairline)] overflow-hidden">
              <div className="px-4 py-2.5 studio-elevated border-b border-[var(--maro-hairline)] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[var(--text-primary)]">
                  كود Arduino — {activeMission.titleAr} (Uno R3)
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent-primary)] text-[var(--accent-fg)] hover:brightness-110 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'تم النسخ' : 'نسخ الكود'}</span>
                </button>
              </div>
              <pre
                dir="ltr"
                className="p-4 text-[12px] sm:text-[13px] font-mono text-[var(--text-primary)] leading-relaxed overflow-x-auto"
              >
                {activeMission.arduinoCode}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
