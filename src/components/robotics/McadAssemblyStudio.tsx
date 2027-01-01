import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Activity,
  AlertTriangle,
  Copy,
  Download,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Link2,
  Loader2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  createNewPartEntry,
  deleteAiMcadPart,
  loadSavedAiMcadParts,
  MCAD_MATERIAL_PRESETS,
  saveAiMcadPart,
} from '../../engine/mcadAssemblyPresets';
import {
  computeMcadTelemetry,
  exportObjectToStl,
  solveForwardKinematics,
  stepMcadPhysics,
} from '../../engine/mcadPhysicsSolver';
import {
  McadAiPrimitive,
  McadAssemblyPart,
  McadAxis,
  McadJointType,
  McadMaterialPreset,
  McadPartKind,
  McadSimMode,
  SavedAiMcadPart,
} from '../../types/mcadAssembly';
import { StudioLang } from '../../types/studio';
import { buildMcadPart3D } from './buildMcadPart3D';
import { detectSoftwareGl } from './buildRobotCar3D';
import { CadTextureSet, createCadTextureSet } from './cadMaterials';

interface McadAssemblyStudioProps {
  lang: StudioLang;
  isLightBg?: boolean;
  accentHex?: string;
}

type InspectorTab = 'mate' | 'physics' | 'ai';

const ADDABLE_PARTS: Array<{ kind: McadPartKind; label: string; labelAr: string }> = [
  { kind: 'machined_link', label: 'CNC Link', labelAr: 'ذراع CNC مفرغة' },
  { kind: 'flanged_base', label: 'Flanged Base', labelAr: 'قاعدة مثقبة' },
  { kind: 'bearing_ring', label: 'Ball Bearing', labelAr: 'رومان بلي' },
  { kind: 'gear_wheel', label: 'Spur Gear', labelAr: 'ترس مسنن' },
  { kind: 'motor_can', label: 'Servo Motor', labelAr: 'موتور سيرفو' },
  { kind: 'stepper_nema', label: 'NEMA17', labelAr: 'ستيبر NEMA17' },
  { kind: 'gearbox_drum', label: 'Gearbox Drum', labelAr: 'علبة تروس' },
  { kind: 'forearm_tube', label: 'Hollow Shaft', labelAr: 'عمود أنبوبي' },
  { kind: 'wrist_clevis', label: 'Wrist Clevis', labelAr: 'مفصل U-Clevis' },
  { kind: 'gripper_jaw', label: 'Gripper Jaw', labelAr: 'فك قابض' },
  { kind: 'l_bracket', label: 'L-Bracket', labelAr: 'براكيت L' },
  { kind: 'cylinder', label: 'Cylinder', labelAr: 'أسطوانة' },
  { kind: 'tube', label: 'Tube', labelAr: 'أنبوب مجوف' },
  { kind: 'box', label: 'Block', labelAr: 'كتلة مصمتة' },
];

