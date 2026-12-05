export type GeolocationCaptureResult =
  | {
      ok: true;
      lat: number;
      lng: number;
      accuracy: number;
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Computes straight-line distance in meters between two lat/lng coordinates.
 */
export function calculateDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export interface LatLngPoint {
  lat: number;
  lng: number;
}

/**
 * Normalizes any angle in degrees into [0, 360).
 */
export function normalizeAngleDegrees(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

/**
 * Shortest signed angular difference from `fromDeg` to `toDeg` in [-180, 180].
 */
export function shortestAngleDelta(fromDeg: number, toDeg: number): number {
  return ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
}

/**
 * Computes initial compass bearing in degrees [0, 360) from point A to point B.
 */
export function calculateBearingDegrees(from: LatLngPoint, to: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return normalizeAngleDegrees(toDeg(Math.atan2(y, x)));
}

export interface RouteProgressAnalysis {
  /** Minimum perpendicular distance from user position to the route polyline (meters). */
  crossTrackMeters: number;
  /** Remaining distance along the route polyline from snapped position to destination (meters). */
  remainingMeters: number;
  /** Remaining path vertices starting from the snapped user position to destination. */
  remainingPath: LatLngPoint[];
  /** Tangent bearing of the matched route segment in degrees [0, 360). */
  segmentBearing: number;
}

/**
 * Projects a GPS coordinate onto a route polyline to determine off-route deviation,
 * remaining distance along the route, and trimmed forward path vertices.
 */
export function analyzeRouteProgress(
  point: LatLngPoint,
  path: LatLngPoint[]
): RouteProgressAnalysis | null {
  if (path.length === 0) return null;
  if (path.length === 1) {
    const dist = calculateDistanceMeters(point, path[0]);
    return {
      crossTrackMeters: dist,
      remainingMeters: dist,
      remainingPath: [point, path[0]],
      segmentBearing: calculateBearingDegrees(point, path[0]),
    };
  }

  // Local flat-earth meter projection around `point` (highly accurate within ~50 km)
  const metersPerDegLat = 111320;
  const metersPerDegLng = Math.max(
    1,
    111320 * Math.cos((point.lat * Math.PI) / 180)
  );
  const toXY = (p: LatLngPoint) => ({
    x: (p.lng - point.lng) * metersPerDegLng,
    y: (p.lat - point.lat) * metersPerDegLat,
  });

  // Precompute cumulative segment lengths from each vertex to the end
  const segmentLengths: number[] = new Array(path.length - 1);
  for (let i = 0; i < path.length - 1; i++) {
    segmentLengths[i] = calculateDistanceMeters(path[i], path[i + 1]);
  }
  const suffixDistance: number[] = new Array(path.length).fill(0);
  for (let i = path.length - 2; i >= 0; i--) {
    suffixDistance[i] = suffixDistance[i + 1] + segmentLengths[i];
  }

  let bestDistSq = Number.POSITIVE_INFINITY;
  let bestIndex = 0;
  let bestT = 0;
  let bestProj: LatLngPoint = path[0];

  for (let i = 0; i < path.length - 1; i++) {
    const a = toXY(path[i]);
    const b = toXY(path[i + 1]);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const lenSq = dx * dx + dy * dy;

    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / lenSq));
    }

    const px = a.x + t * dx;
    const py = a.y + t * dy;
    const distSq = px * px + py * py;

    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestIndex = i;
      bestT = t;
      bestProj = {
        lat: path[i].lat + t * (path[i + 1].lat - path[i].lat),
        lng: path[i].lng + t * (path[i + 1].lng - path[i].lng),
      };
    }
  }

  const remainingOnCurrentSeg = (1 - bestT) * segmentLengths[bestIndex];
  const remainingMeters = remainingOnCurrentSeg + suffixDistance[bestIndex + 1];
  const remainingPath: LatLngPoint[] = [
    bestProj,
    ...path.slice(bestIndex + 1),
  ];

  return {
    crossTrackMeters: Math.sqrt(bestDistSq),
    remainingMeters,
    remainingPath,
    segmentBearing: calculateBearingDegrees(path[bestIndex], path[bestIndex + 1]),
  };
}

