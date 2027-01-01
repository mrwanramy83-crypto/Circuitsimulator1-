import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Boxes,
  ChevronLeft,
  ChevronRight,
  CircuitBoard,
  ExternalLink,
  Globe,
  LayoutGrid,
  List,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ComponentThumbnailSvg } from './ComponentThumbnailSvg';
import { COMPONENT_CATALOG, PROTOBOARD_VARIANTS } from '../data/components';
import { ARDUINO_KIT_BUNDLES, KitBundleSpec } from '../data/kitCatalog';
import { tr } from '../data/i18n';
import { PROTO_SIZE_PRESETS } from '../engine/breadboard';
import {
  CATALOG_PRIMARY_TABS,
  CatalogPrimaryTab,
  filterCatalogItems,
  getPrimaryTabLabel,
  IC_SUB_FILTERS,
  IcSubFilter,
  isIcComponent,
  isSensorComponent,
  matchesPrimaryTab,
  SENSOR_SUB_FILTERS,
  SensorSubFilter,
} from '../engine/catalogFilter';
import {
  ComponentCategory,
  ComponentType,
  ProtoBoardConfig,
  ProtoBoardSize,
} from '../types/circuit';
import { CustomModuleDefinition, StudioLang } from '../types/studio';

interface ComponentDrawerProps {
  open: boolean;
  onToggleOpen: () => void;
  pendingPlaceType: ComponentType | null;
  onPickComponent: (type: ComponentType) => void;
  onDragStartComponent?: (type: ComponentType | null) => void;
  variant?: 'responsive' | 'desktop-embedded' | 'mobile-sheet';
  lang?: StudioLang;
  protoConfig?: ProtoBoardConfig;
  onChangeProtoConfig?: (cfg: ProtoBoardConfig) => void;
  customModules?: CustomModuleDefinition[];
  onPlaceCustomModule?: (mod: CustomModuleDefinition) => void;
  onDeleteCustomModule?: (id: string) => void;
  onOpenCustomIcCreator?: () => void;
  onOpenSaveModule?: () => void;
  onSpawnKitBundle?: (bundle: KitBundleSpec) => void;
}

const CATEGORY_ORDER: ComponentCategory[] = [
  'resistor',
  'power',
  'diode_led',
  'cap_ind',
  'switch',
  'analog_drv',
  'logic74',
  'cmos4000',
  'mcu',
  'shield',
  'sensor',
  'kit_weather',
  'kit_robotics',
  'kit_smarthome',
  'kit_cnc',
  'actuator',
  'instrument',
];

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const firstToken = q.split(/\s+/)[0] ?? '';
  if (!firstToken) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(firstToken.toLowerCase());
  if (idx === -1) return <>{text}</>;
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + firstToken.length);
  const after = text.slice(idx + firstToken.length);
  return (
    <>
      {before}
      <mark className="bg-cyan-500/25 text-cyan-200 rounded-sm px-0.5">{match}</mark>
      {after}
    </>
  );
}

let _transparentDragImg: HTMLImageElement | null = null;
function getTransparentDragImage(): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;
  if (!_transparentDragImg) {
    const img = new Image();
    img.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    _transparentDragImg = img;
  }
  return _transparentDragImg;
}

