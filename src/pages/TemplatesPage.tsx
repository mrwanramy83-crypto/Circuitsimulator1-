import React, { useMemo, useState } from 'react';
import { Box, Cpu, Layers, Play } from 'lucide-react';
import { ARDUINO_KIT_BUNDLES, KitBundleSpec } from '../data/kitCatalog';
import { STARTER_TEMPLATES, TemplateEntry } from '../data/templates';
import { CircuitProject } from '../types/circuit';

interface TemplatesPageProps {
  onOpenTemplate: (project: CircuitProject, workspaceMode?: '3d' | 'arena') => void;
  onSpawnKitBundle: (bundle: KitBundleSpec) => void;
}

const TEMPLATE_CATEGORIES: Array<'All' | TemplateEntry['category']> = [
  'All',
  'Arduino Kits',
  'Counters & Displays',
  '555 Timers',
  'Digital Logic ICs',
  'Basic Electronics',
  'Microcontrollers',
];

export const TemplatesPage: React.FC<TemplatesPageProps> = ({
  onOpenTemplate,
  onSpawnKitBundle,
}) => {
  const [cat, setCat] = useState<'All' | TemplateEntry['category']>('All');

  const filteredTemplates = useMemo(
    () => (cat === 'All' ? STARTER_TEMPLATES : STARTER_TEMPLATES.filter((t) => t.category === cat)),
    [cat]
  );

  return (
    <div className="flex-1 overflow-y-auto studio-inset">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        <div>
          <h1 className="font-display text-2xl font-bold">Templates &amp; Arduino Kit Ecosystems</h1>
          <p className="text-xs opacity-75 mt-0.5">
            Launch ready-to-run analog, digital logic, and robotics circuits directly in the 3D Studio or AI Physics Arena.
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {TEMPLATE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                cat === c ? 'studio-accent-btn font-semibold' : 'studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Starter Circuit Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] p-4 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono-tech">
                  <span className="text-[var(--accent-primary)] font-semibold">{tpl.category}</span>
                  <span
                    className={`px-2 py-0.5 rounded ${
                      tpl.difficulty === 'Beginner'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : tpl.difficulty === 'Intermediate'
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                    }`}
                  >
                    {tpl.difficulty}
                  </span>
                </div>
                <h3 className="text-sm font-semibold">{tpl.title}</h3>
                <p className="text-xs opacity-75 leading-relaxed">{tpl.subtitle}</p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <span className="font-mono-tech text-[10.5px] opacity-65">
                  {tpl.project.components.length} parts · {tpl.project.wires.length} wires
                </span>
                <div className="flex items-center gap-1.5">
                  {tpl.category === 'Arduino Kits' && (
                    <button
                      type="button"
                      onClick={() => onOpenTemplate(tpl.project, 'arena')}
                      className="px-2.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[var(--accent-primary)] text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Box className="w-3 h-3" /> 3D World
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenTemplate(tpl.project, '3d')}
                    className="px-3 py-1.5 rounded-lg studio-accent-btn text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Play className="w-3 h-3 fill-current" /> Open in Studio
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Full Arduino Kit Bundles Showcase */}
        <section className="space-y-3 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-emerald-500" />
            <h2 className="text-base font-semibold">Hardware Kit Bundles (Spawn All Parts in Studio)</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ARDUINO_KIT_BUNDLES.map((kit) => (
              <div key={kit.id} className="rounded-2xl studio-surface border border-[var(--border-subtle)] p-4 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
                    <Layers className="w-3.5 h-3.5" />
                    <span>{kit.name}</span>
                  </div>
                  <p className="text-xs opacity-75 leading-relaxed">{kit.subtitle}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
                  <span className="font-mono-tech text-[10.5px] opacity-65">{kit.items.length} kit components</span>
                  <button
                    type="button"
                    onClick={() => onSpawnKitBundle(kit)}
                    className="px-3 py-1.5 rounded-lg studio-accent-btn hover:opacity-90 text-[11px] font-semibold"
                  >
                    Spawn Full Kit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
