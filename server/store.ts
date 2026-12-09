import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuthUser,
  CampusZoneCategory,
  CareAction,
  CareVisitRecord,
  CohortSurvivalMetric,
  DashboardSummary,
  EnrichedCareVisit,
  GrowthUpdateItem,
  HealthHistoryRecord,
  PhotoRecord,
  RolePermissions,
  SpeciesSurvivalMetric,
  SurvivalAnalyticsData,
  TreeAlertReason,
  TreeCareSuggestion,
  TreeRecord,
  TreeRiskAlert,
  TreeStatus,
  TreeWithDetails,
  UserRole,
  VisitScheduleStatus,
  VolunteerRecord,
} from '../src/types/models.ts';

export const TREE_STATUSES: TreeStatus[] = [
  'Healthy',
  'Needs Attention',
  'Critical',
  'Dead',
];

export const CARE_ACTIONS: CareAction[] = [
  'Watering',
  'Fertilizing',
  'Pruning',
  'Health Inspection',
  'Pest Inspection',
];

export const USER_ROLES: UserRole[] = [
  'Administrator',
  'Campus Gardener',
  'Eco-club Volunteer',
];

export const TREE_SPECIES_LIST = [
  'Neem (Azadirachta indica)',
  'Banyan (Ficus benghalensis)',
  'Peepal (Ficus religiosa)',
  'Gulmohar (Delonix regia)',
  'Ashoka (Saraca asoca)',
  'Mango (Mangifera indica)',
  'Jamun (Syzygium cumini)',
  'Amaltas (Cassia fistula)',
  'Arjun (Terminalia arjuna)',
  'Kadamba (Neolamarckia cadamba)',
  'Bottle Brush (Callistemon citrinus)',
  'Bougainvillea (Bougainvillea spectabilis)',
];

const REAL_TREE_SPECIES_PHOTOS: { match: string; path: string }[] = [
  { match: 'neem', path: '/tree-photos/neem.jpg' },
  { match: 'peepal', path: '/tree-photos/peepal.jpg' },
  { match: 'ashoka', path: '/tree-photos/ashoka.jpg' },
  { match: 'gulmohar', path: '/tree-photos/gulmohar.jpg' },
  { match: 'banyan', path: '/tree-photos/banyan.jpg' },
  { match: 'mango', path: '/tree-photos/mango.jpg' },
  { match: 'jamun', path: '/tree-photos/jamun.jpg' },
  { match: 'amaltas', path: '/tree-photos/amaltas.jpg' },
  { match: 'arjun', path: '/tree-photos/arjun.jpg' },
  { match: 'kadamba', path: '/tree-photos/kadamba.jpg' },
  { match: 'bottle', path: '/tree-photos/bottlebrush.jpg' },
  { match: 'bougainvillea', path: '/tree-photos/bougainvillea.jpg' },
  { match: 'jacaranda', path: '/tree-photos/bougainvillea.jpg' },
];

export function getSpeciesRealPhoto(species: string): string {
  const lower = String(species || '').toLowerCase();
  const matched = REAL_TREE_SPECIES_PHOTOS.find((entry) =>
    lower.includes(entry.match)
  );
  return matched ? matched.path : '/tree-photos/neem.jpg';
}

export interface StoredUserRecord {
  id: number;
  name: string;
  email: string;
  passwordSalt: string;
  passwordHash: string;
  role: UserRole;
  department: string;
}

export interface DatabaseSchema {
  version: number;
  trees: TreeRecord[];
  care_visits: CareVisitRecord[];
  photos: PhotoRecord[];
  health_history: HealthHistoryRecord[];
  volunteers: VolunteerRecord[];
  users: StoredUserRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'campus-tree-db.json');
const DB_VERSION = 3;

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function offsetDays(deltaDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function diffDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toUtc = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.max(0, Math.round((toUtc - fromUtc) / 86400000));
}

export function hashPassword(password: string, existingSalt?: string) {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(
  password: string,
  salt: string,
  expectedHash: string
): boolean {
  const computed = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (computed.length !== expected.length) return false;
  return crypto.timingSafeEqual(computed, expected);
}

export function toPublicUser(user: StoredUserRecord): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
  };
}

export function getRolePermissions(role: UserRole): RolePermissions {
  if (role === 'Administrator') {
    return {
      canCreateTree: true,
      canEditTreeMeta: true,
      canUpdateTreeHealth: true,
      canDeleteTree: true,
      canLogCareVisit: true,
      canCompleteCareVisit: true,
      canManageUsers: true,
    };
  }
  if (role === 'Campus Gardener') {
    return {
      canCreateTree: false,
      canEditTreeMeta: false,
      canUpdateTreeHealth: true,
      canDeleteTree: false,
      canLogCareVisit: true,
      canCompleteCareVisit: true,
      canManageUsers: false,
    };
  }
  return {
    canCreateTree: false,
    canEditTreeMeta: false,
    canUpdateTreeHealth: false,
    canDeleteTree: false,
    canLogCareVisit: true,
    canCompleteCareVisit: false,
    canManageUsers: false,
  };
}

export function inferZoneCategory(location: string): CampusZoneCategory {
  const lower = String(location || '').toLowerCase();
  if (lower.includes('hostel') || lower.includes('wings')) return 'hostel';
  if (
    lower.includes('garden') ||
    lower.includes('park') ||
    lower.includes('ground') ||
    lower.includes('lawn') ||
    lower.includes('courtyard') ||
    lower.includes('green')
  ) {
    return 'garden';
  }
  return 'academic';
}

const HEALTH_SEVERITY: Record<TreeStatus, number> = {
  Healthy: 0,
  'Needs Attention': 1,
  Critical: 2,
  Dead: 3,
};

const ALERT_LABELS: Record<TreeAlertReason, string> = {
  critical_status: 'Marked Critical — urgent intervention required',
  overdue_inspection: 'Overdue maintenance or inspection task',
  long_no_care: 'No recorded care visit for 21+ days',
  declining_health: 'Declining health trend on recent inspection',
};

