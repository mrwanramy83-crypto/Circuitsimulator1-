import { BreadboardComponent, CircuitProject, NetLabel, SolderBridge, Wire } from './circuit';

export type StudioTheme =
  | 'dark-workbench'
  | 'dark-lab'
  | 'light-schematic'
  | 'midnight-blueprint'
  | 'high-contrast'
  | 'oled-black';

export type UiStyleMode = 'vscode' | 'windows11' | 'chrome';
export type UiDensityMode = 'compact' | 'standard' | 'comfortable';

export interface WorkbenchLayoutSettings {
  showActivityBar: boolean;
  sidebarSide: 'left' | 'right';
  showStatusBar: boolean;
  titlebarStyle: 'chrome-tabs' | 'minimal';
}

export type StudioLang = 'en' | 'ar';
export type StudioPage = 'home' | 'projects' | 'templates' | 'studio';
export type StudioWorkspaceMode = '3d' | 'solder' | 'pcb' | 'schematic' | 'kl31001' | 'mcad' | 'arena' | 'bom' | '2d';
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

export interface ProThemePack {
  id: string;
  name: string;
  nameAr: string;
  family: 'VS Code' | 'Windows 11' | 'Google Chrome';
  isLight: boolean;
  baseTheme: Exclude<StudioTheme, 'dark-lab'>;
  recommendedStyle: UiStyleMode;
  colors: ColorThemeConfig;
}

export const THEME_COLOR_DEFAULTS: Record<Exclude<StudioTheme, 'dark-lab'>, ColorThemeConfig> = {
  'dark-workbench': {
    accentHex: '#007ACC',
    panelBgHex: '#252526',
    canvasBgHex: '#181818',
    chromeFrameHex: '#1F1F23',
    borderHex: '#2D2D30',
    viewportBgHex: '#11151C',
    gridLineHex: '#2A2D32',
    breadboardBodyHex: '#E5E0D6',
    railPlusHex: '#EF4444',
    railMinusHex: '#3B82F6',
    signalHighHex: '#10B981',
    signalLowHex: '#64748B',
    signalFloatingHex: '#F59E0B',
    ledGlowScale: 1.0,
  },
  'light-schematic': {
    accentHex: '#0067C0',
    panelBgHex: '#FFFFFF',
    canvasBgHex: '#F3F3F3',
    chromeFrameHex: '#DEE1E6',
    borderHex: '#DCE2EA',
    viewportBgHex: '#DCE4EE',
    gridLineHex: '#B6C2D1',
    breadboardBodyHex: '#EBEFF4',
    railPlusHex: '#DC2626',
    railMinusHex: '#2563EB',
    signalHighHex: '#059669',
    signalLowHex: '#475569',
    signalFloatingHex: '#D97706',
    ledGlowScale: 1.0,
  },
  'midnight-blueprint': {
    accentHex: '#2F81F7',
    panelBgHex: '#161B22',
    canvasBgHex: '#0D1117',
    chromeFrameHex: '#0A0E14',
    borderHex: '#30363D',
    viewportBgHex: '#090D13',
    gridLineHex: '#21262D',
    breadboardBodyHex: '#E8EEF5',
    railPlusHex: '#F43F5E',
    railMinusHex: '#38BDF8',
    signalHighHex: '#34D399',
    signalLowHex: '#60A5FA',
    signalFloatingHex: '#FBBF24',
    ledGlowScale: 1.15,
  },
  'high-contrast': {
    accentHex: '#FACC15',
    panelBgHex: '#0A0A0C',
    canvasBgHex: '#000000',
    chromeFrameHex: '#000000',
    borderHex: '#6FC3DF',
    viewportBgHex: '#040406',
    gridLineHex: '#3F3F46',
    breadboardBodyHex: '#FFFFFF',
    railPlusHex: '#FF2E2E',
    railMinusHex: '#2E8BFF',
    signalHighHex: '#4ADE80',
    signalLowHex: '#A1A1AA',
    signalFloatingHex: '#FACC15',
    ledGlowScale: 1.25,
  },
  'oled-black': {
    accentHex: '#06B6D4',
    panelBgHex: '#090C12',
    canvasBgHex: '#000000',
    chromeFrameHex: '#04060A',
    borderHex: '#1F2937',
    viewportBgHex: '#020408',
    gridLineHex: '#1E293B',
    breadboardBodyHex: '#EAE7DF',
    railPlusHex: '#EF4444',
    railMinusHex: '#3B82F6',
    signalHighHex: '#10B981',
    signalLowHex: '#475569',
    signalFloatingHex: '#F59E0B',
    ledGlowScale: 1.2,
  },
};

