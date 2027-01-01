import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Activity,
  Award,
  BookOpen,
  Box,
  Cable,
  CircuitBoard,
  Clock,
  Code2,
  Cpu,
  Flame,
  FlipVertical2,
  GitFork,
  ListChecks,
  MousePointer2,
  Network,
  OctagonAlert,
  PanelRight,
  Pin,
  Play,
  Redo2,
  RotateCw,
  Save,
  Scissors,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  StepForward,
  Table2,
  Tag,
  Trash2,
  Undo2,
  Wand2,
  Waves,
  Workflow,
  Wrench,
  Zap,
  Bot,
  Bookmark,
  ChevronDown,
  FolderCode,
  LayoutGrid,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AiCircuitBar, AiGeneratedCircuitPayload } from './AiCircuitBar';
import { BomTableView } from './BomTableView';
import { BottomInstrumentsDrawer } from './BottomInstrumentsDrawer';
import { Breadboard3DCanvas, CameraSnapshot } from './Breadboard3DCanvas';
import { BreadboardCanvas } from './BreadboardCanvas';
import { ChallengesPanel } from './ChallengesPanel';
import { ChatTutorTab } from './ChatTutorTab';
import { ComponentDrawer } from './ComponentDrawer';
import { ComponentInspector } from './ComponentInspector';
import { FilesHubTab } from './FilesHubTab';
import { HealthDiagnosticsPanel } from './HealthDiagnosticsPanel';
import { LogicProbePanel } from './LogicProbePanel';
import { McuEditorModal } from './McuEditorModal';
import { OscilloscopeBottomSheet } from './OscilloscopeBottomSheet';
import { PcbView } from './PcbView';
import { UnifiedRoboticsMcadArena } from './UnifiedRoboticsMcadArena';
import { RightStudioDrawer, RightStudioTab } from './RightStudioDrawer';
import { SchematicView } from './SchematicView';
import { ShareExportModal } from './ShareExportModal';
import { PerfboardConverterModal } from './StudioExtraModals';
import { CustomIcCreatorModal, SaveModuleModal } from './StudioModals';
import { TutorialOverlay, TutorialPickerModal } from './TutorialOverlay';
import { evaluateSolderQuality } from './three/solderingRig3D';
import { loadAiAdapterConfig, saveAiAdapterConfig, UniversalAiConfig } from '../types/aiAdapter';
import { COMPONENT_CATALOG, PROTOBOARD_VARIANTS, WIRE_COLORS } from '../data/components';
import {
  CIRCUIT_CHALLENGES,
  ChallengeTracker,
  createEmptyChallengeTracker,
} from '../data/challenges';
import { tr } from '../data/i18n';
import { KitBundleSpec } from '../data/kitCatalog';
import { TEMPLATE_EMPTY } from '../data/templates';
import { TUTORIAL_TRACKS, TutorialStep, TutorialTrack, TutorialWireSpec } from '../data/tutorials';
import {
  computeBusWirePairs,
  computePinHoles,
  findFreeComponentAnchor,
  getBoardCount,
  getHoleCoords,
  getNextRotation,
  makeRailHole,
  makeStripHole,
  makeWorkspaceAnchor,
  normalizeAnchorForPlacement,
  parseHoleId,
  parseWorkspaceAnchor,
  PROTO_SIZE_PRESETS,
  resolveBoardConfig,
} from '../engine/breadboard';
import { generateBreadboardGuideFromProject } from '../engine/blueprintEngine';
import { CollabClient } from '../engine/collabClient';
import { DEFAULT_ARDUINO_SKETCH, DEFAULT_MCU_BLOCKS } from '../engine/mcuEngine';
import { PngExportResult } from '../engine/shareExport';
import { simulateExtendedCircuitStep } from '../engine/proteusPartsSim';
import { circuitAudio, StudioAudioPrefs } from '../engine/soundEffects';
import { circuitHaptics } from '../engine/haptics';
import { evaluateTutorialStep, runTruthTableGrader, TruthTableGradeResult } from '../engine/tutorialEngine';
import { LearningProgressState } from '../engine/progressStore';
import type { MaroLiveEvent } from './MaroGuideWidget';
import {
  BoardStyle,
  BreadboardComponent,
  CircuitProject,
  ComponentType,
  FunctionGenConfig,
  ICInternalMemory,
  PcbDesign,
  ProtoBoardConfig,
  ProtoBoardSize,
  ScopeSample,
  SerialLogEntry,
  SimulationSnapshot,
  SolderJoint,
  SolderSubMode,
  ToolMode,
  TrackCut,
  Wire,
} from '../types/circuit';
import {
  CollabAnnotation,
  CollabChatMessage,
  CollabParticipantView,
  CustomIcDefinition,
  CustomModuleDefinition,
  isLightColor,
  matchesKeybinding,
  PrimaryDockTab,
  StudioProfile,
  StudioWorkspaceMode,
  VersionSnapshot,
} from '../types/studio';

function cloneProject(p: CircuitProject): CircuitProject {
  return JSON.parse(JSON.stringify(p)) as CircuitProject;
}

function formatSimClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const SINGLE_INSTANCE_PROBES = new Set<ComponentType>([
  'SCOPE_CH1',
  'SCOPE_CH2',
  'LOGIC_CH0',
  'LOGIC_CH1',
  'LOGIC_CH2',
  'LOGIC_CH3',
  'DMM_POS',
  'DMM_NEG',
]);

