export type TreeStatus = 'Healthy' | 'Needs Attention' | 'Critical' | 'Dead';

export type CareAction =
  | 'Watering'
  | 'Fertilizing'
  | 'Pruning'
  | 'Health Inspection'
  | 'Pest Inspection';

export type VisitScheduleStatus = 'Completed' | 'Pending' | 'Overdue';

export type CampusZoneCategory = 'hostel' | 'academic' | 'garden';

export type UserRole =
  | 'Administrator'
  | 'Eco-club Volunteer'
  | 'Campus Gardener';

export interface PlacePhotoAttribution {
  displayName: string;
  uri?: string;
}

export interface LivePlacePhoto {
  uri: string;
  attribution: PlacePhotoAttribution | null;
}

export interface CampusPlace {
  placeId: string;
  name: string;
  category: CampusZoneCategory;
  address: string;
  lat: number;
  lng: number;
  photo: LivePlacePhoto | null;
}

export interface CampusAnchor {
  lat: number;
  lng: number;
  displayName: string;
  formattedAddress: string;
  placeId: string;
  photos: LivePlacePhoto[];
}

export interface TreeRecord {
  id: number;
  tag: string;
  species: string;
  location: string;
  planted_on: string;
  status: TreeStatus;
}

export interface CareVisitRecord {
  id: number;
  tree_id: number;
  volunteer_id: number;
  date: string;
  action: CareAction;
  note: string;
  photo_path?: string | null;
  completed?: boolean;
}

export interface PhotoRecord {
  id?: number;
  tree_id: number;
  date: string;
  path: string;
  caption?: string;
  status_at_date?: TreeStatus;
  uploaded_by?: string;
}

export interface HealthHistoryRecord {
  id: number;
  tree_id: number;
  previous_status: TreeStatus | null;
  new_status: TreeStatus;
  date: string;
  recorded_by: string;
  note: string;
}

export interface VolunteerRecord {
  id: number;
  name: string;
  role: string;
}

export type TreeAlertReason =
  | 'critical_status'
  | 'overdue_inspection'
  | 'long_no_care'
  | 'declining_health';

export interface TreeRiskAlert {
  tree_id: number;
  tag: string;
  species: string;
  location: string;
  status: TreeStatus;
  reasons: TreeAlertReason[];
  reasonLabels: string[];
  daysSinceCare: number | null;
  overdueCount: number;
  lastVisitDate: string | null;
}

export interface TreeWithDetails extends TreeRecord {
  photo: PhotoRecord | null;
  photos: PhotoRecord[];
  healthHistory: HealthHistoryRecord[];
  livePlacePhoto: LivePlacePhoto | null;
  zoneCategory: CampusZoneCategory;
  coordinates: [number, number] | null;
  visitCount: number;
  lastVisitDate: string | null;
  ageDays: number;
  alerts: TreeAlertReason[];
  alertLabels: string[];
}

export interface EnrichedCareVisit extends CareVisitRecord {
  tree_tag: string;
  tree_species: string;
  tree_location: string;
  tree_status: TreeStatus;
  volunteer_name: string;
  volunteer_role: string;
  schedule_status: VisitScheduleStatus;
}

export interface CohortSurvivalMetric {
  periodDays: 30 | 90 | 180;
  label: string;
  cutoffDate: string;
  eligibleTrees: number;
  survivingTrees: number;
  deadTrees: number;
  excludedTooYoung: number;
  survivalRate: number | null;
}

export interface GrowthUpdateItem {
  id: string;
  tree_id: number;
  tree_tag: string;
  tree_species: string;
  tree_location: string;
  date: string;
  type: 'photo' | 'health_change' | 'plantation';
  title: string;
  detail: string;
  status: TreeStatus;
  photo_path?: string | null;
}

export interface DashboardSummary {
  reportingDate: string;
  totalTrees: number;
  healthyTrees: number;
  needsAttentionTrees: number;
  criticalTrees: number;
  deadTrees: number;
  survivingTrees: number;
  totalCareVisits: number;
  completedVisits: number;
  pendingVisits: number;
  overdueVisits: number;
  survivalRate: number;
  cohorts: CohortSurvivalMetric[];
  attentionAlerts: TreeRiskAlert[];
  recentTrees: TreeWithDetails[];
  recentActivities: EnrichedCareVisit[];
  upcomingTasks: EnrichedCareVisit[];
  recentGrowthUpdates: GrowthUpdateItem[];
  monthlyActivity: {
    month: string;
    visits: number;
    planted: number;
  }[];
  zoneBreakdown: {
    category: string;
    trees: number;
    healthy: number;
  }[];
}

export interface SpeciesSurvivalMetric {
  species: string;
  shortName: string;
  total: number;
  surviving: number;
  healthy: number;
  dead: number;
  survivalRate: number;
}

export interface SurvivalAnalyticsData {
  reportingDate: string;
  totalPlanted: number;
  survivingTrees: number;
  deadTrees: number;
  overallSurvivalRate: number;
  statusCounts: {
    Healthy: number;
    'Needs Attention': number;
    Critical: number;
    Dead: number;
  };
  cohorts: CohortSurvivalMetric[];
  speciesSurvival: SpeciesSurvivalMetric[];
  zoneBreakdown: {
    category: string;
    trees: number;
    surviving: number;
    healthy: number;
    dead: number;
    survivalRate: number;
  }[];
  monthlyActivity: {
    month: string;
    visits: number;
    planted: number;
  }[];
  atRiskTrees: TreeRiskAlert[];
}

export interface TreeCareSuggestion {
  source: 'gemini' | 'mock';
  sourceLabel: string;
  speciesProfile: string;
  wateringAdvice: string;
  careTips: string[];
  inspectionReminders: string[];
  stressSigns: string[];
  recommendedAction: CareAction;
  recommendedNote: string;
  urgencyLabel: string;
}

export type AppPage =
  | 'dashboard'
  | 'map-list'
  | 'add-tree'
  | 'tree-details'
  | 'care-schedule'
  | 'analytics'
  | 'care-assistant'
  | 'users';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  department: string;
}

export interface RolePermissions {
  canCreateTree: boolean;
  canEditTreeMeta: boolean;
  canUpdateTreeHealth: boolean;
  canDeleteTree: boolean;
  canLogCareVisit: boolean;
  canCompleteCareVisit: boolean;
  canManageUsers: boolean;
}
