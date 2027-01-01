import { BreadboardComponent, CircuitProject, NetLabel, SolderBridge, Wire } from './circuit';
import type { VoicePackId } from '../engine/maroVoice';

export type StudioTheme = 'maro-cat';

export type UiStyleMode = 'maro';
export type UiDensityMode = 'compact' | 'standard' | 'comfortable';

export interface WorkbenchLayoutSettings {
  showActivityBar: boolean;
  sidebarSide: 'left' | 'right';
  showStatusBar: boolean;
  titlebarStyle: 'chrome-tabs' | 'minimal';
}

export type StudioLang = 'en' | 'ar';
export type StudioPage = 'home' | 'builder' | 'projects' | 'templates' | 'robotics' | 'kl31001' | 'interactive-lab' | 'virtual-lab' | 'guides' | 'studio';
export type StudioWorkspaceMode = '3d' | 'solder' | 'pcb' | 'schematic' | 'arena' | 'bom' | '2d';
export type PrimaryDockTab = 'chat' | 'files' | 'studio';
export type PanelId = 'library' | 'inspector' | 'instruments';
export type DockMode = 'left' | 'right' | 'bottom' | 'float';
export type GridSnapPrecision = '2.54mm' | '1.27mm' | 'free';
export type ShadowQuality = 'off' | 'low' | 'medium' | 'high';

export type KeyActionId =
  | 'select'
  | 'wire'
  | 'solder'
  | 'trackCut'
  | 'delete'
  | 'rotate'
  | 'flipBoard'
  | 'simulate'
  | 'stepClock'
  | 'fit'
  | 'label';

export type KeybindingsMap = Record<KeyActionId, string>;

export interface ColorThemeConfig {
  accentHex: string;
  panelBgHex: string;
  canvasBgHex: string;
  chromeFrameHex?: string;
  borderHex: string;
  viewportBgHex: string;
  gridLineHex: string;
  breadboardBodyHex: string;
  railPlusHex: string;
  railMinusHex: string;
  signalHighHex: string;
  signalLowHex: string;
  signalFloatingHex: string;
  ledGlowScale: number;
}

/**
 * Exact palette extracted from the geometric cyber cat-face site icon:
 * Obsidian background (#0C0D11), deep slate-teal surfaces (#12181D / #16272E),
 * teal hairline borders (#203942), ice-white text (#F3FAFB), cool mist silver (#A2BCC3),
 * and electric cyan glow (#1FD2E7 / #65D4E6 / #0EBBE1).
 */
export const CAT_THEME_COLORS: ColorThemeConfig = {
  accentHex: '#1FD2E7',
  chromeFrameHex: '#080A0D',
  panelBgHex: '#12181D',
  canvasBgHex: '#0C0D11',
  borderHex: '#203942',
  viewportBgHex: '#090B0F',
  gridLineHex: '#1B3B44',
  breadboardBodyHex: '#E5ECF0',
  railPlusHex: '#EF4444',
  railMinusHex: '#0EBBE1',
  signalHighHex: '#2DD4BF',
  signalLowHex: '#6396A0',
  signalFloatingHex: '#F59E0B',
  ledGlowScale: 1.15,
};

/**
 * Light (frosted ice) counterpart derived from the bright white & cyan facets
 * of the geometric cat-face logo — preserves brand identity with crisp contrast.
 */
export const CAT_LIGHT_THEME_COLORS: ColorThemeConfig = {
  accentHex: '#0891B2',
  chromeFrameHex: '#E5EEF2',
  panelBgHex: '#FFFFFF',
  canvasBgHex: '#F1F6F8',
  borderHex: '#C8DCE3',
  viewportBgHex: '#E8F0F4',
  gridLineHex: '#BFD4DC',
  breadboardBodyHex: '#F6F8F9',
  railPlusHex: '#DC2626',
  railMinusHex: '#0284C7',
  signalHighHex: '#0D9488',
  signalLowHex: '#64748B',
  signalFloatingHex: '#D97706',
  ledGlowScale: 0.9,
};

export interface PanelLayoutState {
  dock: DockMode;
  collapsed: boolean;
  width: number;
  height: number;
  floatX: number;
  floatY: number;
}

export interface CustomCameraPreset {
  id: string;
  name: string;
  pos: [number, number, number];
  target: [number, number, number];
}