interface StudioWorkspaceProps {
  projectId: string;
  initialProject: CircuitProject;
  projectLoadNonce: number;
  initialWorkspaceMode: StudioWorkspaceMode;
  workspaceModeNonce: number;
  studioProfile: StudioProfile;
  openedFromShareLink: boolean;
  onDismissShareBanner: () => void;
  onUpdateProfile: (patch: Partial<StudioProfile>) => void;
  onOpenThemeCustomizer: () => void;
  onOpenCommandPalette: () => void;
  onSaveProjectToDashboard: (proj: CircuitProject, thumbnailDataUrl?: string) => void;
  onOpenMyProjects?: () => void;
  progress?: LearningProgressState;
  onMissionEvent?: (ev: Omit<MaroLiveEvent, 'nonce'>) => void;
  onMissionCompleted?: (trackId: string) => void;
  onTruthTablePassed?: (trackId: string) => void;
  cameraGetterRef: React.MutableRefObject<(() => CameraSnapshot | null) | null>;
  externalCameraPreset: { position: [number, number, number]; target: [number, number, number]; nonce: number } | null;
  onSetExternalCameraPreset: (preset: { position: [number, number, number]; target: [number, number, number]; nonce: number } | null) => void;
  pendingQuickPlaceType?: ComponentType | null;
  onClearQuickPlace?: () => void;
  initialDynamicTutorial?: TutorialTrack | null;
  onConsumePendingBuilderExtras?: () => void;
  onOpenBuilderWithProject?: (proj: CircuitProject) => void;
  onOpenBuilderWithPrompt?: (prompt: string) => void;
}

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  projectId,
  initialProject,
  projectLoadNonce,
  initialWorkspaceMode,
  workspaceModeNonce,
  studioProfile,
  openedFromShareLink,
  onDismissShareBanner,
  onUpdateProfile,
  onOpenThemeCustomizer,
  onOpenCommandPalette,
  onSaveProjectToDashboard,
  onOpenMyProjects,
  progress,
  onMissionEvent,
  onMissionCompleted,
  onTruthTablePassed,
  cameraGetterRef,
  externalCameraPreset,
  onSetExternalCameraPreset,
  pendingQuickPlaceType,
  onClearQuickPlace,
  initialDynamicTutorial,
  onConsumePendingBuilderExtras,
  onOpenBuilderWithProject,
  onOpenBuilderWithPrompt,
}) => {
  const lang = studioProfile.lang;
  const [project, setProject] = useState<CircuitProject>(() => cloneProject(initialProject));
  const [history, setHistory] = useState<CircuitProject[]>([]);
  const [redoStack, setRedoStack] = useState<CircuitProject[]>([]);

  const [primaryTab, setPrimaryTab] = useState<PrimaryDockTab>('studio');
  const [workspaceMode, setWorkspaceMode] = useState<StudioWorkspaceMode>(initialWorkspaceMode);
  const [aiConfig, setAiConfig] = useState<UniversalAiConfig>(() => loadAiAdapterConfig());
  const [isRunning, setIsRunning] = useState(true);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeWireColor, setActiveWireColor] = useState<string>(WIRE_COLORS[0].hex);
  const [draggingLibraryType, setDraggingLibraryType] = useState<ComponentType | null>(null);
  useEffect(() => {
    if (!draggingLibraryType) return;
    const clear = () => setDraggingLibraryType(null);
    window.addEventListener('dragend', clear);
    window.addEventListener('drop', clear);
    return () => {
      window.removeEventListener('dragend', clear);
      window.removeEventListener('drop', clear);
    };
  }, [draggingLibraryType]);
  const [activeNetLabelName, setActiveNetLabelName] = useState<string>('CLK');
  const [busWidth, setBusWidth] = useState<number>(4);
  const [solderSubMode, setSolderSubMode] = useState<SolderSubMode>('joint');
  const [solderTempC, setSolderTempC] = useState<number>(350);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [showViewsMenu, setShowViewsMenu] = useState(false);
  const [showCheckpoints, setShowCheckpoints] = useState(false);
  const [checkpointLabel, setCheckpointLabel] = useState('');
  const [dismissedAlertSig, setDismissedAlertSig] = useState<string | null>(null);
  const [autoWireColor, setAutoWireColor] = useState<boolean>(() => {
    try {
      return localStorage.getItem('marolab_auto_wire_color') !== '0';
    } catch {
      return true;
    }
  });
  const [checkpoints, setCheckpoints] = useState<
    Array<{ id: string; label: string; createdAt: number; project: CircuitProject }>
  >(() => {
    try {
      const raw = localStorage.getItem(`marolab_checkpoints_${projectId || 'default'}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [pendingPlaceType, setPendingPlaceType] = useState<ComponentType | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [probedHole, setProbedHole] = useState<string | null>(null);
  const [highlightedNetId, setHighlightedNetId] = useState<string | null>(null);

  const [leftDrawerOpen, setLeftDrawerOpen] = useState(true);
  const [rightDrawerOpen, setRightDrawerOpen] = useState(false);
  const [rightTab, setRightTab] = useState<RightStudioTab>('properties');
  const [bottomLabOpen, setBottomLabOpen] = useState(false);
  const [scopeSheetOpen, setScopeSheetOpen] = useState(false);
  const [scopeVirtualCh1Hole, setScopeVirtualCh1Hole] = useState<string | null>(null);
  const [scopeVirtualCh2Hole, setScopeVirtualCh2Hole] = useState<string | null>(null);
  const [pendingScopePickCh, setPendingScopePickCh] = useState<1 | 2 | null>(null);
  const [mobilePartsOpen, setMobilePartsOpen] = useState(false);
  const [simTimeDisplayMs, setSimTimeDisplayMs] = useState(0);

  const [wireVoltageOverlay, setWireVoltageOverlay] = useState(false);
  const [currentFlowOverlay, setCurrentFlowOverlay] = useState(false);
  const [thermalHeatmap, setThermalHeatmap] = useState(false);
  const [isBoardFlipped, setIsBoardFlipped] = useState(false);
  const [boardHolder, setBoardHolder] = useState(true);
  const [audioPrefs, setAudioPrefs] = useState<StudioAudioPrefs>(() => circuitAudio.getPrefs());

  useEffect(() => {
    return circuitAudio.subscribe((next) => setAudioPrefs(next));
  }, []);

  const [scopePaused, setScopePaused] = useState(false);
  const [scopeSamples, setScopeSamples] = useState<ScopeSample[]>([]);
  const [serialLogs, setSerialLogs] = useState<SerialLogEntry[]>([]);
  const [funcGen, setFuncGen] = useState<FunctionGenConfig>({
    enabled: false,
    targetHole: '0:E5',
    waveform: 'sine',
    frequencyHz: 2,
    amplitudeV: 2.5,
    offsetV: 2.5,
  });

  // Modals
  const [showAiBar, setShowAiBar] = useState(false);
  const [showPerfConverter, setShowPerfConverter] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showHealthModal, setShowHealthModal] = useState(false);
  const [showChallenges, setShowChallenges] = useState(false);
  const [showTutorialPicker, setShowTutorialPicker] = useState(false);
  const [showCustomIcModal, setShowCustomIcModal] = useState(false);
  const [showSaveModuleModal, setShowSaveModuleModal] = useState(false);
  const [showSaveProjectModal, setShowSaveProjectModal] = useState(false);
  const [saveProjectTitle, setSaveProjectTitle] = useState('');
  const [mcuEditorCompId, setMcuEditorCompId] = useState<string | null>(null);

  const [dynamicTutorial, setDynamicTutorial] = useState<TutorialTrack | null>(null);
  const [activeTutorialId, setActiveTutorialId] = useState<TutorialTrack['id'] | null>(null);
  const [tutorialStepIdx, setTutorialStepIdx] = useState(0);
  const [tutorialFocusNonce, setTutorialFocusNonce] = useState(0);
  const [truthTableResult, setTruthTableResult] = useState<TruthTableGradeResult | null>(null);
  const prevStepDoneKeyRef = useRef<string | null>(null);
  const celebratedMissionRef = useRef<string | null>(null);
  const activeTutorialStepRef = useRef<TutorialStep | null>(null);
  const [activeChallengeId, setActiveChallengeId] = useState(CIRCUIT_CHALLENGES[1].id);
  const [completedChallengeIds, setCompletedChallengeIds] = useState<string[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Collaboration & Diff state
  const collabClientRef = useRef<CollabClient | null>(null);
  const [collabConnected, setCollabConnected] = useState(false);
  const [collabTransport, setCollabTransport] = useState<'ws' | 'local'>('local');
  const [collabRoomId, setCollabRoomId] = useState('protolab-bench-1');
  const [collabUserName, setCollabUserName] = useState('Engineer');
  const [collabPeers, setCollabPeers] = useState<CollabParticipantView[]>([]);
  const [chatMessages, setChatMessages] = useState<CollabChatMessage[]>([]);
  const [annotations, setAnnotations] = useState<CollabAnnotation[]>([]);
  const [diffSnapshot, setDiffSnapshot] = useState<VersionSnapshot | null>(null);

  const icMemoryRef = useRef<Record<string, ICInternalMemory>>({});
  const tickCountRef = useRef(0);
  const simTimeRef = useRef(0);
  const challengeTrackerRef = useRef<ChallengeTracker>(createEmptyChallengeTracker());
  const pngExporterRef = useRef<((targetLongEdgePx?: number) => Promise<PngExportResult>) | null>(null);
  const sceneRootGetterRef = useRef<(() => THREE.Group | null) | null>(null);

  const boardCount = getBoardCount(project.boardCount ?? project.dualBoard);
  const mergedBoards = Boolean(project.mergedBoards);
  const bridgePowerRails = Boolean(project.bridgePowerRails);
  const protoConfig: ProtoBoardConfig = useMemo(
    () =>
      project.protoConfig ?? {
        ...(PROTOBOARD_VARIANTS.find(
          (v) => v.variant === ((project.boardStyle ?? 'breadboard') === 'solderboard' ? 'perma_400' : 'breadboard')
        )?.defaultConfig ?? PROTOBOARD_VARIANTS[0].defaultConfig),
      },
    [project.protoConfig, project.boardStyle]
  );
  const boardStyle: BoardStyle = protoConfig.variant === 'breadboard' ? 'breadboard' : 'solderboard';
  const trackCuts = project.trackCuts ?? [];
  const netLabels = project.netLabels ?? [];
  const solderJoints = project.solderJoints ?? [];
  const solderBridges = project.solderBridges ?? [];

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() =>
    simulateExtendedCircuitStep({
      components: initialProject.components,
      wires: initialProject.wires,
      netLabels: initialProject.netLabels,
      solderJoints: initialProject.solderJoints,
      solderBridges: initialProject.solderBridges,
      dualBoard: initialProject.dualBoard,
      boardCount: getBoardCount(initialProject.boardCount ?? initialProject.dualBoard),
      bridgePowerRails: Boolean(initialProject.bridgePowerRails),
      protoConfig: initialProject.protoConfig,
      trackCuts: initialProject.trackCuts,
      autoSolderMode: initialProject.autoSolderMode,
      dtMs: 25,
      prevMemory: {},
      tickCount: 0,
      advanceClocks: false,
      simTimeMs: 0,
    })
  );

  // Reload project when parent loads a saved project / template / kit
  useEffect(() => {
    setProject(cloneProject(initialProject));
    setHistory([]);
    setRedoStack([]);
    setSelectedId(null);
    setProbedHole(null);
    setHighlightedNetId(null);
    setScopeSamples([]);
    setScopeVirtualCh1Hole(null);
    setScopeVirtualCh2Hole(null);
    setSerialLogs([]);
    simTimeRef.current = 0;
    setSimTimeDisplayMs(0);
    icMemoryRef.current = {};
    challengeTrackerRef.current = createEmptyChallengeTracker();
    setDiffSnapshot(null);
    setIsBoardFlipped(false);
    savedBreadboardBeforeSolderRef.current = null;
    enteredSolderFromBreadboardRef.current = false;
  }, [projectLoadNonce]);

  useEffect(() => {
    setWorkspaceMode(initialWorkspaceMode);
    if (initialWorkspaceMode === 'solder') {
      setToolMode('solder');
    }
  }, [workspaceModeNonce, initialWorkspaceMode]);

  // Apply dynamic guided tutorial handed off from AI Hardware Builder
  useEffect(() => {
    if (!initialDynamicTutorial) return;
    setDynamicTutorial(initialDynamicTutorial);
    setActiveTutorialId(initialDynamicTutorial.id);
    setTutorialStepIdx(0);
    setTutorialFocusNonce((n) => n + 1);
    onConsumePendingBuilderExtras?.();
  }, [initialDynamicTutorial, onConsumePendingBuilderExtras]);

  const prevWorkspaceModeRef = useRef<StudioWorkspaceMode>(initialWorkspaceMode);
  const savedBreadboardBeforeSolderRef = useRef<ProtoBoardConfig | null>(null);
  const enteredSolderFromBreadboardRef = useRef(false);

  // Enforce solderable boards in Solder Mode AND restore the breadboard when returning to 3D / 2D breadboard mode
  useEffect(() => {
    const prevMode = prevWorkspaceModeRef.current;
    prevWorkspaceModeRef.current = workspaceMode;

    if (workspaceMode === 'solder') {
      const curProj = projectRef.current;
      const isCurrentlyBreadboard =
        !curProj.protoConfig ||
        curProj.protoConfig.variant === 'breadboard' ||
        curProj.boardStyle !== 'solderboard';

      if (prevMode !== 'solder' && isCurrentlyBreadboard) {
        const bbDefault =
          PROTOBOARD_VARIANTS.find((v) => v.variant === 'breadboard')?.defaultConfig ??
          PROTOBOARD_VARIANTS[0].defaultConfig;
        savedBreadboardBeforeSolderRef.current = curProj.protoConfig
          ? { ...curProj.protoConfig }
          : { ...bbDefault };
        enteredSolderFromBreadboardRef.current = true;
      }

      if (curProj.protoConfig && curProj.protoConfig.variant !== 'breadboard' && curProj.boardStyle === 'solderboard') {
        return;
      }
      const preferCombo = curProj.components.length === 0 && curProj.wires.length === 0;
      const targetVariant = preferCombo ? 'phenolic_breadboard' : 'perma_proto';
      const solderPreset =
        PROTOBOARD_VARIANTS.find((v) => v.variant === targetVariant)?.defaultConfig ??
        PROTOBOARD_VARIANTS.find((v) => v.variant !== 'breadboard')?.defaultConfig;
      if (!solderPreset) return;
      setProject((prev) => {
        if (prev.protoConfig && prev.protoConfig.variant !== 'breadboard' && prev.boardStyle === 'solderboard') {
          return prev;
        }
        const nextCfg = { ...solderPreset };
        const updatedComps = prev.components.map((c) => ({
          ...c,
          pinHoles: computePinHoles(c.type, c.anchorHole, c.props, c.id, nextCfg, 'solderboard') ?? c.pinHoles,
        }));
        return {
          ...prev,
          boardStyle: 'solderboard',
          protoConfig: nextCfg,
          components: updatedComps,
        };
      });
      setToastMsg(
        lang === 'ar'
          ? preferCombo
            ? 'تم فتح لوحة اللحام الفينولية 9×15 سم في وضع اللحام'
            : 'وضع اللحام يدعم اللوحات القابلة للحام فقط — تم التحويل إلى Perma-Proto'
          : preferCombo
          ? 'Solder Mode active — Phenolic 9×15 cm solder board ready'
          : 'Solder Mode uses solderable boards only — switched to Perma-Proto PCB'
      );
      return;
    }

    // Leaving Solder Mode or returning to 3D / 2D breadboard view
    if (prevMode === 'solder') {
      setIsBoardFlipped(false);
      setToolMode((t) => (t === 'solder' || t === 'track_cut' ? 'select' : t));
    }

    if (
      (workspaceMode === '3d' || workspaceMode === '2d') &&
      (enteredSolderFromBreadboardRef.current || prevMode === 'solder')
    ) {
      const bbPreset =
        savedBreadboardBeforeSolderRef.current ??
        PROTOBOARD_VARIANTS.find((v) => v.variant === 'breadboard')?.defaultConfig ??
        PROTOBOARD_VARIANTS[0].defaultConfig;

      const shouldRestore =
        enteredSolderFromBreadboardRef.current ||
        prevMode === 'solder';

      if (shouldRestore) {
        enteredSolderFromBreadboardRef.current = false;
        savedBreadboardBeforeSolderRef.current = null;

        setProject((prev) => {
          if (
            prev.boardStyle === 'breadboard' &&
            (!prev.protoConfig || prev.protoConfig.variant === 'breadboard')
          ) {
            return prev;
          }
          const nextCfg = { ...bbPreset };
          const updatedComps = prev.components.map((c) => ({
            ...c,
            pinHoles:
              computePinHoles(c.type, c.anchorHole, c.props, c.id, nextCfg, 'breadboard') ??
              c.pinHoles,
          }));
          return {
            ...prev,
            boardStyle: 'breadboard',
            protoConfig: nextCfg,
            components: updatedComps,
          };
        });

        onSetExternalCameraPreset({
          position: [0.01, 16.5, 11.5],
          target: [0, 0.25, 0],
          nonce: Date.now(),
        });
      }
    }
  }, [workspaceMode, lang, onSetExternalCameraPreset]);

  useEffect(() => {
    if (pendingQuickPlaceType) {
      setPendingPlaceType(pendingQuickPlaceType);
      setToolMode('place');
      if (workspaceMode !== '3d' && workspaceMode !== 'solder' && workspaceMode !== 'schematic' && workspaceMode !== '2d') {
        setWorkspaceMode('3d');
      }
      onClearQuickPlace?.();
    }
  }, [pendingQuickPlaceType, workspaceMode, onClearQuickPlace]);

  // Cleanup Collab client on unmount
  useEffect(() => {
    return () => {
      collabClientRef.current?.disconnect();
    };
  }, []);

  const commitProject = useCallback((updater: (prev: CircuitProject) => CircuitProject) => {
    setProject((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-39), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setProject((cur) => {
        setRedoStack((r) => [...r, cur]);
        return previous;
      });
      return h.slice(0, -1);
    });
    setSelectedId(null);
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const next = r[r.length - 1];
      setProject((cur) => {
        setHistory((h) => [...h, cur]);
        return next;
      });
      return r.slice(0, -1);
    });
    setSelectedId(null);
  }, []);

  const projectRef = useRef(project);
  projectRef.current = project;
  const scopePausedRef = useRef(scopePaused);
  scopePausedRef.current = scopePaused;
  const scopeSheetOpenRef = useRef(scopeSheetOpen);
  scopeSheetOpenRef.current = scopeSheetOpen;
  const effectiveCh1Hole =
    project.components.find((c) => c.type === 'SCOPE_CH1')?.anchorHole ?? scopeVirtualCh1Hole;
  const effectiveCh2Hole =
    project.components.find((c) => c.type === 'SCOPE_CH2')?.anchorHole ?? scopeVirtualCh2Hole;
  const effectiveCh1HoleRef = useRef<string | null>(effectiveCh1Hole);
  effectiveCh1HoleRef.current = effectiveCh1Hole;
  const effectiveCh2HoleRef = useRef<string | null>(effectiveCh2Hole);
  effectiveCh2HoleRef.current = effectiveCh2Hole;
  const funcGenRef = useRef(funcGen);
  funcGenRef.current = funcGen;
  const activeChallengeIdRef = useRef(activeChallengeId);
  activeChallengeIdRef.current = activeChallengeId;

  const runSimulationTick = useCallback((advanceClocks: boolean, dtMs = 30) => {
    const curProject = projectRef.current;
    tickCountRef.current += 1;
    if (advanceClocks) {
      simTimeRef.current += dtMs;
      if (tickCountRef.current % 8 === 0) {
        setSimTimeDisplayMs(simTimeRef.current);
      }
    }

    const nextSnap = simulateExtendedCircuitStep({
      components: curProject.components,
      wires: curProject.wires,
      netLabels: curProject.netLabels,
      solderJoints: curProject.solderJoints,
      solderBridges: curProject.solderBridges,
      dualBoard: curProject.dualBoard,
      boardCount: getBoardCount(curProject.boardCount ?? curProject.dualBoard),
      bridgePowerRails: Boolean(curProject.bridgePowerRails),
      protoConfig: curProject.protoConfig,
      trackCuts: curProject.trackCuts,
      autoSolderMode: curProject.autoSolderMode,
      functionGen: funcGenRef.current,
      realWorldPhysics: curProject.realWorldPhysics,
      dtMs,
      prevMemory: icMemoryRef.current,
      tickCount: tickCountRef.current,
      advanceClocks,
      simTimeMs: simTimeRef.current,
    });

    icMemoryRef.current = nextSnap.icMemory;
    setSnapshot(nextSnap);

    if (nextSnap.serialLogs.length > 0) {
      setSerialLogs((prev) => {
        const combined = [...prev, ...nextSnap.serialLogs];
        return combined.length > 100 ? combined.slice(combined.length - 100) : combined;
      });
    }

    if (advanceClocks && !scopePausedRef.current) {
      const readProbe = (t: ComponentType) => {
        const probe = curProject.components.find((c) => c.type === t);
        return probe ? nextSnap.holes[probe.anchorHole]?.voltage ?? null : null;
      };
      const readScopeCh = (probeType: 'SCOPE_CH1' | 'SCOPE_CH2', fallbackHole: string | null) => {
        const probe = curProject.components.find((c) => c.type === probeType);
        const hole = probe?.anchorHole ?? fallbackHole;
        return hole ? nextSnap.holes[hole]?.voltage ?? null : null;
      };
      setScopeSamples((prev) => {
        const updated: ScopeSample[] = [
          ...prev,
          {
            t: simTimeRef.current,
            ch1: readScopeCh('SCOPE_CH1', effectiveCh1HoleRef.current),
            ch2: readScopeCh('SCOPE_CH2', effectiveCh2HoleRef.current),
            logic0: readProbe('LOGIC_CH0'),
            logic1: readProbe('LOGIC_CH1'),
            logic2: readProbe('LOGIC_CH2'),
            logic3: readProbe('LOGIC_CH3'),
          },
        ];
        return updated.length > 1500 ? updated.slice(updated.length - 1500) : updated;
      });
    }

    const tracker = challengeTrackerRef.current;
    const leds = Object.values(nextSnap.leds);
    if (leds.some((l) => l.lit && !l.burnedOut)) tracker.sawLedHigh = true;
    if (leds.length > 0 && leds.every((l) => !l.lit)) tracker.sawLedLow = true;
    for (const seg of Object.values(nextSnap.sevenSegs)) {
      if (seg.digit !== null) tracker.observedDigits.add(seg.digit);
    }
    const andChip = curProject.components.find((c) => c.type === 'IC_74LS08');
    if (
      andChip &&
      nextSnap.holes[andChip.pinHoles[0]]?.logic === 'HIGH' &&
      nextSnap.holes[andChip.pinHoles[1]]?.logic === 'HIGH' &&
      nextSnap.holes[andChip.pinHoles[2]]?.logic === 'HIGH'
    ) {
      tracker.sawAndHigh = true;
    }

    const activeChallenge = CIRCUIT_CHALLENGES.find((c) => c.id === activeChallengeIdRef.current);
    if (activeChallenge) {
      const res = activeChallenge.checks({ components: curProject.components, snapshot: nextSnap, tracker });
      if (res.completed) {
        setCompletedChallengeIds((prev) => {
          if (prev.includes(activeChallenge.id)) return prev;
          setToastMsg(`Challenge Complete: ${activeChallenge.title}`);
          return [...prev, activeChallenge.id];
        });
      }
    }
  }, []);

  useEffect(() => {
    runSimulationTick(false, 30);
  }, [project, funcGen, runSimulationTick]);

  const simTimeScale = studioProfile.simulation.timeScale;
  const simTimeScaleRef = useRef(simTimeScale);
  simTimeScaleRef.current = simTimeScale;

  useEffect(() => {
    if (!isRunning) return;
    let cancelled = false;
    let timerId = 0;
    let lastTickMs = performance.now();
    const stepLoop = () => {
      if (cancelled) return;
      const now = performance.now();
      const rawElapsed = Math.max(12, Math.min(60, Math.round(now - lastTickMs)));
      lastTickMs = now;
      runSimulationTick(true, Math.max(2, Math.round(rawElapsed * simTimeScaleRef.current)));
      const tickIntervalMs = scopeSheetOpenRef.current ? 20 : 30;
      if (!cancelled) timerId = window.setTimeout(stepLoop, tickIntervalMs);
    };
    timerId = window.setTimeout(stepLoop, scopeSheetOpenRef.current ? 20 : 30);
    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [isRunning, runSimulationTick]);

  const handleStepClockOnce = useCallback(() => {
    setIsRunning(false);
    runSimulationTick(true, 100);
  }, [runSimulationTick]);

  // Synchronize active PIEZO_BUZZER components with Web Audio API continuous/pulsed tone generator
  useEffect(() => {
    if (!isRunning || !audioPrefs.enabled || primaryTab !== 'studio') {
      circuitAudio.stopAllBuzzers();
      return;
    }
    const entries = project.components
      .filter((c) => c.type === 'PIEZO_BUZZER')
      .map((c) => ({
        id: c.id,
        freqHz: snapshot.actuators[c.id]?.buzzerFreqHz ?? 0,
        mode: c.props.buzzerToneMode ?? (audioPrefs.buzzerContinuousMode ? 'continuous' : 'pulsed'),
      }));
    circuitAudio.syncActiveBuzzers(entries);
  }, [isRunning, primaryTab, audioPrefs, snapshot.actuators, project.components]);

  const prevShortCircuitRef = useRef(false);
  useEffect(() => {
    if (snapshot.shortCircuit && !prevShortCircuitRef.current) {
      circuitAudio.playShortCircuitWarning();
      circuitHaptics.vibrateShortCircuit();
      onMissionEvent?.({
        type: 'short-circuit',
        messageAr: 'تنبيه: تم اكتشاف قصر في الدائرة! راجع أسلاك VCC و GND فوراً.',
        messageEn: 'Short circuit detected! Check your VCC and GND rails immediately.',
      });
    }
    prevShortCircuitRef.current = snapshot.shortCircuit;
  }, [snapshot.shortCircuit, onMissionEvent]);

  useEffect(() => {
    return () => {
      circuitAudio.stopAllBuzzers();
    };
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 4000);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  // Persist auto wire color & checkpoints
  useEffect(() => {
    try {
      localStorage.setItem('marolab_auto_wire_color', autoWireColor ? '1' : '0');
    } catch {
      // ignore
    }
  }, [autoWireColor]);

  useEffect(() => {
    try {
      localStorage.setItem(`marolab_checkpoints_${projectId || 'default'}`, JSON.stringify(checkpoints));
    } catch {
      // ignore
    }
  }, [checkpoints, projectId]);

  const inferWireColor = useCallback(
    (fromHole: string, toHole: string, fallback: string, curProj: CircuitProject): string => {
      if (!autoWireColor) return fallback;
      const isPowerToken = (h: string) => {
        if (/:\s*[LR]\+\d*$/i.test(h) || /[LR]\+\d+$/i.test(h) || h.includes('+1') || h.includes('+2')) return true;
        const lbl = (curProj.netLabels ?? []).find((n) => n.holeId === h)?.name?.toUpperCase() ?? '';
        if (/^(VCC|VDD|5V|3V3|3\.3V|VIN|\+V|9V|12V)/.test(lbl)) return true;
        const owner = curProj.components.find((c) => c.pinHoles.includes(h));
        if (owner) {
          const idx = owner.pinHoles.indexOf(h);
          const pName = (COMPONENT_CATALOG[owner.type]?.pins[idx]?.name ?? '').toUpperCase();
          if (/^(VCC|VDD|5V|3\.3V|3V3|VIN|\+|V\+|POS)$/.test(pName)) return true;
        }
        return false;
      };
      const isGndToken = (h: string) => {
        if (/:\s*[LR]-\d*$/i.test(h) || /[LR]-\d+$/i.test(h) || h.includes('-1') || h.includes('-2')) return true;
        const lbl = (curProj.netLabels ?? []).find((n) => n.holeId === h)?.name?.toUpperCase() ?? '';
        if (/^(GND|VSS|0V|NEG)/.test(lbl)) return true;
        const owner = curProj.components.find((c) => c.pinHoles.includes(h));
        if (owner) {
          const idx = owner.pinHoles.indexOf(h);
          const pName = (COMPONENT_CATALOG[owner.type]?.pins[idx]?.name ?? '').toUpperCase();
          if (/^(GND|VSS|0V|-|NEG|COM)$/.test(pName)) return true;
        }
        return false;
      };
      if (isPowerToken(fromHole) || isPowerToken(toHole)) return '#EF4444';
      if (isGndToken(fromHole) || isGndToken(toHole)) return '#1E293B';
      return fallback;
    },
    [autoWireColor]
  );

  // Core Editing Handlers
  const handleAddWire = useCallback(
    (fromHole: string, toHole: string, color: string) => {
      if (!fromHole || !toHole || fromHole === toHole) return;
      const safeColor =
        typeof color === 'string' && /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(color.trim())
          ? color.trim()
          : '#22D3EE';
      let duplicateFound = false;
      commitProject((prev) => {
        const exists = prev.wires.some(
          (w) =>
            (w.fromHole === fromHole && w.toHole === toHole) ||
            (w.fromHole === toHole && w.toHole === fromHole)
        );
        if (exists) {
          duplicateFound = true;
          return prev;
        }
        const id = `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        return {
          ...prev,
          wires: [
            ...prev.wires,
            { id, fromHole, toHole, color: inferWireColor(fromHole, toHole, safeColor, prev) },
          ],
        };
      });
      if (duplicateFound) {
        setToastMsg(lang === 'ar' ? 'السلك موصّل بالفعل بين هاتين النقطتين' : 'Wire already connects these two holes');
        return;
      }
      circuitAudio.playWirePop();
      circuitHaptics.vibrateWireConnect(false);
    },
    [commitProject, inferWireColor, lang]
  );

  const handleAutoTidyWires = useCallback(() => {
    circuitAudio.playWirePop();
    commitProject((prev) => ({
      ...prev,
      wires: prev.wires
        .filter((w) => w.fromHole && w.toHole && w.fromHole !== w.toHole)
        .map((w) => ({
          ...w,
          routingStyle: 'orthogonal' as const,
          waypoints: undefined,
        })),
    }));
    setToastMsg(lang === 'ar' ? 'تم ترتيب الأسلاك تلقائياً بمسارات نظيفة' : 'Wires tidied into clean orthogonal paths');
  }, [commitProject, lang]);

  const handleSaveCheckpoint = useCallback(() => {
    const label =
      checkpointLabel.trim() ||
      (lang === 'ar' ? `لقطة ${checkpoints.length + 1}` : `Snapshot ${checkpoints.length + 1}`);
    const entry = {
      id: `cp_${Date.now()}`,
      label,
      createdAt: Date.now(),
      project: cloneProject(project),
    };
    setCheckpoints((prev) => [entry, ...prev].slice(0, 6));
    setCheckpointLabel('');
    circuitAudio.playWirePop();
    setToastMsg(lang === 'ar' ? `تم حفظ "${label}"` : `Saved checkpoint "${label}"`);
  }, [checkpointLabel, checkpoints.length, lang, project]);

  const handleRestoreCheckpoint = useCallback(
    (cpId: string) => {
      const target = checkpoints.find((c) => c.id === cpId);
      if (!target) return;
      commitProject(() => cloneProject(target.project));
      setShowCheckpoints(false);
      setToastMsg(lang === 'ar' ? `تمت استعادة "${target.label}"` : `Restored "${target.label}"`);
    },
    [checkpoints, commitProject, lang]
  );

  const handleAddBus = useCallback(
    (fromHole: string, toHole: string, color: string, width: number) => {
      circuitAudio.playWirePop();
      circuitHaptics.vibrateWireConnect(true);
      const pairs = computeBusWirePairs(fromHole, toHole, width);
      const busId = `bus_${Date.now()}`;
      const ts = Date.now();
      const newWires: Wire[] = pairs.map((pair, idx) => ({
        id: `w_${ts}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
        fromHole: pair.fromHole,
        toHole: pair.toHole,
        color: WIRE_COLORS[(WIRE_COLORS.findIndex((c) => c.hex === color) + idx) % WIRE_COLORS.length].hex,
        busId,
      }));
      commitProject((prev) => ({
        ...prev,
        wires: [...prev.wires, ...newWires],
      }));
    },
    [commitProject]
  );

  const handleDeleteWire = useCallback(
    (id: string) => {
      commitProject((prev) => ({ ...prev, wires: prev.wires.filter((w) => w.id !== id) }));
      if (selectedId === id) setSelectedId(null);
    },
    [commitProject, selectedId]
  );

  const handleSolderHole = useCallback(
    (holeId: string, tempC: number) => {
      const quality = evaluateSolderQuality(tempC);
      commitProject((prev) => {
        const list = prev.solderJoints ?? [];
        const existingIdx = list.findIndex((j) => j.holeId === holeId);
        if (existingIdx >= 0) {
          const updated = [...list];
          updated[existingIdx] = { ...updated[existingIdx], quality, tempC };
          return { ...prev, solderJoints: updated };
        }
        return {
          ...prev,
          solderJoints: [
            ...list,
            { id: `sj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, holeId, quality, tempC },
          ],
        };
      });
    },
    [commitProject]
  );

  const handleSolderBridge = useCallback(
    (fromHole: string, toHole: string, tempC: number) => {
      if (fromHole === toHole) return;
      const quality = evaluateSolderQuality(tempC);
      commitProject((prev) => {
        const list = prev.solderBridges ?? [];
        const duplicateIdx = list.findIndex(
          (b) => (b.fromHole === fromHole && b.toHole === toHole) || (b.fromHole === toHole && b.toHole === fromHole)
        );
        if (duplicateIdx >= 0) {
          const updated = [...list];
          updated[duplicateIdx] = { ...updated[duplicateIdx], quality, tempC };
          return { ...prev, solderBridges: updated };
        }
        return {
          ...prev,
          solderBridges: [
            ...list,
            { id: `sb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, fromHole, toHole, quality, tempC },
          ],
        };
      });
    },
    [commitProject]
  );

  const handleDesolderJoint = useCallback(
    (id: string) => {
      commitProject((prev) => ({
        ...prev,
        solderJoints: (prev.solderJoints ?? []).filter((j) => j.id !== id),
      }));
    },
    [commitProject]
  );

  const handleDesolderBridge = useCallback(
    (id: string) => {
      commitProject((prev) => ({
        ...prev,
        solderBridges: (prev.solderBridges ?? []).filter((b) => b.id !== id),
      }));
    },
    [commitProject]
  );

  const handleToggleTrackCut = useCallback(
    (board: number, colIdx: number, row: number) => {
      commitProject((prev) => {
        const existing = prev.trackCuts ?? [];
        const idx = existing.findIndex((t) => t.board === board && t.colIdx === colIdx && t.row === row);
        if (idx >= 0) {
          return { ...prev, trackCuts: existing.filter((_, i) => i !== idx) };
        }
        const nextCut: TrackCut = {
          id: `tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          board,
          colIdx,
          row,
        };
        return { ...prev, trackCuts: [...existing, nextCut] };
      });
    },
    [commitProject]
  );

  const handleChangeProtoConfig = useCallback(
    (cfg: ProtoBoardConfig) => {
      commitProject((prev) => {
        const nextStyle: BoardStyle = cfg.variant === 'breadboard' ? 'breadboard' : 'solderboard';
        const updatedComps = prev.components.map((c) => {
          const nextPins = computePinHoles(c.type, c.anchorHole, c.props, c.id, cfg, nextStyle) ?? c.pinHoles;
          return { ...c, pinHoles: nextPins };
        });
        return {
          ...prev,
          boardStyle: nextStyle,
          protoConfig: cfg,
          components: updatedComps,
        };
      });
    },
    [commitProject]
  );

  const handleToggleBoardStyle = useCallback(() => {
    commitProject((prev) => {
      const nextStyle: BoardStyle = (prev.boardStyle ?? 'breadboard') === 'solderboard' ? 'breadboard' : 'solderboard';
      const nextVariant = nextStyle === 'solderboard' ? 'perma_400' : 'breadboard';
      const preset = PROTOBOARD_VARIANTS.find((v) => v.variant === nextVariant)?.defaultConfig;
      return {
        ...prev,
        boardStyle: nextStyle,
        protoConfig: preset ? { ...preset } : prev.protoConfig,
      };
    });
  }, [commitProject]);

  const handleToggleAutoSolderMode = useCallback(() => {
    commitProject((prev) => ({
      ...prev,
      autoSolderMode: !prev.autoSolderMode,
    }));
  }, [commitProject]);

  const handleAutoSolderPins = useCallback(() => {
    commitProject((prev) => {
      const occupied = new Set<string>();
      for (const c of prev.components) {
        for (const h of c.pinHoles) {
          if (h && !h.startsWith('mod:') && !h.startsWith('ws:')) occupied.add(h);
        }
      }
      for (const w of prev.wires) {
        if (w.fromHole && !w.fromHole.startsWith('mod:') && !w.fromHole.startsWith('ws:')) occupied.add(w.fromHole);
        if (w.toHole && !w.toHole.startsWith('mod:') && !w.toHole.startsWith('ws:')) occupied.add(w.toHole);
      }
      if (occupied.size === 0) return prev;
      const existingByHole = new Map((prev.solderJoints ?? []).map((j) => [j.holeId, j]));
      occupied.forEach((holeId) => {
        if (!existingByHole.has(holeId)) {
          existingByHole.set(holeId, {
            id: `sj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            holeId,
            quality: 'good',
            tempC: 350,
          });
        }
      });
      const nextJoints: SolderJoint[] = Array.from(existingByHole.values());
      return {
        ...prev,
        boardStyle: 'solderboard',
        solderJoints: nextJoints,
      };
    });
    setToastMsg('Soldered all component & wire leads cleanly @ 350°C');
  }, [commitProject]);

  const handleFlipBoard = useCallback(() => {
    if (!(workspaceMode === 'solder' && boardHolder)) {
      setIsBoardFlipped(false);
      setToastMsg(lang === 'ar' ? 'تم منع عرض أسفل المجسم للحفاظ على وضوح الرؤية' : 'Underside camera view is locked');
      return;
    }
    setIsBoardFlipped((prev) => {
      const next = !prev;
      setToolMode(next ? 'solder' : 'select');
      return next;
    });
  }, [workspaceMode, boardHolder, lang]);

  const handleChangePcb = useCallback(
    (nextPcb: PcbDesign) => {
      commitProject((prev) => ({ ...prev, pcb: nextPcb }));
    },
    [commitProject]
  );

  const handlePlaceComponent = useCallback(
    (type: ComponentType, anchorHole: string, propsOverride?: BreadboardComponent['props']) => {
      const id = `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const defaultProps: BreadboardComponent['props'] = {};
      const cat = COMPONENT_CATALOG[type];

      if (type === 'RESISTOR' || type === 'RESISTOR_SMD_0805') {
        defaultProps.resistance = 330;
        defaultProps.bandMode = '4-band';
        defaultProps.orientation = 'vertical';
        defaultProps.span = 3;
      } else if (type === 'POTENTIOMETER') {
        defaultProps.potStyle = 'rotary-linear';
        defaultProps.resistance = 10000;
        defaultProps.wiperPos = 50;
      } else if (type === 'LDR') defaultProps.lux = 300;
      else if (type === 'THERMISTOR' || type === 'SENSOR_LM35') defaultProps.tempC = 25;
      else if (type === 'CAP_CERAMIC' || type === 'CAP_SMD_0805') defaultProps.capacitanceF = 100e-9;
      else if (type === 'CAP_ELECTROLYTIC') defaultProps.capacitanceF = 100e-6;
      else if (type === 'CAP_VARIABLE') defaultProps.capacitanceF = 100e-12;
      else if (type === 'INDUCTOR') { defaultProps.inductanceH = 1e-3; defaultProps.span = 3; }
      else if (type === 'DIODE_RECTIFIER') { defaultProps.diodeModel = '1N4148'; defaultProps.span = 3; }
      else if (type === 'DIODE_ZENER') { defaultProps.zenerVoltage = 5.1; defaultProps.span = 3; }
      else if (type === 'DIODE_SCHOTTKY') defaultProps.span = 3;
      else if (type === 'LED' || type === 'LED_SMD_0603') {
        defaultProps.ledColor = 'red';
        defaultProps.orientation = 'vertical';
        defaultProps.span = 1;
      } else if (type === 'LED_RGB' || type === 'SEVEN_SEG') defaultProps.commonType = 'cathode';
      else if (type === 'BATTERY_9V') defaultProps.batteryOn = true;
      else if (type === 'BATTERY_INDICATOR') {
        defaultProps.lowVoltageThresholdV = 3.3;
        defaultProps.nominalVoltageV = 9.0;
      } else if (type === 'FREQ_COUNTER') {
        defaultProps.freqTriggerV = 2.0;
        defaultProps.freqGateMode = 'auto';
      } else if (type === 'DC_POWER_SUPPLY') {
        defaultProps.supplyVoltage = 5.0;
        defaultProps.currentLimitMa = 1000;
        defaultProps.supplyOn = true;
      } else if (type === 'NE555' || type === 'LM556' || type === 'IC_SOIC8') {
        defaultProps.timerMode = 'astable';
        defaultProps.frequencyHz = 1.5;
        defaultProps.pwmDutyPct = 50;
      } else if (type === 'PUSH_BUTTON') defaultProps.contactMode = 'NO';
      else if (type === 'SLIDE_SWITCH') { defaultProps.slideVariant = 'SPDT'; defaultProps.switchPos = 'left'; }
      else if (type === 'TOGGLE_SWITCH') defaultProps.switchPos = 'left';
      else if (type === 'ROCKER_SWITCH') defaultProps.switchClosed = true;
      else if (type === 'DIP_SWITCH_4') defaultProps.dipStates = [false, false, false, false];
      else if (type === 'DIP_SWITCH_8') defaultProps.dipStates = Array(8).fill(false);
      else if (type === 'ROTARY_SWITCH') defaultProps.rotaryPos = 0;
      else if (type === 'SENSOR_HCSR04') defaultProps.distanceCm = 45;
      else if (type === 'SENSOR_DHT11' || type === 'SENSOR_DHT22') {
        defaultProps.tempC = 25;
        defaultProps.humidityPct = 50;
      } else if (type === 'SENSOR_GAS' || type === 'SENSOR_MQ135') defaultProps.gasLevelPct = 20;
      else if (type === 'SENSOR_SOIL_MOISTURE') defaultProps.soilMoisturePct = 45;
      else if (type === 'SENSOR_JOYSTICK') { defaultProps.joyX = 50; defaultProps.joyY = 50; defaultProps.joyBtn = false; }
      else if (type === 'LCD_16X2' || type === 'LCD_20X4_I2C') defaultProps.lcdText = 'ProtoLab 16x2|Ready!';
      else if (cat.category === 'mcu') {
        defaultProps.mcuMode = 'code';
        defaultProps.mcuCode = DEFAULT_ARDUINO_SKETCH;
        defaultProps.mcuBlocks = DEFAULT_MCU_BLOCKS;
        defaultProps.mcuRunning = true;
      }

      if (propsOverride) Object.assign(defaultProps, propsOverride);

      const curCfg = projectRef.current.protoConfig;
      const curStyle = curCfg ? (curCfg.variant === 'breadboard' ? 'breadboard' : 'solderboard') : projectRef.current.boardStyle;
      const pinHoles = computePinHoles(type, anchorHole, defaultProps, id, curCfg, curStyle) ?? [anchorHole];

      commitProject((prev) => {
        const filtered = SINGLE_INSTANCE_PROBES.has(type)
          ? prev.components.filter((c) => c.type !== type)
          : prev.components;
        return {
          ...prev,
          components: [...filtered, { id, type, anchorHole, pinHoles, props: defaultProps }],
        };
      });
      circuitAudio.playComponentSnap();
      circuitHaptics.vibrateComponentPlace(cat.pinCount >= 4);
      if (type === 'SCOPE_CH1' || type === 'SCOPE_CH2') {
        if (type === 'SCOPE_CH1') setScopeVirtualCh1Hole(anchorHole);
        else setScopeVirtualCh2Hole(anchorHole);
        setBottomLabOpen(false);
        setScopeSheetOpen(true);
      } else if (SINGLE_INSTANCE_PROBES.has(type)) {
        setScopeSheetOpen(false);
        setBottomLabOpen(true);
      }
      setSelectedId(id);
      setPendingPlaceType(null);
      setToolMode('select');

      // Check if user placed a piece while a guided tutorial expects a specific anchor hole
      const currentStep = activeTutorialStepRef.current;
      if (
        currentStep &&
        onMissionEvent &&
        currentStep.componentType &&
        currentStep.anchorHole &&
        type === currentStep.componentType &&
        anchorHole !== currentStep.anchorHole
      ) {
        onMissionEvent({
          type: 'wrong-spot',
          messageAr: `جرّب وضع القطعة عند الثقب المضيء ${currentStep.anchorHole} بدل ${anchorHole}.`,
          messageEn: `Try placing this part at the highlighted hole ${currentStep.anchorHole} instead of ${anchorHole}.`,
        });
      }
    },
    [commitProject, onMissionEvent]
  );

  const handlePlaceComponentAtSchematic = useCallback(
    (type: ComponentType, schX: number, schY: number) => {
      const cur = projectRef.current;
      const curCount = getBoardCount(cur.boardCount ?? cur.dualBoard);
      const anchorHole = findFreeComponentAnchor(type, cur.components, curCount, {}, cur.protoConfig, cur.boardStyle);
      handlePlaceComponent(type, anchorHole, { schX, schY, schRot: 0 });
    },
    [handlePlaceComponent]
  );

  const handleSetNetLabel = useCallback(
    (holeId: string, name: string) => {
      const cleanName = name.trim().toUpperCase();
      if (!cleanName) return;
      commitProject((prev) => {
        const list = prev.netLabels ?? [];
        const existingIdx = list.findIndex((nl) => nl.holeId === holeId);
        if (existingIdx >= 0) {
          const updated = [...list];
          updated[existingIdx] = { ...updated[existingIdx], name: cleanName };
          return { ...prev, netLabels: updated };
        }
        return {
          ...prev,
          netLabels: [...list, { id: `nl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, holeId, name: cleanName }],
        };
      });
    },
    [commitProject]
  );

  const handleRemoveNetLabel = useCallback(
    (holeId: string) => {
      commitProject((prev) => ({
        ...prev,
        netLabels: (prev.netLabels ?? []).filter((nl) => nl.holeId !== holeId),
      }));
    },
    [commitProject]
  );

  const handleMoveComponent = useCallback(
    (id: string, newAnchorHole: string) => {
      circuitAudio.playComponentSnap();
      circuitHaptics.vibrateComponentMove();
      commitProject((prev) => ({
        ...prev,
        components: prev.components.map((c) => {
          if (c.id !== id) return c;
          if (c.type === 'SCOPE_CH1') setScopeVirtualCh1Hole(newAnchorHole);
          else if (c.type === 'SCOPE_CH2') setScopeVirtualCh2Hole(newAnchorHole);
          const pinHoles =
            computePinHoles(c.type, newAnchorHole, c.props, c.id, prev.protoConfig, prev.boardStyle) ?? c.pinHoles;
          return { ...c, anchorHole: newAnchorHole, pinHoles };
        }),
      }));
    },
    [commitProject]
  );

  const handleChangeScopeChannelHole = useCallback(
    (channel: 1 | 2, holeId: string | null) => {
      const probeType = channel === 1 ? 'SCOPE_CH1' : 'SCOPE_CH2';
      const existingProbe = projectRef.current.components.find((c) => c.type === probeType);

      if (holeId === null) {
        if (channel === 1) setScopeVirtualCh1Hole(null);
        else setScopeVirtualCh2Hole(null);
        if (existingProbe) {
          commitProject((prev) => ({
            ...prev,
            components: prev.components.filter((c) => c.id !== existingProbe.id),
          }));
        }
        return;
      }

      if (existingProbe) {
        handleMoveComponent(existingProbe.id, holeId);
      } else {
        circuitAudio.playWirePop();
      }
      if (channel === 1) setScopeVirtualCh1Hole(holeId);
      else setScopeVirtualCh2Hole(holeId);
    },
    [commitProject, handleMoveComponent]
  );

  const handleToggleScopeSheet = useCallback(() => {
    setScopeSheetOpen((prev) => {
      const next = !prev;
      if (next) {
        setBottomLabOpen(false);
        const curComps = projectRef.current.components;
        const hasCh1 =
          curComps.some((c) => c.type === 'SCOPE_CH1') || Boolean(scopeVirtualCh1Hole);
        const hasCh2 =
          curComps.some((c) => c.type === 'SCOPE_CH2') || Boolean(scopeVirtualCh2Hole);
        if (!hasCh1 && !hasCh2) {
          const timer = curComps.find((c) => c.type === 'NE555' || c.type === 'LM556');
          if (timer?.type === 'NE555') {
            if (timer.pinHoles[2]) setScopeVirtualCh1Hole(timer.pinHoles[2]);
            if (timer.pinHoles[1]) setScopeVirtualCh2Hole(timer.pinHoles[1]);
          } else if (timer?.type === 'LM556') {
            if (timer.pinHoles[4]) setScopeVirtualCh1Hole(timer.pinHoles[4]);
            if (timer.pinHoles[8]) setScopeVirtualCh2Hole(timer.pinHoles[8]);
          }
        }
      } else {
        setPendingScopePickCh(null);
      }
      return next;
    });
  }, [scopeVirtualCh1Hole, scopeVirtualCh2Hole]);

  const handleBoardHoleProbe = useCallback(
    (holeId: string | null) => {
      setProbedHole(holeId);
      if (holeId && pendingScopePickCh !== null) {
        handleChangeScopeChannelHole(pendingScopePickCh, holeId);
        setToastMsg(
          lang === 'ar'
            ? `تم توصيل القناة CH${pendingScopePickCh} بالنقطة ${holeId}`
            : `Scope CH${pendingScopePickCh} attached to ${holeId}`
        );
        setPendingScopePickCh(null);
        setToolMode('select');
      }
    },
    [pendingScopePickCh, handleChangeScopeChannelHole, lang]
  );

  const handleDeleteComponent = useCallback(
    (id: string) => {
      commitProject((prev) => ({ ...prev, components: prev.components.filter((c) => c.id !== id) }));
      if (selectedId === id) setSelectedId(null);
      if (mcuEditorCompId === id) setMcuEditorCompId(null);
    },
    [commitProject, selectedId, mcuEditorCompId]
  );

  const handleToggleInteraction = useCallback(
    (id: string, pressed?: boolean, extra?: { dipIdx?: number; key?: string | null }) => {
      const target = projectRef.current.components.find((c) => c.id === id);
      if (target) {
        if (target.type === 'PUSH_BUTTON') {
          const nextPressed = pressed ?? !target.props.pressed;
          if (nextPressed !== Boolean(target.props.pressed)) {
            circuitAudio.playPushButtonClick(nextPressed);
            circuitHaptics.vibrateButtonPress(nextPressed);
          }
        } else if (target.type === 'KEYPAD_4X4' && extra && 'key' in extra) {
          const isDown = extra.key !== null;
          circuitAudio.playPushButtonClick(isDown);
          circuitHaptics.vibrateButtonPress(isDown);
        } else if (target.type === 'SLIDE_SWITCH' || target.type === 'TOGGLE_SWITCH') {
          circuitAudio.playSwitchToggle((target.props.switchPos ?? 'left') === 'left');
          circuitHaptics.vibrateSwitchToggle();
        } else if (target.type === 'ROCKER_SWITCH') {
          circuitAudio.playSwitchToggle(target.props.switchClosed === false);
          circuitHaptics.vibrateSwitchToggle();
        } else if (
          target.type === 'DIP_SWITCH_4' ||
          target.type === 'DIP_SWITCH_8' ||
          target.type === 'ROTARY_SWITCH' ||
          target.type === 'BATTERY_9V' ||
          target.type === 'DC_POWER_SUPPLY'
        ) {
          circuitAudio.playSwitchToggle(true);
          circuitHaptics.vibrateSwitchToggle();
        }
      }

      setProject((prev) => ({
        ...prev,
        components: prev.components.map((c) => {
          if (c.id !== id) return c;
          if (c.type === 'PUSH_BUTTON') return { ...c, props: { ...c.props, pressed: pressed ?? !c.props.pressed } };
          if (c.type === 'SLIDE_SWITCH' || c.type === 'TOGGLE_SWITCH') {
            return { ...c, props: { ...c.props, switchPos: (c.props.switchPos ?? 'left') === 'left' ? 'right' : 'left' } };
          }
          if (c.type === 'ROCKER_SWITCH') return { ...c, props: { ...c.props, switchClosed: c.props.switchClosed === false } };
          if (c.type === 'ROTARY_SWITCH') return { ...c, props: { ...c.props, rotaryPos: ((c.props.rotaryPos ?? 0) + 1) % 4 } };
          if ((c.type === 'DIP_SWITCH_4' || c.type === 'DIP_SWITCH_8') && extra?.dipIdx !== undefined) {
            const half = c.type === 'DIP_SWITCH_4' ? 4 : 8;
            const states = [...(c.props.dipStates ?? Array(half).fill(false))];
            states[extra.dipIdx] = !states[extra.dipIdx];
            return { ...c, props: { ...c.props, dipStates: states } };
          }
          if (c.type === 'KEYPAD_4X4' && extra && 'key' in extra) {
            return { ...c, props: { ...c.props, activeKey: extra.key ?? null } };
          }
          if (c.type === 'BATTERY_9V') return { ...c, props: { ...c.props, batteryOn: c.props.batteryOn === false } };
          if (c.type === 'DC_POWER_SUPPLY') return { ...c, props: { ...c.props, supplyOn: c.props.supplyOn === false } };
          if (c.type === 'SENSOR_PIR') return { ...c, props: { ...c.props, motionDetected: !c.props.motionDetected } };
          if (c.type === 'SENSOR_IR') return { ...c, props: { ...c.props, irObstacle: !c.props.irObstacle } };
          return c;
        }),
      }));
    },
    []
  );

  const handleUpdateCompProps = useCallback(
    (id: string, patch: Partial<BreadboardComponent['props']>) => {
      if (patch.switchPos !== undefined) {
        circuitAudio.playSwitchToggle(patch.switchPos === 'right');
        circuitHaptics.vibrateSwitchToggle();
      } else if (patch.switchClosed !== undefined) {
        circuitAudio.playSwitchToggle(Boolean(patch.switchClosed));
        circuitHaptics.vibrateSwitchToggle();
      } else if (
        patch.dipStates !== undefined ||
        patch.rotaryPos !== undefined ||
        patch.batteryOn !== undefined ||
        patch.supplyOn !== undefined
      ) {
        circuitAudio.playSwitchToggle(true);
        circuitHaptics.vibrateSwitchToggle();
      } else if (patch.latched !== undefined) {
        const latched = Boolean(patch.latched);
        circuitAudio.playPushButtonClick(latched);
        circuitHaptics.vibrateButtonPress(latched);
      }

      commitProject((prev) => ({
        ...prev,
        components: prev.components.map((c) => {
          if (c.id !== id) return c;
          const nextProps = { ...c.props, ...patch };
          const shouldRecompute =
            patch.rotationDeg !== undefined ||
            patch.orientation !== undefined ||
            patch.span !== undefined ||
            patch.slideVariant !== undefined;
          const pinHoles = shouldRecompute
            ? computePinHoles(c.type, c.anchorHole, nextProps, c.id, prev.protoConfig, prev.boardStyle) ?? c.pinHoles
            : c.pinHoles;
          return { ...c, props: nextProps, pinHoles };
        }),
      }));
    },
    [commitProject]
  );

  const handleRotateComponent = useCallback(
    (id: string) => {
      commitProject((prev) => ({
        ...prev,
        components: prev.components.map((c) => {
          if (c.id !== id) return c;
          if (COMPONENT_CATALOG[c.type].placement === 'probe') return c;
          const nextRot = getNextRotation(c.type, c.props);
          const nextProps: BreadboardComponent['props'] = {
            ...c.props,
            rotationDeg: nextRot,
            orientation: nextRot === 90 || nextRot === 270 ? 'horizontal' : 'vertical',
          };
          const pinHoles =
            computePinHoles(c.type, c.anchorHole, nextProps, c.id, prev.protoConfig, prev.boardStyle) ?? c.pinHoles;
          return { ...c, props: nextProps, pinHoles };
        }),
      }));
    },
    [commitProject]
  );

  const handleUpdateWire = useCallback(
    (
      id: string,
      patch: Partial<Pick<Wire, 'color' | 'label' | 'waypoints' | 'layer' | 'wireStyle' | 'routingStyle' | 'wireGaugeMm'>>
    ) => {
      commitProject((prev) => ({
        ...prev,
        wires: prev.wires.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      }));
    },
    [commitProject]
  );

  const handleAddWireBend = useCallback(
    (id: string) => {
      commitProject((prev) => ({
        ...prev,
        wires: prev.wires.map((w) => {
          if (w.id !== id) return w;
          const c1 = getHoleCoords(w.fromHole, prev.components);
          const c2 = getHoleCoords(w.toHole, prev.components);
          if (!c1 || !c2) return w;
          const prevPts = w.waypoints ?? [];
          const last = prevPts.length > 0 ? prevPts[prevPts.length - 1] : c1;
          const midX = Math.round((last.x + c2.x) / 2) + (prevPts.length % 2 === 0 ? 18 : -18);
          const midY = Math.round((last.y + c2.y) / 2) - 14;
          return { ...w, waypoints: [...prevPts, { x: midX, y: midY }] };
        }),
      }));
    },
    [commitProject]
  );

  const handleSpawnKitBundle = useCallback(
    (bundle: KitBundleSpec) => {
      commitProject((prev) => {
        const ts = Date.now();
        const spawned: BreadboardComponent[] = bundle.items.map((item, idx) => {
          const id = `kit_${ts}_${idx}`;
          const props: BreadboardComponent['props'] = item.label ? { label: item.label } : {};
          if (COMPONENT_CATALOG[item.type].category === 'mcu') {
            props.mcuMode = 'code';
            props.mcuCode = DEFAULT_ARDUINO_SKETCH;
            props.mcuBlocks = DEFAULT_MCU_BLOCKS;
            props.mcuRunning = true;
          }
          const pinHoles =
            computePinHoles(item.type, item.anchorHole, props, id, prev.protoConfig, prev.boardStyle) ?? [
              item.anchorHole,
            ];
          return { id, type: item.type, anchorHole: item.anchorHole, pinHoles, props };
        });
        return {
          ...prev,
          name: bundle.name,
          components: [...prev.components, ...spawned],
        };
      });
      circuitAudio.playComponentSnap();
      circuitHaptics.vibrateComponentPlace(true);
      setToastMsg(`Spawned ${bundle.name} (${bundle.items.length} parts)`);
    },
    [commitProject]
  );

  const handleCreateCustomIcAndPlace = useCallback(
    (def: CustomIcDefinition) => {
      onUpdateProfile({ customIcs: [...studioProfile.customIcs.filter((x) => x.id !== def.id), def] });
      const cur = projectRef.current;
      const freeAnchor = findFreeComponentAnchor(
        'CUSTOM_IC',
        cur.components,
        getBoardCount(cur.boardCount ?? cur.dualBoard),
        { customIcSpec: def },
        cur.protoConfig,
        cur.boardStyle
      );
      handlePlaceComponent('CUSTOM_IC', freeAnchor, { label: def.title, customIcSpec: def });
    },
    [studioProfile.customIcs, onUpdateProfile, handlePlaceComponent]
  );

  const handleSaveCustomModule = useCallback(
    (mod: CustomModuleDefinition) => {
      onUpdateProfile({ customModules: [...studioProfile.customModules, mod] });
      setToastMsg(`Saved "${mod.name}" to My Modules`);
    },
    [studioProfile.customModules, onUpdateProfile]
  );

  const handlePlaceCustomModule = useCallback(
    (mod: CustomModuleDefinition) => {
      commitProject((prev) => {
        const cfg = resolveBoardConfig(prev.protoConfig, prev.boardStyle);
        const offsetRow = 2;
        const baseCol = cfg.hasRails ? 0 : 1;
        const ts = Date.now();
        const newComps: BreadboardComponent[] = mod.components.map((mc, idx) => {
          const anchor = makeStripHole(0, baseCol + mc.dCol, offsetRow + mc.dRow, prev.protoConfig, prev.boardStyle);
          const id = `c_mod_${ts}_${idx}`;
          const pinHoles = computePinHoles(mc.type, anchor, mc.props, id, prev.protoConfig, prev.boardStyle) ?? [anchor];
          return { id, type: mc.type, anchorHole: anchor, pinHoles, props: { ...mc.props } };
        });
        const newWires: Wire[] = mod.wires.map((mw, idx) => ({
          id: `w_mod_${ts}_${idx}`,
          fromHole: makeStripHole(0, baseCol + mw.fromDCol, offsetRow + mw.fromDRow, prev.protoConfig, prev.boardStyle),
          toHole: makeStripHole(0, baseCol + mw.toDCol, offsetRow + mw.toDRow, prev.protoConfig, prev.boardStyle),
          color: mw.color,
          layer: mw.layer,
          wireStyle: mw.wireStyle,
          routingStyle: mw.routingStyle,
          wireGaugeMm: mw.wireGaugeMm,
          label: mw.label,
        }));
        return {
          ...prev,
          components: [...prev.components, ...newComps],
          wires: [...prev.wires, ...newWires],
        };
      });
      circuitAudio.playComponentSnap();
      circuitHaptics.vibrateComponentPlace(true);
      setToastMsg(`Placed module "${mod.name}"`);
    },
    [commitProject]
  );

  const handleApplyAiCircuit = useCallback(
    (payload: AiGeneratedCircuitPayload, replaceExisting: boolean) => {
      commitProject((prev) => {
        const ts = Date.now();
        const cfg = prev.protoConfig;
        const style = prev.boardStyle;
        const builtComps: BreadboardComponent[] = [];
        for (let i = 0; i < payload.components.length; i++) {
          const item = payload.components[i];
          const compType = item.type as ComponentType;
          if (!COMPONENT_CATALOG[compType]) continue;
          const id = `c_ai_${ts}_${i}`;
          const props: BreadboardComponent['props'] = {};
          if (typeof item.resistance === 'number') props.resistance = item.resistance;
          if (typeof item.capacitanceF === 'number') props.capacitanceF = item.capacitanceF;
          if (item.ledColor) props.ledColor = item.ledColor;
          if (typeof item.frequencyHz === 'number') props.frequencyHz = item.frequencyHz;
          if (typeof item.supplyVoltage === 'number') props.supplyVoltage = item.supplyVoltage;
          if (item.orientation) props.orientation = item.orientation;
          if (typeof item.span === 'number') props.span = item.span;
          if (item.label) props.label = item.label;
          if (compType === 'BATTERY_9V') props.batteryOn = true;
          if (compType === 'DC_POWER_SUPPLY') props.supplyOn = true;
          if (compType === 'NE555') props.timerMode = 'astable';
          const anchorHole = normalizeAnchorForPlacement(compType, item.anchorHole || '0:C5', props, cfg, style);
          const pinHoles = computePinHoles(compType, anchorHole, props, id, cfg, style) ?? [anchorHole];
          builtComps.push({ id, type: compType, anchorHole, pinHoles, props });
        }
        const builtWires: Wire[] = payload.wires
          .filter((w) => w.fromHole && w.toHole)
          .map((w, i) => ({
            id: `w_ai_${ts}_${i}`,
            fromHole: w.fromHole,
            toHole: w.toHole,
            color: w.color || '#EF4444',
            label: w.label,
          }));
        return {
          ...prev,
          components: replaceExisting ? builtComps : [...prev.components, ...builtComps],
          wires: replaceExisting ? builtWires : [...prev.wires, ...builtWires],
        };
      });
      circuitAudio.playComponentSnap();
      circuitHaptics.vibrateComponentPlace(true);
    },
    [commitProject]
  );

  const handleRegisterPngExporter = useCallback(
    (exporter: ((targetLongEdgePx?: number) => Promise<PngExportResult>) | null) => {
      pngExporterRef.current = exporter;
    },
    []
  );

  const handleRegisterSceneExporter = useCallback((getter: (() => THREE.Group | null) | null) => {
    sceneRootGetterRef.current = getter;
  }, []);

  const handleExportBreadboardPng = useCallback(
    async (targetLongEdgePx = 3840): Promise<PngExportResult> => {
      if (workspaceMode !== '3d' && workspaceMode !== 'solder' && workspaceMode !== '2d') {
        pngExporterRef.current = null;
        setWorkspaceMode('3d');
        const deadline = performance.now() + 2000;
        while (!pngExporterRef.current && performance.now() < deadline) {
          await new Promise((r) => window.setTimeout(r, 60));
        }
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      if (!pngExporterRef.current) throw new Error('3D viewport not ready yet.');
      return pngExporterRef.current(targetLongEdgePx);
    },
    [workspaceMode]
  );

  const handleSaveToDashboard = useCallback(
    async (customName?: string, openProjectsAfter = false) => {
      const cleanedName = (customName ?? projectRef.current.name ?? '').trim() || (lang === 'ar' ? 'مشروعي الجديد' : 'My Circuit Project');
      const projToSave: CircuitProject = {
        ...projectRef.current,
        name: cleanedName,
      };
      if (cleanedName !== projectRef.current.name) {
        setProject((prev) => ({ ...prev, name: cleanedName }));
      }
      let thumbUrl: string | undefined;
      if (pngExporterRef.current) {
        try {
          const res = await pngExporterRef.current(640);
          thumbUrl = await new Promise<string>((resolve) => {
            const fr = new FileReader();
            fr.onload = () => resolve(String(fr.result));
            fr.readAsDataURL(res.blob);
          });
        } catch {
          thumbUrl = undefined;
        }
      }
      onSaveProjectToDashboard(projToSave, thumbUrl);
      setShowSaveProjectModal(false);
      setToastMsg(
        lang === 'ar'
          ? `تم حفظ وتثبيت "${cleanedName}" في مشاريعي`
          : `Saved & pinned "${cleanedName}" to My Projects`
      );
      if (openProjectsAfter) {
        onOpenMyProjects?.();
      }
    },
    [onSaveProjectToDashboard, onOpenMyProjects, lang]
  );

  const openSaveProjectDialog = useCallback(() => {
    const curName = projectRef.current.name?.trim();
    const isBlankDefault = !curName || curName === 'Blank Circuit';
    setSaveProjectTitle(
      isBlankDefault ? (lang === 'ar' ? 'مشروع دائرة جديد' : 'My New Circuit') : curName
    );
    setShowSaveProjectModal(true);
  }, [lang]);

  // Collaboration handlers
  const handleJoinCollab = (roomId: string, userName: string) => {
    setCollabRoomId(roomId);
    setCollabUserName(userName);
    const client = new CollabClient({
      onPeersChange: (peers) => setCollabPeers(peers),
      onRemoteProject: (remoteProj, sender) => {
        setProject(cloneProject(remoteProj));
        setToastMsg(`Synced board update from ${sender}`);
      },
      onChat: (msg) => setChatMessages((prev) => [...prev.slice(-49), msg]),
      onAnnotation: (ann) => setAnnotations((prev) => [...prev.slice(-29), ann]),
      onConnectedChange: (conn, transport) => {
        setCollabConnected(conn);
        setCollabTransport(transport);
      },
    });
    collabClientRef.current = client;
    client.connect(roomId, userName);
  };

  const handleLeaveCollab = () => {
    collabClientRef.current?.disconnect();
    collabClientRef.current = null;
  };

  const diffOverlay = useMemo(() => {
    if (!diffSnapshot) return null;
    const oldIds = new Set(diffSnapshot.project.components.map((c) => c.id));
    const curIds = new Set(project.components.map((c) => c.id));
    const addedIds = new Set<string>();
    const removedIds = new Set<string>();
    curIds.forEach((id) => {
      if (!oldIds.has(id)) addedIds.add(id);
    });
    oldIds.forEach((id) => {
      if (!curIds.has(id)) removedIds.add(id);
    });
    return { addedIds, removedIds };
  }, [diffSnapshot, project.components]);

  const selectedComp = useMemo(() => project.components.find((c) => c.id === selectedId) ?? null, [project.components, selectedId]);
  const selectedWire = useMemo(() => project.wires.find((w) => w.id === selectedId) ?? null, [project.wires, selectedId]);
  const mcuEditorComp = useMemo(() => project.components.find((c) => c.id === mcuEditorCompId) ?? null, [project.components, mcuEditorCompId]);

  // Keyboard Shortcuts (including B flipBoard)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenCommandPalette();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        openSaveProjectDialog();
        return;
      }
      if (showCustomIcModal || showSaveModuleModal || showSaveProjectModal || showShareModal || showPerfConverter) return;
      const kb = studioProfile.keybindings;
      if (matchesKeybinding(e, kb.simulate)) { e.preventDefault(); setIsRunning((r) => !r); return; }
      if (matchesKeybinding(e, kb.stepClock)) { e.preventDefault(); handleStepClockOnce(); return; }
      if (matchesKeybinding(e, kb.flipBoard)) { e.preventDefault(); handleFlipBoard(); return; }
      if (matchesKeybinding(e, kb.select)) { setToolMode('select'); setPendingPlaceType(null); return; }
      if (matchesKeybinding(e, kb.wire)) { setToolMode('wire'); setPendingPlaceType(null); return; }
      if (matchesKeybinding(e, kb.solder)) { setToolMode('solder'); setPendingPlaceType(null); return; }
      if (matchesKeybinding(e, kb.trackCut)) { setToolMode('track_cut'); setPendingPlaceType(null); return; }
      if (matchesKeybinding(e, kb.label)) { setToolMode('label'); setPendingPlaceType(null); return; }
      if (matchesKeybinding(e, kb.delete)) {
        if (selectedId) {
          e.preventDefault();
          if (project.components.some((c) => c.id === selectedId)) handleDeleteComponent(selectedId);
          else handleDeleteWire(selectedId);
        } else {
          setToolMode((m) => (m === 'delete' ? 'select' : 'delete'));
        }
        return;
      }
      if (matchesKeybinding(e, kb.fit)) {
        const firstCam = studioProfile.cameraPresets[0];
        if (firstCam) onSetExternalCameraPreset({ position: firstCam.pos, target: firstCam.target, nonce: Date.now() });
        return;
      }
      if (matchesKeybinding(e, kb.rotate) && selectedComp && COMPONENT_CATALOG[selectedComp.type].placement !== 'probe') {
        e.preventDefault();
        if (workspaceMode === 'schematic') handleUpdateCompProps(selectedComp.id, { schRot: ((selectedComp.props.schRot ?? 0) + 90) % 360 });
        else handleRotateComponent(selectedComp.id);
        return;
      }
      if (
        selectedComp &&
        workspaceMode !== 'schematic' &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const dRow = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        const dCol = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
        if (selectedComp.anchorHole.startsWith('ws:')) {
          const ws = parseWorkspaceAnchor(selectedComp.anchorHole);
          if (ws) {
            const snapPrec = studioProfile.viewport.snapPrecision;
            const step = (e.shiftKey ? 5 : 1) * (snapPrec === '1.27mm' ? 11 : snapPrec === 'free' ? 4 : 22);
            const nextAnchor = makeWorkspaceAnchor(ws.x + dCol * step, ws.y + dRow * step, snapPrec);
            handleMoveComponent(selectedComp.id, nextAnchor);
          }
          return;
        }
        const parsed = parseHoleId(selectedComp.anchorHole);
        if (!parsed) return;
        const cfg = resolveBoardConfig(project.protoConfig, project.boardStyle);
        let candidate: string;
        if (parsed.kind === 'rail' && parsed.railSide) {
          candidate = makeRailHole(parsed.board, parsed.railSide, parsed.row + dRow, cfg.rows);
        } else {
          const nextCol = Math.max(0, Math.min(cfg.cols - 1, (parsed.colIndex ?? 0) + dCol));
          const nextRow = Math.max(1, Math.min(cfg.rows, parsed.row + dRow));
          candidate = makeStripHole(parsed.board, nextCol, nextRow, project.protoConfig, project.boardStyle);
        }
        const snapped = normalizeAnchorForPlacement(
          selectedComp.type,
          candidate,
          selectedComp.props,
          project.protoConfig,
          project.boardStyle
        );
        if (snapped && snapped !== selectedComp.anchorHole) {
          handleMoveComponent(selectedComp.id, snapped);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    studioProfile.keybindings,
    studioProfile.cameraPresets,
    studioProfile.viewport.snapPrecision,
    showCustomIcModal,
    showSaveModuleModal,
    showSaveProjectModal,
    showShareModal,
    showPerfConverter,
    openSaveProjectDialog,
    selectedComp,
    selectedId,
    project.components,
    project.protoConfig,
    project.boardStyle,
    workspaceMode,
    handleMoveComponent,
    handleRotateComponent,
    handleUpdateCompProps,
    handleDeleteComponent,
    handleDeleteWire,
    handleStepClockOnce,
    handleFlipBoard,
    onOpenCommandPalette,
    onSetExternalCameraPreset,
  ]);

  // Tutorials evaluation (supports both built-in tracks and dynamically generated guides)
  const activeTutorialTrack = useMemo(() => {
    if (dynamicTutorial && activeTutorialId === dynamicTutorial.id) return dynamicTutorial;
    return TUTORIAL_TRACKS.find((t) => t.id === activeTutorialId) ?? null;
  }, [activeTutorialId, dynamicTutorial]);
  const activeTutorialStep = useMemo(
    () => (activeTutorialTrack ? activeTutorialTrack.steps[tutorialStepIdx] ?? activeTutorialTrack.steps[0] ?? null : null),
    [activeTutorialTrack, tutorialStepIdx]
  );
  activeTutorialStepRef.current = activeTutorialStep;
  const tutorialEval = useMemo(
    () => (activeTutorialStep ? evaluateTutorialStep(activeTutorialStep, project, snapshot, challengeTrackerRef.current, lang) : null),
    [activeTutorialStep, project, snapshot, lang]
  );
  const tutorialTarget = workspaceMode === '3d' || workspaceMode === 'solder' || workspaceMode === '2d' ? tutorialEval?.visual ?? null : null;

  const isCurrentMissionComplete = useMemo(() => {
    if (!activeTutorialTrack) return false;
    return activeTutorialTrack.steps.every((s) =>
      evaluateTutorialStep(s, project, snapshot, challengeTrackerRef.current, lang).completed
    );
  }, [activeTutorialTrack, project, snapshot, lang]);

  useEffect(() => {
    setTruthTableResult(null);
  }, [activeTutorialId, project.components.length, project.wires.length]);

  useEffect(() => {
    if (!activeTutorialTrack || !activeTutorialStep || !tutorialEval) {
      prevStepDoneKeyRef.current = null;
      return;
    }
    const key = `${activeTutorialTrack.id}:${activeTutorialStep.id}`;
    if (tutorialEval.completed && prevStepDoneKeyRef.current !== key) {
      prevStepDoneKeyRef.current = key;
      if (!isCurrentMissionComplete) {
        onMissionEvent?.({
          type: 'step-done',
          messageAr: `ممتاز! أكملت خطوة "${activeTutorialStep.titleAr ?? activeTutorialStep.title}".`,
          messageEn: `Nice work! Step "${activeTutorialStep.title}" verified.`,
        });
      }
    } else if (!tutorialEval.completed && prevStepDoneKeyRef.current === key) {
      prevStepDoneKeyRef.current = null;
    }
  }, [activeTutorialTrack, activeTutorialStep, tutorialEval, isCurrentMissionComplete, onMissionEvent]);

  useEffect(() => {
    if (!activeTutorialTrack) {
      celebratedMissionRef.current = null;
      return;
    }
    if (isCurrentMissionComplete && celebratedMissionRef.current !== activeTutorialTrack.id) {
      celebratedMissionRef.current = activeTutorialTrack.id;
      onMissionCompleted?.(activeTutorialTrack.id);
      onMissionEvent?.({
        type: 'mission-complete',
        messageAr: `أحسنت! أتممت مهمة "${activeTutorialTrack.titleAr ?? activeTutorialTrack.title}" بنجاح!`,
        messageEn: `Mission "${activeTutorialTrack.title}" complete!`,
      });
    }
  }, [activeTutorialTrack, isCurrentMissionComplete, onMissionCompleted, onMissionEvent]);

  const handleRunTruthTable = useCallback(() => {
    if (!activeTutorialTrack) return;
    const res = runTruthTableGrader(activeTutorialTrack, project, lang);
    setTruthTableResult(res);
    if (res.passed) {
      onTruthTablePassed?.(activeTutorialTrack.id);
      onMissionEvent?.({
        type: 'truth-table-pass',
        messageAr: `رائع! نجحت الدائرة في جميع حالات جدول الحقيقة (${res.passedCount}/${res.totalCount}).`,
        messageEn: `All ${res.passedCount}/${res.totalCount} truth-table states passed!`,
      });
    } else {
      onMissionEvent?.({
        type: 'truth-table-fail',
        messageAr: res.errorMessage
          ? res.errorMessage
          : `نجح ${res.passedCount} من ${res.totalCount} حالات — راجع الصفوف المعلّمة بالأحمر.`,
        messageEn: res.errorMessage
          ? res.errorMessage
          : `${res.passedCount}/${res.totalCount} states passed — check the red rows.`,
      });
    }
  }, [activeTutorialTrack, project, lang, onTruthTablePassed, onMissionEvent]);

  const handleStartTutorial = useCallback(
    (trackId: TutorialTrack['id'], resetBoard: boolean) => {
      const track =
        dynamicTutorial && trackId === dynamicTutorial.id
          ? dynamicTutorial
          : TUTORIAL_TRACKS.find((t) => t.id === trackId);
      if (!track) return;
      if (dynamicTutorial && trackId !== dynamicTutorial.id) {
        setDynamicTutorial(null);
      }
      if (workspaceMode !== '3d' && workspaceMode !== '2d') setWorkspaceMode('3d');
      if (resetBoard) {
        setProject({
          version: 1,
          name: `${track.title} (Guided)`,
          dualBoard: track.boardCount > 1,
          boardCount: track.boardCount,
          mergedBoards: track.boardCount > 1,
          components: [],
          wires: [],
        });
        setTutorialStepIdx(0);
      }
      setTruthTableResult(null);
      celebratedMissionRef.current = null;
      prevStepDoneKeyRef.current = null;
      setActiveTutorialId(trackId);
      setTutorialFocusNonce((n) => n + 1);
    },
    [workspaceMode, dynamicTutorial]
  );

  const criticalAlertCount = snapshot.alerts.filter((a) => a.severity === 'error').length;
  const totalAlertCount = snapshot.alerts.length;
  const simTimeScaleDisplay = simTimeScale.toFixed(1);

  const mcuComponents = useMemo(
    () => project.components.filter((c) => COMPONENT_CATALOG[c.type].category === 'mcu'),
    [project.components]
  );

  const handleOpenCodeWorkbench = useCallback(() => {
    const target =
      (selectedComp && COMPONENT_CATALOG[selectedComp.type].category === 'mcu' ? selectedComp : null) ??
      (mcuComponents.length === 1 ? mcuComponents[0] : null);
    if (target) {
      setMcuEditorCompId(target.id);
    } else {
      setRightTab('code');
      setRightDrawerOpen(true);
    }
  }, [selectedComp, mcuComponents]);

  const workspaceModes = useMemo(
    () =>
      [
        ['3d', tr(lang, 'buildWorkspace'), Box],
        ['2d', lang === 'ar' ? 'مخطط 2D' : '2D Top', LayoutGrid],
        ['schematic', tr(lang, 'schematicWorkspace'), Workflow],
        ['solder', tr(lang, 'solderWorkspace'), Flame],
        ['pcb', tr(lang, 'pcbWorkspace'), CircuitBoard],
        ['bom', 'BOM', Table2],
      ] as const,
    [lang]
  );

  const activeModeEntry = workspaceModes.find(([id]) => id === workspaceMode) ?? workspaceModes[0];
  const ActiveModeIcon = activeModeEntry[2];
  const isOverflowMode = !(['3d', '2d', 'schematic'] as string[]).includes(workspaceMode);
  const showCatalogSidebar = workspaceMode !== 'arena';
  const showActivityBar = studioProfile.workbench?.showActivityBar !== false;
  const sidebarOnLeft = studioProfile.workbench?.sidebarSide === 'left';

  return (
    <div dir={lang === 'ar' ? 'rtl' : 'ltr'} className="flex-1 flex flex-col overflow-hidden studio-canvas">
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* ===== WORKBENCH ACTIVITY BAR (Desktop md+) ===== */}
        {showActivityBar && (
          <aside
            aria-label="Workbench Activity Bar"
            className="hidden md:flex flex-col items-center justify-between w-12 shrink-0 studio-surface border-e border-[var(--border-subtle)] py-2 z-30"
          >
            <div className="flex flex-col items-center gap-1 w-full">
              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  setLeftDrawerOpen((v) => (primaryTab === 'studio' ? !v : true));
                }}
                title={tr(lang, 'componentLibrary')}
                aria-label={tr(lang, 'componentLibrary')}
                aria-pressed={primaryTab === 'studio' && leftDrawerOpen}
                className={`w-9 h-9 studio-ui-radius-sm flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && leftDrawerOpen
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <Cpu className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  handleOpenCodeWorkbench();
                }}
                title={tr(lang, 'codeBtn')}
                aria-label={tr(lang, 'codeBtn')}
                aria-pressed={Boolean(primaryTab === 'studio' && mcuEditorCompId)}
                className={`w-9 h-9 studio-ui-radius-sm flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && mcuEditorCompId
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <Code2 className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  handleToggleScopeSheet();
                }}
                title={tr(lang, 'scopeSerial')}
                aria-label={tr(lang, 'scopeSerial')}
                aria-pressed={primaryTab === 'studio' && scopeSheetOpen}
                className={`w-9 h-9 studio-ui-radius-sm flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && scopeSheetOpen
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <Waves className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  setScopeSheetOpen(false);
                  setBottomLabOpen((o) => !o);
                }}
                title={tr(lang, 'instrumentsDock')}
                aria-label={tr(lang, 'instrumentsDock')}
                aria-pressed={primaryTab === 'studio' && bottomLabOpen}
                className={`w-9 h-9 studio-ui-radius-sm flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && bottomLabOpen
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <Activity className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  setRightDrawerOpen((v) => (primaryTab === 'studio' ? !v : true));
                }}
                title={tr(lang, 'inspectorMore')}
                aria-label={tr(lang, 'inspectorMore')}
                aria-pressed={primaryTab === 'studio' && rightDrawerOpen}
                className={`w-9 h-9 studio-ui-radius-sm flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && rightDrawerOpen
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <PanelRight className="w-[18px] h-[18px]" />
              </button>

              <span className="w-6 h-px bg-[var(--border-subtle)] my-1.5" />

              <button
                type="button"
                onClick={() => setPrimaryTab('chat')}
                title={tr(lang, 'chatTab')}
                aria-label={tr(lang, 'chatTab')}
                aria-pressed={primaryTab === 'chat'}
                className={`w-9 h-9 studio-ui-radius-sm flex items-center justify-center transition-colors ${
                  primaryTab === 'chat'
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <Bot className="w-[18px] h-[18px]" />
              </button>

              <button
                type="button"
                onClick={() => setPrimaryTab('files')}
                title={tr(lang, 'filesTab')}
                aria-label={tr(lang, 'filesTab')}
                aria-pressed={primaryTab === 'files'}
                className={`w-9 h-9 studio-ui-radius-sm flex items-center justify-center transition-colors ${
                  primaryTab === 'files'
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <FolderCode className="w-[18px] h-[18px]" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-1 w-full">
              <button
                type="button"
                onClick={onOpenThemeCustomizer}
                title={tr(lang, 'studioSettings')}
                aria-label={tr(lang, 'studioSettings')}
                className="w-9 h-9 studio-ui-radius-sm flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors"
              >
                <Settings className="w-[18px] h-[18px]" />
              </button>
            </div>
          </aside>
        )}

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {primaryTab !== 'studio' && (
            <div
              className={`h-11 shrink-0 studio-surface border-b border-[var(--border-subtle)] px-3 flex items-center justify-between gap-2 ${
                showActivityBar ? 'md:hidden' : ''
              }`}
            >
              <nav className="flex items-center gap-0.5 studio-inset border border-[var(--border-subtle)] p-0.5 studio-ui-radius-sm">
                {(
                  [
                    ['studio', tr(lang, 'studioTab'), Box],
                    ['chat', tr(lang, 'chatTab'), Bot],
                    ['files', tr(lang, 'filesTab'), FolderCode],
                  ] as const
                ).map(([tabId, label, Icon]) => {
                  const active = primaryTab === tabId;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setPrimaryTab(tabId)}
                      className={`h-7 px-2.5 studio-ui-radius-sm flex items-center gap-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'studio-elevated text-[var(--text-primary)] font-semibold'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>
              <span className="text-[11px] font-mono-tech text-[var(--text-muted)]">
                {project.components.length}P · {project.wires.length}W
              </span>
            </div>
          )}

          {primaryTab === 'chat' ? (
            <ChatTutorTab
              lang={lang}
              project={project}
              protoConfig={protoConfig}
              aiConfig={aiConfig}
              onApplyCircuit={handleApplyAiCircuit}
              onSwitchToStudio={() => setPrimaryTab('studio')}
            />
          ) : primaryTab === 'files' ? (
            <FilesHubTab
              lang={lang}
              project={project}
              aiConfig={aiConfig}
              onUpdateAiConfig={(next) => {
                setAiConfig(next);
                saveAiAdapterConfig(next);
              }}
              onUpdateMcuCode={(compId, code) => handleUpdateCompProps(compId, { mcuCode: code, mcuRunning: true })}
              onImportNetlistJson={(proj) => {
                commitProject(() => cloneProject(proj));
                setPrimaryTab('studio');
              }}
              onSaveCloudSnapshot={() => void handleSaveToDashboard()}
            />
          ) : (
            <>
          {/* ===== UNIFIED 44px WORKBENCH TOOLBAR ===== */}
          <div className="h-11 shrink-0 studio-surface studio-mica-surface border-b border-[var(--border-subtle)] px-2 sm:px-3 flex items-center justify-between gap-2 z-30">
            {/* LEFT CLUSTER: History + Core Editing Tools */}
            <div className="flex items-center gap-0.5 overflow-x-auto sm:overflow-visible no-scrollbar min-w-0">
              <div className={`flex items-center gap-0.5 shrink-0 ${showActivityBar ? 'md:hidden' : ''}`}>
                <button
                  type="button"
                  onClick={() => setPrimaryTab('chat')}
                  title={tr(lang, 'chatTab')}
                  aria-label={tr(lang, 'chatTab')}
                  className="h-8 px-2 studio-ui-radius-sm text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{tr(lang, 'chatTab')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrimaryTab('files')}
                  title={tr(lang, 'filesTab')}
                  aria-label={tr(lang, 'filesTab')}
                  className="h-8 px-2 studio-ui-radius-sm text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <FolderCode className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{tr(lang, 'filesTab')}</span>
                </button>
                <span className="h-4 w-px bg-[var(--border-subtle)] mx-1 shrink-0" />
              </div>

              <button
                type="button"
                onClick={handleUndo}
                disabled={history.length === 0}
                title={lang === 'ar' ? 'تراجع' : 'Undo'}
                aria-label={lang === 'ar' ? 'تراجع' : 'Undo'}
                className="h-8 w-8 studio-ui-radius-sm flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 disabled:opacity-30 disabled:pointer-events-none shrink-0 transition-colors"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title={lang === 'ar' ? 'إعادة' : 'Redo'}
                aria-label={lang === 'ar' ? 'إعادة' : 'Redo'}
                className="h-8 w-8 studio-ui-radius-sm flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 disabled:opacity-30 disabled:pointer-events-none shrink-0 transition-colors"
              >
                <Redo2 className="w-4 h-4" />
              </button>

              <span className="h-4 w-px bg-[var(--border-subtle)] mx-1 shrink-0" />

              <button
                type="button"
                onClick={() => {
                  setToolMode('select');
                  setPendingPlaceType(null);
                }}
                title={tr(lang, 'select')}
                aria-label={tr(lang, 'select')}
                aria-pressed={toolMode === 'select'}
                className={`h-8 px-2 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  toolMode === 'select'
                    ? 'studio-elevated text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{tr(lang, 'select')}</span>
              </button>

              <div
                className={`relative flex items-center shrink-0 studio-ui-radius-sm transition-colors ${
                  toolMode === 'wire'
                    ? 'studio-elevated text-[var(--accent-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-slate-500/10'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (toolMode === 'wire') {
                      const curIdx = WIRE_COLORS.findIndex((c) => c.hex === activeWireColor);
                      setActiveWireColor(WIRE_COLORS[(curIdx + 1) % WIRE_COLORS.length].hex);
                    } else {
                      setToolMode('wire');
                      setPendingPlaceType(null);
                    }
                  }}
                  title={tr(lang, 'wire')}
                  aria-label={tr(lang, 'wire')}
                  aria-pressed={toolMode === 'wire'}
                  className={`h-8 ps-2 pe-1 text-xs flex items-center gap-1.5 whitespace-nowrap hover:text-[var(--text-primary)] ${
                    toolMode === 'wire' ? 'font-semibold text-[var(--accent-primary)] hover:text-[var(--accent-primary)]' : 'font-medium'
                  }`}
                >
                  <Cable className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">{tr(lang, 'wire')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowColorPicker((v) => !v);
                    setShowToolsMenu(false);
                    setShowViewsMenu(false);
                  }}
                  className="h-8 pe-2 ps-1 flex items-center"
                  aria-label={lang === 'ar' ? 'لون السلك' : 'Wire color'}
                  title={lang === 'ar' ? 'لون السلك' : 'Wire color'}
                >
                  <span
                    className="block w-3 h-3 rounded-full ring-1 ring-black/25 dark:ring-white/35"
                    style={{ backgroundColor: activeWireColor }}
                  />
                </button>
                {showColorPicker && (
                  <div className="fixed sm:absolute top-24 sm:top-10 start-2 sm:start-0 z-50 w-48 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-2.5 shadow-lg space-y-2.5">
                    <div className="grid grid-cols-5 gap-2">
                      {WIRE_COLORS.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          aria-label={c.hex}
                          onClick={() => {
                            setActiveWireColor(c.hex);
                            setToolMode('wire');
                            setShowColorPicker(false);
                          }}
                          className={`w-6 h-6 rounded-full ring-1 transition-transform ${
                            activeWireColor === c.hex
                              ? 'ring-2 ring-[var(--accent-primary)] ring-offset-2 ring-offset-[var(--bg-panel)] scale-105'
                              : 'ring-black/20 dark:ring-white/25 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAutoWireColor((v) => !v)}
                      className={`w-full px-2 py-1 rounded-md text-[10.5px] font-medium flex items-center justify-between border transition-colors ${
                        autoWireColor
                          ? 'bg-[var(--accent-primary)]/15 border-[var(--accent-primary)]/45 text-[var(--accent-primary)]'
                          : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-muted)]'
                      }`}
                    >
                      <span>{lang === 'ar' ? 'تلوين تلقائي VCC/GND' : 'Auto VCC/GND Color'}</span>
                      <span>{autoWireColor ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!selectedComp || COMPONENT_CATALOG[selectedComp.type].placement === 'probe'}
                onClick={() => selectedComp && handleRotateComponent(selectedComp.id)}
                title={lang === 'ar' ? 'تدوير (R)' : 'Rotate (R)'}
                aria-label={lang === 'ar' ? 'تدوير المكون المحدد' : 'Rotate selected component'}
                className="h-8 w-8 studio-ui-radius-sm flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 disabled:opacity-30 disabled:pointer-events-none shrink-0 transition-colors"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (selectedId) {
                    if (project.components.some((c) => c.id === selectedId)) handleDeleteComponent(selectedId);
                    else handleDeleteWire(selectedId);
                  } else {
                    setToolMode((m) => (m === 'delete' ? 'select' : 'delete'));
                  }
                }}
                title={tr(lang, 'deleteTool')}
                aria-label={tr(lang, 'deleteTool')}
                aria-pressed={toolMode === 'delete'}
                className={`h-8 w-8 studio-ui-radius-sm flex items-center justify-center shrink-0 transition-colors ${
                  toolMode === 'delete'
                    ? 'bg-rose-600 text-white'
                    : 'text-[var(--text-secondary)] hover:text-rose-500 hover:bg-slate-500/10'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              {/* Tools & Labs Popover */}
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowToolsMenu((v) => !v);
                    setShowViewsMenu(false);
                    setShowColorPicker(false);
                  }}
                  aria-expanded={showToolsMenu}
                  className={`h-8 px-2 studio-ui-radius-sm text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                    showToolsMenu || showAiBar || toolMode === 'bus' || toolMode === 'label' || toolMode === 'net' || toolMode === 'probe' || currentFlowOverlay
                      ? 'studio-elevated text-[var(--accent-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">{tr(lang, 'moreTools')}</span>
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                {showToolsMenu && (
                  <div className="fixed sm:absolute top-24 sm:top-10 start-2 sm:start-0 z-50 w-64 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-1.5 shadow-lg space-y-1 text-xs">
                    <div className="grid grid-cols-2 gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setToolMode('bus');
                          setPendingPlaceType(null);
                          setShowToolsMenu(false);
                        }}
                        className={`px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 transition-colors ${
                          toolMode === 'bus'
                            ? 'studio-accent-btn font-semibold'
                            : 'text-[var(--text-primary)] hover:bg-slate-500/10'
                        }`}
                      >
                        <GitFork className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? `ناقل ${busWidth}×` : `Bus ${busWidth}×`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolMode('label');
                          setShowToolsMenu(false);
                        }}
                        className={`px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 transition-colors ${
                          toolMode === 'label'
                            ? 'studio-accent-btn font-semibold'
                            : 'text-[var(--text-primary)] hover:bg-slate-500/10'
                        }`}
                      >
                        <Tag className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'تسمية عقدة' : 'Net Label'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolMode('net');
                          setShowToolsMenu(false);
                        }}
                        className={`px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 transition-colors ${
                          toolMode === 'net'
                            ? 'studio-accent-btn font-semibold'
                            : 'text-[var(--text-primary)] hover:bg-slate-500/10'
                        }`}
                      >
                        <Network className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'فحص الشبكة' : 'Inspect Net'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setToolMode('probe');
                          setShowToolsMenu(false);
                        }}
                        className={`px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 transition-colors ${
                          toolMode === 'probe'
                            ? 'studio-accent-btn font-semibold'
                            : 'text-[var(--text-primary)] hover:bg-slate-500/10'
                        }`}
                      >
                        <Activity className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'ar' ? 'مجس منطقي' : 'Logic Probe'}</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between px-2 py-1.5 border-t border-[var(--border-subtle)] text-[11px]">
                      <span className="text-[var(--text-muted)]">{lang === 'ar' ? 'عرض الناقل' : 'Bus width'}</span>
                      <div className="flex items-center gap-0.5 studio-inset border border-[var(--border-subtle)] p-0.5 studio-ui-radius-sm">
                        {[2, 4, 8].map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => {
                              setBusWidth(w);
                              setToolMode('bus');
                            }}
                            className={`px-1.5 py-0.5 studio-ui-radius-sm font-mono-tech text-[11px] transition-colors ${
                              busWidth === w
                                ? 'studio-elevated text-[var(--accent-primary)] font-semibold'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {w}×
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-1 flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          handleAutoTidyWires();
                          setShowToolsMenu(false);
                        }}
                        disabled={project.wires.length === 0}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center justify-between text-[var(--text-primary)] hover:bg-slate-500/10 disabled:opacity-40 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Wand2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                          <span>{lang === 'ar' ? 'ترتيب الأسلاك تلقائياً' : 'Auto-Tidy Wires'}</span>
                        </span>
                        <span className="font-mono-tech text-[10.5px] text-[var(--text-muted)]">
                          {project.wires.length}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCurrentFlowOverlay((c) => !c);
                          setWireVoltageOverlay((v) => !v);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center justify-between text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          <Zap className={`w-3.5 h-3.5 ${currentFlowOverlay ? 'text-emerald-500' : 'text-[var(--text-muted)]'}`} />
                          <span>{lang === 'ar' ? 'تدفق التيار والجهد' : 'Current & Voltage Flow'}</span>
                        </span>
                        <span className={`font-mono-tech text-[10.5px] ${currentFlowOverlay ? 'text-emerald-500 font-semibold' : 'text-[var(--text-muted)]'}`}>
                          {currentFlowOverlay ? (lang === 'ar' ? 'مفعل' : 'On') : (lang === 'ar' ? 'متوقف' : 'Off')}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowHealthModal(true);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center justify-between text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors"
                      >
                        <span className="flex items-center gap-2">
                          {totalAlertCount > 0 ? (
                            <ShieldAlert className={`w-3.5 h-3.5 ${criticalAlertCount > 0 ? 'text-rose-500' : 'text-amber-500'}`} />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                          )}
                          <span>{lang === 'ar' ? 'فحص سلامة الدارة (ERC)' : 'ERC Health Check'}</span>
                        </span>
                        <span
                          className={`font-mono-tech text-[10.5px] ${
                            criticalAlertCount > 0
                              ? 'text-rose-500 font-semibold'
                              : totalAlertCount > 0
                              ? 'text-amber-500 font-semibold'
                              : 'text-emerald-500'
                          }`}
                        >
                          {totalAlertCount > 0 ? totalAlertCount : 'OK'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowAiBar((v) => !v);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-2 text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors text-start"
                      >
                        <Sparkles className={`w-3.5 h-3.5 shrink-0 ${showAiBar ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'}`} />
                        <span>{lang === 'ar' ? 'مُنشئ الدارات بالذكاء الاصطناعي' : 'AI Circuit Builder'}</span>
                      </button>

                      {onOpenBuilderWithProject && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowToolsMenu(false);
                            onOpenBuilderWithProject(project);
                          }}
                          className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-2 text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors text-start"
                        >
                          <Wand2 className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                          <span>{lang === 'ar' ? 'فتح في مُنشئ الهاردوير' : 'Open in AI Hardware Builder'}</span>
                        </button>
                      )}
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-1 flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setShowTutorialPicker(true);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-2 text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors text-start"
                      >
                        <BookOpen className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span>{tr(lang, 'tutorials')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowToolsMenu(false);
                          if (project.components.length === 0) {
                            setToastMsg(lang === 'ar' ? 'أضف مكونات أولاً لتوليد دليل البناء.' : 'Place components on the board first to generate a step guide.');
                            return;
                          }
                          const generated = generateBreadboardGuideFromProject(project, lang);
                          setDynamicTutorial(generated);
                          setActiveTutorialId(generated.id);
                          setTutorialStepIdx(0);
                          setTutorialFocusNonce((n) => n + 1);
                          if (workspaceMode !== '3d' && workspaceMode !== '2d') setWorkspaceMode('3d');
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-2 text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors text-start"
                      >
                        <ListChecks className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span>{tr(lang, 'generateStepGuide')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShowPerfConverter(true);
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-2 text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors text-start"
                      >
                        <Workflow className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span>{tr(lang, 'convertPerfboard')}</span>
                      </button>
                    </div>

                    <div className="border-t border-[var(--border-subtle)] pt-1 flex flex-col gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          openSaveProjectDialog();
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-2 text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors text-start"
                      >
                        <Save className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span>{lang === 'ar' ? 'حفظ وتثبيت في مشاريعي' : 'Save & Pin Project'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onOpenThemeCustomizer();
                          setShowToolsMenu(false);
                        }}
                        className="w-full px-2 py-1.5 studio-ui-radius-sm text-xs font-medium flex items-center gap-2 text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors text-start"
                      >
                        <Sliders className="w-3.5 h-3.5 shrink-0 text-[var(--text-muted)]" />
                        <span>{tr(lang, 'studioSettings')}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* CENTER CLUSTER: Segmented Workspace Mode Switcher */}
            <div className="flex items-center gap-1 shrink-0">
              <div className="flex items-center studio-inset border border-[var(--border-subtle)] p-0.5 studio-ui-radius-sm shrink-0">
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('3d')}
                  aria-pressed={workspaceMode === '3d'}
                  className={`h-7 px-2.5 studio-ui-radius-sm text-xs font-mono-tech transition-colors whitespace-nowrap ${
                    workspaceMode === '3d'
                      ? 'studio-elevated text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  3D
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('2d')}
                  aria-pressed={workspaceMode === '2d'}
                  className={`h-7 px-2.5 studio-ui-radius-sm text-xs font-mono-tech transition-colors whitespace-nowrap ${
                    workspaceMode === '2d'
                      ? 'studio-elevated text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  2D
                </button>
                <button
                  type="button"
                  onClick={() => setWorkspaceMode('schematic')}
                  aria-pressed={workspaceMode === 'schematic'}
                  className={`hidden sm:inline-flex items-center h-7 px-2.5 studio-ui-radius-sm text-xs transition-colors whitespace-nowrap ${
                    workspaceMode === 'schematic'
                      ? 'studio-elevated text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tr(lang, 'schematicShort')}
                </button>
              </div>

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowViewsMenu((v) => !v);
                    setShowToolsMenu(false);
                    setShowColorPicker(false);
                  }}
                  aria-expanded={showViewsMenu}
                  className={`h-8 px-2 studio-ui-radius-sm text-xs font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                    isOverflowMode
                      ? 'studio-elevated text-[var(--accent-primary)] font-semibold border border-[var(--accent-primary)]/40'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                  }`}
                >
                  {isOverflowMode ? (
                    <>
                      <ActiveModeIcon className="w-3.5 h-3.5" />
                      <span>{activeModeEntry[1]}</span>
                    </>
                  ) : (
                    <span>{tr(lang, 'viewsMenu')}</span>
                  )}
                  <ChevronDown className="w-3 h-3 opacity-70" />
                </button>

                {showViewsMenu && (
                  <div className="fixed sm:absolute top-24 sm:top-10 end-2 sm:end-0 z-50 w-52 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-1.5 shadow-lg space-y-0.5 text-xs">
                    {workspaceModes.map(([modeId, lbl, Icon]) => (
                      <button
                        key={modeId}
                        type="button"
                        onClick={() => {
                          setWorkspaceMode(modeId);
                          if (modeId === 'solder') setToolMode('solder');
                          if (modeId === '2d') setRightTab('math');
                          setShowViewsMenu(false);
                        }}
                        className={`w-full px-2.5 py-1.5 studio-ui-radius-sm flex items-center gap-2 text-start text-xs font-medium transition-colors ${
                          workspaceMode === modeId
                            ? 'studio-accent-btn font-semibold'
                            : 'text-[var(--text-primary)] hover:bg-slate-500/10'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{lbl}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT CLUSTER: Simulation Primary CTA + Quiet Utility Controls */}
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={handleOpenCodeWorkbench}
                title={tr(lang, 'codeBtn')}
                aria-label={tr(lang, 'codeBtn')}
                aria-pressed={Boolean(mcuEditorCompId)}
                className={`h-8 px-2 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  mcuEditorCompId
                    ? 'studio-elevated text-[var(--accent-primary)] font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{tr(lang, 'codeBtn')}</span>
              </button>

              {showCatalogSidebar && (
                <button
                  type="button"
                  onClick={handleToggleScopeSheet}
                  title={tr(lang, 'scopeSerial')}
                  aria-label={tr(lang, 'scopeSerial')}
                  aria-pressed={scopeSheetOpen}
                  className={`h-8 px-2 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    scopeSheetOpen
                      ? 'studio-elevated text-[var(--accent-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                  }`}
                >
                  <Waves className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">{tr(lang, 'scopeSerial')}</span>
                </button>
              )}

              <span className="h-4 w-px bg-[var(--border-subtle)] mx-1 shrink-0" />

              <button
                type="button"
                onClick={() => setIsRunning((r) => !r)}
                className={`h-8 px-3 studio-ui-radius-sm flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isRunning
                    ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/35 hover:bg-rose-500/12 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500/35'
                    : 'bg-emerald-600 text-white hover:bg-emerald-500'
                }`}
              >
                {isRunning ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                <span className="hidden md:inline">
                  {isRunning ? tr(lang, 'stopSimulation') : tr(lang, 'startSimulation')}
                </span>
                <span className="hidden sm:inline-flex items-center gap-0.5 font-mono-tech text-[10.5px] opacity-85 tabular-nums">
                  <Clock className="w-2.5 h-2.5" />
                  {formatSimClock(simTimeDisplayMs)}
                </span>
              </button>

              <button
                type="button"
                onClick={handleStepClockOnce}
                title={tr(lang, 'stepClock')}
                aria-label={tr(lang, 'stepClock')}
                className="hidden sm:inline-flex h-8 w-8 studio-ui-radius-sm items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 shrink-0 transition-colors"
              >
                <StepForward className="w-3.5 h-3.5" />
              </button>

              <span className="hidden sm:block h-4 w-px bg-[var(--border-subtle)] mx-1 shrink-0" />

              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowCheckpoints((v) => !v);
                    setShowToolsMenu(false);
                    setShowViewsMenu(false);
                    setShowColorPicker(false);
                  }}
                  title={lang === 'ar' ? 'نقاط الحفظ السريعة' : 'Quick Checkpoints'}
                  aria-label={lang === 'ar' ? 'نقاط الحفظ السريعة' : 'Quick Checkpoints'}
                  className={`h-8 w-8 studio-ui-radius-sm flex items-center justify-center relative transition-colors ${
                    showCheckpoints
                      ? 'studio-elevated text-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {checkpoints.length > 0 && (
                    <span className="absolute -top-0.5 -end-0.5 min-w-[13px] h-[13px] px-0.5 rounded-full bg-[var(--accent-primary)] text-slate-950 text-[8.5px] font-bold flex items-center justify-center">
                      {checkpoints.length}
                    </span>
                  )}
                </button>
                {showCheckpoints && (
                  <div className="fixed sm:absolute top-24 sm:top-10 end-2 sm:end-0 z-50 w-64 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-2.5 shadow-xl space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-[var(--text-primary)]">
                      <span>{lang === 'ar' ? 'نقاط الحفظ السريعة' : 'Quick Checkpoints'}</span>
                      <button
                        type="button"
                        onClick={() => setShowCheckpoints(false)}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={checkpointLabel}
                        onChange={(e) => setCheckpointLabel(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveCheckpoint();
                        }}
                        placeholder={lang === 'ar' ? 'اسم اللقطة...' : 'Snapshot name...'}
                        className="flex-1 min-w-0 px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] text-[11px] outline-none focus:border-[var(--accent-primary)]"
                      />
                      <button
                        type="button"
                        onClick={handleSaveCheckpoint}
                        className="px-2.5 py-1 rounded-md bg-[var(--accent-primary)] text-slate-950 text-[11px] font-semibold whitespace-nowrap"
                      >
                        {lang === 'ar' ? 'حفظ' : 'Save'}
                      </button>
                    </div>
                    {checkpoints.length === 0 ? (
                      <p className="text-[10.5px] text-[var(--text-muted)] py-1">
                        {lang === 'ar' ? 'احفظ حالة الدائرة قبل أي تعديل للمقارنة أو الرجوع.' : 'Save a snapshot before edits to compare or rollback.'}
                      </p>
                    ) : (
                      <div className="space-y-1 max-h-48 overflow-y-auto">
                        {checkpoints.map((cp) => {
                          const dComps = cp.project.components.length - project.components.length;
                          const dWires = cp.project.wires.length - project.wires.length;
                          return (
                            <div
                              key={cp.id}
                              className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-md studio-elevated border border-[var(--border-subtle)] text-[11px]"
                            >
                              <button
                                type="button"
                                onClick={() => handleRestoreCheckpoint(cp.id)}
                                className="flex-1 text-start min-w-0 hover:text-[var(--accent-primary)] transition-colors"
                              >
                                <div className="font-medium truncate">{cp.label}</div>
                                <div className="font-mono-tech text-[9.5px] text-[var(--text-muted)]">
                                  {cp.project.components.length}P ({dComps >= 0 ? `+${dComps}` : dComps}) · {cp.project.wires.length}W ({dWires >= 0 ? `+${dWires}` : dWires})
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => setCheckpoints((prev) => prev.filter((item) => item.id !== cp.id))}
                                className="p-1 text-[var(--text-muted)] hover:text-rose-500"
                                aria-label="Delete checkpoint"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => circuitAudio.setPrefs({ enabled: !audioPrefs.enabled })}
                title={
                  lang === 'ar'
                    ? audioPrefs.enabled ? 'كتم الصوتيات التفاعلية' : 'تفعيل الصوتيات التفاعلية'
                    : audioPrefs.enabled ? 'Mute interactive audio' : 'Enable interactive audio'
                }
                aria-label={audioPrefs.enabled ? 'Mute audio' : 'Unmute audio'}
                className={`h-8 w-8 studio-ui-radius-sm flex items-center justify-center shrink-0 transition-colors ${
                  audioPrefs.enabled
                    ? 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                    : 'text-rose-400 hover:bg-rose-500/10'
                }`}
              >
                {audioPrefs.enabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={openSaveProjectDialog}
                title={lang === 'ar' ? 'حفظ وتثبيت في مشاريعي (Ctrl+S)' : 'Save & Pin to My Projects (Ctrl+S)'}
                aria-label={lang === 'ar' ? 'حفظ المشروع' : 'Save Project'}
                className="h-8 px-2 studio-ui-radius-sm text-xs font-medium text-[var(--text-primary)] hover:bg-slate-500/10 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Save className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                <span className="hidden sm:inline">{lang === 'ar' ? 'حفظ' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowShareModal(true)}
                title={tr(lang, 'shareExport')}
                aria-label={tr(lang, 'shareExport')}
                className="h-8 px-2 studio-ui-radius-sm text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{lang === 'ar' ? 'تصدير' : 'Export'}</span>
              </button>

              {showCatalogSidebar && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setScopeSheetOpen(false);
                      setBottomLabOpen((o) => !o);
                    }}
                    title={tr(lang, 'instrumentsDock')}
                    aria-label={tr(lang, 'instrumentsDock')}
                    className={`h-8 w-8 studio-ui-radius-sm flex items-center justify-center shrink-0 transition-colors ${
                      bottomLabOpen
                        ? 'studio-elevated text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                    } ${showActivityBar ? 'md:hidden' : ''}`}
                  >
                    <Activity className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setRightDrawerOpen((v) => !v)}
                    title={tr(lang, 'inspectorMore')}
                    aria-label={tr(lang, 'inspectorMore')}
                    className={`h-8 w-8 studio-ui-radius-sm flex items-center justify-center shrink-0 transition-colors ${
                      rightDrawerOpen
                        ? 'studio-elevated text-[var(--accent-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                    } ${showActivityBar ? 'md:hidden' : ''}`}
                  >
                    <PanelRight className="w-3.5 h-3.5" />
                  </button>

                  {totalAlertCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowHealthModal(true)}
                      title={lang === 'ar' ? 'فحص سلامة الدارة (ERC)' : 'ERC Health Check'}
                      className={`h-8 px-2 studio-ui-radius-sm text-xs font-mono-tech font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 hover:bg-slate-500/10 transition-colors ${
                        criticalAlertCount > 0 ? 'text-rose-500' : 'text-amber-500'
                      }`}
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                      <span>{totalAlertCount}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (window.innerWidth >= 1024) setLeftDrawerOpen((v) => !v);
                      else setMobilePartsOpen((v) => !v);
                    }}
                    title={tr(lang, 'componentLibrary')}
                    aria-label={tr(lang, 'componentLibrary')}
                    className={`h-8 px-2 studio-ui-radius-sm text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      leftDrawerOpen && !showActivityBar
                        ? 'studio-elevated text-[var(--accent-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                    } ${showActivityBar ? 'lg:hidden' : ''}`}
                  >
                    <Cpu className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{tr(lang, 'componentLibrary')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

      {/* ===== CONTEXTUAL SOLDERING BENCH RIBBON (Solderable Boards ONLY + Holder Clamp + Dual-Side Flip) ===== */}
      {workspaceMode === 'solder' && (
        <div className="relative z-20 min-h-[40px] shrink-0 studio-inset border-b border-[var(--border-subtle)] px-3 py-1 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 text-xs">
            {/* Solderable Board Variant Picker (ALL solderable board types, excludes plastic breadboard) */}
            <label className="flex items-center gap-1.5 px-2 py-1 rounded-md studio-surface border border-[var(--border-subtle)] text-[11px] shrink-0">
              <CircuitBoard className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <select
                value={protoConfig.variant === 'breadboard' ? 'phenolic_breadboard' : protoConfig.variant}
                onChange={(e) => {
                  const chosen = PROTOBOARD_VARIANTS.find(
                    (v) => v.variant === e.target.value && v.variant !== 'breadboard'
                  );
                  if (chosen) handleChangeProtoConfig({ ...chosen.defaultConfig });
                }}
                aria-label="Solderable Board Type"
                className="bg-transparent text-[11px] font-semibold text-[var(--text-primary)] outline-none cursor-pointer"
              >
                {PROTOBOARD_VARIANTS.filter((v) => v.variant !== 'breadboard').map((v) => (
                  <option key={v.variant} value={v.variant} className="bg-[var(--bg-panel)] text-[var(--text-primary)]">
                    {v.shortName}
                  </option>
                ))}
              </select>
            </label>

            {/* Solderable Board Physical Dimensions / Size Picker (all standard sizes 2x8 .. 12x18) */}
            <label className="flex items-center gap-1 px-2 py-1 rounded-md studio-surface border border-[var(--border-subtle)] text-[11px] shrink-0">
              <span className="text-[10px] opacity-70">{lang === 'ar' ? 'المقاس' : 'Size'}:</span>
              <select
                value={protoConfig.size === 'custom' ? '9x15' : protoConfig.size}
                onChange={(e) => {
                  const sz = e.target.value as Exclude<ProtoBoardSize, 'custom'>;
                  const dims = PROTO_SIZE_PRESETS[sz];
                  if (!dims) return;
                  const isPermaVariant = protoConfig.variant.startsWith('perma_');
                  handleChangeProtoConfig({
                    ...protoConfig,
                    size: sz,
                    rows: dims.rows,
                    cols: isPermaVariant ? 10 : dims.cols,
                    silkscreenLabel:
                      sz === '9x15' && protoConfig.variant === 'phenolic_breadboard'
                        ? '09cm*15cm-5'
                        : `${sz.replace('x', 'cm*')}cm`,
                  });
                }}
                aria-label="Solderable Board Size"
                className="bg-transparent text-[11px] font-mono-tech font-semibold text-[var(--text-primary)] outline-none cursor-pointer"
              >
                {(Object.keys(PROTO_SIZE_PRESETS) as Exclude<ProtoBoardSize, 'custom'>[]).map((sz) => (
                  <option key={sz} value={sz} className="bg-[var(--bg-panel)] text-[var(--text-primary)]">
                    {PROTO_SIZE_PRESETS[sz].label}
                  </option>
                ))}
              </select>
            </label>

            {/* Dual-Side Soldering Face Switcher */}
            <div className="flex items-center rounded-md studio-surface border border-[var(--border-subtle)] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setIsBoardFlipped(false);
                  setToolMode('select');
                  if (!boardHolder) {
                    onSetExternalCameraPreset({
                      position: [0.01, 20.5, 0.45],
                      target: [0, 0.25, 0],
                      nonce: Date.now(),
                    });
                  }
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  !isBoardFlipped
                    ? 'studio-accent-btn'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lang === 'ar' ? 'السطح العلوي (القطع)' : 'Top · Place Parts'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsBoardFlipped(true);
                  setToolMode('solder');
                  if (!boardHolder) {
                    onSetExternalCameraPreset({
                      position: [0.01, -17.5, 0.8],
                      target: [0, 0, 0],
                      nonce: Date.now(),
                    });
                  }
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  isBoardFlipped
                    ? 'bg-orange-500 text-slate-950'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lang === 'ar' ? 'السطح السفلي (اللحام)' : 'Bottom · Solder Pins'}
              </button>
            </div>

            {/* Optional Add / Remove MCAD Robotic Arm Holder + Wrist Rotate Flip */}
            <button
              type="button"
              onClick={() => {
                setBoardHolder((prev) => {
                  const next = !prev;
                  if (isBoardFlipped) {
                    onSetExternalCameraPreset(
                      next
                        ? { position: [3.2, 20.5, 6.2], target: [0, 3.0, 0], nonce: Date.now() }
                        : { position: [0.01, -17.5, 0.8], target: [0, 0.25, 0], nonce: Date.now() }
                    );
                  }
                  return next;
                });
              }}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                boardHolder
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-500'
                  : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title={
                lang === 'ar'
                  ? 'إضافة أو إلغاء حامل الذراع الميكانيكي القابل للدوران'
                  : 'Add or remove rotatable robotic arm PCB holder'
              }
            >
              {lang === 'ar'
                ? boardHolder
                  ? 'حامل الذراع ✓ (إلغاء)'
                  : '+ إضافة حامل الذراع'
                : boardHolder
                ? 'Arm Holder ✓ (Remove)'
                : '+ Add Arm Holder'}
            </button>

            {boardHolder && (
              <button
                type="button"
                onClick={handleFlipBoard}
                className="px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap border border-amber-500/45 bg-amber-500/15 text-amber-500 hover:bg-amber-500/25 transition-colors flex items-center gap-1"
                title={
                  lang === 'ar'
                    ? 'تدوير مفصل الذراع 180° لتقليب سطح البوردة (B)'
                    : 'Rotate arm wrist 180° to flip PCB surface (B)'
                }
              >
                <RotateCw className="w-3 h-3" />
                <span>{lang === 'ar' ? 'تدوير الذراع (B)' : 'Rotate Arm (B)'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleToggleAutoSolderMode}
              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap border ${
                project.autoSolderMode
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-500'
                  : 'bg-amber-500/15 border-amber-500/40 text-amber-500'
              }`}
            >
              Auto-Solder: {project.autoSolderMode ? 'ON' : 'OFF (Manual)'}
            </button>

            {(
              [
                ['joint', 'Iron + Wire (S/W)'],
                ['bridge', 'Bridge'],
                ['desolder', 'Pump (D)'],
                ['hot_air', 'Hot Air'],
              ] as const
            ).map(([sub, lbl]) => (
              <button
                key={sub}
                type="button"
                onClick={() => {
                  setToolMode('solder');
                  setSolderSubMode(sub);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap ${
                  toolMode === 'solder' && solderSubMode === sub
                    ? 'bg-orange-500 text-slate-950 font-semibold'
                    : 'studio-elevated border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lbl}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setToolMode((m) => (m === 'track_cut' ? 'solder' : 'track_cut'))}
              className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 whitespace-nowrap ${
                toolMode === 'track_cut'
                  ? 'bg-rose-500 text-white font-semibold'
                  : 'studio-elevated border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Scissors className="w-3 h-3" /> Track Cutter
            </button>

            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md studio-surface border border-[var(--border-subtle)] font-mono-tech text-[11px]">
              <Flame className="w-3 h-3 text-orange-500" />
              <span>{solderTempC}°C</span>
              <input
                type="range"
                min={200}
                max={450}
                step={10}
                value={solderTempC}
                onChange={(e) => setSolderTempC(Number(e.target.value))}
                className="w-16 accent-orange-500"
              />
            </div>

            <button
              type="button"
              onClick={handleAutoSolderPins}
              className="px-2.5 py-1 rounded-md bg-orange-500/20 border border-orange-500/40 text-orange-500 text-[11px] font-semibold whitespace-nowrap"
            >
              Solder All Leads
            </button>
          </div>
        </div>
      )}

      {/* Share Link / Toast Banner */}
      {openedFromShareLink && (
        <div className="bg-cyan-500/15 border-b border-cyan-500/30 px-4 py-1.5 flex items-center justify-between text-xs text-cyan-200 shrink-0">
          <span>
            {lang === 'ar'
              ? 'تعرض رابط دائرة مشترك · عدّل بحرية أو احفظه في مشاريعي.'
              : 'Viewing shared circuit link · Edit freely or save to My Projects.'}
          </span>
          <button type="button" onClick={onDismissShareBanner} className="text-cyan-300 hover:text-white font-semibold">
            {lang === 'ar' ? 'إغلاق' : 'Dismiss'}
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="fixed top-24 end-4 z-50 rounded-xl bg-emerald-500 text-slate-950 px-3.5 py-2 text-xs font-semibold shadow-xl">
          {toastMsg}
        </div>
      )}

      {/* ===== MAIN WORKBENCH: ACTIVITY/SIDEBAR + VIEWPORT ===== */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Center Main Viewport + Expandable Instruments */}
        <main className="order-2 flex-1 flex flex-col overflow-hidden relative min-w-0">
          <div className="flex-1 relative overflow-hidden">
            {/* Short Circuit Alert Overlay */}
            {snapshot.shortCircuit && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-red-600/95 text-white px-3.5 py-1.5 rounded-xl shadow-xl flex items-center gap-2 text-xs font-semibold">
                <OctagonAlert className="w-4 h-4 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'تم اكتشاف قصر في الدائرة — راجع توصيلات الطاقة والأرضي'
                    : 'SHORT CIRCUIT DETECTED — Check supply wiring'}
                </span>
              </div>
            )}

            {/* Tinkercad Floating Top-Left Property Inspector Card */}
            {(selectedComp || selectedWire) &&
              !rightDrawerOpen &&
              (workspaceMode === '3d' ||
                workspaceMode === '2d' ||
                workspaceMode === 'solder' ||
                workspaceMode === 'schematic' ||
                workspaceMode === 'pcb') && (
                <div
                  className={`pointer-events-none absolute z-20 ${
                    activeTutorialTrack
                      ? 'bottom-14 start-2 sm:bottom-auto sm:top-3 sm:end-3'
                      : 'bottom-14 start-2 sm:bottom-auto sm:top-3 sm:start-3'
                  }`}
                >
                  <ComponentInspector
                    selectedComp={selectedComp}
                    selectedWire={selectedWire}
                    netLabels={netLabels}
                    snapshot={snapshot}
                    protoConfig={protoConfig}
                    lang={lang}
                    onChangeProtoConfig={handleChangeProtoConfig}
                    onOpenSaveModule={() => setShowSaveModuleModal(true)}
                    onUpdateCompProps={handleUpdateCompProps}
                    onRotateComponent={handleRotateComponent}
                    onUpdateWire={handleUpdateWire}
                    onAddWireBend={handleAddWireBend}
                    onSetNetLabel={handleSetNetLabel}
                    onRemoveNetLabel={handleRemoveNetLabel}
                    onOpenMcuEditor={(compId) => setMcuEditorCompId(compId)}
                    onDeleteSelected={() => {
                      if (selectedComp) handleDeleteComponent(selectedComp.id);
                      else if (selectedWire) handleDeleteWire(selectedWire.id);
                    }}
                    onDeselect={() => setSelectedId(null)}
                    onOpenAdvanced={() => {
                      setRightTab('properties');
                      setRightDrawerOpen(true);
                    }}
                  />
                </div>
              )}

            {/* AI Circuit Bar Floating */}
            <AiCircuitBar
              open={showAiBar}
              lang={lang}
              protoConfig={protoConfig}
              occupiedHoles={project.components.flatMap((c) => c.pinHoles)}
              onApplyCircuit={handleApplyAiCircuit}
              onOpenFullBuilder={
                onOpenBuilderWithPrompt
                  ? (q) => {
                      setShowAiBar(false);
                      onOpenBuilderWithPrompt(q);
                    }
                  : undefined
              }
              onClose={() => setShowAiBar(false)}
            />

            {/* Live Actionable Stress / Error Alert Pill */}
            {snapshot.alerts.length > 0 && (() => {
              const topAlert = snapshot.alerts.find((a) => a.severity === 'error') ?? snapshot.alerts[0];
              const sig = `${topAlert.id}:${topAlert.title}:${topAlert.severity}`;
              if (dismissedAlertSig === sig) return null;
              const isErr = topAlert.severity === 'error';
              return (
                <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 z-20 max-w-[min(92vw,440px)] flex items-center gap-2 px-3 py-1.5 rounded-xl border shadow-xl backdrop-blur-md text-[11px] transition-all"
                  style={{
                    backgroundColor: isErr ? 'rgba(127,29,29,0.88)' : 'rgba(120,53,15,0.88)',
                    borderColor: isErr ? 'rgba(248,113,113,0.6)' : 'rgba(251,191,36,0.55)',
                    color: '#F8FAFC',
                  }}
                >
                  <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${isErr ? 'text-rose-300' : 'text-amber-300'}`} />
                  <button
                    type="button"
                    onClick={() => setShowHealthModal(true)}
                    className="min-w-0 text-start hover:underline"
                  >
                    <span className="font-semibold">{topAlert.title}</span>
                    {topAlert.detail && (
                      <span className="opacity-85 ms-1.5 hidden sm:inline">· {topAlert.detail}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissedAlertSig(sig)}
                    aria-label="Dismiss alert"
                    className="p-0.5 rounded hover:bg-white/15 shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              );
            })()}

            {/* Guided Tutorial Floating Overlay */}
            {activeTutorialTrack && activeTutorialStep && tutorialEval && (
              <div className="pointer-events-none absolute top-3 start-3 z-20">
                <TutorialOverlay
                  track={activeTutorialTrack}
                  lang={lang}
                  stepIndex={tutorialStepIdx}
                  step={activeTutorialStep}
                  evaluation={tutorialEval}
                  isSimRunning={isRunning}
                  truthTableResult={truthTableResult}
                  missionCompleted={isCurrentMissionComplete}
                  onRunTruthTable={activeTutorialTrack.truthTable ? handleRunTruthTable : undefined}
                  onPrevStep={() => {
                    setTutorialStepIdx((i) => Math.max(0, i - 1));
                    setTutorialFocusNonce((n) => n + 1);
                  }}
                  onNextStep={() => {
                    setTutorialStepIdx((i) => Math.min(activeTutorialTrack.steps.length - 1, i + 1));
                    setTutorialFocusNonce((n) => n + 1);
                  }}
                  onJumpStep={(idx) => {
                    setTutorialStepIdx(idx);
                    setTutorialFocusNonce((n) => n + 1);
                  }}
                  onFocusHoles={() => setTutorialFocusNonce((n) => n + 1)}
                  onArmPlaceTool={(s) => {
                    if (s.componentType) {
                      setPendingPlaceType(s.componentType);
                      setToolMode('place');
                    }
                  }}
                  onAutoPlaceStep={(s) => {
                    if (s.componentType && s.anchorHole) handlePlaceComponent(s.componentType, s.anchorHole, s.componentProps);
                  }}
                  onArmWireTool={(w) => {
                    setActiveWireColor(w.color);
                    setToolMode('wire');
                  }}
                  onAutoWireOne={(w) => {
                    handleAddWire(w.fromHole, w.toHole, w.color);
                  }}
                  onAutoWireAll={(wiresToAdd) => {
                    if (wiresToAdd.length === 0) return;
                    commitProject((prev) => ({
                      ...prev,
                      wires: [
                        ...prev.wires,
                        ...wiresToAdd.map((w, idx) => ({
                          id: `w_tut_${Date.now()}_${idx}`,
                          fromHole: w.fromHole,
                          toHole: w.toHole,
                          color: w.color,
                        })),
                      ],
                    }));
                  }}
                  onStartSimulation={() => setIsRunning(true)}
                  onSwitchTrack={() => setShowTutorialPicker(true)}
                  onResetTutorial={() => handleStartTutorial(activeTutorialTrack.id, true)}
                  onExit={() => {
                    setActiveTutorialId(null);
                    setDynamicTutorial(null);
                    setTruthTableResult(null);
                  }}
                />
              </div>
            )}

            {/* Probe Floating Readout */}
            {probedHole && (
              <div className="absolute top-3 end-3 z-20 w-72" dir="ltr">
                <LogicProbePanel
                  probedHole={probedHole}
                  snapshot={snapshot}
                  components={project.components}
                  onClose={() => setProbedHole(null)}
                />
              </div>
            )}

            {(workspaceMode === '3d' || workspaceMode === 'solder') && (
              <div dir="ltr" className="w-full h-full">
              <Breadboard3DCanvas
                dualBoard={boardCount > 1}
                boardCount={boardCount}
                mergedBoards={mergedBoards}
                bridgePowerRails={bridgePowerRails}
                boardStyle={boardStyle}
                protoConfig={protoConfig}
                trackCuts={trackCuts}
                snapPrecision={studioProfile.viewport.snapPrecision}
                xrayOpacity={studioProfile.viewport.xrayOpacity}
                ambientIntensity={studioProfile.viewport.ambientIntensity}
                shadowQuality={studioProfile.viewport.shadowQuality}
                studioTheme={studioProfile.theme}
                customColors={studioProfile.customColors}
                autoSolderMode={project.autoSolderMode ?? true}
                thermalHeatmap={thermalHeatmap}
                diffOverlay={diffOverlay}
                collabPeers={collabPeers}
                wireVoltageOverlay={wireVoltageOverlay}
                currentFlowOverlay={currentFlowOverlay}
                externalCameraPreset={externalCameraPreset}
                cameraGetterRef={cameraGetterRef}
                components={project.components}
                wires={project.wires}
                netLabels={netLabels}
                solderJoints={solderJoints}
                solderBridges={solderBridges}
                solderSubMode={solderSubMode}
                solderTempC={solderTempC}
                snapshot={snapshot}
                toolMode={toolMode}
                activeWireColor={activeWireColor}
                activeNetLabelName={activeNetLabelName}
                busWidth={busWidth}
                pendingPlaceType={pendingPlaceType}
                draggingLibraryType={draggingLibraryType}
                selectedId={selectedId}
                probedHole={probedHole}
                highlightedNetId={highlightedNetId}
                onSelect={setSelectedId}
                onAddWire={handleAddWire}
                onAddBus={handleAddBus}
                onDeleteWire={handleDeleteWire}
                onUpdateWire={handleUpdateWire}
                onSetNetLabel={handleSetNetLabel}
                onRemoveNetLabel={handleRemoveNetLabel}
                onChangeActiveNetLabelName={setActiveNetLabelName}
                onSolderHole={handleSolderHole}
                onSolderBridge={handleSolderBridge}
                onDesolderJoint={handleDesolderJoint}
                onDesolderBridge={handleDesolderBridge}
                onToggleTrackCut={handleToggleTrackCut}
                onChangeSolderSubMode={setSolderSubMode}
                onChangeSolderTempC={setSolderTempC}
                onToggleBoardStyle={handleToggleBoardStyle}
                onAutoSolderPins={handleAutoSolderPins}
                onPlaceComponent={(type, hole, extraProps) => handlePlaceComponent(type, hole, extraProps)}
                onMoveComponent={handleMoveComponent}
                onUpdateCompProps={handleUpdateCompProps}
                onDeleteComponent={handleDeleteComponent}
                onToggleComponentInteraction={handleToggleInteraction}
                onProbeHole={handleBoardHoleProbe}
                onHighlightNet={(netId) => setHighlightedNetId(netId)}
                onCancelPlace={() => { setPendingPlaceType(null); setToolMode('select'); }}
                onCursorMove3D={(holeId, x, y, z) => {
                  if (collabConnected) collabClientRef.current?.broadcastCursor(x, y, z, holeId);
                }}
                onFlipBoard={handleFlipBoard}
                onRegisterSceneExporter={handleRegisterSceneExporter}
                onRegisterPngExporter={handleRegisterPngExporter}
                tutorialTarget={tutorialTarget}
                tutorialFocusNonce={tutorialFocusNonce}
                boardHolder={workspaceMode === 'solder' && boardHolder}
                isBoardFlipped={isBoardFlipped}
                workspaceMode={workspaceMode}
                lang={lang}
              />
              </div>
            )}

            {workspaceMode === '2d' && (
              <BreadboardCanvas
                dualBoard={boardCount > 1}
                boardCount={boardCount}
                mergedBoards={mergedBoards}
                bridgePowerRails={bridgePowerRails}
                boardStyle={boardStyle}
                protoConfig={protoConfig}
                trackCuts={trackCuts}
                components={project.components}
                wires={project.wires}
                netLabels={netLabels}
                solderJoints={solderJoints}
                solderBridges={solderBridges}
                solderSubMode={solderSubMode}
                solderTempC={solderTempC}
                snapshot={snapshot}
                toolMode={toolMode}
                activeWireColor={activeWireColor}
                activeNetLabelName={activeNetLabelName}
                busWidth={busWidth}
                pendingPlaceType={pendingPlaceType}
                selectedId={selectedId}
                probedHole={probedHole}
                highlightedNetId={highlightedNetId}
                view3D={false}
                onSelect={setSelectedId}
                onAddWire={handleAddWire}
                onAddBus={handleAddBus}
                onDeleteWire={handleDeleteWire}
                onSetNetLabel={handleSetNetLabel}
                onRemoveNetLabel={handleRemoveNetLabel}
                onChangeActiveNetLabelName={setActiveNetLabelName}
                onSolderHole={handleSolderHole}
                onSolderBridge={handleSolderBridge}
                onDesolderJoint={handleDesolderJoint}
                onDesolderBridge={handleDesolderBridge}
                onToggleTrackCut={handleToggleTrackCut}
                onChangeSolderSubMode={setSolderSubMode}
                onChangeSolderTempC={setSolderTempC}
                onToggleBoardStyle={handleToggleBoardStyle}
                onAutoSolderPins={handleAutoSolderPins}
                onPlaceComponent={(type, hole) => handlePlaceComponent(type, hole)}
                onMoveComponent={handleMoveComponent}
                onDeleteComponent={handleDeleteComponent}
                onToggleComponentInteraction={handleToggleInteraction}
                onProbeHole={handleBoardHoleProbe}
                onHighlightNet={setHighlightedNetId}
                onCancelPlace={() => { setPendingPlaceType(null); setToolMode('select'); }}
                onRegisterPngExporter={handleRegisterPngExporter}
                tutorialTarget={tutorialTarget}
              />
            )}

            {workspaceMode === 'pcb' && (
              <PcbView
                project={project}
                snapshot={snapshot}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onChangePcb={handleChangePcb}
                studioTheme={studioProfile.theme}
                customColors={studioProfile.customColors}
              />
            )}

            {workspaceMode === 'schematic' && (
              <SchematicView
                components={project.components}
                wires={project.wires}
                netLabels={netLabels}
                solderBridges={solderBridges}
                protoConfig={protoConfig}
                trackCuts={trackCuts}
                projectName={project.name}
                snapshot={snapshot}
                boardCount={boardCount}
                bridgePowerRails={bridgePowerRails}
                selectedId={selectedId}
                toolMode={toolMode}
                activeWireColor={activeWireColor}
                activeNetLabelName={activeNetLabelName}
                pendingPlaceType={pendingPlaceType}
                onSelect={setSelectedId}
                onChangeToolMode={setToolMode}
                onChangeActiveNetLabelName={setActiveNetLabelName}
                onSetNetLabel={handleSetNetLabel}
                onRemoveNetLabel={handleRemoveNetLabel}
                onPlaceComponentAtSchematic={handlePlaceComponentAtSchematic}
                onCancelPlace={() => { setPendingPlaceType(null); setToolMode('select'); }}
                onUpdateCompProps={handleUpdateCompProps}
                onAddWire={handleAddWire}
                onDeleteWire={handleDeleteWire}
                onDeleteComponent={handleDeleteComponent}
                onToggleComponentInteraction={handleToggleInteraction}
              />
            )}

            {workspaceMode === 'arena' && (
              <UnifiedRoboticsMcadArena
                initialTab="arena"
                tabNonce={workspaceModeNonce}
                lang={lang}
                isLightMode={isLightColor(studioProfile.customColors.panelBgHex)}
                accentHex={studioProfile.accentColor}
                studioTheme={studioProfile.theme}
                customColors={studioProfile.customColors}
                project={project}
                snapshot={snapshot}
                simRunning={isRunning}
                onUpdateSensorProps={(compId, patch) => handleUpdateCompProps(compId, patch)}
                onExitToCircuit={() => setWorkspaceMode('3d')}
              />
            )}

            {workspaceMode === 'bom' && (
              <BomTableView
                projectName={project.name}
                components={project.components}
                wires={project.wires}
                snapshot={snapshot}
                selectedId={selectedId}
                pcb={project.pcb}
                lang={lang}
                onSelectAndView3D={(id) => {
                  setSelectedId(id);
                  setWorkspaceMode('3d');
                }}
              />
            )}
          </div>

          {/* Mobile Component Sheet (positioned cleanly above unified bottom bar) */}
          {showCatalogSidebar && (
            <div className="lg:hidden">
              <ComponentDrawer
                variant="mobile-sheet"
                open={mobilePartsOpen}
                onToggleOpen={() => setMobilePartsOpen((v) => !v)}
                pendingPlaceType={pendingPlaceType}
                lang={lang}
                protoConfig={protoConfig}
                onChangeProtoConfig={handleChangeProtoConfig}
                customModules={studioProfile.customModules}
                onPlaceCustomModule={handlePlaceCustomModule}
                onOpenCustomIcCreator={() => setShowCustomIcModal(true)}
                onOpenSaveModule={() => setShowSaveModuleModal(true)}
                onSpawnKitBundle={handleSpawnKitBundle}
                onDragStartComponent={setDraggingLibraryType}
                onPickComponent={(type) => {
                  setPendingPlaceType(type);
                  setToolMode('place');
                }}
              />
            </div>
          )}

          {/* Virtual Oscilloscope & Serial Monitor Slide-Up Bottom Sheet */}
          {showCatalogSidebar && (
            <OscilloscopeBottomSheet
              open={scopeSheetOpen}
              onClose={() => {
                setScopeSheetOpen(false);
                setPendingScopePickCh(null);
              }}
              lang={lang}
              projectName={project.name}
              samples={scopeSamples}
              serialLogs={serialLogs}
              onPushSerialLog={(entry) => setSerialLogs((prev) => [...prev.slice(-99), entry])}
              onClearSerialLogs={() => setSerialLogs([])}
              components={project.components}
              netLabels={netLabels}
              snapshot={snapshot}
              ch1Hole={effectiveCh1Hole}
              ch2Hole={effectiveCh2Hole}
              onChangeChannelHole={handleChangeScopeChannelHole}
              onPlaceProbe={(probeType) => {
                setPendingPlaceType(probeType);
                setToolMode('place');
              }}
              onDeleteProbe={(id) => {
                const target = projectRef.current.components.find((c) => c.id === id);
                if (target?.type === 'SCOPE_CH1') setScopeVirtualCh1Hole(null);
                else if (target?.type === 'SCOPE_CH2') setScopeVirtualCh2Hole(null);
                handleDeleteComponent(id);
              }}
              pickingChannel={pendingScopePickCh}
              onStartPickOnBoard={(ch) => {
                setPendingScopePickCh(ch);
                setToolMode(ch ? 'probe' : 'select');
              }}
              probedHole={probedHole}
              isPaused={scopePaused}
              onTogglePause={() => setScopePaused((p) => !p)}
              onClearSamples={() => setScopeSamples([])}
              onOpenFullInstruments={() => {
                setScopeSheetOpen(false);
                setPendingScopePickCh(null);
                setBottomLabOpen(true);
              }}
            />
          )}

          {/* Expandable Lab Instruments (0px when closed) */}
          {showCatalogSidebar && (
            <BottomInstrumentsDrawer
              open={bottomLabOpen}
              onToggleOpen={() => setBottomLabOpen((o) => !o)}
              project={project}
              samples={scopeSamples}
              components={project.components}
              snapshot={snapshot}
              isPaused={scopePaused}
              funcGen={funcGen}
              onChangeFuncGen={setFuncGen}
              onTogglePause={() => setScopePaused((p) => !p)}
              onPlaceProbe={(probeType) => {
                setPendingPlaceType(probeType);
                setToolMode('place');
              }}
              onDeleteComponent={handleDeleteComponent}
            />
          )}
        </main>

        {/* Configurable Left / Right Component Catalog Drawer (Desktop lg+) */}
        {leftDrawerOpen && showCatalogSidebar && (
          <aside
            className={`hidden lg:flex lg:flex-col lg:w-64 xl:w-[272px] shrink-0 studio-surface h-full overflow-hidden ${
              sidebarOnLeft
                ? 'order-1 border-e border-[var(--border-subtle)]'
                : 'order-3 border-s border-[var(--border-subtle)]'
            }`}
          >
            <ComponentDrawer
              variant="desktop-embedded"
              open
              onToggleOpen={() => {}}
              pendingPlaceType={pendingPlaceType}
              lang={lang}
              protoConfig={protoConfig}
              onChangeProtoConfig={handleChangeProtoConfig}
              customModules={studioProfile.customModules}
              onPlaceCustomModule={handlePlaceCustomModule}
              onDeleteCustomModule={(id) =>
                onUpdateProfile({ customModules: studioProfile.customModules.filter((m) => m.id !== id) })
              }
              onOpenCustomIcCreator={() => setShowCustomIcModal(true)}
              onOpenSaveModule={() => setShowSaveModuleModal(true)}
              onSpawnKitBundle={handleSpawnKitBundle}
              onDragStartComponent={setDraggingLibraryType}
              onPickComponent={(type) => {
                setPendingPlaceType(type);
                setToolMode('place');
              }}
            />
          </aside>
        )}

        {/* On-Demand Advanced Studio Drawer (Pinout / Serial / Health / Collab) */}
        {rightDrawerOpen && showCatalogSidebar && (
          <div className="fixed inset-y-0 right-0 z-40 flex md:static md:z-auto order-4 h-full shadow-2xl md:shadow-none">
            <button
              type="button"
              aria-label="Close side drawer"
              onClick={() => setRightDrawerOpen(false)}
              className="md:hidden fixed inset-0 bg-black/40 -z-10"
            />
            <RightStudioDrawer
              activeTab={rightTab}
              onChangeTab={setRightTab}
              projectId={projectId}
              project={project}
              selectedComp={selectedComp}
              selectedWire={selectedWire}
              netLabels={netLabels}
              snapshot={snapshot}
              protoConfig={protoConfig}
              lang={lang}
              serialLogs={serialLogs}
              thermalHeatmap={thermalHeatmap}
              onToggleThermalHeatmap={() => setThermalHeatmap((t) => !t)}
              onChangeProtoConfig={handleChangeProtoConfig}
              onOpenSaveModule={() => setShowSaveModuleModal(true)}
              onUpdateCompProps={handleUpdateCompProps}
              onRotateComponent={handleRotateComponent}
              onUpdateWire={handleUpdateWire}
              onAddWireBend={handleAddWireBend}
              onSetNetLabel={handleSetNetLabel}
              onRemoveNetLabel={handleRemoveNetLabel}
              onOpenMcuEditor={(compId) => setMcuEditorCompId(compId)}
              onDeleteSelected={() => {
                if (selectedComp) handleDeleteComponent(selectedComp.id);
                else if (selectedWire) handleDeleteWire(selectedWire.id);
              }}
              onDeselect={() => setSelectedId(null)}
              onProbeHole={(holeId) => setProbedHole(holeId)}
              probedHole={probedHole}
              onSelectComponent={(id) => setSelectedId(id)}
              onUpdateRealWorldPhysics={(cfg) =>
                commitProject((prev) => ({ ...prev, realWorldPhysics: cfg }))
              }
              onApplyProjectFault={(faulted) => setProject(cloneProject(faulted))}
              onClearSerialLogs={() => setSerialLogs([])}
              collabConnected={collabConnected}
              collabTransport={collabTransport}
              collabRoomId={collabRoomId}
              collabUserName={collabUserName}
              collabPeers={collabPeers}
              chatMessages={chatMessages}
              annotations={annotations}
              activeDiffSnapId={diffSnapshot?.id ?? null}
              onJoinRoom={handleJoinCollab}
              onLeaveRoom={handleLeaveCollab}
              onBroadcastProject={() => collabClientRef.current?.broadcastProject(project)}
              onSendChat={(text) => collabClientRef.current?.sendChat(text)}
              onAddAnnotation={(holeId, text) => collabClientRef.current?.sendAnnotation(holeId, text)}
              onRestoreSnapshot={(proj) => {
                commitProject(() => cloneProject(proj));
                setDiffSnapshot(null);
              }}
              onToggleDiffSnapshot={(snap) => setDiffSnapshot(snap)}
            />
          </div>
        )}
      </div>
            </>
          )}
        </div>
      </div>

      {/* ===== MODALS ===== */}
      <PerfboardConverterModal
        open={showPerfConverter}
        project={project}
        onApplyConversion={(converted) => {
          commitProject(() => converted);
          setWorkspaceMode('solder');
          setToastMsg('Converted to solderable Perma-Proto with A* bottom tracks!');
        }}
        onClose={() => setShowPerfConverter(false)}
      />

      <ShareExportModal
        open={showShareModal}
        project={project}
        workspaceView={workspaceMode}
        lang={lang}
        onExportBreadboardPng={handleExportBreadboardPng}
        onGetSceneRoot={() => sceneRootGetterRef.current?.() ?? null}
        onImportProject={(imported) => {
          commitProject(() => cloneProject(imported));
          setToastMsg(`Imported "${imported.name}"`);
        }}
        onForkProject={() => {
          commitProject((prev) => ({ ...prev, name: `${prev.name} (Fork)` }));
          setToastMsg('Forked project copy!');
        }}
        onClose={() => setShowShareModal(false)}
      />

      <HealthDiagnosticsPanel
        open={showHealthModal}
        snapshot={snapshot}
        components={project.components}
        wires={project.wires}
        solderJoints={solderJoints}
        solderBridges={solderBridges}
        trackCuts={trackCuts}
        protoConfig={protoConfig}
        onSelectComponent={(id) => setSelectedId(id)}
        onProbeHole={(holeId) => setProbedHole(holeId)}
        onClose={() => setShowHealthModal(false)}
      />

      <ChallengesPanel
        open={showChallenges}
        activeChallengeId={activeChallengeId}
        completedIds={completedChallengeIds}
        components={project.components}
        snapshot={snapshot}
        tracker={challengeTrackerRef.current}
        onSelectChallenge={(id) => {
          setActiveChallengeId(id);
          challengeTrackerRef.current = createEmptyChallengeTracker();
        }}
        onStartBlankForChallenge={() => {
          commitProject(() => cloneProject(TEMPLATE_EMPTY));
          setShowChallenges(false);
        }}
        onClose={() => setShowChallenges(false)}
      />

      <McuEditorModal
        open={Boolean(mcuEditorComp)}
        comp={mcuEditorComp}
        project={project}
        serialLogs={serialLogs}
        lang={lang}
        onUpdateProps={handleUpdateCompProps}
        onPushSerialLog={(entry) => setSerialLogs((prev) => [...prev.slice(-99), entry])}
        onClearLogs={() => setSerialLogs([])}
        onClose={() => setMcuEditorCompId(null)}
      />

      <TutorialPickerModal
        open={showTutorialPicker}
        lang={lang}
        activeTrackId={activeTutorialId}
        completedMissionIds={progress?.completedMissions}
        truthTablePassedIds={progress?.truthTablePassed}
        onStartTrack={handleStartTutorial}
        onClose={() => setShowTutorialPicker(false)}
      />

      <CustomIcCreatorModal
        open={showCustomIcModal}
        onCreateAndPlace={handleCreateCustomIcAndPlace}
        onClose={() => setShowCustomIcModal(false)}
      />

      <SaveModuleModal
        open={showSaveModuleModal}
        components={project.components}
        wires={project.wires}
        solderBridges={solderBridges}
        netLabels={netLabels}
        onSaveModule={handleSaveCustomModule}
        onClose={() => setShowSaveModuleModal(false)}
      />

      {showSaveProjectModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSaveToDashboard(saveProjectTitle, false);
            }}
            className="w-full max-w-md rounded-2xl studio-surface border border-[var(--border-subtle)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl studio-inset border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent-primary)]">
                  <Pin className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    {lang === 'ar' ? 'حفظ وتثبيت في مشاريعي' : 'Save & Pin to My Projects'}
                  </h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {lang === 'ar'
                      ? 'سيتم تثبيت المشروع كنافذة جاهزة داخل صفحة مشاريعي'
                      : 'Pins this circuit as a quick-launch window inside My Projects'}
                  </p>
                </div>
              </div>
            </div>

            <label className="block space-y-1.5 text-xs">
              <span className="font-semibold text-[var(--text-secondary)]">
                {lang === 'ar' ? 'اسم المشروع' : 'Project Name'}
              </span>
              <input
                type="text"
                autoFocus
                value={saveProjectTitle}
                onChange={(e) => setSaveProjectTitle(e.target.value)}
                placeholder={lang === 'ar' ? 'مثال: مؤشر LED بمتحكم 555' : 'e.g. 555 Timer Blinker'}
                className="w-full rounded-xl studio-inset border border-[var(--border-subtle)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent-primary)]"
              />
            </label>

            <div className="flex items-center justify-between text-[11px] font-mono-tech px-3 py-2 rounded-xl studio-inset text-[var(--text-secondary)]">
              <span>{project.components.length} {lang === 'ar' ? 'قطعة' : 'parts'}</span>
              <span>{project.wires.length} {lang === 'ar' ? 'سلك' : 'wires'}</span>
              <span>
                {protoConfig.variant === 'breadboard'
                  ? 'Breadboard'
                  : PROTOBOARD_VARIANTS.find((v) => v.variant === protoConfig.variant)?.shortName ?? protoConfig.variant}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowSaveProjectModal(false)}
                className="px-3 py-2 rounded-xl studio-elevated border border-[var(--border-subtle)] text-xs font-medium"
              >
                {lang === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-xl studio-accent-btn hover:opacity-90 text-xs font-bold flex items-center gap-1.5"
              >
                <Pin className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'حفظ وتثبيت' : 'Save & Pin'}</span>
              </button>
              {onOpenMyProjects && (
                <button
                  type="button"
                  onClick={() => void handleSaveToDashboard(saveProjectTitle, true)}
                  className="px-3.5 py-2 rounded-xl studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold"
                >
                  {lang === 'ar' ? 'حفظ وفتح مشاريعي' : 'Save & Open Projects'}
                </button>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
