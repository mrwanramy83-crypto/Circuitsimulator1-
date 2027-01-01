import React, { useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Copy,
  Download,
  FolderOpen,
  Loader2,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { ARDUINO_KIT_BUNDLES, KitBundleSpec } from '../data/kitCatalog';
import { tr } from '../data/i18n';
import { STARTER_TEMPLATES, TEMPLATE_EMPTY, TemplateEntry } from '../data/templates';
import { slugifyFilename, serializeCircuitJson, validateAndNormalizeProject } from '../engine/shareExport';
import { CircuitProject } from '../types/circuit';
import { SavedProjectRecord, StudioLang } from '../types/studio';
import pageProjectsBanner from '../assets/images/page_projects_banner_1798369865067.jpg';
import tplArduinoKit from '../assets/images/tpl_arduino_kit_1798369867721.jpg';
import tplDigitalLogic from '../assets/images/tpl_digital_logic_1798369867542.jpg';
import tplAnalogTimer from '../assets/images/tpl_analog_timer_1798369867386.jpg';
import tplPcbHardware from '../assets/images/tpl_pcb_hardware_1798369867536.jpg';

function getTemplateCover(category: TemplateEntry['category']): string {
  switch (category) {
    case 'Arduino Kits':
    case 'Microcontrollers':
      return tplArduinoKit;
    case 'Digital Logic ICs':
    case 'Counters & Displays':
      return tplDigitalLogic;
    case '555 Timers':
    case 'Basic Electronics':
      return tplAnalogTimer;
    default:
      return tplPcbHardware;
  }
}

function getProjectFallbackCover(tags: string[]): string {
  if (tags.includes('Arduino Kit')) return tplArduinoKit;
  if (tags.includes('Digital Logic')) return tplDigitalLogic;
  if (tags.includes('Analog')) return tplAnalogTimer;
  return tplPcbHardware;
}

interface ProjectsPageProps {
  lang?: StudioLang;
  initialTab?: 'projects' | 'templates';
  tabNonce?: number;
  projects: SavedProjectRecord[];
  isSignedIn?: boolean;
  syncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
  onSignIn?: () => void;
  onOpenProject: (record: SavedProjectRecord) => void;
  onNewProject: (proj: CircuitProject) => void;
  onDuplicateProject: (record: SavedProjectRecord) => void;
  onTogglePinProject?: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProjectRecord: (proj: CircuitProject) => void;
  onOpenTemplate?: (project: CircuitProject, workspaceMode?: '3d' | 'arena') => void;
  onSpawnKitBundle?: (bundle: KitBundleSpec) => void;
  onOpenRoboticsLab?: () => void;
}

const TAG_FILTERS = ['All', 'Arduino Kit', 'Digital Logic', 'Analog', 'Solder / PCB'] as const;

const TAG_LABELS_AR: Record<(typeof TAG_FILTERS)[number], string> = {
  All: 'الكل',
  'Arduino Kit': 'حقائب أردوينو',
  'Digital Logic': 'منطق رقمي',
  Analog: 'تناظري',
  'Solder / PCB': 'لحام وPCB',
};

type TemplateCategoryFilter = 'All' | TemplateEntry['category'];

const TEMPLATE_CATEGORIES: TemplateCategoryFilter[] = [
  'All',
  'Arduino Kits',
  'Counters & Displays',
  '555 Timers',
  'Digital Logic ICs',
  'Basic Electronics',
  'Microcontrollers',
];

const TEMPLATE_CATEGORY_AR: Record<TemplateCategoryFilter, string> = {
  All: 'الكل',
  'Arduino Kits': 'حقائب أردوينو',
  'Counters & Displays': 'عدادات وشاشات',
  '555 Timers': 'مؤقتات 555',
  'Digital Logic ICs': 'بوابات رقمية',
  'Basic Electronics': 'إلكترونيات أساسية',
  Microcontrollers: 'متحكمات دقيقة',
};

const DIFFICULTY_AR: Record<string, string> = {
  Beginner: 'مبتدئ',
  Intermediate: 'متوسط',
  Advanced: 'متقدم',
};

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  lang = 'en',
  initialTab = 'projects',
  tabNonce = 0,
  projects,
  isSignedIn = false,
  syncStatus = 'idle',
  onSignIn,
  onOpenProject,
  onNewProject,
  onDuplicateProject,
  onTogglePinProject,
  onDeleteProject,
  onImportProjectRecord,
  onOpenTemplate,
  onSpawnKitBundle,
  onOpenRoboticsLab,
}) => {
  const isAr = lang === 'ar';
  const [hubTab, setHubTab] = useState<'projects' | 'templates'>(initialTab);
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<(typeof TAG_FILTERS)[number]>('All');
  const [tplCat, setTplCat] = useState<TemplateCategoryFilter>('All');
  const fileRef = useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setHubTab(initialTab);
  }, [initialTab, tabNonce]);

  const filteredTemplates = useMemo(
    () => (tplCat === 'All' ? STARTER_TEMPLATES : STARTER_TEMPLATES.filter((t) => t.category === tplCat)),
    [tplCat]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      if (activeTag !== 'All' && !p.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [projects, query, activeTag]);

  const pinnedProjects = useMemo(() => filtered.filter((p) => p.pinned), [filtered]);
  const otherProjects = useMemo(() => filtered.filter((p) => !p.pinned), [filtered]);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = validateAndNormalizeProject(JSON.parse(String(reader.result)));
        if (parsed) onImportProjectRecord(parsed);
      } catch {
        // ignore invalid json
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportRecord = (rec: SavedProjectRecord) => {
    const data = serializeCircuitJson(rec.project, true);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugifyFilename(rec.title)}.json`;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
  };

  const renderProjectCard = (rec: SavedProjectRecord) => {
    const metaParts: string[] = [];
    if (rec.pinned) metaParts.push(isAr ? 'مثبّت' : 'Pinned');
    if (rec.tags.length > 0) metaParts.push(rec.tags.join(' · '));
    metaParts.push(new Date(rec.updatedAt).toLocaleDateString(isAr ? 'ar' : undefined));

    return (
      <article
        key={rec.id}
        className="cf-card-lift studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] studio-ui-radius-md overflow-hidden flex flex-col"
      >
        <button
          type="button"
          onClick={() => onOpenProject(rec)}
          className="w-full h-36 studio-inset border-b border-[var(--border-subtle)] flex items-center justify-center overflow-hidden group text-center"
        >
          {rec.thumbnailDataUrl ? (
            <img
              src={rec.thumbnailDataUrl}
              alt={rec.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
          ) : (
            <div className="relative w-full h-full">
              <img
                src={getProjectFallbackCover(rec.tags)}
                alt={rec.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover opacity-85 group-hover:scale-[1.04] transition-transform duration-300"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0C0D11]/90 via-[#0C0D11]/35 to-transparent" />
              <div className="absolute bottom-2.5 inset-x-3 flex items-center justify-between text-[11px] font-mono-tech text-[#F3FAFB]">
                <span className="drop-shadow">
                  {rec.componentCount} {isAr ? 'قطعة' : 'parts'} · {rec.wireCount} {isAr ? 'سلك' : 'wires'}
                </span>
                <span className="text-[var(--accent-primary)] font-semibold drop-shadow">
                  {isAr ? 'فتح ↗' : 'Open ↗'}
                </span>
              </div>
            </div>
          )}
        </button>

        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-snug truncate">
                {rec.title}
              </h3>
              {onTogglePinProject && (
                <button
                  type="button"
                  onClick={() => onTogglePinProject(rec.id)}
                  title={rec.pinned ? (isAr ? 'إلغاء التثبيت' : 'Unpin') : isAr ? 'تثبيت' : 'Pin'}
                  aria-label={rec.pinned ? (isAr ? 'إلغاء التثبيت' : 'Unpin') : isAr ? 'تثبيت' : 'Pin'}
                  className={`p-1 studio-ui-radius-sm shrink-0 transition-colors ${
                    rec.pinned
                      ? 'text-[var(--accent-primary)] hover:bg-slate-500/10'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10'
                  }`}
                >
                  {rec.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-[var(--text-muted)]">
              <span className="truncate">{metaParts.join(' · ')}</span>
              <span className="font-mono-tech text-[11px] shrink-0">
                {rec.componentCount}P · {rec.wireCount}W
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => onOpenProject(rec)}
              className="text-xs font-semibold text-[var(--accent-primary)] hover:underline"
            >
              {isAr ? 'فتح في الاستوديو' : 'Open'}
            </button>

            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => onDuplicateProject(rec)}
                title={isAr ? 'نسخ المشروع' : 'Duplicate'}
                aria-label={isAr ? 'نسخ المشروع' : 'Duplicate'}
                className="p-1.5 studio-ui-radius-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleExportRecord(rec)}
                title={isAr ? 'تصدير JSON' : 'Export JSON'}
                aria-label={isAr ? 'تصدير JSON' : 'Export JSON'}
                className="p-1.5 studio-ui-radius-sm text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-slate-500/10 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteProject(rec.id)}
                title={isAr ? 'حذف المشروع' : 'Delete'}
                aria-label={isAr ? 'حذف المشروع' : 'Delete'}
                className="p-1.5 studio-ui-radius-sm text-[var(--text-muted)] hover:text-rose-500 hover:bg-slate-500/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="flex-1 overflow-y-auto studio-canvas">
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportFile}
      />

      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-8 pb-16">
        <header className="cf-reveal relative overflow-hidden studio-ui-radius-lg border border-[var(--border-subtle)] bg-[#0C0D11] p-5 sm:p-7 flex flex-wrap items-end justify-between gap-4 shadow-xl">
          <img
            src={pageProjectsBanner}
            alt={isAr ? 'مختبر المشاريع والقوالب' : 'Projects and Templates Workbench'}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none select-none"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0C0D11]/95 via-[#0C0D11]/75 to-[#0C0D11]/45 rtl:bg-gradient-to-l pointer-events-none" />
          <div className="relative z-10 space-y-2 text-[#F3FAFB]">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white drop-shadow">
              {hubTab === 'projects'
                ? isAr ? 'مشاريعي' : 'My Projects'
                : isAr ? 'القوالب وحقائب أردوينو' : 'Templates & Kit Bundles'}
            </h1>
            <p className="text-sm text-slate-200/90 drop-shadow-sm">
              {hubTab === 'projects'
                ? isAr
                  ? `${projects.length} مشروع محفوظ جاهز للفتح الفوري في الاستوديو.`
                  : `${projects.length} saved ${projects.length === 1 ? 'circuit' : 'circuits'} ready to open in the Studio.`
                : isAr
                ? 'افتح دارات تناظرية ورقمية ومشاريع روبوتكس جاهزة مباشرةً في الاستوديو.'
                : 'Launch ready-to-run analog, digital logic, and robotics circuits directly in the Studio.'}
            </p>
            {/* Unified Projects / Templates Segmented Switcher */}
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-1 rounded-xl studio-inset border border-[var(--border-subtle)] gap-1">
                <button
                  type="button"
                  onClick={() => setHubTab('projects')}
                  className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition-all ${
                    hubTab === 'projects'
                      ? 'studio-accent-btn shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isAr ? `مشاريعي (${projects.length})` : `My Projects (${projects.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setHubTab('templates')}
                  className={`h-8 px-3.5 rounded-lg text-xs font-semibold transition-all ${
                    hubTab === 'templates'
                      ? 'studio-accent-btn shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isAr ? `القوالب الجاهزة (${STARTER_TEMPLATES.length})` : `Templates (${STARTER_TEMPLATES.length})`}
                </button>
              </div>
              {hubTab === 'projects' && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {isSignedIn ? (
                    <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                      {syncStatus === 'syncing' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                      ) : syncStatus === 'error' ? (
                        <CloudOff className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <Cloud className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      <span>
                        {syncStatus === 'syncing'
                          ? tr(lang, 'cloudSyncing')
                          : syncStatus === 'error'
                          ? tr(lang, 'cloudError')
                          : tr(lang, 'cloudSynced')}
                      </span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="inline-flex items-center gap-1.5 text-[var(--accent-primary)] hover:underline font-medium"
                    >
                      <CloudOff className="w-3.5 h-3.5" />
                      <span>
                        {isAr ? 'محفوظ محلياً · سجّل للمزامنة' : 'Local · Sign in to sync'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="relative z-10 flex items-center gap-2">
            {hubTab === 'templates' && onOpenRoboticsLab && (
              <button
                type="button"
                onClick={onOpenRoboticsLab}
                className="h-9 px-3.5 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap"
              >
                {isAr ? 'مختبر الروبوتات 3D' : '3D Robotics Lab'}
              </button>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-9 px-3.5 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
              <span>{isAr ? 'استيراد JSON' : 'Import JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onNewProject({
                  ...TEMPLATE_EMPTY,
                  name: isAr ? `مشروع جديد ${projects.length + 1}` : `New Workbench ${projects.length + 1}`,
                })
              }
              className="h-9 px-4 studio-ui-radius-md studio-accent-btn text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-95 transition-opacity"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'مشروع جديد' : 'New Project'}</span>
            </button>
          </div>
        </header>

        {hubTab === 'templates' ? (
          <div className="space-y-10">
            <nav className="flex items-center gap-1 border-b border-[var(--border-subtle)] overflow-x-auto no-scrollbar">
              {TEMPLATE_CATEGORIES.map((c) => {
                const active = tplCat === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setTplCat(c)}
                    className={`relative px-3 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                      active
                        ? 'text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span>{isAr ? TEMPLATE_CATEGORY_AR[c] : c}</span>
                    {active && (
                      <span className="absolute inset-x-2 bottom-0 h-0.5 bg-[var(--accent-primary)]" />
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredTemplates.map((tpl) => {
                const diffColor =
                  tpl.difficulty === 'Beginner'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : tpl.difficulty === 'Intermediate'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-rose-600 dark:text-rose-400';

                return (
                  <article
                    key={tpl.id}
                    className="cf-card-lift group studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] studio-ui-radius-md overflow-hidden flex flex-col justify-between"
                  >
                    <div className="relative h-36 w-full overflow-hidden bg-[#0C0D11] border-b border-[var(--border-subtle)]">
                      <img
                        src={getTemplateCover(tpl.category)}
                        alt={tpl.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0C0D11]/90 via-[#0C0D11]/25 to-transparent" />
                      <div className="absolute bottom-2 inset-x-3 text-[11px] text-slate-100 flex items-center justify-between gap-2">
                        <span className="truncate font-medium drop-shadow">
                          {isAr ? TEMPLATE_CATEGORY_AR[tpl.category] : tpl.category}
                        </span>
                        <span className={`font-bold shrink-0 drop-shadow ${diffColor}`}>
                          {isAr ? DIFFICULTY_AR[tpl.difficulty] ?? tpl.difficulty : tpl.difficulty}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                          {tpl.title}
                        </h3>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {tpl.subtitle}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                        <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
                          {tpl.project.components.length} {isAr ? 'قطعة' : 'parts'} · {tpl.project.wires.length}{' '}
                          {isAr ? 'سلك' : 'wires'}
                        </span>
                        <div className="flex items-center gap-3 shrink-0">
                          {tpl.category === 'Arduino Kits' && onOpenTemplate && (
                            <button
                              type="button"
                              onClick={() => onOpenTemplate(tpl.project, 'arena')}
                              className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap transition-colors"
                            >
                              {isAr ? 'الساحة 3D' : '3D World'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTemplate ? onOpenTemplate(tpl.project, '3d') : onNewProject(tpl.project)
                            }
                            className="h-8 px-3 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap transition-colors"
                          >
                            {isAr ? 'فتح' : 'Open'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {onSpawnKitBundle && (
              <section className="space-y-5 pt-8 border-t border-[var(--border-subtle)]">
                <div className="space-y-1">
                  <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight">
                    {isAr ? 'حقائب العتاد الكاملة' : 'Hardware Kit Bundles'}
                  </h2>
                  <p className="text-xs sm:text-sm text-[var(--text-secondary)]">
                    {isAr
                      ? 'أضف جميع مكونات الحقيبة دفعة واحدة داخل الاستوديو.'
                      : 'Spawn every part from a kit straight onto your workbench.'}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {ARDUINO_KIT_BUNDLES.map((kit, idx) => (
                    <article
                      key={kit.id}
                      className="cf-card-lift group studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] studio-ui-radius-md overflow-hidden flex flex-col justify-between"
                    >
                      <div className="relative h-32 w-full overflow-hidden bg-[#0C0D11] border-b border-[var(--border-subtle)]">
                        <img
                          src={idx % 3 === 1 ? tplPcbHardware : idx % 3 === 2 ? tplDigitalLogic : tplArduinoKit}
                          alt={kit.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#0C0D11]/85 via-transparent to-transparent" />
                      </div>
                      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                        <div className="space-y-1">
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{kit.name}</h3>
                          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{kit.subtitle}</p>
                        </div>

                        <div className="flex items-center justify-between gap-3 pt-3 border-t border-[var(--border-subtle)]">
                          <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
                            {kit.items.length} {isAr ? 'مكون' : 'components'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onSpawnKitBundle(kit)}
                            className="h-8 px-3 studio-ui-radius-sm studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap transition-colors"
                          >
                            {isAr ? 'إضافة الحقيبة' : 'Spawn Kit'}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
        ) : (
        <>

        {/* Search & Underline Tag Filters */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
          <nav className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-3">
            {TAG_FILTERS.map((tag) => {
              const active = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setActiveTag(tag)}
                  className={`relative px-3 py-2.5 text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{isAr ? TAG_LABELS_AR[tag] : tag}</span>
                  {active && (
                    <span className="absolute inset-x-2 bottom-0 h-0.5 bg-[var(--accent-primary)]" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="relative w-full md:w-64 shrink-0">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'ابحث في مشاريعك...' : 'Search projects...'}
              className="w-full h-9 studio-ui-radius-md studio-surface border border-[var(--border-subtle)] ps-9 pe-3 text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="studio-surface border border-[var(--border-subtle)] studio-ui-radius-md py-14 px-6 text-center space-y-2">
            <FolderOpen className="w-7 h-7 mx-auto text-[var(--text-muted)]" />
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              {isAr ? 'لا توجد مشاريع مطابقة' : 'No matching projects'}
            </div>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mx-auto">
              {isAr
                ? 'أنشئ مشروعاً جديداً أو احفظ تصميمك من الاستوديو لتجده هنا.'
                : 'Create a new workbench or save a project from the Studio to find it here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {pinnedProjects.length > 0 && (
              <section className="space-y-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-2">
                  <span>{isAr ? 'المشاريع المثبتة' : 'Pinned'}</span>
                  <span className="font-mono-tech text-xs font-normal text-[var(--text-muted)]">
                    {pinnedProjects.length}
                  </span>
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {pinnedProjects.map((rec) => renderProjectCard(rec))}
                </div>
              </section>
            )}

            {otherProjects.length > 0 && (
              <section className="space-y-4">
                {pinnedProjects.length > 0 && (
                  <h2 className="text-sm font-semibold text-[var(--text-secondary)] flex items-center gap-2">
                    <span>{isAr ? 'جميع المشاريع' : 'All saved'}</span>
                    <span className="font-mono-tech text-xs font-normal text-[var(--text-muted)]">
                      {otherProjects.length}
                    </span>
                  </h2>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {otherProjects.map((rec) => renderProjectCard(rec))}
                </div>
              </section>
            )}
          </div>
        )}
        </>
        )}
      </div>
    </div>
  );
};
