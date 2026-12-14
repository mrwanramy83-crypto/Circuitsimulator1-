import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Cpu,
  FolderOpen,
  Home,
  Languages,
  Layers,
  Lock,
  Moon,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { CameraSnapshot } from './components/Breadboard3DCanvas';
import { CommandPalette, PaletteActionItem } from './components/CommandPalette';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { StudioWorkspace } from './components/StudioWorkspace';
import { ThemeCustomizerModal } from './components/ThemeCustomizerModal';
import { tr } from './data/i18n';
import { ARDUINO_KIT_BUNDLES, KitBundleSpec } from './data/kitCatalog';
import { STARTER_TEMPLATES, TEMPLATE_EMPTY } from './data/templates';
import { computePinHoles } from './engine/breadboard';
import { DEFAULT_ARDUINO_SKETCH, DEFAULT_MCU_BLOCKS } from './engine/mcuEngine';
import {
  loadSavedProjects,
  saveProjectsList,
  togglePinSavedProject,
  upsertSavedProject,
} from './engine/projectStore';
import { decodeProjectFromShareToken, extractShareTokenFromLocation } from './engine/shareExport';
import { COMPONENT_CATALOG } from './data/components';
import { HomePage } from './pages/HomePage';
import { ProjectsPage } from './pages/ProjectsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { BreadboardComponent, CircuitProject, ComponentType } from './types/circuit';
import {
  applyColorThemeToDocument,
  loadStudioProfile,
  PRO_THEME_PACKS,
  resolveThemeKey,
  SavedProjectRecord,
  saveStudioProfile,
  StudioPage,
  StudioProfile,
  StudioWorkspaceMode,
} from './types/studio';

function cloneProject(p: CircuitProject): CircuitProject {
  return JSON.parse(JSON.stringify(p)) as CircuitProject;
}