import type { Language } from '../i18n/translations';

export type GpsErrorCode =
  | 'unsupported'
  | 'insecure_context'
  | 'permission_denied'
  | 'position_unavailable'
  | 'timeout'
  | 'unknown';

export interface FormattedGeolocationError {
  code: GpsErrorCode;
  isIframePolicy?: boolean;
  shortLabel: string;
  message: string;
}

export function formatGpsErrorByCode(
  code: GpsErrorCode,
  language: Language = 'en',
  isIframePolicy = false
): FormattedGeolocationError {
  if (language === 'ml') {
    switch (code) {
      case 'insecure_context':
        return {
          code,
          isIframePolicy,
          shortLabel: 'HTTPS ആവശ്യമാണ്',
          message:
            'GPS ഉപയോഗിക്കാൻ സുരക്ഷിതമായ HTTPS കണക്ഷൻ ആവശ്യമാണ്. HTTPS വഴി ആപ്പ് തുറക്കുക അല്ലെങ്കിൽ Latitude-ഉം Longitude-ഉം സ്വയം നൽകുക.',
        };
      case 'unsupported':
        return {
          code,
          isIframePolicy,
          shortLabel: 'GPS പിന്തുണയില്ല',
          message:
            'ഈ ബ്രൗസറിൽ Geolocation API (navigator.geolocation) ലഭ്യമല്ല.',
        };
      case 'permission_denied':
        if (isIframePolicy) {
          return {
            code,
            isIframePolicy: true,
            shortLabel: 'അനുമതി നിരസിച്ചു',
            message:
              'എംബഡഡ് പ്രിവ്യൂ ഫ്രെയിമിൽ (Permissions Policy) ലൊക്കേഷൻ അനുമതി നിരസിക്കപ്പെട്ടു. ലൈവ് GPS ട്രാക്ക് ചെയ്യാൻ ആപ്പ് URL നേരിട്ട് Chrome-ൽ തുറക്കുക.',
          };
        }
        return {
          code,
          isIframePolicy: false,
          shortLabel: 'അനുമതി നിരസിച്ചു',
          message:
            'ലൊക്കേഷൻ അനുമതി നിരസിച്ചു. ബ്രൗസർ ക്രമീകരണങ്ങളിൽ ഈ സൈറ്റിന് ലൊക്കേഷൻ അനുമതി നൽകുകയും ഉപകരണത്തിലെ Location ഓണാക്കുകയും ചെയ്യുക.',
        };
      case 'position_unavailable':
        return {
          code,
          isIframePolicy,
          shortLabel: 'GPS ലഭ്യമല്ല',
          message:
            'GPS സ്ഥാനം ലഭ്യമല്ല. ഉപകരണത്തിലെ Location ഓണാണെന്നും GPS അല്ലെങ്കിൽ നെറ്റ്‌വർക്ക് സിഗ്നൽ ഉണ്ടെന്നും ഉറപ്പാക്കുക.',
        };
      case 'timeout':
        return {
          code,
          isIframePolicy,
          shortLabel: 'GPS സമയം കഴിഞ്ഞു',
          message:
            'സ്ഥാനം ലഭിക്കുന്നതിന് മുമ്പ് GPS അഭ്യർത്ഥന സമയം കഴിഞ്ഞു. മികച്ച സിഗ്നലുള്ള സ്ഥലത്തേക്ക് മാറി വീണ്ടും ശ്രമിക്കുക.',
        };
      default:
        return {
          code: 'unknown',
          isIframePolicy,
          shortLabel: 'GPS പിശക്',
          message: 'ഈ ബ്രൗസറിൽ നിന്ന് GPS കോർഡിനേറ്റുകൾ ലഭിക്കാനായില്ല.',
        };
    }
  }

  switch (code) {
    case 'insecure_context':
      return {
        code,
        isIframePolicy,
        shortLabel: 'HTTPS Required',
        message:
          'GPS geolocation requires a secure HTTPS connection. Open the app over HTTPS or enter Latitude and Longitude manually.',
      };
    case 'unsupported':
      return {
        code,
        isIframePolicy,
        shortLabel: 'GPS Unsupported',
        message:
          'Browser Geolocation API (navigator.geolocation) is not available in this browser.',
      };
    case 'permission_denied':
      if (isIframePolicy) {
        return {
          code,
          isIframePolicy: true,
          shortLabel: 'Permission Denied',
          message:
            'Location permission denied by the embedded preview frame (Permissions Policy). Open the standalone App URL directly in Chrome to track live GPS.',
        };
      }
      return {
        code,
        isIframePolicy: false,
        shortLabel: 'Permission Denied',
        message:
          'Location permission denied. Enable Location access for this site in browser settings and turn on device Location.',
      };
    case 'position_unavailable':
      return {
        code,
        isIframePolicy,
        shortLabel: 'GPS Unavailable',
        message:
          'GPS position unavailable. Make sure device Location is turned on with GPS or network signal.',
      };
    case 'timeout':
      return {
        code,
        isIframePolicy,
        shortLabel: 'GPS Timeout',
        message:
          'GPS request timed out before a fix was received. Move to an area with clearer signal and try again.',
      };
    default:
      return {
        code: 'unknown',
        isIframePolicy,
        shortLabel: 'GPS Error',
        message: 'Unable to obtain GPS coordinates from this browser.',
      };
  }
}

