import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  ArrowRightLeft,
  Box,
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  Layers,
  Link2,
  Link2Off,
  Mic,
  MicOff,
  Plus,
  RotateCw,
  Ruler,
  Scissors,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { startVoiceRecording, transcribeAudioBlobBase64, VoiceRecorderSession } from '../engine/audioInput';
import {
  analyzeCircuitForMcad,
  downloadDxfFile,
  EcadToMcadHandoff,
  exportMcad2dDxf,
  synthesizeMcadFromEcad,
} from '../engine/ecadMcadBridge';
import { analyzeMcadFitToCircuit, autoAdjustMcadToCircuit } from '../engine/mcadFitChecker';
import { downloadStlFile } from '../engine/stlExporter';
import { CircuitProject, SimulationSnapshot } from '../types/circuit';
import {
  FilamentMaterial,
  McadCutoutSpec,
  McadCutoutType,
  McadDesignSpec,
  McadLayerVisibility,
  McadLidType,
  McadPresetId,
  McadVentPattern,
} from '../types/mcad';
import { ColorThemeConfig, StudioLang, StudioTheme } from '../types/studio';
import { buildMcadGroup3D, createDefaultMcadSpec, getCutoutFaceTransform, MCAD_PRESETS } from './three/mcad3D';

interface McadStudioViewProps {
  lang: StudioLang;
  project: CircuitProject;
  snapshot?: SimulationSnapshot;
  mcadSpec: McadDesignSpec;
  isMountedToCircuit: boolean;
  studioTheme?: StudioTheme;
  customColors?: ColorThemeConfig;
  onChangeMcadSpec: (next: McadDesignSpec) => void;
  onMountToCircuit: () => void;
  onUnmountFromCircuit: () => void;
}

type McadCamPreset = 'iso' | 'top' | 'front' | 'right' | 'back' | 'fit';
type CadUnit = 'mm' | 'in';

const FILAMENT_SWATCHES = ['#06B6D4', '#10B981', '#F59E0B', '#EF4444', '#334155', '#E2E8F0', '#8B5CF6'];
const FILAMENT_DENSITY: Record<FilamentMaterial, number> = {
  PLA: 1.24,
  PETG: 1.27,
  ABS: 1.04,
  CARBON_FIBER: 1.3,
};

const CUTOUT_TYPES: Array<{ type: McadCutoutType; label: string; defaultFace: McadCutoutSpec['face'] }> = [
  { type: 'usb_b', label: 'USB-B Port', defaultFace: 'back' },
  { type: 'ultrasonic_hcsr04', label: 'HC-SR04 Eyes', defaultFace: 'front' },
  { type: 'display_window', label: 'Display Window', defaultFace: 'top' },
  { type: 'motor_shaft', label: 'Motor Shaft', defaultFace: 'left' },
  { type: 'power_switch', label: 'Power Switch', defaultFace: 'right' },
  { type: 'vent_louvers', label: 'Airflow Vents', defaultFace: 'left' },
];

