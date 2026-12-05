import { useCallback, useEffect, useMemo, useState } from 'react';
import { INITIAL_SAMPLE_GUARDS } from '../data/sampleGuards';
import { GUARD_TYPES, type Guard, type GuardInput, type GuardType } from '../types/guard';

const GUARDS_STORAGE_KEY = 'campus_guard_security_guards_v1';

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

export function useGuards() {
  const [guards, setGuards] = useState<Guard[]>(loadInitialGuards);

  useEffect(() => {
    try {
      localStorage.setItem(GUARDS_STORAGE_KEY, JSON.stringify(guards));
    } catch {
      // Ignore quota errors silently
    }
  }, [guards]);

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

  const addGuard = useCallback((input: GuardInput): Guard => {
    const trimmedName = input.name.trim();
    if (!trimmedName) {
      throw new Error('Guard name is required');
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

    setGuards((prev) => [newGuard, ...prev]);
    return newGuard;
  }, []);

  const bulkAddGuards = useCallback(
    (rawText: string, defaultType: GuardType = 'AGENCY'): number => {
      const lines = rawText.split('\n');
      const newGuards: Guard[] = [];
      const now = new Date().toISOString();

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        let name = line;
        let phone: string | undefined;
        let type: GuardType = defaultType;

        // Parse formats:
        // "Name, Phone, Type" or "Name, Phone" or "Name, Type" or "Name"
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

      if (newGuards.length > 0) {
        setGuards((prev) => [...newGuards, ...prev]);
      }

      return newGuards.length;
    },
    []
  );

  const updateGuard = useCallback((id: string, input: Partial<GuardInput>) => {
    setGuards((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const trimmedName = input.name !== undefined ? input.name.trim() : g.name;
        const trimmedPhone =
          input.phone !== undefined
            ? input.phone.trim()
              ? input.phone.trim()
              : undefined
            : g.phone;
        const trimmedBadge =
          input.badgeNumber !== undefined
            ? input.badgeNumber.trim()
              ? input.badgeNumber.trim()
              : undefined
            : g.badgeNumber;
        const updatedType =
          input.type !== undefined && GUARD_TYPES.includes(input.type)
            ? input.type
            : g.type;

        return {
          ...g,
          name: trimmedName || g.name,
          phone: trimmedPhone,
          badgeNumber: trimmedBadge,
          type: updatedType,
          updatedAt: new Date().toISOString(),
        };
      })
    );
  }, []);

  const deleteGuard = useCallback((id: string) => {
    setGuards((prev) => prev.filter((g) => g.id !== id));
  }, []);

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
    addGuard,
    bulkAddGuards,
    updateGuard,
    deleteGuard,
    resetToSampleGuards,
    restoreGuards,
  };
}
