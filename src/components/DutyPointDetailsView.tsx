import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  MapPin,
  Moon,
  Pencil,
  Sun,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getMarkerTextColor } from '../data/sampleDutyPoints';
import { translateCategory, translateStatus } from '../i18n/translations';
import { type DutyPoint, hasValidGps } from '../types/duty';

interface DutyPointDetailsViewProps {
  point: DutyPoint;
  canEdit?: boolean;
  onBack: () => void;
  onShowInMap: (pointId: string) => void;
  onEditPoint: (point: DutyPoint) => void;
}

type DutyMode = 'day' | 'night';

export function DutyPointDetailsView({
  point,
  canEdit = true,
  onBack,
  onShowInMap,
  onEditPoint,
}: DutyPointDetailsViewProps) {
  const { language, t } = useLanguage();
  const [selectedDuty, setSelectedDuty] = useState<DutyMode | null>(null);

  useEffect(() => {
    setSelectedDuty(null);
  }, [point.id]);

  const gpsAvailable = hasValidGps(point.gps);
  const hasSpecificDay = Boolean(point.dayInstructions?.trim());
  const hasSpecificNight = Boolean(point.nightInstructions?.trim());
  const fallbackNotes = point.notes?.trim() ?? '';

  const activeInstructions = (() => {
    if (selectedDuty === 'day') {
      if (hasSpecificDay) {
        return {
          title: t.dayInstructionsHeading,
          text: point.dayInstructions!.trim(),
          usingFallback: false,
        };
      }
      if (fallbackNotes) {
        return {
          title: t.dayInstructionsHeading,
          text: fallbackNotes,
          usingFallback: true,
        };
      }
      return {
        title: t.dayInstructionsHeading,
        text: '',
        usingFallback: false,
      };
    }

    if (selectedDuty === 'night') {
      if (hasSpecificNight) {
        return {
          title: t.nightInstructionsHeading,
          text: point.nightInstructions!.trim(),
          usingFallback: false,
        };
      }
      if (fallbackNotes) {
        return {
          title: t.nightInstructionsHeading,
          text: fallbackNotes,
          usingFallback: true,
        };
      }
      return {
        title: t.nightInstructionsHeading,
        text: '',
        usingFallback: false,
      };
    }

    return null;
  })();

  return (
    <div className="h-full overflow-y-auto bg-[#0B0F17] px-4 py-5 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-5 pb-8">
        {/* Top Bar with Back & Edit */}
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#131924] hover:bg-slate-800 border border-slate-800 text-slate-100 text-sm font-medium flex items-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-sky-400" />
            <span>{t.back}</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={() => onEditPoint(point)}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#131924] hover:bg-slate-800 border border-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5 text-sky-400" />
              <span>{t.editPoint}</span>
            </button>
          )}
        </div>

        {/* Prominent Duty Point Header Card (saved Duty Point name & instructions preserved untouched) */}
        <section className="rounded-3xl bg-[#131924] border border-slate-800/90 p-5 sm:p-6 shadow-xl">
          <div className="flex items-start gap-4">
            <span
              className="w-14 h-14 rounded-2xl flex items-center justify-center font-mono font-bold text-xl tabular-nums shrink-0 shadow-md"
              style={{
                backgroundColor: point.color,
                color: getMarkerTextColor(point.color),
              }}
            >
              {point.number}
            </span>

            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                {t.dutyPointBadge(point.number)}
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5 break-words">
                {point.name}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-[#0B0F17] border border-slate-800 text-slate-200 font-medium">
                  {translateCategory(point.category, language)}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#0B0F17] border border-slate-800 text-slate-200 font-medium">
                  {translateStatus(point.status, language)}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-[#0B0F17] border border-slate-800 text-slate-300">
                  {point.shift}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg bg-[#0B0F17] border font-medium ${
                    gpsAvailable
                      ? 'border-emerald-500/35 text-emerald-400'
                      : 'border-amber-500/35 text-amber-300'
                  }`}
                >
                  {gpsAvailable ? t.gpsAvailable : t.gpsPending}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Two Large Side-by-Side Cards: DAY DUTY & NIGHT DUTY */}
        <section aria-label={t.dutyShiftSelectionAria} className="grid grid-cols-2 gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => setSelectedDuty('day')}
            aria-pressed={selectedDuty === 'day'}
            className={`min-h-[144px] sm:min-h-[168px] p-4 sm:p-6 rounded-2xl border text-left flex flex-col justify-between transition-all active:scale-[0.98] ${
              selectedDuty === 'day'
                ? 'bg-amber-500/15 border-amber-400 ring-2 ring-amber-400/30 shadow-lg shadow-amber-500/10'
                : 'bg-[#131924] hover:bg-slate-800/75 border-slate-800/90 hover:border-amber-400/50'
            }`}
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
              <Sun className="w-6 h-6" />
            </div>

            <div className="mt-4">
              <div className="text-base sm:text-lg font-bold tracking-tight text-white">
                {t.dayDutyTitle}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {selectedDuty === 'day' ? t.dayDutyShowing : t.dayDutyTapHint}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelectedDuty('night')}
            aria-pressed={selectedDuty === 'night'}
            className={`min-h-[144px] sm:min-h-[168px] p-4 sm:p-6 rounded-2xl border text-left flex flex-col justify-between transition-all active:scale-[0.98] ${
              selectedDuty === 'night'
                ? 'bg-indigo-500/15 border-indigo-400 ring-2 ring-indigo-400/30 shadow-lg shadow-indigo-500/10'
                : 'bg-[#131924] hover:bg-slate-800/75 border-slate-800/90 hover:border-indigo-400/50'
            }`}
          >
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-indigo-500/15 border border-indigo-400/30 text-indigo-300 flex items-center justify-center">
              <Moon className="w-6 h-6" />
            </div>

            <div className="mt-4">
              <div className="text-base sm:text-lg font-bold tracking-tight text-white">
                {t.nightDutyTitle}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {selectedDuty === 'night' ? t.nightDutyShowing : t.nightDutyTapHint}
              </p>
            </div>
          </button>
        </section>

        {/* Exclusive Instruction Panel (only shown when DAY DUTY or NIGHT DUTY is tapped) */}
        {activeInstructions && (
          <section
            role="region"
            aria-live="polite"
            aria-label={activeInstructions.title}
            className={`rounded-2xl bg-[#131924] border p-5 shadow-lg space-y-2.5 ${
              selectedDuty === 'day'
                ? 'border-amber-400/45'
                : 'border-indigo-400/45'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {selectedDuty === 'day' ? (
                  <Sun className="w-4 h-4 text-amber-300 shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 text-indigo-300 shrink-0" />
                )}
                <h2 className="text-sm font-semibold text-white">
                  {activeInstructions.title}
                </h2>
              </div>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => onEditPoint(point)}
                  className="text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  {t.edit}
                </button>
              )}
            </div>

            {activeInstructions.text ? (
              <div className="space-y-2">
                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                  {activeInstructions.text}
                </p>
                {activeInstructions.usingFallback && (
                  <p className="text-[11px] text-slate-400">
                    {t.fallbackInstructionsHint(selectedDuty === 'day')}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[#0B0F17] border border-slate-800 p-3.5 text-xs text-slate-400 space-y-2">
                <p>
                  {t.noInstructionsMessage(
                    selectedDuty === 'day',
                    point.number,
                    point.name
                  )}
                </p>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEditPoint(point)}
                    className="text-xs font-semibold text-sky-400 hover:text-sky-300"
                  >
                    {t.addShiftInstructionsButton(selectedDuty === 'day')}
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {/* Smaller SHOW IN MAP Button Below the Two Duty Cards */}
        <div className="pt-1 flex justify-center">
          <button
            type="button"
            onClick={() => onShowInMap(point.id)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 text-xs font-bold tracking-wide uppercase flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 transition-all"
          >
            <MapPin className="w-4 h-4" />
            <span>{t.showInMap}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
