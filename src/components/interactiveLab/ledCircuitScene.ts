import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  calculateLedCircuit,
  LabCameraPreset,
  LED_SPECS,
  LedCircuitMetrics,
  LedCircuitState,
  LessonPartId,
} from '../../types/interactiveLab';
import {
  createBatteryLabelTexture,
  createContactShadowTexture,
  createCreamGridTexture,
  createGlowSpriteTexture,
  createGreenWorkbenchTexture,
  createPotentiometerDialTexture,
} from './labTextures';

const MAT_TOP_Y = 0.24;
const PARTICLE_COUNT = 34;

// Pre-allocated math helpers (zero GC inside animation loop)
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _vTangent = new THREE.Vector3();
const _vScale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _up = new THREE.Vector3(0, 1, 0);
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

export interface LedSceneCallbacks {
  onToggleSwitch: () => void;
  onSelectPart: (part: LessonPartId) => void;
  onProjectLabels: (
    coords: Record<LessonPartId, { x: number; y: number; visible: boolean }>
  ) => void;
}

const CAMERA_PRESETS: Record<
  LabCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  iso: { pos: [0.3, 6.2, 8.6], target: [0, 0.55, 0.1] },
  top: { pos: [0, 11.4, 0.45], target: [0, 0.25, 0] },
  front: { pos: [0, 2.5, 9.6], target: [0, 0.8, 0.1] },
};