export const McadAssemblyStudio: React.FC<McadAssemblyStudioProps> = ({
  lang,
  isLightBg = false,
}) => {
  const isAr = lang === 'ar';

  const [parts, setParts] = useState<McadAssemblyPart[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('physics');
  const [showAddMenu, setShowAddMenu] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'tree' | 'inspector'>('none');

  // Viewport & CAD View Options
  const [showEdges, setShowEdges] = useState(true);
  const [studioBackdrop, setStudioBackdrop] = useState<'cad-light' | 'theme'>('cad-light');
  const [explodePct, setExplodePct] = useState(0); // 0..100
  const [showComMarker, setShowComMarker] = useState(true);

  // Physics & Motion Simulation
  const [simPlaying, setSimPlaying] = useState(true);
  const [simMode, setSimMode] = useState<McadSimMode>('physics_powered');
  const [gravityMps2, setGravityMps2] = useState(9.81);

  // AI Part Designer (Prompt-to-3D & Image-to-3D)
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiImageDataUrl, setAiImageDataUrl] = useState<string | null>(null);
  const [aiImageMime, setAiImageMime] = useState('image/png');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLastSummary, setAiLastSummary] = useState<string | null>(null);
  const [savedAiParts, setSavedAiParts] = useState<SavedAiMcadPart[]>(() => loadSavedAiMcadParts());

  // Live refs for smooth 60fps Three.js loop
  const partsRef = useRef(parts);
  partsRef.current = parts;
  const explodeRef = useRef(explodePct / 100);
  explodeRef.current = explodePct / 100;
  const simPlayingRef = useRef(simPlaying);
  simPlayingRef.current = simPlaying;
  const simModeRef = useRef(simMode);
  simModeRef.current = simMode;
  const gravityRef = useRef(gravityMps2);
  gravityRef.current = gravityMps2;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;
  const showComRef = useRef(showComMarker);
  showComRef.current = showComMarker;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const assemblyRootRef = useRef<THREE.Group | null>(null);
  const partMeshesRef = useRef<Map<string, THREE.Group>>(new Map());
  const explodeLinesRef = useRef<THREE.LineSegments | null>(null);
  const comMarkerRef = useRef<THREE.Mesh | null>(null);
  const texRef = useRef<CadTextureSet | null>(null);
  const camTargetRef = useRef<((preset: 'iso' | 'front' | 'side' | 'top') => void) | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveLight = studioBackdrop === 'cad-light' ? true : isLightBg;

  const telemetry = useMemo(() => computeMcadTelemetry(parts, gravityMps2), [parts, gravityMps2]);
  const selectedPart = useMemo(() => parts.find((p) => p.id === selectedId) ?? null, [parts, selectedId]);

  // Hierarchical tree order for FeatureManager Design Tree
  const treeRows = useMemo(() => {
    const childrenMap = new Map<string | null, McadAssemblyPart[]>();
    for (const p of parts) {
      const k = p.parentId && parts.some((x) => x.id === p.parentId) ? p.parentId : null;
      const arr = childrenMap.get(k) ?? [];
      arr.push(p);
      childrenMap.set(k, arr);
    }
    const rows: Array<{ part: McadAssemblyPart; depth: number }> = [];
    const walk = (parentId: string | null, depth: number) => {
      for (const ch of childrenMap.get(parentId) ?? []) {
        rows.push({ part: ch, depth });
        if (depth < 12) walk(ch.id, depth + 1);
      }
    };
    walk(null, 0);
    return rows;
  }, [parts]);

  // Build / rebuild 3D meshes whenever part geometry/material/edges change (NOT on joint motion!)
  const geometrySignature = useMemo(
    () =>
      parts
        .map(
          (p) =>
            `${p.id}:${p.kind}:${p.material}:${p.color}:${p.dimensions.join(',')}:${p.visible}:${
              p.aiPrimitives?.length ?? 0
            }`
        )
        .join('|') + `|edges:${showEdges}`,
    [parts, showEdges]
  );

  // Initialize Three.js SOLIDWORKS Studio Viewport
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const isSoftwareGl = detectSoftwareGl(renderer);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 560);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = effectiveLight ? 1.04 : 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const bgHex = effectiveLight ? 0xeaeef3 : 0x11151d;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.Fog(bgHex, 20, 46);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = effectiveLight ? 0.65 : 0.72;

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 560),
      0.1,
      100
    );
    camera.position.set(5.4, 4.1, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 2.0, 0);
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 2.0;
    controls.maxDistance = 22;

    camTargetRef.current = (preset) => {
      if (preset === 'iso') {
        camera.position.set(5.4, 4.1, 6.2);
        controls.target.set(0, 2.0, 0);
      } else if (preset === 'front') {
        camera.position.set(0, 2.2, 7.6);
        controls.target.set(0, 2.0, 0);
      } else if (preset === 'side') {
        camera.position.set(7.6, 2.2, 0);
        controls.target.set(0, 2.0, 0);
      } else {
        camera.position.set(0, 9.2, 0.25);
        controls.target.set(0, 1.8, 0);
      }
      controls.update();
    };

    // Studio Lighting matching VirtualLab / RobotCarLab warm-key + cool-fill rig
    scene.add(new THREE.HemisphereLight(effectiveLight ? '#FFFDF7' : '#CBD5E1', effectiveLight ? '#CBD5E1' : '#1E293B', effectiveLight ? 0.92 : 0.68));
    const key = new THREE.DirectionalLight('#FFF6E5', effectiveLight ? 1.65 : 1.85);
    key.position.set(6, 10, 7);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 1;
      key.shadow.camera.far = 28;
      const d = 7;
      key.shadow.camera.left = -d;
      key.shadow.camera.right = d;
      key.shadow.camera.top = d;
      key.shadow.camera.bottom = -d;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    scene.add(key);

    const rim = new THREE.DirectionalLight('#D9EFE6', 0.6);
    rim.position.set(-7, 5, -6);
    scene.add(rim);

    // Studio Floor, Subtle CAD Grid & Soft Contact Shadow
    const tex = createCadTextureSet(maxAniso);
    texRef.current = tex;
    const floorMat = new THREE.MeshStandardMaterial({
      map: effectiveLight ? tex.studioFloorLight : tex.studioFloorDark,
      roughness: effectiveLight ? 0.88 : 0.82,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(36, 36), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        opacity: effectiveLight ? 0.38 : 0.52,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.004;
    scene.add(contactShadow);

    const grid = new THREE.GridHelper(18, 18, effectiveLight ? 0xc0c6d0 : 0x334155, effectiveLight ? 0xd4d8e0 : 0x1e293b);
    grid.position.y = 0.003;
    scene.add(grid);

    // Assembly root group (used for STL export)
    const assemblyRoot = new THREE.Group();
    scene.add(assemblyRoot);
    assemblyRootRef.current = assemblyRoot;

    // Dashed CAD Explode Guidelines (matches SOLIDWORKS screenshot #3!)
    const lineGeo = new THREE.BufferGeometry();
    const lineMat = new THREE.LineDashedMaterial({
      color: effectiveLight ? 0x334155 : 0x60a5fa,
      dashSize: 0.14,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.72,
    });
    const explodeLines = new THREE.LineSegments(lineGeo, lineMat);
    scene.add(explodeLines);
    explodeLinesRef.current = explodeLines;

    // Center of Mass (CoM) Physics Indicator Sphere
    const comMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 20, 16),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.92, depthTest: false })
    );
    comMesh.renderOrder = 20;
    scene.add(comMesh);
    comMarkerRef.current = comMesh;

    // Raycast click to select individual mechanical parts directly in 3D
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(assemblyRoot.children, true);
      for (const hit of hits) {
        let cur: THREE.Object3D | null = hit.object;
        while (cur) {
          if (cur.userData?.mcadPartId) {
            setSelectedId(cur.userData.mcadPartId);
            return;
          }
          cur = cur.parent;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    // Resize observer
    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || 800;
      const h = Math.max(1, container.clientHeight || 560);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Main animation + physics prediction loop
    let rafId = 0;
    let prevTime = performance.now();
    let lastUiSync = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.032, (now - prevTime) / 1000);
      prevTime = now;

      let activeParts = partsRef.current;
      if (simPlayingRef.current) {
        activeParts = stepMcadPhysics(activeParts, dt, simModeRef.current, gravityRef.current);
        partsRef.current = activeParts;
        // Throttle React state sync to ~15Hz so sliders & torque meters stay live smoothly without jank
        if (now - lastUiSync > 68) {
          lastUiSync = now;
          setParts(activeParts);
        }
      }

      // Apply exact hierarchical FK transforms to every Three.js part node
      const fk = solveForwardKinematics(activeParts, explodeRef.current);
      const baseFk = explodeRef.current > 0.01 ? solveForwardKinematics(activeParts, 0) : null;
      const lineVerts: number[] = [];

      for (const p of activeParts) {
        const node = partMeshesRef.current.get(p.id);
        const xf = fk.get(p.id);
        if (node && xf) {
          node.position.copy(xf.worldPos);
          node.quaternion.copy(xf.worldQuat);
          node.visible = p.visible;

          // Subtle highlight tint on selected part
          const isSel = p.id === selectedIdRef.current;
          node.traverse((ch) => {
            const m = ch as THREE.Mesh;
            if (m.isMesh && m.material && 'emissive' in m.material) {
              const std = m.material as THREE.MeshStandardMaterial;
              std.emissive.setHex(isSel ? 0x0284c7 : 0x000000);
              std.emissiveIntensity = isSel ? 0.24 : 0;
            }
          });
        }

        // Draw dashed CAD explode axis lines from base mate pos -> exploded pos
        if (baseFk && p.visible && p.parentId) {
          const bXf = baseFk.get(p.id);
          if (bXf && xf && bXf.worldPos.distanceTo(xf.worldPos) > 0.04) {
            lineVerts.push(
              bXf.worldPos.x,
              bXf.worldPos.y,
              bXf.worldPos.z,
              xf.worldPos.x,
              xf.worldPos.y,
              xf.worldPos.z
            );
          }
        }
      }

      if (explodeLinesRef.current) {
        const g = explodeLinesRef.current.geometry;
        g.setAttribute('position', new THREE.Float32BufferAttribute(lineVerts, 3));
        explodeLinesRef.current.computeLineDistances();
        explodeLinesRef.current.visible = lineVerts.length > 0;
      }

      // Position Center-of-Mass marker sphere
      if (comMarkerRef.current) {
        comMarkerRef.current.visible = showComRef.current;
        if (showComRef.current) {
          const tel = computeMcadTelemetry(activeParts, gravityRef.current);
          comMarkerRef.current.position.set(tel.centerOfMass[0], tel.centerOfMass[1], tel.centerOfMass[2]);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      tex.dispose();
      texRef.current = null;
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
      partMeshesRef.current.clear();
      assemblyRootRef.current = null;
    };
  }, [effectiveLight]);

  // Synchronize 3D mesh instances whenever parts/geometry/edges change
  useEffect(() => {
    const root = assemblyRootRef.current;
    const tex = texRef.current;
    if (!root || !tex) return;

    const edgeMat = new THREE.LineBasicMaterial({
      color: effectiveLight ? 0x1e242c : 0x64748b,
      transparent: true,
      opacity: effectiveLight ? 0.48 : 0.42,
    });

    // Clear old meshes cleanly
    while (root.children.length > 0) {
      const ch = root.children[0];
      root.remove(ch);
      ch.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        } else if ((o as THREE.LineSegments).isLineSegments) {
          (o as THREE.LineSegments).geometry.dispose();
        }
      });
    }
    partMeshesRef.current.clear();

    for (const part of partsRef.current) {
      const node = buildMcadPart3D(part, tex, edgeMat, showEdges);
      root.add(node);
      partMeshesRef.current.set(part.id, node);
    }
  }, [geometrySignature, effectiveLight, showEdges]);

  const updatePart = (id: string, patch: Partial<McadAssemblyPart>) => {
    setParts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const updateJoint = (id: string, patch: Partial<McadAssemblyPart['joint']>) => {
    setParts((prev) =>
      prev.map((p) => (p.id === id ? { ...p, joint: { ...p.joint, ...patch } } : p))
    );
  };

  const handleAddPart = (kind: McadPartKind) => {
    const entry = createNewPartEntry(kind, selectedId || parts[0]?.id || null);
    setParts((prev) => [...prev, entry]);
    setSelectedId(entry.id);
    setShowAddMenu(false);
    setInspectorTab('mate');
  };

  const handleDuplicateSelected = () => {
    if (!selectedPart) return;
    const copy: McadAssemblyPart = {
      ...JSON.parse(JSON.stringify(selectedPart)),
      id: `part_${Date.now().toString(36)}`,
      name: `${selectedPart.name} Copy`,
      nameAr: `${selectedPart.nameAr} (نسخة)`,
      joint: {
        ...selectedPart.joint,
        anchorLocal: [
          selectedPart.joint.anchorLocal[0] + 0.45,
          selectedPart.joint.anchorLocal[1],
          selectedPart.joint.anchorLocal[2],
        ],
      },
    };
    setParts((prev) => [...prev, copy]);
    setSelectedId(copy.id);
  };

  const handleDeleteSelected = () => {
    if (!selectedPart) return;
    const fallbackParent = selectedPart.parentId;
    setParts((prev) =>
      prev
        .filter((p) => p.id !== selectedPart.id)
        .map((p) => (p.parentId === selectedPart.id ? { ...p, parentId: fallbackParent } : p))
    );
    setSelectedId(fallbackParent ?? '');
  };

  const handleImagePick = (file: File | undefined) => {
    if (!file) return;
    setAiImageMime(file.type || 'image/png');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAiImageDataUrl(reader.result);
        setAiError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateAiPart = async () => {
    if (!aiPrompt.trim() && !aiImageDataUrl) {
      setAiError(isAr ? 'اكتب وصف القطعة أو ارفع صورة لها أولاً.' : 'Enter a description or upload an image first.');
      return;
    }
    setAiLoading(true);
    setAiError(null);
    setAiLastSummary(null);
    try {
      const res = await fetch('/api/ai-mcad-part', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          imageBase64: aiImageDataUrl ?? undefined,
          imageMimeType: aiImageMime,
          lang,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `HTTP ${res.status}`);
      }

      const primitives: McadAiPrimitive[] = Array.isArray(data.primitives) ? data.primitives : [];
      const matKey: McadMaterialPreset =
        data.material && data.material in MCAD_MATERIAL_PRESETS ? data.material : 'gunmetal';
      const newPartId = `ai_${Date.now().toString(36)}`;
      const entry: McadAssemblyPart = {
        id: newPartId,
        name: data.name || 'AI CAD Part',
        nameAr: data.name || 'قطعة AI ثلاثية الأبعاد',
        kind: 'ai_composite',
        parentId: selectedId || parts[0]?.id || null,
        explodeOffset: [0.65, 1.0, 0.55],
        massKg: Math.max(0.05, Number(data.massKg) || 0.75),
        material: matKey,
        color: data.color || MCAD_MATERIAL_PRESETS[matKey].color,
        dimensions: [1, 1, 1],
        visible: true,
        aiPrimitives: primitives,
        aiSummary: data.summary,
        joint: {
          type: 'fixed',
          axis: 'y',
          anchorLocal: parts.length === 0 ? [0, 0.35, 0] : [0.95, 0.55, 0],
          min: -180,
          max: 180,
          target: 0,
          current: 0,
          velocity: 0,
          torqueLimitNm: 35,
          stiffness: 6.5,
          damping: 3.5,
        },
      };

      setParts((prev) => [...prev, entry]);
      setSelectedId(newPartId);
      setAiLastSummary(data.summary || (isAr ? 'تم توليد القطعة وإضافتها للمشروع.' : 'Part created and added to assembly.'));

      // Persist permanently inside reusable AI CAD Library
      const updated = saveAiMcadPart({
        id: newPartId,
        name: entry.name,
        summary: data.summary || '',
        massKg: entry.massKg,
        color: entry.color,
        material: entry.material,
        dimensions: entry.dimensions,
        primitives,
        createdAt: Date.now(),
      });
      setSavedAiParts(updated);
      setAiPrompt('');
      setAiImageDataUrl(null);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate AI CAD part.');
    } finally {
      setAiLoading(false);
    }
  };

  const spawnSavedAiPart = (saved: SavedAiMcadPart) => {
    const id = `ai_${Date.now().toString(36)}`;
    const entry: McadAssemblyPart = {
      id,
      name: saved.name,
      nameAr: saved.name,
      kind: 'ai_composite',
      parentId: selectedId || parts[0]?.id || null,
      explodeOffset: [0.65, 1.0, 0.55],
      massKg: saved.massKg,
      material: saved.material,
      color: saved.color,
      dimensions: [...saved.dimensions] as [number, number, number],
      visible: true,
      aiPrimitives: saved.primitives,
      aiSummary: saved.summary,
      joint: {
        type: 'fixed',
        axis: 'y',
        anchorLocal: parts.length === 0 ? [0, 0.35, 0] : [0.95, 0.55, 0],
        min: -180,
        max: 180,
        target: 0,
        current: 0,
        velocity: 0,
        torqueLimitNm: 35,
        stiffness: 6.5,
        damping: 3.5,
      },
    };
    setParts((prev) => [...prev, entry]);
    setSelectedId(id);
  };

  const handleResetArm = () => {
    setParts([]);
    setExplodePct(0);
    setSimMode('physics_powered');
    setSimPlaying(true);
    setSelectedId('');
    camTargetRef.current?.('iso');
  };

  return (
    <div className="relative w-full h-full flex min-h-0 overflow-hidden">
      {/* Mobile Drawer Backdrop */}
      {mobilePanel !== 'none' && (
        <button
          type="button"
          aria-label="Close panel"
          onClick={() => setMobilePanel('none')}
          className="lg:hidden fixed inset-0 bg-black/45 z-30"
        />
      )}

      {/* LEFT: SOLIDWORKS FeatureManager Design Tree */}
      <aside
        className={`${
          mobilePanel === 'tree' ? 'flex' : 'hidden lg:flex'
        } fixed lg:static inset-y-0 start-0 w-[min(84vw,270px)] lg:w-60 xl:w-64 shrink-0 border-e border-[var(--border-subtle)] studio-surface flex-col min-h-0 z-40 lg:z-10 shadow-2xl lg:shadow-none`}
      >
        <div className="p-2.5 border-b border-[var(--border-subtle)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5 truncate">
              <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
              <span className="truncate">{isAr ? 'شجرة التصميم (Assembly)' : 'Design Tree'}</span>
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowAddMenu((v) => !v)}
                className="px-2 py-0.5 studio-accent-btn studio-ui-radius-sm text-[10.5px] font-semibold inline-flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>{isAr ? 'قطعة' : 'Part'}</span>
              </button>
              <button
                type="button"
                onClick={() => setMobilePanel('none')}
                className="lg:hidden p-1 studio-ui-radius-sm text-[var(--text-secondary)] hover:bg-slate-500/15"
                aria-label="Close tree"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showAddMenu && (
            <div className="grid grid-cols-2 gap-1 p-1.5 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm max-h-48 overflow-y-auto">
              {ADDABLE_PARTS.map((ap) => (
                <button
                  key={ap.kind}
                  type="button"
                  onClick={() => handleAddPart(ap.kind)}
                  className="px-1.5 py-1 text-start text-[10px] studio-elevated hover:border-[var(--accent-primary)] border border-transparent studio-ui-radius-sm truncate"
                >
                  {isAr ? ap.labelAr : ap.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {treeRows.map(({ part, depth }) => {
            const isSel = part.id === selectedId;
            const jointTel = telemetry.joints.find((j) => j.partId === part.id);
            return (
              <div
                key={part.id}
                onClick={() => {
                  setSelectedId(part.id);
                  setMobilePanel('none');
                }}
                className={`group flex items-center gap-1.5 px-1.5 py-1 studio-ui-radius-sm cursor-pointer text-[11px] transition-colors ${
                  isSel
                    ? 'studio-accent-btn font-semibold'
                    : 'hover:bg-slate-500/10 text-[var(--text-secondary)]'
                }`}
                style={{ paddingInlineStart: `${6 + depth * 11}px` }}
              >
                <span
                  className="w-2 h-2 rounded-full shrink-0 border border-black/20"
                  style={{ backgroundColor: part.color }}
                />
                <span className="flex-1 truncate">{isAr ? part.nameAr : part.name}</span>
                {jointTel?.overloaded && (
                  <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />
                )}
                {part.joint.type !== 'fixed' && !jointTel?.overloaded && (
                  <span className="text-[9px] font-mono-tech opacity-65 shrink-0">
                    {part.joint.type === 'revolute' ? '↻' : '↔'}
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    updatePart(part.id, { visible: !part.visible });
                  }}
                  className="opacity-60 hover:opacity-100 p-0.5"
                >
                  {part.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                </button>
              </div>
            );
          })}

          {savedAiParts.length > 0 && (
            <div className="pt-2.5 mt-2 border-t border-[var(--border-subtle)] px-1 space-y-1">
              <div className="text-[10px] font-bold text-[var(--text-muted)] px-1 inline-flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-[var(--accent-primary)]" />
                {isAr ? `قطع AI المحفوظة (${savedAiParts.length})` : `AI Library (${savedAiParts.length})`}
              </div>
              {savedAiParts.map((sp) => (
                <div
                  key={sp.id}
                  className="flex items-center gap-1 px-1.5 py-1 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px]"
                >
                  <button
                    type="button"
                    onClick={() => spawnSavedAiPart(sp)}
                    className="flex-1 text-start truncate hover:text-[var(--accent-primary)]"
                    title={isAr ? 'إدراج في المشروع' : 'Insert into assembly'}
                  >
                    + {sp.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavedAiParts(deleteAiMcadPart(sp.id))}
                    className="p-0.5 text-rose-400 hover:bg-rose-500/15 studio-ui-radius-sm"
                  >
                    <Trash2 className="w-2.5 h-2.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tree Footer Actions */}
        <div className="p-2 border-t border-[var(--border-subtle)] flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleDuplicateSelected}
            disabled={!selectedPart}
            className="flex-1 py-1 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px] inline-flex items-center justify-center gap-1 disabled:opacity-35"
          >
            <Copy className="w-3 h-3" />
            <span>{isAr ? 'نسخ' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={handleDeleteSelected}
            disabled={!selectedPart}
            className="flex-1 py-1 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px] text-rose-400 inline-flex items-center justify-center gap-1 disabled:opacity-35"
          >
            <Trash2 className="w-3 h-3" />
            <span>{isAr ? 'حذف' : 'Delete'}</span>
          </button>
        </div>
      </aside>

      {/* CENTER: Bright SOLIDWORKS CAD Studio 3D Viewport */}
      <div className="relative flex-1 min-w-0 min-h-[280px] w-full h-full overflow-hidden">
        <div ref={containerRef} className="w-full h-full" />

        {/* Top Bar: Mobile Drawer Toggles + Telemetry Badge */}
        <div className="absolute top-2.5 start-2.5 end-2.5 flex flex-wrap items-center justify-between gap-1.5 z-10 pointer-events-none">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMobilePanel('tree')}
              className="lg:hidden pointer-events-auto px-2.5 py-1 studio-surface/95 border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px] font-bold inline-flex items-center gap-1 backdrop-blur-sm shadow-sm"
            >
              <Layers className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{isAr ? 'القطع' : 'Tree'}</span>
            </button>
            <div className="hidden sm:block px-2.5 py-1 studio-surface/90 border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px] font-semibold backdrop-blur-sm">
              {isAr ? 'مختبر MCAD & الفيزياء الميكانيكية' : 'MCAD Assembly & Physics'}
            </div>
            <div className="px-2 py-1 studio-surface/90 border border-[var(--border-subtle)] studio-ui-radius-sm text-[10px] sm:text-[10.5px] font-mono-tech backdrop-blur-sm">
              {telemetry.totalMassKg.toFixed(2)} kg · τ {telemetry.peakGravityTorqueNm.toFixed(1)}
            </div>
            {telemetry.overloadedCount > 0 && (
              <div className="px-2 py-1 bg-amber-500/90 text-slate-950 studio-ui-radius-sm text-[10px] font-bold inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                {isAr ? `عزم (${telemetry.overloadedCount})` : `Over (${telemetry.overloadedCount})`}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobilePanel('inspector')}
            className="lg:hidden pointer-events-auto px-2.5 py-1 studio-accent-btn studio-ui-radius-sm text-[10.5px] font-bold inline-flex items-center gap-1 shadow-sm"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{isAr ? 'فيزياء / AI' : 'Physics / AI'}</span>
          </button>
        </div>

        {/* Empty Canvas Hint when no parts are loaded */}
        {parts.length === 0 && (
          <div className="pointer-events-none absolute top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 w-[84%] max-w-sm text-center px-4 py-3 studio-surface/90 border border-[var(--border-subtle)] studio-ui-radius-md text-xs text-[var(--text-secondary)] backdrop-blur-sm z-10">
            {isAr
              ? 'مساحة MCAD فارغة. أضف قطعة من «القطع» أو صمّم قطعة جديدة من «AI 3D».'
              : 'MCAD workspace is empty. Add a part from Tree or generate one with AI 3D.'}
          </div>
        )}

        {/* RGB CAD Coordinate Triad SVG (matching SOLIDWORKS bottom-left) */}
        <svg
          width="48"
          height="48"
          viewBox="0 0 54 54"
          className="absolute bottom-14 start-2.5 pointer-events-none opacity-85"
        >
          <line x1="18" y1="36" x2="44" y2="36" stroke="#dc2626" strokeWidth="2.2" />
          <text x="45" y="40" fill="#dc2626" fontSize="9" fontWeight="bold">X</text>
          <line x1="18" y1="36" x2="18" y2="10" stroke="#16a34a" strokeWidth="2.2" />
          <text x="15" y="8" fill="#16a34a" fontSize="9" fontWeight="bold">Y</text>
          <line x1="18" y1="36" x2="7" y2="48" stroke="#2563eb" strokeWidth="2.2" />
          <text x="2" y="52" fill="#2563eb" fontSize="9" fontWeight="bold">Z</text>
          <circle cx="18" cy="36" r="2.2" fill="#475569" />
        </svg>

        {/* Bottom Centered Viewport Toolbar */}
        <div className="absolute bottom-2.5 start-1/2 -translate-x-1/2 z-10 flex items-center gap-1 studio-surface/95 border border-[var(--border-subtle)] studio-ui-radius-md p-1 backdrop-blur-sm shadow-lg max-w-[96%] overflow-x-auto no-scrollbar">
          {(['iso', 'front', 'side', 'top'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => camTargetRef.current?.(p)}
              className="px-2 py-0.5 studio-ui-radius-sm text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10"
            >
              {p === 'iso' ? '3/4' : p.toUpperCase()}
            </button>
          ))}
          <span className="w-px h-4 bg-[var(--border-subtle)]" />
          <button
            type="button"
            onClick={() => setExplodePct((v) => (v > 10 ? 0 : 75))}
            className={`px-2 py-0.5 studio-ui-radius-sm text-[10.5px] font-medium whitespace-nowrap ${
              explodePct > 10 ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)]'
            }`}
          >
            {isAr ? 'تفكيك هندسي' : 'Explode'}
          </button>
          <button
            type="button"
            onClick={() => setShowEdges((v) => !v)}
            className={`px-2 py-0.5 studio-ui-radius-sm text-[10.5px] whitespace-nowrap ${
              showEdges ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)]'
            }`}
          >
            {isAr ? 'حواف CAD' : 'Edges'}
          </button>
          <button
            type="button"
            onClick={() => setStudioBackdrop((m) => (m === 'cad-light' ? 'theme' : 'cad-light'))}
            className="px-2 py-0.5 studio-ui-radius-sm text-[10.5px] text-[var(--text-secondary)] whitespace-nowrap"
          >
            {studioBackdrop === 'cad-light' ? (isAr ? 'استوديو' : 'Studio') : isAr ? 'داكن' : 'Lab'}
          </button>
          <button
            type="button"
            onClick={() => setSimPlaying((v) => !v)}
            className={`px-2 py-0.5 studio-ui-radius-sm text-[10.5px] inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
              simPlaying ? 'bg-emerald-600 text-white' : 'studio-elevated text-[var(--text-primary)]'
            }`}
          >
            {simPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{isAr ? 'فيزياء' : 'Sim'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (assemblyRootRef.current) exportObjectToStl(assemblyRootRef.current, 'mcad-arm-assembly.stl');
            }}
            className="px-2 py-0.5 studio-ui-radius-sm text-[10.5px] inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap"
            title="Export STL"
          >
            <Download className="w-3 h-3" />
            <span>STL</span>
          </button>
          <button
            type="button"
            onClick={handleResetArm}
            className="p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            title="Reset"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* RIGHT: Mates / Physics Simulator / AI Prompt & Image-to-3D Panel */}
      <aside
        className={`${
          mobilePanel === 'inspector' ? 'flex' : 'hidden lg:flex'
        } fixed lg:static inset-y-0 end-0 w-[min(90vw,330px)] lg:w-72 xl:w-80 shrink-0 border-s border-[var(--border-subtle)] studio-surface flex-col min-h-0 z-40 lg:z-10 shadow-2xl lg:shadow-none`}
      >
        <div className="flex items-center border-b border-[var(--border-subtle)] shrink-0">
          <nav className="flex-1 grid grid-cols-3">
            {([
              ['physics', isAr ? 'الفيزياء' : 'Physics', Activity],
              ['mate', isAr ? 'التوصيل' : 'Part/Mate', Link2],
              ['ai', isAr ? 'مصمم AI' : 'AI 3D', Sparkles],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setInspectorTab(id)}
                className={`py-2.5 text-[11px] font-semibold inline-flex items-center justify-center gap-1 border-b-2 transition-colors ${
                  inspectorTab === id
                    ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => setMobilePanel('none')}
            className="lg:hidden px-2.5 py-2 text-[var(--text-secondary)] hover:bg-slate-500/15 shrink-0"
            aria-label="Close inspector"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
          {/* === TAB 1: PHYSICS MOTION PREDICTOR & EXPLODE VIEW === */}
          {inspectorTab === 'physics' && (
            <div className="space-y-3.5">
              {/* Simulation Mode */}
              <div className="space-y-1.5">
                <label className="text-[10.5px] font-semibold text-[var(--text-muted)] block">
                  {isAr ? 'وضع توقع الحركة والفيزياء' : 'Motion Prediction Mode'}
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    ['kinematic', isAr ? 'حركي' : 'Kinematics'],
                    ['physics_powered', isAr ? 'محرك+جاذبية' : 'Powered'],
                    ['physics_freefall', isAr ? 'سقوط حر' : 'Drop'],
                  ] as const).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSimMode(m)}
                      className={`py-1.5 px-1 studio-ui-radius-sm text-[10px] font-semibold border ${
                        simMode === m
                          ? 'studio-accent-btn border-transparent'
                          : 'studio-elevated border-[var(--border-subtle)]'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {/* Explode View Slider */}
              <div className="p-2.5 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold">{isAr ? 'التفكيك الهندسي (Explode)' : 'Exploded Assembly'}</span>
                  <span className="font-mono-tech">{explodePct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={explodePct}
                  onChange={(e) => setExplodePct(Number(e.target.value))}
                  className="w-full accent-[var(--accent-primary)] h-1.5 cursor-pointer"
                />
              </div>

              {/* Gravity Preset */}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-[var(--text-muted)]">{isAr ? 'الجاذبية' : 'Gravity'}</span>
                <select
                  value={gravityMps2}
                  onChange={(e) => setGravityMps2(Number(e.target.value))}
                  className="px-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm font-mono-tech text-[11px]"
                >
                  <option value={9.81}>Earth (9.81 m/s²)</option>
                  <option value={3.71}>Mars (3.71 m/s²)</option>
                  <option value={1.62}>Moon (1.62 m/s²)</option>
                  <option value={0}>Zero-G (0.0 m/s²)</option>
                </select>
              </div>

              <label className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] cursor-pointer">
                <span>{isAr ? 'إظهار مركز الكتلة (CoM)' : 'Show Center of Mass'}</span>
                <input
                  type="checkbox"
                  checked={showComMarker}
                  onChange={(e) => setShowComMarker(e.target.checked)}
                  className="accent-amber-500"
                />
              </label>

              {/* Joint Sliders with Live Torque vs Limit Meters */}
              <div className="space-y-2.5 pt-2 border-t border-[var(--border-subtle)]">
                <div className="text-[10.5px] font-bold text-[var(--text-primary)]">
                  {isAr ? 'المفاصل المتصلة وتوقع العزم (Torque)' : 'Mated Joints & Torque Load'}
                </div>
                {parts
                  .filter((p) => p.joint.type !== 'fixed' && !p.joint.followJointId)
                  .map((p) => {
                    const tel = telemetry.joints.find((j) => j.partId === p.id);
                    const isRev = p.joint.type === 'revolute';
                    const loadPct = tel ? Math.min(100, Math.round((Math.abs(tel.gravityTorqueNm) / Math.max(1, tel.limitNm)) * 100)) : 0;
                    return (
                      <div key={p.id} className="p-2 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm space-y-1">
                        <div className="flex items-center justify-between text-[10.5px]">
                          <button
                            type="button"
                            onClick={() => setSelectedId(p.id)}
                            className="font-semibold truncate hover:text-[var(--accent-primary)]"
                          >
                            {isAr ? p.nameAr : p.name}
                          </button>
                          <span className="font-mono-tech">
                            {isRev ? `${Math.round(p.joint.current)}°` : `${(p.joint.current * 100).toFixed(0)}mm`}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={p.joint.min}
                          max={p.joint.max}
                          step={isRev ? 1 : 0.01}
                          value={p.joint.target}
                          onChange={(e) => updateJoint(p.id, { target: Number(e.target.value) })}
                          className="w-full accent-[var(--accent-primary)] h-1.5 cursor-pointer"
                        />
                        {tel && (
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between text-[9.5px] font-mono-tech text-[var(--text-muted)]">
                              <span>
                                τg {Math.abs(tel.gravityTorqueNm).toFixed(1)} / {tel.limitNm} N·m
                              </span>
                              <span className={tel.overloaded ? 'text-amber-400 font-bold' : 'text-emerald-400'}>
                                {loadPct}%
                              </span>
                            </div>
                            <div className="h-1 bg-slate-500/20 rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all ${tel.overloaded ? 'bg-amber-400' : 'bg-emerald-500'}`}
                                style={{ width: `${loadPct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* === TAB 2: PART DIMENSIONS & MECHANICAL MATE EDITOR === */}
          {inspectorTab === 'mate' && selectedPart && (
            <div className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] text-[var(--text-muted)]">{isAr ? 'اسم القطعة' : 'Part Name'}</label>
                <input
                  type="text"
                  value={isAr ? selectedPart.nameAr : selectedPart.name}
                  onChange={(e) =>
                    updatePart(selectedPart.id, isAr ? { nameAr: e.target.value } : { name: e.target.value })
                  }
                  className="w-full px-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'الخامة' : 'Material'}</span>
                  <select
                    value={selectedPart.material}
                    onChange={(e) => {
                      const m = e.target.value as McadMaterialPreset;
                      updatePart(selectedPart.id, { material: m, color: MCAD_MATERIAL_PRESETS[m].color });
                    }}
                    className="w-full px-1.5 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px]"
                  >
                    {(Object.keys(MCAD_MATERIAL_PRESETS) as McadMaterialPreset[]).map((k) => (
                      <option key={k} value={k}>
                        {isAr ? MCAD_MATERIAL_PRESETS[k].labelAr : MCAD_MATERIAL_PRESETS[k].label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'الكتلة (kg)' : 'Mass (kg)'}</span>
                  <input
                    type="number"
                    min={0.05}
                    max={50}
                    step={0.1}
                    value={selectedPart.massKg}
                    onChange={(e) => updatePart(selectedPart.id, { massKg: Math.max(0.05, Number(e.target.value) || 0.1) })}
                    className="w-full px-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm font-mono-tech text-[11px]"
                  />
                </label>
              </div>

              {/* Dimensions */}
              {selectedPart.kind !== 'ai_composite' && (
                <div className="space-y-1">
                  <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'الأبعاد (W / H / D)' : 'Dimensions (W / H / D)'}</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2].map((i) => (
                      <input
                        key={i}
                        type="number"
                        min={0.1}
                        max={4}
                        step={0.05}
                        value={selectedPart.dimensions[i]}
                        onChange={(e) => {
                          const next = [...selectedPart.dimensions] as [number, number, number];
                          next[i] = Math.max(0.1, Number(e.target.value) || 0.1);
                          updatePart(selectedPart.id, { dimensions: next });
                        }}
                        className="w-full px-1.5 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm font-mono-tech text-[11px]"
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Mechanical Mate / Joint Connection */}
              <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                <div className="text-[10.5px] font-bold inline-flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  {isAr ? 'التوصيل الميكانيكي (Mate & Joint)' : 'Mechanical Mate & Joint'}
                </div>

                <label className="space-y-1 block">
                  <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'متصل بالقطعة الأم' : 'Connected To (Parent)'}</span>
                  <select
                    value={selectedPart.parentId ?? ''}
                    onChange={(e) => updatePart(selectedPart.id, { parentId: e.target.value || null })}
                    className="w-full px-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px]"
                  >
                    <option value="">{isAr ? '— مثبت بالأرض (Ground) —' : '— Fixed to Ground —'}</option>
                    {parts
                      .filter((p) => p.id !== selectedPart.id)
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {isAr ? p.nameAr : p.name}
                        </option>
                      ))}
                  </select>
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'نوع المفصل' : 'Joint Type'}</span>
                    <select
                      value={selectedPart.joint.type}
                      onChange={(e) => updateJoint(selectedPart.id, { type: e.target.value as McadJointType })}
                      className="w-full px-1.5 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px]"
                    >
                      <option value="fixed">{isAr ? 'ثابت (Fixed)' : 'Fixed'}</option>
                      <option value="revolute">{isAr ? 'دوراني (Hinge)' : 'Revolute'}</option>
                      <option value="prismatic">{isAr ? 'منزلق (Slider)' : 'Prismatic'}</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'المحور' : 'Axis'}</span>
                    <select
                      value={selectedPart.joint.axis}
                      onChange={(e) => updateJoint(selectedPart.id, { axis: e.target.value as McadAxis })}
                      className="w-full px-1.5 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px] font-mono-tech"
                    >
                      <option value="x">X Axis</option>
                      <option value="y">Y Axis</option>
                      <option value="z">Z Axis</option>
                    </select>
                  </label>
                </div>

                {/* Anchor Position Offset */}
                <div className="space-y-1">
                  <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'موضع نقطة التوصيل (X/Y/Z)' : 'Mate Offset (X/Y/Z)'}</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[0, 1, 2].map((i) => (
                      <input
                        key={i}
                        type="number"
                        step={0.05}
                        value={Number(selectedPart.joint.anchorLocal[i].toFixed(2))}
                        onChange={(e) => {
                          const next = [...selectedPart.joint.anchorLocal] as [number, number, number];
                          next[i] = Number(e.target.value) || 0;
                          updateJoint(selectedPart.id, { anchorLocal: next });
                        }}
                        className="w-full px-1.5 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm font-mono-tech text-[11px]"
                      />
                    ))}
                  </div>
                </div>

                {selectedPart.joint.type !== 'fixed' && (
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'أقصى عزم (N·m)' : 'Motor Torque (N·m)'}</span>
                      <input
                        type="number"
                        min={1}
                        max={400}
                        value={selectedPart.joint.torqueLimitNm}
                        onChange={(e) => updateJoint(selectedPart.id, { torqueLimitNm: Math.max(1, Number(e.target.value) || 1) })}
                        className="w-full px-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm font-mono-tech text-[11px]"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[10px] text-[var(--text-muted)]">{isAr ? 'التخميد (Damping)' : 'Damping'}</span>
                      <input
                        type="number"
                        min={0.2}
                        max={20}
                        step={0.2}
                        value={selectedPart.joint.damping}
                        onChange={(e) => updateJoint(selectedPart.id, { damping: Math.max(0.2, Number(e.target.value) || 0.5) })}
                        className="w-full px-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm font-mono-tech text-[11px]"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* === TAB 3: AI DESIGNER (PROMPT-TO-3D & IMAGE-TO-3D) === */}
          {inspectorTab === 'ai' && (
            <div className="space-y-3">
              <div className="p-2.5 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px] text-[var(--text-secondary)] leading-relaxed">
                {isAr
                  ? 'صمم أي قطعة ميكانيكية بوصف نصي أو ارفع صورة لها وسيقوم الذكاء الاصطناعي بتحويلها لنموذج ثلاثي الأبعاد متصل بالمشروع وحفظها في مكتبتك.'
                  : 'Describe any mechanical part or upload a reference photo — Gemini Vision converts it into a 3D CAD part, connects it to your assembly, and saves it to your library.'}
              </div>

              {/* Image Upload Dropzone */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => handleImagePick(e.target.files?.[0])}
              />
              {aiImageDataUrl ? (
                <div className="relative rounded-md overflow-hidden border border-[var(--accent-primary)]">
                  <img src={aiImageDataUrl} alt="Part reference" className="w-full h-36 object-cover bg-slate-900" />
                  <button
                    type="button"
                    onClick={() => setAiImageDataUrl(null)}
                    className="absolute top-1.5 end-1.5 p-1 bg-slate-950/80 text-white rounded-full"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-5 border border-dashed border-[var(--border-subtle)] hover:border-[var(--accent-primary)] studio-elevated studio-ui-radius-sm flex flex-col items-center justify-center gap-1.5 text-[11px] text-[var(--text-secondary)]"
                >
                  <ImagePlus className="w-5 h-5 text-[var(--accent-primary)]" />
                  <span className="font-semibold">{isAr ? 'ارفع صورة القطعة (Image → 3D)' : 'Upload Part Photo (Image → 3D)'}</span>
                  <span className="text-[10px] text-[var(--text-muted)] inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" /> PNG / JPG / WEBP
                  </span>
                </button>
              )}

              {/* Prompt Input */}
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                rows={3}
                placeholder={
                  isAr
                    ? 'مثال: ترس معدني بـ 24 سن مع محور مركزي أو حامل حساس فوق صوتي بزاوية 90 درجة...'
                    : 'e.g. Heavy-duty NEMA17 L-bracket with stiffening ribs and shaft bore...'
                }
                className="w-full p-2 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-xs text-[var(--text-primary)] resize-none focus:outline-none focus:border-[var(--accent-primary)]"
              />

              {/* Quick Starters */}
              <div className="flex flex-wrap gap-1">
                {(isAr
                  ? ['ترس كوكبي نحاسي', 'براكيت موتور NEMA17', 'فك قابض مزدوج']
                  : ['Brass Planetary Gear', 'NEMA17 Mount Bracket', 'Dual Gripper Flange']
                ).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setAiPrompt(q)}
                    className="px-2 py-0.5 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[10px] hover:border-[var(--accent-primary)]"
                  >
                    {q}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={aiLoading}
                onClick={handleGenerateAiPart}
                className="w-full py-2 studio-accent-btn studio-ui-radius-sm text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-55"
              >
                {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>
                  {aiLoading
                    ? isAr
                      ? 'جارٍ التحويل إلى 3D...'
                      : 'Reconstructing 3D Part...'
                    : isAr
                    ? 'توليد القطعة بالذكاء الاصطناعي'
                    : 'Generate 3D CAD Part'}
                </span>
              </button>

              {aiError && (
                <div className="p-2 bg-rose-500/15 border border-rose-500/40 studio-ui-radius-sm text-[11px] text-rose-400">
                  {aiError}
                </div>
              )}
              {aiLastSummary && (
                <div className="p-2 bg-emerald-500/15 border border-emerald-500/40 studio-ui-radius-sm text-[11px] text-emerald-400">
                  {aiLastSummary}
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
