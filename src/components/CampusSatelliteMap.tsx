import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Footprints,
  Loader2,
  LocateFixed,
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

const DEFAULT_FALLBACK_CENTER = { lat: 20.5937, lng: 78.9629 };
const DEFAULT_FALLBACK_ZOOM = 5;
const DETAIL_ZOOM = 17;
const NAV_WALK_ZOOM = 18;
const NAV_DRIVE_ZOOM = 17;
const MIN_MAP_ZOOM = 2;
const MAX_MAP_ZOOM = 19;
const ROUTE_REROUTE_COOLDOWN_MS = 10000;
const ARRIVAL_RADIUS_METERS = 20;

type RouteTravelMode = 'WALKING' | 'DRIVING';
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
  canEdit?: boolean;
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

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

function createDutyMarkerIcon(
  point: DutyPoint,
  options: {
    isSelected: boolean;
    isSearchHighlighted: boolean;
    isDimmed: boolean;
    showLabel: boolean;
  }
): L.DivIcon {
  const { isSelected, isSearchHighlighted, isDimmed, showLabel } = options;
  const textColor = getMarkerTextColor(point.color);
  const showNamePill = isSelected || showLabel || isSearchHighlighted;

  const badgeSize = isSelected ? 40 : 32;
  const ringStyle = isSelected
    ? 'box-shadow: 0 0 0 3px #ffffff, 0 0 0 6px rgba(56, 189, 248, 0.45), 0 8px 20px rgba(0,0,0,0.65); transform: scale(1.06);'
    : 'box-shadow: 0 0 0 2px #0B0F17, 0 4px 12px rgba(0,0,0,0.55);';

  const labelHtml = showNamePill
    ? `<span style="
        margin-bottom: 4px;
        padding: 2px 8px;
        border-radius: 8px;
        font-size: 11px;
        font-weight: 600;
        white-space: nowrap;
        background: ${isSelected ? 'rgba(11,15,23,0.96)' : 'rgba(11,15,23,0.90)'};
        color: ${isSelected ? '#ffffff' : '#f1f5f9'};
        border: 1px solid ${isSelected ? '#38bdf8' : 'rgba(51,65,85,0.9)'};
        box-shadow: 0 8px 18px rgba(0,0,0,0.45);
        pointer-events: none;
      "><span style="font-family: ui-monospace, monospace; opacity: 0.78; margin-right: 4px;">${escapeHtml(
        String(point.number)
      )}.</span>${escapeHtml(point.name)}</span>`
    : '';

  const html = `
    <div style="
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      opacity: ${isDimmed ? '0.4' : '1'};
      transition: opacity 150ms ease;
      cursor: pointer;
      transform: translate(-50%, ${showNamePill ? '-100%' : '-50%'});
    ">
      ${labelHtml}
      <span style="
        width: ${badgeSize}px;
        height: ${badgeSize}px;
        border-radius: 9999px;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: 'JetBrains Mono', ui-monospace, monospace;
        font-weight: 700;
        font-size: 12px;
        background-color: ${escapeHtml(point.color)};
        color: ${escapeHtml(textColor)};
        ${ringStyle}
      ">${escapeHtml(String(point.number))}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: '',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, showNamePill ? -48 : -20],
  });
}

function createUserLocationIcon(
  heading: number | null,
  navigating: boolean
): L.DivIcon {
  const hasHeading = heading != null && Number.isFinite(heading);
  const rotation = hasHeading ? normalizeAngleDegrees(heading!) : 0;

  const html = hasHeading
    ? `
      <div style="
        position: relative;
        width: 44px;
        height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        transform: translate(-50%, -50%) rotate(${rotation}deg);
        transition: transform 200ms ease-out;
        cursor: pointer;
      ">
        <svg viewBox="0 0 44 44" width="44" height="44" style="position:absolute;inset:0;pointer-events:none;">
          <defs>
            <linearGradient id="osmNavConeGrad" x1="0%" y1="100%" x2="0%" y2="0%">
              <stop offset="0%" stop-color="#3B82F6" stop-opacity="0.5" />
              <stop offset="100%" stop-color="#60A5FA" stop-opacity="0" />
            </linearGradient>
          </defs>
          <path d="M22 22 L11 3 Q22 0 33 3 Z" fill="url(#osmNavConeGrad)" />
        </svg>
        <div style="
          position: relative;
          width: 24px;
          height: 24px;
          border-radius: 9999px;
          background: #2563EB;
          border: 2.5px solid #ffffff;
          box-shadow: 0 3px 12px rgba(37,99,235,0.85);
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <svg viewBox="0 0 16 16" width="14" height="14" fill="#ffffff">
            <path d="M8 2L13 13L8 10.5L3 13L8 2Z" />
          </svg>
        </div>
      </div>
    `
    : `
      <div style="
        position: relative;
        width: 40px;
        height: 40px;
        display: flex;
        align-items: center;
        justify-content: center;
        transform: translate(-50%, -50%);
        cursor: pointer;
      ">
        <span style="
          position: absolute;
          width: ${navigating ? 32 : 28}px;
          height: ${navigating ? 32 : 28}px;
          border-radius: 9999px;
          background: rgba(59, 130, 246, 0.28);
          border: 1px solid rgba(96, 165, 250, 0.55);
        "></span>
        <span style="
          position: relative;
          width: 16px;
          height: 16px;
          border-radius: 9999px;
          background: #2563EB;
          border: 2.5px solid #ffffff;
          box-shadow: 0 2px 8px rgba(37, 99, 235, 0.78);
        "></span>
      </div>
    `;

  return L.divIcon({
    html,
    className: '',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -14],
  });
}

function createPickedDraftIcon(label: string): L.DivIcon {
  const html = `
    <div style="
      display: flex;
      flex-direction: column;
      align-items: center;
      transform: translate(-50%, -100%);
      pointer-events: none;
    ">
      <div style="
        padding: 2px 8px;
        margin-bottom: 4px;
        border-radius: 6px;
        background: #38bdf8;
        color: #020617;
        font-size: 10px;
        font-weight: 700;
        white-space: nowrap;
        box-shadow: 0 6px 14px rgba(0,0,0,0.45);
      ">${escapeHtml(label)}</div>
      <div style="
        width: 30px;
        height: 30px;
        border-radius: 9999px;
        background: #38bdf8;
        color: #020617;
        border: 3px solid #ffffff;
        box-shadow: 0 6px 16px rgba(0,0,0,0.5);
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 700;
        font-size: 14px;
      ">+</div>
    </div>
  `;

  return L.divIcon({
    html,
    className: '',
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function buildDutyPointPopupElement(
  point: DutyPoint,
  language: Language,
  t: TranslationBundle,
  canEdit: boolean,
  onEdit: (point: DutyPoint) => void
): HTMLElement {
  const container = document.createElement('div');
  container.className = 'p-3 text-slate-100 space-y-2 min-w-[215px] max-w-[265px]';

  // Header row
  const header = document.createElement('div');
  header.className = 'flex items-center gap-2 pr-4';

  const numBadge = document.createElement('span');
  numBadge.className =
    'w-6 h-6 rounded-md flex items-center justify-center font-mono font-bold text-xs shrink-0';
  numBadge.style.backgroundColor = point.color;
  numBadge.style.color = getMarkerTextColor(point.color);
  numBadge.textContent = String(point.number);

  const titleWrap = document.createElement('div');
  titleWrap.className = 'min-w-0';

  const titleEl = document.createElement('div');
  titleEl.className = 'text-xs font-bold text-white leading-tight truncate';
  titleEl.textContent = point.name;

  const metaEl = document.createElement('div');
  metaEl.className = 'text-[11px] text-slate-400 truncate';
  metaEl.textContent = `${translateCategory(point.category, language)} · ${translateStatus(
    point.status,
    language
  )}`;

  titleWrap.appendChild(titleEl);
  titleWrap.appendChild(metaEl);
  header.appendChild(numBadge);
  header.appendChild(titleWrap);
  container.appendChild(header);

  // Shift row
  const shiftEl = document.createElement('div');
  shiftEl.className = 'text-[11px] text-slate-300';
  shiftEl.append(`${t.shiftLabel} `);
  const shiftValue = document.createElement('span');
  shiftValue.className = 'text-slate-100 font-medium';
  shiftValue.textContent = point.shift;
  shiftEl.appendChild(shiftValue);
  container.appendChild(shiftEl);

  // Notes row
  if (point.notes) {
    const notesEl = document.createElement('p');
    notesEl.className = 'text-[11px] text-slate-300 leading-snug line-clamp-2 m-0';
    notesEl.textContent = point.notes;
    container.appendChild(notesEl);
  }

  // Footer coordinates + Edit button (Admin-only when Supabase enabled)
  const footer = document.createElement('div');
  footer.className =
    'pt-1.5 border-t border-slate-800 flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-emerald-400';

  const coordSpan = document.createElement('span');
  if (hasValidGps(point.gps)) {
    coordSpan.textContent = `${point.gps!.lat!.toFixed(5)}, ${point.gps!.lng!.toFixed(5)}`;
  }

  footer.appendChild(coordSpan);

  if (canEdit) {
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className =
      'px-2 py-1 rounded bg-sky-500 hover:bg-sky-400 text-slate-950 font-sans font-semibold text-[11px] cursor-pointer';
    editBtn.textContent = t.edit;
    editBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      onEdit(point);
    });
    footer.appendChild(editBtn);
  }

  container.appendChild(footer);

  return container;
}

function buildUserLocationPopupElement(
  location: UserLocationState,
  t: TranslationBundle
): HTMLElement {
  const container = document.createElement('div');
  container.className = 'p-3 text-slate-100 space-y-1 min-w-[210px]';

  const head = document.createElement('div');
  head.className = 'flex items-center gap-1.5 pr-4';

  const dot = document.createElement('span');
  dot.className = 'w-2.5 h-2.5 rounded-full bg-blue-500 border border-white shrink-0';

  const label = document.createElement('span');
  label.className = 'text-xs font-bold text-blue-300';
  label.textContent = t.yourLiveLocation;

  head.appendChild(dot);
  head.appendChild(label);
  container.appendChild(head);

  const coords = document.createElement('div');
  coords.className = 'text-[11px] font-mono tabular-nums text-slate-200';
  coords.textContent = `${t.latShort} ${location.lat.toFixed(6)} · ${t.lngShort} ${location.lng.toFixed(6)}`;
  container.appendChild(coords);

  const acc = document.createElement('div');
  acc.className = 'text-[10px] text-slate-400';
  acc.textContent = t.gpsAccuracyLiveText(location.accuracy);
  container.appendChild(acc);

  return container;
}

interface OsrmApiResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      coordinates?: Array<[number, number]>;
    };
  }>;
}

async function fetchSingleOsrmEndpoint(
  url: string,
  signal: AbortSignal
): Promise<{
  status: number;
  data: OsrmApiResponse | null;
}> {
  const res = await fetch(url, { signal });
  if (!res.ok) {
    return { status: res.status, data: null };
  }
  const data = (await res.json()) as OsrmApiResponse;
  return { status: res.status, data };
}

async function fetchOsmRoute(
  origin: LatLngPoint,
  dest: LatLngPoint,
  mode: RouteTravelMode,
  signal: AbortSignal
): Promise<{ summary: RouteSummary | null; error: RouteErrorState | null }> {
  const coords = `${origin.lng},${origin.lat};${dest.lng},${dest.lat}`;
  const query = 'overview=full&geometries=geojson';

  // Primary free OpenStreetMap routing servers (FOSSGIS OSRM foot & car profiles, zero API key required)
  const primaryUrl =
    mode === 'WALKING'
      ? `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${coords}?${query}`
      : `https://routing.openstreetmap.de/routed-car/route/v1/driving/${coords}?${query}`;

  // Fallback public OSRM server if routed-foot / routed-car is unavailable
  const fallbackUrl = `https://router.project-osrm.org/route/v1/driving/${coords}?${query}`;

  let responseData: OsrmApiResponse | null = null;
  let lastStatus = 0;
  let usedCarFallbackForWalk = false;

  try {
    const primary = await fetchSingleOsrmEndpoint(primaryUrl, signal);
    lastStatus = primary.status;
    if (primary.data && primary.data.code === 'Ok' && primary.data.routes?.length) {
      responseData = primary.data;
    }
  } catch (err) {
    if (signal.aborted) {
      return { summary: null, error: null };
    }
    console.warn('[Routing] Primary OSM routing endpoint failed, trying OSRM fallback:', err);
  }

  if (!responseData && !signal.aborted) {
    try {
      const fallback = await fetchSingleOsrmEndpoint(fallbackUrl, signal);
      lastStatus = fallback.status;
      if (fallback.data && fallback.data.code === 'Ok' && fallback.data.routes?.length) {
        responseData = fallback.data;
        usedCarFallbackForWalk = mode === 'WALKING';
      }
    } catch (err) {
      if (signal.aborted) {
        return { summary: null, error: null };
      }
      console.error('[Routing] OSRM fallback request failed:', err);
      return { summary: null, error: { kind: 'generic' } };
    }
  }

  if (signal.aborted) {
    return { summary: null, error: null };
  }

  if (!responseData) {
    if (lastStatus === 429) {
      return { summary: null, error: { kind: 'quota' } };
    }
    return { summary: null, error: { kind: 'generic' } };
  }

  const primaryRoute = responseData.routes?.[0];
  const rawCoords = primaryRoute?.geometry?.coordinates ?? [];
  if (!primaryRoute || rawCoords.length < 2) {
    return { summary: null, error: { kind: 'zero_results' } };
  }

  const path: LatLngPoint[] = rawCoords.map(([lng, lat]) => ({ lat, lng }));
  const distanceMeters = primaryRoute.distance ?? 0;
  const durationMillis = usedCarFallbackForWalk
    ? Math.round((distanceMeters / 1.35) * 1000)
    : Math.round((primaryRoute.duration ?? 0) * 1000);

  return {
    summary: {
      distanceMeters,
      durationMillis,
      path,
    },
    error: null,
  };
}

