import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Crosshair,
  PlusCircle,
  QrCode,
  Search,
  X,
} from 'lucide-react';
import { getRolePermissions, getTrees } from '../services/api.js';
import { useCampusMaps } from '../context/CampusMapsContext';
import type {
  AuthUser,
  CampusZoneCategory,
  TreeStatus,
  TreeWithDetails,
} from '../types/models';
import { CampusTreeMap } from '../components/CampusTreeMap';
import {
  EmptyStateCard,
  ErrorStateCard,
  PageSkeleton,
} from '../components/StateFeedback';
import {
  TreeStatusLabel,
  formatDisplayDate,
} from '../components/StatusIndicator';
import { TreeImage } from '../components/TreeImage';

interface TreeMapListPageProps {
  user: AuthUser;
  initialStatusFilter?: TreeStatus | 'All';
  initialFocusedPlaceId?: string | null;
  onOpenTree: (treeId: number) => void;
  onAddTree: (initialLocation?: string) => void;
  onOpenPublicPassport: (tag: string) => void;
}

type StatusFilterOption = TreeStatus | 'All' | 'At Risk';

const FILTER_OPTIONS: StatusFilterOption[] = [
  'All',
  'Healthy',
  'Needs Attention',
  'Critical',
  'Dead',
  'At Risk',
];

type ZoneFilter = 'all' | CampusZoneCategory;