export interface CustomIcPinSpec {
  name: string;
  role: 'power' | 'ground' | 'input' | 'output' | 'io' | 'analog' | 'nc';
}

export interface CustomIcDefinition {
  id: string;
  title: string;
  packageType: 'DIP' | 'SMD';
  pinCount: number;
  pins: CustomIcPinSpec[];
  description?: string;
}

export interface CustomModuleDefinition {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  components: Array<{
    relId: string;
    type: BreadboardComponent['type'];
    dCol: number;
    dRow: number;
    props: BreadboardComponent['props'];
  }>;
  wires: Array<{
    fromDCol: number;
    fromDRow: number;
    toDCol: number;
    toDRow: number;
    color: string;
    layer?: Wire['layer'];
    wireStyle?: Wire['wireStyle'];
    routingStyle?: Wire['routingStyle'];
    wireGaugeMm?: number;
    label?: string;
  }>;
  bridges: Array<{
    fromDCol: number;
    fromDRow: number;
    toDCol: number;
    toDRow: number;
  }>;
  labels: Array<{
    dCol: number;
    dRow: number;
    name: string;
  }>;
}

export interface ViewportSettings {
  snapPrecision: GridSnapPrecision;
  xrayOpacity: number;
  ambientIntensity: number;
  shadowQuality: ShadowQuality;
}

export interface SimulationSettings {
  timeScale: number;
}

export type MaroStyleId = 'classic' | 'tech' | 'chibi';
export type MaroSizeMode = 'sm' | 'md' | 'lg';
export type MaroCorner = 'bottom-start' | 'bottom-end';

export interface MaroSettings {
  enabled: boolean;
  style: MaroStyleId;
  size: MaroSizeMode;
  corner: MaroCorner;
  accentHex: string;
  voiceEnabled: boolean;
  showHint: boolean;
  voicePackId?: VoicePackId;
  voiceRate?: number;
  voicePitch?: number;
  selectedVoiceName?: string;
}

export interface StudioProfile {
  version: number;
  theme: StudioTheme;
  chromePresetId: string;
  uiStyle: UiStyleMode;
  uiDensity: UiDensityMode;
  workbench: WorkbenchLayoutSettings;
  lang: StudioLang;
  accentColor: string;
  customColors: ColorThemeConfig;
  panels: Record<PanelId, PanelLayoutState>;
  keybindings: KeybindingsMap;
  cameraPresets: CustomCameraPreset[];
  viewport: ViewportSettings;
  simulation: SimulationSettings;
  maro: MaroSettings;
  customIcs: CustomIcDefinition[];
  customModules: CustomModuleDefinition[];
}

export interface SavedProjectRecord {
  id: string;
  title: string;
  tags: string[];
  updatedAt: number;
  pinned?: boolean;
  pinnedAt?: number;
  componentCount: number;
  wireCount: number;
  thumbnailDataUrl?: string;
  project: CircuitProject;
}

export interface VersionSnapshot {
  id: string;
  label: string;
  timestamp: number;
  project: CircuitProject;
}

export interface CollabChatMessage {
  id: string;
  sender: string;
  color: string;
  text: string;
  ts: number;
}

export interface CollabAnnotation {
  id: string;
  holeId: string;
  author: string;
  text: string;
  color: string;
}

export interface CollabParticipantView {
  clientId: string;
  name: string;
  color: string;
  cursor?: { x: number; y: number; z: number; holeId?: string | null };
}

export const ACCENT_SWATCHES = [
  { id: 'cat-cyan', hex: '#1FD2E7', name: 'Cyber Cyan', fg: '#080A0D' },
  { id: 'ice-aqua', hex: '#65D4E6', name: 'Ice Aqua', fg: '#080A0D' },
  { id: 'deep-aqua', hex: '#0EBBE1', name: 'Electric Sky', fg: '#080A0D' },
  { id: 'teal-pulse', hex: '#2DD4BF', name: 'Teal Pulse', fg: '#080A0D' },
  { id: 'frost-white', hex: '#D1EEF4', name: 'Frost Silver', fg: '#080A0D' },
  { id: 'steel-teal', hex: '#2395A9', name: 'Steel Teal', fg: '#F3FAFB' },
  { id: 'coral-ear', hex: '#E87259', name: 'Coral Spark', fg: '#080A0D' },
  { id: 'emerald', hex: '#10B981', name: 'Signal Green', fg: '#022C22' },
  { id: 'amber', hex: '#F59E0B', name: 'Lab Amber', fg: '#080A0D' },
  { id: 'violet', hex: '#8B5CF6', name: 'Logic Violet', fg: '#FFFFFF' },
];

