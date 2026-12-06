import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { INITIAL_SAMPLE_GUARDS } from '../data/sampleGuards';
import { type Language, getTranslations } from '../i18n/translations';
import { supabase } from '../lib/supabase';
import {
  type GuardRow,
  formatSupabaseWriteError,
  mapGuardRowToDomain,
  mapGuardToInsertRow,
} from '../lib/supabaseMappers';
import { GUARD_TYPES, type Guard, type GuardInput, type GuardType } from '../types/guard';

const GUARDS_STORAGE_KEY = 'campus_guard_security_guards_v1';

export type GuardMutationResult =
  | { ok: true; guard: Guard }
  | { ok: false; error: string };

export type GuardBulkMutationResult =
  | { ok: true; count: number }
  | { ok: false; error: string };

export type GuardDeleteResult = { ok: true } | { ok: false; error: string };

function getFallbackType(index: number): GuardType {
  if (index < 20) return 'HR';
  if (index < 40) return 'DW';
  return 'AGENCY';
}

function loadInitialGuards(): Guard[] {
  try {
    const raw = localStorage.getItem(GUARDS_STORAGE_KEY);
    if (!raw) {
      return INITIAL_SAMPLE_GUARDS;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map((item: unknown, index: number) => {
        const g = item as Partial<Guard>;
        const validGuardType: GuardType =
          typeof g.type === 'string' && GUARD_TYPES.includes(g.type as GuardType)
            ? (g.type as GuardType)
            : getFallbackType(index);

        return {
          id: typeof g.id === 'string' && g.id.trim() ? g.id : `guard-${Date.now()}-${index}`,
          name: typeof g.name === 'string' ? g.name.trim() : `Guard #${index + 1}`,
          phone: typeof g.phone === 'string' && g.phone.trim() ? g.phone.trim() : undefined,
          badgeNumber: typeof g.badgeNumber === 'string' ? g.badgeNumber.trim() : undefined,
          type: validGuardType,
          createdAt: typeof g.createdAt === 'string' ? g.createdAt : new Date().toISOString(),
          updatedAt: typeof g.updatedAt === 'string' ? g.updatedAt : new Date().toISOString(),
        };
      });
    }
  } catch {
    // Fallback to sample guards if unreadable
  }
  return INITIAL_SAMPLE_GUARDS;
}

