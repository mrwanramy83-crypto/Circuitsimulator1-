import React, { useState } from 'react';
import { Award, CheckCircle2, ChevronRight, Circle, Lightbulb, X } from 'lucide-react';
import { CIRCUIT_CHALLENGES, ChallengeTracker } from '../data/challenges';
import { BreadboardComponent, SimulationSnapshot } from '../types/circuit';

interface ChallengesPanelProps {
  open: boolean;
  activeChallengeId: string;
  completedIds: string[];
  components: BreadboardComponent[];
  snapshot: SimulationSnapshot;
  tracker: ChallengeTracker;
  onSelectChallenge: (id: string) => void;
  onStartBlankForChallenge: () => void;
  onClose: () => void;
}

export const ChallengesPanel: React.FC<ChallengesPanelProps> = ({
  open,
  activeChallengeId,
  completedIds,
  components,
  snapshot,
  tracker,
  onSelectChallenge,
  onStartBlankForChallenge,
  onClose,
}) => {
  const [hintCount, setHintCount] = useState(0);

  if (!open) return null;

  const challenge = CIRCUIT_CHALLENGES.find((c) => c.id === activeChallengeId) ?? CIRCUIT_CHALLENGES[0];
  const evalResult = challenge.checks({ components, snapshot, tracker });
  const isDone = evalResult.completed || completedIds.includes(challenge.id);
  const currentIdx = CIRCUIT_CHALLENGES.findIndex((c) => c.id === challenge.id);
  const nextChallenge = CIRCUIT_CHALLENGES[(currentIdx + 1) % CIRCUIT_CHALLENGES.length];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl studio-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden max-h-[90dvh] pb-safe flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-amber-500" />
            <div>
              <h2 className="font-display text-base font-semibold">Circuit Challenges</h2>
              <p className="text-xs opacity-65">
                {completedIds.length} of {CIRCUIT_CHALLENGES.length} completed · Live auto-verification
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close challenges"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl opacity-70 hover:opacity-100 studio-elevated"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Challenge Selector Tabs */}
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar px-5 py-3 border-b border-[var(--border-subtle)] studio-inset">
          {CIRCUIT_CHALLENGES.map((ch, idx) => {
            const active = ch.id === challenge.id;
            const passed = completedIds.includes(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  onSelectChallenge(ch.id);
                  setHintCount(0);
                }}
                className={`whitespace-nowrap shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'studio-accent-btn font-semibold'
                    : 'studio-elevated opacity-80 hover:opacity-100'
                }`}
              >
                <span>0{idx + 1}. {ch.title}</span>
                {passed && <CheckCircle2 className={`w-3.5 h-3.5 ${active ? 'opacity-90' : 'text-emerald-500'}`} />}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs opacity-65">{challenge.difficulty} Challenge</div>
              <h3 className="font-display text-lg font-semibold mt-0.5">{challenge.title}</h3>
            </div>
            <button
              type="button"
              onClick={onStartBlankForChallenge}
              className="shrink-0 px-3 py-1.5 rounded-lg studio-elevated hover:opacity-90 text-xs font-medium border border-[var(--border-subtle)]"
            >
              Clear Board
            </button>
          </div>

          <p className="text-sm opacity-85 leading-relaxed">{challenge.goal}</p>

          {/* Auto-Verification Checklist */}
          <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3.5 space-y-2.5">
            <div className="text-xs font-medium opacity-70">Verification Checklist</div>
            {evalResult.steps.map((st, idx) => (
              <div key={idx} className="flex items-center gap-2.5 text-sm">
                {st.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <Circle className="w-4 h-4 opacity-40 shrink-0" />
                )}
                <span className={st.done ? 'text-emerald-600 dark:text-emerald-300 font-medium' : 'opacity-85'}>{st.label}</span>
              </div>
            ))}
          </div>

          {/* Completion Banner */}
          {isDone && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                <div>
                  <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-300">Challenge Completed</div>
                  <div className="text-xs text-emerald-600/80 dark:text-emerald-400/80">Your circuit passed all live simulation checks.</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSelectChallenge(nextChallenge.id);
                  setHintCount(0);
                }}
                className="shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg studio-accent-btn hover:opacity-90 text-xs font-semibold"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Progressive Hints */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium opacity-65">
                Hints ({hintCount}/{challenge.hints.length})
              </span>
              {hintCount < challenge.hints.length && (
                <button
                  type="button"
                  onClick={() => setHintCount((c) => Math.min(challenge.hints.length, c + 1))}
                  className="flex items-center gap-1.5 text-xs font-medium text-amber-500 hover:opacity-80"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Reveal Hint {hintCount + 1}</span>
                </button>
              )}
            </div>

            {challenge.hints.slice(0, hintCount).map((hint, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3.5 py-2.5 text-xs leading-relaxed"
              >
                <span className="font-semibold text-amber-600 dark:text-amber-400">Hint {idx + 1}: </span>
                {hint}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
