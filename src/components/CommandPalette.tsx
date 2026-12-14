import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Command, Cpu, Layers, Search, Sparkles, Wrench, X } from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { ARDUINO_KIT_BUNDLES } from '../data/kitCatalog';
import { STARTER_TEMPLATES } from '../data/templates';
import { ComponentType } from '../types/circuit';

export interface PaletteActionItem {
  id: string;
  group: 'Action' | 'Kit Bundle' | 'Template' | 'Component';
  title: string;
  subtitle: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  actions: PaletteActionItem[];
  onPickComponent: (type: ComponentType) => void;
  onSpawnKitBundle: (kitId: 'kit_a' | 'kit_b' | 'kit_c' | 'kit_d' | 'kit_e') => void;
  onLoadTemplate: (templateId: string) => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  actions,
  onPickComponent,
  onSpawnKitBundle,
  onLoadTemplate,
}) => {
  const [query, setQuery] = useState('');
  const [cursorIdx, setCursorIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursorIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const allItems = useMemo<PaletteActionItem[]>(() => {
    const kits: PaletteActionItem[] = ARDUINO_KIT_BUNDLES.map((k) => ({
      id: `kit:${k.id}`,
      group: 'Kit Bundle',
      title: `Spawn ${k.name}`,
      subtitle: k.subtitle,
      run: () => onSpawnKitBundle(k.id),
    }));
    const tpls: PaletteActionItem[] = STARTER_TEMPLATES.map((t) => ({
      id: `tpl:${t.id}`,
      group: 'Template',
      title: `Open ${t.title}`,
      subtitle: `${t.category} · ${t.difficulty}`,
      run: () => onLoadTemplate(t.id),
    }));
    const comps: PaletteActionItem[] = Object.values(COMPONENT_CATALOG)
      .filter((c) => c.type !== 'CUSTOM_IC')
      .map((c) => ({
        id: `cmp:${c.type}`,
        group: 'Component',
        title: `Place ${c.name}`,
        subtitle: c.description,
        run: () => onPickComponent(c.type),
      }));
    return [...actions, ...kits, ...tpls, ...comps];
  }, [actions, onPickComponent, onSpawnKitBundle, onLoadTemplate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 18);
    return allItems
      .filter(
        (it) =>
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q) ||
          it.group.toLowerCase().includes(q)
      )
      .slice(0, 24);
  }, [allItems, query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursorIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursorIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && filtered[cursorIdx]) {
      e.preventDefault();
      filtered[cursorIdx].run();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 backdrop-blur-sm pt-16 sm:pt-24 px-3" onClick={onClose}>
      <div
        className="w-full max-w-xl studio-ui-radius-lg studio-surface studio-mica-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursorIdx(0);
            }}
            placeholder="Search tools, Arduino kits, 74LS ICs, Gerber ZIP, Arena..."
            className="flex-1 bg-transparent text-sm focus:outline-none placeholder:opacity-55"
          />
          <kbd className="px-1.5 py-0.5 rounded studio-inset border border-[var(--border-subtle)] font-mono-tech text-[10px] opacity-70">ESC</kbd>
          <button type="button" onClick={onClose} className="p-1 studio-ui-radius-sm hover:bg-slate-500/15">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs opacity-65">No matching commands or parts.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className={`w-full text-start px-3 py-2 studio-ui-radius-sm flex items-center justify-between gap-3 transition-colors ${
                  idx === cursorIdx
                    ? 'studio-elevated border border-[var(--accent-primary)]'
                    : 'hover:bg-slate-500/10 border border-transparent'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {item.group === 'Action' && <Command className="w-4 h-4 text-amber-500 shrink-0" />}
                  {item.group === 'Kit Bundle' && <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />}
                  {item.group === 'Template' && <Layers className="w-4 h-4 text-emerald-500 shrink-0" />}
                  {item.group === 'Component' && <Cpu className="w-4 h-4 text-sky-500 shrink-0" />}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">{item.title}</div>
                    <div className="text-[11px] opacity-65 truncate">{item.subtitle}</div>
                  </div>
                </div>
                <span className="font-mono-tech text-[10px] opacity-65 shrink-0 flex items-center gap-1">
                  <Wrench className="w-2.5 h-2.5 opacity-60" /> {item.group}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
