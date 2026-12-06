import { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  CloudUpload,
  Download,
  Languages,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Map as MapIcon,
  Phone,
  PhoneCall,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getMarkerTextColor } from '../data/sampleDutyPoints';
import type { DutyPointsBatchResult } from '../hooks/useDutyPoints';
import { translateCategory } from '../i18n/translations';
import { type DutyPoint, hasValidGps } from '../types/duty';
import type { Guard } from '../types/guard';
import {
  downloadBackupJson,
  readFileAsText,
  validateImportedBackup,
} from '../utils/backup';
import { PWAInstallBanner } from './PWAInstallBanner';

interface HomeViewProps {
  dutyPoints: DutyPoint[];
  guards?: Guard[];
  maxCapacity?: number;
  canAddMore?: boolean;
  canEdit?: boolean;
  isCloudEmpty?: boolean;
  cloudSyncError?: string | null;
  onOpenMap: (focusPointId?: string) => void;
  onOpenList: (initialSearch?: string) => void;
  onOpenDetails: (pointId: string) => void;
  onAddPoint?: () => void;
  onResetSampleData: () => Promise<DutyPointsBatchResult> | void;
  onRestoreBackup: (
    points: DutyPoint[],
    guards?: Guard[]
  ) => Promise<DutyPointsBatchResult> | DutyPointsBatchResult;
  onSyncLocalToCloud?: () => Promise<DutyPointsBatchResult>;
}

interface PendingRestore {
  filename: string;
  points: DutyPoint[];
  guards?: Guard[];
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
  | { type: 'error'; kind: 'restore_err'; message?: string }
  | { type: 'success'; kind: 'cloud_sync_ok'; pointsCount: number; guardsCount: number }
  | { type: 'error'; kind: 'cloud_sync_err'; message: string };

export function HomeView({
  dutyPoints,
  guards,
  maxCapacity: _maxCapacity = 76,
  canAddMore: _canAddMore = true,
  canEdit = true,
  isCloudEmpty = false,
  cloudSyncError = null,
  onOpenMap,
  onOpenList,
  onOpenDetails,
  onAddPoint: _onAddPoint,
  onResetSampleData,
  onRestoreBackup,
  onSyncLocalToCloud,
}: HomeViewProps) {
  const { language, setLanguage, t } = useLanguage();
  const {
    isSupabaseEnabled,
    isLoading: authLoading,
    user,
    isAdmin,
    authError,
    signIn,
    signOut,
  } = useAuth();

  const [quickSearch, setQuickSearch] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // Admin Login modal state
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);