export const ComponentDrawer: React.FC<ComponentDrawerProps> = ({
  open,
  onToggleOpen,
  pendingPlaceType,
  onPickComponent,
  onDragStartComponent,
  variant = 'responsive',
  lang = 'en',
  protoConfig,
  onChangeProtoConfig,
  customModules = [],
  onPlaceCustomModule,
  onDeleteCustomModule,
  onOpenCustomIcCreator,
  onOpenSaveModule,
  onSpawnKitBundle,
}) => {
  const [filter, setFilter] = useState<CatalogPrimaryTab>('all');
  const [icSubFilter, setIcSubFilter] = useState<IcSubFilter>('all');
  const [sensorSubFilter, setSensorSubFilter] = useState<SensorSubFilter>('all');
  const [viewLayout, setViewLayout] = useState<'grid' | 'list'>('grid');
  const [query, setQuery] = useState('');
  const [semanticMatches, setSemanticMatches] = useState<Map<string, number> | null>(null);
  const [semanticBusy, setSemanticBusy] = useState(false);
  const [datasheetOpen, setDatasheetOpen] = useState(false);
  const [datasheetBusy, setDatasheetBusy] = useState(false);
  const [datasheetResult, setDatasheetResult] = useState<{
    answer: string;
    sources: Array<{ title: string; uri: string }>;
    suggestedTypes: ComponentType[];
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tabsScrollRef = useRef<HTMLDivElement | null>(null);

  const allItems = useMemo(() => {
    const items = Object.values(COMPONENT_CATALOG).filter((it) => it.type !== 'CUSTOM_IC');
    return items.sort(
      (a, b) => CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category)
    );
  }, []);

  // '/' shortcut focuses search input cleanly when catalog is active
  useEffect(() => {
    if (variant !== 'desktop-embedded' && !open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (searchInputRef.current) {
        e.preventDefault();
        searchInputRef.current.focus();
        searchInputRef.current.select();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variant, open]);

  const runSmartSearch = async () => {
    const q = query.trim();
    if (!q || semanticBusy) return;
    setSemanticBusy(true);
    try {
      const res = await fetch('/api/semantic-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          items: allItems.map((it) => ({
            id: it.type,
            text: `${it.name} ${it.shortName} ${it.category} ${it.description}`,
          })),
          topK: 20,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { matches?: Array<{ id: string; score: number }> };
        const map = new Map<string, number>();
        for (const m of data.matches ?? []) map.set(m.id, m.score);
        setSemanticMatches(map);
      }
    } finally {
      setSemanticBusy(false);
    }
  };

  const runDatasheetFinder = async () => {
    const q = query.trim() || 'NE555 TL072 IRF540N DB107';
    if (datasheetBusy) return;
    setDatasheetOpen(true);
    setDatasheetBusy(true);
    try {
      const res = await fetch('/api/ai-search-parts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q, lang }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          answer?: string;
          sources?: Array<{ title: string; uri: string }>;
          suggestedTypes?: string[];
        };
        setDatasheetResult({
          answer: data.answer || '',
          sources: Array.isArray(data.sources) ? data.sources : [],
          suggestedTypes: (data.suggestedTypes ?? []).filter((t): t is ComponentType =>
            Boolean(COMPONENT_CATALOG[t as ComponentType])
          ),
        });
      }
    } finally {
      setDatasheetBusy(false);
    }
  };

  const filteredItems = useMemo(
    () =>
      filterCatalogItems({
        items: allItems,
        tab: filter,
        icSub: icSubFilter,
        sensorSub: sensorSubFilter,
        query,
        semanticScores: semanticMatches,
      }),
    [allItems, filter, icSubFilter, sensorSubFilter, query, semanticMatches]
  );

  // Global search matches across ALL parts so tab switches & cross-tab hints are instant
  const allQueryMatches = useMemo(() => {
    if (!query.trim()) return allItems;
    return filterCatalogItems({
      items: allItems,
      tab: 'all',
      query,
      semanticScores: semanticMatches,
    });
  }, [allItems, query, semanticMatches]);

  // Live per-tab counts (reflects search query when searching, or total per category otherwise)
  const tabCounts = useMemo(() => {
    const source = query.trim() ? allQueryMatches : allItems;
    const counts = new Map<CatalogPrimaryTab, number>();
    for (const tab of CATALOG_PRIMARY_TABS) {
      if (tab.id === 'protoboard') {
        counts.set(tab.id, PROTOBOARD_VARIANTS.length);
      } else if (tab.id === 'kit_bundles') {
        counts.set(tab.id, ARDUINO_KIT_BUNDLES.length);
      } else if (tab.id === 'custom_modules') {
        counts.set(tab.id, customModules.length);
      } else if (tab.id === 'all') {
        counts.set(tab.id, source.length);
      } else {
        let count = 0;
        for (const item of source) {
          if (matchesPrimaryTab(item, tab.id, 'all', 'all')) count++;
        }
        counts.set(tab.id, count);
      }
    }
    return counts;
  }, [allItems, allQueryMatches, query, customModules.length]);

  const filteredBundles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ARDUINO_KIT_BUNDLES;
    return ARDUINO_KIT_BUNDLES.filter(
      (b) => b.name.toLowerCase().includes(q) || b.subtitle.toLowerCase().includes(q)
    );
  }, [query]);

  const filteredBoards = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PROTOBOARD_VARIANTS;
    return PROTOBOARD_VARIANTS.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.shortName.toLowerCase().includes(q) ||
        b.description.toLowerCase().includes(q)
    );
  }, [query]);

  const filteredCustomModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customModules;
    return customModules.filter((m) => m.name.toLowerCase().includes(q));
  }, [customModules, query]);

  const selectSizePreset = (sz: Exclude<ProtoBoardSize, 'custom'>) => {
    if (!onChangeProtoConfig) return;
    const base = protoConfig ?? PROTOBOARD_VARIANTS[0].defaultConfig;
    const dims = PROTO_SIZE_PRESETS[sz];
    const hasDipTrench = base.variant === 'breadboard' || base.variant.startsWith('perma_');
    onChangeProtoConfig({
      ...base,
      size: sz,
      rows: dims.rows,
      cols: hasDipTrench ? 10 : dims.cols,
    });
  };

  const handleSelectPrimaryTab = (tabId: CatalogPrimaryTab) => {
    setFilter(tabId);
    if (tabId !== 'ics') setIcSubFilter('all');
    if (tabId !== 'sensor') setSensorSubFilter('all');
  };

  const scrollTabs = (dir: -1 | 1) => {
    const el = tabsScrollRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * 140, behavior: 'smooth' });
  };

  const isSpecialTab = filter === 'protoboard' || filter === 'custom_modules' || filter === 'kit_bundles';
  const activeCount =
    filter === 'kit_bundles'
      ? filteredBundles.length
      : filter === 'protoboard'
      ? filteredBoards.length
      : filter === 'custom_modules'
      ? filteredCustomModules.length
      : filteredItems.length;

  const renderInnerLibrary = (isMobile: boolean) => (
    <div className="flex flex-col h-full overflow-hidden studio-surface">
      {/* Header + Real-Time Search + Category Tab Switcher */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[var(--border-subtle)] space-y-2 shrink-0 studio-surface">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] opacity-80 tabular-nums min-w-0">
            <span className="font-semibold text-[var(--text-primary)] truncate">{tr(lang, 'componentLibrary')}</span>
            <span aria-hidden="true">·</span>
            <span className="shrink-0">
              {activeCount}{' '}
              {filter === 'kit_bundles'
                ? lang === 'ar'
                  ? 'عدة'
                  : 'kits'
                : filter === 'protoboard'
                ? lang === 'ar'
                  ? 'بوردة'
                  : 'boards'
                : filter === 'custom_modules'
                ? lang === 'ar'
                  ? 'وحدة'
                  : 'modules'
                : lang === 'ar'
                ? 'قطعة'
                : 'parts'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {!isSpecialTab && (
              <div className="flex items-center rounded-md studio-inset border border-[var(--border-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewLayout('grid')}
                  title={lang === 'ar' ? 'عرض شبكة (Tinkercad)' : 'Grid View'}
                  aria-label="Grid view"
                  className={`p-1 rounded transition-colors ${
                    viewLayout === 'grid' ? 'studio-accent-btn' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewLayout('list')}
                  title={lang === 'ar' ? 'عرض قائمة' : 'List View'}
                  aria-label="List view"
                  className={`p-1 rounded transition-colors ${
                    viewLayout === 'list' ? 'studio-accent-btn' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  <List className="w-3 h-3" />
                </button>
              </div>
            )}
            {onOpenCustomIcCreator && (
              <button
                type="button"
                onClick={onOpenCustomIcCreator}
                className="flex items-center gap-1 px-2 py-1 rounded-md studio-accent-btn text-[10.5px] font-semibold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              >
                <Plus className="w-3 h-3" /> {tr(lang, 'createCustomIc')}
              </button>
            )}
            {isMobile && (
              <button
                type="button"
                onClick={onToggleOpen}
                aria-label="Close component drawer"
                className="p-1.5 rounded-md studio-elevated border border-[var(--border-subtle)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Real-Time Search Filter Input */}
        <div className="relative flex items-center gap-1">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 opacity-60 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              aria-label={lang === 'ar' ? 'بحث فوري في مكتبة القطع' : 'Search component catalog'}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                if (!next.trim()) setSemanticMatches(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setQuery('');
                  setSemanticMatches(null);
                  e.currentTarget.blur();
                } else if (e.key === 'Enter' && query.trim()) {
                  void runSmartSearch();
                }
              }}
              placeholder={
                lang === 'ar'
                  ? 'بحث: مقاومة، 555، شريحة، حساس...'
                  : 'Search components... (/)'
              }
              className="w-full rounded-lg studio-inset border border-[var(--border-subtle)] pl-8 pr-7 py-1.5 text-xs placeholder:opacity-50 focus:outline-none focus:border-cyan-500/80 transition-colors"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  setSemanticMatches(null);
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={!query.trim() || semanticBusy}
            onClick={() => void runSmartSearch()}
            title={lang === 'ar' ? 'بحث دلالي ذكي' : 'AI Semantic Match'}
            className="px-2 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-[var(--accent-primary)] text-[10.5px] font-semibold shrink-0 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void runDatasheetFinder()}
            title={lang === 'ar' ? 'بحث Datasheet من الويب' : 'Datasheet Lookup'}
            className="px-2 py-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-emerald-500/60 text-emerald-500 text-[10.5px] font-semibold shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
          >
            <Globe className="w-3.5 h-3.5" />
          </button>
        </div>

        {datasheetOpen && (
          <div className="rounded-xl studio-inset border border-[var(--accent-primary)]/40 p-2.5 text-[11px] space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--accent-primary)] flex items-center gap-1">
                <Globe className="w-3.5 h-3.5" />
                {lang === 'ar' ? 'باحث Proteus & Datasheet' : 'Proteus Datasheet Finder'}
              </span>
              <button type="button" onClick={() => setDatasheetOpen(false)} className="opacity-70 hover:opacity-100">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {datasheetBusy ? (
              <div className="text-[var(--text-secondary)]">{lang === 'ar' ? 'جاري البحث في أوراق البيانات...' : 'Searching datasheets...'}</div>
            ) : datasheetResult ? (
              <div className="space-y-1.5">
                <p className="text-[var(--text-primary)] leading-snug max-h-28 overflow-y-auto whitespace-pre-line">
                  {datasheetResult.answer}
                </p>
                {datasheetResult.suggestedTypes.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {datasheetResult.suggestedTypes.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => {
                          onPickComponent(st);
                          if (isMobile) onToggleOpen();
                        }}
                        className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-500/50 text-cyan-800 dark:text-cyan-200 text-[10px] font-mono-tech"
                      >
                        + {COMPONENT_CATALOG[st]?.shortName ?? st}
                      </button>
                    ))}
                  </div>
                )}
                {datasheetResult.sources.length > 0 && (
                  <div className="flex flex-col gap-0.5 pt-1 border-t border-[var(--border-subtle)]">
                    {datasheetResult.sources.slice(0, 3).map((s) => (
                      <a
                        key={s.uri}
                        href={s.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[10px] text-emerald-400 hover:underline flex items-center gap-1 truncate"
                      >
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{s.title}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}

        {/* Single-Row Horizontal Category Tab Switcher */}
        <div className="flex items-center gap-1">
          {!isMobile && (
            <button
              type="button"
              aria-label="Scroll categories left"
              onClick={() => scrollTabs(-1)}
              className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-slate-500/15 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}
          <div
            ref={tabsScrollRef}
            role="tablist"
            aria-label={lang === 'ar' ? 'تصنيفات القطع' : 'Component categories'}
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5"
          >
            {CATALOG_PRIMARY_TABS.map((tab) => {
              const isSelected = filter === tab.id;
              const count = tabCounts.get(tab.id) ?? 0;
              const dimmed = Boolean(query.trim()) && count === 0 && !isSelected && tab.id !== 'all';
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectPrimaryTab(tab.id)}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                    isSelected
                      ? 'studio-accent-btn border-transparent font-semibold'
                      : dimmed
                      ? 'bg-transparent opacity-45 border-transparent hover:opacity-80'
                      : 'studio-inset border-[var(--border-subtle)] opacity-85 hover:opacity-100 hover:border-[var(--accent-primary)]/50'
                  }`}
                >
                  <span>{getPrimaryTabLabel(tab, lang)}</span>
                  <span
                    className={`font-mono-tech text-[10px] tabular-nums ${
                      isSelected ? 'opacity-90' : 'opacity-60'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
          {!isMobile && (
            <button
              type="button"
              aria-label="Scroll categories right"
              onClick={() => scrollTabs(1)}
              className="p-1 rounded-md opacity-65 hover:opacity-100 hover:bg-slate-500/15 shrink-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Focused Sub-Category Switcher for ICs & Sensors */}
        {filter === 'ics' && (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5">
            {IC_SUB_FILTERS.map((sub) => {
              const active = icSubFilter === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setIcSubFilter(sub.id)}
                  className={`px-2 py-0.5 rounded text-[10.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'studio-accent-btn font-semibold'
                      : 'opacity-70 hover:opacity-100 border border-transparent hover:border-[var(--border-subtle)]'
                  }`}
                >
                  {lang === 'ar' ? sub.labelAr : sub.labelEn}
                </button>
              );
            })}
          </div>
        )}

        {filter === 'sensor' && (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pt-0.5">
            {SENSOR_SUB_FILTERS.map((sub) => {
              const active = sensorSubFilter === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSensorSubFilter(sub.id)}
                  className={`px-2 py-0.5 rounded text-[10.5px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'studio-accent-btn font-semibold'
                      : 'opacity-70 hover:opacity-100 border border-transparent hover:border-[var(--border-subtle)]'
                  }`}
                >
                  {lang === 'ar' ? sub.labelAr : sub.labelEn}
                </button>
              );
            })}
          </div>
        )}

        {/* Cross-category search banner when active filter hides matches */}
        {!isSpecialTab && query.trim() && allQueryMatches.length > filteredItems.length && (
          <div className="flex items-center justify-between gap-2 px-2 py-1 rounded-md studio-inset border border-[var(--border-subtle)] text-[10.5px]">
            <span className="opacity-70 truncate tabular-nums">
              {lang === 'ar'
                ? `${filteredItems.length} هنا · ${allQueryMatches.length} في الكل`
                : `${filteredItems.length} in tab · ${allQueryMatches.length} across All`}
            </span>
            <button
              type="button"
              onClick={() => handleSelectPrimaryTab('all')}
              className="text-[var(--accent-primary)] font-semibold whitespace-nowrap shrink-0 hover:underline"
            >
              {lang === 'ar' ? 'عرض الكل' : 'Show All'}
            </button>
          </div>
        )}
        {/* Subtle drag-to-board discoverability hint on desktop */}
        {!isMobile && !isSpecialTab && (
          <div className="flex items-center justify-between text-[10px] opacity-60 px-0.5">
            <span>{lang === 'ar' ? 'اسحب للوحة لمعاينة شفافة دقيقة أو اضغط' : 'Drag to board for ghost snap, or click'}</span>
            <span className="font-mono-tech">R</span>
          </div>
        )}
      </div>

      {/* Scrollable Results List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {/* ARDUINO KIT BUNDLES TAB */}
        {filter === 'kit_bundles' && (
          <div className="space-y-2">
            {filteredBundles.length === 0 ? (
              <div className="text-center py-8 text-xs text-[var(--text-secondary)]">
                {lang === 'ar' ? `لا توجد مجموعات تطابق "${query}"` : `No kits match "${query}"`}
              </div>
            ) : (
              filteredBundles.map((bundle) => (
                <div key={bundle.id} className="rounded-xl studio-elevated p-3 space-y-2 border border-[var(--border-subtle)]">
                  <div>
                    <div className="text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                      <HighlightMatch text={bundle.name} query={query} />
                    </div>
                    <p className="text-[11px] opacity-75 mt-0.5 leading-snug">{bundle.subtitle}</p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="font-mono-tech text-[10px] opacity-70 tabular-nums">{bundle.items.length} parts</span>
                    <button
                      type="button"
                      onClick={() => {
                        onSpawnKitBundle?.(bundle);
                        if (isMobile) onToggleOpen();
                      }}
                      className="px-2.5 py-1 rounded-lg studio-accent-btn text-[11px] font-semibold"
                    >
                      Spawn Full Kit
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* PROTOTYPING PCBS & PERFBOARDS TAB */}
        {filter === 'protoboard' && (
          <div className="space-y-2.5">
            {onChangeProtoConfig && protoConfig && (
              <div className="rounded-xl studio-inset p-2.5 space-y-1.5">
                <div className="text-[10.5px] font-semibold opacity-75">{tr(lang, 'boardSize')}</div>
                <div className="grid grid-cols-2 gap-1">
                  {(Object.keys(PROTO_SIZE_PRESETS) as Exclude<ProtoBoardSize, 'custom'>[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => selectSizePreset(sz)}
                      className={`py-1 px-2 rounded-lg font-mono-tech text-[10.5px] ${
                        protoConfig.size === sz ? 'studio-accent-btn font-semibold' : 'studio-elevated'
                      }`}
                    >
                      {PROTO_SIZE_PRESETS[sz].label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {filteredBoards.map((v) => {
              const active = (protoConfig?.variant ?? 'breadboard') === v.variant;
              return (
                <button
                  key={v.variant}
                  type="button"
                  onClick={() => {
                    if (!onChangeProtoConfig) return;
                    if (v.variant.startsWith('perma_') || v.variant.startsWith('busboard_') || v.variant === 'breadboard') {
                      onChangeProtoConfig({ ...v.defaultConfig });
                    } else {
                      const curSize = protoConfig?.size && protoConfig.size !== 'custom' ? protoConfig.size : '9x15';
                      const dims = PROTO_SIZE_PRESETS[curSize];
                      onChangeProtoConfig({
                        ...v.defaultConfig,
                        size: curSize,
                        rows: dims.rows,
                        cols: dims.cols,
                      });
                    }
                  }}
                  className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors ${
                    active ? 'border-amber-500 bg-amber-500/15' : 'studio-elevated hover:border-slate-600'
                  }`}
                >
                  <div className="w-8 h-8 rounded-lg studio-inset flex items-center justify-center shrink-0 mt-0.5">
                    <CircuitBoard className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">
                        <HighlightMatch text={v.name} query={query} />
                      </span>
                      {active && <span className="text-[10px] font-mono-tech text-amber-400">Active</span>}
                    </div>
                    <p className="text-[11px] opacity-70 mt-0.5 leading-snug">{v.description}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* MY CUSTOM MODULES TAB */}
        {filter === 'custom_modules' && (
          <div className="space-y-2">
            {onOpenSaveModule && (
              <button
                type="button"
                onClick={onOpenSaveModule}
                className="w-full py-2 rounded-xl studio-accent-btn text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <BookmarkPlus className="w-4 h-4" /> {tr(lang, 'saveBlockModule')}
              </button>
            )}
            {filteredCustomModules.length === 0 ? (
              <div className="rounded-xl studio-inset p-4 text-center text-xs opacity-70">
                {query.trim() ? `No modules match "${query}"` : tr(lang, 'noCustomModules')}
              </div>
            ) : (
              filteredCustomModules.map((mod) => (
                <div key={mod.id} className="rounded-xl studio-elevated p-2.5 flex items-start gap-2.5">
                  <div className="w-8 h-8 rounded-lg studio-inset flex items-center justify-center shrink-0">
                    <Boxes className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate">
                      <HighlightMatch text={mod.name} query={query} />
                    </div>
                    <div className="text-[10.5px] opacity-70 truncate tabular-nums">
                      {mod.components.length} parts · {mod.wires.length} wires
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onPlaceCustomModule?.(mod);
                          if (isMobile) onToggleOpen();
                        }}
                        className="px-2.5 py-1 rounded-lg studio-accent-btn text-[10.5px] font-semibold"
                      >
                        Insert Block
                      </button>
                      {onDeleteCustomModule && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomModule(mod.id)}
                          className="p-1 rounded-lg opacity-65 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* STANDARD COMPONENT CATALOG */}
        {!isSpecialTab && (
          <div
            className={
              viewLayout === 'grid'
                ? isMobile
                  ? 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2'
                  : 'grid grid-cols-2 gap-2'
                : 'space-y-1.5'
            }
          >
            {filteredItems.length === 0 ? (
              <div className="col-span-full text-center py-8 px-3 space-y-2.5">
                <p className="text-xs opacity-70">
                  {lang === 'ar'
                    ? `لا توجد قطع تطابق "${query}"`
                    : `No components match "${query}"`}
                </p>
                <div className="flex items-center justify-center gap-2">
                  {filter !== 'all' && allQueryMatches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => handleSelectPrimaryTab('all')}
                      className="px-2.5 py-1 rounded-md studio-accent-btn text-[11px] font-semibold"
                    >
                      {lang === 'ar'
                        ? `بحث في الكل (${allQueryMatches.length})`
                        : `Search All (${allQueryMatches.length})`}
                    </button>
                  )}
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setSemanticMatches(null);
                      }}
                      className="px-2.5 py-1 rounded-md studio-elevated text-[11px] font-medium"
                    >
                      {lang === 'ar' ? 'مسح البحث' : 'Clear filter'}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              filteredItems.map((item) => {
                const active = pendingPlaceType === item.type;
                const roleHint = isIcComponent(item)
                  ? 'IC'
                  : isSensorComponent(item)
                  ? 'Sensor'
                  : item.category === 'resistor'
                  ? 'Resistor'
                  : item.placement === 'smd'
                  ? 'SMD'
                  : item.placement === 'probe'
                  ? 'Probe'
                  : null;

                if (viewLayout === 'grid') {
                  return (
                    <button
                      key={item.type}
                      type="button"
                      draggable={!isMobile}
                      title={item.description}
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/protolab-component', item.type);
                        e.dataTransfer.effectAllowed = 'copy';
                        const ghostImg = getTransparentDragImage();
                        if (ghostImg && typeof e.dataTransfer.setDragImage === 'function') {
                          e.dataTransfer.setDragImage(ghostImg, 0, 0);
                        }
                        onDragStartComponent?.(item.type);
                      }}
                      onDragEnd={() => onDragStartComponent?.(null)}
                      onClick={() => {
                        onPickComponent(item.type);
                        if (isMobile) onToggleOpen();
                      }}
                      className={`group flex flex-col items-center justify-between text-center p-2 rounded-xl border transition-all min-h-[96px] cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                        active
                          ? 'bg-amber-500/15 border-amber-500 ring-1 ring-amber-400/60'
                          : 'studio-elevated border-[var(--border-subtle)] hover:border-cyan-500/60 hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="w-full h-11 rounded-lg studio-inset flex items-center justify-center overflow-hidden border border-[var(--border-subtle)]/60">
                        <ComponentThumbnailSvg
                          type={item.type}
                          category={item.category}
                          shortName={item.shortName}
                          isDipIc={item.isDipIc}
                          pinCount={item.pinCount}
                        />
                      </div>
                      <div className="w-full mt-1.5 space-y-0.5">
                        <div className="text-[11px] font-semibold leading-tight line-clamp-1">
                          <HighlightMatch text={item.shortName} query={query} />
                        </div>
                        <div className="text-[9.5px] font-mono-tech opacity-65 tabular-nums truncate">
                          {item.pinCount}P{roleHint ? ` · ${roleHint}` : ''}
                        </div>
                      </div>
                    </button>
                  );
                }

                return (
                  <button
                    key={item.type}
                    type="button"
                    draggable={!isMobile}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/protolab-component', item.type);
                      e.dataTransfer.effectAllowed = 'copy';
                      const ghostImg = getTransparentDragImage();
                      if (ghostImg && typeof e.dataTransfer.setDragImage === 'function') {
                        e.dataTransfer.setDragImage(ghostImg, 0, 0);
                      }
                      onDragStartComponent?.(item.type);
                    }}
                    onDragEnd={() => onDragStartComponent?.(null)}
                    onClick={() => {
                      onPickComponent(item.type);
                      if (isMobile) onToggleOpen();
                    }}
                    className={`w-full text-left flex items-start gap-2.5 p-2 rounded-xl border transition-colors min-h-[48px] cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      active
                        ? 'bg-amber-500/15 border-amber-500/70'
                        : 'studio-elevated border-[var(--border-subtle)] hover:border-cyan-500/50'
                    }`}
                  >
                    <div className="w-11 h-9 rounded-lg studio-inset flex items-center justify-center shrink-0 mt-0.5 border border-[var(--border-subtle)]/60 overflow-hidden">
                      <ComponentThumbnailSvg
                        type={item.type}
                        category={item.category}
                        shortName={item.shortName}
                        isDipIc={item.isDipIc}
                        pinCount={item.pinCount}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-semibold truncate">
                          <HighlightMatch
                            text={isMobile ? item.shortName : item.name}
                            query={query}
                          />
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[10px] font-mono-tech opacity-70 tabular-nums mt-0.5">
                        <span>{item.pinCount}P</span>
                        {item.isDipIc && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>DIP</span>
                          </>
                        )}
                        {roleHint && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{roleHint}</span>
                          </>
                        )}
                      </div>
                      {!isMobile && (
                        <p className="text-[11px] opacity-65 line-clamp-1 mt-0.5 leading-snug">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (variant === 'desktop-embedded') {
    return renderInnerLibrary(false);
  }

  return (
    <>
      {variant === 'responsive' && (
        <aside className="hidden lg:flex lg:flex-col lg:w-72 xl:w-80 shrink-0 studio-surface border-l border-[var(--border-subtle)] h-full overflow-hidden">
          {renderInnerLibrary(false)}
        </aside>
      )}

      {/* Mobile & Tablet Expandable Sheet (positioned cleanly above unified 42px bottom bar, zero overlap) */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-40 flex flex-col justify-end pb-[42px]">
          <button
            type="button"
            aria-label="Close component catalog"
            onClick={onToggleOpen}
            className="flex-1 bg-black/45 backdrop-blur-[1px]"
          />
          <div className="pointer-events-auto studio-surface border-t border-[var(--border-subtle)] rounded-t-2xl shadow-2xl h-[62dvh] max-h-[460px] flex flex-col overflow-hidden">
            {renderInnerLibrary(true)}
          </div>
        </div>
      )}
    </>
  );
};