export default function App() {
  const [page, setPage] = useState<StudioPage>('studio');
  const [studioProfile, setStudioProfile] = useState<StudioProfile>(() => loadStudioProfile());
  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord[]>(() => loadSavedProjects());

  const [activeProjectId, setActiveProjectId] = useState<string>(() => `proj_${Date.now()}`);
  const [activeProject, setActiveProject] = useState<CircuitProject>(() =>
    cloneProject(TEMPLATE_EMPTY)
  );
  const [projectLoadNonce, setProjectLoadNonce] = useState(0);
  const [workspaceMode, setWorkspaceMode] = useState<StudioWorkspaceMode>('3d');
  const [workspaceModeNonce, setWorkspaceModeNonce] = useState(0);
  const [pendingQuickPlaceType, setPendingQuickPlaceType] = useState<ComponentType | null>(null);
  const [openedFromShareLink, setOpenedFromShareLink] = useState(false);

  const [showThemeCustomizer, setShowThemeCustomizer] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);

  const cameraGetterRef = useRef<(() => CameraSnapshot | null) | null>(null);
  const [externalCameraPreset, setExternalCameraPreset] = useState<{
    position: [number, number, number];
    target: [number, number, number];
    nonce: number;
  } | null>(null);

  const lang = studioProfile.lang;

  useEffect(() => {
    applyColorThemeToDocument(studioProfile);
  }, [studioProfile]);

  const updateStudioProfile = useCallback((patch: Partial<StudioProfile>) => {
    setStudioProfile((prev) => {
      const next = { ...prev, ...patch };
      saveStudioProfile(next);
      return next;
    });
  }, []);

  // Global Ctrl+K Command Palette listener
  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowCommandPalette((v) => !v);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  // Auto-open shared #c= link directly into Studio
  useEffect(() => {
    const checkShareLink = async () => {
      const token = extractShareTokenFromLocation();
      if (!token) return;
      const decoded = await decodeProjectFromShareToken(token);
      if (decoded) {
        setActiveProjectId(`shared_${Date.now()}`);
        setActiveProject(cloneProject(decoded));
        setProjectLoadNonce((n) => n + 1);
        setWorkspaceMode('3d');
        setWorkspaceModeNonce((n) => n + 1);
        setOpenedFromShareLink(true);
        setPage('studio');
      }
    };
    void checkShareLink();
    const onHash = () => void checkShareLink();
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const openProjectInStudio = useCallback(
    (proj: CircuitProject, mode: StudioWorkspaceMode = '3d', recordId?: string) => {
      setActiveProjectId(recordId ?? `proj_${Date.now()}`);
      setActiveProject(cloneProject(proj));
      setProjectLoadNonce((n) => n + 1);
      setWorkspaceMode(mode);
      setWorkspaceModeNonce((n) => n + 1);
      setPage('studio');
    },
    []
  );

  const handleSpawnKitInStudio = useCallback(
    (bundle: KitBundleSpec) => {
      const ts = Date.now();
      const comps: BreadboardComponent[] = bundle.items.map((item, idx) => {
        const id = `kit_${ts}_${idx}`;
        const props: BreadboardComponent['props'] = item.label ? { label: item.label } : {};
        if (COMPONENT_CATALOG[item.type].category === 'mcu') {
          props.mcuMode = 'code';
          props.mcuCode = DEFAULT_ARDUINO_SKETCH;
          props.mcuBlocks = DEFAULT_MCU_BLOCKS;
          props.mcuRunning = true;
        }
        const pinHoles = computePinHoles(item.type, item.anchorHole, props, id) ?? [item.anchorHole];
        return { id, type: item.type, anchorHole: item.anchorHole, pinHoles, props };
      });
      openProjectInStudio(
        {
          ...TEMPLATE_EMPTY,
          name: bundle.name,
          components: comps,
          wires: [],
        },
        '3d'
      );
    },
    [openProjectInStudio]
  );

  const activePack = useMemo(
    () => PRO_THEME_PACKS.find((p) => p.id === studioProfile.chromePresetId),
    [studioProfile.chromePresetId]
  );

  const isLightMode = activePack
    ? activePack.isLight
    : resolveThemeKey(studioProfile.theme) === 'light-schematic';

  const handleQuickToggleLightDark = useCallback(() => {
    const isChrome = studioProfile.uiStyle === 'chrome';
    const targetPackId = isLightMode
      ? isChrome
        ? 'chrome-forest-green'
        : 'vscode-dark-plus'
      : isChrome
      ? 'chrome-mint-sage'
      : 'win11-mica-light';
    const pack = PRO_THEME_PACKS.find((p) => p.id === targetPackId);
    if (!pack) return;
    updateStudioProfile({
      theme: pack.baseTheme,
      chromePresetId: pack.id,
      uiStyle: pack.recommendedStyle,
      accentColor: pack.colors.accentHex,
      customColors: { ...pack.colors },
    });
  }, [isLightMode, studioProfile.uiStyle, updateStudioProfile]);

  const handleSaveProjectToDashboard = useCallback(
    (proj: CircuitProject, thumbnailDataUrl?: string) => {
      setActiveProject(cloneProject(proj));
      setSavedProjects((prev) => {
        const res = upsertSavedProject(prev, proj, activeProjectId, thumbnailDataUrl, true);
        setActiveProjectId(res.savedId);
        return res.records;
      });
    },
    [activeProjectId]
  );

  const pinnedProjectsCount = useMemo(
    () => savedProjects.filter((p) => p.pinned).length,
    [savedProjects]
  );

  const paletteActions = useMemo<PaletteActionItem[]>(
    () => [
      { id: 'nav-home', group: 'Action', title: 'Go to Home Page', subtitle: 'Overview & Live 3D Hero', run: () => setPage('home') },
      { id: 'nav-projects', group: 'Action', title: 'Open My Projects Dashboard', subtitle: 'Saved circuits & JSON import', run: () => setPage('projects') },
      { id: 'nav-templates', group: 'Action', title: 'Browse Templates & Arduino Kits', subtitle: 'Starter labs & robotics kits', run: () => setPage('templates') },
      { id: 'mode-3d', group: 'Action', title: 'Studio: 3D Build Workspace', subtitle: 'Breadboard & Wiring', run: () => { setPage('studio'); setWorkspaceMode('3d'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-solder', group: 'Action', title: 'Studio: Solder & Rework Bench', subtitle: 'Soldering Iron, Wick, Hot Air & Flip', run: () => { setPage('studio'); setWorkspaceMode('solder'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-pcb', group: 'Action', title: 'Studio: 2-Layer PCB CAD', subtitle: 'Auto-Route, Ground Pour, Gerber', run: () => { setPage('studio'); setWorkspaceMode('pcb'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-mcad', group: 'Action', title: 'Studio: Pro AutoCAD MCAD & 3D Print', subtitle: 'Ortho views, layers, STL & DXF', run: () => { setPage('studio'); setWorkspaceMode('mcad'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-kl', group: 'Action', title: 'Studio: KL-31001 Digital Logic Lab', subtitle: 'Full Trainer Front Panel', run: () => { setPage('studio'); setWorkspaceMode('kl31001'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-arena', group: 'Action', title: 'Studio: Launch AI 3D Physics Arena', subtitle: 'Interactive robotics & Arduino test suite', run: () => { setPage('studio'); setWorkspaceMode('arena'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'toggle-light-dark', group: 'Action', title: 'Preferences: Toggle Light / Dark Theme', subtitle: 'Switch light and dark workbench theme', run: handleQuickToggleLightDark },
      { id: 'open-theme', group: 'Action', title: 'Preferences: Open Customization Studio', subtitle: 'Chrome / Win11 / VS Code Themes, Layout, Keybindings', run: () => setShowThemeCustomizer(true) },
    ],
    [handleQuickToggleLightDark]
  );

  const isChromeUi = studioProfile.uiStyle === 'chrome';
  const useChromeTabs = isChromeUi || studioProfile.workbench?.titlebarStyle !== 'minimal';
  const omniboxAddress =
    page === 'studio'
      ? `circuitforge.studio/studio/${workspaceMode}`
      : `circuitforge.studio/${page}`;

  return (
    <div className="flex flex-col h-full w-full studio-inset overflow-hidden">
      {/* ===== CHROME BROWSER FRAME vs WINDOWS 11 / VS CODE TITLEBAR ===== */}
      {isChromeUi ? (
        <header className="shrink-0 chrome-frame border-b border-[var(--border-subtle)] z-40">
          {/* Chrome Top Tab Strip */}
          <div className="h-9 px-2 sm:px-3 flex items-end justify-between gap-2">
            <div className="flex items-end h-full gap-1 min-w-0 flex-1 pt-1">
              <button
                type="button"
                onClick={() => setPage('home')}
                title={tr(lang, 'appName')}
                className="h-8 px-2 flex items-center gap-1.5 font-display text-xs font-bold tracking-tight whitespace-nowrap shrink-0 hover:opacity-85"
              >
                <Cpu className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span className="hidden lg:inline">{tr(lang, 'appName')}</span>
              </button>

              <nav className="flex items-end h-full gap-0.5 overflow-x-auto no-scrollbar min-w-0">
                {(
                  [
                    ['home', tr(lang, 'home'), Home],
                    ['projects', tr(lang, 'projects'), FolderOpen],
                    ['templates', tr(lang, 'templates'), Layers],
                    ['studio', page === 'studio' ? `${tr(lang, 'studio')} · ${activeProject.name}` : tr(lang, 'studio'), Box],
                  ] as const
                ).map(([pid, label, Icon]) => {
                  const active = page === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setPage(pid)}
                      className={`relative h-[30px] max-w-[180px] px-3 rounded-t-[11px] text-[11px] sm:text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                        active
                          ? 'studio-surface text-[var(--text-primary)] font-semibold z-10 shadow-sm'
                          : 'opacity-80 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--accent-primary)]' : ''}`} />
                      <span className="truncate">{label}</span>
                      {pid === 'projects' && pinnedProjectsCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono-tech font-bold bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]">
                          {pinnedProjectsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="hidden md:flex items-center gap-1 pb-1.5 text-[10px] opacity-75 shrink-0 font-mono-tech">
              <span>{activePack ? (lang === 'ar' ? activePack.nameAr : activePack.name) : 'Chrome'}</span>
            </div>
          </div>

          {/* Chrome Address Omnibox Bar */}
          <div className="h-10 studio-surface border-t border-[var(--border-subtle)] px-2 sm:px-3 flex items-center gap-2">
            {/* Pill Omnibox */}
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              className="flex-1 h-7 px-3 rounded-full chrome-omnibox border border-[var(--border-subtle)] text-[11px] flex items-center justify-between gap-2 hover:border-[var(--accent-primary)] transition-colors min-w-0"
              title={tr(lang, 'commandPalette')}
            >
              <span className="flex items-center gap-2 truncate min-w-0">
                <Lock className="w-3 h-3 text-emerald-500 shrink-0" />
                <span dir="ltr" className="font-mono-tech text-[11px] font-medium truncate">
                  {omniboxAddress}
                </span>
                <span className="hidden sm:inline opacity-60 truncate">
                  — {tr(lang, 'commandCenterHint')}
                </span>
              </span>
              <kbd className="font-mono-tech text-[10px] opacity-65 px-1.5 py-0.5 studio-surface rounded-full border border-[var(--border-subtle)] shrink-0">
                Ctrl+K
              </kbd>
            </button>

            {/* Chrome Toolbar Pill Controls */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleQuickToggleLightDark}
                className="h-7 w-7 rounded-full chrome-omnibox border border-[var(--border-subtle)] flex items-center justify-center opacity-85 hover:opacity-100 hover:border-[var(--accent-primary)]"
                title={tr(lang, 'lightDarkToggle')}
                aria-label={tr(lang, 'lightDarkToggle')}
              >
                {isLightMode ? (
                  <Moon className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                )}
              </button>

              <button
                type="button"
                onClick={() => updateStudioProfile({ lang: lang === 'en' ? 'ar' : 'en' })}
                className="h-7 px-2.5 rounded-full chrome-omnibox border border-[var(--border-subtle)] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap hover:border-[var(--accent-primary)]"
                title="Switch English / Arabic RTL"
              >
                <Languages className="w-3.5 h-3.5 text-emerald-500" />
                <span>{lang === 'en' ? 'EN' : 'AR'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowThemeCustomizer(true)}
                className="h-7 px-2.5 rounded-full studio-accent-btn text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shadow-sm hover:opacity-95"
                title={tr(lang, 'studioSettings')}
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{tr(lang, 'themeShort')}</span>
              </button>

              <PWAInstallButton />
            </div>
          </div>
        </header>
      ) : (
        <header className="h-10 shrink-0 studio-inset border-b border-[var(--border-subtle)] px-2 sm:px-3 flex items-center justify-between gap-2 z-40">
          {/* Left: App Icon + Workspace Tabs */}
          <div className="flex items-end h-full gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setPage('home')}
              title={tr(lang, 'appName')}
              className="h-full flex items-center gap-1.5 font-display text-xs sm:text-sm font-bold tracking-tight whitespace-nowrap shrink-0 px-1.5 hover:opacity-90"
            >
              <Cpu className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <span className="hidden xl:inline">{tr(lang, 'appName')}</span>
            </button>

            <nav className={`flex ${useChromeTabs ? 'items-end h-full pt-1.5' : 'items-center h-full'} gap-0.5 overflow-x-auto no-scrollbar min-w-0`}>
              {(
                [
                  ['home', tr(lang, 'home'), Home],
                  ['projects', tr(lang, 'projects'), FolderOpen],
                  ['templates', tr(lang, 'templates'), Layers],
                  ['studio', page === 'studio' ? `${tr(lang, 'studio')} · ${activeProject.name}` : tr(lang, 'studio'), Box],
                ] as const
              ).map(([pid, label, Icon]) => {
                const active = page === pid;
                if (useChromeTabs) {
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => setPage(pid)}
                      className={`relative h-full max-w-[170px] px-2.5 sm:px-3 rounded-t-lg text-[11px] sm:text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'studio-surface border-x border-t border-[var(--border-subtle)] -mb-px pb-px font-semibold z-10'
                          : 'opacity-70 hover:opacity-100 hover:bg-slate-500/12'
                      }`}
                    >
                      {active && (
                        <span
                          className="absolute inset-x-0 top-0 h-[2px] rounded-t-lg"
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                        />
                      )}
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--accent-primary)]' : ''}`} />
                      <span className="truncate">{label}</span>
                      {pid === 'projects' && pinnedProjectsCount > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono-tech font-bold bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]">
                          {pinnedProjectsCount}
                        </span>
                      )}
                    </button>
                  );
                }
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => setPage(pid)}
                    className={`h-7 max-w-[160px] px-2.5 studio-ui-radius-sm text-[11px] sm:text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'studio-accent-btn font-semibold shadow-sm'
                        : 'opacity-75 hover:opacity-100 hover:bg-slate-500/15'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                    {pid === 'projects' && pinnedProjectsCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[9px] font-mono-tech font-bold bg-black/15">
                        {pinnedProjectsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Center: VS Code Command Center */}
          <button
            type="button"
            onClick={() => setShowCommandPalette(true)}
            className="hidden md:flex flex-1 max-w-xs lg:max-w-sm h-7 px-2.5 studio-surface border border-[var(--border-subtle)] studio-ui-radius-sm text-[11px] items-center justify-between gap-2 opacity-85 hover:opacity-100 hover:border-[var(--accent-primary)] transition-colors min-w-0"
            title={tr(lang, 'commandPalette')}
          >
            <span className="flex items-center gap-1.5 truncate">
              <Search className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
              <span className="truncate opacity-80">{tr(lang, 'commandCenterHint')}</span>
            </span>
            <kbd className="font-mono-tech text-[10px] opacity-60 px-1 py-0.25 studio-inset rounded shrink-0">
              Ctrl+K
            </kbd>
          </button>

          {/* Right: Windows 11 / VS Code Utility Controls */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowCommandPalette(true)}
              className="flex md:hidden h-7 w-7 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] items-center justify-center"
              title={tr(lang, 'commandPalette')}
              aria-label={tr(lang, 'commandPalette')}
            >
              <Search className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            </button>

            <button
              type="button"
              onClick={handleQuickToggleLightDark}
              className="h-7 w-7 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] flex items-center justify-center opacity-85 hover:opacity-100 hover:border-[var(--accent-primary)]"
              title={tr(lang, 'lightDarkToggle')}
              aria-label={tr(lang, 'lightDarkToggle')}
            >
              {isLightMode ? (
                <Moon className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => updateStudioProfile({ lang: lang === 'en' ? 'ar' : 'en' })}
              className="h-7 px-2 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap hover:border-[var(--accent-primary)]"
              title="Switch English / Arabic RTL"
            >
              <Languages className="w-3.5 h-3.5 text-emerald-500" />
              <span>{lang === 'en' ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowThemeCustomizer(true)}
              className="h-7 px-2 studio-ui-radius-sm studio-surface border border-[var(--border-subtle)] text-[11px] font-medium flex items-center gap-1 whitespace-nowrap hover:border-[var(--accent-primary)]"
              title={tr(lang, 'studioSettings')}
            >
              <Settings className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span className="hidden lg:inline">{tr(lang, 'themeShort')}</span>
            </button>

            <PWAInstallButton />
          </div>
        </header>
      )}

      {/* ===== ACTIVE PAGE CONTENT ===== */}
      {page === 'home' && (
        <HomePage
          lang={lang}
          profile={studioProfile}
          onNavigate={setPage}
          onOpenProject={(proj, mode) => openProjectInStudio(proj, mode ?? '3d')}
        />
      )}

      {page === 'projects' && (
        <ProjectsPage
          lang={lang}
          projects={savedProjects}
          onOpenProject={(rec) => openProjectInStudio(rec.project, '3d', rec.id)}
          onNewProject={(proj) => openProjectInStudio(proj, '3d')}
          onDuplicateProject={(rec) => {
            const copy = cloneProject(rec.project);
            copy.name = `${rec.title} (Copy)`;
            const res = upsertSavedProject(savedProjects, copy, null, rec.thumbnailDataUrl, Boolean(rec.pinned));
            setSavedProjects(res.records);
          }}
          onTogglePinProject={(id) => {
            setSavedProjects((prev) => togglePinSavedProject(prev, id));
          }}
          onDeleteProject={(id) => {
            const next = savedProjects.filter((p) => p.id !== id);
            saveProjectsList(next);
            setSavedProjects(next);
          }}
          onImportProjectRecord={(proj) => {
            const res = upsertSavedProject(savedProjects, proj, null, undefined, true);
            setSavedProjects(res.records);
            openProjectInStudio(proj, '3d', res.savedId);
          }}
        />
      )}

      {page === 'templates' && (
        <TemplatesPage
          onOpenTemplate={(proj, mode) => openProjectInStudio(proj, mode ?? '3d')}
          onSpawnKitBundle={handleSpawnKitInStudio}
        />
      )}

      {page === 'studio' && (
        <StudioWorkspace
          projectId={activeProjectId}
          initialProject={activeProject}
          projectLoadNonce={projectLoadNonce}
          initialWorkspaceMode={workspaceMode}
          workspaceModeNonce={workspaceModeNonce}
          studioProfile={studioProfile}
          openedFromShareLink={openedFromShareLink}
          onDismissShareBanner={() => setOpenedFromShareLink(false)}
          onUpdateProfile={updateStudioProfile}
          onOpenThemeCustomizer={() => setShowThemeCustomizer(true)}
          onOpenCommandPalette={() => setShowCommandPalette(true)}
          onSaveProjectToDashboard={handleSaveProjectToDashboard}
          onOpenMyProjects={() => setPage('projects')}
          cameraGetterRef={cameraGetterRef}
          externalCameraPreset={externalCameraPreset}
          onSetExternalCameraPreset={setExternalCameraPreset}
          pendingQuickPlaceType={pendingQuickPlaceType}
          onClearQuickPlace={() => setPendingQuickPlaceType(null)}
        />
      )}

      {/* ===== GLOBAL MODALS ===== */}
      <ThemeCustomizerModal
        open={showThemeCustomizer}
        profile={studioProfile}
        onUpdateProfile={updateStudioProfile}
        onSaveCameraPreset={(name) => {
          const cam = cameraGetterRef.current?.();
          const newPreset = {
            id: `cam_${Date.now()}`,
            name,
            pos: cam?.position ?? ([0, 12.5, 13.5] as [number, number, number]),
            target: cam?.target ?? ([0, 0.25, 0] as [number, number, number]),
          };
          updateStudioProfile({ cameraPresets: [...studioProfile.cameraPresets, newPreset] });
        }}
        onApplyCameraPreset={(presetId) => {
          const found = studioProfile.cameraPresets.find((p) => p.id === presetId);
          if (found) {
            setExternalCameraPreset({ position: found.pos, target: found.target, nonce: Date.now() });
            setPage('studio');
            setShowThemeCustomizer(false);
          }
        }}
        onClose={() => setShowThemeCustomizer(false)}
      />

      <CommandPalette
        open={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        actions={paletteActions}
        onPickComponent={(type) => {
          setPendingQuickPlaceType(type);
          setPage('studio');
        }}
        onSpawnKitBundle={(kitId) => {
          const kit = ARDUINO_KIT_BUNDLES.find((k) => k.id === kitId);
          if (kit) handleSpawnKitInStudio(kit);
        }}
        onLoadTemplate={(tplId) => {
          const tpl = STARTER_TEMPLATES.find((t) => t.id === tplId);
          if (tpl) openProjectInStudio(tpl.project, '3d');
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
