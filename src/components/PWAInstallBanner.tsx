import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallBanner() {
  const { t } = useLanguage();
  const {
    isInstallable,
    canShowAndroidFallback,
    isInstalled,
    justInstalled,
    isInstalling,
    isIOS,
    isInIframe,
    install,
    dismissInstalledNotice,
  } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);

  if (justInstalled) {
    return (
      <section
        role="status"
        className="rounded-2xl bg-emerald-500/10 border border-emerald-500/35 px-4 py-3.5 flex items-center justify-between gap-3 shadow-lg"
      >
        <div className="flex items-center gap-3 min-w-0">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <p className="text-xs sm:text-sm font-medium text-emerald-100 leading-snug">
            {t.installAppSuccess}
          </p>
        </div>
        <button
          type="button"
          onClick={dismissInstalledNotice}
          aria-label={t.dismissMessageAria}
          className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-emerald-200/80 hover:text-white hover:bg-emerald-500/20 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </section>
    );
  }

  if (isInstalled) {
    return null;
  }

  if (!isInstallable && !canShowAndroidFallback && !isIOS) {
    return null;
  }

  const handleInstallAction = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    setShowAndroidGuide(true);
  };

  return (
    <>
      <section className="rounded-2xl bg-gradient-to-r from-[#131924] via-[#152033] to-[#131924] border border-sky-500/35 p-4 sm:px-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt=""
              aria-hidden="true"
              className="w-11 h-11 rounded-xl shrink-0 object-contain bg-[#0B0F17] p-1 border border-slate-700/80"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-sky-400 shrink-0 hidden sm:block" />
                <h2 className="text-sm sm:text-base font-semibold text-white truncate">
                  {t.installAppTitle}
                </h2>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 leading-relaxed">
                {t.installAppSubtitle}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {isInstallable || canShowAndroidFallback ? (
              <button
                type="button"
                onClick={handleInstallAction}
                disabled={isInstalling}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 active:scale-[0.98] text-slate-950 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-all shadow-md shadow-sky-500/20"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isInstalling ? t.installingAppButton : t.installAppButton}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-all shadow-md shadow-sky-500/20"
              >
                <Share className="w-4 h-4" />
                <span>{t.installIosButton}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {showAndroidGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="android-install-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#131924] border border-slate-700/85 p-5 shadow-2xl space-y-4">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt=""
                  aria-hidden="true"
                  className="w-10 h-10 rounded-xl bg-[#0B0F17] p-1 border border-slate-700/80 shrink-0 object-contain"
                />
                <h3
                  id="android-install-title"
                  className="text-base font-semibold text-white"
                >
                  {t.installAndroidTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAndroidGuide(false)}
                aria-label={t.closeButton}
                className="min-w-[40px] min-h-[40px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs sm:text-sm text-slate-300 bg-[#0B0F17] border border-slate-800 rounded-xl p-4 list-decimal list-inside">
              <li className="leading-relaxed">
                <span className="inline-flex items-center gap-1 align-middle">
                  {t.installAndroidStep1}
                  <MoreVertical className="w-3.5 h-3.5 text-sky-400 inline" />
                </span>
              </li>
              <li className="leading-relaxed">{t.installAndroidStep2}</li>
              <li className="leading-relaxed">{t.installAndroidStep3}</li>
            </ol>

            {isInIframe && (
              <p className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3.5 py-2.5 leading-relaxed">
                {t.installAndroidPreviewNote}
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowAndroidGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors"
            >
              {t.closeButton}
            </button>
          </div>
        </div>
      )}

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#131924] border border-slate-700/85 p-5 shadow-2xl space-y-4">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt=""
                  aria-hidden="true"
                  className="w-10 h-10 rounded-xl bg-[#0B0F17] p-1 border border-slate-700/80 shrink-0 object-contain"
                />
                <h3
                  id="ios-install-title"
                  className="text-base font-semibold text-white"
                >
                  {t.installIosTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label={t.closeButton}
                className="min-w-[40px] min-h-[40px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <ol className="space-y-2.5 text-xs sm:text-sm text-slate-300 bg-[#0B0F17] border border-slate-800 rounded-xl p-4 list-decimal list-inside">
              <li>{t.installIosStep1}</li>
              <li>{t.installIosStep2}</li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors"
            >
              {t.closeButton}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
