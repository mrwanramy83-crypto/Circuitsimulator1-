import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Eye, EyeOff, Flame, FlipVertical2, Maximize2, RotateCw, Trash2, Wrench, ZoomIn, ZoomOut } from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import {
  computePinHoles,
  findNearestHole,
  getBoardCount,
  getConnectedBoardHoles,
  getHoleCoords,
  getTotalBoardWidth,
  makeWorkspaceAnchor,
  normalizeAnchorForPlacement,
  parseWorkspaceAnchor,
  resolveBoardConfig,
} from '../engine/breadboard';
import { circuitHaptics, isTouchOrPenPointer } from '../engine/haptics';
import {
  BoardStyle,
  BreadboardComponent,
  ComponentType,
  NetLabel,
  ProtoBoardConfig,
  SimulationSnapshot,
  SolderBridge,
  SolderJoint,
  SolderSubMode,
  ToolMode,
  TrackCut,
  Wire,
} from '../types/circuit';
import {
  CollabParticipantView,
  ColorThemeConfig,
  GridSnapPrecision,
  ShadowQuality,
  StudioLang,
  StudioTheme,
} from '../types/studio';
import { PngExportResult } from '../engine/shareExport';
import { TutorialTargetVisual } from '../engine/tutorialEngine';
import {
  BOARD_BOTTOM_Y,
  BOARD_TOP_Y,
  buildCircuitScene3D,
  buildWireCurve,
  DynamicHandles,
  svgToWorld,
  updateDynamic3DHandles,
  WORLD_SCALE,
  worldToSvg,
} from './three/buildCircuit3D';
import { attachBatteryIndicators3D, BatteryIndicator3DSet, updateBatteryIndicators3D } from './three/batteryIndicator3D';
import { attachFreqCounters3D, FreqCounter3DSet, updateFreqCounters3D } from './three/freqCounter3D';
import { attachProteusParts3D, ProteusParts3DSet, updateProteusParts3D } from './three/proteusParts3D';
import {
  createTextureCache,
  disposeTextureCache,
  getEsdMatTexture,
} from './three/sceneMaterials';

import {
  createSolderingIronRig,
  evaluateSolderQuality,
  playSolderSizzle,
  SolderingIronRig,
  triggerSolderMeltBurst,
  updateSolderingIronRig,
} from './three/solderingRig3D';

export interface CameraSnapshot {
  position: [number, number, number];
  target: [number, number, number];
}

interface Breadboard3DCanvasProps {
  dualBoard: boolean;
  boardCount?: number;
  mergedBoards?: boolean;
  bridgePowerRails?: boolean;
  boardStyle?: BoardStyle;
  protoConfig?: ProtoBoardConfig;
  trackCuts?: TrackCut[];
  snapPrecision?: GridSnapPrecision;
  xrayOpacity?: number;
  ambientIntensity?: number;
  shadowQuality?: ShadowQuality;
  studioTheme?: StudioTheme;
  customColors?: ColorThemeConfig;
  autoSolderMode?: boolean;
  thermalHeatmap?: boolean;
  diffOverlay?: { addedIds: Set<string>; removedIds: Set<string> } | null;
  collabPeers?: CollabParticipantView[];
  wireVoltageOverlay?: boolean;
  currentFlowOverlay?: boolean;
  externalCameraPreset?: { position: [number, number, number]; target: [number, number, number]; nonce: number } | null;
  cameraGetterRef?: React.MutableRefObject<(() => CameraSnapshot | null) | null>;
  components: BreadboardComponent[];
  wires: Wire[];
  netLabels?: NetLabel[];
  solderJoints?: SolderJoint[];
  solderBridges?: SolderBridge[];
  solderSubMode?: SolderSubMode;
  solderTempC?: number;
  snapshot: SimulationSnapshot;
  toolMode: ToolMode;
  activeWireColor: string;
  activeNetLabelName?: string;
  busWidth: number;
  pendingPlaceType: ComponentType | null;
  draggingLibraryType?: ComponentType | null;
  selectedId: string | null;
  probedHole: string | null;
  highlightedNetId: string | null;
  onSelect: (id: string | null) => void;
  onAddWire: (fromHole: string, toHole: string, color: string) => void;
  onAddBus: (fromHole: string, toHole: string, color: string, width: number) => void;
  onDeleteWire: (id: string) => void;
  onUpdateWire: (id: string, patch: Partial<Pick<Wire, 'color' | 'label' | 'waypoints'>>) => void;
  onSetNetLabel?: (holeId: string, name: string) => void;
  onRemoveNetLabel?: (holeId: string) => void;
  onChangeActiveNetLabelName?: (name: string) => void;
  onSolderHole?: (holeId: string, tempC: number) => void;
  onSolderBridge?: (fromHole: string, toHole: string, tempC: number) => void;
  onDesolderJoint?: (id: string) => void;
  onDesolderBridge?: (id: string) => void;
  onToggleTrackCut?: (board: number, colIdx: number, row: number) => void;
  onChangeSolderSubMode?: (mode: SolderSubMode) => void;
  onChangeSolderTempC?: (tempC: number) => void;
  onToggleBoardStyle?: () => void;
  onAutoSolderPins?: () => void;
  onPlaceComponent: (type: ComponentType, anchorHole: string, extraProps?: Partial<BreadboardComponent['props']>) => void;
  onMoveComponent: (id: string, newAnchorHole: string) => void;
  onUpdateCompProps: (id: string, patch: Partial<BreadboardComponent['props']>) => void;
  onDeleteComponent: (id: string) => void;
  onToggleComponentInteraction: (
    id: string,
    pressed?: boolean,
    extra?: { dipIdx?: number; key?: string | null }
  ) => void;
  onProbeHole: (holeId: string | null) => void;
  onHighlightNet: (netId: string | null) => void;
  onCancelPlace: () => void;
  onCursorMove3D?: (holeId: string | null, x: number, y: number, z: number) => void;
  onFlipBoard?: () => void;
  onRegisterSceneExporter?: (getter: (() => THREE.Group | null) | null) => void;
  onRegisterPngExporter?: (exporter: ((targetLongEdgePx?: number) => Promise<PngExportResult>) | null) => void;
  tutorialTarget?: TutorialTargetVisual | null;
  tutorialFocusNonce?: number;
  boardHolder?: boolean;
  isBoardFlipped?: boolean;
  workspaceMode?: string;
  lang?: StudioLang;
}

type CameraPreset = 'iso' | 'top' | 'bottom' | 'front' | 'side';

const PRESET_OFFSETS: Record<CameraPreset, THREE.Vector3> = {
  iso: new THREE.Vector3(7.2, 13.8, 12.8),
  top: new THREE.Vector3(0.01, 21.5, 0.25),
  bottom: new THREE.Vector3(0.01, -18.5, 0.6),
  front: new THREE.Vector3(0.01, 6.8, 16.0),
  side: new THREE.Vector3(17.0, 6.2, 0.4),
};

// Pre-allocated zero-GC helpers for hover & camera framing
const _dummy = new THREE.Object3D();
const _box3 = new THREE.Box3();
const _boxCenter = new THREE.Vector3();
const _okPinColor = new THREE.Color(0x1fd2e7);
const _conflictPinColor = new THREE.Color(0xef4444);

function snapWireBendCoord(val: number): number {
  return Math.round(val / 11) * 11;
}

/** Squared distance from point P to segment AB in 2D SVG coordinates. */
function distSqPointToSeg(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-4) return (px - ax) * (px - ax) + (py - ay) * (py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  const cx = ax + t * vx;
  const cy = ay + t * vy;
  return (px - cx) * (px - cx) + (py - cy) * (py - cy);
}
const _boxSize = new THREE.Vector3();
const _isoDir = new THREE.Vector3(0.45, 0.88, 0.78).normalize();
const _tmpVec = new THREE.Vector3();
const _invStageMat = new THREE.Matrix4();
const _localRay = new THREE.Ray();
const BOARD_CENTER_Y = (BOARD_TOP_Y + BOARD_BOTTOM_Y) * 0.5;
const HOLDER_REST_LIFT_Y = 2.85;

function detectSoftwareRenderer(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '') : '';
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return /SwiftShader|llvmpipe|Software|ANGLE \(.*SwiftShader/i.test(r);
  } catch {
    return false;
  }
}

