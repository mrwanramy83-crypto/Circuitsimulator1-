import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Cpu,
  Download,
  Keyboard,
  Languages,
  Layers,
  Palette,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { COMPONENT_CATALOG } from '../data/components';
import { tr } from '../data/i18n';
import { parseHoleId } from '../engine/breadboard';
import { BreadboardComponent, NetLabel, SolderBridge, Wire } from '../types/circuit';
import {
  ACCENT_SWATCHES,
  CAT_THEME_COLORS,
  CustomIcDefinition,
  CustomIcPinSpec,
  CustomModuleDefinition,
  DEFAULT_STUDIO_PROFILE,
  KeyActionId,
  normalizeStudioProfile,
  StudioProfile,
} from '../types/studio';

/* ================= 1. STUDIO CUSTOMIZATION SETTINGS MODAL ================= */

interface StudioSettingsModalProps {
  open: boolean;
  profile: StudioProfile;
  onUpdateProfile: (patch: Partial<StudioProfile>) => void;
  onSaveCameraPreset: (name: string) => void;
  onApplyCameraPreset: (presetId: string) => void;
  onClose: () => void;
}

const KEY_ACTION_LABELS: Array<{ id: KeyActionId; label: string }> = [
  { id: 'select', label: 'Select Tool' },
  { id: 'wire', label: 'Wire Tool' },
  { id: 'solder', label: 'Solder Iron' },
  { id: 'trackCut', label: 'Track Cutter' },
  { id: 'label', label: 'Net Label' },
  { id: 'delete', label: 'Delete Tool / Selected' },
  { id: 'rotate', label: 'Rotate Component' },
  { id: 'simulate', label: 'Run / Pause Sim' },
  { id: 'stepClock', label: 'Single-Step Clock' },
  { id: 'fit', label: 'Fit Camera' },
];

