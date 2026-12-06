import React, { useEffect, useState } from 'react';
import { Check, Crosshair, Loader2, Navigation, Trash2, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  DUTY_CATEGORIES,
  DUTY_STATUSES,
  MARKER_COLORS,
  getMarkerTextColor,
} from '../data/sampleDutyPoints';
import {
  type DutyPointMutationResult,
  type DutyPointsBatchResult,
} from '../hooks/useDutyPoints';
import { translateCategory, translateStatus } from '../i18n/translations';
import {
  DutyCategory,
  DutyPoint,
  DutyPointInput,
  DutyStatus,
  MAX_DUTY_POINTS,
  hasValidGps,
} from '../types/duty';
import { requestCurrentDeviceGps } from '../utils/geolocation';

interface DutyPointModalProps {
  isOpen: boolean;
  editingPoint: DutyPoint | null;
  draftFromPicker?: Partial<DutyPointInput> | null;
  defaultNumber: number;
  defaultColor: string;
  onSave: (
    data: DutyPointInput,
    editingId?: string
  ) => Promise<DutyPointMutationResult> | DutyPointMutationResult;
  onDelete?: (id: string) => Promise<DutyPointsBatchResult> | DutyPointsBatchResult | void;
  onRequestMapPick: (currentDraft: DutyPointInput) => void;
  onClose: () => void;
}

