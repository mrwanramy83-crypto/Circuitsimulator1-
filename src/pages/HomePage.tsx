import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Box,
  Camera,
  CircuitBoard,
  Cpu,
  Flame,
  FolderOpen,
  Layers,
  Play,
  Sparkles,
} from 'lucide-react';
import { Breadboard3DCanvas } from '../components/Breadboard3DCanvas';
import { tr } from '../data/i18n';
import { STARTER_TEMPLATES, TEMPLATE_555_BLINK, TEMPLATE_ROBOT_OBSTACLE_CAR } from '../data/templates';
import { simulateCircuitStep } from '../engine/simulator';
import { CircuitProject, ICInternalMemory, ToolMode } from '../types/circuit';
import { StudioLang, StudioPage, StudioProfile } from '../types/studio';

interface HomePageProps {
  lang: StudioLang;
  profile: StudioProfile;
  onNavigate: (page: StudioPage) => void;
  onOpenProject: (proj: CircuitProject, workspaceMode?: '3d' | 'solder' | 'arena' | 'pcb') => void;
}

const NOOP = () => undefined;

export const HomePage: React.FC<HomePageProps> = ({
  lang,
  profile,
  onNavigate,
  onOpenProject,
}) => {
  const [heroIdx, setHeroIdx] = useState(0);
  const heroProjects = useMemo(
    () => [TEMPLATE_ROBOT_OBSTACLE_CAR, TEMPLATE_555_BLINK],
    []
  );
  const activeProj = heroProjects[heroIdx];
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 350);
    return () => window.clearInterval(id);
  }, []);

  const heroSnapshot = useMemo(() => {
    const mem: Record<string, ICInternalMemory> = {};
    return simulateCircuitStep({
      components: activeProj.components,
      wires: activeProj.wires,
      dualBoard: activeProj.dualBoard,
      boardCount: activeProj.boardCount,
      bridgePowerRails: activeProj.bridgePowerRails,
      protoConfig: activeProj.protoConfig,
      autoSolderMode: true,
      dtMs: 60,
      prevMemory: mem,
      tickCount: tick + 1,
      advanceClocks: true,
      simTimeMs: tick * 60,
    });
  }, [activeProj, tick]);

  const capabilities = [
    {
      icon: Flame,
      title: '3D Soldering & Perma-Proto',
      desc: 'Flip boards (B), solder 830/400/170 Perma-Proto & BusBoards, reflow SMD pads with hot air, or sever stripboard tracks.',
      color: 'text-orange-400',
    },
    {
      icon: Box,
      title: 'AI 3D Physics Digital Twin',
      desc: 'Auto-analyze Arduino code & hardware kits to spawn live 3D obstacle courses, smart greenhouses, or CNC gantries.',
      color: 'text-cyan-400',
    },
    {
      icon: CircuitBoard,
      title: '2-Layer PCB & Gerber CAD',
      desc: 'Auto-route traces, ground copper pours, IPC-2221 ampacity, DRC verification, Gerber ZIP, and 1:1 toner-transfer PDF.',
      color: 'text-emerald-400',
    },
    {
      icon: Camera,
      title: 'AI Board Scanner & Circuit Math',
      desc: 'Reconstruct real breadboard photos, derive KCL/KVL & Thevenin equivalents, extract K-Maps, and link USB Arduinos.',
      color: 'text-amber-400',
    },
  ];

  const noopSelect: (id: string | null) => void = NOOP;
  const noopTool: ToolMode = 'select';

  return (
    <div className="flex-1 overflow-y-auto studio-inset">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-12">
        {/* Hero Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg studio-surface border border-[var(--border-subtle)] text-xs font-medium text-[var(--accent-primary)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Real-Time 3D Electronics &amp; Robotics Studio</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight">
              Design, Solder &amp; Simulate Hardware in Live 3D
            </h1>

            <p className="text-sm sm:text-base opacity-80 leading-relaxed max-w-xl">
              Prototype on solderless breadboards, gold Perma-Proto PCBs, and 2-layer boards. Write Arduino C++ firmware, probe real-time signals, and test autonomous builds in a 3D physics world.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('studio')}
                className="px-5 py-3 rounded-xl studio-accent-btn font-semibold text-sm flex items-center gap-2 shadow-lg"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{tr(lang, 'openStudio')}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onOpenProject(TEMPLATE_ROBOT_OBSTACLE_CAR, 'arena')}
                className="px-4 py-3 rounded-xl studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] font-semibold text-sm flex items-center gap-2"
              >
                <Box className="w-4 h-4 text-[var(--accent-primary)]" />
                <span>{tr(lang, 'testIn3dWorld')}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="px-4 py-3 rounded-xl studio-elevated border border-[var(--border-subtle)] font-medium text-sm flex items-center gap-2"
              >
                <FolderOpen className="w-4 h-4 opacity-80" />
                <span>{tr(lang, 'projects')}</span>
              </button>
            </div>
          </div>

          {/* Live 3D Hardware Preview */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] studio-surface shadow-2xl">
              <div className="h-[340px] sm:h-[400px] relative">
                <Breadboard3DCanvas
                  dualBoard={Boolean(activeProj.dualBoard)}
                  boardCount={activeProj.boardCount}
                  mergedBoards={activeProj.mergedBoards}
                  bridgePowerRails={activeProj.bridgePowerRails}
                  protoConfig={activeProj.protoConfig}
                  studioTheme={profile.theme}
                  customColors={profile.customColors}
                  ambientIntensity={profile.viewport.ambientIntensity}
                  shadowQuality="medium"
                  autoSolderMode
                  components={activeProj.components}
                  wires={activeProj.wires}
                  netLabels={activeProj.netLabels}
                  snapshot={heroSnapshot}
                  toolMode={noopTool}
                  activeWireColor="#EF4444"
                  busWidth={4}
                  pendingPlaceType={null}
                  selectedId={null}
                  probedHole={null}
                  highlightedNetId={null}
                  onSelect={noopSelect}
                  onAddWire={NOOP}
                  onAddBus={NOOP}
                  onDeleteWire={NOOP}
                  onUpdateWire={NOOP}
                  onPlaceComponent={NOOP}
                  onMoveComponent={NOOP}
                  onUpdateCompProps={NOOP}
                  onDeleteComponent={NOOP}
                  onToggleComponentInteraction={NOOP}
                  onProbeHole={NOOP}
                  onHighlightNet={NOOP}
                  onCancelPlace={NOOP}
                />
              </div>

              <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Cpu className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <span className="font-semibold truncate">{activeProj.name}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {heroProjects.map((hp, i) => (
                    <button
                      key={hp.name}
                      type="button"
                      onClick={() => setHeroIdx(i)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium ${
                        heroIdx === i ? 'studio-accent-btn font-semibold' : 'studio-elevated border border-[var(--border-subtle)]'
                      }`}
                    >
                      {i === 0 ? 'Robot Kit' : '555 Timer'}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onOpenProject(activeProj, '3d')}
                    className="px-2.5 py-1 rounded-md studio-accent-btn text-[11px] font-semibold"
                  >
                    Open in Studio
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {capabilities.map((cap) => {
            const Icon = cap.icon;
            return (
              <div key={cap.title} className="rounded-2xl studio-surface border border-[var(--border-subtle)] p-4 space-y-2">
                <div className="w-9 h-9 rounded-xl studio-inset border border-[var(--border-subtle)] flex items-center justify-center">
                  <Icon className={`w-4.5 h-4.5 ${cap.color}`} />
                </div>
                <h3 className="text-sm font-semibold">{cap.title}</h3>
                <p className="text-xs opacity-75 leading-relaxed">{cap.desc}</p>
              </div>
            );
          })}
        </section>

        {/* Quick-Start Circuits */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-500" />
              <h2 className="text-base font-semibold">Starter Circuits &amp; Arduino Kits</h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('templates')}
              className="text-xs font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-1"
            >
              <span>Browse All Templates</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {STARTER_TEMPLATES.slice(0, 4).map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onOpenProject(tpl.project, '3d')}
                className="text-left rounded-2xl studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] p-4 space-y-2 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-mono-tech text-[var(--accent-primary)] font-semibold">{tpl.category}</span>
                  <span className="text-[10px] font-mono-tech opacity-70">{tpl.difficulty}</span>
                </div>
                <div className="text-sm font-semibold leading-snug">{tpl.title}</div>
                <p className="text-xs opacity-70 line-clamp-2">{tpl.subtitle}</p>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
