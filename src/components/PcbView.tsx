import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  CircleDot,
  Cpu,
  Download,
  Eye,
  GitBranch,
  Layers,
  MousePointer2,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  SlidersHorizontal,
  Spline,
  Trash2,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  autoRoutePcb,
  computePcbRatsnest,
  generateExcellonDrill,
  generateGerberLayer,
  generatePcbSvg,
  getAllWorldPads,
  getPcbFootprintSpec,
  PCB_MASK_PALETTE,
  PcbWorldPad,
  runPcbDrc,
  snapMm,
  syncPcbWithCircuit,
} from '../engine/pcb';
import { buildGerberZipBytes, buildTonerTransferEtchPdf } from '../engine/fabExport';
import {
  CircuitProject,
  PcbDesign,
  PcbLayer,
  PcbSolderMaskColor,
  PcbSurfaceFinish,
  SimulationSnapshot,
} from '../types/circuit';
import { ColorThemeConfig, StudioTheme } from '../types/studio';
import { buildPcbScene3D } from './three/pcb3D';

interface PcbViewProps {
  project: CircuitProject;
  snapshot: SimulationSnapshot;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onChangePcb: (nextPcb: PcbDesign) => void;
  studioTheme?: StudioTheme;
  customColors?: ColorThemeConfig;
}

type PcbTool = 'select' | 'route' | 'via' | 'hole' | 'delete';

const PX_PER_MM = 7.5;

