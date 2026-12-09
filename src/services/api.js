/**
 * Centralized Frontend API Client for Tree Plantation Tracker
 * Communicates with the Express backend (/api/*) for persistent storage,
 * server-enforced RBAC, cohort survival analytics, QR Tree Passports, and AI/demo care guidance.
 * Session bearer token is kept strictly in memory (never stored in localStorage/sessionStorage).
 */

export const CAMPUS_SEARCH_QUERY = 'GLA University, Mathura, Uttar Pradesh, India';
export const CAMPUS_HERO_PHOTO = '/tree-photos/campus-canopy.jpg';

export const TREE_STATUSES = [
  'Healthy',
  'Needs Attention',
  'Critical',
  'Dead',
];

export const CARE_ACTIONS = [
  'Watering',
  'Fertilizing',
  'Pruning',
  'Health Inspection',
  'Pest Inspection',
];

export const USER_ROLES = [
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

export const CAMPUS_LOCATIONS = [
  { name: 'Academic Block I Courtyard', offset: [0.00042, -0.00048], category: 'academic' },
  { name: 'Academic Block II East Walk', offset: [0.00062, -0.00022], category: 'academic' },
  { name: 'Academic Block III Walkway', offset: [0.00028, -0.00072], category: 'academic' },
  { name: 'Engineering Block IV Lawn', offset: [-0.00018, -0.00062], category: 'academic' },
  { name: 'Central Campus Botanical Lawn', offset: [0.00012, 0.00022], category: 'garden' },
  { name: 'Central Library Front Garden', offset: [-0.00024, 0.00014], category: 'garden' },
  { name: 'Campus Orchard & Eco Park', offset: [-0.00052, 0.00058], category: 'garden' },
  { name: 'Sports Ground Perimeter Garden', offset: [-0.00064, -0.00018], category: 'garden' },
  { name: 'Main Auditorium Park', offset: [0.00038, 0.00046], category: 'garden' },
  { name: 'Main Gate Plantation Drive', offset: [-0.00078, 0.00028], category: 'garden' },
  { name: 'Hostel Avenue Green Belt', offset: [0.00084, 0.00036], category: 'hostel' },
  { name: 'Girls Hostel Perimeter Lawn', offset: [0.00092, -0.00014], category: 'hostel' },
  { name: 'Boys Hostel Courtyard Lawn', offset: [0.00072, 0.00074], category: 'hostel' },
];

export const DEMO_ACCOUNTS = [
  {
    name: 'Dr. Ananya Verma',
    email: 'admin@gla.ac.in',
    password: 'admin123',
    role: 'Administrator',
    department: 'Environmental Sustainability Office',
  },
  {
    name: 'Ramesh Patel',
    email: 'gardener@gla.ac.in',
    password: 'gardener123',
    role: 'Campus Gardener',
    department: 'Horticulture & Grounds Maintenance',
  },
  {
    name: 'Rohan Deshmukh',
    email: 'volunteer@gla.ac.in',
    password: 'volunteer123',
    role: 'Eco-club Volunteer',
    department: 'NSS Green Campus Eco-Club',
  },
];

// ============================================================================
// In-Memory Auth State & Live Google Maps Campus Overlay
// ============================================================================

let memoryAuthToken = null;
let memoryCurrentUser = null;
let memoryPermissions = null;

let liveCampusAnchor = null;
let liveDiscoveredPlaces = [];

export function getTodayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getRolePermissions(role) {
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

export function getCurrentUser() {
  return memoryCurrentUser;
}

export function getCurrentPermissions() {
  return (
    memoryPermissions ||
    getRolePermissions(memoryCurrentUser?.role || 'Eco-club Volunteer')
  );
}

export function setCampusAnchor(anchor) {
  if (!anchor || typeof anchor.lat !== 'number' || typeof anchor.lng !== 'number') {
    return;
  }
  liveCampusAnchor = {
    lat: anchor.lat,
    lng: anchor.lng,
    displayName: anchor.displayName || 'GLA University, Mathura',
    formattedAddress: anchor.formattedAddress || '',
    placeId: anchor.placeId || '',
    photos: Array.isArray(anchor.photos) ? anchor.photos : [],
  };
}

export function getCampusAnchor() {
  return liveCampusAnchor;
}

export function getDiscoveredCampusPlaces() {
  return liveDiscoveredPlaces;
}

export function syncDiscoveredCampusPlaces(anchor, discoveredPlaces) {
  if (anchor) {
    setCampusAnchor(anchor);
  }
  liveDiscoveredPlaces = Array.isArray(discoveredPlaces) ? discoveredPlaces : [];
}

function hashSeed(input) {
  let hash = 0;
  const text = String(input || '');
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) % 100000;
  }
  return hash;
}

function findMatchedCampusPlace(tree) {
  if (!liveDiscoveredPlaces.length || !tree?.location) return null;
  const loc = tree.location.trim().toLowerCase();
  const exact = liveDiscoveredPlaces.find(
    (p) => p.name.trim().toLowerCase() === loc
  );
  if (exact) return exact;
  return (
    liveDiscoveredPlaces.find(
      (p) =>
        loc.includes(p.name.trim().toLowerCase()) ||
        p.name.trim().toLowerCase().includes(loc)
    ) || null
  );
}

