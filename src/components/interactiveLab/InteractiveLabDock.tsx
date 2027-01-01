import React from 'react';
import {
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eye,
  EyeOff,
  Power,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  LabCameraPreset,
  LED_ORDER,
  LED_SPECS,
  LedCircuitMetrics,
  LedCircuitState,
  LESSON_PARTS_INFO,
  LessonPartId,
  LessonTabId,
  LESSONS_TRACK,
} from '../../types/interactiveLab';

interface InteractiveLabDockProps {
  open: boolean;
  onToggleOpen: () => void;
  activeTab: LessonTabId;
  onSelectTab: (tab: LessonTabId) => void;
  state: LedCircuitState;
  metrics: LedCircuitMetrics;
  onChangeState: (patch: Partial<LedCircuitState>) => void;
  cameraPreset: LabCameraPreset;
  onChangeCameraPreset: (preset: LabCameraPreset) => void;
  selectedPart: LessonPartId | null;
  onFocusPart: (part: LessonPartId) => void;
  completedLessons: string[];
  onToggleCompleteLed: () => void;
}

const TABS: Array<{ id: LessonTabId; labelAr: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', labelAr: 'نظرة عامة', icon: BookOpen },
  { id: 'circuit', labelAr: 'الدائرة', icon: SlidersHorizontal },
  { id: 'parts', labelAr: 'القطع', icon: Cpu },
  { id: 'math', labelAr: 'الحسابات', icon: Calculator },
];