function createSeedDatabase(): DatabaseSchema {
  const adminPass = process.env.ADMIN_PASSCODE?.trim() || 'admin123';
  const adminCreds = hashPassword(adminPass);
  const gardenerCreds = hashPassword('gardener123');
  const volunteerCreds = hashPassword('volunteer123');

  const users: StoredUserRecord[] = [
    {
      id: 1,
      name: 'Dr. Ananya Verma',
      email: 'admin@gla.ac.in',
      passwordSalt: adminCreds.salt,
      passwordHash: adminCreds.hash,
      role: 'Administrator',
      department: 'Environmental Sustainability Office',
    },
    {
      id: 2,
      name: 'Ramesh Patel',
      email: 'gardener@gla.ac.in',
      passwordSalt: gardenerCreds.salt,
      passwordHash: gardenerCreds.hash,
      role: 'Campus Gardener',
      department: 'Horticulture & Grounds Maintenance',
    },
    {
      id: 3,
      name: 'Rohan Deshmukh',
      email: 'volunteer@gla.ac.in',
      passwordSalt: volunteerCreds.salt,
      passwordHash: volunteerCreds.hash,
      role: 'Eco-club Volunteer',
      department: 'NSS Green Campus Eco-Club',
    },
  ];

  const volunteers: VolunteerRecord[] = [
    { id: 1, name: 'Rohan Deshmukh', role: 'Eco-club Volunteer' },
    { id: 2, name: 'Meera Nair', role: 'Eco-club Volunteer' },
    { id: 3, name: 'Ramesh Patel', role: 'Campus Gardener' },
    { id: 4, name: 'Dr. Ananya Verma', role: 'Administrator' },
    { id: 5, name: 'Suresh Yadav', role: 'Campus Gardener' },
    { id: 6, name: 'Priya Sharma', role: 'Eco-club Volunteer' },
  ];

  // 16 realistic campus trees spanning 14 days to 390 days so 30/90/180-day cohorts
  // have distinct eligible populations and clear survival percentages.
  const trees: TreeRecord[] = [
    // >= 180 days cohort (7 trees: 6 surviving, 1 dead -> 85.7%)
    {
      id: 1,
      tag: 'T-001',
      species: 'Neem (Azadirachta indica)',
      location: 'Academic Block I Courtyard',
      planted_on: offsetDays(-390),
      status: 'Healthy',
    },
    {
      id: 2,
      tag: 'T-002',
      species: 'Banyan (Ficus benghalensis)',
      location: 'Central Campus Botanical Lawn',
      planted_on: offsetDays(-345),
      status: 'Healthy',
    },
    {
      id: 3,
      tag: 'T-003',
      species: 'Peepal (Ficus religiosa)',
      location: 'Academic Block II East Walk',
      planted_on: offsetDays(-298),
      status: 'Needs Attention',
    },
    {
      id: 4,
      tag: 'T-004',
      species: 'Gulmohar (Delonix regia)',
      location: 'Hostel Avenue Green Belt',
      planted_on: offsetDays(-265),
      status: 'Healthy',
    },
    {
      id: 5,
      tag: 'T-005',
      species: 'Ashoka (Saraca asoca)',
      location: 'Central Library Front Garden',
      planted_on: offsetDays(-242),
      status: 'Dead',
    },
    {
      id: 6,
      tag: 'T-006',
      species: 'Mango (Mangifera indica)',
      location: 'Campus Orchard & Eco Park',
      planted_on: offsetDays(-215),
      status: 'Critical',
    },
    {
      id: 7,
      tag: 'T-007',
      species: 'Jamun (Syzygium cumini)',
      location: 'Girls Hostel Perimeter Lawn',
      planted_on: offsetDays(-192),
      status: 'Healthy',
    },

    // 90–179 days cohort (4 trees: 3 surviving, 1 dead)
    {
      id: 8,
      tag: 'T-008',
      species: 'Amaltas (Cassia fistula)',
      location: 'Engineering Block IV Lawn',
      planted_on: offsetDays(-162),
      status: 'Dead',
    },
    {
      id: 9,
      tag: 'T-009',
      species: 'Arjun (Terminalia arjuna)',
      location: 'Sports Ground Perimeter Garden',
      planted_on: offsetDays(-138),
      status: 'Healthy',
    },
    {
      id: 10,
      tag: 'T-010',
      species: 'Kadamba (Neolamarckia cadamba)',
      location: 'Main Auditorium Park',
      planted_on: offsetDays(-118),
      status: 'Needs Attention',
    },
    {
      id: 11,
      tag: 'T-011',
      species: 'Neem (Azadirachta indica)',
      location: 'Boys Hostel Courtyard Lawn',
      planted_on: offsetDays(-96),
      status: 'Healthy',
    },

    // 30–89 days cohort (3 trees: 3 surviving)
    {
      id: 12,
      tag: 'T-012',
      species: 'Bottle Brush (Callistemon citrinus)',
      location: 'Central Campus Botanical Lawn',
      planted_on: offsetDays(-68),
      status: 'Critical',
    },
    {
      id: 13,
      tag: 'T-013',
      species: 'Ashoka (Saraca asoca)',
      location: 'Academic Block III Walkway',
      planted_on: offsetDays(-52),
      status: 'Healthy',
    },
    {
      id: 14,
      tag: 'T-014',
      species: 'Gulmohar (Delonix regia)',
      location: 'Main Gate Plantation Drive',
      planted_on: offsetDays(-38),
      status: 'Healthy',
    },

    // < 30 days cohort (2 newly planted saplings — excluded from 30/90/180 cohorts)
    {
      id: 15,
      tag: 'T-015',
      species: 'Bougainvillea (Bougainvillea spectabilis)',
      location: 'Central Library Front Garden',
      planted_on: offsetDays(-19),
      status: 'Healthy',
    },
    {
      id: 16,
      tag: 'T-016',
      species: 'Mango (Mangifera indica)',
      location: 'Campus Orchard & Eco Park',
      planted_on: offsetDays(-11),
      status: 'Needs Attention',
    },
  ];

  // Dated photographs for growth timeline & before/after comparison
  const photos: PhotoRecord[] = [
    {
      id: 1,
      tree_id: 1,
      date: offsetDays(-390),
      path: '/tree-photos/neem.jpg',
      caption: 'Initial plantation registration after monsoon pit preparation',
      status_at_date: 'Healthy',
      uploaded_by: 'Dr. Ananya Verma',
    },
    {
      id: 2,
      tree_id: 1,
      date: offsetDays(-180),
      path: '/tree-photos/campus-canopy.jpg',
      caption: '6-month canopy check — strong upright stem and dense green shoots',
      status_at_date: 'Healthy',
      uploaded_by: 'Ramesh Patel',
    },
    {
      id: 3,
      tree_id: 1,
      date: offsetDays(-6),
      path: '/tree-photos/neem.jpg',
      caption: 'Latest seasonal inspection — vigorous foliage, zero pest spotting',
      status_at_date: 'Healthy',
      uploaded_by: 'Rohan Deshmukh',
    },
    {
      id: 4,
      tree_id: 2,
      date: offsetDays(-345),
      path: '/tree-photos/banyan.jpg',
      caption: 'Sapling planted in Central Botanical Lawn with tree guard',
      status_at_date: 'Healthy',
      uploaded_by: 'Dr. Ananya Verma',
    },
    {
      id: 5,
      tree_id: 2,
      date: offsetDays(-25),
      path: '/tree-photos/banyan.jpg',
      caption: 'Canopy widening cleanly; aerial rootlets beginning to establish',
      status_at_date: 'Healthy',
      uploaded_by: 'Ramesh Patel',
    },
    {
      id: 6,
      tree_id: 3,
      date: offsetDays(-298),
      path: '/tree-photos/peepal.jpg',
      caption: 'Plantation day record — healthy root ball and bamboo stakes',
      status_at_date: 'Healthy',
      uploaded_by: 'Dr. Ananya Verma',
    },
    {
      id: 7,
      tree_id: 3,
      date: offsetDays(-14),
      path: '/tree-photos/peepal.jpg',
      caption: 'Lower leaf yellowing noted after dry spell; flagged Needs Attention',
      status_at_date: 'Needs Attention',
      uploaded_by: 'Ramesh Patel',
    },
    {
      id: 8,
      tree_id: 6,
      date: offsetDays(-215),
      path: '/tree-photos/mango.jpg',
      caption: 'Grafted Mango sapling planted in Campus Orchard',
      status_at_date: 'Healthy',
      uploaded_by: 'Dr. Ananya Verma',
    },
    {
      id: 9,
      tree_id: 6,
      date: offsetDays(-10),
      path: '/tree-photos/mango.jpg',
      caption: 'Severe leaf curl & mealybug spotting documented during pest check',
      status_at_date: 'Critical',
      uploaded_by: 'Ramesh Patel',
    },
    {
      id: 10,
      tree_id: 12,
      date: offsetDays(-68),
      path: '/tree-photos/bottlebrush.jpg',
      caption: 'Plantation day — installed near botanical walkway',
      status_at_date: 'Healthy',
      uploaded_by: 'Dr. Ananya Verma',
    },
    {
      id: 11,
      tree_id: 12,
      date: offsetDays(-8),
      path: '/tree-photos/bottlebrush.jpg',
      caption: 'Wilting crown observed after irrigation line disruption',
      status_at_date: 'Critical',
      uploaded_by: 'Suresh Yadav',
    },
    {
      id: 12,
      tree_id: 14,
      date: offsetDays(-38),
      path: '/tree-photos/gulmohar.jpg',
      caption: 'Planted during campus sustainability drive at Main Gate',
      status_at_date: 'Healthy',
      uploaded_by: 'Dr. Ananya Verma',
    },
    {
      id: 13,
      tree_id: 14,
      date: offsetDays(-3),
      path: '/tree-photos/gulmohar.jpg',
      caption: '30-day milestone reached — fresh feathery foliage flourishing',
      status_at_date: 'Healthy',
      uploaded_by: 'Rohan Deshmukh',
    },
  ];

  // Health condition transition history (enables declining-health detection)
  const health_history: HealthHistoryRecord[] = [
    {
      id: 1,
      tree_id: 1,
      previous_status: null,
      new_status: 'Healthy',
      date: offsetDays(-390),
      recorded_by: 'Dr. Ananya Verma',
      note: 'Registered in healthy condition after plantation.',
    },
    {
      id: 2,
      tree_id: 3,
      previous_status: null,
      new_status: 'Healthy',
      date: offsetDays(-298),
      recorded_by: 'Dr. Ananya Verma',
      note: 'Initial plantation registration.',
    },
    {
      id: 3,
      tree_id: 3,
      previous_status: 'Healthy',
      new_status: 'Needs Attention',
      date: offsetDays(-14),
      recorded_by: 'Ramesh Patel',
      note: 'Dry topsoil and minor leaf drop around lower branches.',
    },
    {
      id: 4,
      tree_id: 5,
      previous_status: 'Critical',
      new_status: 'Dead',
      date: offsetDays(-62),
      recorded_by: 'Ramesh Patel',
      note: 'Verified no cambium recovery after fungal root rot; scheduled pit replacement.',
    },
    {
      id: 5,
      tree_id: 6,
      previous_status: 'Healthy',
      new_status: 'Needs Attention',
      date: offsetDays(-45),
      recorded_by: 'Ramesh Patel',
      note: 'Early leaf curl noticed on eastern crown.',
    },
    {
      id: 6,
      tree_id: 6,
      previous_status: 'Needs Attention',
      new_status: 'Critical',
      date: offsetDays(-10),
      recorded_by: 'Ramesh Patel',
      note: 'Escalated to Critical due to mealybug infestation and moisture stress.',
    },
    {
      id: 7,
      tree_id: 8,
      previous_status: 'Critical',
      new_status: 'Dead',
      date: offsetDays(-35),
      recorded_by: 'Dr. Ananya Verma',
      note: 'Sapling failed after severe heat stress; documented for replacement.',
    },
    {
      id: 8,
      tree_id: 10,
      previous_status: 'Healthy',
      new_status: 'Needs Attention',
      date: offsetDays(-16),
      recorded_by: 'Suresh Yadav',
      note: 'Soil compaction around basin reducing water infiltration.',
    },
    {
      id: 9,
      tree_id: 12,
      previous_status: 'Needs Attention',
      new_status: 'Critical',
      date: offsetDays(-8),
      recorded_by: 'Suresh Yadav',
      note: 'Severe wilting after nearby pipe repair cut off regular watering.',
    },
    {
      id: 10,
      tree_id: 16,
      previous_status: 'Healthy',
      new_status: 'Needs Attention',
      date: offsetDays(-3),
      recorded_by: 'Ramesh Patel',
      note: 'Mild transplant shock observed; needs shade net and steady watering.',
    },
  ];

  // 28 care visits across Completed, Overdue, and Upcoming (including Pest Inspection)
  const care_visits: CareVisitRecord[] = [
    // Completed historical & recent care visits
    {
      id: 1,
      tree_id: 1,
      volunteer_id: 3,
      date: offsetDays(-120),
      action: 'Fertilizing',
      note: 'Applied 2 kg vermicompost and neem cake around root basin.',
      completed: true,
    },
    {
      id: 2,
      tree_id: 1,
      volunteer_id: 1,
      date: offsetDays(-6),
      action: 'Health Inspection',
      note: 'Canopy vigor strong; terminal shoots clean with zero pest damage.',
      photo_path: '/tree-photos/neem.jpg',
      completed: true,
    },
    {
      id: 3,
      tree_id: 2,
      volunteer_id: 3,
      date: offsetDays(-25),
      action: 'Pruning',
      note: 'Trimmed low overhanging shoots along botanical lawn pathway.',
      completed: true,
    },
    {
      id: 4,
      tree_id: 2,
      volunteer_id: 2,
      date: offsetDays(-8),
      action: 'Watering',
      note: 'Deep basin soak (20L) and fresh dry-leaf mulch ring added.',
      completed: true,
    },
    {
      id: 5,
      tree_id: 3,
      volunteer_id: 3,
      date: offsetDays(-34),
      action: 'Watering',
      note: 'Routine 15L watering completed; basin edges reshaped.',
      completed: true,
    },
    {
      id: 6,
      tree_id: 4,
      volunteer_id: 5,
      date: offsetDays(-15),
      action: 'Pruning',
      note: 'Removed dead twigs and balanced crown symmetry.',
      completed: true,
    },
    {
      id: 7,
      tree_id: 4,
      volunteer_id: 6,
      date: offsetDays(-4),
      action: 'Watering',
      note: 'Evening drip watering completed; healthy new leaf flush.',
      completed: true,
    },
    {
      id: 8,
      tree_id: 5,
      volunteer_id: 3,
      date: offsetDays(-62),
      action: 'Health Inspection',
      note: 'Confirmed root rot mortality after two unsuccessful recovery treatments.',
      completed: true,
    },
    {
      id: 9,
      tree_id: 6,
      volunteer_id: 3,
      date: offsetDays(-10),
      action: 'Pest Inspection',
      note: 'Identified mealybug clusters under young leaves; applied organic neem oil spray.',
      photo_path: '/tree-photos/mango.jpg',
      completed: true,
    },
    {
      id: 10,
      tree_id: 7,
      volunteer_id: 1,
      date: offsetDays(-28),
      action: 'Watering',
      note: 'Standard irrigation completed near hostel perimeter.',
      completed: true,
    },
    {
      id: 11,
      tree_id: 9,
      volunteer_id: 5,
      date: offsetDays(-11),
      action: 'Fertilizing',
      note: 'Top-dressed root zone with composted manure before seasonal growth.',
      completed: true,
    },
    {
      id: 12,
      tree_id: 10,
      volunteer_id: 2,
      date: offsetDays(-32),
      action: 'Watering',
      note: 'Slow watering performed; noted soil crusting around collar.',
      completed: true,
    },
    {
      id: 13,
      tree_id: 11,
      volunteer_id: 6,
      date: offsetDays(-7),
      action: 'Pest Inspection',
      note: 'Checked bark and leaf undersides for aphids; tree completely clean.',
      completed: true,
    },
    {
      id: 14,
      tree_id: 12,
      volunteer_id: 5,
      date: offsetDays(-29),
      action: 'Watering',
      note: 'Watered sapling; noticed reduced pressure in adjacent tap line.',
      completed: true,
    },
    {
      id: 15,
      tree_id: 13,
      volunteer_id: 1,
      date: offsetDays(-5),
      action: 'Watering',
      note: '12L manual watering and weed clearing inside tree guard.',
      completed: true,
    },
    {
      id: 16,
      tree_id: 14,
      volunteer_id: 1,
      date: offsetDays(-3),
      action: 'Health Inspection',
      note: '30-day post-plantation check passed; strong stem and healthy foliage.',
      photo_path: '/tree-photos/gulmohar.jpg',
      completed: true,
    },
    {
      id: 17,
      tree_id: 15,
      volunteer_id: 2,
      date: offsetDays(-4),
      action: 'Watering',
      note: 'Establishment watering (10L) and tightened support bamboo stake.',
      completed: true,
    },
    {
      id: 18,
      tree_id: 16,
      volunteer_id: 3,
      date: offsetDays(-3),
      action: 'Health Inspection',
      note: 'Checked newly planted Mango sapling; mild droop from midday heat.',
      completed: true,
    },
    {
      id: 19,
      tree_id: 1,
      volunteer_id: 4,
      date: offsetDays(-55),
      action: 'Pest Inspection',
      note: 'Routine quarterly pest audit completed with clean canopy score.',
      completed: true,
    },
    {
      id: 20,
      tree_id: 9,
      volunteer_id: 4,
      date: offsetDays(-42),
      action: 'Health Inspection',
      note: '90-day cohort verification: Arjun sapling thriving along sports ground.',
      completed: true,
    },

    // Overdue uncompleted tasks (4)
    {
      id: 21,
      tree_id: 3,
      volunteer_id: 3,
      date: offsetDays(-5),
      action: 'Health Inspection',
      note: 'Follow-up inspection for yellowing leaves and soil moisture deficit.',
      completed: false,
    },
    {
      id: 22,
      tree_id: 6,
      volunteer_id: 3,
      date: offsetDays(-2),
      action: 'Pest Inspection',
      note: 'Second neem-oil treatment and mealybug eradication check on Mango crown.',
      completed: false,
    },
    {
      id: 23,
      tree_id: 12,
      volunteer_id: 5,
      date: offsetDays(-3),
      action: 'Watering',
      note: 'Emergency deep basin soak (20L) and mulch restoration for wilting Bottle Brush.',
      completed: false,
    },
    {
      id: 24,
      tree_id: 10,
      volunteer_id: 1,
      date: offsetDays(-1),
      action: 'Fertilizing',
      note: 'Loosen compacted soil basin and add organic compost around Kadamba roots.',
      completed: false,
    },

    // Upcoming pending tasks (4)
    {
      id: 25,
      tree_id: 16,
      volunteer_id: 2,
      date: offsetDays(1),
      action: 'Watering',
      note: 'Morning slow watering (12L) and inspect shade net tie-downs.',
      completed: false,
    },
    {
      id: 26,
      tree_id: 2,
      volunteer_id: 5,
      date: offsetDays(2),
      action: 'Pest Inspection',
      note: 'Seasonal bark & foliage check on mature Banyan canopy.',
      completed: false,
    },
    {
      id: 27,
      tree_id: 7,
      volunteer_id: 6,
      date: offsetDays(3),
      action: 'Watering',
      note: 'Scheduled 15L watering and basin weeding along Hostel lawn.',
      completed: false,
    },
    {
      id: 28,
      tree_id: 14,
      volunteer_id: 4,
      date: offsetDays(5),
      action: 'Fertilizing',
      note: 'Post-30-day organic nutrient boost for Main Gate Gulmohar sapling.',
      completed: false,
    },
  ];

  // Expand campus inventory with 20 additional GLA University trees (T-017 to T-036)
  // across all four planting cohorts, species, and health categories.
  const extraTreesSpec: {
    tag: string;
    species: string;
    location: string;
    daysAgo: number;
    status: TreeStatus;
    lastCareDaysAgo: number;
    careAction: CareAction;
    careNote: string;
    upcomingDays?: number;
    upcomingAction?: CareAction;
    upcomingNote?: string;
  }[] = [
    {
      tag: 'T-017',
      species: 'Neem (Azadirachta indica)',
      location: 'Academic Block V North Lawn',
      daysAgo: 325,
      status: 'Healthy',
      lastCareDaysAgo: 7,
      careAction: 'Watering',
      careNote: '15L basin watering completed; canopy dense and uniform.',
    },
    {
      tag: 'T-018',
      species: 'Peepal (Ficus religiosa)',
      location: 'KC Ground East Boundary',
      daysAgo: 310,
      status: 'Healthy',
      lastCareDaysAgo: 10,
      careAction: 'Pruning',
      careNote: 'Trimmed low overhanging branches clear of pedestrian track.',
    },
    {
      tag: 'T-019',
      species: 'Arjun (Terminalia arjuna)',
      location: 'Biotechnology Block Courtyard',
      daysAgo: 282,
      status: 'Healthy',
      lastCareDaysAgo: 8,
      careAction: 'Fertilizing',
      careNote: 'Added 2 kg vermicompost and aerated tree ring soil.',
    },
    {
      tag: 'T-020',
      species: 'Amaltas (Cassia fistula)',
      location: 'Pharmacy Block Front Garden',
      daysAgo: 256,
      status: 'Needs Attention',
      lastCareDaysAgo: 24,
      careAction: 'Health Inspection',
      careNote: 'Minor leaf-tip scorching noted; needs deeper twice-weekly watering.',
      upcomingDays: 2,
      upcomingAction: 'Watering',
      upcomingNote: 'Deep root watering and dry-leaf mulch top-up.',
    },
    {
      tag: 'T-021',
      species: 'Kadamba (Neolamarckia cadamba)',
      location: 'Central Campus Botanical Lawn',
      daysAgo: 230,
      status: 'Healthy',
      lastCareDaysAgo: 6,
      careAction: 'Watering',
      careNote: 'Lush foliage and active stem thickening observed.',
    },
    {
      tag: 'T-022',
      species: 'Ashoka (Saraca asoca)',
      location: 'Academic Block VI Entry Avenue',
      daysAgo: 204,
      status: 'Healthy',
      lastCareDaysAgo: 11,
      careAction: 'Pest Inspection',
      careNote: 'Inspected undersides of leaves; no aphids or scale present.',
    },
    {
      tag: 'T-023',
      species: 'Banyan (Ficus benghalensis)',
      location: 'Sports Ground Perimeter Garden',
      daysAgo: 188,
      status: 'Healthy',
      lastCareDaysAgo: 9,
      careAction: 'Health Inspection',
      careNote: '180-day cohort milestone passed with strong root anchorage.',
    },
    {
      tag: 'T-024',
      species: 'Jamun (Syzygium cumini)',
      location: 'Hostel Block C Green Belt',
      daysAgo: 171,
      status: 'Healthy',
      lastCareDaysAgo: 5,
      careAction: 'Watering',
      careNote: '18L evening irrigation and weed removal around basin.',
    },
    {
      tag: 'T-025',
      species: 'Gulmohar (Delonix regia)',
      location: 'Main Auditorium Park',
      daysAgo: 154,
      status: 'Needs Attention',
      lastCareDaysAgo: 23,
      careAction: 'Pest Inspection',
      careNote: 'Early caterpillar chewing on two lower shoots; neem spray applied.',
      upcomingDays: -2,
      upcomingAction: 'Pest Inspection',
      upcomingNote: 'Follow-up pest verification on lower canopy twigs.',
    },
    {
      tag: 'T-026',
      species: 'Mango (Mangifera indica)',
      location: 'Campus Orchard & Eco Park',
      daysAgo: 142,
      status: 'Healthy',
      lastCareDaysAgo: 6,
      careAction: 'Fertilizing',
      careNote: 'Applied organic bone-meal and compost ring around drip line.',
    },
    {
      tag: 'T-027',
      species: 'Bottle Brush (Callistemon citrinus)',
      location: 'Central Library Front Garden',
      daysAgo: 126,
      status: 'Healthy',
      lastCareDaysAgo: 8,
      careAction: 'Pruning',
      careNote: 'Light crown shaping and removal of spent flower spikes.',
    },
    {
      tag: 'T-028',
      species: 'Neem (Azadirachta indica)',
      location: 'Academic Block VII South Lawn',
      daysAgo: 112,
      status: 'Critical',
      lastCareDaysAgo: 25,
      careAction: 'Health Inspection',
      careNote: 'Severe soil compaction and bark scuffing; protective guard repaired.',
      upcomingDays: -1,
      upcomingAction: 'Watering',
      upcomingNote: 'Urgent soil loosening and 20L slow drip soak.',
    },
    {
      tag: 'T-029',
      species: 'Peepal (Ficus religiosa)',
      location: 'Girls Hostel Perimeter Lawn',
      daysAgo: 98,
      status: 'Healthy',
      lastCareDaysAgo: 4,
      careAction: 'Watering',
      careNote: '90-day cohort check passed; vibrant young leaf flush.',
    },
    {
      tag: 'T-030',
      species: 'Bougainvillea (Bougainvillea spectabilis)',
      location: 'Main Gate Plantation Drive',
      daysAgo: 84,
      status: 'Healthy',
      lastCareDaysAgo: 7,
      careAction: 'Pruning',
      careNote: 'Tied climbing shoots neatly to trellis arch; full bloom active.',
    },
    {
      tag: 'T-031',
      species: 'Arjun (Terminalia arjuna)',
      location: 'Engineering Block IV Lawn',
      daysAgo: 73,
      status: 'Healthy',
      lastCareDaysAgo: 6,
      careAction: 'Watering',
      careNote: 'Regular watering schedule maintained; healthy straight leader.',
    },
    {
      tag: 'T-032',
      species: 'Ashoka (Saraca asoca)',
      location: 'Boys Hostel Courtyard Lawn',
      daysAgo: 59,
      status: 'Dead',
      lastCareDaysAgo: 31,
      careAction: 'Health Inspection',
      careNote: 'Verified stem desiccation after root waterlogging; queued for replacement.',
    },
    {
      tag: 'T-033',
      species: 'Amaltas (Cassia fistula)',
      location: 'Academic Block VIII Walkway',
      daysAgo: 46,
      status: 'Healthy',
      lastCareDaysAgo: 5,
      careAction: 'Watering',
      careNote: '12L watering completed; sapling adapting smoothly.',
    },
    {
      tag: 'T-034',
      species: 'Jamun (Syzygium cumini)',
      location: 'Campus Orchard & Eco Park',
      daysAgo: 34,
      status: 'Needs Attention',
      lastCareDaysAgo: 14,
      careAction: 'Health Inspection',
      careNote: 'Slight wind lean corrected with dual stakes; monitor root firmness.',
      upcomingDays: 3,
      upcomingAction: 'Health Inspection',
      upcomingNote: 'Verify stake stability and fresh shoot vigor.',
    },
    {
      tag: 'T-035',
      species: 'Kadamba (Neolamarckia cadamba)',
      location: 'Central Campus Botanical Lawn',
      daysAgo: 22,
      status: 'Healthy',
      lastCareDaysAgo: 3,
      careAction: 'Watering',
      careNote: 'New monsoon-extension sapling well hydrated with mulch ring.',
    },
    {
      tag: 'T-036',
      species: 'Gulmohar (Delonix regia)',
      location: 'Academic Block IX Plaza',
      daysAgo: 14,
      status: 'Healthy',
      lastCareDaysAgo: 2,
      careAction: 'Watering',
      careNote: 'Initial establishment watering and tree guard installation completed.',
      upcomingDays: 4,
      upcomingAction: 'Watering',
      upcomingNote: 'Follow-up establishment soak (12L).',
    },
  ];

  let nextTreeId = trees.length + 1;
  let nextPhotoId = photos.length + 1;
  let nextHealthId = health_history.length + 1;
  let nextVisitId = care_visits.length + 1;

  extraTreesSpec.forEach((spec, idx) => {
    const id = nextTreeId++;
    const plantedDate = offsetDays(-spec.daysAgo);
    const photoPath = getSpeciesRealPhoto(spec.species);
    const volId = (idx % volunteers.length) + 1;
    const inspectorName = volunteers[(idx + 2) % volunteers.length].name;

    trees.push({
      id,
      tag: spec.tag,
      species: spec.species,
      location: spec.location,
      planted_on: plantedDate,
      status: spec.status,
    });

    // Baseline plantation photo + recent inspection photo for Before/After comparison
    photos.push({
      id: nextPhotoId++,
      tree_id: id,
      date: plantedDate,
      path: photoPath,
      caption: 'Plantation day baseline record',
      status_at_date: 'Healthy',
      uploaded_by: 'Dr. Ananya Verma',
    });

    if (spec.daysAgo >= 35) {
      photos.push({
        id: nextPhotoId++,
        tree_id: id,
        date: offsetDays(-spec.lastCareDaysAgo),
        path: photoPath,
        caption: `Field growth check (${spec.status})`,
        status_at_date: spec.status,
        uploaded_by: inspectorName,
      });
    }

    health_history.push({
      id: nextHealthId++,
      tree_id: id,
      previous_status: null,
      new_status: 'Healthy',
      date: plantedDate,
      recorded_by: 'Dr. Ananya Verma',
      note: 'Sapling tagged and registered in GLA University campus drive.',
    });

    if (spec.status !== 'Healthy') {
      health_history.push({
        id: nextHealthId++,
        tree_id: id,
        previous_status: 'Healthy',
        new_status: spec.status,
        date: offsetDays(-spec.lastCareDaysAgo),
        recorded_by: inspectorName,
        note: spec.careNote,
      });
    }

    care_visits.push({
      id: nextVisitId++,
      tree_id: id,
      volunteer_id: volId,
      date: offsetDays(-spec.lastCareDaysAgo),
      action: spec.careAction,
      note: spec.careNote,
      completed: true,
    });

    if (spec.upcomingDays !== undefined && spec.upcomingAction && spec.upcomingNote) {
      care_visits.push({
        id: nextVisitId++,
        tree_id: id,
        volunteer_id: ((idx + 1) % volunteers.length) + 1,
        date: offsetDays(spec.upcomingDays),
        action: spec.upcomingAction,
        note: spec.upcomingNote,
        completed: false,
      });
    }
  });

  return {
    version: DB_VERSION,
    trees,
    care_visits,
    photos,
    health_history,
    volunteers,
    users,
  };
}

