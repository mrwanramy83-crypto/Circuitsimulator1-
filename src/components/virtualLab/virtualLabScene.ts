import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  LabCameraView,
  UNO_ASSEMBLY_STEPS,
  UnoInspectPartId,
  UserWire,
  VirtualLabMode,
} from '../../types/virtualLab';
import {
  createAtmegaTexture,
  createBrushedAluminumBumpTexture,
  createKnobDialTexture,
  createPotPcbTexture,
  createServoLabelTexture,
  createSoftShadowTexture,
  createStudioGreyGridTexture,
  createUnoBottomTexture,
  createUnoBumpTexture,
  createUnoTopTexture,
} from './unoTextures';

export interface ProjectedLabel {
  id: string;
  x: number;
  y: number;
  visible: boolean;
}

export interface VirtualLabCallbacks {
  onPinClick: (pinId: string) => void;
  onPartClick: (partId: UnoInspectPartId) => void;
  onLabelsUpdate: (labels: ProjectedLabel[]) => void;
}

export interface VirtualLabState {
  mode: VirtualLabMode;
  running: boolean;
  knobValue: number; // 0..1023
  allWiresConnected: boolean;
  selectedPinId: string | null;
  assemblyStep: number; // 0 = all assembled, 1..9 = exploded focus step
  exploded: boolean;
  highlightPartId: UnoInspectPartId | null;
  highlightTone: 'ok' | 'bad' | 'info';
  wires: UserWire[];
}

const PCB_W = 4.2;
const PCB_H = 0.14;
const PCB_D = 3.15;
const UNO_BASE_Y = 0.34;
const UNO_EXPLORE_X = 0;
const UNO_MISSION_X = -1.25;

// Reusable scratch vectors (zero per-frame allocations)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();

function texToLocal(px: number, py: number): { x: number; z: number } {
  return {
    x: (px / 1024 - 0.5) * PCB_W,
    z: (py / 768 - 0.5) * PCB_D,
  };
}

function detectSoftwareGl(renderer: THREE.WebGLRenderer): boolean {
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    if (dbg) {
      const info = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      if (/swiftshader|llvmpipe|software|mesa offscreen|subzero/i.test(info)) {
        return true;
      }
    }
    const base = String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software/i.test(base);
  } catch {
    return false;
  }
}

interface PartEntry {
  group: THREE.Group;
  baseY: number;
  explodeY: number;
  stepIndex: number; // 1..9
}

interface PinNode {
  id: string;
  mesh: THREE.Mesh;
  ring: THREE.Mesh;
  worldAnchor: THREE.Object3D;
  labelAnchor: THREE.Object3D;
}

export class VirtualLabEngine {
  private container: HTMLElement;
  private callbacks: VirtualLabCallbacks;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private resizeObserver: ResizeObserver;
  private isSoftwareGl: boolean;
  private disposed = false;
  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;

  // Groups
  private unoGroup = new THREE.Group();
  private potGroup = new THREE.Group();
  private servoGroup = new THREE.Group();
  private wiresGroup = new THREE.Group();
  private unoShadow: THREE.Mesh;
  private potShadow: THREE.Mesh;
  private servoShadow: THREE.Mesh;
  private floorMesh: THREE.Mesh;

  // Interactive references
  private parts = new Map<UnoInspectPartId, PartEntry>();
  private partPickTargets: THREE.Object3D[] = [];
  private pinNodes = new Map<string, PinNode>();
  private pinPickTargets: THREE.Object3D[] = [];
  private highlightBox: THREE.Mesh;
  private highlightMat: THREE.MeshBasicMaterial;
  private knobRotor!: THREE.Group;
  private servoHorn!: THREE.Group;
  private ledOnMat!: THREE.MeshStandardMaterial;
  private ledLMat!: THREE.MeshStandardMaterial;

  // Camera transition targets
  private camGoalPos = new THREE.Vector3(0.4, 5.2, 6.2);
  private camGoalTarget = new THREE.Vector3(0, 0.45, 0);
  private transitioningCam = false;

  // Animated values
  private currentUnoX = UNO_MISSION_X;
  private currentKnobAngle = 0;
  private currentServoAngle = 0;
  private highlightTimer = 0;
  private wiresSignature = '';
  private labelAnchors: Array<{ id: string; obj: THREE.Object3D }> = [];
  private projectedLabels: ProjectedLabel[] = [];

