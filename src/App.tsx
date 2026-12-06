import { useEffect, useState } from 'react';
import { Home, List, Map as MapIcon, Plus, Users } from 'lucide-react';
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
    setActiveTab('map');
    if (focusPointId) {
      setSelectedPointId(focusPointId);
      setFocusRequest({ pointId: focusPointId, timestamp: Date.now() });
    }
  };

  const handleOpenList = (initialSearch?: string) => {
    if (typeof initialSearch === 'string') {
      setListSearchQuery(initialSearch);
    }
    setActiveTab('list');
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
      className={`h-[100dvh] w-full flex flex-col bg-[#0B0F17] text-slate-100 overflow-hidden ${
        isNavigating ? 'fixed inset-0 overscroll-none' : ''
      }`}
    >
      {/* Compact Top App Bar (hidden during Full-Screen Navigation Mode) */}
      {!isNavigating && (
        <header className="h-12 lg:h-14 shrink-0 px-3 sm:px-6 bg-[#131924]/95 backdrop-blur-md border-b border-slate-800/90 flex items-center justify-between gap-4 z-30">
        {/* Zone 1: Brand Logo & Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className="flex items-center gap-2 sm:gap-2.5 min-w-0 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-lg"
        >
          <CampusGuardLogo size="sm" />
          <span className="font-display font-bold text-[15px] sm:text-lg tracking-tight text-white truncate">
            {t.appName}
          </span>
        </button>

        {/* Zone 2: Desktop Navigation Tabs */}
        <nav
          aria-label={t.primaryNavAria}
          className="hidden lg:flex items-center gap-6 text-sm font-medium"
        >
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'home'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.navHome}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'map'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.navCampusMap}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('list')}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'list'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.navDutyPoints(totalCount)}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('guards')}
            className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'guards'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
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
              className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addPoint}</span>
            </button>
          )}
        </div>
      </header>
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
              <aside className="hidden lg:block w-[360px] xl:w-[400px] h-full shrink-0 border-r border-slate-800/90">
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

      {/* Mobile Bottom Tab Bar (hidden during Full-Screen Navigation Mode) */}
      {!isNavigating && (
        <nav
          aria-label={t.mobileNavAria}
          className="lg:hidden h-14 pb-safe shrink-0 bg-[#131924]/95 backdrop-blur-md border-t border-slate-800/90 grid grid-cols-4 items-center z-30"
        >
          <button
            type="button"
            onClick={() => {
              setIsPickingLocation(false);
              setActiveTab('home');
            }}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'home' ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[11px] font-medium tracking-tight">{t.navHome}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'map' ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MapIcon className="w-5 h-5" />
            <span className="text-[11px] font-medium tracking-tight">{t.navCampusMap}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPickingLocation(false);
              setActiveTab('list');
            }}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'list' ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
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
              setActiveTab('guards');
            }}
            className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
              activeTab === 'guards' ? 'text-sky-400' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Users className="w-5 h-5" />
            <span className="text-[11px] font-medium tracking-tight">
              {t.navGuardsShort(totalGuardsCount)}
            </span>
          </button>
        </nav>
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