let cachedDb: DatabaseSchema | null = null;

function saveDatabase(db: DatabaseSchema): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tempPath = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempPath, DB_PATH);
  cachedDb = db;
}

export function getDatabase(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  try {
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (
        parsed &&
        parsed.version === DB_VERSION &&
        Array.isArray(parsed.trees) &&
        Array.isArray(parsed.care_visits) &&
        Array.isArray(parsed.users)
      ) {
        // If ADMIN_PASSCODE env var is configured, keep admin password synced
        if (process.env.ADMIN_PASSCODE?.trim()) {
          const adminUser = parsed.users.find(
            (u) => u.email.toLowerCase() === 'admin@gla.ac.in'
          );
          if (adminUser) {
            const creds = hashPassword(process.env.ADMIN_PASSCODE.trim());
            adminUser.passwordSalt = creds.salt;
            adminUser.passwordHash = creds.hash;
          }
        }
        cachedDb = parsed;
        return cachedDb;
      }
    }
  } catch {
    // Re-seed if DB file is corrupt or older version
  }
  const seeded = createSeedDatabase();
  saveDatabase(seeded);
  return seeded;
}

export function commitDatabase(nextDb: DatabaseSchema): void {
  saveDatabase(nextDb);
}

export function deriveVisitScheduleStatus(
  visit: CareVisitRecord
): VisitScheduleStatus {
  if (visit.completed) return 'Completed';
  return visit.date < getTodayIso() ? 'Overdue' : 'Pending';
}

