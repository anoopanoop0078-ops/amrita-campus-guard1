import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Home, List, Map as MapIcon, Plus, Users } from 'lucide-react';
import { CampusGuardLogo } from './components/CampusGuardLogo';
import {
  CampusSatelliteMap,
  type PickedMapCoords,
} from './components/CampusSatelliteMap';
import { DutyPointDetailsView } from './components/DutyPointDetailsView';
import { DutyPointModal } from './components/DutyPointModal';
import { DutyPointsList } from './components/DutyPointsList';
import { GuardsDirectoryView } from './components/GuardsDirectoryView';
import { HomeView } from './components/HomeView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { WaveBorder } from './components/WaveBorder';
import { useAuth } from './context/AuthContext';
import { useLanguage } from './context/LanguageContext';
import {
  type DutyPointMutationResult,
  type DutyPointsBatchResult,
  useDutyPoints,
} from './hooks/useDutyPoints';
import { useGuards } from './hooks/useGuards';
import { supabase } from './lib/supabase';
import {
  formatSupabaseWriteError,
  serializeDutyPointsForRpc,
  serializeGuardsForRpc,
} from './lib/supabaseMappers';
import { type DutyPoint, type DutyPointInput, hasValidGps } from './types/duty';
import type { Guard } from './types/guard';

type PrimaryTab = 'home' | 'map' | 'list' | 'guards';
type ActiveTab = PrimaryTab | 'details';

