import { useMemo, useState } from 'react';
import { ChevronRight, Pencil, Plus, Search, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { DUTY_CATEGORIES, getMarkerTextColor } from '../data/sampleDutyPoints';
import { translateCategory, translateStatus } from '../i18n/translations';
import { type DutyCategory, type DutyPoint, hasValidGps } from '../types/duty';

interface DutyPointsListProps {
  dutyPoints: DutyPoint[];
  maxCapacity: number;
  canAddMore: boolean;
  canEdit?: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelectPoint: (pointId: string) => void;
  onEditPoint: (point: DutyPoint) => void;
  onAddPoint: () => void;
  compact?: boolean;
}

export function DutyPointsList({
  dutyPoints,
  maxCapacity,
  canAddMore,
  canEdit = true,
  searchQuery,
  onSearchChange,
  onSelectPoint,
  onEditPoint,
  onAddPoint,
  compact = false,
}: DutyPointsListProps) {
  const { language, t } = useLanguage();
  const [selectedCategory, setSelectedCategory] = useState<'All' | DutyCategory>('All');

  const filteredPoints = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dutyPoints.filter((point) => {
      if (selectedCategory !== 'All' && point.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        point.name.toLowerCase().includes(q) ||
        String(point.number) === q ||
        `#${point.number}`.includes(q) ||
        point.category.toLowerCase().includes(q) ||
        translateCategory(point.category, language).toLowerCase().includes(q) ||
        point.shift.toLowerCase().includes(q) ||
        point.notes.toLowerCase().includes(q)
      );
    });
  }, [dutyPoints, searchQuery, selectedCategory, language]);

  return (
    <div className="h-full flex flex-col bg-[#0B0F17]">
      {/* Search & Header Bar */}
      <div className={`${compact ? 'p-4' : 'px-4 pt-5 pb-3 sm:px-6 lg:px-8 max-w-5xl w-full mx-auto'}`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className={`${compact ? 'text-base' : 'text-xl sm:text-2xl'} font-bold text-white`}>
              {t.dutyPointsTitle}
            </h2>
            <p className="text-xs text-slate-400 tabular-nums mt-0.5">
              {t.locationsConfigured(dutyPoints.length, maxCapacity)}
            </p>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={onAddPoint}
              disabled={!canAddMore}
              className="min-h-[44px] px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addPoint}</span>
            </button>
          )}
        </div>

        {/* Search Input */}
        <div className="relative mt-3.5">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.listSearchPlaceholder}
            aria-label={t.listSearchAria}
            className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#131924] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label={t.clearSearchAria}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[38px] min-h-[38px] flex items-center justify-center text-slate-400 hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          <button
            type="button"
            onClick={() => setSelectedCategory('All')}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === 'All'
                ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                : 'bg-[#131924] text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            {t.allCategories(dutyPoints.length)}
          </button>
          {DUTY_CATEGORIES.map((category) => {
            const count = dutyPoints.filter((p) => p.category === category).length;
            if (count === 0 && selectedCategory !== category) return null;
            return (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  selectedCategory === category
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-400/40'
                    : 'bg-[#131924] text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {translateCategory(category, language)} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Duty Rows */}
      <div
        className={`flex-1 overflow-y-auto ${
          compact ? 'px-4 pb-4' : 'px-4 pb-8 sm:px-6 lg:px-8 max-w-5xl w-full mx-auto'
        }`}
      >
        {filteredPoints.length === 0 ? (
          <div className="mt-6 rounded-2xl bg-[#131924] border border-slate-800/90 p-8 text-center">
            <p className="text-sm font-medium text-slate-200">{t.noLocationsFound}</p>
            <p className="text-xs text-slate-400 mt-1">
              {t.noLocationsHint}
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                setSelectedCategory('All');
              }}
              className="mt-4 min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 transition-colors"
            >
              {t.clearSearchAndFilters}
            </button>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#131924] border border-slate-800/90 divide-y divide-slate-800/80 overflow-hidden">
            {filteredPoints.map((point) => (
              <div
                key={point.id}
                className="flex items-center gap-3 px-3.5 py-3 hover:bg-slate-800/40 transition-colors"
              >
                {/* Tappable Main Row Info -> Opens Duty Point Details */}
                <button
                  type="button"
                  onClick={() => onSelectPoint(point.id)}
                  className="flex items-center gap-3.5 flex-1 min-w-0 text-left min-h-[48px] focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-xl group"
                >
                  <span
                    className="w-10 h-10 rounded-xl flex items-center justify-center font-mono font-bold text-sm tabular-nums shrink-0 shadow-sm"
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
                      <span aria-hidden="true" className="mx-1.5">·</span>
                      {translateStatus(point.status, language)}
                      <span aria-hidden="true" className="mx-1.5">·</span>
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

                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 shrink-0 transition-colors" />
                </button>

                {/* Row Actions (Admin-only when Supabase enabled) */}
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditPoint(point)}
                      aria-label={t.editPointAria(point.name)}
                      title={t.editDutyPointTitle}
                      className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
