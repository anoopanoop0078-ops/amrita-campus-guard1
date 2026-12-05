import { WifiOff } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  const { t } = useLanguage();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-16 lg:bottom-4 left-3 right-3 sm:left-4 sm:right-auto z-40 max-w-md rounded-xl bg-amber-500/95 text-slate-950 px-3.5 py-2 text-xs font-semibold shadow-xl flex items-center gap-2 backdrop-blur-sm"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span className="leading-snug">{t.offlineBanner}</span>
    </div>
  );
}