export const DEFAULT_KEYBINDINGS: KeybindingsMap = {
  select: 'V',
  wire: 'W',
  solder: 'S',
  trackCut: 'T',
  delete: 'Delete',
  rotate: 'R',
  flipBoard: 'B',
  simulate: 'Space',
  stepClock: 'N',
  fit: 'F',
  label: 'L',
};

export const DEFAULT_WORKBENCH_LAYOUT: WorkbenchLayoutSettings = {
  showActivityBar: true,
  sidebarSide: 'right',
  showStatusBar: true,
  titlebarStyle: 'chrome-tabs',
};

export const DEFAULT_STUDIO_PROFILE: StudioProfile = {
  version: 4,
  theme: 'maro-cat',
  chromePresetId: 'maro-cat',
  uiStyle: 'maro',
  uiDensity: 'standard',
  workbench: { ...DEFAULT_WORKBENCH_LAYOUT },
  lang: 'en',
  accentColor: CAT_THEME_COLORS.accentHex,
  customColors: { ...CAT_THEME_COLORS },
  panels: {
    library: { dock: 'left', collapsed: false, width: 260, height: 480, floatX: 20, floatY: 76 },
    inspector: { dock: 'right', collapsed: false, width: 300, height: 500, floatX: 900, floatY: 76 },
    instruments: { dock: 'bottom', collapsed: false, width: 720, height: 220, floatX: 280, floatY: 480 },
  },
  keybindings: { ...DEFAULT_KEYBINDINGS },
  cameraPresets: [
    { id: 'cam_iso_hero', name: 'Workbench Iso', pos: [0, 12.5, 13.5], target: [0, 0.25, 0] },
    { id: 'cam_top_pcb', name: 'Top Inspection', pos: [0, 17.5, 0.05], target: [0, 0, 0] },
    { id: 'cam_bottom_solder', name: 'Bottom Copper View', pos: [0, -16.5, 0.05], target: [0, 0, 0] },
  ],
  viewport: {
    snapPrecision: '2.54mm',
    xrayOpacity: 1.0,
    ambientIntensity: 0.72,
    shadowQuality: 'high',
  },
  simulation: {
    timeScale: 1.0,
  },
  maro: {
    enabled: true,
    style: 'classic',
    size: 'md',
    corner: 'bottom-start',
    accentHex: '#1FD2E7',
    voiceEnabled: true,
    showHint: true,
    voicePackId: 'ar-EG-masri',
    voiceRate: 0.96,
    voicePitch: 1.05,
    selectedVoiceName: '',
  },
  customIcs: [],
  customModules: [],
};

const STUDIO_STORAGE_KEY = 'protolab_studio_profile_v3';
const CAT_THEME_MIGRATION_KEY = 'marolab_cat_theme_v1';

export function resolveThemeKey(_theme?: string): StudioTheme {
  return 'maro-cat';
}

export function loadStudioProfile(): StudioProfile {
  if (typeof window === 'undefined') return DEFAULT_STUDIO_PROFILE;
  try {
    const raw =
      window.localStorage.getItem(STUDIO_STORAGE_KEY) ??
      window.localStorage.getItem('protolab_studio_profile_v2') ??
      window.localStorage.getItem('protolab_studio_profile_v1');
    if (!raw) {
      window.localStorage.setItem(CAT_THEME_MIGRATION_KEY, '1');
      return DEFAULT_STUDIO_PROFILE;
    }
    const parsed = JSON.parse(raw) as Partial<StudioProfile>;
    const normalized = normalizeStudioProfile(parsed);
    if (window.localStorage.getItem(CAT_THEME_MIGRATION_KEY) !== '1') {
      window.localStorage.setItem(CAT_THEME_MIGRATION_KEY, '1');
      const upgraded: StudioProfile = {
        ...normalized,
        version: 4,
        theme: 'maro-cat',
        chromePresetId: 'maro-cat',
        uiStyle: 'maro',
        accentColor: CAT_THEME_COLORS.accentHex,
        customColors: { ...CAT_THEME_COLORS },
        maro: {
          ...normalized.maro,
          accentHex: CAT_THEME_COLORS.accentHex,
          style: normalized.maro.style === 'tech' ? 'tech' : 'classic',
        },
      };
      saveStudioProfile(upgraded);
      return upgraded;
    }
    return normalized;
  } catch {
    return DEFAULT_STUDIO_PROFILE;
  }
}