export default function App() {
  const { language, t } = useLanguage();
  const { isSupabaseEnabled, isAdmin } = useAuth();
  const canEdit = !isSupabaseEnabled || isAdmin;

  const {
    dutyPoints,
    totalCount,
    maxCapacity,
    canAddMore,
    nextAvailableNumber,
    suggestedColor,
    isCloudEmpty: isDutyPointsCloudEmpty,
    cloudSyncError: dutyPointsCloudError,
    refreshFromCloud: refreshDutyPointsFromCloud,
    addDutyPoint,
    updateDutyPoint,
    deleteDutyPoint,
    resetToSampleData,
    restoreDutyPoints,
  } = useDutyPoints(language);

  const {
    guards,
    totalCount: totalGuardsCount,
    categoryCounts,
    isCloudEmpty: isGuardsCloudEmpty,
    cloudSyncError: guardsCloudError,
    refreshFromCloud: refreshGuardsFromCloud,
    addGuard,
    bulkAddGuards,
    updateGuard,
    deleteGuard,
    restoreGuards,
  } = useGuards(language);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const navigationHistory = useRef<ActiveTab[]>([]);
  const [detailsPointId, setDetailsPointId] = useState<string | null>(null);
  const [detailsReturnTab, setDetailsReturnTab] = useState<PrimaryTab>('list');
  const [selectedPointId, setSelectedPointId] = useState<string | null>(null);
  const [focusRequest, setFocusRequest] = useState<{
    pointId: string;
    timestamp: number;
  } | null>(null);
  const [listSearchQuery, setListSearchQuery] = useState('');

  // Modal & Map-Pick state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPoint, setEditingPoint] = useState<DutyPoint | null>(null);
  const [isPickingLocation, setIsPickingLocation] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<DutyPointInput | null>(null);
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    if (!canEdit) {
      setModalOpen(false);
      setIsPickingLocation(false);
      setPendingDraft(null);
      setEditingPoint(null);
    }
  }, [canEdit]);

  useEffect(() => {
    if (!isNavigating) return;

    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;

    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';

    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isNavigating]);

  const handleOpenMap = (focusPointId?: string) => {
    handleNavigateToTab('map');
    if (focusPointId) {
      setSelectedPointId(focusPointId);
      setFocusRequest({ pointId: focusPointId, timestamp: Date.now() });
    }
  };

  const handleOpenList = (initialSearch?: string) => {
    if (typeof initialSearch === 'string') {
      setListSearchQuery(initialSearch);
    }
    handleNavigateToTab('list');
  };

  const handleOpenDetails = (pointId: string, fromTab?: PrimaryTab) => {
    const returnTab: PrimaryTab =
      fromTab ?? (activeTab === 'details' ? detailsReturnTab : activeTab);
    setDetailsReturnTab(returnTab);
    setDetailsPointId(pointId);
    setActiveTab('details');
  };

  const handleBackFromDetails = () => {
    setActiveTab(detailsReturnTab);
  };

  const handleShowInMap = (pointId: string) => {
    handleOpenMap(pointId);
  };

  const handleStartAdd = () => {
    if (!canEdit || !canAddMore) return;
    setEditingPoint(null);
    setPendingDraft(null);
    setModalOpen(true);
  };

  const handleStartEdit = (point: DutyPoint) => {
    if (!canEdit) return;
    setEditingPoint(point);
    setPendingDraft(null);
    setModalOpen(true);
  };

  const handleSavePoint = async (
    data: DutyPointInput,
    editingId?: string
  ): Promise<DutyPointMutationResult> => {
    if (!canEdit) {
      return { ok: false, error: t.supabaseAdminRequiredError };
    }

    if (editingId) {
      const result = await updateDutyPoint(editingId, data);
      if (result.ok) {
        setSelectedPointId(result.point.id);
        if (hasValidGps(result.point.gps)) {
          setFocusRequest({ pointId: result.point.id, timestamp: Date.now() });
        }
        setPendingDraft(null);
      }
      return result;
    }

    const result = await addDutyPoint(data);
    if (result.ok) {
      setSelectedPointId(result.point.id);
      if (hasValidGps(result.point.gps)) {
        setFocusRequest({ pointId: result.point.id, timestamp: Date.now() });
      }
      setActiveTab('map');
      setPendingDraft(null);
    }
    return result;
  };

  const handleRequestMapPick = (currentDraft: DutyPointInput) => {
    if (!canEdit) return;
    setPendingDraft(currentDraft);
    setModalOpen(false);
    setIsPickingLocation(true);
    setActiveTab('map');
  };

  const handleQuickPickGps = (point: DutyPoint) => {
    if (!canEdit) return;
    setEditingPoint(point);
    setPendingDraft({
      number: point.number,
      name: point.name,
      category: point.category,
      status: point.status,
      color: point.color,
      x: point.x,
      y: point.y,
      gps: point.gps ? { ...point.gps } : { lat: null, lng: null },
      shift: point.shift,
      notes: point.notes,
      dayInstructions: point.dayInstructions ?? '',
      nightInstructions: point.nightInstructions ?? '',
    });
    setModalOpen(false);
    setIsPickingLocation(true);
    setActiveTab('map');
  };

  const handlePickLocation = (coords: PickedMapCoords) => {
    if (!canEdit) return;
    setPendingDraft((prev) =>
      prev
        ? { ...prev, gps: { lat: coords.lat, lng: coords.lng } }
        : {
            number: nextAvailableNumber ?? 1,
            name: '',
            category: 'Gate',
            status: 'Active',
            color: suggestedColor,
            x: 50,
            y: 50,
            gps: { lat: coords.lat, lng: coords.lng },
            shift: '24/7 Post',
            notes: '',
            dayInstructions: '',
            nightInstructions: '',
          }
    );
    setIsPickingLocation(false);
    setModalOpen(true);
  };

  const handleCancelPicking = () => {
    setIsPickingLocation(false);
    if (canEdit) {
      setModalOpen(true);
    }
  };

  const handleNavigateToTab = (tab: PrimaryTab) => {
    if (activeTab !== tab) {
      navigationHistory.current = [...navigationHistory.current, activeTab].slice(-20);
    }
    setActiveTab(tab);
  };

  const handleBack = () => {
    if (isNavigating) return;

    if (isPickingLocation) {
      handleCancelPicking();
      return;
    }

    if (modalOpen) {
      setModalOpen(false);
      setPendingDraft(null);
      return;
    }

    if (activeTab === "details") {
      handleBackFromDetails();
      return;
    }

    const previousTab = navigationHistory.current.pop();
    if (previousTab) {
      setActiveTab(previousTab);
    } else if (activeTab !== "home") {
      setActiveTab("home");
    }
  };

  const backHandlerRef = useRef(handleBack);
  backHandlerRef.current = handleBack;

  useEffect(() => {
    const handlePopState = () => {
      backHandlerRef.current();
      window.history.pushState({ acgBackGuard: true }, "");
    };

    window.history.pushState({ acgBackGuard: true }, "");
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  const handleDeletePoint = async (id: string): Promise<DutyPointsBatchResult> => {
    if (!canEdit) {
      return { ok: false, error: t.supabaseAdminRequiredError };
    }
    const result = await deleteDutyPoint(id);
    if (result.ok) {
      if (selectedPointId === id) {
        setSelectedPointId(null);
      }
      if (detailsPointId === id) {
        setDetailsPointId(null);
        setActiveTab(detailsReturnTab);
      }
    }
    return result;
  };

  const handleResetSamples = async (): Promise<DutyPointsBatchResult> => {
    if (!canEdit) {
      return { ok: false, error: t.supabaseAdminRequiredError };
    }
    const result = await resetToSampleData();
    if (result.ok) {
      setSelectedPointId(null);
      setDetailsPointId(null);
      if (activeTab === 'details') {
        setActiveTab(detailsReturnTab);
      }
    }
    return result;
  };

  const handleRestoreBackup = async (
    points: DutyPoint[],
    importedGuards?: Guard[]
  ): Promise<DutyPointsBatchResult> => {
    if (!canEdit) {
      return { ok: false, error: t.supabaseAdminRequiredError };
    }

    if (isSupabaseEnabled && supabase) {
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return { ok: false, error: t.supabaseOfflineWriteError };
      }

      if (importedGuards !== undefined) {
        try {
          const { error } = await supabase.rpc('admin_restore_full_backup', {
            p_points: serializeDutyPointsForRpc(points),
            p_guards: serializeGuardsForRpc(importedGuards),
            p_allow_empty_guards: importedGuards.length === 0,
          });
          if (error) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'restore'),
            };
          }

          await Promise.all([refreshDutyPointsFromCloud(), refreshGuardsFromCloud()]);
          setSelectedPointId(null);
          setDetailsPointId(null);
          if (activeTab === 'details') {
            setActiveTab(detailsReturnTab);
          }
          return { ok: true };
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'restore'),
          };
        }
      }

      const res = await restoreDutyPoints(points);
      if (res.ok) {
        setSelectedPointId(null);
        setDetailsPointId(null);
        if (activeTab === 'details') {
          setActiveTab(detailsReturnTab);
        }
      }
      return res;
    }

    const res = await restoreDutyPoints(points);
    if (res.ok && importedGuards && importedGuards.length > 0) {
      restoreGuards(importedGuards);
    }
    if (res.ok) {
      setSelectedPointId(null);
      setDetailsPointId(null);
      if (activeTab === 'details') {
        setActiveTab(detailsReturnTab);
      }
    }
    return res;
  };

  const handleSyncLocalToCloud = async (): Promise<DutyPointsBatchResult> => {
    return handleRestoreBackup(dutyPoints, guards);
  };

  const detailsPoint = detailsPointId
    ? dutyPoints.find((p) => p.id === detailsPointId) ?? null
    : null;

  return (
    <div
      className={`h-[100dvh] w-full flex flex-col bg-[#E8F0E9] text-[#1B3124] overflow-hidden ${
        isNavigating ? 'fixed inset-0 overscroll-none' : ''
      }`}
    >
      {/* Compact Top App Bar (hidden during Full-Screen Navigation Mode) */}
      {!isNavigating && (
        <>
          <header className="h-12 lg:h-14 shrink-0 px-3 sm:px-6 bg-[#FAF8F1] text-[#1B3124] flex items-center justify-between gap-4 z-30">
            {activeTab !== "home" && (
              <button
                type="button"
                onClick={handleBack}
                aria-label="Back"
                title="Back"
                className="h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-lg text-[#2D523E] hover:bg-[#E8F0E9] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2D523E]"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}

            {/* Zone 1: Brand Logo & Wordmark */}
            <button
              type="button"
              onClick={() => handleNavigateToTab('home')}
              className="flex items-center gap-2 sm:gap-2.5 min-w-0 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2D523E] rounded-lg"
            >
              <CampusGuardLogo size="sm" />
              <span className="font-display font-bold text-[13.5px] sm:text-base lg:text-lg tracking-tight text-[#1B3124] truncate">
                {t.appName}{' '}
                <span className="font-semibold text-[#2D523E]">(ACG)</span>
              </span>
            </button>

            {/* Zone 2: Desktop Navigation Tabs */}
            <nav
              aria-label={t.primaryNavAria}
              className="hidden lg:flex items-center gap-6 text-sm font-medium"
            >
              <button
                type="button"
                onClick={() => handleNavigateToTab('home')}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'home'
                    ? 'border-[#2D523E] text-[#1B3124] font-semibold'
                    : 'border-transparent text-[#4A6655] hover:text-[#1B3124]'
                }`}
              >
                {t.navHome}
              </button>
              <button
                type="button"
                onClick={() => handleNavigateToTab('map')}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'map'
                    ? 'border-[#2D523E] text-[#1B3124] font-semibold'
                    : 'border-transparent text-[#4A6655] hover:text-[#1B3124]'
                }`}
              >
                {t.navCampusMap}
              </button>
              <button
                type="button"
                onClick={() => handleNavigateToTab('list')}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'list'
                    ? 'border-[#2D523E] text-[#1B3124] font-semibold'
                    : 'border-transparent text-[#4A6655] hover:text-[#1B3124]'
                }`}
              >
                {t.navDutyPoints(totalCount)}
              </button>
              <button
                type="button"
                onClick={() => handleNavigateToTab('guards')}
                className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'guards'
                    ? 'border-[#2D523E] text-[#1B3124] font-semibold'
                    : 'border-transparent text-[#4A6655] hover:text-[#1B3124]'
                }`}
              >
                {t.navGuardsCount(totalGuardsCount)}
              </button>
            </nav>

            {/* Zone 3: Single Primary Action (Admin-only when Supabase enabled) */}
            <div className="flex items-center shrink-0">
              {canEdit && (
                <button
                  type="button"
                  onClick={handleStartAdd}
                  disabled={!canAddMore}
                  className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 rounded-xl bg-[#2D523E] hover:bg-[#234131] disabled:opacity-40 text-[#FAF8F1] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors shadow-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addPoint}</span>
                </button>
              )}
            </div>
          </header>
          <WaveBorder position="top" className="z-20" />
        </>
      )}

      {/* Main Content Stage */}
      <main className="flex-1 min-h-0 relative overflow-hidden">
        {activeTab === 'home' && (
          <HomeView
            dutyPoints={dutyPoints}
            guards={guards}
            maxCapacity={maxCapacity}
            canAddMore={canAddMore}
            canEdit={canEdit}
            isCloudEmpty={isDutyPointsCloudEmpty || isGuardsCloudEmpty}
            cloudSyncError={dutyPointsCloudError || guardsCloudError}
            onOpenMap={handleOpenMap}
            onOpenList={handleOpenList}
            onOpenDetails={(id) => handleOpenDetails(id, 'home')}
            onAddPoint={handleStartAdd}
            onResetSampleData={handleResetSamples}
            onRestoreBackup={handleRestoreBackup}
            onSyncLocalToCloud={handleSyncLocalToCloud}
          />
        )}

        {activeTab === 'map' && (
          <div className="w-full h-full flex">
            {/* Desktop Split-View Sidebar for Immediate Duty List Access (hidden during navigation) */}
            {!isNavigating && (
              <aside className="hidden lg:block w-[360px] xl:w-[400px] h-full shrink-0 border-r border-[#C8D8CB] bg-[#E8F0E9]">
                <DutyPointsList
                  compact
                  canEdit={canEdit}
                  dutyPoints={dutyPoints}
                  maxCapacity={maxCapacity}
                  canAddMore={canAddMore}
                  searchQuery={listSearchQuery}
                  onSearchChange={setListSearchQuery}
                  onSelectPoint={(id) => handleOpenDetails(id, 'map')}
                  onEditPoint={handleStartEdit}
                  onAddPoint={handleStartAdd}
                />
              </aside>
            )}

            {/* Main Interactive Google Road Map */}
            <div className="flex-1 h-full min-w-0">
              <CampusSatelliteMap
                dutyPoints={dutyPoints}
                canEdit={canEdit}
                selectedPointId={selectedPointId}
                onSelectPoint={setSelectedPointId}
                onEditPoint={handleStartEdit}
                onQuickPickGps={handleQuickPickGps}
                focusRequest={focusRequest}
                isPickingLocation={isPickingLocation}
                pickingLabel={
                  pendingDraft?.name
                    ? `#${pendingDraft.number} ${pendingDraft.name}`
                    : `${t.dutyPointDefaultLabel} #${pendingDraft?.number ?? nextAvailableNumber ?? ''}`
                }
                pickedGps={pendingDraft?.gps ?? null}
                onPickLocation={handlePickLocation}
                onCancelPicking={handleCancelPicking}
                isNavigating={isNavigating}
                onNavigationModeChange={setIsNavigating}
              />
            </div>
          </div>
        )}

        {activeTab === 'list' && (
          <DutyPointsList
            canEdit={canEdit}
            dutyPoints={dutyPoints}
            maxCapacity={maxCapacity}
            canAddMore={canAddMore}
            searchQuery={listSearchQuery}
            onSearchChange={setListSearchQuery}
            onSelectPoint={(id) => handleOpenDetails(id, 'list')}
            onEditPoint={handleStartEdit}
            onAddPoint={handleStartAdd}
          />
        )}

        {activeTab === 'guards' && (
          <GuardsDirectoryView
            guards={guards}
            categoryCounts={categoryCounts}
            canEdit={canEdit}
            onAddGuard={addGuard}
            onBulkAddGuards={bulkAddGuards}
            onUpdateGuard={updateGuard}
            onDeleteGuard={deleteGuard}
          />
        )}

        {activeTab === 'details' && detailsPoint && (
          <DutyPointDetailsView
            point={detailsPoint}
            canEdit={canEdit}
            onBack={handleBackFromDetails}
            onShowInMap={handleShowInMap}
            onEditPoint={handleStartEdit}
          />
        )}
      </main>

      {/* Bottom Decorative Wave + Mobile Tab Bar (hidden during Full-Screen Navigation Mode) */}
      {!isNavigating && (
        <>
          <WaveBorder position="bottom" className="z-20" />
          <div aria-hidden="true" className="hidden lg:block h-1.5 shrink-0 bg-[#FAF8F1]" />
          <nav
            aria-label={t.mobileNavAria}
            className="lg:hidden h-14 pb-safe shrink-0 bg-[#FAF8F1] grid grid-cols-4 items-center z-30"
          >
            <button
              type="button"
              onClick={() => {
                setIsPickingLocation(false);
                handleNavigateToTab('home');
              }}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'home'
                  ? 'text-[#2D523E] font-semibold'
                  : 'text-[#5A7564] hover:text-[#1B3124]'
              }`}
            >
              <Home className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight">{t.navHome}</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigateToTab('map')}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'map'
                  ? 'text-[#2D523E] font-semibold'
                  : 'text-[#5A7564] hover:text-[#1B3124]'
              }`}
            >
              <MapIcon className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight">{t.navCampusMap}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPickingLocation(false);
                handleNavigateToTab('list');
              }}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'list'
                  ? 'text-[#2D523E] font-semibold'
                  : 'text-[#5A7564] hover:text-[#1B3124]'
              }`}
            >
              <List className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight">
                {t.navPointsShort(totalCount)}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPickingLocation(false);
                handleNavigateToTab('guards');
              }}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                activeTab === 'guards'
                  ? 'text-[#2D523E] font-semibold'
                  : 'text-[#5A7564] hover:text-[#1B3124]'
              }`}
            >
              <Users className="w-5 h-5" />
              <span className="text-[11px] font-medium tracking-tight">
                {t.navGuardsShort(totalGuardsCount)}
              </span>
            </button>
          </nav>
        </>
      )}

      {/* Add / Edit Duty Point Modal */}
      <DutyPointModal
        isOpen={modalOpen}
        editingPoint={editingPoint}
        draftFromPicker={pendingDraft}
        defaultNumber={nextAvailableNumber ?? maxCapacity}
        defaultColor={suggestedColor}
        onSave={handleSavePoint}
        onDelete={handleDeletePoint}
        onRequestMapPick={handleRequestMapPick}
        onClose={() => {
          setModalOpen(false);
          setPendingDraft(null);
        }}
      />

      {!isNavigating && <OfflineIndicator />}
    </div>
  );
}