  // Backup & Restore state
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupNotice, setBackupNotice] = useState<BackupNotice | null>(null);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isSyncingCloud, setIsSyncingCloud] = useState(false);

  const handleQuickSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onOpenList(quickSearch.trim());
  };

  const handleAdminSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setIsSigningIn(true);
    const res = await signIn(loginEmail, loginPassword);
    setIsSigningIn(false);

    if (res.ok === false) {
      setLoginError(res.error ?? t.adminSignInFailed);
      return;
    }

    setLoginPassword('');
    setLoginModalOpen(false);
  };

  const handleExportBackup = () => {
    if (!canEdit) return;
    try {
      const { filename, count } = downloadBackupJson(dutyPoints, guards);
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
    if (!canEdit) return;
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
        guards: validation.guards,
        exportedAt: validation.exportedAt,
      });
    } catch {
      setBackupNotice({
        type: 'error',
        kind: 'read_err',
      });
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || !canEdit || isRestoring) return;

    setIsRestoring(true);
    try {
      // Automatically download a safety backup of current data before replacing
      const safetyBackup = downloadBackupJson(
        dutyPoints,
        guards,
        'amrita-campus-guard-pre-restore'
      );

      const res = await onRestoreBackup(
        pendingRestore.points,
        pendingRestore.guards
      );

      if (res.ok === false) {
        setBackupNotice({
          type: 'error',
          kind: 'restore_err',
          message: res.error,
        });
        setPendingRestore(null);
        return;
      }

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
    } finally {
      setIsRestoring(false);
    }
  };

  const handleSyncLocalData = async () => {
    if (!onSyncLocalToCloud || !canEdit || isSyncingCloud) return;
    setIsSyncingCloud(true);
    setBackupNotice(null);
    try {
      const res = await onSyncLocalToCloud();
      if (res.ok === false) {
        setBackupNotice({
          type: 'error',
          kind: 'cloud_sync_err',
          message: res.error,
        });
        return;
      }
      setBackupNotice({
        type: 'success',
        kind: 'cloud_sync_ok',
        pointsCount: dutyPoints.length,
        guardsCount: guards?.length ?? 0,
      });
    } catch (err) {
      setBackupNotice({
        type: 'error',
        kind: 'cloud_sync_err',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleConfirmResetSamples = async () => {
    if (!canEdit || isResetting) return;
    setIsResetting(true);
    try {
      const res = await onResetSampleData();
      if (res && res.ok === false) {
        setBackupNotice({
          type: 'error',
          kind: 'restore_err',
          message: res.error,
        });
      }
    } finally {
      setIsResetting(false);
      setConfirmReset(false);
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
        return res.ok === false ? res.error : null;
      }
      case 'restore_ok':
        return t.restoreSuccess(
          backupNotice.count,
          backupNotice.filename,
          backupNotice.safetyFilename
        );
      case 'restore_err':
        return backupNotice.message ?? t.restoreError;
      case 'cloud_sync_ok':
        return t.cloudSyncSuccess(backupNotice.pointsCount, backupNotice.guardsCount);
      case 'cloud_sync_err':
        return backupNotice.message;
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

        {/* SUPERVISORY TEAM Section */}
        <section className="rounded-2xl bg-[#131924] border border-slate-800/90 p-5 sm:p-6 shadow-md shadow-black/20 space-y-5">
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-sky-400" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-wide text-white uppercase">
                  {t.supervisoryTeamTitle}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {t.supervisoryTeamSubtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span>{t.supervisorActiveDuty}</span>
              </span>
            </div>
          </div>

          {/* Supervisor Card (Prominently displayed at the top) */}
          <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-slate-900/60 border border-amber-500/30 p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 text-amber-300">
                  <UserCheck className="w-6 h-6" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase bg-amber-500/15 text-amber-300 border border-amber-500/25">
                    <BadgeCheck className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t.supervisorLabel}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-white tracking-wide mt-1">
                    {t.supervisorName}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                    {t.supervisorRoleDescription}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Assistant Supervisors Cards */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <span>{t.assistantSupervisorsTitle}</span>
                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-mono">
                  3
                </span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* 1. Kishor K Nair */}
              <div className="rounded-xl bg-[#0B0F17]/90 border border-slate-800/90 p-3.5 flex items-center gap-3 hover:border-slate-700 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-bold font-mono flex items-center justify-center shrink-0">
                  1
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    {t.assistantSupervisorLabel}
                  </div>
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {t.assistantSupervisor1}
                  </div>
                </div>
              </div>

              {/* 2. Manoj R */}
              <div className="rounded-xl bg-[#0B0F17]/90 border border-slate-800/90 p-3.5 flex items-center gap-3 hover:border-slate-700 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-bold font-mono flex items-center justify-center shrink-0">
                  2
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    {t.assistantSupervisorLabel}
                  </div>
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {t.assistantSupervisor2}
                  </div>
                </div>
              </div>

              {/* 3. Sabeesh C */}
              <div className="rounded-xl bg-[#0B0F17]/90 border border-slate-800/90 p-3.5 flex items-center gap-3 hover:border-slate-700 transition-colors">
                <div className="w-8 h-8 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-400 text-xs font-bold font-mono flex items-center justify-center shrink-0">
                  3
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    {t.assistantSupervisorLabel}
                  </div>
                  <div className="text-sm font-semibold text-slate-100 truncate">
                    {t.assistantSupervisor3}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* MAIN GATE Mobile Contact (Highlighted clearly with phone icon & click-to-call) */}
          <div className="rounded-xl bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-slate-900/60 border border-emerald-500/30 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0 text-emerald-400">
                <PhoneCall className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold tracking-wider uppercase text-emerald-400">
                    {t.mainGateLabel}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
                    {t.mainGateTag}
                  </span>
                </div>
                <div className="text-base sm:text-lg font-bold font-mono text-white tracking-wide mt-0.5 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{t.mainGateContactLabel}</span>
                </div>
              </div>
            </div>

            <div className="shrink-0 flex items-stretch sm:items-center">
              <a
                href={`tel:${t.mainGatePhoneNumber}`}
                className="min-h-[44px] w-full sm:w-auto px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-all shadow-md shadow-emerald-950/40"
              >
                <PhoneCall className="w-4 h-4" />
                <span>{t.callMainGateButton}</span>
              </a>
            </div>
          </div>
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

        {/* Admin Access Card (only displayed when Supabase integration is enabled) */}
        {isSupabaseEnabled && (
          <section className="rounded-2xl bg-[#131924] border border-slate-800/90 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isAdmin
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {isAdmin ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {isAdmin ? t.adminActiveTitle : t.adminAccessTitle}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {isAdmin
                      ? t.adminSignedInAs(user?.email ?? '')
                      : t.staffReadOnlyNotice}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isAdmin ? (
                  <button
                    type="button"
                    onClick={() => {
                      void signOut();
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="w-4 h-4 text-rose-400" />
                    <span>{t.adminSignOutButton}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={authLoading}
                    onClick={() => {
                      setLoginError(null);
                      setLoginModalOpen(true);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{t.adminSignInButton}</span>
                  </button>
                )}
              </div>
            </div>

            {authError && !isAdmin && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {cloudSyncError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{cloudSyncError}</span>
              </div>
            )}

            {isAdmin && onSyncLocalToCloud && (isCloudEmpty || Boolean(guards?.length)) && (
              <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-400">
                  {isCloudEmpty
                    ? t.cloudEmptySyncHint(dutyPoints.length, guards?.length ?? 0)
                    : t.cloudManualSyncHint(dutyPoints.length, guards?.length ?? 0)}
                </p>
                <button
                  type="button"
                  disabled={isSyncingCloud}
                  onClick={() => {
                    void handleSyncLocalData();
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  {isSyncingCloud ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CloudUpload className="w-4 h-4" />
                  )}
                  <span>
                    {isSyncingCloud ? t.cloudSyncingButton : t.cloudSyncButton}
                  </span>
                </button>
              </div>
            )}
          </section>
        )}

        {/* Sample Data Reset Footer Control (Admin-only when Supabase enabled) */}
        {canEdit && (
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
                  disabled={isResetting}
                  onClick={() => {
                    void handleConfirmResetSamples();
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold transition-colors"
                >
                  {t.confirmReset}
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                >
                  {t.cancel}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Backup & Restore Card (Admin-only when Supabase enabled) */}
        {canEdit && (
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
        )}
      </div>

      {/* Admin Sign-In Modal */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-login-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#131924] border border-slate-700/90 p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>

            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h2
                id="admin-login-title"
                className="text-base sm:text-lg font-bold text-white flex items-center gap-2"
              >
                <ShieldCheck className="w-5 h-5 text-sky-400" />
                <span>{t.adminSignInModalTitle}</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (!isSigningIn) {
                    setLoginModalOpen(false);
                  }
                }}
                aria-label={t.closeModalAria}
                className="min-w-[36px] min-h-[36px] rounded-lg text-slate-400 hover:text-white flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdminSignInSubmit} className="space-y-4">
              <p className="text-xs text-slate-400 leading-relaxed">
                {t.adminSignInModalSubtitle}
              </p>

              {(loginError || authError) && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{loginError ?? authError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-login-email"
                  className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5"
                >
                  {t.adminEmailLabel}
                </label>
                <input
                  id="admin-login-email"
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder={t.adminEmailPlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5"
                >
                  {t.adminPasswordLabel}
                </label>
                <input
                  id="admin-login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder={t.adminPasswordPlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0F17] border border-slate-800 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 pb-safe">
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => setLoginModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm font-medium transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="min-h-[44px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  {isSigningIn && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {isSigningIn ? t.adminSigningInButton : t.adminSignInButton}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog Before Replacing Existing Data */}
      {pendingRestore && canEdit && (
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
                disabled={isRestoring}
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
                {pendingRestore.guards && pendingRestore.guards.length > 0 && (
                  <>
                    <strong className="text-sky-300">
                      {t.restoreDialogGuardsLabel(pendingRestore.guards.length)}
                    </strong>{' '}
                  </>
                )}
                {t.restoreDialogCurrentlySaved(dutyPoints.length)}
              </p>
              <p className="text-sky-300">{t.restoreDialogSafetyNote}</p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1 pb-safe">
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setPendingRestore(null)}
                className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium transition-colors"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => {
                  void handleConfirmRestore();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                {isRestoring && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t.backupCurrentAndRestore}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
