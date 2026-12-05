import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  ColorScheme,
  InfoWindow,
  Map as GoogleMap,
  type MapCameraChangedEvent,
  type MapMouseEvent,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Crosshair,
  Footprints,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Pencil,
  Plus,
  RotateCcw,
  Route as RouteIcon,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { getMarkerTextColor } from '../data/sampleDutyPoints';
import {
  type Language,
  type TranslationBundle,
  formatDistanceLabel,
  formatDurationLabel,
  translateCategory,
  translateStatus,
} from '../i18n/translations';
import { type DutyPoint, hasValidGps } from '../types/duty';
import {
  type GpsErrorCode,
  type LatLngPoint,
  analyzeRouteProgress,
  calculateBearingDegrees,
  calculateDistanceMeters,
  checkGeolocationSupport,
  formatGeolocationError,
  formatGpsErrorByCode,
  normalizeAngleDegrees,
  shortestAngleDelta,
} from '../utils/geolocation';

const CAMPUS_MAP_ID = 'amrita-campus-road-map';
const DEFAULT_FALLBACK_CENTER = { lat: 20.5937, lng: 78.9629 };
const DEFAULT_FALLBACK_ZOOM = 5;
const DETAIL_ZOOM = 17;
const NAV_WALK_ZOOM = 18.5;
const NAV_DRIVE_ZOOM = 17.5;
const MIN_MAP_ZOOM = 2;
const MAX_MAP_ZOOM = 21;
const ROUTE_REROUTE_COOLDOWN_MS = 10000;
const ARRIVAL_RADIUS_METERS = 20;

type RouteTravelMode = 'WALKING' | 'DRIVING';
type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;
type RouteErrorState =
  | { kind: 'gps_unavailable' }
  | { kind: 'point_gps_pending'; number: number; name: string }
  | { kind: 'invalid_dest' }
  | { kind: 'not_found' }
  | { kind: 'quota' }
  | { kind: 'zero_results' }
  | { kind: 'generic' };

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
  path: LatLngPoint[];
}

interface LiveNavigationProgress {
  remainingMeters: number;
  remainingMillis: number;
  etaTimestamp: number;
  crossTrackMeters: number;
}

function formatRouteDistance(meters: number, language: Language): string {
  return formatDistanceLabel(meters, language);
}

function formatRouteDuration(millis: number, language: Language): string {
  return formatDurationLabel(millis, language);
}