function downloadTextFile(filename: string, content: string, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadBinaryFile(filename: string, bytes: Uint8Array, mime = 'application/octet-stream') {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** IPC-2221 external trace current capacity for 1oz Cu (35um), ΔT = 10°C */
function calcIpc2221CurrentAmps(widthMm: number): { mils: number; amps: number } {
  const mils = widthMm / 0.0254;
  const areaSqMils = mils * 1.378; // 1 oz Cu thickness ~ 1.378 mil
  const amps = 0.048 * Math.pow(10, 0.44) * Math.pow(areaSqMils, 0.725);
  return { mils: Math.round(mils), amps: Math.round(amps * 100) / 100 };
}

export const PcbView: React.FC<PcbViewProps> = ({
  project,
  snapshot,
  selectedId,
  onSelect,
  onChangePcb,
  studioTheme,
  customColors,
}) => {
  const viewportBgHex = customColors?.viewportBgHex ?? (studioTheme === 'light-schematic' ? '#DCE4EE' : '#0E131D');
  const gridLineHex = customColors?.gridLineHex ?? (studioTheme === 'light-schematic' ? '#94A3B8' : '#475569');
  const [subView, setSubView] = useState<'2d' | '3d'>('2d');
  const [tool, setTool] = useState<PcbTool>('select');
  const [activeLayer, setActiveLayer] = useState<PcbLayer>('F.Cu');
  const [traceWidthMm, setTraceWidthMm] = useState<number>(0.4);
  const [gridMm, setGridMm] = useState<number>(1.27);
  const [showInspector, setShowInspector] = useState(
    () => typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );

  const [showLayers, setShowLayers] = useState({
    topCu: true,
    botCu: true,
    silk: true,
    ratsnest: true,
  });

  // Always keep a valid synced PCB ready even before user explicitly edits
  const pcb = useMemo<PcbDesign>(() => {
    if (project.pcb && project.pcb.footprints.length > 0) return project.pcb;
    return syncPcbWithCircuit(project.pcb, project);
  }, [project]);

  // Auto-persist initial PCB layout once when opening PCB Designer for a circuit
  const initializedRef = useRef(false);
  useEffect(() => {
    if (!project.pcb && project.components.length > 0 && !initializedRef.current) {
      initializedRef.current = true;
      onChangePcb(syncPcbWithCircuit(undefined, project));
    }
  }, [project, onChangePcb]);

  // Viewport Pan & Zoom
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [cursorMm, setCursorMm] = useState<{ x: number; y: number } | null>(null);
  const [hoverPad, setHoverPad] = useState<PcbWorldPad | null>(null);
  const [drcFocus, setDrcFocus] = useState<{ xMm: number; yMm: number } | null>(null);

  // Active route drawing state
  const [routingDraft, setRoutingDraft] = useState<{
    netId: string;
    points: Array<{ xMm: number; yMm: number }>;
  } | null>(null);

  // Dragging footprint / panning refs
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStateRef = useRef<
    | { kind: 'pan'; startX: number; startY: number; origPx: number; origPy: number }
    | { kind: 'footprint'; componentId: string; offsetXMm: number; offsetYMm: number; startPcb: PcbDesign }
    | null
  >(null);

  const { pads, netInfo } = useMemo(() => getAllWorldPads(pcb, project), [pcb, project]);
  const ratsnest = useMemo(() => computePcbRatsnest(pcb, project), [pcb, project]);
  const drcIssues = useMemo(() => runPcbDrc(pcb, project), [pcb, project]);
  const compMap = useMemo(() => new Map(project.components.map((c) => [c.id, c])), [project.components]);
  const palette = PCB_MASK_PALETTE[pcb.solderMask];
  const padHex = pcb.finish === 'enig' ? '#EAB308' : '#CBD5E1';

  const drcErrors = drcIssues.filter((i) => i.severity === 'error').length;

  const clientToMm = useCallback(
    (clientX: number, clientY: number): { xMm: number; yMm: number } | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const vbW = pcb.widthMm * PX_PER_MM;
      const vbH = pcb.heightMm * PX_PER_MM;
      const scale = Math.min(rect.width / vbW, rect.height / vbH);
      const renderedW = vbW * scale;
      const renderedH = vbH * scale;
      const offsetX = rect.left + (rect.width - renderedW) / 2;
      const offsetY = rect.top + (rect.height - renderedH) / 2;
      const xPx = (clientX - offsetX) / scale;
      const yPx = (clientY - offsetY) / scale;
      return {
        xMm: Math.round((xPx / PX_PER_MM) * 100) / 100,
        yMm: Math.round((yPx / PX_PER_MM) * 100) / 100,
      };
    },
    [pcb.widthMm, pcb.heightMm]
  );

  const findNearestPad = useCallback(
    (xMm: number, yMm: number, maxDistMm = 1.6): PcbWorldPad | null => {
      let best: PcbWorldPad | null = null;
      let bestSq = maxDistMm * maxDistMm;
      for (const p of pads) {
        const dSq = (p.xMm - xMm) ** 2 + (p.yMm - yMm) ** 2;
        if (dSq < bestSq) {
          bestSq = dSq;
          best = p;
        }
      }
      return best;
    },
    [pads]
  );

  const handleSyncCircuit = () => {
    onChangePcb(syncPcbWithCircuit(pcb, project));
  };

  const handleAutoRoute = () => {
    const synced = syncPcbWithCircuit(pcb, project);
    onChangePcb(autoRoutePcb(synced, project));
    setRoutingDraft(null);
  };

  const handleClearTraces = () => {
    onChangePcb({ ...pcb, traces: [], vias: [] });
    setRoutingDraft(null);
  };

  const handleRotateSelectedFootprint = useCallback(() => {
    if (!selectedId) return;
    const fp = pcb.footprints.find((f) => f.componentId === selectedId);
    if (!fp) return;
    onChangePcb({
      ...pcb,
      footprints: pcb.footprints.map((f) =>
        f.componentId === selectedId ? { ...f, rotationDeg: (f.rotationDeg + 90) % 360 } : f
      ),
    });
  }, [pcb, selectedId, onChangePcb]);

  // Keyboard shortcuts: R rotates selected PCB component, Escape cancels active trace, Space flips layer mid-route
  useEffect(() => {
    if (subView !== '2d') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'Escape') {
        setRoutingDraft(null);
      } else if ((e.key === 'r' || e.key === 'R') && selectedId) {
        e.preventDefault();
        handleRotateSelectedFootprint();
      } else if (e.key === ' ' && tool === 'route') {
        e.preventDefault();
        const nextLayer: PcbLayer = activeLayer === 'F.Cu' ? 'B.Cu' : 'F.Cu';
        if (routingDraft && routingDraft.points.length >= 2) {
          const tip = routingDraft.points[routingDraft.points.length - 1];
          onChangePcb({
            ...pcb,
            traces: [
              ...pcb.traces,
              {
                id: `tr_${Date.now()}`,
                netId: routingDraft.netId,
                layer: activeLayer,
                widthMm: traceWidthMm,
                points: routingDraft.points,
              },
            ],
            vias: [
              ...pcb.vias,
              {
                id: `via_${Date.now()}`,
                netId: routingDraft.netId,
                xMm: tip.xMm,
                yMm: tip.yMm,
                outerDiamMm: 1.1,
                drillMm: 0.5,
              },
            ],
          });
          setRoutingDraft({ netId: routingDraft.netId, points: [tip] });
        }
        setActiveLayer(nextLayer);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subView, selectedId, tool, activeLayer, routingDraft, pcb, traceWidthMm, onChangePcb, handleRotateSelectedFootprint]);

  const handleFlipLayerWithVia = () => {
    const nextLayer: PcbLayer = activeLayer === 'F.Cu' ? 'B.Cu' : 'F.Cu';
    if (routingDraft && routingDraft.points.length >= 2) {
      const tip = routingDraft.points[routingDraft.points.length - 1];
      onChangePcb({
        ...pcb,
        traces: [
          ...pcb.traces,
          {
            id: `tr_${Date.now()}`,
            netId: routingDraft.netId,
            layer: activeLayer,
            widthMm: traceWidthMm,
            points: routingDraft.points,
          },
        ],
        vias: [
          ...pcb.vias,
          {
            id: `via_${Date.now()}`,
            netId: routingDraft.netId,
            xMm: tip.xMm,
            yMm: tip.yMm,
            outerDiamMm: 1.1,
            drillMm: 0.5,
          },
        ],
      });
      setRoutingDraft({ netId: routingDraft.netId, points: [tip] });
    }
    setActiveLayer(nextLayer);
  };

  // Pointer interactions on 2D CAD SVG
  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToMm(e.clientX, e.clientY);
    if (!pt) return;
    const snappedX = snapMm(pt.xMm, gridMm);
    const snappedY = snapMm(pt.yMm, gridMm);
    const hitPad = findNearestPad(pt.xMm, pt.yMm);

    if (tool === 'via') {
      const nearViaNet =
        hitPad?.netId ??
        pcb.traces.find((t) =>
          t.points.some((p) => Math.hypot(p.xMm - pt.xMm, p.yMm - pt.yMm) < 1.5)
        )?.netId ??
        'NET_VIA';
      onChangePcb({
        ...pcb,
        vias: [
          ...pcb.vias,
          {
            id: `via_${Date.now()}`,
            netId: nearViaNet,
            xMm: hitPad ? hitPad.xMm : snappedX,
            yMm: hitPad ? hitPad.yMm : snappedY,
            outerDiamMm: 1.1,
            drillMm: 0.5,
          },
        ],
      });
      return;
    }

    if (tool === 'hole') {
      onChangePcb({
        ...pcb,
        mountHoles: [
          ...pcb.mountHoles,
          {
            id: `mh_${Date.now()}`,
            xMm: snappedX,
            yMm: snappedY,
            drillMm: 3.2,
          },
        ],
      });
      return;
    }

    if (tool === 'route') {
      const targetPt = hitPad
        ? { xMm: hitPad.xMm, yMm: hitPad.yMm }
        : { xMm: snappedX, yMm: snappedY };

      if (!routingDraft) {
        const netId = hitPad?.netId ?? `manual_${Date.now()}`;
        setRoutingDraft({ netId, points: [targetPt] });
      } else {
        const nextPts = [...routingDraft.points, targetPt];
        // Finish route if clicking a pad or double-clicking near last point
        const prevPt = routingDraft.points[routingDraft.points.length - 1];
        const clickedSameSpot = Math.hypot(targetPt.xMm - prevPt.xMm, targetPt.yMm - prevPt.yMm) < 0.4;
        if (hitPad || clickedSameSpot) {
          const finalPts = clickedSameSpot ? routingDraft.points : nextPts;
          if (finalPts.length >= 2) {
            onChangePcb({
              ...pcb,
              traces: [
                ...pcb.traces,
                {
                  id: `tr_${Date.now()}`,
                  netId: routingDraft.netId,
                  layer: activeLayer,
                  widthMm: traceWidthMm,
                  points: finalPts,
                },
              ],
            });
          }
          setRoutingDraft(null);
        } else {
          setRoutingDraft({ ...routingDraft, points: nextPts });
        }
      }
      return;
    }

    if (tool === 'delete') {
      // Remove closest via or mount hole if clicked directly
      const viaHit = pcb.vias.find((v) => Math.hypot(v.xMm - pt.xMm, v.yMm - pt.yMm) < 1.6);
      if (viaHit) {
        onChangePcb({ ...pcb, vias: pcb.vias.filter((v) => v.id !== viaHit.id) });
        return;
      }
      const holeHit = pcb.mountHoles.find((m) => Math.hypot(m.xMm - pt.xMm, m.yMm - pt.yMm) < 2.6);
      if (holeHit) {
        onChangePcb({ ...pcb, mountHoles: pcb.mountHoles.filter((m) => m.id !== holeHit.id) });
        return;
      }
    }

    // Default pan on background
    dragStateRef.current = {
      kind: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      origPx: pan.x,
      origPy: pan.y,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const pt = clientToMm(e.clientX, e.clientY);
    if (pt) {
      setCursorMm({ x: pt.xMm, y: pt.yMm });
      setHoverPad(findNearestPad(pt.xMm, pt.yMm));
    }

    const drag = dragStateRef.current;
    if (!drag) return;
    if (drag.kind === 'pan') {
      setPan({
        x: drag.origPx + (e.clientX - drag.startX),
        y: drag.origPy + (e.clientY - drag.startY),
      });
    } else if (drag.kind === 'footprint' && pt) {
      const nx = Math.max(4, Math.min(pcb.widthMm - 4, snapMm(pt.xMm - drag.offsetXMm, gridMm)));
      const ny = Math.max(4, Math.min(pcb.heightMm - 4, snapMm(pt.yMm - drag.offsetYMm, gridMm)));
      onChangePcb({
        ...drag.startPcb,
        footprints: drag.startPcb.footprints.map((f) =>
          f.componentId === drag.componentId ? { ...f, xMm: nx, yMm: ny } : f
        ),
      });
    }
  };

  const handleCanvasPointerUp = () => {
    dragStateRef.current = null;
  };

  // ==================== 3D PCB PREVIEW SUB-VIEWPORT ====================
  const mount3DRef = useRef<HTMLDivElement | null>(null);
  const scene3DRef = useRef<THREE.Scene | null>(null);
  const camera3DRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controls3DRef = useRef<OrbitControls | null>(null);
  const [webglLost, setWebglLost] = useState(false);

  const set3DPreset = useCallback(
    (preset: 'top' | 'bottom' | 'iso') => {
      const cam = camera3DRef.current;
      const ctrl = controls3DRef.current;
      if (!cam || !ctrl) return;
      const span = Math.max(pcb.widthMm, pcb.heightMm) * 0.1;
      ctrl.target.set(0, 0, 0);
      if (preset === 'top') {
        cam.position.set(0, span * 1.35, 0.01);
      } else if (preset === 'bottom') {
        cam.position.set(0, -span * 1.35, 0.01);
      } else {
        cam.position.set(span * 0.85, span * 0.95, span * 0.95);
      }
      ctrl.update();
    },
    [pcb.widthMm, pcb.heightMm]
  );

  useEffect(() => {
    if (subView !== '3d') return;
    const container = mount3DRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(viewportBgHex);
    scene3DRef.current = scene;

    const w = Math.max(320, container.clientWidth);
    const h = Math.max(240, container.clientHeight);
    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 200);
    const span = Math.max(pcb.widthMm, pcb.heightMm) * 0.1;
    camera.position.set(span * 0.85, span * 0.95, span * 0.95);
    camera3DRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglLost(true);
    };
    const onContextRestored = () => setWebglLost(false);
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxDistance = span * 4;
    controls.minDistance = 2.5;
    controls3DRef.current = controls;

    // Balanced three-point studio lighting so top and bottom copper are both crisp
    const hemi = new THREE.HemisphereLight('#F8FAFC', '#334155', 0.9);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#FFF7ED', 1.4);
    key.position.set(10, 14, 10);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const bottomFill = new THREE.DirectionalLight('#CBD5E1', 0.85);
    bottomFill.position.set(-8, -12, -8);
    scene.add(bottomFill);

    const pcb3D = buildPcbScene3D(pcb, project, snapshot);
    scene.add(pcb3D.group);

    let rafId = 0;
    const tick = () => {
      rafId = requestAnimationFrame(tick);
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw > 0 && nh > 0) {
        camera.aspect = nw / nh;
        camera.updateProjectionMatrix();
        renderer.setSize(nw, nh);
      }
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      pcb3D.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      renderer.dispose();
      scene3DRef.current = null;
    };
  }, [subView, pcb, project, snapshot]);

  // Live theme sync on 3D PCB WebGL canvas without rebuilding geometry
  useEffect(() => {
    if (scene3DRef.current) {
      scene3DRef.current.background = new THREE.Color(viewportBgHex);
    }
  }, [viewportBgHex]);

  return (
    <div className="relative w-full h-full flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-hidden select-none">
      {/* PCB CAD Secondary Toolbar */}
      <div className="shrink-0 studio-surface border-b border-[var(--border-subtle)] px-2 sm:px-2.5 py-1.5 flex items-center justify-between gap-2 z-20 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 shrink-0">
          {/* 2D CAD vs 3D PCB Preview */}
          <div className="flex items-center studio-inset p-0.5 studio-ui-radius-md border border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setSubView('2d')}
              className={`min-h-[34px] sm:min-h-[30px] px-2.5 py-1 studio-ui-radius-sm text-xs font-semibold flex items-center gap-1 whitespace-nowrap ${
                subView === '2d' ? 'studio-accent-btn' : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>2D Layout</span>
            </button>
            <button
              type="button"
              onClick={() => setSubView('3d')}
              className={`min-h-[34px] sm:min-h-[30px] px-2.5 py-1 studio-ui-radius-sm text-xs font-semibold flex items-center gap-1 whitespace-nowrap ${
                subView === '3d' ? 'studio-accent-btn' : 'opacity-75 hover:opacity-100'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span>3D PCB</span>
            </button>
          </div>

          {subView === '2d' && (
            <>
              {/* CAD Editing Tools */}
              <div className="flex items-center studio-inset p-0.5 rounded-lg border border-[var(--border-subtle)]">
                {(
                  [
                    ['select', 'Move', MousePointer2],
                    ['route', 'Trace', Spline],
                    ['via', 'Via', CircleDot],
                    ['hole', 'Hole', Layers],
                    ['delete', 'Del', Trash2],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setTool(id);
                      if (id !== 'route') setRoutingDraft(null);
                    }}
                    className={`min-h-[34px] sm:min-h-[30px] px-2 py-1 rounded-md text-xs font-medium flex items-center gap-1 whitespace-nowrap ${
                      tool === id
                        ? id === 'delete'
                          ? 'bg-red-500 text-white'
                          : 'studio-accent-btn font-semibold'
                        : 'opacity-75 hover:opacity-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>

              {/* Active Copper Layer Switch */}
              <div className="flex items-center studio-inset p-0.5 rounded-lg border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => (routingDraft ? handleFlipLayerWithVia() : setActiveLayer('F.Cu'))}
                  title="Top Copper Layer (F.Cu)"
                  className={`min-h-[34px] sm:min-h-[30px] px-2 py-1 rounded-md text-[11px] font-mono-tech font-semibold whitespace-nowrap ${
                    activeLayer === 'F.Cu' ? 'bg-rose-500 text-white' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  F.Cu
                </button>
                <button
                  type="button"
                  onClick={() => (routingDraft ? handleFlipLayerWithVia() : setActiveLayer('B.Cu'))}
                  title="Bottom Copper Layer (B.Cu)"
                  className={`min-h-[34px] sm:min-h-[30px] px-2 py-1 rounded-md text-[11px] font-mono-tech font-semibold whitespace-nowrap ${
                    activeLayer === 'B.Cu' ? 'bg-sky-500 text-slate-950' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  B.Cu
                </button>
              </div>

              {/* Trace Width & Grid */}
              <select
                value={traceWidthMm}
                onChange={(e) => setTraceWidthMm(Number(e.target.value))}
                aria-label="Trace width"
                className="min-h-[34px] sm:min-h-[30px] studio-elevated rounded-lg px-2 py-1 text-[11px] font-mono-tech"
              >
                <option value={0.25}>0.25mm</option>
                <option value={0.4}>0.40mm</option>
                <option value={0.75}>0.75mm</option>
                <option value={1.2}>1.20mm</option>
              </select>

              <select
                value={gridMm}
                onChange={(e) => setGridMm(Number(e.target.value))}
                aria-label="Grid snap"
                className="hidden md:block min-h-[30px] studio-elevated rounded-lg px-2 py-1 text-[11px] font-mono-tech"
              >
                <option value={0.5}>Grid 0.5mm</option>
                <option value={1.27}>Grid 1.27mm</option>
                <option value={2.54}>Grid 2.54mm</option>
              </select>
            </>
          )}
        </div>

        {/* Right CAD Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {selectedId && pcb.footprints.some((f) => f.componentId === selectedId) && subView === '2d' && (
            <button
              type="button"
              onClick={handleRotateSelectedFootprint}
              title="Rotate Selected Component 90° (R)"
              className="min-h-[34px] sm:min-h-[30px] px-2 py-1 rounded-lg studio-elevated text-amber-500 text-xs flex items-center gap-1"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rotate</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSyncCircuit}
            title="Sync components & nets from circuit"
            className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 rounded-lg studio-elevated text-xs font-medium flex items-center gap-1 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">Sync Circuit</span>
          </button>

          <button
            type="button"
            onClick={handleAutoRoute}
            title="Auto-Route unrouted airwires across Top/Bottom copper"
            className="min-h-[34px] sm:min-h-[30px] px-2.5 py-1 studio-ui-radius-sm studio-accent-btn hover:opacity-90 text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Auto-Route</span>
          </button>

          {pcb.traces.length > 0 && (
            <button
              type="button"
              onClick={handleClearTraces}
              title="Clear all copper traces and vias"
              className="min-h-[34px] sm:min-h-[30px] px-2 py-1 studio-ui-radius-sm studio-elevated text-rose-500 text-xs hover:bg-rose-500/15 whitespace-nowrap"
            >
              Clear Traces
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowInspector((s) => !s)}
            className={`min-h-[34px] sm:min-h-[30px] px-2 py-1 studio-ui-radius-sm border text-xs flex items-center gap-1 whitespace-nowrap ${
              showInspector
                ? 'studio-accent-btn border-transparent'
                : 'studio-elevated border-[var(--border-subtle)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Board</span>
          </button>
        </div>
      </div>

      {/* Main Split Body */}
      <div className="relative flex-1 flex overflow-hidden">
        {/* CAD Viewport */}
        <div className="relative flex-1 overflow-hidden">
          {subView === '2d' ? (
            <div
              className="relative w-full h-full overflow-hidden bg-[var(--bg-viewport)]"
              style={{ backgroundColor: viewportBgHex }}
              onWheel={(e) => {
                e.preventDefault();
                const delta = e.deltaY > 0 ? -0.1 : 0.1;
                setZoom((z) => Math.max(0.45, Math.min(3.5, Math.round((z + delta) * 100) / 100)));
              }}
            >
              {/* Coordinate & Net Telemetry */}
              <div className="pointer-events-none absolute top-2 sm:top-3 left-2 sm:left-3 z-20 max-w-[calc(100vw-16px)] truncate studio-ui-radius-md studio-surface border border-[var(--border-subtle)] px-2.5 sm:px-3 py-1.5 text-[11px] font-mono-tech text-[var(--text-primary)] shadow-md flex items-center gap-2 sm:gap-3">
                <span>
                  {pcb.widthMm}×{pcb.heightMm}mm
                </span>
                <span className="text-[var(--text-muted)]">·</span>
                <span className={ratsnest.length === 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-300 font-semibold'}>
                  {ratsnest.length === 0 ? '100% Routed' : `${ratsnest.length} Airwires`}
                </span>
                {cursorMm && (
                  <>
                    <span className="text-[var(--text-muted)] hidden sm:inline">·</span>
                    <span className="hidden sm:inline tabular-nums text-[var(--text-secondary)]">
                      X {cursorMm.x.toFixed(1)} Y {cursorMm.y.toFixed(1)}
                    </span>
                  </>
                )}
                {hoverPad && (
                  <>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--accent-primary)] font-semibold truncate">
                      {hoverPad.refDes}.{hoverPad.name} ({hoverPad.netName})
                    </span>
                  </>
                )}
              </div>

              {routingDraft && (
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 studio-ui-radius-md studio-surface border border-amber-500/60 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-200 flex items-center gap-2 shadow-lg">
                  <span>
                    Routing <span className="font-mono-tech font-semibold">{netInfo.netNames.get(routingDraft.netId) ?? 'Signal'}</span> on{' '}
                    <span className="font-mono-tech">{activeLayer}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleFlipLayerWithVia}
                    className="px-2 py-0.5 studio-ui-radius-sm bg-sky-500/20 border border-sky-500/50 text-sky-700 dark:text-sky-200 text-[11px] font-semibold"
                  >
                    + Via &amp; Flip Layer
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoutingDraft(null)}
                    className="px-2 py-0.5 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] text-[var(--text-primary)] text-[11px]"
                  >
                    Cancel
                  </button>
                </div>
              )}

              {pcb.footprints.length === 0 ? (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)] px-6 text-center">
                  <Cpu className="w-10 h-10 text-[var(--text-muted)] opacity-70" />
                  <div>Place components on the Breadboard first, then click Sync Circuit to design your PCB layout.</div>
                </div>
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center origin-center"
                  style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
                >
                  <svg
                    ref={svgRef}
                    viewBox={`-30 -30 ${pcb.widthMm * PX_PER_MM + 60} ${pcb.heightMm * PX_PER_MM + 60}`}
                    className={`w-full h-full max-w-[1250px] touch-none ${
                      tool === 'route' || tool === 'via' || tool === 'hole' ? 'cursor-crosshair' : 'cursor-grab'
                    }`}
                    onPointerDown={handleCanvasPointerDown}
                    onPointerMove={handleCanvasPointerMove}
                    onPointerUp={handleCanvasPointerUp}
                  >
                    <defs>
                      <pattern
                        id="pcbCadGrid"
                        width={gridMm * PX_PER_MM}
                        height={gridMm * PX_PER_MM}
                        patternUnits="userSpaceOnUse"
                      >
                        <circle cx="1" cy="1" r="0.85" fill={gridLineHex} fillOpacity={0.55} />
                      </pattern>
                    </defs>

                    {/* PCB Substrate / Solder Mask Surface */}
                    <rect
                      x={0}
                      y={0}
                      width={pcb.widthMm * PX_PER_MM}
                      height={pcb.heightMm * PX_PER_MM}
                      rx={14}
                      fill={palette.maskHex}
                      stroke="#FACC15"
                      strokeWidth={2}
                    />
                    <rect
                      x={0}
                      y={0}
                      width={pcb.widthMm * PX_PER_MM}
                      height={pcb.heightMm * PX_PER_MM}
                      rx={14}
                      fill="url(#pcbCadGrid)"
                    />

                    {/* Board Ruler Dimensions */}
                    <text
                      x={(pcb.widthMm * PX_PER_MM) / 2}
                      y={-10}
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize={12}
                      fontFamily="monospace"
                    >
                      {pcb.widthMm} mm
                    </text>
                    <text
                      x={-12}
                      y={(pcb.heightMm * PX_PER_MM) / 2}
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize={12}
                      fontFamily="monospace"
                      transform={`rotate(-90 -12 ${(pcb.heightMm * PX_PER_MM) / 2})`}
                    >
                      {pcb.heightMm} mm
                    </text>

                    {/* Copper Ground Pour Zones */}
                    {(pcb.copperPours ?? []).map((pour) => {
                      if (!pour.enabled) return null;
                      const show = (pour.layer === 'F.Cu' && showLayers.topCu) || (pour.layer === 'B.Cu' && showLayers.botCu);
                      if (!show) return null;
                      const clr = Math.max(0.5, pour.clearanceMm ?? 2);
                      return (
                        <rect
                          key={pour.id}
                          x={clr * PX_PER_MM}
                          y={clr * PX_PER_MM}
                          width={Math.max(4, (pcb.widthMm - clr * 2) * PX_PER_MM)}
                          height={Math.max(4, (pcb.heightMm - clr * 2) * PX_PER_MM)}
                          rx={6}
                          fill={pour.layer === 'F.Cu' ? 'rgba(239,68,68,0.18)' : 'rgba(56,189,248,0.18)'}
                          stroke={pour.layer === 'F.Cu' ? '#EF4444' : '#38BDF8'}
                          strokeWidth={1.2}
                          strokeDasharray="6 3"
                        />
                      );
                    })}

                    {/* Bottom Copper Layer (B.Cu) */}
                    {showLayers.botCu &&
                      pcb.traces
                        .filter((t) => t.layer === 'B.Cu')
                        .map((tr) => (
                          <polyline
                            key={tr.id}
                            points={tr.points.map((p) => `${p.xMm * PX_PER_MM},${p.yMm * PX_PER_MM}`).join(' ')}
                            fill="none"
                            stroke="#38BDF8"
                            strokeWidth={Math.max(1.8, tr.widthMm * PX_PER_MM)}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeOpacity={0.85}
                            onClick={(e) => {
                              if (tool === 'delete') {
                                e.stopPropagation();
                                onChangePcb({ ...pcb, traces: pcb.traces.filter((t) => t.id !== tr.id) });
                              }
                            }}
                            className={tool === 'delete' ? 'cursor-pointer hover:opacity-60' : ''}
                          />
                        ))}

                    {/* Top Copper Layer (F.Cu) */}
                    {showLayers.topCu &&
                      pcb.traces
                        .filter((t) => t.layer === 'F.Cu')
                        .map((tr) => (
                          <polyline
                            key={tr.id}
                            points={tr.points.map((p) => `${p.xMm * PX_PER_MM},${p.yMm * PX_PER_MM}`).join(' ')}
                            fill="none"
                            stroke="#EF4444"
                            strokeWidth={Math.max(1.8, tr.widthMm * PX_PER_MM)}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeOpacity={0.9}
                            onClick={(e) => {
                              if (tool === 'delete') {
                                e.stopPropagation();
                                onChangePcb({ ...pcb, traces: pcb.traces.filter((t) => t.id !== tr.id) });
                              }
                            }}
                            className={tool === 'delete' ? 'cursor-pointer hover:opacity-60' : ''}
                          />
                        ))}

                    {/* Mounting Holes */}
                    {pcb.mountHoles.map((mh) => (
                      <g key={mh.id}>
                        <circle
                          cx={mh.xMm * PX_PER_MM}
                          cy={mh.yMm * PX_PER_MM}
                          r={((mh.drillMm + 1.5) * PX_PER_MM) / 2}
                          fill={padHex}
                          opacity={0.9}
                        />
                        <circle
                          cx={mh.xMm * PX_PER_MM}
                          cy={mh.yMm * PX_PER_MM}
                          r={(mh.drillMm * PX_PER_MM) / 2}
                          fill={viewportBgHex}
                        />
                      </g>
                    ))}

                    {/* Component Silkscreen Outlines & Draggable Footprints */}
                    {pcb.footprints.map((fp) => {
                      const comp = compMap.get(fp.componentId);
                      if (!comp) return null;
                      const spec = getPcbFootprintSpec(comp);
                      const isSel = selectedId === fp.componentId;
                      const cx = fp.xMm * PX_PER_MM;
                      const cy = fp.yMm * PX_PER_MM;
                      const bw = spec.widthMm * PX_PER_MM;
                      const bh = spec.heightMm * PX_PER_MM;

                      return (
                        <g
                          key={fp.componentId}
                          transform={`translate(${cx},${cy}) rotate(${fp.rotationDeg})`}
                          onPointerDown={(e) => {
                            if (tool !== 'select') return;
                            e.stopPropagation();
                            onSelect(fp.componentId);
                            const pt = clientToMm(e.clientX, e.clientY);
                            if (pt) {
                              dragStateRef.current = {
                                kind: 'footprint',
                                componentId: fp.componentId,
                                offsetXMm: pt.xMm - fp.xMm,
                                offsetYMm: pt.yMm - fp.yMm,
                                startPcb: pcb,
                              };
                            }
                          }}
                          className={tool === 'select' ? 'cursor-move' : ''}
                        >
                          <rect
                            x={-bw / 2}
                            y={-bh / 2}
                            width={bw}
                            height={bh}
                            rx={3}
                            fill={isSel ? 'rgba(245,158,11,0.18)' : 'rgba(15,23,42,0.18)'}
                            stroke={isSel ? '#F59E0B' : showLayers.silk ? palette.silkHex : 'transparent'}
                            strokeWidth={isSel ? 2.2 : 1.4}
                          />
                          {showLayers.silk && (
                            <text
                              x={0}
                              y={-bh / 2 - 5}
                              textAnchor="middle"
                              fill={isSel ? '#FCD34D' : palette.silkHex}
                              fontSize={12}
                              fontWeight={700}
                              fontFamily="monospace"
                            >
                              {fp.refDes}
                            </text>
                          )}
                        </g>
                      );
                    })}

                    {/* Through-Hole Pads */}
                    {pads.map((pad) => {
                      const px = pad.xMm * PX_PER_MM;
                      const py = pad.yMm * PX_PER_MM;
                      const pw = pad.padW * PX_PER_MM;
                      const ph = pad.padH * PX_PER_MM;
                      const dr = (pad.drillMm * PX_PER_MM) / 2;
                      const isHover = hoverPad?.componentId === pad.componentId && hoverPad?.pinIdx === pad.pinIdx;

                      return (
                        <g key={`${pad.componentId}_${pad.pinIdx}`}>
                          {pad.shape === 'rect' ? (
                            <rect
                              x={px - pw / 2}
                              y={py - ph / 2}
                              width={pw}
                              height={ph}
                              rx={2}
                              fill={padHex}
                              stroke={isHover ? '#22D3EE' : '#0F172A'}
                              strokeWidth={isHover ? 2 : 0.6}
                            />
                          ) : (
                            <circle
                              cx={px}
                              cy={py}
                              r={pw / 2}
                              fill={padHex}
                              stroke={isHover ? '#22D3EE' : '#0F172A'}
                              strokeWidth={isHover ? 2 : 0.6}
                            />
                          )}
                          <circle cx={px} cy={py} r={dr} fill={viewportBgHex} />
                        </g>
                      );
                    })}

                    {/* Vias */}
                    {pcb.vias.map((via) => (
                      <g key={via.id}>
                        <circle
                          cx={via.xMm * PX_PER_MM}
                          cy={via.yMm * PX_PER_MM}
                          r={(via.outerDiamMm * PX_PER_MM) / 2}
                          fill={padHex}
                          stroke="#94A3B8"
                          strokeWidth={0.8}
                        />
                        <circle
                          cx={via.xMm * PX_PER_MM}
                          cy={via.yMm * PX_PER_MM}
                          r={(via.drillMm * PX_PER_MM) / 2}
                          fill={viewportBgHex}
                        />
                      </g>
                    ))}

                    {/* Ratsnest Airwires */}
                    {showLayers.ratsnest &&
                      ratsnest.map((air, idx) => (
                        <line
                          key={`${air.netId}_${idx}`}
                          x1={air.x1Mm * PX_PER_MM}
                          y1={air.y1Mm * PX_PER_MM}
                          x2={air.x2Mm * PX_PER_MM}
                          y2={air.y2Mm * PX_PER_MM}
                          stroke="#FACC15"
                          strokeWidth={1.3}
                          strokeDasharray="4 3"
                          opacity={0.85}
                          pointerEvents="none"
                        />
                      ))}

                    {/* Active Trace Draft Preview */}
                    {routingDraft && cursorMm && (
                      <polyline
                        points={[
                          ...routingDraft.points,
                          hoverPad
                            ? { xMm: hoverPad.xMm, yMm: hoverPad.yMm }
                            : { xMm: snapMm(cursorMm.x, gridMm), yMm: snapMm(cursorMm.y, gridMm) },
                        ]
                          .map((p) => `${p.xMm * PX_PER_MM},${p.yMm * PX_PER_MM}`)
                          .join(' ')}
                        fill="none"
                        stroke={activeLayer === 'F.Cu' ? '#F87171' : '#38BDF8'}
                        strokeWidth={Math.max(2, traceWidthMm * PX_PER_MM)}
                        strokeDasharray="5 3"
                        strokeLinecap="round"
                        pointerEvents="none"
                      />
                    )}

                    {/* Silkscreen Title on Board */}
                    {showLayers.silk && pcb.boardTitle && (
                      <text
                        x={20}
                        y={pcb.heightMm * PX_PER_MM - 14}
                        fill={palette.silkHex}
                        fontSize={16}
                        fontWeight={700}
                        fontFamily="monospace"
                        opacity={0.9}
                      >
                        {pcb.boardTitle}
                      </text>
                    )}

                    {/* DRC Focus Ring */}
                    {drcFocus && (
                      <circle
                        cx={drcFocus.xMm * PX_PER_MM}
                        cy={drcFocus.yMm * PX_PER_MM}
                        r={18}
                        fill="none"
                        stroke="#F43F5E"
                        strokeWidth={2.5}
                        strokeDasharray="4 2"
                      />
                    )}
                  </svg>
                </div>
              )}

              {/* Bottom-Right Zoom Controls */}
              <div className="absolute bottom-3 right-3 z-20 flex items-center gap-1 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(3.5, z + 0.2))}
                  className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center studio-ui-radius-sm text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  aria-label="Zoom in PCB"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.45, z - 0.2))}
                  className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center studio-ui-radius-sm text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  aria-label="Zoom out PCB"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPan({ x: 0, y: 0 });
                  }}
                  className="min-w-[38px] min-h-[38px] sm:min-w-[34px] sm:min-h-[34px] flex items-center justify-center studio-ui-radius-sm text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                  aria-label="Reset PCB zoom"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <div className="relative w-full h-full">
              <div ref={mount3DRef} className="w-full h-full" />
              {webglLost && (
                <div className="absolute inset-0 flex items-center justify-center studio-surface text-sm text-[var(--text-primary)]">
                  3D PCB context paused. Switch back to 2D Layout or reload view.
                </div>
              )}
              <div className="absolute top-2 sm:top-3 left-2 sm:left-3 z-20 flex items-center gap-1 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-1 shadow-xl">
                {(
                  [
                    ['iso', 'Iso 3D'],
                    ['top', 'Top Side'],
                    ['bottom', 'Bottom Cu'],
                  ] as const
                ).map(([preset, lbl]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => set3DPreset(preset)}
                    className="min-h-[34px] sm:min-h-[28px] px-2.5 py-1 studio-ui-radius-sm text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Board Config, DRC & Gerber Export Panel (overlay drawer on mobile/tablet, side rail on laptop+) */}
        {showInspector && (
          <aside className="absolute lg:static inset-x-0 bottom-0 lg:inset-auto max-h-[60dvh] lg:max-h-none w-full lg:w-68 xl:w-72 shrink-0 studio-surface border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] rounded-t-2xl lg:rounded-none p-3.5 overflow-y-auto space-y-4 text-xs z-30 shadow-2xl lg:shadow-none">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-sm">PCB Properties</h3>
                <p className="text-[11px] opacity-65 mt-0.5">
                  {pcb.footprints.length} Parts · {pcb.traces.length} Traces · {pcb.vias.length} Vias
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInspector(false)}
                className="lg:hidden px-2.5 py-1 rounded-lg studio-elevated text-xs font-medium"
              >
                Close
              </button>
            </div>

            {/* Board Size & Silkscreen Name */}
            <div className="space-y-2">
              <label className="block text-[11px] opacity-70">Board Silkscreen Title</label>
              <input
                type="text"
                value={pcb.boardTitle ?? ''}
                onChange={(e) => onChangePcb({ ...pcb, boardTitle: e.target.value })}
                className="w-full rounded-lg studio-inset border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-mono-tech"
                placeholder="ProtoLab Rev 1.0"
              />
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] opacity-70 mb-1">Width (mm)</label>
                  <input
                    type="number"
                    min={40}
                    max={250}
                    value={pcb.widthMm}
                    onChange={(e) =>
                      onChangePcb({ ...pcb, widthMm: Math.max(40, Math.min(250, Number(e.target.value) || 80)) })
                    }
                    className="w-full rounded-lg studio-inset border border-[var(--border-subtle)] px-2 py-1 text-xs font-mono-tech tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] opacity-70 mb-1">Height (mm)</label>
                  <input
                    type="number"
                    min={40}
                    max={200}
                    value={pcb.heightMm}
                    onChange={(e) =>
                      onChangePcb({ ...pcb, heightMm: Math.max(40, Math.min(200, Number(e.target.value) || 60)) })
                    }
                    className="w-full rounded-lg studio-inset border border-[var(--border-subtle)] px-2 py-1 text-xs font-mono-tech tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* Solder Mask Color */}
            <div className="space-y-1.5">
              <div className="text-[11px] opacity-70">Solder Mask Color</div>
              <div className="grid grid-cols-6 gap-1.5">
                {(Object.keys(PCB_MASK_PALETTE) as PcbSolderMaskColor[]).map((col) => (
                  <button
                    key={col}
                    type="button"
                    title={PCB_MASK_PALETTE[col].label}
                    onClick={() => onChangePcb({ ...pcb, solderMask: col })}
                    className={`h-7 rounded-lg border transition-transform ${
                      pcb.solderMask === col ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/40 scale-105' : 'border-[var(--border-subtle)]'
                    }`}
                    style={{ backgroundColor: PCB_MASK_PALETTE[col].maskHex }}
                  />
                ))}
              </div>
            </div>

            {/* Surface Finish */}
            <div className="space-y-1.5">
              <div className="text-[11px] opacity-70">Copper Pad Finish</div>
              <div className="grid grid-cols-2 gap-1.5">
                {(['enig', 'hasl'] as PcbSurfaceFinish[]).map((fin) => (
                  <button
                    key={fin}
                    type="button"
                    onClick={() => onChangePcb({ ...pcb, finish: fin })}
                    className={`py-1.5 px-2 rounded-lg border font-medium text-[11px] ${
                      pcb.finish === fin
                        ? 'studio-accent-btn border-transparent font-semibold'
                        : 'studio-elevated border-[var(--border-subtle)]'
                    }`}
                  >
                    {fin === 'enig' ? 'ENIG Gold' : 'HASL Silver'}
                  </button>
                ))}
              </div>
            </div>

            {/* Layer Visibility */}
            {subView === '2d' && (
              <div className="space-y-1.5 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-1.5 text-[11px] opacity-70">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Layer Visibility</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['topCu', 'F.Cu (Top)', 'text-rose-500'],
                      ['botCu', 'B.Cu (Bot)', 'text-sky-500'],
                      ['silk', 'Silkscreen', ''],
                      ['ratsnest', 'Ratsnest', 'text-amber-500'],
                    ] as const
                  ).map(([k, lbl, col]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setShowLayers((s) => ({ ...s, [k]: !s[k] }))}
                      className={`px-2 py-1 rounded-lg border text-left text-[11px] font-medium ${
                        showLayers[k]
                          ? `studio-elevated border-[var(--border-subtle)] ${col}`
                          : 'studio-inset border-[var(--border-subtle)] opacity-45 line-through'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Real-time Design Rule Check (DRC) */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                  Design Rule Check
                </span>
                <span
                  className={`font-mono-tech text-[11px] font-semibold ${
                    drcErrors > 0
                      ? 'text-red-500'
                      : drcIssues.length > 0
                      ? 'text-amber-500'
                      : 'text-emerald-500'
                  }`}
                >
                  {drcIssues.length === 0 ? 'PASS' : `${drcIssues.length} Issues`}
                </span>
              </div>

              {drcIssues.length === 0 ? (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-2 text-[11px] text-emerald-600 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>All nets routed cleanly. Ready for fabrication.</span>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {drcIssues.map((iss) => (
                    <button
                      key={iss.id}
                      type="button"
                      onClick={() => {
                        if (iss.xMm !== undefined && iss.yMm !== undefined) {
                          setDrcFocus({ xMm: iss.xMm, yMm: iss.yMm });
                        }
                      }}
                      className={`w-full text-left rounded-lg p-2 border text-[11px] ${
                        iss.severity === 'error'
                          ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-200'
                          : 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-200'
                      }`}
                    >
                      <div className="font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>{iss.title}</span>
                      </div>
                      <div className="opacity-85 mt-0.5">{iss.detail}</div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* IPC-2221 Trace Width & Copper Pour Zone */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Copper Rules & Pour</span>
                <span className="font-mono-tech text-[10px] text-emerald-600 dark:text-emerald-300">
                  {traceWidthMm.toFixed(2)}mm ({calcIpc2221CurrentAmps(traceWidthMm).mils}mil) ≈{' '}
                  {calcIpc2221CurrentAmps(traceWidthMm).amps}A
                </span>
              </div>
              <div className="text-[10px] opacity-65">
                IPC-2221 limit (1oz Cu, ΔT=10°C)
              </div>
              <button
                type="button"
                onClick={() => {
                  const hasPour = (pcb.copperPours?.length ?? 0) > 0;
                  onChangePcb({
                    ...pcb,
                    copperPours: hasPour
                      ? []
                      : [
                          {
                            id: 'gnd_pour_bot',
                            layer: 'B.Cu',
                            netName: 'GND',
                            clearanceMm: 2,
                            enabled: true,
                          },
                        ],
                  });
                }}
                className={`w-full py-1.5 px-2.5 rounded-lg border text-[11px] font-medium flex items-center justify-between ${
                  (pcb.copperPours?.length ?? 0) > 0
                    ? 'studio-accent-btn border-transparent font-semibold'
                    : 'studio-elevated border-[var(--border-subtle)]'
                }`}
              >
                <span>Bottom GND Copper Pour</span>
                <span className="font-mono-tech">{(pcb.copperPours?.length ?? 0) > 0 ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            {/* Gerber & Fabrication Export */}
            <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
              <div className="font-semibold flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                Fabrication Export
              </div>
              <div className="grid grid-cols-1 gap-1.5 mb-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const { bytes } = buildGerberZipBytes({ ...project, pcb });
                    downloadBinaryFile(
                      `${(pcb.boardTitle || project.name || 'board').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-gerbers.zip`,
                      bytes,
                      'application/zip'
                    );
                  }}
                  className="py-1.5 px-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/45 text-emerald-600 dark:text-emerald-200 font-semibold flex items-center justify-center gap-1.5 text-[11px]"
                >
                  <Download className="w-3.5 h-3.5" /> Gerber + Drill Production ZIP
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const pdfBytes = buildTonerTransferEtchPdf({ ...project, pcb }, true);
                    downloadBinaryFile(
                      `${(pcb.boardTitle || project.name || 'board').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-1to1-etch.pdf`,
                      pdfBytes,
                      'application/pdf'
                    );
                  }}
                  className="py-1.5 px-2.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/45 text-amber-600 dark:text-amber-200 font-medium flex items-center justify-center gap-1.5 text-[11px]"
                >
                  <Download className="w-3.5 h-3.5" /> 1:1 Toner-Transfer Etch PDF
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${(pcb.boardTitle || 'board').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`,
                      generatePcbSvg(pcb, project),
                      'image/svg+xml'
                    )
                  }
                  className="py-1.5 px-2 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] flex items-center justify-center gap-1 text-[11px]"
                >
                  <Download className="w-3 h-3" /> SVG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `${(pcb.boardTitle || 'board').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-drill.drl`,
                      generateExcellonDrill(pcb, project)
                    )
                  }
                  className="py-1.5 px-2 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] flex items-center justify-center gap-1 text-[11px]"
                >
                  <Download className="w-3 h-3" /> Drill .drl
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      'board-F_Cu.gbr',
                      generateGerberLayer(pcb, project, 'F.Cu')
                    )
                  }
                  className="py-1.5 px-2 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-rose-500 flex items-center justify-center gap-1 text-[11px]"
                >
                  <Download className="w-3 h-3" /> F.Cu .gbr
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      'board-B_Cu.gbr',
                      generateGerberLayer(pcb, project, 'B.Cu')
                    )
                  }
                  className="py-1.5 px-2 rounded-lg studio-elevated hover:opacity-90 border border-[var(--border-subtle)] text-sky-500 flex items-center justify-center gap-1 text-[11px]"
                >
                  <Download className="w-3 h-3" /> B.Cu .gbr
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