export function saveStudioProfile(profile: StudioProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore quota errors
  }
}

function isValidHex(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v);
}

export function normalizeStudioProfile(raw: Partial<StudioProfile> | null | undefined): StudioProfile {
  const src = raw ?? {};
  const defaults = CAT_THEME_COLORS;

  const uiDensity: UiDensityMode =
    src.uiDensity === 'compact' || src.uiDensity === 'comfortable' || src.uiDensity === 'standard'
      ? src.uiDensity
      : DEFAULT_STUDIO_PROFILE.uiDensity;

  const customColors: ColorThemeConfig = {
    accentHex: isValidHex(src.customColors?.accentHex) ? src.customColors.accentHex : defaults.accentHex,
    panelBgHex: isValidHex(src.customColors?.panelBgHex) ? src.customColors.panelBgHex : defaults.panelBgHex,
    canvasBgHex: isValidHex(src.customColors?.canvasBgHex) ? src.customColors.canvasBgHex : defaults.canvasBgHex,
    chromeFrameHex: isValidHex(src.customColors?.chromeFrameHex) ? src.customColors.chromeFrameHex : defaults.chromeFrameHex,
    borderHex: isValidHex(src.customColors?.borderHex) ? src.customColors.borderHex : defaults.borderHex,
    viewportBgHex: isValidHex(src.customColors?.viewportBgHex) ? src.customColors.viewportBgHex : defaults.viewportBgHex,
    gridLineHex: isValidHex(src.customColors?.gridLineHex) ? src.customColors.gridLineHex : defaults.gridLineHex,
    breadboardBodyHex: isValidHex(src.customColors?.breadboardBodyHex) ? src.customColors.breadboardBodyHex : defaults.breadboardBodyHex,
    railPlusHex: isValidHex(src.customColors?.railPlusHex) ? src.customColors.railPlusHex : defaults.railPlusHex,
    railMinusHex: isValidHex(src.customColors?.railMinusHex) ? src.customColors.railMinusHex : defaults.railMinusHex,
    signalHighHex: isValidHex(src.customColors?.signalHighHex) ? src.customColors.signalHighHex : defaults.signalHighHex,
    signalLowHex: isValidHex(src.customColors?.signalLowHex) ? src.customColors.signalLowHex : defaults.signalLowHex,
    signalFloatingHex: isValidHex(src.customColors?.signalFloatingHex) ? src.customColors.signalFloatingHex : defaults.signalFloatingHex,
    ledGlowScale: Math.min(2, Math.max(0.2, Number(src.customColors?.ledGlowScale ?? defaults.ledGlowScale))),
  };

  return {
    version: 4,
    theme: 'maro-cat',
    chromePresetId: 'maro-cat',
    uiStyle: 'maro',
    uiDensity,
    workbench: {
      ...DEFAULT_WORKBENCH_LAYOUT,
      ...(src.workbench ?? {}),
    },
    lang: src.lang === 'ar' || src.lang === 'en' ? src.lang : DEFAULT_STUDIO_PROFILE.lang,
    accentColor: isValidHex(src.accentColor) ? src.accentColor : customColors.accentHex,
    customColors,
    panels: {
      library: { ...DEFAULT_STUDIO_PROFILE.panels.library, ...(src.panels?.library ?? {}) },
      inspector: { ...DEFAULT_STUDIO_PROFILE.panels.inspector, ...(src.panels?.inspector ?? {}) },
      instruments: { ...DEFAULT_STUDIO_PROFILE.panels.instruments, ...(src.panels?.instruments ?? {}) },
    },
    keybindings: {
      ...DEFAULT_KEYBINDINGS,
      ...(src.keybindings ?? {}),
    },
    cameraPresets:
      Array.isArray(src.cameraPresets) && src.cameraPresets.length > 0
        ? src.cameraPresets
        : DEFAULT_STUDIO_PROFILE.cameraPresets,
    viewport: {
      ...DEFAULT_STUDIO_PROFILE.viewport,
      ...(src.viewport ?? {}),
      xrayOpacity: Math.min(1, Math.max(0.2, Number(src.viewport?.xrayOpacity ?? 1))),
      ambientIntensity: Math.min(2.2, Math.max(0.2, Number(src.viewport?.ambientIntensity ?? 0.72))),
    },
    simulation: {
      timeScale: Math.min(5, Math.max(0.1, Number(src.simulation?.timeScale ?? 1))),
    },
    maro: {
      enabled: typeof src.maro?.enabled === 'boolean' ? src.maro.enabled : DEFAULT_STUDIO_PROFILE.maro.enabled,
      style:
        src.maro?.style === 'classic' || src.maro?.style === 'tech' || src.maro?.style === 'chibi'
          ? src.maro.style
          : DEFAULT_STUDIO_PROFILE.maro.style,
      size:
        src.maro?.size === 'sm' || src.maro?.size === 'md' || src.maro?.size === 'lg'
          ? src.maro.size
          : DEFAULT_STUDIO_PROFILE.maro.size,
      corner:
        src.maro?.corner === 'bottom-start' || src.maro?.corner === 'bottom-end'
          ? src.maro.corner
          : DEFAULT_STUDIO_PROFILE.maro.corner,
      accentHex:
        typeof src.maro?.accentHex === 'string' &&
        (src.maro.accentHex === '' || /^#[0-9A-Fa-f]{6}$/.test(src.maro.accentHex))
          ? src.maro.accentHex
          : DEFAULT_STUDIO_PROFILE.maro.accentHex,
      voiceEnabled:
        typeof src.maro?.voiceEnabled === 'boolean'
          ? src.maro.voiceEnabled
          : DEFAULT_STUDIO_PROFILE.maro.voiceEnabled,
      showHint:
        typeof src.maro?.showHint === 'boolean'
          ? src.maro.showHint
          : DEFAULT_STUDIO_PROFILE.maro.showHint,
      voicePackId:
        src.maro?.voicePackId === 'ar-EG-masri' ||
        src.maro?.voicePackId === 'ar-SA-fusha' ||
        src.maro?.voicePackId === 'en-US' ||
        src.maro?.voicePackId === 'en-GB' ||
        src.maro?.voicePackId === 'fr-FR'
          ? src.maro.voicePackId
          : 'ar-EG-masri',
      voiceRate:
        typeof src.maro?.voiceRate === 'number' && Number.isFinite(src.maro.voiceRate)
          ? Math.min(1.35, Math.max(0.7, src.maro.voiceRate))
          : 0.96,
      voicePitch:
        typeof src.maro?.voicePitch === 'number' && Number.isFinite(src.maro.voicePitch)
          ? Math.min(1.35, Math.max(0.75, src.maro.voicePitch))
          : 1.05,
      selectedVoiceName:
        typeof src.maro?.selectedVoiceName === 'string' ? src.maro.selectedVoiceName : '',
    },
    customIcs: Array.isArray(src.customIcs) ? src.customIcs : [],
    customModules: Array.isArray(src.customModules) ? src.customModules : [],
  };
}

function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9A-Fa-f]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function getHexLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.05;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isLightColor(hex: string | undefined): boolean {
  if (!hex) return false;
  return getHexLuminance(hex) > 0.42;
}

