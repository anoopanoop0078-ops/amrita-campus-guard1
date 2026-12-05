export type GuardType = 'HR' | 'DW' | 'AGENCY';

export const GUARD_TYPES: GuardType[] = ['HR', 'DW', 'AGENCY'];

export interface Guard {
  id: string;
  name: string;
  phone?: string;
  badgeNumber?: string;
  type: GuardType;
  createdAt: string;
  updatedAt: string;
}

export interface GuardInput {
  name: string;
  phone?: string;
  badgeNumber?: string;
  type?: GuardType;
}
