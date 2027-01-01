import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Calculator,
  Code2,
  Cog,
  Hammer,
  Radio,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { AiArena3DView } from './AiArena3DView';
import { ImaginedArena3DView } from './robotics/ImaginedArena3DView';
import { McadAssemblyStudio } from './robotics/McadAssemblyStudio';
import { RoboticsStudioBuilder } from './robotics/RoboticsStudioBuilder';
import {
  RoboticsCalculatorsPanel,
  RoboticsSensorsPlayground,
} from './robotics/RoboticsCalculators';
import {
  RoboticsCodeLabPanel,
  RoboticsPidAndIkPanel,
} from './robotics/RoboticsControlLab';
import { PlacedStudioPart } from '../engine/customRobotLibrary';
import { simulateCircuitStep } from '../engine/simulator';
import { CircuitProject, SimulationSnapshot } from '../types/circuit';
import { ColorThemeConfig, StudioLang, StudioTheme } from '../types/studio';

export type UnifiedLabTab = 'studio' | 'mcad' | 'arena' | 'tools';
type ToolSection = 'control' | 'sensors' | 'code' | 'calc';

interface UnifiedRoboticsMcadArenaProps {
  initialTab?: UnifiedLabTab;
  tabNonce?: number;
  lang: StudioLang;
  isLightMode?: boolean;
  accentHex?: string;
  studioTheme?: StudioTheme;
  customColors?: ColorThemeConfig;
  project: CircuitProject;
  snapshot?: SimulationSnapshot;
  simRunning?: boolean;
  onUpdateSensorProps?: (compId: string, patch: Record<string, unknown>) => void;
  onExitToCircuit?: () => void;
}