export function TreeMapListPage({
  user,
  initialStatusFilter = 'All',
  initialFocusedPlaceId = null,
  onOpenTree,
  onAddTree,
  onOpenPublicPassport,
}: TreeMapListPageProps) {
  const { dataVersion } = useCampusMaps();
  const permissions = getRolePermissions(user.role);

  const [trees, setTrees] = useState<TreeWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] =
    useState<StatusFilterOption>(initialStatusFilter);
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('all');
  const [focusedTreeId, setFocusedTreeId] = useState<number | null>(null);
  const [focusedPlaceId, setFocusedPlaceId] = useState<string | null>(
    initialFocusedPlaceId
  );

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialFocusedPlaceId) {
      setFocusedPlaceId(initialFocusedPlaceId);
      setFocusedTreeId(null);
    }
  }, [initialFocusedPlaceId]);

  const loadTrees = useCallback(async () => {
    setError(null);
    try {
      const data = await getTrees();
      setTrees(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load tree register.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadTrees();
  }, [loadTrees, dataVersion]);

  const statusCounts = useMemo(() => {
    return {
      All: trees.length,
      Healthy: trees.filter((t) => t.status === 'Healthy').length,
      'Needs Attention': trees.filter((t) => t.status === 'Needs Attention')
        .length,
      Critical: trees.filter((t) => t.status === 'Critical').length,
      Dead: trees.filter((t) => t.status === 'Dead').length,
      'At Risk': trees.filter((t) => t.alerts.length > 0).length,
    };
  }, [trees]);

  const filteredTrees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return trees.filter((tree) => {
      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'At Risk'
          ? tree.alerts.length > 0
          : tree.status === statusFilter);
      const matchesZone =
        zoneFilter === 'all' || tree.zoneCategory === zoneFilter;
      const matchesQuery =
        !q ||
        tree.tag.toLowerCase().includes(q) ||
        tree.species.toLowerCase().includes(q) ||
        tree.location.toLowerCase().includes(q);
      return matchesStatus && matchesZone && matchesQuery;
    });
  }, [trees, searchQuery, statusFilter, zoneFilter]);

  const clearFilters = () => {
    setSearchQuery('');
    setStatusFilter('All');
    setZoneFilter('all');
    setFocusedTreeId(null);
    setFocusedPlaceId(null);
  };

  if (loading) {
    return <PageSkeleton rows={6} />;
  }

  if (error) {
    return (
      <ErrorStateCard
        title="Unable to load campus tree register"
        message={error}
        onRetry={loadTrees}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#133123] tracking-tight">
            Tree Map &amp; Campus Register
          </h1>
          <p className="text-sm text-[#55635B] mt-1">
            Inspect every tagged tree across GLA University, Mathura, filter by
            4-tier health status or active risk alerts, and open any tree&apos;s
            Digital Passport and growth timeline.
          </p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <p className="text-xs font-mono text-[#55635B] tabular-nums whitespace-nowrap">
            Showing {filteredTrees.length} of {trees.length} trees
          </p>
          {permissions.canCreateTree && (
            <button
              type="button"
              onClick={() => onAddTree()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B4332] hover:bg-[#133123] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Register Tree</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Google Maps Tree Map */}
      <CampusTreeMap
        trees={filteredTrees}
        focusedTreeId={focusedTreeId}
        focusedPlaceId={focusedPlaceId}
        onSelectTree={onOpenTree}
        onPlantAtPlace={
          permissions.canCreateTree
            ? (placeName) => onAddTree(placeName)
            : undefined
        }
      />

      {/* Search, Status & Plantation Zone Filter Toolbar */}
      <div className="bg-white border border-[#E3DFD3] rounded-xl p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search
              className="h-4 w-4 text-[#64736A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Tree Tag ID (e.g. T-014), species, or location..."
              aria-label="Search trees by tag ID, species, or campus location"
              className="w-full pl-10 pr-9 py-2 text-sm bg-[#FAF8F4] border border-[#DCD6C8] rounded-lg text-[#18241E] placeholder:text-[#78877E] focus:outline-none focus:border-[#2D6A4F] focus:ring-2 focus:ring-[#2D6A4F]/15"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#64736A] hover:text-[#18241E] cursor-pointer"
                aria-label="Clear search query"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Segmented 4-Tier Survival Status + At Risk Filters */}
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#F6F4EE] border border-[#E3DFD3] rounded-lg"
            role="group"
            aria-label="Filter trees by status"
          >
            {FILTER_OPTIONS.map((option) => {
              const active = statusFilter === option;
              return (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    setStatusFilter(option);
                    setFocusedTreeId(null);
                  }}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-[#133123] shadow-xs border border-[#DCD6C8]'
                      : 'text-[#55635B] hover:text-[#133123]'
                  }`}
                >
                  <span>{option}</span>
                  <span className="ml-1 font-mono text-[11px] opacity-75 tabular-nums">
                    ({statusCounts[option]})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Subtle Plantation Area Filter Row */}
        <div className="pt-2.5 border-t border-[#F2EFE7] flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#64736A] font-medium mr-1">
            Plantation Area:
          </span>
          {(
            [
              { id: 'all', label: 'All Campus Grounds' },
              { id: 'garden', label: 'Gardens & Lawns' },
              { id: 'academic', label: 'Academic Blocks' },
              { id: 'hostel', label: 'Hostel Greens' },
            ] as { id: ZoneFilter; label: string }[]
          ).map((zone) => {
            const active = zoneFilter === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => {
                  setZoneFilter(zone.id);
                  setFocusedTreeId(null);
                }}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E9F3EC] text-[#133123]'
                    : 'text-[#55635B] hover:bg-[#F6F4EE] hover:text-[#133123]'
                }`}
              >
                {zone.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tree Register Table */}
      {trees.length === 0 ? (
        <EmptyStateCard
          title="No trees registered on campus yet"
          description="Register your first campus tree to populate both the interactive map and digital register."
          actionLabel={permissions.canCreateTree ? 'Register Tree' : undefined}
          onAction={permissions.canCreateTree ? () => onAddTree() : undefined}
        />
      ) : filteredTrees.length === 0 ? (
        <EmptyStateCard
          title="No matching trees found"
          description="Try adjusting your tag, species, or location search term, or reset the filters to view all registered campus trees."
          actionLabel="Clear Filters"
          onAction={clearFilters}
        />
      ) : (
        <div className="bg-white border border-[#E3DFD3] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EAE6DC] bg-[#FAF8F4] text-xs font-semibold text-[#55635B]">
                  <th className="py-3.5 px-6">Tree Tag ID</th>
                  <th className="py-3.5 px-4">Species</th>
                  <th className="py-3.5 px-4">Campus Location</th>
                  <th className="py-3.5 px-4">Plantation Date</th>
                  <th className="py-3.5 px-4">Health Status</th>
                  <th className="py-3.5 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE6DC] text-sm">
                {filteredTrees.map((tree) => (
                  <tr
                    key={tree.id}
                    onClick={() => onOpenTree(tree.id)}
                    className={`hover:bg-[#FAF8F4] transition-colors cursor-pointer ${
                      focusedTreeId === tree.id ? 'bg-[#E9F3EC]/50' : ''
                    }`}
                  >
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <div className="flex items-center gap-3.5">
                        <div className="h-16 w-20 rounded-xl overflow-hidden border border-[#EAE6DC] shrink-0">
                          <TreeImage
                            src={tree.photo?.path}
                            alt={`${tree.species} (${tree.tag})`}
                            label={tree.tag}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div>
                          <span className="font-mono font-semibold text-[#133123] tabular-nums">
                            {tree.tag}
                          </span>
                          {tree.alertLabels.length > 0 && (
                            <p className="text-[11px] font-medium text-[#C2410C] flex items-center gap-1 mt-0.5">
                              <AlertTriangle className="h-3 w-3 shrink-0" />
                              <span className="truncate max-w-[150px]">
                                {tree.alertLabels[0]}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-[#18241E] whitespace-nowrap">
                      {tree.species}
                    </td>
                    <td className="py-3.5 px-4 text-[#4C5C53] max-w-[240px] truncate">
                      {tree.location}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-[#4C5C53] whitespace-nowrap tabular-nums">
                      {formatDisplayDate(tree.planted_on)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <TreeStatusLabel status={tree.status} />
                    </td>
                    <td className="py-3.5 px-6 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenPublicPassport(tree.tag);
                          }}
                          title={`Open Digital Tree Passport for ${tree.tag}`}
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-[#4C5C53] hover:text-[#1B4332] hover:bg-[#EAE6DC]/60 rounded-md transition-colors cursor-pointer"
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden md:inline">QR</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedPlaceId(null);
                            setFocusedTreeId(tree.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          title="Locate tree on campus map"
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-[#4C5C53] hover:text-[#1B4332] hover:bg-[#EAE6DC]/60 rounded-md transition-colors cursor-pointer"
                        >
                          <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">Locate</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenTree(tree.id);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#E9F3EC] rounded-md transition-colors cursor-pointer"
                        >
                          <span>Details</span>
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