export function checkGeolocationSupport(
  language: Language = 'en'
): FormattedGeolocationError | null {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return formatGpsErrorByCode('insecure_context', language);
  }

  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return formatGpsErrorByCode('unsupported', language);
  }

  return null;
}

export function formatGeolocationError(
  geoError: GeolocationPositionError,
  language: Language = 'en'
): FormattedGeolocationError {
  const msgLower = (geoError.message || '').toLowerCase();
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;
  const blockedByPolicy =
    msgLower.includes('permissions policy') ||
    msgLower.includes('feature policy') ||
    msgLower.includes('not been granted');

  if (geoError.code === geoError.PERMISSION_DENIED) {
    return formatGpsErrorByCode(
      'permission_denied',
      language,
      blockedByPolicy || isInIframe
    );
  }

  if (geoError.code === geoError.POSITION_UNAVAILABLE) {
    return formatGpsErrorByCode('position_unavailable', language);
  }

  if (geoError.code === geoError.TIMEOUT) {
    return formatGpsErrorByCode('timeout', language);
  }

  return formatGpsErrorByCode('unknown', language);
}

/**
 * Explicitly captures the device's current GPS coordinates via the browser
 * Geolocation API on direct user action (never automatically in background).
 */
export function requestCurrentDeviceGps(
  language: Language = 'en'
): Promise<GeolocationCaptureResult> {
  return new Promise((resolve) => {
    const supportError = checkGeolocationSupport(language);
    if (supportError) {
      resolve({ ok: false, error: supportError.message });
      return;
    }

    const onSuccess = (position: GeolocationPosition) => {
      resolve({
        ok: true,
        lat: Number(position.coords.latitude.toFixed(6)),
        lng: Number(position.coords.longitude.toFixed(6)),
        accuracy: Math.round(position.coords.accuracy),
      });
    };

    const onFinalError = (geoError: GeolocationPositionError) => {
      resolve({
        ok: false,
        error: formatGeolocationError(geoError, language).message,
      });
    };

    navigator.geolocation.getCurrentPosition(
      onSuccess,
      (firstError) => {
        if (
          firstError.code === firstError.POSITION_UNAVAILABLE ||
          firstError.code === firstError.TIMEOUT
        ) {
          navigator.geolocation.getCurrentPosition(onSuccess, onFinalError, {
            enableHighAccuracy: false,
            timeout: 10000,
            maximumAge: 30000,
          });
          return;
        }
        onFinalError(firstError);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  });
}
