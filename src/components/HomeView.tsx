import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Languages,
  ListChecks,
  Map as MapIcon,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getMarkerTextColor } from '../data/sampleDutyPoints';
import { translateCategory } from '../i18n/translations';
import { type DutyPoint, hasValidGps } from '../types/duty';
import {
  downloadBackupJson,
  readFileAsText,
  validateImportedBackup,
} from '../utils/backup';
import { PWAInstallBanner } from './PWAInstallBanner';

interface HomeViewProps {
  dutyPoints: DutyPoint[];
  maxCapacity: number;
  canAddMore: boolean;
  onOpenMap: (focusPointId?: string) => void;
  onOpenList: (initialSearch?: string) => void;
  onOpenDetails: (pointId: string) => void;
  onAddPoint: () => void;
  onResetSampleData: () => void;
  onRestorePoints: (points: DutyPoint[]) => void;
}

interface PendingRestore {
  filename: string;
  points: DutyPoint[];
  exportedAt?: string;
}

type BackupNotice =
  | { type: 'success'; kind: 'export_ok'; count: number; filename: string }
  | { type: 'error'; kind: 'export_err' }
  | { type: 'error'; kind: 'read_err' }
  | { type: 'error'; kind: 'validation_err'; rawText: string }
  | {
      type: 'success';
      kind: 'restore_ok';
      count: number;
      filename: string;
      safetyFilename: string;
    }
  | { type: 'error'; kind: 'restore_err' };

