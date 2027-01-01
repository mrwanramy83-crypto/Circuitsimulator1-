import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  Camera,
  CheckCircle2,
  Cpu,
  CreditCard,
  Droplets,
  Flame,
  Flag,
  Gamepad2,
  ListChecks,
  Moon,
  Move,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
  Trash2,
  Wind,
  Wrench,
  XCircle,
} from 'lucide-react';
import {
  addArenaGoalZone,
  addArenaObstacle,
  analyzeProjectForArena,
  applyNaturalLanguageArenaCommand,
  applyTrackPreset,
  ArenaTrackPreset,
  ArenaWorldState,
  ProjectVerificationReport,
  removeArenaEntity,
  runProjectVerificationSuite,
  stepArenaPhysics,
} from '../engine/arduinoWorldEngine';
import { CircuitProject, SimulationSnapshot } from '../types/circuit';
import { ColorThemeConfig, StudioTheme } from '../types/studio';
import {
  createBoxBumpTexture,
  createBoxTexture,
  createContactShadowTexture,
  createGreenArenaTexture,
  createWoodBumpTexture,
  createWoodRailTexture,
} from './robotCarLab/robotTextures';
import { buildRobotCar3D, detectSoftwareGl } from './robotics/buildRobotCar3D';

interface AiArena3DViewProps {
  project: CircuitProject;
  snapshot: SimulationSnapshot;
  simRunning: boolean;
  lang?: 'en' | 'ar';
  studioTheme?: StudioTheme;
  customColors?: ColorThemeConfig;
  onUpdateSensorProps: (compId: string, patch: Record<string, unknown>) => void;
  onExitArena?: () => void;
}

type ArenaCamMode = 'follow' | 'fpv' | 'top' | 'orbit';
type ArenaToolMode = 'drag' | 'add_obs' | 'add_moving' | 'add_goal' | 'delete';
type ArenaRightTab = 'tests' | 'io' | 'ai';

interface AiArenaCoachResponse {
  summary?: string;
  diagnosis?: string;
  fixSteps?: string[];
  trackPreset?: ArenaTrackPreset;
  addObstacles?: number;
  movingObstacles?: boolean;
  addGoal?: boolean;
  nightMode?: boolean;
  lux?: number;
  tempC?: number;
  gasLevelPct?: number;
  soilMoisturePct?: number;
  fireActive?: boolean;
  pirMotionActive?: boolean;
}