export const StudioSettingsModal: React.FC<StudioSettingsModalProps> = ({
  open,
  profile,
  onUpdateProfile,
  onSaveCameraPreset,
  onApplyCameraPreset,
  onClose,
}) => {
  const [capturingKey, setCapturingKey] = useState<KeyActionId | null>(null);
  const [camName, setCamName] = useState('');
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;
  const lang = profile.lang;

  const handleKeyCapture = (e: React.KeyboardEvent, action: KeyActionId) => {
    e.preventDefault();
    e.stopPropagation();
    const keyLabel = e.code === 'Space' ? 'Space' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
    onUpdateProfile({
      keybindings: {
        ...profile.keybindings,
        [action]: keyLabel,
      },
    });
    setCapturingKey(null);
  };

  const handleExportProfile = () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `protolab_studio_profile.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProfile = async (file: File) => {
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt) as Partial<StudioProfile>;
      onUpdateProfile(normalizeStudioProfile(parsed));
      setImportStatus('Profile imported cleanly.');
    } catch {
      setImportStatus('Invalid studio profile JSON.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl studio-surface shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-base font-semibold">{tr(lang, 'studioSettings')}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-500/15">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Theme, Language & Accent */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold opacity-85">
                <Palette className="w-3.5 h-3.5" /> {lang === 'ar' ? 'تخصيص الألوان' : 'Color Customization'}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={profile.customColors.accentHex}
                  onChange={(e) =>
                    onUpdateProfile({
                      accentColor: e.target.value,
                      customColors: { ...profile.customColors, accentHex: e.target.value },
                    })
                  }
                  className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] bg-transparent cursor-pointer p-0.5"
                  aria-label="Custom accent color"
                />
                <button
                  type="button"
                  onClick={() =>
                    onUpdateProfile({
                      theme: 'maro-cat',
                      chromePresetId: 'maro-cat',
                      accentColor: CAT_THEME_COLORS.accentHex,
                      customColors: { ...CAT_THEME_COLORS },
                    })
                  }
                  className="flex-1 py-2 px-3 rounded-lg font-medium studio-elevated hover:border-[var(--accent-primary)] border border-[var(--border-subtle)]"
                >
                  {lang === 'ar' ? 'استعادة ألوان القط' : 'Reset Cat Colors'}
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-1.5 font-semibold opacity-85">
                <Languages className="w-3.5 h-3.5" /> {tr(lang, 'languageLabel')}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ lang: 'en' })}
                  className={`py-2 rounded-lg font-medium ${
                    profile.lang === 'en' ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                  }`}
                >
                  English (LTR)
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateProfile({ lang: 'ar' })}
                  className={`py-2 rounded-lg font-medium ${
                    profile.lang === 'ar' ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                  }`}
                >
                  العربية (RTL)
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-semibold opacity-85">{tr(lang, 'accentLabel')}</div>
            <div className="flex flex-wrap gap-2">
              {ACCENT_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  onClick={() => onUpdateProfile({ accentColor: sw.hex })}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                    profile.accentColor === sw.hex ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/50' : 'border-[var(--border-subtle)]'
                  } studio-elevated`}
                >
                  <span className="w-3.5 h-3.5 rounded-full" style={{ backgroundColor: sw.hex }} />
                  <span>{sw.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 3D Viewport & Simulation Settings */}
          <div className="rounded-xl studio-inset p-3.5 space-y-3">
            <div className="font-semibold flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400" /> {tr(lang, 'viewportSettings')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="opacity-75 mb-1">{tr(lang, 'gridSnap')}</div>
                <div className="grid grid-cols-3 gap-1">
                  {(['2.54mm', '1.27mm', 'free'] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() =>
                        onUpdateProfile({ viewport: { ...profile.viewport, snapPrecision: sp } })
                      }
                      className={`py-1 rounded font-mono-tech text-[11px] ${
                        profile.viewport.snapPrecision === sp ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                      }`}
                    >
                      {sp === 'free' ? 'Free' : sp}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="opacity-75 mb-1">{tr(lang, 'shadowQuality')}</div>
                <div className="grid grid-cols-4 gap-1">
                  {(['off', 'low', 'medium', 'high'] as const).map((sq) => (
                    <button
                      key={sq}
                      type="button"
                      onClick={() =>
                        onUpdateProfile({ viewport: { ...profile.viewport, shadowQuality: sq } })
                      }
                      className={`py-1 rounded capitalize text-[11px] ${
                        profile.viewport.shadowQuality === sq ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                      }`}
                    >
                      {sq}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <div className="flex justify-between mb-1">
                  <span className="opacity-75">{tr(lang, 'xrayOpacity')}</span>
                  <span className="font-mono-tech">{Math.round(profile.viewport.xrayOpacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={1}
                  step={0.05}
                  value={profile.viewport.xrayOpacity}
                  onChange={(e) =>
                    onUpdateProfile({
                      viewport: { ...profile.viewport, xrayOpacity: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-cyan-400"
                />
              </label>

              <label className="block">
                <div className="flex justify-between mb-1">
                  <span className="opacity-75">{tr(lang, 'ambientLight')}</span>
                  <span className="font-mono-tech">{profile.viewport.ambientIntensity.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2}
                  step={0.05}
                  value={profile.viewport.ambientIntensity}
                  onChange={(e) =>
                    onUpdateProfile({
                      viewport: { ...profile.viewport, ambientIntensity: Number(e.target.value) },
                    })
                  }
                  className="w-full accent-amber-400"
                />
              </label>
            </div>
          </div>

          {/* Camera Presets */}
          <div className="rounded-xl studio-inset p-3.5 space-y-2.5">
            <div className="font-semibold flex items-center gap-1.5">
              <Camera className="w-3.5 h-3.5 text-emerald-400" /> {tr(lang, 'cameraPresets')}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={camName}
                onChange={(e) => setCamName(e.target.value)}
                placeholder="Preset name (e.g. MCU Close-Up)"
                className="flex-1 rounded-lg studio-elevated px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() => {
                  onSaveCameraPreset(camName.trim() || `View ${profile.cameraPresets.length + 1}`);
                  setCamName('');
                }}
                className="px-3 py-1.5 rounded-lg studio-accent-btn font-semibold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> {tr(lang, 'saveCurrentAngle')}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {profile.cameraPresets.map((cp) => (
                <div key={cp.id} className="flex items-center gap-1 rounded-lg studio-elevated px-2 py-1">
                  <button
                    type="button"
                    onClick={() => onApplyCameraPreset(cp.id)}
                    className="hover:text-amber-400 font-medium"
                  >
                    {cp.name}
                  </button>
                  {profile.cameraPresets.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateProfile({
                          cameraPresets: profile.cameraPresets.filter((p) => p.id !== cp.id),
                        })
                      }
                      className="opacity-60 hover:text-red-400"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Remappable Keyboard Shortcuts */}
          <div className="rounded-xl studio-inset p-3.5 space-y-2">
            <div className="font-semibold flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5 text-violet-400" /> {tr(lang, 'keybindings')}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {KEY_ACTION_LABELS.map((item) => {
                const isCapturing = capturingKey === item.id;
                return (
                  <div key={item.id} className="flex items-center justify-between rounded-lg studio-elevated px-2.5 py-1.5">
                    <span className="opacity-85">{item.label}</span>
                    <button
                      type="button"
                      onClick={() => setCapturingKey(item.id)}
                      onKeyDown={(e) => isCapturing && handleKeyCapture(e, item.id)}
                      className={`px-2 py-0.5 rounded font-mono-tech text-[11px] font-semibold ${
                        isCapturing ? 'studio-accent-btn animate-pulse' : 'studio-inset'
                      }`}
                    >
                      {isCapturing ? tr(lang, 'pressKeyPrompt') : profile.keybindings[item.id]}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Export / Import / Reset Profile */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportProfile}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg studio-elevated font-medium"
              >
                <Download className="w-3.5 h-3.5" /> {tr(lang, 'exportProfile')}
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg studio-elevated font-medium"
              >
                <Upload className="w-3.5 h-3.5" /> {tr(lang, 'importProfile')}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportProfile(f);
                  e.target.value = '';
                }}
              />
              {importStatus && <span className="text-emerald-400">{importStatus}</span>}
            </div>
            <button
              type="button"
              onClick={() => onUpdateProfile(DEFAULT_STUDIO_PROFILE)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-500/15 text-red-400 hover:bg-red-500/25 font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" /> {tr(lang, 'resetStudio')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ================= 2. CUSTOM IC CREATOR MODAL ================= */

interface CustomIcCreatorModalProps {
  open: boolean;
  onCreateAndPlace: (def: CustomIcDefinition) => void;
  onClose: () => void;
}

const PIN_ROLES: CustomIcPinSpec['role'][] = ['io', 'input', 'output', 'power', 'ground', 'analog', 'nc'];

export const CustomIcCreatorModal: React.FC<CustomIcCreatorModalProps> = ({
  open,
  onCreateAndPlace,
  onClose,
}) => {
  const [title, setTitle] = useState('MY_IC');
  const [packageType, setPackageType] = useState<'DIP' | 'SMD'>('DIP');
  const [pinCount, setPinCount] = useState(8);
  const [pins, setPins] = useState<CustomIcPinSpec[]>(() =>
    Array.from({ length: 8 }, (_, i) => ({
      name: i === 3 ? 'GND' : i === 7 ? 'VCC' : `P${i + 1}`,
      role: i === 3 ? 'ground' : i === 7 ? 'power' : 'io',
    }))
  );

  if (!open) return null;

  const handlePinCountChange = (count: number) => {
    const clean = Math.max(4, Math.min(40, Math.round(count / 2) * 2));
    setPinCount(clean);
    setPins((prev) =>
      Array.from({ length: clean }, (_, i) => {
        if (prev[i]) return prev[i];
        return { name: `P${i + 1}`, role: 'io' };
      })
    );
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const def: CustomIcDefinition = {
      id: `cic_${Date.now()}`,
      title: title.trim() || 'CUSTOM_IC',
      packageType,
      pinCount,
      pins: pins.slice(0, pinCount),
    };
    onCreateAndPlace(def);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={submit}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl studio-surface shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[var(--accent-primary)]" />
            <h2 className="font-display text-base font-semibold">Custom IC Creator (4–40 Pins)</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-500/15">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
          <div className="grid grid-cols-3 gap-2">
            <label className="col-span-2 block">
              <span className="block opacity-75 mb-1">Chip Title / Marking</span>
              <input
                type="text"
                maxLength={14}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg studio-elevated px-2.5 py-1.5 font-mono-tech"
              />
            </label>
            <label className="block">
              <span className="block opacity-75 mb-1">Package</span>
              <select
                value={packageType}
                onChange={(e) => setPackageType(e.target.value as 'DIP' | 'SMD')}
                className="w-full rounded-lg studio-elevated px-2 py-1.5"
              >
                <option value="DIP">DIP Through-Hole</option>
                <option value="SMD">SMD Flat Pack</option>
              </select>
            </label>
          </div>

          <div>
            <div className="flex justify-between mb-1">
              <span className="opacity-75">Pin Count (Even 4–40)</span>
              <span className="font-mono-tech text-amber-400 font-semibold">{pinCount} Pins</span>
            </div>
            <input
              type="range"
              min={4}
              max={40}
              step={2}
              value={pinCount}
              onChange={(e) => handlePinCountChange(Number(e.target.value))}
              className="w-full accent-amber-500"
            />
          </div>

          <div className="max-h-56 overflow-y-auto rounded-xl studio-inset p-2.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {pins.slice(0, pinCount).map((pin, idx) => (
              <div key={idx} className="flex items-center gap-1.5 rounded-lg studio-elevated px-2 py-1">
                <span className="font-mono-tech opacity-65 w-6">#{idx + 1}</span>
                <input
                  type="text"
                  maxLength={8}
                  value={pin.name}
                  onChange={(e) =>
                    setPins((prev) =>
                      prev.map((p, i) => (i === idx ? { ...p, name: e.target.value.toUpperCase() } : p))
                    )
                  }
                  className="w-20 rounded studio-inset px-1.5 py-0.5 font-mono-tech text-[var(--accent-primary)]"
                />
                <select
                  value={pin.role}
                  onChange={(e) =>
                    setPins((prev) =>
                      prev.map((p, i) =>
                        i === idx ? { ...p, role: e.target.value as CustomIcPinSpec['role'] } : p
                      )
                    )
                  }
                  className="flex-1 rounded studio-inset px-1 py-0.5 text-[11px]"
                >
                  {PIN_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3.5 py-1.5 rounded-lg studio-elevated text-xs">
            Cancel
          </button>
          <button type="submit" className="px-4 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" /> Place Custom IC
          </button>
        </div>
      </form>
    </div>
  );
};

/* ================= 3. SAVE SUB-CIRCUIT MODULE MODAL ================= */

interface SaveModuleModalProps {
  open: boolean;
  components: BreadboardComponent[];
  wires: Wire[];
  solderBridges: SolderBridge[];
  netLabels: NetLabel[];
  onSaveModule: (mod: CustomModuleDefinition) => void;
  onClose: () => void;
}

export const SaveModuleModal: React.FC<SaveModuleModalProps> = ({
  open,
  components,
  wires,
  solderBridges,
  netLabels,
  onSaveModule,
  onClose,
}) => {
  const [name, setName] = useState('555 Clock Block');
  const [description, setDescription] = useState('Reusable circuit block');
  const [selectedIds, setSelectedIds] = useState<string[]>(() => components.map((c) => c.id));

  if (!open) return null;

  const boardComps = components.filter((c) => !c.anchorHole.startsWith('ws:'));
  const activeSet = new Set(
    selectedIds.length > 0 ? selectedIds : boardComps.map((c) => c.id)
  );

  const toggle = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = boardComps.filter((c) => activeSet.has(c.id));
    if (chosen.length === 0) return;

    const coords = chosen
      .map((c) => ({ comp: c, p: parseHoleId(c.anchorHole) }))
      .filter((x): x is { comp: BreadboardComponent; p: NonNullable<ReturnType<typeof parseHoleId>> } => Boolean(x.p));
    if (coords.length === 0) return;

    const baseCol = Math.min(...coords.map((x) => x.p.colIndex ?? 0));
    const baseRow = Math.min(...coords.map((x) => x.p.row));
    const includedHoles = new Set<string>();
    chosen.forEach((c) => c.pinHoles.forEach((h) => includedHoles.add(h)));

    const modComps = coords.map((x, idx) => ({
      relId: `m${idx}`,
      type: x.comp.type,
      dCol: (x.p.colIndex ?? 0) - baseCol,
      dRow: x.p.row - baseRow,
      props: { ...x.comp.props },
    }));

    const modWires = wires
      .filter((w) => includedHoles.has(w.fromHole) && includedHoles.has(w.toHole))
      .map((w) => {
        const p1 = parseHoleId(w.fromHole);
        const p2 = parseHoleId(w.toHole);
        if (!p1 || !p2) return null;
        return {
          fromDCol: (p1.colIndex ?? 0) - baseCol,
          fromDRow: p1.row - baseRow,
          toDCol: (p2.colIndex ?? 0) - baseCol,
          toDRow: p2.row - baseRow,
          color: w.color,
          layer: w.layer,
          wireStyle: w.wireStyle,
          routingStyle: w.routingStyle,
          wireGaugeMm: w.wireGaugeMm,
          label: w.label,
        };
      })
      .filter((w): w is NonNullable<typeof w> => Boolean(w));

    const modBridges = solderBridges
      .filter((sb) => includedHoles.has(sb.fromHole) && includedHoles.has(sb.toHole))
      .map((sb) => {
        const p1 = parseHoleId(sb.fromHole);
        const p2 = parseHoleId(sb.toHole);
        if (!p1 || !p2) return null;
        return {
          fromDCol: (p1.colIndex ?? 0) - baseCol,
          fromDRow: p1.row - baseRow,
          toDCol: (p2.colIndex ?? 0) - baseCol,
          toDRow: p2.row - baseRow,
        };
      })
      .filter((b): b is NonNullable<typeof b> => Boolean(b));

    const modLabels = netLabels
      .filter((nl) => includedHoles.has(nl.holeId))
      .map((nl) => {
        const p = parseHoleId(nl.holeId);
        if (!p) return null;
        return {
          dCol: (p.colIndex ?? 0) - baseCol,
          dRow: p.row - baseRow,
          name: nl.name,
        };
      })
      .filter((l): l is NonNullable<typeof l> => Boolean(l));

    onSaveModule({
      id: `mod_${Date.now()}`,
      name: name.trim() || 'Custom Block',
      description: description.trim() || `${chosen.length} parts`,
      createdAt: new Date().toISOString(),
      components: modComps,
      wires: modWires,
      bridges: modBridges,
      labels: modLabels,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm p-0 sm:p-4">
      <form
        onSubmit={handleSave}
        className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl studio-surface shadow-2xl overflow-hidden max-h-[85dvh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-subtle)]">
          <h2 className="font-display text-base font-semibold">Save Reusable Sub-Circuit Module</h2>
          <button type="button" onClick={onClose} className="p-1.5 rounded-xl hover:bg-slate-500/15">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
          <label className="block">
            <span className="block opacity-75 mb-1">Module Name</span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg studio-elevated px-2.5 py-1.5"
            />
          </label>
          <label className="block">
            <span className="block opacity-75 mb-1">Description</span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg studio-elevated px-2.5 py-1.5"
            />
          </label>
          <div className="space-y-1 max-h-44 overflow-y-auto rounded-xl studio-inset p-2.5">
            {boardComps.length === 0 ? (
              <div className="opacity-65 text-center py-3">Place components on the board first.</div>
            ) : (
              boardComps.map((c) => (
                <label key={c.id} className="flex items-center gap-2 py-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={activeSet.has(c.id)}
                    onChange={() => toggle(c.id)}
                    className="accent-amber-500"
                  />
                  <span className="font-medium">{COMPONENT_CATALOG[c.type].shortName}</span>
                  <span className="font-mono-tech text-[10px] opacity-65 ml-auto">{c.anchorHole}</span>
                </label>
              ))
            )}
          </div>
        </div>
        <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-3 py-1.5 rounded-lg studio-elevated text-xs">Cancel</button>
          <button type="submit" disabled={boardComps.length === 0} className="px-4 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold disabled:opacity-40">
            Save to My Modules
          </button>
        </div>
      </form>
    </div>
  );
};
