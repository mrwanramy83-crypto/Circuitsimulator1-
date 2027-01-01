import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  Car,
  Loader2,
  Send,
  Sparkles,
  Wind,
} from 'lucide-react';
import { PlacedStudioPart } from '../../engine/customRobotLibrary';
import {
  buildImaginedWorld3D,
  BuiltImaginedWorld,
  sampleTerrainHeight,
  sanitizeCssColor,
} from '../../engine/imaginedWorldBuilder';
import { ImaginedWorldSpec } from '../../types/imaginedArena';
import {
  ARENA_HALF_SIZE,
  ARENA_OBSTACLES,
  CarCameraMode,
  CarObstacleLogEntry,
  CarProgramConfig,
  CarTestId,
  CarTestStatus,
  CM_PER_UNIT,
  DriveMode,
  loadRobotCarData,
  ManualCommand,
  MAX_SENSOR_CM,
  ObstacleMapItem,
  RobotStatePhase,
  RobotTelemetry,
  saveRobotCarData,
} from '../../types/robotCarLab';
import { StudioLang } from '../../types/studio';
import { createBoxBumpTexture, createBoxTexture } from '../robotCarLab/robotTextures';
import { ArenaCarLabPanel } from './ArenaCarLabPanel';
import { buildLibraryPart3D } from './buildLibraryPart3D';
import { buildRobotCar3D, BuiltRobotCar3D, detectSoftwareGl } from './buildRobotCar3D';
import { createCadTextureSet } from './cadMaterials';

export type ArenaActorMode = 'studio_custom' | 'lite_rover';

interface ImaginedArena3DViewProps {
  lang: StudioLang;
  accentHex?: string;
  studioParts: PlacedStudioPart[];
  defaultActor?: ArenaActorMode;
  onOpenClassicHil?: () => void;
}

const STARTER_PROMPTS_AR = [
  'صحراء المريخ الصخرية بفوهات عميقة وصخور وغبار برتقالي وجاذبية ضعيفة',
  'مدينة مستقبلية ممطرة ليلاً بأبراج نيون وبوابات متحركة',
  'غابة جبلية ثلجية بأشجار صنوبر وتلال ومنحدر جليدي أملس',
  'مستودع صناعي ذكي بأرفف ومنحدرات وبوابات ليزر',
];

const STARTER_PROMPTS_EN = [
  'Rocky Martian desert with craters, boulders, dust fog, and low gravity',
  'Rainy cyberpunk neon city at night with glowing towers and moving gates',
  'Snowy alpine pine forest with steep icy hills and drifting snow',
  'Modern industrial warehouse with shelving racks, ramps, and laser gates',
];

const CAR_RADIUS = 0.72;
const CUSTOM_WORLD_HALF = 11.2;

const INITIAL_TELEMETRY: RobotTelemetry = {
  x: 0,
  z: 0,
  headingRad: Math.PI,
  speedCms: 0,
  distanceCm: MAX_SENSOR_CM,
  servoAngleDeg: 90,
  phase: 'driving',
  rightScanCm: null,
  leftScanCm: null,
  hitX: null,
  hitZ: null,
  avoidedCount: 0,
  collided: false,
};

const INITIAL_TEST_STATUS: Record<CarTestId, CarTestStatus> = {
  ultrasonic_sweep: 'pending',
  drive_forward: 'pending',
  drive_reverse: 'pending',
  obstacle_stop: 'pending',
  safety_divider: 'pending',
};

const INITIAL_TEST_SUMMARY: Record<CarTestId, string> = {
  ultrasonic_sweep: '',
  drive_forward: '',
  drive_reverse: '',
  obstacle_stop: '',
  safety_divider: '',
};

