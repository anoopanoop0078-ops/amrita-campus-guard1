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
import { CampusBuildingIllustration } from './CampusBuildingIllustration';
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

    if (!res.ok) {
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
      if (!res.ok) {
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
    } finally {
      setIsSyncingCloud(false);
    }
  };

  const handleConfirmResetSamples = async () => {
    if (!canEdit || isResetting) return;
    setIsResetting(true);
    try {
      const res = await onResetSampleData();
      if (res && !res.ok) {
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
        return res.ok ? null : res.error;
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
    <div className="h-full overflow-y-auto bg-[#E8F0E9] px-4 py-5 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-5 pb-6">
        {/* Compact Bilingual English / മലയാളം Toggle Bar at Top of Home Screen */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#FAF8F1] border border-[#C8D8CB] px-3.5 py-2.5 shadow-[0_4px_20px_-4px_rgba(36,63,48,0.08)]">
          <div className="flex items-center gap-2 min-w-0">
            <Languages className="w-4 h-4 text-[#2D523E] shrink-0" />
            <span className="text-xs font-medium text-[#243F30] truncate">
              {t.languageToggleLabel}
            </span>
          </div>

          <div
            role="group"
            aria-label={t.languageToggleLabel}
            className="inline-flex items-center p-1 rounded-xl bg-[#E8F0E9] border border-[#C8D8CB] shrink-0"
          >
            <button
              type="button"
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
              className={`min-h-[36px] px-3 sm:px-3.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                language === 'en'
                  ? 'bg-[#2D523E] text-[#FAF8F1] shadow-sm'
                  : 'text-[#4A6655] hover:text-[#1B3124]'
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
                  ? 'bg-[#2D523E] text-[#FAF8F1] shadow-sm'
                  : 'text-[#4A6655] hover:text-[#1B3124]'
              }`}
            >
              {t.malayalamLabel}
            </button>
          </div>
        </div>

        {/* Amrita-Branded Header Hero Card */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FAF8F1] via-[#FAF8F1] to-[#F7E8E5] border border-[#C8D8CB] p-4 sm:p-6 lg:p-7 shadow-[0_10px_30px_-8px_rgba(27,49,36,0.12)]">
          {/* Subtle atmospheric sage/pink glow */}
          <div
            aria-hidden="true"
            className="absolute -top-20 -left-16 w-64 h-64 rounded-full bg-[#E8F0E9]/70 blur-3xl pointer-events-none"
          />

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_340px] gap-5 lg:gap-7 items-center">
            {/* Authentic Photograph of Mata Amritanandamayi Devi (Mobile top / Desktop right) */}
            <div className="order-1 md:order-2 flex justify-center md:justify-end">
              <div className="relative w-full max-w-[340px] md:max-w-none aspect-[16/10] rounded-2xl overflow-hidden bg-[#F7E8E5]/60 border border-[#DFC2BC]/80 shadow-[0_8px_24px_-6px_rgba(45,82,62,0.16)]">
                <img
                  src="/assets/aistudio/amma-mata-amritanandamayi_58da33b2.png"
                  alt="Mata Amritanandamayi Devi"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover object-[54%_18%] select-none"
                />
                {/* Soft edge-only blend so the border harmonizes with Cream/Petal Pink while keeping the portrait completely untouched */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#FAF8F1]/45 to-transparent hidden md:block"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-[#F7E8E5]/40 to-transparent"
                />
              </div>
            </div>

            {/* Brand Lockup, Title, CTA & Quick Search */}
            <div className="order-2 md:order-1 min-w-0">
              <div className="flex items-center gap-3.5 sm:gap-4">
                <img
                  src="/assets/aistudio/file_00000000a0c88246b196e13be7ab6ef2_4d761565.png"
                  alt=""
                  aria-hidden="true"
                  width={1229}
                  height={1280}
                  className="w-16 sm:w-20 h-auto shrink-0 self-center object-contain drop-shadow-[0_4px_10px_rgba(27,49,36,0.18)] select-none"
                />
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold tracking-tight text-[#1B3124] text-balance hero-title-outline">
                    {t.appName}{' '}
                    <span className="font-semibold text-[#2D523E]">(ACG)</span>
                  </h1>
                  <p className="text-xs sm:text-sm lg:text-base text-[#243F30] mt-1 max-w-xl font-medium leading-relaxed">
                    {t.heroSubtitle}
                  </p>
                </div>
              </div>

              {/* MAIN GATE Details (Placed in upper Hero section) */}
              <div className="mt-5 rounded-2xl bg-gradient-to-r from-[#E8F0E9]/90 via-[#FAF8F1] to-[#E8F0E9]/65 border border-[#B7D4BF] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#FAF8F1] border border-[#B7D4BF] flex items-center justify-center shrink-0 text-[#1E6B47]">
                    <PhoneCall className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-bold tracking-wider uppercase text-[#1E6B47]">
                        {t.mainGateLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#FAF8F1] text-[#1E6B47] border border-[#B7D4BF]">
                        {t.mainGateTag}
                      </span>
                    </div>
                    <div className="text-sm sm:text-base font-bold font-mono text-[#1B3124] tracking-wide mt-0.5 flex items-center gap-1.5 truncate">
                      <Phone className="w-3.5 h-3.5 text-[#2D523E] shrink-0" />
                      <span className="truncate">{t.mainGateContactLabel}</span>
                    </div>
                  </div>
                </div>

                <div className="shrink-0 flex items-stretch sm:items-center">
                  <a
                    href={`tel:${t.mainGatePhoneNumber}`}
                    className="min-h-[44px] w-full sm:w-auto px-4 py-2 rounded-xl bg-[#2D523E] hover:bg-[#234131] active:scale-[0.98] text-[#FAF8F1] text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap transition-all shadow-sm"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span>{t.callMainGateButton}</span>
                  </a>
                </div>
              </div>

              {/* Quick Search Jump */}
              <form onSubmit={handleQuickSearchSubmit} className="mt-4 flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[#4A6655] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder={t.quickSearchPlaceholder}
                    aria-label={t.quickSearchAria}
                    className="w-full h-11 sm:h-12 pl-10 pr-4 rounded-xl bg-[#E8F0E9]/65 border border-[#C4D4C7] text-sm text-[#1B3124] placeholder:text-[#5A7564] focus:outline-none focus:border-[#2D523E] focus:bg-[#FAF8F1]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[44px] sm:min-h-[48px] px-4 rounded-xl bg-[#F7E8E5] hover:bg-[#EED8D4] border border-[#D9C0BC] text-[#1B3124] text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  {t.findButton}
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* Conditional PWA Install Option (shown only when installation is available) */}
        <PWAInstallBanner />

        {/* SUPERVISORY TEAM Section */}
        <section className="rounded-3xl bg-[#FAF8F1] border border-[#C8D8CB] p-5 sm:p-6 shadow-[0_4px_20px_-4px_rgba(36,63,48,0.08)] space-y-5">
          {/* Section Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#DCE6DE] pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E8F0E9] border border-[#C8D8CB] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5 text-[#2D523E]" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-bold tracking-wide text-[#1B3124] uppercase">
                  {t.supervisoryTeamTitle}
                </h2>
                <p className="text-xs text-[#4A6655] mt-0.5">
                  {t.supervisoryTeamSubtitle}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-medium bg-[#E8F0E9] text-[#1E6B47] border border-[#B7D4BF]">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E6B47]" />
                <span>{t.supervisorActiveDuty}</span>
              </span>
            </div>
          </div>

          {/* Supervisor Card (Prominently displayed at the top) */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#F7E8E5] via-[#FAF8F1] to-[#E8F0E9]/65 border border-[#DFC2BC] p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#FAF8F1] border border-[#DFC2BC] flex items-center justify-center shrink-0 text-[#7D3A35]">
                  <UserCheck className="w-6 h-6" />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold tracking-wider uppercase bg-[#FAF8F1]/90 text-[#7D3A35] border border-[#DFC2BC]">
                    <BadgeCheck className="w-3.5 h-3.5 text-[#8B423C]" />
                    <span>{t.supervisorLabel}</span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-[#1B3124] tracking-wide mt-1">
                    {t.supervisorName}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#3A5445] mt-0.5">
                    {t.supervisorRoleDescription}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Assistant Supervisors Cards */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4A6655] flex items-center gap-1.5">
                <span>{t.assistantSupervisorsTitle}</span>
                <span className="px-1.5 py-0.5 rounded bg-[#E8F0E9] text-[#243F30] text-[10px] font-mono tabular-nums">
                  3
                </span>
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* 1. Kishor K Nair */}
              <div className="rounded-xl bg-[#E8F0E9]/65 border border-[#C8D8CB] p-3.5 flex items-center gap-3 hover:border-[#9EBAA7] transition-colors">
                <div className="w-8 h-8 rounded-lg bg-[#FAF8F1] border border-[#C4D4C7] text-[#2D523E] text-xs font-bold font-mono flex items-center justify-center shrink-0">
                  1
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[#4A6655]">
                    {t.assistantSupervisorLabel}
                  </div>
                  <div className="text-sm font-semibold text-[#1B3124] truncate">
                    {t.assistantSupervisor1}
                  </div>
                </div>
              </div>

              {/* 2. Manoj R */}
              <div className="rounded-xl bg-[#E8F0E9]/65 border border-[#C8D8CB] p-3.5 flex items-center gap-3 hover:border-[#9EBAA7] transition-colors">
                <div className="w-8 h-8 rounded-lg bg-[#FAF8F1] border border-[#C4D4C7] text-[#2D523E] text-xs font-bold font-mono flex items-center justify-center shrink-0">
                  2
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[#4A6655]">
                    {t.assistantSupervisorLabel}
                  </div>
                  <div className="text-sm font-semibold text-[#1B3124] truncate">
                    {t.assistantSupervisor2}
                  </div>
                </div>
              </div>

              {/* 3. Sabeesh C */}
              <div className="rounded-xl bg-[#E8F0E9]/65 border border-[#C8D8CB] p-3.5 flex items-center gap-3 hover:border-[#9EBAA7] transition-colors">
                <div className="w-8 h-8 rounded-lg bg-[#FAF8F1] border border-[#C4D4C7] text-[#2D523E] text-xs font-bold font-mono flex items-center justify-center shrink-0">
                  3
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[#4A6655]">
                    {t.assistantSupervisorLabel}
                  </div>
                  <div className="text-sm font-semibold text-[#1B3124] truncate">
                    {t.assistantSupervisor3}
                  </div>
                </div>
              </div>
            </div>
          </div>

        </section>

        {/* Campus Map Action Bar (Immediately above Duty Locations) */}
        <div className="flex justify-center sm:justify-start">
          <button
            type="button"
            onClick={() => onOpenMap()}
            className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-2xl bg-[#2D523E] hover:bg-[#234131] active:scale-[0.98] text-[#FAF8F1] font-semibold text-sm flex items-center justify-center gap-2.5 whitespace-nowrap transition-all shadow-md shadow-[#1B3124]/15"
          >
            <MapIcon className="w-4 h-4" />
            <span>{t.openCampusMap}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Active Duty Points Quick Grid (First 4 points) */}
        <section className="rounded-3xl bg-[#FAF8F1] border border-[#C8D8CB] p-5 shadow-[0_4px_20px_-4px_rgba(36,63,48,0.08)]">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#1B3124]">
                {t.campusDutyLocations}
              </h2>
              <p className="text-xs text-[#4A6655] mt-0.5">
                {t.campusDutyLocationsSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenList()}
              className="min-h-[44px] px-3 text-xs font-semibold text-[#2D523E] hover:text-[#1B3124] whitespace-nowrap shrink-0"
            >
              {t.viewFullList}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {dutyPoints.slice(0, 4).map((point) => (
              <button
                key={point.id}
                type="button"
                onClick={() => onOpenDetails(point.id)}
                className="min-h-[64px] p-3.5 rounded-2xl bg-[#FAF8F1] hover:bg-[#E8F0E9]/70 border border-[#D4E0D6] hover:border-[#9EBAA7] flex items-center gap-3 text-left transition-colors group"
              >
                <span
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-mono font-bold text-sm tabular-nums shrink-0 shadow-sm"
                  style={{
                    backgroundColor: point.color,
                    color: getMarkerTextColor(point.color),
                  }}
                >
                  {point.number}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#1B3124] truncate group-hover:text-[#2D523E] transition-colors">
                    {point.name}
                  </div>
                  <div className="text-xs text-[#4A6655] truncate mt-0.5">
                    {translateCategory(point.category, language)}
                    <span aria-hidden="true" className="mx-1">·</span>
                    <span
                      className={
                        hasValidGps(point.gps)
                          ? 'text-[#1E6B47] font-medium'
                          : 'text-[#9A5B13]'
                      }
                    >
                      {hasValidGps(point.gps) ? t.gpsAvailable : t.gpsPending}
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>

          <div className="mt-4 flex justify-center">
            <button
              type="button"
              onClick={() => onOpenList()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#E8F0E9] hover:bg-[#D7E5D9] border border-[#C4D4C7] text-xs font-semibold text-[#1B3124] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>{t.showAllPoints}</span>
              <ArrowRight className="w-3.5 h-3.5 text-[#2D523E]" />
            </button>
          </div>
        </section>

        {/* Admin Access Card (only displayed when Supabase integration is enabled) */}
        {isSupabaseEnabled && (
          <section className="rounded-3xl bg-[#FAF8F1] border border-[#C8D8CB] p-5 shadow-[0_4px_20px_-4px_rgba(36,63,48,0.08)] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isAdmin
                      ? 'bg-[#E3F2EA] border-[#A6D3BA] text-[#1E6B47]'
                      : 'bg-[#E8F0E9] border-[#C8D8CB] text-[#4A6655]'
                  }`}
                >
                  {isAdmin ? (
                    <ShieldCheck className="w-5 h-5" />
                  ) : (
                    <Lock className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-semibold text-[#1B3124]">
                    {isAdmin ? t.adminActiveTitle : t.adminAccessTitle}
                  </h2>
                  <p className="text-xs text-[#4A6655] mt-0.5">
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
                    className="min-h-[42px] px-4 rounded-xl bg-[#F7E8E5] hover:bg-[#EFD6D1] border border-[#DFC2BC] text-[#1B3124] text-xs font-semibold flex items-center gap-2 transition-colors"
                  >
                    <LogOut className="w-4 h-4 text-[#A82433]" />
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
                    className="min-h-[42px] px-4 rounded-xl bg-[#2D523E] hover:bg-[#234131] text-[#FAF8F1] text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-50 shadow-sm"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{t.adminSignInButton}</span>
                  </button>
                )}
              </div>
            </div>

            {authError && !isAdmin && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#FCECEF] border border-[#E7B5BC] text-xs text-[#8C1D2C] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#A82433] shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {cloudSyncError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-[#FDF3E3] border border-[#DFB678] text-xs text-[#6B3E07] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#9A5B13] shrink-0" />
                <span>{cloudSyncError}</span>
              </div>
            )}

            {isAdmin && onSyncLocalToCloud && (isCloudEmpty || Boolean(guards?.length)) && (
              <div className="pt-2 border-t border-[#DCE6DE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#4A6655]">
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
                  className="min-h-[40px] px-4 rounded-xl bg-[#2D523E] hover:bg-[#234131] disabled:opacity-50 text-[#FAF8F1] text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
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
          <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-2 pt-2 text-xs text-[#4A6655]">
            <span>{t.sampleDatasetFooter}</span>

            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="min-h-[44px] self-start sm:self-auto px-3 rounded-xl hover:bg-[#FAF8F1]/80 text-[#243F30] font-medium flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#2D523E]" />
                <span>{t.resetSamplePoints}</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#7D470A] font-medium">{t.restoreDefaultConfirmText}</span>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => {
                    void handleConfirmResetSamples();
                  }}
                  className="min-h-[44px] px-3 rounded-xl bg-[#B67418] hover:bg-[#9A5B13] disabled:opacity-50 text-[#FAF8F1] font-semibold transition-colors"
                >
                  {t.confirmReset}
                </button>
                <button
                  type="button"
                  disabled={isResetting}
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#FAF8F1] hover:bg-[#F7E8E5] border border-[#C8D8CB] text-[#1B3124] transition-colors"
                >
                  {t.cancel}
                </button>
              </div>
            )}
          </section>
        )}

        {/* Backup & Restore Card (Admin-only when Supabase enabled) */}
        {canEdit && (
          <section className="rounded-3xl bg-[#FAF8F1] border border-[#C8D8CB] p-5 shadow-[0_4px_20px_-4px_rgba(36,63,48,0.08)]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#1B3124]">{t.backupTitle}</h2>
                <p className="text-xs text-[#4A6655] mt-0.5">
                  {t.backupSubtitle}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleExportBackup}
                  className="min-h-[44px] px-4 rounded-xl bg-[#2D523E] hover:bg-[#234131] text-[#FAF8F1] text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>{t.exportBackup}</span>
                </button>

                <button
                  type="button"
                  onClick={handleTriggerImport}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F7E8E5] hover:bg-[#EFD6D1] border border-[#DFC2BC] text-[#1B3124] text-xs font-semibold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#2D523E]" />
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
                    ? 'bg-[#E3F2EA] border-[#A6D3BA] text-[#175135]'
                    : 'bg-[#FCECEF] border-[#E7B5BC] text-[#8C1D2C]'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {backupNotice.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-[#1E6B47] shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-[#A82433] shrink-0 mt-0.5" />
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
        {/* Subtle Campus-Building Illustration Above Bottom Wave */}
        <CampusBuildingIllustration className="pt-1 opacity-90" />
      </div>

      {/* Admin Sign-In Modal */}
      {loginModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1B3124]/45 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-login-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#FAF8F1] border border-[#C8D8CB] p-5 sm:p-6 shadow-2xl space-y-4 text-[#1B3124]">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-[#C8D8CB]" />
            </div>

            <div className="flex items-center justify-between border-b border-[#DCE6DE] pb-3">
              <h2
                id="admin-login-title"
                className="text-base sm:text-lg font-bold text-[#1B3124] flex items-center gap-2"
              >
                <ShieldCheck className="w-5 h-5 text-[#2D523E]" />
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
                className="min-w-[36px] min-h-[36px] rounded-lg text-[#4A6655] hover:text-[#1B3124] hover:bg-[#E8F0E9] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAdminSignInSubmit} className="space-y-4">
              <p className="text-xs text-[#4A6655] leading-relaxed">
                {t.adminSignInModalSubtitle}
              </p>

              {(loginError || authError) && (
                <div className="px-3.5 py-2.5 rounded-xl bg-[#FCECEF] border border-[#E7B5BC] text-[#8C1D2C] text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#A82433]" />
                  <span>{loginError ?? authError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-login-email"
                  className="block text-xs font-semibold text-[#243F30] uppercase tracking-wider mb-1.5"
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
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#E8F0E9]/60 border border-[#C4D4C7] text-sm text-[#1B3124] placeholder-[#6B8575] focus:outline-none focus:border-[#2D523E] focus:ring-1 focus:ring-[#2D523E]"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-login-password"
                  className="block text-xs font-semibold text-[#243F30] uppercase tracking-wider mb-1.5"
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
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#E8F0E9]/60 border border-[#C4D4C7] text-sm text-[#1B3124] placeholder-[#6B8575] focus:outline-none focus:border-[#2D523E] focus:ring-1 focus:ring-[#2D523E]"
                />
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 pb-safe">
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => setLoginModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#E8F0E9] hover:bg-[#D7E5D9] text-[#1B3124] text-sm font-medium transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSigningIn}
                  className="min-h-[44px] px-5 rounded-xl bg-[#2D523E] hover:bg-[#234131] disabled:opacity-50 text-[#FAF8F1] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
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
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1B3124]/45 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-title"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#FAF8F1] border border-[#C8D8CB] p-5 shadow-2xl space-y-4 text-[#1B3124]">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-[#C8D8CB]" />
            </div>

            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FDF3E3] border border-[#DFB678] text-[#9A5B13] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="restore-confirm-title" className="text-base font-semibold text-[#1B3124]">
                    {t.restoreDialogTitle}
                  </h3>
                  <p className="text-xs text-[#4A6655] mt-0.5 truncate max-w-[240px]">
                    {pendingRestore.filename}
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setPendingRestore(null)}
                aria-label={t.cancelRestoreAria}
                className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-[#4A6655] hover:text-[#1B3124] hover:bg-[#E8F0E9]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl bg-[#E8F0E9] border border-[#C8D8CB] p-3.5 space-y-1.5 text-xs text-[#243F30]">
              <p className="tabular-nums">
                {t.restoreDialogSummaryPrefix}{' '}
                <strong className="text-[#1B3124]">{pendingRestore.points.length}</strong>{' '}
                {t.restoreDialogPointsLabel(pendingRestore.points.length)}{' '}
                {pendingRestore.guards && pendingRestore.guards.length > 0 && (
                  <>
                    <strong className="text-[#2D523E]">
                      {t.restoreDialogGuardsLabel(pendingRestore.guards.length)}
                    </strong>{' '}
                  </>
                )}
                {t.restoreDialogCurrentlySaved(dutyPoints.length)}
              </p>
              <p className="text-[#2D523E] font-medium">{t.restoreDialogSafetyNote}</p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1 pb-safe">
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => setPendingRestore(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#E8F0E9] hover:bg-[#D7E5D9] text-[#1B3124] text-sm font-medium transition-colors"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={isRestoring}
                onClick={() => {
                  void handleConfirmRestore();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#2D523E] hover:bg-[#234131] disabled:opacity-50 text-[#FAF8F1] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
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