export function getTreeCoordinates(tree, anchorOverride = null) {
  const anchor = anchorOverride || liveCampusAnchor;
  if (!anchor) return null;

  const matchedPlace = findMatchedCampusPlace(tree);
  if (matchedPlace) {
    const h = hashSeed(`${tree.tag}-${tree.id}`);
    const angle = ((h % 360) * Math.PI) / 180;
    const radius = 0.00008 + ((h % 45) / 45) * 0.00008;
    return [
      Number((matchedPlace.lat + Math.cos(angle) * radius).toFixed(6)),
      Number((matchedPlace.lng + Math.sin(angle) * radius).toFixed(6)),
    ];
  }

  const preset = CAMPUS_LOCATIONS.find(
    (loc) => loc.name.toLowerCase() === String(tree.location || '').toLowerCase()
  );

  if (preset) {
    const h = hashSeed(`${tree.tag}-${tree.id}`);
    const jitterLat = (((h % 19) - 9) / 9) * 0.00009;
    const jitterLng = ((((h >> 3) % 19) - 9) / 9) * 0.00009;
    return [
      Number((anchor.lat + preset.offset[0] + jitterLat).toFixed(6)),
      Number((anchor.lng + preset.offset[1] + jitterLng).toFixed(6)),
    ];
  }

  const h = hashSeed(`${tree.tag}-${tree.location}`);
  const latOffset = (((h % 90) - 45) / 45) * 0.00085;
  const lngOffset = ((((h >> 4) % 90) - 45) / 45) * 0.00095;
  return [
    Number((anchor.lat + latOffset).toFixed(6)),
    Number((anchor.lng + lngOffset).toFixed(6)),
  ];
}

function attachLiveCoordinates(tree) {
  if (!tree) return tree;
  return {
    ...tree,
    coordinates: getTreeCoordinates(tree),
  };
}

// ============================================================================
// HTTP Request Helper
// ============================================================================

async function apiRequest(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (memoryAuthToken && !options.skipAuth) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }

  const response = await fetch(endpoint, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${response.status}).`;
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}

// ============================================================================
// Auth API
// ============================================================================

export async function loginUser({ email, password }) {
  const result = await apiRequest('/api/auth/login', {
    method: 'POST',
    skipAuth: true,
    body: { email, password },
  });
  memoryAuthToken = result.token;
  memoryCurrentUser = result.user;
  memoryPermissions = result.permissions || getRolePermissions(result.user.role);
  return result.user;
}

export async function registerUser({ name, email, password, role, department }) {
  const result = await apiRequest('/api/auth/register', {
    method: 'POST',
    skipAuth: true,
    body: { name, email, password, role, department },
  });
  memoryAuthToken = result.token;
  memoryCurrentUser = result.user;
  memoryPermissions = result.permissions || getRolePermissions(result.user.role);
  return result.user;
}

export async function logoutUser() {
  memoryAuthToken = null;
  memoryCurrentUser = null;
  memoryPermissions = null;
}

// ============================================================================
// Public QR Tree Passport API (No Sign-In Required)
// ============================================================================

export async function getPublicTreePassport(tag) {
  const result = await apiRequest(
    `/api/public/passport/${encodeURIComponent(tag)}`,
    { skipAuth: true }
  );
  return {
    ...result,
    tree: attachLiveCoordinates(result.tree),
  };
}

// ============================================================================
// Trees API
// ============================================================================

export async function getTrees() {
  const list = await apiRequest('/api/trees');
  return list.map(attachLiveCoordinates);
}

export async function getTreeById(treeId) {
  const result = await apiRequest(`/api/trees/${Number(treeId)}`);
  return {
    ...result,
    tree: attachLiveCoordinates(result.tree),
  };
}

export async function createTree(payload) {
  const created = await apiRequest('/api/trees', {
    method: 'POST',
    body: payload,
  });
  return attachLiveCoordinates(created);
}

export async function updateTree(treeId, updates) {
  const updated = await apiRequest(`/api/trees/${Number(treeId)}`, {
    method: 'PATCH',
    body: updates,
  });
  return attachLiveCoordinates(updated);
}

export async function deleteTree(treeId) {
  return apiRequest(`/api/trees/${Number(treeId)}`, {
    method: 'DELETE',
  });
}

// ============================================================================
// Care Visits & Volunteers API
// ============================================================================

export async function getCareVisits() {
  return apiRequest('/api/care-visits');
}

export async function getVolunteers() {
  return apiRequest('/api/volunteers');
}

export async function createCareVisit(payload) {
  return apiRequest('/api/care-visits', {
    method: 'POST',
    body: payload,
  });
}

export async function markCareVisitCompleted(visitId) {
  return apiRequest(`/api/care-visits/${Number(visitId)}/complete`, {
    method: 'PATCH',
  });
}

// ============================================================================
// Dashboard, Survival Analytics & Tree Care Assistant API
// ============================================================================

export async function getDashboardSummary() {
  const summary = await apiRequest('/api/dashboard');
  return {
    ...summary,
    recentTrees: (summary.recentTrees || []).map(attachLiveCoordinates),
  };
}

export async function getSurvivalAnalytics() {
  return apiRequest('/api/analytics');
}

export async function getCareSuggestion(treeId) {
  return apiRequest('/api/assistant/suggest', {
    method: 'POST',
    body: { tree_id: Number(treeId) },
  });
}

// ============================================================================
// Administrator User Management API
// ============================================================================

export async function getUsers() {
  return apiRequest('/api/users');
}

export async function updateUserRole(userId, role) {
  return apiRequest(`/api/users/${Number(userId)}/role`, {
    method: 'PATCH',
    body: { role },
  });
}
