import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Download,
  FileJson,
  Keyboard,
  Languages,
  LayoutPanelLeft,
  Monitor,
  Palette,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { tr } from '../data/i18n';
import { circuitHaptics, HapticIntensity, StudioHapticPrefs } from '../engine/haptics';
import { circuitAudio, StudioAudioPrefs } from '../engine/soundEffects';
import {
  ACCENT_SWATCHES,
  ColorThemeConfig,
  DEFAULT_KEYBINDINGS,
  DEFAULT_STUDIO_PROFILE,
  GridSnapPrecision,
  KeyActionId,
  normalizeStudioProfile,
  PRO_THEME_PACKS,
  ProThemePack,
  StudioProfile,
  UiDensityMode,
  UiStyleMode,
} from '../types/studio';

interface ThemeCustomizerModalProps {
  open: boolean;
  profile: StudioProfile;
  onUpdateProfile: (patch: Partial<StudioProfile>) => void;
  onSaveCameraPreset: (name: string) => void;
  onApplyCameraPreset: (presetId: string) => void;
  onClose: () => void;
}

type SettingsSection =
  | 'appearance'
  | 'workbench'
  | 'tokens'
  | 'engine'
  | 'audio'
  | 'shortcuts'
  | 'profiles';

const KEY_LABELS: Array<{ id: KeyActionId; label: string; labelAr: string }> = [
  { id: 'select', label: 'Select Tool', labelAr: 'أداة التحديد' },
  { id: 'wire', label: 'Wire Routing', labelAr: 'توصيل الأسلاك' },
  { id: 'solder', label: 'Solder Iron', labelAr: 'مكواة اللحام' },
  { id: 'trackCut', label: 'Track Cutter', labelAr: 'قاطع المسار' },
  { id: 'flipBoard', label: 'Flip Board (Top/Bot)', labelAr: 'قلب البوردة' },
  { id: 'label', label: 'Net Label', labelAr: 'تسمية الشبكة' },
  { id: 'rotate', label: 'Rotate 90°', labelAr: 'تدوير 90°' },
  { id: 'delete', label: 'Delete Item', labelAr: 'حذف العنصر' },
  { id: 'simulate', label: 'Run / Pause Sim', labelAr: 'تشغيل / إيقاف المحاكاة' },
  { id: 'stepClock', label: 'Step Clock', labelAr: 'خطوة واحدة' },
  { id: 'fit', label: 'Fit Camera', labelAr: 'ملاءمة الكاميرا' },
];

const COLOR_SLOTS: Array<{
  key: keyof Omit<ColorThemeConfig, 'ledGlowScale'>;
  tokenKey: string;
  label: string;
  labelAr: string;
}> = [
  { key: 'accentHex', tokenKey: 'workbench.accent', label: 'UI Accent', labelAr: 'اللون المميز' },
  { key: 'chromeFrameHex', tokenKey: 'chrome.frameBackground', label: 'Chrome / Window Frame', labelAr: 'إطار كروم / النافذة' },
  { key: 'canvasBgHex', tokenKey: 'workbench.background', label: 'App Canvas', labelAr: 'خلفية النافذة' },
  { key: 'panelBgHex', tokenKey: 'sideBar.background', label: 'Panel Surface', labelAr: 'خلفية الألواح' },
  { key: 'borderHex', tokenKey: 'panel.border', label: 'Hairline Borders', labelAr: 'حدود الألواح' },
  { key: 'viewportBgHex', tokenKey: 'viewport3d.background', label: '3D Viewport Bg', labelAr: 'خلفية المشهد 3D' },
  { key: 'breadboardBodyHex', tokenKey: 'hardware.breadboard', label: 'Breadboard Shell', labelAr: 'جسم البريدبورد' },
  { key: 'railPlusHex', tokenKey: 'hardware.railPlus', label: '+VCC Rail Line', labelAr: 'خط الموجب +VCC' },
  { key: 'railMinusHex', tokenKey: 'hardware.railMinus', label: '-GND Rail Line', labelAr: 'خط السالب -GND' },
  { key: 'signalHighHex', tokenKey: 'signal.high', label: 'Logic HIGH', labelAr: 'إشارة HIGH' },
  { key: 'signalLowHex', tokenKey: 'signal.low', label: 'Logic LOW', labelAr: 'إشارة LOW' },
];

function SettingToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative w-10 h-5 rounded-full transition-colors border shrink-0 ${
        checked
          ? 'studio-accent-btn border-transparent'
          : 'studio-inset border-[var(--border-subtle)]'
      }`}
    >
      <span
        className={`block w-3.5 h-3.5 rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0.5 rtl:-translate-x-0.5'
        }`}
      />
    </button>
  );
}

export const ThemeCustomizerModal: React.FC<ThemeCustomizerModalProps> = ({
  open,
  profile,
  onUpdateProfile,
  onSaveCameraPreset,
  onApplyCameraPreset,
  onClose,
}) => {
  const [activeSection, setActiveSection] = useState<SettingsSection>('appearance');
  const [packFamilyFilter, setPackFamilyFilter] = useState<'all' | ProThemePack['family']>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [capturingKey, setCapturingKey] = useState<KeyActionId | null>(null);
  const [camName, setCamName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [audioPrefs, setAudioPrefs] = useState<StudioAudioPrefs>(() => circuitAudio.getPrefs());
  const [hapticPrefs, setHapticPrefs] = useState<StudioHapticPrefs>(() => circuitHaptics.getPrefs());
  const fileRef = useRef<HTMLInputElement | null>(null);

  const updateAudioPrefs = (patch: Partial<StudioAudioPrefs>) => {
    setAudioPrefs(circuitAudio.setPrefs(patch));
  };

  const updateHapticPrefs = (patch: Partial<StudioHapticPrefs>) => {
    const next = circuitHaptics.setPrefs(patch);
    setHapticPrefs(next);
    if (next.enabled && (patch.enabled === true || patch.intensity !== undefined)) {
      circuitHaptics.testPulse();
    }
  };

  const lang = profile.lang;
  const isAr = lang === 'ar';

  const navItems: Array<{
    id: SettingsSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    keywords: string;
  }> = [
    {
      id: 'appearance',
      label: tr(lang, 'appearanceTab'),
      icon: Palette,
      keywords: 'theme dark light vscode windows chrome mica accent density language',
    },
    {
      id: 'workbench',
      label: tr(lang, 'workbenchTab'),
      icon: LayoutPanelLeft,
      keywords: 'activity bar sidebar left right chrome tabs layout',
    },
    {
      id: 'tokens',
      label: tr(lang, 'tokensTab'),
      icon: Sliders,
      keywords: 'color hex token accent panel chrome frame border breadboard rail led glow',
    },
    {
      id: 'engine',
      label: tr(lang, 'engineTab'),
      icon: Camera,
      keywords: '3d xray shadow ambient snap camera preset',
    },
    {
      id: 'audio',
      label: tr(lang, 'audioTab'),
      icon: Volume2,
      keywords: 'sound audio volume mute buzzer haptic vibration tone sfx',
    },
    {
      id: 'shortcuts',
      label: tr(lang, 'shortcutsTab'),
      icon: Keyboard,
      keywords: 'keyboard shortcut keybinding key rotate wire solder',
    },
    {
      id: 'profiles',
      label: tr(lang, 'profilesTab'),
      icon: FileJson,
      keywords: 'json export import backup profile settings reset',
    },
  ];

  const q = searchQuery.trim().toLowerCase();

  const filteredPacks = useMemo(() => {
    return PRO_THEME_PACKS.filter((p) => {
      if (packFamilyFilter !== 'all' && p.family !== packFamilyFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameAr.includes(q) ||
        p.family.toLowerCase().includes(q)
      );
    });
  }, [packFamilyFilter, q]);

  const filteredSlots = useMemo(() => {
    if (!q) return COLOR_SLOTS;
    return COLOR_SLOTS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.labelAr.includes(q) ||
        s.tokenKey.toLowerCase().includes(q)
    );
  }, [q]);

  const filteredKeys = useMemo(() => {
    if (!q) return KEY_LABELS;
    return KEY_LABELS.filter(
      (k) =>
        k.label.toLowerCase().includes(q) ||
        k.labelAr.includes(q) ||
        profile.keybindings[k.id].toLowerCase().includes(q)
    );
  }, [q, profile.keybindings]);

  if (!open) return null;

  const notify = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2600);
  };

  const applyThemePack = (pack: ProThemePack) => {
    onUpdateProfile({
      theme: pack.baseTheme,
      chromePresetId: pack.id,
      uiStyle: pack.recommendedStyle,
      accentColor: pack.colors.accentHex,
      customColors: { ...pack.colors },
    });
    notify(isAr ? `تم تفعيل ثيم ${pack.nameAr}` : `Applied ${pack.name}`);
  };

  const setColorSlot = (key: keyof Omit<ColorThemeConfig, 'ledGlowScale'>, value: string) => {
    const clean = value.startsWith('#') ? value : `#${value}`;
    const nextCustom = { ...profile.customColors, [key]: clean };
    onUpdateProfile({
      customColors: nextCustom,
      accentColor: key === 'accentHex' ? clean : profile.accentColor,
    });
  };

  const applyAccentSwatch = (hex: string) => {
    onUpdateProfile({
      accentColor: hex,
      customColors: { ...profile.customColors, accentHex: hex },
    });
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'circuitforge_settings.json';
    a.click();
    URL.revokeObjectURL(url);
    notify(isAr ? 'تم تصدير settings.json' : 'Exported circuitforge_settings.json');
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(profile, null, 2));
      notify(isAr ? 'تم نسخ settings.json' : 'Copied settings.json to clipboard');
    } catch {
      notify(isAr ? 'تعذر النسخ التلقائي' : 'Clipboard copy unavailable');
    }
  };

  const handleImport = async (file: File) => {
    try {
      const txt = await file.text();
      onUpdateProfile(normalizeStudioProfile(JSON.parse(txt)));
      notify(isAr ? 'تم استيراد ملف الإعدادات' : 'Imported profile settings.json');
    } catch {
      notify(isAr ? 'ملف JSON غير صالح' : 'Invalid JSON settings file');
    }
  };

  const handleDeleteCameraPreset = (presetId: string) => {
    if (profile.cameraPresets.length <= 1) return;
    onUpdateProfile({
      cameraPresets: profile.cameraPresets.filter((c) => c.id !== presetId),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-5xl h-[92dvh] sm:h-[84dvh] max-h-[820px] studio-surface studio-mica-surface border border-[var(--border-subtle)] studio-ui-radius-lg shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* ===== WINDOWS 11 / CHROME / VS CODE SETTINGS TITLEBAR ===== */}
        <header className="h-12 shrink-0 studio-inset border-b border-[var(--border-subtle)] px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Settings className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <h2 className="font-display text-sm font-semibold truncate">
              {tr(lang, 'settingsStudio')}
            </h2>
            <span className="hidden md:inline text-[11px] opacity-60 font-mono-tech whitespace-nowrap">
              · {profile.uiStyle.toUpperCase()} · {profile.chromePresetId}
            </span>
          </div>

          {/* VS Code / Windows 11 Settings Search */}
          <div className="flex-1 max-w-md relative hidden sm:block">
            <Search className="w-3.5 h-3.5 opacity-55 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr(lang, 'searchSettings')}
              className="w-full h-8 ps-8 pe-7 text-xs studio-surface border border-[var(--border-subtle)] studio-ui-radius-sm focus:outline-none focus:border-[var(--accent-primary)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 -translate-y-1/2 end-2 opacity-60 hover:opacity-100"
                aria-label="Clear settings search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {statusMsg && (
              <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-emerald-500 font-medium">
                <Check className="w-3.5 h-3.5" />
                {statusMsg}
              </span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="h-8 w-8 studio-ui-radius-sm flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-slate-500/15"
              aria-label={tr(lang, 'close')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mobile Search Bar */}
        <div className="sm:hidden px-3 py-2 border-b border-[var(--border-subtle)] studio-inset">
          <div className="relative">
            <Search className="w-3.5 h-3.5 opacity-55 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr(lang, 'searchSettings')}
              className="w-full h-8 ps-8 pe-7 text-xs studio-surface border border-[var(--border-subtle)] studio-ui-radius-sm focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>
        </div>

        {/* ===== TWO-PANE SETTINGS BODY (Win11 / VS Code Navigation + Detail View) ===== */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
          {/* Left Navigation Rail */}
          <aside className="md:w-56 shrink-0 studio-inset border-b md:border-b-0 md:border-e border-[var(--border-subtle)] p-2 flex md:flex-col justify-between gap-2 overflow-x-auto md:overflow-y-auto no-scrollbar">
            <nav className="flex md:flex-col gap-1 min-w-0">
              {navItems.map(({ id, label, icon: Icon }) => {
                const isActive = activeSection === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveSection(id)}
                    className={`relative px-3 py-2 studio-ui-radius-sm text-xs font-medium flex items-center gap-2.5 whitespace-nowrap shrink-0 transition-colors ${
                      isActive
                        ? 'studio-surface font-semibold shadow-sm border border-[var(--border-subtle)]'
                        : 'opacity-75 hover:opacity-100 hover:bg-slate-500/10 border border-transparent'
                    }`}
                  >
                    {isActive && (
                      <span
                        className="hidden md:block absolute start-0 top-1.5 bottom-1.5 w-[3px] rounded-full"
                        style={{ backgroundColor: profile.customColors.accentHex }}
                      />
                    )}
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="hidden md:block pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  onUpdateProfile(DEFAULT_STUDIO_PROFILE);
                  notify(isAr ? 'تمت استعادة الإعدادات الافتراضية' : 'Restored default settings');
                }}
                className="w-full px-3 py-2 studio-ui-radius-sm text-xs font-medium text-rose-500 hover:bg-rose-500/10 flex items-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{tr(lang, 'resetStudio')}</span>
              </button>
            </div>
          </aside>

          {/* Right Settings Content Area */}
          <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs">
            {/* ==================== APPEARANCE & THEMES ==================== */}
            {(activeSection === 'appearance' || q.length > 0) && (
              <section className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold">
                      {tr(lang, 'appearanceTab')}
                    </h3>
                    <p className="text-[11px] opacity-65 mt-0.5">
                      {isAr
                        ? 'اختر نمط Chrome أو Windows 11 أو VS Code مع معاينة فورية للنافذة'
                        : 'Customize Chrome tabs, Windows 11 Mica acrylic, and VS Code color packs'}
                    </p>
                  </div>
                </div>

                {/* Live Mini Desktop/Browser Window Preview */}
                <div className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] opacity-75">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5" />
                      {tr(lang, 'livePreview')}
                    </span>
                    <span className="font-mono-tech tabular-nums">
                      {profile.uiStyle} · {profile.uiDensity} · {profile.customColors.accentHex}
                    </span>
                  </div>

                  {/* Mini Shell Preview */}
                  <div
                    dir="ltr"
                    className="overflow-hidden border shadow-md"
                    style={{
                      backgroundColor: profile.customColors.canvasBgHex,
                      borderColor: profile.customColors.borderHex,
                      borderRadius:
                        profile.uiStyle === 'vscode'
                          ? '6px'
                          : profile.uiStyle === 'windows11'
                          ? '10px'
                          : '14px',
                    }}
                  >
                    {/* Mini Chrome / Win11 Titlebar */}
                    <div
                      className="h-7 px-2.5 flex items-center justify-between border-b"
                      style={{
                        backgroundColor:
                          profile.customColors.chromeFrameHex || profile.customColors.canvasBgHex,
                        borderColor: profile.customColors.borderHex,
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                        <div
                          className={`ms-2 px-2.5 py-0.5 text-[10px] font-medium border border-b-0 ${
                            profile.uiStyle === 'chrome' ? 'rounded-t-lg' : 'rounded-t-md'
                          }`}
                          style={{
                            backgroundColor: profile.customColors.panelBgHex,
                            borderColor: profile.customColors.borderHex,
                          }}
                        >
                          Studio · 3D Lab
                        </div>
                      </div>
                      <div
                        className={`h-4 w-28 border opacity-75 ${
                          profile.uiStyle === 'chrome' ? 'rounded-full' : 'rounded'
                        }`}
                        style={{
                          backgroundColor: profile.customColors.panelBgHex,
                          borderColor: profile.customColors.borderHex,
                        }}
                      />
                    </div>

                    {profile.uiStyle === 'chrome' && (
                      <div
                        className="h-6 px-2.5 flex items-center gap-2 border-b"
                        style={{
                          backgroundColor: profile.customColors.panelBgHex,
                          borderColor: profile.customColors.borderHex,
                        }}
                      >
                        <div
                          className="flex-1 h-4 rounded-full border px-2 flex items-center text-[8px] font-mono-tech opacity-75"
                          style={{
                            backgroundColor: profile.customColors.canvasBgHex,
                            borderColor: profile.customColors.borderHex,
                          }}
                        >
                          circuitforge.studio/studio/3d
                        </div>
                      </div>
                    )}

                    {/* Mini Body: Activity Bar + Canvas + Inspector */}
                    <div className="h-24 flex">
                      {profile.workbench.showActivityBar && profile.uiStyle !== 'chrome' && (
                        <div
                          className="w-6 border-r flex flex-col items-center py-2 gap-1.5"
                          style={{
                            backgroundColor: profile.customColors.panelBgHex,
                            borderColor: profile.customColors.borderHex,
                          }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-sm"
                            style={{ backgroundColor: profile.customColors.accentHex }}
                          />
                          <span className="w-2.5 h-2.5 rounded-sm bg-slate-500/40" />
                          <span className="w-2.5 h-2.5 rounded-sm bg-slate-500/40" />
                        </div>
                      )}
                      <div
                        className="flex-1 flex items-center justify-center p-2"
                        style={{ backgroundColor: profile.customColors.viewportBgHex }}
                      >
                        <div
                          className="w-36 h-12 rounded border flex items-center justify-between px-2.5 shadow-sm"
                          style={{
                            backgroundColor: profile.customColors.breadboardBodyHex,
                            borderColor: profile.customColors.borderHex,
                          }}
                        >
                          <span
                            className="w-10 h-1.5 rounded-full"
                            style={{ backgroundColor: profile.customColors.railPlusHex }}
                          />
                          <span
                            className="w-4 h-4 rounded-full"
                            style={{ backgroundColor: profile.customColors.signalHighHex }}
                          />
                          <span
                            className="w-10 h-1.5 rounded-full"
                            style={{ backgroundColor: profile.customColors.railMinusHex }}
                          />
                        </div>
                      </div>
                      <div
                        className="w-20 border-l p-2 flex flex-col justify-between"
                        style={{
                          backgroundColor: profile.customColors.panelBgHex,
                          borderColor: profile.customColors.borderHex,
                        }}
                      >
                        <div className="space-y-1">
                          <div className="h-2 w-12 rounded bg-slate-500/30" />
                          <div className="h-2 w-10 rounded bg-slate-500/20" />
                        </div>
                        <div
                          className="h-4 rounded text-[8px] font-bold flex items-center justify-center text-white"
                          style={{ backgroundColor: profile.customColors.accentHex }}
                        >
                          RUN
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Interface Style + Density + Language */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  {/* Style Mode */}
                  <div className="studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md p-3 space-y-2">
                    <div className="font-semibold text-[11px] opacity-85">{tr(lang, 'surfaceStyle')}</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['vscode', 'VS Code'],
                          ['windows11', 'Win 11'],
                          ['chrome', 'Chrome'],
                        ] as Array<[UiStyleMode, string]>
                      ).map(([mode, lbl]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => onUpdateProfile({ uiStyle: mode })}
                          className={`py-1.5 px-1.5 studio-ui-radius-sm text-[11px] font-medium transition-colors ${
                            profile.uiStyle === mode
                              ? 'studio-accent-btn font-semibold'
                              : 'studio-surface border border-[var(--border-subtle)] hover:opacity-100 opacity-85'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Density */}
                  <div className="studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md p-3 space-y-2">
                    <div className="font-semibold text-[11px] opacity-85">{tr(lang, 'uiDensity')}</div>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          ['compact', tr(lang, 'compactDensity')],
                          ['standard', tr(lang, 'standardDensity')],
                          ['comfortable', tr(lang, 'comfortableDensity')],
                        ] as Array<[UiDensityMode, string]>
                      ).map(([d, lbl]) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => onUpdateProfile({ uiDensity: d })}
                          className={`py-1.5 px-1.5 studio-ui-radius-sm text-[11px] font-medium transition-colors truncate ${
                            profile.uiDensity === d
                              ? 'studio-accent-btn font-semibold'
                              : 'studio-surface border border-[var(--border-subtle)] hover:opacity-100 opacity-85'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Language */}
                  <div className="studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md p-3 space-y-2">
                    <div className="font-semibold text-[11px] opacity-85 flex items-center gap-1.5">
                      <Languages className="w-3.5 h-3.5" />
                      {tr(lang, 'languageLabel')}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => onUpdateProfile({ lang: 'en' })}
                        className={`py-1.5 studio-ui-radius-sm text-[11px] font-semibold ${
                          profile.lang === 'en'
                            ? 'studio-accent-btn'
                            : 'studio-surface border border-[var(--border-subtle)]'
                        }`}
                      >
                        English (LTR)
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateProfile({ lang: 'ar' })}
                        className={`py-1.5 studio-ui-radius-sm text-[11px] font-semibold ${
                          profile.lang === 'ar'
                            ? 'studio-accent-btn'
                            : 'studio-surface border border-[var(--border-subtle)]'
                        }`}
                      >
                        العربية (RTL)
                      </button>
                    </div>
                  </div>
                </div>

                {/* Curated Chrome / Win11 / VS Code Theme Packs */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-xs">{tr(lang, 'themePacks')}</div>
                    <div className="flex flex-wrap items-center gap-1 studio-inset p-0.5 rounded-md border border-[var(--border-subtle)]">
                      {(
                        [
                          ['all', isAr ? 'الكل' : 'All'],
                          ['Google Chrome', 'Google Chrome'],
                          ['VS Code', 'VS Code'],
                          ['Windows 11', 'Windows 11'],
                        ] as const
                      ).map(([famKey, famLabel]) => (
                        <button
                          key={famKey}
                          type="button"
                          onClick={() => setPackFamilyFilter(famKey)}
                          className={`px-2 py-0.5 rounded text-[10.5px] font-medium transition-colors ${
                            packFamilyFilter === famKey
                              ? 'studio-accent-btn font-semibold'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        >
                          {famLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {filteredPacks.map((pack) => {
                      const isSel = profile.chromePresetId === pack.id;
                      return (
                        <button
                          key={pack.id}
                          type="button"
                          onClick={() => applyThemePack(pack)}
                          className={`p-2.5 studio-ui-radius-md border text-start transition-all ${
                            isSel
                              ? 'border-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)] studio-elevated'
                              : 'studio-surface border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/50'
                          }`}
                        >
                          {/* Chrome-style mini dual-tone theme swatch */}
                          <div
                            className="h-11 rounded border mb-2 overflow-hidden flex flex-col"
                            style={{
                              backgroundColor: pack.colors.chromeFrameHex || pack.colors.canvasBgHex,
                              borderColor: pack.colors.borderHex,
                            }}
                          >
                            <div className="h-4 px-1.5 flex items-end gap-1">
                              <span
                                className="h-2.5 w-10 rounded-t-md"
                                style={{ backgroundColor: pack.colors.panelBgHex }}
                              />
                              <span
                                className="h-1.5 w-1.5 rounded-full ms-auto mb-1"
                                style={{ backgroundColor: pack.colors.accentHex }}
                              />
                            </div>
                            <div
                              className="flex-1 flex items-center px-1.5 gap-1.5"
                              style={{ backgroundColor: pack.colors.panelBgHex }}
                            >
                              <span
                                className="h-2 w-6 rounded-full"
                                style={{ backgroundColor: pack.colors.accentHex }}
                              />
                              <span
                                className="h-2 w-4 rounded-sm opacity-60"
                                style={{ backgroundColor: pack.colors.signalHighHex }}
                              />
                            </div>
                          </div>

                          <div className="font-semibold text-[11.5px] truncate">
                            {isAr ? pack.nameAr : pack.name}
                          </div>
                          <div className="text-[10px] opacity-65 truncate mt-0.5">
                            {pack.family} · {pack.isLight ? (isAr ? 'فاتح' : 'Light') : isAr ? 'داكن' : 'Dark'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Chrome Quick Accent Swatches */}
                <div className="studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md p-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-semibold text-xs">{tr(lang, 'quickAccents')}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_SWATCHES.map((sw) => {
                      const active = profile.customColors.accentHex.toLowerCase() === sw.hex.toLowerCase();
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          title={sw.name}
                          onClick={() => applyAccentSwatch(sw.hex)}
                          className={`w-6 h-6 rounded-full border-2 transition-transform ${
                            active ? 'scale-110 border-white ring-2 ring-[var(--accent-primary)]' : 'border-transparent'
                          }`}
                          style={{ backgroundColor: sw.hex }}
                        />
                      );
                    })}
                    <label
                      className="flex items-center gap-1.5 px-2 py-1 studio-surface border border-[var(--border-subtle)] studio-ui-radius-sm cursor-pointer"
                      title="Custom Accent Hex"
                    >
                      <input
                        type="color"
                        value={profile.customColors.accentHex}
                        onChange={(e) => applyAccentSwatch(e.target.value)}
                        className="w-4 h-4 rounded border-0 p-0 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono-tech text-[10px]">{profile.customColors.accentHex}</span>
                    </label>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== WORKBENCH LAYOUT (VS CODE / CHROME) ==================== */}
            {(activeSection === 'workbench' || q.length > 0) && (
              <section className="space-y-3 pt-2 border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
                <h3 className="font-display text-base font-semibold">{tr(lang, 'workbenchTab')}</h3>
                <div className="divide-y divide-[var(--border-subtle)] studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md">
                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold">{tr(lang, 'activityBarOpt')}</div>
                      <div className="text-[11px] opacity-65">workbench.activityBar.visible</div>
                    </div>
                    <SettingToggle
                      label={tr(lang, 'activityBarOpt')}
                      checked={profile.workbench.showActivityBar}
                      onChange={(val) =>
                        onUpdateProfile({
                          workbench: { ...profile.workbench, showActivityBar: val },
                        })
                      }
                    />
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold">{tr(lang, 'sidebarSideOpt')}</div>
                      <div className="text-[11px] opacity-65">workbench.sideBar.location</div>
                    </div>
                    <div className="flex items-center gap-1 studio-inset p-0.5 studio-ui-radius-sm border border-[var(--border-subtle)]">
                      {(['left', 'right'] as const).map((side) => (
                        <button
                          key={side}
                          type="button"
                          onClick={() =>
                            onUpdateProfile({
                              workbench: { ...profile.workbench, sidebarSide: side },
                            })
                          }
                          className={`px-3 py-1 studio-ui-radius-sm text-[11px] font-medium ${
                            profile.workbench.sidebarSide === side
                              ? 'studio-accent-btn font-semibold'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        >
                          {side === 'left' ? tr(lang, 'leftSide') : tr(lang, 'rightSide')}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold">{tr(lang, 'titlebarOpt')}</div>
                      <div className="text-[11px] opacity-65">window.titleBarStyle</div>
                    </div>
                    <div className="flex items-center gap-1 studio-inset p-0.5 studio-ui-radius-sm border border-[var(--border-subtle)]">
                      {(
                        [
                          ['chrome-tabs', tr(lang, 'chromeTabsOpt')],
                          ['minimal', tr(lang, 'minimalBarOpt')],
                        ] as const
                      ).map(([styleVal, lbl]) => (
                        <button
                          key={styleVal}
                          type="button"
                          onClick={() =>
                            onUpdateProfile({
                              workbench: { ...profile.workbench, titlebarStyle: styleVal },
                            })
                          }
                          className={`px-3 py-1 studio-ui-radius-sm text-[11px] font-medium whitespace-nowrap ${
                            profile.workbench.titlebarStyle === styleVal
                              ? 'studio-accent-btn font-semibold'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== COLOR TOKENS ==================== */}
            {(activeSection === 'tokens' || q.length > 0) && (
              <section className="space-y-3 pt-2 border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-base font-semibold">{tr(lang, 'tokensTab')}</h3>
                    <div className="text-[11px] opacity-65 font-mono-tech">workbench.colorCustomizations</div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredSlots.map(({ key, tokenKey, label, labelAr }) => (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-sm px-3 py-2"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[11.5px] truncate">{isAr ? labelAr : label}</div>
                        <div className="font-mono-tech text-[10px] opacity-55 truncate">{tokenKey}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <input
                          type="text"
                          value={profile.customColors[key] ?? profile.customColors.canvasBgHex}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^#[0-9A-Fa-f]{6}$/.test(val)) setColorSlot(key, val);
                          }}
                          aria-label={`${label} hex`}
                          className="w-20 h-6 px-1.5 font-mono-tech text-[10.5px] studio-surface border border-[var(--border-subtle)] studio-ui-radius-sm"
                        />
                        <input
                          type="color"
                          value={profile.customColors[key] ?? profile.customColors.canvasBgHex}
                          onChange={(e) => setColorSlot(key, e.target.value)}
                          className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                          aria-label={`${label} color picker`}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* ==================== 3D VIEWPORT & CAMERA ==================== */}
            {(activeSection === 'engine' || q.length > 0) && (
              <section className="space-y-4 pt-2 border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
                <h3 className="font-display text-base font-semibold">{tr(lang, 'engineTab')}</h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md p-3.5">
                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium">{tr(lang, 'xrayOpacity')}</span>
                      <span className="font-mono-tech tabular-nums">{Math.round(profile.viewport.xrayOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0.25}
                      max={1}
                      step={0.05}
                      value={profile.viewport.xrayOpacity}
                      onChange={(e) =>
                        onUpdateProfile({
                          viewport: { ...profile.viewport, xrayOpacity: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-[var(--accent-primary)]"
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="flex justify-between">
                      <span className="font-medium">{tr(lang, 'ambientLight')}</span>
                      <span className="font-mono-tech tabular-nums">{profile.viewport.ambientIntensity.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={1.8}
                      step={0.05}
                      value={profile.viewport.ambientIntensity}
                      onChange={(e) =>
                        onUpdateProfile({
                          viewport: { ...profile.viewport, ambientIntensity: Number(e.target.value) },
                        })
                      }
                      className="w-full accent-[var(--accent-primary)]"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium block">{tr(lang, 'shadowQuality')}</span>
                    <select
                      value={profile.viewport.shadowQuality}
                      onChange={(e) =>
                        onUpdateProfile({
                          viewport: {
                            ...profile.viewport,
                            shadowQuality: e.target.value as StudioProfile['viewport']['shadowQuality'],
                          },
                        })
                      }
                      className="w-full h-8 rounded studio-surface border border-[var(--border-subtle)] px-2 text-xs"
                    >
                      <option value="off">Off</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High (2K PCF)</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="font-medium block">{tr(lang, 'gridSnap')}</span>
                    <select
                      value={profile.viewport.snapPrecision}
                      onChange={(e) =>
                        onUpdateProfile({
                          viewport: {
                            ...profile.viewport,
                            snapPrecision: e.target.value as GridSnapPrecision,
                          },
                        })
                      }
                      className="w-full h-8 rounded studio-surface border border-[var(--border-subtle)] px-2 text-xs"
                    >
                      <option value="2.54mm">2.54 mm (0.1&quot; Standard DIP)</option>
                      <option value="1.27mm">1.27 mm (Half-Pitch)</option>
                      <option value="free">Free Placement</option>
                    </select>
                  </label>
                </div>

                {/* Camera Presets */}
                <div className="studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      {tr(lang, 'cameraPresets')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={camName}
                        onChange={(e) => setCamName(e.target.value)}
                        placeholder={isAr ? 'اسم الزاوية...' : 'Angle name...'}
                        className="w-36 h-7 studio-surface border border-[var(--border-subtle)] studio-ui-radius-sm px-2 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onSaveCameraPreset(camName || `Angle ${profile.cameraPresets.length + 1}`);
                          setCamName('');
                          notify(isAr ? 'تم حفظ زاوية الكاميرا' : 'Saved camera angle');
                        }}
                        className="h-7 px-2.5 studio-ui-radius-sm studio-accent-btn text-[11px] font-semibold"
                      >
                        {tr(lang, 'save')}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {profile.cameraPresets.map((cp) => (
                      <div
                        key={cp.id}
                        className="flex items-center studio-surface border border-[var(--border-subtle)] studio-ui-radius-sm overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onApplyCameraPreset(cp.id);
                            onClose();
                          }}
                          className="px-2.5 py-1 text-[11px] hover:bg-slate-500/10"
                        >
                          {cp.name}
                        </button>
                        {profile.cameraPresets.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCameraPreset(cp.id)}
                            className="px-1.5 py-1 opacity-50 hover:opacity-100 hover:text-rose-500 border-s border-[var(--border-subtle)]"
                            aria-label={`Remove ${cp.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}

            {/* ==================== SOUND & HAPTICS ==================== */}
            {(activeSection === 'audio' || q.length > 0) && (
              <section className="space-y-4 pt-2 border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
                <div>
                  <h3 className="font-display text-base font-semibold flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span>{tr(lang, 'audioTab')}</span>
                  </h3>
                  <p className="text-[11px] opacity-65 mt-0.5">
                    {isAr
                      ? 'تحكم في المؤثرات الصوتية للدائرة، مستوى الصوت، نغمة الجرس، والاهتزاز اللمسي'
                      : 'Configure Web Audio sound effects, master volume, buzzer tone mode, and haptic feedback'}
                  </p>
                </div>

                <div className="divide-y divide-[var(--border-subtle)] studio-elevated border border-[var(--border-subtle)] studio-ui-radius-md">
                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold">{tr(lang, 'soundEffects')}</div>
                      <div className="text-[11px] opacity-65">
                        {isAr
                          ? 'أصوات تركيب القطع، نقرات المفاتيح، توصيل الأسلاك، وإنذار القصر'
                          : 'Component insertion clicks, switch snaps, wire connection pops, and short-circuit alert'}
                      </div>
                    </div>
                    <SettingToggle
                      label={tr(lang, 'soundEffects')}
                      checked={audioPrefs.enabled}
                      onChange={(val) => updateAudioPrefs({ enabled: val })}
                    />
                  </div>

                  <div className="px-4 py-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {isAr ? 'مستوى الصوت العام' : 'Master Volume'}
                      </span>
                      <span className="font-mono-tech tabular-nums text-[var(--accent-primary)] font-semibold">
                        {Math.round(audioPrefs.volume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(audioPrefs.volume * 100)}
                      onChange={(e) =>
                        updateAudioPrefs({
                          enabled: Number(e.target.value) > 0 ? true : audioPrefs.enabled,
                          volume: Number(e.target.value) / 100,
                        })
                      }
                      className="w-full accent-[var(--accent-primary)]"
                    />
                  </div>

                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold">
                        {isAr ? 'وضع صوت الجرس النشط (Buzzer)' : 'Active Buzzer Tone Mode'}
                      </div>
                      <div className="text-[11px] opacity-65">audio.buzzerMode</div>
                    </div>
                    <div className="flex items-center gap-1 studio-inset p-0.5 studio-ui-radius-sm border border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => updateAudioPrefs({ buzzerContinuousMode: true })}
                        className={`px-3 py-1 studio-ui-radius-sm text-[11px] font-medium whitespace-nowrap ${
                          audioPrefs.buzzerContinuousMode
                            ? 'studio-accent-btn font-semibold'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        {tr(lang, 'buzzerContinuous')}
                      </button>
                      <button
                        type="button"
                        onClick={() => updateAudioPrefs({ buzzerContinuousMode: false })}
                        className={`px-3 py-1 studio-ui-radius-sm text-[11px] font-medium whitespace-nowrap ${
                          !audioPrefs.buzzerContinuousMode
                            ? 'studio-accent-btn font-semibold'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        {tr(lang, 'buzzerPulsed')}
                      </button>
                    </div>
                  </div>

                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[11.5px]">
                      {isAr ? 'معاينة الأصوات' : 'Preview Sound Effects'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => circuitAudio.playComponentSnap()}
                        className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-medium"
                      >
                        {isAr ? 'نقرة قطعة' : 'Component Click'}
                      </button>
                      <button
                        type="button"
                        onClick={() => circuitAudio.playSwitchToggle(true)}
                        className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-medium"
                      >
                        {isAr ? 'تبديل مفتاح' : 'Switch Toggle'}
                      </button>
                      <button
                        type="button"
                        onClick={() => circuitAudio.playWirePop()}
                        className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-medium"
                      >
                        {isAr ? 'توصيل سلك' : 'Wire Pop'}
                      </button>
                      <button
                        type="button"
                        onClick={() => circuitAudio.playShortCircuitWarning()}
                        className="px-2.5 py-1 studio-ui-radius-sm studio-surface border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 text-[11px] font-medium"
                      >
                        {isAr ? 'إنذار قصر' : 'Short Warning'}
                      </button>
                    </div>
                  </div>

                  <div className="px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-semibold">{tr(lang, 'hapticFeedback')}</div>
                      <div className="text-[11px] opacity-65">
                        {circuitHaptics.isSupported()
                          ? 'navigator.vibrate'
                          : tr(lang, 'hapticUnsupported')}
                      </div>
                    </div>
                    <SettingToggle
                      label={tr(lang, 'hapticFeedback')}
                      checked={hapticPrefs.enabled}
                      onChange={(val) => updateHapticPrefs({ enabled: val })}
                    />
                  </div>

                  <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-4">
                    <span className="font-semibold">{tr(lang, 'hapticIntensity')}</span>
                    <div className="flex items-center gap-1 studio-inset p-0.5 studio-ui-radius-sm border border-[var(--border-subtle)]">
                      {(['subtle', 'normal', 'strong'] as HapticIntensity[]).map((level) => (
                        <button
                          key={level}
                          type="button"
                          disabled={!hapticPrefs.enabled}
                          onClick={() => updateHapticPrefs({ intensity: level })}
                          className={`px-3 py-1 studio-ui-radius-sm text-[11px] font-medium capitalize disabled:opacity-40 ${
                            hapticPrefs.intensity === level
                              ? 'studio-accent-btn font-semibold'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                        >
                          {level}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* ==================== KEYBOARD SHORTCUTS (VS CODE TABLE) ==================== */}
            {(activeSection === 'shortcuts' || q.length > 0) && (
              <section className="space-y-3 pt-2 border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-base font-semibold">{tr(lang, 'shortcutsTab')}</h3>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateProfile({ keybindings: { ...DEFAULT_KEYBINDINGS } });
                      notify(isAr ? 'تمت استعادة الاختصارات' : 'Reset shortcuts to defaults');
                    }}
                    className="text-[11px] opacity-75 hover:opacity-100 underline"
                  >
                    {tr(lang, 'resetStudio')}
                  </button>
                </div>

                <div className="border border-[var(--border-subtle)] studio-ui-radius-md overflow-hidden studio-elevated">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead className="studio-inset border-b border-[var(--border-subtle)] text-[11px] opacity-75">
                      <tr>
                        <th className="py-2 px-3 text-start font-semibold">{isAr ? 'الأمر' : 'Command'}</th>
                        <th className="py-2 px-3 text-end font-semibold">{isAr ? 'المفتاح' : 'Keybinding'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredKeys.map(({ id, label, labelAr }) => (
                        <tr key={id} className="hover:bg-slate-500/5">
                          <td className="py-2 px-3 font-medium">{isAr ? labelAr : label}</td>
                          <td className="py-2 px-3 text-end">
                            <button
                              type="button"
                              onKeyDown={(e) => {
                                if (capturingKey !== id) return;
                                e.preventDefault();
                                e.stopPropagation();
                                const keyLabel =
                                  e.code === 'Space'
                                    ? 'Space'
                                    : e.key.length === 1
                                    ? e.key.toUpperCase()
                                    : e.key;
                                onUpdateProfile({
                                  keybindings: { ...profile.keybindings, [id]: keyLabel },
                                });
                                setCapturingKey(null);
                              }}
                              onClick={() => setCapturingKey(id)}
                              className={`px-2 py-1 studio-ui-radius-sm font-mono-tech text-[11px] border ${
                                capturingKey === id
                                  ? 'border-amber-400 bg-amber-500/15 text-amber-400'
                                  : 'studio-surface border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                              }`}
                            >
                              {capturingKey === id ? tr(lang, 'pressKeyPrompt') : profile.keybindings[id]}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ==================== PROFILES & SETTINGS.JSON ==================== */}
            {(activeSection === 'profiles' || q.length > 0) && (
              <section className="space-y-3 pt-2 border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
                <h3 className="font-display text-base font-semibold">{tr(lang, 'profilesTab')}</h3>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyJson}
                    className="px-3 py-1.5 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] flex items-center gap-1.5 font-medium"
                  >
                    <Copy className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    {tr(lang, 'copyJson')}
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="px-3 py-1.5 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] flex items-center gap-1.5 font-medium"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-500" />
                    {tr(lang, 'exportProfile')}
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="px-3 py-1.5 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] flex items-center gap-1.5 font-medium"
                  >
                    <Upload className="w-3.5 h-3.5 text-amber-500" />
                    {tr(lang, 'importProfile')}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleImport(f);
                    }}
                  />
                </div>
                <pre
                  dir="ltr"
                  className="p-3 studio-inset border border-[var(--border-subtle)] studio-ui-radius-md font-mono-tech text-[11px] max-h-56 overflow-auto leading-relaxed"
                >
                  {JSON.stringify(
                    {
                      theme: profile.chromePresetId,
                      uiStyle: profile.uiStyle,
                      uiDensity: profile.uiDensity,
                      workbench: profile.workbench,
                      colorCustomizations: profile.customColors,
                      keybindings: profile.keybindings,
                    },
                    null,
                    2
                  )}
                </pre>
              </section>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
