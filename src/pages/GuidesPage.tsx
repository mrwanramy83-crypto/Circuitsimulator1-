import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock,
  Copy,
  HelpCircle,
  Play,
  Search,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { GUIDE_ARTICLES, GuideArticle } from '../data/guides';
import type { StudioLang, StudioPage, StudioWorkspaceMode } from '../types/studio';

interface GuidesPageProps {
  lang: StudioLang;
  activeGuideSlug: string | null;
  onSelectGuide: (slug: string | null) => void;
  onLaunchGuideTarget: (opts: {
    page: StudioPage;
    mode?: StudioWorkspaceMode;
    templateId?: string;
  }) => void;
}

export const GuidesPage: React.FC<GuidesPageProps> = ({
  lang,
  activeGuideSlug,
  onSelectGuide,
  onLaunchGuideTarget,
}) => {
  const isAr = lang === 'ar';
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [copiedCode, setCopiedCode] = useState(false);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const activeGuide: GuideArticle | null = useMemo(
    () => (activeGuideSlug ? GUIDE_ARTICLES.find((g) => g.slug === activeGuideSlug) ?? null : null),
    [activeGuideSlug]
  );

  const categories = useMemo(() => {
    const map = new Map<string, { ar: string; en: string }>();
    for (const g of GUIDE_ARTICLES) {
      if (!map.has(g.categoryEn)) {
        map.set(g.categoryEn, { ar: g.categoryAr, en: g.categoryEn });
      }
    }
    return Array.from(map.entries()).map(([key, val]) => ({ key, ...val }));
  }, []);

  const filteredGuides = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GUIDE_ARTICLES.filter((g) => {
      if (selectedCategory !== 'all' && g.categoryEn !== selectedCategory) return false;
      if (!q) return true;
      return (
        g.titleAr.toLowerCase().includes(q) ||
        g.titleEn.toLowerCase().includes(q) ||
        g.summaryAr.toLowerCase().includes(q) ||
        g.summaryEn.toLowerCase().includes(q) ||
        g.categoryAr.toLowerCase().includes(q) ||
        g.categoryEn.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCategory]);

  const handleCopyCode = async (snippet: string) => {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors in restricted contexts
    }
  };

  if (activeGuide) {
    const related = GUIDE_ARTICLES.filter((g) => g.slug !== activeGuide.slug).slice(0, 3);
    const BackIcon = isAr ? ArrowRight : ArrowLeft;
    return (
      <div
        dir={isAr ? 'rtl' : 'ltr'}
        className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-7 py-6"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      >
        <div className="max-w-4xl mx-auto space-y-6 pb-16">
          <nav aria-label="Breadcrumb" className="flex items-center flex-wrap gap-2 text-xs opacity-80">
            <a
              href="/?page=guides"
              onClick={(e) => {
                e.preventDefault();
                onSelectGuide(null);
              }}
              className="inline-flex items-center gap-1.5 font-semibold hover:underline"
              style={{ color: 'var(--accent-primary)' }}
            >
              <BackIcon className="w-3.5 h-3.5" />
              {isAr ? 'كل الأدلة التعليمية' : 'All Guides'}
            </a>
            <span className="opacity-45">/</span>
            <span>{isAr ? activeGuide.categoryAr : activeGuide.categoryEn}</span>
          </nav>

          <article
            className="rounded-2xl border p-5 sm:p-8 space-y-7"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <header className="space-y-3 border-b pb-5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span
                  className="px-2.5 py-1 rounded-full"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  {isAr ? activeGuide.categoryAr : activeGuide.categoryEn}
                </span>
                <span
                  className="px-2.5 py-1 rounded-full border"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  {activeGuide.difficulty === 'beginner'
                    ? isAr ? 'مبتدئ' : 'Beginner'
                    : isAr ? 'متوسط' : 'Intermediate'}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-1 opacity-75">
                  <Clock className="w-3.5 h-3.5" />
                  {isAr ? `${activeGuide.readMinutes} دقائق قراءة` : `${activeGuide.readMinutes} min read`}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
                {isAr ? activeGuide.titleAr : activeGuide.titleEn}
              </h1>
              <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {isAr ? activeGuide.summaryAr : activeGuide.summaryEn}
              </p>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() =>
                    onLaunchGuideTarget({
                      page: activeGuide.launchPage,
                      mode: activeGuide.launchMode,
                      templateId: activeGuide.launchTemplateId,
                    })
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold shadow-lg transition hover:brightness-110"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--accent-fg, #080A0D)',
                  }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  {isAr ? activeGuide.launchLabelAr : activeGuide.launchLabelEn}
                </button>
              </div>
            </header>

            <section className="space-y-2.5">
              <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <Wrench className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                {isAr ? 'المكونات والأدوات المطلوبة' : 'Required Parts & Tools'}
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(isAr ? activeGuide.partsAr : activeGuide.partsEn).map((part, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm flex items-center gap-2"
                    style={{
                      backgroundColor: 'var(--bg-inset, var(--bg-canvas))',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />
                    <span>{part}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                {isAr ? 'خطوات التنفيذ' : 'Step-by-Step Guide'}
              </h2>
              <ol className="space-y-3">
                {activeGuide.steps.map((step, i) => (
                  <li
                    key={i}
                    className="rounded-xl border p-4 flex gap-3.5"
                    style={{
                      backgroundColor: 'var(--bg-inset, var(--bg-canvas))',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <span
                      className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-xs font-extrabold"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-fg, #080A0D)',
                      }}
                    >
                      {i + 1}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm sm:text-base font-bold">
                        {isAr ? step.titleAr : step.titleEn}
                      </h3>
                      <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {isAr ? step.bodyAr : step.bodyEn}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {activeGuide.codeSnippet && (
              <section className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm sm:text-base font-bold">
                    {activeGuide.codeLabel || (isAr ? 'الكود أو المعادلة' : 'Code / Formula')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode(activeGuide.codeSnippet!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-[11px] font-semibold transition hover:opacity-85"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedCode ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="rounded-xl border p-4 text-xs overflow-x-auto font-mono leading-relaxed"
                  style={{
                    backgroundColor: '#0A0D12',
                    borderColor: 'var(--border-subtle)',
                    color: '#E6F4F8',
                  }}
                >
                  <code>{activeGuide.codeSnippet}</code>
                </pre>
              </section>
            )}

            <div
              className="rounded-xl border p-4 text-xs sm:text-sm leading-relaxed flex items-start gap-2.5"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 10%, transparent)',
                borderColor: 'color-mix(in srgb, var(--accent-primary) 38%, transparent)',
              }}
            >
              <Sparkles className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
              <div>
                <strong className="me-1">{isAr ? 'نصيحة عملية:' : 'Pro tip:'}</strong>
                <span>{isAr ? activeGuide.tipAr : activeGuide.tipEn}</span>
              </div>
            </div>

            {activeGuide.faq.length > 0 && (
              <section className="space-y-2.5 pt-2">
                <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
                  <HelpCircle className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  {isAr ? 'أسئلة شائعة' : 'Frequently Asked Questions'}
                </h2>
                <div className="space-y-2">
                  {activeGuide.faq.map((item, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border overflow-hidden"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                          className="w-full px-4 py-3 flex items-center justify-between gap-2 text-start text-xs sm:text-sm font-bold"
                          style={{ backgroundColor: 'var(--bg-inset, var(--bg-canvas))' }}
                        >
                          <span>{isAr ? item.qAr : item.qEn}</span>
                          <ChevronDown
                            className={`w-4 h-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                          />
                        </button>
                        {isOpen && (
                          <div
                            className="px-4 py-3 text-xs sm:text-sm leading-relaxed border-t"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                          >
                            {isAr ? item.aAr : item.aEn}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </article>

          <section className="space-y-3">
            <h2 className="text-base font-bold">{isAr ? 'أدلة أخرى قد تهمك' : 'More Guides'}</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {related.map((g) => (
                <a
                  key={g.slug}
                  href={`/?page=guides&guide=${encodeURIComponent(g.slug)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectGuide(g.slug);
                    setOpenFaqIdx(0);
                  }}
                  className="rounded-xl border p-4 space-y-2 transition hover:-translate-y-0.5"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="text-[10.5px] font-bold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    {isAr ? g.categoryAr : g.categoryEn}
                  </span>
                  <h3 className="text-xs sm:text-sm font-bold leading-snug line-clamp-2">
                    {isAr ? g.titleAr : g.titleEn}
                  </h3>
                </a>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-7 py-6"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <div className="max-w-6xl mx-auto space-y-6 pb-16">
        <header
          className="rounded-2xl border p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end justify-between gap-5"
          style={{
            background:
              'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel)) 0%, var(--bg-panel) 65%)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="space-y-2 max-w-2xl">
            <div
              className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--accent-primary)' }}
            >
              <BookOpen className="w-3.5 h-3.5" />
              {isAr ? 'مكتبة أدلة مارو لاب' : 'Maro Lab Learning Guides'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
              {isAr
                ? 'أدلة عملية لتعلّم Arduino وESP32 والإلكترونيات'
                : 'Practical Arduino, ESP32 & Electronics Guides'}
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {isAr
                ? 'شروحات منظّمة بالعربية والإنجليزية مع خطوات توصيل واضحة وأكواد جاهزة وزر واحد للتطبيق الفوري داخل المختبرات ثلاثية الأبعاد.'
                : 'Structured Arabic & English tutorials with wiring steps, ready snippets, and one-click launch into interactive 3D labs.'}
            </p>
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search
              className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 opacity-60 pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={isAr ? 'ابحث في الأدلة (Arduino, 555, PCB)...' : 'Search guides (Arduino, 555, PCB)...'}
              className="w-full ps-9 pe-3 py-2.5 rounded-xl border text-xs sm:text-sm outline-none transition"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </header>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className="px-3.5 py-1.5 rounded-full text-xs font-bold border transition"
            style={
              selectedCategory === 'all'
                ? {
                    backgroundColor: 'var(--accent-primary)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-fg, #080A0D)',
                  }
                : {
                    backgroundColor: 'var(--bg-panel)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }
            }
          >
            {isAr ? `الكل (${GUIDE_ARTICLES.length})` : `All (${GUIDE_ARTICLES.length})`}
          </button>
          {categories.map((cat) => {
            const active = selectedCategory === cat.key;
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => setSelectedCategory(cat.key)}
                className="px-3.5 py-1.5 rounded-full text-xs font-bold border transition"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-primary)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-fg, #080A0D)',
                      }
                    : {
                        backgroundColor: 'var(--bg-panel)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }
                }
              >
                {isAr ? cat.ar : cat.en}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGuides.map((guide) => (
            <article
              key={guide.slug}
              className="rounded-2xl border p-5 flex flex-col justify-between gap-4 transition hover:-translate-y-0.5"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                  <span
                    className="px-2.5 py-0.5 rounded-full"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {isAr ? guide.categoryAr : guide.categoryEn}
                  </span>
                  <span className="inline-flex items-center gap-1 opacity-70">
                    <Clock className="w-3 h-3" />
                    {isAr ? `${guide.readMinutes} د` : `${guide.readMinutes}m`}
                  </span>
                </div>

                <h2 className="text-base font-extrabold leading-snug">
                  <a
                    href={`/?page=guides&guide=${encodeURIComponent(guide.slug)}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSelectGuide(guide.slug);
                    }}
                    className="hover:underline"
                  >
                    {isAr ? guide.titleAr : guide.titleEn}
                  </a>
                </h2>

                <p className="text-xs leading-relaxed line-clamp-3" style={{ color: 'var(--text-muted)' }}>
                  {isAr ? guide.summaryAr : guide.summaryEn}
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <a
                  href={`/?page=guides&guide=${encodeURIComponent(guide.slug)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onSelectGuide(guide.slug);
                  }}
                  className="text-xs font-bold inline-flex items-center gap-1 hover:underline"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {isAr ? 'اقرأ الدليل' : 'Read guide'}
                </a>
                <button
                  type="button"
                  onClick={() =>
                    onLaunchGuideTarget({
                      page: guide.launchPage,
                      mode: guide.launchMode,
                      templateId: guide.launchTemplateId,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-bold transition hover:brightness-110"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Play className="w-3 h-3 fill-current" />
                  {isAr ? 'جرّب 3D' : 'Try 3D'}
                </button>
              </div>
            </article>
          ))}
        </div>

        {filteredGuides.length === 0 && (
          <div
            className="rounded-2xl border p-8 text-center text-sm"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            {isAr ? 'لا توجد أدلة مطابقة لبحثك حالياً.' : 'No guides match your search right now.'}
          </div>
        )}
      </div>
    </div>
  );
};
