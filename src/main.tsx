import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './contexts/AuthContext.tsx';
import './index.css';

interface BoundaryState {
  hasError: boolean;
  message: string;
}

const CHUNK_RELOAD_KEY = 'marolab_chunk_reload_at';

function isChunkFetchError(error: unknown): boolean {
  const msg = String((error as Error)?.message ?? error ?? '');
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /Importing a module script failed/i.test(msg) ||
    /Loading chunk [\w-]+ failed/i.test(msg)
  );
}

async function clearCachesAndReload() {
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

window.addEventListener('vite:preloadError', (event) => {
  const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
  if (Date.now() - last > 10_000) {
    event.preventDefault();
    window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
    void clearCachesAndReload();
  }
});

// Ensure installed Service Workers always check for newer builds when opened in Chrome
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  let swRefreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    const last = Number(window.sessionStorage.getItem('marolab_sw_reload_at') || '0');
    if (swRefreshing || Date.now() - last < 15_000) return;
    swRefreshing = true;
    window.sessionStorage.setItem('marolab_sw_reload_at', String(Date.now()));
    window.location.reload();
  });

  const checkSwUpdates = () => {
    navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        regs.forEach((reg) => {
          void reg.update().catch(() => undefined);
        });
      })
      .catch(() => undefined);
  };

  // One-time cleanup of older Workbox caches that pinned stale index.html/icons
  try {
    const bustKey = 'marolab_cache_bust_v4';
    if (window.localStorage.getItem(bustKey) !== '1') {
      window.localStorage.setItem(bustKey, '1');
      if ('caches' in window) {
        caches
          .keys()
          .then((keys) => Promise.all(keys.map((k) => caches.delete(k).catch(() => false))))
          .catch(() => undefined);
      }
    }
  } catch {
    // ignore storage errors
  }

  checkSwUpdates();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkSwUpdates();
  });
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  BoundaryState
> {
  state: BoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, message: error?.message || String(error) };
  }

  componentDidCatch(error: Error) {
    console.error('App crashed:', error);
    if (isChunkFetchError(error)) {
      const last = Number(window.sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
      if (Date.now() - last > 10_000) {
        window.sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
        void clearCachesAndReload();
      }
    }
  }

  render() {
    if (this.state.hasError) {
      const staleChunk = isChunkFetchError(this.state.message);
      return (
        <div
          dir="rtl"
          className="min-h-screen w-full flex flex-col items-center justify-center bg-[#0C0D11] text-[#F3FAFB] p-6 text-center gap-4"
        >
          <div className="max-w-md w-full rounded-2xl border border-[#203942] bg-[#12181D] p-6 space-y-3 shadow-2xl">
            <img
              src="/cat-face-logo.png"
              alt="Maro Lab"
              referrerPolicy="no-referrer"
              className="maro-logo-themed w-14 h-14 mx-auto object-contain"
            />
            <h1 className="text-base font-bold text-[var(--accent-primary)]">
              {staleChunk
                ? 'تم تحديث ملفات مارو لاب'
                : 'حدث خطأ غير متوقع أثناء التشغيل'}
            </h1>
            <p className="text-xs text-[#A2BCC3] break-words leading-relaxed">
              {staleChunk
                ? 'المتصفح كان يحتفظ بنسخة قديمة من أحد المختبرات بعد التحديث الأخير. اضغط إعادة التحميل لجلب النسخة المحدّثة.'
                : this.state.message}
            </p>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => void clearCachesAndReload()}
                className="px-5 py-2.5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-fg)] text-xs font-bold hover:brightness-110 transition"
              >
                إعادة التحميل
              </button>
              {!staleChunk && (
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.removeItem('protolab_studio_profile_v3');
                      localStorage.removeItem('protolab_studio_profile_v2');
                      localStorage.removeItem('protolab_studio_profile_v1');
                    } catch {
                      // ignore
                    }
                    void clearCachesAndReload();
                  }}
                  className="px-4 py-2.5 rounded-full border border-white/15 text-slate-200 text-xs font-semibold hover:bg-white/5 transition"
                >
                  إعادة ضبط الإعدادات
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root')!;
rootEl.setAttribute('data-react-mounted', '1');
createRoot(rootEl).render(
  <AppErrorBoundary>
    <AuthProvider>
      <App />
    </AuthProvider>
  </AppErrorBoundary>
);