export const InteractiveLabDock: React.FC<InteractiveLabDockProps> = ({
  open,
  onToggleOpen,
  activeTab,
  onSelectTab,
  state,
  metrics,
  onChangeState,
  cameraPreset,
  onChangeCameraPreset,
  selectedPart,
  onFocusPart,
  completedLessons,
  onToggleCompleteLed,
}) => {
  const isLedDone = completedLessons.includes('led');
  const progressPct = Math.round((completedLessons.length / LESSONS_TRACK.length) * 100);

  const statusTone =
    metrics.status === 'danger'
      ? 'text-rose-600 dark:text-rose-300 bg-rose-500/15 border-rose-500/40'
      : metrics.status === 'high'
      ? 'text-amber-700 dark:text-amber-300 bg-amber-500/15 border-amber-500/40'
      : metrics.status === 'optimal'
      ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/15 border-emerald-500/40'
      : 'text-[var(--text-secondary)] studio-elevated border-[var(--maro-hairline)]';

  return (
    <div
      dir="rtl"
      className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center px-2.5 sm:px-5 pb-3 sm:pb-5"
    >
      {/* Collapse / Expand toggle */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={open}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-xl rounded-b-md border border-[var(--maro-hairline)] studio-surface px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-lg hover:border-[var(--accent-primary)] transition-colors"
      >
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        <span>{open ? 'إخفاء اللوحة' : 'إظهار التحكم'}</span>
      </button>

      {open && (
        <div className="pointer-events-auto w-full max-w-[920px] rounded-2xl border border-[var(--maro-hairline)] studio-surface text-[var(--text-primary)] shadow-2xl overflow-hidden">
          {/* Tab Bar + Live Current Summary */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--maro-hairline)] px-3 sm:px-4 pt-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className={`relative px-3 py-2.5 text-xs sm:text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                      active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{tab.labelAr}</span>
                    {active && (
                      <span className="absolute inset-x-2 bottom-0 h-[2.5px] rounded-t bg-[var(--accent-primary)]" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-3 pb-1.5 text-xs font-mono-tech" dir="ltr">
              <span className="text-[var(--text-secondary)]">
                Vs {state.supplyVoltage.toFixed(1)}V · R {state.resistanceOhms}Ω
              </span>
              <span
                className={`font-bold ${
                  metrics.status === 'danger' ? 'text-rose-500 dark:text-rose-300' : 'text-[var(--signal-high)]'
                }`}
              >
                {metrics.currentMa.toFixed(1)} mA
              </span>
            </div>
          </div>

          {/* Active Tab Content */}
          <div className="max-h-[38dvh] overflow-y-auto px-3.5 sm:px-5 py-3.5 sm:py-4">
            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                      الدرس 3: تشغيل مصباح LED مع مفتاح ومقاومة متغيرة
                    </h2>
                    <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                      جرّب فتح وإغلاق المفتاح (بالضغط عليه مباشرةً فوق طاولة العمل أو من تبويب الدائرة)، ثم حرّك المقاومة المتغيرة لملاحظة تغيّر سرعة التيار وسطوع LED حسب قانون أوم.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onToggleCompleteLed}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                      isLedDone
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                        : 'studio-elevated text-[var(--text-primary)] border-[var(--maro-hairline)] hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>{isLedDone ? 'مكتمل (محفوظ)' : 'إتمام الدرس'}</span>
                  </button>
                </div>

                {/* 5-Lesson Track Progress Bar */}
                <div className="space-y-2 pt-2 border-t border-[var(--maro-hairline)]">
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span className="font-semibold">مسار الدروس ثلاثية الأبعاد</span>
                    <span className="font-mono-tech font-bold text-[var(--accent-primary)]" dir="ltr">
                      {completedLessons.length}/{LESSONS_TRACK.length} ({progressPct}%)
                    </span>
                  </div>

                  <div className="h-2 w-full rounded-full studio-inset border border-[var(--maro-hairline)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
                      style={{ width: `${Math.max(progressPct, 6)}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                    {LESSONS_TRACK.map((lesson) => {
                      const done = completedLessons.includes(lesson.id);
                      const isCurrent = lesson.id === 'led';
                      return (
                        <div
                          key={lesson.id}
                          className={`rounded-xl border px-2.5 py-2 text-start ${
                            isCurrent
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/14'
                              : 'border-[var(--maro-hairline)] studio-elevated opacity-70'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono-tech text-[var(--text-muted)]">
                            <span>0{lesson.index}</span>
                            {done && <Check className="w-3.5 h-3.5 text-[var(--signal-high)]" />}
                            {!done && isCurrent && (
                              <span className="font-sans text-[10px] font-bold text-[var(--accent-primary)]">
                                الآن
                              </span>
                            )}
                            {!lesson.available && (
                              <span className="font-sans text-[10px]">قريباً</span>
                            )}
                          </div>
                          <div className="text-xs font-bold text-[var(--text-primary)] mt-0.5">
                            {lesson.titleAr}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: CIRCUIT CONTROLS */}
            {activeTab === 'circuit' && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-center">
                  {/* Switch Button */}
                  <button
                    type="button"
                    onClick={() => onChangeState({ switchClosed: !state.switchClosed })}
                    className={`min-h-[46px] rounded-xl px-4 text-sm font-bold inline-flex items-center justify-center gap-2 border transition-colors ${
                      state.switchClosed
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] border-[var(--accent-primary)]'
                        : 'studio-elevated text-[var(--text-primary)] border-[var(--maro-hairline)] hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <Power className="w-4 h-4" />
                    <span>{state.switchClosed ? 'المفتاح: مغلق (ON)' : 'المفتاح: مفتوح (OFF)'}</span>
                  </button>

                  {/* Variable Resistor Slider */}
                  <label className="rounded-xl border border-[var(--maro-hairline)] studio-elevated px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">المقاومة المتغيرة</span>
                      <span className="font-mono-tech font-bold text-[var(--accent-primary)]" dir="ltr">
                        {state.resistanceOhms} Ω
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={2000}
                      step={10}
                      value={state.resistanceOhms}
                      onChange={(e) => onChangeState({ resistanceOhms: Number(e.target.value) })}
                      className="w-full accent-[var(--accent-primary)] h-2"
                    />
                  </label>

                  {/* Supply Voltage Slider */}
                  <label className="rounded-xl border border-[var(--maro-hairline)] studio-elevated px-3 py-2 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">جهد المصدر</span>
                      <span className="font-mono-tech font-bold text-amber-500 dark:text-amber-300" dir="ltr">
                        {state.supplyVoltage.toFixed(1)} V
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={12}
                      step={0.5}
                      value={state.supplyVoltage}
                      onChange={(e) => onChangeState({ supplyVoltage: Number(e.target.value) })}
                      className="w-full accent-amber-500 h-2"
                    />
                  </label>
                </div>

                {/* Bottom row: LED colors, view presets, visual toggles */}
                <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-[var(--maro-hairline)]">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--text-secondary)] ms-1">لون LED:</span>
                    {LED_ORDER.map((id) => {
                      const spec = LED_SPECS[id];
                      const active = state.ledColor === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => onChangeState({ ledColor: id })}
                          className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                            active
                              ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--text-primary)]'
                              : 'border-[var(--maro-hairline)] studio-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: spec.hex }}
                          />
                          <span>{spec.nameAr}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onChangeState({ showCurrent: !state.showCurrent })}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                        state.showCurrent
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]'
                          : 'border-[var(--maro-hairline)] studio-elevated text-[var(--text-secondary)]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>التيار</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onChangeState({ showLabels: !state.showLabels })}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 border ${
                        state.showLabels
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]'
                          : 'border-[var(--maro-hairline)] studio-elevated text-[var(--text-secondary)]'
                      }`}
                    >
                      {state.showLabels ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      <span>التسميات</span>
                    </button>

                    <div className="inline-flex rounded-lg border border-[var(--maro-hairline)] studio-inset p-0.5">
                      {(
                        [
                          ['iso', 'منظور'],
                          ['top', 'علوي'],
                          ['front', 'أمامي'],
                        ] as const
                      ).map(([p, label]) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => onChangeCameraPreset(p)}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                            cameraPreset === p
                              ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)]'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className={`rounded-xl border px-3 py-2 text-xs font-semibold ${statusTone}`}>
                  {metrics.statusAr}
                </div>
              </div>
            )}

            {/* TAB 3: COMPONENTS */}
            {activeTab === 'parts' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {LESSON_PARTS_INFO.map((part) => {
                  const active = selectedPart === part.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => onFocusPart(part.id)}
                      className={`text-start rounded-xl border p-3 space-y-1 transition-colors ${
                        active
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/14'
                          : 'border-[var(--maro-hairline)] studio-elevated hover:border-[var(--accent-primary)]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-[13px] font-bold text-[var(--text-primary)]">
                          {part.nameAr}
                        </span>
                        <span
                          className="font-mono-tech text-[11px] font-semibold text-[var(--accent-primary)]"
                          dir="ltr"
                        >
                          {part.symbol}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[var(--text-secondary)] leading-relaxed">{part.roleAr}</p>
                      <p className="text-[11px] text-[var(--signal-high)] font-medium pt-0.5">{part.tipAr}</p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* TAB 4: LIVE OHM'S LAW CALCULATIONS */}
            {activeTab === 'math' && (
              <div className="space-y-3">
                <div className={`rounded-xl border px-3 py-2 text-xs font-semibold ${statusTone}`}>
                  {metrics.statusAr}
                </div>

                <div
                  dir="ltr"
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-tech text-xs"
                >
                  <div className="rounded-xl border border-[var(--maro-hairline)] studio-elevated p-3">
                    <div className="text-[10.5px] text-[var(--text-muted)]">I = (Vs − Vf) / R</div>
                    <div className="text-lg font-bold text-[var(--signal-high)] mt-0.5">
                      {metrics.currentMa.toFixed(1)} mA
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--maro-hairline)] studio-elevated p-3">
                    <div className="text-[10.5px] text-[var(--text-muted)]">VR = Vs − Vf</div>
                    <div className="text-lg font-bold text-[var(--accent-primary)] mt-0.5">
                      {metrics.resistorVoltage.toFixed(2)} V
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--maro-hairline)] studio-elevated p-3">
                    <div className="text-[10.5px] text-[var(--text-muted)]">P_LED = Vf × I</div>
                    <div className="text-lg font-bold text-amber-500 dark:text-amber-300 mt-0.5">
                      {metrics.ledPowerMw.toFixed(1)} mW
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--maro-hairline)] studio-elevated p-3">
                    <div className="text-[10.5px] text-[var(--text-muted)]">P_R = VR × I</div>
                    <div className="text-lg font-bold text-[var(--text-primary)] mt-0.5">
                      {metrics.resistorPowerMw.toFixed(1)} mW
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {state.switchClosed && state.supplyVoltage > metrics.forwardVoltage ? (
                    <>
                      الحساب الحالي:{' '}
                      <span className="font-mono-tech font-semibold text-[var(--text-primary)]" dir="ltr">
                        ({state.supplyVoltage.toFixed(1)}V − {metrics.forwardVoltage.toFixed(1)}V) ÷{' '}
                        {state.resistanceOhms}Ω = {metrics.currentMa.toFixed(1)} mA
                      </span>
                      . جرّب مقاومة قريبة من{' '}
                      <span className="font-mono-tech font-semibold text-[var(--accent-primary)]" dir="ltr">
                        {Math.round(
                          Math.max(50, ((state.supplyVoltage - metrics.forwardVoltage) / 0.015) / 10) *
                            10
                        )}
                        Ω
                      </span>{' '}
                      للحصول على تيار مثالي قريب من 15 mA.
                    </>
                  ) : (
                    'أغلق المفتاح وتأكد أن جهد المصدر أعلى من جهد تشغيل LED لبدء مرور التيار وحساب القدرة.'
                  )}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
