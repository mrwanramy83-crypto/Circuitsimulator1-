import React, { useState } from 'react';
import { AlertCircle, Check, Layers, Loader2, Sparkles, Wand2, X } from 'lucide-react';
import { ProtoBoardConfig } from '../types/circuit';
import { StudioLang } from '../types/studio';

export interface AiGeneratedComponentSpec {
  type: string;
  anchorHole: string;
  resistance?: number;
  capacitanceF?: number;
  ledColor?: 'red' | 'green' | 'yellow' | 'blue';
  frequencyHz?: number;
  supplyVoltage?: number;
  orientation?: 'vertical' | 'horizontal';
  span?: number;
  label?: string;
}

export interface AiGeneratedWireSpec {
  fromHole: string;
  toHole: string;
  color: string;
  label?: string;
}

export interface AiGeneratedCircuitPayload {
  summary: string;
  components: AiGeneratedComponentSpec[];
  wires: AiGeneratedWireSpec[];
}

interface AiCircuitBarProps {
  open: boolean;
  lang?: StudioLang;
  protoConfig?: ProtoBoardConfig;
  occupiedHoles: string[];
  onApplyCircuit: (payload: AiGeneratedCircuitPayload, replaceExisting: boolean) => void;
  onOpenFullBuilder?: (prompt: string) => void;
  onClose: () => void;
}

const EXAMPLE_PROMPTS = [
  'Build a 555 timer astable blinker at 1Hz',
  'Add a 5V regulator circuit with power LED',
  'Wire a pushbutton LED indicator with 330Ω resistor',
  'Build a 74LS00 NAND gate latch with two buttons',
];

export const AiCircuitBar: React.FC<AiCircuitBarProps> = ({
  open,
  lang = 'en',
  protoConfig,
  occupiedHoles,
  onApplyCircuit,
  onOpenFullBuilder,
  onClose,
}) => {
  const isAr = lang === 'ar';
  const [prompt, setPrompt] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<string | null>(null);

  if (!open) return null;

  const submitPrompt = async (textOverride?: string) => {
    const query = (textOverride ?? prompt).trim();
    if (!query || loading) return;
    setLoading(true);
    setError(null);
    setLastSummary(null);

    try {
      const res = await fetch('/api/ai-circuit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: query,
          protoConfig,
          existingHoles: replaceExisting ? [] : occupiedHoles,
        }),
      });
      const data = (await res.json()) as Partial<AiGeneratedCircuitPayload> & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      const payload: AiGeneratedCircuitPayload = {
        summary: data.summary ?? 'Circuit generated',
        components: Array.isArray(data.components) ? data.components : [],
        wires: Array.isArray(data.wires) ? data.wires : [],
      };
      onApplyCircuit(payload, replaceExisting);
      setLastSummary(payload.summary);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI circuit endpoint.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="pointer-events-auto w-full max-w-2xl mx-auto rounded-2xl studio-surface border border-cyan-500/40 shadow-2xl p-3 space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
          <Sparkles className="w-4 h-4 text-cyan-400" />
          <span>AI Text-to-Circuit Builder</span>
        </div>
        <div className="flex items-center gap-2.5">
          {onOpenFullBuilder && (
            <button
              type="button"
              onClick={() => onOpenFullBuilder(prompt.trim())}
              className="px-2 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap"
            >
              <Layers className="w-3 h-3 text-[var(--accent-primary)]" />
              <span>{isAr ? 'المُنشئ الكامل' : 'Full Builder'}</span>
            </button>
          )}
          <label className="flex items-center gap-1.5 text-[11px] opacity-85 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={replaceExisting}
              onChange={(e) => setReplaceExisting(e.target.checked)}
              className="accent-cyan-500"
            />
            <span>Clear board first</span>
          </label>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Circuit Builder"
            className="p-1 rounded-lg hover:bg-slate-500/15 opacity-75 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitPrompt();
        }}
        className="flex items-center gap-2"
      >
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="Describe a circuit (e.g., Build a 555 timer astable blinker at 1Hz)..."
          className="flex-1 rounded-xl studio-inset border border-[var(--border-subtle)] px-3 py-2 text-xs focus:outline-none focus:border-[var(--accent-primary)]"
        />
        <button
          type="submit"
          disabled={loading || !prompt.trim()}
          className="min-h-[34px] px-3.5 rounded-xl studio-accent-btn font-semibold flex items-center gap-1.5 disabled:opacity-45 shrink-0"
        >
          {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
          <span>{loading ? 'Building...' : 'Build'}</span>
        </button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {EXAMPLE_PROMPTS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={loading}
            onClick={() => {
              setPrompt(chip);
              void submitPrompt(chip);
            }}
            className="px-2 py-1 rounded-lg studio-elevated hover:border-cyan-500/50 border text-[11px] opacity-85 hover:opacity-100 transition-colors"
          >
            {chip}
          </button>
        ))}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-red-500/15 border border-red-500/45 px-3 py-2 text-red-700 dark:text-red-200 text-[11px]">
          <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {lastSummary && !error && (
        <div className="flex items-center gap-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 px-3 py-1.5 text-emerald-800 dark:text-emerald-200 text-[11px]">
          <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <span>{lastSummary}</span>
        </div>
      )}
    </div>
  );
};