function shiftHex(hex: string, delta: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${rgb.map((v) => clamp(v + delta).toString(16).padStart(2, '0')).join('')}`;
}

function getContrastForeground(hex: string): string {
  return getHexLuminance(hex) > 0.36 ? '#080A0D' : '#F3FAFB';
}

function hexToRgba(hex: string, alpha: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return `rgba(31, 210, 231, ${alpha})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
        break;
      case gn:
        h = ((bn - rn) / d + 2) * 60;
        break;
      default:
        h = ((rn - gn) / d + 4) * 60;
        break;
    }
  }
  return { h, s, l };
}

function getLogoFilterForAccent(hex: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 'none';
  const { h, s } = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  if (s < 0.08) return 'grayscale(1) contrast(1.08) brightness(1.06)';
  // Base /cat-face-logo.png glowing cyan hue is ~186deg
  const delta = (((h - 186) % 360) + 540) % 360 - 180;
  const satScale = Math.max(0.5, Math.min(1.55, s / 0.8));
  if (Math.abs(delta) < 6 && Math.abs(satScale - 1) < 0.16) return 'none';
  return `hue-rotate(${Math.round(delta)}deg) saturate(${satScale.toFixed(2)})`;
}

export function applyColorThemeToDocument(profile: StudioProfile): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const c = profile.customColors;
  const isLight = getHexLuminance(c.panelBgHex) > 0.42;

  root.setAttribute('data-theme', 'maro-cat');
  root.setAttribute('data-theme-mode', isLight ? 'light' : 'dark');
  root.setAttribute('data-ui-style', 'maro');
  root.setAttribute('data-density', profile.uiDensity);
  root.setAttribute('dir', profile.lang === 'ar' ? 'rtl' : 'ltr');
  root.lang = profile.lang;
  root.classList.toggle('dark', !isLight);
  root.style.colorScheme = isLight ? 'light' : 'dark';

  const accent = c.accentHex || profile.accentColor || CAT_THEME_COLORS.accentHex;
  const secondary = isLight ? shiftHex(accent, -26) : shiftHex(accent, 42);
  const panelAlt = isLight ? shiftHex(c.panelBgHex, -8) : shiftHex(c.panelBgHex, 10);
  const insetBg = isLight ? shiftHex(c.canvasBgHex, -10) : shiftHex(c.canvasBgHex, -4);
  const chromeFrameBg =
    c.chromeFrameHex && /^#[0-9A-Fa-f]{6}$/.test(c.chromeFrameHex)
      ? c.chromeFrameHex
      : isLight
      ? shiftHex(c.canvasBgHex, -16)
      : shiftHex(c.canvasBgHex, -4);
  const chromeFrameFg = getContrastForeground(chromeFrameBg);
  const chromeOmniboxBg = isLight
    ? shiftHex(c.panelBgHex, -10)
    : shiftHex(c.panelBgHex, 10);

  root.style.setProperty('--accent-primary', accent);
  root.style.setProperty('--accent', accent);
  root.style.setProperty('--accent-fg', getContrastForeground(accent));
  root.style.setProperty('--bg-panel', c.panelBgHex);
  root.style.setProperty('--bg-surface', c.panelBgHex);
  root.style.setProperty('--bg-panel-alt', panelAlt);
  root.style.setProperty('--bg-elevated', panelAlt);
  root.style.setProperty('--bg-canvas', c.canvasBgHex);
  root.style.setProperty('--bg-app', c.canvasBgHex);
  root.style.setProperty('--bg-inset', insetBg);
  root.style.setProperty('--bg-viewport', c.viewportBgHex);
  root.style.setProperty('--grid-line', c.gridLineHex);
  root.style.setProperty('--border-subtle', c.borderHex);
  root.style.setProperty('--text-primary', isLight ? '#0C0D11' : '#F3FAFB');
  root.style.setProperty('--text-secondary', isLight ? '#1E3E48' : '#A2BCC3');
  root.style.setProperty('--text-muted', isLight ? '#466D79' : '#6396A0');
  root.style.setProperty('--chrome-frame-bg', chromeFrameBg);
  root.style.setProperty('--chrome-frame-fg', chromeFrameFg);
  root.style.setProperty('--chrome-omnibox-bg', chromeOmniboxBg);
  root.style.setProperty('--signal-high', c.signalHighHex);
  root.style.setProperty('--signal-low', c.signalLowHex);
  root.style.setProperty('--maro-secondary', secondary);
  root.style.setProperty('--maro-hairline', hexToRgba(c.borderHex, isLight ? 0.55 : 0.42));
  root.style.setProperty('--maro-copper-line', hexToRgba(accent, isLight ? 0.34 : 0.3));
  root.style.setProperty('--maro-accent-soft', hexToRgba(accent, isLight ? 0.12 : 0.16));
  root.style.setProperty('--maro-accent-glow', hexToRgba(accent, isLight ? 0.36 : 0.58));
  root.style.setProperty('--maro-logo-filter', getLogoFilterForAccent(accent));

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', c.canvasBgHex);
  }
}

export function matchesKeybinding(e: KeyboardEvent, binding: string): boolean {
  if (!binding) return false;
  const norm = binding.trim().toLowerCase();
  const key = e.key.toLowerCase();
  if (norm === 'space') return e.code === 'Space' || key === ' ';
  if (norm === 'delete' || norm === 'del') return key === 'delete' || key === 'backspace';
  return key === norm;
}

export type ModuleSelectionData = {
  components: BreadboardComponent[];
  wires: Wire[];
  solderBridges: SolderBridge[];
  netLabels: NetLabel[];
};