export const AiArena3DView: React.FC<AiArena3DViewProps> = ({
  project,
  snapshot,
  simRunning,
  lang = 'en',
  studioTheme,
  customColors,
  onUpdateSensorProps,
  onExitArena,
}) => {
  const isAr = lang === 'ar';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const [camMode, setCamMode] = useState<ArenaCamMode>('follow');
  const [toolMode, setToolMode] = useState<ArenaToolMode>('drag');
  const [rightTab, setRightTab] = useState<ArenaRightTab>('tests');
  const [promptInput, setPromptInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [coachFeedback, setCoachFeedback] = useState<{
    summary: string;
    diagnosis: string;
    fixSteps: string[];
  } | null>(null);
  const [lastVerifyTs, setLastVerifyTs] = useState<number>(Date.now());
  const [world, setWorld] = useState<ArenaWorldState>(() => analyzeProjectForArena(project));

  const worldRef = useRef(world);
  worldRef.current = world;
  const projectRef = useRef(project);
  projectRef.current = project;
  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;
  const camModeRef = useRef(camMode);
  camModeRef.current = camMode;
  const toolModeRef = useRef(toolMode);
  toolModeRef.current = toolMode;
  const simRunningRef = useRef(simRunning);
  simRunningRef.current = simRunning;

  void studioTheme;
  const isLightTheme =
    typeof document !== 'undefined' && document.documentElement.dataset.themeMode === 'light';
  const viewportBgHex = customColors?.viewportBgHex ?? (isLightTheme ? '#DBE5F1' : '#090B0F');
  const gridLineHex = customColors?.gridLineHex ?? (isLightTheme ? '#94A3B8' : '#1B3B44');
  const accentHex = customColors?.accentHex ?? '#1FD2E7';
  const panelBgHex = customColors?.panelBgHex ?? (isLightTheme ? '#FFFFFF' : '#12181D');

  const themeRef = useRef({ isLightTheme, viewportBgHex, gridLineHex, accentHex, panelBgHex });
  themeRef.current = { isLightTheme, viewportBgHex, gridLineHex, accentHex, panelBgHex };

  // Re-analyze when structural component types change significantly
  const componentSig = useMemo(
    () => project.components.map((c) => c.type).sort().join(','),
    [project.components]
  );

  useEffect(() => {
    setWorld(analyzeProjectForArena(project));
  }, [componentSig]);

  // Project-Specific Automated Verification Report
  const verificationReport: ProjectVerificationReport = useMemo(
    () => runProjectVerificationSuite(project, snapshot, world),
    [project, snapshot, world, lastVerifyTs]
  );

  // Live MCU Pin Telemetry extraction
  const mcuTelemetry = useMemo(() => {
    const mcu = project.components.find((c) =>
      ['ARDUINO_UNO', 'ARDUINO_NANO', 'ARDUINO_MEGA', 'ARDUINO_LEONARDO', 'ARDUINO_PRO_MINI', 'ESP32', 'ESP8266', 'RPI_PICO'].includes(c.type)
    );
    const mem = mcu ? snapshot.icMemory[mcu.id] : undefined;
    const pins = mem?.mcuPinsOut ?? {};
    const motors = project.components
      .filter((c) => c.type === 'TT_GEAR_MOTOR' || c.type === 'DC_MOTOR')
      .map((m, idx) => ({
        label: `M${idx + 1}`,
        rpm: Math.round(snapshot.actuators[m.id]?.motorRpm ?? 0),
        dir: snapshot.actuators[m.id]?.motorDir ?? 0,
      }));
    const servo = project.components.find((c) => c.type === 'SERVO_MOTOR' || c.type === 'MG996R_SERVO');
    const servoDeg = servo ? snapshot.actuators[servo.id]?.servoAngle : undefined;
    return { mcu, pins, motors, servoDeg };
  }, [project.components, snapshot]);

  // Physics Loop & Live Sensor Feedback
  useEffect(() => {
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      // Step when simulation is running OR user is manually test-driving
      if (!simRunningRef.current && !worldRef.current.manualOverride) return;

      const { nextWorld, sensorPatches } = stepArenaPhysics(
        worldRef.current,
        projectRef.current,
        snapshotRef.current,
        dt
      );
      setWorld(nextWorld);
      for (const patch of sensorPatches) {
        onUpdateSensorProps(patch.compId, patch.props);
      }
    }, 80);
    return () => window.clearInterval(id);
  }, [onUpdateSensorProps]);

  // Keyboard WASD / Arrow Keys for Manual Drive Mode
  const activeKeysRef = useRef<Set<string>>(new Set());
  const syncManualAxesFromKeys = useCallback(() => {
    const keys = activeKeysRef.current;
    const throttle = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const steer = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    setWorld((prev) => ({
      ...prev,
      manualOverride: prev.manualOverride || throttle !== 0 || steer !== 0,
      manualThrottle: throttle,
      manualSteer: steer,
    }));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        if (!activeKeysRef.current.has(k)) {
          activeKeysRef.current.add(k);
          syncManualAxesFromKeys();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (activeKeysRef.current.has(k)) {
        activeKeysRef.current.delete(k);
        syncManualAxesFromKeys();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [syncManualAxesFromKeys]);

  // Three.js Digital Twin Sandbox Renderer
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(themeRef.current.viewportBgHex);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.08, 90);
    camera.position.set(4.6, 4.4, 5.4);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const isSoftwareGl = detectSoftwareGl(renderer);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    scene.fog = new THREE.Fog(themeRef.current.viewportBgHex, 20, 48);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.62;
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.47;
    controls.target.set(0, 0.25, 0);

    // Warm/cool studio 3-point lighting matching RobotCarLab
    const hemi = new THREE.HemisphereLight('#FFFDF7', '#B7C9BE', 0.92);
    const sun = new THREE.DirectionalLight('#FFF6E5', 1.55);
    sun.position.set(7.5, 13.5, 8.0);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 2;
      sun.shadow.camera.far = 36;
      const s = 9.5;
      sun.shadow.camera.left = -s;
      sun.shadow.camera.right = s;
      sun.shadow.camera.top = s;
      sun.shadow.camera.bottom = -s;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    const rimFill = new THREE.DirectionalLight('#D9EFE6', 0.45);
    rimFill.position.set(-8.0, 5.5, -7.0);
    scene.add(hemi, sun, rimFill);

    // Procedural workbench textures from RobotCarLab
    const arenaTex = createGreenArenaTexture(maxAniso);
    const woodTex = createWoodRailTexture(maxAniso);
    const woodBump = createWoodBumpTexture(maxAniso);
    const boxBump = createBoxBumpTexture(maxAniso);
    const shadowTex = createContactShadowTexture();

    // Extended surrounding table plane underneath the cutting mat
    const outerFloorGeo = new THREE.PlaneGeometry(42, 42);
    outerFloorGeo.rotateX(-Math.PI / 2);
    const outerFloorMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.96, metalness: 0 });
    const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
    outerFloor.position.y = -0.08;
    outerFloor.receiveShadow = !isSoftwareGl;
    scene.add(outerFloor);

    // Arena Floor — Green Self-Healing Cutting Mat
    const floorGeo = new THREE.BoxGeometry(10.2, 0.1, 10.2);
    const floorMat = new THREE.MeshStandardMaterial({
      map: arenaTex,
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.02,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.y = -0.05;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(10, 20, themeRef.current.accentHex, themeRef.current.gridLineHex);
    grid.position.y = 0.004;
    if (Array.isArray(grid.material)) {
      grid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.22;
      });
    } else {
      grid.material.transparent = true;
      grid.material.opacity = 0.22;
    }
    gridRef.current = grid;
    scene.add(grid);

    // Beechwood Perimeter Frame Rails with wood grain bump relief
    const wallMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      bumpMap: woodBump,
      bumpScale: 0.025,
      color: 0xffffff,
      roughness: 0.68,
      metalness: 0.03,
    });
    const wallNSGeo = new THREE.BoxGeometry(10.56, 0.42, 0.22);
    const wallEWGeo = new THREE.BoxGeometry(0.22, 0.42, 10.2);
    const wN = new THREE.Mesh(wallNSGeo, wallMat);
    wN.position.set(0, 0.21, -5.19);
    const wS = new THREE.Mesh(wallNSGeo, wallMat);
    wS.position.set(0, 0.21, 5.19);
    const wW = new THREE.Mesh(wallEWGeo, wallMat);
    wW.position.set(-5.19, 0.21, 0);
    const wE = new THREE.Mesh(wallEWGeo, wallMat);
    wE.position.set(5.19, 0.21, 0);
    [wN, wS, wW, wE].forEach((wl) => {
      wl.castShadow = !isSoftwareGl;
      wl.receiveShadow = !isSoftwareGl;
    });
    scene.add(wN, wS, wW, wE);

    // Track Style Visuals (Oval, Figure-8, Slalom, Maze guide)
    const trackMat = new THREE.MeshBasicMaterial({ color: 0x050507, side: THREE.DoubleSide });
    const trackOvalGeo = new THREE.RingGeometry(1.68, 1.92, 64);
    trackOvalGeo.rotateX(-Math.PI / 2);
    const trackOvalMesh = new THREE.Mesh(trackOvalGeo, trackMat);
    trackOvalMesh.position.y = 0.012;
    scene.add(trackOvalMesh);

    const trackFig8Group = new THREE.Group();
    const figGeo = new THREE.RingGeometry(1.28, 1.52, 48);
    figGeo.rotateX(-Math.PI / 2);
    const figL = new THREE.Mesh(figGeo, trackMat);
    figL.position.set(-1.4, 0.012, 0);
    const figR = new THREE.Mesh(figGeo, trackMat);
    figR.position.set(1.4, 0.012, 0);
    trackFig8Group.add(figL, figR);
    scene.add(trackFig8Group);

    const slalomPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 48; i++) {
      const x = -3.4 + (i / 48) * 6.8;
      slalomPts.push(new THREE.Vector3(x, 0.02, Math.sin(x * 1.1) * 0.9));
    }
    const trackSlalomGeo = new THREE.BufferGeometry().setFromPoints(slalomPts);
    const trackSlalomLineMat = new THREE.LineBasicMaterial({ color: 0xf59e0b });
    const trackSlalomLine = new THREE.Line(trackSlalomGeo, trackSlalomLineMat);
    scene.add(trackSlalomLine);

    // Rover Path Trail (Zero-allocation dynamic buffer)
    const MAX_TRAIL = 64;
    const trailPositions = new Float32Array(MAX_TRAIL * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = new THREE.LineBasicMaterial({ color: 0x22d3ee });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    scene.add(trailLine);

    // Composite ESP32 4WD Acrylic Robot Car (ported from RobotCarLab, facing +X forward)
    const robotCar = buildRobotCar3D({
      maxAniso,
      castShadow: !isSoftwareGl,
      receiveShadow: !isSoftwareGl,
      showRadarCone: true,
      scale: 0.62,
      forwardYawOffset: -Math.PI / 2,
      sharedShadowTex: shadowTex,
    });
    const roverGroup = robotCar.root;
    scene.add(roverGroup);

    let prevBotX = worldRef.current.botX;
    let prevBotZ = worldRef.current.botZ;
    let prevBotHeading = worldRef.current.botHeadingRad;

    // Greenhouse Planter & RFID Doorway & Flame Beacon & Gas Cloud
    const soilGeo = new THREE.BoxGeometry(1.6, 0.28, 1.1);
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.95 });
    const soilBox = new THREE.Mesh(soilGeo, soilMat);
    soilBox.position.set(-2.2, 0.14, -2.0);
    soilBox.castShadow = true;
    scene.add(soilBox);

    const doorFrame = new THREE.Group();
    doorFrame.position.set(2.4, 0, -2.3);
    const doorPivot = new THREE.Group();
    doorPivot.position.set(-0.45, 0, 0);
    const doorGeo = new THREE.BoxGeometry(0.9, 1.5, 0.08);
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4, metalness: 0.35 });
    const doorMesh = new THREE.Mesh(doorGeo, doorMat);
    doorMesh.position.set(0.45, 0.75, 0);
    doorPivot.add(doorMesh);
    doorFrame.add(doorPivot);
    scene.add(doorFrame);

    const flameGeo = new THREE.ConeGeometry(0.22, 0.65, 14);
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 });
    const flameMesh = new THREE.Mesh(flameGeo, flameMat);
    flameMesh.position.set(-2.2, 0.58, -2.0);
    scene.add(flameMesh);

    const gasGeo = new THREE.SphereGeometry(0.75, 16, 12);
    const gasMat = new THREE.MeshBasicMaterial({ color: 0xa3e635, transparent: true, opacity: 0.0, wireframe: true });
    const gasCloud = new THREE.Mesh(gasGeo, gasMat);
    gasCloud.position.set(-2.0, 0.6, 1.9);
    scene.add(gasCloud);

    // Traffic Light Mast
    const trafficGroup = new THREE.Group();
    trafficGroup.position.set(2.5, 0, 2.2);
    const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 1.8, 12);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.y = 0.9;
    const lampGeo = new THREE.SphereGeometry(0.16, 16, 12);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.2 });
    const lamp = new THREE.Mesh(lampGeo, lampMat);
    lamp.position.y = 1.85;
    trafficGroup.add(pole, lamp);
    scene.add(trafficGroup);

    // Dynamic Obstacles + Goal Zones Maps
    const obsGroup = new THREE.Group();
    const goalGroup = new THREE.Group();
    scene.add(obsGroup, goalGroup);
    const obsMeshes = new Map<
      string,
      { group: THREE.Group; box: THREE.Mesh; cap?: THREE.Mesh; shadow: THREE.Mesh; tex: THREE.Texture }
    >();
    const goalMeshes = new Map<string, { group: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh }>();

    // Reusable scratch vectors for camera tracking (zero GC allocations per frame)
    const scratchTarget = new THREE.Vector3();
    const scratchCamPos = new THREE.Vector3();

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hitPt = new THREE.Vector3();
    let dragTarget: { kind: 'obs' | 'goal'; id: string } | null = null;

    const getInteractiveId = (obj: THREE.Object3D): { kind: 'obs' | 'goal'; id: string } | null => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (cur.userData?.obsId) return { kind: 'obs', id: cur.userData.obsId as string };
        if (cur.userData?.goalId) return { kind: 'goal', id: cur.userData.goalId as string };
        cur = cur.parent;
      }
      return null;
    };

    const onDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);

      const mode = toolModeRef.current;
      const hits = raycaster.intersectObjects([...obsGroup.children, ...goalGroup.children], true);
      const hitEntity = hits.length > 0 ? getInteractiveId(hits[0].object) : null;

      if (mode === 'delete' && hitEntity) {
        setWorld((prev) => removeArenaEntity(prev, hitEntity.id));
        return;
      }

      if ((mode === 'add_obs' || mode === 'add_moving' || mode === 'add_goal') && raycaster.ray.intersectPlane(floorPlane, hitPt)) {
        const px = Math.max(-4.3, Math.min(4.3, Number(hitPt.x.toFixed(2))));
        const pz = Math.max(-4.3, Math.min(4.3, Number(hitPt.z.toFixed(2))));
        if (mode === 'add_obs') setWorld((prev) => addArenaObstacle(prev, px, pz, false));
        else if (mode === 'add_moving') setWorld((prev) => addArenaObstacle(prev, px, pz, true));
        else setWorld((prev) => addArenaGoalZone(prev, px, pz));
        return;
      }

      if (mode === 'drag' && hitEntity) {
        dragTarget = hitEntity;
        controls.enabled = false;
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!dragTarget) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      if (raycaster.ray.intersectPlane(floorPlane, hitPt)) {
        const nx = Math.max(-4.4, Math.min(4.4, Number(hitPt.x.toFixed(2))));
        const nz = Math.max(-4.4, Math.min(4.4, Number(hitPt.z.toFixed(2))));
        const target = dragTarget;
        setWorld((prev) => {
          if (target.kind === 'obs') {
            return {
              ...prev,
              obstacles: prev.obstacles.map((o) =>
                o.id === target.id ? { ...o, x: nx, z: nz, baseX: nx, baseZ: nz } : o
              ),
            };
          }
          return {
            ...prev,
            goalZones: prev.goalZones.map((g) => (g.id === target.id ? { ...g, x: nx, z: nz, reached: false } : g)),
          };
        });
      }
    };

    const onUp = () => {
      dragTarget = null;
      controls.enabled = true;
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerup', onUp);

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    let rafId = 0;
    let destroyed = false;
    const renderTick = () => {
      if (destroyed) return;
      const w = worldRef.current;
      const snap = snapshotRef.current;
      const t = themeRef.current;
      const isLight = t.isLightTheme || document.documentElement.dataset.themeMode === 'light';

      // Sync night/day & active studio theme background + arena surface
      if (w.nightMode) {
        (scene.background as THREE.Color).setHex(0x030712);
        if (scene.fog instanceof THREE.Fog) scene.fog.color.setHex(0x030712);
        outerFloorMat.color.setHex(0x050a14);
        floorMat.color.setHex(0x475569);
        wallMat.color.setHex(0x475569);
        hemi.intensity = 0.28;
        sun.intensity = 0.3;
        rimFill.intensity = 0.16;
      } else if (isLight) {
        (scene.background as THREE.Color).set('#F6F1E5');
        if (scene.fog instanceof THREE.Fog) scene.fog.color.set('#F6F1E5');
        outerFloorMat.color.set('#EFE8D8');
        floorMat.color.setHex(0xffffff);
        wallMat.color.setHex(0xffffff);
        hemi.intensity = 0.96;
        sun.intensity = 1.55;
        rimFill.intensity = 0.45;
      } else {
        (scene.background as THREE.Color).set(t.viewportBgHex);
        if (scene.fog instanceof THREE.Fog) scene.fog.color.set(t.viewportBgHex);
        outerFloorMat.color.set(t.viewportBgHex).lerp(new THREE.Color('#1E293B'), 0.35);
        floorMat.color.setHex(0xd8efe4);
        wallMat.color.setHex(0xd6c3a5);
        hemi.intensity = 0.88;
        sun.intensity = 1.48;
        rimFill.intensity = 0.45;
      }

      // Sync Composite Robot Car Pose, Wheel Spin, Headlights & Ultrasonic Turret/Cone
      roverGroup.visible =
        w.scenario === 'line_follower' || w.scenario === 'obstacle_rover' || w.scenario === 'traffic_light';
      roverGroup.position.set(w.botX, 0, w.botZ);
      roverGroup.rotation.y = -w.botHeadingRad;

      const dx = w.botX - prevBotX;
      const dz = w.botZ - prevBotZ;
      const fwdDelta = (dx * Math.cos(w.botHeadingRad) + dz * Math.sin(w.botHeadingRad)) / 0.62;
      let turnDelta = w.botHeadingRad - prevBotHeading;
      if (turnDelta > Math.PI) turnDelta -= Math.PI * 2;
      if (turnDelta < -Math.PI) turnDelta += Math.PI * 2;
      robotCar.spinWheels(fwdDelta, turnDelta * 0.45);
      prevBotX = w.botX;
      prevBotZ = w.botZ;
      prevBotHeading = w.botHeadingRad;

      robotCar.setNightLights(w.nightMode);
      robotCar.setSonarReading(w.measuredDistanceCm);
      robotCar.statusLedMat.color.set(w.measuredDistanceCm < 35 ? '#EF4444' : '#10B981');
      robotCar.statusLedMat.emissive.set(w.measuredDistanceCm < 35 ? '#EF4444' : '#10B981');
      if (w.measuredDistanceCm < 50) {
        robotCar.turretGroup.rotation.y = Math.sin(performance.now() * 0.0055) * 0.55;
      } else {
        robotCar.turretGroup.rotation.y *= 0.88;
      }

      // Sync Rover Trail Path
      const pts = w.trailPoints;
      const count = Math.min(MAX_TRAIL, pts.length);
      for (let i = 0; i < count; i++) {
        trailPositions[i * 3] = pts[i].x;
        trailPositions[i * 3 + 1] = 0.03;
        trailPositions[i * 3 + 2] = pts[i].z;
      }
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.setDrawRange(0, count);

      // Sync Track Style floor curves
      trackOvalMesh.visible = w.trackStyle === 'oval';
      trackFig8Group.visible = w.trackStyle === 'figure8';
      trackSlalomLine.visible = w.trackStyle === 'slalom';

      // Sync Scenario Props
      soilBox.visible = w.scenario === 'smart_greenhouse';
      soilMat.color.setHex(w.soilMoisturePct > 55 ? 0x2e1f14 : 0x6b4c35);
      flameMesh.visible = w.flameActive;
      flameMesh.scale.y = 0.8 + Math.sin(performance.now() * 0.02) * 0.25;
      gasCloud.visible = w.gasLevelPct > 25;
      gasMat.opacity = Math.min(0.6, (w.gasLevelPct - 20) / 140);
      gasCloud.rotation.y += 0.012;
      doorFrame.visible = w.scenario === 'rfid_door';
      doorPivot.rotation.y = -w.doorOpenRatio * (Math.PI * 0.48);

      // Sync Traffic Light Color from Circuit LEDs
      const litLed = Object.values(snap.leds).find((l) => l.lit && !l.burnedOut);
      trafficGroup.visible = w.scenario === 'traffic_light';
      lampMat.emissiveIntensity = litLed ? 1.6 : 0.1;

      // Sync Obstacles (corrugated cardboard texture + bump relief + soft contact shadow)
      const activeObsIds = new Set(w.obstacles.map((o) => o.id));
      for (const [id, entry] of obsMeshes.entries()) {
        if (!activeObsIds.has(id)) {
          obsGroup.remove(entry.group);
          entry.box.geometry.dispose();
          (entry.box.material as THREE.Material).dispose();
          entry.shadow.geometry.dispose();
          (entry.shadow.material as THREE.Material).dispose();
          entry.tex.dispose();
          if (entry.cap) {
            entry.cap.geometry.dispose();
            (entry.cap.material as THREE.Material).dispose();
          }
          obsMeshes.delete(id);
        }
      }
      for (const o of w.obstacles) {
        let entry = obsMeshes.get(o.id);
        if (!entry) {
          const g = new THREE.Group();
          g.userData = { obsId: o.id };
          const tex = createBoxTexture(o.color, maxAniso);
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(o.w, o.h, o.d),
            new THREE.MeshStandardMaterial({
              map: tex,
              bumpMap: boxBump,
              bumpScale: 0.022,
              roughness: 0.88,
              metalness: 0.01,
            })
          );
          box.castShadow = !isSoftwareGl;
          box.receiveShadow = !isSoftwareGl;
          box.position.y = o.h / 2;
          g.add(box);

          const shadow = new THREE.Mesh(
            new THREE.PlaneGeometry(o.w + 0.55, o.d + 0.55),
            new THREE.MeshBasicMaterial({
              map: shadowTex,
              transparent: true,
              opacity: 0.52,
              depthWrite: false,
            })
          );
          shadow.rotation.x = -Math.PI / 2;
          shadow.position.y = 0.006;
          g.add(shadow);

          let cap: THREE.Mesh | undefined;
          if (o.moving) {
            cap = new THREE.Mesh(
              new THREE.ConeGeometry(0.12, 0.2, 10),
              new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.8 })
            );
            cap.position.y = o.h + 0.14;
            g.add(cap);
          }
          obsGroup.add(g);
          entry = { group: g, box, cap, shadow, tex };
          obsMeshes.set(o.id, entry);
        }
        entry.group.position.set(o.x, 0, o.z);
      }

      // Sync Goal Zones
      const activeGoalIds = new Set(w.goalZones.map((g) => g.id));
      for (const [id, entry] of goalMeshes.entries()) {
        if (!activeGoalIds.has(id)) {
          goalGroup.remove(entry.group);
          entry.ring.geometry.dispose();
          (entry.ring.material as THREE.Material).dispose();
          entry.beam.geometry.dispose();
          (entry.beam.material as THREE.Material).dispose();
          goalMeshes.delete(id);
        }
      }
      for (const gz of w.goalZones) {
        let entry = goalMeshes.get(gz.id);
        if (!entry) {
          const g = new THREE.Group();
          g.userData = { goalId: gz.id };
          const ringGeo = new THREE.RingGeometry(gz.radius * 0.72, gz.radius, 32);
          ringGeo.rotateX(-Math.PI / 2);
          const ringMat = new THREE.MeshBasicMaterial({
            color: gz.reached ? 0x10b981 : 0x22c55e,
            side: THREE.DoubleSide,
          });
          const ring = new THREE.Mesh(ringGeo, ringMat);
          ring.position.y = 0.018;

          const beamGeo = new THREE.CylinderGeometry(gz.radius * 0.55, gz.radius * 0.65, 0.9, 24, 1, true);
          const beamMat = new THREE.MeshBasicMaterial({
            color: 0x22c55e,
            transparent: true,
            opacity: 0.18,
            side: THREE.DoubleSide,
          });
          const beam = new THREE.Mesh(beamGeo, beamMat);
          beam.position.y = 0.45;
          g.add(ring, beam);
          goalGroup.add(g);
          entry = { group: g, ring, beam };
          goalMeshes.set(gz.id, entry);
        }
        entry.group.position.set(gz.x, 0, gz.z);
        (entry.ring.material as THREE.MeshBasicMaterial).color.setHex(gz.reached ? 0xfacc15 : 0x22c55e);
        (entry.beam.material as THREE.MeshBasicMaterial).color.setHex(gz.reached ? 0xfacc15 : 0x22c55e);
      }

      // Camera Mode Tracking (zero GC allocations)
      const cm = camModeRef.current;
      if (cm === 'follow' && roverGroup.visible && !dragTarget) {
        scratchTarget.set(w.botX, 0.3, w.botZ);
        controls.target.lerp(scratchTarget, 0.12);
        scratchCamPos.set(
          w.botX - Math.cos(w.botHeadingRad) * 2.8,
          2.25,
          w.botZ - Math.sin(w.botHeadingRad) * 2.8
        );
        camera.position.lerp(scratchCamPos, 0.08);
      } else if (cm === 'fpv' && roverGroup.visible) {
        camera.position.set(w.botX, 0.38, w.botZ);
        controls.target.set(
          w.botX + Math.cos(w.botHeadingRad) * 2.4,
          0.26,
          w.botZ + Math.sin(w.botHeadingRad) * 2.4
        );
      } else if (cm === 'top') {
        scratchCamPos.set(0, 10.8, 0.1);
        scratchTarget.set(0, 0, 0);
        camera.position.lerp(scratchCamPos, 0.1);
        controls.target.lerp(scratchTarget, 0.1);
      }

      controls.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderTick);
    };
    rafId = requestAnimationFrame(renderTick);

    return () => {
      destroyed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      robotCar.dispose();
      outerFloorGeo.dispose();
      outerFloorMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      wallNSGeo.dispose();
      wallEWGeo.dispose();
      wallMat.dispose();
      trackOvalGeo.dispose();
      figGeo.dispose();
      trackMat.dispose();
      trackSlalomGeo.dispose();
      trackSlalomLineMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      soilGeo.dispose();
      soilMat.dispose();
      doorGeo.dispose();
      doorMat.dispose();
      flameGeo.dispose();
      flameMat.dispose();
      gasGeo.dispose();
      gasMat.dispose();
      poleGeo.dispose();
      poleMat.dispose();
      lampGeo.dispose();
      lampMat.dispose();
      for (const entry of obsMeshes.values()) {
        entry.box.geometry.dispose();
        (entry.box.material as THREE.Material).dispose();
        entry.shadow.geometry.dispose();
        (entry.shadow.material as THREE.Material).dispose();
        entry.tex.dispose();
        if (entry.cap) {
          entry.cap.geometry.dispose();
          (entry.cap.material as THREE.Material).dispose();
        }
      }
      for (const entry of goalMeshes.values()) {
        entry.ring.geometry.dispose();
        (entry.ring.material as THREE.Material).dispose();
        entry.beam.geometry.dispose();
        (entry.beam.material as THREE.Material).dispose();
      }
      arenaTex.dispose();
      woodTex.dispose();
      woodBump.dispose();
      boxBump.dispose();
      shadowTex.dispose();
      envTarget.dispose();
      gridRef.current?.dispose();
      renderer.dispose();
      sceneRef.current = null;
      gridRef.current = null;
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, []);

  // Sync Arena floor grid colors dynamically when Studio Theme changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (gridRef.current) {
      scene.remove(gridRef.current);
      gridRef.current.dispose();
    }
    const nextGrid = new THREE.GridHelper(10, 20, accentHex, gridLineHex);
    nextGrid.position.y = 0.004;
    if (Array.isArray(nextGrid.material)) {
      nextGrid.material.forEach((m) => {
        m.transparent = true;
        m.opacity = 0.22;
      });
    } else {
      nextGrid.material.transparent = true;
      nextGrid.material.opacity = 0.22;
    }
    gridRef.current = nextGrid;
    scene.add(nextGrid);
  }, [accentHex, gridLineHex]);

  const callAiArenaCoach = async (customPrompt: string) => {
    const q = customPrompt.trim();
    if (!q) return;
    setAiBusy(true);
    setRightTab('ai');

    const failedTests = verificationReport.tests
      .filter((t) => t.status !== 'pass')
      .map((t) => ({ id: t.id, name: t.name, nameAr: t.nameAr, status: t.status, observed: t.observed, hint: t.hint }));

    const projectSummary = `${project.name || 'Arduino Project'} | Components: ${project.components.map((c) => c.type).join(', ')} | Wires: ${project.wires.length} | 5V Rail: ${snapshot.rail5VActive ? 'OK' : 'OFF'}`;

    try {
      const res = await fetch('/api/ai-arena', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: q,
          currentArchetype: world.scenario,
          projectSummary,
          failedTests,
          lang,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as AiArenaCoachResponse;
        setWorld((prev) => {
          let next = { ...prev };
          if (data.trackPreset && ['oval', 'figure8', 'slalom', 'maze'].includes(data.trackPreset)) {
            next = applyTrackPreset(next, data.trackPreset);
          }
          if (typeof data.nightMode === 'boolean') next.nightMode = data.nightMode;
          if (typeof data.lux === 'number') {
            next.ambientLux = data.lux;
            if (data.lux < 80) next.nightMode = true;
          }
          if (typeof data.tempC === 'number') next.ambientTempC = data.tempC;
          if (typeof data.gasLevelPct === 'number') next.gasLevelPct = data.gasLevelPct;
          if (typeof data.soilMoisturePct === 'number') next.soilMoisturePct = data.soilMoisturePct;
          if (typeof data.fireActive === 'boolean') next.flameActive = data.fireActive;
          if (typeof data.pirMotionActive === 'boolean') next.pirMotionActive = data.pirMotionActive;
          const addCount = Math.min(4, Math.max(0, Math.round(data.addObstacles ?? 0)));
          for (let i = 0; i < addCount; i++) {
            next = addArenaObstacle(
              next,
              (Math.random() - 0.5) * 4.5,
              (Math.random() - 0.5) * 4.5,
              Boolean(data.movingObstacles && i === 0)
            );
          }
          if (data.addGoal) {
            next = addArenaGoalZone(next, (Math.random() - 0.5) * 4.5, (Math.random() - 0.5) * 4.5);
          }
          return next;
        });
        setCoachFeedback({
          summary: data.summary ?? 'Arena updated.',
          diagnosis: data.diagnosis ?? '',
          fixSteps: Array.isArray(data.fixSteps) ? data.fixSteps : [],
        });
        setAiBusy(false);
        return;
      }
    } catch {
      // Fallback below
    }

    setWorld((prev) => applyNaturalLanguageArenaCommand(prev, q));
    setCoachFeedback({
      summary: isAr ? 'تم تطبيق التعديل محلياً على الحلبة.' : 'Applied arena scenario adjustment locally.',
      diagnosis:
        failedTests.length > 0
          ? failedTests.map((f) => (isAr ? `${f.nameAr}: ${f.hint}` : `${f.name}: ${f.hint}`)).join(' · ')
          : isAr
            ? 'جميع الاختبارات الأساسية تبدو سليمة.'
            : 'Baseline project tests are passing.',
      fixSteps: failedTests.slice(0, 3).map((f) => f.hint),
    });
    setAiBusy(false);
  };

  const handleSubmitPrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = promptInput.trim();
    if (!q) return;
    setPromptInput('');
    await callAiArenaCoach(q);
  };

  const handleSetManualPad = (throttle: number, steer: number) => {
    setWorld((prev) => ({
      ...prev,
      manualOverride: true,
      manualThrottle: throttle,
      manualSteer: steer,
    }));
  };

  const activeLedCount = Object.values(snapshot.leds).filter((l) => l.lit && !l.burnedOut).length;
  const irBits = [4, 3, 2, 1, 0].map((b) => Boolean((world.irLineMask >> b) & 1));

  return (
    <div
      className="relative w-full h-full bg-[var(--bg-viewport)] text-[var(--text-primary)] overflow-hidden select-none"
      style={{ backgroundColor: viewportBgHex }}
    >
      {/* Three.js Arena Viewport */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top Arena Workbench Header: Track Presets, Interactive 3D Tools, Camera Modes */}
      <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto studio-ui-radius-md studio-surface border border-[var(--border-subtle)] px-3 py-2 shadow-xl flex items-center gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
              <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{world.title}</span>
              <span
                className={`px-1.5 py-0.5 studio-ui-radius-sm text-[10px] font-semibold ${
                  world.manualOverride
                    ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/35'
                    : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35'
                }`}
              >
                {world.manualOverride ? (isAr ? 'قيادة يدوية' : 'Manual WASD') : isAr ? 'كود أردوينو' : 'Auto Firmware'}
              </span>
            </div>
            <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
              {world.subtitle} · {world.obstacles.length} {isAr ? 'عوائق' : 'obstacles'} · {world.goalZones.length}{' '}
              {isAr ? 'أهداف' : 'targets'}
            </div>
          </div>

          {/* Track Preset Switcher */}
          <div className="hidden lg:flex items-center gap-1 rounded-lg studio-inset border border-[var(--border-subtle)] p-0.5">
            {(
              [
                ['oval', isAr ? 'بيضاوي' : 'Oval'],
                ['figure8', isAr ? 'مسار 8' : 'Figure-8'],
                ['slalom', isAr ? 'متعرج' : 'Slalom'],
                ['maze', isAr ? 'متاهة' : 'Maze'],
              ] as const
            ).map(([presetId, label]) => (
              <button
                key={presetId}
                type="button"
                onClick={() => setWorld((w) => applyTrackPreset(w, presetId))}
                className={`px-2 py-1 rounded text-[10px] font-medium transition-colors ${
                  world.trackStyle === presetId
                    ? 'studio-accent-btn font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Tool Mode + Camera Switcher */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {/* Interactive 3D Raycast Tool Bar */}
          <div className="flex items-center gap-1 rounded-xl studio-surface border border-[var(--border-subtle)] p-1 shadow-xl">
            {(
              [
                ['drag', isAr ? 'تحريك' : 'Drag', Move],
                ['add_obs', isAr ? '+ عائق' : '+ Crate', Plus],
                ['add_moving', isAr ? '+ متحرك' : '+ Mover', Bot],
                ['add_goal', isAr ? '+ هدف' : '+ Target', Flag],
                ['delete', isAr ? 'حذف' : 'Delete', Trash2],
              ] as const
            ).map(([id, lbl, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setToolMode(id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors ${
                  toolMode === id
                    ? id === 'delete'
                      ? 'bg-rose-600 text-white font-semibold'
                      : 'studio-accent-btn font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{lbl}</span>
              </button>
            ))}
          </div>

          {/* Camera + Reset + Exit */}
          <div className="flex items-center gap-1 rounded-xl studio-surface border border-[var(--border-subtle)] p-1 shadow-xl">
            {(
              [
                ['follow', isAr ? 'تتبع' : 'Follow'],
                ['fpv', 'FPV'],
                ['top', isAr ? 'علوي' : 'Top'],
                ['orbit', isAr ? 'حر' : 'Orbit'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCamMode(id)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                  camMode === id
                    ? 'studio-accent-btn font-semibold'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
                }`}
              >
                <Camera className="w-3 h-3" />
                {lbl}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setWorld(analyzeProjectForArena(project));
                setCoachFeedback(null);
              }}
              className="px-2 py-1 rounded-lg studio-inset hover:bg-[var(--bg-elevated)] text-[11px] text-[var(--text-primary)] flex items-center gap-1 border border-[var(--border-subtle)]"
              title="Reset Arena"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            {onExitArena && (
              <button
                type="button"
                onClick={onExitArena}
                className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-semibold"
              >
                {isAr ? 'العودة للدائرة' : 'Back to Bench'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Right Interactive Panel: Tabbed (Tests | Live I/O | AI Coach) */}
      <div className="hidden md:flex flex-col gap-2 absolute top-20 right-3 bottom-16 z-20 w-80 pointer-events-none">
        <div className="pointer-events-auto flex flex-col h-full rounded-xl studio-surface border border-[var(--border-subtle)] shadow-2xl overflow-hidden">
          {/* Tab Switcher Header */}
          <div className="grid grid-cols-3 border-b border-[var(--border-subtle)] studio-inset p-1 gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setRightTab('tests')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 ${
                rightTab === 'tests'
                  ? 'studio-accent-btn'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              <span>{isAr ? 'اختبارات' : 'Tests'}</span>
              <span className="font-mono-tech text-[10px] opacity-90">
                {verificationReport.passedCount}/{verificationReport.totalCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('io')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 ${
                rightTab === 'io'
                  ? 'studio-accent-btn'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>{isAr ? 'إشارات I/O' : 'Live I/O'}</span>
            </button>
            <button
              type="button"
              onClick={() => setRightTab('ai')}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 ${
                rightTab === 'ai'
                  ? 'studio-accent-btn'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{isAr ? 'مدرب AI' : 'AI Coach'}</span>
            </button>
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
            {rightTab === 'tests' && (
              <>
                <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)]">
                      {isAr ? 'فحص المشروع التلقائي' : 'Project Verification Score'}
                    </span>
                    <span
                      className={`font-mono-tech text-xs font-bold ${
                        verificationReport.scorePct >= 80
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : verificationReport.scorePct >= 50
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {verificationReport.scorePct}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full studio-elevated border border-[var(--border-subtle)] overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        verificationReport.scorePct >= 80
                          ? 'bg-emerald-500'
                          : verificationReport.scorePct >= 50
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${verificationReport.scorePct}%` }}
                    />
                  </div>
                  <div className="flex items-center gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setLastVerifyTs(Date.now())}
                      className="flex-1 py-1.5 px-2 rounded-lg studio-accent-btn text-[11px] font-semibold flex items-center justify-center gap-1"
                    >
                      <Play className="w-3 h-3" />
                      {isAr ? 'إعادة الاختبار' : 'Run Test Suite'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        callAiArenaCoach(
                          isAr
                            ? 'شخص أسباب فشل الاختبارات واقترح إصلاحات لمشروعي'
                            : 'Diagnose failing verification tests and recommend circuit fixes'
                        )
                      }
                      className="py-1.5 px-2.5 rounded-lg studio-elevated border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--text-primary)] hover:opacity-90 flex items-center gap-1"
                    >
                      <Wrench className="w-3 h-3 text-[var(--accent)]" />
                      {isAr ? 'تشخيص AI' : 'AI Fix'}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {verificationReport.tests.map((tc) => (
                    <div
                      key={tc.id}
                      className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2 space-y-1"
                    >
                      <div className="flex items-start gap-2">
                        {tc.status === 'pass' ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                        ) : tc.status === 'fail' ? (
                          <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                        ) : (
                          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[var(--text-primary)] leading-snug">
                            {isAr ? tc.nameAr : tc.name}
                          </div>
                          <div className="text-[10px] font-mono-tech text-[var(--text-secondary)] mt-0.5">
                            {tc.observed}
                          </div>
                          {tc.status !== 'pass' && (
                            <div className="text-[10px] text-amber-400/90 mt-1 leading-snug">
                              {tc.hint}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}

            {rightTab === 'io' && (
              <>
                <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-[var(--accent)]" />
                      {isAr ? 'حالة التغذية والمستشعرات' : 'Live Physics & Hardware'}
                    </span>
                    <span className={`font-mono-tech text-[10px] font-bold ${snapshot.rail5VActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                      {snapshot.rail5VActive ? '5V OK' : 'NO 5V'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono-tech">
                    <div className="rounded studio-surface px-2 py-1 border border-[var(--border-subtle)]">
                      HC-SR04: <span className="text-[var(--accent-primary)] font-semibold">{world.measuredDistanceCm}cm</span>
                    </div>
                    <div className="rounded studio-surface px-2 py-1 border border-[var(--border-subtle)]">
                      Speed: <span className="text-amber-600 dark:text-amber-400 font-semibold">{world.botSpeedMps}m/s</span>
                    </div>
                    <div className="rounded studio-surface px-2 py-1 border border-[var(--border-subtle)]">
                      Temp: <span className="text-orange-600 dark:text-orange-400 font-semibold">{Math.round(world.ambientTempC)}°C</span>
                    </div>
                    <div className="rounded studio-surface px-2 py-1 border border-[var(--border-subtle)]">
                      Gas: <span className="text-lime-700 dark:text-lime-400 font-semibold">{Math.round(world.gasLevelPct)}%</span>
                    </div>
                    <div className="rounded studio-surface px-2 py-1 border border-[var(--border-subtle)]">
                      Soil: <span className="text-sky-600 dark:text-sky-400 font-semibold">{Math.round(world.soilMoisturePct)}%</span>
                    </div>
                    <div className="rounded studio-surface px-2 py-1 border border-[var(--border-subtle)]">
                      LEDs: <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{activeLedCount}</span>
                      {mcuTelemetry.servoDeg !== undefined && ` · ${Math.round(mcuTelemetry.servoDeg)}°`}
                    </div>
                  </div>
                </div>

                {/* IR 5-Channel Line Visualizer */}
                <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    IR Line Array (0b{world.irLineMask.toString(2).padStart(5, '0')})
                  </div>
                  <div className="grid grid-cols-5 gap-1">
                    {irBits.map((active, i) => (
                      <div
                        key={i}
                        className={`py-1 text-center rounded font-mono-tech text-[10px] border ${
                          active
                            ? 'studio-accent-btn border-transparent font-bold'
                            : 'studio-surface border-[var(--border-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        S{i + 1}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Motors & MCU Pins */}
                {mcuTelemetry.motors.length > 0 && (
                  <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                      {isAr ? 'قنوات المحركات' : 'Motor Channels'}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {mcuTelemetry.motors.map((m) => (
                        <div key={m.label} className="rounded studio-surface px-2 py-1 border border-[var(--border-subtle)] font-mono-tech text-[11px]">
                          {m.label}: <span className="text-[var(--accent)]">{m.rpm} RPM</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1.5">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">
                    {mcuTelemetry.mcu ? `${mcuTelemetry.mcu.type} Pin States` : 'Arduino Pin I/O'}
                  </div>
                  {Object.keys(mcuTelemetry.pins).length === 0 ? (
                    <div className="text-[11px] text-[var(--text-muted)]">
                      {isAr ? 'شغّل المحاكاة أو أضف أردوينو لرؤية حالة البنات.' : 'Run firmware simulation to observe live pin states.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1 font-mono-tech text-[10px]">
                      {Object.entries(mcuTelemetry.pins)
                        .slice(0, 12)
                        .map(([pin, info]) => (
                          <div
                            key={pin}
                            className={`px-1.5 py-1 rounded border flex items-center justify-between ${
                              info.val > 0
                                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                : 'studio-surface border-[var(--border-subtle)] text-[var(--text-muted)]'
                            }`}
                          >
                            <span>{pin}</span>
                            <span>{info.pwm > 0 && info.pwm < 255 ? `${Math.round((info.pwm / 255) * 100)}%` : info.val ? 'HI' : 'LO'}</span>
                          </div>
                        ))}
                    </div>
                  )}
                </div>

                {/* Recent Serial Logs */}
                <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1">
                  <div className="text-[11px] font-semibold text-[var(--text-secondary)]">Serial Monitor</div>
                  <div className="font-mono-tech text-[10px] text-[var(--accent-primary)] space-y-0.5 max-h-20 overflow-y-auto">
                    {snapshot.serialLogs.length === 0
                      ? 'Ready (9600 baud)'
                      : snapshot.serialLogs.slice(-4).map((l, idx) => (
                          <div key={idx} className="truncate">
                            &gt; {l.message}
                          </div>
                        ))}
                  </div>
                </div>
              </>
            )}

            {rightTab === 'ai' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={() =>
                    callAiArenaCoach(
                      isAr
                        ? 'شخص مشروعي بالكامل واقترح سيناريو اختبار مناسب'
                        : 'Diagnose my current Arduino project and build a matching stress-test scenario'
                    )
                  }
                  className="w-full py-2 px-3 rounded-lg studio-accent-btn text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiBusy
                    ? isAr
                      ? 'جاري التحليل...'
                      : 'Analyzing Project...'
                    : isAr
                      ? 'تحليل وتشخيص المشروع بالذكاء الاصطناعي'
                      : 'Diagnose Circuit & Build Test'}
                </button>

                {coachFeedback ? (
                  <div className="space-y-2">
                    <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1">
                      <div className="text-[11px] font-semibold text-[var(--accent)]">
                        {isAr ? 'ملخص البيئة' : 'Scenario Summary'}
                      </div>
                      <div className="text-[11px] text-[var(--text-primary)] leading-relaxed">
                        {coachFeedback.summary}
                      </div>
                    </div>

                    {coachFeedback.diagnosis && (
                      <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1">
                        <div className="text-[11px] font-semibold text-amber-400">
                          {isAr ? 'التشخيص الهندسي' : 'Engineering Diagnosis'}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                          {coachFeedback.diagnosis}
                        </div>
                      </div>
                    )}

                    {coachFeedback.fixSteps.length > 0 && (
                      <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2.5 space-y-1.5">
                        <div className="text-[11px] font-semibold text-emerald-400">
                          {isAr ? 'خطوات التحسين والاختبار' : 'Recommended Steps'}
                        </div>
                        <ol className="list-decimal list-inside space-y-1 text-[11px] text-[var(--text-primary)]">
                          {coachFeedback.fixSteps.map((step, i) => (
                            <li key={i} className="leading-snug">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-3 text-[11px] text-[var(--text-muted)] leading-relaxed">
                    {isAr
                      ? 'اطلب من المساعد الذكي بناء متاهة، إضافة عوائق متحركة، محاكاة حريق أو دخان، أو تشخيص فشل اختبارات دائرتك.'
                      : 'Ask the AI Coach to build a maze, spawn moving obstacles, inject fire/gas/night conditions, or diagnose failing circuit tests.'}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Dock: Manual Drive D-Pad + Interactive Environment Triggers + AI Bar */}
      <div className="absolute bottom-3 left-3 right-3 z-20 flex flex-col lg:flex-row items-stretch lg:items-end justify-between gap-2 pointer-events-none">
        {/* Manual Drive + Environment Triggers */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl studio-surface border border-[var(--border-subtle)] p-2 shadow-xl">
          {/* Manual Drive Toggle & On-Screen D-Pad */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() =>
                setWorld((w) => ({
                  ...w,
                  manualOverride: !w.manualOverride,
                  manualThrottle: 0,
                  manualSteer: 0,
                }))
              }
              className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 ${
                world.manualOverride
                  ? 'bg-amber-500 text-slate-950'
                  : 'studio-inset text-[var(--text-primary)] border border-[var(--border-subtle)]'
              }`}
              title="Toggle Manual WASD Control vs Auto Firmware"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>{world.manualOverride ? 'WASD' : 'Auto'}</span>
            </button>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onPointerDown={() => handleSetManualPad(0, -1)}
                onPointerUp={() => handleSetManualPad(0, 0)}
                onPointerLeave={() => handleSetManualPad(0, 0)}
                className="p-1.5 rounded studio-inset hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                title="Turn Left (A)"
              >
                <ArrowLeft className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={() => handleSetManualPad(1, 0)}
                onPointerUp={() => handleSetManualPad(0, 0)}
                onPointerLeave={() => handleSetManualPad(0, 0)}
                className="p-1.5 rounded studio-inset hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                title="Forward (W)"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={() => handleSetManualPad(-1, 0)}
                onPointerUp={() => handleSetManualPad(0, 0)}
                onPointerLeave={() => handleSetManualPad(0, 0)}
                className="p-1.5 rounded studio-inset hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                title="Reverse (S)"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onPointerDown={() => handleSetManualPad(0, 1)}
                onPointerUp={() => handleSetManualPad(0, 0)}
                onPointerLeave={() => handleSetManualPad(0, 0)}
                className="p-1.5 rounded studio-inset hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)]"
                title="Turn Right (D)"
              >
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Interactive Environment & Sensor Triggers */}
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setWorld((w) => ({ ...w, flameActive: !w.flameActive }))}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                world.flameActive
                  ? 'bg-orange-500 text-slate-950 font-semibold'
                  : 'studio-inset text-[var(--text-primary)] border border-[var(--border-subtle)]'
              }`}
            >
              <Flame className="w-3 h-3" /> {world.flameActive ? (isAr ? 'إطفاء' : 'Extinguish') : isAr ? 'حريق' : 'Fire'}
            </button>
            <button
              type="button"
              onClick={() => setWorld((w) => ({ ...w, nightMode: !w.nightMode }))}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                world.nightMode
                  ? 'bg-indigo-500 text-white font-semibold'
                  : 'studio-inset text-[var(--text-primary)] border border-[var(--border-subtle)]'
              }`}
            >
              {world.nightMode ? <Sun className="w-3 h-3" /> : <Moon className="w-3 h-3" />}
              {world.nightMode ? (isAr ? 'نهار' : 'Day') : isAr ? 'ليل' : 'Night'}
            </button>
            <button
              type="button"
              onClick={() => setWorld((w) => ({ ...w, pirMotionActive: !w.pirMotionActive }))}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                world.pirMotionActive
                  ? 'bg-violet-500 text-white font-semibold'
                  : 'studio-inset text-[var(--text-primary)] border border-[var(--border-subtle)]'
              }`}
            >
              <Radio className="w-3 h-3" /> PIR
            </button>
            <button
              type="button"
              onClick={() => setWorld((w) => ({ ...w, soilMoisturePct: 14 }))}
              className="px-2 py-1 rounded-lg studio-inset text-sky-700 dark:text-sky-400 border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1"
            >
              <Droplets className="w-3 h-3" /> {isAr ? 'تربة جافة' : 'Dry Soil'}
            </button>
            <button
              type="button"
              onClick={() => setWorld((w) => ({ ...w, rfidCardNear: !w.rfidCardNear }))}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                world.rfidCardNear
                  ? 'studio-accent-btn font-semibold'
                  : 'studio-inset text-[var(--text-primary)] border border-[var(--border-subtle)]'
              }`}
            >
              <CreditCard className="w-3 h-3" /> RFID
            </button>
            <label className="hidden sm:flex items-center gap-1.5 px-2 py-1 rounded-lg studio-inset border border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
              <Wind className="w-3 h-3 text-lime-600 dark:text-lime-400" />
              <span>Gas</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(world.gasLevelPct)}
                onChange={(e) => setWorld((w) => ({ ...w, gasLevelPct: Number(e.target.value) }))}
                className="w-14 accent-[var(--accent-primary)]"
              />
            </label>
          </div>
        </div>

        {/* AI World Builder & Diagnostic Prompt */}
        <form
          onSubmit={handleSubmitPrompt}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl studio-surface border border-[var(--border-subtle)] p-1.5 shadow-xl lg:w-80"
        >
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={isAr ? 'AI: "اصنع متاهة وعائق متحرك" أو تشخيص...' : 'AI: "Build maze with moving crate"...'}
            className="flex-1 bg-transparent px-2 py-1 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="submit"
            disabled={aiBusy}
            className="px-2.5 py-1 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
          >
            <Send className="w-3 h-3" />
          </button>
        </form>
      </div>
    </div>
  );
};
