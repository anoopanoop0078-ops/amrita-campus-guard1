import { useCallback, useEffect, useMemo, useState } from 'react';
import { INITIAL_SAMPLE_DUTY_POINTS, MARKER_COLORS } from '../data/sampleDutyPoints';
import type { Language } from '../i18n/translations';
import { DutyPoint, DutyPointInput, MAX_DUTY_POINTS } from '../types/duty';

const STORAGE_KEY = 'campus_guard_duty_points_v3';

function loadInitialDutyPoints(): DutyPoint[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return INITIAL_SAMPLE_DUTY_POINTS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((point: DutyPoint) => ({
        ...point,
        gps: point.gps
          ? { lat: point.gps.lat ?? null, lng: point.gps.lng ?? null }
          : { lat: null, lng: null },
      }));
    }
  } catch {
    // Fallback to initial sample data if storage is unreadable
  }
  return INITIAL_SAMPLE_DUTY_POINTS;
}

export function useDutyPoints(language: Language = 'en') {
  const [dutyPoints, setDutyPoints] = useState<DutyPoint[]>(loadInitialDutyPoints);
  const isMl = language === 'ml';

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dutyPoints));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [dutyPoints]);

  const sortedDutyPoints = useMemo(() => {
    return [...dutyPoints].sort((a, b) => a.number - b.number);
  }, [dutyPoints]);

  const nextAvailableNumber = useMemo(() => {
    const used = new Set(dutyPoints.map((p) => p.number));
    for (let n = 1; n <= MAX_DUTY_POINTS; n++) {
      if (!used.has(n)) return n;
    }
    return null;
  }, [dutyPoints]);

  const suggestedColor = useMemo(() => {
    const idx = dutyPoints.length % MARKER_COLORS.length;
    return MARKER_COLORS[idx].hex;
  }, [dutyPoints.length]);

  const canAddMore = dutyPoints.length < MAX_DUTY_POINTS && nextAvailableNumber !== null;

  const isNumberTaken = useCallback(
    (num: number, excludeId?: string) => {
      return dutyPoints.some((p) => p.number === num && p.id !== excludeId);
    },
    [dutyPoints]
  );

  const addDutyPoint = useCallback(
    (input: DutyPointInput): { ok: true; point: DutyPoint } | { ok: false; error: string } => {
      if (dutyPoints.length >= MAX_DUTY_POINTS) {
        return {
          ok: false,
          error: isMl
            ? `പരമാവധി പരിധിയായ ${MAX_DUTY_POINTS} ഡ്യൂട്ടി പോയിന്റുകൾ എത്തിക്കഴിഞ്ഞു.`
            : `Maximum capacity of ${MAX_DUTY_POINTS} duty points reached.`,
        };
      }
      if (input.number < 1 || input.number > MAX_DUTY_POINTS) {
        return {
          ok: false,
          error: isMl
            ? `ഡ്യൂട്ടി നമ്പർ 1 നും ${MAX_DUTY_POINTS} നും ഇടയിലായിരിക്കണം.`
            : `Duty number must be between 1 and ${MAX_DUTY_POINTS}.`,
        };
      }
      if (isNumberTaken(input.number)) {
        return {
          ok: false,
          error: isMl
            ? `ഡ്യൂട്ടി പോയിന്റ് #${input.number} ഇതിനകം നിലവിലുണ്ട്.`
            : `Duty point #${input.number} already exists.`,
        };
      }
      const trimmedName = input.name.trim();
      if (!trimmedName) {
        return {
          ok: false,
          error: isMl ? 'സ്ഥലത്തിന്റെ പേര് ആവശ്യമാണ്.' : 'Location name is required.',
        };
      }

      const newPoint: DutyPoint = {
        ...input,
        name: trimmedName,
        notes: input.notes.trim(),
        dayInstructions: input.dayInstructions?.trim() ?? '',
        nightInstructions: input.nightInstructions?.trim() ?? '',
        shift: input.shift.trim() || 'Day Shift',
        gps: input.gps
          ? { lat: input.gps.lat ?? null, lng: input.gps.lng ?? null }
          : { lat: null, lng: null },
        id: `dp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: new Date().toISOString(),
      };

      setDutyPoints((prev) => [...prev, newPoint]);
      return { ok: true, point: newPoint };
    },
    [dutyPoints.length, isNumberTaken, isMl]
  );

  const updateDutyPoint = useCallback(
    (
      id: string,
      updates: DutyPointInput
    ): { ok: true; point: DutyPoint } | { ok: false; error: string } => {
      if (updates.number < 1 || updates.number > MAX_DUTY_POINTS) {
        return {
          ok: false,
          error: isMl
            ? `ഡ്യൂട്ടി നമ്പർ 1 നും ${MAX_DUTY_POINTS} നും ഇടയിലായിരിക്കണം.`
            : `Duty number must be between 1 and ${MAX_DUTY_POINTS}.`,
        };
      }
      if (isNumberTaken(updates.number, id)) {
        return {
          ok: false,
          error: isMl
            ? `ഡ്യൂട്ടി പോയിന്റ് #${updates.number} ഇതിനകം മറ്റൊരു പോസ്റ്റിന് നൽകിയിട്ടുണ്ട്.`
            : `Duty point #${updates.number} is already assigned.`,
        };
      }
      const trimmedName = updates.name.trim();
      if (!trimmedName) {
        return {
          ok: false,
          error: isMl ? 'സ്ഥലത്തിന്റെ പേര് ആവശ്യമാണ്.' : 'Location name is required.',
        };
      }

      let updatedPoint: DutyPoint | null = null;
      setDutyPoints((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          updatedPoint = {
            ...p,
            ...updates,
            name: trimmedName,
            notes: updates.notes.trim(),
            dayInstructions: updates.dayInstructions?.trim() ?? p.dayInstructions ?? '',
            nightInstructions: updates.nightInstructions?.trim() ?? p.nightInstructions ?? '',
            shift: updates.shift.trim() || 'Day Shift',
            gps: updates.gps
              ? { lat: updates.gps.lat ?? null, lng: updates.gps.lng ?? null }
              : { lat: null, lng: null },
            updatedAt: new Date().toISOString(),
          };
          return updatedPoint;
        })
      );

      if (!updatedPoint) {
        return {
          ok: false,
          error: isMl ? 'ഡ്യൂട്ടി പോയിന്റ് കണ്ടെത്തിയില്ല.' : 'Duty point not found.',
        };
      }
      return { ok: true, point: updatedPoint };
    },
    [isNumberTaken, isMl]
  );

  const deleteDutyPoint = useCallback((id: string) => {
    setDutyPoints((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const resetToSampleData = useCallback(() => {
    setDutyPoints(INITIAL_SAMPLE_DUTY_POINTS);
  }, []);

  const restoreDutyPoints = useCallback((importedPoints: DutyPoint[]) => {
    setDutyPoints(importedPoints);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(importedPoints));
    } catch {
      // Ignore storage quota errors silently
    }
  }, []);

  return {
    dutyPoints: sortedDutyPoints,
    totalCount: dutyPoints.length,
    maxCapacity: MAX_DUTY_POINTS,
    canAddMore,
    nextAvailableNumber,
    suggestedColor,
    isNumberTaken,
    addDutyPoint,
    updateDutyPoint,
    deleteDutyPoint,
    resetToSampleData,
    restoreDutyPoints,
  };
}
