import React, { useState } from 'react';
import { BookmarkPlus, CircuitBoard, Code2, Cpu, PanelRightOpen, RotateCw, Trash2, X } from 'lucide-react';
import {
  formatCapacitance,
  formatInductance,
  formatOhms,
  getCatalogForComponent,
  getEffectiveLedVisual,
  PROTOBOARD_VARIANTS,
  RESISTOR_PRESETS,
  wavelengthToHex,
  WIRE_COLORS,
} from '../data/components';
import { tr } from '../data/i18n';
import {
  getEffectiveRotation,
  getSupportedRotationAngles,
  normalizeDeg,
  PROTO_SIZE_PRESETS,
  supportsFreeAngle,
} from '../engine/breadboard';
import { evaluateBatteryIndicator } from '../engine/batteryIndicator';
import { formatPeriodDisplay } from '../engine/frequencyCounter';
import {
  BreadboardComponent,
  LedColor,
  NetLabel,
  PotStyle,
  ProtoBoardConfig,
  ProtoBoardSize,
  ProtoPadPlating,
  ProtoSubstrateColor,
  ResistorBandMode,
  SimulationSnapshot,
  Wire,
} from '../types/circuit';
import { StudioLang } from '../types/studio';
import { PAD_PLATING_CSS, SUBSTRATE_HEX } from './three/sceneMaterials';

interface ComponentInspectorProps {
  selectedComp: BreadboardComponent | null;
  selectedWire: Wire | null;
  components?: BreadboardComponent[];
  netLabels?: NetLabel[];
  snapshot: SimulationSnapshot;
  protoConfig?: ProtoBoardConfig;
  lang?: StudioLang;
  embedded?: boolean;
  onChangeProtoConfig?: (cfg: ProtoBoardConfig) => void;
  onOpenSaveModule?: () => void;
  onUpdateCompProps: (id: string, patch: Partial<BreadboardComponent['props']>) => void;
  onRotateComponent: (id: string) => void;
  onUpdateWire: (
    id: string,
    patch: Partial<
      Pick<Wire, 'color' | 'label' | 'waypoints' | 'layer' | 'wireStyle' | 'routingStyle' | 'wireGaugeMm'>
    >
  ) => void;
  onAddWireBend?: (id: string) => void;
  onSetNetLabel?: (holeId: string, name: string) => void;
  onRemoveNetLabel?: (holeId: string) => void;
  onOpenMcuEditor: (compId: string) => void;
  onDeleteSelected: () => void;
  onDeselect: () => void;
  onOpenAdvanced?: () => void;
}

const LED_COLOR_OPTIONS: LedColor[] = ['red', 'green', 'yellow', 'blue'];
const CERAMIC_CAP_PRESETS = [10e-12, 100e-12, 1e-9, 10e-9, 100e-9];
const ELEC_CAP_PRESETS = [1e-6, 10e-6, 47e-6, 100e-6, 470e-6, 1000e-6];
const INDUCTOR_PRESETS = [10e-6, 100e-6, 1e-3, 10e-3, 100e-3];
const ZENER_PRESETS = [3.3, 4.7, 5.1, 5.6, 6.8];
const SUBSTRATE_COLORS: ProtoSubstrateColor[] = [
  'phenolic-brown',
  'fr4-green',
  'blue',
  'black',
  'white',
];
const PAD_PLATINGS: ProtoPadPlating[] = ['copper', 'tin', 'gold'];

const E12_OHMS = [47, 56, 68, 82, 100, 120, 150, 180, 220, 270, 330, 390, 470, 560, 680, 820, 1000, 1200, 1500, 2200];

function nearestE12(val: number): number {
  return E12_OHMS.reduce((best, cur) => (Math.abs(cur - val) < Math.abs(best - val) ? cur : best), E12_OHMS[0]);
}

