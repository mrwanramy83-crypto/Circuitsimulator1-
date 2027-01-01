import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Binary,
  Bot,
  ChevronDown,
  CircuitBoard,
  Cloud,
  CloudOff,
  Cpu,
  Home,
  Lightbulb,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import { CameraSnapshot } from './components/Breadboard3DCanvas';
import { CommandPalette, PaletteActionItem } from './components/CommandPalette';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { MaroOsShell } from './components/MaroOsShell';
import { StudioWorkspace } from './components/StudioWorkspace';
import { ThemeCustomizerModal } from './components/ThemeCustomizerModal';
import { useAuth } from './contexts/AuthContext';
import { tr } from './data/i18n';
import { ARDUINO_KIT_BUNDLES, KitBundleSpec } from './data/kitCatalog';
import { STARTER_TEMPLATES, TEMPLATE_EMPTY } from './data/templates';
import { computePinHoles } from './engine/breadboard';
import {
  deleteProjectFromCloud,
  pushProgressToCloud,
  pushProjectToCloud,
  syncAllOnSignIn,
} from './engine/cloudSync';
import { DEFAULT_ARDUINO_SKETCH, DEFAULT_MCU_BLOCKS } from './engine/mcuEngine';
import {
  LearningProgressState,
  loadLearningProgress,
  recordMissionCompleted,
  recordTruthTablePassed,
  saveLearningProgress,
} from './engine/progressStore';
import {
  loadSavedProjects,
  saveProjectsList,
  togglePinSavedProject,
  upsertSavedProject,
} from './engine/projectStore';
import { decodeProjectFromShareToken, extractShareTokenFromLocation } from './engine/shareExport';
import { COMPONENT_CATALOG } from './data/components';
import { HomePage } from './pages/HomePage';
import { buildJsonLd, resolvePageSeo } from './data/seoMeta';
import { MaroGuideWidget, MaroLiveEvent } from './components/MaroGuideWidget';
import { TUTORIAL_TRACKS, TutorialTrack } from './data/tutorials';
import { HardwareBlueprint } from './types/blueprint';
import { BreadboardComponent, CircuitProject, ComponentType } from './types/circuit';
import {
  applyColorThemeToDocument,
  CAT_LIGHT_THEME_COLORS,
  CAT_THEME_COLORS,
  isLightColor,
  loadStudioProfile,
  SavedProjectRecord,
  saveStudioProfile,
  StudioPage,
  StudioProfile,
  StudioWorkspaceMode,
} from './types/studio';

function isChunkLoadError(err: unknown): boolean {
  const msg = String((err as Error)?.message ?? err ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg)
  );
}

async function clearStaleCachesAndReload(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
    }
  } catch {
    // ignore cleanup errors
  }
  window.location.reload();
}