export function computeTreeAlerts(
  tree: TreeRecord,
  db: DatabaseSchema
): {
  reasons: TreeAlertReason[];
  reasonLabels: string[];
  daysSinceCare: number | null;
  overdueCount: number;
  lastVisitDate: string | null;
} {
  const today = getTodayIso();
  const visits = db.care_visits
    .filter((v) => v.tree_id === tree.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const completedVisits = visits.filter((v) => v.completed);
  const lastCompletedDate = completedVisits[0]?.date || null;
  const daysSinceCare = lastCompletedDate
    ? diffDays(lastCompletedDate, today)
    : diffDays(tree.planted_on, today);

  const overdueCount = visits.filter(
    (v) => deriveVisitScheduleStatus(v) === 'Overdue'
  ).length;

  // Never generate living-tree warnings for trees explicitly marked Dead
  if (tree.status === 'Dead') {
    return {
      reasons: [],
      reasonLabels: [],
      daysSinceCare,
      overdueCount: 0,
      lastVisitDate: visits[0]?.date || null,
    };
  }

  const reasons: TreeAlertReason[] = [];

  if (tree.status === 'Critical') {
    reasons.push('critical_status');
  }

  if (overdueCount > 0) {
    reasons.push('overdue_inspection');
  }

  const treeAge = diffDays(tree.planted_on, today);
  if (treeAge >= 15 && daysSinceCare >= 21) {
    reasons.push('long_no_care');
  }

  const history = db.health_history
    .filter((h) => h.tree_id === tree.id)
    .sort((a, b) => (a.date < b.date ? 1 : b.id - a.id));
  const latestTransition = history[0];
  if (
    latestTransition &&
    latestTransition.previous_status &&
    HEALTH_SEVERITY[latestTransition.new_status] >
      HEALTH_SEVERITY[latestTransition.previous_status]
  ) {
    reasons.push('declining_health');
  }

  return {
    reasons,
    reasonLabels: reasons.map((r) => ALERT_LABELS[r]),
    daysSinceCare,
    overdueCount,
    lastVisitDate: visits[0]?.date || null,
  };
}

export function enrichTreeRecord(
  tree: TreeRecord,
  db: DatabaseSchema
): TreeWithDetails {
  const today = getTodayIso();
  const uploadedPhotos = db.photos
    .filter((p) => p.tree_id === tree.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const visits = db.care_visits
    .filter((v) => v.tree_id === tree.id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const healthHistory = db.health_history
    .filter((h) => h.tree_id === tree.id)
    .sort((a, b) => (a.date < b.date ? 1 : b.id - a.id));

  const fallbackPhoto: PhotoRecord = {
    tree_id: tree.id,
    date: tree.planted_on,
    path: getSpeciesRealPhoto(tree.species),
    caption: `${tree.species.split(' (')[0]} reference photograph`,
    status_at_date: tree.status,
  };

  const alertInfo = computeTreeAlerts(tree, db);

  return {
    ...tree,
    photo: uploadedPhotos[0] || fallbackPhoto,
    photos: uploadedPhotos.length > 0 ? uploadedPhotos : [fallbackPhoto],
    healthHistory,
    livePlacePhoto: null,
    zoneCategory: inferZoneCategory(tree.location),
    coordinates: null,
    visitCount: visits.length,
    lastVisitDate: alertInfo.lastVisitDate,
    ageDays: diffDays(tree.planted_on, today),
    alerts: alertInfo.reasons,
    alertLabels: alertInfo.reasonLabels,
  };
}

export function enrichVisitRecord(
  visit: CareVisitRecord,
  db: DatabaseSchema
): EnrichedCareVisit {
  const tree = db.trees.find((t) => t.id === visit.tree_id);
  const volunteer = db.volunteers.find((v) => v.id === visit.volunteer_id);

  return {
    ...visit,
    tree_tag: tree ? tree.tag : `T-${visit.tree_id}`,
    tree_species: tree ? tree.species : 'Unknown Species',
    tree_location: tree ? tree.location : 'Campus Grounds',
    tree_status: tree ? tree.status : 'Healthy',
    volunteer_name: volunteer ? volunteer.name : 'Campus Volunteer',
    volunteer_role: volunteer ? volunteer.role : 'Eco-club Volunteer',
    schedule_status: deriveVisitScheduleStatus(visit),
  };
}

export function computeCohortMetrics(
  trees: TreeRecord[],
  reportingDate: string
): CohortSurvivalMetric[] {
  const horizons: (30 | 90 | 180)[] = [30, 90, 180];

  return horizons.map((periodDays) => {
    const cutoffDate = offsetDays(-periodDays);
    // Only trees planted on or before cutoffDate have reached the monitoring period
    const eligible = trees.filter(
      (t) => diffDays(t.planted_on, reportingDate) >= periodDays
    );
    const survivingTrees = eligible.filter((t) => t.status !== 'Dead').length;
    const deadTrees = eligible.filter((t) => t.status === 'Dead').length;
    const excludedTooYoung = trees.length - eligible.length;
    const survivalRate =
      eligible.length > 0
        ? Math.round((survivingTrees / eligible.length) * 1000) / 10
        : null;

    return {
      periodDays,
      label: `${periodDays}-Day Cohort`,
      cutoffDate,
      eligibleTrees: eligible.length,
      survivingTrees,
      deadTrees,
      excludedTooYoung,
      survivalRate,
    };
  });
}

function buildMonthlyActivity(db: DatabaseSchema) {
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const now = new Date();
  const result = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const visits = db.care_visits.filter((v) => v.date.startsWith(ym)).length;
    const planted = db.trees.filter((t) => t.planted_on.startsWith(ym)).length;
    result.push({
      month: monthNames[d.getMonth()],
      visits,
      planted,
    });
  }

  return result;
}

function buildRecentGrowthUpdates(db: DatabaseSchema): GrowthUpdateItem[] {
  const updates: GrowthUpdateItem[] = [];

  db.photos.forEach((photo, idx) => {
    const tree = db.trees.find((t) => t.id === photo.tree_id);
    if (!tree) return;
    updates.push({
      id: `photo-${photo.id || idx}-${photo.date}`,
      tree_id: tree.id,
      tree_tag: tree.tag,
      tree_species: tree.species,
      tree_location: tree.location,
      date: photo.date,
      type: 'photo',
      title: 'Growth Photograph Logged',
      detail:
        photo.caption ||
        `Updated visual growth record uploaded by ${photo.uploaded_by || 'Campus Staff'}.`,
      status: photo.status_at_date || tree.status,
      photo_path: photo.path,
    });
  });

  db.health_history.forEach((entry) => {
    if (!entry.previous_status) return;
    const tree = db.trees.find((t) => t.id === entry.tree_id);
    if (!tree) return;
    updates.push({
      id: `health-${entry.id}`,
      tree_id: tree.id,
      tree_tag: tree.tag,
      tree_species: tree.species,
      tree_location: tree.location,
      date: entry.date,
      type: 'health_change',
      title: `Health Updated: ${entry.previous_status} → ${entry.new_status}`,
      detail: `${entry.note} (${entry.recorded_by})`,
      status: entry.new_status,
      photo_path: null,
    });
  });

  return updates
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 6);
}

export function buildAttentionAlerts(db: DatabaseSchema): TreeRiskAlert[] {
  const alerts: TreeRiskAlert[] = [];

  db.trees.forEach((tree) => {
    const info = computeTreeAlerts(tree, db);
    if (info.reasons.length > 0 || tree.status === 'Needs Attention') {
      const reasonLabels =
        info.reasonLabels.length > 0
          ? info.reasonLabels
          : ['Marked Needs Attention during field inspection'];
      alerts.push({
        tree_id: tree.id,
        tag: tree.tag,
        species: tree.species,
        location: tree.location,
        status: tree.status,
        reasons: info.reasons,
        reasonLabels,
        daysSinceCare: info.daysSinceCare,
        overdueCount: info.overdueCount,
        lastVisitDate: info.lastVisitDate,
      });
    }
  });

  // Sort Critical first, then by number of risk flags & overdue count
  return alerts.sort((a, b) => {
    const sevDiff = HEALTH_SEVERITY[b.status] - HEALTH_SEVERITY[a.status];
    if (sevDiff !== 0) return sevDiff;
    return b.reasons.length + b.overdueCount - (a.reasons.length + a.overdueCount);
  });
}

export function buildDashboardSummary(db: DatabaseSchema): DashboardSummary {
  const reportingDate = getTodayIso();
  const enrichedTrees = db.trees.map((t) => enrichTreeRecord(t, db));
  const enrichedVisits = db.care_visits.map((v) => enrichVisitRecord(v, db));

  const totalTrees = enrichedTrees.length;
  const healthyTrees = enrichedTrees.filter((t) => t.status === 'Healthy').length;
  const needsAttentionTrees = enrichedTrees.filter(
    (t) => t.status === 'Needs Attention'
  ).length;
  const criticalTrees = enrichedTrees.filter((t) => t.status === 'Critical').length;
  const deadTrees = enrichedTrees.filter((t) => t.status === 'Dead').length;
  const survivingTrees = totalTrees - deadTrees;

  const survivalRate =
    totalTrees > 0 ? Math.round((survivingTrees / totalTrees) * 1000) / 10 : 0;

  const completedVisits = enrichedVisits.filter(
    (v) => v.schedule_status === 'Completed'
  );
  const pendingVisits = enrichedVisits.filter(
    (v) => v.schedule_status === 'Pending'
  );
  const overdueVisits = enrichedVisits.filter(
    (v) => v.schedule_status === 'Overdue'
  );

  const recentTrees = [...enrichedTrees]
    .sort((a, b) => (a.planted_on < b.planted_on ? 1 : -1))
    .slice(0, 5);

  const recentActivities = [...completedVisits]
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 6);

  const upcomingTasks = [...overdueVisits, ...pendingVisits]
    .sort((a, b) => (a.date > b.date ? 1 : -1))
    .slice(0, 6);

  const zoneCategories: { key: CampusZoneCategory; label: string }[] = [
    { key: 'academic', label: 'Academic Blocks' },
    { key: 'garden', label: 'Gardens & Lawns' },
    { key: 'hostel', label: 'Hostel Greens' },
  ];

  const zoneBreakdown = zoneCategories.map(({ key, label }) => {
    const group = enrichedTrees.filter((t) => t.zoneCategory === key);
    return {
      category: label,
      trees: group.length,
      healthy: group.filter((t) => t.status === 'Healthy').length,
    };
  });

  return {
    reportingDate,
    totalTrees,
    healthyTrees,
    needsAttentionTrees,
    criticalTrees,
    deadTrees,
    survivingTrees,
    totalCareVisits: enrichedVisits.length,
    completedVisits: completedVisits.length,
    pendingVisits: pendingVisits.length,
    overdueVisits: overdueVisits.length,
    survivalRate,
    cohorts: computeCohortMetrics(db.trees, reportingDate),
    attentionAlerts: buildAttentionAlerts(db),
    recentTrees,
    recentActivities,
    upcomingTasks,
    recentGrowthUpdates: buildRecentGrowthUpdates(db),
    monthlyActivity: buildMonthlyActivity(db),
    zoneBreakdown,
  };
}

