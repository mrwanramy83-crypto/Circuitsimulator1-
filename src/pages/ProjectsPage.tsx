import React, { useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  FolderOpen,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { TEMPLATE_EMPTY } from '../data/templates';
import { slugifyFilename, serializeCircuitJson, validateAndNormalizeProject } from '../engine/shareExport';
import { CircuitProject } from '../types/circuit';
import { SavedProjectRecord, StudioLang } from '../types/studio';

interface ProjectsPageProps {
  lang?: StudioLang;
  projects: SavedProjectRecord[];
  onOpenProject: (record: SavedProjectRecord) => void;
  onNewProject: (proj: CircuitProject) => void;
  onDuplicateProject: (record: SavedProjectRecord) => void;
  onTogglePinProject?: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProjectRecord: (proj: CircuitProject) => void;
}

const TAG_FILTERS = ['All', 'Arduino Kit', 'Digital Logic', 'Analog', 'Solder / PCB'];

export const ProjectsPage: React.FC<ProjectsPageProps> = ({
  lang = 'en',
  projects,
  onOpenProject,
  onNewProject,
  onDuplicateProject,
  onTogglePinProject,
  onDeleteProject,
  onImportProjectRecord,
}) => {
  const isAr = lang === 'ar';
  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState('All');
  const fileRef = useRef<HTMLInputElement | null>(null);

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
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderProjectWindowCard = (rec: SavedProjectRecord, isPinnedWindow: boolean) => (
    <div
      key={rec.id}
      className={`rounded-2xl studio-surface overflow-hidden flex flex-col transition-all ${
        isPinnedWindow
          ? 'border-2 border-[var(--accent-primary)] shadow-lg'
          : 'border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
      }`}
    >
      {/* Window Titlebar for Pinned Projects */}
      <div className="px-3 py-2 studio-inset border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isPinnedWindow ? (
            <Pin className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
          ) : (
            <span className="w-2 h-2 rounded-full bg-[var(--accent-primary)] opacity-60 shrink-0" />
          )}
          <h3 className="text-xs sm:text-sm font-semibold truncate">{rec.title}</h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-mono-tech text-[10px] opacity-65">
            {new Date(rec.updatedAt).toLocaleDateString()}
          </span>
          {onTogglePinProject && (
            <button
              type="button"
              onClick={() => onTogglePinProject(rec.id)}
              title={rec.pinned ? (isAr ? 'إلغاء التثبيت' : 'Unpin') : isAr ? 'تثبيت في الأعلى' : 'Pin Window'}
              className={`p-1 rounded-md transition-colors ${
                rec.pinned
                  ? 'text-[var(--accent-primary)] bg-[var(--accent-primary)]/15'
                  : 'opacity-60 hover:opacity-100 hover:bg-slate-500/15'
              }`}
            >
              {rec.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Preview Thumbnail */}
      <div
        className="h-36 studio-elevated border-b border-[var(--border-subtle)] flex items-center justify-center overflow-hidden cursor-pointer relative group"
        onClick={() => onOpenProject(rec)}
      >
        {rec.thumbnailDataUrl ? (
          <img src={rec.thumbnailDataUrl} alt={rec.title} className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform" />
        ) : (
          <div className="text-center space-y-1 px-4">
            <div className="font-mono-tech text-xs text-[var(--accent-primary)] font-semibold">
              {rec.componentCount} {isAr ? 'قطعة' : 'Parts'} · {rec.wireCount} {isAr ? 'سلك' : 'Wires'}
            </div>
            <div className="text-[11px] opacity-60">
              {isAr ? 'انقر لفتح النافذة في الاستوديو 3D' : 'Click to open window in 3D Studio'}
            </div>
          </div>
        )}
        {isPinnedWindow && (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md studio-surface border border-[var(--accent-primary)]/40 text-[10px] font-semibold text-[var(--accent-primary)]">
            {isAr ? 'نافذة مثبتة' : 'Pinned'}
          </span>
        )}
      </div>

      {/* Tags & Footer Actions */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap gap-1">
            {rec.tags.map((t) => (
              <span
                key={t}
                className="px-2 py-0.5 rounded studio-inset border border-[var(--border-subtle)] text-[10px] font-medium text-[var(--accent-primary)]"
              >
                {t}
              </span>
            ))}
          </div>
          <span className="font-mono-tech text-[10px] opacity-70">
            {rec.componentCount}P · {rec.wireCount}W
          </span>
        </div>

        <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--border-subtle)]">
          <button
            type="button"
            onClick={() => onOpenProject(rec)}
            className="flex-1 py-1.5 rounded-lg studio-accent-btn text-xs font-semibold"
          >
            {isAr ? 'فتح في الاستوديو' : 'Open Studio'}
          </button>
          <button
            type="button"
            onClick={() => onDuplicateProject(rec)}
            title={isAr ? 'نسخ المشروع' : 'Duplicate Project'}
            className="p-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleExportRecord(rec)}
            title={isAr ? 'تصدير JSON' : 'Export JSON'}
            className="p-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:text-emerald-500"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDeleteProject(rec.id)}
            title={isAr ? 'حذف المشروع' : 'Delete Project'}
            className="p-1.5 rounded-lg studio-elevated border border-[var(--border-subtle)] hover:text-rose-500"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto studio-inset">
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={handleImportFile}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold">{isAr ? 'مشاريعي' : 'My Projects'}</h1>
            <p className="text-xs opacity-75 mt-0.5">
              {isAr
                ? 'المشاريع المحفوظة والنوافذ المثبتة جاهزة للفتح الفوري في الاستوديو.'
                : 'Saved circuits, pinned studio windows, and Arduino builds stored in your workspace.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-3 py-2 rounded-xl studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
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
              className="px-3.5 py-2 rounded-xl studio-accent-btn text-xs font-semibold flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'مشروع فارغ جديد' : 'New Project'}</span>
            </button>
          </div>
        </div>

        {/* Search & Tag Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 opacity-60 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'ابحث في مشاريعك...' : 'Search saved circuits...'}
              className="w-full rounded-xl studio-surface border border-[var(--border-subtle)] pl-9 pr-3 py-2 text-xs focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {TAG_FILTERS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(tag)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  activeTag === tag
                    ? 'studio-accent-btn font-semibold'
                    : 'studio-surface border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-2xl studio-surface border border-[var(--border-subtle)] p-10 text-center space-y-2">
            <FolderOpen className="w-8 h-8 mx-auto opacity-50" />
            <div className="text-sm font-semibold">{isAr ? 'لا توجد مشاريع مطابقة' : 'No matching projects'}</div>
            <p className="text-xs opacity-70">
              {isAr ? 'أنشئ مشروعاً جديداً أو احفظ تصميمك من الاستوديو لتثبيته هنا.' : 'Create a new workbench or save a project from the Studio to pin it here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Pinned Project Windows Section */}
            {pinnedProjects.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                  <Pin className="w-3.5 h-3.5" />
                  <span>{isAr ? `النوافذ المثبتة في مشاريعي (${pinnedProjects.length})` : `Pinned Studio Windows (${pinnedProjects.length})`}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {pinnedProjects.map((rec) => renderProjectWindowCard(rec, true))}
                </div>
              </section>
            )}

            {/* Other Saved Projects */}
            {otherProjects.length > 0 && (
              <section className="space-y-3">
                {pinnedProjects.length > 0 && (
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider opacity-70">
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>{isAr ? 'مشاريع أخرى' : 'Other Saved Circuits'}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {otherProjects.map((rec) => renderProjectWindowCard(rec, false))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
