import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  Activity,
  Award,
  BookOpen,
  Box,
  Cable,
  Camera,
  CircuitBoard,
  Clock,
  Code2,
  Cpu,
  Flame,
  FlipVertical2,
  GitFork,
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
  ChevronDown,
  FolderCode,
  LayoutGrid,
  Printer,
  ToggleRight,
} from 'lucide-react';
import { AiCircuitBar, AiGeneratedCircuitPayload } from './AiCircuitBar';
import { AiArena3DView } from './AiArena3DView';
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
import { Kl31001LabView } from './Kl31001LabView';
import { LogicProbePanel } from './LogicProbePanel';
import { McadStudioView } from './McadStudioView';
import { McuEditorModal } from './McuEditorModal';
import { OscilloscopeBottomSheet } from './OscilloscopeBottomSheet';
import { PcbView } from './PcbView';
import { RightStudioDrawer, RightStudioTab } from './RightStudioDrawer';
import { SchematicView } from './SchematicView';
import { ShareExportModal } from './ShareExportModal';
import { PerfboardConverterModal, PhotoVisionScannerModal } from './StudioExtraModals';
import { CustomIcCreatorModal, SaveModuleModal } from './StudioModals';
import { TutorialOverlay, TutorialPickerModal } from './TutorialOverlay';
import { createDefaultMcadSpec } from './three/mcad3D';
import { evaluateSolderQuality } from './three/solderingRig3D';
import { loadAiAdapterConfig, saveAiAdapterConfig, UniversalAiConfig } from '../types/aiAdapter';
import { McadDesignSpec } from '../types/mcad';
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
  makeStripHole,
  normalizeAnchorForPlacement,
  parseHoleId,
  PROTO_SIZE_PRESETS,
  resolveBoardConfig,
} from '../engine/breadboard';
import { CollabClient } from '../engine/collabClient';
import { DEFAULT_ARDUINO_SKETCH, DEFAULT_MCU_BLOCKS } from '../engine/mcuEngine';
import { PngExportResult } from '../engine/shareExport';
import { simulateExtendedCircuitStep } from '../engine/proteusPartsSim';
import { circuitAudio, StudioAudioPrefs } from '../engine/soundEffects';
import { circuitHaptics } from '../engine/haptics';
import { evaluateTutorialStep } from '../engine/tutorialEngine';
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
  cameraGetterRef: React.MutableRefObject<(() => CameraSnapshot | null) | null>;
  externalCameraPreset: { position: [number, number, number]; target: [number, number, number]; nonce: number } | null;
  onSetExternalCameraPreset: (preset: { position: [number, number, number]; target: [number, number, number]; nonce: number } | null) => void;
  pendingQuickPlaceType?: ComponentType | null;
  onClearQuickPlace?: () => void;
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
  cameraGetterRef,
  externalCameraPreset,
  onSetExternalCameraPreset,
  pendingQuickPlaceType,
  onClearQuickPlace,
}) => {
  const lang = studioProfile.lang;
  const [project, setProject] = useState<CircuitProject>(() => cloneProject(initialProject));
  const [history, setHistory] = useState<CircuitProject[]>([]);
  const [redoStack, setRedoStack] = useState<CircuitProject[]>([]);

  const [primaryTab, setPrimaryTab] = useState<PrimaryDockTab>('studio');
  const [workspaceMode, setWorkspaceMode] = useState<StudioWorkspaceMode>(initialWorkspaceMode);
  const [mcadSpec, setMcadSpec] = useState<McadDesignSpec>(() => createDefaultMcadSpec('snap_box'));
  const [isMcadMounted, setIsMcadMounted] = useState(false);
  const [aiConfig, setAiConfig] = useState<UniversalAiConfig>(() => loadAiAdapterConfig());
  const [isRunning, setIsRunning] = useState(true);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeWireColor, setActiveWireColor] = useState<string>(WIRE_COLORS[0].hex);
  const [activeNetLabelName, setActiveNetLabelName] = useState<string>('CLK');
  const [busWidth, setBusWidth] = useState<number>(4);
  const [solderSubMode, setSolderSubMode] = useState<SolderSubMode>('joint');
  const [solderTempC, setSolderTempC] = useState<number>(350);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showToolsMenu, setShowToolsMenu] = useState(false);
  const [showViewsMenu, setShowViewsMenu] = useState(false);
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
  const [showVisionScanner, setShowVisionScanner] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [showHealthModal, setShowHealthModal] = useState(false);
  const [showChallenges, setShowChallenges] = useState(false);
  const [showTutorialPicker, setShowTutorialPicker] = useState(false);
  const [showCustomIcModal, setShowCustomIcModal] = useState(false);
  const [showSaveModuleModal, setShowSaveModuleModal] = useState(false);
  const [showSaveProjectModal, setShowSaveProjectModal] = useState(false);
  const [saveProjectTitle, setSaveProjectTitle] = useState('');
  const [mcuEditorCompId, setMcuEditorCompId] = useState<string | null>(null);

  const [activeTutorialId, setActiveTutorialId] = useState<TutorialTrack['id'] | null>(null);
  const [tutorialStepIdx, setTutorialStepIdx] = useState(0);
  const [tutorialFocusNonce, setTutorialFocusNonce] = useState(0);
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
        return updated.length > 720 ? updated.slice(updated.length - 720) : updated;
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
    }
    prevShortCircuitRef.current = snapshot.shortCircuit;
  }, [snapshot.shortCircuit]);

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

  // Core Editing Handlers
  const handleAddWire = useCallback(
    (fromHole: string, toHole: string, color: string) => {
      circuitAudio.playWirePop();
      circuitHaptics.vibrateWireConnect(false);
      const id = `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      commitProject((prev) => ({
        ...prev,
        wires: [...prev.wires, { id, fromHole, toHole, color }],
      }));
    },
    [commitProject]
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
    setIsBoardFlipped((prev) => {
      const next = !prev;
      if (workspaceMode === 'solder') {
        setToolMode(next ? 'solder' : 'select');
      }
      // When the MCAD Robotic Arm Holder is mounted in Solder Mode, the arm wrist spins the PCB 180° while keeping the camera overhead
      if (!(workspaceMode === 'solder' && boardHolder)) {
        onSetExternalCameraPreset(
          next
            ? { position: [0.01, -18.5, 1.0], target: [0, 0.25, 0], nonce: Date.now() }
            : { position: [3.2, 18.8, 5.8], target: [0, 0.25, 0], nonce: Date.now() }
        );
      }
      return next;
    });
  }, [onSetExternalCameraPreset, workspaceMode, boardHolder]);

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
    },
    [commitProject]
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
      }
      return next;
    });
  }, [scopeVirtualCh1Hole, scopeVirtualCh2Hole]);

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
      if (showCustomIcModal || showSaveModuleModal || showSaveProjectModal || showShareModal || showPerfConverter || showVisionScanner) return;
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
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    studioProfile.keybindings,
    studioProfile.cameraPresets,
    showCustomIcModal,
    showSaveModuleModal,
    showSaveProjectModal,
    showShareModal,
    showPerfConverter,
    showVisionScanner,
    openSaveProjectDialog,
    selectedComp,
    selectedId,
    project.components,
    workspaceMode,
    handleRotateComponent,
    handleUpdateCompProps,
    handleDeleteComponent,
    handleDeleteWire,
    handleStepClockOnce,
    handleFlipBoard,
    onOpenCommandPalette,
    onSetExternalCameraPreset,
  ]);

  // Tutorials evaluation
  const activeTutorialTrack = useMemo(() => TUTORIAL_TRACKS.find((t) => t.id === activeTutorialId) ?? null, [activeTutorialId]);
  const activeTutorialStep = useMemo(
    () => (activeTutorialTrack ? activeTutorialTrack.steps[tutorialStepIdx] ?? activeTutorialTrack.steps[0] ?? null : null),
    [activeTutorialTrack, tutorialStepIdx]
  );
  const tutorialEval = useMemo(
    () => (activeTutorialStep ? evaluateTutorialStep(activeTutorialStep, project, snapshot, challengeTrackerRef.current) : null),
    [activeTutorialStep, project, snapshot]
  );
  const tutorialTarget = workspaceMode === '3d' || workspaceMode === 'solder' || workspaceMode === '2d' ? tutorialEval?.visual ?? null : null;

  const handleStartTutorial = useCallback(
    (trackId: TutorialTrack['id'], resetBoard: boolean) => {
      const track = TUTORIAL_TRACKS.find((t) => t.id === trackId);
      if (!track) return;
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
      setActiveTutorialId(trackId);
      setTutorialFocusNonce((n) => n + 1);
    },
    [workspaceMode]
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
        ['kl31001', tr(lang, 'kl31001Workspace'), ToggleRight],
        ['solder', tr(lang, 'solderWorkspace'), Flame],
        ['pcb', tr(lang, 'pcbWorkspace'), CircuitBoard],
        ['mcad', tr(lang, 'mcadWorkspace'), Printer],
        ['arena', tr(lang, 'arenaWorkspace'), Cpu],
        ['bom', 'BOM', Table2],
      ] as const,
    [lang]
  );

  const activeModeEntry = workspaceModes.find(([id]) => id === workspaceMode) ?? workspaceModes[0];
  const ActiveModeIcon = activeModeEntry[2];
  const isOverflowMode = !(['3d', '2d', 'schematic', 'kl31001'] as string[]).includes(workspaceMode);
  const showCatalogSidebar =
    workspaceMode !== 'arena' && workspaceMode !== 'mcad' && workspaceMode !== 'kl31001';
  const showActivityBar =
    studioProfile.uiStyle !== 'chrome' && studioProfile.workbench?.showActivityBar !== false;
  const sidebarOnLeft = studioProfile.workbench?.sidebarSide === 'left';

  return (
    <div className="flex-1 flex flex-col overflow-hidden studio-inset">
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* ===== VS CODE ACTIVITY BAR (Desktop md+) ===== */}
        {showActivityBar && (
          <aside
            aria-label="Workbench Activity Bar"
            className="hidden md:flex flex-col items-center justify-between w-11 shrink-0 studio-inset border-e border-[var(--border-subtle)] py-1.5 z-30"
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
                className={`relative w-full h-10 flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && leftDrawerOpen
                    ? 'text-[var(--accent-primary)]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {primaryTab === 'studio' && leftDrawerOpen && (
                  <span
                    className="absolute start-0 top-2 bottom-2 w-[2px] rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <Cpu className="w-4.5 h-4.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  handleOpenCodeWorkbench();
                }}
                title={tr(lang, 'codeBtn')}
                aria-label={tr(lang, 'codeBtn')}
                className={`relative w-full h-10 flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && mcuEditorCompId
                    ? 'text-[var(--accent-primary)]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {primaryTab === 'studio' && mcuEditorCompId && (
                  <span
                    className="absolute start-0 top-2 bottom-2 w-[2px] rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <Code2 className="w-4.5 h-4.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  handleToggleScopeSheet();
                }}
                title={tr(lang, 'oscilloscope')}
                aria-label={tr(lang, 'oscilloscope')}
                className={`relative w-full h-10 flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && scopeSheetOpen
                    ? 'text-[var(--accent-primary)]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {primaryTab === 'studio' && scopeSheetOpen && (
                  <span
                    className="absolute start-0 top-2 bottom-2 w-[2px] rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <Waves className="w-4.5 h-4.5" />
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
                className={`relative w-full h-10 flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && bottomLabOpen
                    ? 'text-[var(--accent-primary)]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {primaryTab === 'studio' && bottomLabOpen && (
                  <span
                    className="absolute start-0 top-2 bottom-2 w-[2px] rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <Activity className="w-4.5 h-4.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setPrimaryTab('studio');
                  setRightDrawerOpen((v) => (primaryTab === 'studio' ? !v : true));
                }}
                title={tr(lang, 'inspectorMore')}
                aria-label={tr(lang, 'inspectorMore')}
                className={`relative w-full h-10 flex items-center justify-center transition-colors ${
                  primaryTab === 'studio' && rightDrawerOpen
                    ? 'text-[var(--accent-primary)]'
                    : 'opacity-65 hover:opacity-100'
                }`}
              >
                {primaryTab === 'studio' && rightDrawerOpen && (
                  <span
                    className="absolute start-0 top-2 bottom-2 w-[2px] rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <PanelRight className="w-4.5 h-4.5" />
              </button>

              <span className="w-6 h-px bg-[var(--border-subtle)] my-1" />

              <button
                type="button"
                onClick={() => setPrimaryTab('chat')}
                title={tr(lang, 'chatTab')}
                aria-label={tr(lang, 'chatTab')}
                className={`relative w-full h-10 flex items-center justify-center transition-colors ${
                  primaryTab === 'chat' ? 'text-[var(--accent-primary)]' : 'opacity-65 hover:opacity-100'
                }`}
              >
                {primaryTab === 'chat' && (
                  <span
                    className="absolute start-0 top-2 bottom-2 w-[2px] rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <Bot className="w-4.5 h-4.5" />
              </button>

              <button
                type="button"
                onClick={() => setPrimaryTab('files')}
                title={tr(lang, 'filesTab')}
                aria-label={tr(lang, 'filesTab')}
                className={`relative w-full h-10 flex items-center justify-center transition-colors ${
                  primaryTab === 'files' ? 'text-[var(--accent-primary)]' : 'opacity-65 hover:opacity-100'
                }`}
              >
                {primaryTab === 'files' && (
                  <span
                    className="absolute start-0 top-2 bottom-2 w-[2px] rounded-full"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  />
                )}
                <FolderCode className="w-4.5 h-4.5" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-1 w-full">
              <button
                type="button"
                onClick={onOpenThemeCustomizer}
                title={tr(lang, 'studioSettings')}
                aria-label={tr(lang, 'studioSettings')}
                className="w-full h-10 flex items-center justify-center opacity-70 hover:opacity-100 hover:text-[var(--accent-primary)] transition-colors"
              >
                <Settings className="w-4.5 h-4.5" />
              </button>
            </div>
          </aside>
        )}

        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {primaryTab !== 'studio' && (
            <div
              className={`h-10 shrink-0 studio-surface border-b border-[var(--border-subtle)] px-3 flex items-center justify-between gap-2 ${
                showActivityBar ? 'md:hidden' : ''
              }`}
            >
              <nav className="flex items-center gap-1">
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
                      className={`h-7 px-2.5 rounded-lg flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                        active
                          ? 'studio-accent-btn'
                          : 'studio-elevated border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </nav>
              <span className="text-[11px] font-mono-tech opacity-65">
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
              onOpenMcadWithPrompt={() => {
                setPrimaryTab('studio');
                setWorkspaceMode('mcad');
              }}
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
          {/* ===== UNIFIED 44px CHROME/WIN11/VSCODE WORKBENCH BAR ===== */}
          <div className="h-11 shrink-0 studio-surface studio-mica-surface border-b border-[var(--border-subtle)] px-2 sm:px-3 flex items-center justify-between gap-2 z-30">
        {/* LEFT CLUSTER: Edit History + Core Tinkercad Tools */}
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          <div className={`flex items-center gap-1 shrink-0 ${showActivityBar ? 'md:hidden' : ''}`}>
            <button
              type="button"
              onClick={() => setPrimaryTab('chat')}
              title={tr(lang, 'chatTab')}
              aria-label={tr(lang, 'chatTab')}
              className="h-8 px-2 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <Bot className="w-3.5 h-3.5 text-cyan-500" />
              <span className="hidden lg:inline">{tr(lang, 'chatTab')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPrimaryTab('files')}
              title={tr(lang, 'filesTab')}
              aria-label={tr(lang, 'filesTab')}
              className="h-8 px-2 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <FolderCode className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden lg:inline">{tr(lang, 'filesTab')}</span>
            </button>
            <span className="h-5 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              title="Undo"
              aria-label="Undo"
              className="h-8 w-8 rounded-lg flex items-center justify-center opacity-80 hover:opacity-100 hover:bg-slate-500/15 disabled:opacity-25 shrink-0"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              aria-label="Redo"
              className="h-8 w-8 rounded-lg flex items-center justify-center opacity-80 hover:opacity-100 hover:bg-slate-500/15 disabled:opacity-25 shrink-0"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <span className="h-5 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />

          {/* Select + Wire + Color Dot + Rotate + Delete */}
          <button
            type="button"
            onClick={() => { setToolMode('select'); setPendingPlaceType(null); }}
            title={tr(lang, 'select')}
            className={`h-8 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
              toolMode === 'select' ? 'studio-accent-btn font-semibold' : 'studio-elevated border border-[var(--border-subtle)]'
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">{tr(lang, 'select')}</span>
          </button>

          <div className="relative flex items-center shrink-0">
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
              className={`h-8 pl-2 pr-1.5 rounded-l-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition-colors ${
                toolMode === 'wire'
                  ? 'studio-accent-btn font-semibold'
                  : 'studio-elevated border border-r-0 border-[var(--border-subtle)]'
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
              className="h-8 px-1.5 rounded-r-lg studio-elevated border border-[var(--border-subtle)] flex items-center"
              aria-label="Wire color"
              title="Wire color"
            >
              <span className="block w-3 h-3 rounded-full border border-white/60" style={{ backgroundColor: activeWireColor }} />
            </button>
            {showColorPicker && (
              <div className="fixed sm:absolute top-24 sm:top-10 left-2 sm:left-0 z-50 w-44 rounded-xl studio-surface border border-[var(--border-subtle)] p-2 shadow-2xl grid grid-cols-5 gap-1.5">
                {WIRE_COLORS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => { setActiveWireColor(c.hex); setToolMode('wire'); setShowColorPicker(false); }}
                    className={`w-6 h-6 rounded-full border ${activeWireColor === c.hex ? 'border-white scale-110' : 'border-slate-600'}`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedComp || COMPONENT_CATALOG[selectedComp.type].placement === 'probe'}
            onClick={() => selectedComp && handleRotateComponent(selectedComp.id)}
            title="Rotate (R)"
            aria-label="Rotate selected component"
            className="h-8 w-8 rounded-lg studio-elevated border border-[var(--border-subtle)] flex items-center justify-center text-amber-400 disabled:opacity-30 shrink-0"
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
            className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
              toolMode === 'delete'
                ? 'bg-red-500 text-white'
                : 'studio-elevated border border-[var(--border-subtle)] hover:text-red-400'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>

          {/* Compact Tools & Labs Popover */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowToolsMenu((v) => !v);
                setShowViewsMenu(false);
                setShowColorPicker(false);
              }}
              className={`h-8 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap border border-[var(--border-subtle)] ${
                showToolsMenu || showAiBar || toolMode === 'bus' || toolMode === 'label' || toolMode === 'net' || toolMode === 'probe' || currentFlowOverlay
                  ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-300'
                  : 'studio-elevated'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{tr(lang, 'moreTools')}</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </button>

            {showToolsMenu && (
              <div className="fixed sm:absolute top-24 sm:top-10 left-2 sm:left-0 z-50 w-60 rounded-xl studio-surface border border-[var(--border-subtle)] p-2 shadow-2xl space-y-1.5 text-xs">
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => { setToolMode('bus'); setPendingPlaceType(null); setShowToolsMenu(false); }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 ${
                      toolMode === 'bus' ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                    }`}
                  >
                    <GitFork className="w-3.5 h-3.5" /> Bus {busWidth}×
                  </button>
                  <button
                    type="button"
                    onClick={() => { setToolMode('label'); setShowToolsMenu(false); }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 ${
                      toolMode === 'label' ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5" /> Net Label
                  </button>
                  <button
                    type="button"
                    onClick={() => { setToolMode('net'); setShowToolsMenu(false); }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 ${
                      toolMode === 'net' ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                    }`}
                  >
                    <Network className="w-3.5 h-3.5" /> Inspect Net
                  </button>
                  <button
                    type="button"
                    onClick={() => { setToolMode('probe'); setShowToolsMenu(false); }}
                    className={`px-2 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 ${
                      toolMode === 'probe' ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5" /> Logic Probe
                  </button>
                </div>

                <div className="flex items-center justify-between px-2 py-1 rounded-lg studio-inset text-[11px]">
                  <span className="opacity-75">Bus Width</span>
                  <div className="flex gap-1">
                    {[2, 4, 8].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => { setBusWidth(w); setToolMode('bus'); }}
                        className={`px-1.5 py-0.5 rounded font-mono-tech ${busWidth === w ? 'studio-accent-btn font-semibold' : 'studio-elevated'}`}
                      >
                        {w}×
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-t border-[var(--border-subtle)] pt-1.5 grid grid-cols-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentFlowOverlay((c) => !c);
                      setWireVoltageOverlay((v) => !v);
                      setShowToolsMenu(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-between ${
                      currentFlowOverlay ? 'bg-emerald-500/20 text-emerald-300' : 'studio-elevated'
                    }`}
                  >
                    <span className="flex items-center gap-1.5"><Zap className="w-3.5 h-3.5 text-emerald-400" /> Current &amp; Voltage Flow</span>
                    <span className="font-mono-tech text-[10px]">{currentFlowOverlay ? 'ON' : 'OFF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowAiBar((v) => !v); setShowToolsMenu(false); }}
                    className="w-full px-2.5 py-1.5 rounded-lg studio-elevated text-[11px] font-medium flex items-center gap-1.5 text-cyan-300"
                  >
                    <Sparkles className="w-3.5 h-3.5" /> AI Circuit Builder
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowTutorialPicker(true); setShowToolsMenu(false); }}
                    className="w-full px-2.5 py-1.5 rounded-lg studio-elevated text-[11px] font-medium flex items-center gap-1.5"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-cyan-400" /> {tr(lang, 'tutorials')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowChallenges(true); setShowToolsMenu(false); }}
                    className="w-full px-2.5 py-1.5 rounded-lg studio-elevated text-[11px] font-medium flex items-center gap-1.5"
                  >
                    <Award className="w-3.5 h-3.5 text-amber-400" /> Interactive Labs
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowVisionScanner(true); setShowToolsMenu(false); }}
                    className="w-full px-2.5 py-1.5 rounded-lg studio-elevated text-[11px] font-medium flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5 text-cyan-400" /> {tr(lang, 'scanRealBoard')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setShowPerfConverter(true); setShowToolsMenu(false); }}
                    className="w-full px-2.5 py-1.5 rounded-lg studio-elevated text-[11px] font-medium flex items-center gap-1.5 text-emerald-300"
                  >
                    <Wand2 className="w-3.5 h-3.5" /> {tr(lang, 'convertPerfboard')}
                  </button>
                  <button
                    type="button"
                    onClick={() => { openSaveProjectDialog(); setShowToolsMenu(false); }}
                    className="w-full px-2.5 py-1.5 rounded-lg studio-elevated text-[11px] font-medium flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5 text-emerald-400" /> {lang === 'ar' ? 'حفظ وتثبيت في مشاريعي' : 'Save & Pin Project'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { onOpenThemeCustomizer(); setShowToolsMenu(false); }}
                    className="w-full px-2.5 py-1.5 rounded-lg studio-elevated text-[11px] font-medium flex items-center gap-1.5"
                  >
                    <Sliders className="w-3.5 h-3.5 text-amber-400" /> {tr(lang, 'studioSettings')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CENTER CLUSTER: Clean Workspace Mode Switcher */}
        <div className="flex items-center gap-1 shrink-0">
          <div className="flex items-center rounded-lg studio-inset border border-[var(--border-subtle)] p-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setWorkspaceMode('3d')}
              className={`px-2 py-1 rounded-md text-[11px] font-mono-tech font-bold transition-colors whitespace-nowrap ${
                workspaceMode === '3d' ? 'studio-accent-btn' : 'opacity-70 hover:opacity-100'
              }`}
            >
              3D
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('2d')}
              className={`px-2 py-1 rounded-md text-[11px] font-mono-tech font-bold transition-colors whitespace-nowrap ${
                workspaceMode === '2d' ? 'studio-accent-btn' : 'opacity-70 hover:opacity-100'
              }`}
            >
              2D
            </button>
          </div>

          <button
            type="button"
            onClick={() => setWorkspaceMode('schematic')}
            className={`hidden sm:flex h-8 px-2 rounded-lg text-[11px] font-medium items-center gap-1 whitespace-nowrap shrink-0 ${
              workspaceMode === 'schematic'
                ? 'studio-accent-btn font-semibold'
                : 'studio-elevated border border-[var(--border-subtle)]'
            }`}
          >
            <Workflow className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{tr(lang, 'schematicWorkspace')}</span>
            <span className="lg:hidden">ISIS</span>
          </button>

          <button
            type="button"
            onClick={() => setWorkspaceMode('kl31001')}
            className={`hidden md:flex h-8 px-2 rounded-lg text-[11px] font-medium items-center gap-1 whitespace-nowrap shrink-0 ${
              workspaceMode === 'kl31001'
                ? 'studio-accent-btn font-semibold'
                : 'studio-elevated border border-[var(--border-subtle)]'
            }`}
          >
            <ToggleRight className="w-3.5 h-3.5" />
            <span>KL-31001</span>
          </button>

          {/* Overflow Mode Picker (Solder / PCB / MCAD / Arena / BOM + all modes on small screens) */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowViewsMenu((v) => !v);
                setShowToolsMenu(false);
                setShowColorPicker(false);
              }}
              className={`h-8 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap border ${
                isOverflowMode
                  ? 'studio-accent-btn border-transparent font-semibold'
                  : 'studio-elevated border-[var(--border-subtle)]'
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
              <ChevronDown className="w-3 h-3 opacity-75" />
            </button>

            {showViewsMenu && (
              <div className="fixed sm:absolute top-24 sm:top-10 right-2 sm:right-0 z-50 w-52 rounded-xl studio-surface border border-[var(--border-subtle)] p-1.5 shadow-2xl space-y-0.5 text-xs">
                {workspaceModes.map(([modeId, lbl, Icon]) => (
                  <button
                    key={modeId}
                    type="button"
                    onClick={() => {
                      setWorkspaceMode(modeId);
                      if (modeId === 'solder') setToolMode('solder');
                      if (modeId === '2d') {
                        setRightTab('math');
                      }
                      setShowViewsMenu(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left text-[11.5px] font-medium transition-colors ${
                      workspaceMode === modeId ? 'studio-accent-btn font-semibold' : 'hover:bg-slate-500/15'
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

        {/* RIGHT CLUSTER: Tinkercad Code, Start/Stop Simulation + Timer, Export, Components */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleOpenCodeWorkbench}
            title={tr(lang, 'codeBtn')}
            className={`h-8 px-2 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 border border-[var(--border-subtle)] ${
              mcuEditorCompId ? 'studio-accent-btn border-transparent' : 'studio-elevated hover:border-cyan-500/50'
            }`}
          >
            <Code2 className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">{tr(lang, 'codeBtn')}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className={`h-8 px-2.5 rounded-lg flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
              isRunning
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/50 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/50'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-sm'
            }`}
          >
            {isRunning ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span className="hidden md:inline">
              {isRunning ? tr(lang, 'stopSimulation') : tr(lang, 'startSimulation')}
            </span>
            <span className="hidden sm:inline font-mono-tech text-[10px] opacity-85 tabular-nums flex items-center gap-0.5">
              <Clock className="w-2.5 h-2.5 inline" />
              {formatSimClock(simTimeDisplayMs)}
            </span>
          </button>

          <button
            type="button"
            onClick={handleStepClockOnce}
            title={tr(lang, 'stepClock')}
            aria-label={tr(lang, 'stepClock')}
            className="hidden sm:flex h-8 w-8 rounded-lg studio-elevated border border-[var(--border-subtle)] items-center justify-center shrink-0"
          >
            <StepForward className="w-3.5 h-3.5 text-amber-400" />
          </button>

          <button
            type="button"
            onClick={openSaveProjectDialog}
            title={lang === 'ar' ? 'حفظ وتثبيت في مشاريعي (Ctrl+S)' : 'Save & Pin to My Projects (Ctrl+S)'}
            aria-label={lang === 'ar' ? 'حفظ المشروع' : 'Save Project'}
            className="h-8 px-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/50 hover:bg-emerald-500/25 text-emerald-400 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'حفظ' : 'Save'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            title={tr(lang, 'shareExport')}
            aria-label={tr(lang, 'shareExport')}
            className="h-8 px-2 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Share2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span className="hidden xl:inline">Export</span>
          </button>

          {showCatalogSidebar && (
            <>
              <button
                type="button"
                onClick={handleToggleScopeSheet}
                title={tr(lang, 'oscilloscope')}
                aria-label={tr(lang, 'oscilloscope')}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
                  scopeSheetOpen
                    ? 'studio-accent-btn border-transparent'
                    : 'studio-elevated border-[var(--border-subtle)] hover:border-cyan-500/50'
                }`}
              >
                <Waves className={`w-3.5 h-3.5 ${scopeSheetOpen ? '' : 'text-cyan-400'}`} />
                <span className="hidden sm:inline">{tr(lang, 'oscilloscope')}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setScopeSheetOpen(false);
                  setBottomLabOpen((o) => !o);
                }}
                title={tr(lang, 'instrumentsDock')}
                aria-label={tr(lang, 'instrumentsDock')}
                className={`h-8 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
                  bottomLabOpen
                    ? 'studio-accent-btn border-transparent font-semibold'
                    : 'studio-elevated border-[var(--border-subtle)]'
                } ${showActivityBar ? 'md:hidden' : ''}`}
              >
                <Activity className={`w-3.5 h-3.5 ${bottomLabOpen ? '' : 'text-[var(--accent-primary)]'}`} />
                <span className="hidden xl:inline">{tr(lang, 'instrumentsDock')}</span>
              </button>

              <button
                type="button"
                onClick={() => setRightDrawerOpen((v) => !v)}
                title={tr(lang, 'inspectorMore')}
                aria-label={tr(lang, 'inspectorMore')}
                className={`h-8 px-2 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 border transition-colors ${
                  rightDrawerOpen
                    ? 'studio-accent-btn border-transparent font-semibold'
                    : 'studio-elevated border-[var(--border-subtle)]'
                } ${showActivityBar ? 'md:hidden' : ''}`}
              >
                <PanelRight className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{tr(lang, 'inspectorMore')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowHealthModal(true)}
                title="ERC Health Check"
                className={`hidden md:flex h-8 px-2 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[11px] font-mono-tech items-center gap-1 whitespace-nowrap shrink-0 ${
                  criticalAlertCount > 0 ? 'text-red-500' : totalAlertCount > 0 ? 'text-amber-500' : 'text-emerald-500'
                }`}
              >
                {totalAlertCount > 0 ? <ShieldAlert className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                <span>{totalAlertCount > 0 ? `${totalAlertCount} ERC` : 'ERC'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (window.innerWidth >= 1024) setLeftDrawerOpen((v) => !v);
                  else setMobilePartsOpen((v) => !v);
                }}
                title={tr(lang, 'componentLibrary')}
                className={`h-8 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                  leftDrawerOpen
                    ? 'lg:studio-accent-btn lg:border-transparent studio-elevated border-[var(--border-subtle)]'
                    : 'studio-elevated border-[var(--border-subtle)]'
                }`}
              >
                <Cpu className="w-3.5 h-3.5 text-amber-500" />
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
                  : 'Add or remove rotatable MCAD robotic arm PCB holder'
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
                ['wick', 'Copper Wick'],
                ['hot_air', 'Hot Air SMD'],
                ['paste_syringe', 'Solder Paste'],
                ['flux', 'Flux'],
                ['tweezers', 'Tweezers'],
                ['cutters', 'Lead Cutters'],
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
          <span>Viewing shared circuit link · Edit freely or save to My Projects.</span>
          <button type="button" onClick={onDismissShareBanner} className="text-cyan-300 hover:text-white font-semibold">
            Dismiss
          </button>
        </div>
      )}

      {toastMsg && (
        <div className="fixed top-24 right-4 z-50 rounded-xl bg-emerald-500 text-slate-950 px-3.5 py-2 text-xs font-semibold shadow-xl">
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
                <span>SHORT CIRCUIT DETECTED — Check supply wiring</span>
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
                      ? 'bottom-14 left-2 sm:bottom-auto sm:top-3 sm:right-3'
                      : 'bottom-14 left-2 sm:bottom-auto sm:top-3 sm:left-3'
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
              protoConfig={protoConfig}
              occupiedHoles={project.components.flatMap((c) => c.pinHoles)}
              onApplyCircuit={handleApplyAiCircuit}
              onClose={() => setShowAiBar(false)}
            />

            {/* Guided Tutorial Floating Overlay */}
            {activeTutorialTrack && activeTutorialStep && tutorialEval && (
              <div className="pointer-events-none absolute top-3 left-3 z-20">
                <TutorialOverlay
                  track={activeTutorialTrack}
                  stepIndex={tutorialStepIdx}
                  step={activeTutorialStep}
                  evaluation={tutorialEval}
                  isSimRunning={isRunning}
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
                  onExit={() => setActiveTutorialId(null)}
                />
              </div>
            )}

            {/* Probe Floating Readout */}
            {probedHole && (
              <div className="absolute top-3 right-3 z-20 w-72">
                <LogicProbePanel
                  probedHole={probedHole}
                  snapshot={snapshot}
                  components={project.components}
                  onClose={() => setProbedHole(null)}
                />
              </div>
            )}

            {isMcadMounted && (workspaceMode === '3d' || workspaceMode === 'solder') && (
              <div className="pointer-events-none absolute top-14 left-3 z-20">
                <div className="pointer-events-auto flex items-center gap-2 rounded-xl studio-surface border border-cyan-500/45 px-3 py-1.5 text-xs text-[var(--text-primary)] shadow-lg">
                  <span>{lang === 'ar' ? `مركب: ${mcadSpec.nameAr}` : `Mounted: ${mcadSpec.name}`}</span>
                  <button
                    type="button"
                    onClick={() => setIsMcadMounted(false)}
                    className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-500 font-semibold"
                  >
                    {lang === 'ar' ? 'فك التركيب' : 'Unmount'}
                  </button>
                </div>
              </div>
            )}

            {(workspaceMode === '3d' || workspaceMode === 'solder') && (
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
                onPlaceComponent={(type, hole) => handlePlaceComponent(type, hole)}
                onMoveComponent={handleMoveComponent}
                onUpdateCompProps={handleUpdateCompProps}
                onDeleteComponent={handleDeleteComponent}
                onToggleComponentInteraction={handleToggleInteraction}
                onProbeHole={(holeId) => setProbedHole(holeId)}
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
                mountedMcad={isMcadMounted ? mcadSpec : null}
                boardHolder={workspaceMode === 'solder' && boardHolder}
                isBoardFlipped={isBoardFlipped}
                workspaceMode={workspaceMode}
              />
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
                onProbeHole={setProbedHole}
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
              <AiArena3DView
                project={project}
                snapshot={snapshot}
                simRunning={isRunning}
                lang={lang}
                studioTheme={studioProfile.theme}
                customColors={studioProfile.customColors}
                onUpdateSensorProps={(compId, patch) => handleUpdateCompProps(compId, patch)}
                onExitArena={() => setWorkspaceMode('3d')}
              />
            )}

            {workspaceMode === 'kl31001' && (
              <Kl31001LabView
                lang={lang}
                project={project}
                snapshot={snapshot}
                isRunning={isRunning}
                onToggleRun={() => setIsRunning((r) => !r)}
                onStepClock={handleStepClockOnce}
                onToggleCompInteraction={handleToggleInteraction}
                onLoadPreset={(presetProj) => {
                  commitProject(() => cloneProject(presetProj));
                  setToastMsg(lang === 'ar' ? `تم تحميل ${presetProj.name}` : `Loaded ${presetProj.name}`);
                }}
              />
            )}

            {workspaceMode === 'mcad' && (
              <McadStudioView
                lang={lang}
                project={project}
                snapshot={snapshot}
                mcadSpec={mcadSpec}
                isMountedToCircuit={isMcadMounted}
                studioTheme={studioProfile.theme}
                customColors={studioProfile.customColors}
                onChangeMcadSpec={setMcadSpec}
                onMountToCircuit={() => {
                  setIsMcadMounted(true);
                  setWorkspaceMode('3d');
                  setToastMsg(
                    lang === 'ar'
                      ? `تم تركيب "${mcadSpec.nameAr}" على الدائرة 3D!`
                      : `Mounted "${mcadSpec.name}" onto 3D Circuit!`
                  );
                }}
                onUnmountFromCircuit={() => {
                  setIsMcadMounted(false);
                  setToastMsg(lang === 'ar' ? 'تم فك تركيب الهيكل.' : 'Chassis unmounted from circuit.');
                }}
              />
            )}

            {workspaceMode === 'bom' && (
              <BomTableView
                projectName={project.name}
                components={project.components}
                wires={project.wires}
                snapshot={snapshot}
                selectedId={selectedId}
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
                onPickComponent={(type) => {
                  setPendingPlaceType(type);
                  setToolMode('place');
                }}
              />
            </div>
          )}

          {/* Virtual Oscilloscope Slide-Up Bottom Sheet */}
          {showCatalogSidebar && (
            <OscilloscopeBottomSheet
              open={scopeSheetOpen}
              onClose={() => setScopeSheetOpen(false)}
              lang={lang}
              samples={scopeSamples}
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
              probedHole={probedHole}
              isPaused={scopePaused}
              onTogglePause={() => setScopePaused((p) => !p)}
              onClearSamples={() => setScopeSamples([])}
              onOpenFullInstruments={() => {
                setScopeSheetOpen(false);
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
            className={`hidden lg:flex lg:flex-col lg:w-72 xl:w-80 shrink-0 studio-surface h-full overflow-hidden ${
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

      <PhotoVisionScannerModal
        open={showVisionScanner}
        project={project}
        onApplyReconstructed={(scan) => {
          commitProject((prev) => ({
            ...prev,
            name: 'Scanned Real Board',
            components: [
              ...prev.components,
              ...scan.detectedParts.map((p, idx) => {
                const compType = (COMPONENT_CATALOG[p.type as ComponentType] ? p.type : 'RESISTOR') as ComponentType;
                const id = `scan_${Date.now()}_${idx}`;
                const pinHoles =
                  computePinHoles(compType, p.anchorHole || '0:C5', { label: p.label }, id, prev.protoConfig, prev.boardStyle) ??
                  [p.anchorHole || '0:C5'];
                return { id, type: compType, anchorHole: p.anchorHole || '0:C5', pinHoles, props: { label: p.label } };
              }),
            ],
            wires: [
              ...prev.wires,
              ...(scan.detectedWires ?? []).map((w, idx) => ({
                id: `w_scan_${Date.now()}_${idx}`,
                fromHole: w.fromHole,
                toHole: w.toHole,
                color: w.color || '#EF4444',
              })),
            ],
          }));
          setToastMsg(`Reconstructed ${scan.detectedParts.length} components from photo!`);
        }}
        onClose={() => setShowVisionScanner(false)}
      />

      <ShareExportModal
        open={showShareModal}
        project={project}
        workspaceView={workspaceMode}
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
        serialLogs={serialLogs}
        lang={lang}
        onUpdateProps={handleUpdateCompProps}
        onPushSerialLog={(entry) => setSerialLogs((prev) => [...prev.slice(-99), entry])}
        onClearLogs={() => setSerialLogs([])}
        onClose={() => setMcuEditorCompId(null)}
      />

      <TutorialPickerModal
        open={showTutorialPicker}
        activeTrackId={activeTutorialId}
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