export function CampusSatelliteMap({
  dutyPoints,
  canEdit = true,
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

  // Leaflet instance & layer refs
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const dutyMarkersRef = useRef<Record<string, L.Marker>>({});
  const userMarkerRef = useRef<L.Marker | null>(null);
  const userAccuracyCircleRef = useRef<L.Circle | null>(null);
  const pickedMarkerRef = useRef<L.Marker | null>(null);
  const routeCasingRef = useRef<L.Polyline | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);

  // Popup state
  const [infoWindowPointId, setInfoWindowPointId] = useState<string | null>(null);

  // User live GPS state (continuous watchPosition tracking)
  const [userLocation, setUserLocation] = useState<UserLocationState | null>(null);
  const [animatedUserPos, setAnimatedUserPos] = useState<LatLngPoint | null>(null);
  const animatedPosRef = useRef<LatLngPoint | null>(null);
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
  const initialNavCameraAppliedRef = useRef(false);
  const offRouteCountRef = useRef(0);
  const lastRerouteAtRef = useRef(0);
  const lastFetchedRouteKeyRef = useRef<string | null>(null);
  const lastFittedRouteTriggerRef = useRef(0);
  const fullRoutePathRef = useRef<LatLngPoint[]>([]);

  // Live callback/state refs for Leaflet event listeners
  const navigatingRef = useRef(navigating);
  navigatingRef.current = navigating;
  const followUserRef = useRef(followUser);
  followUserRef.current = followUser;
  const isPickingLocationRef = useRef(isPickingLocation);
  isPickingLocationRef.current = isPickingLocation;
  const onPickLocationRef = useRef(onPickLocation);
  onPickLocationRef.current = onPickLocation;
  const onSelectPointRef = useRef(onSelectPoint);
  onSelectPointRef.current = onSelectPoint;
  const onEditPointRef = useRef(onEditPoint);
  onEditPointRef.current = onEditPoint;
  const dutyPointsRef = useRef(dutyPoints);
  dutyPointsRef.current = dutyPoints;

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
    // Intentionally computed once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [currentZoom, setCurrentZoom] = useState<number>(initialCamera.zoom);
  const didInitialFitRef = useRef(false);

  // Initialize Leaflet + OpenStreetMap standard road tiles
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [initialCamera.center.lat, initialCamera.center.lng],
      zoom: initialCamera.zoom,
      minZoom: MIN_MAP_ZOOM,
      maxZoom: MAX_MAP_ZOOM,
      zoomControl: false,
      attributionControl: false,
    });

    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
      maxZoom: MAX_MAP_ZOOM,
      maxNativeZoom: 19,
    }).addTo(map);

    map.on('zoomend', () => {
      setCurrentZoom(Math.round(map.getZoom()));
    });

    map.on('dragstart', () => {
      if (navigatingRef.current && followUserRef.current) {
        setFollowUser(false);
      }
    });

    map.on('click', (ev: L.LeafletMouseEvent) => {
      if (isPickingLocationRef.current && onPickLocationRef.current) {
        onPickLocationRef.current({
          lat: Number(ev.latlng.lat.toFixed(6)),
          lng: Number(ev.latlng.lng.toFixed(6)),
        });
        return;
      }

      if (navigatingRef.current) return;

      onSelectPointRef.current(null);
      setInfoWindowPointId(null);
    });

    mapRef.current = map;
    setMapReady(true);

    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
      dutyMarkersRef.current = {};
      userMarkerRef.current = null;
      userAccuracyCircleRef.current = null;
      pickedMarkerRef.current = null;
      routeCasingRef.current = null;
      routeLineRef.current = null;
    };
  }, [initialCamera]);

  // Invalidate Leaflet container size cleanly when entering/exiting Full-Screen Navigation Mode or container resizes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapContainerRef.current) return;

    const rafId = window.requestAnimationFrame(() => {
      map.invalidateSize();
    });

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(mapContainerRef.current);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [mapReady, navigating]);

  const fitAllGpsPoints = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const valid = dutyPointsRef.current.filter((p) => hasValidGps(p.gps));
    if (valid.length >= 2) {
      const bounds = L.latLngBounds(
        valid.map((p) => [p.gps!.lat!, p.gps!.lng!] as [number, number])
      );
      if (userLocation) {
        bounds.extend([userLocation.lat, userLocation.lng]);
      }
      map.fitBounds(bounds, {
        paddingTopLeft: [24, 80],
        paddingBottomRight: [72, 160],
        maxZoom: DETAIL_ZOOM,
      });
      return;
    }
    if (valid.length === 1) {
      map.setView([valid[0].gps!.lat!, valid[0].gps!.lng!], DETAIL_ZOOM, {
        animate: true,
      });
      return;
    }
    if (userLocation) {
      map.setView([userLocation.lat, userLocation.lng], DETAIL_ZOOM, {
        animate: true,
      });
      return;
    }
    map.setView(
      [DEFAULT_FALLBACK_CENTER.lat, DEFAULT_FALLBACK_CENTER.lng],
      DEFAULT_FALLBACK_ZOOM,
      { animate: true }
    );
  }, [userLocation]);

  // Fit bounds once on initial load when multiple GPS points exist
  useEffect(() => {
    if (!mapReady || didInitialFitRef.current) return;
    didInitialFitRef.current = true;
    if (!focusRequest && gpsPoints.length >= 2) {
      fitAllGpsPoints();
    }
  }, [mapReady, focusRequest, gpsPoints.length, fitAllGpsPoints]);

  const centerOnGpsPoint = useCallback((point: DutyPoint, targetZoom = DETAIL_ZOOM) => {
    const map = mapRef.current;
    if (!map || !hasValidGps(point.gps)) return;
    const existingZoom = map.getZoom();
    map.setView(
      [point.gps!.lat!, point.gps!.lng!],
      Math.max(existingZoom, targetZoom),
      { animate: true }
    );
  }, []);

  // Respond to external focus requests (e.g., from Home, Details "Show in Map", or saving GPS)
  useEffect(() => {
    if (!mapReady || !focusRequest) return;
    const target = dutyPointsRef.current.find((p) => p.id === focusRequest.pointId);
    if (!target) return;

    if (hasValidGps(target.gps)) {
      centerOnGpsPoint(target, DETAIL_ZOOM);
      setInfoWindowPointId(target.id);
    } else {
      setInfoWindowPointId(null);
    }
  }, [mapReady, focusRequest, centerOnGpsPoint]);

  const selectedPoint = useMemo(
    () => dutyPoints.find((p) => p.id === selectedPointId) ?? null,
    [dutyPoints, selectedPointId]
  );

  const selectedIndex = useMemo(
    () => (selectedPoint ? dutyPoints.findIndex((p) => p.id === selectedPoint.id) : -1),
    [dutyPoints, selectedPoint]
  );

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

  const handleDutyMarkerClick = useCallback(
    (point: DutyPoint) => {
      if (isPickingLocationRef.current && onPickLocationRef.current && hasValidGps(point.gps)) {
        onPickLocationRef.current({
          lat: point.gps!.lat!,
          lng: point.gps!.lng!,
        });
        return;
      }
      if (navigatingRef.current) {
        if (hasValidGps(point.gps)) {
          centerOnGpsPoint(point, DETAIL_ZOOM);
        }
        return;
      }
      onSelectPointRef.current(point.id);
      setInfoWindowPointId(point.id);
      centerOnGpsPoint(point, DETAIL_ZOOM);
    },
    [centerOnGpsPoint]
  );

  // Sync Duty Point Markers and their Popups onto Leaflet
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const activeIds = new Set<string>();

    gpsPoints.forEach((point, index) => {
      activeIds.add(point.id);
      const lat = point.gps!.lat!;
      const lng = point.gps!.lng!;

      const isRouteDest = navigating && routeDestId === point.id;
      const isSelected = navigating ? isRouteDest : point.id === selectedPointId;
      const isSearchHighlighted =
        !navigating && mapSearch.trim() !== '' && matchingIds.has(point.id);
      const isDimmed = navigating
        ? !isRouteDest
        : mapSearch.trim() !== '' && !matchingIds.has(point.id);
      const showLabel = navigating ? isRouteDest : showAllLabels;
      const zIndexOffset = isSelected ? 1000 : isSearchHighlighted ? 900 : 100 + index;

      const icon = createDutyMarkerIcon(point, {
        isSelected,
        isSearchHighlighted,
        isDimmed,
        showLabel,
      });

      const existingMarker = dutyMarkersRef.current[point.id];
      const popupEl = buildDutyPointPopupElement(point, language, t, canEdit, (pt) =>
        onEditPointRef.current(pt)
      );

      if (existingMarker) {
        const curLatLng = existingMarker.getLatLng();
        if (curLatLng.lat !== lat || curLatLng.lng !== lng) {
          existingMarker.setLatLng([lat, lng]);
        }
        existingMarker.setIcon(icon);
        existingMarker.setZIndexOffset(zIndexOffset);
        existingMarker.off('click');
        existingMarker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          handleDutyMarkerClick(point);
        });
        if (existingMarker.getPopup()) {
          existingMarker.setPopupContent(popupEl);
        } else {
          existingMarker.bindPopup(popupEl, {
            className: 'campus-leaflet-popup',
            maxWidth: 270,
          });
        }
      } else {
        const marker = L.marker([lat, lng], {
          icon,
          zIndexOffset,
          title: `${point.number}. ${point.name}`,
        })
          .bindPopup(popupEl, {
            className: 'campus-leaflet-popup',
            maxWidth: 270,
          })
          .addTo(map);

        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          handleDutyMarkerClick(point);
        });

        marker.on('popupclose', () => {
          setInfoWindowPointId((curr) => (curr === point.id ? null : curr));
        });

        dutyMarkersRef.current[point.id] = marker;
      }
    });

    // Remove deleted or GPS-cleared markers
    Object.keys(dutyMarkersRef.current).forEach((id) => {
      if (!activeIds.has(id)) {
        dutyMarkersRef.current[id].remove();
        delete dutyMarkersRef.current[id];
      }
    });
  }, [
    mapReady,
    gpsPoints,
    selectedPointId,
    navigating,
    routeDestId,
    mapSearch,
    matchingIds,
    showAllLabels,
    language,
    t,
    canEdit,
    handleDutyMarkerClick,
  ]);

  // Open or close active duty point popup cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (isPickingLocation || navigating || !infoWindowPointId) {
      map.closePopup();
      return;
    }

    const marker = dutyMarkersRef.current[infoWindowPointId];
    if (marker && !marker.isPopupOpen()) {
      marker.openPopup();
    }
  }, [mapReady, infoWindowPointId, isPickingLocation, navigating]);

  // Sync Draft GPS Pick Marker when picking location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (isPickingLocation && hasValidGps(pickedGps)) {
      const lat = pickedGps!.lat!;
      const lng = pickedGps!.lng!;
      const icon = createPickedDraftIcon(t.currentSavedGpsPin);
      if (pickedMarkerRef.current) {
        pickedMarkerRef.current.setLatLng([lat, lng]);
        pickedMarkerRef.current.setIcon(icon);
      } else {
        pickedMarkerRef.current = L.marker([lat, lng], {
          icon,
          zIndexOffset: 1900,
          interactive: false,
        }).addTo(map);
      }
    } else if (pickedMarkerRef.current) {
      pickedMarkerRef.current.remove();
      pickedMarkerRef.current = null;
    }
  }, [mapReady, isPickingLocation, pickedGps, t.currentSavedGpsPin]);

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
            const z = activeMap.getZoom();
            activeMap.setView([nextLoc.lat, nextLoc.lng], Math.max(z, DETAIL_ZOOM), {
              animate: true,
            });
          }
        },
        (geoError) => {
          if (cancelled) return;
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
  }, [watchSession]);

  // Smoothly animate user GPS dot/arrow between consecutive fixes
  useEffect(() => {
    if (!userLocation) {
      animatedPosRef.current = null;
      setAnimatedUserPos(null);
      return;
    }

    const targetPos: LatLngPoint = { lat: userLocation.lat, lng: userLocation.lng };
    const startPos = animatedPosRef.current;

    if (!startPos) {
      animatedPosRef.current = targetPos;
      setAnimatedUserPos(targetPos);
      return;
    }

    const jumpMeters = calculateDistanceMeters(startPos, targetPos);
    if (jumpMeters < 0.2 || jumpMeters > 300) {
      animatedPosRef.current = targetPos;
      setAnimatedUserPos(targetPos);
      return;
    }

    let rafId = 0;
    const durationMs = 450;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = {
        lat: startPos.lat + (targetPos.lat - startPos.lat) * eased,
        lng: startPos.lng + (targetPos.lng - startPos.lng) * eased,
      };
      animatedPosRef.current = next;
      setAnimatedUserPos(next);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [userLocation?.lat, userLocation?.lng]);

  // Sync Blue User Location Marker & Accuracy Circle on Leaflet Map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (!userLocation || !animatedUserPos) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      userAccuracyCircleRef.current?.remove();
      userAccuracyCircleRef.current = null;
      return;
    }

    const pos: [number, number] = [animatedUserPos.lat, animatedUserPos.lng];
    const icon = createUserLocationIcon(userLocation.heading, navigating);
    const popupEl = buildUserLocationPopupElement(userLocation, t);

    if (userAccuracyCircleRef.current) {
      userAccuracyCircleRef.current.setLatLng(pos);
      userAccuracyCircleRef.current.setRadius(Math.min(Math.max(userLocation.accuracy, 5), 250));
    } else {
      userAccuracyCircleRef.current = L.circle(pos, {
        radius: Math.min(Math.max(userLocation.accuracy, 5), 250),
        color: '#3B82F6',
        weight: 1,
        opacity: 0.45,
        fillColor: '#3B82F6',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(map);
    }

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng(pos);
      userMarkerRef.current.setIcon(icon);
      if (userMarkerRef.current.getPopup()) {
        userMarkerRef.current.setPopupContent(popupEl);
      }
    } else {
      const marker = L.marker(pos, {
        icon,
        zIndexOffset: 2000,
        title: t.yourCurrentGpsTitle(userLocation.accuracy),
      })
        .bindPopup(popupEl, {
          className: 'campus-leaflet-popup',
          maxWidth: 250,
        })
        .addTo(map);

      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (!navigatingRef.current) {
          setInfoWindowPointId(null);
          marker.openPopup();
        }
      });

      userMarkerRef.current = marker;
    }
  }, [mapReady, animatedUserPos, userLocation, navigating, t]);

  // Center map immediately if a queued "My Location" request arrived before map mounted
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || !centerOnNextFixRef.current || !userLocation) return;
    centerOnNextFixRef.current = false;
    const z = map.getZoom();
    map.setView([userLocation.lat, userLocation.lng], Math.max(z, DETAIL_ZOOM), {
      animate: true,
    });
  }, [mapReady, userLocation]);

  const handleZoomIn = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.min(MAX_MAP_ZOOM, map.getZoom() + 1));
  };

  const handleZoomOut = () => {
    const map = mapRef.current;
    if (!map) return;
    map.setZoom(Math.max(MIN_MAP_ZOOM, map.getZoom() - 1));
  };

  const handleLocateUser = () => {
    const map = mapRef.current;
    setGeoNoticeDismissed(true);

    if (navigating) {
      setFollowUser(true);
      if (userLocation && map) {
        const targetZoom = Math.max(
          map.getZoom(),
          travelMode === 'WALKING' ? NAV_WALK_ZOOM : NAV_DRIVE_ZOOM
        );
        map.setView([userLocation.lat, userLocation.lng], targetZoom, {
          animate: true,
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
      const z = map.getZoom();
      map.setView([userLocation.lat, userLocation.lng], Math.max(z, DETAIL_ZOOM), {
        animate: true,
      });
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

  // Fetch & render OSM/OSRM route polyline on Leaflet
  useEffect(() => {
    const map = mapRef.current;
    const active =
      routeEnabled &&
      routeDestPoint != null &&
      hasValidGps(routeDestPoint.gps) &&
      routeOrigin != null;

    if (!active || !map || !mapReady || !routeOrigin || !routeDestPoint?.gps) {
      routeCasingRef.current?.remove();
      routeCasingRef.current = null;
      routeLineRef.current?.remove();
      routeLineRef.current = null;
      fullRoutePathRef.current = [];
      lastFetchedRouteKeyRef.current = null;
      setRouteLoading(false);
      return;
    }

    const destLat = routeDestPoint.gps.lat!;
    const destLng = routeDestPoint.gps.lng!;
    const requestKey = `${routeOrigin.lat},${routeOrigin.lng}->${destLat},${destLng}:${travelMode}`;

    const drawPolylines = (coords: LatLngPoint[]) => {
      const latLngs: [number, number][] = coords.map((pt) => [pt.lat, pt.lng]);

      if (routeCasingRef.current) {
        routeCasingRef.current.setLatLngs(latLngs);
        routeCasingRef.current.setStyle({
          weight: navigating ? 10 : 8,
          opacity: hasArrived ? 0.2 : 0.72,
        });
      } else {
        routeCasingRef.current = L.polyline(latLngs, {
          color: '#0F172A',
          weight: navigating ? 10 : 8,
          opacity: hasArrived ? 0.2 : 0.72,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }

      if (routeLineRef.current) {
        routeLineRef.current.setLatLngs(latLngs);
        routeLineRef.current.setStyle({
          weight: navigating ? 6 : 5,
          opacity: hasArrived ? 0.35 : 0.98,
        });
      } else {
        routeLineRef.current = L.polyline(latLngs, {
          color: '#3B82F6',
          weight: navigating ? 6 : 5,
          opacity: hasArrived ? 0.35 : 0.98,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(map);
      }
    };

    const fitRouteBounds = (coords: LatLngPoint[]) => {
      if (coords.length < 2) return;
      const bounds = L.latLngBounds(coords.map((pt) => [pt.lat, pt.lng] as [number, number]));
      const paddingTopLeft: [number, number] = navigating ? [24, 96] : [24, 120];
      const paddingBottomRight: [number, number] = navigating ? [64, 185] : [76, 220];
      map.fitBounds(bounds, { paddingTopLeft, paddingBottomRight });
    };

    if (lastFetchedRouteKeyRef.current === requestKey) {
      if (fullRoutePathRef.current.length >= 2) {
        drawPolylines(
          navigating && liveRemainingPath && liveRemainingPath.length >= 2 && !hasArrived
            ? liveRemainingPath
            : fullRoutePathRef.current
        );
      }
      if (routeFitTrigger > lastFittedRouteTriggerRef.current && fullRoutePathRef.current.length >= 2) {
        lastFittedRouteTriggerRef.current = routeFitTrigger;
        fitRouteBounds(fullRoutePathRef.current);
      }
      setRouteLoading(false);
      return;
    }

    const controller = new AbortController();
    setRouteLoading(true);

    fetchOsmRoute(routeOrigin, { lat: destLat, lng: destLng }, travelMode, controller.signal)
      .then(({ summary, error }) => {
        if (controller.signal.aborted) return;
        lastFetchedRouteKeyRef.current = requestKey;
        setRouteLoading(false);
        setIsRerouting(false);

        if (error || !summary) {
          setRouteSummary(null);
          setRouteErrorState(error ?? { kind: 'generic' });
          return;
        }

        fullRoutePathRef.current = summary.path;
        drawPolylines(summary.path);
        setRouteSummary(summary);
        setRouteErrorState(null);

        if (!navigating && routeFitTrigger !== lastFittedRouteTriggerRef.current) {
          lastFittedRouteTriggerRef.current = routeFitTrigger;
          fitRouteBounds(summary.path);
        } else if (
          navigating &&
          routeFitTrigger > lastFittedRouteTriggerRef.current &&
          routeFitTrigger > 1
        ) {
          lastFittedRouteTriggerRef.current = routeFitTrigger;
          fitRouteBounds(summary.path);
        }
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        lastFetchedRouteKeyRef.current = requestKey;
        setRouteLoading(false);
        setIsRerouting(false);
        setRouteSummary(null);
        setRouteErrorState({ kind: 'generic' });
      });

    return () => {
      controller.abort();
    };
  }, [
    mapReady,
    routeEnabled,
    routeDestPoint,
    routeOrigin,
    travelMode,
    navigating,
    hasArrived,
    routeFitTrigger,
    liveRemainingPath,
  ]);

  // Update remaining polyline path smoothly while navigating without re-fetching
  useEffect(() => {
    if (!routeEnabled || !routeLineRef.current || !routeCasingRef.current) return;

    if (hasArrived) {
      routeLineRef.current.setStyle({ opacity: 0.25 });
      routeCasingRef.current.setStyle({ opacity: 0.15 });
      return;
    }

    const activeCoords =
      navigating && liveRemainingPath && liveRemainingPath.length >= 2
        ? liveRemainingPath
        : fullRoutePathRef.current;

    if (activeCoords.length >= 2) {
      const latLngs: [number, number][] = activeCoords.map((pt) => [pt.lat, pt.lng]);
      routeLineRef.current.setLatLngs(latLngs);
      routeCasingRef.current.setLatLngs(latLngs);
      routeLineRef.current.setStyle({ opacity: 0.98 });
      routeCasingRef.current.setStyle({ opacity: 0.72 });
    }
  }, [routeEnabled, navigating, hasArrived, liveRemainingPath]);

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

    // 1. Arrival detection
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

    // 2. Remaining distance, ETA & polyline progress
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

    // 3. Smart off-route deviation recalculation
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

  // Continuous live camera centering while following user
  useEffect(() => {
    const map = mapRef.current;
    if (!navigating || !followUser || !map || !userLocation) return;

    const targetZoom = travelMode === 'WALKING' ? NAV_WALK_ZOOM : NAV_DRIVE_ZOOM;
    const shouldSetZoom = !initialNavCameraAppliedRef.current;
    initialNavCameraAppliedRef.current = true;

    const nextZoom = shouldSetZoom ? Math.max(map.getZoom(), targetZoom) : map.getZoom();
    map.setView([userLocation.lat, userLocation.lng], nextZoom, { animate: true });
  }, [navigating, followUser, mapReady, userLocation, travelMode]);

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
    lastFetchedRouteKeyRef.current = null;
    fullRoutePathRef.current = [];
    setNavigating(false);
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
      lastFetchedRouteKeyRef.current = null;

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

      onSelectPoint(targetPointId);
      setInfoWindowPointId(null);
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
        <div className="absolute top-3 left-3 right-3 pt-safe z-[500] flex justify-center pointer-events-none">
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
                      {t.liveNavModeLabel(travelMode, false)}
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

              {routeEnabled && routeOrigin && (
                <button
                  type="button"
                  onClick={() => {
                    setFollowUser(true);
                    const map = mapRef.current;
                    if (map && userLocation) {
                      map.setView(
                        [userLocation.lat, userLocation.lng],
                        Math.max(
                          map.getZoom(),
                          travelMode === 'WALKING' ? NAV_WALK_ZOOM : NAV_DRIVE_ZOOM
                        ),
                        { animate: true }
                      );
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
        <div className="absolute top-3 left-3 right-3 z-[450] flex flex-col gap-2 pointer-events-none">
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
                    <div className="absolute left-0 right-0 top-12 rounded-2xl bg-[#131924]/95 backdrop-blur-md border border-slate-700/80 shadow-2xl overflow-hidden max-h-60 overflow-y-auto z-[600]">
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

              {/* Pending GPS Helper Strip (Admin-only when Supabase enabled) */}
              {canEdit && pendingGpsPoints.length > 0 && (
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

      {/* Leaflet OpenStreetMap Road Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full z-0" />

      {/* Ergonomic Right-Side Map Controls: My Location / Recenter Button + Zoom Controls */}
      <div
        className={`absolute right-3 z-[450] flex flex-col items-end gap-2 transition-all duration-200 ${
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
        <div className="absolute left-3 right-3 bottom-3 pb-safe z-[500] flex justify-center pointer-events-none">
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
        <div className="absolute left-3 right-3 sm:right-auto sm:w-[390px] bottom-3 z-[500] rounded-2xl bg-[#131924]/95 backdrop-blur-md border border-slate-700/85 p-4 shadow-2xl">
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
                  canEdit &&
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
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onEditPoint(selectedPoint)}
                    className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Pencil className="w-3.5 h-3.5 text-sky-400" />
                    <span>{t.edit}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