function lazyWithRetry<T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>
): React.LazyExoticComponent<T> {
  return React.lazy(() =>
    factory().catch(async (err) => {
      if (isChunkLoadError(err)) {
        const key = 'marolab_chunk_reload_at';
        const last = Number(window.sessionStorage.getItem(key) || '0');
        if (Date.now() - last > 10_000) {
          window.sessionStorage.setItem(key, String(Date.now()));
          await clearStaleCachesAndReload();
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw err;
    })
  );
}

const InteractiveLabPage = lazyWithRetry(() => import('./pages/InteractiveLabPage'));
const VirtualLabPage = lazyWithRetry(() => import('./pages/VirtualLabPage'));
const GuidesPage = lazyWithRetry(() => import('./pages/GuidesPage').then((m) => ({ default: m.GuidesPage })));
const HardwareBuilderPage = lazyWithRetry(() =>
  import('./pages/HardwareBuilderPage').then((m) => ({ default: m.HardwareBuilderPage }))
);
const ProjectsPage = lazyWithRetry(() => import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const Kl31001LabView = lazyWithRetry(() =>
  import('./components/Kl31001LabView').then((m) => ({ default: m.Kl31001LabView }))
);
const UnifiedRoboticsMcadArena = lazyWithRetry(() =>
  import('./components/UnifiedRoboticsMcadArena').then((m) => ({ default: m.UnifiedRoboticsMcadArena }))
);

function cloneProject(p: CircuitProject): CircuitProject {
  return JSON.parse(JSON.stringify(p)) as CircuitProject;
}

export default function App() {
  const { user, signingIn, authError, signInWithGoogle, signOutUser, clearAuthError } = useAuth();

  const [studioProfile, setStudioProfile] = useState<StudioProfile>(() => loadStudioProfile());
  const [page, setPage] = useState<StudioPage>(() => {
    try {
      const requested = new URLSearchParams(window.location.search).get('page');
      const allowed: StudioPage[] = [
        'home',
        'studio',
        'builder',
        'projects',
        'templates',
        'robotics',
        'kl31001',
        'interactive-lab',
        'virtual-lab',
        'guides',
      ];
      if (requested === 'robot-car-lab') return 'robotics';
      if (requested && allowed.includes(requested as StudioPage)) {
        return requested as StudioPage;
      }
    } catch {
      // ignore URL parsing errors
    }
    return 'home';
  });
  const [activeGuideSlug, setActiveGuideSlug] = useState<string | null>(() => {
    try {
      return new URLSearchParams(window.location.search).get('guide');
    } catch {
      return null;
    }
  });
  const [savedProjects, setSavedProjects] = useState<SavedProjectRecord[]>(() => loadSavedProjects());
  const [progress, setProgress] = useState<LearningProgressState>(() => loadLearningProgress());
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [maroEvent, setMaroEvent] = useState<MaroLiveEvent | null>(null);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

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
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);
  const syncedUidRef = useRef<string | null>(null);
  const savedProjectsRef = useRef<SavedProjectRecord[]>(savedProjects);
  const progressRef = useRef<LearningProgressState>(progress);
  savedProjectsRef.current = savedProjects;
  progressRef.current = progress;

  const [activeBlueprint, setActiveBlueprint] = useState<HardwareBlueprint | null>(null);
  const [pendingBuilderPrompt, setPendingBuilderPrompt] = useState<string | null>(null);
  const [pendingDynamicTutorial, setPendingDynamicTutorial] = useState<TutorialTrack | null>(null);
  const [importedStudioProjectForBuilder, setImportedStudioProjectForBuilder] = useState<CircuitProject | null>(null);

  useEffect(() => {
    if (!moreMenuOpen && !mobileMenuOpen && !accountMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setMobileMenuOpen(false);
        setAccountMenuOpen(false);
      }
    };
    const onPointer = (e: MouseEvent) => {
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
      if (accountMenuOpen && accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onPointer);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onPointer);
    };
  }, [moreMenuOpen, mobileMenuOpen, accountMenuOpen]);

  const emitMaroEvent = useCallback((ev: Omit<MaroLiveEvent, 'nonce'>) => {
    setMaroEvent({ ...ev, nonce: Date.now() + Math.random() });
  }, []);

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

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const seo = resolvePageSeo(page, activeGuideSlug, lang);
    document.title = seo.title;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';

    const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector<HTMLMetaElement>(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    const fullUrl = `${window.location.origin}${seo.canonicalPath}`;
    setMeta('meta[name="description"]', 'name', 'description', seo.description);
    setMeta('meta[name="keywords"]', 'name', 'keywords', seo.keywords);
    setMeta('meta[property="og:title"]', 'property', 'og:title', seo.title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', seo.description);
    setMeta('meta[property="og:url"]', 'property', 'og:url', fullUrl);
    setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', seo.title);
    setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', seo.description);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', fullUrl);

    let jsonLdEl = document.getElementById('maro-jsonld') as HTMLScriptElement | null;
    if (!jsonLdEl) {
      jsonLdEl = document.createElement('script');
      jsonLdEl.id = 'maro-jsonld';
      jsonLdEl.type = 'application/ld+json';
      document.head.appendChild(jsonLdEl);
    }
    jsonLdEl.textContent = JSON.stringify(buildJsonLd(page, activeGuideSlug, lang, window.location.origin));

    try {
      const targetUrl = new URL(window.location.href);
      targetUrl.searchParams.delete('page');
      targetUrl.searchParams.delete('guide');
      if (page !== 'home') {
        targetUrl.searchParams.set('page', page);
      }
      if (page === 'guides' && activeGuideSlug) {
        targetUrl.searchParams.set('guide', activeGuideSlug);
      }
      const nextRelative = `${targetUrl.pathname}${targetUrl.search}${targetUrl.hash}`;
      const currentRelative = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (nextRelative !== currentRelative) {
        window.history.replaceState(null, '', nextRelative);
      }
    } catch {
      // ignore history errors inside sandboxed frames
    }
  }, [page, activeGuideSlug, lang]);

  const updateStudioProfile = useCallback((patch: Partial<StudioProfile>) => {
    setStudioProfile((prev) => {
      const next = { ...prev, ...patch };
      saveStudioProfile(next);
      return next;
    });
  }, []);

  const handleToggleLightDark = useCallback(() => {
    setStudioProfile((prev) => {
      const currentlyLight = isLightColor(prev.customColors.panelBgHex);
      const nextBase = currentlyLight ? CAT_THEME_COLORS : CAT_LIGHT_THEME_COLORS;
      const keptAccent = prev.customColors.accentHex || prev.accentColor || nextBase.accentHex;
      const next: StudioProfile = {
        ...prev,
        theme: 'maro-cat',
        chromePresetId: 'maro-cat',
        uiStyle: 'maro',
        accentColor: keptAccent,
        customColors: {
          ...prev.customColors,
          chromeFrameHex: nextBase.chromeFrameHex,
          panelBgHex: nextBase.panelBgHex,
          canvasBgHex: nextBase.canvasBgHex,
          borderHex: nextBase.borderHex,
          viewportBgHex: nextBase.viewportBgHex,
          gridLineHex: nextBase.gridLineHex,
          breadboardBodyHex: nextBase.breadboardBodyHex,
          accentHex: keptAccent,
        },
      };
      saveStudioProfile(next);
      return next;
    });
  }, []);

  const runCloudSyncNow = useCallback(async () => {
    if (!user || !user.emailVerified) return;
    setSyncStatus('syncing');
    try {
      const merged = await syncAllOnSignIn(
        user,
        lang,
        savedProjectsRef.current,
        progressRef.current
      );
      saveProjectsList(merged.projects);
      setSavedProjects(merged.projects);
      saveLearningProgress(merged.progress);
      setProgress(merged.progress);
      setSyncStatus('synced');
    } catch {
      setSyncStatus('error');
    }
  }, [user, lang]);

  useEffect(() => {
    if (!user || !user.emailVerified) {
      syncedUidRef.current = null;
      setSyncStatus('idle');
      return;
    }
    if (syncedUidRef.current === user.uid) return;
    syncedUidRef.current = user.uid;
    void runCloudSyncNow();
  }, [user, runCloudSyncNow]);

  const handleMissionCompleted = useCallback(
    (trackId: string) => {
      setProgress((prev) => {
        const { next, newBadges } = recordMissionCompleted(prev, trackId);
        if (newBadges.length > 0) {
          const b = newBadges[0];
          emitMaroEvent({
            type: 'badge-earned',
            messageAr: `مبروك! حصلت على شارة "${b.titleAr}"!`,
            messageEn: `Badge unlocked: ${b.titleEn}!`,
          });
        }
        if (user && user.emailVerified) {
          setSyncStatus('syncing');
          void pushProgressToCloud(user, next)
            .then(() => setSyncStatus('synced'))
            .catch(() => setSyncStatus('error'));
        }
        return next;
      });
    },
    [user, emitMaroEvent]
  );

  const handleTruthTablePassed = useCallback(
    (trackId: string) => {
      setProgress((prev) => {
        const { next, newBadges } = recordTruthTablePassed(prev, trackId);
        if (newBadges.length > 0) {
          const b = newBadges[0];
          emitMaroEvent({
            type: 'badge-earned',
            messageAr: `مبروك! حصلت على شارة "${b.titleAr}"!`,
            messageEn: `Badge unlocked: ${b.titleEn}!`,
          });
        }
        if (user && user.emailVerified) {
          setSyncStatus('syncing');
          void pushProgressToCloud(user, next)
            .then(() => setSyncStatus('synced'))
            .catch(() => setSyncStatus('error'));
        }
        return next;
      });
    },
    [user, emitMaroEvent]
  );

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

  const isLightMode = isLightColor(studioProfile.customColors.panelBgHex);

  const handleSaveProjectToDashboard = useCallback(
    (proj: CircuitProject, thumbnailDataUrl?: string) => {
      setActiveProject(cloneProject(proj));
      setSavedProjects((prev) => {
        const res = upsertSavedProject(prev, proj, activeProjectId, thumbnailDataUrl, true);
        setActiveProjectId(res.savedId);
        const savedRec = res.records.find((r) => r.id === res.savedId);
        if (savedRec && user && user.emailVerified) {
          setSyncStatus('syncing');
          void pushProjectToCloud(user, savedRec)
            .then(() => setSyncStatus('synced'))
            .catch(() => setSyncStatus('error'));
        }
        return res.records;
      });
    },
    [activeProjectId, user]
  );

  const pinnedProjectsCount = useMemo(
    () => savedProjects.filter((p) => p.pinned).length,
    [savedProjects]
  );

  const paletteActions = useMemo<PaletteActionItem[]>(
    () => [
      { id: 'nav-home', group: 'Action', title: 'Go to Home Page', subtitle: 'Overview & Live 3D Hero', run: () => setPage('home') },
      { id: 'nav-builder', group: 'Action', title: 'Open AI Hardware Builder', subtitle: 'Prompt → Prototype, Guide, BOM, PCB & USB Flash', run: () => setPage('builder') },
      { id: 'nav-projects', group: 'Action', title: 'Open My Projects Dashboard', subtitle: 'Saved circuits & JSON import', run: () => setPage('projects') },
      { id: 'nav-templates', group: 'Action', title: 'Browse Templates & Arduino Kits', subtitle: 'Starter labs & robotics kits', run: () => setPage('templates') },
      { id: 'nav-robotics', group: 'Action', title: 'Open Robotics & 3D Lab', subtitle: '3D robots, Studio Builder, Prompt Arena, PID, IK & calculators', run: () => setPage('robotics') },
      { id: 'mode-3d', group: 'Action', title: 'Studio: 3D Build Workspace', subtitle: 'Breadboard & Wiring', run: () => { setPage('studio'); setWorkspaceMode('3d'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-solder', group: 'Action', title: 'Studio: Solder & Rework Bench', subtitle: 'Soldering Iron, Wick, Hot Air & Flip', run: () => { setPage('studio'); setWorkspaceMode('solder'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-pcb', group: 'Action', title: 'Studio: 2-Layer PCB CAD', subtitle: 'Auto-Route, Ground Pour, Gerber', run: () => { setPage('studio'); setWorkspaceMode('pcb'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'mode-kl31001', group: 'Action', title: 'Open KL-31001 Digital Logic Lab', subtitle: 'Standalone trainer: modules KL-33001..33006, patch cords, truth table & timing', run: () => setPage('kl31001') },
      { id: 'nav-interactive-lab', group: 'Action', title: 'Open 3D Lessons Lab (LED Lesson)', subtitle: 'Arabic RTL interactive LED circuit with switch, potentiometer & current flow', run: () => setPage('interactive-lab') },
      { id: 'nav-virtual-lab', group: 'Action', title: 'Open Virtual Arduino 3D Lab (Uno R3)', subtitle: 'Board explorer, Find quiz, assembly & servo-knob mission', run: () => setPage('virtual-lab') },
      { id: 'nav-robot-car-lab', group: 'Action', title: 'Open ESP32 Car in 3D Arena', subtitle: 'Obstacle radar, HC-SR04 raycast, live ESP32 code, tests & pinout inside Arena', run: () => { setPage('studio'); setWorkspaceMode('arena'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'nav-guides', group: 'Action', title: 'Open Electronics & Arduino Guides', subtitle: 'Bilingual tutorials: Arduino Uno, NE555, ESP32, Logic Gates & PCB', run: () => { setActiveGuideSlug(null); setPage('guides'); } },
      { id: 'mode-arena', group: 'Action', title: 'Robotics & 3D Lab: Imagined 3D Arena', subtitle: 'Prompt-driven 3D world & physics test suite', run: () => { setPage('studio'); setWorkspaceMode('arena'); setWorkspaceModeNonce((n) => n + 1); } },
      { id: 'toggle-light-dark', group: 'Action', title: 'Toggle Light / Dark Mode', subtitle: 'Switch between frosted light mode and dark obsidian mode', run: handleToggleLightDark },
      { id: 'open-theme', group: 'Action', title: 'Preferences: Customize Colors & Settings', subtitle: 'Customize every color, layout, Maro model & keybindings', run: () => setShowThemeCustomizer(true) },
    ],
    [handleToggleLightDark]
  );

  const navigateTo = (target: StudioPage) => {
    if (target !== 'guides') {
      setActiveGuideSlug(null);
    }
    setPage(target);
    setMoreMenuOpen(false);
    setMobileMenuOpen(false);
  };

  const unusedSuppressor = [
    ChevronDown,
    Cpu,
    Home,
    Lightbulb,
    Menu,
    Moon,
    Sun,
    Wrench,
    X,
    moreMenuOpen,
    mobileMenuOpen,
    accountMenuOpen,
    moreMenuRef,
    accountMenuRef,
    tr,
  ];
  void unusedSuppressor;

  const activePageContent = (
      <div key={page} className="flex-1 flex flex-col min-h-0 overflow-hidden cf-view-enter">
      {page === 'home' && (
        <HomePage
          lang={lang}
          profile={studioProfile}
          onNavigate={setPage}
          onOpenWorkspaceMode={(mode) => {
            setPage('studio');
            setWorkspaceMode(mode);
            setWorkspaceModeNonce((n) => n + 1);
          }}
          onOpenProject={(proj, mode) => openProjectInStudio(proj, mode ?? '3d')}
          onStartHardwarePrompt={(q) => {
            if (q) setPendingBuilderPrompt(q);
            setPage('builder');
          }}
        />
      )}

      {page === 'builder' && (
        <React.Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center studio-canvas text-[var(--text-secondary)] text-sm font-medium gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
              <span>{lang === 'ar' ? 'جارٍ تحميل منشئ العتاد...' : 'Loading Hardware Builder...'}</span>
            </div>
          }
        >
          <HardwareBuilderPage
            lang={lang}
            activeBlueprint={activeBlueprint}
            onChangeBlueprint={setActiveBlueprint}
            activeStudioProject={activeProject}
            importedStudioProject={importedStudioProjectForBuilder}
            onClearImportedStudioProject={() => setImportedStudioProjectForBuilder(null)}
            pendingPrompt={pendingBuilderPrompt}
            onClearPendingPrompt={() => setPendingBuilderPrompt(null)}
            onOpenInStudio={(proj, mode, options) => {
              setPendingDynamicTutorial(options?.tutorial ?? null);
              openProjectInStudio(proj, mode);
            }}
          />
        </React.Suspense>
      )}

      {(page === 'projects' || page === 'templates') && (
        <React.Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center studio-canvas text-[var(--text-secondary)] text-sm font-medium gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
              <span>{lang === 'ar' ? 'جارٍ تحميل المشاريع...' : 'Loading Projects...'}</span>
            </div>
          }
        >
          <ProjectsPage
            lang={lang}
            initialTab={page === 'templates' ? 'templates' : 'projects'}
            tabNonce={projectLoadNonce}
            projects={savedProjects}
            isSignedIn={Boolean(user)}
            syncStatus={syncStatus}
            onSignIn={() => void signInWithGoogle()}
            onOpenProject={(rec) => openProjectInStudio(rec.project, '3d', rec.id)}
            onNewProject={(proj) => openProjectInStudio(proj, '3d')}
            onOpenTemplate={(proj, mode) => openProjectInStudio(proj, mode ?? '3d')}
            onSpawnKitBundle={handleSpawnKitInStudio}
            onOpenRoboticsLab={() => setPage('robotics')}
            onDuplicateProject={(rec) => {
              const copy = cloneProject(rec.project);
              copy.name = `${rec.title} (Copy)`;
              const res = upsertSavedProject(savedProjects, copy, null, rec.thumbnailDataUrl, Boolean(rec.pinned));
              setSavedProjects(res.records);
              const savedRec = res.records.find((r) => r.id === res.savedId);
              if (savedRec && user && user.emailVerified) {
                setSyncStatus('syncing');
                void pushProjectToCloud(user, savedRec)
                  .then(() => setSyncStatus('synced'))
                  .catch(() => setSyncStatus('error'));
              }
            }}
            onTogglePinProject={(id) => {
              setSavedProjects((prev) => {
                const next = togglePinSavedProject(prev, id);
                const updated = next.find((r) => r.id === id);
                if (updated && user && user.emailVerified) {
                  setSyncStatus('syncing');
                  void pushProjectToCloud(user, updated)
                    .then(() => setSyncStatus('synced'))
                    .catch(() => setSyncStatus('error'));
                }
                return next;
              });
            }}
            onDeleteProject={(id) => {
              const next = savedProjects.filter((p) => p.id !== id);
              saveProjectsList(next);
              setSavedProjects(next);
              if (user && user.emailVerified) {
                setSyncStatus('syncing');
                void deleteProjectFromCloud(user, id)
                  .then(() => setSyncStatus('synced'))
                  .catch(() => setSyncStatus('error'));
              }
            }}
            onImportProjectRecord={(proj) => {
              const res = upsertSavedProject(savedProjects, proj, null, undefined, true);
              setSavedProjects(res.records);
              const savedRec = res.records.find((r) => r.id === res.savedId);
              if (savedRec && user && user.emailVerified) {
                setSyncStatus('syncing');
                void pushProjectToCloud(user, savedRec)
                  .then(() => setSyncStatus('synced'))
                  .catch(() => setSyncStatus('error'));
              }
              openProjectInStudio(proj, '3d', res.savedId);
            }}
          />
        </React.Suspense>
      )}

      {page === 'robotics' && (
        <React.Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center studio-canvas text-[var(--text-secondary)] text-sm font-medium gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
              <span>{lang === 'ar' ? 'جارٍ تحميل مختبر الروبوتات 3D...' : 'Loading Robotics 3D Arena...'}</span>
            </div>
          }
        >
          <UnifiedRoboticsMcadArena
            initialTab="arena"
            tabNonce={workspaceModeNonce}
            lang={lang}
            isLightMode={isLightMode}
            accentHex={studioProfile.accentColor}
            studioTheme={studioProfile.theme}
            customColors={studioProfile.customColors}
            project={activeProject}
            onExitToCircuit={() => {
              setPage('studio');
              setWorkspaceMode('3d');
              setWorkspaceModeNonce((n) => n + 1);
            }}
          />
        </React.Suspense>
      )}

      {page === 'kl31001' && (
        <React.Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center studio-canvas text-[var(--text-secondary)] text-sm font-medium gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
              <span>{lang === 'ar' ? 'جارٍ تحميل مختبر KL-31001...' : 'Loading KL-31001 Lab...'}</span>
            </div>
          }
        >
          <Kl31001LabView
            project={activeProject}
            lang={lang}
            onExitToCircuit={() => {
              setPage('studio');
              setWorkspaceMode('3d');
              setWorkspaceModeNonce((n) => n + 1);
            }}
          />
        </React.Suspense>
      )}

      {(page === 'interactive-lab' || page === 'virtual-lab') && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="shrink-0 h-10 px-3 sm:px-4 studio-surface border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage('virtual-lab')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  page === 'virtual-lab'
                    ? 'studio-accent-btn'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                {lang === 'ar' ? 'مختبر Arduino Uno 3D' : 'Arduino Uno 3D Lab'}
              </button>
              <button
                type="button"
                onClick={() => setPage('interactive-lab')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  page === 'interactive-lab'
                    ? 'studio-accent-btn'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                }`}
              >
                {lang === 'ar' ? 'درس دائرة LED التفاعلي' : 'Interactive LED Lesson'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setPage('studio');
                setWorkspaceMode('3d');
                setWorkspaceModeNonce((n) => n + 1);
              }}
              className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline whitespace-nowrap"
            >
              {lang === 'ar' ? 'العودة للاستوديو' : 'Back to Studio'}
            </button>
          </div>
          {page === 'interactive-lab' ? (
            <React.Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center studio-canvas text-[var(--text-secondary)] text-sm font-semibold">
                  {lang === 'ar' ? 'جارٍ تحميل المختبر ثلاثي الأبعاد...' : 'Loading 3D Interactive Lab...'}
                </div>
              }
            >
              <InteractiveLabPage />
            </React.Suspense>
          ) : (
            <React.Suspense
              fallback={
                <div className="flex-1 flex items-center justify-center studio-canvas text-[var(--text-secondary)] text-sm font-semibold">
                  {lang === 'ar' ? 'جارٍ تحميل مختبر Arduino الافتراضي 3D...' : 'Loading Virtual Arduino 3D Lab...'}
                </div>
              }
            >
              <VirtualLabPage />
            </React.Suspense>
          )}
        </div>
      )}

      {page === 'guides' && (
        <React.Suspense
          fallback={
            <div className="flex-1 flex items-center justify-center studio-canvas text-[var(--text-secondary)] text-sm font-medium gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
              <span>{lang === 'ar' ? 'جارٍ تحميل الأدلة...' : 'Loading Guides...'}</span>
            </div>
          }
        >
          <GuidesPage
            lang={lang}
            activeGuideSlug={activeGuideSlug}
            onSelectGuide={(slug) => setActiveGuideSlug(slug)}
            onLaunchGuideTarget={({ page: targetPage, mode, templateId }) => {
              if (templateId) {
                const tpl = STARTER_TEMPLATES.find((t) => t.id === templateId);
                if (tpl) {
                  openProjectInStudio(tpl.project, mode ?? '3d');
                  return;
                }
              }
              if (mode) {
                setWorkspaceMode(mode);
                setWorkspaceModeNonce((n) => n + 1);
              }
              setPage(targetPage);
            }}
          />
        </React.Suspense>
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
          progress={progress}
          onMissionEvent={emitMaroEvent}
          onMissionCompleted={handleMissionCompleted}
          onTruthTablePassed={handleTruthTablePassed}
          cameraGetterRef={cameraGetterRef}
          externalCameraPreset={externalCameraPreset}
          onSetExternalCameraPreset={setExternalCameraPreset}
          pendingQuickPlaceType={pendingQuickPlaceType}
          onClearQuickPlace={() => setPendingQuickPlaceType(null)}
          initialDynamicTutorial={pendingDynamicTutorial}
          onConsumePendingBuilderExtras={() => {
            setPendingDynamicTutorial(null);
          }}
          onOpenBuilderWithProject={(proj) => {
            setActiveProject(cloneProject(proj));
            setImportedStudioProjectForBuilder(cloneProject(proj));
            setPage('builder');
          }}
          onOpenBuilderWithPrompt={(q) => {
            if (q) setPendingBuilderPrompt(q);
            setPage('builder');
          }}
        />
      )}
      </div>
  );

  return (
    <div className="flex flex-col h-full w-full studio-canvas overflow-hidden">
      <MaroOsShell
        page={page}
        lang={lang}
        profile={studioProfile}
        isLightMode={isLightMode}
        workspaceMode={workspaceMode}
        savedProjects={savedProjects}
        pinnedCount={pinnedProjectsCount}
        user={
          user
            ? { displayName: user.displayName, email: user.email, photoURL: user.photoURL }
            : null
        }
        signingIn={signingIn}
        syncStatus={syncStatus}
        onNavigate={navigateTo}
        onSelectWorkspaceMode={(mode) => {
          setPage('studio');
          setWorkspaceMode(mode);
          setWorkspaceModeNonce((n) => n + 1);
        }}
        onOpenSavedProject={(rec) => openProjectInStudio(rec.project, '3d', rec.id)}
        onToggleLang={() => updateStudioProfile({ lang: lang === 'en' ? 'ar' : 'en' })}
        onToggleLightDark={handleToggleLightDark}
        onOpenSearch={() => setShowCommandPalette(true)}
        onOpenSettings={() => setShowThemeCustomizer(true)}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void signOutUser()}
      >
        {authError && (
          <div className="bg-amber-500/15 border-b border-amber-500/35 px-4 py-1.5 flex items-center justify-between gap-2 text-xs text-amber-500 dark:text-amber-200 shrink-0">
            <span className="truncate">{authError}</span>
            <button type="button" onClick={clearAuthError} className="font-semibold hover:underline shrink-0">
              {lang === 'ar' ? 'إغلاق' : 'Dismiss'}
            </button>
          </div>
        )}
        {activePageContent}
      </MaroOsShell>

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

      <MaroGuideWidget
        currentPage={page}
        lang={lang}
        isLightMode={isLightMode}
        accentHex={studioProfile.accentColor}
        settings={studioProfile.maro}
        progress={progress}
        liveEvent={maroEvent}
        onLaunchMission={(trackId, resetBoard) => {
          const track = TUTORIAL_TRACKS.find((t) => t.id === trackId);
          if (!track) return;
          setPendingDynamicTutorial(track);
          if (resetBoard) {
            openProjectInStudio(
              {
                version: 1,
                name: `${track.title} (Guided)`,
                dualBoard: track.boardCount > 1,
                boardCount: track.boardCount,
                mergedBoards: track.boardCount > 1,
                components: [],
                wires: [],
              },
              '3d'
            );
          } else {
            setPage('studio');
          }
        }}
        onUpdateSettings={(patch) =>
          updateStudioProfile({
            maro: {
              ...(studioProfile.maro ?? {
                enabled: true,
                style: 'classic' as const,
                size: 'md' as const,
                corner: 'bottom-start' as const,
                accentHex: '#1FD2E7',
                voiceEnabled: true,
                showHint: true,
              }),
              ...patch,
            },
          })
        }
      />

      <OfflineIndicator lang={lang} />
    </div>
  );
}
