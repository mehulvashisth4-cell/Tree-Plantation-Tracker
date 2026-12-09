import type {
  AuthUser,
  CampusAnchor,
  CampusPlace,
  CampusZoneCategory,
  CareAction,
  DashboardSummary,
  EnrichedCareVisit,
  RolePermissions,
  SurvivalAnalyticsData,
  TreeCareSuggestion,
  TreeRecord,
  TreeStatus,
  TreeWithDetails,
  UserRole,
  VolunteerRecord,
} from '../types/models';

export const CAMPUS_SEARCH_QUERY: string;
export const CAMPUS_HERO_PHOTO: string;
export const CAMPUS_LOCATIONS: {
  name: string;
  offset: [number, number];
  category: CampusZoneCategory;
}[];
export const TREE_SPECIES_LIST: string[];
export const CARE_ACTIONS: CareAction[];
export const TREE_STATUSES: TreeStatus[];
export const USER_ROLES: UserRole[];
export const DEMO_ACCOUNTS: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  department: string;
}[];

export function getTodayIso(): string;
export function getRolePermissions(role: UserRole): RolePermissions;
export function getCurrentUser(): AuthUser | null;
export function getCurrentPermissions(): RolePermissions;

export function setCampusAnchor(anchor: CampusAnchor): void;
export function getCampusAnchor(): CampusAnchor | null;
export function getDiscoveredCampusPlaces(): CampusPlace[];
export function syncDiscoveredCampusPlaces(
  anchor: CampusAnchor,
  discoveredPlaces: CampusPlace[]
): void;
export function getTreeCoordinates(
  tree: TreeRecord,
  anchorOverride?: CampusAnchor | null
): [number, number] | null;

export function loginUser(payload: {
  email: string;
  password: string;
}): Promise<AuthUser>;
export function registerUser(payload: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  department: string;
}): Promise<AuthUser>;
export function logoutUser(): Promise<void>;

export function getPublicTreePassport(tag: string): Promise<{
  tree: TreeWithDetails;
  visits: EnrichedCareVisit[];
  reportingDate: string;
}>;

export function getTrees(): Promise<TreeWithDetails[]>;
export function getTreeById(treeId: number): Promise<{
  tree: TreeWithDetails;
  visits: EnrichedCareVisit[];
}>;
export function createTree(payload: {
  tag: string;
  species: string;
  location: string;
  planted_on: string;
  status: TreeStatus;
  photoDataUrl?: string | null;
  photoCaption?: string;
}): Promise<TreeWithDetails>;
export function updateTree(
  treeId: number,
  updates: {
    tag?: string;
    species?: string;
    location?: string;
    planted_on?: string;
    status?: TreeStatus;
    healthNote?: string;
    photoDataUrl?: string | null;
    photoCaption?: string;
  }
): Promise<TreeWithDetails>;
export function deleteTree(treeId: number): Promise<{ deleted: boolean; id: number }>;

export function getCareVisits(): Promise<EnrichedCareVisit[]>;
export function getVolunteers(): Promise<VolunteerRecord[]>;
export function createCareVisit(payload: {
  tree_id: number;
  volunteerName: string;
  date: string;
  action: CareAction;
  note: string;
  markCompleted?: boolean;
  photoDataUrl?: string | null;
}): Promise<EnrichedCareVisit>;
export function markCareVisitCompleted(visitId: number): Promise<EnrichedCareVisit>;

export function getDashboardSummary(): Promise<DashboardSummary>;
export function getSurvivalAnalytics(): Promise<SurvivalAnalyticsData>;
export function getCareSuggestion(treeId: number): Promise<TreeCareSuggestion>;

export function getUsers(): Promise<AuthUser[]>;
export function updateUserRole(userId: number, role: UserRole): Promise<AuthUser>;
