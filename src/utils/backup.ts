import { DUTY_CATEGORIES, DUTY_STATUSES } from '../data/sampleDutyPoints';
import type { Language } from '../i18n/translations';
import { DutyPoint, MAX_DUTY_POINTS } from '../types/duty';
import { GUARD_TYPES, type Guard, type GuardType } from '../types/guard';

export interface DutyBackupPayload {
  app: 'AMRITA CAMPUS GUARD';
  schemaVersion: 1 | 2;
  storageKey: 'campus_guard_duty_points_v3';
  guardsStorageKey?: 'campus_guard_security_guards_v1';
  exportedAt: string;
  totalPoints: number;
  dutyPoints: DutyPoint[];
  totalGuards?: number;
  guards?: Guard[];
}

export type ValidationResult =
  | {
      ok: true;
      points: DutyPoint[];
      guards?: Guard[];
      exportedAt?: string;
    }
  | { ok: false; error: string };

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatBackupFilename(prefix = 'amrita-campus-guard-backup'): string {
  const now = new Date();
  const datePart = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const timePart = `${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
  return `${prefix}-${datePart}-${timePart}.json`;
}

export function buildBackupPayload(
  dutyPoints: DutyPoint[],
  guards?: Guard[]
): DutyBackupPayload {
  // Clone points so export never mutates in-memory state
  const clonedPoints: DutyPoint[] = dutyPoints.map((point) => ({
    ...point,
    gps: point.gps ? { ...point.gps } : { lat: null, lng: null },
  }));

  const clonedGuards: Guard[] | undefined = guards
    ? guards.map((g) => ({ ...g }))
    : undefined;

  return {
    app: 'AMRITA CAMPUS GUARD',
    schemaVersion: 2,
    storageKey: 'campus_guard_duty_points_v3',
    guardsStorageKey: 'campus_guard_security_guards_v1',
    exportedAt: new Date().toISOString(),
    totalPoints: clonedPoints.length,
    dutyPoints: clonedPoints,
    ...(clonedGuards
      ? { totalGuards: clonedGuards.length, guards: clonedGuards }
      : {}),
  };
}

export function downloadBackupJson(
  dutyPoints: DutyPoint[],
  guards?: Guard[],
  filenamePrefix = 'amrita-campus-guard-backup'
): { filename: string; count: number; guardsCount: number } {
  const payload = buildBackupPayload(dutyPoints, guards);
  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const filename = formatBackupFilename(filenamePrefix);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Delay object URL revocation for mobile browser download reliability
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1500);

  return {
    filename,
    count: payload.totalPoints,
    guardsCount: payload.totalGuards ?? 0,
  };
}

export function readFileAsText(
  file: File,
  language: Language = 'en'
): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () =>
      reject(
        new Error(
          language === 'ml'
            ? 'തിരഞ്ഞെടുത്ത ഫയൽ വായിക്കാനായില്ല.'
            : 'Unable to read the selected file.'
        )
      );
    reader.readAsText(file);
  });
}

export function validateImportedBackup(
  rawText: string,
  language: Language = 'en'
): ValidationResult {
  const isMl = language === 'ml';
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: isMl
        ? 'അസാധുവായ JSON ഫയൽ. സാധുവായ AMRITA CAMPUS GUARD ബാക്കപ്പ് JSON ഫയൽ തിരഞ്ഞെടുക്കുക.'
        : 'Invalid JSON file. Please select a valid AMRITA CAMPUS GUARD backup JSON file.',
    };
  }

  let candidateArray: unknown;
  let exportedAt: string | undefined;

  if (Array.isArray(parsed)) {
    candidateArray = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.dutyPoints)) {
      return {
        ok: false,
        error: isMl
          ? 'അസാധുവായ ബാക്കപ്പ് ഘടന: "dutyPoints" പട്ടിക കണ്ടെത്തിയില്ല.'
          : 'Invalid backup structure: missing "dutyPoints" array.',
      };
    }
    candidateArray = obj.dutyPoints;
    if (typeof obj.exportedAt === 'string') {
      exportedAt = obj.exportedAt;
    }
  } else {
    return {
      ok: false,
      error: isMl
        ? 'അസാധുവായ ബാക്കപ്പ് ഫോർമാറ്റ്. സാധുവായ JSON ബാക്കപ്പ് ഫയൽ തിരഞ്ഞെടുക്കുക.'
        : 'Invalid backup format. Expected a JSON backup object or array of duty points.',
    };
  }

  const rawPoints = candidateArray as unknown[];
  if (rawPoints.length === 0) {
    return {
      ok: false,
      error: isMl
        ? 'ബാക്കപ്പ് ഫയലിൽ ഡ്യൂട്ടി പോയിന്റുകൾ ഒന്നുമില്ല. കുറഞ്ഞത് 1 ഡ്യൂട്ടി പോയിന്റെങ്കിലും ആവശ്യമാണ്.'
        : 'Backup file contains 0 duty points. At least 1 duty point is required.',
    };
  }
  if (rawPoints.length > MAX_DUTY_POINTS) {
    return {
      ok: false,
      error: isMl
        ? `ബാക്കപ്പിൽ പരമാവധി പരിധിയായ ${MAX_DUTY_POINTS} ഡ്യൂട്ടി പോയിന്റുകളിൽ കൂടുതലുണ്ട്.`
        : `Backup exceeds the maximum capacity of ${MAX_DUTY_POINTS} duty points.`,
    };
  }

  const seenIds = new Set<string>();
  const seenNumbers = new Set<number>();
  const validatedPoints: DutyPoint[] = [];

  for (let i = 0; i < rawPoints.length; i++) {
    const item = rawPoints[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return {
        ok: false,
        error: isMl
          ? `#${i + 1}-ാമത്തെ എൻട്രി സാധുവായ ഡ്യൂട്ടി പോയിന്റ് അല്ല.`
          : `Entry #${i + 1} is not a valid duty point object.`,
      };
    }

    const p = item as Record<string, unknown>;

    if (typeof p.id !== 'string' || !p.id.trim()) {
      return {
        ok: false,
        error: isMl
          ? `#${i + 1}-ാമത്തെ എൻട്രിയിൽ സാധുവായ പോയിന്റ് ID ഇല്ല.`
          : `Entry #${i + 1} is missing a valid point ID.`,
      };
    }
    if (seenIds.has(p.id)) {
      return {
        ok: false,
        error: isMl
          ? `ബാക്കപ്പിൽ "${p.id}" എന്ന പോയിന്റ് ID ആവർത്തിക്കുന്നു.`
          : `Duplicate duty point ID "${p.id}" found in backup.`,
      };
    }
    seenIds.add(p.id);

    if (
      typeof p.number !== 'number' ||
      !Number.isInteger(p.number) ||
      p.number < 1 ||
      p.number > MAX_DUTY_POINTS
    ) {
      return {
        ok: false,
        error: isMl
          ? `#${i + 1}-ാമത്തെ എൻട്രിക്ക് അസാധുവായ ഡ്യൂട്ടി നമ്പറാണ് (1–${MAX_DUTY_POINTS} ആയിരിക്കണം).`
          : `Entry #${i + 1} has an invalid duty number (must be 1–${MAX_DUTY_POINTS}).`,
      };
    }
    if (seenNumbers.has(p.number)) {
      return {
        ok: false,
        error: isMl
          ? `ബാക്കപ്പിൽ ഡ്യൂട്ടി പോയിന്റ് നമ്പർ #${p.number} ആവർത്തിക്കുന്നു.`
          : `Duplicate duty point number #${p.number} found in backup.`,
      };
    }
    seenNumbers.add(p.number);

    if (typeof p.name !== 'string' || !p.name.trim()) {
      return {
        ok: false,
        error: isMl
          ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number}-ന് സ്ഥലത്തിന്റെ പേര് നൽകിയിട്ടില്ല.`
          : `Duty point #${p.number} is missing a location name.`,
      };
    }

    if (
      typeof p.category !== 'string' ||
      !DUTY_CATEGORIES.includes(p.category as DutyPoint['category'])
    ) {
      return {
        ok: false,
        error: isMl
          ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number} ("${p.name}")-ന് അസാധുവായ വിഭാഗമാണ്.`
          : `Duty point #${p.number} ("${p.name}") has an invalid category.`,
      };
    }

    if (
      typeof p.status !== 'string' ||
      !DUTY_STATUSES.includes(p.status as DutyPoint['status'])
    ) {
      return {
        ok: false,
        error: isMl
          ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number} ("${p.name}")-ന് അസാധുവായ നിലയാണ്.`
          : `Duty point #${p.number} ("${p.name}") has an invalid status.`,
      };
    }

    if (typeof p.color !== 'string' || !p.color.trim()) {
      return {
        ok: false,
        error: isMl
          ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number} ("${p.name}")-ന് മാർക്കർ നിറം നൽകിയിട്ടില്ല.`
          : `Duty point #${p.number} ("${p.name}") is missing a marker color.`,
      };
    }

    if (
      typeof p.x !== 'number' ||
      !Number.isFinite(p.x) ||
      p.x < 0 ||
      p.x > 100 ||
      typeof p.y !== 'number' ||
      !Number.isFinite(p.y) ||
      p.y < 0 ||
      p.y > 100
    ) {
      return {
        ok: false,
        error: isMl
          ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number} ("${p.name}")-ന് അസാധുവായ മാപ്പ് കോർഡിനേറ്റുകളാണ്.`
          : `Duty point #${p.number} ("${p.name}") has invalid map coordinates (x/y must be 0–100).`,
      };
    }

    let normalizedGps: { lat: number | null; lng: number | null } = { lat: null, lng: null };
    if (p.gps !== undefined && p.gps !== null) {
      if (typeof p.gps !== 'object' || Array.isArray(p.gps)) {
        return {
          ok: false,
          error: isMl
            ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number} ("${p.name}")-ലെ GPS കോർഡിനേറ്റുകൾ അസാധുവാണ്.`
            : `Duty point #${p.number} ("${p.name}") has malformed GPS coordinates.`,
        };
      }
      const gpsObj = p.gps as Record<string, unknown>;
      const lat = gpsObj.lat ?? null;
      const lng = gpsObj.lng ?? null;
      if (
        lat !== null &&
        (typeof lat !== 'number' || !Number.isFinite(lat) || Math.abs(lat) > 90)
      ) {
        return {
          ok: false,
          error: isMl
            ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number} ("${p.name}")-ൽ അസാധുവായ GPS അക്ഷാംശം (Latitude) ആണ്.`
            : `Duty point #${p.number} ("${p.name}") has an invalid GPS latitude.`,
        };
      }
      if (
        lng !== null &&
        (typeof lng !== 'number' || !Number.isFinite(lng) || Math.abs(lng) > 180)
      ) {
        return {
          ok: false,
          error: isMl
            ? `ഡ്യൂട്ടി പോയിന്റ് #${p.number} ("${p.name}")-ൽ അസാധുവായ GPS രേഖാംശം (Longitude) ആണ്.`
            : `Duty point #${p.number} ("${p.name}") has an invalid GPS longitude.`,
        };
      }
      normalizedGps = {
        lat: typeof lat === "number" ? lat : null,
        lng: typeof lng === "number" ? lng : null,
      };
    }

    const shift = typeof p.shift === 'string' && p.shift.trim() ? p.shift : 'Day Shift';
    const notes = typeof p.notes === 'string' ? p.notes : '';
    const dayInstructions =
      typeof p.dayInstructions === 'string' ? p.dayInstructions : undefined;
    const nightInstructions =
      typeof p.nightInstructions === 'string' ? p.nightInstructions : undefined;
    const updatedAt =
      typeof p.updatedAt === 'string' && p.updatedAt.trim()
        ? p.updatedAt
        : new Date().toISOString();

    validatedPoints.push({
      id: p.id,
      number: p.number,
      name: p.name.trim(),
      category: p.category as DutyPoint['category'],
      status: p.status as DutyPoint['status'],
      color: p.color,
      x: p.x,
      y: p.y,
      gps: normalizedGps,
      shift,
      notes,
      ...(dayInstructions !== undefined ? { dayInstructions } : {}),
      ...(nightInstructions !== undefined ? { nightInstructions } : {}),
      updatedAt,
    });
  }

  let validatedGuards: Guard[] | undefined;
  if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as Record<string, unknown>).guards)
  ) {
    const rawGuards = (parsed as Record<string, unknown>).guards as unknown[];
    const parsedGuards: Guard[] = [];
    for (let i = 0; i < rawGuards.length; i++) {
      const item = rawGuards[i];
      if (item && typeof item === 'object' && !Array.isArray(item)) {
        const g = item as Record<string, unknown>;
        if (typeof g.name === 'string' && g.name.trim()) {
          const guardType: GuardType =
            typeof g.type === 'string' && GUARD_TYPES.includes(g.type as GuardType)
              ? (g.type as GuardType)
              : i < 20
                ? 'HR'
                : i < 40
                  ? 'DW'
                  : 'AGENCY';

          parsedGuards.push({
            id:
              typeof g.id === 'string' && g.id.trim()
                ? g.id
                : `guard-${Date.now()}-${i + 1}`,
            name: g.name.trim(),
            phone:
              typeof g.phone === 'string' && g.phone.trim()
                ? g.phone.trim()
                : undefined,
            badgeNumber:
              typeof g.badgeNumber === 'string' && g.badgeNumber.trim()
                ? g.badgeNumber.trim()
                : undefined,
            type: guardType,
            createdAt:
              typeof g.createdAt === 'string'
                ? g.createdAt
                : new Date().toISOString(),
            updatedAt:
              typeof g.updatedAt === 'string'
                ? g.updatedAt
                : new Date().toISOString(),
          });
        }
      }
    }
    if (parsedGuards.length > 0) {
      validatedGuards = parsedGuards;
    }
  }

  return { ok: true, points: validatedPoints, guards: validatedGuards, exportedAt };
}
