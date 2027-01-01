import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircuitBoard,
  Cpu,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderInput,
  Layers,
  ListChecks,
  Loader2,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Usb,
  Wand2,
  XCircle,
} from 'lucide-react';
import { FirmwareFlasherPanel } from '../components/FirmwareFlasherPanel';
import {
  formatCapacitance,
  formatOhms,
  getCatalogForComponent,
} from '../data/components';
import {
  buildJlcpcbBomCsv,
  buildJlcpcbCplCsv,
  estimateBomTotalUsd,
  getComponentSourcing,
  isSafeExternalHttpsUrl,
  runDatasheetCrossCheck,
} from '../data/sourcingCatalog';
import { TutorialTrack } from '../data/tutorials';
import {
  blueprintToCircuitProject,
  circuitProjectToBlueprint,
  CURATED_BLUEPRINTS,
  generateBreadboardGuideFromProject,
} from '../engine/blueprintEngine';
import { buildXlsxBlob, downloadBlob } from '../engine/bomExport';
import { runElectricalRulesCheck } from '../engine/erc';
import { buildGerberZipBytes, exportKiCadPcbSexpr } from '../engine/fabExport';
import { validateArduinoSketch } from '../engine/mcuEngine';
import {
  autoRoutePcb,
  computePcbRatsnest,
  getComponentRefPrefix,
  getPcbFootprintSpec,
  PCB_MASK_PALETTE,
  runPcbDrc,
  syncPcbWithCircuit,
} from '../engine/pcb';
import { simulateExtendedCircuitStep } from '../engine/proteusPartsSim';
import { slugifyFilename } from '../engine/shareExport';
import {
  BuilderStageId,
  HardwareBlueprint,
  TargetMcuChoice,
} from '../types/blueprint';
import {
  CircuitProject,
  PcbDesign,
  PcbSolderMaskColor,
} from '../types/circuit';
import { StudioLang, StudioWorkspaceMode } from '../types/studio';
import pageBuilderBanner from '../assets/images/page_builder_banner_1798369868673.jpg';

export interface HardwareBuilderPageProps {
  lang: StudioLang;
  activeBlueprint: HardwareBlueprint | null;
  onChangeBlueprint: (bp: HardwareBlueprint) => void;
  activeStudioProject: CircuitProject;
  importedStudioProject: CircuitProject | null;
  onClearImportedStudioProject: () => void;
  pendingPrompt: string | null;
  onClearPendingPrompt: () => void;
  onOpenInStudio: (
    project: CircuitProject,
    mode: StudioWorkspaceMode,
    options?: { tutorial?: TutorialTrack | null }
  ) => void;
}

type CurrencyCode = 'USD' | 'EGP' | 'SAR';

const CURRENCY_RATES: Record<CurrencyCode, { rate: number; symbol: string }> = {
  USD: { rate: 1, symbol: '$' },
  EGP: { rate: 50, symbol: 'EGP ' },
  SAR: { rate: 3.75, symbol: 'SAR ' },
};

const MCU_CHOICES: Array<{ value: TargetMcuChoice; label: string; labelAr: string }> = [
  { value: 'auto', label: 'Auto-select MCU', labelAr: 'اختيار تلقائي' },
  { value: 'ESP32', label: 'ESP32 (Wi-Fi/BLE)', labelAr: 'ESP32 (واي فاي)' },
  { value: 'ARDUINO_UNO', label: 'Arduino Uno R3 (5V)', labelAr: 'Arduino Uno R3' },
  { value: 'ARDUINO_NANO', label: 'Arduino Nano V3', labelAr: 'Arduino Nano V3' },
  { value: 'ESP8266', label: 'ESP8266 / NodeMCU', labelAr: 'ESP8266 / NodeMCU' },
  { value: 'RPI_PICO', label: 'Raspberry Pi Pico', labelAr: 'Raspberry Pi Pico' },
];

const SOLDER_MASKS: PcbSolderMaskColor[] = ['green', 'black', 'blue', 'red', 'purple', 'white'];

function formatMoney(usd: number, currency: CurrencyCode): string {
  const cfg = CURRENCY_RATES[currency];
  const val = usd * cfg.rate;
  return currency === 'USD'
    ? `$${val.toFixed(2)}`
    : `${cfg.symbol}${val.toFixed(2)}`;
}

function cloneProject(p: CircuitProject): CircuitProject {
  return JSON.parse(JSON.stringify(p)) as CircuitProject;
}

const ColorSwatch: React.FC<{ hex: string; size?: number }> = ({ hex, size = 10 }) => (
  <svg width={size} height={size} viewBox="0 0 10 10" className="shrink-0" aria-hidden="true">
    <circle cx="5" cy="5" r="4.2" fill={hex} stroke="currentColor" strokeOpacity="0.25" strokeWidth="0.8" />
  </svg>
);