export function DutyPointModal({
  isOpen,
  editingPoint,
  draftFromPicker,
  defaultNumber,
  defaultColor,
  onSave,
  onDelete,
  onRequestMapPick,
  onClose,
}: DutyPointModalProps) {
  const { language, t } = useLanguage();
  const [number, setNumber] = useState<number>(defaultNumber);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DutyCategory>('Gate');
  const [status, setStatus] = useState<DutyStatus>('Active');
  const [color, setColor] = useState<string>(defaultColor);
  const [x, setX] = useState<number>(50);
  const [y, setY] = useState<number>(50);
  const [latInput, setLatInput] = useState('');
  const [lngInput, setLngInput] = useState('');
  const [shift, setShift] = useState('24/7 Post');
  const [notes, setNotes] = useState('');
  const [dayInstructions, setDayInstructions] = useState('');
  const [nightInstructions, setNightInstructions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLocatingGps, setIsLocatingGps] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<
    | { type: 'success'; accuracy: number }
    | { type: 'error'; message: string }
    | null
  >(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmDelete(false);
    setIsSubmitting(false);
    setIsLocatingGps(false);
    setGpsFeedback(null);

    if (draftFromPicker) {
      setNumber(draftFromPicker.number ?? editingPoint?.number ?? defaultNumber);
      setName(draftFromPicker.name ?? editingPoint?.name ?? '');
      setCategory(draftFromPicker.category ?? editingPoint?.category ?? 'Gate');
      setStatus(draftFromPicker.status ?? editingPoint?.status ?? 'Active');
      setColor(draftFromPicker.color ?? editingPoint?.color ?? defaultColor);
      setX(draftFromPicker.x ?? editingPoint?.x ?? 50);
      setY(draftFromPicker.y ?? editingPoint?.y ?? 50);
      setLatInput(
        draftFromPicker.gps?.lat != null ? String(draftFromPicker.gps.lat) : ''
      );
      setLngInput(
        draftFromPicker.gps?.lng != null ? String(draftFromPicker.gps.lng) : ''
      );
      setShift(draftFromPicker.shift ?? editingPoint?.shift ?? '24/7 Post');
      setNotes(draftFromPicker.notes ?? editingPoint?.notes ?? '');
      setDayInstructions(
        draftFromPicker.dayInstructions ?? editingPoint?.dayInstructions ?? ''
      );
      setNightInstructions(
        draftFromPicker.nightInstructions ?? editingPoint?.nightInstructions ?? ''
      );
      return;
    }

    if (editingPoint) {
      setNumber(editingPoint.number);
      setName(editingPoint.name);
      setCategory(editingPoint.category);
      setStatus(editingPoint.status);
      setColor(editingPoint.color);
      setX(editingPoint.x);
      setY(editingPoint.y);
      setLatInput(
        editingPoint.gps?.lat != null ? String(editingPoint.gps.lat) : ''
      );
      setLngInput(
        editingPoint.gps?.lng != null ? String(editingPoint.gps.lng) : ''
      );
      setShift(editingPoint.shift);
      setNotes(editingPoint.notes);
      setDayInstructions(editingPoint.dayInstructions ?? '');
      setNightInstructions(editingPoint.nightInstructions ?? '');
    } else {
      setNumber(defaultNumber);
      setName('');
      setCategory('Gate');
      setStatus('Active');
      setColor(defaultColor);
      setX(50);
      setY(50);
      setLatInput('');
      setLngInput('');
      setShift('24/7 Post');
      setNotes('');
      setDayInstructions('');
      setNightInstructions('');
    }
  }, [isOpen, editingPoint, draftFromPicker, defaultNumber, defaultColor]);

  if (!isOpen) return null;

  const parseOptionalCoord = (raw: string): number | null => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const buildDraft = (): DutyPointInput => ({
    number: Number(number) || 1,
    name,
    category,
    status,
    color,
    x: Number(x) || 50,
    y: Number(y) || 50,
    gps: {
      lat: parseOptionalCoord(latInput),
      lng: parseOptionalCoord(lngInput),
    },
    shift,
    notes,
    dayInstructions,
    nightInstructions,
  });

  const currentGpsValid = (() => {
    const latTrim = latInput.trim();
    const lngTrim = lngInput.trim();
    if (!latTrim || !lngTrim) return false;
    const latNum = Number(latTrim);
    const lngNum = Number(lngTrim);
    return (
      hasValidGps({ lat: latNum, lng: lngNum }) &&
      Math.abs(latNum) <= 90 &&
      Math.abs(lngNum) <= 180
    );
  })();

  const handleGetCurrentGps = async () => {
    setIsLocatingGps(true);
    setGpsFeedback(null);
    setError(null);

    const result = await requestCurrentDeviceGps(language);
    setIsLocatingGps(false);

    if (result.ok === false) {
      setGpsFeedback({
        type: 'error',
        message: result.error,
      });
      return;
    }

    setLatInput(result.lat.toFixed(6));
    setLngInput(result.lng.toFixed(6));
    setGpsFeedback({
      type: 'success',
      accuracy: result.accuracy,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const latTrim = latInput.trim();
    const lngTrim = lngInput.trim();
    if ((latTrim && !lngTrim) || (!latTrim && lngTrim)) {
      setError(t.coordPairError);
      return;
    }
    if (latTrim && (!Number.isFinite(Number(latTrim)) || Math.abs(Number(latTrim)) > 90)) {
      setError(t.latRangeError);
      return;
    }
    if (lngTrim && (!Number.isFinite(Number(lngTrim)) || Math.abs(Number(lngTrim)) > 180)) {
      setError(t.lngRangeError);
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await onSave(buildDraft(), editingPoint?.id);
      if (res.ok === false) {
        setError(res.error);
        return;
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!editingPoint || !onDelete || isSubmitting) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await onDelete(editingPoint.id);
      if (res && res.ok === false) {
        setError(res.error);
        setConfirmDelete(false);
        return;
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="duty-modal-title"
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#131924] border border-slate-700/85 shadow-2xl overflow-hidden">
        {/* Drag Handle (Mobile) */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <span
              className="w-8 h-8 rounded-lg flex items-center justify-center font-mono font-bold text-sm tabular-nums"
              style={{
                backgroundColor: color,
                color: getMarkerTextColor(color),
              }}
            >
              {number || '?'}
            </span>
            <h2 id="duty-modal-title" className="text-base font-semibold text-white">
              {editingPoint ? t.modalEditTitle(editingPoint.number) : t.modalAddTitle}
            </h2>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label={t.closeModalAria}
            className="min-w-[44px] min-h-[44px] -mr-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}

          {/* Number & Name */}
          <div className="grid grid-cols-4 gap-3">
            <div className="col-span-1">
              <label
                htmlFor="dp-number"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.postNumberLabel}
              </label>
              <input
                id="dp-number"
                type="number"
                min={1}
                max={MAX_DUTY_POINTS}
                required
                value={number}
                onChange={(e) => setNumber(Number(e.target.value))}
                className="w-full h-11 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="col-span-3">
              <label
                htmlFor="dp-name"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.locationNameLabel}
              </label>
              <input
                id="dp-name"
                type="text"
                required
                maxLength={48}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.locationNamePlaceholder}
                className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          {/* Category & Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="dp-category"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.zoneTypeLabel}
              </label>
              <select
                id="dp-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as DutyCategory)}
                className="w-full h-11 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                {DUTY_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {translateCategory(c, language)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dp-status"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                {t.dutyStatusLabel}
              </label>
              <select
                id="dp-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as DutyStatus)}
                className="w-full h-11 px-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                {DUTY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {translateStatus(s, language)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Shift */}
          <div>
            <label
              htmlFor="dp-shift"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              {t.shiftScheduleLabel}
            </label>
            <input
              id="dp-shift"
              type="text"
              maxLength={32}
              value={shift}
              onChange={(e) => setShift(e.target.value)}
              placeholder={t.shiftSchedulePlaceholder}
              className="w-full h-11 px-3.5 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          {/* Distinct Marker Color */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-2">
              {t.markerColorLabel}
            </span>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-2">
              {MARKER_COLORS.map((option) => {
                const selected = option.hex.toLowerCase() === color.toLowerCase();
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setColor(option.hex)}
                    aria-label={t.selectColorAria(option.label)}
                    title={option.label}
                    className={`min-h-[40px] rounded-xl flex items-center justify-center transition-transform ${
                      selected ? 'ring-2 ring-white scale-105' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: option.hex }}
                  >
                    {selected && (
                      <Check
                        className="w-4 h-4"
                        style={{ color: option.textColor }}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* GPS Coordinates & Map Picker */}
          <div className="rounded-xl bg-[#0B0F17] border border-slate-800 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-slate-200">{t.gpsCoordinatesLabel}</p>
                <p
                  className={`text-[11px] font-medium mt-0.5 ${
                    currentGpsValid ? 'text-emerald-400' : 'text-amber-300/90'
                  }`}
                >
                  {currentGpsValid ? t.gpsAvailable : t.gpsPending}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {(latInput || lngInput) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLatInput('');
                      setLngInput('');
                      setGpsFeedback(null);
                    }}
                    className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
                  >
                    {t.clear}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onRequestMapPick(buildDraft())}
                  className="min-h-[40px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Crosshair className="w-4 h-4" />
                  <span>{t.pickOnMap}</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGetCurrentGps}
                disabled={isLocatingGps}
                className="min-h-[44px] w-full px-3.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 disabled:opacity-60 border border-emerald-400/40 text-emerald-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                {isLocatingGps ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.gettingGpsLocation}</span>
                  </>
                ) : (
                  <>
                    <Navigation className="w-4 h-4" />
                    <span>{t.getCurrentGpsLocation}</span>
                  </>
                )}
              </button>

              {gpsFeedback && (
                <p
                  role="status"
                  className={`text-[11px] leading-relaxed px-3 py-2 rounded-lg border ${
                    gpsFeedback.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
                  }`}
                >
                  {gpsFeedback.type === 'success'
                    ? t.gpsCaptureSuccess(gpsFeedback.accuracy)
                    : gpsFeedback.message}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="dp-lat"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    {t.latitudeLabel}
                  </label>
                  <input
                    id="dp-lat"
                    type="text"
                    inputMode="decimal"
                    value={latInput}
                    onChange={(e) => {
                      setLatInput(e.target.value);
                      setGpsFeedback(null);
                    }}
                    placeholder={t.notSetPlaceholder}
                    className="w-full h-11 px-3 rounded-lg bg-[#131924] border border-slate-700/80 text-xs font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="dp-lng"
                    className="block text-[11px] font-medium text-slate-400 mb-1"
                  >
                    {t.longitudeLabel}
                  </label>
                  <input
                    id="dp-lng"
                    type="text"
                    inputMode="decimal"
                    value={lngInput}
                    onChange={(e) => {
                      setLngInput(e.target.value);
                      setGpsFeedback(null);
                    }}
                    placeholder={t.notSetPlaceholder}
                    className="w-full h-11 px-3 rounded-lg bg-[#131924] border border-slate-700/80 text-xs font-mono tabular-nums text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="dp-notes"
              className="block text-xs font-medium text-slate-300 mb-1.5"
            >
              {t.generalDutyNotesLabel}
            </label>
            <textarea
              id="dp-notes"
              rows={2}
              maxLength={240}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.generalDutyNotesPlaceholder}
              className="w-full p-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400 resize-none"
            />
          </div>

          {/* Shift-Specific Day & Night Instructions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="dp-day-instructions"
                className="block text-xs font-medium text-amber-300 mb-1.5"
              >
                {t.dayInstructionsLabel}
              </label>
              <textarea
                id="dp-day-instructions"
                rows={3}
                maxLength={500}
                value={dayInstructions}
                onChange={(e) => setDayInstructions(e.target.value)}
                placeholder={t.dayInstructionsPlaceholder}
                className="w-full p-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
              />
            </div>

            <div>
              <label
                htmlFor="dp-night-instructions"
                className="block text-xs font-medium text-indigo-300 mb-1.5"
              >
                {t.nightInstructionsLabel}
              </label>
              <textarea
                id="dp-night-instructions"
                rows={3}
                maxLength={500}
                value={nightInstructions}
                onChange={(e) => setNightInstructions(e.target.value)}
                placeholder={t.nightInstructionsPlaceholder}
                className="w-full p-3 rounded-xl bg-[#0B0F17] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-400 resize-none"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-2 pb-safe flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-800">
            {editingPoint && onDelete ? (
              !confirmDelete ? (
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] px-3.5 rounded-xl text-rose-400 hover:bg-rose-500/10 disabled:opacity-50 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t.deletePoint}</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => {
                      void handleDeleteConfirmed();
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                  >
                    {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{t.confirmDelete}</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-3 rounded-xl bg-slate-800 text-slate-300 text-xs font-medium disabled:opacity-50"
                  >
                    {t.cancel}
                  </button>
                </div>
              )
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5 sm:ml-auto">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="min-h-[44px] flex-1 sm:flex-initial px-4 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-sm font-medium transition-colors"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[44px] flex-1 sm:flex-initial px-5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{editingPoint ? t.saveChanges : t.addPoint}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