function formatEtaClock(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function getGpsSignalInfo(
  gpsStatus: 'locating' | 'active' | 'error',
  accuracy: number | null,
  t: TranslationBundle
): { label: string; tone: 'emerald' | 'blue' | 'amber' | 'rose' | 'slate' } {
  if (gpsStatus === 'error') {
    return { label: t.gpsLostLabel, tone: 'rose' };
  }
  if (gpsStatus === 'locating' || accuracy == null) {
    return { label: t.acquiringGpsLabel, tone: 'blue' };
  }
  if (accuracy <= 15) {
    return { label: t.gpsStrongLabel(accuracy), tone: 'emerald' };
  }
  if (accuracy <= 35) {
    return { label: t.gpsGoodLabel(accuracy), tone: 'blue' };
  }
  return { label: t.gpsWeakLabel(accuracy), tone: 'amber' };
}

export interface PickedMapCoords {
  lat: number;
  lng: number;
}

interface UserLocationState {
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
  speed: number | null;
  updatedAt: number;
}

interface CampusSatelliteMapProps {
  dutyPoints: DutyPoint[];
  selectedPointId: string | null;
  onSelectPoint: (id: string | null) => void;
  onEditPoint: (point: DutyPoint) => void;
  onQuickPickGps?: (point: DutyPoint) => void;
  focusRequest?: { pointId: string; timestamp: number } | null;
  isPickingLocation?: boolean;
  pickingLabel?: string;
  pickedGps?: { lat: number | null; lng: number | null } | null;
  onPickLocation?: (coords: PickedMapCoords) => void;
  onCancelPicking?: () => void;
  isNavigating?: boolean;
  onNavigationModeChange?: (navigating: boolean) => void;
}

interface DutyPointMarkerProps {
  point: DutyPoint;
  isSelected: boolean;
  isSearchHighlighted: boolean;
  isDimmed: boolean;
  showLabel: boolean;
  zIndex: number;
  onRegisterMarker: (
    id: string,
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
  onMarkerClick: (
    point: DutyPoint,
    marker: google.maps.marker.AdvancedMarkerElement | null
  ) => void;
}

function DutyPointMarker({
  point,
  isSelected,
  isSearchHighlighted,
  isDimmed,
  showLabel,
  zIndex,
  onRegisterMarker,
  onMarkerClick,
}: DutyPointMarkerProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const textColor = getMarkerTextColor(point.color);

  useEffect(() => {
    onRegisterMarker(point.id, marker);
    return () => {
      onRegisterMarker(point.id, null);
    };
  }, [point.id, marker, onRegisterMarker]);

  if (!hasValidGps(point.gps)) return null;

  return (
    <AdvancedMarker
      ref={markerRef}
      position={{ lat: point.gps!.lat!, lng: point.gps!.lng! }}
      zIndex={zIndex}
      title={`${point.number}. ${point.name}`}
      onClick={() => onMarkerClick(point, marker)}
    >
      <div
        className={`relative flex flex-col items-center cursor-pointer transition-opacity duration-150 ${
          isDimmed ? 'opacity-40' : 'opacity-100'
        }`}
      >
        {(isSelected || showLabel || isSearchHighlighted) && (
          <span
            className={`mb-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shadow-xl border pointer-events-none ${
              isSelected
                ? 'bg-[#0B0F17]/95 text-white border-sky-400'
                : 'bg-[#0B0F17]/90 text-slate-100 border-slate-700/90'
            }`}
          >
            <span className="font-mono opacity-75 mr-1">{point.number}.</span>
            {point.name}
          </span>
        )}

        <span
          className={`flex items-center justify-center rounded-full font-mono font-bold text-xs tabular-nums transition-transform duration-150 ${
            isSelected ? 'w-10 h-10 ring-3 ring-white scale-110' : 'w-8 h-8 ring-2 ring-[#0B0F17]'
          }`}
          style={{
            backgroundColor: point.color,
            color: textColor,
            boxShadow: isSelected
              ? '0 0 0 4px rgba(56, 189, 248, 0.4), 0 8px 20px rgba(0,0,0,0.65)'
              : '0 4px 12px rgba(0,0,0,0.6)',
          }}
        >
          {point.number}
        </span>
      </div>
    </AdvancedMarker>
  );
}

interface UserLocationMarkerProps {
  location: UserLocationState;
  mapHeading: number;
  navigating: boolean;
  onClick: (marker: google.maps.marker.AdvancedMarkerElement | null) => void;
}

function UserLocationMarker({
  location,
  mapHeading,
  navigating,
  onClick,
}: UserLocationMarkerProps) {
  const { t } = useLanguage();
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [displayPos, setDisplayPos] = useState<LatLngPoint>({
    lat: location.lat,
    lng: location.lng,
  });
  const displayPosRef = useRef<LatLngPoint>({
    lat: location.lat,
    lng: location.lng,
  });

  // Smoothly animate marker position between consecutive GPS fixes
  useEffect(() => {
    const startPos = displayPosRef.current;
    const targetPos = { lat: location.lat, lng: location.lng };
    const jumpMeters = calculateDistanceMeters(startPos, targetPos);

    if (jumpMeters < 0.2 || jumpMeters > 300) {
      displayPosRef.current = targetPos;
      setDisplayPos(targetPos);
      return;
    }

    let rafId = 0;
    const durationMs = 450;
    const startTime = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = {
        lat: startPos.lat + (targetPos.lat - startPos.lat) * eased,
        lng: startPos.lng + (targetPos.lng - startPos.lng) * eased,
      };
      displayPosRef.current = next;
      setDisplayPos(next);
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [location.lat, location.lng]);

  const hasHeading = location.heading != null && Number.isFinite(location.heading);
  const arrowRotation = hasHeading
    ? normalizeAngleDegrees(location.heading! - mapHeading)
    : 0;

  return (
    <AdvancedMarker
      ref={markerRef}
      position={displayPos}
      zIndex={2000}
      title={t.yourCurrentGpsTitle(location.accuracy)}
      onClick={() => onClick(marker)}
    >
      <div
        className="relative flex items-center justify-center w-11 h-11 cursor-pointer"
        aria-label={t.yourCurrentGpsAria}
      >
        {hasHeading ? (
          <div
            className="relative flex items-center justify-center w-11 h-11 transition-transform duration-200 ease-out"
            style={{ transform: `rotate(${arrowRotation}deg)` }}
          >
            {/* Directional forward sight cone */}
            <svg
              viewBox="0 0 44 44"
              className="absolute inset-0 w-11 h-11 pointer-events-none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="navConeGrad" x1="0%" y1="100%" x2="0%" y2="0%">
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#60A5FA" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M22 22 L11 3 Q22 0 33 3 Z" fill="url(#navConeGrad)" />
            </svg>
            {/* Crisp directional navigation puck */}
            <div className="relative w-6 h-6 rounded-full bg-[#2563EB] border-[2.5px] border-white shadow-[0_3px_12px_rgba(37,99,235,0.85)] flex items-center justify-center">
              <svg
                viewBox="0 0 16 16"
                className="w-3.5 h-3.5 text-white"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M8 2L13 13L8 10.5L3 13L8 2Z" />
              </svg>
            </div>
          </div>
        ) : (
          <>
            <span
              className={`absolute rounded-full bg-blue-500/35 animate-ping ${
                navigating ? 'w-8 h-8' : 'w-7 h-7'
              }`}
            />
            <span className="absolute w-6 h-6 rounded-full bg-blue-500/25 border border-blue-400/50" />
            <span className="relative w-4 h-4 rounded-full bg-[#2563EB] border-[2.5px] border-white shadow-[0_2px_8px_rgba(37,99,235,0.75)]" />
          </>
        )}
      </div>
    </AdvancedMarker>
  );
}

interface CampusRouteOverlayProps {
  active: boolean;
  isNavigating: boolean;
  hasArrived: boolean;
  remainingPath: LatLngPoint[] | null;
  originLat: number | null;
  originLng: number | null;
  destLat: number | null;
  destLng: number | null;
  travelMode: RouteTravelMode;
  fitTrigger: number;
  onLoadingChange: (loading: boolean) => void;
  onRouteResult: (summary: RouteSummary | null, error: RouteErrorState | null) => void;
}

/**
 * Computes and renders the live route polyline via the modern Routes API
 * (`Route.computeRoutes` + `createPolylines()`), replacing legacy `DirectionsService`.
 * Docs: https://developers.google.com/maps/documentation/javascript/routes?utm_campaign=gmp_mcp_codeassist_v1_aistudio
 */
function CampusRouteOverlay({
  active,
  isNavigating,
  hasArrived,
  remainingPath,
  originLat,
  originLng,
  destLat,
  destLng,
  travelMode,
  fitTrigger,
  onLoadingChange,
  onRouteResult,
}: CampusRouteOverlayProps) {
  const map = useMap(CAMPUS_MAP_ID);
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const fullPathRef = useRef<LatLngPoint[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const lastFittedTriggerRef = useRef<number>(0);
  const lastViewportRef = useRef<google.maps.LatLngBounds | null>(null);

  const onLoadingChangeRef = useRef(onLoadingChange);
  const onRouteResultRef = useRef(onRouteResult);
  onLoadingChangeRef.current = onLoadingChange;
  onRouteResultRef.current = onRouteResult;

  useEffect(() => {
    if (
      !active ||
      originLat == null ||
      originLng == null ||
      destLat == null ||
      destLng == null
    ) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      fullPathRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      lastViewportRef.current = null;
      onLoadingChangeRef.current(false);
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      onLoadingChangeRef.current(false);
      return;
    }

    const fitPadding = isNavigating
      ? { top: 96, right: 64, bottom: 185, left: 24 }
      : { top: 120, right: 76, bottom: 220, left: 24 };

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
        p.setOptions({
          strokeColor: '#3B82F6',
          strokeOpacity: hasArrived ? 0.35 : 0.98,
          strokeWeight: isNavigating ? 7 : 6,
        });
      });
      if (fitTrigger > lastFittedTriggerRef.current && lastViewportRef.current) {
        lastFittedTriggerRef.current = fitTrigger;
        map.fitBounds(lastViewportRef.current, fitPadding);
      }
      onLoadingChangeRef.current(false);
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      fullPathRef.current = [];
      lastFetchedKeyRef.current = null;
      lastViewportRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onLoadingChangeRef.current(true);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);

        if (!routes || routes.length === 0) {
          onRouteResultRef.current(null, { kind: 'not_found' });
          return;
        }

        const primaryRoute = routes[0];
        const extractedPath: LatLngPoint[] = (primaryRoute.path ?? []).map((pt) => ({
          lat: pt.lat,
          lng: pt.lng,
        }));
        fullPathRef.current = extractedPath;

        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#3B82F6',
            strokeOpacity: 0.98,
            strokeWeight: isNavigating ? 7 : 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          lastViewportRef.current = primaryRoute.viewport;
          // In live navigation mode, only fitBounds when user explicitly taps Fit Route
          if (!isNavigating && fitTrigger !== lastFittedTriggerRef.current) {
            lastFittedTriggerRef.current = fitTrigger;
            map.fitBounds(primaryRoute.viewport, fitPadding);
          } else if (isNavigating && fitTrigger > lastFittedTriggerRef.current && fitTrigger > 1) {
            lastFittedTriggerRef.current = fitTrigger;
            map.fitBounds(primaryRoute.viewport, fitPadding);
          }
        }

        onRouteResultRef.current(
          {
            distanceMeters: primaryRoute.distanceMeters ?? 0,
            durationMillis: primaryRoute.durationMillis ?? 0,
            path: extractedPath,
          },
          null
        );
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingChangeRef.current(false);

        const errMsg = err instanceof Error ? err.message : String(err);
        const upperMsg = errMsg.toUpperCase();
        if (
          upperMsg.includes('429') ||
          upperMsg.includes('RESOURCE_EXHAUSTED') ||
          upperMsg.includes('OVER_QUERY_LIMIT')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          onRouteResultRef.current(null, { kind: 'quota' });
          return;
        }

        if (upperMsg.includes('ZERO_RESULTS') || upperMsg.includes('NOT_FOUND')) {
          onRouteResultRef.current(null, { kind: 'zero_results' });
          return;
        }

        console.error('Error computing route:', err);
        onRouteResultRef.current(null, { kind: 'generic' });
      });

    return () => {
      cancelled = true;
    };
  }, [
    routesLib,
    map,
    active,
    isNavigating,
    hasArrived,
    originLat,
    originLng,
    destLat,
    destLng,
    travelMode,
    fitTrigger,
  ]);

  // Continuously update remaining polyline path ahead of the user without re-querying API
  useEffect(() => {
    if (!active || polylinesRef.current.length === 0) return;

    if (hasArrived) {
      polylinesRef.current.forEach((p) => p.setOptions({ strokeOpacity: 0.25 }));
      return;
    }

    if (
      isNavigating &&
      remainingPath &&
      remainingPath.length >= 2 &&
      polylinesRef.current.length === 1
    ) {
      polylinesRef.current[0].setPath(remainingPath);
      polylinesRef.current[0].setOptions({ strokeOpacity: 0.98 });
    } else if (fullPathRef.current.length >= 2 && polylinesRef.current.length === 1) {
      polylinesRef.current[0].setPath(fullPathRef.current);
      polylinesRef.current[0].setOptions({ strokeOpacity: 0.98 });
    }
  }, [active, isNavigating, hasArrived, remainingPath]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function CampusRoadMapInner({
  dutyPoints,
  selectedPointId,
  onSelectPoint,
  onEditPoint,
  onQuickPickGps,
  focusRequest,
  isPickingLocation = false,
  pickingLabel,
  pickedGps,
  onPickLocation,
  onCancelPicking,
  isNavigating: isNavigatingProp,
  onNavigationModeChange,
}: CampusSatelliteMapProps) {
  const { language, t } = useLanguage();
  const map = useMap(CAMPUS_MAP_ID);
  const [showAllLabels, setShowAllLabels] = useState(false);
  const [mapSearch, setMapSearch] = useState('');
  const [showPendingTray, setShowPendingTray] = useState(false);
  const [internalNavigating, setInternalNavigating] = useState(false);

  const navigating = isNavigatingProp ?? internalNavigating;
  const setNavigating = useCallback(
    (next: boolean) => {
      setInternalNavigating(next);
      onNavigationModeChange?.(next);
    },
    [onNavigationModeChange]
  );

  // Active InfoWindow tracking
  const markerInstancesRef = useRef<
    Record<string, google.maps.marker.AdvancedMarkerElement | null>
  >({});
  const [infoWindowPointId, setInfoWindowPointId] = useState<string | null>(null);
  const [userInfoOpen, setUserInfoOpen] = useState(false);
  const [userMarkerAnchor, setUserMarkerAnchor] =
    useState<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [markerRenderTick, setMarkerRenderTick] = useState(0);

  // User live GPS state (continuous watchPosition tracking)
  const [userLocation, setUserLocation] = useState<UserLocationState | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'locating' | 'active' | 'error'>('locating');
  const [gpsErrorState, setGpsErrorState] = useState<{
    code: GpsErrorCode;
    isIframePolicy?: boolean;
  } | null>(null);
  const [geoNoticeDismissed, setGeoNoticeDismissed] = useState(false);
  const [watchSession, setWatchSession] = useState(0);
  const centerOnNextFixRef = useRef(false);
  const watchIdRef = useRef<number | null>(null);
  const useFallbackAccuracyRef = useRef(false);

  // Route & live navigation state
  const [routePanelOpen, setRoutePanelOpen] = useState(false);
  const [routeEnabled, setRouteEnabled] = useState(false);
  const [routeDestId, setRouteDestId] = useState<string | null>(null);
  const [travelMode, setTravelMode] = useState<RouteTravelMode>('WALKING');
  const [routeOrigin, setRouteOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [routeFitTrigger, setRouteFitTrigger] = useState(0);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeErrorState, setRouteErrorState] = useState<RouteErrorState | null>(null);

  // Real-time live navigation state
  const [followUser, setFollowUser] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [mapHeading, setMapHeading] = useState(0);
  const [hasArrived, setHasArrived] = useState(false);
  const [isRerouting, setIsRerouting] = useState(false);
  const [liveProgress, setLiveProgress] = useState<LiveNavigationProgress | null>(null);
  const [liveRemainingPath, setLiveRemainingPath] = useState<LatLngPoint[] | null>(null);

  const lastReliableFixRef = useRef<{
    lat: number;
    lng: number;
    heading: number | null;
    updatedAt: number;
  } | null>(null);
  const currentMapHeadingRef = useRef(0);
  const initialNavCameraAppliedRef = useRef(false);
  const offRouteCountRef = useRef(0);
  const lastRerouteAtRef = useRef(0);

  // Notify Google Maps to resize cleanly when entering/exiting Full-Screen Navigation Mode
  useEffect(() => {
    if (!map) return;
    const rafId = window.requestAnimationFrame(() => {
      google.maps.event.trigger(map, 'resize');
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [map, navigating]);

  // Camera zoom tracking
  const gpsPoints = useMemo(
    () => dutyPoints.filter((p) => hasValidGps(p.gps)),
    [dutyPoints]
  );
  const pendingGpsPoints = useMemo(
    () => dutyPoints.filter((p) => !hasValidGps(p.gps)),
    [dutyPoints]
  );

  const initialCamera = useMemo(() => {
    const targetId = focusRequest?.pointId ?? selectedPointId;
    if (targetId) {
      const targetPoint = dutyPoints.find((p) => p.id === targetId);
      if (targetPoint && hasValidGps(targetPoint.gps)) {
        return {
          center: { lat: targetPoint.gps!.lat!, lng: targetPoint.gps!.lng! },
          zoom: DETAIL_ZOOM,
        };
      }
    }
    if (gpsPoints.length > 0) {
      return {
        center: { lat: gpsPoints[0].gps!.lat!, lng: gpsPoints[0].gps!.lng! },
        zoom: DETAIL_ZOOM,
      };
    }
    return {
      center: DEFAULT_FALLBACK_CENTER,
      zoom: DEFAULT_FALLBACK_ZOOM,
    };
    // Intentionally computed on initial mount so edits don't reset uncontrolled camera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [currentZoom, setCurrentZoom] = useState<number>(initialCamera.zoom);
  const didInitialFitRef = useRef(false);
  const dutyPointsRef = useRef(dutyPoints);
  dutyPointsRef.current = dutyPoints;
  const mapRef = useRef<google.maps.Map | null>(null);
  mapRef.current = map;

  const registerMarker = useCallback(
    (id: string, marker: google.maps.marker.AdvancedMarkerElement | null) => {
      if (marker) {
        markerInstancesRef.current[id] = marker;
      } else {
        delete markerInstancesRef.current[id];
      }
      setMarkerRenderTick((n) => n + 1);
    },
    []
  );

  const fitAllGpsPoints = useCallback(() => {
    if (!map) return;
    const valid = dutyPointsRef.current.filter((p) => hasValidGps(p.gps));
    if (valid.length >= 2) {
      const bounds = new google.maps.LatLngBounds();
      valid.forEach((p) => {
        bounds.extend({ lat: p.gps!.lat!, lng: p.gps!.lng! });
      });
      if (userLocation) {
        bounds.extend({ lat: userLocation.lat, lng: userLocation.lng });
      }
      map.fitBounds(bounds, { top: 80, right: 72, bottom: 160, left: 24 });
      return;
    }
    if (valid.length === 1) {
      map.panTo({ lat: valid[0].gps!.lat!, lng: valid[0].gps!.lng! });
      map.setZoom(DETAIL_ZOOM);
      return;
    }
    if (userLocation) {
      map.panTo({ lat: userLocation.lat, lng: userLocation.lng });
      map.setZoom(DETAIL_ZOOM);
      return;
    }
    map.panTo(DEFAULT_FALLBACK_CENTER);
    map.setZoom(DEFAULT_FALLBACK_ZOOM);
  }, [map, userLocation]);

  // Fit bounds once on initial load when multiple GPS points exist
  useEffect(() => {
    if (!map || didInitialFitRef.current) return;
    didInitialFitRef.current = true;
    if (!focusRequest && gpsPoints.length >= 2) {
      fitAllGpsPoints();
    }
  }, [map, focusRequest, gpsPoints.length, fitAllGpsPoints]);

  const centerOnGpsPoint = useCallback(
    (point: DutyPoint, targetZoom = DETAIL_ZOOM) => {
      if (!map || !hasValidGps(point.gps)) return;
      map.panTo({ lat: point.gps!.lat!, lng: point.gps!.lng! });
      const existingZoom = map.getZoom() ?? DEFAULT_FALLBACK_ZOOM;
      if (existingZoom < targetZoom) {
        map.setZoom(targetZoom);
      }
    },
    [map]
  );

  // Respond to external focus requests (e.g., from Home, Duty List, or after saving GPS)
  useEffect(() => {
    if (!focusRequest) return;
    const target = dutyPointsRef.current.find((p) => p.id === focusRequest.pointId);
    if (!target) return;

    if (hasValidGps(target.gps)) {
      centerOnGpsPoint(target, DETAIL_ZOOM);
      setInfoWindowPointId(target.id);
      setUserInfoOpen(false);
    } else {
      setInfoWindowPointId(null);
    }
  }, [focusRequest, centerOnGpsPoint]);

  const selectedPoint = useMemo(
    () => dutyPoints.find((p) => p.id === selectedPointId) ?? null,
    [dutyPoints, selectedPointId]
  );

  const selectedIndex = useMemo(
    () => (selectedPoint ? dutyPoints.findIndex((p) => p.id === selectedPoint.id) : -1),
    [dutyPoints, selectedPoint]
  );

  const infoWindowPoint = useMemo(() => {
    if (!infoWindowPointId) return null;
    const found = dutyPoints.find((p) => p.id === infoWindowPointId);
    return found && hasValidGps(found.gps) ? found : null;
  }, [dutyPoints, infoWindowPointId]);

  const infoWindowAnchor = useMemo(() => {
    if (!infoWindowPoint) return null;
    void markerRenderTick;
    return markerInstancesRef.current[infoWindowPoint.id] ?? null;
  }, [infoWindowPoint, markerRenderTick]);

  const searchMatches = useMemo(() => {
    const q = mapSearch.trim().toLowerCase();
    if (!q) return [];
    return dutyPoints.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        String(p.number) === q ||
        `#${p.number}`.includes(q) ||
        p.category.toLowerCase().includes(q)
    );
  }, [dutyPoints, mapSearch]);

  const matchingIds = useMemo(
    () => new Set(searchMatches.map((m) => m.id)),
    [searchMatches]
  );

  const handleZoomChanged = (ev: MapCameraChangedEvent) => {
    if (typeof ev.detail?.zoom === 'number') {
      setCurrentZoom(Math.round(ev.detail.zoom));
    }
  };

  const handleHeadingChanged = (ev: MapCameraChangedEvent) => {
    if (typeof ev.detail?.heading === 'number') {
      const normalized = normalizeAngleDegrees(ev.detail.heading);
      currentMapHeadingRef.current = normalized;
      setMapHeading(normalized);
    }
  };

  const handleMapDragStart = () => {
    if (navigating && followUser) {
      setFollowUser(false);
    }
  };

  const handleZoomIn = () => {
    if (!map) return;
    const z = map.getZoom() ?? currentZoom;
    map.setZoom(Math.min(MAX_MAP_ZOOM, z + 1));
  };

  const handleZoomOut = () => {
    if (!map) return;
    const z = map.getZoom() ?? currentZoom;
    map.setZoom(Math.max(MIN_MAP_ZOOM, z - 1));
  };

  // Continuous real-time GPS tracking via navigator.geolocation.watchPosition()
  useEffect(() => {
    const supportError = checkGeolocationSupport('en');
    if (supportError) {
      setGpsStatus('error');
      setGpsErrorState({
        code: supportError.code,
        isIframePolicy: supportError.isIframePolicy,
      });
      setGeoNoticeDismissed(false);
      return;
    }

    let cancelled = false;
    useFallbackAccuracyRef.current = false;

    const clearActiveWatch = () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };

    const startWatch = (highAccuracy: boolean) => {
      clearActiveWatch();
      if (cancelled) return;

      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          if (cancelled) return;
          const lat = Number(position.coords.latitude.toFixed(6));
          const lng = Number(position.coords.longitude.toFixed(6));
          const accuracy = Math.round(position.coords.accuracy);
          const rawHeading = position.coords.heading;
          const rawSpeed =
            typeof position.coords.speed === 'number' && Number.isFinite(position.coords.speed)
              ? position.coords.speed
              : null;
          const now = Date.now();

          const prevReliable = lastReliableFixRef.current;
          const movedFromPrev = prevReliable
            ? calculateDistanceMeters(prevReliable, { lat, lng })
            : 0;

          let resolvedHeading: number | null = null;
          const hasSensorHeading =
            typeof rawHeading === 'number' &&
            Number.isFinite(rawHeading) &&
            rawHeading >= 0 &&
            rawHeading <= 360;
          const movingEnoughForSensor =
            rawSpeed == null ? movedFromPrev >= 2.5 : rawSpeed >= 0.45;

          if (hasSensorHeading && movingEnoughForSensor && accuracy <= 45) {
            const targetH = normalizeAngleDegrees(rawHeading);
            resolvedHeading =
              prevReliable?.heading != null
                ? normalizeAngleDegrees(
                    prevReliable.heading +
                      shortestAngleDelta(prevReliable.heading, targetH) * 0.65
                  )
                : targetH;
          } else if (
            prevReliable &&
            accuracy <= 35 &&
            movedFromPrev >= Math.max(4.5, Math.min(accuracy * 0.45, 10))
          ) {
            const bearing = calculateBearingDegrees(prevReliable, { lat, lng });
            resolvedHeading =
              prevReliable.heading != null
                ? normalizeAngleDegrees(
                    prevReliable.heading +
                      shortestAngleDelta(prevReliable.heading, bearing) * 0.6
                  )
                : bearing;
          } else if (prevReliable?.heading != null && now - prevReliable.updatedAt < 20000) {
            resolvedHeading = prevReliable.heading;
          }

          if (
            !prevReliable ||
            movedFromPrev >= Math.max(3, Math.min(accuracy * 0.35, 8)) ||
            resolvedHeading !== prevReliable.heading
          ) {
            lastReliableFixRef.current = {
              lat,
              lng,
              heading: resolvedHeading,
              updatedAt: now,
            };
          }

          const nextLoc: UserLocationState = {
            lat,
            lng,
            accuracy,
            heading: resolvedHeading,
            speed: rawSpeed,
            updatedAt: now,
          };
          setUserLocation(nextLoc);
          setGpsStatus('active');
          setGpsErrorState(null);

          const activeMap = mapRef.current;
          if (centerOnNextFixRef.current && activeMap) {
            centerOnNextFixRef.current = false;
            activeMap.panTo({ lat: nextLoc.lat, lng: nextLoc.lng });
            const z = activeMap.getZoom() ?? DEFAULT_FALLBACK_ZOOM;
            if (z < DETAIL_ZOOM) {
              activeMap.setZoom(DETAIL_ZOOM);
            }
          }
        },
        (geoError) => {
          if (cancelled) return;
          // Fall back once to standard Wi-Fi/network accuracy if high-accuracy GPS is unavailable or times out
          if (
            highAccuracy &&
            !useFallbackAccuracyRef.current &&
            (geoError.code === geoError.POSITION_UNAVAILABLE ||
              geoError.code === geoError.TIMEOUT)
          ) {
            useFallbackAccuracyRef.current = true;
            startWatch(false);
            return;
          }

          const formatted = formatGeolocationError(geoError, 'en');
          setGpsStatus('error');
          setGpsErrorState({
            code: formatted.code,
            isIframePolicy: formatted.isIframePolicy,
          });
          setGeoNoticeDismissed(false);
          centerOnNextFixRef.current = false;
        },
        {
          enableHighAccuracy: highAccuracy,
          timeout: 15000,
          maximumAge: 2000,
        }
      );
    };

    setGpsStatus((prev) => (prev === 'active' ? 'active' : 'locating'));
    setGpsErrorState(null);
    startWatch(true);

    return () => {
      cancelled = true;
      clearActiveWatch();
    };
    // Re-run when user triggers manual retry via watchSession
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchSession]);

  // Center map immediately if a queued "My Location" request arrived before map mounted
  useEffect(() => {
    if (!map || !centerOnNextFixRef.current || !userLocation) return;
    centerOnNextFixRef.current = false;
    map.panTo({ lat: userLocation.lat, lng: userLocation.lng });
    const z = map.getZoom() ?? DEFAULT_FALLBACK_ZOOM;
    if (z < DETAIL_ZOOM) {
      map.setZoom(DETAIL_ZOOM);
    }
  }, [map, userLocation]);

  const handleLocateUser = () => {
    setGeoNoticeDismissed(true);

    if (navigating) {
      setFollowUser(true);
      if (userLocation && map) {
        const targetZoom = Math.max(
          map.getZoom() ?? 0,
          travelMode === 'WALKING' ? NAV_WALK_ZOOM : NAV_DRIVE_ZOOM
        );
        const nextHeading =
          autoRotate && userLocation.heading != null ? userLocation.heading : 0;
        currentMapHeadingRef.current = nextHeading;
        setMapHeading(nextHeading);
        map.moveCamera({
          center: { lat: userLocation.lat, lng: userLocation.lng },
          zoom: targetZoom,
          heading: nextHeading,
        });
      }
      if (gpsStatus === 'error') {
        setGpsStatus('locating');
        setGpsErrorState(null);
        setGeoNoticeDismissed(false);
        setWatchSession((n) => n + 1);
      }
      return;
    }

    if (userLocation && map) {
      map.panTo({ lat: userLocation.lat, lng: userLocation.lng });
      const z = map.getZoom() ?? DEFAULT_FALLBACK_ZOOM;
      if (z < DETAIL_ZOOM) {
        map.setZoom(DETAIL_ZOOM);
      }
      // Also refresh watch if an earlier error occurred
      if (gpsStatus === 'error') {
        setGpsStatus('locating');
        setGpsErrorState(null);
        setGeoNoticeDismissed(false);
        setWatchSession((n) => n + 1);
      }
      return;
    }

    centerOnNextFixRef.current = true;
    setGpsStatus('locating');
    setGpsErrorState(null);
    setGeoNoticeDismissed(false);
    setWatchSession((n) => n + 1);
  };

  // Destination duty point object for active route
  const routeDestPoint = useMemo(
    () => dutyPoints.find((p) => p.id === routeDestId) ?? null,
    [dutyPoints, routeDestId]
  );

  // Snap initial routeOrigin when route starts and GPS becomes available
  useEffect(() => {
    if (!routeEnabled) return;

    if (!userLocation) {
      if (gpsStatus === 'error' && !routeOrigin) {
        setRouteEnabled(false);
        setRouteErrorState({ kind: 'gps_unavailable' });
      }
      return;
    }

    if (!routeOrigin) {
      lastRerouteAtRef.current = Date.now();
      setRouteOrigin({ lat: userLocation.lat, lng: userLocation.lng });
      if (!navigating) {
        setRouteFitTrigger((n) => n + 1);
      }
    }
  }, [routeEnabled, userLocation, routeOrigin, gpsStatus, navigating]);

  // Real-time live navigation progress: remaining route/distance/ETA, arrival detection, and off-route rerouting
  useEffect(() => {
    if (
      !navigating ||
      !userLocation ||
      !routeDestPoint ||
      !hasValidGps(routeDestPoint.gps)
    ) {
      return;
    }

    const destCoords: LatLngPoint = {
      lat: routeDestPoint.gps!.lat!,
      lng: routeDestPoint.gps!.lng!,
    };
    const directDestMeters = calculateDistanceMeters(userLocation, destCoords);

    // 1. Arrival detection (guarded against wide cell-tower inaccuracy)
    if (directDestMeters <= ARRIVAL_RADIUS_METERS && userLocation.accuracy <= 45) {
      setHasArrived(true);
      setIsRerouting(false);
      offRouteCountRef.current = 0;
      setLiveRemainingPath(null);
      setLiveProgress({
        remainingMeters: 0,
        remainingMillis: 0,
        etaTimestamp: Date.now(),
        crossTrackMeters: 0,
      });
      return;
    }

    if (hasArrived && directDestMeters > ARRIVAL_RADIUS_METERS + 15) {
      setHasArrived(false);
    }

    // 2. Remaining distance, ETA & polyline progress along current route
    if (!routeSummary || routeSummary.path.length === 0) {
      return;
    }

    const analysis = analyzeRouteProgress(userLocation, routeSummary.path);
    if (!analysis) return;

    const remainingMeters = Math.max(0, Math.round(analysis.remainingMeters));
    const baseRouteSpeedMps =
      routeSummary.distanceMeters > 0 && routeSummary.durationMillis > 0
        ? routeSummary.distanceMeters / (routeSummary.durationMillis / 1000)
        : travelMode === 'WALKING'
          ? 1.35
          : 8.3;

    let effectiveSpeedMps = baseRouteSpeedMps;
    if (
      userLocation.speed != null &&
      userLocation.speed >= 0.6 &&
      userLocation.accuracy <= 30
    ) {
      const clampedLive = Math.max(
        baseRouteSpeedMps * 0.55,
        Math.min(baseRouteSpeedMps * 1.75, userLocation.speed)
      );
      effectiveSpeedMps = baseRouteSpeedMps * 0.65 + clampedLive * 0.35;
    }

    const remainingMillis =
      remainingMeters > 0
        ? (remainingMeters / Math.max(0.5, effectiveSpeedMps)) * 1000
        : 0;

    setLiveRemainingPath(analysis.remainingPath);
    setLiveProgress({
      remainingMeters,
      remainingMillis,
      etaTimestamp: Date.now() + remainingMillis,
      crossTrackMeters: analysis.crossTrackMeters,
    });

    // 3. Smart off-route deviation recalculation (with accuracy & cooldown protection)
    const deviationThreshold = Math.max(
      travelMode === 'WALKING' ? 32 : 48,
      Math.min(userLocation.accuracy * 0.9, 65)
    );

    if (userLocation.accuracy <= 55 && analysis.crossTrackMeters > deviationThreshold) {
      offRouteCountRef.current += 1;
      const strongDeviation = analysis.crossTrackMeters > deviationThreshold * 1.6;
      const cooldownElapsed =
        Date.now() - lastRerouteAtRef.current >= ROUTE_REROUTE_COOLDOWN_MS;

      if (
        (offRouteCountRef.current >= 2 || strongDeviation) &&
        cooldownElapsed &&
        !routeLoading
      ) {
        lastRerouteAtRef.current = Date.now();
        offRouteCountRef.current = 0;
        setIsRerouting(true);
        setRouteOrigin({ lat: userLocation.lat, lng: userLocation.lng });
      }
    } else {
      offRouteCountRef.current = 0;
      setIsRerouting(false);
    }
  }, [
    navigating,
    userLocation,
    routeDestPoint,
    routeSummary,
    travelMode,
    hasArrived,
    routeLoading,
  ]);

  // Continuous live camera centering & heading-based map rotation while following user
  useEffect(() => {
    if (!navigating || !followUser || !map || !userLocation) return;

    const targetZoom = travelMode === 'WALKING' ? NAV_WALK_ZOOM : NAV_DRIVE_ZOOM;
    const shouldSetZoom = !initialNavCameraAppliedRef.current;
    initialNavCameraAppliedRef.current = true;

    let nextHeading: number | undefined;
    if (autoRotate && userLocation.heading != null) {
      const currentH = currentMapHeadingRef.current;
      const delta = shortestAngleDelta(currentH, userLocation.heading);
      if (Math.abs(delta) >= 4) {
        nextHeading = normalizeAngleDegrees(currentH + delta * 0.7);
      }
    } else if (!autoRotate && currentMapHeadingRef.current !== 0) {
      nextHeading = 0;
    }

    const cameraUpdate: google.maps.CameraOptions = {
      center: { lat: userLocation.lat, lng: userLocation.lng },
      ...(shouldSetZoom ? { zoom: Math.max(map.getZoom() ?? 0, targetZoom) } : {}),
      ...(nextHeading !== undefined ? { heading: nextHeading } : {}),
    };

    if (nextHeading !== undefined) {
      currentMapHeadingRef.current = nextHeading;
      setMapHeading(nextHeading);
    }

    map.moveCamera(cameraUpdate);
  }, [navigating, followUser, autoRotate, map, userLocation, travelMode]);

  const handleClearRoute = useCallback(() => {
    setRouteEnabled(false);
    setRoutePanelOpen(false);
    setRouteOrigin(null);
    setRouteSummary(null);
    setRouteErrorState(null);
    setRouteLoading(false);
    setHasArrived(false);
    setIsRerouting(false);
    setLiveProgress(null);
    setLiveRemainingPath(null);
    setFollowUser(true);
    initialNavCameraAppliedRef.current = false;
    offRouteCountRef.current = 0;
    setNavigating(false);

    if (mapRef.current) {
      currentMapHeadingRef.current = 0;
      setMapHeading(0);
      mapRef.current.moveCamera({ heading: 0, tilt: 0 });
    }
  }, [setNavigating]);

  const handleShowRouteToPoint = useCallback(
    (targetPointId: string, nextMode?: RouteTravelMode) => {
      const target = dutyPointsRef.current.find((p) => p.id === targetPointId);
      setRouteDestId(targetPointId);
      if (nextMode) {
        setTravelMode(nextMode);
      }
      setRouteErrorState(null);
      setRouteSummary(null);
      setHasArrived(false);
      setIsRerouting(false);
      setLiveProgress(null);
      setLiveRemainingPath(null);
      offRouteCountRef.current = 0;
      lastRerouteAtRef.current = Date.now();

      if (!target || !hasValidGps(target.gps)) {
        setNavigating(false);
        setRoutePanelOpen(true);
        setRouteEnabled(false);
        setRouteErrorState(
          target
            ? { kind: 'point_gps_pending', number: target.number, name: target.name }
            : { kind: 'invalid_dest' }
        );
        return;
      }

      // Enter dedicated Full-Screen Navigation Mode for GPS-ready duty points
      onSelectPoint(targetPointId);
      setInfoWindowPointId(null);
      setUserInfoOpen(false);
      setRoutePanelOpen(false);
      setFollowUser(true);
      initialNavCameraAppliedRef.current = false;
      setNavigating(true);

      if (!userLocation) {
        if (gpsStatus === 'error') {
          setRouteEnabled(false);
          setRouteErrorState({ kind: 'gps_unavailable' });
          return;
        }
        // GPS is still locating — keep routeEnabled=true so it computes immediately once fix arrives
        setRouteEnabled(true);
        setRouteOrigin(null);
        return;
      }

      setRouteEnabled(true);
      setRouteOrigin({ lat: userLocation.lat, lng: userLocation.lng });
    },
    [userLocation, gpsStatus, onSelectPoint, setNavigating]
  );

  const handleOpenRoutePlanner = () => {
    setRoutePanelOpen(true);
    setRouteErrorState(null);
    const defaultTarget =
      selectedPoint ??
      dutyPoints.find((p) => hasValidGps(p.gps)) ??
      dutyPoints[0] ??
      null;
    if (defaultTarget) {
      setRouteDestId(defaultTarget.id);
    }
  };

  const handleRouteResult = useCallback(
    (summary: RouteSummary | null, error: RouteErrorState | null) => {
      setRouteSummary(summary);
      setRouteErrorState(error);
      setIsRerouting(false);
    },
    []
  );

  const handleMapClick = (ev: MapMouseEvent) => {
    const latLng = ev.detail?.latLng;
    if (isPickingLocation && onPickLocation && latLng) {
      onPickLocation({
        lat: Number(latLng.lat.toFixed(6)),
        lng: Number(latLng.lng.toFixed(6)),
      });
      return;
    }

    if (navigating) return;

    onSelectPoint(null);
    setInfoWindowPointId(null);
    setUserInfoOpen(false);
  };

  const handleDutyMarkerClick = useCallback(
    (point: DutyPoint) => {
      if (isPickingLocation && onPickLocation && hasValidGps(point.gps)) {
        onPickLocation({
          lat: point.gps!.lat!,
          lng: point.gps!.lng!,
        });
        return;
      }
      if (navigating) {
        if (hasValidGps(point.gps)) {
          centerOnGpsPoint(point, DETAIL_ZOOM);
        }
        return;
      }
      onSelectPoint(point.id);
      setInfoWindowPointId(point.id);
      setUserInfoOpen(false);
      centerOnGpsPoint(point, DETAIL_ZOOM);
    },
    [isPickingLocation, onPickLocation, navigating, onSelectPoint, centerOnGpsPoint]
  );

  const cycleMarker = (direction: -1 | 1) => {
    if (dutyPoints.length === 0) return;
    const nextIdx =
      selectedIndex === -1
        ? 0
        : (selectedIndex + direction + dutyPoints.length) % dutyPoints.length;
    const nextPoint = dutyPoints[nextIdx];
    onSelectPoint(nextPoint.id);
    if (hasValidGps(nextPoint.gps)) {
      centerOnGpsPoint(nextPoint, DETAIL_ZOOM);
      setInfoWindowPointId(nextPoint.id);
    } else {
      setInfoWindowPointId(null);
    }
  };

  const selectedHasGps = hasValidGps(selectedPoint?.gps);
  const gpsSignal = getGpsSignalInfo(gpsStatus, userLocation?.accuracy ?? null, t);
  const gpsStatusLabel =
    gpsStatus === 'active' && userLocation
      ? t.gpsLiveStatus(userLocation.accuracy)
      : gpsStatus === 'error' && gpsErrorState
        ? formatGpsErrorByCode(
            gpsErrorState.code,
            language,
            gpsErrorState.isIframePolicy
          ).shortLabel
        : t.locatingGps;
  const geoNotice =
    !geoNoticeDismissed && gpsErrorState
      ? formatGpsErrorByCode(
          gpsErrorState.code,
          language,
          gpsErrorState.isIframePolicy
        ).message
      : null;
  const routeError = (() => {
    if (!routeErrorState) return null;
    switch (routeErrorState.kind) {
      case 'gps_unavailable':
        return geoNotice || t.routeGpsUnavailable;
      case 'point_gps_pending':
        return t.routePointGpsPending(routeErrorState.number, routeErrorState.name);
      case 'invalid_dest':
        return t.routeInvalidDest;
      case 'not_found':
        return t.routeNotFound;
      case 'quota':
        return t.routeQuotaError;
      case 'zero_results':
        return t.routeZeroResults;
      case 'generic':
        return t.routeGenericError;
    }
  })();
  const displayedDistanceMeters =
    liveProgress?.remainingMeters ?? routeSummary?.distanceMeters ?? 0;
  const displayedDurationMillis =
    liveProgress?.remainingMillis ?? routeSummary?.durationMillis ?? 0;
  const displayedEtaTimestamp =
    liveProgress?.etaTimestamp ??
    (routeSummary ? Date.now() + routeSummary.durationMillis : null);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#070B12] select-none touch-none">
      {/* Full-Screen Navigation Mode: Compact Top Destination & GPS Status Header */}
      {navigating && routeDestPoint && (
        <div className="absolute top-3 left-3 right-3 pt-safe z-30 flex justify-center pointer-events-none">
          <div className="pointer-events-auto max-w-lg w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl bg-[#131924]/95 backdrop-blur-md border border-blue-500/45 shadow-2xl">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="w-8 h-8 rounded-full flex items-center justify-center font-mono font-bold text-xs tabular-nums shrink-0 ring-2 ring-white/20"
                style={{
                  backgroundColor: routeDestPoint.color,
                  color: getMarkerTextColor(routeDestPoint.color),
                }}
              >
                {routeDestPoint.number}
              </span>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider leading-none mb-0.5 flex items-center gap-1.5">
                  {hasArrived ? (
                    <span className="text-emerald-400">{t.destinationReached}</span>
                  ) : isRerouting || routeLoading ? (
                    <span className="text-sky-300">{t.recalculatingRoute}</span>
                  ) : !followUser ? (
                    <span className="text-amber-300">{t.mapPausedRecenter}</span>
                  ) : (
                    <span className="text-blue-300">
                      {t.liveNavModeLabel(
                        travelMode,
                        autoRotate && userLocation?.heading != null
                      )}
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-white truncate leading-tight">
                  {routeDestPoint.name}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-xl text-[11px] font-medium border ${
                  gpsSignal.tone === 'emerald'
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : gpsSignal.tone === 'blue'
                      ? 'bg-blue-500/15 border-blue-400/35 text-blue-200'
                      : gpsSignal.tone === 'amber'
                        ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                        : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
                }`}
              >
                {gpsStatus === 'locating' ? (
                  <Loader2 className="w-3 h-3 animate-spin text-blue-400 shrink-0" />
                ) : gpsStatus === 'error' ? (
                  <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                ) : (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      gpsSignal.tone === 'emerald'
                        ? 'bg-emerald-400'
                        : gpsSignal.tone === 'amber'
                          ? 'bg-amber-400'
                          : 'bg-blue-400'
                    }`}
                  />
                )}
                <span className="tabular-nums whitespace-nowrap">{gpsSignal.label}</span>
              </span>

              <button
                type="button"
                onClick={() => {
                  const nextRotate = !autoRotate;
                  setAutoRotate(nextRotate);
                  if (!nextRotate && map) {
                    currentMapHeadingRef.current = 0;
                    setMapHeading(0);
                    map.moveCamera({ heading: 0 });
                  }
                }}
                aria-pressed={autoRotate}
                aria-label={autoRotate ? t.northUpAria : t.headingUpAria}
                title={autoRotate ? t.headingUpOnTitle : t.northUpModeTitle}
                className={`min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center border transition-colors ${
                  autoRotate
                    ? 'bg-blue-500/20 border-blue-400/45 text-blue-200'
                    : 'bg-slate-800/90 border-slate-700 text-slate-300'
                }`}
              >
                <Compass className="w-4 h-4" />
              </button>

              {routeEnabled && routeOrigin && (
                <button
                  type="button"
                  onClick={() => {
                    setFollowUser(true);
                    if (map && userLocation) {
                      const nextHeading =
                        autoRotate && userLocation.heading != null
                          ? userLocation.heading
                          : 0;
                      currentMapHeadingRef.current = nextHeading;
                      setMapHeading(nextHeading);
                      map.moveCamera({
                        center: { lat: userLocation.lat, lng: userLocation.lng },
                        zoom: Math.max(
                          map.getZoom() ?? 0,
                          travelMode === 'WALKING' ? NAV_WALK_ZOOM : NAV_DRIVE_ZOOM
                        ),
                        heading: nextHeading,
                      });
                    } else {
                      setRouteFitTrigger((n) => n + 2);
                    }
                  }}
                  aria-label={t.centerNavCameraAria}
                  title={t.centerOnMeTitle}
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-slate-800/90 hover:bg-slate-700 text-sky-300 flex items-center justify-center transition-colors hidden sm:flex"
                >
                  <LocateFixed className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Standard Map Mode: Top Map Search & Utility Overlay */}
      {!navigating && (
        <div className="absolute top-3 left-3 right-3 z-20 flex flex-col gap-2 pointer-events-none">
          {isPickingLocation ? (
            <div className="pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-[#131924]/95 backdrop-blur-md border border-sky-400/50 shadow-xl">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-sky-500/20 text-sky-300 flex items-center justify-center shrink-0">
                  <Crosshair className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-100 truncate">
                    {t.pickGpsTitle(pickingLabel || t.dutyPointDefaultLabel)}
                  </p>
                  <p className="text-xs text-slate-400 truncate">
                    {t.pickGpsSubtitle}
                  </p>
                </div>
              </div>
              {onCancelPicking && (
                <button
                  type="button"
                  onClick={onCancelPicking}
                  className="min-h-[44px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                >
                  {t.cancel}
                </button>
              )}
            </div>
          ) : (
          <div className="flex flex-col gap-2 max-w-md w-full">
            <div className="flex items-center gap-2 w-full">
              <div className="pointer-events-auto relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={mapSearch}
                  onChange={(e) => setMapSearch(e.target.value)}
                  placeholder={t.mapSearchPlaceholder}
                  aria-label={t.mapSearchAria}
                  className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#131924]/95 backdrop-blur-md border border-slate-700/80 text-sm text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-400 shadow-lg"
                />
                {mapSearch && (
                  <button
                    type="button"
                    onClick={() => setMapSearch('')}
                    aria-label={t.clearMapSearchAria}
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-slate-400 hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}

                {mapSearch.trim() !== '' && (
                  <div className="absolute left-0 right-0 top-12 rounded-2xl bg-[#131924]/95 backdrop-blur-md border border-slate-700/80 shadow-2xl overflow-hidden max-h-60 overflow-y-auto z-30">
                    {searchMatches.length === 0 ? (
                      <div className="px-4 py-3 text-xs text-slate-400">
                        {t.noMapMatches(mapSearch)}
                      </div>
                    ) : (
                      searchMatches.map((match) => {
                        const matchHasGps = hasValidGps(match.gps);
                        return (
                          <button
                            key={match.id}
                            type="button"
                            onClick={() => {
                              onSelectPoint(match.id);
                              if (matchHasGps) {
                                centerOnGpsPoint(match, DETAIL_ZOOM);
                                setInfoWindowPointId(match.id);
                              } else {
                                setInfoWindowPointId(null);
                              }
                              setMapSearch('');
                            }}
                            className="w-full min-h-[48px] px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-800/80 border-b border-slate-800/70 last:border-b-0 text-left transition-colors"
                          >
                            <span
                              className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-semibold shrink-0"
                              style={{
                                backgroundColor: match.color,
                                color: getMarkerTextColor(match.color),
                              }}
                            >
                              {match.number}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-medium text-slate-100 truncate">
                                {match.name}
                              </div>
                              <div className="text-xs text-slate-400 truncate">
                                {translateCategory(match.category, language)} ·{' '}
                                <span
                                  className={
                                    matchHasGps ? 'text-emerald-400' : 'text-amber-300'
                                  }
                                >
                                  {matchHasGps ? t.gpsAvailable : t.gpsPending}
                                </span>
                              </div>
                            </div>
                            <LocateFixed className="w-4 h-4 text-sky-400 shrink-0" />
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowAllLabels((prev) => !prev)}
                aria-pressed={showAllLabels}
                title={showAllLabels ? t.hideMarkerNamesTitle : t.showAllMarkerNamesTitle}
                className={`pointer-events-auto min-h-[44px] px-3 rounded-xl backdrop-blur-md border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 shadow-lg transition-colors ${
                  showAllLabels
                    ? 'bg-sky-500 text-slate-950 border-sky-400'
                    : 'bg-[#131924]/95 text-slate-200 border-slate-700/80 hover:bg-slate-800'
                }`}
              >
                <Tag className="w-4 h-4" />
                <span>{t.labelsButton}</span>
              </button>
            </div>

            {/* Pending GPS Helper Strip (when some duty points don't have saved Lat/Lng yet) */}
            {pendingGpsPoints.length > 0 && (
              <div className="pointer-events-auto rounded-xl bg-[#131924]/92 backdrop-blur-md border border-slate-700/80 shadow-lg overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowPendingTray((prev) => !prev)}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 text-xs text-left hover:bg-slate-800/60 transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                    <span className="text-slate-200 font-medium truncate">
                      {t.pendingGpsBanner(pendingGpsPoints.length)}
                    </span>
                  </span>
                  <span className="flex items-center gap-1 text-sky-400 font-semibold shrink-0">
                    <span>{showPendingTray ? t.hide : t.assign}</span>
                    {showPendingTray ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </span>
                </button>

                {showPendingTray && (
                  <div className="px-3 pb-2.5 pt-1 border-t border-slate-800/80 flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                    {pendingGpsPoints.map((pt) => (
                      <button
                        key={pt.id}
                        type="button"
                        onClick={() => {
                          setShowPendingTray(false);
                          onSelectPoint(pt.id);
                          setInfoWindowPointId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0B0F17] hover:bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-slate-200 flex items-center gap-1.5 transition-colors"
                      >
                        <span
                          className="w-4 h-4 rounded-full flex items-center justify-center font-mono text-[10px] font-bold shrink-0"
                          style={{
                            backgroundColor: pt.color,
                            color: getMarkerTextColor(pt.color),
                          }}
                        >
                          {pt.number}
                        </span>
                        <span className="truncate max-w-[120px]">{pt.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Live User GPS Status & Accuracy Pill */}
            <div className="pointer-events-auto flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#131924]/92 backdrop-blur-md border border-slate-700/80 shadow-lg text-xs">
              <div className="flex items-center gap-2 min-w-0">
                {gpsStatus === 'locating' && (
                  <Loader2 className="w-3.5 h-3.5 text-blue-400 animate-spin shrink-0" />
                )}
                {gpsStatus === 'active' && (
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-blue-500" />
                  </span>
                )}
                {gpsStatus === 'error' && (
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                )}
                <span
                  className={`font-medium truncate tabular-nums ${
                    gpsStatus === 'active'
                      ? 'text-blue-200'
                      : gpsStatus === 'error'
                        ? 'text-rose-200'
                        : 'text-slate-200'
                  }`}
                >
                  {gpsStatusLabel}
                </span>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {!routePanelOpen && dutyPoints.length > 0 && (
                  <button
                    type="button"
                    onClick={handleOpenRoutePlanner}
                    className="text-[11px] font-semibold text-blue-300 hover:text-blue-200 flex items-center gap-1 whitespace-nowrap"
                  >
                    <RouteIcon className="w-3.5 h-3.5" />
                    <span>{t.routeButton}</span>
                  </button>
                )}

                {gpsStatus === 'active' && userLocation ? (
                  <button
                    type="button"
                    onClick={handleLocateUser}
                    className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap"
                  >
                    {t.centerButton}
                  </button>
                ) : gpsStatus === 'error' ? (
                  <button
                    type="button"
                    onClick={handleLocateUser}
                    className="text-[11px] font-semibold text-sky-400 hover:text-sky-300 whitespace-nowrap"
                  >
                    {t.retryGps}
                  </button>
                ) : null}
              </div>
            </div>

            {/* Route Navigation Panel */}
            {routePanelOpen && (
              <div className="pointer-events-auto rounded-2xl bg-[#131924]/95 backdrop-blur-md border border-blue-500/40 p-3 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                      <RouteIcon className="w-3.5 h-3.5" />
                    </div>
                    <span className="text-xs font-semibold text-white truncate">
                      {t.routeFromLiveGps}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearRoute}
                    aria-label={t.closeRouteNavAria}
                    className="min-w-[32px] min-h-[32px] -mr-1 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Destination Duty Point Selector + Show Route Trigger */}
                <div className="flex items-center gap-2">
                  <select
                    aria-label={t.selectDestinationAria}
                    value={routeDestId ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setRouteDestId(nextId);
                      onSelectPoint(nextId);
                      if (routeEnabled) {
                        handleShowRouteToPoint(nextId);
                      } else {
                        setRouteErrorState(null);
                      }
                    }}
                    className="flex-1 min-w-0 h-10 px-2.5 rounded-xl bg-[#0B0F17] border border-slate-700/90 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                  >
                    {dutyPoints.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        #{pt.number} {pt.name}
                        {hasValidGps(pt.gps) ? '' : ` (${t.gpsPending})`}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      if (routeDestId) {
                        handleShowRouteToPoint(routeDestId);
                      }
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                  >
                    {t.showRoute}
                  </button>
                </div>

                {/* Walking / Driving Travel Mode Selector */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setTravelMode('WALKING');
                      if (routeDestId && routeEnabled) {
                        handleShowRouteToPoint(routeDestId, 'WALKING');
                      }
                    }}
                    aria-pressed={travelMode === 'WALKING'}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                      travelMode === 'WALKING'
                        ? 'bg-blue-500/20 border-blue-400 text-blue-200'
                        : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Footprints className="w-3.5 h-3.5" />
                    <span>{t.walking}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTravelMode('DRIVING');
                      if (routeDestId && routeEnabled) {
                        handleShowRouteToPoint(routeDestId, 'DRIVING');
                      }
                    }}
                    aria-pressed={travelMode === 'DRIVING'}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                      travelMode === 'DRIVING'
                        ? 'bg-blue-500/20 border-blue-400 text-blue-200'
                        : 'bg-[#0B0F17] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5" />
                    <span>{t.driving}</span>
                  </button>
                </div>

                {/* Route Status, Distance, Duration & Errors */}
                {routeLoading && (
                  <div className="flex items-center gap-2 text-xs text-blue-200 pt-0.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />
                    <span>{t.calculatingRoute(travelMode)}</span>
                  </div>
                )}

                {!routeLoading && routeEnabled && !routeOrigin && !routeError && (
                  <div className="flex items-center gap-2 text-xs text-slate-300 pt-0.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />
                    <span>{t.waitingForLiveGps}</span>
                  </div>
                )}

                {!routeLoading && routeSummary && !routeError && (
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="inline-block w-3 h-1 rounded-full bg-blue-500" />
                      <span className="font-semibold text-white">
                        {formatRouteDistance(routeSummary.distanceMeters, language)}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="font-semibold text-blue-300">
                        {formatRouteDuration(routeSummary.durationMillis, language)}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {t.autoUpdatesOnMovement}
                    </span>
                  </div>
                )}

                {routeError && (
                  <p
                    role="status"
                    className="text-[11px] leading-relaxed px-2.5 py-2 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200"
                  >
                    {routeError}
                  </p>
                )}
              </div>
            )}

            {/* Geolocation Error Details Toast */}
            {geoNotice && (
              <div
                role="status"
                className="pointer-events-auto px-3 py-2.5 rounded-xl bg-[#131924]/95 border border-rose-500/45 text-rose-200 text-xs flex items-start justify-between gap-2 shadow-xl"
              >
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">{geoNotice}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setGeoNoticeDismissed(true)}
                  aria-label={t.dismissLocationNoticeAria}
                  className="min-w-[28px] min-h-[28px] flex items-center justify-center text-rose-300 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
        </div>
      )}

      {/* Google Maps Standard Road Map */}
      <GoogleMap
        id={CAMPUS_MAP_ID}
        mapId="DEMO_MAP_ID"
        mapTypeId="roadmap"
        colorScheme={ColorScheme.DARK}
        defaultCenter={initialCamera.center}
        defaultZoom={initialCamera.zoom}
        gestureHandling="greedy"
        disableDefaultUI={true}
        clickableIcons={false}
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        onZoomChanged={handleZoomChanged}
        onHeadingChanged={handleHeadingChanged}
        onDragstart={handleMapDragStart}
        onClick={handleMapClick}
        style={{ width: '100%', height: '100%' }}
        className="w-full h-full"
      >
        {/* Duty Point Markers (automatically updated whenever saved GPS coordinates change) */}
        {gpsPoints.map((point, index) => {
          const isRouteDest = navigating && routeDestId === point.id;
          const isSelected = navigating ? isRouteDest : point.id === selectedPointId;
          const isSearchHighlighted =
            !navigating && mapSearch.trim() !== '' && matchingIds.has(point.id);
          const isDimmed = navigating
            ? !isRouteDest
            : mapSearch.trim() !== '' && !matchingIds.has(point.id);
          const zIndex = isSelected ? 1000 : isSearchHighlighted ? 900 : 100 + index;

          return (
            <DutyPointMarker
              key={point.id}
              point={point}
              isSelected={isSelected}
              isSearchHighlighted={isSearchHighlighted}
              isDimmed={isDimmed}
              showLabel={navigating ? isRouteDest : showAllLabels}
              zIndex={zIndex}
              onRegisterMarker={registerMarker}
              onMarkerClick={handleDutyMarkerClick}
            />
          );
        })}

        {/* Live Route Polyline Overlay (Routes API) */}
        <CampusRouteOverlay
          active={
            routeEnabled &&
            routeDestPoint != null &&
            hasValidGps(routeDestPoint.gps) &&
            routeOrigin != null
          }
          isNavigating={navigating}
          hasArrived={hasArrived}
          remainingPath={liveRemainingPath}
          originLat={routeOrigin?.lat ?? null}
          originLng={routeOrigin?.lng ?? null}
          destLat={routeDestPoint?.gps?.lat ?? null}
          destLng={routeDestPoint?.gps?.lng ?? null}
          travelMode={travelMode}
          fitTrigger={routeFitTrigger}
          onLoadingChange={setRouteLoading}
          onRouteResult={handleRouteResult}
        />

        {/* User Current GPS Location Marker */}
        {userLocation && (
          <UserLocationMarker
            location={userLocation}
            mapHeading={mapHeading}
            navigating={navigating}
            onClick={(marker) => {
              setUserMarkerAnchor(marker);
              setUserInfoOpen(true);
              setInfoWindowPointId(null);
            }}
          />
        )}

        {/* Existing Draft GPS Preview Pin while picking a new position */}
        {isPickingLocation && hasValidGps(pickedGps) && (
          <AdvancedMarker
            position={{ lat: pickedGps!.lat!, lng: pickedGps!.lng! }}
            zIndex={1900}
            title={t.currentSavedCoordsTitle}
          >
            <div className="flex flex-col items-center pointer-events-none">
              <div className="px-2 py-0.5 mb-1 rounded bg-sky-400 text-slate-950 text-[10px] font-semibold whitespace-nowrap shadow-lg">
                {t.currentSavedGpsPin}
              </div>
              <div className="w-8 h-8 rounded-full bg-sky-400 text-slate-950 flex items-center justify-center ring-3 ring-white shadow-xl">
                <Crosshair className="w-4 h-4" />
              </div>
            </div>
          </AdvancedMarker>
        )}

        {/* Duty Point InfoWindow Popup anchored directly to clicked marker */}
        {infoWindowPoint && infoWindowAnchor && !isPickingLocation && !navigating && (
          <InfoWindow
            anchor={infoWindowAnchor}
            pixelOffset={[0, -6]}
            maxWidth={270}
            onCloseClick={() => setInfoWindowPointId(null)}
          >
            <div className="bg-[#131924] text-slate-100 rounded-lg p-2.5 min-w-[205px] space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className="w-6 h-6 rounded-md flex items-center justify-center font-mono font-bold text-xs shrink-0"
                  style={{
                    backgroundColor: infoWindowPoint.color,
                    color: getMarkerTextColor(infoWindowPoint.color),
                  }}
                >
                  {infoWindowPoint.number}
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white leading-tight truncate">
                    {infoWindowPoint.name}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {translateCategory(infoWindowPoint.category, language)} ·{' '}
                    {translateStatus(infoWindowPoint.status, language)}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-slate-300">
                {t.shiftLabel}{' '}
                <span className="text-slate-100 font-medium">{infoWindowPoint.shift}</span>
              </div>

              {infoWindowPoint.notes && (
                <p className="text-[11px] text-slate-300 leading-snug line-clamp-2">
                  {infoWindowPoint.notes}
                </p>
              )}

              <div className="pt-1 border-t border-slate-800 flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-emerald-400">
                <span>
                  {infoWindowPoint.gps!.lat!.toFixed(5)}, {infoWindowPoint.gps!.lng!.toFixed(5)}
                </span>
                <button
                  type="button"
                  onClick={() => onEditPoint(infoWindowPoint)}
                  className="px-2 py-1 rounded bg-sky-500 text-slate-950 font-sans font-semibold text-[11px]"
                >
                  {t.edit}
                </button>
              </div>
            </div>
          </InfoWindow>
        )}

        {/* User Location InfoWindow */}
        {userInfoOpen && userLocation && userMarkerAnchor && !navigating && (
          <InfoWindow
            anchor={userMarkerAnchor}
            pixelOffset={[0, -4]}
            maxWidth={250}
            onCloseClick={() => setUserInfoOpen(false)}
          >
            <div className="bg-[#131924] text-slate-100 rounded-lg p-2.5 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-white shrink-0" />
                <span className="text-xs font-bold text-blue-300">{t.yourLiveLocation}</span>
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-200">
                {t.latShort} {userLocation.lat.toFixed(6)} · {t.lngShort}{' '}
                {userLocation.lng.toFixed(6)}
              </div>
              <div className="text-[10px] text-slate-400">
                {t.gpsAccuracyLiveText(userLocation.accuracy)}
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>

      {/* Ergonomic Right-Side Map Controls: My Location / Recenter Button + Zoom Controls */}
      <div
        className={`absolute right-3 z-20 flex flex-col items-end gap-2 transition-all duration-200 ${
          navigating
            ? 'bottom-48 sm:bottom-44'
            : selectedPoint && !isPickingLocation
              ? 'bottom-64 sm:bottom-6'
              : 'bottom-6'
        }`}
      >
        <button
          type="button"
          onClick={handleLocateUser}
          aria-label={navigating && !followUser ? t.recenterNavAria : t.centerMyLocAria}
          title={navigating && !followUser ? t.recenter : t.myLocation}
          className={`min-h-[44px] px-3.5 rounded-2xl backdrop-blur-md border shadow-xl text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-colors ${
            navigating && !followUser
              ? 'bg-blue-600 border-blue-400 text-white hover:bg-blue-500 animate-pulse'
              : gpsStatus === 'active'
                ? 'bg-[#131924]/95 border-blue-400/50 text-blue-200 hover:bg-slate-800'
                : 'bg-[#131924]/95 border-slate-700/80 text-slate-100 hover:bg-slate-800'
          }`}
        >
          {gpsStatus === 'locating' ? (
            <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
          ) : (
            <Navigation
              className={`w-4 h-4 shrink-0 ${
                navigating && !followUser ? 'text-white' : 'text-blue-400'
              }`}
            />
          )}
          <span>{navigating && !followUser ? t.recenter : t.myLocation}</span>
        </button>

        <div className="flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-[#131924]/92 backdrop-blur-md border border-slate-700/80 shadow-xl">
          <button
            type="button"
            onClick={handleZoomIn}
            disabled={currentZoom >= MAX_MAP_ZOOM}
            aria-label={t.zoomInAria}
            title={t.zoomInTitle}
            className="min-w-[44px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-100 hover:bg-slate-800 active:bg-slate-700 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Plus className="w-5 h-5" />
          </button>

          <div className="px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-slate-300 select-none">
            {currentZoom}×
          </div>

          <button
            type="button"
            onClick={handleZoomOut}
            disabled={currentZoom <= MIN_MAP_ZOOM}
            aria-label={t.zoomOutAria}
            title={t.zoomOutTitle}
            className="min-w-[44px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-100 hover:bg-slate-800 active:bg-slate-700 disabled:opacity-35 disabled:pointer-events-none transition-colors"
          >
            <Minus className="w-5 h-5" />
          </button>

          {navigating && routeEnabled && routeOrigin ? (
            <>
              <div className="w-6 h-px bg-slate-800 my-0.5" />
              <button
                type="button"
                onClick={() => {
                  setFollowUser(false);
                  if (map) {
                    currentMapHeadingRef.current = 0;
                    setMapHeading(0);
                    map.moveCamera({ heading: 0 });
                  }
                  setRouteFitTrigger((n) => Math.max(2, n + 1));
                }}
                aria-label={t.fitRouteAria}
                title={t.fitRouteTitle}
                className="min-w-[44px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-300 hover:text-sky-300 hover:bg-slate-800 active:bg-slate-700 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          ) : !navigating ? (
            <>
              <div className="w-6 h-px bg-slate-800 my-0.5" />

              <button
                type="button"
                onClick={fitAllGpsPoints}
                aria-label={t.fitDutyPointsAria}
                title={t.fitDutyPointsTitle}
                className="min-w-[44px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-300 hover:text-sky-300 hover:bg-slate-800 active:bg-slate-700 transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Full-Screen Navigation Mode: Clean Bottom Info Panel + Arrival Notification + Exit Navigation */}
      {navigating && (
        <div className="absolute left-3 right-3 bottom-3 pb-safe z-30 flex justify-center pointer-events-none">
          <div
            className={`pointer-events-auto max-w-lg w-full rounded-2xl bg-[#131924]/95 backdrop-blur-md border p-3.5 shadow-2xl space-y-2.5 ${
              hasArrived ? 'border-emerald-400/70' : 'border-slate-700/85'
            }`}
          >
            {hasArrived && routeDestPoint ? (
              <div
                role="status"
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40"
              >
                <div className="w-10 h-10 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0 shadow-lg">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-display font-bold text-emerald-300">
                    {t.destinationReached}
                  </div>
                  <p className="text-xs text-slate-100 truncate">
                    {t.arrivedMessage(routeDestPoint.number, routeDestPoint.name)}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {routeLoading && !routeSummary ? (
                      <div className="flex items-center gap-2 text-sm font-medium text-blue-200">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                        <span className="truncate">{t.calculatingRoute(travelMode)}</span>
                      </div>
                    ) : routeError ? (
                      <div className="space-y-1">
                        <p className="text-xs text-rose-200 leading-snug">{routeError}</p>
                        {gpsStatus === 'error' && (
                          <button
                            type="button"
                            onClick={() => {
                              handleLocateUser();
                              if (routeDestId) {
                                setRouteEnabled(true);
                                setRouteErrorState(null);
                              }
                            }}
                            className="text-xs font-semibold text-sky-400 hover:text-sky-300 underline"
                          >
                            {t.retryGps}
                          </button>
                        )}
                      </div>
                    ) : routeEnabled && !routeOrigin ? (
                      <div className="flex items-center gap-2 text-sm text-slate-300">
                        <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
                        <span className="truncate">{t.waitingForLiveGps}</span>
                      </div>
                    ) : routeSummary ? (
                      <div className="space-y-0.5">
                        <div className="flex items-baseline gap-2 tabular-nums flex-wrap">
                          <span className="text-xl font-display font-bold text-white leading-none">
                            {formatRouteDuration(displayedDurationMillis, language)}
                          </span>
                          <span className="text-sm font-semibold text-blue-300">
                            ({formatRouteDistance(displayedDistanceMeters, language)})
                          </span>
                        </div>
                        {displayedEtaTimestamp && (
                          <div className="text-[11px] text-slate-400 tabular-nums flex items-center gap-1.5">
                            <span>{t.etaLabel(formatEtaClock(displayedEtaTimestamp))}</span>
                            {(isRerouting || routeLoading) && (
                              <span className="text-sky-300 font-medium">
                                {t.updatingRouteDot}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400">{t.preparingNavigation}</div>
                    )}
                  </div>

                  {/* Compact Walking / Driving Toggle */}
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B0F17] border border-slate-800 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTravelMode('WALKING');
                        if (routeDestId) {
                          handleShowRouteToPoint(routeDestId, 'WALKING');
                        }
                      }}
                      aria-pressed={travelMode === 'WALKING'}
                      aria-label={t.walking}
                      title={t.walking}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors ${
                        travelMode === 'WALKING'
                          ? 'bg-blue-500 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Footprints className="w-3.5 h-3.5" />
                      <span>{t.walkShort}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTravelMode('DRIVING');
                        if (routeDestId) {
                          handleShowRouteToPoint(routeDestId, 'DRIVING');
                        }
                      }}
                      aria-pressed={travelMode === 'DRIVING'}
                      aria-label={t.driving}
                      title={t.driving}
                      className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium flex items-center gap-1 transition-colors ${
                        travelMode === 'DRIVING'
                          ? 'bg-blue-500 text-white'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Car className="w-3.5 h-3.5" />
                      <span>{t.driveShort}</span>
                    </button>
                  </div>
                </div>

                {gpsStatus === 'active' &&
                  userLocation &&
                  userLocation.accuracy > 45 &&
                  !routeError && (
                    <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.weakGpsWarning(userLocation.accuracy)}</span>
                    </div>
                  )}
              </>
            )}

            <button
              type="button"
              onClick={handleClearRoute}
              className={`w-full min-h-[44px] px-4 rounded-xl text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg transition-colors ${
                hasArrived
                  ? 'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700'
                  : 'bg-rose-500 hover:bg-rose-400 active:bg-rose-600'
              }`}
            >
              {hasArrived ? <CheckCircle2 className="w-4 h-4" /> : <X className="w-4 h-4" />}
              <span>{t.exitNavigation}</span>
            </button>
          </div>
        </div>
      )}

      {/* Selected Duty Location Detail Card */}
      {selectedPoint && !isPickingLocation && !navigating && (
        <div className="absolute left-3 right-3 sm:right-auto sm:w-[390px] bottom-3 z-30 rounded-2xl bg-[#131924]/95 backdrop-blur-md border border-slate-700/85 p-4 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="w-10 h-10 rounded-xl flex items-center justify-center font-mono font-bold text-base tabular-nums shrink-0 shadow-sm"
                style={{
                  backgroundColor: selectedPoint.color,
                  color: getMarkerTextColor(selectedPoint.color),
                }}
              >
                {selectedPoint.number}
              </span>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-white truncate">
                  {selectedPoint.name}
                </h3>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {translateCategory(selectedPoint.category, language)}
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {translateStatus(selectedPoint.status, language)}
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  {selectedPoint.shift}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectPoint(null);
                setInfoWindowPointId(null);
              }}
              aria-label={t.closeLocationDetailsAria}
              className="min-w-[44px] min-h-[44px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-100 hover:bg-slate-800/80 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {selectedPoint.notes && (
            <p className="text-xs text-slate-300 mt-2.5 line-clamp-2 leading-relaxed">
              {selectedPoint.notes}
            </p>
          )}

          <div className="mt-2.5 pt-2.5 border-t border-slate-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <span
              className={
                selectedHasGps
                  ? 'text-emerald-400 font-semibold'
                  : 'text-amber-300/90 font-semibold'
              }
            >
              {selectedHasGps ? t.gpsAvailable : t.gpsPending}
            </span>
            <span className="text-slate-300">
              {selectedHasGps
                ? `${t.latShort} ${selectedPoint.gps!.lat!.toFixed(6)} · ${t.lngShort} ${selectedPoint.gps!.lng!.toFixed(6)}`
                : t.noGpsSavedYet}
            </span>
          </div>

          {/* Primary Live Navigation Action + Route / Edit Controls */}
          <div className="mt-3 pt-3 border-t border-slate-800/90 space-y-2.5">
            <button
              type="button"
              onClick={() => handleShowRouteToPoint(selectedPoint.id)}
              className="w-full min-h-[44px] px-4 rounded-xl bg-sky-500 hover:bg-sky-400 active:scale-[0.99] text-slate-950 text-xs sm:text-sm font-bold tracking-wide uppercase flex items-center justify-center gap-2 shadow-lg shadow-sky-500/20 transition-all"
            >
              <Navigation className="w-4 h-4" />
              <span>{t.goToLocation}</span>
            </button>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => cycleMarker(-1)}
                  aria-label={t.previousDutyPointAria}
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => cycleMarker(1)}
                  aria-label={t.nextDutyPointAria}
                  className="min-w-[42px] min-h-[42px] rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <span className="ml-1 text-xs font-mono tabular-nums text-slate-400">
                  {selectedIndex + 1}/{dutyPoints.length}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {selectedHasGps ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (routeEnabled && routeDestId === selectedPoint.id) {
                          handleClearRoute();
                        } else {
                          handleShowRouteToPoint(selectedPoint.id);
                        }
                      }}
                      className={`min-h-[42px] px-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                        routeEnabled && routeDestId === selectedPoint.id
                          ? 'bg-blue-500 text-white hover:bg-blue-400'
                          : 'bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/45 text-blue-200'
                      }`}
                    >
                      <RouteIcon className="w-3.5 h-3.5" />
                      <span>
                        {routeEnabled && routeDestId === selectedPoint.id
                          ? t.hideRoute
                          : t.showRoute}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        centerOnGpsPoint(selectedPoint, Math.max(currentZoom, 18));
                        setInfoWindowPointId(selectedPoint.id);
                      }}
                      aria-label={t.focusDutyPointAria}
                      title={t.focusTitle}
                      className="min-w-[42px] min-h-[42px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center justify-center transition-colors"
                    >
                      <LocateFixed className="w-4 h-4 text-sky-400" />
                    </button>
                  </>
                ) : (
                  onQuickPickGps && (
                    <button
                      type="button"
                      onClick={() => onQuickPickGps(selectedPoint)}
                      className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Crosshair className="w-3.5 h-3.5 text-sky-400" />
                      <span>{t.setGps}</span>
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => onEditPoint(selectedPoint)}
                  className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Pencil className="w-3.5 h-3.5 text-sky-400" />
                  <span>{t.edit}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CampusSatelliteMap(props: CampusSatelliteMapProps) {
  const { t } = useLanguage();
  const apiKey =
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
  const [apiLoadError, setApiLoadError] = useState(false);

  if (!apiKey) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#070B12] p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#131924] border border-slate-800 p-6 text-center space-y-3 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center justify-center mx-auto">
            <MapPin className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-white">
            {t.mapsKeyMissingTitle}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            {t.mapsKeyMissingPrefix}{' '}
            <code className="px-1.5 py-0.5 rounded bg-[#0B0F17] text-sky-300">
              VITE_GOOGLE_MAPS_API_KEY
            </code>{' '}
            {t.mapsKeyMissingSuffix}
          </p>
        </div>
      </div>
    );
  }

  if (apiLoadError) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#070B12] p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#131924] border border-rose-500/35 p-6 text-center space-y-3 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 text-rose-300 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-base font-semibold text-white">
            {t.mapsLoadErrorTitle}
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            {t.mapsLoadErrorBody}
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider
      apiKey={apiKey}
      libraries={['marker', 'routes']}
      onError={() => setApiLoadError(true)}
    >
      <CampusRoadMapInner {...props} />
    </APIProvider>
  );
}
