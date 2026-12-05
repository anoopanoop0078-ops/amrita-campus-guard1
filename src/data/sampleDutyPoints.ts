import type { DutyCategory, DutyPoint, DutyStatus, MarkerColorOption } from '../types/duty';

export const MARKER_COLORS: MarkerColorOption[] = [
  { id: 'amber', label: 'Amber', hex: '#F59E0B', textColor: '#0F172A' },
  { id: 'sky', label: 'Sky Blue', hex: '#38BDF8', textColor: '#0F172A' },
  { id: 'emerald', label: 'Emerald', hex: '#10B981', textColor: '#0F172A' },
  { id: 'rose', label: 'Crimson Rose', hex: '#F43F5E', textColor: '#FFFFFF' },
  { id: 'violet', label: 'Violet', hex: '#8B5CF6', textColor: '#FFFFFF' },
  { id: 'cyan', label: 'Cyan', hex: '#06B6D4', textColor: '#0F172A' },
  { id: 'orange', label: 'Signal Orange', hex: '#F97316', textColor: '#0F172A' },
  { id: 'lime', label: 'Electric Lime', hex: '#84CC16', textColor: '#0F172A' },
  { id: 'pink', label: 'Magenta', hex: '#EC4899', textColor: '#FFFFFF' },
  { id: 'indigo', label: 'Indigo', hex: '#6366F1', textColor: '#FFFFFF' },
];

export const DUTY_CATEGORIES: DutyCategory[] = [
  'Gate',
  'Academic',
  'Road',
  'Parking',
  'Grounds',
  'Tech',
  'Perimeter',
];

export const DUTY_STATUSES: DutyStatus[] = ['Active', 'Patrol', 'Standby'];

export function getMarkerTextColor(hex: string): string {
  const matched = MARKER_COLORS.find((c) => c.hex.toLowerCase() === hex.toLowerCase());
  if (matched) {
    return matched.textColor;
  }
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#0F172A' : '#FFFFFF';
}

export const INITIAL_SAMPLE_DUTY_POINTS: DutyPoint[] = [
  {
    id: 'dp-1',
    number: 1,
    name: 'Main Gate',
    category: 'Gate',
    status: 'Active',
    color: '#F59E0B',
    x: 15.0,
    y: 64.5,
    gps: { lat: null, lng: null },
    shift: '24/7 Post',
    notes: 'Main Gate entrance along Amrita University Main Rd.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'dp-2',
    number: 2,
    name: 'College North',
    category: 'Academic',
    status: 'Active',
    color: '#38BDF8',
    x: 19.5,
    y: 45.5,
    gps: { lat: null, lng: null },
    shift: 'Day Shift',
    notes: 'North internal campus road checkpoint.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'dp-3',
    number: 3,
    name: 'Panchayath Road',
    category: 'Road',
    status: 'Patrol',
    color: '#10B981',
    x: 52.5,
    y: 46.0,
    gps: { lat: null, lng: null },
    shift: '24/7 Post',
    notes: 'Panchayath Road boundary access and patrol post.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'dp-4',
    number: 4,
    name: 'Ground Gate',
    category: 'Grounds',
    status: 'Active',
    color: '#F43F5E',
    x: 20.0,
    y: 34.5,
    gps: { lat: null, lng: null },
    shift: 'Day Shift',
    notes: 'Campus playground gate checkpoint.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'dp-5',
    number: 5,
    name: 'Amma Gate',
    category: 'Gate',
    status: 'Active',
    color: '#8B5CF6',
    x: 13.5,
    y: 25.8,
    gps: { lat: null, lng: null },
    shift: '24/7 Post',
    notes: 'Amma Gate junction along Amrita University Main Rd.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'dp-6',
    number: 6,
    name: 'Carpool',
    category: 'Parking',
    status: 'Patrol',
    color: '#06B6D4',
    x: 28.5,
    y: 11.5,
    gps: { lat: null, lng: null },
    shift: 'Day Shift',
    notes: 'Northern carpool zone along Amrita University Main Rd.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'dp-7',
    number: 7,
    name: 'College South',
    category: 'Academic',
    status: 'Active',
    color: '#F97316',
    x: 41.0,
    y: 69.5,
    gps: { lat: null, lng: null },
    shift: '24/7 Post',
    notes: 'Southern academic campus perimeter road checkpoint.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
  {
    id: 'dp-8',
    number: 8,
    name: 'Amrita Tech',
    category: 'Tech',
    status: 'Active',
    color: '#84CC16',
    x: 88.5,
    y: 55.5,
    gps: { lat: null, lng: null },
    shift: '24/7 Post',
    notes: 'Eastern campus boundary checkpoint near Vallikavu-Kinarmukku Rd.',
    updatedAt: '2026-12-05T08:00:00.000Z',
  },
];