export function HomeView({
  dutyPoints,
  maxCapacity,
  canAddMore,
  onOpenMap,
  onOpenList,
  onOpenDetails,
  onAddPoint,
  onResetSampleData,
  onRestorePoints,
}: HomeViewProps) {
  const { language, setLanguage, t } = useLanguage();
  const [quickSearch, setQuickSearch] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  // Backup & Restore state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupNotice, setBackupNotice] = useState<BackupNotice | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);

  const activeCount = dutyPoints.filter((p) => p.status === 'Active').length;
  const patrolCount = dutyPoints.filter((p) => p.status === 'Patrol').length;
  const standbyCount = dutyPoints.filter((p) => p.status === 'Standby').length;
  const gpsCount = dutyPoints.filter((p) => hasValidGps(p.gps)).length;
  const capacityPct = Math.min(100, Math.round((dutyPoints.length / maxCapacity) * 100));

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenList(quickSearch.trim());
  };

  const handleExportBackup = () => {
    try {
      const { filename, count } = downloadBackupJson(dutyPoints);
      setBackupNotice({
        type: 'success',
        kind: 'export_ok',
        count,
        filename,
      });
    } catch {
      setBackupNotice({
        type: 'error',
        kind: 'export_err',
      });
    }
  };

  const handleTriggerImport = () => {
    setBackupNotice(null);
    fileInputRef.current?.click();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset value so choosing the same file again triggers onChange
    e.target.value = '';
    if (!file) return;

    try {
      const text = await readFileAsText(file, language);
      const validation = validateImportedBackup(text, language);

      if (!validation.ok) {
        setBackupNotice({
          type: 'error',
          kind: 'validation_err',
          rawText: text,
        });
        return;
      }

      setPendingRestore({
        filename: file.name,
        points: validation.points,
        exportedAt: validation.exportedAt,
      });
    } catch {
      setBackupNotice({
        type: 'error',
        kind: 'read_err',
      });
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;

    try {
      // Automatically download a safety backup of current data before replacing
      const safetyBackup = downloadBackupJson(
        dutyPoints,
        'amrita-campus-guard-pre-restore'
      );

      onRestorePoints(pendingRestore.points);

      setBackupNotice({
        type: 'success',
        kind: 'restore_ok',
        count: pendingRestore.points.length,
        filename: pendingRestore.filename,
        safetyFilename: safetyBackup.filename,
      });
      setPendingRestore(null);
    } catch {
      setBackupNotice({
        type: 'error',
        kind: 'restore_err',
      });
      setPendingRestore(null);
    }
  };

  const backupNoticeMessage = (() => {
    if (!backupNotice) return null;
    switch (backupNotice.kind) {
      case 'export_ok':
        return t.backupExportSuccess(backupNotice.count, backupNotice.filename);
      case 'export_err':
        return t.backupExportError;
      case 'read_err':
        return t.backupReadError;
      case 'validation_err': {
        const res = validateImportedBackup(backupNotice.rawText, language);
        return res.ok ? null : res.error;
      }
      case 'restore_ok':
        return t.restoreSuccess(
          backupNotice.count,
          backupNotice.filename,
          backupNotice.safetyFilename
        );
      case 'restore_err':
        return t.restoreError;
    }
  })();

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-5 pb-6">
        {/* Compact Bilingual English / മലയാളം Toggle Bar at Top of Home Screen */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#131924] border border-slate-800/90 px-3.5 py-2.5 shadow-md">
          <div className="flex items-center gap-2 min-w-0">
            <Languages className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-xs font-medium text-slate-300 truncate">
              {t.languageToggleLabel}
            </span>
          </div>

          <div
            role="group"
            aria-label={t.languageToggleLabel}
            className="inline-flex items-center p-1 rounded-xl bg-[#0B0F17] border border-slate-800 shrink-0"
          >
            <button
              type="button"
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
              className={`min-h-[36px] px-3 sm:px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                language === 'en'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.englishLabel}
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ml')}
              aria-pressed={language === 'ml'}
              className={`min-h-[36px] px-3 sm:px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                language === 'ml'
                  ? 'bg-sky-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.malayalamLabel}
            </button>
          </div>
        </div>

        {/* Hero Brand Card */}
        <section className="relative overflow-hidden rounded-3xl bg-[#131924] border border-slate-800/90 p-5 sm:p-8 shadow-xl">
          <img
            src="/assets/aistudio/Screenshot_2026-12-05-22-21-59-507-edit_com.openai.chatgpt_b37e3f83.jpg"
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#0B0F17]/75 via-[#0B0F17]/55 to-[#0B0F17]/80 pointer-events-none"
          />

          <div className="relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <img
                  src="/assets/aistudio/file_00000000a0c88246b196e13be7ab6ef2_4d761565.png"
                  alt=""
                  aria-hidden="true"
                  width={1229}
                  height={1280}
                  className="w-16 sm:w-20 h-auto shrink-0 self-center object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)] select-none"
                />
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance hero-title-outline">
                    {t.appName}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-200 mt-1 max-w-xl drop-shadow-sm">
                    {t.heroSubtitle}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenMap()}
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-semibold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 transition-all shadow-lg shadow-sky-500/20"
                >
                  <MapIcon className="w-4 h-4" />
                  <span>{t.openCampusMap}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Search Jump */}
            <form onSubmit={handleQuickSearchSubmit} className="mt-6 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder={t.quickSearchPlaceholder}
                  aria-label={t.quickSearchAria}
                  className="w-full h-12 pl-10 pr-4 rounded-xl bg-[#0B0F17]/90 backdrop-blur-sm border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
                />
              </div>
              <button
                type="submit"
                className="min-h-[48px] px-4 rounded-xl bg-slate-800/95 hover:bg-slate-700 text-slate-100 text-sm font-medium whitespace-nowrap shrink-0 transition-colors"
              >
                {t.findButton}
              </button>
            </form>
          </div>
        </section>

        {/* Conditional PWA Install Option (shown only when installation is available) */}
        <PWAInstallBanner />

        {/* Duty Overview & 76-Point Capacity */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 rounded-2xl bg-[#131924] border border-slate-800/90 p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-white">{t.capacityTitle}</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t.capacitySubtitle}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <span className="text-2xl font-bold text-white">{dutyPoints.length}</span>
                <span className="text-sm text-slate-400"> / {maxCapacity}</span>
              </div>
            </div>

            <div className="mt-4 h-2.5 w-full rounded-full bg-[#0B0F17] overflow-hidden border border-slate-800">
              <div
                className="h-full rounded-full bg-sky-400 transition-all duration-300"
                style={{ width: `${Math.max(4, capacityPct)}%` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-300 tabular-nums">
              <span>{t.activePosts(activeCount)}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{t.patrolRoutes(patrolCount)}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span>{t.standbyCount(standbyCount)}</span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className={gpsCount > 0 ? 'text-emerald-400' : 'text-amber-300/90'}>
                {t.gpsAvailableRatio(gpsCount, dutyPoints.length)}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-sky-300">
                {t.slotsAvailable(maxCapacity - dutyPoints.length)}
              </span>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="rounded-2xl bg-[#131924] border border-slate-800/90 p-5 flex flex-col justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0" />
              <h2 className="text-base font-semibold text-white">{t.quickActionsTitle}</h2>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={onAddPoint}
                disabled={!canAddMore}
                className="min-h-[44px] w-full px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-100 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4 text-sky-400" />
                <span>{t.addDutyPoint}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenList()}
                className="min-h-[44px] w-full px-4 rounded-xl bg-[#0B0F17] hover:bg-slate-800/70 border border-slate-800 text-slate-200 text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              >
                <ListChecks className="w-4 h-4 text-slate-400" />
                <span>{t.manageAllPoints}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Backup & Restore Card */}
        <section className="rounded-2xl bg-[#131924] border border-slate-800/90 p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-white">{t.backupTitle}</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t.backupSubtitle}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleExportBackup}
                className="min-h-[44px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>{t.exportBackup}</span>
              </button>

              <button
                type="button"
                onClick={handleTriggerImport}
                className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                <Upload className="w-4 h-4 text-sky-400" />
                <span>{t.importRestoreBackup}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelected}
                aria-label={t.selectBackupFileAria}
                className="hidden"
              />
            </div>
          </div>

          {backupNotice && backupNoticeMessage && (
            <div
              role="status"
              className={`mt-4 px-3.5 py-3 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                backupNotice.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {backupNotice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                )}
                <p className="leading-relaxed break-words">{backupNoticeMessage}</p>
              </div>
              <button
                type="button"
                onClick={() => setBackupNotice(null)}
                aria-label={t.dismissMessageAria}
                className="min-w-[32px] min-h-[32px] -mr-1 -mt-1 rounded-lg flex items-center justify-center opacity-75 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </section>

        {/* Active Duty Points Quick Grid */}
        <section className="rounded-2xl bg-[#131924] border border-slate-800/90 p-5">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                {t.campusDutyLocations}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t.campusDutyLocationsSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenList()}
              className="min-h-[44px] px-3 text-xs font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap shrink-0"
            >
              {t.viewFullList}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {dutyPoints.slice(0, 12).map((point) => (
              <button
                key={point.id}
                type="button"
                onClick={() => onOpenDetails(point.id)}
                className="min-h-[64px] p-3.5 rounded-xl bg-[#0B0F17] hover:bg-slate-800/75 border border-slate-800/90 hover:border-slate-700 flex items-center gap-3 text-left transition-colors group"
              >
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-mono font-bold text-sm tabular-nums shrink-0"
                  style={{
                    backgroundColor: point.color,
                    color: getMarkerTextColor(point.color),
                  }}
                >
                  {point.number}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-100 truncate group-hover:text-sky-300 transition-colors">
                    {point.name}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    {translateCategory(point.category, language)}
                    <span aria-hidden="true" className="mx-1">·</span>
                    <span
                      className={
                        hasValidGps(point.gps)
                          ? 'text-emerald-400 font-medium'
                          : 'text-amber-300/85'
                      }
                    >
                      {hasValidGps(point.gps) ? t.gpsAvailable : t.gpsPending}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          {dutyPoints.length > 12 && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => onOpenList()}
                className="min-h-[44px] px-4 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-xs font-medium text-slate-200"
              >
                {t.showAllLocations(dutyPoints.length)}
              </button>
            </div>
          )}
        </section>

        {/* Sample Data Reset Footer Control */}
        <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 pt-2 text-xs text-slate-400">
          <span>{t.sampleDatasetFooter}</span>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[44px] self-start sm:self-auto px-3 rounded-xl hover:bg-slate-800/80 text-slate-300 flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.resetSamplePoints}</span>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-amber-300">{t.restoreDefaultConfirmText}</span>
              <button
                type="button"
                onClick={() => {
                  onResetSampleData();
                  setConfirmReset(false);
                }}
                className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold transition-colors"
              >
                {t.confirmReset}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
              >
                {t.cancel}
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Confirmation Dialog Before Replacing Existing Data */}
      {pendingRestore && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#131924] border border-slate-700/85 p-5 shadow-2xl space-y-4">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="restore-confirm-title" className="text-base font-semibold text-white">
                    {t.restoreDialogTitle}
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[240px]">
                    {pendingRestore.filename}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                aria-label={t.cancelRestoreAria}
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#0B0F17] border border-slate-800 p-3.5 space-y-1.5 text-xs text-slate-300">
              <p className="tabular-nums">
                {t.restoreDialogSummaryPrefix}{' '}
                <strong className="text-white">{pendingRestore.points.length}</strong>{' '}
                {t.restoreDialogPointsLabel(pendingRestore.points.length)}{' '}
                {t.restoreDialogCurrentlySaved(dutyPoints.length)}
              </p>
              <p className="text-sky-300">{t.restoreDialogSafetyNote}</p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1 pb-safe">
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition-colors"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="min-h-[44px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-sm font-semibold transition-colors"
              >
                {t.backupCurrentAndRestore}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