export const HardwareBuilderPage: React.FC<HardwareBuilderPageProps> = ({
  lang,
  activeBlueprint,
  onChangeBlueprint,
  activeStudioProject,
  importedStudioProject,
  onClearImportedStudioProject,
  pendingPrompt,
  onClearPendingPrompt,
  onOpenInStudio,
}) => {
  const isAr = lang === 'ar';

  const [prompt, setPrompt] = useState('');
  const [targetMcu, setTargetMcu] = useState<TargetMcuChoice>('auto');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [stage, setStage] = useState<BuilderStageId>('prototype');
  const [studioSourceProject, setStudioSourceProject] = useState<CircuitProject | null>(importedStudioProject);
  const [pcbOverride, setPcbOverride] = useState<PcbDesign | null>(null);

  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>({});
  const [expandedStepId, setExpandedStepId] = useState<string | null>(null);
  const [checkedTests, setCheckedTests] = useState<Record<string, boolean>>({});

  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [bomSearch, setBomSearch] = useState('');

  const blueprint = activeBlueprint ?? CURATED_BLUEPRINTS[0];

  // Reset per-blueprint UI overrides when blueprint ID changes
  useEffect(() => {
    setPcbOverride(null);
    setCheckedSteps({});
    setCheckedTests({});
    setExpandedStepId(null);
  }, [blueprint.id]);

  // Import studio project triggered from StudioWorkspace Tools menu
  useEffect(() => {
    if (!importedStudioProject) return;
    const cloned = cloneProject(importedStudioProject);
    setStudioSourceProject(cloned);
    const bp = circuitProjectToBlueprint(cloned, lang);
    onChangeBlueprint(bp);
    setStage('prototype');
    setGenError(null);
    onClearImportedStudioProject();
  }, [importedStudioProject, lang, onChangeBlueprint, onClearImportedStudioProject]);

  const handleGenerate = useCallback(
    async (overridePrompt?: string) => {
      const query = (overridePrompt ?? prompt).trim();
      if (query.length < 3 || generating) return;
      setGenerating(true);
      setGenError(null);
      try {
        const res = await fetch('/api/hardware-builder', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: query, targetMcu, lang }),
        });
        const data = (await res.json()) as { blueprint?: HardwareBlueprint; error?: string };
        if (!res.ok || !data.blueprint) {
          throw new Error(data.error || `Request failed (${res.status})`);
        }
        setStudioSourceProject(null);
        onChangeBlueprint(data.blueprint);
        setStage('prototype');
      } catch (err) {
        setGenError(
          err instanceof Error
            ? err.message
            : isAr
            ? 'تعذر الاتصال بخدمة توليد الهاردوير.'
            : 'Unable to reach the hardware builder endpoint.'
        );
      } finally {
        setGenerating(false);
      }
    },
    [prompt, targetMcu, lang, generating, isAr, onChangeBlueprint]
  );

  // Trigger generation if navigated from HomePage or AiCircuitBar with a pending prompt
  useEffect(() => {
    if (!pendingPrompt) return;
    const p = pendingPrompt.trim();
    onClearPendingPrompt();
    if (p) {
      setPrompt(p);
      void handleGenerate(p);
    }
  }, [pendingPrompt, onClearPendingPrompt, handleGenerate]);

  const handleLoadCurated = (bp: HardwareBlueprint) => {
    setStudioSourceProject(null);
    setGenError(null);
    onChangeBlueprint({ ...bp, createdAt: Date.now() });
    setStage('prototype');
  };

  const handleImportActiveStudio = () => {
    if (activeStudioProject.components.length === 0) {
      setGenError(
        isAr
          ? 'لوحة الاستوديو فارغة حالياً. أضف مكونات أو افتح أحد القوالب الجاهزة أولاً.'
          : 'The active Studio workbench is empty. Add components or open a template first.'
      );
      return;
    }
    const cloned = cloneProject(activeStudioProject);
    setStudioSourceProject(cloned);
    setGenError(null);
    onChangeBlueprint(circuitProjectToBlueprint(cloned, lang));
    setStage('prototype');
  };

  const builtProject = useMemo<CircuitProject>(() => {
    if (blueprint.source === 'studio') {
      const cloned = cloneProject(studioSourceProject ?? activeStudioProject);
      if (pcbOverride) cloned.pcb = pcbOverride;
      return cloned;
    }
    const proj = blueprintToCircuitProject(blueprint, true);
    if (pcbOverride) proj.pcb = pcbOverride;
    return proj;
  }, [blueprint, studioSourceProject, activeStudioProject, pcbOverride]);

  const activePcb = useMemo<PcbDesign>(() => {
    if (builtProject.pcb) return builtProject.pcb;
    const synced = syncPcbWithCircuit(undefined, builtProject);
    return autoRoutePcb(synced, builtProject);
  }, [builtProject]);


  const guideTrack = useMemo(
    () => generateBreadboardGuideFromProject(builtProject, lang, blueprint),
    [builtProject, lang, blueprint]
  );

  // Deterministic 1-tick simulation snapshot for Stage 3 verification
  const simSnapshot = useMemo(
    () =>
      simulateExtendedCircuitStep({
        components: builtProject.components,
        wires: builtProject.wires,
        netLabels: builtProject.netLabels,
        dualBoard: Boolean(builtProject.dualBoard),
        boardCount: builtProject.boardCount ?? 1,
        bridgePowerRails: builtProject.bridgePowerRails,
        protoConfig: builtProject.protoConfig,
        autoSolderMode: true,
        dtMs: 25,
        prevMemory: {},
        tickCount: 1,
        advanceClocks: false,
        simTimeMs: 0,
      }),
    [builtProject]
  );

  const datasheetIssues = useMemo(() => runDatasheetCrossCheck(builtProject), [builtProject]);

  const ercIssues = useMemo(
    () =>
      runElectricalRulesCheck({
        components: builtProject.components,
        wires: builtProject.wires,
        netLabels: builtProject.netLabels,
        snapshot: simSnapshot,
        protoConfig: builtProject.protoConfig,
      }),
    [builtProject, simSnapshot]
  );

  const firmwareValidation = useMemo(
    () => validateArduinoSketch(blueprint.firmwareCode, blueprint.primaryMcu),
    [blueprint.firmwareCode, blueprint.primaryMcu]
  );

  const bomSummary = useMemo(
    () => estimateBomTotalUsd(builtProject.components),
    [builtProject.components]
  );

  const bomRows = useMemo(() => {
    const counts: Record<string, number> = {};
    const map = new Map<
      string,
      {
        key: string;
        qty: number;
        refs: string[];
        partName: string;
        value: string;
        mpn: string;
        lcsc: string;
        manufacturer: string;
        unitPriceUsd: number;
        lineTotalUsd: number;
        rating: string;
        pkg: string;
        jlcpcbBasic: boolean;
        datasheetUrl: string;
        lcscUrl: string;
        digikeyUrl: string;
      }
    >();

    for (const comp of builtProject.components) {
      const cat = getCatalogForComponent(comp);
      if (cat.placement === 'probe') continue;
      const prefix = getComponentRefPrefix(comp.type);
      counts[prefix] = (counts[prefix] ?? 0) + 1;
      const ref = comp.props.label?.trim() || `${prefix}${counts[prefix]}`;
      const src = getComponentSourcing(comp);

      let value = cat.shortName;
      if (comp.type === 'RESISTOR') value = formatOhms(comp.props.resistance ?? 330);
      else if (comp.type.startsWith('CAP_')) value = formatCapacitance(comp.props.capacitanceF ?? 100e-9);
      else if (comp.type === 'LED') value = `${(comp.props.ledColor ?? 'green').toUpperCase()} LED`;
      else if (comp.type === 'POTENTIOMETER') value = formatOhms(comp.props.resistance ?? 10000);

      const k = `${cat.name}|${value}|${src.mpn}|${src.lcsc}`;
      const existing = map.get(k);
      if (existing) {
        existing.qty += 1;
        existing.refs.push(ref);
        existing.lineTotalUsd = Math.round(existing.unitPriceUsd * existing.qty * 100) / 100;
      } else {
        map.set(k, {
          key: k,
          qty: 1,
          refs: [ref],
          partName: cat.name,
          value,
          mpn: src.mpn,
          lcsc: src.lcsc,
          manufacturer: src.manufacturer,
          unitPriceUsd: src.unitPriceUsd,
          lineTotalUsd: src.unitPriceUsd,
          rating: src.voltageRating,
          pkg: src.packageName,
          jlcpcbBasic: src.jlcpcbBasic,
          datasheetUrl: src.datasheetUrl,
          lcscUrl: src.lcscUrl,
          digikeyUrl: src.digikeyUrl,
        });
      }
    }
    return Array.from(map.values());
  }, [builtProject.components]);

  const filteredBomRows = useMemo(() => {
    const q = bomSearch.trim().toLowerCase();
    if (!q) return bomRows;
    return bomRows.filter(
      (r) =>
        r.partName.toLowerCase().includes(q) ||
        r.mpn.toLowerCase().includes(q) ||
        r.lcsc.toLowerCase().includes(q) ||
        r.value.toLowerCase().includes(q) ||
        r.refs.some((ref) => ref.toLowerCase().includes(q))
    );
  }, [bomRows, bomSearch]);

  const pcbRatsnest = useMemo(
    () => computePcbRatsnest(activePcb, builtProject),
    [activePcb, builtProject]
  );

  const pcbDrcIssues = useMemo(
    () => runPcbDrc(activePcb, builtProject),
    [activePcb, builtProject]
  );

  // Declarative SVG block diagram layout for Stage 1
  const blockDiagram = useMemo(() => {
    const comps = builtProject.components.filter((c) => getCatalogForComponent(c).placement !== 'probe');
    const left: typeof comps = [];
    const center: typeof comps = [];
    const right: typeof comps = [];
    for (const c of comps) {
      const cat = getCatalogForComponent(c);
      if (cat.category === 'mcu' || cat.isDipIc) center.push(c);
      else if (cat.category === 'power' || cat.category === 'sensor' || cat.category === 'switch') left.push(c);
      else right.push(c);
    }
    if (center.length === 0 && comps.length > 0) {
      center.push(comps[0]);
      const idxL = left.indexOf(comps[0]);
      if (idxL >= 0) left.splice(idxL, 1);
      const idxR = right.indexOf(comps[0]);
      if (idxR >= 0) right.splice(idxR, 1);
    }

    const placeCol = (items: typeof comps, x: number, width: number) => {
      const visible = items.slice(0, 6);
      const gap = 46;
      const startY = Math.max(24, (270 - visible.length * gap) / 2);
      return visible.map((c, i) => {
        const cat = getCatalogForComponent(c);
        return {
          id: c.id,
          x,
          y: startY + i * gap,
          w: width,
          h: 36,
          title: c.props.label ? `${c.props.label} · ${cat.shortName}` : cat.shortName,
          sub: cat.category.toUpperCase(),
        };
      });
    };

    const leftNodes = placeCol(left, 18, 168);
    const centerNodes = placeCol(center, 250, 180);
    const rightNodes = placeCol(right, 494, 168);
    const allNodes = [...leftNodes, ...centerNodes, ...rightNodes];
    const hub = centerNodes[0];

    const links: Array<{ id: string; d: string; color: string }> = [];
    if (hub) {
      const hubLeftX = hub.x;
      const hubRightX = hub.x + hub.w;
      const hubCy = hub.y + hub.h / 2;

      leftNodes.forEach((n, i) => {
        const sx = n.x + n.w;
        const sy = n.y + n.h / 2;
        const mx = (sx + hubLeftX) / 2;
        const color = n.sub === 'POWER' ? '#EF4444' : '#3B82F6';
        links.push({ id: `l_${i}`, d: `M ${sx} ${sy} C ${mx} ${sy}, ${mx} ${hubCy}, ${hubLeftX} ${hubCy}`, color });
      });

      rightNodes.forEach((n, i) => {
        const tx = n.x;
        const ty = n.y + n.h / 2;
        const mx = (hubRightX + tx) / 2;
        const color = n.sub === 'DIODE_LED' || n.sub === 'ACTUATOR' ? '#10B981' : '#F59E0B';
        links.push({ id: `r_${i}`, d: `M ${hubRightX} ${hubCy} C ${mx} ${hubCy}, ${mx} ${ty}, ${tx} ${ty}`, color });
      });
    }

    return { allNodes, links, totalCount: comps.length };
  }, [builtProject.components]);

  const handleUpdateFirmwareCode = (nextCode: string) => {
    onChangeBlueprint({ ...blueprint, firmwareCode: nextCode });
    if (studioSourceProject) {
      const nextProj = cloneProject(studioSourceProject);
      const mcu = nextProj.components.find((c) => getCatalogForComponent(c).category === 'mcu');
      if (mcu) {
        mcu.props.mcuCode = nextCode;
        mcu.props.mcuMode = 'code';
      }
      setStudioSourceProject(nextProj);
    }
  };

  const handleChangeMask = (mask: PcbSolderMaskColor) => {
    const next: PcbDesign = { ...activePcb, solderMask: mask };
    setPcbOverride(next);
    onChangeBlueprint({ ...blueprint, pcb: { ...blueprint.pcb, solderMask: mask } });
  };

  const handleReroutePcb = () => {
    const synced = syncPcbWithCircuit(activePcb, builtProject);
    const routed = autoRoutePcb(synced, builtProject);
    setPcbOverride(routed);
  };

  const handleExportJlcpcbBom = () => {
    const csv = buildJlcpcbBomCsv(
      bomRows.map((r) => ({ value: r.value, refs: r.refs, pkg: r.pkg, lcsc: r.lcsc }))
    );
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${slugifyFilename(blueprint.name)}-jlcpcb-bom.csv`);
  };

  const handleExportJlcpcbCpl = () => {
    const csv = buildJlcpcbCplCsv(activePcb);
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${slugifyFilename(blueprint.name)}-jlcpcb-cpl.csv`);
  };

  const handleExportBomExcel = () => {
    const headers = ['Qty', 'Designators', 'Part Name', 'Value', 'MPN', 'LCSC #', 'Unit USD', 'Total USD', 'Rating', 'Package'];
    const dataRows = bomRows.map((r) => [
      r.qty,
      r.refs.join(', '),
      r.partName,
      r.value,
      r.mpn,
      r.lcsc,
      r.unitPriceUsd,
      r.lineTotalUsd,
      r.rating,
      r.pkg,
    ]);
    const blob = buildXlsxBlob('Sourced BOM', headers, dataRows);
    downloadBlob(blob, `${slugifyFilename(blueprint.name)}-bom.xlsx`);
  };

  const handleDownloadGerber = () => {
    const projWithPcb: CircuitProject = { ...builtProject, pcb: activePcb };
    const { bytes } = buildGerberZipBytes(projWithPcb);
    downloadBlob(new Blob([bytes.slice().buffer], { type: 'application/zip' }), `${slugifyFilename(blueprint.name)}-gerbers.zip`);
  };

  const handleDownloadKiCad = () => {
    const projWithPcb: CircuitProject = { ...builtProject, pcb: activePcb };
    const sexpr = exportKiCadPcbSexpr(projWithPcb);
    downloadBlob(new Blob([sexpr], { type: 'text/plain;charset=utf-8' }), `${slugifyFilename(blueprint.name)}.kicad_pcb`);
  };

  const handleLaunchGuidedBuild = (startBlank: boolean) => {
    if (startBlank) {
      const blank: CircuitProject = {
        version: 1,
        name: `${blueprint.name} (${isAr ? 'بناء موجه' : 'Guided'})`,
        dualBoard: Boolean(builtProject.dualBoard),
        boardCount: builtProject.boardCount ?? 1,
        boardStyle: 'breadboard',
        components: [],
        wires: [],
      };
      onOpenInStudio(blank, '3d', { tutorial: guideTrack });
    } else {
      onOpenInStudio({ ...builtProject, pcb: activePcb }, '3d', { tutorial: guideTrack });
    }
  };

  const stages: Array<{ id: BuilderStageId; num: number; label: string; labelAr: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'prototype', num: 1, label: 'Prototype', labelAr: 'النموذج', icon: Cpu },
    { id: 'breadboard', num: 2, label: 'Breadboard', labelAr: 'لوحة التجارب', icon: ListChecks },
    { id: 'simulate', num: 3, label: 'Simulate', labelAr: 'المحاكاة والفحص', icon: ShieldCheck },
    { id: 'bom', num: 4, label: 'BOM & Parts', labelAr: 'قائمة القطع', icon: FileSpreadsheet },
    { id: 'pcb', num: 5, label: 'PCB & Case', labelAr: 'اللوحة والغلاف', icon: CircuitBoard },
    { id: 'flash', num: 6, label: 'Flash & Check', labelAr: 'الرفع والتحقق', icon: Usb },
  ];

  const completedStepsCount = guideTrack.steps.filter((s) => checkedSteps[s.id]).length;
  const dsErrors = datasheetIssues.filter((i) => i.severity === 'error').length;
  const dsWarnings = datasheetIssues.filter((i) => i.severity === 'warning').length;
  const ercErrors = ercIssues.filter((i) => i.severity === 'error').length;
  const palette = PCB_MASK_PALETTE[activePcb.solderMask] ?? PCB_MASK_PALETTE.green;

  const sourceLabel =
    blueprint.source === 'ai'
      ? isAr ? 'مولّد بالذكاء الاصطناعي' : 'AI Generated'
      : blueprint.source === 'studio'
      ? isAr ? 'مستورد من الاستوديو' : 'Imported from Studio'
      : isAr ? 'قالب هندسي جاهز' : 'Curated Starter Blueprint';

  return (
    <div className="flex-1 overflow-y-auto studio-canvas">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-8 pb-20">
        {/* Open Header & Prompt Composer */}
        <section className="space-y-5">
          <div className="relative overflow-hidden studio-ui-radius-lg border border-[var(--border-subtle)] bg-[#0C0D11] p-5 sm:p-7 flex flex-wrap items-end justify-between gap-4 shadow-xl">
            <img
              src={pageBuilderBanner}
              alt={isAr ? 'مختبر تصميم الهاردوير والروبوتكس' : 'AI Hardware and Robotics Builder'}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none select-none"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#0C0D11]/95 via-[#0C0D11]/72 to-[#0C0D11]/35 rtl:bg-gradient-to-l pointer-events-none" />
            <div className="relative z-10 space-y-1 max-w-2xl">
              <p className="text-xs font-semibold text-[var(--accent-primary)] drop-shadow">
                {isAr ? 'مُنشئ الهاردوير الشامل · من الوصف إلى الرفع عبر USB' : 'AI Hardware Builder · Prompt to Flashed Device'}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white drop-shadow">
                {isAr ? 'حوّل فكرتك إلى مخطط كامل وPCB وكود جاهز' : 'Describe a hardware device and build it step by step'}
              </h1>
            </div>

            <button
              type="button"
              onClick={handleImportActiveStudio}
              className="relative z-10 h-9 px-3.5 studio-ui-radius-md bg-[#12181D]/90 border border-white/20 hover:border-[var(--accent-primary)] text-xs font-semibold text-[#F3FAFB] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors backdrop-blur-sm"
            >
              <FolderInput className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{isAr ? 'استيراد دارة الاستوديو النشطة' : 'Import Active Studio Circuit'}</span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleGenerate();
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={
                isAr
                  ? 'مثال: صمم نظام ري نباتات ذكي بـ ESP32 وحساس رطوبة تربة وريليه ومضخة وشاشة OLED...'
                  : 'e.g., Build a desktop weather station with ESP32, DHT22, BMP280, and an OLED display...'
              }
              className="flex-1 min-w-0 h-11 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
            />
            <select
              value={targetMcu}
              onChange={(e) => setTargetMcu(e.target.value as TargetMcuChoice)}
              className="h-11 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] shrink-0"
            >
              {MCU_CHOICES.map((c) => (
                <option key={c.value} value={c.value}>
                  {isAr ? c.labelAr : c.label}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={generating || prompt.trim().length < 3}
              className="h-11 px-5 studio-ui-radius-md studio-accent-btn text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 shrink-0 whitespace-nowrap hover:opacity-95 transition-opacity"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
              <span>{generating ? (isAr ? 'جاري التصميم...' : 'Generating...') : isAr ? 'توليد التصميم' : 'Generate'}</span>
            </button>
          </form>

          {genError && (
            <div className="studio-ui-radius-md border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-200">
              <div className="flex items-start gap-2 min-w-0">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                <span>{genError}</span>
              </div>
              <button
                type="button"
                onClick={() => handleLoadCurated(CURATED_BLUEPRINTS[0])}
                className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] text-[var(--text-primary)] font-semibold whitespace-nowrap"
              >
                {isAr ? 'فتح قالب محطة الطقس' : 'Load Weather Station'}
              </button>
            </div>
          )}

          {/* Curated Starter Blueprints */}
          <div className="space-y-2">
            <div className="text-xs text-[var(--text-muted)]">
              {isAr ? 'قوالب هندسية جاهزة (تعمل فوراً):' : 'Curated starter blueprints (instant load):'}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {CURATED_BLUEPRINTS.map((bp) => {
                const selected = blueprint.id === bp.id;
                return (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => handleLoadCurated(bp)}
                    className={`text-start studio-ui-radius-sm border p-3 transition-colors space-y-1 ${
                      selected
                        ? 'border-[var(--accent-primary)] studio-elevated'
                        : 'border-[var(--border-subtle)] studio-surface hover:border-[var(--accent-primary)]'
                    }`}
                  >
                    <div className="text-[11px] font-mono-tech text-[var(--text-muted)] truncate">
                      {bp.primaryMcu.replace('_', ' ')} · {bp.logicVoltageV}V · {bp.parts.length} {isAr ? 'قطع' : 'parts'}
                    </div>
                    <div className="text-xs font-semibold text-[var(--text-primary)] leading-snug truncate">
                      {isAr ? bp.nameAr : bp.name}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Loading State */}
        {generating ? (
          <section className="studio-ui-radius-md studio-surface border border-[var(--border-subtle)] p-6 space-y-4">
            <div className="h-5 w-64 studio-ui-radius-sm studio-inset" />
            <div className="h-4 w-full max-w-xl studio-ui-radius-sm studio-inset" />
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="h-16 studio-ui-radius-sm studio-inset" />
              ))}
            </div>
            <div className="h-56 studio-ui-radius-sm studio-inset" />
          </section>
        ) : (
          <>
            {/* Active Blueprint Header + 6-Stage Pipeline Bar */}
            <section className="studio-ui-radius-md studio-surface border border-[var(--border-subtle)] overflow-hidden">
              <div className="px-5 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)]">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs text-[var(--text-muted)] truncate">
                    {sourceLabel} · {blueprint.category} · {blueprint.difficulty} · ~{blueprint.estimatedBuildMinutes} {isAr ? 'دقيقة' : 'min'}
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-bold truncate">
                    {isAr ? blueprint.nameAr : blueprint.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {isAr ? blueprint.taglineAr : blueprint.tagline}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleLaunchGuidedBuild(true)}
                    className="h-9 px-3.5 studio-ui-radius-md studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <ListChecks className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>{isAr ? 'البناء الموجه' : 'Guided Build'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenInStudio({ ...builtProject, pcb: activePcb }, '3d')}
                    className="h-9 px-4 studio-ui-radius-md studio-accent-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap hover:opacity-95 transition-opacity"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>{isAr ? 'فتح في استوديو 3D' : 'Open in 3D Studio'}</span>
                    <ArrowRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              </div>

              {/* 6-Stage Segmented Pipeline Tabs */}
              <div className="px-3 sm:px-4 py-2 studio-elevated overflow-x-auto no-scrollbar">
                <div className="flex items-center gap-1.5 min-w-max">
                  {stages.map((st) => {
                    const Icon = st.icon;
                    const active = stage === st.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setStage(st.id)}
                        className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors border ${
                          active
                            ? 'studio-accent-btn border-transparent font-semibold'
                            : 'studio-surface border-[var(--border-subtle)] opacity-85 hover:opacity-100 hover:border-[var(--accent-primary)]'
                        }`}
                      >
                        <span className="font-mono-tech text-[10.5px] opacity-80 tabular-nums">{st.num}</span>
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{isAr ? st.labelAr : st.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* ===== STAGE 1: PROTOTYPE ===== */}
            {stage === 'prototype' && (
              <div className="space-y-4">
                {/* Real-data Metric Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {[
                    { label: isAr ? 'المكونات' : 'Parts', value: `${bomSummary.billableParts}` },
                    { label: isAr ? 'الأسلاك' : 'Wires', value: `${builtProject.wires.length}` },
                    { label: isAr ? 'الجهد المنطقي' : 'Logic V', value: `${blueprint.logicVoltageV}V` },
                    { label: isAr ? 'التيار التقديري' : 'Est. Current', value: `${Math.max(bomSummary.totalCurrentMa, blueprint.estimatedCurrentMa)} mA` },
                    { label: isAr ? 'تكلفة BOM' : 'Est. BOM', value: formatMoney(bomSummary.totalUsd, currency) },
                    { label: isAr ? 'أبعاد PCB' : 'PCB Size', value: `${Math.round(activePcb.widthMm)}×${Math.round(activePcb.heightMm)} mm` },
                  ].map((m) => (
                    <div key={m.label} className="rounded-xl studio-surface border border-[var(--border-subtle)] p-3.5">
                      <div className="text-[11px] opacity-65">{m.label}</div>
                      <div className="font-mono-tech text-base sm:text-lg font-bold tabular-nums mt-0.5">{m.value}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  {/* Architecture Summary & Highlights */}
                  <div className="lg:col-span-5 rounded-2xl studio-surface border border-[var(--border-subtle)] p-5 space-y-4">
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-semibold">{isAr ? 'معمارية الدارة' : 'Architecture Overview'}</h3>
                      <p className="text-xs sm:text-sm opacity-80 leading-relaxed">
                        {isAr ? blueprint.architectureSummaryAr : blueprint.architectureSummary}
                      </p>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                      <h4 className="text-xs font-semibold opacity-80">{isAr ? 'أبرز النقاط الهندسية' : 'Key Design Highlights'}</h4>
                      <ul className="space-y-1.5 text-xs opacity-85">
                        {(isAr ? blueprint.keyHighlightsAr : blueprint.keyHighlights).map((item, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  {/* Declarative SVG Block Diagram */}
                  <div className="lg:col-span-7 rounded-2xl studio-surface border border-[var(--border-subtle)] p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <h3 className="text-sm font-semibold">{isAr ? 'المخطط الكتلي للنظام' : 'System Block Diagram'}</h3>
                      <span className="font-mono-tech opacity-65 tabular-nums">
                        {blockDiagram.totalCount} {isAr ? 'وحدة' : 'blocks'}
                      </span>
                    </div>
                    <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-2 overflow-x-auto" dir="ltr">
                      <svg viewBox="0 0 680 300" className="w-full min-w-[480px] h-64 block">
                        {blockDiagram.links.map((lk) => (
                          <path
                            key={lk.id}
                            d={lk.d}
                            fill="none"
                            stroke={lk.color}
                            strokeWidth="2"
                            strokeOpacity="0.65"
                          />
                        ))}
                        {blockDiagram.allNodes.map((n) => (
                          <g key={n.id} transform={`translate(${n.x}, ${n.y})`}>
                            <rect
                              width={n.w}
                              height={n.h}
                              rx="8"
                              fill="var(--bg-surface)"
                              stroke="var(--border-subtle)"
                              strokeWidth="1.2"
                            />
                            <text
                              x="10"
                              y="15"
                              fill="var(--text-primary)"
                              fontSize="10.5"
                              fontWeight="600"
                              className="font-sans"
                            >
                              {n.title.slice(0, 22)}
                            </text>
                            <text
                              x="10"
                              y="28"
                              fill="var(--text-secondary)"
                              fontSize="8.5"
                              className="font-mono-tech"
                            >
                              {n.sub}
                            </text>
                          </g>
                        ))}
                      </svg>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ===== STAGE 2: BREADBOARD GUIDE ===== */}
            {stage === 'breadboard' && (
              <div className="rounded-2xl studio-surface border border-[var(--border-subtle)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm sm:text-base font-semibold">
                      {isAr ? 'دليل التركيب التفاعلي خطوة بخطوة' : 'Step-by-Step Breadboard Assembly Guide'}
                    </h3>
                    <p className="text-xs opacity-70 font-mono-tech tabular-nums mt-0.5">
                      {completedStepsCount} / {guideTrack.steps.length} {isAr ? 'خطوات مكتملة' : 'steps completed'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleLaunchGuidedBuild(true)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl studio-accent-btn text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isAr ? 'بناء موجه 3D (لوحة فارغة)' : 'Launch 3D Guided Build (Blank Board)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLaunchGuidedBuild(false)}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold whitespace-nowrap"
                    >
                      {isAr ? 'فتح الدليل على الدارة الجاهزة' : 'Overlay Guide on Loaded Board'}
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-subtle)]">
                  {guideTrack.steps.map((step, idx) => {
                    const done = Boolean(checkedSteps[step.id]);
                    const expanded = expandedStepId === step.id || (expandedStepId === null && idx === 0);
                    return (
                      <div key={step.id} className="px-4 sm:px-5 py-3">
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() => setCheckedSteps((prev) => ({ ...prev, [step.id]: !prev[step.id] }))}
                            aria-label={isAr ? 'تحديد الخطوة كمكتملة' : 'Toggle step complete'}
                            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              done
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'studio-inset border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                            }`}
                          >
                            {done && <Check className="w-3.5 h-3.5" />}
                          </button>

                          <div className="flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={() => setExpandedStepId(expanded ? '__none__' : step.id)}
                              className="w-full text-start flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="font-mono-tech text-[11px] opacity-65 tabular-nums">
                                  {idx + 1}. {step.phase}
                                </span>
                                <div className={`text-xs sm:text-sm font-semibold ${done ? 'line-through opacity-60' : ''}`}>
                                  {step.title}
                                </div>
                              </div>
                              {expanded ? (
                                <ChevronDown className="w-4 h-4 opacity-60 shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 opacity-60 shrink-0" />
                              )}
                            </button>

                            {expanded && (
                              <div className="mt-2 space-y-2.5 text-xs">
                                <p className="opacity-85 leading-relaxed">{step.instruction}</p>
                                {step.whyItMatters && (
                                  <p className="opacity-65 leading-relaxed">{step.whyItMatters}</p>
                                )}

                                {step.wires && step.wires.length > 0 && (
                                  <div className="rounded-xl studio-inset border border-[var(--border-subtle)] overflow-x-auto">
                                    <table className="w-full text-start border-collapse text-[11px] font-mono-tech">
                                      <thead>
                                        <tr className="border-b border-[var(--border-subtle)] opacity-70">
                                          <th className="py-1.5 px-3">{isAr ? 'اللون' : 'Wire'}</th>
                                          <th className="py-1.5 px-3">{isAr ? 'من' : 'From'}</th>
                                          <th className="py-1.5 px-3">{isAr ? 'إلى' : 'To'}</th>
                                          <th className="py-1.5 px-3">{isAr ? 'الوصف' : 'Signal'}</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-[var(--border-subtle)]">
                                        {step.wires.map((w, wi) => (
                                          <tr key={wi}>
                                            <td className="py-1.5 px-3">
                                              <ColorSwatch hex={w.color} />
                                            </td>
                                            <td className="py-1.5 px-3" dir="ltr">{w.fromHole.replace(/^0:/, '')}</td>
                                            <td className="py-1.5 px-3" dir="ltr">{w.toHole.replace(/^0:/, '')}</td>
                                            <td className="py-1.5 px-3 font-sans opacity-80">{w.label ?? ''}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ===== STAGE 3: SIMULATE & CHECK ===== */}
            {stage === 'simulate' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl studio-surface border border-[var(--border-subtle)] px-5 py-3.5">
                  <div className="text-xs font-mono-tech tabular-nums opacity-85">
                    {isAr ? 'فحص المواصفات:' : 'Datasheet:'} {dsErrors} {isAr ? 'أخطاء' : 'errors'} · {dsWarnings} {isAr ? 'تحذيرات' : 'warnings'}
                    {' · '}
                    ERC: {ercErrors} {isAr ? 'أخطاء' : 'errors'} · {simSnapshot.shortCircuit ? (isAr ? 'قصر كهربائي!' : 'SHORT DETECTED') : isAr ? 'لا يوجد قصر' : 'No Short'}
                    {' · '}
                    {isAr ? 'الكود:' : 'Firmware:'} {firmwareValidation.ok ? 'OK' : isAr ? 'يحتاج مراجعة' : 'Check'}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenInStudio({ ...builtProject, pcb: activePcb }, 'arena')}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Box className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      <span>{isAr ? 'اختبار في ساحة 3D' : 'Test in 3D Arena'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInStudio({ ...builtProject, pcb: activePcb }, '3d')}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl studio-accent-btn text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{isAr ? 'فتح المحاكي 3D الحي' : 'Open Live 3D Simulator'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Datasheet Cross-Check */}
                  <div className="rounded-2xl studio-surface border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3">
                    <h3 className="text-sm font-semibold">{isAr ? 'فحص توافق أوراق البيانات (Datasheet)' : 'Datasheet Cross-Check'}</h3>
                    <div className="space-y-2">
                      {datasheetIssues.map((iss) => (
                        <div key={iss.id} className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex items-start gap-2.5 text-xs">
                          {iss.severity === 'error' ? (
                            <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                          ) : iss.severity === 'warning' ? (
                            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          )}
                          <div className="space-y-0.5">
                            <div className="font-semibold">{isAr ? iss.titleAr : iss.titleEn}</div>
                            <p className="opacity-75 leading-relaxed">{isAr ? iss.detailAr : iss.detailEn}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Electrical Rules Check (ERC) */}
                  <div className="rounded-2xl studio-surface border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3">
                    <h3 className="text-sm font-semibold">{isAr ? 'فحص القواعد الكهربائية (ERC)' : 'Electrical Rules Check (ERC)'}</h3>
                    {ercIssues.length === 0 ? (
                      <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex items-center gap-2.5 text-xs text-emerald-600 dark:text-emerald-300">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{isAr ? 'لم يتم اكتشاف أخطاء كهربائية أو قصر في الدائرة.' : 'No electrical rule errors or short circuits detected.'}</span>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {ercIssues.map((e) => (
                          <div key={e.id} className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex items-start gap-2.5 text-xs">
                            {e.severity === 'error' ? (
                              <XCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                            )}
                            <div className="space-y-0.5">
                              <div className="font-semibold">{e.title}</div>
                              <p className="opacity-75 leading-relaxed">{e.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Hardware Test Plan Checklist */}
                <div className="rounded-2xl studio-surface border border-[var(--border-subtle)] p-4 sm:p-5 space-y-3">
                  <h3 className="text-sm font-semibold">{isAr ? 'خطة اختبار الهاردوير' : 'Verification Test Plan'}</h3>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {blueprint.testPlan.map((tp) => {
                      const ok = Boolean(checkedTests[tp.id]);
                      return (
                        <label key={tp.id} className="py-2.5 flex items-start gap-3 cursor-pointer text-xs">
                          <input
                            type="checkbox"
                            checked={ok}
                            onChange={(e) => setCheckedTests((prev) => ({ ...prev, [tp.id]: e.target.checked }))}
                            className="mt-0.5 accent-emerald-500"
                          />
                          <div className="space-y-0.5">
                            <div className={`font-semibold ${ok ? 'line-through opacity-60' : ''}`}>
                              {isAr && tp.titleAr ? tp.titleAr : tp.title}
                            </div>
                            <div className="opacity-70">{isAr && tp.expectedAr ? tp.expectedAr : tp.expected}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ===== STAGE 4: BOM & SOURCING ===== */}
            {stage === 'bom' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 opacity-60 absolute top-1/2 -translate-y-1/2 left-3 pointer-events-none" />
                      <input
                        type="text"
                        value={bomSearch}
                        onChange={(e) => setBomSearch(e.target.value)}
                        placeholder={isAr ? 'بحث بالاسم أو LCSC أو MPN...' : 'Filter part, MPN, LCSC...'}
                        className="min-h-[36px] pl-8 pr-3 rounded-lg studio-surface border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>
                    <div className="flex items-center rounded-lg studio-surface border border-[var(--border-subtle)] p-0.5 text-xs">
                      {(['USD', 'EGP', 'SAR'] as const).map((cur) => (
                        <button
                          key={cur}
                          type="button"
                          onClick={() => setCurrency(cur)}
                          className={`px-2.5 py-1 rounded-md font-mono-tech text-[11px] font-medium ${
                            currency === cur ? 'studio-accent-btn font-semibold' : 'opacity-70 hover:opacity-100'
                          }`}
                        >
                          {cur}
                        </button>
                      ))}
                    </div>
                    <span className="text-xs font-mono-tech tabular-nums font-semibold">
                      {isAr ? 'الإجمالي التقديري:' : 'Est. Total:'} {formatMoney(bomSummary.totalUsd, currency)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportJlcpcbBom}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-amber-500" />
                      <span>JLCPCB BOM CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportJlcpcbCpl}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-cyan-500" />
                      <span>JLCPCB CPL CSV</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleExportBomExcel}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />
                      <span>.xlsx</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl studio-surface border border-[var(--border-subtle)] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-start border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] studio-elevated opacity-80 font-medium whitespace-nowrap">
                          <th className="py-2.5 px-3">{isAr ? 'الكمية' : 'Qty'}</th>
                          <th className="py-2.5 px-3">{isAr ? 'الرمز' : 'Ref'}</th>
                          <th className="py-2.5 px-3">{isAr ? 'المكون' : 'Part'}</th>
                          <th className="py-2.5 px-3">{isAr ? 'القيمة' : 'Value'}</th>
                          <th className="py-2.5 px-3">MPN</th>
                          <th className="py-2.5 px-3">LCSC #</th>
                          <th className="py-2.5 px-3">{isAr ? 'سعر الوحدة' : 'Unit'}</th>
                          <th className="py-2.5 px-3">{isAr ? 'الإجمالي' : 'Total'}</th>
                          <th className="py-2.5 px-3">{isAr ? 'المواصفة / العبوة' : 'Rating / Pkg'}</th>
                          <th className="py-2.5 px-3">{isAr ? 'المصادر' : 'Links'}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)] font-mono-tech tabular-nums">
                        {filteredBomRows.length === 0 ? (
                          <tr>
                            <td colSpan={10} className="py-10 text-center font-sans opacity-60">
                              {isAr ? 'لا توجد قطع مطابقة.' : 'No matching components.'}
                            </td>
                          </tr>
                        ) : (
                          filteredBomRows.map((r) => (
                            <tr key={r.key} className="hover:bg-slate-500/10">
                              <td className="py-2.5 px-3 font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">{r.qty}×</td>
                              <td className="py-2.5 px-3 font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap" dir="ltr">{r.refs.join(', ')}</td>
                              <td className="py-2.5 px-3 font-sans font-medium whitespace-nowrap">{r.partName}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{r.value}</td>
                              <td className="py-2.5 px-3 opacity-85 whitespace-nowrap" dir="ltr">{r.mpn}</td>
                              <td className="py-2.5 px-3 whitespace-nowrap" dir="ltr">
                                <span className="text-[var(--accent-primary)]">{r.lcsc}</span>
                                {r.jlcpcbBasic && <span className="opacity-60 font-sans"> · Basic</span>}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">{formatMoney(r.unitPriceUsd, currency)}</td>
                              <td className="py-2.5 px-3 font-semibold whitespace-nowrap">{formatMoney(r.lineTotalUsd, currency)}</td>
                              <td className="py-2.5 px-3 font-sans opacity-75 whitespace-nowrap">
                                {r.rating} · {r.pkg}
                              </td>
                              <td className="py-2.5 px-3 font-sans whitespace-nowrap">
                                <div className="flex items-center gap-2 text-[11px]">
                                  {isSafeExternalHttpsUrl(r.datasheetUrl) && (
                                    <a href={r.datasheetUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--accent-primary)] hover:underline inline-flex items-center gap-0.5">
                                      PDF <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                  {isSafeExternalHttpsUrl(r.lcscUrl) && (
                                    <a href={r.lcscUrl} target="_blank" rel="noopener noreferrer" className="opacity-80 hover:underline inline-flex items-center gap-0.5">
                                      LCSC <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                  {isSafeExternalHttpsUrl(r.digikeyUrl) && (
                                    <a href={r.digikeyUrl} target="_blank" rel="noopener noreferrer" className="opacity-80 hover:underline inline-flex items-center gap-0.5">
                                      DigiKey <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ===== STAGE 5: PCB & ENCLOSURE ===== */}
            {stage === 'pcb' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* 2-Layer PCB Preview */}
                <div className="lg:col-span-8 rounded-2xl studio-surface border border-[var(--border-subtle)] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold">{isAr ? 'معاينة لوحة PCB ثنائية الطبقة' : 'Auto-Routed 2-Layer PCB Preview'}</h3>
                      <p className="text-[11px] font-mono-tech tabular-nums opacity-70 mt-0.5">
                        {Math.round(activePcb.widthMm)} × {Math.round(activePcb.heightMm)} mm · {activePcb.footprints.length} {isAr ? 'بصمة' : 'footprints'} · {activePcb.traces.length} {isAr ? 'مسار' : 'traces'} · {activePcb.vias.length} vias · {pcbRatsnest.length} {isAr ? 'غير موجه' : 'unrouted'} · {pcbDrcIssues.length} DRC
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        {SOLDER_MASKS.map((mk) => (
                          <button
                            key={mk}
                            type="button"
                            onClick={() => handleChangeMask(mk)}
                            title={PCB_MASK_PALETTE[mk].label}
                            aria-label={`Solder mask ${mk}`}
                            className={`w-6 h-6 rounded-md flex items-center justify-center border ${
                              activePcb.solderMask === mk ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]' : 'border-[var(--border-subtle)]'
                            }`}
                          >
                            <ColorSwatch hex={PCB_MASK_PALETTE[mk].maskHex} size={14} />
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={handleReroutePcb}
                        className="min-h-[34px] px-3 py-1 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-medium flex items-center gap-1.5"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{isAr ? 'إعادة التوجيه' : 'Re-route'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Declarative React SVG PCB preview */}
                  <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-3 flex items-center justify-center" dir="ltr">
                    <svg
                      viewBox={`-6 -6 ${activePcb.widthMm + 12} ${activePcb.heightMm + 12}`}
                      className="w-full max-h-80 block"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={activePcb.widthMm}
                        height={activePcb.heightMm}
                        rx={2.5}
                        fill={palette.maskHex}
                        stroke={palette.silkHex}
                        strokeOpacity="0.45"
                        strokeWidth="0.6"
                      />

                      {/* Bottom copper traces */}
                      {activePcb.traces
                        .filter((t) => t.layer === 'B.Cu' && t.points.length >= 2)
                        .map((t) => (
                          <polyline
                            key={t.id}
                            points={t.points.map((p) => `${p.xMm.toFixed(2)},${p.yMm.toFixed(2)}`).join(' ')}
                            fill="none"
                            stroke="#38BDF8"
                            strokeOpacity="0.65"
                            strokeWidth={Math.max(0.45, t.widthMm)}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}

                      {/* Top copper traces */}
                      {activePcb.traces
                        .filter((t) => t.layer === 'F.Cu' && t.points.length >= 2)
                        .map((t) => (
                          <polyline
                            key={t.id}
                            points={t.points.map((p) => `${p.xMm.toFixed(2)},${p.yMm.toFixed(2)}`).join(' ')}
                            fill="none"
                            stroke="#F59E0B"
                            strokeOpacity="0.88"
                            strokeWidth={Math.max(0.5, t.widthMm)}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        ))}

                      {/* Vias */}
                      {activePcb.vias.map((v) => (
                        <g key={v.id}>
                          <circle cx={v.xMm} cy={v.yMm} r={v.outerDiamMm / 2} fill="#EAB308" />
                          <circle cx={v.xMm} cy={v.yMm} r={v.drillMm / 2} fill="#0F172A" />
                        </g>
                      ))}

                      {/* Mount holes */}
                      {activePcb.mountHoles.map((mh) => (
                        <g key={mh.id}>
                          <circle cx={mh.xMm} cy={mh.yMm} r={mh.drillMm / 2 + 0.9} fill="#EAB308" fillOpacity="0.8" />
                          <circle cx={mh.xMm} cy={mh.yMm} r={mh.drillMm / 2} fill="#0F172A" />
                        </g>
                      ))}

                      {/* Footprints */}
                      {activePcb.footprints.map((fp) => {
                        const comp = builtProject.components.find((c) => c.id === fp.componentId);
                        const spec = comp ? getPcbFootprintSpec(comp) : { widthMm: 8, heightMm: 5, pads: [] };
                        return (
                          <g
                            key={fp.componentId}
                            transform={`translate(${fp.xMm}, ${fp.yMm}) rotate(${fp.rotationDeg})`}
                          >
                            <rect
                              x={-spec.widthMm / 2}
                              y={-spec.heightMm / 2}
                              width={spec.widthMm}
                              height={spec.heightMm}
                              rx={0.6}
                              fill="none"
                              stroke={palette.silkHex}
                              strokeOpacity="0.75"
                              strokeWidth="0.3"
                            />
                            {spec.pads.slice(0, 44).map((pad) => (
                              <g key={pad.pinIdx}>
                                {pad.shape === 'rect' ? (
                                  <rect
                                    x={pad.dxMm - pad.padW / 2}
                                    y={pad.dyMm - pad.padH / 2}
                                    width={pad.padW}
                                    height={pad.padH}
                                    fill="#EAB308"
                                  />
                                ) : (
                                  <circle cx={pad.dxMm} cy={pad.dyMm} r={Math.max(pad.padW, pad.padH) / 2} fill="#EAB308" />
                                )}
                                {pad.drillMm > 0 && (
                                  <circle cx={pad.dxMm} cy={pad.dyMm} r={pad.drillMm / 2} fill="#0F172A" />
                                )}
                              </g>
                            ))}
                            <text
                              x={0}
                              y={-spec.heightMm / 2 - 1}
                              textAnchor="middle"
                              fill={palette.silkHex}
                              fontSize="2.4"
                              className="font-mono-tech"
                            >
                              {fp.refDes}
                            </text>
                          </g>
                        );
                      })}

                      {/* Unrouted ratsnest */}
                      {pcbRatsnest.slice(0, 60).map((rn, i) => (
                        <line
                          key={i}
                          x1={rn.x1Mm}
                          y1={rn.y1Mm}
                          x2={rn.x2Mm}
                          y2={rn.y2Mm}
                          stroke="#FDE047"
                          strokeOpacity="0.55"
                          strokeWidth="0.25"
                          strokeDasharray="1.4 1.4"
                        />
                      ))}

                      <text
                        x={3}
                        y={activePcb.heightMm - 2.2}
                        fill={palette.silkHex}
                        fillOpacity="0.7"
                        fontSize="2.6"
                        className="font-mono-tech"
                      >
                        {(activePcb.boardTitle || blueprint.name).slice(0, 28)}
                      </text>
                    </svg>
                  </div>

                  <p className="text-xs opacity-75">{isAr && blueprint.pcb.notesAr ? blueprint.pcb.notesAr : blueprint.pcb.notes}</p>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadGerber}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isAr ? 'تنزيل ملفات Gerber ZIP' : 'Download Gerber ZIP'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadKiCad}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5 opacity-80" />
                      <span>KiCad .kicad_pcb</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenInStudio({ ...builtProject, pcb: activePcb }, 'pcb')}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5"
                    >
                      <CircuitBoard className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      <span>{isAr ? 'فتح في محرر PCB ARES' : 'Open in PCB ARES'}</span>
                    </button>
                  </div>
                </div>

                {/* 3D Enclosure Spec */}
                <div className="lg:col-span-4 rounded-2xl studio-surface border border-[var(--border-subtle)] p-4 sm:p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-[var(--accent-primary)]" />
                      <h3 className="text-sm font-semibold">{isAr ? 'مواصفات الغلاف الخارجي' : 'Recommended Enclosure'}</h3>
                    </div>
                    <div className="text-sm font-semibold">
                      {isAr ? blueprint.enclosure.nameAr : blueprint.enclosure.name}
                    </div>
                    <dl className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-2.5">
                        <dt className="text-[10.5px] opacity-65">{isAr ? 'الأبعاد الداخلية' : 'Cavity (mm)'}</dt>
                        <dd className="font-mono-tech font-semibold tabular-nums mt-0.5">
                          {blueprint.enclosure.cavityLengthMm}×{blueprint.enclosure.cavityWidthMm}×{blueprint.enclosure.cavityHeightMm}
                        </dd>
                      </div>
                      <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-2.5">
                        <dt className="text-[10.5px] opacity-65">{isAr ? 'سمك الجدار' : 'Wall'}</dt>
                        <dd className="font-mono-tech font-semibold tabular-nums mt-0.5">
                          {blueprint.enclosure.wallThicknessMm} mm
                        </dd>
                      </div>
                      <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-2.5">
                        <dt className="text-[10.5px] opacity-65">{isAr ? 'الغطاء / التهوية' : 'Lid / Vents'}</dt>
                        <dd className="font-medium capitalize mt-0.5">
                          {blueprint.enclosure.lidType} · {blueprint.enclosure.ventPattern}
                        </dd>
                      </div>
                      <div className="rounded-xl studio-inset border border-[var(--border-subtle)] p-2.5">
                        <dt className="text-[10.5px] opacity-65">{isAr ? 'الخامة' : 'Filament'}</dt>
                        <dd className="font-medium flex items-center gap-1.5 mt-0.5">
                          <ColorSwatch hex={blueprint.enclosure.filamentColor} />
                          <span>{blueprint.enclosure.filamentMaterial}</span>
                        </dd>
                      </div>
                    </dl>

                    {blueprint.enclosure.cutouts.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[11px] font-medium opacity-70">{isAr ? 'الفتحات الميكانيكية' : 'Cutouts'}</div>
                        <ul className="space-y-1 text-xs opacity-85">
                          {blueprint.enclosure.cutouts.map((c) => (
                            <li key={c.id} className="font-mono-tech text-[11px]">
                              {c.label} · {c.face}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <p className="text-xs opacity-75 leading-relaxed">
                      {isAr && blueprint.enclosure.notesAr ? blueprint.enclosure.notesAr : blueprint.enclosure.notes}
                    </p>
                  </div>

                </div>
              </div>
            )}

            {/* ===== STAGE 6: FLASH & CHECK ===== */}
            {stage === 'flash' && (
              <FirmwareFlasherPanel
                projectName={blueprint.name}
                code={blueprint.firmwareCode}
                onChangeCode={handleUpdateFirmwareCode}
                language={blueprint.firmwareLanguage}
                onChangeLanguage={(nextLang) => onChangeBlueprint({ ...blueprint, firmwareLanguage: nextLang })}
                target={blueprint.flashTarget}
                onChangeTarget={(nextTarget) => onChangeBlueprint({ ...blueprint, flashTarget: nextTarget })}
                mcuType={blueprint.primaryMcu}
                project={{ ...builtProject, pcb: activePcb }}
                firmwareNotes={isAr ? blueprint.firmwareNotesAr : blueprint.firmwareNotes}
                lang={lang}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
