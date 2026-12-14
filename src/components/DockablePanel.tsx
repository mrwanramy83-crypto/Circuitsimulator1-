import React, { useRef } from 'react';
import {
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GripHorizontal,
  Move,
  X,
} from 'lucide-react';
import { tr } from '../data/i18n';
import { DockMode, PanelId, PanelLayoutState, StudioLang } from '../types/studio';

interface DockablePanelProps {
  id: PanelId;
  title: string;
  icon?: React.ReactNode;
  layout: PanelLayoutState;
  lang: StudioLang;
  onUpdateLayout: (id: PanelId, patch: Partial<PanelLayoutState>) => void;
  onClose?: () => void;
  children: React.ReactNode;
  className?: string;
}

export const DockablePanel: React.FC<DockablePanelProps> = ({
  id,
  title,
  icon,
  layout,
  lang,
  onUpdateLayout,
  onClose,
  children,
  className = '',
}) => {
  const dragRef = useRef<{
    kind: 'float' | 'resizeW' | 'resizeH';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  const setDock = (dock: DockMode) => onUpdateLayout(id, { dock, collapsed: false });

  const startPointer = (
    e: React.PointerEvent,
    kind: 'float' | 'resizeW' | 'resizeH'
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      origX: layout.floatX,
      origY: layout.floatY,
      origW: layout.width,
      origH: layout.height,
    };
  };

  const movePointer = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (d.kind === 'float') {
      onUpdateLayout(id, {
        floatX: Math.max(8, Math.min(window.innerWidth - 180, d.origX + dx)),
        floatY: Math.max(52, Math.min(window.innerHeight - 120, d.origY + dy)),
      });
    } else if (d.kind === 'resizeW') {
      const sign = layout.dock === 'right' ? -1 : 1;
      const nextW = Math.max(220, Math.min(520, d.origW + dx * sign));
      onUpdateLayout(id, { width: nextW });
    } else if (d.kind === 'resizeH') {
      const sign = layout.dock === 'bottom' ? -1 : 1;
      const nextH = Math.max(150, Math.min(540, d.origH + dy * sign));
      onUpdateLayout(id, { height: nextH });
    }
  };

  const endPointer = () => {
    dragRef.current = null;
  };

  const headerControls = (
    <div className="flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        title={tr(lang, 'dockLeft')}
        onClick={() => setDock('left')}
        className={`p-1 rounded hover:bg-slate-700/60 ${layout.dock === 'left' ? 'text-amber-400' : 'opacity-65'}`}
      >
        <ArrowLeftToLine className="w-3 h-3" />
      </button>
      <button
        type="button"
        title={tr(lang, 'dockBottom')}
        onClick={() => setDock('bottom')}
        className={`p-1 rounded hover:bg-slate-700/60 ${layout.dock === 'bottom' ? 'text-amber-400' : 'opacity-65'}`}
      >
        <ArrowDownToLine className="w-3 h-3" />
      </button>
      <button
        type="button"
        title={tr(lang, 'dockRight')}
        onClick={() => setDock('right')}
        className={`p-1 rounded hover:bg-slate-700/60 ${layout.dock === 'right' ? 'text-amber-400' : 'opacity-65'}`}
      >
        <ArrowRightToLine className="w-3 h-3" />
      </button>
      <button
        type="button"
        title={tr(lang, 'floatPanel')}
        onClick={() => setDock('float')}
        className={`p-1 rounded hover:bg-slate-700/60 ${layout.dock === 'float' ? 'text-amber-400' : 'opacity-65'}`}
      >
        <Move className="w-3 h-3" />
      </button>
      <button
        type="button"
        title={layout.collapsed ? tr(lang, 'expand') : tr(lang, 'collapse')}
        onClick={() => onUpdateLayout(id, { collapsed: !layout.collapsed })}
        className="p-1 rounded hover:bg-slate-700/60 opacity-75"
      >
        {layout.dock === 'bottom' || layout.dock === 'float' ? (
          layout.collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
        ) : layout.dock === 'left' ? (
          layout.collapsed ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />
        ) : layout.collapsed ? (
          <ChevronLeft className="w-3.5 h-3.5" />
        ) : (
          <ChevronRight className="w-3.5 h-3.5" />
        )}
      </button>
      {onClose && (
        <button
          type="button"
          title={tr(lang, 'close')}
          onClick={onClose}
          className="p-1 rounded hover:bg-slate-700/60 opacity-75"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  // Floating Window Mode
  if (layout.dock === 'float') {
    return (
      <div
        className={`hidden lg:flex fixed z-35 flex-col rounded-xl studio-surface shadow-2xl overflow-hidden ${className}`}
        style={{
          left: layout.floatX,
          top: layout.floatY,
          width: layout.collapsed ? 240 : Math.max(260, layout.width),
          height: layout.collapsed ? 'auto' : Math.min(window.innerHeight - 80, Math.max(220, layout.height)),
        }}
        onPointerMove={movePointer}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
      >
        <div
          onPointerDown={(e) => startPointer(e, 'float')}
          className="flex items-center justify-between gap-2 px-3 py-2 studio-inset border-b border-[var(--border-subtle)] cursor-move select-none"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <GripHorizontal className="w-3.5 h-3.5 opacity-60 shrink-0" />
            {icon}
            <span className="text-xs font-semibold truncate">{title}</span>
          </div>
          {headerControls}
        </div>
        {!layout.collapsed && (
          <div className="flex-1 overflow-y-auto p-2.5">{children}</div>
        )}
        {!layout.collapsed && (
          <div
            onPointerDown={(e) => startPointer(e, 'resizeW')}
            className="absolute right-0 top-10 bottom-2 w-1.5 cursor-ew-resize hover:bg-amber-500/40"
          />
        )}
      </div>
    );
  }

  // Bottom Docked Strip Mode
  if (layout.dock === 'bottom') {
    return (
      <section
        className={`hidden lg:flex flex-col shrink-0 studio-surface border-t border-[var(--border-subtle)] relative ${className}`}
        style={{ height: layout.collapsed ? 38 : Math.max(160, Math.min(440, layout.height)) }}
        onPointerMove={movePointer}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
      >
        {!layout.collapsed && (
          <div
            onPointerDown={(e) => startPointer(e, 'resizeH')}
            className="h-1.5 w-full cursor-ns-resize hover:bg-amber-500/45 transition-colors shrink-0"
          />
        )}
        <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-1.5 min-w-0">
            {icon}
            <span className="text-xs font-semibold truncate">{title}</span>
          </div>
          {headerControls}
        </div>
        {!layout.collapsed && (
          <div className="flex-1 overflow-y-auto p-2.5">{children}</div>
        )}
      </section>
    );
  }

  // Left or Right Docked Sidebar Mode
  if (layout.collapsed) {
    return (
      <aside
        className={`hidden lg:flex flex-col items-center py-2.5 gap-3 w-10 shrink-0 studio-surface ${
          layout.dock === 'left' ? 'border-r' : 'border-l'
        } border-[var(--border-subtle)] ${className}`}
      >
        <button
          type="button"
          title={tr(lang, 'expand')}
          onClick={() => onUpdateLayout(id, { collapsed: false })}
          className="p-1.5 rounded-lg studio-elevated"
        >
          {layout.dock === 'left' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
        {icon}
        <span
          className="text-[11px] font-semibold tracking-wide opacity-75 select-none"
          style={{ writingMode: 'vertical-rl' }}
        >
          {title}
        </span>
      </aside>
    );
  }

  return (
    <aside
      className={`hidden lg:flex flex-col shrink-0 studio-surface h-full overflow-hidden relative ${
        layout.dock === 'left' ? 'border-r' : 'border-l'
      } border-[var(--border-subtle)] ${className}`}
      style={{ width: Math.max(224, Math.min(480, layout.width)) }}
      onPointerMove={movePointer}
      onPointerUp={endPointer}
      onPointerCancel={endPointer}
    >
      <div className="flex items-center justify-between gap-1.5 px-3 py-2 border-b border-[var(--border-subtle)] shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon}
          <span className="text-xs font-semibold truncate">{title}</span>
        </div>
        {headerControls}
      </div>
      <div className="flex-1 overflow-y-auto min-h-0">{children}</div>
      <div
        onPointerDown={(e) => startPointer(e, 'resizeW')}
        className={`absolute top-0 bottom-0 w-1.5 cursor-ew-resize hover:bg-amber-500/40 transition-colors ${
          layout.dock === 'left' ? 'right-0' : 'left-0'
        }`}
      />
    </aside>
  );
};