/** Fast slab-method raycast vs axis-aligned 2D box + arena boundary walls. */
function raycastArenaObstacles(
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  halfBound: number,
  boxes: ObstacleMapItem[]
): { dist: number; hitX: number; hitZ: number; hitSomething: boolean } {
  let best = maxDist;
  let hitSomething = false;

  // Arena walls at ±halfBound
  if (Math.abs(dx) > 1e-6) {
    const tx1 = (halfBound - ox) / dx;
    if (tx1 > 0.05 && tx1 < best) {
      best = tx1;
      hitSomething = true;
    }
    const tx2 = (-halfBound - ox) / dx;
    if (tx2 > 0.05 && tx2 < best) {
      best = tx2;
      hitSomething = true;
    }
  }
  if (Math.abs(dz) > 1e-6) {
    const tz1 = (halfBound - oz) / dz;
    if (tz1 > 0.05 && tz1 < best) {
      best = tz1;
      hitSomething = true;
    }
    const tz2 = (-halfBound - oz) / dz;
    if (tz2 > 0.05 && tz2 < best) {
      best = tz2;
      hitSomething = true;
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const minX = b.x - b.w / 2;
    const maxX = b.x + b.w / 2;
    const minZ = b.z - b.d / 2;
    const maxZ = b.z + b.d / 2;

    let tmin = -Infinity;
    let tmax = Infinity;

    if (Math.abs(dx) > 1e-6) {
      const t1 = (minX - ox) / dx;
      const t2 = (maxX - ox) / dx;
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    } else if (ox < minX || ox > maxX) {
      continue;
    }

    if (Math.abs(dz) > 1e-6) {
      const t1 = (minZ - oz) / dz;
      const t2 = (maxZ - oz) / dz;
      tmin = Math.max(tmin, Math.min(t1, t2));
      tmax = Math.min(tmax, Math.max(t1, t2));
    } else if (oz < minZ || oz > maxZ) {
      continue;
    }

    if (tmax >= Math.max(0.05, tmin) && tmin < best && tmax > 0.05) {
      const hitT = tmin > 0.05 ? tmin : tmax;
      if (hitT < best) {
        best = hitT;
        hitSomething = true;
      }
    }
  }

  return {
    dist: best,
    hitX: ox + dx * best,
    hitZ: oz + dz * best,
    hitSomething,
  };
}

interface ActiveAutoTest {
  id: CarTestId;
  stage: number;
  timer: number;
  startX: number;
  startZ: number;
  rCm: number | null;
  cCm: number | null;
  lCm: number | null;
  queue: CarTestId[];
}

export const ImaginedArena3DView: React.FC<ImaginedArena3DViewProps> = ({
  lang,
  accentHex = '#0ea5e9',
  studioParts,
  defaultActor = 'lite_rover',
  onOpenClassicHil,
}) => {
  const isAr = lang === 'ar';
  const initialSaved = useMemo(() => loadRobotCarData(), []);

  const [promptText, setPromptText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [worldSpec, setWorldSpec] = useState<ImaginedWorldSpec | null>(null);
  const [actor, setActor] = useState<ArenaActorMode>(
    studioParts.length > 0 ? 'studio_custom' : defaultActor
  );
  const [camMode, setCamMode] = useState<CarCameraMode>('iso');
  const [carLabOpen, setCarLabOpen] = useState<boolean>(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true)
  );

  // Full Robot Car Lab state (migrated into Arena & persisted)
  const [saved, setSaved] = useState(initialSaved);
  const [driveMode, setDriveMode] = useState<DriveMode>(initialSaved.driveMode);
  const [speedPct, setSpeedPct] = useState<number>(initialSaved.speedPct);
  const [programConfig, setProgramConfig] = useState<CarProgramConfig>(initialSaved.programConfig);
  const [running, setRunning] = useState(false);
  const [manualCommand, setManualCommand] = useState<ManualCommand>('stop');
  const [showObstacles, setShowObstacles] = useState(true);
  const [telemetry, setTelemetry] = useState<RobotTelemetry>(INITIAL_TELEMETRY);
  const [hud, setHud] = useState({ speed: 0, elev: 0, heading: 0 });
  const [obstacleLog, setObstacleLog] = useState<CarObstacleLogEntry[]>([]);
  const [testStatuses, setTestStatuses] = useState<Record<CarTestId, CarTestStatus>>(INITIAL_TEST_STATUS);
  const [testSummary, setTestSummary] = useState<Record<CarTestId, string>>(INITIAL_TEST_SUMMARY);
  const [worldMapBoxes, setWorldMapBoxes] = useState<ObstacleMapItem[]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const worldGroupRef = useRef<BuiltImaginedWorld | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const sunRef = useRef<THREE.DirectionalLight | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  // Refs synced for the animation loop (zero React re-renders per frame)
  const specRef = useRef<ImaginedWorldSpec | null>(worldSpec);
  specRef.current = worldSpec;
  const camModeRef = useRef<CarCameraMode>(camMode);
  camModeRef.current = camMode;
  const driveModeRef = useRef<DriveMode>(driveMode);
  driveModeRef.current = driveMode;
  const runningRef = useRef(running);
  runningRef.current = running;
  const speedPctRef = useRef(speedPct);
  speedPctRef.current = speedPct;
  const manualCmdRef = useRef<ManualCommand>(manualCommand);
  manualCmdRef.current = manualCommand;
  const showObstaclesRef = useRef(showObstacles);
  showObstaclesRef.current = showObstacles;
  const programCfgRef = useRef<CarProgramConfig>(programConfig);
  programCfgRef.current = programConfig;
  const keyDriveRef = useRef({ f: false, b: false, l: false, r: false });

  // Live robot kinematics & FSM refs
  const carStateRef = useRef({
    x: 0,
    z: 0,
    heading: Math.PI, // faces -Z toward box1 on starter arena
    vel: 0,
    servoAngleDeg: 90,
    servoGoalDeg: 90,
    distanceCm: MAX_SENSOR_CM,
    hitX: 0,
    hitZ: 0,
    hitSomething: false,
    collided: false,
    phase: 'idle' as RobotStatePhase,
    phaseTimer: 0,
    rightScanCm: null as number | null,
    leftScanCm: null as number | null,
    turnDirection: 'right' as 'right' | 'left',
    turnRemaining: 0,
    avoidedCount: 0,
    lastLoggedPhase: '' as string,
  });

  const activeTestRef = useRef<ActiveAutoTest | null>(null);
  const testTimerRef = useRef<number | null>(null);
  const logIdRef = useRef(1);

  const clearQueuedTestTimer = useCallback(() => {
    if (testTimerRef.current !== null) {
      window.clearTimeout(testTimerRef.current);
      testTimerRef.current = null;
    }
  }, []);

  const starterMapBoxes = useMemo<ObstacleMapItem[]>(
    () =>
      showObstacles
        ? ARENA_OBSTACLES.map((o) => ({
            id: o.id,
            x: o.x,
            z: o.z,
            w: o.w,
            d: o.d,
            label: isAr ? o.labelAr : o.labelEn,
          }))
        : [],
    [showObstacles, isAr]
  );

  const activeMapBoxes = worldSpec ? worldMapBoxes : starterMapBoxes;
  const activeArenaHalf = worldSpec ? CUSTOM_WORLD_HALF : ARENA_HALF_SIZE;

  const persist = useCallback((patch: Partial<typeof saved>) => {
    setSaved((prev) => {
      const next = { ...prev, ...patch };
      saveRobotCarData(next);
      return next;
    });
  }, []);

  const pushLog = useCallback((distanceCm: number, actionAr: string, actionEn: string, severity: 'warn' | 'danger' | 'ok') => {
    const now = new Date();
    const timeLabel = `${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    setObstacleLog((prev) => [
      { id: logIdRef.current++, timeLabel, distanceCm, actionAr, actionEn, severity },
      ...prev.slice(0, 29),
    ]);
  }, []);

  const resetCarPose = useCallback(() => {
    const cs = carStateRef.current;
    cs.x = 0;
    cs.z = 0;
    cs.heading = specRef.current ? 0 : Math.PI;
    cs.vel = 0;
    cs.servoAngleDeg = 90;
    cs.servoGoalDeg = 90;
    cs.rightScanCm = null;
    cs.leftScanCm = null;
    cs.collided = false;
    cs.phase = runningRef.current
      ? driveModeRef.current === 'auto'
        ? 'driving'
        : 'manual'
      : 'idle';
    activeTestRef.current = null;
    clearQueuedTestTimer();
    setManualCommand('stop');
  }, [clearQueuedTestTimer]);

  const startTest = useCallback(
    (id: CarTestId, queue: CarTestId[] = []) => {
      if (id === 'safety_divider') {
        setTestStatuses((s) => ({ ...s, safety_divider: 'passed' }));
        setTestSummary((s) => ({
          ...s,
          safety_divider: isAr ? '1kΩ + 2kΩ مؤكد (GPIO 18 محمي بـ 3.3V)' : '1kΩ + 2kΩ verified (GPIO 18 safe 3.3V)',
        }));
        if (queue.length > 0) {
          const [nextId, ...rest] = queue;
          clearQueuedTestTimer();
          testTimerRef.current = window.setTimeout(() => {
            testTimerRef.current = null;
            startTest(nextId, rest);
          }, 250);
        }
        return;
      }

      const cs = carStateRef.current;
      clearQueuedTestTimer();
      setTestStatuses((s) => ({ ...s, [id]: 'running' }));
      activeTestRef.current = {
        id,
        stage: 0,
        timer: 0,
        startX: cs.x,
        startZ: cs.z,
        rCm: null,
        cCm: null,
        lCm: null,
        queue,
      };
    },
    [isAr, clearQueuedTestTimer]
  );

  const handleRunAllTests = useCallback(() => {
    startTest('ultrasonic_sweep', ['drive_forward', 'drive_reverse', 'obstacle_stop']);
  }, [startTest]);

  const handleResetTests = useCallback(() => {
    activeTestRef.current = null;
    clearQueuedTestTimer();
    setTestStatuses(INITIAL_TEST_STATUS);
    setTestSummary(INITIAL_TEST_SUMMARY);
  }, [clearQueuedTestTimer]);

  useEffect(() => () => clearQueuedTestTimer(), [clearQueuedTestTimer]);

  // Keyboard controls: WASD/Arrows drive, Space run/stop, M mode, C cam, R reset
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const l = e.key.toLowerCase();

      if (l === ' ') {
        e.preventDefault();
        if (driveModeRef.current === 'manual') {
          setManualCommand('stop');
          keyDriveRef.current = { f: false, b: false, l: false, r: false };
        } else {
          setRunning((v) => !v);
        }
        return;
      }
      if (l === 'm') {
        setDriveMode((prev) => {
          const next: DriveMode = prev === 'auto' ? 'manual' : 'auto';
          setManualCommand('stop');
          persist({ driveMode: next });
          return next;
        });
        return;
      }
      if (l === 'c') {
        setCamMode((prev) =>
          prev === 'iso' ? 'follow' : prev === 'follow' ? 'fpv' : prev === 'fpv' ? 'top' : prev === 'top' ? 'orbit' : 'iso'
        );
        return;
      }
      if (l === 'r') {
        resetCarPose();
        return;
      }

      if (l === 'w' || l === 'arrowup') {
        if (driveModeRef.current !== 'manual') {
          setDriveMode('manual');
          persist({ driveMode: 'manual' });
        }
        keyDriveRef.current.f = true;
      } else if (l === 's' || l === 'arrowdown') {
        if (driveModeRef.current !== 'manual') {
          setDriveMode('manual');
          persist({ driveMode: 'manual' });
        }
        keyDriveRef.current.b = true;
      } else if (l === 'a' || l === 'arrowleft') {
        if (driveModeRef.current !== 'manual') {
          setDriveMode('manual');
          persist({ driveMode: 'manual' });
        }
        keyDriveRef.current.l = true;
      } else if (l === 'd' || l === 'arrowright') {
        if (driveModeRef.current !== 'manual') {
          setDriveMode('manual');
          persist({ driveMode: 'manual' });
        }
        keyDriveRef.current.r = true;
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const l = e.key.toLowerCase();
      if (l === 'w' || l === 'arrowup') keyDriveRef.current.f = false;
      else if (l === 's' || l === 'arrowdown') keyDriveRef.current.b = false;
      else if (l === 'a' || l === 'arrowleft') keyDriveRef.current.l = false;
      else if (l === 'd' || l === 'arrowright') keyDriveRef.current.r = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, [persist, resetCarPose]);

  // Apply instant camera presets on user change
  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const cs = carStateRef.current;
    if (camMode === 'iso') {
      ctrl.target.set(0, 0.35, 0);
      cam.position.set(7.4, 7.2, 10.6);
      ctrl.update();
    } else if (camMode === 'top') {
      ctrl.target.set(cs.x, 0.2, cs.z);
      cam.position.set(cs.x, 16.5, cs.z + 0.25);
      ctrl.update();
    }
  }, [camMode]);

  const handleGenerateWorld = async (rawPrompt?: string) => {
    const q = (rawPrompt ?? promptText).trim();
    if (!q || generating) return;
    setGenerating(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/ai-arena-world', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: q, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error || (isAr ? 'تعذر توليد البيئة.' : 'Failed to generate world.'));
        setGenerating(false);
        return;
      }
      setWorldSpec(data as ImaginedWorldSpec);
      carStateRef.current.x = 0;
      carStateRef.current.z = 0;
      carStateRef.current.heading = 0;
      carStateRef.current.vel = 0;
      if (!rawPrompt) setPromptText('');
    } catch {
      setErrorMsg(isAr ? 'خطأ في الاتصال بالخادم.' : 'Network error connecting to world generator.');
    } finally {
      setGenerating(false);
    }
  };

  // Main Three.js Simulation Renderer
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const isSoftwareGl = detectSoftwareGl(renderer);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0F172A');
    scene.fog = new THREE.FogExp2('#0F172A', 0.015);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.62;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      46,
      (container.clientWidth || 640) / (container.clientHeight || 420),
      0.1,
      120
    );
    camera.position.set(7.4, 7.2, 10.6);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.target.set(0, 0.35, 0);
    controlsRef.current = controls;

    const hemi = new THREE.HemisphereLight('#FFFDF7', '#334155', 0.92);
    const sun = new THREE.DirectionalLight('#FFF6E5', 1.8);
    sun.position.set(8, 14, 7);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -14;
      sun.shadow.camera.right = 14;
      sun.shadow.camera.top = 14;
      sun.shadow.camera.bottom = -14;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    const rim = new THREE.DirectionalLight('#D9EFE6', 0.48);
    rim.position.set(-8, 6, -7);
    scene.add(hemi, sun, rim);
    hemiRef.current = hemi;
    sunRef.current = sun;

    const cadTex = createCadTextureSet(maxAniso);
    const ownedTextures: THREE.Texture[] = [];

    // Starter Workbench Mat + Wooden Rails + 5 Cardboard Obstacle Boxes
    const starterMatBase = new THREE.Mesh(
      new THREE.BoxGeometry(ARENA_HALF_SIZE * 2, 0.14, ARENA_HALF_SIZE * 2),
      new THREE.MeshStandardMaterial({
        map: cadTex.greenArenaMap,
        roughness: 0.84,
        metalness: 0.02,
      })
    );
    starterMatBase.position.y = -0.07;
    starterMatBase.receiveShadow = !isSoftwareGl;

    const starterOuterFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(46, 46),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.96, metalness: 0 })
    );
    starterOuterFloor.rotation.x = -Math.PI / 2;
    starterOuterFloor.position.y = -0.14;
    starterOuterFloor.receiveShadow = !isSoftwareGl;

    const railMat = new THREE.MeshStandardMaterial({
      map: cadTex.woodRailMap,
      bumpMap: cadTex.woodBumpMap,
      bumpScale: 0.025,
      roughness: 0.68,
      metalness: 0.03,
    });
    const starterGroup = new THREE.Group();
    starterGroup.add(starterOuterFloor, starterMatBase);

    const railDefs: Array<[number, number, number, number]> = [
      [0, -(ARENA_HALF_SIZE + 0.14), ARENA_HALF_SIZE * 2 + 0.56, 0.28],
      [0, ARENA_HALF_SIZE + 0.14, ARENA_HALF_SIZE * 2 + 0.56, 0.28],
      [-(ARENA_HALF_SIZE + 0.14), 0, 0.28, ARENA_HALF_SIZE * 2],
      [ARENA_HALF_SIZE + 0.14, 0, 0.28, ARENA_HALF_SIZE * 2],
    ];
    railDefs.forEach(([rx, rz, rw, rd]) => {
      const rMesh = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.48, rd), railMat);
      rMesh.position.set(rx, 0.24, rz);
      rMesh.castShadow = !isSoftwareGl;
      rMesh.receiveShadow = !isSoftwareGl;
      starterGroup.add(rMesh);
    });

    // Migrated 5 Corrugated Cardboard Obstacle Boxes from RobotCarLab
    const boxBump = createBoxBumpTexture(maxAniso);
    ownedTextures.push(boxBump);
    const cardboardGroup = new THREE.Group();
    ARENA_OBSTACLES.forEach((obs) => {
      const tex = createBoxTexture(obs.color, maxAniso);
      ownedTextures.push(tex);
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(obs.w, obs.h, obs.d),
        new THREE.MeshStandardMaterial({
          map: tex,
          bumpMap: boxBump,
          bumpScale: 0.022,
          roughness: 0.88,
          metalness: 0.01,
        })
      );
      box.position.set(obs.x, obs.h / 2, obs.z);
      box.castShadow = !isSoftwareGl;
      box.receiveShadow = !isSoftwareGl;
      cardboardGroup.add(box);

      const shadow = new THREE.Mesh(
        new THREE.PlaneGeometry(obs.w + 0.55, obs.d + 0.55),
        new THREE.MeshBasicMaterial({
          map: cadTex.contactShadow,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(obs.x, 0.006, obs.z);
      cardboardGroup.add(shadow);
    });
    starterGroup.add(cardboardGroup);
    scene.add(starterGroup);

    // Live Ultrasonic Raycast Beam Line + Hit Marker Sphere
    const beamPositions = new Float32Array(6);
    const beamGeo = new THREE.BufferGeometry();
    beamGeo.setAttribute('position', new THREE.BufferAttribute(beamPositions, 3));
    const beamMat = new THREE.LineBasicMaterial({ color: '#10B981', transparent: true, opacity: 0.92 });
    const beamLine = new THREE.Line(beamGeo, beamMat);
    beamLine.frustumCulled = false;
    scene.add(beamLine);

    const hitMarkerMat = new THREE.MeshBasicMaterial({ color: '#EF4444' });
    const hitMarker = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 14), hitMarkerMat);
    hitMarker.visible = false;
    scene.add(hitMarker);

    // Actor Pivot (User's Studio Custom Robot OR Composite ESP32 4WD Robot Car)
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.28 });
    const actorPivot = new THREE.Group();
    scene.add(actorPivot);

    let builtCar: BuiltRobotCar3D | null = null;
    if (actor === 'studio_custom' && studioParts.length > 0) {
      const customRoot = new THREE.Group();
      for (const sp of studioParts) {
        const node = buildLibraryPart3D(sp.libId, cadTex, edgeMat);
        node.position.set(sp.pos[0], sp.pos[1], sp.pos[2]);
        node.rotation.set(sp.rot[0], sp.rot[1], sp.rot[2]);
        node.scale.set(sp.scale[0], sp.scale[1], sp.scale[2]);
        customRoot.add(node);
      }
      customRoot.scale.setScalar(0.55);
      actorPivot.add(customRoot);
    } else {
      builtCar = buildRobotCar3D({
        maxAniso,
        castShadow: !isSoftwareGl,
        receiveShadow: !isSoftwareGl,
        showRadarCone: true,
        scale: 0.92,
        forwardYawOffset: Math.PI, // matches +Z forward heading in ImaginedArena
        sharedShadowTex: cadTex.contactShadow,
      });
      actorPivot.add(builtCar.root);
    }

    const onResize = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    const clock = new THREE.Clock();
    const scratchTarget = new THREE.Vector3();
    const scratchCam = new THREE.Vector3();
    let lastHudEmit = 0;
    let rafId = 0;
    let alive = true;

    const tick = () => {
      if (!alive) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      const spec = specRef.current;
      const cfg = programCfgRef.current;
      const cs = carStateRef.current;

      starterGroup.visible = !spec;
      cardboardGroup.visible = !spec && showObstaclesRef.current;

      // Active collision/raycast box list
      const halfBound = spec ? CUSTOM_WORLD_HALF : ARENA_HALF_SIZE - CAR_RADIUS;
      const boxes: ObstacleMapItem[] = spec
        ? (worldGroupRef.current?.collisionBoxes ?? []).map((cb, idx) => ({
            id: `w_${idx}`,
            x: cb.x,
            z: cb.z,
            w: cb.rx * 2,
            d: cb.rz * 2,
          }))
        : showObstaclesRef.current
        ? ARENA_OBSTACLES.map((o) => ({ id: o.id, x: o.x, z: o.z, w: o.w, d: o.d }))
        : [];

      const friction = spec ? THREE.MathUtils.clamp(spec.friction, 0.15, 1.0) : 0.85;
      const gravityFactor = spec ? THREE.MathUtils.clamp(9.81 / Math.max(1.5, spec.gravityMps2), 0.75, 1.65) : 1;
      const baseSpeed = 2.85 * (speedPctRef.current / 100) * (0.72 + gravityFactor * 0.2);
      const turnSpeed = 2.15 * (0.7 + 0.3 * (speedPctRef.current / 100)) * (0.55 + friction * 0.45);

      let forwardVel = 0;
      let angVel = 0;

      // Smooth servo turret angle
      cs.servoAngleDeg = THREE.MathUtils.damp(cs.servoAngleDeg, cs.servoGoalDeg, 10, dt);

      // Helper to measure live HC-SR04 raycast at current heading + servo angle
      const measureSonar = () => {
        const gY = spec ? sampleTerrainHeight(spec, cs.x, cs.z) : 0;
        const totalAngle = cs.heading + THREE.MathUtils.degToRad(cs.servoAngleDeg - 90);
        const rdx = Math.sin(totalAngle);
        const rdz = Math.cos(totalAngle);
        const ox = cs.x + Math.sin(cs.heading) * 0.72;
        const oz = cs.z + Math.cos(cs.heading) * 0.72;
        const maxUnits = MAX_SENSOR_CM / CM_PER_UNIT;
        const hit = raycastArenaObstacles(ox, oz, rdx, rdz, maxUnits, spec ? CUSTOM_WORLD_HALF : ARENA_HALF_SIZE, boxes);
        cs.distanceCm = Math.max(3, Math.round(hit.dist * CM_PER_UNIT));
        cs.hitX = hit.hitX;
        cs.hitZ = hit.hitZ;
        cs.hitSomething = hit.hitSomething;
        return { ox, oy: gY + 0.68, oz };
      };

      measureSonar();

      // Priority 1: Active Diagnostic Test Sequencer
      const activeTest = activeTestRef.current;
      if (activeTest) {
        activeTest.timer += dt;
        if (activeTest.id === 'ultrasonic_sweep') {
          if (activeTest.stage === 0) {
            cs.servoGoalDeg = cfg.scanRightDeg;
            if (activeTest.timer > 0.55) {
              activeTest.rCm = cs.distanceCm;
              cs.rightScanCm = cs.distanceCm;
              activeTest.stage = 1;
              activeTest.timer = 0;
            }
          } else if (activeTest.stage === 1) {
            cs.servoGoalDeg = 90;
            if (activeTest.timer > 0.5) {
              activeTest.cCm = cs.distanceCm;
              activeTest.stage = 2;
              activeTest.timer = 0;
            }
          } else {
            cs.servoGoalDeg = cfg.scanLeftDeg;
            if (activeTest.timer > 0.55) {
              activeTest.lCm = cs.distanceCm;
              cs.leftScanCm = cs.distanceCm;
              cs.servoGoalDeg = 90;
              const finished = activeTest;
              activeTestRef.current = null;
              setTestStatuses((s) => ({ ...s, ultrasonic_sweep: 'passed' }));
              setTestSummary((s) => ({
                ...s,
                ultrasonic_sweep: `R:${finished.rCm ?? '--'}cm · C:${finished.cCm ?? '--'}cm · L:${finished.lCm ?? '--'}cm`,
              }));
              if (finished.queue.length > 0) {
                const [nid, ...rest] = finished.queue;
                clearQueuedTestTimer();
                testTimerRef.current = window.setTimeout(() => {
                  testTimerRef.current = null;
                  startTest(nid, rest);
                }, 220);
              }
            }
          }
        } else if (activeTest.id === 'drive_forward') {
          cs.phase = 'manual';
          forwardVel = baseSpeed * 0.9;
          if (activeTest.timer > 0.85) {
            const movedCm = Math.round(Math.hypot(cs.x - activeTest.startX, cs.z - activeTest.startZ) * CM_PER_UNIT);
            const finished = activeTest;
            activeTestRef.current = null;
            setTestStatuses((s) => ({ ...s, drive_forward: movedCm >= 8 ? 'passed' : 'warning' }));
            setTestSummary((s) => ({
              ...s,
              drive_forward:
                movedCm >= 8
                  ? isAr ? `تحرك للأمام ${movedCm} سم` : `Moved forward ${movedCm} cm`
                  : isAr ? `تلامس مبكر (${movedCm} سم)` : `Blocked early (${movedCm} cm)`,
            }));
            if (finished.queue.length > 0) {
              const [nid, ...rest] = finished.queue;
              clearQueuedTestTimer();
              testTimerRef.current = window.setTimeout(() => {
                testTimerRef.current = null;
                startTest(nid, rest);
              }, 220);
            }
          }
        } else if (activeTest.id === 'drive_reverse') {
          cs.phase = 'manual';
          forwardVel = -baseSpeed * 0.78;
          if (activeTest.timer > 0.8) {
            const movedCm = Math.round(Math.hypot(cs.x - activeTest.startX, cs.z - activeTest.startZ) * CM_PER_UNIT);
            const finished = activeTest;
            activeTestRef.current = null;
            setTestStatuses((s) => ({ ...s, drive_reverse: movedCm >= 6 ? 'passed' : 'warning' }));
            setTestSummary((s) => ({
              ...s,
              drive_reverse:
                movedCm >= 6
                  ? isAr ? `رجع للخلف ${movedCm} سم` : `Reversed ${movedCm} cm`
                  : isAr ? `مساحة الرجوع ضيقة (${movedCm} سم)` : `Blocked behind (${movedCm} cm)`,
            }));
            if (finished.queue.length > 0) {
              const [nid, ...rest] = finished.queue;
              clearQueuedTestTimer();
              testTimerRef.current = window.setTimeout(() => {
                testTimerRef.current = null;
                startTest(nid, rest);
              }, 220);
            }
          }
        } else if (activeTest.id === 'obstacle_stop') {
          cs.servoGoalDeg = 90;
          if (cs.distanceCm < cfg.stopDistanceCm || cs.collided || activeTest.timer > 2.2) {
            const detected = cs.distanceCm < cfg.stopDistanceCm || cs.collided;
            const dSnap = cs.distanceCm;
            const finished = activeTest;
            activeTestRef.current = null;
            setTestStatuses((s) => ({ ...s, obstacle_stop: detected ? 'passed' : 'warning' }));
            setTestSummary((s) => ({
              ...s,
              obstacle_stop: detected
                ? isAr ? `تم الرصد والإيقاف عند ${dSnap} سم` : `Stop triggered at ${dSnap} cm`
                : isAr ? `لا يوجد حاجز قريب (${dSnap} سم)` : `Clear ahead (${dSnap} cm) — aim at box`,
            }));
            if (finished.queue.length > 0) {
              const [nid, ...rest] = finished.queue;
              clearQueuedTestTimer();
              testTimerRef.current = window.setTimeout(() => {
                testTimerRef.current = null;
                startTest(nid, rest);
              }, 220);
            }
          } else {
            cs.phase = 'driving';
            forwardVel = baseSpeed;
          }
        }
      } else {
        // Normal Driving / Autonomous Obstacle-Avoidance FSM
        const kd = keyDriveRef.current;
        const mCmd = manualCmdRef.current;
        const hasManualInput = kd.f || kd.b || kd.l || kd.r || mCmd !== 'stop';

        if (driveModeRef.current === 'manual' || hasManualInput) {
          cs.phase = 'manual';
          cs.servoGoalDeg = 90;
          const f = (kd.f || mCmd === 'forward' ? 1 : 0) - (kd.b || mCmd === 'backward' ? 1 : 0);
          const l = (kd.l || mCmd === 'left' ? 1 : 0) - (kd.r || mCmd === 'right' ? 1 : 0);
          forwardVel = f * baseSpeed * (f < 0 ? 0.72 : 1);
          angVel = l * turnSpeed;
        } else if (!runningRef.current) {
          cs.phase = 'idle';
          cs.servoGoalDeg = 90;
        } else if (!cfg.autoAvoidEnabled) {
          cs.phase = 'driving';
          cs.servoGoalDeg = 90;
          forwardVel = baseSpeed;
        } else {
          // Autonomous Obstacle Avoidance FSM synced with user's CarProgramConfig
          switch (cs.phase) {
            case 'idle':
            case 'manual':
              cs.phase = 'driving';
              cs.servoGoalDeg = 90;
              break;
            case 'driving':
              cs.servoGoalDeg = 90;
              if (cs.distanceCm < cfg.stopDistanceCm || cs.collided) {
                cs.phase = 'stopping';
                cs.phaseTimer = 0.32;
                pushLog(
                  cs.distanceCm,
                  'رصد حاجز أمامي — توقّف',
                  'Obstacle ahead — Stopping',
                  'danger'
                );
              } else {
                forwardVel = baseSpeed;
              }
              break;
            case 'stopping':
              cs.phaseTimer -= dt;
              if (cs.phaseTimer <= 0) {
                cs.phase = 'scan_right';
                cs.servoGoalDeg = cfg.scanRightDeg;
                cs.phaseTimer = 0.5;
              }
              break;
            case 'scan_right':
              cs.phaseTimer -= dt;
              if (cs.phaseTimer <= 0) {
                cs.rightScanCm = cs.distanceCm;
                cs.phase = 'scan_left';
                cs.servoGoalDeg = cfg.scanLeftDeg;
                cs.phaseTimer = 0.6;
              }
              break;
            case 'scan_left':
              cs.phaseTimer -= dt;
              if (cs.phaseTimer <= 0) {
                cs.leftScanCm = cs.distanceCm;
                const r = cs.rightScanCm ?? 0;
                const l = cs.leftScanCm ?? 0;
                cs.turnDirection = r >= l ? 'right' : 'left';
                cs.servoGoalDeg = 90;
                if (Math.max(r, l) < cfg.stopDistanceCm || cs.collided) {
                  cs.phase = 'backing';
                  cs.phaseTimer = cfg.reverseMs / 1000;
                  pushLog(Math.max(r, l), 'ممر ضيق — رجوع للخلف', 'Tight gap — Reversing', 'warn');
                } else {
                  cs.turnRemaining = (cfg.turnMs / 1000) * turnSpeed * 1.15;
                  cs.phase = cs.turnDirection === 'right' ? 'turning_right' : 'turning_left';
                  pushLog(
                    Math.max(r, l),
                    cs.turnDirection === 'right' ? 'انعطاف يميناً لتفادي الحاجز' : 'انعطاف يساراً لتفادي الحاجز',
                    cs.turnDirection === 'right' ? 'Turning right to clear' : 'Turning left to clear',
                    'ok'
                  );
                }
              }
              break;
            case 'backing':
              forwardVel = -baseSpeed * 0.65;
              cs.phaseTimer -= dt;
              if (cs.phaseTimer <= 0) {
                cs.turnRemaining = (cfg.turnMs / 1000) * turnSpeed * 1.35;
                cs.phase = cs.turnDirection === 'right' ? 'turning_right' : 'turning_left';
              }
              break;
            case 'turning_right':
            case 'turning_left': {
              const step = turnSpeed * dt;
              angVel = cs.phase === 'turning_right' ? -turnSpeed : turnSpeed;
              cs.turnRemaining -= step;
              if (cs.turnRemaining <= 0) {
                cs.avoidedCount += 1;
                cs.phase = 'driving';
              }
              break;
            }
          }
        }
      }

      // Apply smooth kinematics
      cs.heading += angVel * dt;
      cs.vel = THREE.MathUtils.lerp(cs.vel, forwardVel, Math.min(1, dt * (2.5 + friction * 6.5)));
      cs.x += Math.sin(cs.heading) * cs.vel * dt;
      cs.z += Math.cos(cs.heading) * cs.vel * dt;

      // Resolve boundary + circle-vs-AABB collisions
      let collided = false;
      if (cs.x < -halfBound) {
        cs.x = -halfBound;
        collided = true;
      } else if (cs.x > halfBound) {
        cs.x = halfBound;
        collided = true;
      }
      if (cs.z < -halfBound) {
        cs.z = -halfBound;
        collided = true;
      } else if (cs.z > halfBound) {
        cs.z = halfBound;
        collided = true;
      }
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        const closestX = Math.max(b.x - b.w / 2, Math.min(cs.x, b.x + b.w / 2));
        const closestZ = Math.max(b.z - b.d / 2, Math.min(cs.z, b.z + b.d / 2));
        const dx = cs.x - closestX;
        const dz = cs.z - closestZ;
        const dSq = dx * dx + dz * dz;
        if (dSq < CAR_RADIUS * CAR_RADIUS) {
          collided = true;
          const dist = Math.sqrt(dSq);
          if (dist > 0.0001) {
            const push = CAR_RADIUS - dist;
            cs.x += (dx / dist) * push;
            cs.z += (dz / dist) * push;
          } else {
            cs.z += CAR_RADIUS;
          }
        }
      }
      cs.collided = collided;
      if (collided && runningRef.current && driveModeRef.current === 'auto' && cs.phase === 'driving' && cfg.autoAvoidEnabled && !activeTestRef.current) {
        cs.phase = 'stopping';
        cs.phaseTimer = 0.25;
      }

      // Terrain elevation + slope tilt
      const groundY = spec ? sampleTerrainHeight(spec, cs.x, cs.z) : 0;
      const gxPlus = spec ? sampleTerrainHeight(spec, cs.x + 0.35, cs.z) : 0;
      const gzPlus = spec ? sampleTerrainHeight(spec, cs.x, cs.z + 0.35) : 0;
      const slopeX = Math.atan2(gzPlus - groundY, 0.35);
      const slopeZ = Math.atan2(groundY - gxPlus, 0.35);

      actorPivot.position.set(cs.x, groundY, cs.z);
      actorPivot.rotation.y = cs.heading;
      actorPivot.rotation.x = THREE.MathUtils.lerp(actorPivot.rotation.x, slopeX * 0.45, Math.min(1, dt * 8));
      actorPivot.rotation.z = THREE.MathUtils.lerp(actorPivot.rotation.z, slopeZ * 0.45, Math.min(1, dt * 8));

      // Update composite ESP32 car wheels, LED bar, headlights, servo turret & radar cone
      if (builtCar) {
        builtCar.spinWheels((cs.vel * dt) / 0.92, angVel * dt * 0.9);
        const isDark = (spec?.ambientIntensity ?? 0.9) < 0.55;
        builtCar.setNightLights(isDark);
        if (cs.phase === 'stopping' || cs.collided) {
          builtCar.statusLedMat.color.set('#EF4444');
          builtCar.statusLedMat.emissive.set('#EF4444');
        } else if (cs.phase === 'scan_right' || cs.phase === 'scan_left') {
          builtCar.statusLedMat.color.set('#F59E0B');
          builtCar.statusLedMat.emissive.set('#F59E0B');
        } else if (Math.abs(cs.vel) > 0.1 || runningRef.current) {
          builtCar.statusLedMat.color.set('#10B981');
          builtCar.statusLedMat.emissive.set('#10B981');
        } else {
          builtCar.statusLedMat.color.set('#38BDF8');
          builtCar.statusLedMat.emissive.set('#38BDF8');
        }
        builtCar.turretGroup.rotation.y = THREE.MathUtils.degToRad(cs.servoAngleDeg - 90);
        builtCar.setSonarReading(cs.distanceCm);
      }

      // Refresh ultrasonic laser beam & hit marker in world space
      const origin = measureSonar();
      beamPositions[0] = origin.ox;
      beamPositions[1] = origin.oy;
      beamPositions[2] = origin.oz;
      beamPositions[3] = cs.hitX;
      beamPositions[4] = origin.oy;
      beamPositions[5] = cs.hitZ;
      beamGeo.attributes.position.needsUpdate = true;

      const isDanger = cs.distanceCm < cfg.stopDistanceCm;
      const isWarn = cs.distanceCm < cfg.stopDistanceCm + 20;
      const beamHex = isDanger ? '#EF4444' : isWarn ? '#F59E0B' : '#10B981';
      beamMat.color.set(beamHex);
      hitMarker.visible = cs.hitSomething;
      if (cs.hitSomething) {
        hitMarker.position.set(cs.hitX, origin.oy, cs.hitZ);
        hitMarkerMat.color.set(isDanger ? '#EF4444' : '#F59E0B');
      }

      // Animate moving world gates (synced with collision boxes) & weather particles
      if (worldGroupRef.current) {
        const cbs = worldGroupRef.current.collisionBoxes;
        for (const mp of worldGroupRef.current.movingProps) {
          const nextX = mp.baseX + Math.sin(t * 1.4 + mp.phase) * 2.1;
          mp.group.position.x = nextX;
          if (mp.collisionIndex !== null && cbs[mp.collisionIndex]) {
            cbs[mp.collisionIndex].x = nextX;
          }
          if (spec) {
            mp.group.position.y = sampleTerrainHeight(spec, nextX, mp.group.position.z);
          }
        }
        const wp = worldGroupRef.current.weatherPoints;
        if (wp) {
          const wKind = wp.userData.weather as string;
          const attr = wp.geometry.attributes.position as THREE.BufferAttribute;
          const fallSpd = wKind === 'rain' ? 14 : wKind === 'snow' ? 1.8 : wKind === 'sparks' ? 3.2 : 0.7;
          const drift = wKind === 'dust' ? 2.6 : wKind === 'snow' ? 0.65 : 0.25;
          for (let i = 0; i < attr.count; i++) {
            let py = attr.getY(i) - fallSpd * dt;
            let px = attr.getX(i) + drift * dt;
            if (py < 0) py = 10.5;
            if (px > 12) px = -12;
            attr.setY(i, py);
            attr.setX(i, px);
          }
          attr.needsUpdate = true;
        }
      }

      // Camera tracking modes
      const cm = camModeRef.current;
      if (cm === 'follow') {
        scratchTarget.set(cs.x, groundY + 0.55, cs.z);
        scratchCam.set(
          cs.x - Math.sin(cs.heading) * 4.5,
          groundY + 2.65,
          cs.z - Math.cos(cs.heading) * 4.5
        );
        controls.target.lerp(scratchTarget, 0.12);
        camera.position.lerp(scratchCam, 0.08);
      } else if (cm === 'fpv') {
        camera.position.set(cs.x, groundY + 0.85, cs.z);
        controls.target.set(
          cs.x + Math.sin(cs.heading) * 4,
          groundY + 0.7,
          cs.z + Math.cos(cs.heading) * 4
        );
      } else if (cm === 'top') {
        scratchTarget.set(cs.x, groundY, cs.z);
        scratchCam.set(cs.x, groundY + 14.5, cs.z + 0.12);
        controls.target.lerp(scratchTarget, 0.12);
        camera.position.lerp(scratchCam, 0.1);
      }

      controls.update();
      renderer.render(scene, camera);

      if (t - lastHudEmit > 0.1) {
        lastHudEmit = t;
        setHud({
          speed: Math.abs(cs.vel),
          elev: groundY,
          heading: Math.round(((cs.heading * 180) / Math.PI) % 360),
        });
        setTelemetry({
          x: cs.x,
          z: cs.z,
          headingRad: cs.heading,
          speedCms: Math.round(Math.abs(cs.vel) * CM_PER_UNIT),
          distanceCm: cs.distanceCm,
          servoAngleDeg: Math.round(cs.servoAngleDeg),
          phase: cs.phase,
          rightScanCm: cs.rightScanCm,
          leftScanCm: cs.leftScanCm,
          hitX: cs.hitX,
          hitZ: cs.hitZ,
          avoidedCount: cs.avoidedCount,
          collided: cs.collided,
        });
        if (cs.avoidedCount > 0) {
          setSaved((prev) => {
            if (cs.avoidedCount <= prev.bestAvoided) return prev;
            const next = { ...prev, bestAvoided: cs.avoidedCount };
            saveRobotCarData(next);
            return next;
          });
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      if (builtCar) builtCar.dispose();
      starterGroup.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
      beamGeo.dispose();
      beamMat.dispose();
      hitMarker.geometry.dispose();
      hitMarkerMat.dispose();
      ownedTextures.forEach((t) => t.dispose());
      cadTex.dispose();
      edgeMat.dispose();
      envTarget.dispose();
      if (worldGroupRef.current) {
        worldGroupRef.current.dispose();
        worldGroupRef.current = null;
      }
      renderer.dispose();
      cameraRef.current = null;
      controlsRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actor, studioParts, accentHex]);

  // Swap procedural 3D world dynamically whenever Prompt-to-World returns a new spec
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    if (worldGroupRef.current) {
      scene.remove(worldGroupRef.current.group);
      worldGroupRef.current.dispose();
      worldGroupRef.current = null;
    }
    if (!worldSpec) {
      setWorldMapBoxes([]);
      scene.background = new THREE.Color('#0F172A');
      scene.fog = new THREE.FogExp2('#0F172A', 0.015);
      if (hemiRef.current) hemiRef.current.intensity = 0.92;
      if (sunRef.current) {
        sunRef.current.color.set('#FFF6E5');
        sunRef.current.intensity = 1.8;
      }
      return;
    }

    const built = buildImaginedWorld3D(worldSpec);
    scene.add(built.group);
    worldGroupRef.current = built;
    setWorldMapBoxes(
      built.collisionBoxes.map((cb, i) => ({
        id: `world_obs_${i}`,
        x: cb.x,
        z: cb.z,
        w: cb.rx * 2,
        d: cb.rz * 2,
      }))
    );

    scene.background = new THREE.Color(sanitizeCssColor(worldSpec.skyHorizonColor, '#1e293b'));
    scene.fog = new THREE.FogExp2(
      sanitizeCssColor(worldSpec.fogColor, '#1e293b'),
      THREE.MathUtils.clamp(worldSpec.fogDensity ?? 0.02, 0.004, 0.065)
    );
    if (hemiRef.current) {
      hemiRef.current.intensity = THREE.MathUtils.clamp(worldSpec.ambientIntensity ?? 0.9, 0.2, 1.5);
    }
    if (sunRef.current) {
      sunRef.current.color.set(sanitizeCssColor(worldSpec.sunColor, '#ffffff'));
      sunRef.current.intensity = THREE.MathUtils.clamp(worldSpec.sunIntensity ?? 1.8, 0.25, 3.0);
    }
  }, [worldSpec, actor, studioParts, accentHex]);

  const starters = isAr ? STARTER_PROMPTS_AR : STARTER_PROMPTS_EN;

  return (
    <div className="relative w-full h-full flex flex-col lg:flex-row overflow-hidden select-none">
      {/* Main 3D Arena Viewport */}
      <div className="relative flex-1 min-h-[240px] lg:min-h-0 overflow-hidden">
        <div ref={containerRef} className="w-full h-full" />

        {/* Top Prompt-to-World Bar + Actor & Car Lab Toggle */}
        <div className="absolute top-2.5 start-2.5 end-2.5 flex flex-col gap-1.5 pointer-events-none z-20">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGenerateWorld();
              }}
              className="pointer-events-auto w-full sm:flex-1 sm:min-w-[240px] max-w-2xl flex items-center gap-1.5 studio-surface/95 border border-[var(--accent-primary)]/40 studio-ui-radius-md p-1.5 shadow-2xl backdrop-blur-md"
            >
              <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0 ms-1" />
              <input
                type="text"
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                placeholder={
                  isAr
                    ? 'تخيّل بيئة الاختبار... (مثال: صحراء مريخية)'
                    : 'Imagine your test world... (e.g. snowy pine hills)'
                }
                className="flex-1 min-w-0 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none px-1"
              />
              <button
                type="submit"
                disabled={generating || !promptText.trim()}
                className="px-2.5 sm:px-3 py-1.5 studio-accent-btn studio-ui-radius-sm text-[11px] sm:text-xs font-bold inline-flex items-center gap-1 disabled:opacity-50 shrink-0"
              >
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{generating ? (isAr ? 'توليد...' : 'Building...') : isAr ? 'توليد' : 'Go'}</span>
              </button>
            </form>

            <div className="pointer-events-auto flex items-center gap-1 studio-surface/95 border border-[var(--border-subtle)] studio-ui-radius-md p-1 backdrop-blur-md">
              <select
                value={actor}
                onChange={(e) => setActor(e.target.value as ArenaActorMode)}
                className="bg-transparent text-[11px] font-semibold text-[var(--text-primary)] px-2 py-1 focus:outline-none"
              >
                {studioParts.length > 0 && (
                  <option value="studio_custom">
                    {isAr ? `روبوتي المجمّع (${studioParts.length})` : `My Studio Robot (${studioParts.length})`}
                  </option>
                )}
                <option value="lite_rover">{isAr ? 'سيارة ESP32 (4WD)' : 'ESP32 Robot Car (4WD)'}</option>
              </select>

              <button
                type="button"
                onClick={() => setCarLabOpen((v) => !v)}
                className={`px-2 py-1 studio-ui-radius-sm text-[10.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
                  carLabOpen
                    ? 'studio-accent-btn'
                    : 'studio-elevated border border-[var(--border-subtle)] text-[var(--text-primary)]'
                }`}
              >
                <Car className="w-3.5 h-3.5" />
                <span>{isAr ? 'لوحة السيارة' : 'Car Lab'}</span>
              </button>

              {onOpenClassicHil && (
                <button
                  type="button"
                  onClick={onOpenClassicHil}
                  className="px-2 py-1 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px] font-medium whitespace-nowrap"
                >
                  {isAr ? 'حلبة HIL' : 'Circuit HIL'}
                </button>
              )}
            </div>
          </div>

          {!worldSpec && !generating && (
            <div className="pointer-events-auto flex flex-nowrap sm:flex-wrap gap-1.5 max-w-3xl overflow-x-auto no-scrollbar pb-0.5">
              {starters.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => handleGenerateWorld(sp)}
                  className="px-2.5 py-1 studio-surface/90 border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] studio-ui-radius-sm text-[10.5px] text-[var(--text-primary)] backdrop-blur-sm transition-colors whitespace-nowrap shrink-0"
                >
                  {sp}
                </button>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="pointer-events-auto max-w-xl px-3 py-2 bg-rose-950/90 border border-rose-500/60 studio-ui-radius-sm text-xs text-rose-100">
              {errorMsg}
            </div>
          )}
        </div>

        {/* World Info Badge */}
        {worldSpec && (
          <div className="pointer-events-none absolute bottom-12 start-3 max-w-xs studio-surface/90 border border-[var(--border-subtle)] studio-ui-radius-md p-2.5 space-y-1 backdrop-blur-md">
            <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{worldSpec.title}</span>
            </div>
            <p className="text-[10.5px] text-[var(--text-secondary)] leading-snug">{worldSpec.description}</p>
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 pt-1 border-t border-[var(--border-subtle)] font-mono-tech text-[10px] text-[var(--text-muted)]">
              <span>G: {worldSpec.gravityMps2.toFixed(2)} m/s²</span>
              <span>μ: {worldSpec.friction.toFixed(2)}</span>
              <span>Y: {hud.elev.toFixed(2)}m</span>
              <span>V: {hud.speed.toFixed(1)} m/s</span>
            </div>
          </div>
        )}

        {/* Bottom Camera & Live Sensor Pill */}
        <div className="absolute bottom-2.5 start-1/2 -translate-x-1/2 flex items-center gap-1 studio-surface/95 border border-[var(--border-subtle)] studio-ui-radius-md p-1 backdrop-blur-sm z-10">
          {(
            [
              ['iso', '3/4'],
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
              className={`px-2 py-0.5 studio-ui-radius-sm text-[10.5px] inline-flex items-center gap-1 whitespace-nowrap ${
                camMode === id ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Camera className="w-3 h-3" />
              <span>{lbl}</span>
            </button>
          ))}
          <span
            dir="ltr"
            className={`px-1.5 text-[10.5px] font-mono-tech font-bold tabular-nums ${
              telemetry.distanceCm < programConfig.stopDistanceCm
                ? 'text-rose-500'
                : telemetry.distanceCm < programConfig.stopDistanceCm + 20
                ? 'text-amber-500'
                : 'text-emerald-500'
            }`}
          >
            {telemetry.distanceCm}cm
          </span>
        </div>
      </div>

      {/* Unified Docked ESP32 Car Lab Console (Drive, Radar, Code, Tests, Pinout/BOM) */}
      <ArenaCarLabPanel
        lang={lang}
        open={carLabOpen}
        onClose={() => setCarLabOpen(false)}
        driveMode={driveMode}
        onDriveModeChange={(mode) => {
          setDriveMode(mode);
          setManualCommand('stop');
          persist({ driveMode: mode });
        }}
        running={running}
        onToggleRun={() => setRunning((v) => !v)}
        speedPct={speedPct}
        onSpeedChange={(val) => {
          setSpeedPct(val);
          persist({ speedPct: val });
        }}
        manualCommand={manualCommand}
        onManualCommand={setManualCommand}
        cameraMode={camMode}
        onCameraModeChange={setCamMode}
        onResetCar={resetCarPose}
        showObstacles={showObstacles}
        onToggleObstacles={() => setShowObstacles((v) => !v)}
        telemetry={telemetry}
        bestAvoided={saved.bestAvoided}
        obstacles={activeMapBoxes}
        arenaHalfSize={activeArenaHalf}
        programConfig={programConfig}
        onChangeProgramConfig={(next) => {
          setProgramConfig(next);
          persist({ programConfig: next });
        }}
        obstacleLog={obstacleLog}
        onClearObstacleLog={() => setObstacleLog([])}
        testStatuses={testStatuses}
        testSummary={testSummary}
        onRunTest={(id) => startTest(id)}
        onRunAllTests={handleRunAllTests}
        onResetTests={handleResetTests}
        onToggleSafetyDividerConfirm={() => {
          const isPassed = testStatuses.safety_divider === 'passed';
          setTestStatuses((s) => ({ ...s, safety_divider: isPassed ? 'pending' : 'passed' }));
          setTestSummary((s) => ({
            ...s,
            safety_divider: isPassed
              ? ''
              : isAr
              ? 'تم تأكيد مقسم الجهد 1kΩ + 2kΩ'
              : '1kΩ + 2kΩ voltage divider confirmed',
          }));
        }}
        checkedBomIds={saved.checkedBomIds}
        onToggleBomItem={(id) => {
          const exists = saved.checkedBomIds.includes(id);
          const next = exists ? saved.checkedBomIds.filter((x) => x !== id) : [...saved.checkedBomIds, id];
          persist({ checkedBomIds: next });
        }}
        isCustomWorld={Boolean(worldSpec)}
        isRobotActor={actor === 'lite_rover'}
      />
    </div>
  );
};
