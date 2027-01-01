import React, { useState } from 'react';
import {
  Award,
  BookOpen,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Circle,
  Cpu,
  Crosshair,
  Play,
  RotateCcw,
  Sparkles,
  Table2,
  X,
  XCircle,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import {
  TUTORIAL_TRACKS,
  TutorialStep,
  TutorialTrack,
  TutorialWireSpec,
} from '../data/tutorials';
import { TutorialStepEvaluation, TruthTableGradeResult } from '../engine/tutorialEngine';
import { StudioLang } from '../types/studio';

interface TutorialPickerModalProps {
  open: boolean;
  lang?: StudioLang;
  activeTrackId: TutorialTrack['id'] | null;
  completedMissionIds?: string[];
  truthTablePassedIds?: string[];
  onStartTrack: (trackId: TutorialTrack['id'], resetBoard: boolean) => void;
  onClose: () => void;
}

export const TutorialPickerModal: React.FC<TutorialPickerModalProps> = ({
  open,
  lang = 'en',
  activeTrackId,
  completedMissionIds = [],
  truthTablePassedIds = [],
  onStartTrack,
  onClose,
}) => {
  if (!open) return null;
  const isAr = lang === 'ar';

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl studio-surface shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                {isAr ? 'مهام البناء التفاعلية مع مارو' : 'Interactive Guided Missions with Maro'}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                {isAr
                  ? 'خطوات عملية مع إضاءة الثقوب 3D وتحقق آلي من جدول الحقيقة'
                  : 'Step-by-step wiring with 3D hole highlights & automated truth-table grading'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close Tutorials'}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] studio-elevated shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {TUTORIAL_TRACKS.map((track) => {
            const isActive = activeTrackId === track.id;
            const isDone = completedMissionIds.includes(track.id);
            const ttPassed = truthTablePassedIds.includes(track.id);
            return (
              <div
                key={track.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                  isActive
                    ? 'bg-cyan-500/10 border-cyan-500/50'
                    : isDone
                    ? 'bg-emerald-500/5 border-emerald-500/35'
                    : 'studio-inset border-[var(--border-subtle)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-secondary)] font-mono-tech">
                    <span>
                      {isAr
                        ? `${track.difficulty === 'Beginner' ? 'مبتدئ' : 'متوسط'} · ${track.boardCount} ${
                            track.boardCount === 1 ? 'لوحة' : 'لوحتان'
                          } · ${track.steps.length} خطوات`
                        : `${track.difficulty} · ${track.boardCount} ${
                            track.boardCount === 1 ? 'Board' : 'Boards'
                          } · ${track.steps.length} Steps`}
                    </span>
                    <span className="flex items-center gap-1 shrink-0">
                      {ttPassed && (
                        <Table2 className="w-3.5 h-3.5 text-emerald-400" aria-label="Truth table passed" />
                      )}
                      {isDone && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" aria-label="Completed" />
                      )}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                    {isAr && track.titleAr ? track.titleAr : track.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {isAr && track.subtitleAr ? track.subtitleAr : track.subtitle}
                  </p>
                </div>

                <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => {
                      onStartTrack(track.id, true);
                      onClose();
                    }}
                    className="w-full py-2.5 px-3 rounded-lg studio-accent-btn text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {isAr ? 'ابدأ على لوحة جديدة' : 'Start Guided Build (Clean Board)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onStartTrack(track.id, false);
                      onClose();
                    }}
                    className="w-full py-2 px-3 rounded-lg studio-elevated text-[var(--text-primary)] text-xs font-medium transition-colors"
                  >
                    {isAr ? 'إظهار الدليل على اللوحة الحالية' : 'Overlay Guide on Current Board'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface TutorialOverlayProps {
  track: TutorialTrack;
  lang?: StudioLang;
  stepIndex: number;
  step: TutorialStep;
  evaluation: TutorialStepEvaluation;
  isSimRunning: boolean;
  truthTableResult?: TruthTableGradeResult | null;
  missionCompleted?: boolean;
  onRunTruthTable?: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onJumpStep: (idx: number) => void;
  onFocusHoles: () => void;
  onArmPlaceTool: (step: TutorialStep) => void;
  onAutoPlaceStep: (step: TutorialStep) => void;
  onArmWireTool: (wire: TutorialWireSpec) => void;
  onAutoWireOne: (wire: TutorialWireSpec) => void;
  onAutoWireAll: (wires: TutorialWireSpec[]) => void;
  onStartSimulation: () => void;
  onSwitchTrack: () => void;
  onResetTutorial: () => void;
  onExit: () => void;
}

export const TutorialOverlay: React.FC<TutorialOverlayProps> = ({
  track,
  lang = 'en',
  stepIndex,
  step,
  evaluation,
  isSimRunning,
  truthTableResult,
  missionCompleted = false,
  onRunTruthTable,
  onPrevStep,
  onNextStep,
  onJumpStep,
  onFocusHoles,
  onArmPlaceTool,
  onAutoPlaceStep,
  onArmWireTool,
  onAutoWireOne,
  onAutoWireAll,
  onStartSimulation,
  onSwitchTrack,
  onResetTutorial,
  onExit,
}) => {
  const isAr = lang === 'ar';
  const [collapsed, setCollapsed] = useState(false);

  const totalSteps = track.steps.length;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const progressPct = Math.round(((stepIndex + (evaluation.completed ? 1 : 0)) / totalSteps) * 100);
  const compMeta = step.componentType ? COMPONENT_CATALOG[step.componentType] : null;

  const trackTitle = isAr && track.titleAr ? track.titleAr : track.title;
  const stepPhase = isAr && step.phaseAr ? step.phaseAr : step.phase;
  const stepTitle = isAr && step.titleAr ? step.titleAr : step.title;
  const stepInstruction = isAr && step.instructionAr ? step.instructionAr : step.instruction;
  const stepWhy = isAr && step.whyItMattersAr ? step.whyItMattersAr : step.whyItMatters;

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="pointer-events-auto w-[min(372px,calc(100vw-1.5rem))] rounded-2xl studio-surface shadow-2xl overflow-hidden text-[var(--text-primary)]"
    >
      {/* Top Bar */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 studio-inset">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-mono-tech text-[var(--accent-primary)] truncate">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-semibold">{trackTitle}</span>
            <span className="opacity-50">·</span>
            <span className="text-[var(--text-secondary)] shrink-0">
              {stepIndex + 1}/{totalSteps}
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">{stepPhase}</div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onFocusHoles}
            title={isAr ? 'تركيز الكاميرا على الثقوب المضيئة' : 'Focus Camera on Highlighted Holes'}
            aria-label={isAr ? 'تركيز الكاميرا' : 'Focus Camera'}
            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[var(--accent-primary)] hover:bg-slate-500/15"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? (isAr ? 'توسيع' : 'Expand') : isAr ? 'طي' : 'Collapse'}
            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-500/15"
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onExit}
            title={isAr ? 'إنهاء الدليل' : 'Exit Tutorial'}
            aria-label={isAr ? 'إنهاء الدليل' : 'Exit Tutorial'}
            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Slim Progress Bar */}
      <div className="h-1 w-full bg-slate-500/20">
        <div
          className="h-full bg-[var(--accent-primary)] transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {collapsed ? (
        <div className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
          <span className="font-medium truncate">{stepTitle}</span>
          {evaluation.completed ? (
            <button
              type="button"
              onClick={onNextStep}
              disabled={isLast}
              className="shrink-0 px-2.5 py-1 rounded-lg studio-accent-btn font-semibold text-[11px]"
            >
              {isLast ? (isAr ? 'تم' : 'Done') : isAr ? 'التالي' : 'Next'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="shrink-0 px-2 py-1 rounded-lg studio-elevated text-[var(--accent-primary)] text-[11px] font-medium"
            >
              {isAr ? 'عرض' : 'Expand'}
            </button>
          )}
        </div>
      ) : (
        <div className="p-3 sm:p-3.5 space-y-2.5 sm:space-y-3 max-h-[42dvh] sm:max-h-[64dvh] overflow-y-auto">
          {/* Step Title & Completion Status */}
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-sm font-semibold leading-snug">{stepTitle}</h3>
            {evaluation.completed && (
              <span className="shrink-0 flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'تم' : 'Done'}</span>
              </span>
            )}
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{stepInstruction}</p>

          {evaluation.feedbackHint && !evaluation.completed && (
            <div className="rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200 leading-snug">
              {evaluation.feedbackHint}
            </div>
          )}

          <div className="rounded-lg studio-inset px-2.5 py-2 text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <span className="text-amber-600 dark:text-amber-300 font-semibold">
              {isAr ? 'لماذا؟ ' : 'Why: '}
            </span>
            {stepWhy}
          </div>

          {/* PLACEMENT STEP DETAILS */}
          {step.kind === 'place' && compMeta && step.anchorHole && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono-tech studio-inset rounded-lg px-2.5 py-1.5">
                <span className="truncate">{compMeta.name}</span>
                <span dir="ltr" className="text-[var(--accent-primary)] font-semibold shrink-0">
                  {step.anchorHole}
                </span>
              </div>

              {!evaluation.completed && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onArmPlaceTool(step)}
                    className="flex-1 py-2 px-2.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span>{isAr ? 'اضغط على الثقب للوضع' : 'Tap Hole to Place'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAutoPlaceStep(step)}
                    className="py-2 px-2.5 rounded-lg studio-elevated text-xs font-medium flex items-center gap-1 transition-colors"
                    title={isAr ? 'وضع القطعة تلقائياً' : 'Automatically place this component'}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>{isAr ? 'تلقائي' : 'Auto'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* WIRE STEP DETAILS */}
          {step.kind === 'wire' && step.wires && (
            <div className="space-y-2">
              <div className="rounded-lg studio-inset divide-y divide-[var(--border-subtle)] max-h-40 overflow-y-auto">
                {step.wires.map((w, i) => {
                  const done = evaluation.wireStatuses[i];
                  const isNext =
                    !done &&
                    evaluation.nextWire?.fromHole === w.fromHole &&
                    evaluation.nextWire?.toHole === w.toHole;
                  const wireLabel = isAr && w.labelAr ? w.labelAr : w.label;
                  return (
                    <div
                      key={`${w.fromHole}-${w.toHole}-${i}`}
                      className={`px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] ${
                        isNext ? 'bg-cyan-500/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {done ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <Circle
                            className={`w-3.5 h-3.5 shrink-0 ${
                              isNext ? 'text-[var(--accent-primary)]' : 'opacity-40'
                            }`}
                          />
                        )}
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0 border border-slate-500/40"
                          style={{ backgroundColor: w.color }}
                        />
                        <span
                          className={`truncate ${
                            done
                              ? 'opacity-50 line-through'
                              : isNext
                              ? 'font-medium'
                              : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {wireLabel}
                        </span>
                      </div>
                      <span dir="ltr" className="font-mono-tech text-[10px] text-[var(--accent-primary)] shrink-0">
                        {w.fromHole}→{w.toHole}
                      </span>
                    </div>
                  );
                })}
              </div>

              {!evaluation.completed && evaluation.nextWire && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => evaluation.nextWire && onArmWireTool(evaluation.nextWire)}
                    className="flex-1 py-2 px-2.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Cable className="w-3.5 h-3.5" />
                    <span dir="ltr">
                      {evaluation.nextWire.fromHole} → {evaluation.nextWire.toHole}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => evaluation.nextWire && onAutoWireOne(evaluation.nextWire)}
                    title={isAr ? 'توصيل هذا السلك تلقائياً' : 'Auto-wire this connection'}
                    className="py-2 px-2.5 rounded-lg studio-elevated text-xs font-medium"
                  >
                    +1
                  </button>
                  {evaluation.remainingWires.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onAutoWireAll(evaluation.remainingWires)}
                      title={isAr ? 'توصيل جميع أسلاك هذه الخطوة' : 'Auto-wire all remaining connections'}
                      className="py-2 px-2.5 rounded-lg studio-elevated text-amber-600 dark:text-amber-300 text-xs font-medium"
                    >
                      {isAr ? `الكل (${evaluation.remainingWires.length})` : `All (${evaluation.remainingWires.length})`}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VERIFY STEP & AUTOMATED TRUTH-TABLE GRADER */}
          {step.kind === 'verify' && (
            <div className="space-y-2.5">
              <div
                className={`rounded-lg px-2.5 py-2 text-xs border ${
                  evaluation.completed || missionCompleted
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-200'
                    : 'studio-inset text-[var(--text-secondary)]'
                }`}
              >
                {evaluation.verifyDetail}
              </div>

              {missionCompleted && (
                <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/50 px-2.5 py-2 flex items-center gap-2 text-xs font-semibold text-emerald-400">
                  <Award className="w-4 h-4 shrink-0" />
                  <span>
                    {isAr
                      ? 'تم حفظ إنجاز المهمة وإضافة النقاط إلى حسابك!'
                      : 'Mission saved to your badges & streak progress!'}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {!isSimRunning && (
                  <button
                    type="button"
                    onClick={onStartSimulation}
                    className="flex-1 min-w-[130px] py-2 px-3 rounded-lg studio-accent-btn hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isAr ? 'تشغيل المحاكاة' : 'Start Simulation'}</span>
                  </button>
                )}

                {track.truthTable && onRunTruthTable && (
                  <button
                    type="button"
                    onClick={onRunTruthTable}
                    className="flex-1 min-w-[140px] py-2 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/45 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    <span>{isAr ? 'اختبار جدول الحقيقة' : 'Run Truth-Table Test'}</span>
                  </button>
                )}
              </div>

              {/* Automated Truth-Table Results Table */}
              {truthTableResult && track.truthTable && (
                <div className="rounded-lg border border-[var(--border-subtle)] overflow-hidden studio-inset text-[11px]">
                  <div
                    className={`px-2.5 py-1.5 font-semibold flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] ${
                      truthTableResult.passed
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-amber-500/15 text-amber-300'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      {truthTableResult.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {truthTableResult.passed
                          ? isAr
                            ? 'نجحت جميع الحالات!'
                            : 'All states passed!'
                          : isAr
                          ? 'تحتاج بعض الحالات مراجعة'
                          : 'Some states need attention'}
                      </span>
                    </span>
                    <span dir="ltr" className="font-mono-tech">
                      {truthTableResult.passedCount}/{truthTableResult.totalCount}
                    </span>
                  </div>

                  {truthTableResult.errorMessage ? (
                    <div className="px-2.5 py-2 text-amber-300">{truthTableResult.errorMessage}</div>
                  ) : (
                    <div className="overflow-x-auto max-h-44 overflow-y-auto">
                      <table dir="ltr" className="w-full text-center font-mono-tech border-collapse">
                        <thead>
                          <tr className="border-b border-[var(--border-subtle)] text-[10px] opacity-75">
                            {track.truthTable.inputDefs.map((inDef) => (
                              <th key={inDef.key} className="px-1.5 py-1">
                                {inDef.key}
                              </th>
                            ))}
                            {track.truthTable.outputDefs.map((outDef) => (
                              <th key={outDef.key} className="px-1.5 py-1 text-cyan-300">
                                {outDef.label}
                              </th>
                            ))}
                            <th className="px-1.5 py-1">✓</th>
                          </tr>
                        </thead>
                        <tbody>
                          {truthTableResult.rows.map((r) => (
                            <tr
                              key={r.index}
                              className={`border-b border-[var(--border-subtle)]/50 ${
                                r.pass ? 'bg-emerald-500/8' : 'bg-rose-500/12'
                              }`}
                            >
                              {track.truthTable!.inputDefs.map((inDef) => (
                                <td key={inDef.key} className="px-1.5 py-1">
                                  {r.inputs[inDef.key]}
                                </td>
                              ))}
                              {track.truthTable!.outputDefs.map((outDef) => {
                                const act = r.actual[outDef.key];
                                const exp = r.expected[outDef.key];
                                const match = act === exp;
                                return (
                                  <td
                                    key={outDef.key}
                                    className={`px-1.5 py-1 font-bold ${
                                      match ? 'text-emerald-300' : 'text-rose-300'
                                    }`}
                                  >
                                    {act ?? '?'}{!match ? `(${exp})` : ''}
                                  </td>
                                );
                              })}
                              <td className="px-1.5 py-1">
                                {r.pass ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-400 mx-auto" />
                                ) : (
                                  <XCircle className="w-3 h-3 text-rose-400 mx-auto" />
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Step Dots / Quick Jump + Prev/Next */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {track.steps.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onJumpStep(idx)}
                  title={`${idx + 1}: ${isAr && s.titleAr ? s.titleAr : s.title}`}
                  className={`h-1.5 flex-1 min-w-[12px] rounded-full transition-colors ${
                    idx === stepIndex
                      ? 'bg-[var(--accent-primary)]'
                      : idx < stepIndex
                      ? 'bg-emerald-500/70'
                      : 'bg-slate-500/30 hover:bg-slate-500/50'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onPrevStep}
                  disabled={isFirst}
                  className="min-h-[34px] px-2.5 rounded-lg studio-elevated disabled:opacity-35 text-xs font-medium flex items-center gap-1"
                >
                  {isAr ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
                  <span>{isAr ? 'السابق' : 'Back'}</span>
                </button>
                <button
                  type="button"
                  onClick={onResetTutorial}
                  title={isAr ? 'إعادة المهمة من البداية' : 'Restart tutorial on blank board'}
                  className="min-h-[34px] px-2 rounded-lg studio-elevated text-[var(--text-secondary)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onSwitchTrack}
                  className="min-h-[34px] px-2.5 rounded-lg studio-elevated text-[11px] font-medium"
                >
                  {isAr ? 'تبديل' : 'Switch'}
                </button>
              </div>

              {!isLast ? (
                <button
                  type="button"
                  onClick={onNextStep}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors ${
                    evaluation.completed
                      ? 'studio-accent-btn hover:opacity-90'
                      : 'studio-elevated'
                  }`}
                >
                  <span>
                    {evaluation.completed
                      ? isAr
                        ? 'الخطوة التالية'
                        : 'Next Step'
                      : isAr
                      ? 'تخطي'
                      : 'Skip'}
                  </span>
                  {isAr ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onExit}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                    evaluation.completed || missionCompleted
                      ? 'studio-accent-btn hover:opacity-90'
                      : 'studio-elevated'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{evaluation.completed || missionCompleted ? (isAr ? 'إنهاء' : 'Finish') : isAr ? 'إغلاق' : 'Close'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