export function buildSurvivalAnalytics(
  db: DatabaseSchema
): SurvivalAnalyticsData {
  const reportingDate = getTodayIso();
  const enrichedTrees = db.trees.map((t) => enrichTreeRecord(t, db));

  const totalPlanted = enrichedTrees.length;
  const deadTrees = enrichedTrees.filter((t) => t.status === 'Dead').length;
  const survivingTrees = totalPlanted - deadTrees;
  const overallSurvivalRate =
    totalPlanted > 0
      ? Math.round((survivingTrees / totalPlanted) * 1000) / 10
      : 0;

  const statusCounts = {
    Healthy: enrichedTrees.filter((t) => t.status === 'Healthy').length,
    'Needs Attention': enrichedTrees.filter((t) => t.status === 'Needs Attention')
      .length,
    Critical: enrichedTrees.filter((t) => t.status === 'Critical').length,
    Dead: deadTrees,
  };

  // Species survival breakdown
  const speciesMap = new Map<string, TreeWithDetails[]>();
  enrichedTrees.forEach((t) => {
    const list = speciesMap.get(t.species) || [];
    list.push(t);
    speciesMap.set(t.species, list);
  });

  const speciesSurvival: SpeciesSurvivalMetric[] = Array.from(
    speciesMap.entries()
  )
    .map(([species, group]) => {
      const dead = group.filter((t) => t.status === 'Dead').length;
      const surviving = group.length - dead;
      const healthy = group.filter((t) => t.status === 'Healthy').length;
      return {
        species,
        shortName: species.split(' (')[0],
        total: group.length,
        surviving,
        healthy,
        dead,
        survivalRate: Math.round((surviving / group.length) * 1000) / 10,
      };
    })
    .sort((a, b) => b.total - a.total || b.survivalRate - a.survivalRate);

  const zoneCategories: { key: CampusZoneCategory; label: string }[] = [
    { key: 'academic', label: 'Academic Blocks' },
    { key: 'garden', label: 'Gardens & Lawns' },
    { key: 'hostel', label: 'Hostel Greens' },
  ];

  const zoneBreakdown = zoneCategories.map(({ key, label }) => {
    const group = enrichedTrees.filter((t) => t.zoneCategory === key);
    const dead = group.filter((t) => t.status === 'Dead').length;
    const surviving = group.length - dead;
    const healthy = group.filter((t) => t.status === 'Healthy').length;
    return {
      category: label,
      trees: group.length,
      surviving,
      healthy,
      dead,
      survivalRate:
        group.length > 0
          ? Math.round((surviving / group.length) * 1000) / 10
          : 0,
    };
  });

  return {
    reportingDate,
    totalPlanted,
    survivingTrees,
    deadTrees,
    overallSurvivalRate,
    statusCounts,
    cohorts: computeCohortMetrics(db.trees, reportingDate),
    speciesSurvival,
    zoneBreakdown,
    monthlyActivity: buildMonthlyActivity(db),
    atRiskTrees: buildAttentionAlerts(db),
  };
}