export const UnifiedRoboticsMcadArena: React.FC<UnifiedRoboticsMcadArenaProps> = ({
  initialTab = 'studio',
  tabNonce = 0,
  lang,
  isLightMode = false,
  accentHex = '#0ea5e9',
  studioTheme,
  customColors,
  project,
  snapshot: externalSnapshot,
  simRunning = true,
  onUpdateSensorProps,
  onExitToCircuit,
}) => {
  const isAr = lang === 'ar';

  const [stageLayout, setStageLayout] = useState<UnifiedLabTab>(initialTab);
  const [toolSection, setToolSection] = useState<ToolSection>('control');
  const [sonarDistCm, setSonarDistCm] = useState(65);
  const [localCompOverrides, setLocalCompOverrides] = useState<Record<string, Record<string, unknown>>>({});
  const [arenaMode, setArenaMode] = useState<'imagined' | 'classic_hil'>('imagined');
  const [studioParts, setStudioParts] = useState<PlacedStudioPart[]>([]);

  useEffect(() => {
    setStageLayout(initialTab);
  }, [initialTab, tabNonce]);

  const effectiveProject = useMemo<CircuitProject>(() => {
    if (onUpdateSensorProps || Object.keys(localCompOverrides).length === 0) return project;
    return {
      ...project,
      components: project.components.map((c) => {
        const patch = localCompOverrides[c.id];
        return patch ? { ...c, props: { ...c.props, ...patch } } : c;
      }),
    };
  }, [project, onUpdateSensorProps, localCompOverrides]);

  const effectiveSnapshot = useMemo<SimulationSnapshot>(() => {
    if (externalSnapshot) return externalSnapshot;
    return simulateCircuitStep({
      components: effectiveProject.components,
      wires: effectiveProject.wires,
      netLabels: effectiveProject.netLabels,
      solderJoints: effectiveProject.solderJoints,
      solderBridges: effectiveProject.solderBridges,
      dualBoard: effectiveProject.dualBoard,
      boardCount: effectiveProject.boardCount,
      bridgePowerRails: effectiveProject.bridgePowerRails,
      protoConfig: effectiveProject.protoConfig,
      trackCuts: effectiveProject.trackCuts,
      autoSolderMode: effectiveProject.autoSolderMode,
      functionGen: effectiveProject.functionGen,
      realWorldPhysics: effectiveProject.realWorldPhysics,
      dtMs: 16,
      prevMemory: {},
      tickCount: 1,
      advanceClocks: true,
      simTimeMs: 0,
    });
  }, [externalSnapshot, effectiveProject]);

  const handleSensorUpdate = useCallback(
    (compId: string, patch: Record<string, unknown>) => {
      if (onUpdateSensorProps) onUpdateSensorProps(compId, patch);
      else
        setLocalCompOverrides((prev) => ({
          ...prev,
          [compId]: { ...(prev[compId] ?? {}), ...patch },
        }));
    },
    [onUpdateSensorProps]
  );

  const toolItems: Array<{ id: ToolSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'control', label: 'PID / IK', icon: Sliders },
    { id: 'sensors', label: isAr ? 'الحساسات' : 'Sensors', icon: Radio },
    { id: 'code', label: isAr ? 'البرمجة' : 'Code', icon: Code2 },
    { id: 'calc', label: isAr ? 'حاسبات' : 'Calculators', icon: Calculator },
  ];

  return (
    <div className="w-full h-full flex-1 flex flex-col min-h-0 studio-canvas overflow-hidden">
      {/* Unified Command Header */}
      <header className="h-11 sm:h-12 px-2 sm:px-4 border-b border-[var(--border-subtle)] studio-surface flex items-center justify-between gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 pe-1.5 sm:pe-2 border-e border-[var(--border-subtle)]">
            <Bot className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <span className="hidden md:inline text-xs font-bold text-[var(--text-primary)] whitespace-nowrap">
              {isAr ? 'مختبر الروبوتات والساحة 3D' : 'Robotics & 3D Arena'}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {([
              ['studio', isAr ? 'الاستوديو' : 'Studio', Hammer],
              ['mcad', isAr ? 'MCAD' : 'MCAD', Cog],
              ['arena', isAr ? 'الساحة 3D' : 'Arena', Sparkles],
              ['tools', isAr ? 'أدوات' : 'Tools', Calculator],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStageLayout(id)}
                className={`px-2 sm:px-2.5 py-1.5 studio-ui-radius-sm text-[11px] sm:text-[11.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                  stageLayout === id
                    ? 'studio-accent-btn font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onExitToCircuit && (
            <button
              type="button"
              onClick={onExitToCircuit}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] text-[11px] sm:text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)] whitespace-nowrap"
            >
              <span className="hidden sm:inline">{isAr ? 'استوديو الدارات' : 'Circuit Studio'}</span>
              <span className="sm:hidden">{isAr ? 'الدارات' : 'Circuits'}</span>
              <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
            </button>
          )}
        </div>
      </header>

      {/* Main Active Stage */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 relative overflow-hidden">
          {stageLayout === 'studio' && (
            <RoboticsStudioBuilder
              lang={lang}
              parts={studioParts}
              showEdges={true}
              studioBackdrop="cad-light"
              isLightBg={isLightMode}
              accentHex={accentHex}
              onChangeParts={setStudioParts}
              onSendToArena={() => {
                setArenaMode('imagined');
                setStageLayout('arena');
              }}
            />
          )}

          {stageLayout === 'mcad' && (
            <McadAssemblyStudio
              lang={lang}
              isLightBg={isLightMode}
              accentHex={accentHex}
            />
          )}

          {stageLayout === 'arena' && (
            <div className="relative w-full h-full overflow-hidden">
              {arenaMode === 'imagined' ? (
                <ImaginedArena3DView
                  lang={lang}
                  accentHex={accentHex}
                  studioParts={studioParts}
                  defaultActor={studioParts.length > 0 ? 'studio_custom' : 'lite_rover'}
                  onOpenClassicHil={() => setArenaMode('classic_hil')}
                />
              ) : (
                <>
                  <AiArena3DView
                    project={effectiveProject}
                    snapshot={effectiveSnapshot}
                    simRunning={simRunning}
                    lang={lang}
                    studioTheme={studioTheme}
                    customColors={customColors}
                    onUpdateSensorProps={handleSensorUpdate}
                    onExitArena={onExitToCircuit}
                  />
                  <button
                    type="button"
                    onClick={() => setArenaMode('imagined')}
                    className="absolute top-3 start-3 z-20 inline-flex items-center gap-1.5 px-3 py-1.5 studio-accent-btn studio-ui-radius-sm text-xs font-semibold shadow-lg"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{isAr ? 'العودة لساحة التخيل (Prompt)' : 'Back to Prompt World'}</span>
                  </button>
                </>
              )}
            </div>
          )}

          {stageLayout === 'tools' && (
            <div className="w-full h-full flex flex-col overflow-hidden studio-surface">
              <nav className="flex items-center gap-1 px-4 py-2.5 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar shrink-0">
                {toolItems.map((it) => {
                  const Icon = it.icon;
                  const active = toolSection === it.id;
                  return (
                    <button
                      key={it.id}
                      type="button"
                      onClick={() => setToolSection(it.id)}
                      className={`px-3 py-1.5 studio-ui-radius-sm text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                        active
                          ? 'studio-accent-btn font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{it.label}</span>
                    </button>
                  );
                })}
              </nav>
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-3xl w-full mx-auto">
                {toolSection === 'control' && (
                  <RoboticsPidAndIkPanel
                    lang={lang}
                    onApplyArmAngles={() => {}}
                  />
                )}
                {toolSection === 'sensors' && (
                  <RoboticsSensorsPlayground
                    lang={lang}
                    sonarDistCm={sonarDistCm}
                    onChangeSonarDist={setSonarDistCm}
                    onSetServoAngle={() => {}}
                  />
                )}
                {toolSection === 'code' && (
                  <RoboticsCodeLabPanel
                    lang={lang}
                    sonarDistCm={sonarDistCm}
                    onSetJoint={() => {}}
                    onHome={() => {}}
                    onSetDrive={() => {}}
                  />
                )}
                {toolSection === 'calc' && <RoboticsCalculatorsPanel lang={lang} />}
              </div>
            </div>
          )}
        </div>

        {/* Minimal Status Footer */}
        <footer className="h-8 px-3 border-t border-[var(--border-subtle)] studio-surface flex items-center justify-between gap-4 text-[11px] font-mono-tech text-[var(--text-muted)] shrink-0 overflow-x-auto no-scrollbar">
          <span>
            <strong className="text-[var(--text-primary)]">STUDIO:</strong> {studioParts.length}{' '}
            {isAr ? 'قطع' : 'parts'}
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <span className="truncate max-w-[180px]">{effectiveProject.name}</span>
            <span>·</span>
            <span>
              {effectiveProject.components.length} {isAr ? 'مكونات' : 'parts'} / {effectiveProject.wires.length}{' '}
              {isAr ? 'أسلاك' : 'wires'}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
};
