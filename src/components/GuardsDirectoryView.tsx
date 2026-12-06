import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  FileText,
  Loader2,
  Pencil,
  Phone,
  PhoneCall,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import type {
  GuardBulkMutationResult,
  GuardDeleteResult,
  GuardMutationResult,
} from '../hooks/useGuards';
import { GUARD_TYPES, type Guard, type GuardInput, type GuardType } from '../types/guard';

interface GuardsDirectoryViewProps {
  guards: Guard[];
  categoryCounts: { hr: number; dw: number; agency: number; total: number };
  canEdit?: boolean;
  onAddGuard: (input: GuardInput) => Promise<GuardMutationResult> | GuardMutationResult;
  onBulkAddGuards: (
    rawText: string,
    defaultType?: GuardType
  ) => Promise<GuardBulkMutationResult> | GuardBulkMutationResult;
  onUpdateGuard: (
    id: string,
    input: Partial<GuardInput>
  ) => Promise<GuardMutationResult> | GuardMutationResult;
  onDeleteGuard: (id: string) => Promise<GuardDeleteResult> | GuardDeleteResult;
}

export function GuardsDirectoryView({
  guards,
  categoryCounts,
  canEdit = true,
  onAddGuard,
  onBulkAddGuards,
  onUpdateGuard,
  onDeleteGuard,
}: GuardsDirectoryViewProps) {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | GuardType>('ALL');

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingGuard, setEditingGuard] = useState<Guard | null>(null);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [deletingGuard, setDeletingGuard] = useState<Guard | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Form states for Add / Edit
  const [formName, setFormName] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formBadge, setFormBadge] = useState('');
  const [formType, setFormType] = useState<GuardType>('HR');
  const [formError, setFormError] = useState('');

  // Form state for Bulk Add
  const [bulkText, setBulkText] = useState('');
  const [bulkDefaultType, setBulkDefaultType] = useState<GuardType>('AGENCY');
  const [bulkNotice, setBulkNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!canEdit) {
      setIsAddModalOpen(false);
      setEditingGuard(null);
      setIsBulkModalOpen(false);
      setDeletingGuard(null);
      setDeleteError(null);
      setFormError('');
      setBulkNotice(null);
    }
  }, [canEdit]);

  // Filter guards by category and search query
  const filteredGuards = useMemo(() => {
    let result = guards;

    if (selectedCategory !== 'ALL') {
      result = result.filter((g) => g.type === selectedCategory);
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (g) =>
          g.name.toLowerCase().includes(q) ||
          (g.phone && g.phone.toLowerCase().includes(q)) ||
          (g.badgeNumber && g.badgeNumber.toLowerCase().includes(q)) ||
          g.type.toLowerCase().includes(q)
      );
    }

    return result;
  }, [guards, selectedCategory, searchQuery]);

  const guardsWithPhoneCount = useMemo(() => {
    return guards.filter((g) => Boolean(g.phone && g.phone.trim())).length;
  }, [guards]);

  // Detected lines in bulk text
  const detectedBulkCount = useMemo(() => {
    return bulkText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length > 0).length;
  }, [bulkText]);

  // Open Add modal
  const handleOpenAdd = () => {
    if (!canEdit) return;
    setFormName('');
    setFormPhone('');
    setFormBadge('');
    setFormType('HR');
    setFormError('');
    setIsAddModalOpen(true);
  };

  // Open Edit modal
  const handleOpenEdit = (guard: Guard) => {
    if (!canEdit) return;
    setEditingGuard(guard);
    setFormName(guard.name);
    setFormPhone(guard.phone ?? '');
    setFormBadge(guard.badgeNumber ?? '');
    setFormType(guard.type);
    setFormError('');
  };

  // Submit Add or Edit
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || isSubmitting) return;

    const trimmedName = formName.trim();
    if (!trimmedName) {
      setFormError(t.guardNameRequiredError);
      return;
    }

    setIsSubmitting(true);
    setFormError('');
    try {
      if (editingGuard) {
        const res = await onUpdateGuard(editingGuard.id, {
          name: trimmedName,
          phone: formPhone.trim() || undefined,
          badgeNumber: formBadge.trim() || undefined,
          type: formType,
        });
        if (res.ok === false) {
          setFormError(res.error);
          return;
        }
        setEditingGuard(null);
      } else {
        const res = await onAddGuard({
          name: trimmedName,
          phone: formPhone.trim() || undefined,
          badgeNumber: formBadge.trim() || undefined,
          type: formType,
        });
        if (res.ok === false) {
          setFormError(res.error);
          return;
        }
        setIsAddModalOpen(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Submit Bulk Add
  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || isSubmitting) return;

    if (detectedBulkCount === 0) {
      setBulkNotice(t.bulkAddEmptyError);
      return;
    }

    setIsSubmitting(true);
    setBulkNotice(null);
    try {
      const res = await onBulkAddGuards(bulkText, bulkDefaultType);
      if (res.ok === false) {
        setBulkNotice(res.error);
        return;
      }
      setBulkText('');
      setBulkNotice(null);
      setIsBulkModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Confirm delete
  const handleConfirmDelete = async () => {
    if (!deletingGuard || !canEdit || isSubmitting) return;
    setIsSubmitting(true);
    setDeleteError(null);
    try {
      const res = await onDeleteGuard(deletingGuard.id);
      if (res.ok === false) {
        setDeleteError(res.error);
        return;
      }
      setDeletingGuard(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getInitials = (name: string): string => {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const getTypeBadgeStyle = (type: GuardType) => {
    switch (type) {
      case 'HR':
        return 'bg-[#F7E8E5] border-[#E8C9C7] text-[#8A555B]';
      case 'DW':
        return 'bg-amber-500/15 border-amber-500/35 text-amber-300';
      case 'AGENCY':
        return 'bg-purple-500/15 border-purple-500/35 text-purple-300';
      default:
        return 'bg-[#E8F0E9] border-[#D7E3D8] text-[#496453]';
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[#FAF8F1] text-[#1B3124] flex flex-col pb-20 lg:pb-8">
      {/* Container */}
      <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Header Banner */}
        <section className="rounded-2xl bg-[#E8F0E9] border border-[#D7E3D8] p-5 sm:p-6 shadow-md shadow-black/20 space-y-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-[#F7E8E5] border border-[#E8C9C7] flex items-center justify-center shrink-0 text-[#8A555B]">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1B3124] uppercase">
                  {t.guardsTitle}
                </h1>
                <p className="text-xs sm:text-sm text-[#617767] mt-0.5">
                  {t.guardsSubtitle}
                </p>
              </div>
            </div>

            {/* Quick Actions: Add & Bulk Add (Admin-only when Supabase enabled) */}
            {canEdit && (
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="min-h-[42px] px-4 rounded-xl bg-[#F0DCD9] hover:bg-[#E8C9C7] active:scale-[0.98] text-[#1B3124] text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all shadow-md shadow-sky-950/30"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.addGuardButton}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setBulkText('');
                    setBulkNotice(null);
                    setBulkDefaultType('AGENCY');
                    setIsBulkModalOpen(true);
                  }}
                  className="min-h-[42px] px-4 rounded-xl bg-[#E8F0E9] hover:bg-[#DCE8DE] active:scale-[0.98] border border-[#D7E3D8] text-[#1B3124] text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all"
                >
                  <FileText className="w-4 h-4 text-[#8A555B]" />
                  <span>{t.bulkAddButton}</span>
                </button>
              </div>
            )}
          </div>

          {/* Live Staff Category Distribution Cards (HR, DW, AGENCY, Total) */}
          <div className="pt-3 border-t border-[#D7E3D8]">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#617767]">
                {t.categoryBreakdownTitle}
              </span>
              <div className="inline-flex items-center gap-1.5 text-xs text-[#617767] font-medium">
                <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{t.guardsWithPhoneBadge(guardsWithPhoneCount)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {/* HR Count */}
              <button
                type="button"
                onClick={() =>
                  setSelectedCategory(selectedCategory === 'HR' ? 'ALL' : 'HR')
                }
                className={`p-3 rounded-xl border text-left transition-all ${
                  selectedCategory === 'HR'
                    ? 'bg-[#F7E8E5] border-[#D9B5B5] ring-2 ring-[#E8C9C7] shadow-md'
                    : 'bg-[#FAF8F1] border-[#D7E3D8] hover:border-[#D7E3D8]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-[#8A555B]">
                    HR
                  </span>
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                </div>
                <div className="text-xl sm:text-2xl font-bold font-mono text-[#1B3124] mt-1 tabular-nums">
                  {categoryCounts.hr}
                </div>
                <div className="text-[11px] text-[#617767] truncate mt-0.5">
                  {t.typeHRDescription}
                </div>
              </button>

              {/* DW Count */}
              <button
                type="button"
                onClick={() =>
                  setSelectedCategory(selectedCategory === 'DW' ? 'ALL' : 'DW')
                }
                className={`p-3 rounded-xl border text-left transition-all ${
                  selectedCategory === 'DW'
                    ? 'bg-amber-500/20 border-amber-400 ring-2 ring-amber-500/30 shadow-md'
                    : 'bg-[#FAF8F1] border-[#D7E3D8] hover:border-[#D7E3D8]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-amber-400">
                    DW
                  </span>
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                </div>
                <div className="text-xl sm:text-2xl font-bold font-mono text-[#1B3124] mt-1 tabular-nums">
                  {categoryCounts.dw}
                </div>
                <div className="text-[11px] text-[#617767] truncate mt-0.5">
                  {t.typeDWDescription}
                </div>
              </button>

              {/* AGENCY Count */}
              <button
                type="button"
                onClick={() =>
                  setSelectedCategory(
                    selectedCategory === 'AGENCY' ? 'ALL' : 'AGENCY'
                  )
                }
                className={`p-3 rounded-xl border text-left transition-all ${
                  selectedCategory === 'AGENCY'
                    ? 'bg-purple-500/20 border-purple-400 ring-2 ring-purple-500/30 shadow-md'
                    : 'bg-[#FAF8F1] border-[#D7E3D8] hover:border-[#D7E3D8]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-purple-400">
                    AGENCY
                  </span>
                  <span className="w-2 h-2 rounded-full bg-purple-400" />
                </div>
                <div className="text-xl sm:text-2xl font-bold font-mono text-[#1B3124] mt-1 tabular-nums">
                  {categoryCounts.agency}
                </div>
                <div className="text-[11px] text-[#617767] truncate mt-0.5">
                  {t.typeAGENCYDescription}
                </div>
              </button>

              {/* Total Count */}
              <button
                type="button"
                onClick={() => setSelectedCategory('ALL')}
                className={`p-3 rounded-xl border text-left transition-all ${
                  selectedCategory === 'ALL'
                    ? 'bg-[#E8F0E9] border-slate-500 ring-2 ring-slate-500/30 shadow-md'
                    : 'bg-[#FAF8F1] border-[#D7E3D8] hover:border-[#D7E3D8]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider uppercase text-[#496453]">
                    TOTAL
                  </span>
                  <ShieldCheck className="w-3.5 h-3.5 text-[#8A555B]" />
                </div>
                <div className="text-xl sm:text-2xl font-bold font-mono text-[#1B3124] mt-1 tabular-nums">
                  {categoryCounts.total}
                </div>
                <div className="text-[11px] text-[#617767] truncate mt-0.5">
                  {selectedCategory !== 'ALL'
                    ? `Click for All`
                    : `All Registered`}
                </div>
              </button>
            </div>
          </div>
        </section>

        {/* Search Bar & Active Filter Indicator */}
        <section className="space-y-2">
          <div className="relative flex items-center">
            <Search className="w-5 h-5 text-[#617767] absolute left-4 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchGuardsPlaceholder}
              aria-label={t.searchGuardsAria}
              className="w-full min-h-[48px] pl-12 pr-12 rounded-xl bg-[#E8F0E9] border border-[#D7E3D8] text-sm text-[#1B3124] placeholder-slate-400 focus:outline-none focus:border-[#D9B5B5] focus:ring-1 focus:ring-[#D9B5B5] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.clearSearchButton}
                className="absolute right-3 min-w-[36px] min-h-[36px] flex items-center justify-center text-[#617767] hover:text-[#1B3124] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Active Filter or Search Notice */}
          {(selectedCategory !== 'ALL' || searchQuery) && (
            <div className="flex items-center justify-between text-xs px-1 text-[#617767]">
              <div className="flex items-center gap-2">
                <span>Filtering:</span>
                {selectedCategory !== 'ALL' && (
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-bold uppercase border ${getTypeBadgeStyle(
                      selectedCategory
                    )}`}
                  >
                    {selectedCategory}
                  </span>
                )}
                {searchQuery && (
                  <span className="text-[#1B3124] italic">"{searchQuery}"</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setSearchQuery('');
                }}
                className="text-[#8A555B] hover:text-[#8A555B] underline font-medium"
              >
                {t.clearSearchButton}
              </button>
            </div>
          )}
        </section>

        {/* Guards Directory Grid */}
        {filteredGuards.length > 0 ? (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredGuards.map((guard, index) => {
              const hasPhone = Boolean(guard.phone && guard.phone.trim());
              const cleanPhone = guard.phone
                ? guard.phone.replace(/[^0-9+]/g, '')
                : '';

              return (
                <div
                  key={guard.id}
                  className="rounded-2xl bg-[#E8F0E9] border border-[#D7E3D8] p-4 flex flex-col justify-between gap-3 hover:border-[#D7E3D8] transition-colors shadow-sm"
                >
                  {/* Top row: Avatar + Name + Serial + Badge */}
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-500/20 to-sky-600/10 border border-[#E8C9C7] text-[#8A555B] font-bold text-xs flex items-center justify-center shrink-0 uppercase">
                      {getInitials(guard.name)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#E8F0E9] text-[#617767]">
                          #{index + 1}
                        </span>
                        {guard.badgeNumber && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#F7E8E5] border border-[#E8C9C7] text-[#8A555B]">
                            {guard.badgeNumber}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm sm:text-base font-semibold text-[#1B3124] truncate mt-1">
                        {guard.name}
                      </h3>
                      {hasPhone ? (
                        <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-mono mt-0.5">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{guard.phone}</span>
                        </div>
                      ) : (
                        <div className="text-xs text-[#718477] mt-0.5">
                          {t.noPhoneLabel}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom row:
                      1. CALL button: approximately twice previous width (~140px-150px)
                      2. Guard Type box: immediately beside CALL box, approximately current CALL width (~70px-80px)
                      3. Edit & Delete action buttons on right */}
                  <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#D7E3D8]">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      {/* CALL Box - Approx Twice Width */}
                      {hasPhone ? (
                        <a
                          href={`tel:${cleanPhone}`}
                          className="min-h-[38px] flex-1 sm:flex-initial w-36 max-w-[155px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-[#1B3124] text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all shadow-sm shadow-emerald-950/30 shrink-0"
                        >
                          <PhoneCall className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-bold tracking-wide">
                            {t.callButton}
                          </span>
                        </a>
                      ) : canEdit ? (
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(guard)}
                          className="min-h-[38px] flex-1 sm:flex-initial w-36 max-w-[155px] px-3 rounded-xl bg-[#E8F0E9] hover:bg-[#DCE8DE] text-[#496453] text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#8A555B] shrink-0" />
                          <span className="truncate">{t.addPhone}</span>
                        </button>
                      ) : (
                        <span className="min-h-[38px] flex-1 sm:flex-initial w-36 max-w-[155px] px-3 rounded-xl bg-[#E8F0E9] border border-[#D7E3D8] text-[#718477] text-xs font-medium inline-flex items-center justify-center shrink-0">
                          <span className="truncate">{t.noPhoneLabel}</span>
                        </span>
                      )}

                      {/* Guard Type Box - Immediately Beside CALL Box, approximately single width */}
                      <div
                        className={`min-h-[38px] w-20 px-2 rounded-xl border flex items-center justify-center font-bold text-xs tracking-wider uppercase shrink-0 ${getTypeBadgeStyle(
                          guard.type
                        )}`}
                      >
                        <span>{guard.type}</span>
                      </div>
                    </div>

                    {/* Edit & Delete actions (Admin-only when Supabase enabled) */}
                    {canEdit && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(guard)}
                          title={t.editGuardTooltip}
                          aria-label={`${t.editGuardTooltip} ${guard.name}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg text-[#617767] hover:text-[#1B3124] hover:bg-[#E8F0E9] flex items-center justify-center transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeletingGuard(guard);
                          }}
                          title={t.deleteGuardTooltip}
                          aria-label={`${t.deleteGuardTooltip} ${guard.name}`}
                          className="min-w-[36px] min-h-[36px] rounded-lg text-[#617767] hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        ) : (
          /* Empty Search / Filter State */
          <section className="rounded-2xl bg-[#E8F0E9] border border-[#D7E3D8] p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[#E8F0E9] border border-[#D7E3D8] text-[#617767] mx-auto flex items-center justify-center">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-[#1B3124]">
              {t.noGuardsFoundTitle}
            </h3>
            <p className="text-xs text-[#617767] max-w-sm mx-auto">
              {t.noGuardsFoundDesc}
            </p>
            {(selectedCategory !== 'ALL' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('ALL');
                  setSearchQuery('');
                }}
                className="mt-2 min-h-[38px] px-4 rounded-xl bg-[#E8F0E9] hover:bg-[#DCE8DE] text-xs font-medium text-[#1B3124] transition-colors"
              >
                {t.clearSearchButton}
              </button>
            )}
          </section>
        )}
      </div>

      {/* Individual Add / Edit Guard Modal */}
      {canEdit && (isAddModalOpen || editingGuard) && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#E8F0E9] border border-[#D7E3D8] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-[#DCE8DE]" />
            </div>

            <div className="flex items-center justify-between border-b border-[#D7E3D8] pb-3">
              <h2 className="text-base sm:text-lg font-bold text-[#1B3124] flex items-center gap-2">
                <Users className="w-5 h-5 text-[#8A555B]" />
                <span>
                  {editingGuard
                    ? t.editGuardModalTitle
                    : t.addGuardModalTitle}
                </span>
              </h2>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingGuard(null);
                }}
                className="min-w-[36px] min-h-[36px] rounded-lg text-[#617767] hover:text-[#1B3124] disabled:opacity-50 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4">
              {formError && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Full Name */}
              <div>
                <label className="block text-xs font-semibold text-[#496453] uppercase tracking-wider mb-1.5">
                  {t.guardFullNameLabel}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={formName}
                  onChange={(e) => {
                    setFormName(e.target.value);
                    if (formError) setFormError('');
                  }}
                  placeholder={t.guardFullNamePlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF8F1] border border-[#D7E3D8] text-sm text-[#1B3124] placeholder-slate-500 focus:outline-none focus:border-[#D9B5B5] focus:ring-1 focus:ring-[#D9B5B5] transition-colors"
                />
              </div>

              {/* Guard Type - Mandatory Segmented Selection (HR, DW, AGENCY) */}
              <div>
                <label className="block text-xs font-semibold text-[#496453] uppercase tracking-wider mb-1.5">
                  {t.guardTypeLabel}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {GUARD_TYPES.map((typeOption) => {
                    const isSelected = formType === typeOption;
                    return (
                      <button
                        key={typeOption}
                        type="button"
                        onClick={() => setFormType(typeOption)}
                        className={`min-h-[48px] p-2.5 rounded-xl border text-center transition-all flex flex-col items-center justify-center gap-0.5 ${
                          isSelected
                            ? typeOption === 'HR'
                              ? 'bg-[#F0DCD9]/25 border-[#D9B5B5] text-[#8A555B] ring-2 ring-[#E8C9C7] shadow-sm'
                              : typeOption === 'DW'
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200 ring-2 ring-amber-500/40 shadow-sm'
                              : 'bg-purple-500/25 border-purple-400 text-purple-200 ring-2 ring-purple-500/40 shadow-sm'
                            : 'bg-[#FAF8F1] border-[#D7E3D8] text-[#617767] hover:text-[#1B3124] hover:border-[#D7E3D8]'
                        }`}
                      >
                        <div className="flex items-center gap-1 font-bold text-xs tracking-wider">
                          {isSelected && <Check className="w-3.5 h-3.5" />}
                          <span>{typeOption}</span>
                        </div>
                        <span className="text-[10px] opacity-80">
                          {typeOption === 'HR'
                            ? t.typeHRDescription
                            : typeOption === 'DW'
                            ? t.typeDWDescription
                            : t.typeAGENCYDescription}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile Number */}
              <div>
                <label className="block text-xs font-semibold text-[#496453] uppercase tracking-wider mb-1.5">
                  {t.guardPhoneLabel}
                </label>
                <input
                  type="tel"
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder={t.guardPhonePlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF8F1] border border-[#D7E3D8] text-sm text-[#1B3124] placeholder-slate-500 focus:outline-none focus:border-[#D9B5B5] focus:ring-1 focus:ring-[#D9B5B5] transition-colors font-mono"
                />
              </div>

              {/* Badge / ID */}
              <div>
                <label className="block text-xs font-semibold text-[#496453] uppercase tracking-wider mb-1.5">
                  {t.guardBadgeLabel}
                </label>
                <input
                  type="text"
                  value={formBadge}
                  onChange={(e) => setFormBadge(e.target.value)}
                  placeholder={t.guardBadgePlaceholder}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF8F1] border border-[#D7E3D8] text-sm text-[#1B3124] placeholder-slate-500 focus:outline-none focus:border-[#D9B5B5] focus:ring-1 focus:ring-[#D9B5B5] transition-colors font-mono"
                />
              </div>

              {/* Modal Buttons */}
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setEditingGuard(null);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#E8F0E9] hover:bg-[#DCE8DE] disabled:opacity-50 text-[#496453] text-sm font-medium transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="min-h-[44px] px-5 rounded-xl bg-[#F0DCD9] hover:bg-[#E8C9C7] disabled:opacity-50 text-[#1B3124] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{editingGuard ? t.saveChangesButton : t.saveGuardButton}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Add Guards Modal */}
      {canEdit && isBulkModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#E8F0E9] border border-[#D7E3D8] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-[#DCE8DE]" />
            </div>

            <div className="flex items-center justify-between border-b border-[#D7E3D8] pb-3">
              <h2 className="text-base sm:text-lg font-bold text-[#1B3124] flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#8A555B]" />
                <span>{t.bulkAddModalTitle}</span>
              </h2>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsBulkModalOpen(false)}
                className="min-w-[36px] min-h-[36px] rounded-lg text-[#617767] hover:text-[#1B3124] disabled:opacity-50 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBulkSubmit} className="space-y-4">
              <p className="text-xs text-[#617767] leading-relaxed">
                {t.bulkAddInstructions}
              </p>

              {/* Default Guard Type for this Batch */}
              <div>
                <label className="block text-xs font-semibold text-[#496453] uppercase tracking-wider mb-1.5">
                  {t.bulkDefaultTypeLabel}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {GUARD_TYPES.map((typeOption) => {
                    const isSelected = bulkDefaultType === typeOption;
                    return (
                      <button
                        key={typeOption}
                        type="button"
                        onClick={() => setBulkDefaultType(typeOption)}
                        className={`min-h-[40px] px-3 rounded-xl border text-center transition-all flex items-center justify-center gap-1.5 font-bold text-xs tracking-wider ${
                          isSelected
                            ? typeOption === 'HR'
                              ? 'bg-[#F0DCD9]/25 border-[#D9B5B5] text-[#8A555B] ring-2 ring-[#E8C9C7] shadow-sm'
                              : typeOption === 'DW'
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200 ring-2 ring-amber-500/40 shadow-sm'
                              : 'bg-purple-500/25 border-purple-400 text-purple-200 ring-2 ring-purple-500/40 shadow-sm'
                            : 'bg-[#FAF8F1] border-[#D7E3D8] text-[#617767] hover:text-[#1B3124] hover:border-[#D7E3D8]'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5" />}
                        <span>{typeOption}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {bulkNotice && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{bulkNotice}</span>
                </div>
              )}

              <div>
                <textarea
                  rows={8}
                  value={bulkText}
                  onChange={(e) => {
                    setBulkText(e.target.value);
                    if (bulkNotice) setBulkNotice(null);
                  }}
                  placeholder={t.bulkAddTextareaPlaceholder}
                  className="w-full p-3.5 rounded-xl bg-[#FAF8F1] border border-[#D7E3D8] text-sm text-[#1B3124] placeholder-slate-500 focus:outline-none focus:border-[#D9B5B5] focus:ring-1 focus:ring-[#D9B5B5] transition-colors font-mono resize-y"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-[#617767]">
                <span className="font-medium text-[#8A555B]">
                  {t.bulkAddDetectedCount(detectedBulkCount)}
                </span>
                <span className="text-[11px] text-[#617767]">
                  (Format: Name, Phone, Type or Name)
                </span>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsBulkModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#E8F0E9] hover:bg-[#DCE8DE] disabled:opacity-50 text-[#496453] text-sm font-medium transition-colors"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={detectedBulkCount === 0 || isSubmitting}
                  className="min-h-[44px] px-5 rounded-xl bg-[#F0DCD9] hover:bg-[#E8C9C7] disabled:opacity-40 text-[#1B3124] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{t.bulkAddSubmitButton(detectedBulkCount)}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Guard Confirmation Modal */}
      {canEdit && deletingGuard && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#E8F0E9] border border-[#D7E3D8] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="sm:hidden flex justify-center -mt-1">
              <div className="w-10 h-1.5 rounded-full bg-[#DCE8DE]" />
            </div>

            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#1B3124]">
                  {t.deleteGuardConfirmTitle}
                </h3>
                <p className="text-xs text-[#617767] mt-0.5">
                  {deletingGuard.name}
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="rounded-xl bg-[#FAF8F1] border border-[#D7E3D8] p-3.5 text-xs text-[#496453] space-y-1">
              <p>{t.deleteGuardConfirmMessage(deletingGuard.name)}</p>
              <div className="inline-block mt-1">
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getTypeBadgeStyle(
                    deletingGuard.type
                  )}`}
                >
                  {deletingGuard.type}
                </span>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  setDeleteError(null);
                  setDeletingGuard(null);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[#E8F0E9] hover:bg-[#DCE8DE] disabled:opacity-50 text-[#496453] text-sm font-medium transition-colors"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => {
                  void handleConfirmDelete();
                }}
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-[#1B3124] text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-md shadow-rose-950/30"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t.deleteGuardButton}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
