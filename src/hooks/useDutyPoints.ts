import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { INITIAL_SAMPLE_DUTY_POINTS, MARKER_COLORS } from '../data/sampleDutyPoints';
import { type Language, getTranslations } from '../i18n/translations';
import { supabase } from '../lib/supabase';
import {
  type DutyPointRow,
  formatSupabaseWriteError,
  mapDutyPointInputToUpdatePayload,
  mapDutyPointRowToDomain,
  mapDutyPointToInsertRow,
  serializeDutyPointsForRpc,
} from '../lib/supabaseMappers';
import { DutyPoint, DutyPointInput, MAX_DUTY_POINTS } from '../types/duty';

const STORAGE_KEY = 'campus_guard_duty_points_v3';

export type DutyPointMutationResult =
  | { ok: true; point: DutyPoint }
  | { ok: false; error: string };

export type DutyPointsBatchResult = { ok: true } | { ok: false; error: string };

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
  const { isSupabaseEnabled, isAdmin } = useAuth();
  const [dutyPoints, setDutyPoints] = useState<DutyPoint[]>(loadInitialDutyPoints);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(isSupabaseEnabled);
  const [isCloudEmpty, setIsCloudEmpty] = useState<boolean>(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const isMl = language === 'ml';
  const t = getTranslations(language);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dutyPoints));
    } catch {
      // Ignore storage quota errors silently
    }
  }, [dutyPoints]);

  const refreshFromCloud = useCallback(async () => {
    if (!isSupabaseEnabled || !supabase) {
      setIsCloudSyncing(false);
      setIsCloudEmpty(false);
      setCloudSyncError(null);
      return;
    }

    setIsCloudSyncing(true);
    try {
      const { data, error } = await supabase
        .from('duty_points')
        .select('*')
        .order('number', { ascending: true });

      if (error) {
        setCloudSyncError(formatSupabaseWriteError(error, language, 'duty_point'));
        return;
      }

      const rows = (data ?? []) as DutyPointRow[];
      if (rows.length > 0) {
        setDutyPoints(rows.map(mapDutyPointRowToDomain));
        setIsCloudEmpty(false);
      } else {
        // Never wipe local data or auto-seed when cloud table is empty
        setIsCloudEmpty(true);
      }
      setCloudSyncError(null);
    } catch (err) {
      setCloudSyncError(formatSupabaseWriteError(err, language, 'duty_point'));
    } finally {
      setIsCloudSyncing(false);
    }
  }, [isSupabaseEnabled, language]);

  useEffect(() => {
    if (!isSupabaseEnabled || !supabase) {
      setIsCloudSyncing(false);
      setIsCloudEmpty(false);
      setCloudSyncError(null);
      return;
    }

    const client = supabase;
    let active = true;

    const loadInitialCloud = async () => {
      setIsCloudSyncing(true);
      try {
        const { data, error } = await client
          .from('duty_points')
          .select('*')
          .order('number', { ascending: true });

        if (!active) return;

        if (error) {
          setCloudSyncError(formatSupabaseWriteError(error, language, 'duty_point'));
          return;
        }

        const rows = (data ?? []) as DutyPointRow[];
        if (rows.length > 0) {
          setDutyPoints(rows.map(mapDutyPointRowToDomain));
          setIsCloudEmpty(false);
        } else {
          setIsCloudEmpty(true);
        }
        setCloudSyncError(null);
      } catch (err) {
        if (active) {
          setCloudSyncError(formatSupabaseWriteError(err, language, 'duty_point'));
        }
      } finally {
        if (active) {
          setIsCloudSyncing(false);
        }
      }
    };

    void loadInitialCloud();

    const channel = client
      .channel('public:duty_points')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'duty_points' },
        (payload) => {
          if (!active) return;

          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const mapped = mapDutyPointRowToDomain(payload.new as DutyPointRow);
            setIsCloudEmpty(false);
            setDutyPoints((prev) => {
              const exists = prev.some((p) => p.id === mapped.id);
              return exists
                ? prev.map((p) => (p.id === mapped.id ? mapped : p))
                : [...prev, mapped];
            });
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as Partial<DutyPointRow> | null)?.id;
            if (deletedId) {
              setDutyPoints((prev) => prev.filter((p) => p.id !== deletedId));
            }
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      void client.removeChannel(channel);
    };
  }, [isSupabaseEnabled, language]);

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

  const checkCloudWritePermission = useCallback((): string | null => {
    if (!isSupabaseEnabled || !supabase) {
      return null;
    }
    if (!isAdmin) {
      return t.supabaseAdminRequiredError;
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return t.supabaseOfflineWriteError;
    }
    return null;
  }, [isAdmin, isSupabaseEnabled, t]);

  const addDutyPoint = useCallback(
    async (input: DutyPointInput): Promise<DutyPointMutationResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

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

      if (isSupabaseEnabled && supabase) {
        try {
          const { data, error } = await supabase
            .from('duty_points')
            .insert(mapDutyPointToInsertRow(newPoint))
            .select()
            .single();

          if (error || !data) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'duty_point'),
            };
          }

          const savedPoint = mapDutyPointRowToDomain(data as DutyPointRow);
          setIsCloudEmpty(false);
          setDutyPoints((prev) =>
            prev.some((p) => p.id === savedPoint.id) ? prev : [...prev, savedPoint]
          );
          return { ok: true, point: savedPoint };
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'duty_point'),
          };
        }
      }

      setDutyPoints((prev) => [...prev, newPoint]);
      return { ok: true, point: newPoint };
    },
    [checkCloudWritePermission, dutyPoints.length, isMl, isNumberTaken, isSupabaseEnabled, language]
  );

  const updateDutyPoint = useCallback(
    async (id: string, updates: DutyPointInput): Promise<DutyPointMutationResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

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

      const existing = dutyPoints.find((p) => p.id === id);
      if (!existing) {
        return {
          ok: false,
          error: isMl ? 'ഡ്യൂട്ടി പോയിന്റ് കണ്ടെത്തിയില്ല.' : 'Duty point not found.',
        };
      }

      if (isSupabaseEnabled && supabase) {
        try {
          const payload = mapDutyPointInputToUpdatePayload(
            updates,
            existing.dayInstructions ?? '',
            existing.nightInstructions ?? ''
          );

          const { data, error } = await supabase
            .from('duty_points')
            .update(payload)
            .eq('id', id)
            .eq('updated_at', existing.updatedAt)
            .select()
            .maybeSingle();

          if (error) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'duty_point'),
            };
          }

          if (!data) {
            void refreshFromCloud();
            return {
              ok: false,
              error: t.supabaseConflictError,
            };
          }

          const savedPoint = mapDutyPointRowToDomain(data as DutyPointRow);
          setDutyPoints((prev) =>
            prev.map((p) => (p.id === savedPoint.id ? savedPoint : p))
          );
          return { ok: true, point: savedPoint };
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'duty_point'),
          };
        }
      }

      const updatedPoint: DutyPoint = {
        ...existing,
        ...updates,
        name: trimmedName,
        notes: updates.notes.trim(),
        dayInstructions: updates.dayInstructions?.trim() ?? existing.dayInstructions ?? '',
        nightInstructions:
          updates.nightInstructions?.trim() ?? existing.nightInstructions ?? '',
        shift: updates.shift.trim() || 'Day Shift',
        gps: updates.gps
          ? { lat: updates.gps.lat ?? null, lng: updates.gps.lng ?? null }
          : { lat: null, lng: null },
        updatedAt: new Date().toISOString(),
      };

      setDutyPoints((prev) => prev.map((p) => (p.id === id ? updatedPoint : p)));
      return { ok: true, point: updatedPoint };
    },
    [
      checkCloudWritePermission,
      dutyPoints,
      isMl,
      isNumberTaken,
      isSupabaseEnabled,
      language,
      refreshFromCloud,
      t,
    ]
  );

  const deleteDutyPoint = useCallback(
    async (id: string): Promise<DutyPointsBatchResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

      if (isSupabaseEnabled && supabase) {
        try {
          const { error } = await supabase.from('duty_points').delete().eq('id', id);
          if (error) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'duty_point'),
            };
          }
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'duty_point'),
          };
        }
      }

      setDutyPoints((prev) => prev.filter((p) => p.id !== id));
      return { ok: true };
    },
    [checkCloudWritePermission, isSupabaseEnabled, language]
  );

  const restoreDutyPoints = useCallback(
    async (importedPoints: DutyPoint[]): Promise<DutyPointsBatchResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

      if (isSupabaseEnabled && supabase) {
        try {
          const { error } = await supabase.rpc('admin_restore_duty_points_only', {
            p_points: serializeDutyPointsForRpc(importedPoints),
          });
          if (error) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'restore'),
            };
          }
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'restore'),
          };
        }
      }

      setDutyPoints(importedPoints);
      setIsCloudEmpty(false);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(importedPoints));
      } catch {
        // Ignore storage quota errors silently
      }

      if (isSupabaseEnabled && supabase) {
        void refreshFromCloud();
      }

      return { ok: true };
    },
    [checkCloudWritePermission, isSupabaseEnabled, language, refreshFromCloud]
  );

  const resetToSampleData = useCallback(async (): Promise<DutyPointsBatchResult> => {
    return restoreDutyPoints(INITIAL_SAMPLE_DUTY_POINTS);
  }, [restoreDutyPoints]);

  return {
    dutyPoints: sortedDutyPoints,
    totalCount: dutyPoints.length,
    maxCapacity: MAX_DUTY_POINTS,
    canAddMore,
    nextAvailableNumber,
    suggestedColor,
    isCloudSyncing,
    isCloudEmpty,
    cloudSyncError,
    refreshFromCloud,
    isNumberTaken,
    addDutyPoint,
    updateDutyPoint,
    deleteDutyPoint,
    resetToSampleData,
    restoreDutyPoints,
  };
}
