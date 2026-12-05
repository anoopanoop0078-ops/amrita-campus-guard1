export const MAX_DUTY_POINTS = 76;

export type DutyCategory =
  | 'Gate'
  | 'Academic'
  | 'Road'
  | 'Parking'
  | 'Grounds'
  | 'Tech'
  | 'Perimeter';

export type DutyStatus = 'Active' | 'Patrol' | 'Standby';

export interface MarkerColorOption {
  id: string;
  label: string;
  hex: string;
  textColor: string;
}

export interface GpsCoordinates {
  lat: number | null;
  lng: number | null;
}

export interface DutyPoint {
  id: string;
  number: number;
  name: string;
  category: DutyCategory;
  status: DutyStatus;
  color: string;
  /** Percentage X coordinate (0-100) on the reference campus map */
  x: number;
  /** Percentage Y coordinate (0-100) on the reference campus map */
  y: number;
  /** Optional real-world GPS coordinates (to be populated when field-surveyed) */
  gps?: GpsCoordinates;
  shift: string;
  notes: string;
  /** Optional shift-specific instructions shown on the Duty Point Details screen */
  dayInstructions?: string;
  nightInstructions?: string;
  updatedAt: string;
}

export type DutyPointInput = Omit<DutyPoint, 'id' | 'updatedAt'>;

export function hasValidGps(gps?: GpsCoordinates | null): boolean {
  return (
    gps != null &&
    gps.lat != null &&
    gps.lng != null &&
    Number.isFinite(gps.lat) &&
    Number.isFinite(gps.lng)
  );
}