function detectSoftwareGl(): boolean {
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

function fmtDim(mm: number, unit: CadUnit): string {
  return unit === 'in' ? `${(mm / 25.4).toFixed(2)}"` : `${mm.toFixed(mm % 1 === 0 ? 0 : 1)}mm`;
}

export const McadStudioView: React.FC<McadStudioViewProps> = ({
  lang,
  project,
  snapshot,
  mcadSpec,
  isMountedToCircuit,
  studioTheme,
  customColors,
  onChangeMcadSpec,
  onMountToCircuit,
  onUnmountFromCircuit,
}) => {
  const isAr = lang === 'ar';
  const isLightTheme =
    studioTheme === 'light-schematic' ||
    (typeof document !== 'undefined' && document.documentElement.dataset.themeMode === 'light');
  const viewportBgHex = customColors?.viewportBgHex ?? (isLightTheme ? '#DCE4EE' : '#0B0F17');
  const gridLineHex = customColors?.gridLineHex ?? (isLightTheme ? '#B6C2D1' : '#1E293B');
  const accentHex = customColors?.accentHex ?? '#06B6D4';

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mcadGroupRef = useRef<THREE.Group | null>(null);
  const disposeMcadRef = useRef<(() => void) | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const perspCamRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCamRef = useRef<THREE.OrthographicCamera | null>(null);
  const activeCamRef = useRef<THREE.PerspectiveCamera | THREE.OrthographicCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, -1, 0), 100));

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef<VoiceRecorderSession | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [fitCheckedNonce, setFitCheckedNonce] = useState(0);

  // Pro AutoCAD State: Persp/Ortho, Units, Layers, ViewCube snaps
  const [projMode, setProjMode] = useState<'persp' | 'ortho'>('persp');
  const [unit, setUnit] = useState<CadUnit>('mm');
  const [activeCamPreset, setActiveCamPreset] = useState<McadCamPreset>('iso');
  const [turntable, setTurntable] = useState(false);
  const [caliperMode, setCaliperMode] = useState(false);
  const [caliperPoints, setCaliperPoints] = useState<THREE.Vector3[]>([]);
  const [selectedPart, setSelectedPart] = useState<{ id: string; label: string } | null>(null);
  const [selectedCutoutId, setSelectedCutoutId] = useState<string | null>(null);
  const [hudCompact, setHudCompact] = useState(false);

  // Dual Cooperating AI State (ECAD AI <-> MCAD AI)
  const [ecadHandoff, setEcadHandoff] = useState<EcadToMcadHandoff | null>(null);
  const [coopAiBusy, setCoopAiBusy] = useState(false);
  const [mcadRationale, setMcadRationale] = useState<string | null>(null);

  const camGoalPosRef = useRef<THREE.Vector3 | null>(null);
  const camGoalTargetRef = useRef<THREE.Vector3 | null>(null);
  const isAnimatingCamRef = useRef(false);
  const turntableRef = useRef(turntable);
  turntableRef.current = turntable;
  const projModeRef = useRef(projMode);
  projModeRef.current = projMode;

  const caliperModeRef = useRef(caliperMode);
  caliperModeRef.current = caliperMode;
  const mcadSpecRef = useRef(mcadSpec);
  mcadSpecRef.current = mcadSpec;
  const onChangeSpecRef = useRef(onChangeMcadSpec);
  onChangeSpecRef.current = onChangeMcadSpec;

  const caliperVisualGrpRef = useRef<THREE.Group | null>(null);
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);

  const layers: McadLayerVisibility = useMemo(
    () =>
      mcadSpec.layerVisibility ?? {
        base: true,
        lid: true,
        standoffs: true,
        cutouts: true,
        pcb: true,
      },
    [mcadSpec.layerVisibility]
  );

  const fitReport = useMemo(() => {
    void fitCheckedNonce;
    return analyzeMcadFitToCircuit(mcadSpec, project);
  }, [mcadSpec, project, fitCheckedNonce]);

  // Live print mass & time estimation for Pro CAD HUD
  const cadMassStats = useMemo(() => {
    const L = mcadSpec.cavityLengthMm;
    const W = mcadSpec.cavityWidthMm;
    const H = mcadSpec.cavityHeightMm;
    const t = mcadSpec.wallThicknessMm;
    const outerVol = (L + t * 2) * (W + t * 2) * (H + t * 2);
    const innerVol = L * W * H;
    const shellVolCm3 = Math.max(6, (outerVol - innerVol) * 0.48 / 1000);
    const density = FILAMENT_DENSITY[mcadSpec.filamentMaterial] ?? 1.24;
    const grams = Math.round(shellVolCm3 * density);
    const mins = Math.max(18, Math.round(grams * 1.45));
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return {
      grams,
      printTime: hrs > 0 ? `${hrs}h ${remM}m` : `${remM}m`,
      outerL: L + t * 2,
      outerW: W + t * 2,
      outerH: H + t * 2,
    };
  }, [mcadSpec]);

  const caliperStats = useMemo(() => {
    if (caliperPoints.length !== 2) return null;
    const [a, b] = caliperPoints;
    return {
      distMm: a.distanceTo(b) * 10,
      dxMm: Math.abs(b.x - a.x) * 10,
      dyMm: Math.abs(b.y - a.y) * 10,
      dzMm: Math.abs(b.z - a.z) * 10,
    };
  }, [caliperPoints]);

  const applyCameraPreset = (preset: McadCamPreset) => {
    setActiveCamPreset(preset);
    const L = mcadSpec.cavityLengthMm / 10;
    const W = mcadSpec.cavityWidthMm / 10;
    const H = mcadSpec.cavityHeightMm / 10;
    const span = Math.max(16, Math.max(L, W) * 1.45);
    const target = new THREE.Vector3(0, H * 0.45, 0);
    let pos = new THREE.Vector3(span * 0.92, span * 0.68, span * 0.98);
    if (preset === 'top') pos = new THREE.Vector3(0.01, span * 1.45, 0.12);
    else if (preset === 'front') pos = new THREE.Vector3(span * 1.5, H * 0.65, 0.01);
    else if (preset === 'back') pos = new THREE.Vector3(-span * 1.5, H * 0.65, 0.01);
    else if (preset === 'right') pos = new THREE.Vector3(0.01, H * 0.65, -span * 1.5);
    else if (preset === 'fit') pos = new THREE.Vector3(span * 0.85, span * 0.58, span * 0.9);
    camGoalTargetRef.current = target;
    camGoalPosRef.current = pos;
    isAnimatingCamRef.current = true;
  };

  // Switch cleanly between Perspective & Orthographic Camera
  const handleToggleProjMode = () => {
    const persp = perspCamRef.current;
    const ortho = orthoCamRef.current;
    const controls = controlsRef.current;
    const el = viewportRef.current;
    if (!persp || !ortho || !controls || !el) return;

    const nextMode = projMode === 'persp' ? 'ortho' : 'persp';
    if (nextMode === 'ortho') {
      const dist = persp.position.distanceTo(controls.target);
      const halfH = Math.max(5, Math.tan(THREE.MathUtils.degToRad(persp.fov / 2)) * dist);
      const aspect = Math.max(0.4, el.clientWidth / Math.max(1, el.clientHeight));
      ortho.left = -halfH * aspect;
      ortho.right = halfH * aspect;
      ortho.top = halfH;
      ortho.bottom = -halfH;
      ortho.zoom = 1;
      ortho.position.copy(persp.position);
      ortho.up.copy(persp.up);
      ortho.updateProjectionMatrix();
      activeCamRef.current = ortho;
      controls.object = ortho;
    } else {
      persp.position.copy(ortho.position);
      persp.up.copy(ortho.up);
      persp.updateProjectionMatrix();
      activeCamRef.current = persp;
      controls.object = persp;
    }
    controls.update();
    setProjMode(nextMode);
  };

  // Update Three.js clipping plane whenever clipAxis / clipOffsetPct changes
  const activeClipPlane = useMemo(() => {
    const axis = mcadSpec.clipAxis ?? 'none';
    if (axis === 'none') return null;
    const pct = (mcadSpec.clipOffsetPct ?? 0) / 100;
    const halfSpan =
      axis === 'x'
        ? (mcadSpec.cavityLengthMm / 20) * 1.15
        : axis === 'z'
        ? (mcadSpec.cavityWidthMm / 20) * 1.15
        : (mcadSpec.cavityHeightMm / 10) * 1.15;

    if (axis === 'x') {
      clipPlaneRef.current.set(new THREE.Vector3(-1, 0, 0), pct * halfSpan);
    } else if (axis === 'z') {
      clipPlaneRef.current.set(new THREE.Vector3(0, 0, -1), pct * halfSpan);
    } else {
      clipPlaneRef.current.set(new THREE.Vector3(0, -1, 0), (pct * 0.5 + 0.5) * halfSpan);
    }
    return clipPlaneRef.current;
  }, [mcadSpec.clipAxis, mcadSpec.clipOffsetPct, mcadSpec.cavityLengthMm, mcadSpec.cavityWidthMm, mcadSpec.cavityHeightMm]);

  // Initialize standalone interactive Three.js MCAD viewport once
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const width = Math.max(1, el.clientWidth);
    const height = Math.max(1, el.clientHeight);
    const aspect = width / height;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(viewportBgHex);
    scene.fog = new THREE.FogExp2(viewportBgHex, 0.008);
    sceneRef.current = scene;

    const perspCam = new THREE.PerspectiveCamera(40, aspect, 0.1, 240);
    perspCam.position.set(22, 16, 24);
    perspCamRef.current = perspCam;

    const orthoHalf = 13;
    const orthoCam = new THREE.OrthographicCamera(
      -orthoHalf * aspect,
      orthoHalf * aspect,
      orthoHalf,
      -orthoHalf,
      0.1,
      240
    );
    orthoCam.position.set(22, 16, 24);
    orthoCamRef.current = orthoCam;

    activeCamRef.current = perspCam;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.localClippingEnabled = true;
    rendererRef.current = renderer;
    el.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.5;
    roomEnv.dispose();
    pmrem.dispose();

    const controls = new OrbitControls(perspCam, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 2.2, 0);
    controls.update();
    controlsRef.current = controls;

    const onControlStart = () => {
      isAnimatingCamRef.current = false;
    };
    controls.addEventListener('start', onControlStart);

    const hemi = new THREE.HemisphereLight(0xf1f5f9, isLightTheme ? 0x94a3b8 : 0x1e293b, isLightTheme ? 0.92 : 0.72);
    hemiRef.current = hemi;
    const key = new THREE.DirectionalLight(0xffffff, 1.15);
    key.position.set(16, 28, 18);
    key.castShadow = !isSoftwareGl;
    scene.add(hemi, key);

    // 260x260mm CAD Build Plate Grid + Origin XYZ Triad
    const grid = new THREE.GridHelper(26, 26, accentHex, gridLineHex);
    gridRef.current = grid;
    scene.add(grid);
    const axes = new THREE.AxesHelper(3.5);
    axes.position.set(-12.5, 0.02, -12.5);
    scene.add(axes);

    const caliperGrp = new THREE.Group();
    caliperVisualGrpRef.current = caliperGrp;
    scene.add(caliperGrp);

    // Interactive Raycasting for Cutout Dragging, Part Selection & Caliper Measurement
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const dragPlane = new THREE.Plane();
    const dragHitPt = new THREE.Vector3();
    let draggingCutout: {
      cutoutId: string;
      face: McadCutoutSpec['face'];
      originWorld: THREE.Vector3;
      uAxis: THREE.Vector3;
      vAxis: THREE.Vector3;
      uSpan: number;
      vSpan: number;
      startU: number;
      startV: number;
    } | null = null;
    let downPos = { x: 0, y: 0 };

    const updateNdc = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      const cam = activeCamRef.current ?? perspCam;
      raycaster.setFromCamera(pointerNdc, cam);
    };

    const onPointerDown = (ev: PointerEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
      if (!mcadGroupRef.current) return;
      updateNdc(ev);
      const hits = raycaster.intersectObjects(mcadGroupRef.current.children, true);
      if (hits.length === 0) return;

      if (caliperModeRef.current) {
        const pt = hits[0].point.clone();
        setCaliperPoints((prev) => (prev.length >= 2 ? [pt] : [...prev, pt]));
        return;
      }

      const cutHit = hits.find((h) => h.object.userData?.cutoutId);
      if (cutHit) {
        const cutoutId = String(cutHit.object.userData.cutoutId);
        const curSpec = mcadSpecRef.current;
        const cutObj = curSpec.cutouts.find((c) => c.id === cutoutId);
        if (cutObj) {
          setSelectedCutoutId(cutoutId);
          const tf = getCutoutFaceTransform(cutObj, curSpec);
          dragPlane.setFromNormalAndCoplanarPoint(tf.normal, cutHit.point);
          controls.enabled = false;
          draggingCutout = {
            cutoutId,
            face: cutObj.face,
            originWorld: cutHit.point.clone(),
            uAxis: tf.uAxis.clone(),
            vAxis: tf.vAxis.clone(),
            uSpan: tf.uSpan,
            vSpan: tf.vSpan,
            startU: cutObj.offsetU ?? 0,
            startV: cutObj.offsetV ?? 0,
          };
        }
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!draggingCutout) return;
      updateNdc(ev);
      if (raycaster.ray.intersectPlane(dragPlane, dragHitPt)) {
        const delta = dragHitPt.clone().sub(draggingCutout.originWorld);
        const dU = delta.dot(draggingCutout.uAxis) / Math.max(0.5, draggingCutout.uSpan * 0.5);
        const dV = delta.dot(draggingCutout.vAxis) / Math.max(0.5, draggingCutout.vSpan * 0.5);
        const nextU = THREE.MathUtils.clamp(Number((draggingCutout.startU + dU).toFixed(2)), -1, 1);
        const nextV = THREE.MathUtils.clamp(Number((draggingCutout.startV + dV).toFixed(2)), -1, 1);
        const curSpec = mcadSpecRef.current;
        onChangeSpecRef.current({
          ...curSpec,
          cutouts: curSpec.cutouts.map((c) =>
            c.id === draggingCutout?.cutoutId ? { ...c, offsetU: nextU, offsetV: nextV } : c
          ),
        });
      }
    };

    const onPointerUp = (ev: PointerEvent) => {
      if (draggingCutout) {
        draggingCutout = null;
        controls.enabled = true;
        return;
      }
      const moved = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
      if (moved > 5 || caliperModeRef.current || !mcadGroupRef.current) return;

      updateNdc(ev);
      const hits = raycaster.intersectObjects(mcadGroupRef.current.children, true);
      if (hits.length === 0) {
        setSelectedPart(null);
        setSelectedCutoutId(null);
        return;
      }
      const first = hits[0].object;
      if (first.userData?.cutoutId) {
        setSelectedCutoutId(String(first.userData.cutoutId));
        setSelectedPart(null);
      } else if (first.userData?.mcadPartId) {
        setSelectedPart({
          id: String(first.userData.mcadPartId),
          label: String(first.userData.mcadPartLabel || first.userData.mcadPartId),
        });
        setSelectedCutoutId(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const cam = activeCamRef.current ?? perspCam;

      if (isAnimatingCamRef.current && camGoalPosRef.current && camGoalTargetRef.current) {
        const lambda = 7.5;
        cam.position.x = THREE.MathUtils.damp(cam.position.x, camGoalPosRef.current.x, lambda, dt);
        cam.position.y = THREE.MathUtils.damp(cam.position.y, camGoalPosRef.current.y, lambda, dt);
        cam.position.z = THREE.MathUtils.damp(cam.position.z, camGoalPosRef.current.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, camGoalTargetRef.current.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, camGoalTargetRef.current.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, camGoalTargetRef.current.z, lambda, dt);
        if (cam.position.distanceTo(camGoalPosRef.current) < 0.08) {
          isAnimatingCamRef.current = false;
        }
      }

      if (turntableRef.current && mcadGroupRef.current && !draggingCutout) {
        mcadGroupRef.current.rotation.y += dt * 0.42;
      }

      controls.update();
      renderer.render(scene, cam);
    };
    rafId = requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      const asp = w / h;
      perspCam.aspect = asp;
      perspCam.updateProjectionMatrix();

      const halfH = Math.abs(orthoCam.top);
      orthoCam.left = -halfH * asp;
      orthoCam.right = halfH * asp;
      orthoCam.updateProjectionMatrix();

      renderer.setSize(w, h);
    });
    ro.observe(el);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      if (disposeMcadRef.current) disposeMcadRef.current();
      gridRef.current?.dispose();
      axes.dispose();
      controls.dispose();
      envTarget.dispose();
      renderer.dispose();
      sceneRef.current = null;
      gridRef.current = null;
      hemiRef.current = null;
      if (renderer.domElement.parentNode === el) el.removeChild(renderer.domElement);
    };
  }, [isSoftwareGl]);

  // Sync 3D CAD background, fog, lighting, and grid live on theme/customizer change
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    scene.background = new THREE.Color(viewportBgHex);
    scene.fog = new THREE.FogExp2(viewportBgHex, 0.008);
    if (hemiRef.current) {
      hemiRef.current.groundColor.setHex(isLightTheme ? 0x94a3b8 : 0x1e293b);
      hemiRef.current.intensity = isLightTheme ? 0.92 : 0.72;
    }
    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.dispose();
    }
    const nextGrid = new THREE.GridHelper(26, 26, accentHex, gridLineHex);
    gridRef.current = nextGrid;
    scene.add(nextGrid);
  }, [viewportBgHex, gridLineHex, accentHex, isLightTheme]);

  // Rebuild MCAD geometry on spec / selection / clipping changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const prevRotY = mcadGroupRef.current?.rotation.y ?? 0;
    if (mcadGroupRef.current) scene.remove(mcadGroupRef.current);
    if (disposeMcadRef.current) disposeMcadRef.current();

    const built = buildMcadGroup3D(mcadSpec, {
      selectedPartId: selectedPart?.id ?? null,
      selectedCutoutId,
      clipPlane: activeClipPlane,
      circuitEnvelope: {
        boardLengthMm: fitReport.boardLengthMm,
        boardWidthMm: fitReport.boardWidthMm,
        tallestPartMm: fitReport.tallestPartMm,
        fits: fitReport.compatibilityPct >= 85,
      },
    });
    built.group.rotation.y = prevRotY;
    mcadGroupRef.current = built.group;
    disposeMcadRef.current = built.dispose;
    scene.add(built.group);
  }, [mcadSpec, selectedPart?.id, selectedCutoutId, activeClipPlane, fitReport.boardLengthMm, fitReport.boardWidthMm, fitReport.tallestPartMm, fitReport.compatibilityPct]);

  // Update 3D Caliper Visual Markers & Line
  useEffect(() => {
    const grp = caliperVisualGrpRef.current;
    if (!grp) return;
    while (grp.children.length > 0) {
      const ch = grp.children.pop()!;
      const m = ch as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
        else m.material.dispose();
      }
    }
    if (caliperPoints.length === 0) return;
    const ptMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const ptGeo = new THREE.SphereGeometry(0.18, 12, 10);
    caliperPoints.forEach((p) => {
      const m = new THREE.Mesh(ptGeo, ptMat);
      m.position.copy(p);
      m.userData.excludeFromStl = true;
      grp.add(m);
    });
    if (caliperPoints.length === 2) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints(caliperPoints);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
      const line = new THREE.Line(lineGeo, lineMat);
      line.userData.excludeFromStl = true;
      grp.add(line);
    }
  }, [caliperPoints]);

  const handleSelectPreset = (presetId: McadPresetId) => {
    const next = createDefaultMcadSpec(presetId);
    setSelectedPart(null);
    setSelectedCutoutId(null);
    onChangeMcadSpec({
      ...next,
      filamentMaterial: mcadSpec.filamentMaterial,
      xrayMode: mcadSpec.xrayMode,
      showCircuitInside: mcadSpec.showCircuitInside,
      layerVisibility: mcadSpec.layerVisibility,
    });
  };

  const handleToggleLayer = (key: keyof McadLayerVisibility) => {
    onChangeMcadSpec({
      ...mcadSpec,
      layerVisibility: {
        ...layers,
        [key]: !layers[key],
      },
    });
  };

  const handleToggleVoicePrompt = async () => {
    if (recording && recorderRef.current) {
      setRecording(false);
      try {
        const { base64, mimeType } = await recorderRef.current.stop();
        recorderRef.current = null;
        if (base64) {
          const text = await transcribeAudioBlobBase64(base64, mimeType, lang);
          if (text) setAiPrompt(text);
        }
      } catch {
        // ignore cleanly
      }
      return;
    }
    try {
      const session = await startVoiceRecording();
      recorderRef.current = session;
      setRecording(true);
    } catch {
      setRecording(false);
    }
  };

  const handleGenerateAiMcad = async () => {
    const prompt = aiPrompt.trim();
    if (!prompt || aiLoading) return;
    setAiLoading(true);
    setStatusBanner(null);
    try {
      const res = await fetch('/api/ai-mcad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          circuitWidthMm: fitReport.boardWidthMm,
          circuitLengthMm: fitReport.boardLengthMm,
          tallestMm: fitReport.tallestPartMm,
          lang,
        }),
      });
      const data = (await res.json()) as Partial<McadDesignSpec> & { summary?: string };
      const validPreset = (MCAD_PRESETS[data.presetId as McadPresetId] ? data.presetId : 'snap_box') as McadPresetId;
      onChangeMcadSpec({
        ...mcadSpec,
        presetId: validPreset,
        name: data.name || MCAD_PRESETS[validPreset].name,
        nameAr: data.nameAr || MCAD_PRESETS[validPreset].nameAr,
        cavityLengthMm: Number(data.cavityLengthMm) || 180,
        cavityWidthMm: Number(data.cavityWidthMm) || 120,
        cavityHeightMm: Number(data.cavityHeightMm) || 52,
        wallThicknessMm: Number(data.wallThicknessMm) || 2.4,
        filamentMaterial: (data.filamentMaterial as FilamentMaterial) || 'PETG',
        filamentColor: data.filamentColor || '#06B6D4',
      });
      if (data.summary) setStatusBanner(data.summary);
      setAiPrompt('');
    } catch {
      setStatusBanner(isAr ? 'تعذر الاتصال بالمولد الميكانيكي.' : 'Failed to generate MCAD shell.');
    } finally {
      setAiLoading(false);
    }
  };

  // Dual Cooperating AI Step 1: ECAD AI scans active circuit
  const handleRunEcadAnalysis = (): EcadToMcadHandoff => {
    const handoff = analyzeCircuitForMcad(project, snapshot);
    setEcadHandoff(handoff);
    setStatusBanner(isAr ? handoff.ecadNotesAr : handoff.ecadNotesEn);
    return handoff;
  };

  // Dual Cooperating AI Step 2: MCAD AI consumes ECAD Handoff and synthesizes 3D Enclosure
  const handleRunCoopEcadToMcad = async () => {
    if (coopAiBusy) return;
    setCoopAiBusy(true);
    setMcadRationale(null);
    const handoff = ecadHandoff ?? handleRunEcadAnalysis();
    const localSynth = synthesizeMcadFromEcad(handoff, mcadSpec);

    try {
      const res = await fetch('/api/ai-ecad-mcad', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ecadHandoff: handoff,
          userNotes: aiPrompt.trim() || undefined,
          lang,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          presetId?: McadPresetId;
          cavityLengthMm?: number;
          cavityWidthMm?: number;
          cavityHeightMm?: number;
          wallThicknessMm?: number;
          cornerRadiusMm?: number;
          standoffHeightMm?: number;
          lidType?: McadLidType;
          ventPattern?: McadVentPattern;
          filamentMaterial?: FilamentMaterial;
          filamentColor?: string;
          rationaleEn?: string;
          rationaleAr?: string;
        };
        const validPreset = (MCAD_PRESETS[data.presetId as McadPresetId]
          ? data.presetId
          : localSynth.nextSpec.presetId) as McadPresetId;
        const pMeta = MCAD_PRESETS[validPreset];
        onChangeMcadSpec({
          ...localSynth.nextSpec,
          presetId: validPreset,
          name: pMeta.name,
          nameAr: pMeta.nameAr,
          cavityLengthMm: Math.max(handoff.boardLengthMm + 12, Number(data.cavityLengthMm) || localSynth.nextSpec.cavityLengthMm),
          cavityWidthMm: Math.max(handoff.boardWidthMm + 10, Number(data.cavityWidthMm) || localSynth.nextSpec.cavityWidthMm),
          cavityHeightMm: Math.max(handoff.tallestPartMm + 16, Number(data.cavityHeightMm) || localSynth.nextSpec.cavityHeightMm),
          wallThicknessMm: Number(data.wallThicknessMm) || localSynth.nextSpec.wallThicknessMm,
          cornerRadiusMm: Number(data.cornerRadiusMm) || localSynth.nextSpec.cornerRadiusMm,
          standoffHeightMm: Number(data.standoffHeightMm) || localSynth.nextSpec.standoffHeightMm,
          lidType: (data.lidType as McadLidType) || localSynth.nextSpec.lidType,
          ventPattern: (data.ventPattern as McadVentPattern) || localSynth.nextSpec.ventPattern,
          filamentMaterial: (data.filamentMaterial as FilamentMaterial) || localSynth.nextSpec.filamentMaterial,
          filamentColor: data.filamentColor || localSynth.nextSpec.filamentColor,
        });
        const rat = isAr ? data.rationaleAr || localSynth.rationaleAr : data.rationaleEn || localSynth.rationaleEn;
        setMcadRationale(rat);
        setStatusBanner(rat);
      } else {
        onChangeMcadSpec(localSynth.nextSpec);
        const rat = isAr ? localSynth.rationaleAr : localSynth.rationaleEn;
        setMcadRationale(rat);
        setStatusBanner(rat);
      }
      setFitCheckedNonce((n) => n + 1);
    } catch {
      onChangeMcadSpec(localSynth.nextSpec);
      const rat = isAr ? localSynth.rationaleAr : localSynth.rationaleEn;
      setMcadRationale(rat);
      setStatusBanner(rat);
    } finally {
      setCoopAiBusy(false);
    }
  };

  const handleAddCutout = (type: McadCutoutType) => {
    const def = CUTOUT_TYPES.find((c) => c.type === type)!;
    const newCut: McadCutoutSpec = {
      id: `cut_${Date.now().toString(36)}`,
      type,
      label: def.label,
      face: def.defaultFace,
      offsetU: 0,
      offsetV: 0,
    };
    onChangeMcadSpec({
      ...mcadSpec,
      cutouts: [...mcadSpec.cutouts, newCut],
    });
    setSelectedCutoutId(newCut.id);
  };

  const handleExportStl = () => {
    if (!mcadGroupRef.current) return;
    const slug = mcadSpec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const tris = downloadStlFile(`${slug || 'circuitforge-shell'}.stl`, mcadGroupRef.current, 10);
    setStatusBanner(
      isAr
        ? `تم تصدير ملف .STL بنجاح (${tris.toLocaleString()} مثلث — جاهز لـ Cura / PrusaSlicer).`
        : `Exported ${tris.toLocaleString()} triangles to .STL (Cura / PrusaSlicer ready).`
    );
  };

  const handleExportDxf = () => {
    const handoff = ecadHandoff ?? analyzeCircuitForMcad(project, snapshot);
    const dxf = exportMcad2dDxf(mcadSpec, handoff);
    const slug = mcadSpec.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    downloadDxfFile(`${slug || 'circuitforge-shell'}-2d.dxf`, dxf);
    setStatusBanner(
      isAr
        ? 'تم تصدير مخطط AutoCAD ثنائي الأبعاد (.DXF) للقص بالليزر وCNC.'
        : 'Exported 2D AutoCAD .DXF (BASE_OUTLINE, LID_OUTLINE, PORT_CUTOUTS, MOUNT_HOLES).'
    );
  };

  const handleAutoFix = () => {
    const fixed = autoAdjustMcadToCircuit(mcadSpec, project);
    onChangeMcadSpec(fixed);
    setFitCheckedNonce((n) => n + 1);
    setStatusBanner(
      isAr
        ? 'تم تعديل أبعاد الهيكل وفتح منافذ USB والحساسات تلقائياً بنسبة توافق 100%.'
        : 'Auto-resized enclosure bay and aligned all hardware cutouts to 100% fit.'
    );
  };

  const selectedCutout = mcadSpec.cutouts.find((c) => c.id === selectedCutoutId) ?? null;

  return (
    <div className="w-full h-full flex flex-col lg:flex-row studio-inset text-[var(--text-primary)] overflow-hidden">
      {/* Standalone Interactive Three.js AutoCAD / Mechanical Viewport */}
      <div
        className="relative flex-1 min-h-[320px] overflow-hidden bg-[var(--bg-viewport)]"
        style={{ backgroundColor: viewportBgHex }}
      >
        <div ref={viewportRef} className="w-full h-full touch-none" />

        {/* Compact Top Floating CAD Toolbar (zero backdrop-blur) */}
        <div className="pointer-events-none absolute top-2.5 inset-x-2.5 z-20 flex flex-col gap-1.5 items-start">
          <div className="pointer-events-auto max-w-full overflow-x-auto no-scrollbar flex items-center gap-1 rounded-xl studio-surface border border-[var(--border-subtle)] p-1 shadow-xl">
            <button
              type="button"
              onClick={() => setHudCompact((v) => !v)}
              className="px-2 py-1 text-[11px] font-semibold text-[var(--accent-primary)] whitespace-nowrap flex items-center gap-1"
            >
              <Box className="w-3.5 h-3.5" />
              <span>{isAr ? 'استوديو MCAD CAD' : 'Pro CAD MCAD'}</span>
            </button>
            {(
              [
                ['rover_4wd', isAr ? 'روفر 4WD' : '4WD Rover'],
                ['quadcopter_x', isAr ? 'درون X-Frame' : 'Quad X'],
                ['snap_box', isAr ? 'صندوق' : 'Enclosure'],
                ['robot_arm_4dof', isAr ? 'ذراع 4-DOF' : '4-DOF Arm'],
                ['rocket', isAr ? 'صاروخ' : 'Rocket'],
                ['rov_sub', isAr ? 'غواصة' : 'ROV Sub'],
                ['weather_station', isAr ? 'محطة طقس' : 'Weather'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectPreset(id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap transition-colors ${
                  mcadSpec.presetId === id
                    ? 'studio-accent-btn font-semibold'
                    : 'studio-elevated border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!hudCompact && (
            <div className="pointer-events-auto flex items-center gap-1.5 w-full max-w-xl rounded-xl studio-surface border border-[var(--border-subtle)] p-1.5 shadow-xl">
              <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mx-1" />
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleGenerateAiMcad();
                }}
                placeholder={
                  isAr
                    ? 'صِف أي هيكل بالذكاء الاصطناعي (صاروخ، غواصة، سيارة F1)...'
                    : 'AI Generative MCAD (Rocket, ROV Submarine, F1 Car, Weather Station)...'
                }
                className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:outline-none min-w-0"
              />
              <button
                type="button"
                onClick={() => void handleToggleVoicePrompt()}
                title={isAr ? 'وصف صوتي' : 'Voice prompt'}
                className={`p-1.5 rounded-lg border ${
                  recording
                    ? 'bg-red-500/20 border-red-500 text-red-500'
                    : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {recording ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                disabled={aiLoading || !aiPrompt.trim()}
                onClick={() => void handleGenerateAiMcad()}
                className="px-2.5 py-1 rounded-lg studio-accent-btn text-xs font-semibold whitespace-nowrap disabled:opacity-40"
              >
                {aiLoading ? (isAr ? 'توليد...' : 'Building...') : isAr ? 'توليد 3D' : 'Generate'}
              </button>
            </div>
          )}

          {/* Live CAD Telemetry & Caliper Readouts */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
            {caliperMode && (
              <div className="rounded-lg studio-surface border border-amber-500/50 px-2.5 py-1 text-[11px] font-mono-tech text-amber-500 flex items-center gap-2">
                <Ruler className="w-3.5 h-3.5" />
                {caliperStats ? (
                  <span>
                    {fmtDim(caliperStats.distMm, unit)} (ΔX:{fmtDim(caliperStats.dxMm, unit)} ΔY:{fmtDim(caliperStats.dyMm, unit)} ΔZ:{fmtDim(caliperStats.dzMm, unit)})
                  </span>
                ) : (
                  <span>
                    {caliperPoints.length === 0
                      ? isAr
                        ? 'انقر نقطتين على النموذج للقياس'
                        : `Click 2 points on mesh to measure (${unit})`
                      : isAr
                      ? 'انقر النقطة الثانية...'
                      : 'Click 2nd point...'}
                  </span>
                )}
                {caliperPoints.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCaliperPoints([])}
                    className="text-[10px] underline text-[var(--accent-primary)]"
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
              </div>
            )}

            {selectedPart && !caliperMode && (
              <div className="rounded-lg studio-surface border border-cyan-500/40 px-2.5 py-1 text-[11px] text-[var(--text-primary)]">
                {selectedPart.label} · {mcadSpec.filamentMaterial} ({fmtDim(mcadSpec.wallThicknessMm, unit)} wall)
              </div>
            )}

            {selectedCutout && !caliperMode && (
              <div className="rounded-lg studio-surface border border-cyan-400/60 px-2.5 py-1 text-[11px] text-[var(--text-primary)]">
                {selectedCutout.label} ({selectedCutout.face}) — {isAr ? 'اسحب المنفذ على الوجه لتغيير موضعه' : 'Drag port directly on 3D face'}
              </div>
            )}

            {statusBanner && (
              <div className="rounded-lg studio-surface border border-emerald-500/40 px-2.5 py-1 text-[11px] text-emerald-500 max-w-xl">
                {statusBanner}
              </div>
            )}
          </div>
        </div>

        {/* Right-Edge AutoCAD ViewCube & CAD Tool Strip */}
        <div className="pointer-events-none absolute top-16 right-2.5 z-20 flex flex-col gap-1.5 items-end">
          <div className="pointer-events-auto rounded-xl studio-surface border border-[var(--border-subtle)] p-1 flex flex-col gap-1 shadow-xl">
            <button
              type="button"
              onClick={handleToggleProjMode}
              title={isAr ? 'تبديل المنظور / المسقط الهندسي' : 'Toggle Perspective vs Orthographic CAD Camera'}
              className={`px-2 py-1 rounded text-[10px] font-mono-tech uppercase font-bold flex items-center justify-center gap-1 ${
                projMode === 'ortho' ? 'bg-amber-500 text-slate-950' : 'studio-accent-btn'
              }`}
            >
              <Camera className="w-3 h-3" />
              <span>{projMode === 'ortho' ? 'ORTHO' : 'PERSP'}</span>
            </button>
            <button
              type="button"
              onClick={() => setUnit((u) => (u === 'mm' ? 'in' : 'mm'))}
              title={isAr ? 'وحدة القياس mm / inch' : 'Toggle CAD Units (mm / in)'}
              className="px-2 py-0.5 rounded text-[10px] font-mono-tech uppercase font-bold studio-elevated border border-[var(--border-subtle)] text-[var(--text-primary)]"
            >
              UNIT: {unit.toUpperCase()}
            </button>
            <div className="h-px bg-[var(--border-subtle)] my-0.5" />
            {(['iso', 'top', 'front', 'right', 'back', 'fit'] as McadCamPreset[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => applyCameraPreset(p)}
                className={`px-2 py-1 rounded text-[10px] font-mono-tech uppercase font-bold ${
                  activeCamPreset === p
                    ? 'studio-accent-btn'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] studio-elevated'
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto rounded-xl studio-surface border border-[var(--border-subtle)] p-1 flex flex-col gap-1 shadow-xl">
            <button
              type="button"
              onClick={() => {
                setCaliperMode((v) => !v);
                setCaliperPoints([]);
              }}
              title={isAr ? 'أداة القياس 3D' : '3D Caliper Ruler'}
              className={`p-1.5 rounded-lg ${
                caliperMode ? 'bg-amber-500 text-slate-950' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Ruler className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTurntable((v) => !v)}
              title={isAr ? 'تدوير تلقائي للعرض' : 'Turntable Spin'}
              className={`p-1.5 rounded-lg ${
                turntable ? 'studio-accent-btn' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeMcadSpec({ ...mcadSpec, showCircuitInside: !mcadSpec.showCircuitInside })
              }
              title={isAr ? 'إظهار الدائرة داخل الهيكل' : 'Show Active Circuit Envelope Inside'}
              className={`p-1.5 studio-ui-radius-sm ${
                mcadSpec.showCircuitInside !== false
                  ? 'studio-accent-btn'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Cpu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangeMcadSpec({ ...mcadSpec, xrayMode: !mcadSpec.xrayMode })}
              title={isAr ? 'أشعة X' : 'X-Ray Shell'}
              className={`p-1.5 studio-ui-radius-sm ${
                mcadSpec.xrayMode
                  ? 'studio-accent-btn'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Eye className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom Floating Mounting, CAD Telemetry & Export Dock */}
        <div className="pointer-events-none absolute bottom-2.5 inset-x-3 z-20 flex flex-col items-center gap-1.5">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] px-3 py-1.5 shadow-2xl">
            <div className="hidden sm:flex items-center gap-2 pr-2 border-r border-[var(--border-subtle)] font-mono-tech text-[11px] text-[var(--text-secondary)]">
              <span>
                {fmtDim(cadMassStats.outerL, unit)} × {fmtDim(cadMassStats.outerW, unit)} × {fmtDim(cadMassStats.outerH, unit)}
              </span>
              <span>·</span>
              <span className="text-[var(--accent-primary)] font-semibold">{cadMassStats.grams}g</span>
              <span>·</span>
              <span>~{cadMassStats.printTime}</span>
            </div>

            {isMountedToCircuit ? (
              <button
                type="button"
                onClick={onUnmountFromCircuit}
                className="px-3 py-1.5 studio-ui-radius-sm bg-amber-500/20 border border-amber-500/50 text-amber-600 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Link2Off className="w-3.5 h-3.5" />
                <span>{isAr ? 'فك تركيب الهيكل' : 'Unmount'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onMountToCircuit}
                className="px-3 py-1.5 studio-ui-radius-sm studio-accent-btn text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:opacity-90"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'تركيب على الدائرة' : 'Mount on Circuit'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportStl}
              className="px-3 py-1.5 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>.STL</span>
            </button>

            <button
              type="button"
              onClick={handleExportDxf}
              className="px-3 py-1.5 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap hover:border-[var(--accent-primary)]"
            >
              <FileCode2 className="w-3.5 h-3.5 text-amber-500" />
              <span>AutoCAD .DXF</span>
            </button>
          </div>
        </div>
      </div>

      {/* Right MCAD Pro CAD Sidebar: Dual Cooperating AI + Layers + Sectioning + Parametric Specs */}
      <aside className="w-full lg:w-96 shrink-0 studio-surface border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] p-3.5 overflow-y-auto flex flex-col gap-3">
        {/* Dual Cooperating AI System: ECAD AI -> MCAD AI Pipeline */}
        <div className="studio-ui-radius-md studio-inset border border-[var(--accent-primary)]/40 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold flex items-center gap-1.5 text-[var(--accent-primary)]">
              <ArrowRightLeft className="w-3.5 h-3.5" />
              {isAr ? 'الذكاء التعاوني: ECAD AI ⇄ MCAD AI' : 'Dual AI: ECAD AI ⇄ MCAD AI'}
            </span>
            <span className="text-[10px] font-mono-tech px-1.5 py-0.5 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)]">
              2-Stage Sync
            </span>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-snug">
            {isAr
              ? 'يقوم ECAD AI بتحليل أبعاد الدائرة والمنافذ والحرارة ثم يرسلها إلى MCAD AI لتصميم الهيكل بدقة.'
              : 'ECAD AI scans PCB size, ports & thermal watts, then transmits engineering specs to MCAD AI to synthesize the enclosure.'}
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={handleRunEcadAnalysis}
              className="py-1.5 px-2 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-semibold flex items-center justify-center gap-1"
            >
              <Cpu className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{isAr ? '1. تحليل ECAD AI' : '1. Analyze ECAD'}</span>
            </button>
            <button
              type="button"
              disabled={coopAiBusy}
              onClick={() => void handleRunCoopEcadToMcad()}
              className="py-1.5 px-2 studio-ui-radius-sm studio-accent-btn text-[11px] font-semibold flex items-center justify-center gap-1 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {coopAiBusy
                  ? isAr
                    ? 'تصميم...'
                    : 'Designing...'
                  : isAr
                  ? '2. تصميم MCAD AI'
                  : '2. Build MCAD'}
              </span>
            </button>
          </div>

          {ecadHandoff && (
            <div className="studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] p-2 text-[10.5px] space-y-1">
              <div className="flex items-center justify-between font-mono-tech font-semibold">
                <span className="text-[var(--accent-primary)]">ECAD → MCAD Handoff</span>
                <span
                  className={
                    ecadHandoff.thermalRisk === 'high'
                      ? 'text-red-500'
                      : ecadHandoff.thermalRisk === 'moderate'
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  }
                >
                  {ecadHandoff.powerBudgetW}W · {ecadHandoff.thermalRisk.toUpperCase()}
                </span>
              </div>
              <div className="text-[var(--text-secondary)]">
                {ecadHandoff.boardLengthMm}×{ecadHandoff.boardWidthMm}mm · Max H: {ecadHandoff.tallestPartMm}mm ({ecadHandoff.tallestPartName})
              </div>
              <div className="flex flex-wrap gap-1 pt-0.5">
                {ecadHandoff.detectedPorts.map((p) => (
                  <span
                    key={p.cutoutType}
                    className="px-1.5 py-0.5 rounded studio-elevated border border-[var(--border-subtle)] text-[9.5px] font-mono-tech"
                  >
                    {p.label} ({p.recommendedFace})
                  </span>
                ))}
              </div>
            </div>
          )}

          {mcadRationale && (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-2 py-1.5 text-[10.5px] text-emerald-700 dark:text-emerald-300">
              {mcadRationale}
            </div>
          )}
        </div>

        {/* CAD Layer Manager */}
        <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex flex-col gap-2">
          <span className="text-xs font-semibold flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            {isAr ? 'إدارة طبقات CAD' : 'CAD Layer Manager'}
          </span>
          <div className="grid grid-cols-5 gap-1">
            {(
              [
                ['base', isAr ? 'القاعدة' : 'Base'],
                ['lid', isAr ? 'الغطاء' : 'Lid'],
                ['standoffs', isAr ? 'القواعد' : 'M3'],
                ['cutouts', isAr ? 'المنافذ' : 'Ports'],
                ['pcb', 'PCB'],
              ] as const
            ).map(([k, lbl]) => {
              const on = layers[k] !== false;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => handleToggleLayer(k)}
                  className={`py-1 px-1 rounded-md text-[10px] font-semibold border flex flex-col items-center gap-0.5 transition-colors ${
                    on
                      ? 'studio-accent-btn border-transparent'
                      : 'studio-elevated border-[var(--border-subtle)] opacity-55'
                  }`}
                >
                  {on ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  <span>{lbl}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Lid, Cross-Section Clipping & Explode Controls */}
        <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex flex-col gap-2.5">
          <span className="text-xs font-semibold flex items-center gap-1.5">
            <Scissors className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            {isAr ? 'التجميع، الغطاء والقطع العرضي' : 'Assembly, Lid Type & Section'}
          </span>

          <div className="grid grid-cols-3 gap-1">
            {(['hinged', 'snap', 'screw'] as McadLidType[]).map((lt) => (
              <button
                key={lt}
                type="button"
                onClick={() => onChangeMcadSpec({ ...mcadSpec, lidType: lt })}
                className={`py-1 rounded-md text-[10px] font-mono-tech font-semibold uppercase border ${
                  (mcadSpec.lidType ?? 'hinged') === lt
                    ? 'studio-accent-btn border-transparent'
                    : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {lt}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(['none', 'slots', 'hex'] as McadVentPattern[]).map((vp) => (
              <button
                key={vp}
                type="button"
                onClick={() => onChangeMcadSpec({ ...mcadSpec, ventPattern: vp })}
                className={`py-1 rounded-md text-[10px] font-mono-tech font-semibold uppercase border ${
                  (mcadSpec.ventPattern ?? 'none') === vp
                    ? 'studio-accent-btn border-transparent'
                    : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                Vent: {vp}
              </button>
            ))}
          </div>

          <label className="flex flex-col gap-1 text-[11px]">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>{isAr ? 'فتح / رفع الغطاء' : 'Lid Open / Lift'}</span>
              <span className="font-mono-tech text-[var(--accent-primary)]">{mcadSpec.lidOpenDeg ?? 0}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={115}
              step={5}
              value={mcadSpec.lidOpenDeg ?? 0}
              onChange={(e) => onChangeMcadSpec({ ...mcadSpec, lidOpenDeg: Number(e.target.value) })}
              className="accent-[var(--accent-primary)] h-1.5"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px]">
            <div className="flex justify-between text-[var(--text-secondary)]">
              <span>{isAr ? 'العرض المفكك (Exploded View)' : 'Exploded Assembly'}</span>
              <span className="font-mono-tech text-amber-500">{Math.round(mcadSpec.explodedFactor * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={mcadSpec.explodedFactor}
              onChange={(e) => onChangeMcadSpec({ ...mcadSpec, explodedFactor: Number(e.target.value) })}
              className="accent-amber-500 h-1.5"
            />
          </label>

          {/* 3D Cross-Section Clipping Plane */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
              <span>{isAr ? 'قطع عرضي فوري (Section)' : 'Cross-Section Slice'}</span>
              <div className="flex gap-1">
                {(['none', 'x', 'y', 'z'] as const).map((ax) => (
                  <button
                    key={ax}
                    type="button"
                    onClick={() => onChangeMcadSpec({ ...mcadSpec, clipAxis: ax })}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tech uppercase ${
                      (mcadSpec.clipAxis ?? 'none') === ax
                        ? 'studio-accent-btn font-bold'
                        : 'studio-elevated text-[var(--text-secondary)]'
                    }`}
                  >
                    {ax}
                  </button>
                ))}
              </div>
            </div>
            {(mcadSpec.clipAxis ?? 'none') !== 'none' && (
              <input
                type="range"
                min={-95}
                max={95}
                step={5}
                value={mcadSpec.clipOffsetPct ?? 0}
                onChange={(e) => onChangeMcadSpec({ ...mcadSpec, clipOffsetPct: Number(e.target.value) })}
                className="w-full accent-[var(--accent-primary)] h-1.5"
              />
            )}
          </div>
        </div>

        {/* Interactive Hardware Cutout Ports Manager */}
        <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">
              {isAr ? 'فتحات المنافذ والحساسات (اسحب في 3D)' : 'Port Cutouts (Drag in 3D)'}
            </span>
            <span className="text-[10px] font-mono-tech text-[var(--accent-primary)]">{mcadSpec.cutouts.length}</span>
          </div>

          <div className="flex flex-wrap gap-1">
            {CUTOUT_TYPES.map((ct) => (
              <button
                key={ct.type}
                type="button"
                onClick={() => handleAddCutout(ct.type)}
                className="px-2 py-1 rounded-md studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[10px] flex items-center gap-1"
              >
                <Plus className="w-2.5 h-2.5 text-[var(--accent-primary)]" />
                <span>{ct.label}</span>
              </button>
            ))}
          </div>

          {mcadSpec.cutouts.length > 0 && (
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {mcadSpec.cutouts.map((c) => {
                const isSel = selectedCutoutId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCutoutId(c.id)}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-[11px] cursor-pointer ${
                      isSel
                        ? 'studio-surface border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40'
                        : 'studio-elevated border-[var(--border-subtle)]'
                    }`}
                  >
                    <span className="truncate font-medium">{c.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <select
                        value={c.face}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          onChangeMcadSpec({
                            ...mcadSpec,
                            cutouts: mcadSpec.cutouts.map((item) =>
                              item.id === c.id
                                ? { ...item, face: e.target.value as McadCutoutSpec['face'], offsetU: 0, offsetV: 0 }
                                : item
                            ),
                          })
                        }
                        className="studio-inset border border-[var(--border-subtle)] rounded px-1 py-0.5 text-[10px] font-mono-tech"
                      >
                        <option value="front">front</option>
                        <option value="back">back</option>
                        <option value="left">left</option>
                        <option value="right">right</option>
                        <option value="top">top</option>
                      </select>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onChangeMcadSpec({
                            ...mcadSpec,
                            cutouts: mcadSpec.cutouts.filter((item) => item.id !== c.id),
                          });
                          if (selectedCutoutId === c.id) setSelectedCutoutId(null);
                        }}
                        className="opacity-65 hover:text-red-500 hover:opacity-100"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Fit-Checker Diagnostic Card */}
        <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span>{isAr ? 'فحص ملاءمة الدائرة' : 'Circuit Fit Checker'}</span>
            </div>
            <span
              className={`font-mono-tech text-xs font-bold ${
                fitReport.compatibilityPct >= 90
                  ? 'text-emerald-500'
                  : fitReport.compatibilityPct >= 65
                  ? 'text-amber-500'
                  : 'text-red-500'
              }`}
            >
              {fitReport.compatibilityPct}%
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono-tech text-center">
            <div className="rounded-lg studio-surface border border-[var(--border-subtle)] p-1.5">
              <div className="text-[var(--text-secondary)] text-[10px]">{isAr ? 'طول الدائرة' : 'PCB Len'}</div>
              <div>{fmtDim(fitReport.boardLengthMm, unit)}</div>
            </div>
            <div className="rounded-lg studio-surface border border-[var(--border-subtle)] p-1.5">
              <div className="text-[var(--text-secondary)] text-[10px]">{isAr ? 'العرض' : 'Width'}</div>
              <div>{fmtDim(fitReport.boardWidthMm, unit)}</div>
            </div>
            <div className="rounded-lg studio-surface border border-[var(--border-subtle)] p-1.5">
              <div className="text-[var(--text-secondary)] text-[10px]">{isAr ? 'أعلى قطعة' : 'Tallest'}</div>
              <div className="text-amber-500">{fmtDim(fitReport.tallestPartMm, unit)}</div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            {fitReport.issues.map((issue) => (
              <div
                key={issue.id}
                className={`rounded-lg border p-2 text-[11px] flex items-start gap-2 ${
                  issue.severity === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                    : issue.severity === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-500'
                    : 'bg-red-500/10 border-red-500/40 text-red-500'
                }`}
              >
                {issue.severity === 'ok' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-semibold">{isAr ? issue.titleAr : issue.titleEn}</div>
                  <div className="opacity-85 mt-0.5 leading-snug">{isAr ? issue.detailAr : issue.detailEn}</div>
                </div>
              </div>
            ))}
          </div>

          {fitReport.canAutoFix && (
            <button
              type="button"
              onClick={handleAutoFix}
              className="w-full py-2 px-3 studio-ui-radius-sm studio-accent-btn text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90"
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>{isAr ? 'مواءمة تلقائية 100%' : 'Auto-Align All Cutouts & Fit (100%)'}</span>
            </button>
          )}
        </div>

        {/* Parametric Dimensions, Fillet, Standoffs & Filament */}
        <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex flex-col gap-3">
          <span className="text-xs font-semibold flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            {isAr ? 'الأبعاد والطباعة والمواد' : 'Parametric CAD & Filament'}
          </span>

          <div className="grid grid-cols-4 gap-1">
            {(['PLA', 'PETG', 'ABS', 'CARBON_FIBER'] as FilamentMaterial[]).map((mat) => (
              <button
                key={mat}
                type="button"
                onClick={() => onChangeMcadSpec({ ...mcadSpec, filamentMaterial: mat })}
                className={`py-1 rounded-md text-[10px] font-mono-tech font-semibold border ${
                  mcadSpec.filamentMaterial === mat
                    ? 'studio-accent-btn border-transparent'
                    : 'studio-elevated border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {mat === 'CARBON_FIBER' ? 'CF-PETG' : mat}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {FILAMENT_SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => onChangeMcadSpec({ ...mcadSpec, filamentColor: hex })}
                className={`w-6 h-6 rounded-full border-2 ${
                  mcadSpec.filamentColor.toUpperCase() === hex
                    ? 'border-[var(--text-primary)] ring-2 ring-[var(--accent-primary)] scale-110'
                    : 'border-[var(--border-subtle)]'
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Color ${hex}`}
              />
            ))}
          </div>

          {(
            [
              ['cavityLengthMm', isAr ? 'الطول الداخلي' : 'Cavity Length', 80, 280, 2, mcadSpec.cavityLengthMm],
              ['cavityWidthMm', isAr ? 'العرض الداخلي' : 'Cavity Width', 60, 220, 2, mcadSpec.cavityWidthMm],
              ['cavityHeightMm', isAr ? 'الارتفاع الداخلي' : 'Cavity Height', 28, 160, 2, mcadSpec.cavityHeightMm],
              ['wallThicknessMm', isAr ? 'سمك الجدار' : 'Wall Thickness', 1.2, 5.0, 0.2, mcadSpec.wallThicknessMm],
              ['cornerRadiusMm', isAr ? 'انحناء الزوايا (Fillet)' : 'Corner Fillet', 1.0, 14.0, 0.5, mcadSpec.cornerRadiusMm ?? 5.5],
              ['standoffHeightMm', isAr ? 'ارتفاع قواعد PCB (M3)' : 'M3 Standoff Height', 2.5, 14.0, 0.5, mcadSpec.standoffHeightMm ?? 5.5],
            ] as const
          ).map(([key, label, min, max, step, val]) => (
            <label key={key} className="flex flex-col gap-1 text-[11px]">
              <div className="flex justify-between text-[var(--text-secondary)]">
                <span>{label}</span>
                <span className="font-mono-tech text-[var(--accent-primary)]">{fmtDim(val, unit)}</span>
              </div>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={val}
                onChange={(e) => onChangeMcadSpec({ ...mcadSpec, [key]: Number(e.target.value) })}
                className="accent-[var(--accent-primary)] h-1.5"
              />
            </label>
          ))}
        </div>
      </aside>
    </div>
  );
};
