import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Box,
  Copy,
  FolderOpen,
  Grid,
  Move,
  Plus,
  RotateCw,
  Save,
  Scaling,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteSavedAssembly,
  loadSavedAssemblies,
  PlacedStudioPart,
  RobotPartCategoryId,
  SavedRobotAssembly,
  saveRobotAssembly,
} from '../../engine/customRobotLibrary';
import {
  LIBRARY_CATEGORIES,
  ROBOTICS_PARTS_LIBRARY,
} from '../../data/roboticsPartsLibrary';
import { StudioLang } from '../../types/studio';
import { buildLibraryPart3D } from './buildLibraryPart3D';
import { detectSoftwareGl } from './buildRobotCar3D';
import { createCadTextureSet } from './cadMaterials';

interface RoboticsStudioBuilderProps {
  lang: StudioLang;
  parts: PlacedStudioPart[];
  showEdges?: boolean;
  studioBackdrop?: 'cad-light' | 'theme';
  isLightBg?: boolean;
  accentHex?: string;
  onChangeParts: (next: PlacedStudioPart[]) => void;
  onSendToArena: () => void;
}

type GizmoMode = 'translate' | 'rotate' | 'scale';

export const RoboticsStudioBuilder: React.FC<RoboticsStudioBuilderProps> = ({
  lang,
  parts,
  showEdges = true,
  studioBackdrop = 'cad-light',
  isLightBg = false,
  accentHex = '#0ea5e9',
  onChangeParts,
  onSendToArena,
}) => {
  const isAr = lang === 'ar';
  const effectiveLight = studioBackdrop === 'cad-light' ? true : isLightBg;

  const [category, setCategory] = useState<RobotPartCategoryId>('kits');
  const [search, setSearch] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [snapGrid, setSnapGrid] = useState(true);
  const [projectName, setProjectName] = useState('Custom Robot #1');
  const [savedList, setSavedList] = useState<SavedRobotAssembly[]>(() => loadSavedAssemblies());
  const [showSavedMenu, setShowSavedMenu] = useState(false);
  const [mobileLibOpen, setMobileLibOpen] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const transformRef = useRef<TransformControls | null>(null);
  const partNodesRef = useRef<Map<string, THREE.Group>>(new Map());
  const edgeMatRef = useRef<THREE.LineBasicMaterial | null>(null);
  const texRef = useRef<ReturnType<typeof createCadTextureSet> | null>(null);

  const partsRef = useRef(parts);
  partsRef.current = parts;
  const onChangePartsRef = useRef(onChangeParts);
  onChangePartsRef.current = onChangeParts;
  const selectedUidRef = useRef(selectedUid);
  selectedUidRef.current = selectedUid;

  // Filtered library entries
  const visibleBuiltIn = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ROBOTICS_PARTS_LIBRARY.filter((it) => {
      if (!q && it.category !== category) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.nameAr.includes(q) ||
        it.tags.some((t) => t.includes(q))
      );
    });
  }, [category, search]);

  // Initialize Three.js Studio Builder viewport once per backdrop switch
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const isSoftwareGl = detectSoftwareGl(renderer);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = effectiveLight ? 1.04 : 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(effectiveLight ? 0xeaeef3 : 0x0f141d);
    scene.fog = new THREE.Fog(effectiveLight ? 0xeaeef3 : 0x0f141d, 22, 50);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = effectiveLight ? 0.65 : 0.72;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 640) / (container.clientHeight || 420),
      0.08,
      100
    );
    camera.position.set(4.8, 3.6, 5.2);

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.08;
    orbit.maxPolarAngle = Math.PI * 0.495;
    orbit.target.set(0, 0.5, 0);

    const hemi = new THREE.HemisphereLight(
      effectiveLight ? '#FFFDF7' : '#DBEAFE',
      effectiveLight ? '#CBD5E1' : '#1E293B',
      effectiveLight ? 0.94 : 0.78
    );
    const key = new THREE.DirectionalLight('#FFF6E5', effectiveLight ? 1.65 : 1.9);
    key.position.set(6, 11, 6);
    if (!isSoftwareGl) {
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -6;
      key.shadow.camera.right = 6;
      key.shadow.camera.top = 6;
      key.shadow.camera.bottom = -6;
      key.shadow.bias = -0.0005;
      key.shadow.normalBias = 0.025;
    }
    const rim = new THREE.DirectionalLight('#D9EFE6', 0.62);
    rim.position.set(-6, 5, -6);
    scene.add(hemi, key, rim);

    const cadTex = createCadTextureSet(maxAniso);
    texRef.current = cadTex;
    const edgeMat = new THREE.LineBasicMaterial({
      color: effectiveLight ? 0x111827 : 0xcbd5e1,
      transparent: true,
      opacity: effectiveLight ? 0.28 : 0.22,
    });
    edgeMatRef.current = edgeMat;

    const floorMat = new THREE.MeshStandardMaterial({
      map: effectiveLight ? cadTex.studioFloorLight : cadTex.studioFloorDark,
      roughness: 0.92,
      metalness: 0.02,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(5.2, 5.2),
      new THREE.MeshBasicMaterial({
        map: cadTex.contactShadow,
        transparent: true,
        opacity: effectiveLight ? 0.36 : 0.5,
        depthWrite: false,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.004;
    scene.add(contactShadow);

    // Interactive 3D TransformControls gizmo (Move / Rotate / Scale!)
    const transform = new TransformControls(camera, renderer.domElement);
    transform.setMode(gizmoMode);
    transform.setTranslationSnap(snapGrid ? 0.1 : null);
    transform.setRotationSnap(snapGrid ? THREE.MathUtils.degToRad(15) : null);
    transform.addEventListener('dragging-changed', (ev) => {
      orbit.enabled = !ev.value;
    });
    transform.addEventListener('objectChange', () => {
      const uid = selectedUidRef.current;
      const obj = transform.object;
      if (!uid || !obj) return;
      onChangePartsRef.current(
        partsRef.current.map((p) =>
          p.uid === uid
            ? {
                ...p,
                pos: [Number(obj.position.x.toFixed(3)), Number(obj.position.y.toFixed(3)), Number(obj.position.z.toFixed(3))],
                rot: [Number(obj.rotation.x.toFixed(3)), Number(obj.rotation.y.toFixed(3)), Number(obj.rotation.z.toFixed(3))],
                scale: [Number(obj.scale.x.toFixed(3)), Number(obj.scale.y.toFixed(3)), Number(obj.scale.z.toFixed(3))],
              }
            : p
        )
      );
    });
    scene.add(transform.getHelper());
    transformRef.current = transform;

    // Click to select any placed part in 3D
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const targets = Array.from(partNodesRef.current.values());
      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let cur: THREE.Object3D | null = hits[0].object;
        while (cur && !cur.userData.studioPartUid) cur = cur.parent;
        if (cur?.userData.studioPartUid) {
          setSelectedUid(cur.userData.studioPartUid as string);
          return;
        }
      }
      setSelectedUid(null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const onResize = () => {
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let rafId = 0;
    let alive = true;
    const loop = () => {
      if (!alive) return;
      orbit.update();
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      transform.dispose();
      orbit.dispose();
      cadTex.dispose();
      edgeMat.dispose();
      envTarget.dispose();
      partNodesRef.current.clear();
      sceneRef.current = null;
      transformRef.current = null;
      texRef.current = null;
      edgeMatRef.current = null;
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveLight]);

  // Sync TransformControls mode & snap settings dynamically
  useEffect(() => {
    const tr = transformRef.current;
    if (!tr) return;
    tr.setMode(gizmoMode);
    tr.setTranslationSnap(snapGrid ? 0.1 : null);
    tr.setRotationSnap(snapGrid ? THREE.MathUtils.degToRad(15) : null);
  }, [gizmoMode, snapGrid]);

  // Sync Shaded-with-Edges live
  useEffect(() => {
    if (edgeMatRef.current) edgeMatRef.current.visible = showEdges;
  }, [showEdges]);

  // Sync placed parts into Three.js scene
  useEffect(() => {
    const scene = sceneRef.current;
    const tex = texRef.current;
    const edgeMat = edgeMatRef.current;
    if (!scene || !tex || !edgeMat) return;

    const map = partNodesRef.current;
    const activeIds = new Set(parts.map((p) => p.uid));

    for (const [uid, node] of map.entries()) {
      if (!activeIds.has(uid)) {
        if (transformRef.current?.object === node) transformRef.current.detach();
        scene.remove(node);
        node.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            const m = ch as THREE.Mesh;
            m.geometry.dispose();
            if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
            else m.material.dispose();
          } else if ((ch as THREE.LineSegments).isLineSegments) {
            (ch as THREE.LineSegments).geometry.dispose();
          }
        });
        map.delete(uid);
      }
    }

    for (const part of parts) {
      let node = map.get(part.uid);
      if (!node) {
        node = buildLibraryPart3D(part.libId, tex, edgeMat);
        node.userData.studioPartUid = part.uid;
        node.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            ch.castShadow = true;
            ch.receiveShadow = true;
          }
        });
        scene.add(node);
        map.set(part.uid, node);
      }
      // Only overwrite transform when not actively dragging that exact node
      if (!transformRef.current?.dragging || transformRef.current.object !== node) {
        node.position.set(part.pos[0], part.pos[1], part.pos[2]);
        node.rotation.set(part.rot[0], part.rot[1], part.rot[2]);
        node.scale.set(part.scale[0], part.scale[1], part.scale[2]);
      }
    }

    if (selectedUid && map.has(selectedUid)) {
      transformRef.current?.attach(map.get(selectedUid)!);
    } else {
      transformRef.current?.detach();
    }
  }, [parts, selectedUid, effectiveLight]);

  const spawnPart = (libId: string, label: string, defaultY = 0.3) => {
    const uid = `sp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const offset = (parts.length % 5) * 0.12;
    const next: PlacedStudioPart = {
      uid,
      libId,
      label,
      pos: [Number(offset.toFixed(2)), defaultY, Number((offset * 0.6).toFixed(2))],
      rot: [0, 0, 0],
      scale: [1, 1, 1],
    };
    onChangeParts([...parts, next]);
    setSelectedUid(uid);
  };

  const duplicateSelected = () => {
    const src = parts.find((p) => p.uid === selectedUid);
    if (!src) return;
    const uid = `sp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const clone: PlacedStudioPart = {
      ...src,
      uid,
      pos: [src.pos[0] + 0.35, src.pos[1], src.pos[2] + 0.25],
    };
    onChangeParts([...parts, clone]);
    setSelectedUid(uid);
  };

  const deleteSelected = () => {
    if (!selectedUid) return;
    onChangeParts(parts.filter((p) => p.uid !== selectedUid));
    setSelectedUid(null);
  };

  const handleSaveAssembly = () => {
    saveRobotAssembly(projectName, parts);
    setSavedList(loadSavedAssemblies());
  };

  const selectedPart = parts.find((p) => p.uid === selectedUid) ?? null;

  return (
    <div className="relative w-full h-full flex min-h-0 overflow-hidden">
      {/* Mobile Backdrop */}
      {mobileLibOpen && (
        <button
          type="button"
          aria-label="Close library"
          onClick={() => setMobileLibOpen(false)}
          className="lg:hidden fixed inset-0 bg-black/45 z-30"
        />
      )}

      {/* Left Studio Parts Catalog Rail (Drawer on mobile, docked on desktop) */}
      <aside
        className={`${
          mobileLibOpen ? 'translate-x-0 flex' : 'hidden lg:flex'
        } fixed lg:static inset-y-0 start-0 w-[min(84vw,270px)] lg:w-64 shrink-0 border-e border-[var(--border-subtle)] studio-surface flex-col min-h-0 z-40 lg:z-10 shadow-2xl lg:shadow-none`}
      >
        <div className="p-2.5 border-b border-[var(--border-subtle)] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Box className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              {isAr ? 'مكتبة قطع الاستوديو' : 'Studio Parts Library'}
            </span>
            <button
              type="button"
              onClick={() => setMobileLibOpen(false)}
              className="lg:hidden p-1 studio-ui-radius-sm text-[var(--text-secondary)] hover:bg-slate-500/15"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute top-1/2 -translate-y-1/2 start-2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={isAr ? 'ابحث: مسمار، أردوينو، موتور...' : 'Search bolts, Arduino, motors...'}
              className="w-full ps-7 pe-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px] text-[var(--text-primary)]"
            />
          </div>
          <div className="flex flex-wrap gap-1">
            {LIBRARY_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-1.5 py-0.5 studio-ui-radius-sm text-[10px] font-medium whitespace-nowrap ${
                  category === cat.id
                    ? 'studio-accent-btn font-semibold'
                    : 'studio-elevated border border-[var(--border-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {isAr ? cat.labelAr : cat.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">

          {visibleBuiltIn.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                spawnPart(item.id, isAr ? item.nameAr : item.name, item.defaultY);
                setMobileLibOpen(false);
              }}
              className="w-full text-start p-2 studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] studio-ui-radius-sm transition-colors group"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-[var(--text-primary)] truncate">
                  {isAr ? item.nameAr : item.name}
                </span>
                <Plus className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0 opacity-70 group-hover:opacity-100" />
              </div>
              <div className="text-[9.5px] text-[var(--text-muted)] mt-0.5 truncate">{item.spec}</div>
            </button>
          ))}
        </div>
      </aside>

      {/* Main 3D Assembly Viewport */}
      <div className="relative flex-1 min-w-0 min-h-[280px] w-full h-full overflow-hidden">
        <div ref={containerRef} className="w-full h-full" />

        {/* Top Project Save/Load & Arena Launch Bar */}
        <div className="absolute top-2.5 start-2.5 end-2.5 flex flex-wrap items-center justify-between gap-1.5 pointer-events-none z-10">
          <div className="pointer-events-auto flex items-center gap-1 studio-surface/95 border border-[var(--border-subtle)] studio-ui-radius-sm p-1 backdrop-blur-sm max-w-full overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setMobileLibOpen(true)}
              className="lg:hidden px-2 py-1 studio-accent-btn studio-ui-radius-sm text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0"
            >
              <Box className="w-3 h-3" />
              <span>{isAr ? 'المكتبة' : 'Library'}</span>
            </button>
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="w-24 sm:w-36 px-2 py-1 studio-inset border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px] font-semibold text-[var(--text-primary)] shrink-0"
            />
            <button
              type="button"
              onClick={handleSaveAssembly}
              className="px-2 py-1 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px] font-medium inline-flex items-center gap-1 hover:border-[var(--accent-primary)] shrink-0"
            >
              <Save className="w-3 h-3" />
              <span className="hidden sm:inline">{isAr ? 'حفظ' : 'Save'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSavedList(loadSavedAssemblies());
                setShowSavedMenu((v) => !v);
              }}
              className="px-2 py-1 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px] font-medium inline-flex items-center gap-1 shrink-0"
            >
              <FolderOpen className="w-3 h-3" />
              <span>{savedList.length}</span>
            </button>
            <span className="hidden sm:inline text-[10px] font-mono-tech text-[var(--text-muted)] px-1.5 shrink-0">
              {parts.length} {isAr ? 'قطعة' : 'parts'}
            </span>
          </div>

          <button
            type="button"
            onClick={onSendToArena}
            className="pointer-events-auto px-2.5 sm:px-3 py-1.5 studio-accent-btn studio-ui-radius-sm text-[11px] sm:text-[11.5px] font-bold inline-flex items-center gap-1.5 shadow-lg whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="sm:hidden">{isAr ? 'ساحة 3D' : '3D Arena'}</span>
            <span className="hidden sm:inline">{isAr ? 'اختبار في 3D Arena (تخيّل البيئة)' : 'Test in 3D Arena (Prompt World)'}</span>
          </button>
        </div>

        {/* Saved Projects Popover */}
        {showSavedMenu && (
          <div className="absolute top-14 start-2.5 w-64 studio-surface border border-[var(--border-subtle)] studio-ui-radius-md p-2 space-y-1.5 shadow-2xl z-20 max-h-60 overflow-y-auto">
            <div className="text-[10.5px] font-bold text-[var(--text-muted)] px-1">
              {isAr ? 'المشاريع المحفوظة' : 'Saved Robot Assemblies'}
            </div>
            {savedList.length === 0 ? (
              <div className="text-[11px] text-[var(--text-muted)] p-2">
                {isAr ? 'لا توجد مشاريع محفوظة' : 'No saved projects yet.'}
              </div>
            ) : (
              savedList.map((asm) => (
                <div key={asm.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeParts(asm.parts);
                      setProjectName(asm.name);
                      setSelectedUid(null);
                      setShowSavedMenu(false);
                    }}
                    className="flex-1 text-start px-2 py-1 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px] truncate hover:border-[var(--accent-primary)]"
                  >
                    {asm.name} ({asm.parts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSavedList(deleteSavedAssembly(asm.id))}
                    className="p-1 text-rose-400 hover:bg-rose-500/15 studio-ui-radius-sm"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* Selected Part Badge */}
        {selectedPart && (
          <div className="absolute bottom-14 start-3 px-2.5 py-1 studio-surface/95 border border-[var(--border-subtle)] studio-ui-radius-sm text-[10.5px] font-mono-tech text-[var(--text-primary)] backdrop-blur-sm">
            {selectedPart.label} · ({selectedPart.pos[0].toFixed(2)}, {selectedPart.pos[1].toFixed(2)},{' '}
            {selectedPart.pos[2].toFixed(2)})
          </div>
        )}

        {/* Bottom 3D Gizmo Toolbar */}
        <div className="absolute bottom-2.5 start-1/2 -translate-x-1/2 flex items-center gap-1 studio-surface/95 border border-[var(--border-subtle)] studio-ui-radius-md p-1 backdrop-blur-sm max-w-[96%] overflow-x-auto no-scrollbar z-10">
          {([
            ['translate', isAr ? 'تحريك' : 'Move', Move],
            ['rotate', isAr ? 'تدوير' : 'Rotate', RotateCw],
            ['scale', isAr ? 'تحجيم' : 'Scale', Scaling],
          ] as const).map(([m, lbl, Icon]) => (
            <button
              key={m}
              type="button"
              onClick={() => setGizmoMode(m)}
              className={`px-2 py-1 studio-ui-radius-sm text-[10.5px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                gizmoMode === m ? 'studio-accent-btn font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{lbl}</span>
            </button>
          ))}
          <span className="h-4 w-px bg-[var(--border-subtle)] mx-0.5 shrink-0" />
          <button
            type="button"
            onClick={() => setSnapGrid((v) => !v)}
            className={`px-2 py-1 studio-ui-radius-sm text-[10.5px] inline-flex items-center gap-1 shrink-0 ${
              snapGrid ? 'studio-elevated font-semibold text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
            }`}
          >
            <Grid className="w-3 h-3" />
            <span>Snap</span>
          </button>
          <button
            type="button"
            onClick={duplicateSelected}
            disabled={!selectedPart}
            className="p-1.5 studio-ui-radius-sm text-[var(--text-secondary)] hover:bg-slate-500/15 disabled:opacity-35 shrink-0"
            title={isAr ? 'نسخ' : 'Duplicate'}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            disabled={!selectedPart}
            className="p-1.5 studio-ui-radius-sm text-rose-400 hover:bg-rose-500/15 disabled:opacity-35 shrink-0"
            title={isAr ? 'حذف' : 'Delete'}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Empty Onboarding Hint */}
        {parts.length === 0 && (
          <div className="pointer-events-none absolute top-1/2 start-1/2 -translate-x-1/2 -translate-y-1/2 w-[84%] max-w-sm text-center px-4 py-2.5 studio-surface/90 border border-[var(--border-subtle)] studio-ui-radius-md text-xs text-[var(--text-secondary)] backdrop-blur-sm">
            {isAr
              ? 'اضغط على «المكتبة» أو اختر أي قطعة لبناء روبوتك.'
              : 'Tap Library or pick any part to start building your robot.'}
          </div>
        )}
      </div>
    </div>
  );
};