export const Breadboard3DCanvas: React.FC<Breadboard3DCanvasProps> = ({
  dualBoard,
  boardCount: boardCountProp,
  mergedBoards = false,
  bridgePowerRails = false,
  boardStyle = 'breadboard',
  protoConfig,
  trackCuts = [],
  snapPrecision = '2.54mm',
  xrayOpacity = 1.0,
  ambientIntensity = 1.0,
  shadowQuality = 'medium',
  studioTheme = 'maro-cat',
  customColors,
  autoSolderMode = true,
  thermalHeatmap = false,
  diffOverlay = null,
  collabPeers = [],
  wireVoltageOverlay = false,
  currentFlowOverlay = false,
  externalCameraPreset = null,
  cameraGetterRef,
  components,
  wires,
  netLabels = [],
  solderJoints = [],
  solderBridges = [],
  solderSubMode = 'joint',
  solderTempC = 350,
  snapshot,
  toolMode,
  activeWireColor,
  activeNetLabelName = 'CLK',
  busWidth,
  pendingPlaceType,
  draggingLibraryType = null,
  selectedId,
  probedHole,
  highlightedNetId,
  onSelect,
  onAddWire,
  onAddBus,
  onDeleteWire,
  onUpdateWire,
  onSetNetLabel,
  onRemoveNetLabel,
  onChangeActiveNetLabelName,
  onSolderHole,
  onSolderBridge,
  onDesolderJoint,
  onDesolderBridge,
  onToggleTrackCut,
  onChangeSolderSubMode,
  onChangeSolderTempC,
  onToggleBoardStyle,
  onAutoSolderPins,
  onPlaceComponent,
  onMoveComponent,
  onUpdateCompProps,
  onDeleteComponent,
  onToggleComponentInteraction,
  onProbeHole,
  onHighlightNet,
  onCancelPlace,
  onCursorMove3D,
  onFlipBoard,
  onRegisterSceneExporter,
  onRegisterPngExporter,
  tutorialTarget = null,
  tutorialFocusNonce = 0,
  boardHolder = false,
  isBoardFlipped = false,
  workspaceMode = '3d',
  lang = 'en',
}) => {
  const isAr = lang === 'ar';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [wireStartHole, setWireStartHole] = useState<string | null>(null);
  const [solderStartHole, setSolderStartHole] = useState<string | null>(null);
  const [hoveredHole, setHoveredHole] = useState<string | null>(null);
  const [draggingLabel, setDraggingLabel] = useState<string | null>(null);
  const [hoverPlaceInfo, setHoverPlaceInfo] = useState<{
    anchorShort: string;
    pinsSummary: string;
    hasConflict: boolean;
  } | null>(null);
  const [placeRotationDeg, setPlaceRotationDeg] = useState<number>(0);
  const placeRotationRef = useRef<number>(0);
  placeRotationRef.current = placeRotationDeg;
  const lastPlaceKeyRef = useRef<string>('');
  const lastDragClientRef = useRef<{ x: number; y: number; type: ComponentType } | null>(null);
  const [hudOpen, setHudOpen] = useState(true);
  const [activePreset, setActivePreset] = useState<CameraPreset | 'fit'>('iso');
  const [contextLost, setContextLost] = useState(false);
  const [radialMenu, setRadialMenu] = useState<{
    x: number;
    y: number;
    holeId: string | null;
    compId: string | null;
  } | null>(null);
  const radialTimerRef = useRef<number | null>(null);
  const batteryIndicatorsRef = useRef<BatteryIndicator3DSet | null>(null);
  const proteusPartsRef = useRef<ProteusParts3DSet | null>(null);
  const freqCountersRef = useRef<FreqCounter3DSet | null>(null);

  const isSoftwareGl = useMemo(() => detectSoftwareRenderer(), []);
  const effectiveBoardCount = getBoardCount(boardCountProp ?? dualBoard);
  const boardCfg = useMemo(() => resolveBoardConfig(protoConfig, boardStyle), [protoConfig, boardStyle]);
  const totalSvgWidth = getTotalBoardWidth(effectiveBoardCount, mergedBoards, protoConfig, boardStyle);
  const totalSvgHeight = boardCfg.boardHeight;

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  const componentsRef = useRef(components);
  componentsRef.current = components;

  const wiresRef = useRef(wires);
  wiresRef.current = wires;

  const solderJointsRef = useRef(solderJoints);
  solderJointsRef.current = solderJoints;

  const solderBridgesRef = useRef(solderBridges);
  solderBridgesRef.current = solderBridges;

  const trackCutsRef = useRef(trackCuts);
  trackCutsRef.current = trackCuts;

  const netLabelsRef = useRef(netLabels);
  netLabelsRef.current = netLabels;

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const propsRef = useRef({
    dualBoard,
    boardCount: effectiveBoardCount,
    mergedBoards,
    bridgePowerRails,
    boardStyle,
    protoConfig,
    snapPrecision,
    totalSvgWidth,
    totalSvgHeight,
    toolMode,
    solderSubMode,
    solderTempC,
    activeWireColor,
    activeNetLabelName,
    busWidth,
    pendingPlaceType,
    draggingLibraryType,
    lang,
    onSelect,
    onAddWire,
    onAddBus,
    onDeleteWire,
    onUpdateWire,
    onSetNetLabel,
    onRemoveNetLabel,
    onSolderHole,
    onSolderBridge,
    onDesolderJoint,
    onDesolderBridge,
    onToggleTrackCut,
    onPlaceComponent,
    onMoveComponent,
    onUpdateCompProps,
    onDeleteComponent,
    onToggleComponentInteraction,
    onProbeHole,
    onHighlightNet,
    onCursorMove3D,
    boardHolder,
    isBoardFlipped,
  });
  propsRef.current = {
    dualBoard,
    boardCount: effectiveBoardCount,
    mergedBoards,
    bridgePowerRails,
    boardStyle,
    protoConfig,
    snapPrecision,
    totalSvgWidth,
    totalSvgHeight,
    toolMode,
    solderSubMode,
    solderTempC,
    activeWireColor,
    activeNetLabelName,
    busWidth,
    pendingPlaceType,
    draggingLibraryType,
    onSelect,
    onAddWire,
    onAddBus,
    onDeleteWire,
    onUpdateWire,
    onSetNetLabel,
    onRemoveNetLabel,
    onSolderHole,
    onSolderBridge,
    onDesolderJoint,
    onDesolderBridge,
    onToggleTrackCut,
    onPlaceComponent,
    onMoveComponent,
    onUpdateCompProps,
    onDeleteComponent,
    onToggleComponentInteraction,
    onProbeHole,
    onHighlightNet,
    onCursorMove3D,
    boardHolder,
    isBoardFlipped,
    lang,
  };

  const wireStartRef = useRef<string | null>(null);
  wireStartRef.current = wireStartHole;

  const solderStartRef = useRef<string | null>(null);
  solderStartRef.current = solderStartHole;

  const solderHoverWorldRef = useRef<THREE.Vector3 | null>(null);

  useEffect(() => {
    if (toolMode !== 'wire' && toolMode !== 'bus') {
      setWireStartHole(null);
    }
    if (toolMode !== 'solder') {
      setSolderStartHole(null);
      solderHoverWorldRef.current = null;
    }
  }, [toolMode]);

  useEffect(() => {
    setPlaceRotationDeg(0);
  }, [pendingPlaceType, draggingLibraryType]);

  useEffect(() => {
    threeCtxRef.current?.refreshGhostRotation();
  }, [placeRotationDeg]);

  useEffect(() => {
    if (solderSubMode !== 'bridge') {
      setSolderStartHole(null);
    }
  }, [solderSubMode]);

  const threeCtxRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    keyLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    bottomFillLight: THREE.DirectionalLight;
    workbench: THREE.Mesh;
    matMat: THREE.MeshStandardMaterial;
    boardStageGroup: THREE.Group;
    boardInnerGroup: THREE.Group;
    stageFlip: {
      curFlipRad: number;
      startFlipRad: number;
      targetFlipRad: number;
      progress: number;
      durationSec: number;
      curLiftY: number;
      targetLiftY: number;
    };
    circuitRoot: THREE.Group | null;
    handles: DynamicHandles | null;
    solderRig: SolderingIronRig;
    texCache: ReturnType<typeof createTextureCache>;
    camGoalPos: THREE.Vector3 | null;
    camGoalTarget: THREE.Vector3 | null;
    isAnimatingCam: boolean;
    camArc: {
      fromTarget: THREE.Vector3;
      toTarget: THREE.Vector3;
      fromR: number;
      toR: number;
      fromPhi: number;
      toPhi: number;
      fromTheta: number;
      dTheta: number;
      swingTheta: number;
      progress: number;
      durationSec: number;
    } | null;
    hoverPrimary: THREE.Mesh;
    hoverStripInst: THREE.InstancedMesh;
    placePinRingInst: THREE.InstancedMesh;
    tutPrimaryInst: THREE.InstancedMesh;
    tutPrimaryMat: THREE.MeshBasicMaterial;
    tutBeaconInst: THREE.InstancedMesh;
    tutBeaconMat: THREE.MeshBasicMaterial;
    tutSecondaryInst: THREE.InstancedMesh;
    tutWireGroup: THREE.Group;
    previewWireMesh: THREE.Mesh;
    wireEndRing: THREE.Mesh;
    lastPreviewKey: string;
    updateGhostFromDrag: (clientX: number, clientY: number, compType: ComponentType | null) => void;
    getSnappedDrop: (clientX: number, clientY: number, compType: ComponentType) => { anchor: string; props?: Partial<BreadboardComponent['props']> } | null;
    refreshGhostRotation: () => void;
    clearGhost: () => void;
  } | null>(null);

  const startCameraTransition = useCallback(
    (
      goalPos: THREE.Vector3,
      goalTarget: THREE.Vector3,
      forceSphericalFlip = false
    ) => {
      const ctx = threeCtxRef.current;
      if (!ctx) return;
      const startSide = ctx.camera.position.y >= BOARD_TOP_Y - 0.14;
      const endSide = goalPos.y >= BOARD_TOP_Y - 0.14;
      const crossesBoardPlane = startSide !== endSide;

      if (forceSphericalFlip || crossesBoardPlane) {
        const offset0 = ctx.camera.position.clone().sub(ctx.controls.target);
        const offset1 = goalPos.clone().sub(goalTarget);
        const s0 = new THREE.Spherical().setFromVector3(offset0);
        const s1 = new THREE.Spherical().setFromVector3(offset1);
        const fromPhi = THREE.MathUtils.clamp(s0.phi, 0.04, Math.PI * 0.96);
        const toPhi = THREE.MathUtils.clamp(s1.phi, 0.04, Math.PI * 0.96);
        let dTheta = ((s1.theta - s0.theta + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (dTheta < -Math.PI) dTheta += Math.PI * 2;
        const flipSweep = Math.abs(toPhi - fromPhi) > 0.9 && Math.abs(dTheta) < 0.35 ? 0.65 : 0;

        ctx.camArc = {
          fromTarget: ctx.controls.target.clone(),
          toTarget: goalTarget.clone(),
          fromR: Math.max(4, s0.radius),
          toR: Math.max(4, s1.radius),
          fromPhi,
          toPhi,
          fromTheta: s0.theta,
          dTheta,
          swingTheta: flipSweep,
          progress: 0,
          durationSec: 0.78,
        };
        ctx.camGoalPos = null;
        ctx.camGoalTarget = null;
        ctx.isAnimatingCam = false;
        return;
      }

      ctx.camArc = null;
      ctx.camGoalTarget = goalTarget.clone();
      ctx.camGoalPos = goalPos.clone();
      ctx.isAnimatingCam = true;
    },
    []
  );

  const applyCameraPreset = useCallback(
    (preset: CameraPreset) => {
      const ctx = threeCtxRef.current;
      if (!ctx) return;
      const cur = propsRef.current;
      // Never move the camera below the workbench plane
      const safePreset: CameraPreset = preset === 'bottom' ? 'top' : preset;
      setActivePreset(safePreset);
      const cnt = cur.boardCount;
      const countScale = cnt <= 1 ? 1.0 : cnt === 2 ? 1.28 : cnt === 3 ? 1.72 : 2.12;
      const sizeScale = Math.max(
        1.0,
        (cur.totalSvgWidth * WORLD_SCALE) / 14,
        (cur.totalSvgHeight * WORLD_SCALE) / 15.5
      );
      const scale = Math.max(countScale, sizeScale);
      const offset = PRESET_OFFSETS[safePreset].clone().multiplyScalar(scale);
      const targetY = cur.boardHolder ? BOARD_CENTER_Y + HOLDER_REST_LIFT_Y : BOARD_TOP_Y;
      const goalTarget = new THREE.Vector3(0, targetY, 0);
      const goalPos = goalTarget.clone().add(offset);
      startCameraTransition(goalPos, goalTarget, safePreset === 'top');
    },
    [startCameraTransition]
  );

  const computeFitFraming = useCallback((rootObj: THREE.Object3D, camera: THREE.PerspectiveCamera) => {
    _box3.setFromObject(rootObj);
    if (_box3.isEmpty()) return null;
    _box3.getCenter(_boxCenter);
    _box3.getSize(_boxSize);
    const fovRad = THREE.MathUtils.degToRad(camera.fov);
    const tanHalfV = Math.tan(fovRad / 2);
    const tanHalfH = tanHalfV * Math.max(0.5, camera.aspect || 1);
    const distH = (_boxSize.x * 0.56) / tanHalfH;
    const distV = (_boxSize.z * 0.62) / tanHalfV;
    const radius = Math.max(4.5, _boxSize.length() * 0.52);
    const dist = THREE.MathUtils.clamp(Math.max(distH, distV, radius / tanHalfV * 0.82), 6, 84);
    const targetY = Math.max(BOARD_TOP_Y, _boxCenter.y);
    const target = new THREE.Vector3(_boxCenter.x, targetY, _boxCenter.z);
    const pos = target.clone().addScaledVector(_isoDir, dist);
    return { target, pos };
  }, []);

  const fitCameraToCircuit = useCallback(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    setActivePreset('fit');
    if (ctx.circuitRoot) {
      const framing = computeFitFraming(ctx.circuitRoot, ctx.camera);
      if (framing) {
        ctx.camGoalTarget = framing.target;
        ctx.camGoalPos = framing.pos;
        ctx.isAnimatingCam = true;
        return;
      }
    }
    applyCameraPreset('iso');
  }, [applyCameraPreset, computeFitFraming]);

  const zoomCamera = useCallback((factor: number) => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    const offset = ctx.camera.position.clone().sub(ctx.controls.target);
    const nextLen = THREE.MathUtils.clamp(offset.length() * factor, 2.8, 68);
    offset.setLength(nextLen);
    ctx.camGoalTarget = ctx.controls.target.clone();
    ctx.camGoalPos = ctx.controls.target.clone().add(offset);
    ctx.isAnimatingCam = true;
  }, []);

  // Keyboard shortcuts: 'Z' Fit-to-Circuit, 'Escape' cancel active wire/solder/place
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        fitCameraToCircuit();
      } else if ((e.key === 'r' || e.key === 'R') && ((toolMode === 'place' && pendingPlaceType) || draggingLibraryType)) {
        e.preventDefault();
        setPlaceRotationDeg((prev) => (prev + 90) % 360);
      } else if (e.key === 'Escape') {
        if (wireStartHole) {
          setWireStartHole(null);
        } else if (solderStartHole) {
          setSolderStartHole(null);
        } else if (toolMode === 'place' && pendingPlaceType) {
          onCancelPlace();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fitCameraToCircuit, wireStartHole, solderStartHole, toolMode, pendingPlaceType, draggingLibraryType, onCancelPlace]);

  // === Initialize Three.js WebGL Viewport once ===
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111926);
    scene.fog = new THREE.Fog(0x111926, 48, 130);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 180);
    camera.position.set(7.2, 13.8, 12.8);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.36;
    roomEnv.dispose();
    pmrem.dispose();

    // Subtle selective bloom post-processing for active LEDs/hot solder ONLY (threshold > 1.2 avoids blooming matte boards)
    let composer: EffectComposer | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setSize(width, height);
      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.18, 0.26, 1.24);
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.8;
    controls.maxDistance = 96;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.03;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.mouseButtons = {
      LEFT: THREE.MOUSE.ROTATE,
      MIDDLE: THREE.MOUSE.DOLLY,
      RIGHT: THREE.MOUSE.PAN,
    };
    controls.target.set(0, BOARD_TOP_Y, 0);
    controls.update();

    // Balanced studio desk-lamp lighting rig + underside solder illumination
    const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x64748b, 0.68);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffdf8, 0.92);
    keyLight.position.set(7, 30, 8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 68;
      keyLight.shadow.camera.left = -22;
      keyLight.shadow.camera.right = 22;
      keyLight.shadow.camera.top = 22;
      keyLight.shadow.camera.bottom = -22;
      keyLight.shadow.bias = -0.0003;
      keyLight.shadow.normalBias = 0.025;
      keyLight.shadow.radius = 2.5;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.38);
    fillLight.position.set(-14, 18, -12);
    scene.add(fillLight);

    const sideFillLight = new THREE.DirectionalLight(0xf1f5f9, 0.28);
    sideFillLight.position.set(-12, 14, 13);
    scene.add(sideFillLight);

    const bottomFillLight = new THREE.DirectionalLight(0xfff4e6, 0.72);
    bottomFillLight.position.set(4, -22, 6);
    scene.add(bottomFillLight);

    // Drafting ESD Workbench Mat grounded at y = 0 (expanded for up to 4 merged breadboards)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const texCache = createTextureCache(maxAniso);
    const esdTex = getEsdMatTexture(texCache, studioTheme, customColors?.viewportBgHex);
    esdTex.repeat.set(14, 14);
    const matGeo = new THREE.PlaneGeometry(136, 136);
    matGeo.rotateX(-Math.PI / 2);
    const matMat = new THREE.MeshStandardMaterial({
      map: esdTex,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.18,
    });
    const workbench = new THREE.Mesh(matGeo, matMat);
    workbench.position.y = 0;
    workbench.receiveShadow = true;
    scene.add(workbench);

    // Articulated Stage Group enabling MCAD Robotic Arm wrist-flip rotation around board X center
    const boardStageGroup = new THREE.Group();
    const initialLift = propsRef.current.boardHolder ? HOLDER_REST_LIFT_Y : 0;
    const initialFlip = propsRef.current.boardHolder && propsRef.current.isBoardFlipped ? Math.PI : 0;
    boardStageGroup.position.set(0, BOARD_CENTER_Y + initialLift, 0);
    boardStageGroup.rotation.x = initialFlip;
    scene.add(boardStageGroup);

    const boardInnerGroup = new THREE.Group();
    boardInnerGroup.position.set(0, -BOARD_CENTER_Y, 0);
    boardStageGroup.add(boardInnerGroup);

    // Pre-allocated Tinkercad Hover Snap & Connected Strip Illumination Overlays
    const hoverRingGeo = new THREE.RingGeometry(0.115, 0.185, 20);
    hoverRingGeo.rotateX(-Math.PI / 2);
    const hoverPrimaryMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const hoverPrimary = new THREE.Mesh(hoverRingGeo, hoverPrimaryMat);
    hoverPrimary.visible = false;
    hoverPrimary.renderOrder = 20;
    boardInnerGroup.add(hoverPrimary);

    const stripRingGeo = new THREE.RingGeometry(0.1, 0.155, 16);
    stripRingGeo.rotateX(-Math.PI / 2);
    const stripRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    const hoverStripInst = new THREE.InstancedMesh(stripRingGeo, stripRingMat, 64);
    hoverStripInst.count = 0;
    hoverStripInst.frustumCulled = false;
    hoverStripInst.renderOrder = 19;
    boardInnerGroup.add(hoverStripInst);

    const placePinRingGeo = new THREE.RingGeometry(0.115, 0.185, 24);
    placePinRingGeo.rotateX(-Math.PI / 2);
    const placePinRingMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
    });
    const placePinRingInst = new THREE.InstancedMesh(placePinRingGeo, placePinRingMat, 48);
    placePinRingInst.count = 0;
    placePinRingInst.frustumCulled = false;
    placePinRingInst.renderOrder = 22;
    boardInnerGroup.add(placePinRingInst);

    const wireStartRingGeo = new THREE.RingGeometry(0.135, 0.22, 24);
    wireStartRingGeo.rotateX(-Math.PI / 2);
    const wireStartRingMat = new THREE.MeshBasicMaterial({
      color: 0x1fd2e7,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
    });
    const wireStartRing = new THREE.Mesh(wireStartRingGeo, wireStartRingMat);
    wireStartRing.visible = false;
    wireStartRing.renderOrder = 23;
    boardInnerGroup.add(wireStartRing);

    const wireEndRingGeo = new THREE.RingGeometry(0.11, 0.20, 24);
    wireEndRingGeo.rotateX(-Math.PI / 2);
    const wireEndRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
    });
    const wireEndRing = new THREE.Mesh(wireEndRingGeo, wireEndRingMat);
    wireEndRing.visible = false;
    wireEndRing.renderOrder = 23;
    boardInnerGroup.add(wireEndRing);

    const previewWireGeo = new THREE.BufferGeometry();
    const previewWireMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      transparent: true,
      opacity: 0.9,
    });
    const previewWireMesh = new THREE.Mesh(previewWireGeo, previewWireMat);
    previewWireMesh.visible = false;
    boardInnerGroup.add(previewWireMesh);

    // Translucent 3D Holographic Ghost Preview Group for exact component placement
    const ghostRoot = new THREE.Group();
    ghostRoot.visible = false;
    ghostRoot.renderOrder = 25;
    boardInnerGroup.add(ghostRoot);

    let ghostCacheKey = '';
    let ghostBuiltGroup: THREE.Group | null = null;
    let ghostAnchorWorld = new THREE.Vector3();
    let ghostDisposables: Array<{ dispose: () => void }> = [];
    let ghostMaterials: THREE.MeshStandardMaterial[] = [];

    const clearGhost = () => {
      if (ghostBuiltGroup) {
        ghostRoot.remove(ghostBuiltGroup);
        ghostBuiltGroup = null;
      }
      ghostDisposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // ignore
        }
      });
      ghostDisposables = [];
      ghostMaterials = [];
      ghostCacheKey = '';
      ghostRoot.visible = false;
    };

    const ensureGhostForComponent = (
      type: ComponentType,
      anchor: string,
      compProps: BreadboardComponent['props'] | undefined,
      cur: typeof propsRef.current
    ) => {
      const rot = compProps?.rotationDeg ?? 0;
      const isWs = anchor.startsWith('ws:');
      const cacheKey = `${type}|${rot}|${isWs ? 'ws' : 'bd'}|${cur.boardStyle}|${cur.mergedBoards ? 1 : 0}`;
      if (ghostBuiltGroup && ghostCacheKey === cacheKey) return true;

      clearGhost();
      const holeOpts = {
        mergedBoards: cur.mergedBoards,
        protoConfig: cur.protoConfig,
        boardStyle: cur.boardStyle,
      };
      const cat = COMPONENT_CATALOG[type];
      if (!cat) return false;
      const refAnchor = isWs
        ? makeWorkspaceAnchor(100, 100, cur.snapPrecision)
        : normalizeAnchorForPlacement(type, anchor, compProps, cur.protoConfig, cur.boardStyle);
      const refPins = isWs
        ? []
        : computePinHoles(type, refAnchor, compProps, '__ghost__', cur.protoConfig, cur.boardStyle) ?? [refAnchor];

      const dummyComp: BreadboardComponent = {
        id: '__ghost__',
        type,
        anchorHole: refAnchor,
        pinHoles: refPins,
        props: { ...(compProps ?? {}), rotationDeg: rot },
      };

      const built = buildCircuitScene3D({
        dualBoard: cur.dualBoard,
        boardCount: cur.boardCount,
        mergedBoards: cur.mergedBoards,
        bridgePowerRails: cur.bridgePowerRails,
        boardStyle: cur.boardStyle,
        protoConfig: cur.protoConfig,
        components: [dummyComp],
        wires: [],
        snapshot: {
          holes: {},
          leds: {},
          rgbLeds: {},
          resistors: {},
          capacitors: {},
          actuators: {},
          sevenSegs: {},
          componentTempsC: {},
          icDiagnostics: [],
          alerts: [],
          serialLogs: [],
          shortCircuit: false,
          rail5VActive: false,
          icMemory: {},
          tickCount: 0,
        },
        selectedId: null,
        probedHole: null,
        highlightedNetId: null,
        texCache,
        isSoftwareGl,
        ghostOnly: true,
      });

      const okHex = 0x1fd2e7;
      built.handles.disposables.forEach((d) => ghostDisposables.push(d));
      built.root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.castShadow = false;
          m.receiveShadow = false;
          m.raycast = () => undefined;
          const ghostMat = new THREE.MeshStandardMaterial({
            color: okHex,
            emissive: okHex,
            emissiveIntensity: 0.42,
            roughness: 0.25,
            metalness: 0.1,
            transparent: true,
            opacity: 0.46,
            depthWrite: false,
          });
          m.material = ghostMat;
          m.renderOrder = 26;
          ghostMaterials.push(ghostMat);
          ghostDisposables.push(ghostMat);
        }
      });

      if (isWs) {
        const ws = parseWorkspaceAnchor(refAnchor);
        const wSvg = cat.widthPx ?? 140;
        const hSvg = cat.heightPx ?? 96;
        ghostAnchorWorld = ws
          ? svgToWorld(ws.x + wSvg / 2, ws.y + hSvg / 2, cur.totalSvgWidth, cur.totalSvgHeight)
          : new THREE.Vector3();
      } else {
        const pt = getHoleCoords(refAnchor, [dummyComp], holeOpts);
        ghostAnchorWorld = pt
          ? svgToWorld(pt.x, pt.y, cur.totalSvgWidth, cur.totalSvgHeight)
          : new THREE.Vector3();
      }

      ghostBuiltGroup = built.root;
      ghostCacheKey = cacheKey;
      ghostRoot.add(ghostBuiltGroup);
      return true;
    };

    const positionGhost = (
      targetAnchor: string,
      type: ComponentType,
      compProps: BreadboardComponent['props'] | undefined,
      hasConflict: boolean,
      cur: typeof propsRef.current
    ) => {
      if (!ensureGhostForComponent(type, targetAnchor, compProps, cur)) {
        ghostRoot.visible = false;
        return;
      }
      const isWs = targetAnchor.startsWith('ws:');
      const cat = COMPONENT_CATALOG[type];
      let targetWorld: THREE.Vector3 | null = null;
      if (isWs) {
        const ws = parseWorkspaceAnchor(targetAnchor);
        const wSvg = cat?.widthPx ?? 140;
        const hSvg = cat?.heightPx ?? 96;
        if (ws) targetWorld = svgToWorld(ws.x + wSvg / 2, ws.y + hSvg / 2, cur.totalSvgWidth, cur.totalSvgHeight);
      } else {
        const pt = getHoleCoords(targetAnchor, componentsRef.current, {
          mergedBoards: cur.mergedBoards,
          protoConfig: cur.protoConfig,
          boardStyle: cur.boardStyle,
        });
        if (pt) targetWorld = svgToWorld(pt.x, pt.y, cur.totalSvgWidth, cur.totalSvgHeight);
      }
      if (!targetWorld) {
        ghostRoot.visible = false;
        return;
      }
      const tintHex = hasConflict ? 0xef4444 : 0x1fd2e7;
      for (const gm of ghostMaterials) {
        gm.color.setHex(tintHex);
        gm.emissive.setHex(tintHex);
        gm.opacity = hasConflict ? 0.56 : 0.46;
      }
      ghostRoot.position.set(
        targetWorld.x - ghostAnchorWorld.x,
        0.04,
        targetWorld.z - ghostAnchorWorld.z
      );
      ghostRoot.visible = true;
    };

    // Guided Tutorial 3D Hole Highlights & Wire Guides
    const tutPrimaryGeo = new THREE.RingGeometry(0.125, 0.215, 24);
    tutPrimaryGeo.rotateX(-Math.PI / 2);
    const tutPrimaryMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    const tutPrimaryInst = new THREE.InstancedMesh(tutPrimaryGeo, tutPrimaryMat, 32);
    tutPrimaryInst.count = 0;
    tutPrimaryInst.frustumCulled = false;
    tutPrimaryInst.renderOrder = 22;
    boardInnerGroup.add(tutPrimaryInst);

    const tutBeaconGeo = new THREE.CylinderGeometry(0.02, 0.048, 0.56, 12);
    tutBeaconGeo.translate(0, 0.28, 0);
    const tutBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.72,
      depthTest: false,
    });
    const tutBeaconInst = new THREE.InstancedMesh(tutBeaconGeo, tutBeaconMat, 32);
    tutBeaconInst.count = 0;
    tutBeaconInst.frustumCulled = false;
    tutBeaconInst.renderOrder = 21;
    boardInnerGroup.add(tutBeaconInst);

    const tutSecondaryGeo = new THREE.RingGeometry(0.1, 0.165, 20);
    tutSecondaryGeo.rotateX(-Math.PI / 2);
    const tutSecondaryMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.68,
      depthTest: false,
    });
    const tutSecondaryInst = new THREE.InstancedMesh(tutSecondaryGeo, tutSecondaryMat, 48);
    tutSecondaryInst.count = 0;
    tutSecondaryInst.frustumCulled = false;
    tutSecondaryInst.renderOrder = 20;
    boardInnerGroup.add(tutSecondaryInst);

    const tutWireGroup = new THREE.Group();
    boardInnerGroup.add(tutWireGroup);

    const solderRig = createSolderingIronRig(isSoftwareGl);
    scene.add(solderRig.root, solderRig.smokeGroup);

    const ctxObj = {
      scene,
      camera,
      renderer,
      controls,
      keyLight,
      hemiLight,
      bottomFillLight,
      workbench,
      matMat,
      boardStageGroup,
      boardInnerGroup,
      stageFlip: {
        curFlipRad: initialFlip,
        startFlipRad: initialFlip,
        targetFlipRad: initialFlip,
        progress: 1,
        durationSec: 0.85,
        curLiftY: initialLift,
        targetLiftY: initialLift,
      },
      circuitRoot: null as THREE.Group | null,
      handles: null as DynamicHandles | null,
      solderRig,
      texCache,
      camGoalPos: null as THREE.Vector3 | null,
      camGoalTarget: null as THREE.Vector3 | null,
      isAnimatingCam: false,
      camArc: null as {
        fromTarget: THREE.Vector3;
        toTarget: THREE.Vector3;
        fromR: number;
        toR: number;
        fromPhi: number;
        toPhi: number;
        fromTheta: number;
        dTheta: number;
        swingTheta: number;
        progress: number;
        durationSec: number;
      } | null,
      hoverPrimary,
      hoverStripInst,
      placePinRingInst,
      tutPrimaryInst,
      tutPrimaryMat,
      tutBeaconInst,
      tutBeaconMat,
      tutSecondaryInst,
      tutWireGroup,
      previewWireMesh,
      wireEndRing,
      lastPreviewKey: '',
      updateGhostFromDrag: (clientX: number, clientY: number, compType: ComponentType | null) => {
        if (!compType || !COMPONENT_CATALOG[compType]) {
          clearGhost();
          placePinRingInst.count = 0;
          lastDragClientRef.current = null;
          return;
        }
        lastDragClientRef.current = { x: clientX, y: clientY, type: compType };
        const { boardHole, boardSvgPt } = sampleBoardPlane(clientX, clientY);
        const cur = propsRef.current;
        const cat = COMPONENT_CATALOG[compType];
        const previewProps: BreadboardComponent['props'] = { rotationDeg: placeRotationRef.current };
        if (cat.placement === 'workspace' && boardSvgPt) {
          const anchor = makeWorkspaceAnchor(
            boardSvgPt.x - (cat.widthPx ?? 140) / 2,
            boardSvgPt.y - (cat.heightPx ?? 90) / 2,
            cur.snapPrecision
          );
          placePinRingInst.count = 0;
          positionGhost(anchor, compType, previewProps, false, cur);
          const key = `drag-ws|${anchor}|${placeRotationRef.current}`;
          if (lastPlaceKeyRef.current !== key) {
            lastPlaceKeyRef.current = key;
            setHoverPlaceInfo({ anchorShort: cur.lang === 'ar' ? 'السطح' : 'Bench', pinsSummary: cat.shortName, hasConflict: false });
          }
          return;
        }
        if (boardHole) {
          const anchor = normalizeAnchorForPlacement(compType, boardHole, previewProps, cur.protoConfig, cur.boardStyle);
          const targetPins =
            computePinHoles(compType, anchor, previewProps, '__ghost__', cur.protoConfig, cur.boardStyle) ?? [anchor];
          const occupied = new Set<string>();
          for (const c of componentsRef.current) {
            for (const ph of c.pinHoles ?? []) occupied.add(ph);
          }
          let ringCount = 0;
          let hasConflict = false;
          const holeOpts = { mergedBoards: cur.mergedBoards, protoConfig: cur.protoConfig, boardStyle: cur.boardStyle };
          const ringY = BOARD_TOP_Y + 0.025;
          const _okC = new THREE.Color(0x1fd2e7);
          const _errC = new THREE.Color(0xef4444);
          for (const ph of targetPins.slice(0, 48)) {
            const cpt = getHoleCoords(ph, componentsRef.current, holeOpts);
            if (!cpt) continue;
            const isOcc = occupied.has(ph);
            if (isOcc) hasConflict = true;
            const cwp = svgToWorld(cpt.x, cpt.y, cur.totalSvgWidth, cur.totalSvgHeight);
            _dummy.position.set(cwp.x, ringY + 0.008, cwp.z);
            _dummy.scale.setScalar(isOcc ? 1.18 : 1.0);
            _dummy.updateMatrix();
            placePinRingInst.setMatrixAt(ringCount, _dummy.matrix);
            placePinRingInst.setColorAt(ringCount, isOcc ? _errC : _okC);
            ringCount++;
          }
          _dummy.scale.setScalar(1);
          placePinRingInst.count = ringCount;
          placePinRingInst.instanceMatrix.needsUpdate = true;
          if (placePinRingInst.instanceColor) placePinRingInst.instanceColor.needsUpdate = true;
          positionGhost(anchor, compType, previewProps, hasConflict, cur);
          const anchorShort = anchor.replace(/^\d+:/, '').replace(/^B\d+:/, '');
          const shortPins = targetPins.map((p) => p.replace(/^\d+:/, '').replace(/^B\d+:/, ''));
          const pinsSummary =
            shortPins.length <= 4 ? shortPins.join(' · ') : `${shortPins[0]}..${shortPins[shortPins.length - 1]} (${shortPins.length}p)`;
          const key = `drag|${anchor}|${pinsSummary}|${hasConflict ? 1 : 0}|${placeRotationRef.current}`;
          if (lastPlaceKeyRef.current !== key) {
            lastPlaceKeyRef.current = key;
            setHoverPlaceInfo({ anchorShort, pinsSummary, hasConflict });
          }
        } else {
          ghostRoot.visible = false;
          placePinRingInst.count = 0;
        }
      },
      getSnappedDrop: (clientX: number, clientY: number, compType: ComponentType) => {
        const cur = propsRef.current;
        const cat = COMPONENT_CATALOG[compType];
        if (!cat) return null;
        const { boardHole, boardSvgPt } = sampleBoardPlane(clientX, clientY);
        const rotProps = placeRotationRef.current ? { rotationDeg: placeRotationRef.current } : undefined;
        if (cat.placement === 'workspace' && boardSvgPt) {
          const anchor = makeWorkspaceAnchor(
            boardSvgPt.x - (cat.widthPx ?? 140) / 2,
            boardSvgPt.y - (cat.heightPx ?? 90) / 2,
            cur.snapPrecision
          );
          return { anchor, props: rotProps };
        }
        if (boardHole) {
          const anchor = normalizeAnchorForPlacement(compType, boardHole, rotProps, cur.protoConfig, cur.boardStyle);
          return { anchor, props: rotProps };
        }
        return null;
      },
      refreshGhostRotation: () => {
        const last = lastDragClientRef.current;
        if (last && propsRef.current.draggingLibraryType === last.type) {
          ctxObj.updateGhostFromDrag(last.x, last.y, last.type);
        }
      },
      clearGhost: () => {
        ghostRoot.visible = false;
        placePinRingInst.count = 0;
        lastDragClientRef.current = null;
        if (lastPlaceKeyRef.current !== '') {
          lastPlaceKeyRef.current = '';
          setHoverPlaceInfo(null);
        }
      },
    };
    threeCtxRef.current = ctxObj;

    const handleControlStart = () => {
      ctxObj.isAnimatingCam = false;
      ctxObj.camArc = null;
      controls.enableDamping = !isSoftwareGl;
    };
    controls.addEventListener('start', handleControlStart);

    // Pre-allocated raycasting helpers (invariant under Robotic Arm lift + 180-deg X wrist flip)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const hitPlaneTop = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_TOP_Y);
    const hitPlaneBot = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BOARD_BOTTOM_Y);
    const planeIntersect = new THREE.Vector3();

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const isViewingBottom = () => {
      boardInnerGroup.updateMatrixWorld(true);
      const localCam = boardInnerGroup.worldToLocal(_tmpVec.copy(camera.position));
      return localCam.y < BOARD_CENTER_Y - 0.08;
    };

    const sampleBoardPlane = (clientX: number, clientY: number) => {
      updateNdc(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const cur = propsRef.current;
      const holeOpts = {
        mergedBoards: cur.mergedBoards,
        protoConfig: cur.protoConfig,
        boardStyle: cur.boardStyle,
      };
      boardInnerGroup.updateMatrixWorld(true);
      _invStageMat.copy(boardInnerGroup.matrixWorld).invert();
      _localRay.copy(raycaster.ray).applyMatrix4(_invStageMat);

      const activePlane = isViewingBottom() ? hitPlaneBot : hitPlaneTop;
      let boardHole: string | null = null;
      let boardSvgPt: { x: number; y: number } | null = null;
      if (_localRay.intersectPlane(activePlane, planeIntersect)) {
        boardSvgPt = worldToSvg(planeIntersect.x, planeIntersect.z, cur.totalSvgWidth, cur.totalSvgHeight);
        // Slightly more forgiving magnetic snap radius when wiring or placing parts
        const snapRadius = cur.toolMode === 'wire' || cur.toolMode === 'bus' ? 32 : cur.toolMode === 'place' ? 28 : 24;
        boardHole = findNearestHole(
          boardSvgPt.x,
          boardSvgPt.y,
          cur.boardCount,
          snapRadius,
          componentsRef.current,
          holeOpts
        );
      }
      return { boardHole, boardSvgPt };
    };

    const updateHoverFeedback = (
      boardHole: string | null,
      activeDragComp?: { compId: string; isWorkspace: boolean } | null
    ) => {
      const cur = propsRef.current;
      const holeOpts = {
        mergedBoards: cur.mergedBoards,
        protoConfig: cur.protoConfig,
        boardStyle: cur.boardStyle,
      };
      const onBot = isViewingBottom();
      const ringY = onBot ? BOARD_BOTTOM_Y - 0.025 : BOARD_TOP_Y + 0.025;

      if (!boardHole) {
        hoverPrimary.visible = false;
        hoverStripInst.count = 0;
        solderHoverWorldRef.current = null;
      } else {
        const pt = getHoleCoords(boardHole, componentsRef.current, holeOpts);
        if (pt) {
          const wp = svgToWorld(pt.x, pt.y, cur.totalSvgWidth, cur.totalSvgHeight);
          hoverPrimaryMat.color.setHex(
            cur.toolMode === 'track_cut'
              ? 0xf43f5e
              : cur.toolMode === 'solder'
              ? cur.solderSubMode === 'desolder'
                ? 0x06b6d4
                : 0xf97316
              : 0x10b981
          );
          hoverPrimary.position.set(wp.x, ringY, wp.z);
          hoverPrimary.visible = true;
          if (cur.toolMode === 'solder') {
            boardInnerGroup.updateMatrixWorld(true);
            solderHoverWorldRef.current = boardInnerGroup.localToWorld(
              new THREE.Vector3(wp.x, onBot ? BOARD_BOTTOM_Y : BOARD_TOP_Y, wp.z)
            );
          } else {
            solderHoverWorldRef.current = null;
          }

          const connected = getConnectedBoardHoles(
            boardHole,
            cur.protoConfig,
            trackCutsRef.current,
            cur.boardStyle
          ).slice(0, 64);
          let count = 0;
          for (const ch of connected) {
            if (ch === boardHole) continue;
            const cpt = getHoleCoords(ch, componentsRef.current, holeOpts);
            if (!cpt) continue;
            const cwp = svgToWorld(cpt.x, cpt.y, cur.totalSvgWidth, cur.totalSvgHeight);
            _dummy.position.set(cwp.x, ringY, cwp.z);
            _dummy.updateMatrix();
            hoverStripInst.setMatrixAt(count++, _dummy.matrix);
          }
          hoverStripInst.count = count;
          hoverStripInst.instanceMatrix.needsUpdate = true;
        }
      }

      // Live 3D destination pin preview rings for placing OR dragging a board-mounted component
      let previewType: ComponentType | null = null;
      let previewProps: BreadboardComponent['props'] | undefined = undefined;
      let excludeId: string | null = null;

      if (activeDragComp && !activeDragComp.isWorkspace) {
        const dragged = componentsRef.current.find((c) => c.id === activeDragComp.compId);
        if (dragged) {
          previewType = dragged.type;
          previewProps = dragged.props;
          excludeId = dragged.id;
        }
      } else if (cur.toolMode === 'place' && cur.pendingPlaceType) {
        const cat = COMPONENT_CATALOG[cur.pendingPlaceType];
        if (cat.placement !== 'workspace') {
          previewType = cur.pendingPlaceType;
          previewProps = { rotationDeg: placeRotationRef.current };
        }
      }

      if (!previewType || !boardHole) {
        placePinRingInst.count = 0;
        ghostRoot.visible = false;
        if (lastPlaceKeyRef.current !== '') {
          lastPlaceKeyRef.current = '';
          setHoverPlaceInfo(null);
        }
      } else {
        const anchor = normalizeAnchorForPlacement(previewType, boardHole, previewProps, cur.protoConfig, cur.boardStyle);
        const targetPins = computePinHoles(previewType, anchor, previewProps, excludeId ?? 'temp', cur.protoConfig, cur.boardStyle) ?? [anchor];
        const occupied = new Set<string>();
        for (const c of componentsRef.current) {
          if (c.id === excludeId) continue;
          for (const ph of c.pinHoles ?? []) occupied.add(ph);
        }
        let ringCount = 0;
        let hasConflict = false;
        for (const ph of targetPins.slice(0, 48)) {
          const cpt = getHoleCoords(ph, componentsRef.current, holeOpts);
          if (!cpt) continue;
          const isOcc = occupied.has(ph);
          if (isOcc) hasConflict = true;
          const cwp = svgToWorld(cpt.x, cpt.y, cur.totalSvgWidth, cur.totalSvgHeight);
          _dummy.position.set(cwp.x, ringY + (onBot ? -0.008 : 0.008), cwp.z);
          _dummy.scale.setScalar(isOcc ? 1.18 : 1.0);
          _dummy.updateMatrix();
          placePinRingInst.setMatrixAt(ringCount, _dummy.matrix);
          placePinRingInst.setColorAt(ringCount, isOcc ? _conflictPinColor : _okPinColor);
          ringCount++;
        }
        _dummy.scale.setScalar(1);
        placePinRingInst.count = ringCount;
        placePinRingInst.instanceMatrix.needsUpdate = true;
        if (placePinRingInst.instanceColor) placePinRingInst.instanceColor.needsUpdate = true;

        positionGhost(anchor, previewType, previewProps, hasConflict, cur);

        const anchorShort = anchor.replace(/^\d+:/, '').replace(/^B\d+:/, '');
        const shortPins = targetPins.map((p) => p.replace(/^\d+:/, '').replace(/^B\d+:/, ''));
        const pinsSummary =
          shortPins.length <= 4
            ? shortPins.join(' · ')
            : `${shortPins[0]}..${shortPins[shortPins.length - 1]} (${shortPins.length}p)`;
        const key = `${anchor}|${pinsSummary}|${hasConflict ? 1 : 0}`;
        if (lastPlaceKeyRef.current !== key) {
          lastPlaceKeyRef.current = key;
          setHoverPlaceInfo({ anchorShort, pinsSummary, hasConflict });
        }
      }

      // Live 3D curved preview wire or molten solder bridge preview while connecting start -> hover
      const startH =
        cur.toolMode === 'solder' && cur.solderSubMode === 'bridge'
          ? solderStartRef.current
          : cur.toolMode === 'wire' || cur.toolMode === 'bus'
          ? wireStartRef.current
          : null;
      const isSolderBridgePreview = cur.toolMode === 'solder' && cur.solderSubMode === 'bridge';
      // Persistent 3D anchor ring on wire start hole while orbiting or choosing target
      if (startH && (cur.toolMode === 'wire' || cur.toolMode === 'bus' || (cur.toolMode === 'solder' && cur.solderSubMode === 'bridge'))) {
        const sp = getHoleCoords(startH, componentsRef.current, holeOpts);
        if (sp) {
          const swp = svgToWorld(sp.x, sp.y, cur.totalSvgWidth, cur.totalSvgHeight);
          wireStartRingMat.color.set(isSolderBridgePreview ? '#CBD5E1' : cur.activeWireColor);
          wireStartRing.position.set(swp.x, ringY + (onBot ? -0.01 : 0.01), swp.z);
          wireStartRing.visible = true;
        } else {
          wireStartRing.visible = false;
        }
      } else {
        wireStartRing.visible = false;
      }

      if (startH && boardHole && startH !== boardHole) {
        const sameNet =
          !isSolderBridgePreview &&
          getConnectedBoardHoles(startH, cur.protoConfig, trackCutsRef.current, cur.boardStyle).includes(boardHole);
        const previewCol = isSolderBridgePreview ? '#CBD5E1' : sameNet ? '#F59E0B' : cur.activeWireColor;
        const c2 = getHoleCoords(boardHole, componentsRef.current, holeOpts);
        if (c2) {
          const w2 = svgToWorld(c2.x, c2.y, cur.totalSvgWidth, cur.totalSvgHeight);
          wireEndRingMat.color.set(sameNet ? '#F59E0B' : '#10B981');
          wireEndRing.position.set(w2.x, ringY + (onBot ? -0.012 : 0.012), w2.z);
          wireEndRing.visible = true;
        } else {
          wireEndRing.visible = false;
        }
        const key = `${startH}|${boardHole}|${previewCol}|${isSolderBridgePreview ? 1 : 0}|${onBot ? 1 : 0}|${cur.mergedBoards ? 1 : 0}`;
        if (ctxObj.lastPreviewKey !== key) {
          ctxObj.lastPreviewKey = key;
          const c1 = getHoleCoords(startH, componentsRef.current, holeOpts);
          if (c1 && c2) {
            const w1 = svgToWorld(c1.x, c1.y, cur.totalSvgWidth, cur.totalSvgHeight);
            const w2 = svgToWorld(c2.x, c2.y, cur.totalSvgWidth, cur.totalSvgHeight);
            const dist = w1.distanceTo(w2);
            if (dist >= 0.025) {
              const arch = isSolderBridgePreview ? Math.min(0.18, 0.06 + dist * 0.04) : Math.min(1.65, Math.max(0.46, dist * 0.22));
              const curve = buildWireCurve(w1, w2, arch, undefined, {
                layer: onBot || isSolderBridgePreview ? 'bottom' : 'top',
                bottomY: BOARD_BOTTOM_Y,
              });
              previewWireMesh.geometry.dispose();
              previewWireMesh.geometry = new THREE.TubeGeometry(curve, 24, isSolderBridgePreview ? 0.065 : 0.048, 10, false);
              previewWireMat.color.set(previewCol);
              previewWireMat.emissive.set(previewCol);
              previewWireMat.emissiveIntensity = sameNet ? 0.48 : 0.28;
              previewWireMesh.visible = true;
            } else {
              previewWireMesh.visible = false;
            }
          }
        }
      } else {
        previewWireMesh.visible = false;
        wireEndRing.visible = false;
        ctxObj.lastPreviewKey = '';
      }
    };

    type DragState =
      | { kind: 'none' }
      | { kind: 'wireHandle'; wireId: string; handleIdx: number; waypoints: Array<{ x: number; y: number }> }
      | { kind: 'pot'; compId: string; startX: number; startWiper: number }
      | { kind: 'button'; compId: string; downAt: number }
      | { kind: 'comp'; compId: string; isWorkspace: boolean; moved: boolean; offsetX: number; offsetY: number };

    let dragState: DragState = { kind: 'none' };
    let downX = 0;
    let downY = 0;
    let downTime = 0;
    let lastHoverTime = 0;

    const releasePressedButton = (compId: string, downAt: number) => {
      const elapsed = performance.now() - downAt;
      const holdRemaining = Math.max(0, 180 - elapsed);
      if (holdRemaining > 0) {
        window.setTimeout(() => {
          propsRef.current.onToggleComponentInteraction(compId, false);
        }, holdRemaining);
      } else {
        propsRef.current.onToggleComponentInteraction(compId, false);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      downTime = performance.now();
      dragState = { kind: 'none' };
      setRadialMenu(null);
      if (radialTimerRef.current) {
        window.clearTimeout(radialTimerRef.current);
        radialTimerRef.current = null;
      }

      const cur = propsRef.current;
      if (e.button === 2 || e.button === 1) return; // Right/middle reserved for pan/zoom

      if (e.pointerType === 'touch') {
        const cx = e.clientX;
        const cy = e.clientY;
        radialTimerRef.current = window.setTimeout(() => {
          const { boardHole } = sampleBoardPlane(cx, cy);
          updateNdc(cx, cy);
          raycaster.setFromCamera(pointerNdc, camera);
          const rHits = ctxObj.circuitRoot ? raycaster.intersectObjects(ctxObj.circuitRoot.children, true) : [];
          const hitComp = rHits.find((h) => h.object.userData?.compId)?.object.userData?.compId as string | undefined;
          controls.enabled = false;
          setRadialMenu({ x: cx, y: cy, holeId: boardHole, compId: hitComp ?? null });
        }, 540);
      }

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const rootObj = ctxObj.circuitRoot;
      const hits = rootObj ? raycaster.intersectObjects(rootObj.children, true) : [];

      // 1. Wire bend control point drag
      const handleHit = hits.find((h) => h.object.userData?.wireHandleIdx !== undefined);
      if (handleHit && cur.toolMode === 'select') {
        const wireId = handleHit.object.userData.wireId as string;
        const handleIdx = handleHit.object.userData.wireHandleIdx as number;
        const w = wiresRef.current.find((item) => item.id === wireId);
        if (w) {
          controls.enabled = false;
          dragState = {
            kind: 'wireHandle',
            wireId,
            handleIdx,
            waypoints: [...(w.waypoints ?? [])],
          };
          setDraggingLabel('Dragging wire bend point');
          return;
        }
      }

      // 2. Potentiometer knob rotation drag
      const potHit = hits.find((h) => h.object.userData?.potKnob === true);
      if (potHit && cur.toolMode === 'select') {
        const compId = potHit.object.userData.compId as string;
        const comp = componentsRef.current.find((c) => c.id === compId);
        if (comp) {
          controls.enabled = false;
          dragState = {
            kind: 'pot',
            compId,
            startX: e.clientX,
            startWiper: comp.props.wiperPos ?? 50,
          };
          cur.onSelect(compId);
          setDraggingLabel(`Rotating knob (${comp.props.wiperPos ?? 50}%)`);
          return;
        }
      }

      // 3. Direct Push Button press & hold (locks OrbitControls so taps/holds never miss)
      const compHit = hits.find((h) => h.object.userData?.compId);
      if (compHit && cur.toolMode === 'select') {
        const compId = compHit.object.userData.compId as string;
        const comp = componentsRef.current.find((c) => c.id === compId);
        if (comp && comp.type === 'PUSH_BUTTON') {
          controls.enabled = false;
          dragState = { kind: 'button', compId, downAt: performance.now() };
          cur.onSelect(compId);
          cur.onToggleComponentInteraction(compId, true);
          return;
        }
        // 4. Selected component drag across breadboard holes or workspace (with generous touch tolerance)
        if (compId === selectedIdRef.current) {
          if (
            comp &&
            comp.type !== 'KEYPAD_4X4' &&
            compHit.object.userData?.dipIdx === undefined
          ) {
            const { boardSvgPt } = sampleBoardPlane(e.clientX, e.clientY);
            controls.enabled = false;
            let offsetX = 0;
            let offsetY = 0;
            if (comp.anchorHole.startsWith('ws:') && boardSvgPt) {
              const [, xs, ys] = /^ws:([^,]+),(.+)$/.exec(comp.anchorHole) ?? [];
              offsetX = boardSvgPt.x - (Number(xs) || 0);
              offsetY = boardSvgPt.y - (Number(ys) || 0);
            }
            dragState = {
              kind: 'comp',
              compId,
              isWorkspace: comp.anchorHole.startsWith('ws:'),
              moved: false,
              offsetX,
              offsetY,
            };
          }
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const cur = propsRef.current;

      // Active Dragging States (60fps feedback)
      if (dragState.kind === 'button') {
        return;
      }

      if (dragState.kind === 'pot') {
        const compId = dragState.compId;
        const delta = e.clientX - dragState.startX;
        const nextWiper = Math.max(0, Math.min(100, Math.round(dragState.startWiper + delta * 0.6)));
        const comp = componentsRef.current.find((c) => c.id === compId);
        if (comp && comp.props.wiperPos !== nextWiper) {
          comp.props.wiperPos = nextWiper; // instantaneous 3D handle visual update
          setDraggingLabel(`Potentiometer: ${nextWiper}%`);
        }
        return;
      }

      if (dragState.kind === 'wireHandle') {
        const { boardSvgPt } = sampleBoardPlane(e.clientX, e.clientY);
        if (boardSvgPt && Number.isFinite(boardSvgPt.x) && Number.isFinite(boardSvgPt.y)) {
          const sx = snapWireBendCoord(boardSvgPt.x);
          const sy = snapWireBendCoord(boardSvgPt.y);
          const prevPt = dragState.waypoints[dragState.handleIdx];
          if (!prevPt || prevPt.x !== sx || prevPt.y !== sy) {
            const next = [...dragState.waypoints];
            next[dragState.handleIdx] = { x: sx, y: sy };
            dragState.waypoints = next;
            cur.onUpdateWire(dragState.wireId, { waypoints: next });
            setDraggingLabel(`Bend (${sx}, ${sy})`);
          }
        }
        return;
      }

      if (dragState.kind === 'comp') {
        const activeCompDrag = { compId: dragState.compId, isWorkspace: dragState.isWorkspace };
        const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (dist > 14) {
          dragState.moved = true;
          const { boardHole, boardSvgPt } = sampleBoardPlane(e.clientX, e.clientY);
          updateHoverFeedback(boardHole, activeCompDrag);
          if (activeCompDrag.isWorkspace && boardSvgPt) {
            setDraggingLabel('Drop module on bench');
          } else if (boardHole) {
            const comp = componentsRef.current.find((c) => c.id === activeCompDrag.compId);
            const anchor = comp
              ? normalizeAnchorForPlacement(comp.type, boardHole, comp.props, cur.protoConfig, cur.boardStyle)
              : boardHole;
            const shortAnchor = anchor.replace(/^\d+:/, '').replace(/^B\d+:/, '');
            setDraggingLabel(`→ ${shortAnchor}${lastPlaceKeyRef.current.endsWith('|1') ? ' · Occupied!' : ''}`);
            if (isTouchOrPenPointer(e.pointerType)) {
              circuitHaptics.vibrateHoleSnap(boardHole);
            }
          }
        }
        return;
      }

      if (radialTimerRef.current && Math.hypot(e.clientX - downX, e.clientY - downY) > 10) {
        window.clearTimeout(radialTimerRef.current);
        radialTimerRef.current = null;
      }

      // Throttled Hover Raycast (<= 28 fps) for Tinkercad hole & strip illumination + 3D collab cursor
      const now = performance.now();
      if (now - lastHoverTime < 34) return;
      lastHoverTime = now;

      const { boardHole } = sampleBoardPlane(e.clientX, e.clientY);
      setHoveredHole((prev) => (prev === boardHole ? prev : boardHole));
      updateHoverFeedback(boardHole);
      if (cur.onCursorMove3D && solderHoverWorldRef.current) {
        cur.onCursorMove3D(
          boardHole,
          Number(solderHoverWorldRef.current.x.toFixed(2)),
          Number(solderHoverWorldRef.current.y.toFixed(2)),
          Number(solderHoverWorldRef.current.z.toFixed(2))
        );
      } else if (cur.onCursorMove3D && boardHole) {
        const pt = getHoleCoords(boardHole, componentsRef.current, {
          mergedBoards: cur.mergedBoards,
          protoConfig: cur.protoConfig,
          boardStyle: cur.boardStyle,
        });
        if (pt) {
          const wp = svgToWorld(pt.x, pt.y, cur.totalSvgWidth, cur.totalSvgHeight);
          cur.onCursorMove3D(boardHole, Number(wp.x.toFixed(2)), BOARD_TOP_Y, Number(wp.z.toFixed(2)));
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const cur = propsRef.current;
      if (radialTimerRef.current) {
        window.clearTimeout(radialTimerRef.current);
        radialTimerRef.current = null;
      }

      if (dragState.kind === 'button') {
        const { compId, downAt } = dragState;
        controls.enabled = true;
        dragState = { kind: 'none' };
        releasePressedButton(compId, downAt);
        return;
      }

      if (dragState.kind === 'pot') {
        const compId = dragState.compId;
        const comp = componentsRef.current.find((c) => c.id === compId);
        if (comp) {
          cur.onUpdateCompProps(compId, { wiperPos: comp.props.wiperPos ?? 50 });
        }
        controls.enabled = true;
        dragState = { kind: 'none' };
        setDraggingLabel(null);
        return;
      }

      if (dragState.kind === 'wireHandle') {
        controls.enabled = true;
        dragState = { kind: 'none' };
        setDraggingLabel(null);
        return;
      }

      if (dragState.kind === 'comp') {
        const wasMoved = dragState.moved;
        const compId = dragState.compId;
        const isWs = dragState.isWorkspace;
        const ox = dragState.offsetX;
        const oy = dragState.offsetY;
        controls.enabled = true;
        dragState = { kind: 'none' };
        setDraggingLabel(null);
        placePinRingInst.count = 0;
        ghostRoot.visible = false;
        if (lastPlaceKeyRef.current !== '') {
          lastPlaceKeyRef.current = '';
          setHoverPlaceInfo(null);
        }

        if (wasMoved) {
          const { boardHole, boardSvgPt } = sampleBoardPlane(e.clientX, e.clientY);
          if (isWs && boardSvgPt) {
            cur.onMoveComponent(compId, makeWorkspaceAnchor(boardSvgPt.x - ox, boardSvgPt.y - oy, cur.snapPrecision));
          } else if (boardHole) {
            const comp = componentsRef.current.find((c) => c.id === compId);
            if (comp) {
              const anchor = normalizeAnchorForPlacement(comp.type, boardHole, comp.props, cur.protoConfig, cur.boardStyle);
              cur.onMoveComponent(compId, anchor);
            }
          }
          return;
        }
      }

      controls.enabled = true;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 14 || performance.now() - downTime > 750) return;

      const { boardHole, boardSvgPt } = sampleBoardPlane(e.clientX, e.clientY);

      if (cur.toolMode === 'place' && cur.pendingPlaceType && boardSvgPt) {
        const cat = COMPONENT_CATALOG[cur.pendingPlaceType];
        const rotProps = placeRotationRef.current ? { rotationDeg: placeRotationRef.current } : undefined;
        if (cat.placement === 'workspace') {
          const anchor = makeWorkspaceAnchor(
            boardSvgPt.x - (cat.widthPx ?? 140) / 2,
            boardSvgPt.y - (cat.heightPx ?? 90) / 2,
            cur.snapPrecision
          );
          cur.onPlaceComponent(cur.pendingPlaceType, anchor, rotProps);
        } else if (boardHole) {
          const anchor = normalizeAnchorForPlacement(cur.pendingPlaceType, boardHole, rotProps, cur.protoConfig, cur.boardStyle);
          cur.onPlaceComponent(cur.pendingPlaceType, anchor, rotProps);
        }
        ghostRoot.visible = false;
        return;
      }

      if (cur.toolMode === 'track_cut' && boardSvgPt) {
        const cfg = resolveBoardConfig(cur.protoConfig, cur.boardStyle);
        if (cfg.isStripboard) {
          const gap = cur.mergedBoards ? 0 : 36;
          for (let b = 0; b < cur.boardCount; b++) {
            const bxOffset = b * (cfg.boardWidth + gap);
            const lx = boardSvgPt.x - bxOffset;
            if (lx >= 30 && lx <= cfg.boardWidth - 30) {
              const row = Math.round((boardSvgPt.y - 42) / 22) + 1;
              const colIdx = Math.max(0, Math.min(cfg.cols - 2, Math.floor((lx - 46) / 22)));
              if (row >= 1 && row <= cfg.rows) {
                cur.onToggleTrackCut?.(b, colIdx, row);
              }
              break;
            }
          }
        }
        return;
      }

      if (cur.toolMode === 'probe') {
        if (boardHole) cur.onProbeHole(boardHole);
        return;
      }

      if (cur.toolMode === 'solder') {
        updateNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const rootObj = ctxObj.circuitRoot;
        const sHits = rootObj ? raycaster.intersectObjects(rootObj.children, true) : [];
        const solderHit = sHits.find(
          (h) => h.object.userData?.solderJointId || h.object.userData?.solderBridgeId
        );

        if (cur.solderSubMode === 'desolder') {
          if (solderHit?.object.userData?.solderJointId) {
            cur.onDesolderJoint?.(solderHit.object.userData.solderJointId as string);
            if (solderHoverWorldRef.current) triggerSolderMeltBurst(ctxObj.solderRig, solderHoverWorldRef.current);
            playSolderSizzle(270);
          } else if (solderHit?.object.userData?.solderBridgeId) {
            cur.onDesolderBridge?.(solderHit.object.userData.solderBridgeId as string);
            if (solderHoverWorldRef.current) triggerSolderMeltBurst(ctxObj.solderRig, solderHoverWorldRef.current);
            playSolderSizzle(270);
          } else if (boardHole) {
            const matchJoint = solderJointsRef.current.find((j) => j.holeId === boardHole);
            const matchBridge = solderBridgesRef.current.find(
              (b) => b.fromHole === boardHole || b.toHole === boardHole
            );
            if (matchJoint) cur.onDesolderJoint?.(matchJoint.id);
            if (matchBridge) cur.onDesolderBridge?.(matchBridge.id);
            if ((matchJoint || matchBridge) && solderHoverWorldRef.current) {
              triggerSolderMeltBurst(ctxObj.solderRig, solderHoverWorldRef.current);
              playSolderSizzle(270);
            }
          }
          return;
        }

        if (cur.solderSubMode === 'bridge') {
          if (boardHole) {
            const bStart = solderStartRef.current;
            if (!bStart) {
              setSolderStartHole(boardHole);
              if (solderHoverWorldRef.current) triggerSolderMeltBurst(ctxObj.solderRig, solderHoverWorldRef.current);
            } else if (boardHole !== bStart) {
              cur.onSolderBridge?.(bStart, boardHole, cur.solderTempC);
              setSolderStartHole(null);
              if (solderHoverWorldRef.current) triggerSolderMeltBurst(ctxObj.solderRig, solderHoverWorldRef.current);
              playSolderSizzle(cur.solderTempC);
            } else {
              setSolderStartHole(null);
            }
          }
          return;
        }

        // Pin Solder or Hot-Air Reflow
        if (boardHole) {
          const effTemp = cur.solderSubMode === 'hot_air' ? Math.max(330, cur.solderTempC) : cur.solderTempC;
          if (cur.solderSubMode === 'hot_air') {
            const compHit = sHits.find((h) => h.object.userData?.compId);
            if (compHit?.object.userData?.compId) {
              const comp = componentsRef.current.find((c) => c.id === compHit.object.userData.compId);
              if (comp) {
                comp.pinHoles.forEach((ph) => cur.onSolderHole?.(ph, effTemp));
              }
            } else {
              cur.onSolderHole?.(boardHole, effTemp);
            }
          } else {
            cur.onSolderHole?.(boardHole, effTemp);
          }
          if (solderHoverWorldRef.current) triggerSolderMeltBurst(ctxObj.solderRig, solderHoverWorldRef.current);
          playSolderSizzle(effTemp);
        }
        return;
      }

      if (cur.toolMode === 'wire' || cur.toolMode === 'bus') {
        if (boardHole) {
          const start = wireStartRef.current;
          if (!start) {
            setWireStartHole(boardHole);
            circuitHaptics.vibrateWireStart();
          } else if (boardHole !== start) {
            if (cur.toolMode === 'bus') {
              cur.onAddBus(start, boardHole, cur.activeWireColor, cur.busWidth);
            } else {
              cur.onAddWire(start, boardHole, cur.activeWireColor);
            }
            setWireStartHole(null);
          } else {
            setWireStartHole(null);
          }
        }
        return;
      }

      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const rootObj = ctxObj.circuitRoot;
      const hits = rootObj ? raycaster.intersectObjects(rootObj.children, true) : [];
      const firstHit = hits.find(
        (h) =>
          h.object.userData?.compId ||
          h.object.userData?.wireId ||
          h.object.userData?.solderJointId ||
          h.object.userData?.solderBridgeId
      );

      if (cur.toolMode === 'label') {
        if (boardHole) {
          const existing = netLabelsRef.current.find((nl) => nl.holeId === boardHole);
          const targetName = (cur.activeNetLabelName ?? '').trim();
          if (existing && existing.name.toUpperCase() === targetName.toUpperCase()) {
            cur.onRemoveNetLabel?.(boardHole);
          } else if (targetName) {
            cur.onSetNetLabel?.(boardHole, targetName);
          }
        }
        return;
      }

      if (cur.toolMode === 'net') {
        if (boardHole) {
          cur.onHighlightNet(snapshotRef.current.holes[boardHole]?.netId ?? null);
        } else if (firstHit?.object.userData?.wireId) {
          const wid = firstHit.object.userData.wireId as string;
          const w = wiresRef.current.find((item) => item.id === wid);
          if (w) {
            cur.onHighlightNet(snapshotRef.current.holes[w.fromHole]?.netId ?? null);
          }
        } else {
          cur.onHighlightNet(null);
        }
        return;
      }

      if (cur.toolMode === 'delete') {
        if (firstHit?.object.userData?.solderJointId) {
          cur.onDesolderJoint?.(firstHit.object.userData.solderJointId as string);
        } else if (firstHit?.object.userData?.solderBridgeId) {
          cur.onDesolderBridge?.(firstHit.object.userData.solderBridgeId as string);
        } else if (firstHit?.object.userData?.compId) {
          cur.onDeleteComponent(firstHit.object.userData.compId as string);
        } else if (firstHit?.object.userData?.wireId) {
          cur.onDeleteWire(firstHit.object.userData.wireId as string);
        }
        return;
      }

      if (firstHit) {
        const { compId, wireId, dipIdx, key } = firstHit.object.userData as {
          compId?: string;
          wireId?: string;
          dipIdx?: number;
          key?: string;
        };
        if (wireId && !wireId.startsWith('bat')) {
          cur.onSelect(wireId);
          return;
        }
        if (compId) {
          cur.onSelect(compId);
          const comp = componentsRef.current.find((c) => c.id === compId);
          if (!comp) return;
          if (dipIdx !== undefined) {
            cur.onToggleComponentInteraction(compId, undefined, { dipIdx });
          } else if (key !== undefined) {
            cur.onToggleComponentInteraction(compId, true, {
              key: comp.props.activeKey === key ? null : key,
            });
          } else if (comp.type === 'PUSH_BUTTON') {
            cur.onToggleComponentInteraction(compId, true);
            window.setTimeout(() => {
              cur.onToggleComponentInteraction(compId, false);
            }, 220);
          } else if (
            comp.type === 'SLIDE_SWITCH' ||
            comp.type === 'TOGGLE_SWITCH' ||
            comp.type === 'ROCKER_SWITCH' ||
            comp.type === 'ROTARY_SWITCH' ||
            comp.type === 'BATTERY_9V' ||
            comp.type === 'DC_POWER_SUPPLY' ||
            comp.type === 'SENSOR_PIR' ||
            comp.type === 'SENSOR_IR'
          ) {
            cur.onToggleComponentInteraction(compId);
          }
          return;
        }
      }

      cur.onSelect(null);
    };

    // Double click along a wire adds (or removes) a Tinkercad bend control point
    const onDblClick = (e: MouseEvent) => {
      const cur = propsRef.current;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const rootObj = ctxObj.circuitRoot;
      if (!rootObj) return;
      const hits = raycaster.intersectObjects(rootObj.children, true);

      const handleHit = hits.find((h) => h.object.userData?.wireHandleIdx !== undefined);
      if (handleHit) {
        const wireId = handleHit.object.userData.wireId as string;
        const idx = handleHit.object.userData.wireHandleIdx as number;
        const w = wiresRef.current.find((item) => item.id === wireId);
        if (w && w.waypoints) {
          const next = w.waypoints.filter((_, i) => i !== idx);
          cur.onUpdateWire(wireId, { waypoints: next });
        }
        return;
      }

      const wireHit = hits.find((h) => h.object.userData?.wireId && !String(h.object.userData.wireId).startsWith('bat'));
      if (wireHit) {
        const wireId = wireHit.object.userData.wireId as string;
        const w = wiresRef.current.find((item) => item.id === wireId);
        if (w) {
          boardInnerGroup.updateMatrixWorld(true);
          const localPt = boardInnerGroup.worldToLocal(_tmpVec.copy(wireHit.point));
          const pt = worldToSvg(localPt.x, localPt.z, cur.totalSvgWidth, cur.totalSvgHeight);
          const snapped = { x: snapWireBendCoord(pt.x), y: snapWireBendCoord(pt.y) };
          const existingWps = w.waypoints ?? [];
          const holeOpts = {
            mergedBoards: cur.mergedBoards,
            protoConfig: cur.protoConfig,
            boardStyle: cur.boardStyle,
          };
          const cStart = getHoleCoords(w.fromHole, componentsRef.current, holeOpts);
          const cEnd = getHoleCoords(w.toHole, componentsRef.current, holeOpts);
          let insertIdx = existingWps.length;
          if (cStart && cEnd && existingWps.length > 0) {
            const chain = [cStart, ...existingWps, cEnd];
            let bestDist = Infinity;
            for (let i = 0; i < chain.length - 1; i++) {
              const d = distSqPointToSeg(snapped.x, snapped.y, chain[i].x, chain[i].y, chain[i + 1].x, chain[i + 1].y);
              if (d < bestDist) {
                bestDist = d;
                insertIdx = i;
              }
            }
          }
          const next = [...existingWps.slice(0, insertIdx), snapped, ...existingWps.slice(insertIdx)];
          cur.onUpdateWire(wireId, { waypoints: next });
          cur.onSelect(wireId);
        }
      }
    };

    const onPointerCancel = () => {
      if (dragState.kind === 'button') {
        releasePressedButton(dragState.compId, dragState.downAt);
      }
      controls.enabled = true;
      dragState = { kind: 'none' };
      setDraggingLabel(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('dblclick', onDblClick);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) composer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);
    window.addEventListener('resize', handleResize);

    // Frame loop
    let rafId = 0;
    let lastTime = performance.now();
    let destroyed = false;

    const tick = (now: number) => {
      if (destroyed) return;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (ctxObj.camArc) {
        const arc = ctxObj.camArc;
        arc.progress = Math.min(1, arc.progress + dtSec / arc.durationSec);
        const raw = arc.progress;
        // Smooth cubic ease in-out for fluid 180-deg surface flip
        const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        const phi = THREE.MathUtils.clamp(
          THREE.MathUtils.lerp(arc.fromPhi, arc.toPhi, ease),
          0.035,
          Math.PI * 0.965
        );
        const theta = arc.fromTheta + arc.dTheta * ease + Math.sin(Math.PI * raw) * arc.swingTheta;
        const rMidBoost = Math.sin(Math.PI * raw) * Math.max(2.6, Math.max(arc.fromR, arc.toR) * 0.18);
        const r = THREE.MathUtils.lerp(arc.fromR, arc.toR, ease) + rMidBoost;

        controls.enableDamping = false;
        controls.target.lerpVectors(arc.fromTarget, arc.toTarget, ease);
        const sph = new THREE.Spherical(r, phi, theta);
        const offsetVec = new THREE.Vector3().setFromSpherical(sph);
        camera.position.copy(controls.target).add(offsetVec);
        if (arc.progress >= 1) {
          ctxObj.camArc = null;
          controls.enableDamping = !isSoftwareGl;
        }
      } else if (ctxObj.isAnimatingCam && ctxObj.camGoalPos && ctxObj.camGoalTarget) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, ctxObj.camGoalPos.x, 8, dtSec);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, ctxObj.camGoalPos.y, 8, dtSec);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, ctxObj.camGoalPos.z, 8, dtSec);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, ctxObj.camGoalTarget.x, 8, dtSec);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, ctxObj.camGoalTarget.y, 8, dtSec);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, ctxObj.camGoalTarget.z, 8, dtSec);
        if (camera.position.distanceTo(ctxObj.camGoalPos) < 0.04) {
          ctxObj.isAnimatingCam = false;
        }
      }

      // Live Robotic Arm Wrist-Flip & Clearance Kinematics (rotates board around X in arm's gripper!)
      const sf = ctxObj.stageFlip;
      const curFrameProps = propsRef.current;
      const bhHalfW = (curFrameProps.totalSvgWidth * WORLD_SCALE) / 2;
      const bhHalfD = (curFrameProps.totalSvgHeight * WORLD_SCALE) / 2;
      if (sf.progress < 1) {
        sf.progress = Math.min(1, sf.progress + dtSec / sf.durationSec);
        const raw = sf.progress;
        const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        sf.curFlipRad = THREE.MathUtils.lerp(sf.startFlipRad, sf.targetFlipRad, ease);
      } else {
        sf.curFlipRad = sf.targetFlipRad;
      }
      sf.curLiftY = THREE.MathUtils.damp(sf.curLiftY, sf.targetLiftY, 9, dtSec);

      const flipLiftBoost =
        curFrameProps.boardHolder
          ? Math.abs(Math.sin(sf.curFlipRad)) * Math.max(2.6, bhHalfD - 1.15)
          : 0;
      const liveStageY = BOARD_CENTER_Y + sf.curLiftY + flipLiftBoost;
      boardStageGroup.position.set(0, liveStageY, 0);
      boardStageGroup.rotation.x = sf.curFlipRad;
      boardStageGroup.updateMatrixWorld(true);

      // Drive MCAD 4-DOF Robotic Arm links & rotary wrist spindle in sync with boardStageGroup
      const rigArm = holderRigRef.current;
      if (rigArm && curFrameProps.boardHolder) {
        const sX = -(bhHalfW + 5.15);
        const sY = 2.05;
        const eX = -(bhHalfW + 3.25);
        const eY = Math.max(4.75, liveStageY + 2.45);
        const wX = -(bhHalfW + 0.78);
        const wY = liveStageY;

        const d1x = eX - sX;
        const d1y = eY - sY;
        const len1 = Math.hypot(d1x, d1y);
        rigArm.lowerLink.position.set((sX + eX) * 0.5, (sY + eY) * 0.5, 0);
        rigArm.lowerLink.scale.set(1, len1, 1);
        rigArm.lowerLink.rotation.z = Math.atan2(d1y, d1x) - Math.PI / 2;

        rigArm.elbowPivot.position.set(eX, eY, 0);

        const d2x = wX - eX;
        const d2y = wY - eY;
        const len2 = Math.hypot(d2x, d2y);
        rigArm.upperLink.position.set((eX + wX) * 0.5, (eY + wY) * 0.5, 0);
        rigArm.upperLink.scale.set(len2, 1, 1);
        rigArm.upperLink.rotation.z = Math.atan2(d2y, d2x);

        rigArm.wristHousing.position.set(wX, wY, 0);
        rigArm.wristSpindle.position.set(wX, wY, 0);
        rigArm.wristSpindle.rotation.x = sf.curFlipRad;
      }

      // Keep workbench visible and camera strictly above the model plane
      workbench.visible = true;

      if (ctxObj.handles) {
        updateDynamic3DHandles(
          ctxObj.handles,
          componentsRef.current,
          snapshotRef.current,
          dtSec
        );
      }
      updateBatteryIndicators3D(
        batteryIndicatorsRef.current,
        componentsRef.current,
        snapshotRef.current,
        now
      );
      updateProteusParts3D(
        proteusPartsRef.current,
        componentsRef.current,
        snapshotRef.current,
        now
      );
      updateFreqCounters3D(
        freqCountersRef.current,
        componentsRef.current,
        snapshotRef.current,
        now
      );

      const curFrame = propsRef.current;
      updateSolderingIronRig(ctxObj.solderRig, {
        visible: curFrame.toolMode === 'solder' && Boolean(solderHoverWorldRef.current),
        targetWorld: solderHoverWorldRef.current,
        tempC: curFrame.solderTempC,
        isDesolder: curFrame.solderSubMode === 'desolder',
        solderMode: curFrame.solderSubMode,
        dtSec,
      });

      if (tutPrimaryInst.count > 0) {
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.0055);
        tutPrimaryMat.opacity = 0.65 + 0.35 * pulse;
        tutBeaconMat.opacity = 0.42 + 0.45 * pulse;
      }

      // Gentle magnetic pulse on active wire start & target rings
      if (wireStartRing.visible) {
        const s = 1.0 + 0.14 * Math.sin(now * 0.007);
        wireStartRing.scale.set(s, 1, s);
      }
      if (wireEndRing.visible) {
        const e = 1.0 + 0.16 * Math.sin(now * 0.009 + 1.2);
        wireEndRing.scale.set(e, 1, e);
      }

      controls.update();
      const minCamY = Math.max(BOARD_TOP_Y + 0.08, 0.28);
      if (camera.position.y < minCamY) {
        camera.position.y = minCamY;
      }
      if (composer) composer.render();
      else renderer.render(scene, camera);

      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          if (sync) {
            gl.flush();
            const poll = () => {
              if (destroyed) return;
              const status = gl.clientWaitSync(sync, 0, 0);
              if (status === gl.ALREADY_SIGNALED || status === gl.CONDITION_SATISFIED) {
                gl.deleteSync(sync);
                rafId = requestAnimationFrame(tick);
              } else {
                setTimeout(poll, 4);
              }
            };
            rafId = requestAnimationFrame(poll);
            return;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    const exportHighResPng = async (targetLongEdgePx = 2880): Promise<PngExportResult> => {
      const origW = Math.max(1, container.clientWidth);
      const origH = Math.max(1, container.clientHeight);
      const origPixelRatio = renderer.getPixelRatio();
      const aspect = origW / origH;

      const longEdge = Math.max(1600, Math.min(isSoftwareGl ? 2400 : 4096, targetLongEdgePx));
      const outW = aspect >= 1 ? longEdge : Math.round(longEdge * aspect);
      const outH = aspect >= 1 ? Math.round(longEdge / aspect) : longEdge;

      // Save and temporarily hide transient UI helpers so exported screenshots are spotless
      const prevHoverVis = hoverPrimary.visible;
      const prevStripVis = hoverStripInst.visible;
      const prevPlacePinVis = placePinRingInst.visible;
      const prevWireStartVis = wireStartRing.visible;
      const prevWireEndVis = wireEndRing.visible;
      const prevGhostVis = ghostRoot.visible;
      const prevTutPriVis = tutPrimaryInst.visible;
      const prevTutBeaVis = tutBeaconInst.visible;
      const prevTutSecVis = tutSecondaryInst.visible;
      const prevTutWireVis = tutWireGroup.visible;
      const prevSolderVis = ctxObj.solderRig.root.visible;
      const prevSmokeVis = ctxObj.solderRig.smokeGroup.visible;

      hoverPrimary.visible = false;
      hoverStripInst.visible = false;
      placePinRingInst.visible = false;
      wireStartRing.visible = false;
      wireEndRing.visible = false;
      ghostRoot.visible = false;
      tutPrimaryInst.visible = false;
      tutBeaconInst.visible = false;
      tutSecondaryInst.visible = false;
      tutWireGroup.visible = false;
      ctxObj.solderRig.root.visible = false;
      ctxObj.solderRig.smokeGroup.visible = false;

      try {
        renderer.setPixelRatio(1);
        renderer.setSize(outW, outH, false);
        camera.aspect = outW / outH;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);

        const blob = await new Promise<Blob>((resolve, reject) => {
          renderer.domElement.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to capture 3D PNG'))),
            'image/png'
          );
        });
        return { blob, width: outW, height: outH };
      } finally {
        hoverPrimary.visible = prevHoverVis;
        hoverStripInst.visible = prevStripVis;
        placePinRingInst.visible = prevPlacePinVis;
        wireStartRing.visible = prevWireStartVis;
        wireEndRing.visible = prevWireEndVis;
        ghostRoot.visible = prevGhostVis;
        tutPrimaryInst.visible = prevTutPriVis;
        tutBeaconInst.visible = prevTutBeaVis;
        tutSecondaryInst.visible = prevTutSecVis;
        tutWireGroup.visible = prevTutWireVis;
        ctxObj.solderRig.root.visible = prevSolderVis;
        ctxObj.solderRig.smokeGroup.visible = prevSmokeVis;

        renderer.setPixelRatio(origPixelRatio);
        renderer.setSize(origW, origH, false);
        camera.aspect = origW / origH;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
      }
    };
    onRegisterPngExporter?.(exportHighResPng);
    onRegisterSceneExporter?.(() => ctxObj.circuitRoot);

    return () => {
      onRegisterPngExporter?.(null);
      onRegisterSceneExporter?.(null);
      destroyed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', handleControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      if (composer) composer.dispose();

      batteryIndicatorsRef.current?.dispose();
      batteryIndicatorsRef.current = null;
      proteusPartsRef.current?.dispose();
      proteusPartsRef.current = null;
      freqCountersRef.current?.dispose();
      freqCountersRef.current = null;
      if (ctxObj.handles) {
        ctxObj.handles.disposables.forEach((d) => d.dispose());
      }
      ctxObj.solderRig.disposables.forEach((d) => d.dispose());
      if (ctxObj.circuitRoot) {
        scene.remove(ctxObj.circuitRoot);
      }
      scene.remove(ctxObj.solderRig.root, ctxObj.solderRig.smokeGroup);
      hoverRingGeo.dispose();
      hoverPrimaryMat.dispose();
      stripRingGeo.dispose();
      stripRingMat.dispose();
      tutPrimaryGeo.dispose();
      tutPrimaryMat.dispose();
      tutBeaconGeo.dispose();
      tutBeaconMat.dispose();
      tutSecondaryGeo.dispose();
      tutSecondaryMat.dispose();
      tutWireGroup.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
      scene.remove(tutPrimaryInst, tutBeaconInst, tutSecondaryInst, tutWireGroup);
      previewWireMesh.geometry.dispose();
      previewWireMat.dispose();
      wireEndRingGeo.dispose();
      wireEndRingMat.dispose();
      clearGhost();
      matGeo.dispose();
      matMat.dispose();
      envTarget.dispose();
      disposeTextureCache(texCache);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      threeCtxRef.current = null;
    };
  }, [isSoftwareGl]);

  const structuralComponentsKey = useMemo(
    () =>
      JSON.stringify(
        components.map((c) => [
          c.id,
          c.type,
          c.anchorHole,
          c.pinHoles,
          c.props.rotationDeg,
          c.props.orientation,
          c.props.span,
          c.props.slideVariant,
          c.props.resistance,
          c.props.powerRatingW,
          c.props.ledColor,
          c.props.ledCustomHex,
          c.props.wavelengthNm,
          c.props.forwardVoltageV,
          c.props.commonType,
          c.props.label,
          c.props.potStyle,
          c.props.capacitanceF,
          c.props.inductanceH,
          c.props.diodeModel,
          c.props.zenerVoltage,
          c.props.switchClosed,
          c.props.rotaryPos,
          c.props.dipStates,
          c.props.activeKey,
          c.props.batteryOn,
          c.props.contactMode,
          c.props.customIcSpec,
          c.props.fuseRatingMa,
          c.props.fuseBlown,
          c.props.bargraphColorMode,
          c.props.crystalFreqMhz,
          c.type === 'TOGGLE_SWITCH' ? c.props.switchPos : undefined,
        ])
      ),
    [components]
  );

  // Sync studioTheme, customColors, ambientIntensity & shadowQuality dynamically without recreating WebGLRenderer
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;
    const bgVal = customColors?.viewportBgHex ?? '#090B0F';
    ctx.scene.background = new THREE.Color(bgVal);
    ctx.scene.fog = new THREE.Fog(bgVal, 48, 130);
    const esdTex = getEsdMatTexture(ctx.texCache, studioTheme, customColors?.viewportBgHex);
    esdTex.repeat.set(14, 14);
    ctx.matMat.map = esdTex;
    ctx.matMat.needsUpdate = true;

    ctx.hemiLight.intensity = 0.68 * ambientIntensity;
    ctx.bottomFillLight.intensity = 0.72 * ambientIntensity;
    ctx.scene.environmentIntensity = 0.42 * ambientIntensity;

    const enableShadow = !isSoftwareGl && shadowQuality !== 'off';
    ctx.renderer.shadowMap.enabled = enableShadow;
    ctx.keyLight.castShadow = enableShadow;
    const mapPx = shadowQuality === 'high' ? 2048 : shadowQuality === 'medium' ? 1024 : 512;
    if (ctx.keyLight.shadow.mapSize.width !== mapPx) {
      ctx.keyLight.shadow.mapSize.set(mapPx, mapPx);
      if (ctx.keyLight.shadow.map) {
        ctx.keyLight.shadow.map.dispose();
        ctx.keyLight.shadow.map = null;
      }
    }
  }, [studioTheme, customColors?.viewportBgHex, ambientIntensity, shadowQuality, isSoftwareGl]);

  // Expose live camera snapshot getter for saving custom camera presets
  useEffect(() => {
    if (!cameraGetterRef) return;
    cameraGetterRef.current = () => {
      const ctx = threeCtxRef.current;
      if (!ctx) return null;
      const p = ctx.camera.position;
      const t = ctx.controls.target;
      return {
        position: [Number(p.x.toFixed(2)), Number(p.y.toFixed(2)), Number(p.z.toFixed(2))],
        target: [Number(t.x.toFixed(2)), Number(t.y.toFixed(2)), Number(t.z.toFixed(2))],
      };
    };
    return () => {
      if (cameraGetterRef) cameraGetterRef.current = null;
    };
  }, [cameraGetterRef]);

  // Smoothly animate (with 3D spherical rotation when flipping top<->bottom) to externally requested camera presets
  useEffect(() => {
    if (!externalCameraPreset) return;
    const cur = propsRef.current;
    const sizeScale = Math.max(
      1.0,
      (cur.totalSvgWidth * WORLD_SCALE) / 14,
      (cur.totalSvgHeight * WORLD_SCALE) / 15.5
    );
    const goalTarget = new THREE.Vector3(...externalCameraPreset.target);
    const rawOffset = new THREE.Vector3(...externalCameraPreset.position).sub(goalTarget);
    if (sizeScale > 1.02) {
      rawOffset.multiplyScalar(sizeScale);
    }
    const goalPos = goalTarget.clone().add(rawOffset);
    const minY = Math.max(BOARD_TOP_Y + 0.8, goalTarget.y + 0.5);
    if (goalPos.y < minY) {
      goalPos.y = Math.max(minY, Math.abs(rawOffset.y));
    }
    startCameraTransition(goalPos, goalTarget);
  }, [externalCameraPreset, startCameraTransition]);

  // === Optional MCAD-Style 4-DOF Robotic Arm Holder with Rotating Flip Wrist ===
  const holderGroupRef = useRef<THREE.Group | null>(null);
  const holderDisposablesRef = useRef<Array<{ dispose: () => void }>>([]);
  const holderRigRef = useRef<{
    lowerLink: THREE.Mesh;
    elbowPivot: THREE.Group;
    upperLink: THREE.Mesh;
    wristHousing: THREE.Group;
    wristSpindle: THREE.Group;
  } | null>(null);

  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    const sf = ctx.stageFlip;
    const nextFlipTarget = boardHolder && isBoardFlipped ? Math.PI : 0;
    const nextLiftTarget = boardHolder ? HOLDER_REST_LIFT_Y : 0;
    if (Math.abs(sf.targetFlipRad - nextFlipTarget) > 0.01) {
      sf.startFlipRad = sf.curFlipRad;
      sf.targetFlipRad = nextFlipTarget;
      sf.progress = 0;
    }
    sf.targetLiftY = nextLiftTarget;

    // Keep camera comfortably above workbench whenever Robotic Arm Holder is mounted or flips the board
    if (boardHolder && ctx.camera.position.y < 3.4) {
      const cntScale = effectiveBoardCount <= 1 ? 1.0 : 1.3;
      const szScale = Math.max(1.0, (totalSvgWidth * WORLD_SCALE) / 14, (totalSvgHeight * WORLD_SCALE) / 15.5);
      const sc = Math.max(cntScale, szScale);
      const goalTarget = new THREE.Vector3(0, BOARD_CENTER_Y + HOLDER_REST_LIFT_Y, 0);
      const goalPos = new THREE.Vector3(3.2 * sc, 20.5 * sc, 6.2 * sc);
      startCameraTransition(goalPos, goalTarget);
    } else if (boardHolder && Math.abs(ctx.controls.target.y - (BOARD_CENTER_Y + HOLDER_REST_LIFT_Y)) > 0.4) {
      ctx.camGoalTarget = new THREE.Vector3(0, BOARD_CENTER_Y + HOLDER_REST_LIFT_Y, 0);
      ctx.camGoalPos = ctx.camera.position.clone();
      ctx.isAnimatingCam = true;
    }
  }, [boardHolder, isBoardFlipped, effectiveBoardCount, totalSvgWidth, totalSvgHeight, startCameraTransition]);

  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    if (holderGroupRef.current) {
      ctx.scene.remove(holderGroupRef.current);
      holderGroupRef.current = null;
    }
    holderRigRef.current = null;
    holderDisposablesRef.current.forEach((d) => d.dispose());
    holderDisposablesRef.current = [];

    if (!boardHolder) return;

    const grp = new THREE.Group();
    const disposables: Array<{ dispose: () => void }> = [];

    const boardHalfW = (totalSvgWidth * WORLD_SCALE) / 2;
    const baseCenterX = -(boardHalfW + 5.15);

    // Match MCAD robot_arm_4dof industrial PETG Emerald + Anodized Dark Aluminum + Brass hardware
    const armEmeraldMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.28,
      metalness: 0.14,
    });
    const darkServoMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.48,
      metalness: 0.42,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.24,
      metalness: 0.88,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.26,
      metalness: 0.86,
    });
    const rubberMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      roughness: 0.9,
      metalness: 0.05,
    });
    disposables.push(armEmeraldMat, darkServoMat, steelMat, brassMat, rubberMat);

    // 1. Turntable Base Plate anchored on bench
    const basePlateGeo = new THREE.BoxGeometry(4.4, 0.34, 4.4);
    const basePlate = new THREE.Mesh(basePlateGeo, armEmeraldMat);
    basePlate.position.set(baseCenterX, 0.17, 0);
    basePlate.castShadow = !isSoftwareGl;
    basePlate.receiveShadow = true;
    grp.add(basePlate);
    disposables.push(basePlateGeo);

    // 4 Brass Corner Mounting Bolts on Base Plate
    const boltGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.16, 12);
    disposables.push(boltGeo);
    for (const bx of [-1.75, 1.75]) {
      for (const bz of [-1.75, 1.75]) {
        const bolt = new THREE.Mesh(boltGeo, brassMat);
        bolt.position.set(baseCenterX + bx, 0.38, bz);
        grp.add(bolt);
      }
    }

    // 2. Rotation Bearing Turret Ring
    const turretGeo = new THREE.CylinderGeometry(1.55, 1.82, 0.88, 28);
    const turret = new THREE.Mesh(turretGeo, darkServoMat);
    turret.position.set(baseCenterX, 0.78, 0);
    turret.castShadow = !isSoftwareGl;
    grp.add(turret);
    disposables.push(turretGeo);

    const bearingRingGeo = new THREE.TorusGeometry(1.52, 0.09, 10, 28);
    bearingRingGeo.rotateX(Math.PI / 2);
    const bearingRing = new THREE.Mesh(bearingRingGeo, brassMat);
    bearingRing.position.set(baseCenterX, 1.2, 0);
    grp.add(bearingRing);
    disposables.push(bearingRingGeo);

    // 3. Shoulder Servo Block
    const shoulderGeo = new THREE.BoxGeometry(1.75, 1.5, 1.75);
    const shoulderBlock = new THREE.Mesh(shoulderGeo, armEmeraldMat);
    shoulderBlock.position.set(baseCenterX, 1.95, 0);
    shoulderBlock.castShadow = !isSoftwareGl;
    grp.add(shoulderBlock);
    disposables.push(shoulderGeo);

    const shoulderAxleGeo = new THREE.CylinderGeometry(0.42, 0.42, 2.05, 18);
    shoulderAxleGeo.rotateX(Math.PI / 2);
    const shoulderAxle = new THREE.Mesh(shoulderAxleGeo, brassMat);
    shoulderAxle.position.set(baseCenterX, 2.05, 0);
    grp.add(shoulderAxle);
    disposables.push(shoulderAxleGeo);

    // 4. Primary Arm Link (unit height=1 scaled dynamically in tick)
    const lowerLinkGeo = new THREE.BoxGeometry(0.92, 1, 1.05);
    const lowerLink = new THREE.Mesh(lowerLinkGeo, armEmeraldMat);
    lowerLink.castShadow = !isSoftwareGl;
    grp.add(lowerLink);
    disposables.push(lowerLinkGeo);

    // 5. Elbow Servo Joint
    const elbowPivot = new THREE.Group();
    const elbowDrumGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.45, 20);
    elbowDrumGeo.rotateX(Math.PI / 2);
    const elbowDrum = new THREE.Mesh(elbowDrumGeo, darkServoMat);
    const elbowCapGeo = new THREE.CylinderGeometry(0.32, 0.32, 1.62, 16);
    elbowCapGeo.rotateX(Math.PI / 2);
    const elbowCap = new THREE.Mesh(elbowCapGeo, brassMat);
    elbowPivot.add(elbowDrum, elbowCap);
    grp.add(elbowPivot);
    disposables.push(elbowDrumGeo, elbowCapGeo);

    // 6. Forearm Link (unit width=1 scaled dynamically in tick)
    const upperLinkGeo = new THREE.BoxGeometry(1, 0.78, 0.88);
    const upperLink = new THREE.Mesh(upperLinkGeo, armEmeraldMat);
    upperLink.castShadow = !isSoftwareGl;
    grp.add(upperLink);
    disposables.push(upperLinkGeo);

    // 7. Rotary Wrist Stepper Housing
    const wristHousing = new THREE.Group();
    const wristBodyGeo = new THREE.CylinderGeometry(0.58, 0.64, 0.96, 22);
    wristBodyGeo.rotateZ(Math.PI / 2);
    const wristBody = new THREE.Mesh(wristBodyGeo, darkServoMat);
    wristBody.position.set(-0.36, 0, 0);
    const wristCollarGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.24, 20);
    wristCollarGeo.rotateZ(Math.PI / 2);
    const wristCollar = new THREE.Mesh(wristCollarGeo, brassMat);
    wristCollar.position.set(0.16, 0, 0);
    wristHousing.add(wristBody, wristCollar);
    grp.add(wristHousing);
    disposables.push(wristBodyGeo, wristCollarGeo);

    // 8. Rotating Wrist Spindle + Dual C-Jaw Gripper (spins 180 deg around X with PCB!)
    const wristSpindle = new THREE.Group();
    const shaftGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.78, 16);
    shaftGeo.rotateZ(Math.PI / 2);
    const shaft = new THREE.Mesh(shaftGeo, steelMat);
    shaft.position.set(0.32, 0, 0);
    wristSpindle.add(shaft);

    const jawSpineGeo = new THREE.BoxGeometry(0.32, 0.56, 3.6);
    const jawSpine = new THREE.Mesh(jawSpineGeo, darkServoMat);
    jawSpine.position.set(0.64, 0, 0);
    wristSpindle.add(jawSpine);

    // Top & Bottom gripping fingers + brass knurled clamp knobs
    const fingerGeo = new THREE.BoxGeometry(0.58, 0.14, 2.9);
    const topFinger = new THREE.Mesh(fingerGeo, rubberMat);
    topFinger.position.set(0.84, 0.22, 0);
    const botFinger = new THREE.Mesh(fingerGeo, rubberMat);
    botFinger.position.set(0.84, -0.22, 0);
    wristSpindle.add(topFinger, botFinger);

    const clampScrewGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.36, 10);
    const clampKnobGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.16, 14);
    for (const tz of [-1.0, 1.0]) {
      const sc = new THREE.Mesh(clampScrewGeo, steelMat);
      sc.position.set(0.78, 0.36, tz);
      const kb = new THREE.Mesh(clampKnobGeo, brassMat);
      kb.position.set(0.78, 0.54, tz);
      wristSpindle.add(sc, kb);
    }
    disposables.push(shaftGeo, jawSpineGeo, fingerGeo, clampScrewGeo, clampKnobGeo);
    grp.add(wristSpindle);

    holderRigRef.current = {
      lowerLink,
      elbowPivot,
      upperLink,
      wristHousing,
      wristSpindle,
    };
    holderGroupRef.current = grp;
    holderDisposablesRef.current = disposables;
    ctx.scene.add(grp);

    return () => {
      if (holderGroupRef.current && threeCtxRef.current) {
        threeCtxRef.current.scene.remove(holderGroupRef.current);
      }
      holderRigRef.current = null;
      holderDisposablesRef.current.forEach((d) => d.dispose());
      holderGroupRef.current = null;
      holderDisposablesRef.current = [];
    };
  }, [boardHolder, totalSvgWidth, totalSvgHeight, isSoftwareGl]);

  // === Protruding Metallic Component Lead Pins on Bottom Copper Face (for authentic 2-sided soldering) ===
  const bottomLeadsInstRef = useRef<THREE.InstancedMesh | null>(null);
  const bottomLeadsGeoRef = useRef<THREE.CylinderGeometry | null>(null);
  const bottomLeadsMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    if (bottomLeadsInstRef.current) {
      ctx.boardInnerGroup.remove(bottomLeadsInstRef.current);
      bottomLeadsInstRef.current = null;
    }
    bottomLeadsGeoRef.current?.dispose();
    bottomLeadsMatRef.current?.dispose();
    bottomLeadsGeoRef.current = null;
    bottomLeadsMatRef.current = null;

    const showLeads = boardStyle === 'solderboard' || isBoardFlipped || workspaceMode === 'solder';
    if (!showLeads || components.length === 0) return;

    const holeOpts = { mergedBoards, protoConfig, boardStyle };
    const positions: Array<{ x: number; z: number }> = [];
    for (const comp of components) {
      for (const hid of comp.pinHoles) {
        if (!hid || hid.startsWith('ws:') || hid.startsWith('mod:')) continue;
        const pt = getHoleCoords(hid, components, holeOpts);
        if (!pt) continue;
        const wp = svgToWorld(pt.x, pt.y, totalSvgWidth, totalSvgHeight);
        positions.push({ x: wp.x, z: wp.z });
      }
    }
    if (positions.length === 0) return;

    const geo = new THREE.CylinderGeometry(0.032, 0.022, 0.18, 10);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.92,
      roughness: 0.22,
    });
    const inst = new THREE.InstancedMesh(geo, mat, positions.length);
    inst.frustumCulled = false;

    for (let i = 0; i < positions.length; i++) {
      _dummy.position.set(positions[i].x, BOARD_BOTTOM_Y - 0.08, positions[i].z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      inst.setMatrixAt(i, _dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;

    bottomLeadsGeoRef.current = geo;
    bottomLeadsMatRef.current = mat;
    bottomLeadsInstRef.current = inst;
    ctx.boardInnerGroup.add(inst);

    return () => {
      if (bottomLeadsInstRef.current && threeCtxRef.current) {
        threeCtxRef.current.boardInnerGroup.remove(bottomLeadsInstRef.current);
      }
      bottomLeadsGeoRef.current?.dispose();
      bottomLeadsMatRef.current?.dispose();
      bottomLeadsInstRef.current = null;
      bottomLeadsGeoRef.current = null;
      bottomLeadsMatRef.current = null;
    };
  }, [components, boardStyle, isBoardFlipped, workspaceMode, mergedBoards, protoConfig, totalSvgWidth, totalSvgHeight]);

  const lastFramingKeyRef = useRef<string>('');

  // === Rebuild 3D geometry only when structural circuit / selection changes ===
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    if (ctx.circuitRoot) {
      ctx.boardInnerGroup.remove(ctx.circuitRoot);
    }
    batteryIndicatorsRef.current?.dispose();
    batteryIndicatorsRef.current = null;
    proteusPartsRef.current?.dispose();
    proteusPartsRef.current = null;
    freqCountersRef.current?.dispose();
    freqCountersRef.current = null;
    if (ctx.handles) {
      ctx.handles.disposables.forEach((d) => d.dispose());
    }

    const shadowHalf = Math.max(18, (Math.max(totalSvgWidth, totalSvgHeight) * WORLD_SCALE) / 2 + 8);
    ctx.keyLight.shadow.camera.left = -shadowHalf;
    ctx.keyLight.shadow.camera.right = shadowHalf;
    ctx.keyLight.shadow.camera.top = shadowHalf;
    ctx.keyLight.shadow.camera.bottom = -shadowHalf;
    ctx.keyLight.shadow.camera.updateProjectionMatrix();

    const curComps = componentsRef.current;
    const built = buildCircuitScene3D({
      dualBoard,
      boardCount: effectiveBoardCount,
      mergedBoards,
      bridgePowerRails,
      boardStyle,
      protoConfig,
      trackCuts,
      autoSolderMode,
      xrayOpacity,
      thermalHeatmap,
      wireVoltageOverlay,
      currentFlowOverlay,
      themeColors: customColors
        ? {
            breadboardBodyHex: customColors.breadboardBodyHex,
            railPlusHex: customColors.railPlusHex,
            railMinusHex: customColors.railMinusHex,
          }
        : undefined,
      diffOverlay,
      collabPeers,
      components: curComps,
      wires,
      solderJoints,
      solderBridges,
      snapshot: snapshotRef.current,
      selectedId,
      probedHole,
      highlightedNetId,
      texCache: ctx.texCache,
      isSoftwareGl,
    });

    ctx.circuitRoot = built.root;
    ctx.handles = built.handles;
    ctx.boardInnerGroup.add(built.root);
    ctx.boardStageGroup.updateMatrixWorld(true);
    batteryIndicatorsRef.current = attachBatteryIndicators3D({
      circuitRoot: built.root,
      components: curComps,
      snapshot: snapshotRef.current,
      mergedBoards,
      protoConfig,
      boardStyle,
      totalSvgWidth,
      totalSvgHeight,
      maxAnisotropy: ctx.renderer.capabilities.getMaxAnisotropy(),
    });
    proteusPartsRef.current = attachProteusParts3D({
      circuitRoot: built.root,
      components: curComps,
      snapshot: snapshotRef.current,
      mergedBoards,
      protoConfig,
      boardStyle,
      totalSvgWidth,
      totalSvgHeight,
      maxAnisotropy: ctx.renderer.capabilities.getMaxAnisotropy(),
    });
    freqCountersRef.current = attachFreqCounters3D({
      circuitRoot: built.root,
      components: curComps,
      snapshot: snapshotRef.current,
      mergedBoards,
      protoConfig,
      boardStyle,
      totalSvgWidth,
      totalSvgHeight,
      maxAnisotropy: ctx.renderer.capabilities.getMaxAnisotropy(),
    });

    const framingKey = `${effectiveBoardCount}:${mergedBoards ? 1 : 0}:${boardCfg.variant}:${boardCfg.cols}x${boardCfg.rows}:${curComps[0]?.id ?? 'empty'}`;
    if (lastFramingKeyRef.current !== framingKey) {
      const isInitialMount = lastFramingKeyRef.current === '';
      lastFramingKeyRef.current = framingKey;
      const framing = computeFitFraming(built.root, ctx.camera);
      if (framing) {
        if (isInitialMount) {
          ctx.camera.position.copy(framing.pos);
          ctx.controls.target.copy(framing.target);
          ctx.controls.update();
          ctx.isAnimatingCam = false;
        } else {
          ctx.camGoalTarget = framing.target;
          ctx.camGoalPos = framing.pos;
          ctx.isAnimatingCam = true;
        }
        setActivePreset('fit');
      }
    }
  }, [
    dualBoard,
    effectiveBoardCount,
    mergedBoards,
    bridgePowerRails,
    boardStyle,
    protoConfig,
    boardCfg.variant,
    boardCfg.cols,
    boardCfg.rows,
    trackCuts,
    autoSolderMode,
    xrayOpacity,
    thermalHeatmap,
    customColors,
    diffOverlay,
    collabPeers,
    wireVoltageOverlay,
    currentFlowOverlay,
    totalSvgWidth,
    totalSvgHeight,
    structuralComponentsKey,
    wires,
    solderJoints,
    solderBridges,
    selectedId,
    probedHole,
    highlightedNetId,
    isSoftwareGl,
    computeFitFraming,
  ]);

  // === Update 3D Guided Tutorial Hole Highlights & Guide Wire Arches ===
  useEffect(() => {
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    while (ctx.tutWireGroup.children.length > 0) {
      const child = ctx.tutWireGroup.children.pop();
      if (child && (child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
    }

    if (!tutorialTarget) {
      ctx.tutPrimaryInst.count = 0;
      ctx.tutBeaconInst.count = 0;
      ctx.tutSecondaryInst.count = 0;
      return;
    }

    const holeOpts = { mergedBoards, protoConfig, boardStyle };
    let pCount = 0;
    for (const hid of tutorialTarget.primaryHoles.slice(0, 32)) {
      const pt = getHoleCoords(hid, componentsRef.current, holeOpts);
      if (!pt) continue;
      const wp = svgToWorld(pt.x, pt.y, totalSvgWidth, totalSvgHeight);
      _dummy.position.set(wp.x, BOARD_TOP_Y + 0.032, wp.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ctx.tutPrimaryInst.setMatrixAt(pCount, _dummy.matrix);
      _dummy.position.set(wp.x, BOARD_TOP_Y + 0.035, wp.z);
      _dummy.updateMatrix();
      ctx.tutBeaconInst.setMatrixAt(pCount, _dummy.matrix);
      pCount++;
    }
    ctx.tutPrimaryInst.count = pCount;
    ctx.tutPrimaryInst.instanceMatrix.needsUpdate = true;
    ctx.tutBeaconInst.count = pCount;
    ctx.tutBeaconInst.instanceMatrix.needsUpdate = true;

    let sCount = 0;
    for (const hid of tutorialTarget.secondaryHoles.slice(0, 48)) {
      const pt = getHoleCoords(hid, componentsRef.current, holeOpts);
      if (!pt) continue;
      const wp = svgToWorld(pt.x, pt.y, totalSvgWidth, totalSvgHeight);
      _dummy.position.set(wp.x, BOARD_TOP_Y + 0.028, wp.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(1, 1, 1);
      _dummy.updateMatrix();
      ctx.tutSecondaryInst.setMatrixAt(sCount++, _dummy.matrix);
    }
    ctx.tutSecondaryInst.count = sCount;
    ctx.tutSecondaryInst.instanceMatrix.needsUpdate = true;

    for (const pair of tutorialTarget.wirePairs) {
      const c1 = getHoleCoords(pair.fromHole, componentsRef.current, holeOpts);
      const c2 = getHoleCoords(pair.toHole, componentsRef.current, holeOpts);
      if (!c1 || !c2) continue;
      const w1 = svgToWorld(c1.x, c1.y, totalSvgWidth, totalSvgHeight);
      const w2 = svgToWorld(c2.x, c2.y, totalSvgWidth, totalSvgHeight);
      const dist = w1.distanceTo(w2);
      if (dist < 0.025) continue;
      const arch = Math.min(2.15, Math.max(0.55, dist * 0.24));
      const curve = buildWireCurve(w1, w2, arch);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.034, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: pair.color === '#334155' ? '#94A3B8' : pair.color,
        transparent: true,
        opacity: 0.72,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      tubeMesh.renderOrder = 18;
      ctx.tutWireGroup.add(tubeMesh);
    }
  }, [tutorialTarget, mergedBoards, protoConfig, boardStyle, totalSvgWidth, totalSvgHeight]);

  // === Smoothly Focus Camera onto Highlighted Tutorial Holes when requested ===
  useEffect(() => {
    if (!tutorialFocusNonce || !tutorialTarget) return;
    const ctx = threeCtxRef.current;
    if (!ctx) return;

    const allHoles = [...tutorialTarget.primaryHoles, ...tutorialTarget.secondaryHoles];
    if (allHoles.length === 0) {
      fitCameraToCircuit();
      return;
    }

    const holeOpts = { mergedBoards, protoConfig, boardStyle };
    _box3.makeEmpty();
    let count = 0;
    for (const hid of allHoles) {
      const pt = getHoleCoords(hid, componentsRef.current, holeOpts);
      if (!pt) continue;
      const wp = svgToWorld(pt.x, pt.y, totalSvgWidth, totalSvgHeight);
      _box3.expandByPoint(wp);
      count++;
    }
    if (count === 0) return;

    _box3.getCenter(_boxCenter);
    _box3.getSize(_boxSize);
    const span = Math.max(3.6, _boxSize.length() * 1.45);
    const fovRad = THREE.MathUtils.degToRad(ctx.camera.fov);
    const dist = THREE.MathUtils.clamp((span * 0.65) / Math.tan(fovRad / 2), 6.2, 32);
    const target = new THREE.Vector3(_boxCenter.x, BOARD_TOP_Y, _boxCenter.z);
    ctx.camGoalTarget = target;
    ctx.camGoalPos = target.clone().addScaledVector(_isoDir, dist);
    ctx.isAnimatingCam = true;
  }, [tutorialFocusNonce, tutorialTarget, mergedBoards, protoConfig, boardStyle, totalSvgWidth, totalSvgHeight, fitCameraToCircuit]);

  // Drag & Drop from Component Drawer onto 3D Board (uses exact same plane/snap math as the live ghost preview)
  const handleDropFromDrawer = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const compType = (e.dataTransfer.getData('application/protolab-component') || propsRef.current.draggingLibraryType || '') as ComponentType;
    const ctx = threeCtxRef.current;
    if (!compType || !COMPONENT_CATALOG[compType] || !ctx) {
      ctx?.clearGhost();
      return;
    }

    const snapped = ctx.getSnappedDrop(e.clientX, e.clientY, compType);
    if (snapped) {
      onPlaceComponent(compType, snapped.anchor, snapped.props);
    }
    ctx.clearGhost();
  }, [onPlaceComponent]);

  const hoveredInfo = useMemo(() => {
    if (!hoveredHole) return null;
    const st = snapshot.holes[hoveredHole];
    const vText = st?.voltage !== null && st?.voltage !== undefined ? `${st.voltage.toFixed(2)}V` : 'FLT';
    const lbl = netLabels.find((nl) => nl.holeId === hoveredHole);
    return lbl ? `${hoveredHole} · ${vText} · [${lbl.name}]` : `${hoveredHole} · ${vText}`;
  }, [hoveredHole, snapshot.holes, netLabels]);

  return (
    <div
      className="relative w-full h-full overflow-hidden studio-inset select-none"
      onDragOver={(e) => {
        if (draggingLibraryType || e.dataTransfer.types.includes('application/protolab-component')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          if (draggingLibraryType) {
            threeCtxRef.current?.updateGhostFromDrag(e.clientX, e.clientY, draggingLibraryType);
          }
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          threeCtxRef.current?.clearGhost();
        }
      }}
      onDrop={handleDropFromDrawer}
    >
      {/* Dedicated WebGL Mount Element (no React children inside) */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center studio-surface text-sm text-[var(--text-primary)]">
          {isAr ? 'جاري استعادة عرض 3D...' : 'Restoring 3D WebGL context...'}
        </div>
      )}

      {/* Placement / Library Drag Ghost / Wiring / Hover Snap Banners (solid theme surfaces, zero backdrop-blur) */}
      {(() => {
        const activeGhostType =
          (toolMode === 'place' && pendingPlaceType) || draggingLibraryType || null;
        if (!activeGhostType || !COMPONENT_CATALOG[activeGhostType]) return null;
        const isDraggingLib = Boolean(draggingLibraryType && !(toolMode === 'place' && pendingPlaceType));
        return (
          <div
            className={`pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 sm:gap-2.5 rounded-xl studio-surface px-3 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs text-[var(--text-primary)] shadow-lg border ${
              hoverPlaceInfo?.hasConflict ? 'border-rose-500/60' : 'border-[var(--accent-primary)]/50'
            }`}
          >
            <span className="truncate">
              {isDraggingLib
                ? isAr
                  ? 'إفلات'
                  : 'Drop'
                : isAr
                ? 'وضع'
                : 'Place'}{' '}
              <strong className="text-[var(--accent-primary)]">{COMPONENT_CATALOG[activeGhostType].shortName}</strong>
              {hoverPlaceInfo ? (
                <span
                  className={`ms-1.5 font-mono-tech font-bold ${
                    hoverPlaceInfo.hasConflict ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  → {hoverPlaceInfo.anchorShort} [{hoverPlaceInfo.pinsSummary}]
                  {hoverPlaceInfo.hasConflict ? (isAr ? ' · مشغول' : ' · Occupied') : ''}
                </span>
              ) : (
                <span className="ms-1.5 opacity-65">
                  {isAr ? '· حرّك المؤشر فوق اللوحة' : '· Move over board'}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setPlaceRotationDeg((prev) => (prev + 90) % 360)}
              title={isAr ? 'تدوير 90° (اختصار R)' : 'Rotate 90° (Shortcut: R)'}
              className="shrink-0 min-h-[28px] px-2 py-0.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[var(--text-primary)] font-mono-tech text-[10.5px] font-semibold flex items-center gap-1 whitespace-nowrap"
            >
              <RotateCw className="w-3 h-3 text-[var(--accent-primary)]" />
              <span>{placeRotationDeg}°</span>
            </button>
            {!isDraggingLib && (
              <button
                type="button"
                onClick={onCancelPlace}
                className="shrink-0 min-h-[28px] px-2.5 py-0.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[var(--text-secondary)] font-medium whitespace-nowrap"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            )}
          </div>
        );
      })()}

      {(toolMode === 'wire' || toolMode === 'bus') && (() => {
        const sameNet =
          Boolean(wireStartHole && hoveredHole && wireStartHole !== hoveredHole) &&
          ((snapshot.holes[wireStartHole!]?.netId &&
            snapshot.holes[hoveredHole!]?.netId &&
            snapshot.holes[wireStartHole!]?.netId === snapshot.holes[hoveredHole!]?.netId) ||
            getConnectedBoardHoles(wireStartHole!, protoConfig, trackCuts, boardStyle).includes(hoveredHole!));
        const startShort = wireStartHole ? wireStartHole.replace(/^\d+:/, '').replace(/^B\d+:/, '') : '';
        const endShort = hoveredHole ? hoveredHole.replace(/^\d+:/, '').replace(/^B\d+:/, '') : '';
        return (
          <div
            className={`pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 rounded-xl studio-surface px-3 py-1.5 text-[11px] sm:text-xs text-[var(--text-primary)] shadow-md border ${
              sameNet ? 'border-amber-500/60' : 'border-[var(--accent-primary)]/40'
            }`}
          >
            <span
              className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: sameNet ? '#F59E0B' : activeWireColor }}
            />
            <span className="truncate">
              {wireStartHole
                ? sameNet
                  ? isAr
                    ? `⚠ ${startShort} → ${endShort} · نفس العقدة`
                    : `⚠ ${startShort} → ${endShort} · Same node`
                  : isAr
                  ? `من ${startShort}${endShort && hoveredHole !== wireStartHole ? ` → ${endShort}` : ' ← اختر نقطة النهاية'}`
                  : `From ${startShort}${endShort && hoveredHole !== wireStartHole ? ` → ${endShort}` : ' → Tap target hole'}`
                : toolMode === 'bus'
                ? isAr
                  ? `اختر نقطتي البداية والنهاية لناقل ${busWidth} أسلاك`
                  : `Tap start & end holes for ${busWidth}-wire bus`
                : isAr
                ? 'اضغط على ثقبين أو طرفين لتوصيل سلك'
                : 'Tap two holes or pins to wire'}
            </span>
            {wireStartHole && (
              <button
                type="button"
                onClick={() => setWireStartHole(null)}
                className="shrink-0 min-h-[26px] px-2.5 py-0.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[var(--text-secondary)] font-medium whitespace-nowrap"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
            )}
          </div>
        );
      })()}

      {toolMode === 'net' && (
        <div className="pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 rounded-xl studio-surface border border-[var(--accent-primary)]/45 px-3 py-1.5 text-[11px] sm:text-xs text-[var(--text-primary)] shadow-md">
          <span className="truncate">{highlightedNetId ? `Net: ${highlightedNetId}` : 'Tap node or wire in 3D to inspect net'}</span>
          {highlightedNetId && (
            <button
              type="button"
              onClick={() => onHighlightNet(null)}
              className="shrink-0 px-2 py-0.5 rounded studio-elevated border border-[var(--border-subtle)]"
            >
              Clear
            </button>
          )}
        </div>
      )}

      {toolMode === 'label' && (
        <div className="pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] overflow-x-auto no-scrollbar flex items-center gap-1.5 rounded-xl studio-surface border border-[var(--accent-primary)]/50 px-3 py-1.5 text-xs text-[var(--text-primary)] shadow-xl">
          <span className="font-semibold text-[var(--accent-primary)] whitespace-nowrap">LBL:</span>
          <input
            type="text"
            maxLength={12}
            value={activeNetLabelName}
            onChange={(e) => onChangeActiveNetLabelName?.(e.target.value.toUpperCase())}
            className="w-20 rounded-md studio-inset border border-[var(--border-subtle)] px-2 py-0.5 font-mono-tech text-xs text-[var(--text-primary)]"
          />
          {['VCC', 'GND', 'CLK', 'RST', 'DATA'].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onChangeActiveNetLabelName?.(preset)}
              className={`px-1.5 py-0.5 rounded font-mono-tech text-[10px] font-semibold ${
                activeNetLabelName.toUpperCase() === preset ? 'studio-accent-btn' : 'studio-elevated'
              }`}
            >
              {preset}
            </button>
          ))}
          <span className="text-[11px] text-[var(--text-secondary)] whitespace-nowrap">Tap hole to apply</span>
        </div>
      )}

      {toolMode === 'track_cut' && (
        <div className="pointer-events-none absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] flex items-center gap-2 rounded-xl studio-surface border border-rose-500/50 px-3 py-1.5 text-[11px] sm:text-xs text-[var(--text-primary)] shadow-lg">
          <span className="inline-block w-2 h-2 rounded-full bg-rose-500" />
          <span className="truncate">
            {boardCfg.isStripboard
              ? 'Click between any row pads on Stripboard to cut / restore copper trace'
              : 'Track Cutter applies to Stripboard (Veroboard) — switch board type above'}
          </span>
        </div>
      )}

      {toolMode === 'solder' && workspaceMode !== 'solder' && (
        <div className="pointer-events-auto absolute top-2 sm:top-3 left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 rounded-xl studio-surface border border-orange-500/45 px-2.5 sm:px-3 py-1.5 text-xs text-[var(--text-primary)] shadow-xl max-w-[calc(100vw-16px)]">
          <div className="flex items-center gap-1 text-orange-500 font-semibold">
            <Flame className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Soldering & Rework</span>
          </div>
          <div className="flex flex-wrap items-center gap-0.5 rounded-lg studio-inset p-0.5">
            {(
              [
                ['joint', 'Iron'],
                ['bridge', 'Bridge'],
                ['desolder', 'Pump'],
                ['hot_air', 'Hot-Air'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeSolderSubMode?.(m)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                  solderSubMode === m
                    ? m === 'desolder'
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-fg)] font-semibold'
                      : m === 'hot_air'
                      ? 'bg-rose-500 text-white font-semibold'
                      : 'bg-orange-500 text-slate-950 font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          {solderSubMode !== 'desolder' && (
            <div className="flex items-center gap-2 pl-1 border-l border-[var(--border-subtle)]">
              <input
                type="range"
                min={200}
                max={450}
                step={10}
                value={solderTempC}
                onChange={(e) => onChangeSolderTempC?.(Number(e.target.value))}
                className="w-20 sm:w-24 accent-orange-500 h-1.5"
              />
              <span
                className={`font-mono-tech text-[11px] font-semibold whitespace-nowrap ${
                  evaluateSolderQuality(solderTempC) === 'cold'
                    ? 'text-sky-500'
                    : evaluateSolderQuality(solderTempC) === 'overheated'
                    ? 'text-red-500'
                    : 'text-emerald-500'
                }`}
              >
                {solderTempC}°C{' '}
                {evaluateSolderQuality(solderTempC) === 'cold'
                  ? '(Cold)'
                  : evaluateSolderQuality(solderTempC) === 'overheated'
                  ? '(Hot!)'
                  : '(OK)'}
              </span>
            </div>
          )}
          {solderSubMode === 'bridge' && solderStartHole && (
            <span className="font-mono-tech text-[11px] text-amber-500">
              Bridge {solderStartHole} → tap target
            </span>
          )}
          {onAutoSolderPins && solderSubMode !== 'desolder' && (
            <button
              type="button"
              onClick={onAutoSolderPins}
              title="Solder all inserted component & wire leads"
              className="px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-500/20 border border-amber-500/50 text-amber-500 hover:bg-amber-500/30 whitespace-nowrap"
            >
              Solder All Leads
            </button>
          )}
        </div>
      )}

      {(draggingLabel || (hoveredInfo && toolMode !== 'place')) && (
        <div
          className={`pointer-events-none absolute ${
            toolMode === 'solder' && workspaceMode !== 'solder' ? 'top-16 sm:top-14' : 'top-12 sm:top-14'
          } left-1/2 -translate-x-1/2 max-w-[calc(100vw-16px)] truncate rounded-lg studio-surface border border-emerald-500/40 px-2.5 py-1 font-mono-tech text-[11px] text-emerald-500 shadow`}
        >
          {draggingLabel ?? hoveredInfo}
        </div>
      )}

      {/* Mobile Touch Long-Press Radial Context Menu */}
      {radialMenu && (
        <div
          className="fixed z-50 -translate-x-1/2 -translate-y-1/2 rounded-2xl studio-surface border border-[var(--border-subtle)] p-2 shadow-2xl flex items-center gap-1.5"
          style={{ left: radialMenu.x, top: radialMenu.y }}
        >
          {radialMenu.compId && (
            <>
              <button
                type="button"
                onClick={() => {
                  const comp = componentsRef.current.find((c) => c.id === radialMenu.compId);
                  if (comp) onUpdateCompProps(comp.id, { rotationDeg: ((comp.props.rotationDeg ?? 0) + 90) % 360 });
                  if (threeCtxRef.current) threeCtxRef.current.controls.enabled = true;
                  setRadialMenu(null);
                }}
                className="px-2.5 py-1.5 rounded-lg studio-elevated text-xs text-[var(--text-primary)] flex items-center gap-1 whitespace-nowrap"
              >
                <RotateCw className="w-3.5 h-3.5 text-[var(--accent-primary)]" /> {isAr ? 'تدوير' : 'Rotate'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteComponent(radialMenu.compId!);
                  if (threeCtxRef.current) threeCtxRef.current.controls.enabled = true;
                  setRadialMenu(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-500 flex items-center gap-1 whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isAr ? 'حذف' : 'Delete'}
              </button>
            </>
          )}
          {radialMenu.holeId && (
            <>
              <button
                type="button"
                onClick={() => {
                  onProbeHole(radialMenu.holeId);
                  if (threeCtxRef.current) threeCtxRef.current.controls.enabled = true;
                  setRadialMenu(null);
                }}
                className="px-2.5 py-1.5 rounded-lg studio-elevated text-xs text-emerald-500 flex items-center gap-1 whitespace-nowrap"
              >
                <Wrench className="w-3.5 h-3.5" /> {isAr ? 'فحص' : 'Probe'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSolderHole?.(radialMenu.holeId!, solderTempC);
                  if (threeCtxRef.current) threeCtxRef.current.controls.enabled = true;
                  setRadialMenu(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-orange-500/15 border border-orange-500/40 text-xs text-orange-500 flex items-center gap-1 whitespace-nowrap"
              >
                <Flame className="w-3.5 h-3.5" /> {isAr ? 'لحام' : 'Solder'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              if (threeCtxRef.current) threeCtxRef.current.controls.enabled = true;
              setRadialMenu(null);
            }}
            className="px-2 py-1.5 rounded-lg studio-elevated text-xs text-[var(--text-secondary)]"
          >
            ×
          </button>
        </div>
      )}

      {/* Compact Collapsible Bottom Camera Bar (Top-hemisphere presets only — underside view blocked) */}
      <div className="pointer-events-auto absolute bottom-2.5 lg:bottom-4 left-1/2 -translate-x-1/2 z-20 max-w-[calc(100vw-16px)] overflow-x-auto no-scrollbar flex items-center gap-0.5 sm:gap-1 rounded-xl studio-surface border border-[var(--border-subtle)] p-1 shadow-xl">
        {hudOpen && (
          <>
            {(['iso', 'top', 'front', 'side'] as CameraPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => applyCameraPreset(p)}
                title={
                  isAr
                    ? p === 'iso'
                      ? 'منظور ثلاثي الأبعاد'
                      : p === 'top'
                      ? 'عرض علوي'
                      : p === 'front'
                      ? 'عرض أمامي'
                      : 'عرض جانبي'
                    : `${p.toUpperCase()} camera view`
                }
                className={`min-h-[36px] sm:min-h-[34px] px-2 sm:px-2.5 rounded-lg text-[11px] font-mono-tech font-semibold uppercase transition-colors shrink-0 whitespace-nowrap ${
                  activePreset === p
                    ? 'studio-accent-btn'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] studio-elevated'
                }`}
              >
                {p}
              </button>
            ))}
            {workspaceMode === 'solder' && boardHolder && (
              <button
                type="button"
                onClick={() => onFlipBoard?.()}
                title={isAr ? 'قلب اللوحة على الحامل (B)' : 'Flip Board on Holder (Shortcut: B)'}
                className="min-h-[36px] sm:min-h-[34px] px-2 rounded-lg flex items-center gap-1 text-[11px] font-mono-tech font-semibold text-amber-500 studio-elevated shrink-0 whitespace-nowrap"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isAr ? 'قلب (B)' : 'Flip (B)'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={fitCameraToCircuit}
              title={isAr ? 'احتواء الدائرة (Z)' : 'Fit to Circuit (Shortcut: Z)'}
              className={`min-h-[36px] sm:min-h-[34px] px-2 sm:px-2.5 rounded-lg flex items-center gap-1 text-[11px] font-mono-tech font-semibold transition-colors shrink-0 whitespace-nowrap ${
                activePreset === 'fit'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] studio-elevated'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'احتواء' : 'FIT'}</span>
              <span className="hidden sm:inline">(Z)</span>
            </button>
            <div className="w-px h-5 bg-[var(--border-subtle)] mx-0.5 shrink-0" />
            <button
              type="button"
              aria-label={isAr ? 'تكبير' : 'Zoom In'}
              title={isAr ? 'تكبير' : 'Zoom In'}
              onClick={() => zoomCamera(0.78)}
              className="min-h-[36px] min-w-[36px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center text-[var(--text-primary)] studio-elevated shrink-0"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={isAr ? 'تصغير' : 'Zoom Out'}
              title={isAr ? 'تصغير' : 'Zoom Out'}
              onClick={() => zoomCamera(1.28)}
              className="min-h-[36px] min-w-[36px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center text-[var(--text-primary)] studio-elevated shrink-0"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label={isAr ? 'إعادة ضبط العرض' : 'Reset 3D View'}
              title={isAr ? 'إعادة ضبط العرض' : 'Reset 3D View'}
              onClick={() => applyCameraPreset('iso')}
              className="min-h-[36px] min-w-[36px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] studio-elevated shrink-0"
            >
              <RotateCw className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        <button
          type="button"
          aria-label={hudOpen ? (isAr ? 'إخفاء أزرار الكاميرا' : 'Hide camera controls') : (isAr ? 'إظهار أزرار الكاميرا' : 'Show camera controls')}
          onClick={() => setHudOpen((o) => !o)}
          className="min-h-[36px] min-w-[36px] sm:min-h-[34px] sm:min-w-[34px] rounded-lg flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] studio-elevated shrink-0"
        >
          {hudOpen ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