export const PRO_THEME_PACKS: ProThemePack[] = [
  // === GOOGLE CHROME SIGNATURE THEMES ===
  {
    id: 'chrome-forest-green',
    name: 'Chrome Forest Green',
    nameAr: 'كروم الأخضر الغابي',
    family: 'Google Chrome',
    isLight: false,
    baseTheme: 'dark-workbench',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['dark-workbench'],
      accentHex: '#34D399',
      chromeFrameHex: '#14452F',
      panelBgHex: '#193D2C',
      canvasBgHex: '#102B1E',
      borderHex: '#275E44',
      viewportBgHex: '#0C2117',
      gridLineHex: '#214E39',
    },
  },
  {
    id: 'chrome-mint-sage',
    name: 'Chrome Mint Sage (Light)',
    nameAr: 'كروم النعناعي الفاتح',
    family: 'Google Chrome',
    isLight: true,
    baseTheme: 'light-schematic',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['light-schematic'],
      accentHex: '#188038',
      chromeFrameHex: '#C7E3CF',
      panelBgHex: '#FFFFFF',
      canvasBgHex: '#EAF4ED',
      borderHex: '#BDD9C6',
      viewportBgHex: '#D8EADF',
      gridLineHex: '#A7CCB3',
    },
  },
  {
    id: 'chrome-crisp-light',
    name: 'Chrome Classic Light',
    nameAr: 'كروم الكلاسيكي الفاتح',
    family: 'Google Chrome',
    isLight: true,
    baseTheme: 'light-schematic',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['light-schematic'],
      accentHex: '#1A73E8',
      chromeFrameHex: '#D3E3FD',
      panelBgHex: '#FFFFFF',
      canvasBgHex: '#EDF2FA',
      borderHex: '#D2DAE6',
      viewportBgHex: '#E1E7F0',
      gridLineHex: '#BDC5D1',
    },
  },
  {
    id: 'chrome-rose-blush',
    name: 'Chrome Rose Blossom',
    nameAr: 'كروم الوردي الفاتح',
    family: 'Google Chrome',
    isLight: true,
    baseTheme: 'light-schematic',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['light-schematic'],
      accentHex: '#C2185B',
      chromeFrameHex: '#F7D2E0',
      panelBgHex: '#FFFFFF',
      canvasBgHex: '#FDF2F6',
      borderHex: '#ECC7D5',
      viewportBgHex: '#F3E3EA',
      gridLineHex: '#DFB6C7',
    },
  },
  {
    id: 'chrome-lavender-mist',
    name: 'Chrome Lavender Mist',
    nameAr: 'كروم الخزامى الفاتح',
    family: 'Google Chrome',
    isLight: true,
    baseTheme: 'light-schematic',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['light-schematic'],
      accentHex: '#6D28D9',
      chromeFrameHex: '#E0D4FC',
      panelBgHex: '#FFFFFF',
      canvasBgHex: '#F4F0FD',
      borderHex: '#D8CEF2',
      viewportBgHex: '#E6E0F5',
      gridLineHex: '#C2B7DF',
    },
  },
  {
    id: 'chrome-slate-dark',
    name: 'Chrome Material Dark',
    nameAr: 'كروم المادي الداكن',
    family: 'Google Chrome',
    isLight: false,
    baseTheme: 'dark-workbench',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['dark-workbench'],
      accentHex: '#8AB4F8',
      chromeFrameHex: '#202124',
      panelBgHex: '#292A2D',
      canvasBgHex: '#202124',
      borderHex: '#3C4043',
      viewportBgHex: '#17181B',
      gridLineHex: '#35363A',
    },
  },
  {
    id: 'chrome-cobalt-ocean',
    name: 'Chrome Cobalt Ocean',
    nameAr: 'كروم الأزرق المحيطي',
    family: 'Google Chrome',
    isLight: false,
    baseTheme: 'midnight-blueprint',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['midnight-blueprint'],
      accentHex: '#60A5FA',
      chromeFrameHex: '#17325E',
      panelBgHex: '#162847',
      canvasBgHex: '#0F1D36',
      borderHex: '#284575',
      viewportBgHex: '#0B1629',
      gridLineHex: '#1E365C',
    },
  },
  {
    id: 'chrome-teal-horizon',
    name: 'Chrome Deep Teal',
    nameAr: 'كروم الفيروزي العميق',
    family: 'Google Chrome',
    isLight: false,
    baseTheme: 'dark-workbench',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['dark-workbench'],
      accentHex: '#2DD4BF',
      chromeFrameHex: '#0F4552',
      panelBgHex: '#123842',
      canvasBgHex: '#0C2830',
      borderHex: '#1F5663',
      viewportBgHex: '#081D24',
      gridLineHex: '#194552',
    },
  },
  {
    id: 'chrome-amber-warm',
    name: 'Chrome Espresso Amber',
    nameAr: 'كروم الكهرماني الدافئ',
    family: 'Google Chrome',
    isLight: false,
    baseTheme: 'dark-workbench',
    recommendedStyle: 'chrome',
    colors: {
      ...THEME_COLOR_DEFAULTS['dark-workbench'],
      accentHex: '#FBBF24',
      chromeFrameHex: '#472B12',
      panelBgHex: '#362210',
      canvasBgHex: '#26170A',
      borderHex: '#593A1E',
      viewportBgHex: '#1C1107',
      gridLineHex: '#452C16',
    },
  },

  // === VS CODE WORKBENCH THEMES ===
  {
    id: 'vscode-dark-plus',
    name: 'VS Code Dark+',
    nameAr: 'VS Code داكن+',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'dark-workbench',
    recommendedStyle: 'vscode',
    colors: { ...THEME_COLOR_DEFAULTS['dark-workbench'] },
  },
  {
    id: 'vscode-dracula',
    name: 'Dracula Official',
    nameAr: 'دراكولا الاحترافي',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'midnight-blueprint',
    recommendedStyle: 'vscode',
    colors: {
      ...THEME_COLOR_DEFAULTS['midnight-blueprint'],
      accentHex: '#BD93F9',
      chromeFrameHex: '#191A21',
      panelBgHex: '#282A36',
      canvasBgHex: '#21222C',
      borderHex: '#44475A',
      viewportBgHex: '#191A21',
      gridLineHex: '#343746',
      signalHighHex: '#50FA7B',
    },
  },
  {
    id: 'vscode-monokai-pro',
    name: 'Monokai Pro',
    nameAr: 'مونوكاي برو',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'dark-workbench',
    recommendedStyle: 'vscode',
    colors: {
      ...THEME_COLOR_DEFAULTS['dark-workbench'],
      accentHex: '#FFD866',
      chromeFrameHex: '#19181A',
      panelBgHex: '#2D2A2E',
      canvasBgHex: '#221F22',
      borderHex: '#403E41',
      viewportBgHex: '#19181A',
      gridLineHex: '#363338',
      signalHighHex: '#A9DC76',
    },
  },
  {
    id: 'vscode-nord',
    name: 'Nord Polar Night',
    nameAr: 'نورد القطبي',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'midnight-blueprint',
    recommendedStyle: 'vscode',
    colors: {
      ...THEME_COLOR_DEFAULTS['midnight-blueprint'],
      accentHex: '#88C0D0',
      chromeFrameHex: '#242933',
      panelBgHex: '#2E3440',
      canvasBgHex: '#242933',
      borderHex: '#3B4252',
      viewportBgHex: '#1D222B',
      gridLineHex: '#3B4252',
      signalHighHex: '#A3BE8C',
    },
  },
  {
    id: 'vscode-tokyo-night',
    name: 'Tokyo Night',
    nameAr: 'ليل طوكيو',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'midnight-blueprint',
    recommendedStyle: 'vscode',
    colors: {
      ...THEME_COLOR_DEFAULTS['midnight-blueprint'],
      accentHex: '#7AA2F7',
      chromeFrameHex: '#13141C',
      panelBgHex: '#1A1B26',
      canvasBgHex: '#16161E',
      borderHex: '#292E42',
      viewportBgHex: '#11121A',
      gridLineHex: '#24283B',
      signalHighHex: '#9ECE6A',
    },
  },
  {
    id: 'github-dark-dimmed',
    name: 'GitHub Dark Studio',
    nameAr: 'جيت هب المظلم',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'midnight-blueprint',
    recommendedStyle: 'vscode',
    colors: { ...THEME_COLOR_DEFAULTS['midnight-blueprint'] },
  },
  {
    id: 'oled-obsidian',
    name: 'OLED Pitch Obsidian',
    nameAr: 'أسود OLED عميق',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'oled-black',
    recommendedStyle: 'vscode',
    colors: { ...THEME_COLOR_DEFAULTS['oled-black'] },
  },
  {
    id: 'vscode-hc-black',
    name: 'VS Code High Contrast',
    nameAr: 'تباين فائق الاحترافي',
    family: 'VS Code',
    isLight: false,
    baseTheme: 'high-contrast',
    recommendedStyle: 'vscode',
    colors: { ...THEME_COLOR_DEFAULTS['high-contrast'] },
  },

  // === WINDOWS 11 FLUENT MICA / ACRYLIC ===
  {
    id: 'win11-mica-light',
    name: 'Windows 11 Mica Light',
    nameAr: 'ويندوز 11 فاتح (Mica)',
    family: 'Windows 11',
    isLight: true,
    baseTheme: 'light-schematic',
    recommendedStyle: 'windows11',
    colors: { ...THEME_COLOR_DEFAULTS['light-schematic'] },
  },
  {
    id: 'win11-warm-sand',
    name: 'Windows 11 Sun Valley Sand',
    nameAr: 'ويندوز 11 الرملي الدافئ',
    family: 'Windows 11',
    isLight: true,
    baseTheme: 'light-schematic',
    recommendedStyle: 'windows11',
    colors: {
      ...THEME_COLOR_DEFAULTS['light-schematic'],
      accentHex: '#B45309',
      chromeFrameHex: '#EFE6D8',
      panelBgHex: '#FFFDF9',
      canvasBgHex: '#F7F1E8',
      borderHex: '#E5DAC8',
      viewportBgHex: '#ECE3D4',
      gridLineHex: '#D2C5AF',
    },
  },
  {
    id: 'win11-night-acrylic',
    name: 'Windows 11 Dark Acrylic',
    nameAr: 'ويندوز 11 داكن (Acrylic)',
    family: 'Windows 11',
    isLight: false,
    baseTheme: 'dark-workbench',
    recommendedStyle: 'windows11',
    colors: {
      ...THEME_COLOR_DEFAULTS['dark-workbench'],
      accentHex: '#4CC2FF',
      chromeFrameHex: '#1A1A1A',
      panelBgHex: '#202020',
      canvasBgHex: '#141414',
      borderHex: '#333333',
      viewportBgHex: '#101318',
      gridLineHex: '#2A2E35',
    },
  },
];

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
  { id: 'vscode-blue', hex: '#007ACC', name: 'VS Code Blue', fg: '#FFFFFF' },
  { id: 'win11-cobalt', hex: '#0067C0', name: 'Windows Cobalt', fg: '#FFFFFF' },
  { id: 'chrome-sky', hex: '#1A73E8', name: 'Chrome Blue', fg: '#FFFFFF' },
  { id: 'cyan', hex: '#06B6D4', name: 'Scope Cyan', fg: '#082F49' },
  { id: 'emerald', hex: '#10B981', name: 'Signal Green', fg: '#022C22' },
  { id: 'amber', hex: '#F59E0B', name: 'Lab Amber', fg: '#0F172A' },
  { id: 'violet', hex: '#8B5CF6', name: 'Logic Violet', fg: '#FFFFFF' },
  { id: 'rose', hex: '#EC4899', name: 'Crimson Rose', fg: '#FFFFFF' },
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
  version: 3,
  theme: 'dark-workbench',
  chromePresetId: 'vscode-dark-plus',
  uiStyle: 'vscode',
  uiDensity: 'standard',
  workbench: { ...DEFAULT_WORKBENCH_LAYOUT },
  lang: 'en',
  accentColor: '#007ACC',
  customColors: { ...THEME_COLOR_DEFAULTS['dark-workbench'] },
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
  customIcs: [],
  customModules: [],
};

