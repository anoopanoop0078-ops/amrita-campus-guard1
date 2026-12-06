import { RefreshCw, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePWAUpdate } from '../hooks/usePWAUpdate';

export function PWAUpdatePrompt() {
  const { t } = useLanguage();
  const { needRefresh, updateApp, dismissUpdate } = usePWAUpdate();

  if (!needRefresh) {
    return null;
  }

  return (
    <aside
      aria-label="App Update Notification"
      className="fixed bottom-16 sm:bottom-6 right-4 left-4 sm:left-auto sm:max-w-md z-50 rounded-2xl bg-[#131924] border border-sky-500/40 p-4 shadow-2xl shadow-black/60 flex flex-col gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
            <RefreshCw className="w-5 h-5 animate-spin-slow" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
              {t.updateAvailableTitle}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
              {t.updateAvailableSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={dismissUpdate}
          aria-label={t.closeButton}
          className="min-w-[32px] min-h-[32px] -mr-1 -mt-1 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          onClick={dismissUpdate}
          className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold transition-colors"
        >
          {t.updateLaterButton}
        </button>
        <button
          type="button"
          onClick={updateApp}
          className="min-h-[40px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold transition-all shadow-md shadow-sky-500/20 flex items-center gap-2"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{t.updateNowButton}</span>
        </button>
      </div>
    </aside>
  );
}
