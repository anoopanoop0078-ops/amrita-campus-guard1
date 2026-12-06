import type { Language } from '../i18n/translations';
import { getTranslations } from '../i18n/translations';
import type { DutyCategory, DutyPoint, DutyPointInput, DutyStatus } from '../types/duty';
import type { Guard, GuardType } from '../types/guard';

export interface DutyPointRow {
  id: string;
  number: number;
  name: string;
  category: DutyCategory;
  status: DutyStatus;
  color: string;
  x: number;
  y: number;
  gps_lat: number | null;
  gps_lng: number | null;
  shift: string;
  notes: string;
  day_instructions: string;
  night_instructions: string;
  updated_at: string;
}

export interface GuardRow {
  id: string;
  name: string;
  phone: string | null;
  badge_number: string | null;
  type: GuardType;
  created_at: string;
  updated_at: string;
}

export interface SupabaseErrorLike {
  code?: string;
  message?: string;
  details?: string;
  hint?: string;
  status?: number;
}

function ensureIsoTimestamp(value?: string | null): string {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) {
      return value;
    }
  }
  return new Date().toISOString();
}

export function mapDutyPointRowToDomain(row: DutyPointRow): DutyPoint {
  return {
    id: row.id,
    number: row.number,
    name: row.name,
    category: row.category,
    status: row.status,
    color: row.color,
    x: Number(row.x),
    y: Number(row.y),
    gps: {
      lat: row.gps_lat !== null && row.gps_lat !== undefined ? Number(row.gps_lat) : null,
      lng: row.gps_lng !== null && row.gps_lng !== undefined ? Number(row.gps_lng) : null,
    },
    shift: row.shift || 'Day Shift',
    notes: row.notes ?? '',
    dayInstructions: row.day_instructions ?? '',
    nightInstructions: row.night_instructions ?? '',
    updatedAt: row.updated_at,
  };
}

export function mapDutyPointToInsertRow(point: DutyPoint): DutyPointRow {
  return {
    id: point.id,
    number: point.number,
    name: point.name,
    category: point.category,
    status: point.status,
    color: point.color,
    x: point.x,
    y: point.y,
    gps_lat: point.gps?.lat ?? null,
    gps_lng: point.gps?.lng ?? null,
    shift: point.shift || 'Day Shift',
    notes: point.notes ?? '',
    day_instructions: point.dayInstructions ?? '',
    night_instructions: point.nightInstructions ?? '',
    updated_at: ensureIsoTimestamp(point.updatedAt),
  };
}

export function mapDutyPointInputToUpdatePayload(
  updates: DutyPointInput,
  fallbackDayInstructions = '',
  fallbackNightInstructions = ''
): Omit<DutyPointRow, 'id' | 'updated_at'> {
  return {
    number: updates.number,
    name: updates.name.trim(),
    category: updates.category,
    status: updates.status,
    color: updates.color,
    x: updates.x,
    y: updates.y,
    gps_lat: updates.gps?.lat ?? null,
    gps_lng: updates.gps?.lng ?? null,
    shift: updates.shift.trim() || 'Day Shift',
    notes: updates.notes.trim(),
    day_instructions: updates.dayInstructions?.trim() ?? fallbackDayInstructions,
    night_instructions: updates.nightInstructions?.trim() ?? fallbackNightInstructions,
  };
}

export function mapGuardRowToDomain(row: GuardRow): Guard {
  return {
    id: row.id,
    name: row.name,
    phone: row.phone ?? undefined,
    badgeNumber: row.badge_number ?? undefined,
    type: row.type,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapGuardToInsertRow(guard: Guard): GuardRow {
  return {
    id: guard.id,
    name: guard.name,
    phone: guard.phone && guard.phone.trim() ? guard.phone.trim() : null,
    badge_number:
      guard.badgeNumber && guard.badgeNumber.trim() ? guard.badgeNumber.trim() : null,
    type: guard.type,
    created_at: ensureIsoTimestamp(guard.createdAt),
    updated_at: ensureIsoTimestamp(guard.updatedAt),
  };
}

export function serializeDutyPointsForRpc(points: DutyPoint[]) {
  return points.map((point) => ({
    id: point.id,
    number: point.number,
    name: point.name,
    category: point.category,
    status: point.status,
    color: point.color,
    x: point.x,
    y: point.y,
    gps: {
      lat: point.gps?.lat ?? null,
      lng: point.gps?.lng ?? null,
    },
    shift: point.shift && point.shift.trim() ? point.shift : 'Day Shift',
    notes: point.notes ?? '',
    dayInstructions: point.dayInstructions ?? '',
    nightInstructions: point.nightInstructions ?? '',
    updatedAt: ensureIsoTimestamp(point.updatedAt),
  }));
}

export function serializeGuardsForRpc(guards: Guard[]) {
  return guards.map((guard) => ({
    id: guard.id,
    name: guard.name,
    phone: guard.phone && guard.phone.trim() ? guard.phone.trim() : null,
    badgeNumber:
      guard.badgeNumber && guard.badgeNumber.trim() ? guard.badgeNumber.trim() : null,
    type: guard.type,
    createdAt: ensureIsoTimestamp(guard.createdAt),
    updatedAt: ensureIsoTimestamp(guard.updatedAt),
  }));
}

export function isMissingRpcError(error: unknown): boolean {
  const err = error as SupabaseErrorLike | null | undefined;
  const code = err?.code ?? '';
  const msg = (err?.message ?? '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    (msg.includes('function') && msg.includes('does not exist'))
  );
}

export function formatSupabaseWriteError(
  error: unknown,
  language: Language = 'en',
  context: 'duty_point' | 'guard' | 'restore' = 'duty_point'
): string {
  const t = getTranslations(language);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return t.supabaseOfflineWriteError;
  }

  const err = error as SupabaseErrorLike | null | undefined;
  const code = err?.code ?? '';
  const message = err?.message ?? '';
  const lower = message.toLowerCase();

  if (isMissingRpcError(error)) {
    return t.supabaseMissingRpcError;
  }

  if (
    code === '42501' ||
    lower.includes('row-level security') ||
    lower.includes('permission denied') ||
    lower.includes('admin authorization required') ||
    lower.includes('jwt')
  ) {
    return t.supabaseAdminRequiredError;
  }

  if (code === '23505') {
    if (context === 'duty_point') {
      return t.supabaseDuplicatePointError;
    }
    return t.supabaseDuplicateRecordError;
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network request failed') ||
    lower.includes('load failed')
  ) {
    return t.supabaseOfflineWriteError;
  }

  return message || t.supabaseGenericWriteError;
}
