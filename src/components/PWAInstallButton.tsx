import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Download, MonitorSmartphone, Share2, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { StudioLang } from '../types/studio';

interface PWAInstallButtonProps {
  variant?: 'button' | 'menu-item' | 'icon';
  lang?: StudioLang;
  onAction?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'button',
  lang = 'en',
  onAction,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const isAr = lang === 'ar';

  // Hide completely when already running inside the installed standalone app
  if (isInstalled) return null;

  const isInIframe =
    typeof window !== 'undefined' && (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const handleClick = async () => {
    if (isInstallable && !isInIframe) {
      const result = await install();
      if (result === 'accepted') {
        onAction?.();
        return;
      }
      if (result === 'dismissed') {
        return;
      }
    }
    setShowGuide(true);
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const closeGuide = () => {
    setShowGuide(false);
    onAction?.();
  };

  const label = isAr ? 'تثبيت التطبيق' : 'Install App';

  const triggerClass =
    variant === 'icon'
      ? 'relative w-10 h-10 rounded-xl flex items-center justify-center text-[var(--accent-primary)] hover:bg-black/5 dark:hover:bg-white/10 active:scale-95 transition-all'
      : variant === 'menu-item'
      ? 'relative w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-[var(--text-primary)] hover:bg-black/5 dark:hover:bg-white/10 active:scale-[0.98] flex items-center gap-2.5 text-start transition-all border border-[var(--maro-copper-line,var(--border-subtle))]'
      : 'relative flex items-center gap-1.5 studio-ui-radius-sm border border-[var(--border-subtle)] studio-elevated px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] active:scale-95 transition-all whitespace-nowrap shrink-0';

  const modal = showGuide ? (
    <div
      dir={isAr ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={closeGuide}
      role="dialog"
      aria-modal="true"
      aria-label={label}
    >
      <div
        className="w-full max-w-md rounded-2xl studio-surface border border-[var(--border-subtle)] p-5 shadow-2xl space-y-4 text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png?v=cat2"
              alt="مارو لاب"
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl border border-[var(--border-subtle)] object-cover shrink-0"
            />
            <div>
              <h3 className="font-display text-base font-bold leading-tight">
                {isAr ? 'تثبيت تطبيق مارو لاب' : 'Install Maro Lab App'}
              </h3>
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                {isAr ? 'يعمل كتطبيق مستقل ويدعم العمل أوفلاين' : 'Runs standalone with offline caching'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeGuide}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-8 h-8 rounded-full hover:bg-slate-500/15 flex items-center justify-center text-[var(--text-secondary)] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInIframe && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-2.5 text-[11.5px] leading-relaxed text-amber-700 dark:text-amber-300">
            <p>
              {isAr
                ? 'زر التثبيت المباشر متوقف داخل نافذة المعاينة. انسخ رابط الموقع وافتحه مباشرة في Chrome أو Safari لتثبيته بنقرة واحدة.'
                : 'Direct installation is blocked inside the preview frame. Copy the site link and open it directly in Chrome or Safari to install.'}
            </p>
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 font-bold text-[11px] transition-colors"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>
                {copiedUrl
                  ? isAr ? 'تم نسخ الرابط!' : 'Link copied!'
                  : isAr ? 'نسخ رابط الموقع' : 'Copy site link'}
              </span>
            </button>
          </div>
        )}

        <div className="space-y-2.5 text-xs text-[var(--text-secondary)] leading-relaxed">
          {isIOS ? (
            <div className="rounded-xl border border-[var(--border-subtle)] studio-inset p-3 space-y-1.5">
              <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <Share2 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{isAr ? 'على iPhone / iPad (Safari)' : 'On iPhone / iPad (Safari)'}</span>
              </div>
              <p>
                {isAr ? (
                  <>
                    1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط Safari.
                    <br />
                    2. مرّر للأسفل واختر <strong>إضافة إلى الشاشة الرئيسية</strong>.
                    <br />
                    3. اضغط <strong>إضافة</strong> وسيظهر التطبيق بأيقونة مارو لاب.
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> button in Safari toolbar.
                    <br />
                    2. Scroll down and choose <strong>Add to Home Screen</strong>.
                    <br />
                    3. Tap <strong>Add</strong> to install Maro Lab.
                  </>
                )}
              </p>
            </div>
          ) : isAndroid ? (
            <div className="rounded-xl border border-[var(--border-subtle)] studio-inset p-3 space-y-1.5">
              <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                <MonitorSmartphone className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>{isAr ? 'على Android (Chrome)' : 'On Android (Chrome)'}</span>
              </div>
              <p>
                {isAr
                  ? 'افتح قائمة المتصفح (⋮) بالأعلى ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».'
                  : 'Open the browser menu (⋮) at the top, then choose "Install app" or "Add to Home screen".'}
              </p>
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-[var(--border-subtle)] studio-inset p-3 space-y-1">
                <div className="font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                  <MonitorSmartphone className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{isAr ? 'على الحاسوب (Chrome / Edge)' : 'On Desktop (Chrome / Edge)'}</span>
                </div>
                <p>
                  {isAr
                    ? 'اضغط على أيقونة التثبيت في يمين شريط العنوان أو القائمة (⋮) ← تثبيت «مارو لاب».'
                    : 'Click the Install icon in the address bar, or open menu (⋮) → Install Maro Lab.'}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] studio-inset p-3 space-y-1">
                <div className="font-bold text-[var(--text-primary)]">
                  {isAr ? 'على الهاتف (Android / iOS)' : 'On Mobile (Android / iOS)'}
                </div>
                <p>
                  {isAr
                    ? 'في Android اضغط القائمة (⋮) ← إضافة إلى الشاشة الرئيسية. وفي iPhone اضغط زر المشاركة ← إضافة إلى الشاشة الرئيسية.'
                    : 'Android: menu (⋮) → Install / Add to Home Screen. iOS Safari: Share → Add to Home Screen.'}
                </p>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={closeGuide}
          className="w-full h-10 rounded-full studio-accent-btn text-xs font-bold hover:opacity-95 transition-opacity"
        >
          {isAr ? 'حسناً' : 'Got it'}
        </button>
      </div>
    </div>
  ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={label}
        aria-label={label}
        className={triggerClass}
      >
        <Download className={variant === 'icon' ? 'w-[18px] h-[18px]' : 'w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0'} />
        {isInstallable && !isInIframe && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 end-1.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-[var(--bg-panel)]"
          />
        )}
        {variant !== 'icon' && <span>{label}</span>}
      </button>

      {modal && typeof document !== 'undefined' ? createPortal(modal, document.body) : modal}
    </>
  );
};

export const OfflineIndicator: React.FC<{ lang?: StudioLang }> = ({ lang = 'en' }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  const isAr = lang === 'ar';

  return (
    <div className="fixed bottom-4 start-4 z-40 flex items-center gap-2 rounded-full studio-surface border border-amber-500/40 px-3.5 py-1.5 text-xs font-semibold text-amber-500 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>{isAr ? 'وضع أوفلاين · يعمل محلياً' : 'Offline · Running locally'}</span>
    </div>
  );
};