export function useGuards(language: Language = 'en') {
  const { isSupabaseEnabled, isAdmin } = useAuth();
  const [guards, setGuards] = useState<Guard[]>(loadInitialGuards);
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(isSupabaseEnabled);
  const [isCloudEmpty, setIsCloudEmpty] = useState<boolean>(false);
  const [cloudSyncError, setCloudSyncError] = useState<string | null>(null);
  const t = getTranslations(language);

  useEffect(() => {
    try {
      localStorage.setItem(GUARDS_STORAGE_KEY, JSON.stringify(guards));
    } catch {
      // Ignore quota errors silently
    }
  }, [guards]);

  const refreshFromCloud = useCallback(async () => {
    if (!isSupabaseEnabled || !supabase) {
      setIsCloudSyncing(false);
      setIsCloudEmpty(false);
      setCloudSyncError(null);
      return;
    }

    setIsCloudSyncing(true);
    try {
      const { data, error } = await supabase.from('guards').select('*');
      if (error) {
        setCloudSyncError(formatSupabaseWriteError(error, language, 'guard'));
        return;
      }

      const rows = (data ?? []) as GuardRow[];
      if (rows.length > 0) {
        setGuards(rows.map(mapGuardRowToDomain));
        setIsCloudEmpty(false);
      } else {
        // Never wipe local data or auto-seed when cloud table is empty
        setIsCloudEmpty(true);
      }
      setCloudSyncError(null);
    } catch (err) {
      setCloudSyncError(formatSupabaseWriteError(err, language, 'guard'));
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
        const { data, error } = await client.from('guards').select('*');
        if (!active) return;

        if (error) {
          setCloudSyncError(formatSupabaseWriteError(error, language, 'guard'));
          return;
        }

        const rows = (data ?? []) as GuardRow[];
        if (rows.length > 0) {
          setGuards(rows.map(mapGuardRowToDomain));
          setIsCloudEmpty(false);
        } else {
          setIsCloudEmpty(true);
        }
        setCloudSyncError(null);
      } catch (err) {
        if (active) {
          setCloudSyncError(formatSupabaseWriteError(err, language, 'guard'));
        }
      } finally {
        if (active) {
          setIsCloudSyncing(false);
        }
      }
    };

    void loadInitialCloud();

    const channel = client
      .channel('public:guards')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'guards' },
        (payload) => {
          if (!active) return;

          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const mapped = mapGuardRowToDomain(payload.new as GuardRow);
            setIsCloudEmpty(false);
            setGuards((prev) => {
              const exists = prev.some((g) => g.id === mapped.id);
              return exists
                ? prev.map((g) => (g.id === mapped.id ? mapped : g))
                : [mapped, ...prev];
            });
          } else if (payload.eventType === 'DELETE') {
            const deletedId = (payload.old as Partial<GuardRow> | null)?.id;
            if (deletedId) {
              setGuards((prev) => prev.filter((g) => g.id !== deletedId));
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

  // Permanent sorted guards: HR first, then DW, then AGENCY, sorted alphabetically (A-Z) within each category
  const sortedGuards = useMemo(() => {
    const typeOrder: Record<GuardType, number> = {
      HR: 1,
      DW: 2,
      AGENCY: 3,
    };

    return [...guards].sort((a, b) => {
      const orderA = typeOrder[a.type] ?? 99;
      const orderB = typeOrder[b.type] ?? 99;
      if (orderA !== orderB) {
        return orderA - orderB;
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'accent', numeric: true });
    });
  }, [guards]);

  const totalCount = sortedGuards.length;

  const categoryCounts = useMemo(() => {
    let hr = 0;
    let dw = 0;
    let agency = 0;
    for (const g of guards) {
      if (g.type === 'HR') hr++;
      else if (g.type === 'DW') dw++;
      else if (g.type === 'AGENCY') agency++;
    }
    return {
      hr,
      dw,
      agency,
      total: guards.length,
    };
  }, [guards]);

  const guardsWithPhoneCount = useMemo(() => {
    return guards.filter((g) => Boolean(g.phone && g.phone.trim())).length;
  }, [guards]);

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

  const addGuard = useCallback(
    async (input: GuardInput): Promise<GuardMutationResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

      const trimmedName = input.name.trim();
      if (!trimmedName) {
        return { ok: false, error: t.guardNameRequiredError };
      }

      const trimmedPhone = input.phone?.trim();
      const guardType: GuardType =
        input.type && GUARD_TYPES.includes(input.type) ? input.type : 'HR';

      const now = new Date().toISOString();
      const newGuard: Guard = {
        id: `guard-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        name: trimmedName,
        phone: trimmedPhone || undefined,
        badgeNumber: input.badgeNumber?.trim() || undefined,
        type: guardType,
        createdAt: now,
        updatedAt: now,
      };

      if (isSupabaseEnabled && supabase) {
        try {
          const { data, error } = await supabase
            .from('guards')
            .insert(mapGuardToInsertRow(newGuard))
            .select()
            .single();

          if (error || !data) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'guard'),
            };
          }

          const savedGuard = mapGuardRowToDomain(data as GuardRow);
          setIsCloudEmpty(false);
          setGuards((prev) =>
            prev.some((g) => g.id === savedGuard.id) ? prev : [savedGuard, ...prev]
          );
          return { ok: true, guard: savedGuard };
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'guard'),
          };
        }
      }

      setGuards((prev) => [newGuard, ...prev]);
      return { ok: true, guard: newGuard };
    },
    [checkCloudWritePermission, isSupabaseEnabled, language, t]
  );

  const bulkAddGuards = useCallback(
    async (
      rawText: string,
      defaultType: GuardType = 'AGENCY'
    ): Promise<GuardBulkMutationResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

      const lines = rawText.split('\n');
      const newGuards: Guard[] = [];
      const now = new Date().toISOString();

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        let name = line;
        let phone: string | undefined;
        let type: GuardType = defaultType;

        if (line.includes(',')) {
          const parts = line.split(',').map((p) => p.trim());
          name = parts[0];

          for (let pIdx = 1; pIdx < parts.length; pIdx++) {
            const part = parts[pIdx];
            const upper = part.toUpperCase();
            if (upper === 'HR' || upper === 'DW' || upper === 'AGENCY') {
              type = upper as GuardType;
            } else if (!phone && /[0-9+]/.test(part)) {
              phone = part;
            }
          }
        } else if (line.includes(' - ')) {
          const parts = line.split(' - ').map((p) => p.trim());
          name = parts[0];
          for (let pIdx = 1; pIdx < parts.length; pIdx++) {
            const part = parts[pIdx];
            const upper = part.toUpperCase();
            if (upper === 'HR' || upper === 'DW' || upper === 'AGENCY') {
              type = upper as GuardType;
            } else if (!phone && /[0-9+]/.test(part)) {
              phone = part;
            }
          }
        }

        if (name) {
          newGuards.push({
            id: `guard-${Date.now()}-${i}-${Math.random().toString(36).substring(2, 6)}`,
            name,
            phone,
            type,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      if (newGuards.length === 0) {
        return { ok: false, error: t.bulkAddEmptyError };
      }

      if (isSupabaseEnabled && supabase) {
        try {
          const { data, error } = await supabase
            .from('guards')
            .insert(newGuards.map(mapGuardToInsertRow))
            .select();

          if (error) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'guard'),
            };
          }

          const savedGuards = ((data ?? []) as GuardRow[]).map(mapGuardRowToDomain);
          setIsCloudEmpty(false);
          setGuards((prev) => {
            const existingIds = new Set(prev.map((g) => g.id));
            const uniqueNew = savedGuards.filter((g) => !existingIds.has(g.id));
            return [...uniqueNew, ...prev];
          });
          return { ok: true, count: savedGuards.length || newGuards.length };
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'guard'),
          };
        }
      }

      setGuards((prev) => [...newGuards, ...prev]);
      return { ok: true, count: newGuards.length };
    },
    [checkCloudWritePermission, isSupabaseEnabled, language, t]
  );

  const updateGuard = useCallback(
    async (id: string, input: Partial<GuardInput>): Promise<GuardMutationResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

      const existing = guards.find((g) => g.id === id);
      if (!existing) {
        return { ok: false, error: t.supabaseGenericWriteError };
      }

      const trimmedName = input.name !== undefined ? input.name.trim() : existing.name;
      if (!trimmedName) {
        return { ok: false, error: t.guardNameRequiredError };
      }

      const trimmedPhone =
        input.phone !== undefined
          ? input.phone.trim()
            ? input.phone.trim()
            : undefined
          : existing.phone;
      const trimmedBadge =
        input.badgeNumber !== undefined
          ? input.badgeNumber.trim()
            ? input.badgeNumber.trim()
            : undefined
          : existing.badgeNumber;
      const updatedType =
        input.type !== undefined && GUARD_TYPES.includes(input.type)
          ? input.type
          : existing.type;

      if (isSupabaseEnabled && supabase) {
        try {
          const { data, error } = await supabase
            .from('guards')
            .update({
              name: trimmedName,
              phone: trimmedPhone ?? null,
              badge_number: trimmedBadge ?? null,
              type: updatedType,
            })
            .eq('id', id)
            .eq('updated_at', existing.updatedAt)
            .select()
            .maybeSingle();

          if (error) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'guard'),
            };
          }

          if (!data) {
            void refreshFromCloud();
            return { ok: false, error: t.supabaseConflictError };
          }

          const savedGuard = mapGuardRowToDomain(data as GuardRow);
          setGuards((prev) =>
            prev.map((g) => (g.id === savedGuard.id ? savedGuard : g))
          );
          return { ok: true, guard: savedGuard };
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'guard'),
          };
        }
      }

      const updatedGuard: Guard = {
        ...existing,
        name: trimmedName,
        phone: trimmedPhone,
        badgeNumber: trimmedBadge,
        type: updatedType,
        updatedAt: new Date().toISOString(),
      };
      setGuards((prev) => prev.map((g) => (g.id === id ? updatedGuard : g)));
      return { ok: true, guard: updatedGuard };
    },
    [
      checkCloudWritePermission,
      guards,
      isSupabaseEnabled,
      language,
      refreshFromCloud,
      t,
    ]
  );

  const deleteGuard = useCallback(
    async (id: string): Promise<GuardDeleteResult> => {
      const writeGuardError = checkCloudWritePermission();
      if (writeGuardError) {
        return { ok: false, error: writeGuardError };
      }

      if (isSupabaseEnabled && supabase) {
        try {
          const { error } = await supabase.from('guards').delete().eq('id', id);
          if (error) {
            return {
              ok: false,
              error: formatSupabaseWriteError(error, language, 'guard'),
            };
          }
        } catch (err) {
          return {
            ok: false,
            error: formatSupabaseWriteError(err, language, 'guard'),
          };
        }
      }

      setGuards((prev) => prev.filter((g) => g.id !== id));
      return { ok: true };
    },
    [checkCloudWritePermission, isSupabaseEnabled, language]
  );

  const resetToSampleGuards = useCallback(() => {
    setGuards(INITIAL_SAMPLE_GUARDS);
  }, []);

  const restoreGuards = useCallback((newGuards: Guard[]) => {
    if (Array.isArray(newGuards) && newGuards.length > 0) {
      setGuards(
        newGuards.map((g, idx) => ({
          ...g,
          type:
            g.type && GUARD_TYPES.includes(g.type)
              ? g.type
              : getFallbackType(idx),
        }))
      );
    }
  }, []);

  return {
    guards: sortedGuards,
    totalCount,
    categoryCounts,
    guardsWithPhoneCount,
    isCloudSyncing,
    isCloudEmpty,
    cloudSyncError,
    refreshFromCloud,
    addGuard,
    bulkAddGuards,
    updateGuard,
    deleteGuard,
    resetToSampleGuards,
    restoreGuards,
  };
}
