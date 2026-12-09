import { useCallback, useEffect, useState } from 'react';
import { getCurrentUser, getTreeById, logoutUser } from './services/api.js';
import { CampusMapsProvider } from './context/CampusMapsContext';
import type {
  AppPage,
  AuthUser,
  TreeStatus,
  TreeWithDetails,
} from './types/models';
import { Layout } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { TreeMapListPage } from './pages/TreeMapListPage';
import { AddTreePage } from './pages/AddTreePage';
import { TreeDetailsPage } from './pages/TreeDetailsPage';
import { CareSchedulePage } from './pages/CareSchedulePage';
import { SurvivalAnalyticsPage } from './pages/SurvivalAnalyticsPage';
import { TreeCareAssistantPage } from './pages/TreeCareAssistantPage';
import { UsersManagementPage } from './pages/UsersManagementPage';
import { PublicPassportPage } from './pages/PublicPassportPage';

function readPassportTagFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const tag = params.get('passport');
  return tag && tag.trim() ? tag.trim() : null;
}

export default function App() {
  const [user, setUser] = useState<AuthUser | null>(() => getCurrentUser());
  const [publicPassportTag, setPublicPassportTag] = useState<string | null>(
    () => readPassportTagFromUrl()
  );
  const [currentPage, setCurrentPage] = useState<AppPage>('dashboard');
  const [previousPage, setPreviousPage] = useState<AppPage>('map-list');
  const [selectedTreeId, setSelectedTreeId] = useState<number | null>(null);
  const [selectedTreeTag, setSelectedTreeTag] = useState<string | null>(null);
  const [mapStatusFilter, setMapStatusFilter] = useState<TreeStatus | 'All'>(
    'All'
  );
  const [focusedMapPlaceId, setFocusedMapPlaceId] = useState<string | null>(
    null
  );
  const [addTreeInitialLocation, setAddTreeInitialLocation] = useState<
    string | null
  >(null);
  const [assistantTreeId, setAssistantTreeId] = useState<number | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    const handlePopState = () => {
      setPublicPassportTag(readPassportTagFromUrl());
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  const openPublicPassport = useCallback((tag: string) => {
    const trimmed = tag.trim();
    if (!trimmed) return;
    const url = new URL(window.location.href);
    url.searchParams.set('passport', trimmed);
    window.history.pushState({}, '', url.toString());
    setPublicPassportTag(trimmed);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const closePublicPassport = useCallback(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete('passport');
    window.history.pushState({}, '', url.toString());
    setPublicPassportTag(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateTo = useCallback((page: AppPage) => {
    setCurrentPage(page);
    if (page !== 'map-list') {
      setMapStatusFilter('All');
      setFocusedMapPlaceId(null);
    }
    if (page !== 'add-tree') {
      setAddTreeInitialLocation(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleAuthSuccess = useCallback((authenticatedUser: AuthUser) => {
    setUser(authenticatedUser);
    setCurrentPage('dashboard');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSignOut = useCallback(async () => {
    await logoutUser();
    setUser(null);
    setCurrentPage('dashboard');
    setSelectedTreeId(null);
    setSelectedTreeTag(null);
    setFocusedMapPlaceId(null);
    setAddTreeInitialLocation(null);
  }, []);

  const openTreeDetails = useCallback(
    async (treeId: number) => {
      if (currentPage !== 'tree-details') {
        setPreviousPage(currentPage);
      }
      setSelectedTreeId(treeId);
      setCurrentPage('tree-details');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        const result = await getTreeById(treeId);
        setSelectedTreeTag(result.tree.tag);
      } catch {
        setSelectedTreeTag(null);
      }
    },
    [currentPage]
  );

  const openMapWithFilter = useCallback((status: TreeStatus | 'All') => {
    setFocusedMapPlaceId(null);
    setMapStatusFilter(status);
    setCurrentPage('map-list');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openAddTreeAtLocation = useCallback((locationName?: string) => {
    setAddTreeInitialLocation(locationName || null);
    setCurrentPage('add-tree');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openAssistantForTree = useCallback((treeId: number) => {
    setAssistantTreeId(treeId);
    setCurrentPage('care-assistant');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleTreeCreated = useCallback((created: TreeWithDetails) => {
    setAddTreeInitialLocation(null);
    setSelectedTreeId(created.id);
    setSelectedTreeTag(created.tag);
    setPreviousPage('map-list');
    setCurrentPage('tree-details');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleTreeDeleted = useCallback(() => {
    setSelectedTreeId(null);
    setSelectedTreeTag(null);
    setCurrentPage('map-list');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (publicPassportTag) {
      document.title = `Tree Passport ${publicPassportTag} — Tree Plantation Tracker`;
      return;
    }

    if (!user) {
      document.title = 'Sign In — Tree Plantation Tracker';
      return;
    }

    const titles: Record<AppPage, string> = {
      dashboard: 'Dashboard — Tree Plantation Tracker',
      'map-list': 'Tree Map & Register — Tree Plantation Tracker',
      'add-tree': 'Register New Tree — Tree Plantation Tracker',
      'tree-details': selectedTreeTag
        ? `${selectedTreeTag} Passport — Tree Plantation Tracker`
        : 'Tree Details — Tree Plantation Tracker',
      'care-schedule': 'Care Schedule — Tree Plantation Tracker',
      analytics: 'Survival Analytics — Tree Plantation Tracker',
      'care-assistant': 'Tree Care Assistant — Tree Plantation Tracker',
      users: 'Users & Roles — Tree Plantation Tracker',
    };
    document.title = titles[currentPage];
  }, [user, currentPage, selectedTreeTag, publicPassportTag]);

  const quotaBanner = mapsQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm print:hidden">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  return (
    <CampusMapsProvider>
      {quotaBanner}
      {publicPassportTag ? (
        <PublicPassportPage
          tag={publicPassportTag}
          isSignedIn={Boolean(user)}
          onExitPassport={closePublicPassport}
        />
      ) : !user ? (
        <LoginPage onAuthSuccess={handleAuthSuccess} />
      ) : (
        <Layout
          currentPage={currentPage}
          selectedTreeTag={selectedTreeTag}
          user={user}
          onNavigate={navigateTo}
          onSignOut={handleSignOut}
        >
          {currentPage === 'dashboard' && (
            <DashboardPage
              user={user}
              onNavigate={navigateTo}
              onOpenTree={openTreeDetails}
              onOpenMapWithFilter={openMapWithFilter}
              onOpenPublicPassport={openPublicPassport}
            />
          )}

          {currentPage === 'map-list' && (
            <TreeMapListPage
              user={user}
              initialStatusFilter={mapStatusFilter}
              initialFocusedPlaceId={focusedMapPlaceId}
              onOpenTree={openTreeDetails}
              onAddTree={openAddTreeAtLocation}
              onOpenPublicPassport={openPublicPassport}
            />
          )}

          {currentPage === 'add-tree' && (
            <AddTreePage
              user={user}
              initialLocation={addTreeInitialLocation}
              onSuccess={handleTreeCreated}
              onCancel={() => navigateTo('map-list')}
            />
          )}

          {currentPage === 'tree-details' && selectedTreeId !== null && (
            <TreeDetailsPage
              treeId={selectedTreeId}
              user={user}
              onBack={() =>
                navigateTo(
                  previousPage === 'dashboard' ||
                    previousPage === 'care-schedule' ||
                    previousPage === 'analytics'
                    ? previousPage
                    : 'map-list'
                )
              }
              onOpenAssistantForTree={openAssistantForTree}
              onOpenPublicPassport={openPublicPassport}
              onDeleted={handleTreeDeleted}
            />
          )}

          {currentPage === 'care-schedule' && (
            <CareSchedulePage user={user} onOpenTree={openTreeDetails} />
          )}

          {currentPage === 'analytics' && (
            <SurvivalAnalyticsPage onOpenTree={openTreeDetails} />
          )}

          {currentPage === 'care-assistant' && (
            <TreeCareAssistantPage
              user={user}
              initialTreeId={assistantTreeId}
              onOpenTree={openTreeDetails}
              onGoToSchedule={() => navigateTo('care-schedule')}
            />
          )}

          {currentPage === 'users' && (
            <UsersManagementPage currentUser={user} />
          )}
        </Layout>
      )}
    </CampusMapsProvider>
  );
}
