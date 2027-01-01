import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  HardDriveDownload,
  Keyboard,
  Languages,
  LayoutPanelLeft,
  Loader2,
  Monitor,
  Moon,
  Palette,
  Play,
  RotateCcw,
  Search,
  Settings,
  Sliders,
  Sun,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { Maro2DCharacter, type MaroEmotion } from './maro/Maro2DCharacter';
import { tr } from '../data/i18n';
import { circuitHaptics, HapticIntensity, StudioHapticPrefs } from '../engine/haptics';
import { circuitAudio, StudioAudioPrefs } from '../engine/soundEffects';
import {
  getAvailableVoices,
  getVoicePackSpec,
  installVoicePack,
  loadInstalledVoicePacks,
  MARO_MASRI_REACTIONS,
  resolveVoiceForPack,
  speakWithPack,
  uninstallVoicePack,
  VOICE_PACK_CATALOG,
  VoicePackId,
} from '../engine/maroVoice';
import {
  ACCENT_SWATCHES,
  CAT_LIGHT_THEME_COLORS,
  CAT_THEME_COLORS,
  ColorThemeConfig,
  DEFAULT_KEYBINDINGS,
  DEFAULT_STUDIO_PROFILE,
  GridSnapPrecision,
  isLightColor,
  KeyActionId,
  MaroCorner,
  MaroSizeMode,
  MaroStyleId,
  normalizeStudioProfile,
  StudioProfile,
  UiDensityMode,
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
  | 'maro'
  | 'workbench'
  | 'tokens'
  | 'engine'
  | 'audio'
  | 'shortcuts'
  | 'profiles';

const MARO_STYLE_OPTIONS: Array<{
  id: MaroStyleId;
  nameAr: string;
  nameEn: string;
  descAr: string;
  descEn: string;
}> = [
  {
    id: 'classic',
    nameAr: 'روبوت القط 3D',
    nameEn: '3D Robot Cat',
    descAr: 'النموذج ثلاثي الأبعاد الأصلي بتفاصيله الكاملة ودوائره الزجاجية المضيئة',
    descEn: 'Original full-detail 3D robot cat with illuminated glass circuits',
  },
  {
    id: 'tech',
    nameAr: 'روبوت القط 2D',
    nameEn: '2D Robot Cat',
    descAr: 'النموذج ثنائي الأبعاد الأصلي برسومه الدقيقة وتفاصيله الكاملة دون تعديل',
    descEn: 'Original full-detail 2D robot cat illustration with crisp circuits',
  },
];

const MARO_GLOW_SWATCHES: Array<{ hex: string; labelAr: string; labelEn: string }> = [
  { hex: '#1FD2E7', labelAr: 'سماوي القط', labelEn: 'Cat Cyan' },
  { hex: '#65D4E6', labelAr: 'ثلجي', labelEn: 'Ice Cyan' },
  { hex: '#2DD4BF', labelAr: 'فيروزي', labelEn: 'Teal' },
  { hex: '#0EBBE1', labelAr: 'أزرق كهربائي', labelEn: 'Electric' },
  { hex: '#A2BCC3', labelAr: 'فضي ضبابي', labelEn: 'Silver' },
  { hex: '', labelAr: 'لون الموقع', labelEn: 'Site Accent' },
];

const MARO_SEARCH_INDEX =
  'maro robot cat 2d 3d guide animated avatar voice assistant language pack masri egyptian arabic speed pitch مارو روبوت قط ثنائي ثلاثي الأبعاد مرشد صوت حزم لغات مصرية عامية سرعة نبرة';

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
  const [searchQuery, setSearchQuery] = useState('');
  const [capturingKey, setCapturingKey] = useState<KeyActionId | null>(null);
  const [camName, setCamName] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [audioPrefs, setAudioPrefs] = useState<StudioAudioPrefs>(() => circuitAudio.getPrefs());
  const [hapticPrefs, setHapticPrefs] = useState<StudioHapticPrefs>(() => circuitHaptics.getPrefs());
  const [installedPacks, setInstalledPacks] = useState<VoicePackId[]>(() => loadInstalledVoicePacks());
  const [installingPackId, setInstallingPackId] = useState<VoicePackId | null>(null);
  const [testingPackId, setTestingPackId] = useState<VoicePackId | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>(() => getAvailableVoices());
  const [previewEmotion, setPreviewEmotion] = useState<MaroEmotion>('celebrate');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const refresh = () => setAvailableVoices(getAvailableVoices());
    refresh();
    window.speechSynthesis.addEventListener?.('voiceschanged', refresh);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', refresh);
    };
  }, [open]);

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
      id: 'maro',
      label: isAr ? 'مارو والأنيميشن والصوت' : 'Maro, Animations & Voice',
      icon: Bot,
      keywords: MARO_SEARCH_INDEX,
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
      label: isAr ? 'الصوت وحزم اللغات' : 'Sound & Voice Packs',
      icon: Volume2,
      keywords: 'sound audio volume mute buzzer haptic vibration tone sfx voice pack language masri egyptian arabic حزم الصوت مصرية لغة',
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
  const showMaroSection =
    activeSection === 'maro' ||
    (q.length > 0 && q.split(/\s+/).every((token) => MARO_SEARCH_INDEX.includes(token)));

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

  const isCurrentlyLight = isLightColor(profile.customColors.panelBgHex);

  const applyColorMode = (mode: 'dark' | 'light') => {
    const base = mode === 'light' ? CAT_LIGHT_THEME_COLORS : CAT_THEME_COLORS;
    const keptAccent = profile.customColors.accentHex || profile.accentColor || base.accentHex;
    onUpdateProfile({
      theme: 'maro-cat',
      chromePresetId: 'maro-cat',
      uiStyle: 'maro',
      accentColor: keptAccent,
      customColors: {
        ...profile.customColors,
        chromeFrameHex: base.chromeFrameHex,
        panelBgHex: base.panelBgHex,
        canvasBgHex: base.canvasBgHex,
        borderHex: base.borderHex,
        viewportBgHex: base.viewportBgHex,
        gridLineHex: base.gridLineHex,
        breadboardBodyHex: base.breadboardBodyHex,
        accentHex: keptAccent,
      },
    });
    notify(
      mode === 'light'
        ? isAr ? 'تم تفعيل الوضع المضيء مع الحفاظ على ألوانك' : 'Switched to Light Mode (accent preserved)'
        : isAr ? 'تم تفعيل الوضع الداكن مع الحفاظ على ألوانك' : 'Switched to Dark Mode (accent preserved)'
    );
  };

  const resetColorsToDefault = () => {
    const palette = isCurrentlyLight ? CAT_LIGHT_THEME_COLORS : CAT_THEME_COLORS;
    onUpdateProfile({
      theme: 'maro-cat',
      chromePresetId: 'maro-cat',
      uiStyle: 'maro',
      accentColor: palette.accentHex,
      customColors: { ...palette },
      maro: { ...profile.maro, accentHex: palette.accentHex },
    });
    notify(isAr ? 'تمت استعادة الألوان الافتراضية' : 'Default colors restored');
  };

  const setColorSlot = (key: keyof Omit<ColorThemeConfig, 'ledGlowScale'>, value: string) => {
    const clean = value.startsWith('#') ? value : `#${value}`;
    const nextCustom = { ...profile.customColors, [key]: clean };
    onUpdateProfile({
      customColors: nextCustom,
      accentColor: key === 'accentHex' ? clean : profile.accentColor,
      maro: key === 'accentHex' ? { ...profile.maro, accentHex: clean } : profile.maro,
    });
  };

  const applyAccentSwatch = (hex: string) => {
    onUpdateProfile({
      accentColor: hex,
      customColors: { ...profile.customColors, accentHex: hex },
      maro: { ...profile.maro, accentHex: hex },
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
              · {profile.customColors.accentHex}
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
            {/* ==================== APPEARANCE & COLOR CUSTOMIZATION ==================== */}
            {(activeSection === 'appearance' || q.length > 0) && (
              <section className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold">
                      {isAr ? 'ألوان الموقع وتخصيصها' : 'Site Colors & Customization'}
                    </h3>
                    <p className="text-[11px] opacity-65 mt-0.5">
                      {isAr
                        ? 'ألوان مستخرجة من شعار وجه القط مع تحكم كامل في كل لون من ألوان الواجهة.'
                        : 'Extracted from the cat-face logo with full control over every interface color.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={resetColorsToDefault}
                    className="h-8 px-3 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[11px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isAr ? 'استعادة ألوان القط' : 'Reset Cat Colors'}</span>
                  </button>
                </div>

                {/* Dark / Light Mode Segmented Switcher */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl studio-inset border border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => applyColorMode('dark')}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                      !isCurrentlyLight
                        ? 'studio-accent-btn shadow-sm'
                        : 'opacity-75 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                    <span>{isAr ? 'الوضع الداكن' : 'Dark Mode'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => applyColorMode('light')}
                    className={`h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                      isCurrentlyLight
                        ? 'studio-accent-btn shadow-sm'
                        : 'opacity-75 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                    <span>{isAr ? 'الوضع المضيء' : 'Light Mode'}</span>
                  </button>
                </div>

                {/* Live Mini Preview */}
                <div className="studio-inset border border-[var(--border-subtle)] studio-ui-radius-lg p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] opacity-75">
                    <span className="font-semibold flex items-center gap-1.5">
                      <Monitor className="w-3.5 h-3.5" />
                      {tr(lang, 'livePreview')}
                    </span>
                    <span className="font-mono-tech tabular-nums">
                      {profile.uiDensity} · {profile.customColors.accentHex}
                    </span>
                  </div>

                  <div
                    dir="ltr"
                    className="overflow-hidden border rounded-xl shadow-md"
                    style={{
                      backgroundColor: profile.customColors.canvasBgHex,
                      borderColor: profile.customColors.borderHex,
                      boxShadow: `0 12px 28px -12px ${profile.customColors.accentHex}55`,
                    }}
                  >
                    <div
                      className="h-7 px-2.5 flex items-center justify-between border-b"
                      style={{
                        backgroundColor:
                          profile.customColors.chromeFrameHex || profile.customColors.canvasBgHex,
                        borderColor: profile.customColors.borderHex,
                      }}
                    >
                      <div className="flex items-center gap-1.5">
                        <img
                          src="/cat-face-logo.png"
                          alt=""
                          className="maro-logo-themed-sm w-4 h-4 object-contain"
                        />
                        <div
                          className="ms-1 px-2.5 py-0.5 text-[10px] font-medium rounded-t-md border border-b-0"
                          style={{
                            backgroundColor: profile.customColors.panelBgHex,
                            borderColor: profile.customColors.borderHex,
                          }}
                        >
                          Studio · 3D Lab
                        </div>
                      </div>
                      <div
                        className="h-3.5 w-24 rounded-full border opacity-75"
                        style={{
                          backgroundColor: profile.customColors.panelBgHex,
                          borderColor: profile.customColors.borderHex,
                        }}
                      />
                    </div>

                    <div className="h-24 flex">
                      {profile.workbench.showActivityBar && (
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
                          className="h-4 text-[8px] font-bold flex items-center justify-center rounded-full px-2 text-[#080A0D]"
                          style={{
                            background: `linear-gradient(135deg, ${profile.customColors.accentHex} 0%, var(--maro-secondary) 100%)`,
                          }}
                        >
                          Launch
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Density + Language */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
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

                {/* Quick Accent Swatches */}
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

                {/* Direct Full Color Customization Grid */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs">
                      {isAr ? 'تخصيص جميع الألوان' : 'Customize All Colors'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('tokens')}
                      className="text-[11px] font-medium text-[var(--accent-primary)] hover:underline"
                    >
                      {isAr ? 'عرض رموز الألوان' : 'View Color Tokens'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {COLOR_SLOTS.map(({ key, tokenKey, label, labelAr }) => (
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

                {/* Voice Language Packs also surfaced right inside the Sound tab */}
                {(() => {
                  const maro = { ...DEFAULT_STUDIO_PROFILE.maro, ...(profile?.maro ?? {}) };
                  const activePackId: VoicePackId = maro.voicePackId ?? 'ar-EG-masri';
                  const activePack = getVoicePackSpec(activePackId);
                  const voiceRate = maro.voiceRate ?? activePack.defaultRate;
                  const voicePitch = maro.voicePitch ?? activePack.defaultPitch;
                  const matchingVoices = availableVoices.filter((v) =>
                    v.lang.toLowerCase().startsWith(activePack.fallbackLangPrefix)
                  );
                  const speechSupported =
                    typeof window !== 'undefined' && 'speechSynthesis' in window;

                  const handleInstallPack = async (packId: VoicePackId) => {
                    setInstallingPackId(packId);
                    try {
                      const res = await installVoicePack(packId);
                      setInstalledPacks(res.installed);
                      const spec = getVoicePackSpec(packId);
                      onUpdateProfile({
                        maro: {
                          ...maro,
                          voicePackId: packId,
                          voiceRate: spec.defaultRate,
                          voicePitch: spec.defaultPitch,
                          selectedVoiceName: '',
                        },
                      });
                      notify(
                        isAr
                          ? res.isNativeMatch
                            ? `تم تثبيت حزمة ${spec.nameAr} (صوت أصلي متوفر)`
                            : `تم تثبيت حزمة ${spec.nameAr} مع قاموس النطق`
                          : `Installed ${spec.nameEn}`
                      );
                    } finally {
                      setInstallingPackId(null);
                    }
                  };

                  const handleUninstallPack = (packId: VoicePackId) => {
                    const next = uninstallVoicePack(packId);
                    setInstalledPacks(next);
                    if (activePackId === packId) {
                      const fallback = getVoicePackSpec(next[0]);
                      onUpdateProfile({
                        maro: {
                          ...maro,
                          voicePackId: fallback.id,
                          voiceRate: fallback.defaultRate,
                          voicePitch: fallback.defaultPitch,
                          selectedVoiceName: '',
                        },
                      });
                    }
                    notify(isAr ? 'تم حذف الحزمة الصوتية' : 'Voice pack removed');
                  };

                  const handleTestPack = (packId: VoicePackId) => {
                    const spec = getVoicePackSpec(packId);
                    setTestingPackId(packId);
                    const ok = speakWithPack(isAr ? spec.sampleAr : spec.sampleEn, {
                      packId,
                      rate: packId === activePackId ? voiceRate : spec.defaultRate,
                      pitch: packId === activePackId ? voicePitch : spec.defaultPitch,
                      voiceName: packId === activePackId ? maro.selectedVoiceName : undefined,
                      onEnd: () => setTestingPackId(null),
                      onError: () => setTestingPackId(null),
                    });
                    if (!ok) {
                      setTestingPackId(null);
                      notify(
                        isAr
                          ? 'المتصفح لا يدعم النطق الصوتي مباشرة'
                          : 'Speech synthesis is not supported in this browser'
                      );
                    }
                  };

                  return (
                    <div className="p-3.5 studio-inset border border-[var(--border-subtle)] studio-ui-radius-md space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Languages className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold">
                              {isAr ? 'حزم اللغات الصوتية والنطق المصري لمارو' : 'Maro Voice Language Packs'}
                            </div>
                            <div className="text-[10.5px] opacity-65">
                              {isAr
                                ? 'ثبّت اللهجة التي تريدها واضبط سرعة ونبرة صوت مارو'
                                : 'Install language packs and tune Maro voice speed & pitch'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[var(--border-subtle)] studio-surface tabular-nums">
                            {installedPacks.length}/{VOICE_PACK_CATALOG.length}{' '}
                            {isAr ? 'مثبّتة' : 'installed'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleTestPack(activePackId)}
                            className="px-2.5 py-1 studio-ui-radius-sm text-[11px] font-bold flex items-center gap-1.5 transition hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-fg)',
                            }}
                          >
                            {testingPackId === activePackId ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            <span>{isAr ? 'اختبار الصوت' : 'Test Voice'}</span>
                          </button>
                        </div>
                      </div>

                      {!speechSupported && (
                        <div className="p-2 studio-ui-radius-sm border border-amber-500/40 bg-amber-500/10 text-[10.5px] text-amber-400">
                          {isAr
                            ? 'تنبيه: متصفحك الحالي لا يدعم Web Speech API، يمكنك تثبيت الحزم لاستخدامها في Chrome أو Edge.'
                            : 'Web Speech API is unavailable in this browser. Installed packs will work in Chrome or Edge.'}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-2">
                        {VOICE_PACK_CATALOG.map((pack) => {
                          const isInstalled = installedPacks.includes(pack.id);
                          const isActive = activePackId === pack.id;
                          const isInstalling = installingPackId === pack.id;
                          const isTesting = testingPackId === pack.id;
                          const resolved = resolveVoiceForPack(
                            pack,
                            isActive ? maro.selectedVoiceName : undefined,
                            availableVoices
                          );

                          return (
                            <div
                              key={pack.id}
                              className={`p-2.5 studio-ui-radius-sm border transition flex flex-wrap items-center justify-between gap-2.5 ${
                                isActive
                                  ? 'border-[var(--accent-primary)] studio-surface shadow-sm'
                                  : 'border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/45'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                <span className="text-lg leading-none mt-0.5 shrink-0">{pack.flag}</span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold">
                                      {isAr ? pack.nameAr : pack.nameEn}
                                    </span>
                                    <span className="text-[9.5px] font-mono opacity-60 px-1.5 py-0.5 rounded border border-[var(--border-subtle)]">
                                      {pack.code} · {pack.approxKb}KB
                                    </span>
                                    {isActive && (
                                      <span
                                        className="text-[9.5px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1"
                                        style={{
                                          backgroundColor: 'var(--accent-primary)',
                                          color: 'var(--accent-fg)',
                                        }}
                                      >
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        {isAr ? 'نشطة' : 'Active'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10.5px] opacity-70 mt-0.5 leading-snug">
                                    {isAr ? pack.descAr : pack.descEn}
                                  </div>
                                  <div className="text-[10px] mt-1 flex flex-wrap items-center gap-2">
                                    {isInstalled ? (
                                      resolved.isNativeMatch ? (
                                        <span className="text-emerald-400 font-medium">
                                          ✓ {isAr ? 'صوت أصلي متوفر:' : 'Native voice:'}{' '}
                                          {resolved.voice?.name}
                                        </span>
                                      ) : resolved.voice ? (
                                        <span className="text-amber-400 font-medium">
                                          {isAr ? 'صوت بديل:' : 'Fallback voice:'} {resolved.voice.name}
                                        </span>
                                      ) : (
                                        <span className="opacity-55">
                                          {isAr ? 'تم تثبيت قاموس النطق المحلي' : 'Local lexicon installed'}
                                        </span>
                                      )
                                    ) : (
                                      <span className="opacity-55">
                                        {isAr ? 'غير مثبّتة' : 'Not installed'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {!isInstalled ? (
                                  <button
                                    type="button"
                                    disabled={isInstalling}
                                    onClick={() => handleInstallPack(pack.id)}
                                    className="px-2.5 py-1.5 studio-ui-radius-sm text-[11px] font-bold flex items-center gap-1.5 transition hover:opacity-90 disabled:opacity-60"
                                    style={{
                                      backgroundColor: 'var(--accent-primary)',
                                      color: 'var(--accent-fg)',
                                    }}
                                  >
                                    {isInstalling ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <HardDriveDownload className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isAr ? 'تثبيت' : 'Install'}</span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleTestPack(pack.id)}
                                      className="px-2 py-1.5 studio-ui-radius-sm text-[10.5px] font-medium border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/60 flex items-center gap-1 transition"
                                    >
                                      {isTesting ? (
                                        <Loader2 className="w-3 h-3 animate-spin text-[var(--accent-primary)]" />
                                      ) : (
                                        <Play className="w-3 h-3 text-[var(--accent-primary)]" />
                                      )}
                                      <span>{isAr ? 'تجربة' : 'Play'}</span>
                                    </button>
                                    {!isActive && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onUpdateProfile({
                                            maro: {
                                              ...maro,
                                              voicePackId: pack.id,
                                              voiceRate: pack.defaultRate,
                                              voicePitch: pack.defaultPitch,
                                              selectedVoiceName: '',
                                            },
                                          });
                                          notify(isAr ? `تم تفعيل ${pack.nameAr}` : `Activated ${pack.nameEn}`);
                                        }}
                                        className="px-2.5 py-1.5 studio-ui-radius-sm text-[10.5px] font-bold border border-[var(--accent-primary)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/10 transition"
                                      >
                                        {isAr ? 'تفعيل' : 'Use'}
                                      </button>
                                    )}
                                    {installedPacks.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleUninstallPack(pack.id)}
                                        title={isAr ? 'حذف الحزمة' : 'Uninstall pack'}
                                        className="p-1.5 studio-ui-radius-sm border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 transition"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="sm:col-span-2 block space-y-1">
                          <span className="text-[11px] font-semibold opacity-85">
                            {isAr ? 'اختيار صوت محدد من الجهاز (اختياري)' : 'System Voice Override (optional)'}
                          </span>
                          <select
                            value={maro.selectedVoiceName ?? ''}
                            onChange={(e) =>
                              onUpdateProfile({
                                maro: { ...maro, selectedVoiceName: e.target.value },
                              })
                            }
                            className="w-full px-2.5 py-1.5 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] text-[11px] outline-none focus:border-[var(--accent-primary)]"
                          >
                            <option value="">
                              {isAr ? 'تلقائي (أفضل صوت مصري / طبيعي متوفر)' : 'Auto (Best native/neural match)'}
                            </option>
                            {matchingVoices.map((v) => (
                              <option key={`${v.name}-${v.lang}`} value={v.name}>
                                {v.name} ({v.lang})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold opacity-85">
                              {isAr ? 'سرعة النطق' : 'Speech Speed'}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                              {voiceRate.toFixed(2)}×
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.75}
                            max={1.35}
                            step={0.01}
                            value={voiceRate}
                            onChange={(e) =>
                              onUpdateProfile({
                                maro: { ...maro, voiceRate: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-[var(--accent-primary)]"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold opacity-85">
                              {isAr ? 'نبرة الصوت' : 'Voice Pitch'}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                              {voicePitch.toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.8}
                            max={1.3}
                            step={0.01}
                            value={voicePitch}
                            onChange={(e) =>
                              onUpdateProfile({
                                maro: { ...maro, voicePitch: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-[var(--accent-primary)]"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })()}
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

            {/* ==================== MARO 3D GUIDE SETTINGS ==================== */}
            {showMaroSection && (() => {
              const maro = { ...DEFAULT_STUDIO_PROFILE.maro, ...(profile?.maro ?? {}) };
              return (
              <section className="space-y-5 pt-2 border-t border-[var(--border-subtle)] first:border-t-0 first:pt-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold flex items-center gap-2">
                      <Bot className="w-4 h-4 text-[var(--accent-primary)]" />
                      {isAr ? 'إعدادات المرشد التفاعلي «مارو»' : 'Maro 2D Guide Settings'}
                    </h3>
                    <p className="text-[11px] opacity-65 mt-0.5">
                      {isAr
                        ? 'اختر شخصية مارو المتحركة ثنائية الأبعاد، حجمها، مكانها، لونها المضيء، والصوت العربي.'
                        : 'Pick Maro’s animated 2D persona, size, screen corner, accent glow, and voice.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] opacity-75">
                      {isAr ? 'إظهار مارو' : 'Show Maro'}
                    </span>
                    <SettingToggle
                      checked={maro.enabled}
                      onChange={(enabled) =>
                        onUpdateProfile({ maro: { ...maro, enabled } })
                      }
                      label={isAr ? 'إظهار مارو' : 'Show Maro'}
                    />
                  </div>
                </div>

                {/* Interactive Live Animation Preview Stage */}
                {(() => {
                  const previewAccent = maro.accentHex || profile.accentColor || '#1FD2E7';
                  const activePackId: VoicePackId = maro.voicePackId ?? 'ar-EG-masri';
                  const activePack = getVoicePackSpec(activePackId);
                  const reactionButtons: Array<{
                    emotion: MaroEmotion;
                    labelAr: string;
                    labelEn: string;
                    color: string;
                    lineAr: string;
                    lineEn: string;
                  }> = [
                    {
                      emotion: 'idle',
                      labelAr: 'عادي',
                      labelEn: 'Idle',
                      color: '#64748B',
                      lineAr: 'أهلاً بيك يا هندسة! أنا جاهز نبدأ.',
                      lineEn: 'Hey builder! Ready to start.',
                    },
                    {
                      emotion: 'explain',
                      labelAr: 'شرح',
                      labelEn: 'Explain',
                      color: previewAccent,
                      lineAr: 'ركّز معايا، الصفوف الوسطى متصلة عرضياً بخمس نقاط.',
                      lineEn: 'Watch closely: middle rows connect in groups of five.',
                    },
                    {
                      emotion: 'think',
                      labelAr: 'تفكير',
                      labelEn: 'Think',
                      color: '#38BDF8',
                      lineAr: 'ثانية واحدة بفكرلك في أفضل توصيلة.',
                      lineEn: 'Give me a second to inspect this route.',
                    },
                    {
                      emotion: 'encourage',
                      labelAr: 'تشجيع',
                      labelEn: 'Encourage',
                      color: '#34D399',
                      lineAr: MARO_MASRI_REACTIONS['step-done'][0],
                      lineEn: 'Great job! Step completed smoothly.',
                    },
                    {
                      emotion: 'celebrate',
                      labelAr: 'احتفال وفوز',
                      labelEn: 'Celebrate',
                      color: '#1FD2E7',
                      lineAr: MARO_MASRI_REACTIONS['mission-complete'][0],
                      lineEn: 'Mission complete! Awesome engineering!',
                    },
                    {
                      emotion: 'proud',
                      labelAr: 'وسام فخر',
                      labelEn: 'Proud',
                      color: '#FACC15',
                      lineAr: MARO_MASRI_REACTIONS['badge-earned'][0],
                      lineEn: 'Congrats! You earned a new badge!',
                    },
                    {
                      emotion: 'fail',
                      labelAr: 'خطأ في التدريب',
                      labelEn: 'Fail',
                      color: '#F59E0B',
                      lineAr: MARO_MASRI_REACTIONS['wrong-spot'][0],
                      lineEn: 'Almost there! Try the highlighted holes.',
                    },
                    {
                      emotion: 'shock',
                      labelAr: 'شورت سيركت ⚡',
                      labelEn: 'Shock ⚡',
                      color: '#EF4444',
                      lineAr: MARO_MASRI_REACTIONS['short-circuit'][0],
                      lineEn: 'Short circuit detected! Disconnect power now.',
                    },
                  ];
                  const activeSpec =
                    reactionButtons.find((r) => r.emotion === previewEmotion) ?? reactionButtons[0];

                  return (
                    <div className="p-3.5 studio-inset border border-[var(--border-subtle)] studio-ui-radius-md space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold">
                            {isAr ? 'معاينة حركات وتفاعلات مارو مباشرة' : 'Live Maro Animation Preview'}
                          </div>
                          <div className="text-[10.5px] opacity-65">
                            {isAr
                              ? 'اضغط على أي موقف لمشاهدة الحركة وسماع رد مارو بالمصري فوراً'
                              : 'Tap any state to preview Maro’s reaction and Egyptian voice line'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx =
                              (reactionButtons.findIndex((r) => r.emotion === previewEmotion) + 1) %
                              reactionButtons.length;
                            const next = reactionButtons[nextIdx];
                            setPreviewEmotion(next.emotion);
                            speakWithPack(isAr ? next.lineAr : next.lineEn, {
                              packId: activePackId,
                              rate: maro.voiceRate ?? activePack.defaultRate,
                              pitch: maro.voicePitch ?? activePack.defaultPitch,
                              voiceName: maro.selectedVoiceName,
                              onStart: () => setTestingPackId(activePackId),
                              onEnd: () => setTestingPackId(null),
                              onError: () => setTestingPackId(null),
                            });
                          }}
                          className="px-2.5 py-1 studio-ui-radius-sm text-[10.5px] font-bold border border-[var(--accent-primary)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/10 transition"
                        >
                          {isAr ? 'تجربة الحركة التالية ↻' : 'Next Reaction ↻'}
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="relative w-36 h-36 shrink-0 rounded-2xl bg-[#0C0D11] border border-white/10 flex items-center justify-center p-2 overflow-visible shadow-inner">
                          <Maro2DCharacter
                            style={maro.style === 'tech' ? 'tech' : 'classic'}
                            emotion={previewEmotion}
                            accentHex={previewAccent}
                            isSpeaking={testingPackId === activePackId}
                          />
                        </div>

                        <div className="flex-1 w-full space-y-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {reactionButtons.map((btn) => {
                              const selected = previewEmotion === btn.emotion;
                              return (
                                <button
                                  key={btn.emotion}
                                  type="button"
                                  onClick={() => {
                                    setPreviewEmotion(btn.emotion);
                                    speakWithPack(isAr ? btn.lineAr : btn.lineEn, {
                                      packId: activePackId,
                                      rate: maro.voiceRate ?? activePack.defaultRate,
                                      pitch: maro.voicePitch ?? activePack.defaultPitch,
                                      voiceName: maro.selectedVoiceName,
                                      onStart: () => setTestingPackId(activePackId),
                                      onEnd: () => setTestingPackId(null),
                                      onError: () => setTestingPackId(null),
                                    });
                                  }}
                                  className={`px-2.5 py-1.5 studio-ui-radius-sm text-[11px] font-bold border transition ${
                                    selected
                                      ? 'text-[#0C0D11] border-transparent shadow-sm'
                                      : 'studio-surface border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/60'
                                  }`}
                                  style={
                                    selected
                                      ? { backgroundColor: btn.color }
                                      : undefined
                                  }
                                >
                                  {isAr ? btn.labelAr : btn.labelEn}
                                </button>
                              );
                            })}
                          </div>

                          <div
                            className="p-2.5 studio-ui-radius-sm border text-[11px] font-medium leading-relaxed"
                            style={{
                              borderColor: `${activeSpec.color}66`,
                              backgroundColor: `${activeSpec.color}18`,
                            }}
                          >
                            {isAr ? activeSpec.lineAr : activeSpec.lineEn}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Live 2D Animated Character Picker */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-semibold opacity-85">
                    {isAr ? 'اختر نموذج مارو (بدون أي تعديل أو قص)' : 'Choose Maro Robot (Unmodified Full Detail)'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {MARO_STYLE_OPTIONS.map((opt) => {
                      const active = (maro.style === 'tech' ? 'tech' : 'classic') === opt.id;
                      const previewAccent = maro.accentHex || profile.accentColor || '#1FD2E7';
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            onUpdateProfile({ maro: { ...maro, style: opt.id, enabled: true } });
                            notify(isAr ? `تم اختيار: ${opt.nameAr}` : `Selected ${opt.nameEn}`);
                          }}
                          className={`group text-start overflow-hidden studio-ui-radius-md border transition-all flex flex-col ${
                            active
                              ? 'border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/30 studio-surface shadow-md'
                              : 'border-[var(--border-subtle)] studio-inset hover:border-[var(--accent-primary)]/60'
                          }`}
                        >
                          <div className="relative h-36 w-full overflow-hidden flex items-center justify-center p-2 bg-[#0C0D11]">
                            <div className="w-28 h-28">
                              <Maro2DCharacter
                                style={opt.id}
                                emotion={active ? previewEmotion : 'idle'}
                                accentHex={previewAccent}
                              />
                            </div>
                            {active && (
                              <span className="absolute top-2 end-2 w-6 h-6 rounded-full studio-accent-btn flex items-center justify-center shadow">
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            )}
                          </div>
                          <div className="p-2.5 space-y-0.5">
                            <div className="text-xs font-bold">
                              {isAr ? opt.nameAr : opt.nameEn}
                            </div>
                            <div className="text-[10.5px] leading-snug opacity-70">
                              {isAr ? opt.descAr : opt.descEn}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Size & Screen Corner */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 studio-inset border border-[var(--border-subtle)] studio-ui-radius-md space-y-2">
                    <div className="text-[11px] font-semibold opacity-85">
                      {isAr ? 'حجم مارو' : 'Size'}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'sm', ar: 'صغير', en: 'Small' },
                          { id: 'md', ar: 'متوسط', en: 'Medium' },
                          { id: 'lg', ar: 'كبير', en: 'Large' },
                        ] as Array<{ id: MaroSizeMode; ar: string; en: string }>
                      ).map((sz) => (
                        <button
                          key={sz.id}
                          type="button"
                          onClick={() => onUpdateProfile({ maro: { ...maro, size: sz.id } })}
                          className={`py-1.5 studio-ui-radius-sm text-[11px] font-medium border transition ${
                            maro.size === sz.id
                              ? 'studio-accent-btn border-transparent'
                              : 'studio-surface border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                          }`}
                        >
                          {isAr ? sz.ar : sz.en}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 studio-inset border border-[var(--border-subtle)] studio-ui-radius-md space-y-2">
                    <div className="text-[11px] font-semibold opacity-85">
                      {isAr ? 'موضع الظهور على الشاشة' : 'Screen Corner'}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'bottom-start', ar: isAr ? 'أسفل اليمين' : 'Bottom Start', en: 'Bottom Left' },
                          { id: 'bottom-end', ar: isAr ? 'أسفل اليسار' : 'Bottom End', en: 'Bottom Right' },
                        ] as Array<{ id: MaroCorner; ar: string; en: string }>
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => onUpdateProfile({ maro: { ...maro, corner: pos.id } })}
                          className={`py-1.5 studio-ui-radius-sm text-[11px] font-medium border transition ${
                            maro.corner === pos.id
                              ? 'studio-accent-btn border-transparent'
                              : 'studio-surface border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                          }`}
                        >
                          {isAr ? pos.ar : pos.en}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Glow Accent Color */}
                <div className="p-3 studio-inset border border-[var(--border-subtle)] studio-ui-radius-md space-y-2">
                  <div className="text-[11px] font-semibold opacity-85">
                    {isAr ? 'لون إضاءة العيون والنواة' : 'Glow Accent Color'}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {MARO_GLOW_SWATCHES.map((sw) => {
                      const active = maro.accentHex === sw.hex;
                      const previewHex = sw.hex || profile.accentColor;
                      return (
                        <button
                          key={sw.hex || 'theme'}
                          type="button"
                          onClick={() => onUpdateProfile({ maro: { ...maro, accentHex: sw.hex } })}
                          className={`px-2.5 py-1.5 studio-ui-radius-sm border text-[11px] font-medium flex items-center gap-2 transition ${
                            active
                              ? 'border-[var(--accent-primary)] studio-surface shadow-sm'
                              : 'border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/60'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full shrink-0"
                            style={{ backgroundColor: previewHex, boxShadow: `0 0 6px ${previewHex}` }}
                          />
                          <span>{isAr ? sw.labelAr : sw.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Voice, Floating Hint & Reset Progress */}
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] studio-ui-radius-md overflow-hidden studio-inset">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        {isAr ? 'تفعيل الصوت العربي التلقائي' : 'Auto Arabic Voice'}
                      </div>
                      <div className="text-[10.5px] opacity-65">
                        {isAr ? 'يقرأ مارو الشرح والنصائح بصوته العربي تلقائياً' : 'Speak lessons and tips aloud'}
                      </div>
                    </div>
                    <SettingToggle
                      checked={maro.voiceEnabled}
                      onChange={(voiceEnabled) =>
                        onUpdateProfile({ maro: { ...maro, voiceEnabled } })
                      }
                      label={isAr ? 'تفعيل الصوت العربي' : 'Voice Enabled'}
                    />
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        {isAr ? 'إظهار رسالة التلميح العائمة' : 'Show Floating Hint'}
                      </div>
                      <div className="text-[10.5px] opacity-65">
                        {isAr ? 'شريط «اسأل مارو» الصغير أعلى الشخصية عند الإغلاق' : 'Small helper pill above avatar'}
                      </div>
                    </div>
                    <SettingToggle
                      checked={maro.showHint}
                      onChange={(showHint) =>
                        onUpdateProfile({ maro: { ...maro, showHint } })
                      }
                      label={isAr ? 'إظهار التلميح' : 'Show Hint'}
                    />
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold">
                        {isAr ? 'تقدم الجولة التعليمية' : 'Tour Progress'}
                      </div>
                      <div className="text-[10.5px] opacity-65">
                        {isAr ? 'إعادة تعيين الخطوات المكتملة للبدء من جديد' : 'Clear completed steps'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          localStorage.removeItem('maro_guide_progress_v1');
                        } catch {
                          // ignore
                        }
                        notify(isAr ? 'تمت إعادة تعيين تقدم مارو' : 'Maro progress reset');
                      }}
                      className="px-2.5 py-1.5 studio-ui-radius-sm text-[11px] font-medium border border-rose-500/40 text-rose-500 hover:bg-rose-500/10 flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{isAr ? 'إعادة تعيين' : 'Reset'}</span>
                    </button>
                  </div>
                </div>

                {/* Installable Voice Language Packs & Egyptian Pronunciation Tuning */}
                {(() => {
                  const activePackId: VoicePackId = maro.voicePackId ?? 'ar-EG-masri';
                  const activePack = getVoicePackSpec(activePackId);
                  const voiceRate = maro.voiceRate ?? activePack.defaultRate;
                  const voicePitch = maro.voicePitch ?? activePack.defaultPitch;
                  const matchingVoices = availableVoices.filter((v) =>
                    v.lang.toLowerCase().startsWith(activePack.fallbackLangPrefix)
                  );
                  const speechSupported =
                    typeof window !== 'undefined' && 'speechSynthesis' in window;

                  const handleInstallPack = async (packId: VoicePackId) => {
                    setInstallingPackId(packId);
                    try {
                      const res = await installVoicePack(packId);
                      setInstalledPacks(res.installed);
                      const spec = getVoicePackSpec(packId);
                      onUpdateProfile({
                        maro: {
                          ...maro,
                          voicePackId: packId,
                          voiceRate: spec.defaultRate,
                          voicePitch: spec.defaultPitch,
                          selectedVoiceName: '',
                        },
                      });
                      notify(
                        isAr
                          ? res.isNativeMatch
                            ? `تم تثبيت حزمة ${spec.nameAr} (صوت أصلي متوفر)`
                            : `تم تثبيت حزمة ${spec.nameAr} مع قاموس النطق`
                          : `Installed ${spec.nameEn}`
                      );
                    } finally {
                      setInstallingPackId(null);
                    }
                  };

                  const handleUninstallPack = (packId: VoicePackId) => {
                    const next = uninstallVoicePack(packId);
                    setInstalledPacks(next);
                    if (activePackId === packId) {
                      const fallback = getVoicePackSpec(next[0]);
                      onUpdateProfile({
                        maro: {
                          ...maro,
                          voicePackId: fallback.id,
                          voiceRate: fallback.defaultRate,
                          voicePitch: fallback.defaultPitch,
                          selectedVoiceName: '',
                        },
                      });
                    }
                    notify(isAr ? 'تم حذف الحزمة الصوتية' : 'Voice pack removed');
                  };

                  const handleTestPack = (packId: VoicePackId) => {
                    const spec = getVoicePackSpec(packId);
                    setTestingPackId(packId);
                    const ok = speakWithPack(isAr ? spec.sampleAr : spec.sampleEn, {
                      packId,
                      rate: packId === activePackId ? voiceRate : spec.defaultRate,
                      pitch: packId === activePackId ? voicePitch : spec.defaultPitch,
                      voiceName: packId === activePackId ? maro.selectedVoiceName : undefined,
                      onEnd: () => setTestingPackId(null),
                      onError: () => setTestingPackId(null),
                    });
                    if (!ok) {
                      setTestingPackId(null);
                      notify(
                        isAr
                          ? 'المتصفح لا يدعم النطق الصوتي مباشرة'
                          : 'Speech synthesis is not supported in this browser'
                      );
                    }
                  };

                  return (
                    <div className="p-3.5 studio-inset border border-[var(--border-subtle)] studio-ui-radius-md space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Languages className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold">
                              {isAr ? 'حزم اللغات الصوتية والنطق المصري' : 'Voice Language Packs'}
                            </div>
                            <div className="text-[10.5px] opacity-65">
                              {isAr
                                ? 'ثبّت اللهجة التي تريدها واضبط سرعة ونبرة صوت مارو'
                                : 'Install language packs and tune Maro voice speed & pitch'}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border border-[var(--border-subtle)] studio-surface tabular-nums">
                            {installedPacks.length}/{VOICE_PACK_CATALOG.length}{' '}
                            {isAr ? 'مثبّتة' : 'installed'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleTestPack(activePackId)}
                            className="px-2.5 py-1 studio-ui-radius-sm text-[11px] font-bold flex items-center gap-1.5 transition hover:opacity-90"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              color: 'var(--accent-fg)',
                            }}
                          >
                            {testingPackId === activePackId ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            <span>{isAr ? 'اختبار الصوت' : 'Test Voice'}</span>
                          </button>
                        </div>
                      </div>

                      {!speechSupported && (
                        <div className="p-2 studio-ui-radius-sm border border-amber-500/40 bg-amber-500/10 text-[10.5px] text-amber-400">
                          {isAr
                            ? 'تنبيه: متصفحك الحالي لا يدعم Web Speech API، يمكنك تثبيت الحزم لاستخدامها عند فتح المنصة في Chrome أو Edge.'
                            : 'Web Speech API is unavailable in this browser. Installed packs will work in Chrome or Edge.'}
                        </div>
                      )}

                      {/* Pack Catalog List */}
                      <div className="grid grid-cols-1 gap-2">
                        {VOICE_PACK_CATALOG.map((pack) => {
                          const isInstalled = installedPacks.includes(pack.id);
                          const isActive = activePackId === pack.id;
                          const isInstalling = installingPackId === pack.id;
                          const isTesting = testingPackId === pack.id;
                          const resolved = resolveVoiceForPack(
                            pack,
                            isActive ? maro.selectedVoiceName : undefined,
                            availableVoices
                          );

                          return (
                            <div
                              key={pack.id}
                              className={`p-2.5 studio-ui-radius-sm border transition flex flex-wrap items-center justify-between gap-2.5 ${
                                isActive
                                  ? 'border-[var(--accent-primary)] studio-surface shadow-sm'
                                  : 'border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/45'
                              }`}
                            >
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                <span className="text-lg leading-none mt-0.5 shrink-0">{pack.flag}</span>
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-xs font-bold">
                                      {isAr ? pack.nameAr : pack.nameEn}
                                    </span>
                                    <span className="text-[9.5px] font-mono opacity-60 px-1.5 py-0.5 rounded border border-[var(--border-subtle)]">
                                      {pack.code} · {pack.approxKb}KB
                                    </span>
                                    {isActive && (
                                      <span
                                        className="text-[9.5px] font-bold px-1.5 py-0.5 rounded inline-flex items-center gap-1"
                                        style={{
                                          backgroundColor: 'var(--accent-primary)',
                                          color: 'var(--accent-fg)',
                                        }}
                                      >
                                        <CheckCircle2 className="w-2.5 h-2.5" />
                                        {isAr ? 'نشطة' : 'Active'}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[10.5px] opacity-70 mt-0.5 leading-snug">
                                    {isAr ? pack.descAr : pack.descEn}
                                  </div>
                                  <div className="text-[10px] mt-1 flex flex-wrap items-center gap-2">
                                    {isInstalled ? (
                                      resolved.isNativeMatch ? (
                                        <span className="text-emerald-400 font-medium">
                                          ✓ {isAr ? 'صوت أصلي متوفر:' : 'Native voice:'}{' '}
                                          {resolved.voice?.name}
                                        </span>
                                      ) : resolved.voice ? (
                                        <span className="text-amber-400 font-medium">
                                          {isAr ? 'صوت بديل:' : 'Fallback voice:'} {resolved.voice.name}
                                        </span>
                                      ) : (
                                        <span className="opacity-55">
                                          {isAr ? 'تم تثبيت قاموس النطق المحلي' : 'Local lexicon installed'}
                                        </span>
                                      )
                                    ) : (
                                      <span className="opacity-55">
                                        {isAr ? 'غير مثبّتة' : 'Not installed'}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {!isInstalled ? (
                                  <button
                                    type="button"
                                    disabled={isInstalling}
                                    onClick={() => handleInstallPack(pack.id)}
                                    className="px-2.5 py-1.5 studio-ui-radius-sm text-[11px] font-bold flex items-center gap-1.5 transition hover:opacity-90 disabled:opacity-60"
                                    style={{
                                      backgroundColor: 'var(--accent-primary)',
                                      color: 'var(--accent-fg)',
                                    }}
                                  >
                                    {isInstalling ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <HardDriveDownload className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isAr ? 'تثبيت' : 'Install'}</span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleTestPack(pack.id)}
                                      title={isAr ? 'تجربة الحزمة' : 'Preview pack'}
                                      className="px-2 py-1.5 studio-ui-radius-sm text-[10.5px] font-medium border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/60 flex items-center gap-1 transition"
                                    >
                                      {isTesting ? (
                                        <Loader2 className="w-3 h-3 animate-spin text-[var(--accent-primary)]" />
                                      ) : (
                                        <Play className="w-3 h-3 text-[var(--accent-primary)]" />
                                      )}
                                      <span>{isAr ? 'تجربة' : 'Play'}</span>
                                    </button>
                                    {!isActive && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onUpdateProfile({
                                            maro: {
                                              ...maro,
                                              voicePackId: pack.id,
                                              voiceRate: pack.defaultRate,
                                              voicePitch: pack.defaultPitch,
                                              selectedVoiceName: '',
                                            },
                                          });
                                          notify(isAr ? `تم تفعيل ${pack.nameAr}` : `Activated ${pack.nameEn}`);
                                        }}
                                        className="px-2.5 py-1.5 studio-ui-radius-sm text-[10.5px] font-bold border border-[var(--accent-primary)] text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/10 transition"
                                      >
                                        {isAr ? 'تفعيل' : 'Use'}
                                      </button>
                                    )}
                                    {installedPacks.length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => handleUninstallPack(pack.id)}
                                        title={isAr ? 'حذف الحزمة' : 'Uninstall pack'}
                                        className="p-1.5 studio-ui-radius-sm border border-rose-500/35 text-rose-500 hover:bg-rose-500/10 transition"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* OS Voice Selector + Speed/Pitch Sliders */}
                      <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="sm:col-span-2 block space-y-1">
                          <span className="text-[11px] font-semibold opacity-85">
                            {isAr ? 'اختيار صوت محدد من الجهاز (اختياري)' : 'System Voice Override (optional)'}
                          </span>
                          <select
                            value={maro.selectedVoiceName ?? ''}
                            onChange={(e) =>
                              onUpdateProfile({
                                maro: { ...maro, selectedVoiceName: e.target.value },
                              })
                            }
                            className="w-full px-2.5 py-1.5 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] text-[11px] outline-none focus:border-[var(--accent-primary)]"
                          >
                            <option value="">
                              {isAr ? 'تلقائي (أفضل صوت مصري / طبيعي متوفر)' : 'Auto (Best native/neural match)'}
                            </option>
                            {matchingVoices.map((v) => (
                              <option key={`${v.name}-${v.lang}`} value={v.name}>
                                {v.name} ({v.lang})
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="block space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold opacity-85">
                              {isAr ? 'سرعة النطق' : 'Speech Speed'}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                              {voiceRate.toFixed(2)}×
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.75}
                            max={1.35}
                            step={0.01}
                            value={voiceRate}
                            onChange={(e) =>
                              onUpdateProfile({
                                maro: { ...maro, voiceRate: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-[var(--accent-primary)]"
                          />
                        </label>

                        <label className="block space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold opacity-85">
                              {isAr ? 'نبرة الصوت' : 'Voice Pitch'}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                              {voicePitch.toFixed(2)}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.8}
                            max={1.3}
                            step={0.01}
                            value={voicePitch}
                            onChange={(e) =>
                              onUpdateProfile({
                                maro: { ...maro, voicePitch: Number(e.target.value) },
                              })
                            }
                            className="w-full accent-[var(--accent-primary)]"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })()}
              </section>
              );
            })()}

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
                      theme: 'maro-cat',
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