const STUDIO_STORAGE_KEY = 'protolab_studio_profile_v3';

export function resolveThemeKey(theme: StudioTheme): Exclude<StudioTheme, 'dark-lab'> {
  return theme === 'dark-lab' ? 'dark-workbench' : theme;
}

export function loadStudioProfile(): StudioProfile {
  if (typeof window === 'undefined') return DEFAULT_STUDIO_PROFILE;
  try {
    const raw =
      window.localStorage.getItem(STUDIO_STORAGE_KEY) ??
      window.localStorage.getItem('protolab_studio_profile_v2') ??
      window.localStorage.getItem('protolab_studio_profile_v1');
    if (!raw) return DEFAULT_STUDIO_PROFILE;
    const parsed = JSON.parse(raw) as Partial<StudioProfile>;
    return normalizeStudioProfile(parsed);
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

export function normalizeStudioProfile(raw: Partial<StudioProfile> | null | undefined): StudioProfile {
  const src = raw ?? {};
  const validThemes: StudioTheme[] = [
    'dark-workbench',
    'dark-lab',
    'light-schematic',
    'midnight-blueprint',
    'high-contrast',
    'oled-black',
  ];
  const theme = validThemes.includes(src.theme as StudioTheme)
    ? (src.theme as StudioTheme)
    : DEFAULT_STUDIO_PROFILE.theme;
  const resolved = resolveThemeKey(theme);
  const presetColors = THEME_COLOR_DEFAULTS[resolved];

  const uiStyle: UiStyleMode =
    src.uiStyle === 'windows11' || src.uiStyle === 'chrome' || src.uiStyle === 'vscode'
      ? src.uiStyle
      : DEFAULT_STUDIO_PROFILE.uiStyle;
  const uiDensity: UiDensityMode =
    src.uiDensity === 'compact' || src.uiDensity === 'comfortable' || src.uiDensity === 'standard'
      ? src.uiDensity
      : DEFAULT_STUDIO_PROFILE.uiDensity;

  return {
    version: 3,
    theme,
    chromePresetId:
      typeof src.chromePresetId === 'string' && src.chromePresetId.length > 0
        ? src.chromePresetId
        : resolved === 'light-schematic'
        ? 'win11-mica-light'
        : 'vscode-dark-plus',
    uiStyle,
    uiDensity,
    workbench: {
      ...DEFAULT_WORKBENCH_LAYOUT,
      ...(src.workbench ?? {}),
    },
    lang: src.lang === 'ar' || src.lang === 'en' ? src.lang : DEFAULT_STUDIO_PROFILE.lang,
    accentColor:
      typeof src.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(src.accentColor)
        ? src.accentColor
        : presetColors.accentHex,
    customColors: {
      ...presetColors,
      ...(src.customColors ?? {}),
      chromeFrameHex:
        typeof src.customColors?.chromeFrameHex === 'string' &&
        /^#[0-9A-Fa-f]{6}$/.test(src.customColors.chromeFrameHex)
          ? src.customColors.chromeFrameHex
          : presetColors.chromeFrameHex,
      ledGlowScale: Math.min(2, Math.max(0.2, Number(src.customColors?.ledGlowScale ?? presetColors.ledGlowScale))),
    },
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

function getHexLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0.1;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function shiftHex(hex: string, delta: number): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) return hex;
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${rgb.map((v) => clamp(v + delta).toString(16).padStart(2, '0')).join('')}`;
}

function getContrastForeground(hex: string): string {
  return getHexLuminance(hex) > 0.36 ? '#0F172A' : '#F8FAFC';
}

export function applyColorThemeToDocument(profile: StudioProfile): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const themeKey = resolveThemeKey(profile.theme);
  const c = profile.customColors;
  const isLight =
    themeKey === 'light-schematic' || getHexLuminance(c.panelBgHex) > 0.42;

  root.setAttribute('data-theme', themeKey);
  root.setAttribute('data-theme-mode', isLight ? 'light' : 'dark');
  root.setAttribute('data-ui-style', profile.uiStyle);
  root.setAttribute('data-density', profile.uiDensity);
  root.setAttribute('dir', profile.lang === 'ar' ? 'rtl' : 'ltr');
  root.lang = profile.lang;
  root.classList.toggle('dark', !isLight);
  root.style.colorScheme = isLight ? 'light' : 'dark';

  const accent = c.accentHex || profile.accentColor;
  const panelAlt = isLight ? shiftHex(c.panelBgHex, -8) : shiftHex(c.panelBgHex, 10);
  const insetBg = isLight ? shiftHex(c.canvasBgHex, -10) : shiftHex(c.canvasBgHex, -6);
  const chromeFrameBg =
    c.chromeFrameHex && /^#[0-9A-Fa-f]{6}$/.test(c.chromeFrameHex)
      ? c.chromeFrameHex
      : isLight
      ? shiftHex(c.canvasBgHex, -16)
      : shiftHex(c.canvasBgHex, -4);
  const chromeFrameFg = getContrastForeground(chromeFrameBg);
  const chromeOmniboxBg = isLight
    ? shiftHex(c.panelBgHex, -10)
    : shiftHex(c.panelBgHex, 12);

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
  root.style.setProperty('--text-primary', isLight ? '#0F172A' : '#E4E4E7');
  root.style.setProperty('--text-secondary', isLight ? '#334155' : '#A1A1AA');
  root.style.setProperty('--text-muted', isLight ? '#64748B' : '#71717A');
  root.style.setProperty('--chrome-frame-bg', chromeFrameBg);
  root.style.setProperty('--chrome-frame-fg', chromeFrameFg);
  root.style.setProperty('--chrome-omnibox-bg', chromeOmniboxBg);
  root.style.setProperty('--signal-high', c.signalHighHex);
  root.style.setProperty('--signal-low', c.signalLowHex);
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