  // Raycasting
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };

  // Current state
  private state: VirtualLabState = {
    mode: 'mission',
    running: false,
    knobValue: 512,
    allWiresConnected: false,
    selectedPinId: null,
    assemblyStep: 0,
    exploded: false,
    highlightPartId: null,
    highlightTone: 'info',
    wires: [],
  };

  // Tracked disposables
  private textures: THREE.Texture[] = [];
  private wireGeometries: THREE.BufferGeometry[] = [];
  private wireMaterials: THREE.Material[] = [];

  // Software GL pacing
  private pendingFence: WebGLSync | null = null;
  private fencePollTimer = 0;

  constructor(container: HTMLElement, callbacks: VirtualLabCallbacks, initial: VirtualLabState) {
    this.container = container;
    this.callbacks = callbacks;
    this.state = { ...initial };
    this.currentUnoX = initial.mode === 'explore' ? UNO_EXPLORE_X : UNO_MISSION_X;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.isSoftwareGl = detectSoftwareGl(this.renderer);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Scene & Studio Grey Backdrop
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#E8ECF1');
    this.scene.fog = new THREE.Fog('#E8ECF1', 18, 44);

    // Environment PMREM
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.65;

    // Camera
    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    this.camera.position.copy(this.camGoalPos);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 2.6;
    this.controls.maxDistance = 15;
    // Keep camera above the workbench plane (prevent viewing underside of the model)
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minPolarAngle = 0.06;
    this.controls.target.copy(this.camGoalTarget);
    this.controls.addEventListener('start', () => {
      this.transitioningCam = false;
    });

    // Studio Lighting
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#CBD5E1', 0.9);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight('#FFFBF0', 1.65);
    key.position.set(5.5, 9.5, 6.0);
    if (!this.isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 26;
      const d = 6.5;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    this.scene.add(key);

    const rim = new THREE.DirectionalLight('#DCEBFF', 0.55);
    rim.position.set(-6.0, 4.0, -5.5);
    this.scene.add(rim);

    // Grey Studio Grid Floor (FrontSide so Bottom View looks right through to bottom copper pads)
    const gridTex = createStudioGreyGridTexture(maxAniso);
    this.textures.push(gridTex);
    const floorGeo = new THREE.PlaneGeometry(42, 42);
    const floorMat = new THREE.MeshStandardMaterial({
      map: gridTex,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.FrontSide,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = 0;
    this.floorMesh.receiveShadow = !this.isSoftwareGl;
    this.scene.add(this.floorMesh);

    // Soft contact shadows
    const shadowTex = createSoftShadowTexture();
    this.textures.push(shadowTex);
    const makeShadow = (w: number, d: number) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(w, d),
        new THREE.MeshBasicMaterial({
          map: shadowTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
          side: THREE.FrontSide,
        })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.004;
      m.renderOrder = 1;
      return m;
    };
    this.unoShadow = makeShadow(5.4, 4.2);
    this.potShadow = makeShadow(2.2, 2.2);
    this.servoShadow = makeShadow(2.7, 1.9);
    this.scene.add(this.unoShadow, this.potShadow, this.servoShadow);

    // Build hardware assemblies
    this.buildUnoR3(maxAniso);
    this.buildPotentiometer(maxAniso);
    this.buildServo();

    this.unoGroup.position.set(this.currentUnoX, UNO_BASE_Y, 0);
    this.potGroup.position.set(2.45, 0.08, 1.05);
    this.servoGroup.position.set(2.45, 0.08, -1.05);

    this.scene.add(this.unoGroup, this.potGroup, this.servoGroup, this.wiresGroup);

    // Subtle part highlight wireframe box (shown on quiz feedback or assembly step)
    this.highlightMat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      wireframe: false,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    this.highlightBox = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.highlightMat);
    this.highlightBox.visible = false;
    this.scene.add(this.highlightBox);

    // Label anchors for crisp floating titles
    const addLabelAnchor = (id: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
      const obj = new THREE.Object3D();
      obj.position.set(x, y, z);
      parent.add(obj);
      this.labelAnchors.push({ id, obj });
    };
    addLabelAnchor('uno', this.unoGroup, 0, 0.92, -0.15);
    addLabelAnchor('pot', this.potGroup, 0, 1.15, 0);
    addLabelAnchor('servo', this.servoGroup, 0, 1.32, 0);

    // Pre-allocate projected label array
    this.projectedLabels = this.labelAnchors.map((a) => ({ id: a.id, x: 0, y: 0, visible: false }));

    // Apply initial mode visibility and wires
    this.applyState(initial, true);
    this.setCameraView('iso', true);

    // Events
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);

    // Compile once on hardware WebGL
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private registerPart(
    id: UnoInspectPartId,
    group: THREE.Group,
    baseY: number,
    explodeY: number
  ): void {
    const stepSpec = UNO_ASSEMBLY_STEPS.find((s) => s.partId === id);
    const stepIndex = stepSpec ? stepSpec.step : 1;
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.userData.unoPartId = id;
        this.partPickTargets.push(obj);
      }
    });
    this.parts.set(id, { group, baseY, explodeY, stepIndex });
  }

  private registerPin(
    id: string,
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    color: string
  ): void {
    const padGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.08, 18);
    const padMat = new THREE.MeshStandardMaterial({
      color,
      metalness: 0.45,
      roughness: 0.35,
    });
    const mesh = new THREE.Mesh(padGeo, padMat);
    mesh.position.set(x, y, z);
    mesh.userData.pinId = id;

    // Larger invisible hit helper for effortless mobile touch
    const hitGeo = new THREE.SphereGeometry(0.21, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.pinId = id;
    mesh.add(hitMesh);

    const ringGeo = new THREE.RingGeometry(0.135, 0.195, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#0284c7',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.048, z);
    ring.visible = false;

    const worldAnchor = new THREE.Object3D();
    worldAnchor.position.set(x, y + 0.055, z);

    const labelAnchor = new THREE.Object3D();
    labelAnchor.position.set(x, y + 0.22, z);

    parent.add(mesh, ring, worldAnchor, labelAnchor);
    this.pinPickTargets.push(mesh, hitMesh);
    this.pinNodes.set(id, { id, mesh, ring, worldAnchor, labelAnchor });

    this.labelAnchors.push({ id: `pin:${id}`, obj: labelAnchor });
  }

  private buildUnoR3(maxAniso: number): void {
    const topTex = createUnoTopTexture(maxAniso);
    const bumpTex = createUnoBumpTexture(maxAniso);
    const brushedBump = createBrushedAluminumBumpTexture(maxAniso);
    const bottomTex = createUnoBottomTexture(maxAniso);
    const atmegaTex = createAtmegaTexture(maxAniso);
    this.textures.push(topTex, bumpTex, brushedBump, bottomTex, atmegaTex);

    // 1. PCB
    const pcbGroup = new THREE.Group();
    const edgeMat = new THREE.MeshStandardMaterial({
      color: '#02535A',
      roughness: 0.72,
      metalness: 0.04,
    });
    const topMat = new THREE.MeshPhysicalMaterial({
      map: topTex,
      bumpMap: bumpTex,
      bumpScale: 0.036,
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.52,
      clearcoatRoughness: 0.24,
    });
    const bottomMat = new THREE.MeshStandardMaterial({
      map: bottomTex,
      bumpMap: bumpTex,
      bumpScale: 0.024,
      roughness: 0.42,
      metalness: 0.22,
    });
    const pcbMesh = new THREE.Mesh(new THREE.BoxGeometry(PCB_W, PCB_H, PCB_D), [
      edgeMat,
      edgeMat,
      topMat,
      bottomMat,
      edgeMat,
      edgeMat,
    ]);
    pcbMesh.castShadow = !this.isSoftwareGl;
    pcbMesh.receiveShadow = !this.isSoftwareGl;
    pcbGroup.add(pcbMesh);

    // Micro hardware details mounted on PCB (distinct PBR brushed aluminum, gold, matte epoxy)
    const aluMat = new THREE.MeshStandardMaterial({
      color: '#E2E8F0',
      bumpMap: brushedBump,
      bumpScale: 0.012,
      metalness: 0.94,
      roughness: 0.18,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      metalness: 0.92,
      roughness: 0.2,
    });
    const smdDarkMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.68,
      metalness: 0.06,
    });

    // 2× 47µF Electrolytic capacitors with polarity stripe & raised safety-vent cross
    [
      [-0.78, 0.92],
      [-0.42, 0.92],
    ].forEach(([cx, cz]) => {
      const capCan = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.28, 22), aluMat);
      capCan.position.set(cx, PCB_H / 2 + 0.14, cz);
      capCan.castShadow = !this.isSoftwareGl;
      const capStripe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.148, 0.148, 0.28, 12, 1, false, 0, Math.PI * 0.45),
        smdDarkMat
      );
      capStripe.position.set(cx, PCB_H / 2 + 0.14, cz);
      const capRim = new THREE.Mesh(new THREE.TorusGeometry(0.132, 0.016, 8, 20), aluMat);
      capRim.rotation.x = Math.PI / 2;
      capRim.position.set(cx, PCB_H / 2 + 0.278, cz);
      const vent1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.016), smdDarkMat);
      vent1.position.set(cx, PCB_H / 2 + 0.282, cz);
      const vent2 = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.012, 0.16), smdDarkMat);
      vent2.position.set(cx, PCB_H / 2 + 0.282, cz);
      pcbGroup.add(capCan, capStripe, capRim, vent1, vent2);
    });

    // AMS1117-5.0 Voltage regulator (SOT-223 + metallic heat tab)
    const regBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.18), smdDarkMat);
    regBody.position.set(-1.12, PCB_H / 2 + 0.04, 0.36);
    const regTab = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.14), aluMat);
    regTab.position.set(-1.12, PCB_H / 2 + 0.025, 0.23);
    pcbGroup.add(regBody, regTab);

    // ATmega16U2 USB-to-Serial IC (45-deg rotated QFP-32 behind USB)
    const u2Chip = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.32), smdDarkMat);
    u2Chip.position.set(-0.98, PCB_H / 2 + 0.03, -0.58);
    u2Chip.rotation.y = Math.PI / 4;
    pcbGroup.add(u2Chip);

    // Golden PPTC polyfuse next to USB-B
    const polyfuse = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.18), goldMat);
    polyfuse.position.set(-1.42, PCB_H / 2 + 0.03, -0.22);
    pcbGroup.add(polyfuse);

    // 2× ICSP 2×3 gold programming headers
    const pinGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.22, 8);
    const buildIcsp = (ix: number, iz: number) => {
      const headerBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.34), smdDarkMat);
      headerBase.position.set(ix, PCB_H / 2 + 0.035, iz);
      pcbGroup.add(headerBase);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 2; c++) {
          const pin = new THREE.Mesh(pinGeo, goldMat);
          pin.position.set(ix + (c - 0.5) * 0.1, PCB_H / 2 + 0.12, iz + (r - 1) * 0.1);
          pcbGroup.add(pin);
        }
      }
    };
    buildIcsp(1.78, -0.02);
    buildIcsp(-0.46, -0.94);

    // Physical brass mounting hole rings
    const ringGeo = new THREE.TorusGeometry(0.088, 0.024, 10, 20);
    [
      [60, 70],
      [964, 70],
      [964, 698],
      [180, 698],
    ].forEach(([px, py]) => {
      const p = texToLocal(px, py);
      const rMesh = new THREE.Mesh(ringGeo, goldMat);
      rMesh.rotation.x = Math.PI / 2;
      rMesh.position.set(p.x, PCB_H / 2 + 0.008, p.z);
      pcbGroup.add(rMesh);
    });

    // Tiny status LEDs (ON green, L amber)
    this.ledOnMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    this.ledLMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      emissive: '#f59e0b',
      emissiveIntensity: 0.15,
      roughness: 0.2,
    });
    const onPos = texToLocal(835, 360);
    const onBezel = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.042, 0.105), aluMat);
    onBezel.position.set(onPos.x, PCB_H / 2 + 0.02, onPos.z);
    const ledOn = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, 0.07), this.ledOnMat);
    ledOn.position.set(onPos.x, PCB_H / 2 + 0.036, onPos.z);
    const lPos = texToLocal(385, 195);
    const lBezel = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.042, 0.105), aluMat);
    lBezel.position.set(lPos.x, PCB_H / 2 + 0.02, lPos.z);
    const ledL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.068, 0.07), this.ledLMat);
    ledL.position.set(lPos.x, PCB_H / 2 + 0.036, lPos.z);
    pcbGroup.add(onBezel, ledOn, lBezel, ledL);

    // Standoff brass feet
    const footGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.26, 12);
    const footMat = new THREE.MeshStandardMaterial({
      color: '#C8A24A',
      metalness: 0.78,
      roughness: 0.3,
    });
    [
      [60, 70],
      [964, 70],
      [964, 698],
      [180, 698],
    ].forEach(([px, py]) => {
      const p = texToLocal(px, py);
      const foot = new THREE.Mesh(footGeo, footMat);
      foot.position.set(p.x, -PCB_H / 2 - 0.13, p.z);
      pcbGroup.add(foot);
    });
    this.unoGroup.add(pcbGroup);
    this.registerPart('pcb', pcbGroup, 0, 0);

    // 2. ATmega328P DIP-28 chip + socket
    const atmegaGroup = new THREE.Group();
    const chipX = 0.65;
    const chipZ = 0.42;
    const socket = new THREE.Mesh(
      new THREE.BoxGeometry(1.75, 0.12, 0.56),
      new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.65 })
    );
    socket.position.set(chipX, PCB_H / 2 + 0.06, chipZ);
    const icBodyMat = new THREE.MeshStandardMaterial({ color: '#181C22', roughness: 0.42, metalness: 0.15 });
    const icTopMat = new THREE.MeshStandardMaterial({ map: atmegaTex, roughness: 0.45, metalness: 0.1 });
    const ic = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.14, 0.46), [
      icBodyMat,
      icBodyMat,
      icTopMat,
      icBodyMat,
      icBodyMat,
      icBodyMat,
    ]);
    ic.position.set(chipX, PCB_H / 2 + 0.16, chipZ);
    ic.castShadow = !this.isSoftwareGl;
    const legGeo = new THREE.BoxGeometry(0.03, 0.14, 0.04);
    const legMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.85, roughness: 0.25 });
    for (let i = 0; i < 14; i++) {
      const lx = chipX - 0.72 + i * 0.11;
      const leg1 = new THREE.Mesh(legGeo, legMat);
      leg1.position.set(lx, PCB_H / 2 + 0.11, chipZ + 0.24);
      const leg2 = new THREE.Mesh(legGeo, legMat);
      leg2.position.set(lx, PCB_H / 2 + 0.11, chipZ - 0.24);
      atmegaGroup.add(leg1, leg2);
    }
    atmegaGroup.add(socket, ic);
    this.unoGroup.add(atmegaGroup);
    this.registerPart('atmega', atmegaGroup, 0, 1.05);

    // 3. USB-B Port with brushed metal shield
    const usbGroup = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({
      color: '#D1D5DB',
      bumpMap: brushedBump,
      bumpScale: 0.014,
      metalness: 0.92,
      roughness: 0.18,
    });
    const usbBody = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.56, 0.64), metalMat);
    usbBody.position.set(-PCB_W / 2 + 0.26, PCB_H / 2 + 0.28, -0.78);
    usbBody.castShadow = !this.isSoftwareGl;
    const usbCavity = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.36, 0.42),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.8 })
    );
    usbCavity.position.set(-PCB_W / 2 - 0.15, PCB_H / 2 + 0.28, -0.78);
    usbGroup.add(usbBody, usbCavity);
    this.unoGroup.add(usbGroup);
    this.registerPart('usb', usbGroup, 0, 1.15);

    // 4. DC Barrel Jack
    const dcGroup = new THREE.Group();
    const blackPlastic = new THREE.MeshStandardMaterial({ color: '#1F2937', roughness: 0.58 });
    const dcBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.5), blackPlastic);
    dcBody.position.set(-PCB_W / 2 + 0.28, PCB_H / 2 + 0.27, 0.88);
    dcBody.castShadow = !this.isSoftwareGl;
    const dcBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.24, 16), blackPlastic);
    dcBarrel.rotation.z = Math.PI / 2;
    dcBarrel.position.set(-PCB_W / 2 - 0.1, PCB_H / 2 + 0.27, 0.88);
    const dcPin = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.2, 10), metalMat);
    dcPin.rotation.z = Math.PI / 2;
    dcPin.position.set(-PCB_W / 2 - 0.12, PCB_H / 2 + 0.27, 0.88);
    dcGroup.add(dcBody, dcBarrel, dcPin);
    this.unoGroup.add(dcGroup);
    this.registerPart('dc_jack', dcGroup, 0, 1.0);

    // 5. 16MHz Crystal Oscillator
    const crystalGroup = new THREE.Group();
    const crystalBase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.18), metalMat);
    crystalBase.position.set(-0.55, PCB_H / 2 + 0.07, 0.42);
    const cEnd1 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14), metalMat);
    cEnd1.position.set(-0.78, PCB_H / 2 + 0.07, 0.42);
    const cEnd2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 14), metalMat);
    cEnd2.position.set(-0.32, PCB_H / 2 + 0.07, 0.42);
    crystalGroup.add(crystalBase, cEnd1, cEnd2);
    this.unoGroup.add(crystalGroup);
    this.registerPart('crystal', crystalGroup, 0, 0.85);

    // 6. Reset Button
    const resetGroup = new THREE.Group();
    const rPos = texToLocal(102, 118);
    const rBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.32), metalMat);
    rBase.position.set(rPos.x + 0.14, PCB_H / 2 + 0.06, rPos.z + 0.12);
    const rCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.12, 16),
      new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.35 })
    );
    rCap.position.set(rPos.x + 0.14, PCB_H / 2 + 0.15, rPos.z + 0.12);
    resetGroup.add(rBase, rCap);
    this.unoGroup.add(resetGroup);
    this.registerPart('reset_btn', resetGroup, 0, 0.92);

    // 7. Digital Headers (0–13)
    const dGroup = new THREE.Group();
    const dMid = texToLocal(595, 48);
    const dStrip = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.34, 0.2), blackPlastic);
    dStrip.position.set(dMid.x, PCB_H / 2 + 0.17, dMid.z);
    dStrip.castShadow = !this.isSoftwareGl;
    dGroup.add(dStrip);
    const holeMat = new THREE.MeshBasicMaterial({ color: '#090D16' });
    const holeGeo = new THREE.BoxGeometry(0.08, 0.02, 0.08);
    for (let i = 0; i < 14; i++) {
      const hp = texToLocal(285 + i * 48, 48);
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.set(hp.x, PCB_H / 2 + 0.342, hp.z);
      dGroup.add(hole);
    }
    this.unoGroup.add(dGroup);
    this.registerPart('headers_digital', dGroup, 0, 1.3);

    // 8. Analog Headers (A0–A5)
    const aGroup = new THREE.Group();
    const aMid = texToLocal(765, 720);
    const aStrip = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.34, 0.2), blackPlastic);
    aStrip.position.set(aMid.x, PCB_H / 2 + 0.17, aMid.z);
    aStrip.castShadow = !this.isSoftwareGl;
    aGroup.add(aStrip);
    for (let i = 0; i < 6; i++) {
      const hp = texToLocal(635 + i * 52, 720);
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.set(hp.x, PCB_H / 2 + 0.342, hp.z);
      aGroup.add(hole);
    }
    this.unoGroup.add(aGroup);
    this.registerPart('headers_analog', aGroup, 0, 1.3);

    // 9. Power Headers (3.3V / 5V / GND / VIN)
    const pGroup = new THREE.Group();
    const pMid = texToLocal(390, 720);
    const pStrip = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.34, 0.2), blackPlastic);
    pStrip.position.set(pMid.x, PCB_H / 2 + 0.17, pMid.z);
    pStrip.castShadow = !this.isSoftwareGl;
    pGroup.add(pStrip);
    for (let i = 0; i < 5; i++) {
      const hp = texToLocal(290 + i * 50, 720);
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.set(hp.x, PCB_H / 2 + 0.342, hp.z);
      pGroup.add(hole);
    }
    this.unoGroup.add(pGroup);
    this.registerPart('headers_power', pGroup, 0, 1.3);

    // Register clickable mission pins on Uno R3
    const p5v = texToLocal(340, 720);
    const pGnd = texToLocal(390, 720);
    const pA0 = texToLocal(635, 720);
    const pD9 = texToLocal(285 + 4 * 48, 48);

    this.registerPin('uno_5v', this.unoGroup, p5v.x, PCB_H / 2 + 0.38, p5v.z, '#ef4444');
    this.registerPin('uno_gnd', this.unoGroup, pGnd.x, PCB_H / 2 + 0.38, pGnd.z, '#1e293b');
    this.registerPin('uno_a0', this.unoGroup, pA0.x, PCB_H / 2 + 0.38, pA0.z, '#f59e0b');
    this.registerPin('uno_d9', this.unoGroup, pD9.x, PCB_H / 2 + 0.38, pD9.z, '#eab308');
  }

  private buildPotentiometer(maxAniso: number): void {
    const dialTex = createKnobDialTexture(maxAniso);
    const potPcbTex = createPotPcbTexture(maxAniso);
    this.textures.push(dialTex, potPcbTex);

    // Breakout PCB base with silkscreen labels
    const pcbSideMat = new THREE.MeshStandardMaterial({ color: '#0B3B47', roughness: 0.55, metalness: 0.1 });
    const pcbTopMat = new THREE.MeshStandardMaterial({ map: potPcbTex, roughness: 0.42, metalness: 0.12 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 1.35), [
      pcbSideMat,
      pcbSideMat,
      pcbTopMat,
      pcbSideMat,
      pcbSideMat,
      pcbSideMat,
    ]);
    base.castShadow = !this.isSoftwareGl;
    base.receiveShadow = !this.isSoftwareGl;
    this.potGroup.add(base);

    // Dial face plate
    const dial = new THREE.Mesh(
      new THREE.CylinderGeometry(0.56, 0.56, 0.04, 36),
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.44, metalness: 0.06 })
    );
    dial.position.set(0.08, 0.09, -0.06);
    this.potGroup.add(dial);

    // Metallic pot collar + hexagonal retaining nut
    const metalMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', metalness: 0.88, roughness: 0.2 });
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.18, 24), metalMat);
    collar.position.set(0.08, 0.18, -0.06);
    collar.castShadow = !this.isSoftwareGl;
    const hexNut = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.07, 6), metalMat);
    hexNut.position.set(0.08, 0.28, -0.06);
    this.potGroup.add(collar, hexNut);

    // Rotating knurled knob with 16 physical grip ribs
    this.knobRotor = new THREE.Group();
    this.knobRotor.position.set(0.08, 0.29, -0.06);
    const knobBodyMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.38, metalness: 0.18 });
    const knobBody = new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.305, 0.36, 28), knobBodyMat);
    knobBody.position.y = 0.18;
    knobBody.castShadow = !this.isSoftwareGl;

    const ribGeo = new THREE.BoxGeometry(0.032, 0.31, 0.04);
    const ribs = new THREE.InstancedMesh(ribGeo, knobBodyMat, 16);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 0.288, 0.18, Math.sin(a) * 0.288);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      ribs.setMatrixAt(i, dummy.matrix);
    }
    ribs.instanceMatrix.needsUpdate = true;
    this.knobRotor.add(ribs);

    const knobCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.235, 0.235, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.28, metalness: 0.65 })
    );
    knobCap.position.y = 0.365;
    const pointer = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.05, 0.24),
      new THREE.MeshStandardMaterial({ color: '#F59E0B', emissive: '#D97706', emissiveIntensity: 0.35 })
    );
    pointer.position.set(0, 0.385, -0.1);
    this.knobRotor.add(knobBody, knobCap, pointer);
    this.potGroup.add(this.knobRotor);

    // 3 Brass pin pads facing Uno (left edge of breakout)
    const pinBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.18, 0.96),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.6 })
    );
    pinBlock.position.set(-0.66, 0.14, 0);
    this.potGroup.add(pinBlock);

    this.registerPin('pot_vcc', this.potGroup, -0.68, 0.24, 0.32, '#dc2626');
    this.registerPin('pot_sig', this.potGroup, -0.68, 0.24, 0, '#f59e0b');
    this.registerPin('pot_gnd', this.potGroup, -0.68, 0.24, -0.32, '#1e293b');
  }

  private buildServo(): void {
    const servoLabelTex = createServoLabelTexture(4);
    this.textures.push(servoLabelTex);

    // Classic SG90 micro servo body (glossy clearcoat cobalt housing)
    const blueBodyMat = new THREE.MeshPhysicalMaterial({
      color: '#1D4ED8',
      roughness: 0.24,
      metalness: 0.06,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const labelSideMat = new THREE.MeshStandardMaterial({
      map: servoLabelTex,
      roughness: 0.38,
      metalness: 0.05,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.72, 0.82), [
      blueBodyMat,
      blueBodyMat,
      blueBodyMat,
      blueBodyMat,
      labelSideMat,
      labelSideMat,
    ]);
    body.position.set(0.15, 0.36, 0);
    body.castShadow = !this.isSoftwareGl;
    body.receiveShadow = !this.isSoftwareGl;
    this.servoGroup.add(body);

    // Mounting ears + 2 silver ear screws
    const ears = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.12, 0.8), blueBodyMat);
    ears.position.set(0.15, 0.56, 0);
    ears.castShadow = !this.isSoftwareGl;
    this.servoGroup.add(ears);

    const screwMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', metalness: 0.9, roughness: 0.2 });
    const screwGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.06, 12);
    [-0.72, 1.02].forEach((sx) => {
      const sc = new THREE.Mesh(screwGeo, screwMat);
      sc.position.set(sx, 0.635, 0);
      this.servoGroup.add(sc);
    });

    // 3-wire flat ribbon stub leading to connector block
    ['#ef4444', '#78350f', '#f59e0b'].forEach((hex, idx) => {
      const lead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.36, 8),
        new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45 })
      );
      lead.rotation.z = Math.PI / 2;
      lead.position.set(-0.62, 0.18, (1 - idx) * 0.16);
      this.servoGroup.add(lead);
    });

    // Gear tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.22, 28), blueBodyMat);
    tower.position.set(0.45, 0.8, 0);
    tower.castShadow = !this.isSoftwareGl;
    this.servoGroup.add(tower);

    // Small secondary gear dome
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.18, 20), blueBodyMat);
    dome.position.set(0.06, 0.76, 0);
    this.servoGroup.add(dome);

    // White rotating horn arm (0..180 deg) with drilled mounting holes
    this.servoHorn = new THREE.Group();
    this.servoHorn.position.set(0.45, 0.94, 0);
    const whiteMat = new THREE.MeshPhysicalMaterial({
      color: '#F8FAFC',
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.5,
    });
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.12, 24), whiteMat);
    hub.castShadow = !this.isSoftwareGl;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.08, 0.21), whiteMat);
    arm.position.set(0.36, 0.03, 0);
    arm.castShadow = !this.isSoftwareGl;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 18), whiteMat);
    tip.position.set(0.77, 0.03, 0);
    const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.16, 14), screwMat);
    const holeMat = new THREE.MeshBasicMaterial({ color: '#334155' });
    const holeGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.09, 10);
    [0.24, 0.39, 0.54, 0.69].forEach((hx) => {
      const h = new THREE.Mesh(holeGeo, holeMat);
      h.position.set(hx, 0.032, 0);
      this.servoHorn.add(h);
    });
    const marker = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.03, 0.055),
      new THREE.MeshStandardMaterial({ color: '#EF4444', roughness: 0.35 })
    );
    marker.position.set(0.68, 0.082, 0);
    this.servoHorn.add(hub, arm, tip, screw, marker);
    this.servoGroup.add(this.servoHorn);

    // 3-pin connector strip facing Uno
    const connBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.18, 0.84),
      new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.6 })
    );
    connBlock.position.set(-0.74, 0.14, 0);
    this.servoGroup.add(connBlock);

    this.registerPin('srv_vcc', this.servoGroup, -0.78, 0.24, 0.28, '#ef4444');
    this.registerPin('srv_gnd', this.servoGroup, -0.78, 0.24, 0, '#334155');
    this.registerPin('srv_sig', this.servoGroup, -0.78, 0.24, -0.28, '#eab308');
  }

  public applyState(next: VirtualLabState, force = false): void {
    const prevHighlight = this.state.highlightPartId;
    this.state = { ...next, wires: [...next.wires] };

    const showArena = next.mode !== 'explore';
    this.potGroup.visible = showArena;
    this.servoGroup.visible = showArena;
    this.potShadow.visible = showArena;
    this.servoShadow.visible = showArena;
    this.wiresGroup.visible = showArena;

    // Show/hide pin nodes only in arena/code modes
    this.pinNodes.forEach((node) => {
      node.mesh.visible = showArena;
      node.ring.visible = showArena && node.id === next.selectedPinId;
    });

    if (force) {
      this.currentUnoX = showArena ? UNO_MISSION_X : UNO_EXPLORE_X;
      this.unoGroup.position.x = this.currentUnoX;
      this.unoShadow.position.x = this.currentUnoX;
    }

    // Highlight box feedback
    if (next.highlightPartId && next.highlightPartId !== prevHighlight) {
      this.highlightTimer = 1.6;
    }
    this.updateHighlightBox();

    // Rebuild jumper wires if changed
    const sig = next.wires.map((w) => `${w.id}:${w.color}`).join(',');
    if (sig !== this.wiresSignature || force) {
      this.wiresSignature = sig;
      this.rebuildWires();
    }
  }

  private updateHighlightBox(): void {
    const targetId =
      this.state.highlightPartId ??
      (this.state.mode === 'explore' && this.state.assemblyStep > 0
        ? UNO_ASSEMBLY_STEPS[this.state.assemblyStep - 1]?.partId ?? null
        : null);

    if (!targetId) {
      this.highlightBox.visible = false;
      return;
    }
    const entry = this.parts.get(targetId);
    if (!entry) {
      this.highlightBox.visible = false;
      return;
    }
    const box = new THREE.Box3().setFromObject(entry.group);
    if (box.isEmpty()) {
      this.highlightBox.visible = false;
      return;
    }
    const size = box.getSize(_v1);
    const center = box.getCenter(_v2);
    this.highlightBox.position.copy(center);
    this.highlightBox.scale.set(size.x + 0.14, size.y + 0.14, size.z + 0.14);
    if (this.state.highlightTone === 'ok') {
      this.highlightMat.color.set('#10b981');
    } else if (this.state.highlightTone === 'bad') {
      this.highlightMat.color.set('#ef4444');
    } else {
      this.highlightMat.color.set('#0284c7');
    }
    this.highlightBox.visible = true;
  }

  private clearWires(): void {
    while (this.wiresGroup.children.length > 0) {
      this.wiresGroup.remove(this.wiresGroup.children[0]);
    }
    this.wireGeometries.forEach((g) => g.dispose());
    this.wireMaterials.forEach((m) => m.dispose());
    this.wireGeometries = [];
    this.wireMaterials = [];
  }

  private rebuildWires(): void {
    this.clearWires();
    this.scene.updateMatrixWorld(true);

    this.state.wires.forEach((wire, idx) => {
      const aNode = this.pinNodes.get(wire.from);
      const bNode = this.pinNodes.get(wire.to);
      if (!aNode || !bNode) return;

      const p0 = new THREE.Vector3();
      const p3 = new THREE.Vector3();
      aNode.worldAnchor.getWorldPosition(p0);
      bNode.worldAnchor.getWorldPosition(p3);

      const archY = Math.max(p0.y, p3.y) + 0.72 + (idx % 3) * 0.24;
      const p1 = new THREE.Vector3(
        THREE.MathUtils.lerp(p0.x, p3.x, 0.28),
        archY,
        THREE.MathUtils.lerp(p0.z, p3.z, 0.22) + (idx % 2 === 0 ? 0.12 : -0.12)
      );
      const p2 = new THREE.Vector3(
        THREE.MathUtils.lerp(p0.x, p3.x, 0.72),
        archY + 0.08,
        THREE.MathUtils.lerp(p0.z, p3.z, 0.78) + (idx % 2 === 0 ? 0.12 : -0.12)
      );

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
      const geo = new THREE.TubeGeometry(curve, 24, 0.036, 8, false);
      const mat = new THREE.MeshStandardMaterial({
        color: wire.color,
        roughness: 0.42,
        metalness: 0.1,
      });
      const tube = new THREE.Mesh(geo, mat);
      tube.castShadow = !this.isSoftwareGl;

      // Connector boots on both ends
      const bootGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.12, 10);
      const bootMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6 });
      const b0 = new THREE.Mesh(bootGeo, bootMat);
      b0.position.copy(p0);
      const b1 = new THREE.Mesh(bootGeo, bootMat);
      b1.position.copy(p3);

      this.wiresGroup.add(tube, b0, b1);
      this.wireGeometries.push(geo, bootGeo);
      this.wireMaterials.push(mat, bootMat);
    });
  }

  public setCameraView(view: LabCameraView, instant = false): void {
    const isArena = this.state.mode !== 'explore';
    const tx = isArena ? 0.25 : 0;
    const tz = 0;

    if (view === 'iso') {
      this.camGoalTarget.set(tx, 0.42, tz);
      this.camGoalPos.set(tx + (isArena ? 0.55 : 0.4), isArena ? 5.25 : 4.1, isArena ? 6.55 : 4.9);
    } else if (view === 'top' || view === 'bottom') {
      this.camGoalTarget.set(tx, 0.35, tz);
      this.camGoalPos.set(tx, isArena ? 8.15 : 6.1, 0.08);
    } else {
      this.camGoalTarget.set(tx, 0.55, tz);
      this.camGoalPos.set(tx, 1.85, isArena ? 7.2 : 5.4);
    }

    if (instant) {
      this.camera.position.copy(this.camGoalPos);
      this.controls.target.copy(this.camGoalTarget);
      this.controls.update();
      this.transitioningCam = false;
    } else {
      this.transitioningCam = true;
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    if (Math.hypot(dx, dy) > 8) return; // drag orbit, not tap

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Priority 1: Mission pin taps
    if (this.state.mode !== 'explore') {
      const pinHits = this.raycaster.intersectObjects(this.pinPickTargets, false);
      if (pinHits.length > 0) {
        const pinId = pinHits[0].object.userData.pinId as string | undefined;
        if (pinId) {
          this.callbacks.onPinClick(pinId);
          return;
        }
      }
    }

    // Priority 2: Uno R3 component inspection taps
    const partHits = this.raycaster.intersectObjects(this.partPickTargets, false);
    if (partHits.length > 0) {
      const partId = partHits[0].object.userData.unoPartId as UnoInspectPartId | undefined;
      if (partId) {
        this.callbacks.onPartClick(partId);
      }
    }
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private stepSimulation(dt: number): void {
    this.elapsed += dt;
    const targetUnoX = this.state.mode === 'explore' ? UNO_EXPLORE_X : UNO_MISSION_X;
    const prevX = this.unoGroup.position.x;
    this.currentUnoX = THREE.MathUtils.damp(this.currentUnoX, targetUnoX, 7, dt);
    this.unoGroup.position.x = this.currentUnoX;
    this.unoShadow.position.x = this.currentUnoX;

    // If Uno slid significantly while wires exist, keep wire ends attached cleanly
    if (Math.abs(this.currentUnoX - prevX) > 0.004 && this.state.wires.length > 0) {
      this.rebuildWires();
    }

    // Assembly / exploded animation on Uno R3 parts
    this.parts.forEach((entry) => {
      let targetY = entry.baseY;
      if (this.state.mode === 'explore') {
        if (this.state.exploded) {
          targetY = entry.baseY + entry.explodeY;
        } else if (this.state.assemblyStep > 0) {
          // Step-by-step assembly: parts <= step sit flush, later parts hover up
          targetY =
            entry.stepIndex <= this.state.assemblyStep
              ? entry.baseY
              : entry.baseY + entry.explodeY * 1.1;
          // Lift active step part slightly so student sees what's being mounted
          if (entry.stepIndex === this.state.assemblyStep && entry.stepIndex > 1) {
            targetY = entry.baseY + 0.14 + Math.sin(this.elapsed * 3.2) * 0.04;
          }
        }
      }
      entry.group.position.y = THREE.MathUtils.damp(entry.group.position.y, targetY, 8, dt);
    });

    // Potentiometer knob rotation (-135° .. +135°)
    const norm = this.state.knobValue / 1023;
    const targetKnobRad = THREE.MathUtils.degToRad(135 - norm * 270);
    this.currentKnobAngle = THREE.MathUtils.damp(this.currentKnobAngle, targetKnobRad, 12, dt);
    this.knobRotor.rotation.y = this.currentKnobAngle;

    // Servo horn rotation (0° .. 180°) when running & all 6 wires connected
    const active = this.state.running && this.state.allWiresConnected;
    const targetServoDeg = active ? norm * 180 : 0;
    const targetServoRad = THREE.MathUtils.degToRad(targetServoDeg);
    this.currentServoAngle = THREE.MathUtils.damp(this.currentServoAngle, targetServoRad, active ? 9 : 4, dt);
    this.servoHorn.rotation.y = -this.currentServoAngle;

    // Subtle board status LEDs (3D only)
    this.ledOnMat.emissiveIntensity = this.state.running ? 1.5 : 0.45;
    this.ledLMat.emissiveIntensity = active ? 0.5 + 0.7 * (0.5 + 0.5 * Math.sin(this.elapsed * 7)) : 0.12;

    // Fade contact shadows slightly when camera looks up from below floor
    const lookingFromBelow = this.camera.position.y < 0.04;
    const targetShadowOp = lookingFromBelow ? 0.08 : 0.72;
    (this.unoShadow.material as THREE.MeshBasicMaterial).opacity = targetShadowOp;

    // Highlight box timer update
    if (this.highlightTimer > 0) {
      this.highlightTimer -= dt;
      if (this.highlightTimer <= 0 && !this.state.highlightPartId) {
        this.highlightBox.visible = false;
      }
    }
    this.updateHighlightBox();

    // Camera preset smooth glide
    if (this.transitioningCam) {
      const k = 1 - Math.exp(-7 * dt);
      this.camera.position.lerp(this.camGoalPos, k);
      this.controls.target.lerp(this.camGoalTarget, k);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.04 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.04
      ) {
        this.transitioningCam = false;
      }
    }

    this.controls.update();
    this.updateProjectedLabels();
  }

  private updateProjectedLabels(): void {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    const showArena = this.state.mode !== 'explore';

    for (let i = 0; i < this.labelAnchors.length; i++) {
      const anchor = this.labelAnchors[i];
      const out = this.projectedLabels[i];
      const isPin = anchor.id.startsWith('pin:');
      if ((anchor.id === 'pot' || anchor.id === 'servo' || isPin) && !showArena) {
        out.visible = false;
        continue;
      }
      anchor.obj.getWorldPosition(_v3);
      _v3.project(this.camera);
      const inFront = _v3.z >= -1 && _v3.z <= 1;
      const x = (_v3.x * 0.5 + 0.5) * w;
      const y = (-_v3.y * 0.5 + 0.5) * h;
      out.x = x;
      out.y = y;
      out.visible = inFront && x >= -24 && x <= w + 24 && y >= -24 && y <= h + 24;
    }
    this.callbacks.onLabelsUpdate(this.projectedLabels);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    this.rafId = window.requestAnimationFrame(this.tick);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        gl.flush();
        this.pendingFence = sync;
        const poll = () => {
          if (this.disposed) return;
          if (!this.pendingFence) return;
          const status = gl.getSyncParameter(this.pendingFence, gl.SYNC_STATUS);
          if (status === gl.SIGNALED) {
            gl.deleteSync(this.pendingFence);
            this.pendingFence = null;
            this.fencePollTimer = window.setTimeout(cb, 32);
          } else {
            this.fencePollTimer = window.setTimeout(poll, 16);
          }
        };
        this.fencePollTimer = window.setTimeout(poll, 16);
        return;
      }
    }
    this.fencePollTimer = window.setTimeout(cb, 32);
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    const dt = Math.min(Math.max((now - this.lastTime) / 1000, 0.001), 0.05);
    this.lastTime = now;

    this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.scheduleNextFrame());
    } else {
      this.scheduleNextFrame();
    }
  };

  public dispose(): void {
    this.disposed = true;
    if (this.rafId) window.cancelAnimationFrame(this.rafId);
    if (this.fencePollTimer) window.clearTimeout(this.fencePollTimer);
    if (this.pendingFence) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.deleteSync === 'function') gl.deleteSync(this.pendingFence);
      this.pendingFence = null;
    }

    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    this.clearWires();

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });

    this.textures.forEach((t) => t.dispose());
    this.envRT.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