export function buildMockCareSuggestions(
  tree: TreeWithDetails,
  recentVisits: EnrichedCareVisit[]
): TreeCareSuggestion {
  const lower = tree.species.toLowerCase();

  let speciesProfile =
    'Hardy campus shade species adapted to warm semi-arid North Indian plains (Mathura climate).';
  let baseWatering =
    'Deep slow watering of 12–15 liters twice weekly in summer and once weekly in cooler months.';
  let stressSigns = [
    'Premature yellowing or inward curling of lower leaves during midday heat.',
    'Cracked, dry root-basin soil pulling away from the collar.',
    'Sticky honeydew residue or webbing on leaf undersides indicating sap-sucking pests.',
  ];

  if (lower.includes('neem')) {
    speciesProfile =
      'Drought-hardy evergreen valued for dense shade, air purification, and natural pest resistance.';
    baseWatering =
      '10–12 liters every 4–5 days for saplings; avoid waterlogging around the root flare.';
  } else if (lower.includes('banyan') || lower.includes('peepal')) {
    speciesProfile =
      'Long-lived native Ficus canopy species supporting campus birds and cooling large walkways.';
    baseWatering =
      '15–18 liters twice weekly until the root crown establishes, paired with a 5 cm organic mulch ring.';
  } else if (lower.includes('gulmohar') || lower.includes('amaltas')) {
    speciesProfile =
      'Seasonal ornamental flowering tree thriving in full sunlight and well-drained loamy soil.';
    baseWatering =
      '12–15 liters every 3–4 days during dry summer months; reduce frequency after monsoon onset.';
  } else if (lower.includes('mango') || lower.includes('jamun')) {
    speciesProfile =
      'Evergreen orchard species requiring balanced organic nutrition and regular pest monitoring.';
    baseWatering =
      '15–20 liters twice weekly during fruit/flush periods; keep basin weed-free and mulched.';
    stressSigns = [
      'White cottony mealybug clusters or black sooty mold along young shoots.',
      'Upward leaf curling and scorched brown margins from heat or moisture stress.',
      'Stunted terminal buds indicating micronutrient or iron deficiency.',
    ];
  } else if (lower.includes('ashoka') || lower.includes('kadamba') || lower.includes('arjun')) {
    speciesProfile =
      'Tall avenue shade species that prefers consistent root-zone moisture and sheltered staking while young.';
    baseWatering =
      '12–16 liters every 3–4 days; maintain a loose, aerated 60 cm soil basin.';
  }

  const lastCareSummary = recentVisits[0]
    ? `Last recorded activity was ${recentVisits[0].action} on ${recentVisits[0].date}.`
    : 'No recent maintenance visits have been logged yet.';

  if (tree.status === 'Dead') {
    return {
      source: 'mock',
      sourceLabel: 'Tree Care Assistant (Demo – mock responses, not real AI)',
      speciesProfile,
      wateringAdvice: `Irrigation should be paused for ${tree.tag} until pit rehabilitation and replanting are scheduled. ${lastCareSummary}`,
      careTips: [
        'Inspect the pit for drainage issues, fungal root rot, or termite activity before planting a replacement.',
        'Solarize the excavated pit for 7–10 days and mix fresh compost with neem cake powder.',
        'Retain this historical record for accurate 30/90/180-day cohort survival reporting.',
      ],
      inspectionReminders: [
        'Verify tree guard and irrigation tap line are intact before planting the next sapling.',
        'Register any replacement sapling under a new unique Tree Tag ID.',
      ],
      stressSigns: [
        'Brittle dry twigs with no green cambium beneath a light bark scratch.',
        'Complete foliage desiccation with zero bud swell after deep hydration.',
      ],
      recommendedAction: 'Health Inspection',
      recommendedNote: `Pit assessment and replacement planning for dead ${tree.species.split(' (')[0]} at ${tree.location}.`,
      urgencyLabel: 'Replacement Planning',
    };
  }

  if (tree.status === 'Critical') {
    return {
      source: 'mock',
      sourceLabel: 'Tree Care Assistant (Demo – mock responses, not real AI)',
      speciesProfile,
      wateringAdvice: `URGENT RECOVERY: Provide an immediate slow 20L root soak early morning, then monitor soil moisture at 8 cm depth every 48 hours. ${baseWatering} ${lastCareSummary}`,
      careTips: [
        'Install temporary 50% green shade net if the crown shows severe midday wilting or leaf scorch.',
        'Conduct a thorough pest inspection and apply 3 ml/L cold-pressed neem oil spray if insects are present.',
        'Avoid heavy chemical fertilizers while the tree is in critical shock; use mild compost tea or organic mulch only.',
      ],
      inspectionReminders: [
        'Schedule a Campus Gardener health & pest inspection within 24–48 hours.',
        'Upload a dated comparison photograph to the Growth Timeline to track recovery.',
        'Update status only after verifying visible recovery or confirmed mortality.',
      ],
      stressSigns,
      recommendedAction: 'Pest Inspection',
      recommendedNote: `Urgent critical-care inspection, pest check, and emergency hydration for ${tree.tag}.`,
      urgencyLabel: 'Critical Intervention (24–48 hrs)',
    };
  }

  if (tree.status === 'Needs Attention') {
    return {
      source: 'mock',
      sourceLabel: 'Tree Care Assistant (Demo – mock responses, not real AI)',
      speciesProfile,
      wateringAdvice: `PRIORITY CARE: Increase watering cadence with a slow 15–18L deep soak every 2–3 days until foliage turgor stabilizes. ${baseWatering} ${lastCareSummary}`,
      careTips: [
        'Loosen compacted topsoil around the drip line without damaging shallow feeder roots.',
        'Replenish a 5 cm ring of dry-leaf mulch keeping 5 cm clearance from the trunk bark.',
        'Top-dress with 1.5 kg organic vermicompost and inspect undersides of leaves for pests.',
      ],
      inspectionReminders: [
        'Re-inspect within 5 days to verify whether condition improves back to Healthy.',
        'Check bamboo stakes and tree guard ties so wind does not rub the bark.',
      ],
      stressSigns,
      recommendedAction: 'Watering',
      recommendedNote: `Targeted deep watering, soil aeration, and mulch refresh for ${tree.tag} (${tree.status}).`,
      urgencyLabel: 'Priority Attention (3–5 days)',
    };
  }

  return {
    source: 'mock',
    sourceLabel: 'Tree Care Assistant (Demo – mock responses, not real AI)',
    speciesProfile,
    wateringAdvice: `${baseWatering} ${lastCareSummary}`,
    careTips: [
      'Keep the 60 cm basin free of competing grass and campus litter.',
      'Perform light structural pruning before monsoon season to encourage a balanced shade canopy.',
      'Add organic compost once per quarter to sustain steady sapling growth.',
    ],
    inspectionReminders: [
      'Log a routine Health or Pest Inspection every 21–30 days to maintain accountability.',
      'Capture a seasonal photograph for the Growth Timeline every 60–90 days.',
    ],
    stressSigns,
    recommendedAction: 'Health Inspection',
    recommendedNote: `Routine monthly health check and canopy photo update for healthy ${tree.species.split(' (')[0]} (${tree.tag}).`,
    urgencyLabel: 'Routine Preventive Care',
  };
}