export const ComponentInspector: React.FC<ComponentInspectorProps> = ({
  selectedComp,
  selectedWire,
  components = [],
  netLabels = [],
  snapshot,
  protoConfig,
  lang = 'en',
  embedded = false,
  onChangeProtoConfig,
  onOpenSaveModule,
  onUpdateCompProps,
  onRotateComponent,
  onUpdateWire,
  onAddWireBend,
  onSetNetLabel,
  onRemoveNetLabel,
  onOpenMcuEditor,
  onDeleteSelected,
  onDeselect,
  onOpenAdvanced,
}) => {
  const [showPins, setShowPins] = useState(false);
  const [resUnit, setResUnit] = useState<'ohm' | 'kohm' | 'mohm'>('ohm');
  const [capUnit, setCapUnit] = useState<'pF' | 'nF' | 'uF'>('uF');
  const [indUnit, setIndUnit] = useState<'uH' | 'mH'>('mH');
  const [ledCalcSupplyV, setLedCalcSupplyV] = useState<number>(5);
  const [ledCalcMa, setLedCalcMa] = useState<number>(15);

  const containerCls = embedded
    ? 'w-full p-3 space-y-3 text-xs'
    : 'pointer-events-auto w-[min(92vw,288px)] sm:w-[300px] max-h-[38dvh] sm:max-h-[48dvh] overflow-y-auto rounded-xl studio-surface border border-[var(--border-subtle)] px-3 py-2.5 shadow-2xl space-y-2 text-xs';

  // Live Board & PCB Configurator when nothing is selected in embedded sidebar
  if (!selectedComp && !selectedWire) {
    if (!embedded || !protoConfig || !onChangeProtoConfig) return null;
    const hasRails = protoConfig.variant === 'breadboard' || protoConfig.variant === 'perma_proto';

    return (
      <div className={containerCls}>
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-1.5">
            <CircuitBoard className="w-4 h-4 text-emerald-400" />
            <span className="font-semibold">{tr(lang, 'boardSettings')}</span>
          </div>
          {onOpenSaveModule && (
            <button
              type="button"
              onClick={onOpenSaveModule}
              className="flex items-center gap-1 px-2 py-1 rounded-lg studio-elevated text-[10.5px] font-medium hover:text-amber-300"
            >
              <BookmarkPlus className="w-3 h-3" /> Module
            </button>
          )}
        </div>

        <label className="block space-y-1">
          <span className="opacity-75 text-[11px]">{tr(lang, 'boardVariant')}</span>
          <select
            value={protoConfig.variant}
            onChange={(e) => {
              const chosen = PROTOBOARD_VARIANTS.find((v) => v.variant === e.target.value);
              if (chosen) {
                onChangeProtoConfig({
                  ...chosen.defaultConfig,
                  size: protoConfig.size ?? chosen.defaultConfig.size,
                  rows: protoConfig.rows || chosen.defaultConfig.rows,
                  cols:
                    chosen.variant === 'breadboard' || chosen.variant === 'perma_proto'
                      ? 10
                      : protoConfig.cols > 10
                      ? protoConfig.cols
                      : chosen.defaultConfig.cols,
                });
              }
            }}
            className="w-full rounded-lg studio-elevated px-2.5 py-1.5 text-xs"
          >
            {PROTOBOARD_VARIANTS.map((v) => (
              <option key={v.variant} value={v.variant}>{v.name}</option>
            ))}
          </select>
        </label>

        <div className="space-y-1">
          <span className="opacity-75 text-[11px]">{tr(lang, 'boardSize')}</span>
          <div className="grid grid-cols-2 gap-1">
            {(Object.keys(PROTO_SIZE_PRESETS) as Exclude<ProtoBoardSize, 'custom'>[]).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => {
                  const d = PROTO_SIZE_PRESETS[sz];
                  onChangeProtoConfig({
                    ...protoConfig,
                    size: sz,
                    rows: d.rows,
                    cols: hasRails ? 10 : d.cols,
                  });
                }}
                className={`py-1 px-2 rounded-lg font-mono-tech text-[10.5px] ${
                  protoConfig.size === sz ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                }`}
              >
                {PROTO_SIZE_PRESETS[sz].label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="opacity-75 text-[11px]">{tr(lang, 'rows')} (8–60)</span>
            <input
              type="number"
              min={8}
              max={60}
              value={protoConfig.rows}
              onChange={(e) =>
                onChangeProtoConfig({
                  ...protoConfig,
                  size: 'custom',
                  rows: Math.max(8, Math.min(60, Number(e.target.value) || 30)),
                })
              }
              className="w-full mt-0.5 rounded-lg studio-elevated px-2 py-1 font-mono-tech"
            />
          </label>
          <label className="block">
            <span className="opacity-75 text-[11px]">{tr(lang, 'cols')} ({hasRails ? 'Fixed 10' : '6–44'})</span>
            <input
              type="number"
              min={6}
              max={44}
              disabled={hasRails}
              value={hasRails ? 10 : protoConfig.cols}
              onChange={(e) =>
                onChangeProtoConfig({
                  ...protoConfig,
                  size: 'custom',
                  cols: Math.max(6, Math.min(44, Number(e.target.value) || 24)),
                })
              }
              className="w-full mt-0.5 rounded-lg studio-elevated px-2 py-1 font-mono-tech disabled:opacity-50"
            />
          </label>
        </div>

        <div className="space-y-1">
          <span className="opacity-75 text-[11px]">{tr(lang, 'substrateColor')}</span>
          <div className="flex gap-2">
            {SUBSTRATE_COLORS.map((sc) => (
              <button
                key={sc}
                type="button"
                title={sc}
                onClick={() => onChangeProtoConfig({ ...protoConfig, substrateColor: sc })}
                className={`w-6 h-6 rounded-full border-2 ${
                  protoConfig.substrateColor === sc ? 'border-white scale-110' : 'border-slate-600'
                }`}
                style={{ backgroundColor: SUBSTRATE_HEX[sc] }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1">
          <span className="opacity-75 text-[11px]">{tr(lang, 'padPlating')}</span>
          <div className="grid grid-cols-3 gap-1">
            {PAD_PLATINGS.map((pp) => (
              <button
                key={pp}
                type="button"
                onClick={() => onChangeProtoConfig({ ...protoConfig, padPlating: pp })}
                className={`flex items-center justify-center gap-1 py-1 rounded-lg text-[10.5px] font-medium ${
                  protoConfig.padPlating === pp ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PAD_PLATING_CSS[pp] }} />
                {tr(lang, pp)}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="opacity-75 text-[11px]">{tr(lang, 'silkscreenLabel')}</span>
          <input
            type="text"
            maxLength={24}
            value={protoConfig.silkscreenLabel ?? ''}
            onChange={(e) => onChangeProtoConfig({ ...protoConfig, silkscreenLabel: e.target.value })}
            placeholder="e.g. REV-A PSU"
            className="w-full rounded-lg studio-elevated px-2.5 py-1.5 font-mono-tech text-xs"
          />
        </label>
      </div>
    );
  }

  /* ================= WIRE INSPECTOR ================= */
  if (selectedWire) {
    return (
      <div className={containerCls}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium font-mono-tech truncate">
            {selectedWire.busId ? 'Bus ' : 'Wire '}
            {selectedWire.fromHole} ↔ {selectedWire.toHole}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {onAddWireBend && (
              <button
                type="button"
                onClick={() => onAddWireBend(selectedWire.id)}
                className="min-h-[30px] px-2 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-[11px] font-medium text-cyan-300"
              >
                + Bend
              </button>
            )}
            {(selectedWire.waypoints?.length ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => onUpdateWire(selectedWire.id, { waypoints: [] })}
                className="min-h-[30px] px-2 py-1 rounded-lg studio-elevated text-[11px]"
              >
                Straighten
              </button>
            )}
            <button
              type="button"
              onClick={onDeleteSelected}
              aria-label="Delete wire"
              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onDeselect}
              aria-label="Close inspector"
              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg opacity-70 hover:opacity-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[11px]">
          <div className="space-y-1">
            <span className="opacity-70">{tr(lang, 'wireLayer')}</span>
            <div className="grid grid-cols-2 gap-1">
              {(['top', 'bottom'] as const).map((ly) => (
                <button
                  key={ly}
                  type="button"
                  onClick={() => onUpdateWire(selectedWire.id, { layer: ly })}
                  className={`py-1 rounded font-medium capitalize ${
                    (selectedWire.layer ?? 'top') === ly ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                  }`}
                >
                  {ly === 'top' ? tr(lang, 'topSide') : tr(lang, 'bottomSide')}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <span className="opacity-70">{tr(lang, 'wireStyle')}</span>
            <div className="grid grid-cols-2 gap-1">
              {([
                ['insulated', 'Insul'],
                ['bare-copper', 'Bare Cu'],
              ] as const).map(([ws, lbl]) => (
                <button
                  key={ws}
                  type="button"
                  onClick={() => onUpdateWire(selectedWire.id, { wireStyle: ws })}
                  className={`py-1 rounded font-medium ${
                    (selectedWire.wireStyle ?? 'insulated') === ws ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 items-center text-[11px]">
          <div className="space-y-1">
            <span className="opacity-70">{tr(lang, 'wireRouting')}</span>
            <div className="grid grid-cols-2 gap-1">
              {([
                ['curved', 'Curve'],
                ['orthogonal', '90° Ortho'],
              ] as const).map(([rt, lbl]) => (
                <button
                  key={rt}
                  type="button"
                  onClick={() => onUpdateWire(selectedWire.id, { routingStyle: rt })}
                  className={`py-1 rounded font-medium ${
                    (selectedWire.routingStyle ?? 'curved') === rt ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <div className="flex justify-between mb-1">
              <span className="opacity-70">{tr(lang, 'wireGauge')}</span>
              <span className="font-mono-tech">{(selectedWire.wireGaugeMm ?? 0.65).toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1.2}
              step={0.05}
              value={selectedWire.wireGaugeMm ?? 0.65}
              onChange={(e) => onUpdateWire(selectedWire.id, { wireGaugeMm: Number(e.target.value) })}
              className="w-full accent-amber-500 h-1.5"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            maxLength={10}
            value={selectedWire.label ?? ''}
            onChange={(e) => onUpdateWire(selectedWire.id, { label: e.target.value })}
            placeholder="Tag (e.g. CLK)"
            className="w-28 rounded-lg studio-elevated px-2 py-1.5 text-xs font-mono-tech"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {WIRE_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.name}
                aria-label={c.name}
                onClick={() => onUpdateWire(selectedWire.id, { color: c.hex })}
                className={`w-5 h-5 rounded-full border ${
                  selectedWire.color === c.hex ? 'border-white scale-110' : 'border-slate-600'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!selectedComp) return null;
  const cat = getCatalogForComponent(selectedComp);
  const isRotatable = cat.placement !== 'probe';
  const currentRot = getEffectiveRotation(selectedComp.props);
  const supportedAngles = getSupportedRotationAngles(selectedComp.type, selectedComp.props);
  const isFreeAngle = supportsFreeAngle(selectedComp.type);

  const setExactAngle = (deg: number) => {
    const clean = normalizeDeg(deg);
    onUpdateCompProps(selectedComp.id, {
      rotationDeg: clean,
      orientation: clean === 90 || clean === 270 ? 'horizontal' : 'vertical',
    });
  };

  const resState = snapshot.resistors[selectedComp.id];
  const capState = snapshot.capacitors[selectedComp.id];
  const actState = snapshot.actuators[selectedComp.id];

  const resVal = selectedComp.props.resistance ?? 330;
  const resDiv = resUnit === 'mohm' ? 1_000_000 : resUnit === 'kohm' ? 1000 : 1;
  const capVal =
    selectedComp.props.capacitanceF ??
    (selectedComp.type === 'CAP_ELECTROLYTIC' ? 100e-6 : 100e-9);
  const capDiv = capUnit === 'uF' ? 1e-6 : capUnit === 'nF' ? 1e-9 : 1e-12;
  const indVal = selectedComp.props.inductanceH ?? 1e-3;
  const indDiv = indUnit === 'mH' ? 1e-3 : 1e-6;
  const ledVisual = selectedComp.type === 'LED' ? getEffectiveLedVisual(selectedComp.props) : null;

  return (
    <div className={containerCls}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">{cat.name}</div>
          <div className="font-mono-tech text-[10px] opacity-65 truncate">
            {selectedComp.anchorHole} · {cat.pinCount} pins · {currentRot}°
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {isRotatable && (
            <button
              type="button"
              onClick={() => onRotateComponent(selectedComp.id)}
              title="Next angle (Shortcut: R)"
              className="min-h-[30px] px-2 flex items-center gap-1 rounded-lg studio-elevated text-[11px] font-mono-tech text-amber-300"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span>{currentRot}°</span>
            </button>
          )}
          {cat.pinCount >= 1 && (
            <button
              type="button"
              onClick={() => setShowPins((s) => !s)}
              className={`min-h-[30px] px-2 flex items-center gap-1 rounded-lg text-[11px] font-medium ${
                showPins ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'studio-elevated'
              }`}
            >
              <Cpu className="w-3.5 h-3.5" /> Pins
            </button>
          )}
          {onOpenSaveModule && (
            <button
              type="button"
              onClick={onOpenSaveModule}
              title={tr(lang, 'saveBlockModule')}
              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg studio-elevated hover:text-amber-300"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
            </button>
          )}
          {!embedded && onOpenAdvanced && (
            <button
              type="button"
              onClick={onOpenAdvanced}
              title={tr(lang, 'inspectorMore')}
              aria-label={tr(lang, 'inspectorMore')}
              className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg studio-elevated hover:text-cyan-300"
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={onDeleteSelected}
            aria-label="Delete component"
            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onDeselect}
            aria-label="Close inspector"
            className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Multi-Angle Rotation Controls */}
      {isRotatable && supportedAngles.length > 1 && (
        <div className="rounded-lg studio-inset px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium opacity-80">Angle</span>
            <span className="font-mono-tech text-amber-300">{currentRot}°</span>
          </div>
          {isFreeAngle && (
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setExactAngle(currentRot - 15)} className="px-1.5 py-0.5 rounded studio-elevated text-[10px] font-mono-tech">-15°</button>
              <input type="range" min={0} max={359} step={5} value={currentRot} onChange={(e) => setExactAngle(Number(e.target.value))} className="flex-1 accent-amber-500 h-1.5" />
              <button type="button" onClick={() => setExactAngle(currentRot + 15)} className="px-1.5 py-0.5 rounded studio-elevated text-[10px] font-mono-tech">+15°</button>
            </div>
          )}
          <div className="flex flex-wrap gap-1">
            {supportedAngles.map((ang) => (
              <button
                key={ang}
                type="button"
                onClick={() => setExactAngle(ang)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono-tech ${
                  currentRot === ang ? 'studio-accent-btn font-bold' : 'studio-elevated opacity-85'
                }`}
              >
                {ang}°
              </button>
            ))}
          </div>
        </div>
      )}

      {/* === FIXED RESISTOR (UNIT-AWARE + POWER RATING) === */}
      {selectedComp.type === 'RESISTOR' && (
        <div className="space-y-2">
          {resState && (
            <div className="flex items-center justify-between rounded-lg studio-inset px-2.5 py-1.5 font-mono-tech text-[11px]">
              <span className="text-amber-300">{formatOhms(resState.effectiveOhms)}</span>
              <span>{resState.currentMa.toFixed(1)} mA</span>
              <span className={resState.overPower ? 'text-red-400 font-semibold' : 'text-emerald-300'}>
                {resState.powerMw.toFixed(1)} mW{resState.overPower ? ' (!)' : ''}
              </span>
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={0.01}
              step="any"
              value={Number((resVal / resDiv).toFixed(3))}
              onChange={(e) => {
                const raw = Number(e.target.value) || 0.1;
                const v = Math.max(1, Math.min(10_000_000, raw * resDiv));
                onUpdateCompProps(selectedComp.id, { resistance: v });
              }}
              className="w-24 rounded-lg studio-elevated px-2 py-1 font-mono-tech text-xs"
            />
            <select
              value={resUnit}
              onChange={(e) => setResUnit(e.target.value as 'ohm' | 'kohm' | 'mohm')}
              className="rounded-lg studio-elevated px-1.5 py-1 font-mono-tech text-xs"
            >
              <option value="ohm">Ω</option>
              <option value="kohm">kΩ</option>
              <option value="mohm">MΩ</option>
            </select>
            <div className="flex rounded-lg studio-inset p-0.5 ml-auto">
              {(['4-band', '5-band'] as ResistorBandMode[]).map((bm) => (
                <button
                  key={bm}
                  type="button"
                  onClick={() => onUpdateCompProps(selectedComp.id, { bandMode: bm })}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono-tech ${
                    (selectedComp.props.bandMode ?? '4-band') === bm ? 'studio-accent-btn font-semibold' : 'opacity-75'
                  }`}
                >
                  {bm}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 text-[10.5px]">
            <span className="opacity-75">{tr(lang, 'powerRating')}:</span>
            <div className="flex gap-1">
              {[0.25, 0.5, 1, 2].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onUpdateCompProps(selectedComp.id, { powerRatingW: w })}
                  className={`px-1.5 py-0.5 rounded font-mono-tech ${
                    (selectedComp.props.powerRatingW ?? 0.25) === w ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                  }`}
                >
                  {w}W
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-5 gap-1">
            {RESISTOR_PRESETS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => onUpdateCompProps(selectedComp.id, { resistance: val })}
                className={`py-1 rounded font-mono-tech text-[10px] ${
                  resVal === val ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                }`}
              >
                {formatOhms(val)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* === POTENTIOMETER === */}
      {selectedComp.type === 'POTENTIOMETER' && (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-1">
            {([
              ['rotary-linear', 'Lin'],
              ['rotary-log', 'Log'],
              ['slide', 'Slide'],
              ['trimpot', 'Trim'],
            ] as Array<[PotStyle, string]>).map(([st, lbl]) => (
              <button
                key={st}
                type="button"
                onClick={() => onUpdateCompProps(selectedComp.id, { potStyle: st })}
                className={`py-1 rounded text-[11px] font-medium ${
                  (selectedComp.props.potStyle ?? 'rotary-linear') === st ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <label className="block text-[11px]">
            <div className="flex justify-between font-mono-tech mb-1">
              <span>Wiper Position</span>
              <span className="text-amber-400">{selectedComp.props.wiperPos ?? 50}%</span>
            </div>
            <input type="range" min={0} max={100} value={selectedComp.props.wiperPos ?? 50} onChange={(e) => onUpdateCompProps(selectedComp.id, { wiperPos: Number(e.target.value) })} className="w-full accent-amber-500" />
          </label>
        </div>
      )}

      {/* === LDR & THERMISTOR === */}
      {selectedComp.type === 'LDR' && (
        <label className="block text-[11px]">
          <div className="flex justify-between font-mono-tech mb-1">
            <span>Light Level</span>
            <span className="text-amber-400">{selectedComp.props.lux ?? 300} Lux</span>
          </div>
          <input type="range" min={1} max={10000} step={25} value={selectedComp.props.lux ?? 300} onChange={(e) => onUpdateCompProps(selectedComp.id, { lux: Number(e.target.value) })} className="w-full accent-amber-500" />
        </label>
      )}
      {selectedComp.type === 'THERMISTOR' && (
        <label className="block text-[11px]">
          <div className="flex justify-between font-mono-tech mb-1">
            <span>Temperature</span>
            <span className="text-sky-400">{selectedComp.props.tempC ?? 25}°C</span>
          </div>
          <input type="range" min={-10} max={100} value={selectedComp.props.tempC ?? 25} onChange={(e) => onUpdateCompProps(selectedComp.id, { tempC: Number(e.target.value) })} className="w-full accent-sky-500" />
        </label>
      )}

      {/* === CAPACITORS & INDUCTOR (WITH UNIT INPUTS) === */}
      {(selectedComp.type === 'CAP_CERAMIC' || selectedComp.type === 'CAP_ELECTROLYTIC') && (
        <div className="space-y-1.5">
          {capState && (
            <div className="flex justify-between rounded-lg studio-inset px-2.5 py-1 font-mono-tech text-[11px]">
              <span className="text-cyan-300">Vc: {capState.voltage.toFixed(2)} V</span>
              {capState.reversePolarity && <span className="text-red-400 font-semibold">Reverse Polarity!</span>}
            </div>
          )}
          <div className="flex gap-1.5">
            <input
              type="number"
              min={0.1}
              step="any"
              value={Number((capVal / capDiv).toFixed(2))}
              onChange={(e) =>
                onUpdateCompProps(selectedComp.id, {
                  capacitanceF: Math.max(1e-12, Math.min(0.1, (Number(e.target.value) || 1) * capDiv)),
                })
              }
              className="flex-1 rounded-lg studio-elevated px-2 py-1 font-mono-tech text-xs"
            />
            <select
              value={capUnit}
              onChange={(e) => setCapUnit(e.target.value as 'pF' | 'nF' | 'uF')}
              className="rounded-lg studio-elevated px-2 py-1 font-mono-tech text-xs"
            >
              <option value="pF">pF</option>
              <option value="nF">nF</option>
              <option value="uF">µF</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(selectedComp.type === 'CAP_CERAMIC' ? CERAMIC_CAP_PRESETS : ELEC_CAP_PRESETS).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onUpdateCompProps(selectedComp.id, { capacitanceF: f })}
                className={`py-1 rounded font-mono-tech text-[10px] ${
                  capVal === f ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                }`}
              >
                {formatCapacitance(f)}
              </button>
            ))}
          </div>
        </div>
      )}

      {selectedComp.type === 'CAP_VARIABLE' && (
        <label className="block text-[11px]">
          <div className="flex justify-between font-mono-tech mb-1">
            <span>Trimmer Capacitance</span>
            <span className="text-emerald-400">{formatCapacitance(selectedComp.props.capacitanceF ?? 100e-12)}</span>
          </div>
          <input type="range" min={5} max={500} step={5} value={Math.round((selectedComp.props.capacitanceF ?? 100e-12) * 1e12)} onChange={(e) => onUpdateCompProps(selectedComp.id, { capacitanceF: Number(e.target.value) * 1e-12 })} className="w-full accent-emerald-500" />
        </label>
      )}

      {selectedComp.type === 'INDUCTOR' && (
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              type="number"
              min={0.1}
              step="any"
              value={Number((indVal / indDiv).toFixed(2))}
              onChange={(e) =>
                onUpdateCompProps(selectedComp.id, {
                  inductanceH: Math.max(1e-7, Math.min(10, (Number(e.target.value) || 1) * indDiv)),
                })
              }
              className="flex-1 rounded-lg studio-elevated px-2 py-1 font-mono-tech text-xs"
            />
            <select
              value={indUnit}
              onChange={(e) => setIndUnit(e.target.value as 'uH' | 'mH')}
              className="rounded-lg studio-elevated px-2 py-1 font-mono-tech text-xs"
            >
              <option value="uH">µH</option>
              <option value="mH">mH</option>
            </select>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {INDUCTOR_PRESETS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => onUpdateCompProps(selectedComp.id, { inductanceH: h })}
                className={`py-1 rounded font-mono-tech text-[10px] ${indVal === h ? 'studio-accent-btn font-semibold' : 'studio-elevated'}`}
              >
                {formatInductance(h)}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* === DIODES & LEDS (WAVELENGTH / HEX / VF) === */}
      {selectedComp.type === 'DIODE_RECTIFIER' && (
        <div className="grid grid-cols-2 gap-1.5">
          {(['1N4148', '1N4007'] as const).map((m) => (
            <button key={m} type="button" onClick={() => onUpdateCompProps(selectedComp.id, { diodeModel: m })} className={`py-1.5 rounded-lg font-mono-tech text-xs ${(selectedComp.props.diodeModel ?? '1N4148') === m ? 'studio-accent-btn font-semibold' : 'studio-elevated'}`}>
              {m}
            </button>
          ))}
        </div>
      )}
      {selectedComp.type === 'DIODE_ZENER' && (
        <div className="grid grid-cols-5 gap-1">
          {ZENER_PRESETS.map((vz) => (
            <button key={vz} type="button" onClick={() => onUpdateCompProps(selectedComp.id, { zenerVoltage: vz })} className={`py-1 rounded font-mono-tech text-[10px] ${(selectedComp.props.zenerVoltage ?? 5.1) === vz ? 'studio-accent-btn font-semibold' : 'studio-elevated'}`}>
              {vz}V
            </button>
          ))}
        </div>
      )}

      {selectedComp.type === 'LED' && ledVisual && (
        <div className="space-y-2">
          <div className="grid grid-cols-4 gap-1.5">
            {LED_COLOR_OPTIONS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() =>
                  onUpdateCompProps(selectedComp.id, {
                    ledColor: col,
                    ledCustomHex: undefined,
                    wavelengthNm: undefined,
                  })
                }
                className={`py-1 rounded-md text-[11px] capitalize ${
                  !selectedComp.props.ledCustomHex && !selectedComp.props.wavelengthNm && (selectedComp.props.ledColor ?? 'red') === col
                    ? 'studio-accent-btn font-semibold'
                    : 'studio-elevated'
                }`}
              >
                {col}
              </button>
            ))}
          </div>
          <label className="block text-[11px]">
            <div className="flex justify-between font-mono-tech mb-0.5">
              <span>{tr(lang, 'wavelengthNm')}</span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: ledVisual.body }} />
                {selectedComp.props.wavelengthNm ?? 635} nm
              </span>
            </div>
            <input
              type="range"
              min={450}
              max={660}
              step={5}
              value={selectedComp.props.wavelengthNm ?? 635}
              onChange={(e) => {
                const nm = Number(e.target.value);
                onUpdateCompProps(selectedComp.id, {
                  wavelengthNm: nm,
                  ledCustomHex: wavelengthToHex(nm),
                });
              }}
              className="w-full accent-rose-500 h-1.5"
            />
          </label>
          <label className="block text-[11px]">
            <div className="flex justify-between font-mono-tech mb-0.5">
              <span>{tr(lang, 'forwardVoltage')}</span>
              <span className="text-amber-400">{ledVisual.vf.toFixed(1)} V</span>
            </div>
            <input
              type="range"
              min={1.6}
              max={3.6}
              step={0.1}
              value={ledVisual.vf}
              onChange={(e) => onUpdateCompProps(selectedComp.id, { forwardVoltageV: Number(e.target.value) })}
              className="w-full accent-amber-500 h-1.5"
            />
          </label>
          {(() => {
            const rawOhms = Math.max(0, (ledCalcSupplyV - ledVisual.vf) / Math.max(0.001, ledCalcMa / 1000));
            const recOhms = nearestE12(rawOhms);
            const actualMa = Math.max(0, ((ledCalcSupplyV - ledVisual.vf) / recOhms) * 1000);
            const powerMw = actualMa * actualMa * recOhms * 0.001;
            const ledNets = new Set(
              selectedComp.pinHoles.map((h) => snapshot.holes[h]?.netId).filter(Boolean)
            );
            const linkedResistor = components.find(
              (c) =>
                c.type === 'RESISTOR' &&
                c.pinHoles.some((h) => {
                  const nid = snapshot.holes[h]?.netId;
                  return nid && ledNets.has(nid);
                })
            );
            return (
              <div className="mt-2 rounded-lg studio-inset border border-[var(--border-subtle)] p-2 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {lang === 'ar' ? 'حاسبة المقاومة السريعة' : 'Quick Resistor Calc'}
                  </span>
                  <span className="font-mono-tech text-[var(--accent-primary)] font-semibold">
                    {formatOhms(recOhms)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  {[3.3, 5, 9, 12].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setLedCalcSupplyV(v)}
                      className={`flex-1 py-0.5 rounded font-mono-tech text-[10px] transition-colors ${
                        ledCalcSupplyV === v
                          ? 'bg-[var(--accent-primary)] text-slate-950 font-semibold'
                          : 'studio-elevated text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {v}V
                    </button>
                  ))}
                </div>
                <label className="block">
                  <div className="flex justify-between font-mono-tech text-[10px] text-[var(--text-muted)] mb-0.5">
                    <span>{lang === 'ar' ? 'التيار المستهدف' : 'Target current'}</span>
                    <span>{ledCalcMa} mA</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={25}
                    step={1}
                    value={ledCalcMa}
                    onChange={(e) => setLedCalcMa(Number(e.target.value))}
                    className="w-full accent-[var(--accent-primary)] h-1"
                  />
                </label>
                <div className="flex items-center justify-between font-mono-tech text-[10px] text-[var(--text-muted)]">
                  <span>≈ {actualMa.toFixed(1)} mA</span>
                  <span>{powerMw.toFixed(0)} mW</span>
                </div>
                {linkedResistor && (
                  <button
                    type="button"
                    onClick={() => onUpdateCompProps(linkedResistor.id, { resistance: recOhms })}
                    className="w-full py-1 rounded-md bg-[var(--accent-primary)]/15 border border-[var(--accent-primary)]/45 text-[var(--accent-primary)] font-semibold text-[10.5px] hover:bg-[var(--accent-primary)]/25 transition-colors"
                  >
                    {lang === 'ar'
                      ? `تطبيق ${formatOhms(recOhms)} على المقاومة المتصلة`
                      : `Apply ${formatOhms(recOhms)} to linked resistor`}
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {(selectedComp.type === 'LED_RGB' || selectedComp.type === 'SEVEN_SEG') && (
        <div className="grid grid-cols-2 gap-1.5">
          {(['cathode', 'anode'] as const).map((cm) => (
            <button key={cm} type="button" onClick={() => onUpdateCompProps(selectedComp.id, { commonType: cm })} className={`py-1.5 rounded-lg text-xs capitalize ${(selectedComp.props.commonType ?? 'cathode') === cm ? 'studio-accent-btn font-semibold' : 'studio-elevated'}`}>
              Common {cm}
            </button>
          ))}
        </div>
      )}

      {selectedComp.type === 'LCD_16X2' && (
        <input
          type="text"
          value={selectedComp.props.lcdText ?? 'ProtoLab 16x2|Ready!'}
          onChange={(e) => onUpdateCompProps(selectedComp.id, { lcdText: e.target.value })}
          className="w-full rounded-lg studio-elevated px-2.5 py-1.5 font-mono-tech text-xs text-lime-300"
        />
      )}

      {/* === POWER & SWITCHES & TIMERS & MCU & SENSORS === */}
      {selectedComp.type === 'BATTERY_9V' && (
        <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { batteryOn: selectedComp.props.batteryOn === false })} className={`w-full py-1.5 rounded-lg text-xs font-medium ${selectedComp.props.batteryOn !== false ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'studio-elevated'}`}>
          {selectedComp.props.batteryOn !== false ? 'Battery Output: ON (+9.0V)' : 'Battery Output: OFF (0V)'}
        </button>
      )}
      {selectedComp.type === 'DC_POWER_SUPPLY' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { supplyOn: selectedComp.props.supplyOn === false })} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${selectedComp.props.supplyOn !== false ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : 'studio-elevated'}`}>
              {selectedComp.props.supplyOn !== false ? 'Output ON' : 'Output OFF'}
            </button>
            <span className="font-mono-tech text-sm font-semibold text-amber-400">{(selectedComp.props.supplyVoltage ?? 5).toFixed(1)} V</span>
          </div>
          <input type="range" min={0} max={24} step={0.5} value={selectedComp.props.supplyVoltage ?? 5} onChange={(e) => onUpdateCompProps(selectedComp.id, { supplyVoltage: Number(e.target.value) })} className="w-full accent-amber-500" />
        </div>
      )}
      {selectedComp.type === 'BATTERY_INDICATOR' && (() => {
        const st = evaluateBatteryIndicator(selectedComp, snapshot);
        return (
          <div className="space-y-2.5">
            <div className="rounded-lg studio-inset p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-lg font-bold text-cyan-700 dark:text-cyan-300">
                  {st.connected ? `${st.voltage!.toFixed(2)} V` : '--.-- V'}
                </span>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      st.isLowPower
                        ? 'bg-red-500 shadow-[0_0_8px_#ef4444]'
                        : st.connected
                        ? 'bg-emerald-500 shadow-[0_0_6px_#10b981]'
                        : 'bg-slate-500'
                    }`}
                  />
                  <span
                    className={`text-[10px] font-mono-tech font-bold px-1.5 py-0.5 rounded ${
                      st.isLowPower
                        ? 'bg-red-500/20 text-red-700 dark:text-red-300 border border-red-500/40'
                        : st.connected
                        ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40'
                        : 'studio-elevated text-[var(--text-secondary)]'
                    }`}
                  >
                    {st.stateLabel}
                  </span>
                </div>
              </div>
              <div className="h-2 rounded bg-slate-500/20 overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    st.isLowPower ? 'bg-red-500' : st.chargePct < 55 ? 'bg-amber-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${st.chargePct}%` }}
                />
              </div>
            </div>

            <label className="block text-[11px]">
              <div className="flex justify-between font-mono-tech mb-1">
                <span>Low-Power LED Threshold</span>
                <span className="text-red-400">{st.thresholdV.toFixed(1)} V</span>
              </div>
              <input
                type="range"
                min={1.2}
                max={12.0}
                step={0.1}
                value={st.thresholdV}
                onChange={(e) => onUpdateCompProps(selectedComp.id, { lowVoltageThresholdV: Number(e.target.value) })}
                className="w-full accent-red-500"
              />
            </label>

            <div className="grid grid-cols-4 gap-1">
              {[
                { label: '3.3V', th: 3.3, nom: 3.7 },
                { label: '4.5V', th: 4.5, nom: 5.0 },
                { label: '7.2V', th: 7.2, nom: 9.0 },
                { label: '11.5V', th: 11.5, nom: 12.6 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() =>
                    onUpdateCompProps(selectedComp.id, {
                      lowVoltageThresholdV: p.th,
                      nominalVoltageV: p.nom,
                    })
                  }
                  className={`py-1 rounded font-mono-tech text-[10px] font-semibold ${
                    Math.abs(st.thresholdV - p.th) < 0.05 ? 'studio-accent-btn' : 'studio-elevated'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        );
      })()}
      {selectedComp.type === 'FREQ_COUNTER' && (() => {
        const st = snapshot.freqCounters?.[selectedComp.id];
        const triggerV = selectedComp.props.freqTriggerV ?? 2.0;
        const gateMode = selectedComp.props.freqGateMode ?? 'auto';
        const signalState = st?.signalState ?? 'FLOATING';
        const badgeStyle =
          signalState === 'OSCILLATING'
            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            : signalState === 'STATIC_HIGH'
            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
            : signalState === 'STATIC_LOW'
            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
            : 'bg-slate-800 text-slate-400 border border-slate-700';

        return (
          <div className="space-y-2.5">
            <div className="rounded-lg studio-inset p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-tech text-lg font-bold text-purple-700 dark:text-purple-300">
                  {st?.formattedFreq ?? '0.00 Hz'}
                </span>
                <span className={`text-[10px] font-mono-tech font-bold px-1.5 py-0.5 rounded ${badgeStyle}`}>
                  {signalState}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 text-[10.5px] font-mono-tech">
                <div className="rounded studio-elevated px-2 py-1">
                  <div className="text-[9px] text-[var(--text-secondary)] uppercase">Period</div>
                  <div className="font-semibold">{formatPeriodDisplay(st?.periodMs ?? null)}</div>
                </div>
                <div className="rounded studio-elevated px-2 py-1">
                  <div className="text-[9px] text-[var(--text-secondary)] uppercase">Duty Cycle</div>
                  <div className="font-semibold">
                    {st?.dutyCyclePct !== null && st?.dutyCyclePct !== undefined ? `${st.dutyCyclePct.toFixed(1)}%` : '--%'}
                  </div>
                </div>
                <div className="rounded studio-elevated px-2 py-1">
                  <div className="text-[9px] text-[var(--text-secondary)] uppercase">Rising Edges</div>
                  <div className="text-cyan-700 dark:text-cyan-300 font-semibold">{st?.edgeCount ?? 0}</div>
                </div>
                <div className="rounded studio-elevated px-2 py-1">
                  <div className="text-[9px] text-[var(--text-secondary)] uppercase">Node / V</div>
                  <div className="font-semibold truncate">
                    {st?.holeId ?? selectedComp.pinHoles[0] ?? '--'} ·{' '}
                    {st?.voltage !== null && st?.voltage !== undefined ? `${st.voltage.toFixed(2)}V` : 'Z'}
                  </div>
                </div>
              </div>

              {st?.drivenBy && (
                <div className="text-[10px] font-mono-tech text-[var(--text-secondary)] truncate">
                  Source: <span className="text-cyan-700 dark:text-cyan-300">{st.drivenBy}</span>
                </div>
              )}
            </div>

            <label className="block text-[11px]">
              <div className="flex justify-between font-mono-tech mb-1">
                <span>Trigger Threshold</span>
                <span className="text-purple-300">{triggerV.toFixed(1)} V</span>
              </div>
              <input
                type="range"
                min={0.5}
                max={4.5}
                step={0.1}
                value={triggerV}
                onChange={(e) => onUpdateCompProps(selectedComp.id, { freqTriggerV: Number(e.target.value) })}
                className="w-full accent-purple-500"
              />
            </label>

            <div className="grid grid-cols-3 gap-1">
              {[
                { label: '1.4V TTL', v: 1.4 },
                { label: '2.0V CMOS', v: 2.0 },
                { label: '2.5V Mid', v: 2.5 },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => onUpdateCompProps(selectedComp.id, { freqTriggerV: p.v })}
                  className={`py-1 rounded font-mono-tech text-[10px] font-semibold ${
                    Math.abs(triggerV - p.v) < 0.05 ? 'studio-accent-btn' : 'studio-elevated'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="space-y-1">
              <div className="text-[10.5px] font-mono-tech text-slate-300">Gate Speed</div>
              <div className="grid grid-cols-3 gap-1">
                {(['fast', 'auto', 'precise'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onUpdateCompProps(selectedComp.id, { freqGateMode: mode })}
                    className={`py-1 rounded font-mono-tech text-[10px] font-semibold uppercase ${
                      gateMode === mode ? 'studio-accent-btn' : 'studio-elevated'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                onUpdateCompProps(selectedComp.id, {
                  freqResetNonce: (selectedComp.props.freqResetNonce ?? 0) + 1,
                })
              }
              className="w-full py-1.5 rounded-lg studio-elevated hover:border-purple-400/50 text-[11px] font-mono-tech font-semibold text-purple-200 transition"
            >
              Reset Edge Count
            </button>
          </div>
        );
      })()}
      {selectedComp.type === 'FUSE_GLASS' && (() => {
        const st = snapshot.proteusPartStates?.[selectedComp.id];
        const blown = Boolean(st?.blown || selectedComp.props.fuseBlown);
        return (
          <div className="space-y-2">
            <div className="rounded-lg studio-inset p-2.5 flex items-center justify-between text-xs font-mono-tech">
              <span className={blown ? 'text-red-600 dark:text-red-400 font-bold' : 'text-emerald-600 dark:text-emerald-400 font-bold'}>
                {blown ? 'FUSE BLOWN (OPEN)' : `OK (${st?.currentMa ?? 0} mA)`}
              </span>
              {blown && (
                <button
                  type="button"
                  onClick={() => onUpdateCompProps(selectedComp.id, { fuseBlown: false })}
                  className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/40 text-cyan-700 dark:text-cyan-300 text-[10.5px]"
                >
                  Replace Fuse
                </button>
              )}
            </div>
            <label className="block text-[11px]">
              <div className="flex justify-between font-mono-tech mb-1">
                <span>Trip Rating</span>
                <span className="text-amber-300">{selectedComp.props.fuseRatingMa ?? 500} mA</span>
              </div>
              <input
                type="range"
                min={100}
                max={5000}
                step={100}
                value={selectedComp.props.fuseRatingMa ?? 500}
                onChange={(e) => onUpdateCompProps(selectedComp.id, { fuseRatingMa: Number(e.target.value), fuseBlown: false })}
                className="w-full accent-amber-500"
              />
            </label>
          </div>
        );
      })()}

      {(selectedComp.type === 'TRANSISTOR_NPN' || selectedComp.type === 'TRANSISTOR_PNP') && (
        <div className="space-y-2">
          <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2 text-[11px] font-mono-tech text-[var(--accent-primary)]">
            {snapshot.proteusPartStates?.[selectedComp.id]?.label ?? 'Idle (E / B / C)'}
          </div>
          <label className="block text-[11px]">
            <div className="flex justify-between font-mono-tech mb-1">
              <span>DC Current Gain (hFE)</span>
              <span className="text-emerald-700 dark:text-emerald-400">{selectedComp.props.transistorGainHfe ?? 150}</span>
            </div>
            <input
              type="range"
              min={50}
              max={450}
              step={10}
              value={selectedComp.props.transistorGainHfe ?? 150}
              onChange={(e) => onUpdateCompProps(selectedComp.id, { transistorGainHfe: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      )}

      {selectedComp.type === 'MOSFET_N' && (
        <div className="space-y-2">
          <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2 text-[11px] font-mono-tech text-[var(--accent-primary)]">
            {snapshot.proteusPartStates?.[selectedComp.id]?.label ?? 'OFF (G / D / S)'}
          </div>
          <label className="block text-[11px]">
            <div className="flex justify-between font-mono-tech mb-1">
              <span>Gate Threshold Vgs(th)</span>
              <span className="text-amber-700 dark:text-amber-400">{(selectedComp.props.mosfetVgsTh ?? 2.2).toFixed(1)} V</span>
            </div>
            <input
              type="range"
              min={1.0}
              max={5.0}
              step={0.2}
              value={selectedComp.props.mosfetVgsTh ?? 2.2}
              onChange={(e) => onUpdateCompProps(selectedComp.id, { mosfetVgsTh: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      )}

      {selectedComp.type === 'CRYSTAL_16MHZ' && (
        <div className="space-y-2">
          <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2 text-[11px] font-mono-tech text-[var(--accent-primary)]">
            {snapshot.proteusPartStates?.[selectedComp.id]?.label ?? '16 MHz Resonator'}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {[4, 8, 16, 20].map((mhz) => (
              <button
                key={mhz}
                type="button"
                onClick={() => onUpdateCompProps(selectedComp.id, { crystalFreqMhz: mhz })}
                className={`py-1 rounded text-[10.5px] font-mono-tech ${
                  (selectedComp.props.crystalFreqMhz ?? 16) === mhz ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                }`}
              >
                {mhz}MHz
              </button>
            ))}
          </div>
        </div>
      )}

      {(selectedComp.type === 'IC_TL072' || selectedComp.type === 'IC_LM386') && (
        <div className="space-y-2">
          <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2 text-[11px] font-mono-tech text-[var(--accent-primary)]">
            {snapshot.proteusPartStates?.[selectedComp.id]?.label ?? 'Analog Amp'}
          </div>
          <label className="block text-[11px]">
            <div className="flex justify-between font-mono-tech mb-1">
              <span>Closed-Loop Gain</span>
              <span className="text-violet-700 dark:text-violet-300">{selectedComp.props.opAmpGain ?? (selectedComp.type === 'IC_TL072' ? 10 : 20)}x</span>
            </div>
            <input
              type="range"
              min={1}
              max={200}
              step={1}
              value={selectedComp.props.opAmpGain ?? (selectedComp.type === 'IC_TL072' ? 10 : 20)}
              onChange={(e) => onUpdateCompProps(selectedComp.id, { opAmpGain: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      )}

      {selectedComp.type === 'SENSOR_ACS712' && (
        <div className="space-y-2">
          <div className="rounded-lg studio-inset border border-[var(--border-subtle)] p-2 text-[11px] font-mono-tech text-[var(--accent-primary)]">
            {snapshot.proteusPartStates?.[selectedComp.id]?.label ?? 'ACS712 Current Sensor'}
          </div>
          <label className="block text-[11px]">
            <div className="flex justify-between font-mono-tech mb-1">
              <span>Sensed Load Current</span>
              <span className="text-amber-700 dark:text-amber-300">{(selectedComp.props.measuredCurrentA ?? 1.2).toFixed(2)} A</span>
            </div>
            <input
              type="range"
              min={-5}
              max={5}
              step={0.1}
              value={selectedComp.props.measuredCurrentA ?? 1.2}
              onChange={(e) => onUpdateCompProps(selectedComp.id, { measuredCurrentA: Number(e.target.value) })}
              className="w-full accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      )}

      {selectedComp.type === 'BARGRAPH_10SEG' && (() => {
        const bars = snapshot.proteusPartStates?.[selectedComp.id]?.bars ?? Array(10).fill(false);
        return (
          <div className="space-y-2">
            <div className="flex gap-1 studio-inset border border-[var(--border-subtle)] p-2 rounded-lg">
              {bars.map((lit, i) => (
                <div
                  key={i}
                  className={`flex-1 h-4 rounded-sm ${
                    lit ? (i < 5 ? 'bg-emerald-500' : i < 8 ? 'bg-amber-400' : 'bg-red-500') : 'studio-elevated border border-[var(--border-subtle)]'
                  }`}
                />
              ))}
            </div>
            <div className="grid grid-cols-4 gap-1">
              {(['multi', 'green', 'red', 'cyan'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateCompProps(selectedComp.id, { bargraphColorMode: mode })}
                  className={`py-1 rounded text-[10px] font-mono-tech uppercase ${
                    (selectedComp.props.bargraphColorMode ?? 'multi') === mode ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {selectedComp.type === 'PUSH_BUTTON' && (
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { latched: !selectedComp.props.latched })} className={`py-1.5 rounded-lg text-xs font-medium ${selectedComp.props.latched ? 'studio-accent-btn font-semibold' : 'studio-elevated'}`}>
            {selectedComp.props.latched ? 'Latched ON' : 'Latch Pressed'}
          </button>
          <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { contactMode: (selectedComp.props.contactMode ?? 'NO') === 'NO' ? 'NC' : 'NO' })} className="py-1.5 rounded-lg studio-elevated text-xs font-mono-tech">
            Mode: {selectedComp.props.contactMode ?? 'NO'}
          </button>
        </div>
      )}
      {selectedComp.type === 'SLIDE_SWITCH' && (
        <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { switchPos: (selectedComp.props.switchPos ?? 'left') === 'left' ? 'right' : 'left' })} className="w-full py-1.5 rounded-lg studio-elevated text-xs font-medium">
          Position: {(selectedComp.props.switchPos ?? 'left') === 'left' ? 'Left ↔ COM' : 'COM ↔ Right'}
        </button>
      )}
      {selectedComp.type === 'TOGGLE_SWITCH' && (
        <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { switchPos: (selectedComp.props.switchPos ?? 'left') === 'left' ? 'right' : 'left' })} className="w-full py-1.5 rounded-lg studio-elevated text-xs font-medium">
          Throw: {(selectedComp.props.switchPos ?? 'left') === 'left' ? 'Throw A' : 'Throw B'}
        </button>
      )}
      {selectedComp.type === 'ROCKER_SWITCH' && (
        <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { switchClosed: selectedComp.props.switchClosed === false })} className={`w-full py-1.5 rounded-lg text-xs font-semibold ${selectedComp.props.switchClosed !== false ? 'bg-emerald-500/20 text-emerald-300' : 'studio-elevated'}`}>
          {selectedComp.props.switchClosed !== false ? 'Rocker: ON' : 'Rocker: OFF'}
        </button>
      )}
      {(selectedComp.type === 'DIP_SWITCH_4' || selectedComp.type === 'DIP_SWITCH_8') && (
        <div className="grid grid-cols-4 gap-1">
          {Array.from({ length: selectedComp.type === 'DIP_SWITCH_4' ? 4 : 8 }, (_, i) => {
            const half = selectedComp.type === 'DIP_SWITCH_4' ? 4 : 8;
            const states = selectedComp.props.dipStates ?? Array(half).fill(false);
            const on = Boolean(states[i]);
            return (
              <button
                key={i}
                type="button"
                onClick={() => {
                  const next = [...states];
                  next[i] = !next[i];
                  onUpdateCompProps(selectedComp.id, { dipStates: next });
                }}
                className={`py-1 rounded font-mono-tech text-[11px] font-semibold ${on ? 'studio-accent-btn' : 'studio-elevated'}`}
              >
                SW{i + 1}
              </button>
            );
          })}
        </div>
      )}
      {selectedComp.type === 'ROTARY_SWITCH' && (
        <div className="grid grid-cols-4 gap-1">
          {[0, 1, 2, 3].map((p) => (
            <button key={p} type="button" onClick={() => onUpdateCompProps(selectedComp.id, { rotaryPos: p })} className={`py-1 rounded font-mono-tech text-xs font-semibold ${(selectedComp.props.rotaryPos ?? 0) === p ? 'studio-accent-btn' : 'studio-elevated'}`}>
              Pos {p + 1}
            </button>
          ))}
        </div>
      )}

      {(selectedComp.type === 'NE555' || selectedComp.type === 'LM556') && (
        <div className="space-y-2">
          <div className="grid grid-cols-3 gap-1">
            {(['astable', 'monostable', 'pwm'] as const).map((m) => (
              <button key={m} type="button" onClick={() => onUpdateCompProps(selectedComp.id, { timerMode: m })} className={`py-1 rounded-md text-[11px] uppercase ${(selectedComp.props.timerMode ?? 'astable') === m ? 'studio-accent-btn font-semibold' : 'studio-elevated'}`}>
                {m}
              </button>
            ))}
          </div>
          {(selectedComp.props.timerMode ?? 'astable') !== 'monostable' && (
            <label className="block text-[11px]">
              <div className="flex justify-between font-mono-tech mb-1">
                <span>Clock Frequency</span>
                <span className="text-amber-400">{(selectedComp.props.frequencyHz ?? 1.5).toFixed(2)} Hz</span>
              </div>
              <input type="range" min={0.25} max={12} step={0.25} value={selectedComp.props.frequencyHz ?? 1.5} onChange={(e) => onUpdateCompProps(selectedComp.id, { frequencyHz: Number(e.target.value) })} className="w-full accent-amber-500" />
            </label>
          )}
        </div>
      )}

      {cat.category === 'mcu' && (
        <button type="button" onClick={() => onOpenMcuEditor(selectedComp.id)} className="w-full py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-1.5">
          <Code2 className="w-4 h-4" /> Open Code / MicroPython IDE
        </button>
      )}

      {selectedComp.type === 'SENSOR_HCSR04' && (
        <label className="block text-[11px]">
          <div className="flex justify-between font-mono-tech mb-1">
            <span>Distance</span>
            <span className="text-cyan-400">{selectedComp.props.distanceCm ?? 45} cm</span>
          </div>
          <input type="range" min={2} max={400} value={selectedComp.props.distanceCm ?? 45} onChange={(e) => onUpdateCompProps(selectedComp.id, { distanceCm: Number(e.target.value) })} className="w-full accent-cyan-500" />
        </label>
      )}
      {selectedComp.type === 'SENSOR_DHT11' && (
        <label className="block text-[11px]">
          <div className="flex justify-between font-mono-tech mb-1">
            <span>Temperature</span>
            <span className="text-amber-400">{selectedComp.props.tempC ?? 25} °C</span>
          </div>
          <input type="range" min={0} max={50} value={selectedComp.props.tempC ?? 25} onChange={(e) => onUpdateCompProps(selectedComp.id, { tempC: Number(e.target.value) })} className="w-full accent-amber-500" />
        </label>
      )}
      {selectedComp.type === 'SENSOR_LM35' && (
        <label className="block text-[11px]">
          <div className="flex justify-between font-mono-tech mb-1">
            <span>Temperature</span>
            <span className="text-amber-400">{selectedComp.props.tempC ?? 25} °C</span>
          </div>
          <input type="range" min={0} max={150} value={selectedComp.props.tempC ?? 25} onChange={(e) => onUpdateCompProps(selectedComp.id, { tempC: Number(e.target.value) })} className="w-full accent-amber-500" />
        </label>
      )}
      {selectedComp.type === 'SENSOR_PIR' && (
        <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { motionDetected: !selectedComp.props.motionDetected })} className={`w-full py-1.5 rounded-lg text-xs font-semibold ${selectedComp.props.motionDetected ? 'studio-accent-btn' : 'studio-elevated'}`}>
          {selectedComp.props.motionDetected ? 'Motion Detected (HIGH)' : 'Trigger PIR Motion'}
        </button>
      )}
      {selectedComp.type === 'SENSOR_IR' && (
        <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { irObstacle: !selectedComp.props.irObstacle })} className={`w-full py-1.5 rounded-lg text-xs font-semibold ${selectedComp.props.irObstacle ? 'bg-emerald-500 text-slate-950' : 'studio-elevated'}`}>
          {selectedComp.props.irObstacle ? 'Obstacle Present (LOW)' : 'Simulate Obstacle'}
        </button>
      )}
      {selectedComp.type === 'SENSOR_GAS' && (
        <label className="block text-[11px]">
          <div className="flex justify-between font-mono-tech mb-1">
            <span>Gas / Smoke</span>
            <span className="text-orange-400">{selectedComp.props.gasLevelPct ?? 20}%</span>
          </div>
          <input type="range" min={0} max={100} value={selectedComp.props.gasLevelPct ?? 20} onChange={(e) => onUpdateCompProps(selectedComp.id, { gasLevelPct: Number(e.target.value) })} className="w-full accent-orange-500" />
        </label>
      )}
      {selectedComp.type === 'SENSOR_JOYSTICK' && (
        <button type="button" onClick={() => onUpdateCompProps(selectedComp.id, { joyBtn: !selectedComp.props.joyBtn })} className={`w-full py-1 rounded text-xs font-medium ${selectedComp.props.joyBtn ? 'studio-accent-btn' : 'studio-elevated'}`}>
          {selectedComp.props.joyBtn ? 'Stick Pressed (LOW)' : 'Press Stick Button'}
        </button>
      )}

      {selectedComp.type === 'PIEZO_BUZZER' && (
        <div className="rounded-lg studio-inset p-2.5 space-y-2">
          <div className="flex items-center justify-between font-mono-tech text-[11px] text-amber-300">
            <span>{actState?.buzzerFreqHz ? `Sounding Tone: ${actState.buzzerFreqHz} Hz` : 'Silent (0V)'}</span>
          </div>
          <div className="space-y-1">
            <div className="text-[10px] font-medium opacity-70">Buzzer Audio Mode</div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ['continuous', 'Continuous'],
                  ['pulsed', 'Pulsed'],
                  ['muted', 'Muted'],
                ] as const
              ).map(([modeId, lbl]) => {
                const activeMode = selectedComp.props.buzzerToneMode ?? 'continuous';
                return (
                  <button
                    key={modeId}
                    type="button"
                    onClick={() => onUpdateCompProps(selectedComp.id, { buzzerToneMode: modeId })}
                    className={`py-1 rounded-md text-[10px] font-semibold transition-colors ${
                      activeMode === modeId ? 'studio-accent-btn' : 'studio-elevated opacity-80 hover:opacity-100'
                    }`}
                  >
                    {lbl}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* === LIVE PIN-STATE & NET LABEL INSPECTION === */}
      {showPins && cat.pins.length > 0 && (
        <div className="pt-1 border-t border-slate-800 space-y-1.5">
          <div className="text-[10px] font-medium opacity-70">Live Pin State &amp; Net Labels</div>
          <div className="grid grid-cols-1 gap-1 max-h-40 overflow-y-auto pr-0.5">
            {cat.pins.map((pin, idx) => {
              const hole = selectedComp.pinHoles[idx];
              const st = hole ? snapshot.holes[hole] : undefined;
              const lbl = hole ? netLabels.find((nl) => nl.holeId === hole) : undefined;
              const logic = st?.logic ?? 'FLOATING';
              const vStr = st?.voltage !== null && st?.voltage !== undefined ? `${st.voltage.toFixed(1)}V` : 'FLT';
              const badgeCls =
                logic === 'HIGH'
                  ? 'text-red-400'
                  : logic === 'LOW'
                  ? 'text-sky-400'
                  : logic === 'CONFLICT'
                  ? 'text-amber-300'
                  : 'opacity-50';
              return (
                <div key={idx} className="flex items-center justify-between gap-1.5 rounded studio-inset px-2 py-1 font-mono-tech text-[10px]">
                  <span className="truncate min-w-0">{idx + 1}.{pin.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`font-semibold ${badgeCls}`}>{vStr}</span>
                    {hole && onSetNetLabel && (
                      <input
                        type="text"
                        maxLength={10}
                        value={lbl?.name ?? ''}
                        placeholder="LBL"
                        onChange={(e) => {
                          const v = e.target.value.trim().toUpperCase();
                          if (v) onSetNetLabel(hole, v);
                          else onRemoveNetLabel?.(hole);
                        }}
                        className="w-16 rounded studio-elevated px-1.5 py-0.5 text-[10px] text-cyan-300"
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
