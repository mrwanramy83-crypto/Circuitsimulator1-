import React, { useState } from 'react';
import {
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
  X,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import {
  TUTORIAL_TRACKS,
  TutorialStep,
  TutorialTrack,
  TutorialWireSpec,
} from '../data/tutorials';
import { TutorialStepEvaluation } from '../engine/tutorialEngine';

interface TutorialPickerModalProps {
  open: boolean;
  activeTrackId: TutorialTrack['id'] | null;
  onStartTrack: (trackId: TutorialTrack['id'], resetBoard: boolean) => void;
  onClose: () => void;
}

export const TutorialPickerModal: React.FC<TutorialPickerModalProps> = ({
  open,
  activeTrackId,
  onStartTrack,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl studio-surface shadow-2xl overflow-hidden flex flex-col max-h-[90dvh] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-5 h-5 text-[var(--accent-primary)] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)] truncate">
                Interactive Guided Tutorials
              </h2>
              <p className="text-xs text-[var(--text-secondary)] truncate">
                Step-by-step instructions with live 3D &amp; 2D breadboard hole highlights
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Tutorials"
            className="min-h-[44px] min-w-[44px] sm:min-h-[40px] sm:min-w-[40px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] studio-elevated shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
          {TUTORIAL_TRACKS.map((track) => {
            const isActive = activeTrackId === track.id;
            return (
              <div
                key={track.id}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                  isActive
                    ? 'bg-cyan-500/10 border-cyan-500/50'
                    : 'studio-inset border-[var(--border-subtle)]'
                }`}
              >
                <div className="space-y-2">
                  <div className="text-xs text-[var(--text-secondary)] font-mono-tech">
                    {track.difficulty} · {track.boardCount}{' '}
                    {track.boardCount === 1 ? 'Board' : 'Boards'} · {track.steps.length} Steps · ~
                    {track.estimatedMinutes}m
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                    {track.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                    {track.subtitle}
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
                    <span>Start Guided Build (Clean Board)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onStartTrack(track.id, false);
                      onClose();
                    }}
                    className="w-full py-2 px-3 rounded-lg studio-elevated text-[var(--text-primary)] text-xs font-medium transition-colors"
                  >
                    Overlay Guide on Current Board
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
  stepIndex: number;
  step: TutorialStep;
  evaluation: TutorialStepEvaluation;
  isSimRunning: boolean;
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
  stepIndex,
  step,
  evaluation,
  isSimRunning,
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
  const [collapsed, setCollapsed] = useState(false);

  const totalSteps = track.steps.length;
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === totalSteps - 1;
  const progressPct = Math.round(((stepIndex + (evaluation.completed ? 1 : 0)) / totalSteps) * 100);
  const compMeta = step.componentType ? COMPONENT_CATALOG[step.componentType] : null;

  return (
    <div className="pointer-events-auto w-[min(360px,calc(100vw-1.5rem))] rounded-2xl studio-surface shadow-2xl overflow-hidden text-[var(--text-primary)]">
      {/* Top Bar */}
      <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 studio-inset">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-mono-tech text-[var(--accent-primary)] truncate">
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-semibold">{track.title}</span>
            <span className="opacity-50">·</span>
            <span className="text-[var(--text-secondary)] shrink-0">
              {stepIndex + 1}/{totalSteps}
            </span>
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">{step.phase}</div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onFocusHoles}
            title="Focus Camera on Highlighted Holes"
            aria-label="Focus Camera on Highlighted Holes"
            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[var(--accent-primary)] hover:bg-slate-500/15"
          >
            <Crosshair className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand tutorial card' : 'Collapse tutorial card'}
            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-slate-500/15"
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onExit}
            title="Exit Tutorial"
            aria-label="Exit Tutorial"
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
          <span className="font-medium truncate">{step.title}</span>
          {evaluation.completed ? (
            <button
              type="button"
              onClick={onNextStep}
              disabled={isLast}
              className="shrink-0 px-2.5 py-1 rounded-lg studio-accent-btn font-semibold text-[11px]"
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="shrink-0 px-2 py-1 rounded-lg studio-elevated text-[var(--accent-primary)] text-[11px] font-medium"
            >
              Expand
            </button>
          )}
        </div>
      ) : (
        <div className="p-3 sm:p-3.5 space-y-2.5 sm:space-y-3 max-h-[38dvh] sm:max-h-[60dvh] overflow-y-auto">
          {/* Step Title & Completion Status */}
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-sm font-semibold leading-snug">
              {step.title}
            </h3>
            {evaluation.completed && (
              <span className="shrink-0 flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Done</span>
              </span>
            )}
          </div>

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{step.instruction}</p>

          {evaluation.feedbackHint && !evaluation.completed && (
            <div className="rounded-lg bg-amber-500/15 border border-amber-500/40 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-200 leading-snug">
              {evaluation.feedbackHint}
            </div>
          )}

          <div className="rounded-lg studio-inset px-2.5 py-2 text-[11px] text-[var(--text-secondary)] leading-relaxed">
            <span className="text-amber-600 dark:text-amber-300 font-semibold">Why: </span>
            {step.whyItMatters}
          </div>

          {/* PLACEMENT STEP DETAILS */}
          {step.kind === 'place' && compMeta && step.anchorHole && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono-tech studio-inset rounded-lg px-2.5 py-1.5">
                <span className="truncate">{compMeta.name}</span>
                <span className="text-[var(--accent-primary)] font-semibold shrink-0">
                  Hole {step.anchorHole}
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
                    <span>Tap Hole to Place</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onAutoPlaceStep(step)}
                    className="py-2 px-2.5 rounded-lg studio-elevated text-xs font-medium flex items-center gap-1 transition-colors"
                    title="Automatically place this component in the highlighted holes"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Auto</span>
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
                          {w.label}
                        </span>
                      </div>
                      <span className="font-mono-tech text-[10px] text-[var(--accent-primary)] shrink-0">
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
                    <span>
                      Wire {evaluation.nextWire.fromHole} → {evaluation.nextWire.toHole}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => evaluation.nextWire && onAutoWireOne(evaluation.nextWire)}
                    title="Auto-wire this highlighted connection"
                    className="py-2 px-2.5 rounded-lg studio-elevated text-xs font-medium"
                  >
                    +1
                  </button>
                  {evaluation.remainingWires.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onAutoWireAll(evaluation.remainingWires)}
                      title="Auto-wire all remaining connections in this step"
                      className="py-2 px-2.5 rounded-lg studio-elevated text-amber-600 dark:text-amber-300 text-xs font-medium"
                    >
                      All ({evaluation.remainingWires.length})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* VERIFY STEP DETAILS */}
          {step.kind === 'verify' && (
            <div className="space-y-2">
              <div
                className={`rounded-lg px-2.5 py-2 text-xs border ${
                  evaluation.completed
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-200'
                    : 'studio-inset text-[var(--text-secondary)]'
                }`}
              >
                {evaluation.verifyDetail}
              </div>

              {!isSimRunning && (
                <button
                  type="button"
                  onClick={onStartSimulation}
                  className="w-full py-2 px-3 rounded-lg studio-accent-btn hover:opacity-90 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Start Simulation</span>
                </button>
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
                  title={`Step ${idx + 1}: ${s.title}`}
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
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={onResetTutorial}
                  title="Restart tutorial on blank board"
                  className="min-h-[34px] px-2 rounded-lg studio-elevated text-[var(--text-secondary)]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onSwitchTrack}
                  className="min-h-[34px] px-2.5 rounded-lg studio-elevated text-[11px] font-medium"
                >
                  Switch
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
                  <span>{evaluation.completed ? 'Next Step' : 'Skip'}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onExit}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                    evaluation.completed
                      ? 'studio-accent-btn hover:opacity-90'
                      : 'studio-elevated'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{evaluation.completed ? 'Finish' : 'Close'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