const PART_FOCUS_TARGETS: Record<
  LessonPartId,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  battery: { pos: [-5.2, 3.8, 3.8], target: [-2.75, 0.9, 0.2] },
  switch: { pos: [-0.9, 3.6, 2.7], target: [-0.35, 0.65, -1.25] },
  potentiometer: { pos: [4.8, 3.9, 3.2], target: [2.4, 0.85, -0.35] },
  led: { pos: [1.5, 3.3, 5.2], target: [0.35, 1.0, 1.4] },
};

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class LedCircuitEngine {
  private container: HTMLElement;
  private callbacks: LedSceneCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private envTarget: THREE.WebGLRenderTarget;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;

  private state: LedCircuitState;
  private metrics: LedCircuitMetrics;

  // Dynamic rig references
  private switchLeverPivot!: THREE.Group;
  private potKnobGroup!: THREE.Group;
  private ledDomeMat!: THREE.MeshPhysicalMaterial;
  private ledCoreMat!: THREE.MeshBasicMaterial;
  private ledHaloSprite!: THREE.Sprite;
  private ledHaloMat!: THREE.SpriteMaterial;
  private ledPointLight!: THREE.PointLight;
  private currentInstanced!: THREE.InstancedMesh;
  private currentMat!: THREE.MeshBasicMaterial;
  private flowCurve!: THREE.CatmullRomCurve3;
  private flowPhase = 0;
  private switchAngle = 0.5;
  private potAngle = 0;
  private ledBrightnessSmooth = 0;
  private focusRingMesh!: THREE.Mesh;
  private selectedPart: LessonPartId | null = null;
  private clickables: THREE.Object3D[] = [];
  private partAnchors: Record<LessonPartId, THREE.Vector3>;

  // Smooth camera transition
  private camAnimating = false;
  private pointerDownPos = { x: 0, y: 0 };

  // Track textures & disposables
  private texturesToDispose: THREE.Texture[] = [];
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialState: LedCircuitState,
    callbacks: LedSceneCallbacks
  ) {
    this.container = container;
    this.state = { ...initialState };
    this.metrics = calculateLedCircuit(initialState);
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.partAnchors = {
      battery: new THREE.Vector3(-2.75, MAT_TOP_Y + 1.95, 0.2),
      switch: new THREE.Vector3(-0.35, MAT_TOP_Y + 1.15, -1.25),
      potentiometer: new THREE.Vector3(2.4, MAT_TOP_Y + 1.55, -0.35),
      led: new THREE.Vector3(0.35, MAT_TOP_Y + 1.85, 1.4),
    };

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Cream engineering background + matching horizon fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#F5EFE3');
    this.scene.fog = new THREE.Fog('#F5EFE3', 19, 44);

    // Studio procedural environment map (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    pmrem.dispose();

    // Camera
    this.camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    this.camera.position.set(...CAMERA_PRESETS.iso.pos);

    // Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(...CAMERA_PRESETS.iso.target);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 17;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.06;
    this.controls.enablePan = false;
    this.controls.update();

    this.controls.addEventListener('start', this.handleControlsStart);

    // Lighting rig (warm key + cool sky/ground fill + soft rim)
    this.setupLighting();

    // Build floor, green workbench, composite hardware, wires, and current flow
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const shadowTex = createContactShadowTexture();
    this.texturesToDispose.push(shadowTex);

    this.buildEnvironment(maxAniso, shadowTex);
    const terminals = this.buildComponents(maxAniso, shadowTex);
    this.buildWiresAndFlow(terminals);
    this.buildFocusRing();

    // Apply initial visual states immediately
    this.switchAngle = this.state.switchClosed ? 0.52 : -0.52;
    this.potAngle = this.getTargetPotAngle(this.state.resistanceOhms);
    this.ledBrightnessSmooth = this.metrics.brightness;
    this.applyVisualState(0);

    // Pre-compile shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Event bindings
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('pointermove', this.handlePointerMove);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Start paced render loop
    this.clock.start();
    this.tick();
  }

  private setupLighting() {
    const hemi = new THREE.HemisphereLight(0xf6f8ff, 0xcabca5, 0.92);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff3dc, 1.85);
    key.position.set(6.5, 11, 7.5);
    key.castShadow = !this.isSoftwareGl;
    if (key.castShadow) {
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 30;
      const d = 7.5;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.02;
    }
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xdbeafe, 0.65);
    rim.position.set(-7, 6.5, -6);
    this.scene.add(rim);
  }

  private addContactShadow(
    parent: THREE.Object3D,
    tex: THREE.CanvasTexture,
    w: number,
    d: number,
    x: number,
    z: number,
    opacity = 0.42
  ) {
    const geo = new THREE.PlaneGeometry(w, d);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, MAT_TOP_Y + 0.006, z);
    parent.add(m);
  }

  private buildEnvironment(maxAniso: number, shadowTex: THREE.CanvasTexture) {
    // Cream engineering-grid floor
    const floorTex = createCreamGridTexture(maxAniso);
    this.texturesToDispose.push(floorTex);
    const floorGeo = new THREE.PlaneGeometry(60, 60);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.94,
      metalness: 0.0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Broad soft shadow under workbench tray
    const trayShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(10.6, 6.8),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    trayShadow.rotation.x = -Math.PI / 2;
    trayShadow.position.y = 0.008;
    this.scene.add(trayShadow);

    // Procedural grain bump map for workbench cutting mat & brushed metal
    const createLinearBump = (lines: number, contrast: number, rx = 2, ry = 2) => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const cx = c.getContext('2d')!;
      cx.fillStyle = '#808080';
      cx.fillRect(0, 0, 128, 128);
      for (let i = 0; i < lines; i++) {
        const y = (i / lines) * 128;
        const v = Math.max(0, Math.min(255, Math.round(128 + Math.sin(i * 1.9) * contrast)));
        cx.fillStyle = `rgb(${v},${v},${v})`;
        cx.fillRect(0, y, 128, 2);
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rx, ry);
      return t;
    };
    const matBump = createLinearBump(64, 34, 4, 4);
    const oakBump = createLinearBump(48, 52, 3, 1);
    this.texturesToDispose.push(matBump, oakBump);

    // Wooden beveled frame holding the green workbench cutting mat
    const baseGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3b444b,
      bumpMap: oakBump,
      bumpScale: 0.015,
      roughness: 0.52,
      metalness: 0.34,
    });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.22, 5.45), frameMat);
    frame.position.y = 0.11;
    frame.receiveShadow = true;
    frame.castShadow = true;
    baseGroup.add(frame);

    // Subtle oak trim strip around frame rim with grain relief
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xc2a37a,
      bumpMap: oakBump,
      bumpScale: 0.024,
      roughness: 0.78,
      metalness: 0.0,
    });
    const trimFront = new THREE.Mesh(new THREE.BoxGeometry(8.96, 0.06, 0.08), trimMat);
    trimFront.position.set(0, 0.20, 2.74);
    const trimBack = trimFront.clone();
    trimBack.position.z = -2.74;
    const trimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 5.54), trimMat);
    trimLeft.position.set(-4.46, 0.20, 0);
    const trimRight = trimLeft.clone();
    trimRight.position.x = 4.46;
    baseGroup.add(trimFront, trimBack, trimLeft, trimRight);

    // Green self-healing cutting mat surface with tactile micro-bump
    const matTex = createGreenWorkbenchTexture(maxAniso);
    this.texturesToDispose.push(matTex);
    const greenMat = new THREE.MeshStandardMaterial({
      map: matTex,
      bumpMap: matBump,
      bumpScale: 0.012,
      roughness: 0.92,
      metalness: 0.0,
    });
    const matMesh = new THREE.Mesh(new THREE.BoxGeometry(8.45, 0.04, 5.05), greenMat);
    matMesh.position.y = MAT_TOP_Y - 0.02;
    matMesh.receiveShadow = true;
    baseGroup.add(matMesh);

    // 4 Corner brass hex screws (InstancedMesh)
    const screwGeo = new THREE.CylinderGeometry(0.085, 0.085, 0.036, 6);
    const screwMat = new THREE.MeshStandardMaterial({
      color: 0xd4a94d,
      metalness: 0.94,
      roughness: 0.18,
    });
    const screws = new THREE.InstancedMesh(screwGeo, screwMat, 4);
    const screwCoords: Array<[number, number]> = [
      [-4.02, -2.32],
      [4.02, -2.32],
      [-4.02, 2.32],
      [4.02, 2.32],
    ];
    screwCoords.forEach(([sx, sz], i) => {
      _mat4.makeTranslation(sx, MAT_TOP_Y + 0.014, sz);
      screws.setMatrixAt(i, _mat4);
    });
    screws.instanceMatrix.needsUpdate = true;
    screws.computeBoundingSphere();
    baseGroup.add(screws);

    this.scene.add(baseGroup);
  }

  private tagPart(obj: THREE.Object3D, partId: LessonPartId) {
    obj.traverse((child) => {
      child.userData.partId = partId;
    });
    this.clickables.push(obj);
  }

  private buildComponents(
    maxAniso: number,
    shadowTex: THREE.CanvasTexture
  ): {
    batPos: THREE.Vector3;
    batNeg: THREE.Vector3;
    swIn: THREE.Vector3;
    swOut: THREE.Vector3;
    potIn: THREE.Vector3;
    potOut: THREE.Vector3;
    ledAnode: THREE.Vector3;
    ledCathode: THREE.Vector3;
  } {
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xdcb560,
      metalness: 0.94,
      roughness: 0.18,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xdbe4ee,
      metalness: 0.94,
      roughness: 0.15,
    });
    const darkPlasticMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.68,
      metalness: 0.05,
    });
    const redRingMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.42,
      metalness: 0.05,
    });
    const blueRingMat = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.42,
      metalness: 0.05,
    });

    // === 1. REGULATED DC BATTERY / POWER SOURCE (Left) ===
    const battery = new THREE.Group();
    battery.position.set(-2.75, MAT_TOP_Y, 0.2);
    this.addContactShadow(this.scene, shadowTex, 2.35, 2.9, -2.75, 0.2, 0.46);

    // Base plinth
    const batFoot = new THREE.Mesh(
      new THREE.BoxGeometry(1.65, 0.14, 2.15),
      darkPlasticMat
    );
    batFoot.position.y = 0.07;
    batFoot.castShadow = true;
    batFoot.receiveShadow = true;
    battery.add(batFoot);

    // Main body with procedural DC label on sides/top
    const batLabelTex = createBatteryLabelTexture(maxAniso);
    this.texturesToDispose.push(batLabelTex);
    const batBodyMat = new THREE.MeshStandardMaterial({
      color: 0x263241,
      roughness: 0.44,
      metalness: 0.25,
    });
    const batLabelMat = new THREE.MeshStandardMaterial({
      map: batLabelTex,
      roughness: 0.5,
      metalness: 0.1,
    });
    const batBody = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.18, 1.92), [
      batLabelMat,
      batBodyMat,
      batBodyMat,
      batBodyMat,
      batBodyMat,
      batBodyMat,
    ]);
    batBody.position.y = 0.73;
    batBody.castShadow = true;
    batBody.receiveShadow = true;
    battery.add(batBody);

    // Top anodized aluminum plate
    const batTop = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.08, 1.84),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 })
    );
    batTop.position.y = 1.36;
    batTop.castShadow = true;
    battery.add(batTop);

    // Terminal posts (+ red rear, - blue front)
    const makePost = (z: number, ringMat: THREE.MeshStandardMaterial) => {
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.14, 20), ringMat);
      collar.position.set(0.45, 1.46, z);
      collar.castShadow = true;
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.22, 6), brassMat);
      nut.position.set(0.45, 1.59, z);
      nut.castShadow = true;
      battery.add(collar, nut);
    };
    makePost(-0.56, redRingMat);
    makePost(0.56, blueRingMat);

    // Decorative side fins
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.78, 0.12),
        darkPlasticMat
      );
      fin.position.set(-0.75, 0.72, i * 0.32);
      battery.add(fin);
    }

    this.scene.add(battery);
    this.tagPart(battery, 'battery');

    // === 2. TOGGLE SWITCH (Top Center-Left, Clickable 3D Lever) ===
    const swGroup = new THREE.Group();
    swGroup.position.set(-0.35, MAT_TOP_Y, -1.25);
    this.addContactShadow(this.scene, shadowTex, 1.95, 1.35, -0.35, -1.25, 0.42);

    const swBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.28, 0.96),
      new THREE.MeshStandardMaterial({ color: 0xf1ece1, roughness: 0.65, metalness: 0.0 })
    );
    swBase.position.y = 0.14;
    swBase.castShadow = true;
    swBase.receiveShadow = true;
    swGroup.add(swBase);

    const swMount = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.62), brassMat);
    swMount.position.y = 0.32;
    swMount.castShadow = true;
    swGroup.add(swMount);

    const swBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.25, 0.18, 20), steelMat);
    swBezel.position.y = 0.45;
    swBezel.castShadow = true;
    swGroup.add(swBezel);

    // Animated pivot for toggle bat
    this.switchLeverPivot = new THREE.Group();
    this.switchLeverPivot.position.set(0, 0.48, 0);

    const leverStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.04, 0.56, 16),
      steelMat
    );
    leverStem.position.y = 0.26;
    leverStem.castShadow = true;
    this.switchLeverPivot.add(leverStem);

    const leverTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.115, 20, 16),
      redRingMat
    );
    leverTip.position.y = 0.56;
    leverTip.castShadow = true;
    this.switchLeverPivot.add(leverTip);

    swGroup.add(this.switchLeverPivot);

    // Switch side screw terminals
    const swTermL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 16), brassMat);
    swTermL.position.set(-0.56, 0.35, 0);
    const swTermR = swTermL.clone();
    swTermR.position.x = 0.56;
    swGroup.add(swTermL, swTermR);

    this.scene.add(swGroup);
    this.tagPart(swGroup, 'switch');

    // === 3. VARIABLE RESISTOR / POTENTIOMETER (Right) ===
    const potGroup = new THREE.Group();
    potGroup.position.set(2.4, MAT_TOP_Y, -0.35);
    this.addContactShadow(this.scene, shadowTex, 2.15, 2.15, 2.4, -0.35, 0.44);

    // Blue PCB base block
    const potBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.52, 0.16, 1.52),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.48, metalness: 0.18 })
    );
    potBase.position.y = 0.08;
    potBase.castShadow = true;
    potBase.receiveShadow = true;
    potGroup.add(potBase);

    // Engraved dial face plate
    const dialTex = createPotentiometerDialTexture(maxAniso);
    this.texturesToDispose.push(dialTex);
    const dialPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 1.38),
      new THREE.MeshStandardMaterial({
        map: dialTex,
        roughness: 0.55,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    dialPlate.rotation.x = -Math.PI / 2;
    dialPlate.position.y = 0.168;
    potGroup.add(dialPlate);

    // Metallic housing collar
    const potCan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.52, 0.44, 28),
      steelMat
    );
    potCan.position.y = 0.38;
    potCan.castShadow = true;
    potGroup.add(potCan);

    // Rotating knurled knob assembly
    this.potKnobGroup = new THREE.Group();
    this.potKnobGroup.position.set(0, 0.62, 0);

    const knobBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.41, 0.48, 28),
      darkPlasticMat
    );
    knobBody.position.y = 0.24;
    knobBody.castShadow = true;
    this.potKnobGroup.add(knobBody);

    // 16 Physical knurled grip ribs around knob perimeter
    const ribGeo = new THREE.BoxGeometry(0.042, 0.42, 0.048);
    const ribs = new THREE.InstancedMesh(ribGeo, darkPlasticMat, 16);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      _v1.set(Math.cos(a) * 0.388, 0.24, Math.sin(a) * 0.388);
      _quat.setFromAxisAngle(_up, -a);
      _vScale.set(1, 1, 1);
      _mat4.compose(_v1, _quat, _vScale);
      ribs.setMatrixAt(i, _mat4);
    }
    ribs.instanceMatrix.needsUpdate = true;
    this.potKnobGroup.add(ribs);

    const knobCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.5 })
    );
    knobCap.position.y = 0.49;
    this.potKnobGroup.add(knobCap);

    // High-contrast pointer indicator stripe
    const pointerBar = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.05, 0.28),
      new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.25,
        roughness: 0.3,
      })
    );
    pointerBar.position.set(0, 0.515, -0.14);
    this.potKnobGroup.add(pointerBar);

    potGroup.add(this.potKnobGroup);

    // 3 Brass terminal lugs along edges
    const potTermIn = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 14), brassMat);
    potTermIn.position.set(-0.22, 0.24, -0.66);
    const potTermOut = potTermIn.clone();
    potTermOut.position.set(0, 0.24, 0.66);
    const potTermNc = potTermIn.clone();
    potTermNc.position.set(0.38, 0.24, 0.66);
    potGroup.add(potTermIn, potTermOut, potTermNc);

    this.scene.add(potGroup);
    this.tagPart(potGroup, 'potentiometer');

    // === 4. 5MM LED ON EDUCATIONAL SOCKET (Front Center) ===
    const ledGroup = new THREE.Group();
    ledGroup.position.set(0.35, MAT_TOP_Y, 1.4);
    this.addContactShadow(this.scene, shadowTex, 1.9, 1.65, 0.35, 1.4, 0.42);

    // Cream ceramic socket block
    const ledBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.24, 1.18),
      new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.68, metalness: 0.0 })
    );
    ledBase.position.y = 0.12;
    ledBase.castShadow = true;
    ledBase.receiveShadow = true;
    ledGroup.add(ledBase);

    // Metallic bevel holder ring
    const ledCollar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.48, 0.16, 28),
      darkPlasticMat
    );
    ledCollar.position.y = 0.31;
    ledCollar.castShadow = true;
    ledGroup.add(ledCollar);

    // Anode (+) and Cathode (-) bent metal leads
    const leadGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.54, 12);
    const leadAnode = new THREE.Mesh(leadGeo, steelMat);
    leadAnode.position.set(0.24, 0.48, 0);
    const leadCathode = new THREE.Mesh(leadGeo, steelMat);
    leadCathode.position.set(-0.24, 0.44, 0);
    ledGroup.add(leadAnode, leadCathode);

    // Terminal binding posts for LED wires
    const ledTermA = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 16), brassMat);
    ledTermA.position.set(0.54, 0.31, 0);
    const ledTermK = ledTermA.clone();
    ledTermK.position.set(-0.54, 0.31, 0);
    ledGroup.add(ledTermA, ledTermK);

    // Tiny +/- polarity dots
    const plusDot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), redRingMat);
    plusDot.position.set(0.54, 0.25, 0.32);
    const minusDot = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 12), blueRingMat);
    minusDot.position.set(-0.54, 0.25, 0.32);
    ledGroup.add(plusDot, minusDot);

    // Internal metallic cathode reflector cup + die anvil inside clear LED dome
    const cupMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.075, 0.16, 16),
      steelMat
    );
    cupMesh.position.set(-0.08, 0.64, 0);
    ledGroup.add(cupMesh);

    // Inner bright semiconductor die core
    this.ledCoreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff8888'),
      transparent: true,
      opacity: 0.9,
    });
    const dieCore = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.28, 12), this.ledCoreMat);
    dieCore.position.y = 0.72;
    ledGroup.add(dieCore);

    // Glossy LED epoxy flange, barrel, and hemisphere dome
    this.ledDomeMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(LED_SPECS[this.state.ledColor].hex),
      emissive: new THREE.Color(LED_SPECS[this.state.ledColor].glowHex),
      emissiveIntensity: 0.8,
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: this.isSoftwareGl ? 0.82 : 0.92,
      transmission: this.isSoftwareGl ? 0 : 0.32,
      thickness: 0.6,
      ior: 1.52,
      depthWrite: false,
    });

    const ledFlange = new THREE.Mesh(
      new THREE.CylinderGeometry(0.41, 0.41, 0.12, 28),
      this.ledDomeMat
    );
    ledFlange.position.y = 0.56;
    ledFlange.renderOrder = 2;

    const ledBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.44, 28),
      this.ledDomeMat
    );
    ledBarrel.position.y = 0.84;
    ledBarrel.renderOrder = 2;

    const ledDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 28, 20, 0, Math.PI * 2, 0, Math.PI / 2),
      this.ledDomeMat
    );
    ledDome.position.y = 1.06;
    ledDome.renderOrder = 2;
    ledGroup.add(ledFlange, ledBarrel, ledDome);

    // Soft additive halo sprite around LED
    const glowTex = createGlowSpriteTexture();
    this.texturesToDispose.push(glowTex);
    this.ledHaloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: new THREE.Color(LED_SPECS[this.state.ledColor].glowHex),
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ledHaloSprite = new THREE.Sprite(this.ledHaloMat);
    this.ledHaloSprite.position.y = 0.96;
    this.ledHaloSprite.scale.set(2.4, 2.4, 1);
    this.ledHaloSprite.renderOrder = 3;
    ledGroup.add(this.ledHaloSprite);

    // Local light casting real LED glow onto the green workbench mat
    this.ledPointLight = new THREE.PointLight(
      new THREE.Color(LED_SPECS[this.state.ledColor].glowHex),
      0,
      5.5,
      1.7
    );
    this.ledPointLight.position.set(0, 1.05, 0);
    ledGroup.add(this.ledPointLight);

    this.scene.add(ledGroup);
    this.tagPart(ledGroup, 'led');

    return {
      batPos: new THREE.Vector3(-2.3, MAT_TOP_Y + 1.59, -0.36),
      batNeg: new THREE.Vector3(-2.3, MAT_TOP_Y + 1.59, 0.76),
      swIn: new THREE.Vector3(-0.91, MAT_TOP_Y + 0.36, -1.25),
      swOut: new THREE.Vector3(0.21, MAT_TOP_Y + 0.36, -1.25),
      potIn: new THREE.Vector3(2.18, MAT_TOP_Y + 0.28, -1.01),
      potOut: new THREE.Vector3(2.4, MAT_TOP_Y + 0.28, 0.31),
      ledAnode: new THREE.Vector3(0.89, MAT_TOP_Y + 0.32, 1.4),
      ledCathode: new THREE.Vector3(-0.19, MAT_TOP_Y + 0.32, 1.4),
    };
  }

  private buildWiresAndFlow(t: {
    batPos: THREE.Vector3;
    batNeg: THREE.Vector3;
    swIn: THREE.Vector3;
    swOut: THREE.Vector3;
    potIn: THREE.Vector3;
    potOut: THREE.Vector3;
    ledAnode: THREE.Vector3;
    ledCathode: THREE.Vector3;
  }) {
    const seg1 = [
      t.batPos,
      new THREE.Vector3(-1.85, MAT_TOP_Y + 1.08, -0.95),
      new THREE.Vector3(-1.25, MAT_TOP_Y + 0.56, -1.25),
      t.swIn,
    ];
    const seg2 = [
      t.swOut,
      new THREE.Vector3(0.95, MAT_TOP_Y + 0.58, -1.35),
      new THREE.Vector3(1.78, MAT_TOP_Y + 0.54, -1.24),
      t.potIn,
    ];
    const seg3 = [
      t.potOut,
      new THREE.Vector3(2.38, MAT_TOP_Y + 0.52, 1.05),
      new THREE.Vector3(1.68, MAT_TOP_Y + 0.58, 1.42),
      t.ledAnode,
    ];
    const seg4 = [
      t.ledCathode,
      new THREE.Vector3(-1.05, MAT_TOP_Y + 0.56, 1.56),
      new THREE.Vector3(-1.92, MAT_TOP_Y + 0.88, 1.24),
      t.batNeg,
    ];

    const wireSpecs = [
      { pts: seg1, color: 0xdc2626 }, // Red +
      { pts: seg2, color: 0xd97706 }, // Amber switched
      { pts: seg3, color: 0x0d9488 }, // Teal dimmed
      { pts: seg4, color: 0x2563eb }, // Blue GND return
    ];

    const plugMat = new THREE.MeshStandardMaterial({
      color: 0xd6b05c,
      metalness: 0.9,
      roughness: 0.25,
    });

    wireSpecs.forEach(({ pts, color }) => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.058, 12, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.48,
        metalness: 0.06,
      });
      const mesh = new THREE.Mesh(tubeGeo, tubeMat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      // End ferrule caps
      const startCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), plugMat);
      startCap.position.copy(pts[0]);
      const endCap = startCap.clone();
      endCap.position.copy(pts[pts.length - 1]);
      this.scene.add(startCap, endCap);
    });

    // Continuous closed loop curve matching wire path + straight internal jumps
    const loopPts = [
      ...seg1,
      new THREE.Vector3(-0.35, MAT_TOP_Y + 0.42, -1.25),
      ...seg2,
      new THREE.Vector3(2.4, MAT_TOP_Y + 0.42, -0.35),
      ...seg3,
      new THREE.Vector3(0.35, MAT_TOP_Y + 0.65, 1.4),
      ...seg4,
      new THREE.Vector3(-2.35, MAT_TOP_Y + 1.2, 0.2),
    ];
    this.flowCurve = new THREE.CatmullRomCurve3(loopPts, true, 'catmullrom', 0.3);

    // Instanced glowing charge carriers gliding along the closed loop
    const particleGeo = new THREE.SphereGeometry(0.088, 12, 10);
    this.currentMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#fef08a'),
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.currentInstanced = new THREE.InstancedMesh(
      particleGeo,
      this.currentMat,
      PARTICLE_COUNT
    );
    this.currentInstanced.frustumCulled = false;
    this.currentInstanced.renderOrder = 4;
    this.scene.add(this.currentInstanced);
  }

  private buildFocusRing() {
    const geo = new THREE.RingGeometry(0.95, 1.07, 48);
    const mat = new THREE.MeshBasicMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.focusRingMesh = new THREE.Mesh(geo, mat);
    this.focusRingMesh.rotation.x = -Math.PI / 2;
    this.focusRingMesh.visible = false;
    this.scene.add(this.focusRingMesh);
  }

  private getTargetPotAngle(ohms: number): number {
    const norm = Math.max(0, Math.min(1, (ohms - 50) / 1950));
    // Map MIN -> +135deg, MAX -> -135deg (clockwise rotation increases resistance)
    return THREE.MathUtils.degToRad(135 - norm * 270);
  }

  public updateState(next: LedCircuitState) {
    this.state = { ...next };
    this.metrics = calculateLedCircuit(next);
  }

  public setCameraPreset(preset: LabCameraPreset) {
    const p = CAMERA_PRESETS[preset];
    _camGoalPos.set(...p.pos);
    _camGoalTarget.set(...p.target);
    this.camAnimating = true;
  }

  public focusPart(part: LessonPartId | null) {
    this.selectedPart = part;
    if (!part) {
      this.focusRingMesh.visible = false;
      return;
    }
    const anchor = this.partAnchors[part];
    this.focusRingMesh.position.set(anchor.x, MAT_TOP_Y + 0.015, anchor.z);
    const scale = part === 'battery' ? 1.25 : part === 'potentiometer' ? 1.08 : 0.96;
    this.focusRingMesh.scale.setScalar(scale);
    this.focusRingMesh.visible = true;

    const p = PART_FOCUS_TARGETS[part];
    _camGoalPos.set(...p.pos);
    _camGoalTarget.set(...p.target);
    this.camAnimating = true;
  }

  private applyVisualState(dt: number, elapsed = 0) {
    // Smooth switch lever flip
    const targetSwitchAngle = this.state.switchClosed ? 0.52 : -0.52;
    this.switchAngle =
      dt > 0
        ? THREE.MathUtils.damp(this.switchAngle, targetSwitchAngle, 12, dt)
        : targetSwitchAngle;
    this.switchLeverPivot.rotation.z = this.switchAngle;

    // Smooth potentiometer rotation
    const targetPot = this.getTargetPotAngle(this.state.resistanceOhms);
    this.potAngle =
      dt > 0 ? THREE.MathUtils.damp(this.potAngle, targetPot, 10, dt) : targetPot;
    this.potKnobGroup.rotation.y = this.potAngle;

    // Smooth LED illumination & overcurrent subtle warning shimmer
    const spec = LED_SPECS[this.state.ledColor];
    this.ledBrightnessSmooth =
      dt > 0
        ? THREE.MathUtils.damp(this.ledBrightnessSmooth, this.metrics.brightness, 10, dt)
        : this.metrics.brightness;

    const overcurrent = this.metrics.status === 'danger';
    const shimmer = overcurrent ? 0.78 + Math.sin(elapsed * 26) * 0.22 : 1;
    const b = this.ledBrightnessSmooth * shimmer;

    this.ledDomeMat.color.set(spec.hex);
    this.ledDomeMat.emissive.set(overcurrent ? '#ff3b30' : spec.glowHex);
    this.ledDomeMat.emissiveIntensity = b * (overcurrent ? 3.2 : 2.15);

    this.ledCoreMat.color.set(b > 0.08 ? (overcurrent ? '#fecaca' : '#ffffff') : '#64748b');
    this.ledCoreMat.opacity = 0.25 + b * 0.75;

    this.ledHaloMat.color.set(overcurrent ? '#ef4444' : spec.glowHex);
    this.ledHaloMat.opacity = b * 0.68;
    const haloScale = 1.1 + b * (overcurrent ? 2.4 : 1.75);
    this.ledHaloSprite.scale.set(haloScale, haloScale, 1);

    this.ledPointLight.color.set(overcurrent ? '#ff5544' : spec.glowHex);
    this.ledPointLight.intensity = b * 3.2;

    // Current flow particles along closed loop
    const flowing = this.state.showCurrent && this.metrics.currentMa > 0.05;
    this.currentInstanced.visible = flowing;
    if (flowing) {
      // Speed proportional to current (mA), clamped to readable visual speed
      const speed = 0.045 + Math.min(this.metrics.currentMa, 35) * 0.0085;
      this.flowPhase = (this.flowPhase + dt * speed) % 1;
      this.currentMat.color.set(overcurrent ? '#fca5a5' : '#fef08a');
      this.currentMat.opacity = Math.min(0.95, 0.32 + this.ledBrightnessSmooth * 0.65);

      const size = 0.8 + Math.min(this.metrics.currentMa / 25, 1) * 0.45;
      for (let i = 0; i < PARTICLE_COUNT; i++) {
        const u = (i / PARTICLE_COUNT + this.flowPhase) % 1;
        this.flowCurve.getPointAt(u, _v1);
        this.flowCurve.getTangentAt(u, _vTangent);
        // Slightly lift particles above wire jacket so they read crisply
        _v1.y += 0.025;
        _quat.setFromUnitVectors(_up, _vTangent);
        _vScale.set(size * 0.75, size * 1.45, size * 0.75);
        _mat4.compose(_v1, _quat, _vScale);
        this.currentInstanced.setMatrixAt(i, _mat4);
      }
      this.currentInstanced.instanceMatrix.needsUpdate = true;
    }

    // Subtle focus ring orientation
    if (this.selectedPart && this.focusRingMesh.visible) {
      this.focusRingMesh.rotation.z = elapsed * 0.4;
    }
  }

  private projectLabels() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;

    const out = {} as Record<LessonPartId, { x: number; y: number; visible: boolean }>;
    (['battery', 'switch', 'potentiometer', 'led'] as LessonPartId[]).forEach((id) => {
      _v2.copy(this.partAnchors[id]).project(this.camera);
      const visible =
        this.state.showLabels &&
        _v2.z >= -1 &&
        _v2.z <= 1 &&
        _v2.x >= -1.05 &&
        _v2.x <= 1.05 &&
        _v2.y >= -1.05 &&
        _v2.y <= 1.05;
      out[id] = {
        x: (_v2.x * 0.5 + 0.5) * w,
        y: (-_v2.y * 0.5 + 0.5) * h,
        visible,
      };
    });
    this.callbacks.onProjectLabels(out);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (this.disposed) return;
    const dt = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();

    if (this.camAnimating) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoalPos.x, 7.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoalPos.y, 7.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoalPos.z, 7.5, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camGoalTarget.x, 7.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camGoalTarget.y, 7.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camGoalTarget.z, 7.5, dt);
      if (
        this.camera.position.distanceTo(_camGoalPos) < 0.04 &&
        this.controls.target.distanceTo(_camGoalTarget) < 0.04
      ) {
        this.camAnimating = false;
      }
    }

    this.controls.update();
    this.applyVisualState(dt, elapsed);
    this.renderer.render(this.scene, this.camera);
    this.projectLabels();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private handleControlsStart = () => {
    this.camAnimating = false;
  };

  private setPointerFromEvent(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
  };

  private handlePointerUp = (e: PointerEvent) => {
    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved > 7) return; // ignore orbit drag
    this.setPointerFromEvent(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, true);
    if (hits.length > 0) {
      const partId = hits[0].object.userData.partId as LessonPartId | undefined;
      if (partId === 'switch') {
        this.callbacks.onToggleSwitch();
        this.callbacks.onSelectPart('switch');
      } else if (partId) {
        this.callbacks.onSelectPart(partId);
      }
    }
  };

  private lastHoverCheck = 0;
  private handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    const now = performance.now();
    if (now - this.lastHoverCheck < 60) return;
    this.lastHoverCheck = now;
    this.setPointerFromEvent(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickables, true);
    this.renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
  };

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.projectLabels();
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.removeEventListener('start', this.handleControlsStart);
    this.controls.dispose();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('pointermove', this.handlePointerMove);

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh || (obj as THREE.InstancedMesh).isInstancedMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => m?.dispose());
      } else if ((obj as THREE.Sprite).isSprite) {
        (obj as THREE.Sprite).material?.dispose();
      }
    });

    this.texturesToDispose.forEach((t) => t.dispose());
    this.envTarget.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
