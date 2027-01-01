import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Binary,
  BookOpen,
  Bot,
  ChevronRight,
  CircuitBoard,
  Cloud,
  CloudOff,
  Cpu,
  Flame,
  FolderKanban,
  Home,
  LayoutGrid,
  Loader2,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  NotebookPen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { tr } from '../data/i18n';
import { PWAInstallButton } from './PWAInstallButton';
import {
  SavedProjectRecord,
  StudioLang,
  StudioPage,
  StudioProfile,
  StudioWorkspaceMode,
} from '../types/studio';

interface MaroNavItem {
  id: StudioPage;
  labelAr: string;
  labelEn: string;
  accent: string;
  tintBg: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MARO_SECTION_ACCENT: Record<StudioPage, string> = {
  home: '#1FD2E7',
  studio: '#1FD2E7',
  builder: '#EF4444',
  projects: '#1FD2E7',
  templates: '#22C55E',
  'virtual-lab': '#22C55E',
  'interactive-lab': '#22C55E',
  robotics: '#1FD2E7',
  kl31001: '#A855F7',
  guides: '#1FD2E7',
};

const QUICK_NOTES_STORAGE_KEY = 'marolab_quick_notes_v1';

interface MaroOsShellProps {
  page: StudioPage;
  lang: StudioLang;
  profile: StudioProfile;
  isLightMode: boolean;
  workspaceMode: StudioWorkspaceMode;
  savedProjects: SavedProjectRecord[];
  pinnedCount: number;
  user: {
    displayName: string | null;
    email: string | null;
    photoURL: string | null;
  } | null;
  signingIn: boolean;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onNavigate: (page: StudioPage) => void;
  onSelectWorkspaceMode: (mode: StudioWorkspaceMode) => void;
  onOpenSavedProject: (record: SavedProjectRecord) => void;
  onToggleLang: () => void;
  onToggleLightDark?: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

type DrawerTab = 'workspace' | 'activity' | 'shortcuts';

/** Small hexagonal emblem wrapper matching the reference's slim left rail lab badges */
const HexBadge: React.FC<{ color: string; tint: string; active: boolean; children: React.ReactNode }> = ({
  color,
  tint,
  active,
  children,
}) => (
  <span
    className="relative w-8 h-8 rounded-[10px] flex items-center justify-center transition-all"
    style={{
      background: active
        ? `linear-gradient(135deg, ${color}36 0%, ${tint} 100%)`
        : tint,
      border: `1px solid ${active ? color : `${color}48`}`,
      boxShadow: active ? `0 0 14px -2px ${color}80` : 'none',
    }}
  >
    <svg
      viewBox="0 0 24 24"
      className="absolute inset-0 w-full h-full pointer-events-none opacity-45"
      aria-hidden="true"
    >
      <polygon
        points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"
        fill="none"
        stroke={color}
        strokeWidth="1.25"
      />
    </svg>
    <span className="relative z-10 inline-flex items-center justify-center" style={{ color }}>
      {children}
    </span>
  </span>
);

export const MaroOsShell: React.FC<MaroOsShellProps> = ({
  page,
  lang,
  profile,
  isLightMode,
  workspaceMode,
  savedProjects,
  pinnedCount,
  user,
  signingIn,
  syncStatus,
  onNavigate,
  onSelectWorkspaceMode,
  onOpenSavedProject,
  onToggleLang,
  onToggleLightDark,
  onOpenSearch,
  onOpenSettings,
  onSignIn,
  onSignOut,
  children,
}) => {
  const isAr = lang === 'ar';
  const [drawerOpen, setDrawerOpen] = useState<boolean>(() => page === 'home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('workspace');
  const [quickNotes, setQuickNotes] = useState<string>(() => {
    try {
      return window.localStorage.getItem(QUICK_NOTES_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });

  // Auto-open right panel on Home for launcher vibe, collapse in Studio for max canvas area
  useEffect(() => {
    if (page === 'studio') {
      setDrawerOpen(false);
    } else if (page === 'home') {
      setDrawerOpen(true);
    }
  }, [page]);

  const handleQuickNotesChange = (value: string) => {
    setQuickNotes(value);
    try {
      window.localStorage.setItem(QUICK_NOTES_STORAGE_KEY, value);
    } catch {
      // ignore storage quota errors
    }
  };

  const activeStageAccent = profile.customColors.accentHex || MARO_SECTION_ACCENT[page] || '#1FD2E7';

  const primaryRailItems: MaroNavItem[] = useMemo(
    () => [
      { id: 'home', labelAr: 'الرئيسية', labelEn: 'Home', accent: activeStageAccent, tintBg: 'transparent', icon: Home },
      { id: 'studio', labelAr: 'الاستوديو 3D', labelEn: '3D Studio', accent: activeStageAccent, tintBg: 'transparent', icon: LayoutGrid },
    ],
    [activeStageAccent]
  );

  const labRailItems: MaroNavItem[] = useMemo(
    () => [
      {
        id: 'robotics',
        labelAr: 'الروبوتات والسيارة والساحة',
        labelEn: 'Robotics, Arena & Car',
        accent: activeStageAccent,
        tintBg: `color-mix(in srgb, ${activeStageAccent} 16%, transparent)`,
        icon: Bot,
      },
      {
        id: 'virtual-lab',
        labelAr: 'المختبرات التعليمية 3D',
        labelEn: 'Guided 3D Labs',
        accent: activeStageAccent,
        tintBg: `color-mix(in srgb, ${activeStageAccent} 16%, transparent)`,
        icon: CircuitBoard,
      },
      {
        id: 'builder',
        labelAr: 'منشئ الأجهزة',
        labelEn: 'Hardware Builder',
        accent: activeStageAccent,
        tintBg: `color-mix(in srgb, ${activeStageAccent} 16%, transparent)`,
        icon: Sparkles,
      },
      {
        id: 'kl31001',
        labelAr: 'KL-31001 منطق رقمي',
        labelEn: 'KL-31001 Logic Lab',
        accent: activeStageAccent,
        tintBg: `color-mix(in srgb, ${activeStageAccent} 16%, transparent)`,
        icon: Binary,
      },
      {
        id: 'guides',
        labelAr: 'الأدلة التعليمية',
        labelEn: 'Learning Guides',
        accent: activeStageAccent,
        tintBg: `color-mix(in srgb, ${activeStageAccent} 16%, transparent)`,
        icon: BookOpen,
      },
    ],
    [activeStageAccent]
  );

  const capsuleTabs = useMemo(() => {
    if (page === 'studio') {
      return [
        { id: '3d', label: isAr ? 'تصميم 3D' : '3D Build', active: workspaceMode === '3d', onClick: () => onSelectWorkspaceMode('3d') },
        { id: '2d', label: isAr ? 'مخطط 2D' : '2D Top', active: workspaceMode === '2d', onClick: () => onSelectWorkspaceMode('2d') },
        { id: 'solder', label: isAr ? 'اللحام' : 'Solder', active: workspaceMode === 'solder', onClick: () => onSelectWorkspaceMode('solder') },
        { id: 'pcb', label: 'PCB CAD', active: workspaceMode === 'pcb', onClick: () => onSelectWorkspaceMode('pcb') },
      ];
    }
    return [
      { id: 'overview', label: isAr ? 'نظرة عامة' : 'Overview', active: page === 'home', onClick: () => onNavigate('home') },
      { id: 'studio', label: isAr ? 'الاستوديو' : 'Studio', active: false, onClick: () => onNavigate('studio') },
      { id: 'robotics', label: isAr ? 'الوحدات والروبوت' : 'Modules', active: page === 'robotics' || page === 'virtual-lab', onClick: () => onNavigate('robotics') },
      { id: 'projects', label: isAr ? 'المشاريع والقوالب' : 'Projects', active: page === 'projects' || page === 'templates', onClick: () => onNavigate('projects') },
      { id: 'guides', label: isAr ? 'الأدلة' : 'Guides', active: page === 'guides', onClick: () => onNavigate('guides') },
    ];
  }, [page, workspaceMode, isAr, onNavigate, onSelectWorkspaceMode]);

  const handleNav = (id: StudioPage) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  return (
    <div
      className="maro-os-shell flex h-full w-full overflow-hidden select-none"
      style={{ ['--stage-accent' as string]: activeStageAccent }}
    >
      {/* ===== 1. SLIM ICON RAIL ===== */}
      <aside
        aria-label={isAr ? 'تنقل مارو لاب' : 'Maro Lab Navigation'}
        className="maro-os-rail hidden md:flex flex-col items-center justify-between py-3.5 shrink-0 z-40"
      >
        <div className="flex flex-col items-center gap-2.5 w-full">
          {/* Glowing Cat Face Logo (frameless) */}
          <button
            type="button"
            onClick={() => handleNav('home')}
            title={isAr ? 'مارو لاب — الرئيسية' : 'Maro Lab — Home'}
            className="relative w-11 h-11 flex items-center justify-center mb-2 transition-transform hover:scale-105 bg-transparent"
          >
            <img
              src="/cat-face-logo.png"
              alt="Maro Lab"
              referrerPolicy="no-referrer"
              className="maro-logo-themed w-10 h-10 object-contain"
            />
          </button>

          {/* Primary Monochrome Home & Studio */}
          {primaryRailItems.map((item) => {
            const Icon = item.icon;
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={isAr ? item.labelAr : item.labelEn}
                style={{ ['--item-accent' as string]: activeStageAccent }}
                className={`maro-os-rail-btn ${
                  active
                    ? 'maro-os-rail-btn-active text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-[21px] h-[21px]" />
              </button>
            );
          })}

          {/* Subtle divider */}
          <div className="w-7 h-px my-1 bg-[var(--maro-hairline)]" />

          {/* 4 Colorful Rounded-Square Hexagonal Lab Emblems */}
          {labRailItems.map((item) => {
            const Icon = item.icon;
            const active =
              page === item.id ||
              (item.id === 'virtual-lab' && page === 'interactive-lab');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                title={isAr ? item.labelAr : item.labelEn}
                style={{ ['--item-accent' as string]: item.accent }}
                className={`maro-os-rail-btn ${
                  active ? 'maro-os-rail-btn-active' : 'hover:scale-105'
                }`}
              >
                <HexBadge color={item.accent} tint={item.tintBg} active={active}>
                  <Icon className="w-4 h-4" />
                </HexBadge>
              </button>
            );
          })}
        </div>

        {/* Bottom Utility Actions: PWA, Settings, User Avatar */}
        <div className="flex flex-col items-center gap-2 pt-2">
          <PWAInstallButton variant="icon" lang={lang} />
          <button
            type="button"
            onClick={onOpenSettings}
            title={isAr ? 'تخصيص الألوان والإعدادات' : 'Customize Colors & Settings'}
            className="w-10 h-10 rounded-xl flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <Settings className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => (user ? setDrawerOpen(true) : onSignIn())}
            title={
              user
                ? user.displayName || user.email || (isAr ? 'الحساب' : 'Account')
                : isAr ? 'تسجيل الدخول' : 'Sign in'
            }
            className="relative w-9 h-9 rounded-full overflow-hidden border border-[var(--maro-copper-line)] bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:border-[var(--accent-primary)] transition-colors"
          >
            {user?.photoURL ? (
              <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            ) : (
              <UserIcon className="w-4 h-4" />
            )}
            <span
              className={`absolute bottom-0 end-0 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--chrome-frame-bg)] ${
                syncStatus === 'error' ? 'bg-amber-400' : 'bg-[#22C55E]'
              }`}
            />
          </button>
        </div>
      </aside>

      {/* ===== 2. CENTER ATMOSPHERIC STAGE + TOP BAR ===== */}
      <div className="relative flex-1 min-w-0 h-full flex flex-col overflow-hidden maro-os-wash">
        <header className="maro-os-topbar shrink-0 h-14 px-4 sm:px-6 flex items-center justify-between gap-3 z-30">
          {/* Start: Mobile Menu + Two-Tone MaroLab Wordmark */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={tr(lang, 'menu')}
              className="md:hidden w-9 h-9 rounded-full border border-[var(--maro-hairline)] bg-[var(--bg-panel)] text-[var(--text-primary)] flex items-center justify-center shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleNav('home')}
              className="flex items-center gap-2 font-display text-[17px] sm:text-[19px] font-extrabold tracking-tight whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
            >
              <img
                src="/cat-face-logo.png"
                alt=""
                referrerPolicy="no-referrer"
                className="maro-logo-themed-sm md:hidden w-6 h-6 object-contain"
              />
              {isAr ? (
                <span className="text-[var(--text-primary)]">
                  مارو<span style={{ color: activeStageAccent }}>لاب</span>
                </span>
              ) : (
                <span className="text-[var(--text-primary)]">
                  Maro<span style={{ color: activeStageAccent }}>Lab</span>
                </span>
              )}
            </button>
          </div>

          {/* Center: Floating Capsule Tabs (High-contrast white active pill) */}
          <nav
            aria-label={isAr ? 'أقسام مساحة العمل' : 'Workspace tabs'}
            className="hidden sm:flex items-center gap-0.5 maro-os-capsule"
          >
            {capsuleTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={tab.onClick}
                className={`maro-os-tab ${tab.active ? 'maro-os-tab-active' : ''}`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* End: Compact Search + Light/Dark + Settings + Drawer Toggle */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              title={isAr ? 'بحث سريع (Ctrl+K)' : 'Quick Search (Ctrl+K)'}
              className="maro-os-omnibox hidden lg:inline-flex h-8 px-2.5 items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <kbd dir="ltr" className="cf-kbd text-[10px]">
                ⌘K
              </kbd>
            </button>

            {onToggleLightDark && (
              <button
                type="button"
                onClick={onToggleLightDark}
                title={
                  isLightMode
                    ? isAr ? 'التبديل إلى الوضع الداكن' : 'Switch to Dark Mode'
                    : isAr ? 'التبديل إلى الوضع المضيء' : 'Switch to Light Mode'
                }
                aria-label={
                  isLightMode
                    ? isAr ? 'الوضع الداكن' : 'Dark Mode'
                    : isAr ? 'الوضع المضيء' : 'Light Mode'
                }
                className="w-8 h-8 rounded-full border border-[var(--maro-hairline)] bg-[var(--bg-panel)]/70 hover:border-[var(--accent-primary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              >
                {isLightMode ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              title={
                drawerOpen
                  ? isAr ? 'إخفاء اللوحة الجانبية' : 'Hide side panel'
                  : isAr ? 'إظهار اللوحة الجانبية' : 'Show side panel'
              }
              aria-label={drawerOpen ? 'Hide panel' : 'Show panel'}
              className="hidden xl:inline-flex w-8 h-8 rounded-full border border-[var(--maro-hairline)] bg-[var(--bg-panel)]/70 hover:border-[var(--accent-primary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)] items-center justify-center transition-colors"
            >
              {drawerOpen ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
            </button>
          </div>
        </header>

        {/* Active Page Viewport */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden select-text">
          {children}
        </div>
      </div>

      {/* ===== 3. RIGHT SIDEBAR DRAWER ===== */}
      {drawerOpen && (
        <aside className="maro-os-drawer hidden xl:flex flex-col h-full shrink-0 z-30">
          {/* Top User Header */}
          <div className="px-4 pt-3.5 pb-3 flex items-center justify-between gap-2">
            {user ? (
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="relative shrink-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-full object-cover border border-[var(--maro-copper-line)]"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] flex items-center justify-center border border-[var(--maro-copper-line)]">
                      <UserIcon className="w-4 h-4" />
                    </div>
                  )}
                  <span
                    className={`absolute bottom-0 end-0 w-2.5 h-2.5 rounded-full ring-2 ring-[var(--bg-panel)] ${
                      syncStatus === 'error' ? 'bg-amber-400' : 'bg-[#22C55E]'
                    }`}
                  />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#22C55E]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                    <span>
                      {syncStatus === 'syncing'
                        ? isAr ? 'جارٍ المزامنة' : 'Syncing'
                        : syncStatus === 'error'
                        ? isAr ? 'خطأ' : 'Retry'
                        : isAr ? 'متصل' : 'Online'}
                    </span>
                  </div>
                  <div className="text-[13px] font-bold text-[var(--text-primary)] truncate">
                    {(user.displayName || user.email || 'Maro_User').split(' ')[0]}
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="flex items-center gap-2.5 text-start min-w-0 group"
              >
                <div className="relative w-9 h-9 rounded-full border border-[var(--maro-hairline)] bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 group-hover:border-[var(--accent-primary)] transition-colors">
                  {signingIn ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" />
                  ) : (
                    <LogIn className="w-4 h-4 text-[var(--text-primary)]" />
                  )}
                  <span className="absolute bottom-0 end-0 w-2.5 h-2.5 rounded-full bg-[#22C55E] ring-2 ring-[var(--bg-panel)]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-medium text-[#22C55E]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                    <span>{isAr ? 'جاهز محلياً' : 'Ready'}</span>
                  </div>
                  <div className="text-[12.5px] font-bold text-[var(--text-primary)] truncate group-hover:text-[var(--accent-primary)] transition-colors">
                    {isAr ? 'تسجيل الدخول' : 'Maro_Guest'}
                  </div>
                </div>
              </button>
            )}

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onToggleLang}
                className="h-7 px-2 rounded-full border border-[var(--maro-hairline)] bg-[var(--bg-elevated)]/80 hover:border-[var(--accent-primary)]/60 text-[10px] font-bold text-[var(--text-primary)] transition-colors"
              >
                {lang === 'en' ? 'AR' : 'EN'}
              </button>
              {user && (
                <button
                  type="button"
                  onClick={onSignOut}
                  title={tr(lang, 'signOut')}
                  className="w-7 h-7 rounded-full hover:bg-rose-500/15 text-[var(--text-muted)] hover:text-rose-500 flex items-center justify-center transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* 3 Icon Tabs */}
          <div className="flex border-b border-[var(--maro-hairline)] px-2">
            <button
              type="button"
              onClick={() => setDrawerTab('workspace')}
              title={isAr ? 'حالة المساحة والمشاريع' : 'Workspace Status'}
              className={`maro-os-drawer-tab ${drawerTab === 'workspace' ? 'maro-os-drawer-tab-active' : ''}`}
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('activity')}
              title={isAr ? 'المختبرات السريعة' : 'Quick Labs'}
              className={`maro-os-drawer-tab ${drawerTab === 'activity' ? 'maro-os-drawer-tab-active' : ''}`}
            >
              <Activity className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDrawerTab('shortcuts')}
              title={isAr ? 'الاختصارات والتنبيهات' : 'Shortcuts'}
              className={`maro-os-drawer-tab ${drawerTab === 'shortcuts' ? 'maro-os-drawer-tab-active' : ''}`}
            >
              <Bell className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Body */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-3 text-xs">
            {drawerTab === 'workspace' && (
              <>
                {/* Workspace Status Card (real interactive launch rows!) */}
                <div className="rounded-2xl border border-[var(--maro-hairline)] bg-[var(--bg-elevated)]/45 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold tracking-wider uppercase text-[var(--text-primary)]">
                        {isAr ? 'حالة المساحة' : 'WORKSPACE STATUS'}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                        {syncStatus === 'syncing'
                          ? isAr ? 'جارٍ المزامنة' : 'STATUS: SYNCING'
                          : isAr ? 'الحالة: متصل' : 'STATUS: ONLINE'}
                      </div>
                    </div>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#22C55E] shadow-[0_0_10px_#22C55E]" />
                  </div>

                  <div className="space-y-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onSelectWorkspaceMode('3d')}
                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/5 border border-transparent hover:border-[var(--maro-hairline)] transition-colors text-start"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--maro-accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          <Cpu className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                            {isAr ? 'محاكي Breadboard' : 'Breadboard Sim'}
                          </div>
                          <div className="text-[10px] text-[#22C55E] flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" />
                            <span>{isAr ? 'جاهز' : 'Ready'}</span>
                          </div>
                        </div>
                      </div>
                      <span className="w-5 h-3 rounded-full bg-[#22C55E]/25 border border-[#22C55E]/60 flex items-center justify-end px-0.5 shrink-0">
                        <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleNav('kl31001')}
                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/5 border border-transparent hover:border-[var(--maro-hairline)] transition-colors text-start"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--maro-accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          <Binary className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                            KL-31001
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--maro-secondary)' }} />
                            <span>{isAr ? 'متزامن' : 'Synced'}</span>
                          </div>
                        </div>
                      </div>
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onSelectWorkspaceMode('solder')}
                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/5 border border-transparent hover:border-[var(--maro-hairline)] transition-colors text-start"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--maro-accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          <Flame className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-[12px] font-semibold text-[var(--text-primary)] truncate">
                            {isAr ? 'منصة اللحام' : 'Soldering Bench'}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)] flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            <span>{isAr ? '2D / 3D جاهز' : '2D / 3D Ready'}</span>
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] rtl:rotate-180 shrink-0" />
                    </button>
                  </div>
                </div>

                {/* Recent Projects Compact Card */}
                <div className="rounded-2xl border border-[var(--maro-hairline)] bg-[var(--bg-elevated)]/35 p-3 space-y-2">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10.5px] font-bold tracking-wider uppercase text-[var(--text-primary)]">
                      {isAr ? 'المشاريع الأخيرة' : 'RECENT PROJECTS'}
                    </span>
                    <span className="text-[10px] font-mono-tech tabular-nums text-[var(--text-muted)]">
                      {pinnedCount > 0 ? `${pinnedCount}★ / ` : ''}
                      {savedProjects.length}
                    </span>
                  </div>

                  {savedProjects.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => handleNav('templates')}
                      className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[var(--maro-copper-line)] hover:bg-[var(--accent-primary)]/10 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <FolderKanban className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                      <span>{isAr ? 'تصفح القوالب الجاهزة' : 'Browse Starter Templates'}</span>
                    </button>
                  ) : (
                    <div className="space-y-1">
                      {savedProjects.slice(0, 3).map((rec) => (
                        <button
                          key={rec.id}
                          type="button"
                          onClick={() => onOpenSavedProject(rec)}
                          className="w-full px-2.5 py-2 rounded-xl hover:bg-white/5 border border-transparent hover:border-[var(--maro-hairline)] flex items-center justify-between gap-2 text-start transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-[11.5px] font-semibold text-[var(--text-primary)] truncate">
                              {rec.title}
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] font-mono-tech tabular-nums">
                              {rec.componentCount} {isAr ? 'عنصر' : 'parts'} · {rec.wireCount} {isAr ? 'سلك' : 'wires'}
                            </div>
                          </div>
                          <ChevronRight className="w-3 h-3 text-[var(--text-muted)] rtl:rotate-180 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {drawerTab === 'activity' && (
              <>
                <div className="px-1 text-[10.5px] font-bold tracking-wider uppercase text-[var(--text-muted)]">
                  {isAr ? 'المختبرات ثلاثية الأبعاد' : '3D Engineering Labs'}
                </div>
                {labRailItems.map((item) => {
                  const Icon = item.icon;
                  const active = page === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`w-full p-2.5 rounded-xl border flex items-center gap-2.5 text-start transition-colors ${
                        active
                          ? 'bg-[var(--bg-elevated)] border-[var(--maro-copper-line)] text-[var(--text-primary)]'
                          : 'bg-[var(--bg-elevated)]/45 hover:bg-[var(--bg-elevated)] border-[var(--maro-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <HexBadge color={item.accent} tint={item.tintBg} active={active}>
                        <Icon className="w-3.5 h-3.5" />
                      </HexBadge>
                      <span className="text-xs font-semibold truncate">
                        {isAr ? item.labelAr : item.labelEn}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="w-full mt-2 h-9 px-3 rounded-xl border border-[var(--maro-hairline)] bg-[var(--bg-elevated)]/65 hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2 transition-colors"
                >
                  <span
                    className="w-3 h-3 rounded-full shrink-0 border border-black/15 dark:border-white/25"
                    style={{ backgroundColor: profile.customColors.accentHex }}
                  />
                  <span>{isAr ? 'تخصيص الألوان' : 'Customize Colors'}</span>
                </button>
              </>
            )}

            {drawerTab === 'shortcuts' && (
              <div className="space-y-2">
                <div className="px-1 text-[10.5px] font-bold tracking-wider uppercase text-[var(--text-muted)]">
                  {isAr ? 'اختصارات لوحة المفاتيح' : 'Keyboard Shortcuts'}
                </div>
                <div className="space-y-1.5 text-[11px]">
                  {[
                    ['Ctrl K', isAr ? 'بحث سريع' : 'Quick Search'],
                    ['Space', isAr ? 'تشغيل / إيقاف' : 'Run / Stop'],
                    ['WASD', isAr ? 'قيادة سيارة الروبوت' : 'Drive Robot Car'],
                    ['M', isAr ? 'يدوي / تلقائي' : 'Auto / Manual'],
                    ['A', isAr ? 'توصيل تلقائي' : 'Auto-Wire'],
                    ['1–4', isAr ? 'زوايا الكاميرا' : 'Camera Views'],
                    ['R', isAr ? 'إعادة ضبط العرض' : 'Reset View'],
                  ].map(([k, desc]) => (
                    <div
                      key={k}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-elevated)]/55 border border-[var(--maro-hairline)]"
                    >
                      <span className="text-[var(--text-secondary)] truncate">{desc}</span>
                      <kbd dir="ltr" className="cf-kbd shrink-0">
                        {k}
                      </kbd>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Bottom Quick Notes (localStorage persisted) + Quick Command Button */}
          <div className="p-3 border-t border-[var(--maro-hairline)] space-y-2">
            <label className="block rounded-2xl border border-[var(--maro-hairline)] bg-[var(--bg-elevated)]/50 px-3 py-2 focus-within:border-[var(--accent-primary)]/60 transition-colors">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-[11px] font-bold text-[var(--text-primary)]">
                  {isAr ? 'ملاحظات سريعة' : 'Quick Notes'}
                </span>
                <NotebookPen className="w-3.5 h-3.5 text-[var(--text-muted)]" />
              </div>
              <textarea
                rows={2}
                value={quickNotes}
                onChange={(e) => handleQuickNotesChange(e.target.value)}
                placeholder={isAr ? 'اكتب ملاحظة لمشروعك...' : 'Add circuit notes...'}
                className="w-full resize-none bg-transparent text-[11px] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none select-text"
              />
            </label>

            <button
              type="button"
              onClick={onOpenSearch}
              className="w-full px-3 py-2.5 rounded-2xl border border-[var(--maro-hairline)] bg-[var(--bg-elevated)]/55 hover:border-[var(--accent-primary)]/50 flex items-center gap-2.5 text-start transition-colors"
            >
              <span className="w-7 h-7 rounded-xl bg-[var(--bg-panel)] border border-[var(--maro-hairline)] flex items-center justify-center text-[var(--text-secondary)] shrink-0">
                <MessageSquare className="w-3.5 h-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-bold text-[var(--text-primary)] truncate">
                  {isAr ? 'أوامر مارو السريعة' : 'Quick Commands'}
                </div>
                <div className="text-[10px] text-[var(--text-muted)] truncate">
                  {syncStatus === 'syncing'
                    ? isAr ? 'جارٍ المزامنة السحابية...' : 'Cloud sync in progress...'
                    : isAr ? 'اضغط Ctrl+K للبحث أو الفتح' : 'Press Ctrl+K to jump anywhere'}
                </div>
              </div>
              <Cloud className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 hidden" />
              {syncStatus === 'error' && <CloudOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
            </button>
          </div>
        </aside>
      )}

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-64 h-full bg-[var(--bg-panel)] border-e border-[var(--maro-hairline)] p-4 flex flex-col gap-2 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--maro-hairline)]">
              <span className="font-display font-bold text-[var(--text-primary)] flex items-center gap-2">
                <img
                  src="/cat-face-logo.png"
                  alt="Maro Lab"
                  referrerPolicy="no-referrer"
                  className="maro-logo-themed-sm w-6 h-6 object-contain"
                />
                {isAr ? 'مارو لاب' : 'Maro Lab'}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={tr(lang, 'close')}
                className="w-8 h-8 rounded-full border border-[var(--maro-hairline)] text-[var(--text-primary)] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {[...primaryRailItems, ...labRailItems].map((item) => {
              const Icon = item.icon;
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`w-full px-3 py-2.5 rounded-xl flex items-center gap-2.5 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--accent-primary)]/15 text-[var(--text-primary)] border border-[var(--maro-copper-line)]'
                      : 'text-[var(--text-secondary)] hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <span style={{ color: item.accent }} className="inline-flex shrink-0">
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{isAr ? item.labelAr : item.labelEn}</span>
                </button>
              );
            })}
            <div className="mt-auto space-y-2 pt-2">
              {onToggleLightDark && (
                <button
                  type="button"
                  onClick={onToggleLightDark}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--maro-hairline)] bg-[var(--bg-elevated)]/70 text-[var(--text-primary)] text-xs font-semibold flex items-center justify-center gap-2"
                >
                  {isLightMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  <span>
                    {isLightMode
                      ? isAr ? 'الوضع الداكن' : 'Dark Mode'
                      : isAr ? 'الوضع المضيء' : 'Light Mode'}
                  </span>
                </button>
              )}
              <PWAInstallButton
                variant="menu-item"
                lang={lang}
                onAction={() => setMobileMenuOpen(false)}
              />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenSettings();
                }}
                className="w-full px-3 py-2.5 rounded-full studio-accent-btn text-xs font-bold flex items-center justify-center gap-2"
              >
                <Settings className="w-4 h-4" />
                <span>{tr(lang, 'settingsLabel')}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

